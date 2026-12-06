// 앱 공용 상태 (모든 화면이 같은 데이터를 구독합니다)
import { DAY_KO, todayStr, tripStart } from "./util.js";

export const COLORS = ["#ff7a59", "#1f9d92", "#6b7cff", "#f2a13a", "#e86aa6", "#59b95a", "#8a76e8", "#e2683c"];

/* 거실 공용 보드 — 구성원이 아닌 '기기 사용자'입니다.
   현황판 4명 카드는 그대로 두고, 접속 표시(presence)도 건드리지 않습니다. */
export const BOARD_ID = "__board__";
export const BOARD_NAME = "거실 보드";
export const BOARD_EMOJI = "📺";
export const BOARD_LABEL = "거실 공용 보드";
export const BOARD_DESC = "현황판 4명 카드만 띄우고, 누구의 접속 표시도 건드리지 않아요. 가족톡은 '거실 보드'로 나갑니다.";

export const DEFAULT_MEMBERS = [
  { name: "아빠", emoji: "👨", role: "parent" },
  { name: "엄마", emoji: "👩", role: "parent" },
  { name: "첫째", emoji: "👦", role: "child" },
  { name: "둘째", emoji: "👧", role: "child" },
];

export const STATUS_OPTIONS = [
  { key: "home", label: "집", icon: "🏠" },
  { key: "school", label: "학교", icon: "🏫" },
  { key: "work", label: "회사", icon: "💼" },
  { key: "academy", label: "학원", icon: "📚" },
  { key: "moving", label: "이동", icon: "🚗" },
  { key: "out", label: "외출", icon: "🌳" },
  { key: "sleep", label: "잠", icon: "😴" },
];

export const QUICK_MESSAGES = [
  "도착했어요! 🏠",
  "배고파요 🍚",
  "전화해 주세요 ☎️",
  "조금 늦어요 ⏰",
  "다녀올게요 👋",
  "데리러 와 주세요 🚗",
];

export const store = {
  code: null,
  meId: null,
  meta: {},
  members: {},
  status: {},
  pickup: {},        // 오늘 날짜의 픽업 지정
  events: {},
  routines: {},
  routineDone: {},   // 오늘 완료된 루틴
  reward: {},        // 오늘 칭찬 스탬프 지급 여부
  messages: [],
  trips: {},
  scores: {},
  presence: {},
  notices: {},       // 📢 가족 공지
  unread: 0,
  subs: new Set(),

  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  emit() { for (const fn of [...this.subs]) { try { fn(this); } catch (e) { console.error(e); } } },

  memberList() {
    return Object.entries(this.members || {})
      .map(([id, m]) => ({ id, ...m }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name), "ko"));
  },
  member(id) { return id ? this.members?.[id] || null : null; },
  nameOf(id) { if (id === BOARD_ID) return BOARD_NAME; return this.members?.[id]?.name || "가족"; },
  emojiOf(id) { if (id === BOARD_ID) return BOARD_EMOJI; return this.members?.[id]?.emoji || "🙂"; },
  colorOf(id) {
    if (id === BOARD_ID) return "#5b6b8c";
    const m = this.members?.[id];
    return m?.color || COLORS[Math.max(0, this.memberList().findIndex((x) => x.id === id)) % COLORS.length];
  },
  roleOf(id) { return this.members?.[id]?.role || "child"; },
  isBoard() { return this.meId === BOARD_ID; },
  isMemberId(id) { return !!id && !!this.members?.[id]; },
  /* 이 기기 사용자로 쓸 수 있는 값인가 (구성원 또는 거실 공용 보드) */
  isDeviceUser(id) { return id === BOARD_ID || !!this.members?.[id]; },
  /* 일정·루틴처럼 '누구 것인지'가 꼭 필요한 곳의 기본 선택 */
  defaultMemberId() { const list = this.memberList(); return this.isMemberId(this.meId) ? this.meId : (list[0]?.id || null); },
  parents() { return this.memberList().filter((m) => m.role === "parent"); },
  children() { return this.memberList().filter((m) => m.role === "child"); },
  statusOf(id) { return this.status?.[id] || null; },
  statusLabel(st, withNote = true) {
    if (!st) return "상태 없음";
    const o = STATUS_OPTIONS.find((x) => x.key === st.state);
    const base = o ? `${o.icon} ${o.label}` : "🙂 ";
    return base + (withNote && st.note ? " · " + st.note : "");
  },
  todayKey() { return todayStr(); },
  eventsFor(memberId, day = new Date().getDay()) {
    return Object.entries(this.events || {})
      .map(([id, e]) => ({ id, ...e }))
      .filter((e) => (!memberId || e.memberId === memberId) && (e.days || []).includes(day))
      .sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  },
  routinesFor(memberId) {
    return Object.entries(this.routines || {})
      .map(([id, r]) => ({ id, ...r }))
      .filter((r) => !memberId || r.memberId === memberId)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  },
  isRoutineDone(id) { return !!(this.routineDone || {})[id]; },
  dayLabel(days = []) { return days.map((d) => DAY_KO[d]).join("·"); },
  tripsList() {
    return Object.entries(this.trips || {})
      .map(([id, t]) => ({ id, ...t }))
      .sort((a, b) => tripStart(b).localeCompare(tripStart(a)) || ((b.createdAt || 0) - (a.createdAt || 0)));
  },
  totalBest(memberId) {
    const s = this.scores?.[memberId] || {};
    return ["math", "geo", "eng"].reduce((acc, k) => acc + (s?.[k]?.best || 0), 0);
  },
};

export function resetStore() {
  Object.assign(store, {
    meta: {}, members: {}, status: {}, pickup: {}, events: {}, routines: {}, routineDone: {},
    reward: {}, messages: [], trips: {}, scores: {}, presence: {}, notices: {}, unread: 0,
  });
}
