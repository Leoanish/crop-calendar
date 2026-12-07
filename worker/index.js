/* Crop Calendar search worker (Cloudflare Workers).
   Keeps API keys off the public page. Three endpoints, all POST with JSON:
     /search {q}            -> {results:[{title,url,snippet}]}   (Brave Search API, or a SearXNG instance)
     /chat   {messages,...} -> OpenAI-style chat completion      (OpenRouter, Groq, Together, any OpenAI-compatible host)
     /check  {urls:[...]}   -> {status:{url:code}}               (is each link alive?)
     /find   {crop,state,county,topics} -> {items:[...], model}  (Groq: GPT-OSS with built-in browser search finds,
                                                                  reads and picks resources in one call; links are then checked)
   Secrets / vars (wrangler secret put NAME, or the dashboard):
     ALLOWED_ORIGIN   e.g. https://leoanish.github.io   (required; requests from other sites are refused)
     BRAVE_KEY        Brave Search API key               (or set SEARXNG_URL instead)
     SEARXNG_URL      e.g. https://searx.example.org     (optional; used when BRAVE_KEY is empty)
     LLM_BASE         e.g. https://openrouter.ai/api/v1  or https://api.groq.com/openai/v1
     LLM_KEY          key for LLM_BASE
     LLM_MODEL        default model, e.g. meta-llama/llama-3.3-70b-instruct  (Groq: llama-3.3-70b-versatile)
     LLM_MODELS       optional comma list of models the page may pick from
     GROQ_KEY         Groq key. With it, /find uses Groq browser search (no Brave key needed).
     GROQ_MODEL       browsing model, default openai/gpt-oss-120b (or openai/gpt-oss-20b on tight free-tier limits)
     CACHE            optional KV namespace binding; /find answers are kept 7 days so repeat searches cost nothing */
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", ...h } });
const cors = (env, origin) => ({
  "access-control-allow-origin": origin && allowed(env, origin) ? origin : "null",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400", vary: "Origin",
});
const allowed = (env, o) => (env.ALLOWED_ORIGIN || "").split(",").map(s => s.trim()).filter(Boolean).some(a => a === o || (a.endsWith("*") && o.startsWith(a.slice(0, -1))));
const okUrl = u => { try { const x = new URL(u); return (x.protocol === "https:" || x.protocol === "http:") && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(x.hostname) && !x.hostname.endsWith(".internal"); } catch { return false; } };

async function search(env, q) {
  q = String(q || "").slice(0, 300);
  if (!q) return [];
  if (env.BRAVE_KEY) {
    const r = await fetch("https://api.search.brave.com/res/v1/web/search?count=10&safesearch=moderate&q=" + encodeURIComponent(q), { headers: { Accept: "application/json", "X-Subscription-Token": env.BRAVE_KEY } });
    if (!r.ok) throw new Error("search " + r.status);
    const d = await r.json();
    return ((d.web && d.web.results) || []).map(x => ({ title: x.title, url: x.url, snippet: (x.description || "").replace(/<[^>]+>/g, "") }));
  }
  if (env.SEARXNG_URL) {
    const r = await fetch(env.SEARXNG_URL.replace(/\/$/, "") + "/search?format=json&q=" + encodeURIComponent(q));
    if (!r.ok) throw new Error("search " + r.status);
    const d = await r.json();
    return (d.results || []).slice(0, 10).map(x => ({ title: x.title, url: x.url, snippet: x.content || "" }));
  }
  throw new Error("no search provider configured (set BRAVE_KEY or SEARXNG_URL, or use /find with GROQ_KEY)");
}

async function check(urls) {
  const out = {};
  await Promise.all(urls.slice(0, 30).map(async u => {
    if (!okUrl(u)) { out[u] = 0; return; }
    const go = m => fetch(u, { method: m, redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; CropCalendarLinkCheck/1.0)" }, signal: AbortSignal.timeout(8000) });
    try { let r = await go("HEAD"); if (r.status === 405 || r.status === 403 || r.status === 501) r = await go("GET"); out[u] = r.status; }
    catch { out[u] = 0; }
  }));
  return out;
}

async function chat(env, body) {
  const models = (env.LLM_MODELS || env.LLM_MODEL || "").split(",").map(s => s.trim()).filter(Boolean);
  const model = models.includes(body.model) ? body.model : (env.LLM_MODEL || "openai/gpt-oss-120b");
  const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-8).map(m => ({ role: m.role === "system" ? "system" : m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 24000) }));
  const base = env.LLM_BASE || "https://api.groq.com/openai/v1", key = env.LLM_KEY || env.GROQ_KEY;
  const r = await fetch(base.replace(/\/$/, "") + "/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + key },
    body: JSON.stringify({ model, messages, temperature: 0.2, max_tokens: Math.min(+body.max_tokens || 2500, 4000), ...(body.json ? { response_format: { type: "json_object" } } : {}) }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("model " + r.status + " " + ((d.error && d.error.message) || ""));
  return { text: (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || "", model: d.model || model };
}

const TOPICS = ["planting", "fertility", "weeds", "pests", "diseases", "irrigation", "harvest", "budgets", "programs"];
const KINDS = ["guide", "factsheet", "tool", "program", "contact", "budget", "video", "data"];
function pickJson(t) {
  t = String(t || "").replace(/【[^】]*】/g, "").replace(/^```(?:json)?|```$/gm, "");
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return null;
}
async function groq(env, body) {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.GROQ_KEY }, body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (d.error && d.error.message) || "";
    if (r.status === 429) throw new Error("Groq rate limit reached. Try again in a minute" + (r.headers.get("retry-after") ? " (" + r.headers.get("retry-after") + " s)" : "") + ".");
    if (r.status === 413 || /tokens per minute|TPM/i.test(msg)) throw new Error("Groq's token limit for this key was hit. Pick fewer topics, use openai/gpt-oss-20b, or move to Groq's Developer plan.");
    throw new Error("Groq " + r.status + " " + msg.slice(0, 200));
  }
  return d;
}
async function find(env, b) {
  const crop = String(b.crop || "").slice(0, 60), state = String(b.state || "").slice(0, 40), county = String(b.county || "").slice(0, 40);
  const topics = (Array.isArray(b.topics) ? b.topics : []).filter(t => TOPICS.includes(t)).slice(0, 9);
  if (!crop || !state) throw new Error("crop and state are needed");
  const key = ["find", crop, state, county, topics.join(",")].join("|").toLowerCase();
  if (env.CACHE) { const hit = await env.CACHE.get(key, "json"); if (hit) return { ...hit, cached: true }; }
  const model = env.GROQ_MODEL || "openai/gpt-oss-120b";
  const place = (county ? county + " County, " : "") + state + ", USA";
  const d = await groq(env, {
    model, temperature: 0.2, reasoning_effort: "low", max_completion_tokens: 3500,
    tools: [{ type: "browser_search" }], tool_choice: "required",
    messages: [
      { role: "system", content: "You research free, public agricultural resources for farmers and agriculture students. Use browser search to find real pages, open them to confirm what they are, and only list pages you actually saw. Prefer land-grant university Extension (the state's own first, then county offices and neighbouring states), USDA (NRCS, ARS, NASS, FSA, RMA), state departments of agriculture and commodity boards. Skip shops, ads, news, forums and social media. Reply with JSON only, no other text." },
      { role: "user", content: `Find up to 12 resources for growing ${crop} in ${place}. Topics: ${(topics.length ? topics : TOPICS).join(", ")}.
Return {"items":[{"title":"","org":"","url":"https://...","kind":"${KINDS.join("|")}","topic":"${TOPICS.join("|")}","why":"one sentence on how it helps"}]}` },
    ],
  });
  const msg = d.choices && d.choices[0] && d.choices[0].message;
  const out = pickJson(msg && msg.content);
  let items = (out && Array.isArray(out.items) ? out.items : []).filter(x => x && okUrl(x.url) && String(x.url).startsWith("https://")).slice(0, 16)
    .map(x => ({ title: String(x.title || "").slice(0, 160), org: String(x.org || "").slice(0, 90), url: String(x.url), kind: KINDS.includes(x.kind) ? x.kind : "guide", topic: TOPICS.includes(x.topic) ? x.topic : "programs", why: String(x.why || "").slice(0, 260) }));
  const st = await check(items.map(x => x.url));
  items = items.map(x => ({ ...x, code: st[x.url] })).filter(x => x.code !== 404 && x.code !== 410);
  const res = { items, model: d.model || model, usage: d.usage || null };
  if (env.CACHE && items.length) await env.CACHE.put(key, JSON.stringify(res), { expirationTtl: 7 * 86400 });
  return res;
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("origin") || "";
    const h = cors(env, origin);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    if (req.method !== "POST") return J({ ok: true, name: "crop-calendar-worker", find: !!env.GROQ_KEY, search: !!(env.BRAVE_KEY || env.SEARXNG_URL) }, 200, h);
    if (!allowed(env, origin)) return J({ error: "origin not allowed" }, 403, h);
    const path = new URL(req.url).pathname;
    let body = {};
    try { body = await req.json(); } catch {}
    try {
      if (path === "/search") return J({ results: await search(env, body.q) }, 200, h);
      if (path === "/check") return J({ status: await check(Array.isArray(body.urls) ? body.urls.map(String) : []) }, 200, h);
      if (path === "/chat") return J(await chat(env, body), 200, h);
      if (path === "/find") { if (!env.GROQ_KEY) return J({ error: "find needs GROQ_KEY" }, 404, h); return J(await find(env, body), 200, h); }
      return J({ error: "not found" }, 404, h);
    } catch (e) { return J({ error: String(e.message || e) }, 502, h); }
  },
};
