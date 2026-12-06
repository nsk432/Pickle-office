// 고정 대한민국 일러스트 지도 — 좌표 변환, 주요 지역 목록, 짧은 지역명 추출
// 경계 데이터: 통계청 SGIS 시·도 경계 단순화 (korea-map-paths.js)
import { MAP, INSET, PROVINCES, ULLEUNG, DOKDOS } from "./korea-map-paths.js";

export { MAP, INSET };

/* ── 좌표 ↔ SVG ── */
export function isInset(lat, lng) {
  return lat >= 36.9 && lng >= 130.35;
}

export function llToXY(lat, lng) {
  if (isInset(lat, lng)) {
    return {
      x: INSET.x + 8 + ((lng - INSET.lng0) / (INSET.lng1 - INSET.lng0)) * (INSET.w - 16),
      y: INSET.y + 12 + ((INSET.lat0 - lat) / (INSET.lat0 - INSET.lat1)) * (INSET.h - 26),
    };
  }
  return { x: (lng - MAP.lng0) * MAP.kx, y: (MAP.lat1 - lat) * MAP.ky };
}

export function xyToLL(x, y) {
  if (x >= INSET.x && x <= INSET.x + INSET.w && y >= INSET.y && y <= INSET.y + INSET.h) {
    return {
      lat: INSET.lat0 - ((y - INSET.y - 12) / (INSET.h - 26)) * (INSET.lat0 - INSET.lat1),
      lng: INSET.lng0 + ((x - INSET.x - 8) / (INSET.w - 16)) * (INSET.lng1 - INSET.lng0),
    };
  }
  return { lat: MAP.lat1 - y / MAP.ky, lng: MAP.lng0 + x / MAP.kx };
}

/** 대한민국 지도 안(본토·제주·울릉도·독도)에 들어오는 좌표인지 */
export function inKorea(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number" || isNaN(lat) || isNaN(lng)) return false;
  if (isInset(lat, lng)) return lng <= 131.98 && lat >= 37.04;
  return lat >= 33.0 && lat <= 38.8 && lng >= 124.2 && lng <= 130.2;
}

/** 0~100% 위치 (지도 위 HTML 깃발 배치용) */
export function pctOf(lat, lng) {
  const p = llToXY(lat, lng);
  return { left: (p.x / MAP.w) * 100, top: (p.y / MAP.h) * 100 };
}

/* ── 주요 지역 (깃발 이름·빠른 선택) ── */
const P = (n, lat, lng, alt) => ({ n, lat, lng, alt: alt || [] });
export const PLACE_GROUPS = [
  { name: "수도권", places: [
    P("서울", 37.5665, 126.9780), P("인천", 37.4563, 126.7052), P("수원", 37.2636, 127.0286),
    P("파주", 37.7599, 126.7800, ["헤이리", "임진각", "운정"]), P("고양", 37.6584, 126.8320, ["일산"]),
    P("김포", 37.6153, 126.7156), P("용인", 37.2411, 127.1776, ["에버랜드"]), P("가평", 37.8315, 127.5106, ["남이섬"]),
    P("포천", 37.8949, 127.2003), P("평택", 36.9921, 127.1129),
  ] },
  { name: "강원", places: [
    P("춘천", 37.8813, 127.7298), P("원주", 37.3422, 127.9202), P("강릉", 37.7519, 128.8761),
    P("속초", 38.2070, 128.5918), P("양양", 38.0754, 128.6190), P("평창", 37.3705, 128.3903),
    P("홍천", 37.6970, 127.8880), P("태백", 37.1640, 128.9856),
  ] },
  { name: "충청", places: [
    P("대전", 36.3504, 127.3845, ["엑스포", "성심당", "한밭"]), P("세종", 36.4800, 127.2890),
    P("천안", 36.8151, 127.1139, ["독립기념관"]), P("아산", 36.7898, 127.0018, ["현충사"]),
    P("청주", 36.6424, 127.4890), P("충주", 36.9910, 127.9259), P("제천", 37.1326, 128.1910),
    P("단양", 36.9845, 128.3654), P("공주", 36.4465, 127.1190), P("부여", 36.2757, 126.9098),
    P("보령", 36.3334, 126.6128, ["대천해수욕장"]), P("태안", 36.7456, 126.2978),
  ] },
  { name: "전라", places: [
    P("광주", 35.1595, 126.8526), P("전주", 35.8242, 127.1480, ["한옥마을"]), P("군산", 35.9676, 126.7367),
    P("목포", 34.8118, 126.3922), P("여수", 34.7604, 127.6622), P("순천", 34.9506, 127.4872, ["순천만"]),
    P("남원", 35.4164, 127.3905), P("보성", 34.7715, 127.0800), P("해남", 34.5734, 126.5993),
    P("완도", 34.3110, 126.7550),
  ] },
  { name: "경상", places: [
    P("부산", 35.1796, 129.0756, ["해운대", "광안리"]), P("울산", 35.5384, 129.3114), P("대구", 35.8714, 128.6014),
    P("경주", 35.8562, 129.2247, ["불국사"]), P("포항", 36.0190, 129.3435), P("안동", 36.5684, 128.7294),
    P("창원", 35.2278, 128.6817), P("김해", 35.2342, 128.8819), P("진주", 35.1800, 128.1076),
    P("통영", 34.8544, 128.4330), P("거제", 34.8806, 128.6210), P("남해", 34.8376, 127.8925),
  ] },
  { name: "제주·섬", places: [
    P("제주", 33.4996, 126.5312, ["제주시"]), P("서귀포", 33.2541, 126.5600), P("성산", 33.4586, 126.9360, ["성산일출봉"]),
    P("울릉도", 37.4844, 130.9057, ["울릉"]), P("독도", 37.2411, 131.8656),
  ] },
];
export const PLACES = PLACE_GROUPS.flatMap((g) => g.places);

const DIST = (lat1, lng1, lat2, lng2) => {
  const dy = (lat1 - lat2) * 111, dx = (lng1 - lng2) * 88;
  return Math.sqrt(dx * dx + dy * dy);
};

/** 장소 이름/좌표에서 짧은 지역명(2~4자) 추정 */
export function regionName(t = {}) {
  if (t.region && String(t.region).trim()) return String(t.region).trim().slice(0, 6);
  const hay = `${t.title || ""} ${t.place || ""}`;
  let best = null;
  for (const p of PLACES) {
    for (const key of [p.n, ...(p.alt || [])]) {
      if (hay.includes(key) && (!best || key.length > best.len)) best = { len: key.length, name: p.n };
    }
  }
  if (best) return best.name;
  if (typeof t.lat === "number" && typeof t.lng === "number") {
    let near = null;
    for (const p of PLACES) {
      const d = DIST(t.lat, t.lng, p.lat, p.lng);
      if (!near || d < near.d) near = { d, p };
    }
    if (near && near.d < 45) return near.p.n;
  }
  const s = String(t.title || t.place || "여행")
    .replace(/(가족|여행|나들이|당일치기|일정|체험|숙소)/g, "")
    .replace(/[()\[\]·,.\-~]/g, " ")
    .trim();
  return s.slice(0, 4) || "여행";
}

/* ── SVG 마크업 ── */
export function svgMarkup() {
  const prov = PROVINCES.map((p, i) => `<path class="pv pv${i % 4}" d="${p.d}"/>`).join("");
  const dok = DOKDOS.map(([x, y]) => `<circle class="pv pv2" cx="${x}" cy="${y}" r="1.7"/>`).join("");
  const i = INSET;
  return `
<svg class="kr-svg" viewBox="0 0 ${MAP.w} ${MAP.h}" preserveAspectRatio="xMidYMid meet" aria-label="대한민국 지도">
  <rect class="kr-sea" x="0" y="0" width="${MAP.w}" height="${MAP.h}"/>
  <g class="kr-deco" aria-hidden="true">
    <path class="kr-wave" d="M290 470 q14 -10 28 0 t28 0"/>
    <path class="kr-wave" d="M322 498 q14 -10 28 0 t28 0"/>
    <path class="kr-wave" d="M60 300 q12 -9 24 0 t24 0"/>
    <path class="kr-wave" d="M42 470 q12 -9 24 0 t24 0"/>
    <path class="kr-wave" d="M370 548 q12 -9 24 0 t24 0"/>
    <path class="kr-wave" d="M150 250 q12 -9 24 0 t24 0"/>
    <g class="kr-compass" transform="translate(462 500)">
      <circle r="17" fill="none" stroke-width="1.2"/>
      <path d="M0 -13 L4.2 3 L0 0.6 L-4.2 3 Z"/>
      <text y="12.5" text-anchor="middle" font-size="8" class="kr-cmp-t">N</text>
    </g>
  </g>
  <g class="kr-land">${prov}</g>
  <g class="kr-inset">
    <rect class="kr-inset-box" x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="10"/>
    <path class="pv pv1" d="${ULLEUNG}"/>
    ${dok}
  </g>
  <text class="kr-isl sm" x="${i.x + i.w / 2}" y="${i.y + i.h + 9}" text-anchor="middle">울릉도 · 독도</text>
  <text class="kr-isl" x="222" y="545">제주도</text>
</svg>`;
}
