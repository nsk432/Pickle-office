// 🌤️ 오늘 날씨 — Open-Meteo(무료·키 없음)에서 파주 날씨만 아주 작게 받아 옵니다.
// 30분 캐시 · 실패하면 아무것도 보여 주지 않습니다 (오프라인에서도 앱은 그대로).
const KEY = "wb.wx.v1";
const CACHE_MS = 30 * 60 * 1000;
const LAT = 37.7595;   // 파주시청 근처
const LON = 126.7799;

const WMO = {
  0: ["☀️", "맑음"], 1: ["🌤️", "대체로 맑음"], 2: ["⛅", "구름 조금"], 3: ["☁️", "흐림"],
  45: ["🌫️", "안개"], 48: ["🌫️", "안개"],
  51: ["🌦️", "약한 이슬비"], 53: ["🌦️", "이슬비"], 55: ["🌧️", "이슬비"],
  56: ["🌧️", "언 이슬비"], 57: ["🌧️", "언 이슬비"],
  61: ["🌧️", "약한 비"], 63: ["🌧️", "비"], 65: ["🌧️", "강한 비"],
  66: ["🌧️", "언 비"], 67: ["🌧️", "언 비"],
  71: ["🌨️", "약한 눈"], 73: ["🌨️", "눈"], 75: ["❄️", "많은 눈"], 77: ["🌨️", "눈"],
  80: ["🌦️", "소나기"], 81: ["🌧️", "소나기"], 82: ["⛈️", "강한 소나기"],
  85: ["🌨️", "소나기 눈"], 86: ["❄️", "많은 눈"],
  95: ["⛈️", "천둥번개"], 96: ["⛈️", "우박"], 99: ["⛈️", "우박"],
};

export function wxIcon(code) { return (WMO[code] || ["🌡️", "날씨"])[0]; }
export function wxText(code) { return (WMO[code] || ["", "—"])[1]; }

function readCache() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (d && Date.now() - (d.at || 0) < CACHE_MS) return d;
  } catch (e) { /* noop */ }
  return null;
}

export async function getWeather() {
  const cached = readCache();
  if (cached) return cached;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}`
      + "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max"
      + "&timezone=Asia%2FSeoul&forecast_days=1";
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const j = await res.json();
    const d = {
      at: Date.now(),
      t: j.current?.temperature_2m,
      code: j.current?.weather_code,
      tmax: j.daily?.temperature_2m_max?.[0],
      tmin: j.daily?.temperature_2m_min?.[0],
      pop: j.daily?.precipitation_probability_max?.[0],
    };
    if (d.t === undefined || d.t === null) return null;
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* noop */ }
    return d;
  } catch (e) {
    return null;
  }
}

/** node 안에 날씨 칩을 그립니다. 실패하면 숨깁니다.
 *  label: 앞에 붙일 지역 이름(거실 보드: "파주"), forcePop: 강수확률을 항상 함께 */
export async function paint(node, { compact = false, label = "", forcePop = false } = {}) {
  if (!node) return;
  const opts = { compact, label, forcePop };
  const d = readCache();
  if (d) paintNow(node, d, opts);
  const fresh = await getWeather();
  if (fresh && node.isConnected) paintNow(node, fresh, opts);
}

function paintNow(node, d, { compact = false, label = "", forcePop = false } = {}) {
  const ic = wxIcon(d.code);
  const t = Math.round(Number(d.t));
  const pop = Number(d.pop);
  node.classList.remove("hidden");
  node.innerHTML = "";
  node.append(
    document.createTextNode(`${ic} ${label ? label + " " : ""}${t}°`),
  );
  if (Number.isFinite(pop) && (forcePop || (!compact && pop >= 30))) {
    node.append(document.createTextNode(` ☔${pop}%`));
  }
  const bits = [wxText(d.code)];
  if (d.tmax !== undefined) bits.push(`최고 ${Math.round(d.tmax)}°`);
  if (d.tmin !== undefined) bits.push(`최저 ${Math.round(d.tmin)}°`);
  if (Number.isFinite(pop)) bits.push(`강수 ${pop}%`);
  node.title = bits.join(" · ");
}
