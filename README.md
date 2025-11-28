# Simple Weather Web App

A minimal, static weather app using the OpenWeatherMap API. Search by city name or use your current location.

## Setup

1. Sign up at https://openweathermap.org/ and create an API key.
2. Open `weather.js` and replace:
   ```js
   const API_KEY = "YOUR_OPENWEATHERMAP_API_KEY";
   ```
   with your actual key.

## Run locally

- Open `weather.html` in your browser (double-click it) — no server required.
- Optionally, serve the folder with any static server for best results.

## Usage

- Type a city (e.g., `London`) and click Search.
- Or click "Use my location" to fetch weather via GPS.

## Notes

- Units are metric (°C, m/s). Adjust in `weather.js` by changing the `units` query param.
- Icons and data provided by OpenWeatherMap.

## Troubleshooting

- If you see "Add your OpenWeatherMap API key" in the status area, set your key in `weather.js`.
- If geolocation fails, your browser may block it for local files. Try running a local server or use city search.
- If you get 401 errors, your API key may be invalid or not yet active (can take a few minutes after creation).

---

# Deploy-ready Setup (Proxy + PWA + CI)

This project has been upgraded to be deployable with a serverless proxy, PWA, offline support, and CI checks.

## Local development

Option A (simple server, direct API – only for localhost):

```
python -m http.server 8080
# then open http://localhost:8080/weather.html
```

To use direct API locally, set `API_KEY` in `weather.js` (do not commit this key).

Option B (Netlify Dev with functions):

```
npm i -g netlify-cli
netlify login
netlify env:set OPENWEATHER_API_KEY <YOUR_KEY>
netlify dev -p 8888
# then open http://localhost:8888/weather.html
```

## Production deployment (Netlify)

1. Push the project to GitHub.
2. In Netlify → Add new site → Import from Git → select repo.
3. Build command: (leave empty). Publish directory: `.`
4. Site settings → Environment variables:
   - `OPENWEATHER_API_KEY = <YOUR_KEY>`
5. Deploy.

The app uses the Netlify Function proxy at `/.netlify/functions/ow`, so your API key is not exposed to the browser.

## PWA & offline

- `manifest.webmanifest` and `sw.js` are included. The Service Worker caches HTML, assets, and API calls.
- An `offline.html` fallback is provided.

## CI (GitHub Actions)

- `.github/workflows/CI` runs Lighthouse with budgets and a link checker on pushes/PRs.
- Optionally trigger Netlify deploy after CI by adding a `NETLIFY_BUILD_HOOK` secret.

## Security notes

- Do not commit your OpenWeather API key. Use the serverless proxy via env vars in production.
- CSP and other security headers are configured in `netlify.toml`.
