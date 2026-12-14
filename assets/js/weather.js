// Live Harbor Telemetry for Lake Rajgrodzkie (53.7390 N, 22.6994 E)
// Fetches real-time wind, gusts, direction, air temperature & pressure from Open-Meteo
// Graceful static fallback if offline or blocked.

const LAT = 53.739;
const LON = 22.6994;
const API_URL =
  `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
  `&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure,weather_code` +
  `&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
  `&wind_speed_unit=ms&forecast_days=2&timezone=Europe%2FWarsaw`;

const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

function degToCompass(deg) {
  return DIRS[Math.round(((deg % 360) / 22.5)) % 16];
}

function msToBeaufort(ms) {
  const thresholds = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  let bft = 0;
  for (let i = 0; i < thresholds.length; i++) {
    if (ms >= thresholds[i]) bft = i + 1;
  }
  return bft;
}

function sailingAdvisory(bft) {
  if (bft <= 1) return "Flauta / bardzo słaby wiatr — idealnie na SUP, kajaki i rekreację";
  if (bft <= 3) return "Łagodny wiatr żeglarski — świetne warunki szkoleniowe i rodzinne";
  if (bft <= 5) return "Żwawy wiatr — bardzo dobre warunki regatowe i dla doświadczonych załóg";
  return "Silny wiatr — zalecana ostrożność i asekuracja portowa";
}

function renderWeather(data) {
  const cur = data?.current;
  if (!cur) return;

  const temp = Math.round(cur.temperature_2m);
  const windMs = Number(cur.wind_speed_10m);
  const windKt = (windMs * 1.94384).toFixed(1);
  const gustMs = Number(cur.wind_gusts_10m);
  const dir = degToCompass(cur.wind_direction_10m);
  const bft = msToBeaufort(windMs);
  const pressure = Math.round(cur.surface_pressure);

  // Header telemetry bar summary
  for (const el of document.querySelectorAll("[data-weather-bar]")) {
    el.textContent = `Rajgród teraz: ${temp}°C · wiatr ${windMs.toFixed(1)} m/s (${bft} Bft, ${dir}) · ${pressure} hPa`;
  }

  // Detailed dashboard metrics (homepage + kamery-pogoda.html)
  const setText = (sel, val) => {
    document.querySelectorAll(sel).forEach((el) => {
      el.textContent = val;
    });
  };

  setText("[data-w-wind]", `${windMs.toFixed(1)} m/s`);
  setText("[data-w-wind-sub]", `${windKt} kt · ${bft} °B (${dir})`);
  setText("[data-w-gust]", `${gustMs.toFixed(1)} m/s`);
  setText("[data-w-gust-sub]", `Kierunek ${Math.round(cur.wind_direction_10m)}° (${dir})`);
  setText("[data-w-temp]", `${temp}°C`);
  setText("[data-w-temp-sub]", "Jezioro Rajgrodzkie");
  setText("[data-w-pressure]", `${pressure} hPa`);
  setText("[data-w-pressure-sub]", sailingAdvisory(bft));

  // Optional 24h forecast table on kamery-pogoda.html
  const tbody = document.querySelector("[data-forecast-rows]");
  if (tbody && data.hourly?.time) {
    const now = Date.now();
    const rows = [];
    for (let i = 0; i < data.hourly.time.length && rows.length < 8; i++) {
      const ts = new Date(data.hourly.time[i]).getTime();
      if (ts < now - 1800_000) continue;
      // Show every 3 hours
      const hour = new Date(ts).getHours();
      if (rows.length > 0 && hour % 3 !== 0) continue;
      const w = Number(data.hourly.wind_speed_10m[i]);
      const g = Number(data.hourly.wind_gusts_10m[i]);
      const d = degToCompass(data.hourly.wind_direction_10m[i]);
      const t = Math.round(data.hourly.temperature_2m[i]);
      const b = msToBeaufort(w);
      const label = new Date(ts).toLocaleString("pl-PL", {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
      rows.push(
        `<tr><td class="mono">${label}</td><td class="num">${t}°C</td><td class="num">${w.toFixed(
          1
        )} m/s (${b} Bft)</td><td class="num">${g.toFixed(1)} m/s</td><td class="mono">${d}</td></tr>`
      );
    }
    if (rows.length) tbody.innerHTML = rows.join("");
  }
}

async function fetchHarborWeather() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(API_URL, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return;
    const data = await res.json();
    renderWeather(data);
  } catch {
    // Graceful static fallback already present in markup
  }
}

fetchHarborWeather();
