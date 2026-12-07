# Search worker

A Cloudflare Worker that the Crop Calendar calls for live resource search. It keeps your keys off the public page. Only pages from `ALLOWED_ORIGIN` may call it.

- `POST /find {crop,state,county,topics}`: **Groq path (recommended).** GPT-OSS on Groq browses the web itself with Groq's built-in `browser_search` tool, opens the pages, and returns Extension and agency resources. The worker then checks every link and drops dead ones. No search key needed.
- `POST /search {q}` + `POST /chat {messages}`: older path. Brave Search or SearXNG finds pages, and a model picks from them. Used only when `GROQ_KEY` is not set.
- `POST /check {urls}`: checks that each link still works.
- `GET /`: status, e.g. `{"ok":true,"find":true}`.

## Which Groq model

| Model | Use it for | Free tier (approx.) |
|---|---|---|
| `openai/gpt-oss-120b` | Default. Best at browsing and picking sources. | 1,000 requests/day, 8K tokens/min |
| `openai/gpt-oss-20b` | Faster and lighter; switch to it if you see "rate limit" errors | similar daily cap, more headroom per minute |
| `llama-3.3-70b-versatile` | Good for `/chat` only. Has no built-in browsing. | 1,000 requests/day, 12K tokens/min |

Browsing pulls page text into the prompt, so one `/find` can use several thousand tokens. On the free tier that means roughly one search per minute. The KV cache below makes repeat searches (same crop, state, county, topics) free for 7 days. Groq's paid Developer plan raises the per-minute limit a lot if a class starts using it at once.

Groq's older `compound` systems were retired in September 2026, so this uses GPT-OSS with `browser_search` instead.

## Deploy (about 10 minutes)

1. Create a Groq key at https://console.groq.com/keys
2. Install Wrangler and log in (Node 18+):
   ```
   npm i -g wrangler
   wrangler login
   ```
3. In this `worker/` folder, add the key as a secret (it is stored by Cloudflare, never in the repo):
   ```
   wrangler secret put GROQ_KEY
   ```
4. Optional but recommended, the cache:
   ```
   wrangler kv namespace create CACHE
   ```
   Paste the id it prints into the `[[kv_namespaces]]` block at the bottom of `wrangler.toml` and uncomment it.
5. Check `ALLOWED_ORIGIN` in `wrangler.toml` is your Pages address (`https://leoanish.github.io`).
6. Deploy:
   ```
   wrangler deploy
   ```
7. Open the printed `https://crop-calendar-worker.<you>.workers.dev` address in a browser. It should say `"find":true`.
8. In the calendar: Learn → Resources → Search engine → Hosted worker, paste that address, Save, then Test connection. Or put it in the `cc-worker` meta tag in `index.html` so everyone gets it.

To change model, set `GROQ_MODEL` in `wrangler.toml` and run `wrangler deploy` again.

## Without Groq

Leave `GROQ_KEY` unset and set `BRAVE_KEY` (https://brave.com/search/api/) plus `LLM_KEY`/`LLM_BASE`/`LLM_MODEL` for any OpenAI-compatible host, or `SEARXNG_URL` instead of Brave.

## Running everything locally instead

```
ollama pull qwen2.5:7b-instruct
OLLAMA_ORIGINS="https://leoanish.github.io" ollama serve
```

Run SearXNG with JSON output and CORS enabled (in `settings.yml`, add `json` under `search.formats`), then choose **Local (Ollama)** in the calendar. Links are not checked in this mode.
