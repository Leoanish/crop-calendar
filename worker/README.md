# Search worker

A Cloudflare Worker that the Crop Calendar calls for live resource search. It keeps the search and model keys off the public page.

- `POST /search {q}`: web search through the Brave Search API, or a SearXNG instance
- `POST /chat {messages}`: any OpenAI-compatible model host (OpenRouter, Groq, Together, or your own vLLM server) running an open-weight model such as Llama 3.3 70B, Qwen 2.5 72B or Mistral Small
- `POST /check {urls}`: checks that each link still works

Only pages from `ALLOWED_ORIGIN` may call it.

## Deploy (about 10 minutes)

1. Get keys:
   - Brave Search API: https://brave.com/search/api/ (free plan: 2,000 queries a month)
   - OpenRouter (https://openrouter.ai/keys) or Groq (https://console.groq.com/keys)
2. Install Wrangler and log in:
   ```
   npm i -g wrangler
   wrangler login
   ```
3. In this folder, set the secrets:
   ```
   wrangler secret put BRAVE_KEY
   wrangler secret put LLM_KEY
   ```
4. Check `wrangler.toml`:
   - `ALLOWED_ORIGIN` must be your Pages address, e.g. `https://leoanish.github.io`
   - For Groq, set `LLM_BASE = "https://api.groq.com/openai/v1"` and `LLM_MODEL = "llama-3.3-70b-versatile"`
5. Deploy:
   ```
   wrangler deploy
   ```
6. Copy the `https://crop-calendar-worker.<you>.workers.dev` address into the calendar's Search engine settings, or into the `cc-worker` meta tag in `index.html`.

To use SearXNG instead of Brave, leave `BRAVE_KEY` unset and set `SEARXNG_URL`.

## Running everything locally instead

```
ollama pull qwen2.5:7b-instruct
OLLAMA_ORIGINS="https://leoanish.github.io" ollama serve
```

Run SearXNG with JSON output and CORS enabled (in `settings.yml`, add `json` under `search.formats`), then choose **Local (Ollama)** in the calendar. Links are not checked in this mode.
