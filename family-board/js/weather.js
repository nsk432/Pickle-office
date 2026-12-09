// 🌤️ 오늘 날씨 — 이 기기의 현재 위치(GPS)에 맞춰 아주 작게 받아 옵니다.
//   위치   : navigator.geolocation (30분 캐시 · 위치가 바뀌면 그 위치로)
//   지역명 : BigDataCloud 역지오코딩(무료·키 없음, 실패하면 OpenStreetMap Nominatim)
//   날씨   : Open-Meteo(무료·키 없음)
// 위치 권한이 없거나 거부되면 파주 같은 고정 지역을 대신 띄우지 않고
// 날씨 영역을 통째로 숨깁니다(오프라인에서도 앱은 그대로).
const KEY = "wb.wx.v2";
const POS_KEY = "wb.pos.v1";
const CACHE_MS = 30 * 60 * 1000;   // 날씨 캐시
const POS_MS = 30 * 60 * 1000;     // 위치 캐시
const RETRY_MS = 5 * 60 * 1000;    // 위치를 못 받았을 때 다시 시도하기까지
const NOMINATIM_GAP_MS = 1200;     // Nominatim 이용 규칙: 초당 1회 이하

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

/* ───────── 이 기기의 현재 위치 ───────── */

let posDenied = false;      // 이번 실행에서 권한이 거부됨 → 다시 묻지 않고 숨김
let posUnsupported = false; // 브라우저가 위치를 지원하지 않음
let posFailAt = 0;          // 일시적 실패(시간 초과 등) 후 재시도 시각
let posNow = null;          // 마지막으로 확인한 위치
let posInflight = null;

function savedPos() {
  try {
    const d = JSON.parse(localStorage.getItem(POS_KEY) || "null");
    if (d && Number.isFinite(d.lat) && Number.isFinite(d.lon) && Date.now() - (d.at || 0) < POS_MS) return d;
  } catch (e) { /* noop */ }
  return null;
}

function storePos(pos) {
  try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (e) { /* noop */ }
}

/** 이 기기의 현재 위치 {lat, lon, at}. 권한 거부·미지원이면 null. */
export async function getPosition() {
  if (posUnsupported || posDenied) return null;
  if (posNow && Date.now() - posNow.at < POS_MS) return posNow;
  if (posFailAt && Date.now() - posFailAt < RETRY_MS) return savedPos();
  if (posInflight) return posInflight;

  if (typeof navigator === "undefined" || !navigator.geolocation) {
    posUnsupported = true;
    return null;
  }
  // 이미 거부된 기록이 있으면 권한 창을 다시 띄우지 않습니다.
  try {
    const st = await navigator.permissions?.query?.({ name: "geolocation" });
    if (st && st.state === "denied") { posDenied = true; return null; }
  } catch (e) { /* 권한 API가 없으면 그냥 시도 */ }

  const pending = new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; posInflight = null; resolve(v); } };
    const timer = setTimeout(() => finish(savedPos()), 12000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        clearTimeout(timer);
        posFailAt = 0;
        posNow = {
          lat: p.coords.latitude,
          lon: p.coords.longitude,
          acc: Math.round(p.coords.accuracy || 0),
          at: Date.now(),
        };
        storePos(posNow);
        finish(posNow);
      },
      (err) => {
        clearTimeout(timer);
        if (err && err.code === 1) posDenied = true;       // PERMISSION_DENIED
        else posFailAt = Date.now();                        // TIMEOUT / UNAVAILABLE
        finish(savedPos());
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: POS_MS },
    );
  });
  posInflight = pending;
  return pending;
}

/** 권한을 포기했는지(숨김 상태인지) 알려 줍니다. */
export function isHiddenState() { return posDenied || posUnsupported; }

/* ───────── 좌표 → 지역 이름(무료·키 없음) ───────── */

const areaKey = (lat, lon) => `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
const geoMemory = new Map();
let lastNominatimAt = 0;

const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

/** 동네(동/읍/면)를 우선, 없으면 시/군/구. 둘 다 없으면 "" */
function pickName(bits) {
  const list = bits.map(clean).filter(Boolean);
  const dong = list.find((v) => /(동|읍|면|리|가)$/.test(v));
  return dong || list[0] || "";
}

async function regionName(lat, lon) {
  const key = areaKey(lat, lon);
  if (geoMemory.has(key)) return geoMemory.get(key);

  let out = null;

  // 1) BigDataCloud — CORS 열려 있고 키가 필요 없습니다.
  try {
    const u = "https://api.bigdatacloud.net/data/reverse-geocode-client"
      + `?latitude=${lat}&longitude=${lon}&localityLanguage=ko`;
    const res = await fetch(u, { cache: "no-store" });
    if (res.ok) {
      const j = await res.json();
      const city = clean(j.city || j.principalSubdivision);
      const dong = clean(j.locality);
      const name = pickName([dong, city]);
      if (name) out = { name, full: [city, dong].filter((v, i, a) => v && a.indexOf(v) === i).join(" ") };
    }
  } catch (e) { /* 다음 방법으로 */ }

  // 2) OpenStreetMap Nominatim — 초당 1회 제한을 지켜 한 번만 더 시도합니다.
  if (!out) {
    const wait = lastNominatimAt + NOMINATIM_GAP_MS - Date.now();
    try {
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastNominatimAt = Date.now();
      const u = "https://nominatim.openstreetmap.org/reverse"
        + `?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14&accept-language=ko`;
      const res = await fetch(u, { cache: "no-store" });
      if (res.ok) {
        const j = await res.json();
        const a = j.address || {};
        const name = pickName([a.suburb, a.quarter, a.town, a.village, a.city_district, a.borough, a.city, a.county]);
        const parent = clean(a.city || a.province || a.county);
        if (name) out = { name, full: [parent, name].filter((v, i, arr) => v && arr.indexOf(v) === i).join(" ") };
      }
    } catch (e) { /* 지역명 없이 날씨만 */ }
  }

  geoMemory.set(key, out);
  return out;
}

/* ───────── 현재 위치의 날씨(Open-Meteo) ───────── */

function readCache(pos) {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!d || Date.now() - (d.at || 0) >= CACHE_MS) return null;
    if (pos && d.key !== areaKey(pos.lat, pos.lon)) return null;   // 다른 지역이면 다시 받기
    return d;
  } catch (e) { /* noop */ }
  return null;
}

async function fetchWeather(lat, lon) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
      + "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max"
      + "&timezone=auto&forecast_days=1";
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const j = await res.json();
    const t = j.current?.temperature_2m;
    if (t === undefined || t === null) return null;
    return {
      t,
      code: j.current?.weather_code,
      tmax: j.daily?.temperature_2m_max?.[0],
      tmin: j.daily?.temperature_2m_min?.[0],
      pop: j.daily?.precipitation_probability_max?.[0],
    };
  } catch (e) {
    return null;
  }
}

/** 위치 기준 날씨+지역명. 캐시가 있으면 그대로, 없으면 받아 옵니다. */
async function loadWeather(pos) {
  const cached = readCache(pos);
  if (cached) return cached;

  const wx = await fetchWeather(pos.lat, pos.lon);
  if (!wx) return null;
  const geo = await regionName(pos.lat, pos.lon);

  const d = {
    at: Date.now(),
    key: areaKey(pos.lat, pos.lon),
    lat: pos.lat,
    lon: pos.lon,
    name: geo?.name || "",
    full: geo?.full || "",
    ...wx,
  };
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* noop */ }
  return d;
}

/* ───────── 그리기 ───────── */

function hide(node) {
  if (!node) return;
  node.classList.add("hidden");
  node.innerHTML = "";
  node.removeAttribute("title");
}

/** node 안에 날씨 칩을 그립니다.
 *  위치 권한이 없거나 날씨를 못 받으면 영역을 숨깁니다.
 *  label 옵션은 더 이상 쓰지 않습니다 — 표시 지역은 GPS로 얻은 실제 지역명입니다.
 *  forcePop: 강수확률을 항상 함께 표시(거실 보드) */
export async function paint(node, { compact = false, forcePop = false } = {}) {
  if (!node) return false;
  const opts = { compact, forcePop };
  const pos = await getPosition();
  if (!pos) { hide(node); return false; }

  const cached = readCache(pos);
  if (cached && node.isConnected) paintNow(node, cached, opts);

  const fresh = cached || await loadWeather(pos);
  if (!fresh) { if (!cached) hide(node); return false; }
  if (node.isConnected) paintNow(node, fresh, opts);
  return true;
}

function paintNow(node, d, { compact = false, forcePop = false } = {}) {
  const ic = wxIcon(d.code);
  const t = Math.round(Number(d.t));
  if (!Number.isFinite(t)) { hide(node); return; }
  const pop = Number(d.pop);
  const area = d.name || "";   // 지역명을 못 받으면 아이콘·기온만

  node.classList.remove("hidden");
  node.innerHTML = "";
  node.append(document.createTextNode(`${ic} ${area ? area + " " : ""}${t}°`));
  if (Number.isFinite(pop) && (forcePop || (!compact && pop >= 30))) {
    node.append(document.createTextNode(` ☔${pop}%`));
  }
  const bits = [wxText(d.code)];
  if (d.tmax !== undefined) bits.push(`최고 ${Math.round(d.tmax)}°`);
  if (d.tmin !== undefined) bits.push(`최저 ${Math.round(d.tmin)}°`);
  if (Number.isFinite(pop)) bits.push(`강수 ${pop}%`);
  bits.push(d.full || area ? `현재 위치: ${d.full || area}` : "지금 있는 곳의 날씨");
  node.title = bits.join(" · ");
}
