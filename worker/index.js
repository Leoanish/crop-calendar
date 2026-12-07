/* Crop Calendar search worker (Cloudflare Workers).
   Keeps API keys off the public page. Three endpoints, all POST with JSON:
     /search {q}            -> {results:[{title,url,snippet}]}   (Brave Search API, or a SearXNG instance)
     /chat   {messages,...} -> OpenAI-style chat completion      (OpenRouter, Groq, Together, any OpenAI-compatible host)
     /check  {urls:[...]}   -> {status:{url:code}}               (is each link alive?)
   Secrets / vars (wrangler secret put NAME, or the dashboard):
     ALLOWED_ORIGIN   e.g. https://leoanish.github.io   (required; requests from other sites are refused)
     BRAVE_KEY        Brave Search API key               (or set SEARXNG_URL instead)
     SEARXNG_URL      e.g. https://searx.example.org     (optional; used when BRAVE_KEY is empty)
     LLM_BASE         e.g. https://openrouter.ai/api/v1  or https://api.groq.com/openai/v1
     LLM_KEY          key for LLM_BASE
     LLM_MODEL        default model, e.g. meta-llama/llama-3.3-70b-instruct  (Groq: llama-3.3-70b-versatile)
     LLM_MODELS       optional comma list of models the page may pick from */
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
  throw new Error("no search provider configured");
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
  const model = models.includes(body.model) ? body.model : env.LLM_MODEL;
  const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-8).map(m => ({ role: m.role === "system" ? "system" : m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 24000) }));
  const r = await fetch(env.LLM_BASE.replace(/\/$/, "") + "/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + env.LLM_KEY },
    body: JSON.stringify({ model, messages, temperature: 0.2, max_tokens: Math.min(+body.max_tokens || 2500, 4000), ...(body.json ? { response_format: { type: "json_object" } } : {}) }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("model " + r.status + " " + ((d.error && d.error.message) || ""));
  return { text: (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || "", model: d.model || model };
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("origin") || "";
    const h = cors(env, origin);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    if (req.method !== "POST") return J({ ok: true, name: "crop-calendar-worker" }, 200, h);
    if (!allowed(env, origin)) return J({ error: "origin not allowed" }, 403, h);
    const path = new URL(req.url).pathname;
    let body = {};
    try { body = await req.json(); } catch {}
    try {
      if (path === "/search") return J({ results: await search(env, body.q) }, 200, h);
      if (path === "/check") return J({ status: await check(Array.isArray(body.urls) ? body.urls.map(String) : []) }, 200, h);
      if (path === "/chat") return J(await chat(env, body), 200, h);
      return J({ error: "not found" }, 404, h);
    } catch (e) { return J({ error: String(e.message || e) }, 502, h); }
  },
};
