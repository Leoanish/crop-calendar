# Crop Calendar

A stage-by-stage crop calendar for Georgia and Nebraska growers and agriculture students. It shows when each stage and job is likely, using real station weather, heat units and Extension rule packs.

**Live site:** https://leoanish.github.io/crop-calendar/

## What it does

- Month, week, season and year views of crop stages and jobs, driven by heat units from NOAA station weather
- Spray check with a 7-day best-day pick, and live best hours from the weather.gov hourly forecast
- Morning brief, alerts, disease, insect, frost, replant, drydown and hybrid tools
- Field journal (notes, applications, scouting, stages seen, photos, costs) with product presets
- Quiz with stage ID, progress tracking and a season wrap-up report
- Resources: live web search for Extension and agency resources, picked by an open-weight model, with every link checked
- English, Spanish and Portuguese

Everything you enter stays in your browser (localStorage). Nothing is sent anywhere except the searches you run.

## Run it locally

It's a static site with no build step:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Any crop, anywhere

Set up a field anywhere in the world: search a town or region, or type latitude and longitude. Weather comes from [Open-Meteo](https://open-meteo.com) (10 years of daily records plus a 16-day forecast, no key). Type any crop: an open-weight model on Groq reads research papers (OpenAlex) and extension or ministry guides (Groq browser search), then builds the stages, jobs and planting window for that place. Every item links to the source it came from, or is marked as the model's estimate.

## Live resource search

Search needs a small backend so API keys stay private. Two options:

1. **Hosted worker with Groq (recommended):** deploy `worker/` to Cloudflare Workers (free tier) with a Groq key. GPT-OSS on Groq browses the web itself, picks Extension and agency pages, and the worker checks every link. See [worker/README.md](worker/README.md). Then either paste the worker URL in Learn → Resources → Search engine, or put it in `index.html`:
   `<meta name="cc-worker" content="https://crop-calendar-worker.<you>.workers.dev">`
2. **Own Groq key:** paste a free Groq key in the same panel. It stays in your browser and goes only to Groq (same as the Cotton × ENSO Explorer's chat). Links aren't checked in this mode.
3. **Local:** run Ollama and SearXNG on your own computer, then choose "Local (Ollama)" in the same panel.

## Data sources

Weather: NOAA GHCN-Daily station records and weather.gov forecasts. Stage and job timing: University of Georgia and University of Nebraska–Lincoln Extension publications, cited inside the app. Timings marked as Claude's estimate are model-based and should be checked against current Extension guidance.
