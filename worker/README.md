# Search worker

A Cloudflare Worker that the Crop Calendar calls for live resource search. It keeps your keys off the public page. Only pages from `ALLOWED_ORIGIN` may call it.

- `POST /groq {messages, browse, json}`: **what the calendar uses.** The page sends the prompt; the worker adds your key, picks the model (falling back from `gpt-oss-120b` to `gpt-oss-20b` on rate limits) and returns the answer. `browse:true` turns on Groq's built-in browser search. The calendar uses it to build a crop calendar for any crop at any place, and to find extension guides. Research papers come from OpenAlex directly, no key needed.
- `POST /find {crop,state,county,topics}`: older one-shot resource search, kept for compatibility. **Groq path (recommended).** GPT-OSS on Groq browses the web itself with Groq's built-in `browser_search` tool, opens the pages, and returns Extension and agency resources. The worker then checks every link and drops dead ones. No search key needed.
- `POST /search {q}` + `POST /chat {messages}`: older path. Brave Search or SearXNG finds pages, and a model picks from them. Used only when `GROQ_API_KEY` is not set.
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

## After pulling new code

Run `npx wrangler deploy` in this folder again so the worker has the newest endpoints. Your `GROQ_API_KEY` secret stays as it is.

## Deploy (about 10 minutes)

1. Create a Groq key at https://console.groq.com/keys
2. Log in to Cloudflare (Node 18+):
   ```
   npx wrangler login
   ```
3. In this `worker/` folder, deploy, then add the key as a secret (it is stored by Cloudflare, never in the repo). Same steps and secret name as the Cotton × ENSO Explorer's `chat-proxy/`, so you can reuse that Groq key:
   ```
   npx wrangler deploy
   npx wrangler secret put GROQ_API_KEY
   ```
4. Optional but recommended, the cache:
   ```
   npx wrangler kv namespace create CACHE
   ```
   Paste the id it prints into the `[[kv_namespaces]]` block at the bottom of `wrangler.toml` and uncomment it.
5. Check `ALLOWED_ORIGINS` in `wrangler.toml` is your Pages address (`https://leoanish.github.io`), then `npx wrangler deploy` again if you changed anything.
6. Open `https://crop-calendar-worker.<you>.workers.dev/health`. It should say `"keyConfigured": true`.
7. In the calendar: Learn → Resources → Search engine → Hosted worker, paste that address, Save, then Test connection. Or put it in the `cc-worker` meta tag in `index.html` so everyone gets it.

## Changing things later

| Want to… | Do this |
|---|---|
| Replace the key | `npx wrangler secret put GROQ_API_KEY` again |
| Use other models | edit `MODELS` in `wrangler.toml` (tried in order; the next is used when one is rate-limited), then `npx wrangler deploy` |
| Allow another site | add it to `ALLOWED_ORIGINS`, then `npx wrangler deploy` |
| Limit each visitor | uncomment `[[ratelimits]]` in `wrangler.toml` |
| Watch live logs | `npx wrangler tail` |

## Without the worker

Learn → Resources → Search engine → **Own Groq key** lets anyone paste their own Groq key. It is stored only in that browser and sent only to `api.groq.com`. Links can't be checked in this mode.

## Without Groq

Leave `GROQ_API_KEY` unset and set `BRAVE_KEY` (https://brave.com/search/api/) plus `LLM_KEY`/`LLM_BASE`/`LLM_MODEL` for any OpenAI-compatible host, or `SEARXNG_URL` instead of Brave.

## Running everything locally instead

```
ollama pull qwen2.5:7b-instruct
OLLAMA_ORIGINS="https://leoanish.github.io" ollama serve
```

Run SearXNG with JSON output and CORS enabled (in `settings.yml`, add `json` under `search.formats`), then choose **Local (Ollama)** in the calendar. Links are not checked in this mode.
