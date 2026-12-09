// 현황판(홈) 화면 구성 — 어떤 섹션을 어떤 순서로 보여 줄지 기기마다 따로 기억합니다.
// 서버에 아무것도 저장하지 않아요(localStorage만 사용 · 데이터 사용 0).

export const HOME_SECTIONS = [
  { id: "hero", label: "가족 이름 · 시계 · 날씨", icon: "🕰️", note: "넓은 화면에서만 보여요" },
  { id: "notices", label: "가족 공지", icon: "📢" },
  { id: "members", label: "가족 상태 카드", icon: "👪", note: "네 사람의 지금 상태" },
  { id: "prep", label: "준비물", icon: "🎒" },
  { id: "praise", label: "칭찬 스티커", icon: "🌟" },
  { id: "days", label: "다가오는 날", icon: "🎂", note: "생일 · D-day" },
  { id: "pickup", label: "오늘 픽업 담당", icon: "🚗" },
  { id: "timeline", label: "오늘의 타임라인", icon: "🕒" },
  { id: "today", label: "오늘 챙길 일", icon: "📌" },
];

export const DEFAULT_ORDER = HOME_SECTIONS.map((s) => s.id);
const KNOWN = new Set(DEFAULT_ORDER);
export const sectionMeta = (id) => HOME_SECTIONS.find((s) => s.id === id) || null;

export const HOME_LAYOUT_EVENT = "wb:homelayout";
const KEY = (code) => `wb.homeSections.${code || "local"}`;

/* 저장된 값을 항상 올바른 모양으로 맞춥니다 (섹션이 늘거나 줄어도 안전) */
export function normalizeLayout(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const savedOrder = Array.isArray(src.order) ? src.order.filter((id) => KNOWN.has(id)) : [];
  const order = [...new Set(savedOrder)];
  for (const id of DEFAULT_ORDER) if (!order.includes(id)) order.push(id);
  const hidden = Array.isArray(src.hidden) ? [...new Set(src.hidden.filter((id) => KNOWN.has(id)))] : [];
  // 전부 숨겨 두면 현황판이 비어 버리므로 마지막 하나는 남깁니다
  if (hidden.length >= order.length) hidden.splice(0, hidden.length - (order.length - 1));
  return { order, hidden };
}

export function loadHomeLayout(code) {
  try {
    return normalizeLayout(JSON.parse(localStorage.getItem(KEY(code)) || "null"));
  } catch (e) {
    return normalizeLayout(null);
  }
}

export function saveHomeLayout(code, layout) {
  const next = normalizeLayout(layout);
  try { localStorage.setItem(KEY(code), JSON.stringify(next)); } catch (e) { /* 저장 공간이 없어도 화면은 기본값으로 동작 */ }
  window.dispatchEvent(new CustomEvent(HOME_LAYOUT_EVENT, { detail: next }));
  return next;
}

export function resetHomeLayout(code) {
  try { localStorage.removeItem(KEY(code)); } catch (e) { /* noop */ }
  const next = normalizeLayout(null);
  window.dispatchEvent(new CustomEvent(HOME_LAYOUT_EVENT, { detail: next }));
  return next;
}

/* 화면에 그릴 순서 (보이는 섹션만) */
export function visibleSections(layout) {
  const l = normalizeLayout(layout);
  return l.order.filter((id) => !l.hidden.includes(id));
}

export function isCustomized(layout) {
  const l = normalizeLayout(layout);
  return l.order.join(",") !== DEFAULT_ORDER.join(",") || l.hidden.length > 0;
}
