/* Crop Calendar search worker (Cloudflare Workers).
   Keeps API keys off the public page. Three endpoints, all POST with JSON:
     /search {q}            -> {results:[{title,url,snippet}]}   (Brave Search API, or a SearXNG instance)
     /chat   {messages,...} -> OpenAI-style chat completion      (OpenRouter, Groq, Together, any OpenAI-compatible host)
     /check  {urls:[...]}   -> {status:{url:code}}               (is each link alive?)
     /find   {crop,state,county,topics} -> {items:[...], model}  (Groq: GPT-OSS with built-in browser search finds,
                                                                  reads and picks resources in one call; links are then checked)
   Same conventions as the Cotton x ENSO Explorer chat proxy:
     GROQ_API_KEY     (secret, required for Groq)  npx wrangler secret put GROQ_API_KEY   (GROQ_KEY also accepted)
     ALLOWED_ORIGINS  comma list of sites that may call it, default https://leoanish.github.io
     ALLOW_LOCALHOST  "1" also allows http://localhost while testing
     MODELS           Groq models tried in order; the next is used when one is rate-limited or down
                      default openai/gpt-oss-120b,openai/gpt-oss-20b (only gpt-oss can browse)
     LIMITER          optional rate-limit binding (20 requests / minute / visitor), see wrangler.toml
     CACHE            optional KV namespace; /find answers are kept 7 days so repeat searches cost nothing
     BRAVE_KEY / SEARXNG_URL / LLM_BASE / LLM_KEY   optional, only for the older search + pick path without Groq
   POST /groq {messages, browse?, json?, max_tokens?} -> {text, model}   (used by the calendar: building crop calendars and finding sources)
   /research {crop, place, quick} -> {items:[{title,url,org,text}]}   (Tavily search with page extracts; needs TAVILY_API_KEY)
   /user/check|create|load|save {id, data?}  and  /cache/get|put {key, pack?}   (need the CACHE KV namespace)
   GET / or /health -> {ok, service, models, keyConfigured, find, search} */
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", ...h } });
const cors = (env, origin) => ({
  "access-control-allow-origin": origin || "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-expose-headers": "retry-after, x-model",
  "access-control-max-age": "86400", vary: "Origin",
});
const groqKey = env => env.GROQ_API_KEY || env.GROQ_KEY || "";
const cbKey = env => env.CEREBRAS_API_KEY || env.Cerebras_api_key || env.cerebras_api_key || env.CEREBRAS_KEY || "";
const MODELS = env => (env.MODELS || env.GROQ_MODEL || "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map(s => s.trim()).filter(Boolean);
const norm = o => String(o || "").trim().toLowerCase().replace(/\/+$/, "");
const allowed = (env, o) => (env.ALLOW_LOCALHOST === "1" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) || (env.ALLOWED_ORIGINS || env.ALLOWED_ORIGIN || "https://leoanish.github.io").split(",").map(s => s.trim()).filter(Boolean).map(norm).some(a => a === norm(o) || (a.endsWith("*") && norm(o).startsWith(a.slice(0, -1))));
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
  throw new Error("no search provider configured (set BRAVE_KEY or SEARXNG_URL, or use /find with GROQ_API_KEY)");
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
  if (!env.LLM_BASE && groqKey(env)) {
    const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-8).map(m => ({ role: m.role === "system" ? "system" : m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 24000) }));
    const d = await groq(env, { messages, temperature: 0.2, max_completion_tokens: Math.min(+body.max_tokens || 1500, 1500), ...(body.json ? { response_format: { type: "json_object" } } : {}) }, body.model);
    return { text: (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || "", model: d.model || d._model };
  }
  const models = (env.LLM_MODELS || env.LLM_MODEL || "").split(",").map(s => s.trim()).filter(Boolean);
  const model = models.includes(body.model) ? body.model : (env.LLM_MODEL || "openai/gpt-oss-120b");
  const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-8).map(m => ({ role: m.role === "system" ? "system" : m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 24000) }));
  const base = env.LLM_BASE || "https://api.groq.com/openai/v1", key = env.LLM_KEY || groqKey(env);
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
// Groq's free plan allows about 8,000 tokens a minute per model. Each answer carries x-ratelimit-* headers saying how much is
// left and when it refills; we remember that per model (in this worker and in the edge cache, so other worker copies see it too)
// and skip a model that is known to be out, instead of sending a request that Groq will refuse.
const RL = new Map();
const rlKey = m => "https://rl.internal/" + encodeURIComponent(m);
const dur = v => { if (!v) return 0; if (/^[\d.]+$/.test(String(v).trim())) return parseFloat(v) * 1000; let t = 0; const re = /([\d.]+)(ms|h|m|s)/g; let x; while ((x = re.exec(String(v)))) t += parseFloat(x[1]) * (x[2] == "h" ? 3600000 : x[2] == "m" ? 60000 : x[2] == "ms" ? 1 : 1000); return t; };
async function rlGet(m) { const a = RL.get(m); if (a) return a; try { const r = await caches.default.match(rlKey(m)); if (r) { const v = await r.json(); RL.set(m, v); return v; } } catch (e) {} return null; }
async function rlSet(m, v) { RL.set(m, v); try { await caches.default.put(rlKey(m), new Response(JSON.stringify(v), { headers: { "cache-control": "max-age=" + Math.max(5, Math.ceil((v.until - Date.now()) / 1000)) } })); } catch (e) {} }
// how long until this model can take a request needing `need` tokens (0 = now)
async function rlWait(m, need) { const v = await rlGet(m); if (!v) return 0; const now = Date.now();
  if (v.until > now && (v.hard || v.left < need)) return { ms: v.until - now, day: !!v.day }; return 0; }
function rlNote(m, r, need) { const g = k => r.headers.get(k), pick = (a, b) => g(a) != null ? g(a) : g(b), num = v => v == null || v === "" ? NaN : +v;
  // Groq: x-ratelimit-remaining-tokens / reset-tokens ("7.5s"); Cerebras: the same names ending in -minute (reset in seconds)
  const left = num(pick("x-ratelimit-remaining-tokens", "x-ratelimit-remaining-tokens-minute")), reset = dur(pick("x-ratelimit-reset-tokens", "x-ratelimit-reset-tokens-minute")),
    reqLeft = num(g("x-ratelimit-remaining-requests")), reqReset = dur(g("x-ratelimit-reset-requests"));
  if (!isFinite(left) && !isFinite(reqLeft)) return null;
  const v = { left: isFinite(left) ? left : 1e9, until: Date.now() + Math.max(reset, 1000), hard: false };
  if (isFinite(reqLeft) && reqLeft <= 0) { v.hard = true; v.until = Date.now() + Math.max(reqReset, 1000); }
  return v; }
// a JSON answer that failed Groq's check often is valid JSON with stray text around it: keep it instead of paying for a new call
function salvage(d) { const g = d && d.error && d.error.failed_generation; if (!g) return null; const o = pickJson(g); return o ? JSON.stringify(o) : null; }

async function groq(env, body, prefer) {
  // tries MODELS in order (prefer first, if it is one of them); a model known to be at its limit is skipped without a call
  // Cerebras (free: about 30,000 tokens a minute and 1 million a day, very fast) goes first when its key is set; Groq is the backup
  let models = MODELS(env); if (cbKey(env)) models = ["cerebras/gpt-oss-120b", ...models];
  if (prefer && models.includes(prefer)) models = [prefer, ...models.filter(m => m !== prefer)];
  if (body.tools) models = models.filter(m => m.startsWith("openai/gpt-oss")); // only gpt-oss has browser_search
  if (!models.length) models = ["openai/gpt-oss-120b"];
  const need = Math.ceil(JSON.stringify(body.messages || "").length / 3.6) + (body.max_completion_tokens || 1500);
  let last = "", gone = new Set(), lastWait = 0, daily = 0, jsonErr = "";
  const waits = new Map(); // model -> {ms, day}: why each model is unavailable right now
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  for (let round = 0; round < 3; round++) {
    let wait = 0;
    for (const model of models) {
      if (gone.has(model)) continue;
      const w0 = await rlWait(model, need);
      if (w0) { wait = wait ? Math.min(wait, w0.ms) : w0.ms; waits.set(model, w0); if (!last) last = "rate limit (known): " + model; continue; }
      const cb = model.startsWith("cerebras/"), payload = { ...body, model: cb ? model.slice(9) : model };
      if (/gpt-oss/.test(model)) payload.reasoning_effort = "low"; else delete payload.reasoning_effort;
      let r;
      try { r = await fetch(cb ? "https://api.cerebras.ai/v1/chat/completions" : "https://api.groq.com/openai/v1/chat/completions", {
        method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (cb ? cbKey(env) : groqKey(env)) }, body: JSON.stringify(payload),
      }); } catch (e) { if (cb) { gone.add(model); continue; } throw e; }
      const d = await r.json().catch(() => ({}));
      const note = rlNote(model, r, need); if (note) await rlSet(model, note);
      if (r.ok) { d._model = model; return d; }
      const msg = (d.error && d.error.message) || d.message || "";
      if (cb && (r.status === 401 || r.status === 403 || r.status === 404 || (r.status === 400 && !/json|response_format/i.test(msg)))) { gone.add(model); continue; } // Cerebras trouble: fall back to Groq quietly
      if (r.status === 401) throw new Error("Groq rejected the key. Add GROQ_API_KEY as a Secret on the worker.");
      if (r.status === 400 && /context_length|context length|too long/i.test(msg)) { last = last || msg; continue; }
      if (r.status === 429 || r.status === 413 || r.status >= 500 || /tokens per minute|TPM|rate limit/i.test(msg)) {
        const isDay = /per day|TPD|requests per day|RPD/i.test(msg);
        if (!/per day|TPD/i.test(last) || isDay) last = msg || ("Groq " + r.status);
        // Groq says how long to wait ("try again in 7.5s", "2m3s", "1h2m") or sends retry-after; remember it for this model
        const m = /try again in\s+(?:(\d+)h)?(?:(\d+)m(?!s))?([\d.]+)s/i.exec(msg), ra = +r.headers.get("retry-after");
        const w = m ? ((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + parseFloat(m[3])) * 1000 : ra ? ra * 1000 : 20000;
        if (r.status !== 413) { await rlSet(model, { left: 0, until: Date.now() + w, hard: true, day: isDay }); wait = wait ? Math.min(wait, w) : w; waits.set(model, { ms: w, day: isDay }); }
        continue;
      }
      if (body.response_format && /json|response_format/i.test(msg)) { const ok = salvage(d); if (ok) return { choices: [{ message: { content: ok } }], _model: model };
        jsonErr = msg; gone.add(model); continue; } // give the other model a go before dropping JSON mode
      if (r.status === 404 || /model.*(not found|does not exist|decommissioned)|not supported/i.test(msg)) { gone.add(model); if (!last) last = "no model available: " + msg; continue; }
      throw new Error("Groq " + r.status + " " + msg.slice(0, 200));
    }
    // every model is busy: wait for the first one to refill (up to 20 s, the page shows a countdown for longer waits) and try again
    lastWait = wait;
    if (round < 2 && wait && wait <= 20000) { await sleep(wait + 400); continue; }
    break;
  }
  if (jsonErr && models.every(m => gone.has(m))) throw new Error("json " + jsonErr.slice(0, 160));
  if (/^no model available/.test(last)) throw new Error("None of the Groq models in MODELS is available (" + last.slice(20, 140) + "). Update MODELS in wrangler.toml.");
  // "daily allowance used up" only when every usable model is out for the day; if any model is just busy for a minute, say so
  { const live = models.filter(m => !gone.has(m)), ws = live.map(m => waits.get(m)).filter(Boolean);
    if (ws.length && ws.length === live.length && ws.every(w => w.day)) throw new Error("Groq's free daily allowance (tokens per day) is used up (retry in " + Math.ceil(Math.min(...ws.map(w => w.ms)) / 1000) + "s)");
    const minute = ws.filter(w => !w.day).map(w => w.ms); if (minute.length) lastWait = Math.min(...minute); }
  throw new Error("The free AI plan is at its per-minute limit (retry in " + Math.ceil((lastWait || 30000) / 1000) + "s). Wait about a minute and try again, or move to Groq's Developer plan for higher limits.");
}

// /groq: the page sends the conversation; the worker adds the key, picks the model (with fallback) and returns the text.
// browse:true turns on Groq's built-in browser_search (gpt-oss only); json:true asks for a JSON object.
async function groqProxy(env, b) {
  const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-6).map(m => ({ role: ["system", "user", "assistant"].includes(m.role) ? m.role : "user", content: String(m.content || "").slice(0, 30000) }));
  if (!msgs.length) throw new Error("no messages");
  const body = { messages: msgs, temperature: 0.2, max_completion_tokens: Math.max(200, Math.min(+b.max_tokens || 2500, 5000)) };
  if (b.browse) { body.tools = [{ type: "browser_search" }]; body.tool_choice = "required"; }
  else if (b.json) body.response_format = { type: "json_object" };
  let d;
  try { d = await groq(env, body, b.model); }
  catch (e) { if (body.response_format && /json/i.test(String(e.message))) { delete body.response_format; d = await groq(env, body, b.model); } else throw e; }
  const m = d.choices && d.choices[0] && d.choices[0].message;
  return { text: String((m && m.content) || "").replace(/【[^】]*】/g, ""), model: d._model || d.model, usage: d.usage || null };
}
async function find(env, b) {
  const crop = String(b.crop || "").slice(0, 60), state = String(b.state || "").slice(0, 40), county = String(b.county || "").slice(0, 40);
  const topics = (Array.isArray(b.topics) ? b.topics : []).filter(t => TOPICS.includes(t)).slice(0, 9);
  if (!crop || !state) throw new Error("crop and state are needed");
  const key = ["find", crop, state, county, topics.join(",")].join("|").toLowerCase();
  if (env.CACHE) { const hit = await env.CACHE.get(key, "json"); if (hit) return { ...hit, cached: true }; }
  const place = (county ? county + " County, " : "") + state + ", USA";
  const d = await groq(env, {
    temperature: 0.2, max_completion_tokens: 3500,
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
  const res = { items, model: d._model || d.model, usage: d.usage || null };
  if (env.CACHE && items.length) await env.CACHE.put(key, JSON.stringify(res), { expirationTtl: 7 * 86400 });
  return res;
}

/* User IDs and the shared calendar cache, both in the CACHE KV namespace.
   No passwords: a user ID is the key to that person's saved fields. */
const UID = s => /^[a-z0-9][a-z0-9_-]{2,31}$/.test(s);
const ckey = s => String(s || "").toLowerCase().replace(/[^a-z0-9|.,_ -]/g, "").slice(0, 160);
async function suggest(env, id) {
  const base = id.replace(/[-_]?\d+$/, "").slice(0, 24) || "grower", out = [];
  for (let i = 0; i < 12 && out.length < 3; i++) {
    const c = base + "-" + (i < 6 ? Math.floor(10 + Math.random() * 90) : Math.floor(100 + Math.random() * 900));
    if (!out.includes(c) && !(await env.CACHE.get("u:" + c))) out.push(c);
  }
  return out;
}
async function users(env, path, b) {
  if (!env.CACHE) return [{ error: "Saving by user ID isn't switched on yet (the worker needs its CACHE storage)." }, 503];
  const id = String(b.id || "").trim().toLowerCase();
  if (path === "/cache/get") { const v = await env.CACHE.get("c:" + ckey(b.key), "json"); return [{ hit: !!v, pack: v || null }]; }
  if (path === "/cache/put") {
    const v = JSON.stringify(b.pack || null);
    if (!b.key || !b.pack || v.length > 200000) return [{ error: "nothing to cache" }, 400];
    await env.CACHE.put("c:" + ckey(b.key), v, { expirationTtl: 90 * 86400 }); return [{ ok: true }];
  }
  if (!UID(id)) return [{ error: "A user ID is 3 to 32 letters, numbers, - or _." }, 400];
  const cur = await env.CACHE.get("u:" + id, "json");
  if (path === "/user/check") return [{ id, free: !cur, suggest: cur ? await suggest(env, id) : [] }];
  if (path === "/user/create") {
    if (cur) return [{ error: "taken", suggest: await suggest(env, id) }, 409];
    await env.CACHE.put("u:" + id, JSON.stringify({ at: Date.now(), data: {} })); return [{ ok: true, id }];
  }
  if (path === "/user/load") { if (!cur) return [{ error: "No calendar saved under that ID." }, 404]; return [{ id, at: cur.at, data: cur.data || {} }]; }
  if (path === "/user/save") {
    if (!cur) return [{ error: "No calendar saved under that ID." }, 404];
    const v = JSON.stringify({ at: Date.now(), data: b.data && typeof b.data === "object" ? b.data : {} });
    if (v.length > 5000000) return [{ error: "Too much to save (photos?). Remove some photos and try again." }, 413];
    await env.CACHE.put("u:" + id, v); return [{ ok: true, at: Date.now() }];
  }
  return [{ error: "not found" }, 404];
}

/* /research {crop, place, quick}: search the web with Tavily and return short, query-relevant extracts from each page
   (PDF production guides included), so the model reads a few thousand tokens instead of browsing whole sites. */
const SKIPD = ["farmonaut.com","amazon.com","ebay.com","facebook.com","instagram.com","pinterest.com","tiktok.com","youtube.com","reddit.com","quora.com","x.com","twitter.com","linkedin.com","alibaba.com","indiamart.com"];
async function tavily(env, query, n, basic) {
  const r = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.TAVILY_API_KEY },
    body: JSON.stringify({ query: query.slice(0, 380), ...(basic ? { search_depth: "basic" } : { search_depth: "advanced", chunks_per_source: 3 }), max_results: n, include_answer: false, include_raw_content: false, exclude_domains: SKIPD }), signal: AbortSignal.timeout(30000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error("search " + r.status + " " + String((d.detail && (d.detail.error || d.detail)) || d.error || "").slice(0, 120)); e.status = r.status; throw e; }
  return (d.results || []).filter(x => x && okUrl(x.url));
}
/* search with backups: Tavily first; when its monthly credits run out (or it fails), Exa, then Brave plus reading the pages
   ourselves. A provider that says it is out of credits is skipped for 6 hours, so we don't waste calls on it. */
async function outGet(p) { try { return !!(await caches.default.match("https://out.internal/" + p)); } catch (e) { return false; } }
async function outSet(p, sec) { try { await caches.default.put("https://out.internal/" + p, new Response("1", { headers: { "cache-control": "max-age=" + sec } })); } catch (e) {} }
const pageText = h => String(h || "").replace(/<(script|style|nav|header|footer|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#?\w+;/g, " ").replace(/\s+/g, " ");
async function readPage(u) { if (/\.pdf($|\?)/i.test(u)) return ""; try { const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; CropCalendar/1.0)" }, signal: AbortSignal.timeout(6000) });
  if (!r.ok || !/html|text/i.test(r.headers.get("content-type") || "")) return ""; return pageText((await r.text()).slice(0, 400000)).slice(0, 20000); } catch (e) { return ""; } }
async function exa(env, query, n) {
  const r = await fetch("https://api.exa.ai/search", { method: "POST", headers: { "content-type": "application/json", "x-api-key": env.EXA_API_KEY },
    body: JSON.stringify({ query: query.slice(0, 380), numResults: n, type: "auto", contents: { text: { maxCharacters: 4000 } } }) });
  const d = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error("exa " + r.status + " " + String(d.error || d.message || "").slice(0, 100)); e.status = r.status; throw e; }
  return (d.results || []).filter(x => x && okUrl(x.url)).map(x => ({ title: x.title, url: x.url, content: x.text || "", score: x.score || 0 }));
}
async function brave(env, query, n) {
  const r = await fetch("https://api.search.brave.com/res/v1/web/search?count=" + n + "&q=" + encodeURIComponent(query.slice(0, 380)), { headers: { Accept: "application/json", "X-Subscription-Token": env.BRAVE_KEY } });
  const d = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error("brave " + r.status); e.status = r.status; throw e; }
  const res = ((d.web && d.web.results) || []).filter(x => x && okUrl(x.url)).slice(0, n);
  const texts = await Promise.all(res.map(x => readPage(x.url)));
  return res.map((x, i) => ({ title: x.title, url: x.url, content: [x.description, ...(x.extra_snippets || []), texts[i]].filter(Boolean).join(" "), score: 0.5 }));
}
const OUT = /usage limit|credit|quota|plan limit|exceeded|payment|insufficient/i;
async function webSearch(env, q, n, basic) {
  const order = [["tavily", env.TAVILY_API_KEY, () => tavily(env, q, n, basic)], ["exa", env.EXA_API_KEY, () => exa(env, q, n)], ["brave", env.BRAVE_KEY, () => brave(env, q, n)]];
  let err = null;
  for (const [p, key, run] of order) {
    if (!key || await outGet(p)) continue;
    try { const r = await run(); if (r.length) return r.map(x => ({ ...x, via: p })); }
    catch (e) { err = e; const st = e.status || +((/ (\d{3}) /.exec(String(e.message)) || [])[1]);
      if ([401, 402, 403, 429, 432, 433].includes(st) || OUT.test(String(e.message))) await outSet(p, st === 429 ? 120 : 6 * 3600); }
  }
  throw err || new Error("no search provider has credits left");
}
const USEFUL = /\d|day|week|stage|square|bloom|flower|boll|leaf|node|emerg|plant|sow|harvest|matur|tassel|silk|head|tiller|pod|seed|grain|spray|apply|scout|threshold|fungicide|insect|disease|weed|fertili|nitrogen|irrigat|lb|kg|ha\b|acre|dd60|gdd|heat unit/i;
const keepUseful = t => { const s = t.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z0-9])/); const k = s.filter(x => x.length > 25 && USEFUL.test(x)); return (k.length >= 2 ? k : s).join(" "); };
async function research(env, b) {
  if (!env.TAVILY_API_KEY && !env.EXA_API_KEY && !env.BRAVE_KEY) throw new Error("research needs TAVILY_API_KEY (or EXA_API_KEY / BRAVE_KEY)");
  const crop = String(b.crop || "").slice(0, 80), place = String(b.place || "").slice(0, 120), quick = !!b.quick;
  if (!crop) throw new Error("crop is needed");
  const region = place.split(",").map(s => s.trim()).filter(Boolean).slice(-2).join(", ") || place;
  const key = ["rs4", crop, region, quick ? "q" : "f"].join("|").toLowerCase();
  if (env.CACHE && quick) { const full = await env.CACHE.get(["rs4", crop, region, "f"].join("|").toLowerCase(), "json"); if (full) return { items: full.items.slice(0, 8), cached: true }; }
  if (env.CACHE) { const hit = await env.CACHE.get(key, "json"); if (hit) return { ...hit, cached: true }; }
  const Q = [
    [`${crop} production guide ${region} growth stages days after planting`, 6],
    [`${crop} ${region} extension planting date crop stages timing management calendar`, 5, quick ? 1 : 0],
  ];
  if (!quick) Q.push([`${crop} diseases management ${region} extension fungicide timing`, 4, 1], [`${crop} insect pests scouting thresholds ${region} extension`, 4, 1], [`${crop} fertilizer irrigation weed control ${region} extension guide`, 4, 1]);
  const got = await Promise.allSettled(Q.map(([q, n, b]) => webSearch(env, q, n, b)));
  const seen = new Set(), items = [];
  got.forEach((g, i) => { if (g.status !== "fulfilled") return; for (const x of g.value) { const k = x.url.replace(/[#?].*$/, "").replace(/\/$/, "").toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    items.push({ title: String(x.title || "").slice(0, 180), url: x.url, org: new URL(x.url).hostname.replace(/^www\./, ""), text: keepUseful(String(x.content || "")).slice(0, quick ? 1200 : 1500), score: +x.score || 0, q: i }); } });
  const errs = got.filter(g => g.status === "rejected").map(g => String(g.reason && g.reason.message || g.reason));
  if (!items.length) { // every search provider is out: reuse this crop's search from another region rather than fail
    if (env.CACHE) { try { const l = await env.CACHE.list({ prefix: ["rs4", crop, ""].join("|").toLowerCase(), limit: 20 });
      for (const k of l.keys) { const v = await env.CACHE.get(k.name, "json"); if (v && v.items && v.items.length) return { items: v.items.slice(0, quick ? 8 : 22), cached: true, nearby: k.name.split("|")[2] }; } } catch (e) {} }
    if (errs.length) throw new Error(errs[0]); }
  /* trust order: universities, extension, government, FAO/CGIAR and crop boards first; commercial blogs only fill gaps */
  const tr = u => { const h = new URL(u).hostname; if (/\.(edu|gov|mil)(\.[a-z]{2})?$|\.ac\.[a-z]{2}$|\.gov\.[a-z]{2}$|extension|fao\.org|cgiar|irri\.org|icrisat|cimmyt|icar|ars\.usda|usda\.gov|nic\.in|\.int$/.test(h)) return 0;
    if (/commission|council|board|association|cotton\.org|cottoninc|uga|journal|oup\.com|springer|wiley|elsevier|sciencedirect|mdpi|frontiersin|scielo/.test(h)) return 1; return 2; };
  items.forEach(x => x.t = tr(x.url));
  items.sort((a, b) => a.t - b.t || b.score - a.score);
  const good = items.filter(x => x.t < 2), kept = good.length >= 4 ? [...good, ...items.filter(x => x.t === 2).slice(0, 1)] : items;
  const res = { items: kept.slice(0, quick ? 8 : 22) };
  if (env.CACHE && items.length) await env.CACHE.put(key, JSON.stringify(res), { expirationTtl: 30 * 86400 });
  return res;
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("origin") || "";
    const h = cors(env, origin);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    /* phone calendar subscriptions: calendar apps fetch this with GET and no page origin */
    { const m = /^\/ics\/([a-z0-9]{20,40})\.ics$/.exec(new URL(req.url).pathname);
      if (m && req.method === "GET") { const v = env.CACHE ? await env.CACHE.get("ics:" + m[1]) : null;
        return new Response(v || "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Crop Calendar//EN\r\nX-WR-CALNAME:Crop Calendar\r\nEND:VCALENDAR\r\n", { status: v ? 200 : 404, headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "max-age=1800", "access-control-allow-origin": "*" } }); } }
    if (req.method !== "POST") return J({ ok: true, service: "crop-calendar-worker", models: MODELS(env), keyConfigured: !!groqKey(env), cerebras: !!cbKey(env), users: !!env.CACHE, research: !!(env.TAVILY_API_KEY || env.EXA_API_KEY || env.BRAVE_KEY), searchBackup: [env.EXA_API_KEY && "exa", env.BRAVE_KEY && "brave"].filter(Boolean), find: !!groqKey(env), search: !!(env.BRAVE_KEY || env.SEARXNG_URL) }, 200, h);
    if (!allowed(env, origin)) return J({ error: `This worker doesn't allow ${origin || "this page"}. Add it to ALLOWED_ORIGINS in worker/wrangler.toml.` }, 403, h);
    if (env.LIMITER) {
      const { success } = await env.LIMITER.limit({ key: req.headers.get("CF-Connecting-IP") || "anon" });
      if (!success) return J({ error: "Too many requests from this address. Wait a minute." }, 429, { ...h, "retry-after": "30" });
    }
    const path = new URL(req.url).pathname;
    let body = {};
    try { body = await req.json(); } catch {}
    try {
      if (path === "/search") return J({ results: await search(env, body.q) }, 200, h);
      if (path === "/check") return J({ status: await check(Array.isArray(body.urls) ? body.urls.map(String) : []) }, 200, h);
      if (path === "/chat") return J(await chat(env, body), 200, h);
      if (path === "/groq") { if (!groqKey(env)) return J({ error: "worker needs GROQ_API_KEY" }, 500, h); return J(await groqProxy(env, body), 200, h); }
      if (path.startsWith("/user/") || path.startsWith("/cache/")) { const [o, st] = await users(env, path, body); return J(o, st || 200, h); }
      if (path === "/ics/put") { if (!env.CACHE) return J({ error: "no storage" }, 503, h); const t = String(body.token || ""), ics = String(body.ics || "");
        if (!/^[a-z0-9]{20,40}$/.test(t) || !ics.startsWith("BEGIN:VCALENDAR") || ics.length > 400000) return J({ error: "bad calendar" }, 400, h);
        await env.CACHE.put("ics:" + t, ics, { expirationTtl: 400 * 86400 }); return J({ ok: true }, 200, h); }
      if (path === "/research") return J(await research(env, body), 200, h);
      if (path === "/find") { if (!groqKey(env)) return J({ error: "find needs GROQ_API_KEY" }, 404, h); return J(await find(env, body), 200, h); }
      return J({ error: "not found" }, 404, h);
    } catch (e) { return J({ error: String(e.message || e) }, 502, h); }
  },
};
