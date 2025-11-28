// Simple Weather App
// 1) Get your API key from https://openweathermap.org/api
// 2) Replace the placeholder below.

const API_KEY = ""; // Leave empty for production; optionally set for localhost-only testing
const PROXY_URL = "/.netlify/functions/ow";

const $ = (sel) => document.querySelector(sel);
const statusEl = $("#status");
const resultEl = $("#result");
const cityInput = $("#city-input");
const vibesEl = $("#vibes");
const unitsBtnC = $("#units-c");
const unitsBtnF = $("#units-f");
const shareBtn = $("#share-btn");
const favBtn = $("#fav-btn");
const favWrap = $("#favorites-wrap");
const favContainer = $("#favorites");
const forecastWrap = $("#forecast");
const forecastList = $("#forecast-list");
const hourlyWrap = $("#hourly");
const hourlyCanvas = $("#hourly-canvas");
const tipsEl = $("#tips");
const windUnitEl = $("#wind-unit");

let chart; // Chart.js instance
let currentUnits = "metric"; // or 'imperial'
let lastCity = "";
let lastCoords = null;

// --- Lightweight utilities ---
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true; s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

let chartJsLoadingPromise = null;
function ensureChartJs() {
  if (typeof Chart !== 'undefined') return Promise.resolve();
  if (!chartJsLoadingPromise) {
    chartJsLoadingPromise = loadScript('https://cdn.jsdelivr.net/npm/chart.js');
  }
  return chartJsLoadingPromise;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
function cacheKey(url) { return `wx:cache:${currentUnits}:${url}`; }
function getCache(url) {
  try {
    const raw = localStorage.getItem(cacheKey(url));
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (Date.now() - obj.t > CACHE_TTL_MS) return null;
    return obj.d;
  } catch { return null; }
}
function setCache(url, data) {
  try { localStorage.setItem(cacheKey(url), JSON.stringify({ t: Date.now(), d: data })); } catch {}
}
async function cachedGetJson(url) {
  const c = getCache(url);
  if (c) return c;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed (${res.status} ${res.statusText})`);
  const data = await res.json();
  setCache(url, data);
  return data;
}

// Decide whether to use direct OpenWeather or proxy
function useDirect() {
  if (!API_KEY) return false;
  const h = location.hostname;
  if (!h) return false;
  if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1') return true;
  // RFC1918 private ranges and common local dev subnets
  if (/^192\.168\./.test(h)) return true;
  if (/^10\./.test(h)) return true;
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(h)) return true;
  return false;
}

function buildUrl(endpoint, params) {
  const map = { weather: 'weather', forecast: 'forecast', air: 'air_pollution' };
  const u = new URLSearchParams(params || {});
  if (useDirect()) {
    // direct to OpenWeather
    const path = map[endpoint];
    u.set('appid', API_KEY);
    const full = `https://api.openweathermap.org/data/2.5/${path}?${u.toString()}`;
    try { console.info('[WX] Mode: direct •', full); } catch {}
    return full;
  }
  // via Netlify Function
  u.set('endpoint', endpoint);
  const full = `${PROXY_URL}?${u.toString()}`;
  try { console.info('[WX] Mode: proxy •', full); } catch {}
  return full;
}

function setBodyTheme(theme) {
  document.body.classList.remove("theme-warm", "theme-cold", "theme-neutral");
  document.body.classList.add(theme);
}

function setThemeByTemp(tempC) {
  if (typeof tempC !== "number" || Number.isNaN(tempC)) {
    setBodyTheme("theme-neutral");
    return "neutral";
  }
  if (tempC >= 28) { setBodyTheme("theme-warm"); return "warm"; }
  if (tempC <= 12) { setBodyTheme("theme-cold"); return "cold"; }
  setBodyTheme("theme-neutral"); return "neutral";
}

function setVibes(tempC, desc) {
  if (!vibesEl) return;
  const mode = setThemeByTemp(tempC);
  vibesEl.classList.remove("warm", "cold", "neutral");
  vibesEl.classList.add(mode);
  let message = "Sky vibes engaged";
  if (mode === "warm") message = "Sunny sizzle mode ☀️ Stay hydrated";
  else if (mode === "cold") message = "Chill vibes ❄️ Bundle up";
  else message = "Balanced breeze 🌤️ Perfect for a stroll";
  if (typeof desc === "string" && desc.trim()) {
    message += ` • ${desc}`;
  }
  vibesEl.textContent = message;
}

function setStatus(msg, isError = false) {
  statusEl.textContent = msg || "";
  statusEl.classList.toggle("error", isError);
}

function setUnits(units) {
  currentUnits = units === "imperial" ? "imperial" : "metric";
  localStorage.setItem("wx:units", currentUnits);
  if (unitsBtnC && unitsBtnF) {
    const isC = currentUnits === "metric";
    unitsBtnC.setAttribute("aria-pressed", String(isC));
    unitsBtnF.setAttribute("aria-pressed", String(!isC));
  }
  if (windUnitEl) windUnitEl.textContent = currentUnits === "imperial" ? "mph" : "m/s";
}

function fmtTime(ts, tzOffsetSec) {
  try {
    const date = new Date((ts + tzOffsetSec) * 1000);
    return date.toUTCString().match(/\d{2}:\d{2}/)[0];
  } catch { return "—"; }
}

function kmhFromMs(ms) { return Math.round(ms * 3.6); }
function mphFromMs(ms) { return Math.round(ms * 2.23694); }

function buildTips(tempC, windMs, desc, aqi) {
  const tips = [];
  if (tempC >= 30) tips.push("Stay hydrated and seek shade.");
  else if (tempC <= 5) tips.push("Wear layers and a warm jacket.");
  if (windMs >= 8) tips.push("It's breezy—secure hats/umbrellas.");
  if (/rain|drizzle/i.test(desc || "")) tips.push("Carry a raincoat or umbrella.");
  if (/snow/i.test(desc || "")) tips.push("Watch for slippery roads.");
  if (typeof aqi === "number") {
    if (aqi >= 4) tips.push("Air quality is poor—consider a mask and limit outdoor time.");
    else if (aqi === 3) tips.push("Moderate AQI—sensitive groups take care.");
  }
  return tips;
}

function renderWeather(data) {
  $("#city-name").textContent = `${data.name}, ${data.sys?.country ?? ""}`;
  const t = Math.round(data.main.temp);
  $("#temp").textContent = `${t}°${currentUnits === 'imperial' ? 'F' : 'C'}`;
  $("#desc").textContent = data.weather?.[0]?.description ?? "";
  $("#humidity").textContent = data.main.humidity;
  // Display wind per selected units
  let windDisp = data.wind.speed;
  if (currentUnits === "metric") windDisp = Math.round(windDisp);
  $("#wind").textContent = currentUnits === "imperial" ? Math.round(windDisp) : windDisp;
  const icon = data.weather?.[0]?.icon;
  const iconEl = $("#icon");
  if (icon) {
    iconEl.src = `https://openweathermap.org/img/wn/${icon}@2x.png`;
    iconEl.alt = data.weather?.[0]?.main ?? "";
  } else {
    iconEl.removeAttribute("src");
    iconEl.alt = "";
  }
  setVibes(t, data.weather?.[0]?.main || data.weather?.[0]?.description || "");
  resultEl.classList.remove("hidden");

  // Sunrise/Sunset
  $("#sunrise").textContent = fmtTime(data.sys.sunrise, data.timezone ?? 0);
  $("#sunset").textContent = fmtTime(data.sys.sunset, data.timezone ?? 0);

  // Tips
  const tempC = currentUnits === "imperial" ? Math.round((t - 32) * 5/9) : t;
  const windMs = currentUnits === "imperial" ? (data.wind.speed / 2.23694) : data.wind.speed;
  const tips = buildTips(tempC, windMs, data.weather?.[0]?.description, undefined);
  if (tipsEl) {
    tipsEl.innerHTML = tips.map(x => `<div class="chip">${x}</div>`).join("");
    tipsEl.classList.toggle("hidden", tips.length === 0);
  }

  // Save coords and city, then fetch extras
  lastCoords = { lat: data.coord.lat, lon: data.coord.lon, tz: data.timezone ?? 0 };
  localStorage.setItem("wx:lastCity", data.name);
  lastCity = data.name;
  updateFavButton(lastCity);
  fetchAQI(lastCoords.lat, lastCoords.lon);
  fetchForecast(lastCoords.lat, lastCoords.lon);
}

async function fetchWeatherByCity(city) {
  setStatus("Loading...");
  resultEl.classList.add("hidden");
  if (vibesEl) { vibesEl.textContent = "Fetching sky vibes…"; vibesEl.classList.remove("warm", "cold", "neutral"); }
  try {
    const url = buildUrl('weather', { q: city, units: currentUnits });
    const data = await cachedGetJson(url);
    renderWeather(data);
    setStatus("");
  } catch (err) {
    console.error(err);
    setStatus(err.message || "Something went wrong", true);
  }
}

async function fetchWeatherByCoords(lat, lon) {
  setStatus("Loading...");
  resultEl.classList.add("hidden");
  if (vibesEl) { vibesEl.textContent = "Fetching sky vibes…"; vibesEl.classList.remove("warm", "cold", "neutral"); }
  try {
    const url = buildUrl('weather', { lat, lon, units: currentUnits });
    const data = await cachedGetJson(url);
    renderWeather(data);
    setStatus("");
  } catch (err) {
    console.error(err);
    setStatus(err.message || "Something went wrong", true);
  }
}

async function fetchAQI(lat, lon) {
  try {
    const url = buildUrl('air', { lat, lon });
    const data = await cachedGetJson(url);
    const aqi = data?.list?.[0]?.main?.aqi; // 1..5
    if ($("#aqi")) $("#aqi").textContent = aqi ?? "—";
    // Update tips with AQI
    if (lastCoords) {
      const tempC = Number($("#temp").textContent.replace(/°C|°F/g, ""));
      const tC = currentUnits === "imperial" ? Math.round((tempC - 32) * 5/9) : tempC;
      const wind = parseFloat($("#wind").textContent) || 0;
      const windMs = currentUnits === "imperial" ? (wind / 2.23694) : wind;
      const tips = buildTips(tC, windMs, $("#desc").textContent, aqi);
      if (tipsEl) {
        tipsEl.innerHTML = tips.map(x => `<div class="chip">${x}</div>`).join("");
        tipsEl.classList.toggle("hidden", tips.length === 0);
      }
    }
  } catch (e) {
    console.warn(e);
  }
}

async function fetchForecast(lat, lon) {
  try {
    const url = buildUrl('forecast', { lat, lon, units: currentUnits });
    const data = await cachedGetJson(url);
    renderForecast(data);
    await renderHourlyChart(data);
  } catch (e) {
    console.warn(e);
  }
}

function renderForecast(data) {
  if (!forecastWrap || !forecastList) return;
  const byDay = new Map();
  for (const item of data.list) {
    const dt = new Date(item.dt * 1000);
    const dayKey = dt.toISOString().split("T")[0];
    // Pick midday-ish sample
    const hour = dt.getUTCHours();
    const prev = byDay.get(dayKey);
    const weight = Math.abs(hour - 12);
    if (!prev || weight < prev.weight) {
      byDay.set(dayKey, { item, weight });
    }
  }
  const days = Array.from(byDay.entries()).slice(0, 5);
  forecastList.innerHTML = days.map(([key, v]) => {
    const it = v.item;
    const date = new Date(it.dt * 1000);
    const label = date.toLocaleDateString(undefined, { weekday: "short" });
    const icon = it.weather?.[0]?.icon;
    const t = Math.round(it.main.temp);
    return `<div class="forecast-day card glass"><div class="fd-w">${label}</div><img src="https://openweathermap.org/img/wn/${icon}.png" alt=""/><div class="fd-t">${t}°${currentUnits === 'imperial' ? 'F' : 'C'}</div></div>`;
  }).join("");
  forecastWrap.classList.remove("hidden");
}

async function renderHourlyChart(data) {
  if (!hourlyWrap || !hourlyCanvas) return;
  await ensureChartJs();
  const pts = data.list.slice(0, 12);
  const labels = pts.map(p => new Date(p.dt * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const temps = pts.map(p => Math.round(p.main.temp));
  if (chart) chart.destroy();
  chart = new Chart(hourlyCanvas.getContext('2d'), {
    type: 'line',
    data: { labels, datasets: [{ label: 'Temp', data: temps, borderColor: getComputedStyle(document.body).getPropertyValue('--accent').trim(), tension: 0.35, pointRadius: 2 }] },
    options: { plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { grid: { color: 'rgba(255,255,255,0.06)' } } }, responsive: true, maintainAspectRatio: false }
  });
  hourlyWrap.classList.remove("hidden");
}

function loadFavorites() {
  try {
    const raw = localStorage.getItem('wx:favs');
    const favs = raw ? JSON.parse(raw) : [];
    renderFavorites(favs);
    return favs;
  } catch { return []; }
}

function saveFavorites(favs) { localStorage.setItem('wx:favs', JSON.stringify(favs)); }

function renderFavorites(favs) {
  if (!favWrap || !favContainer) return;
  favWrap.classList.toggle('hidden', favs.length === 0);
  favContainer.innerHTML = favs.map(c => `<button class="chip" data-city="${c}">${c} ✕</button>`).join('');
  // Click to search or remove with middle-click/right-click
  favContainer.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const city = btn.getAttribute('data-city');
      if (!city) return;
      cityInput.value = city;
      fetchWeatherByCity(city);
    });
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const city = btn.getAttribute('data-city');
      const favs = loadFavorites().filter(x => x !== city);
      saveFavorites(favs);
      renderFavorites(favs);
    });
  });
}

function updateFavButton(city) {
  if (!favBtn) return;
  const favs = loadFavorites();
  const isFav = favs.includes(city);
  favBtn.textContent = isFav ? '⭐ Favorited' : '⭐ Add Favorite';
}

// Event listeners
$("#search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const city = cityInput.value.trim();
  if (!city) return;
  fetchWeatherByCity(city);
});

$("#loc-btn").addEventListener("click", () => {
  if (!navigator.geolocation) {
    setStatus("Geolocation is not supported by your browser.", true);
    return;
  }
  setStatus("Getting location...");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      fetchWeatherByCoords(latitude, longitude);
    },
    (err) => setStatus(err.message || "Failed to get location", true),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
});

// Default theme on load
setBodyTheme("theme-neutral");

// Units toggle
if (unitsBtnC && unitsBtnF) {
  unitsBtnC.addEventListener('click', () => { setUnits('metric'); if (lastCity) fetchWeatherByCity(lastCity); else if (lastCoords) fetchWeatherByCoords(lastCoords.lat, lastCoords.lon); });
  unitsBtnF.addEventListener('click', () => { setUnits('imperial'); if (lastCity) fetchWeatherByCity(lastCity); else if (lastCoords) fetchWeatherByCoords(lastCoords.lat, lastCoords.lon); });
}

// Share
if (shareBtn) {
  shareBtn.addEventListener('click', async () => {
    const params = new URLSearchParams();
    if (lastCity) params.set('q', lastCity);
    params.set('units', currentUnits);
    const url = `${location.origin}${location.pathname}?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus('Link copied to clipboard');
    } catch {
      setStatus(url);
    }
  });
}

// Favorite button
if (favBtn) {
  favBtn.addEventListener('click', () => {
    if (!lastCity) return;
    const favs = loadFavorites();
    const idx = favs.indexOf(lastCity);
    if (idx === -1) favs.push(lastCity); else favs.splice(idx, 1);
    saveFavorites(favs);
    renderFavorites(favs);
    updateFavButton(lastCity);
  });
}

// Restore settings and deep links
(function initFromStorageAndURL(){
  const savedUnits = localStorage.getItem('wx:units');
  if (savedUnits) setUnits(savedUnits);
  else setUnits('metric');
  const url = new URL(location.href);
  const q = url.searchParams.get('q');
  const u = url.searchParams.get('units');
  if (u) setUnits(u);
  const favs = loadFavorites();
  if (q) { cityInput.value = q; fetchWeatherByCity(q); }
  else {
    const lc = localStorage.getItem('wx:lastCity');
    if (lc) { cityInput.value = lc; fetchWeatherByCity(lc); }
  }
})();

// Register/Unregister Service Worker depending on environment
if ('serviceWorker' in navigator) {
  if (useDirect()) {
    // Local dev with direct API: avoid SW interfering with localhost testing
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister().catch(() => {}));
    });
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('SW reg failed', e));
    });
  }
}
