// 작은 도우미 모음: DOM 생성, 날짜/시간, 모달, 토스트, 이미지 압축, 소리
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else if (k === "text") node.textContent = v;
    else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function esc(s = "") {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ── 날짜/시간 ── */
export const DAY_KO = ["일", "월", "화", "수", "목", "금", "토"];
export const DAY_SHORT = ["일", "월", "화", "수", "목", "금", "토"];

export function todayStr(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function dateLabel(d = new Date()) {
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAY_KO[d.getDay()]})`;
}
export function hhmm(ts) {
  const d = new Date(ts);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}
export function toMin(hhmmStr) {
  if (!hhmmStr) return null;
  const [h, m] = hhmmStr.split(":").map(Number);
  return h * 60 + (m || 0);
}
export function addMinutes(hhmmStr, delta) {
  const t = toMin(hhmmStr);
  if (t === null) return "";
  const total = Math.max(0, Math.min(24 * 60 - 1, t + delta));
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}
export function nowMin(d = new Date()) { return d.getHours() * 60 + d.getMinutes(); }
/* ── 남은 날짜 (오늘 기준) ── */
export function dday(dateStr) {
  const s = String(dateStr || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = new Date(s + "T00:00:00");
  if (isNaN(t.getTime())) return null;
  const now = new Date(todayStr() + "T00:00:00");
  return Math.round((t - now) / 86400000);
}
export function ddayLabel(dateStr) {
  const d = dday(dateStr);
  if (d === null) return "";
  if (d === 0) return "오늘";
  if (d === 1) return "내일";
  if (d === -1) return "어제";
  if (d > 0) return d <= 7 ? `D-${d}` : `${d}일 뒤`;
  return `${-d}일 지남`;
}
export function mdwLabel(dateStr) {
  const s = String(dateStr || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const d = new Date(s + "T00:00:00");
  if (isNaN(d.getTime())) return s;
  return `${d.getMonth() + 1}/${d.getDate()}(${DAY_KO[d.getDay()]})`;
}
export function addDaysStr(days) {
  const d = new Date();
  d.setDate(d.getDate() + Number(days || 0));
  return todayStr(d);
}

export function relTime(ts) {
  if (!ts) return "";
  const diff = (Date.now() - ts) / 1000;
  if (diff < 60) return "방금";
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/* ── 가족 코드 ── */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 I,O,0,1 제외
export function randomCode(len = 6) {
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  return out;
}
export function randomId(prefix = "id") {
  return prefix + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ── 토스트 ── */
let toastSeq = 0;
export function toast(text, { icon = "💬", sub = "", ms = 3200 } = {}) {
  const wrap = $("#toast-wrap");
  if (!wrap) return;
  const id = "t" + ++toastSeq;
  const node = el("div", { class: "toast", id }, [
    el("span", { class: "t-ic", text: icon }),
    el("div", { html: `<div>${esc(text)}</div>${sub ? `<small>${esc(sub)}</small>` : ""}` }),
  ]);
  wrap.append(node);
  setTimeout(() => {
    node.style.transition = "opacity .25s, transform .25s";
    node.style.opacity = "0";
    node.style.transform = "translateY(-6px)";
    setTimeout(() => node.remove(), 260);
  }, ms);
}

/* ── 모달 ── */
export function openModal({ title, body, footer, onMount, wide = false }) {
  const root = $("#modal-root");
  const back = el("div", { class: "modal-back" });
  const modal = el("div", { class: "modal", style: wide ? { maxWidth: "720px" } : {} });
  const close = () => { back.style.opacity = "0"; setTimeout(() => back.remove(), 160); };
  const head = el("div", { class: "modal-h" }, [
    el("h3", { text: title }),
    el("button", { class: "modal-x", text: "✕", onclick: close, "aria-label": "닫기" }),
  ]);
  modal.append(head);
  const bodyEl = el("div", { class: "modal-body" });
  if (typeof body === "string") bodyEl.innerHTML = body; else if (body) bodyEl.append(body);
  modal.append(bodyEl);
  if (footer) modal.append(footer);
  back.append(modal);
  back.addEventListener("click", (e) => { if (e.target === back) close(); });
  root.append(back);
  if (onMount) onMount({ modal, bodyEl, close });
  return { back, modal, bodyEl, close };
}

export function confirmDialog({ title = "확인", message = "", okText = "확인", danger = false }) {
  return new Promise((resolve) => {
    const foot = el("div", { class: "modal-foot" }, [
      el("button", { class: "btn soft", text: "취소", onclick: () => { c.close(); resolve(false); } }),
      el("button", { class: `btn ${danger ? "danger" : ""}`, text: okText, onclick: () => { c.close(); resolve(true); } }),
    ]);
    const c = openModal({
      title,
      body: el("p", { class: "hint", style: { fontSize: ".9rem", lineHeight: "1.6" }, text: message }),
      footer: foot,
    });
  });
}

/* ── 이미지 압축 (무료 DB 용량 절약의 핵심) ── */
export function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("이미지를 읽을 수 없어요")); };
    img.src = url;
  });
}

export async function compressImage(file, { maxW = 800, quality = 0.65 } = {}) {
  const img = await loadImage(file);
  const scale = Math.min(1, maxW / img.width);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

/* ── 여행 기간 ── */
/** 시작일 (새 데이터는 startDate, 예전 데이터는 date) */
export function tripStart(t) { t = t || {}; return t.startDate || t.date || ""; }
/** 종료일 (없으면 시작일과 같은 당일) */
export function tripEnd(t) { t = t || {}; const s = tripStart(t); return t.endDate || s; }
/** 2026-11-19 또는 2026-11-19 ~ 2026-11-21 */
export function dateRangeText(t) {
  t = t || {};
  const s = tripStart(t), e = tripEnd(t);
  if (!s) return "";
  return !e || e === s ? s : `${s} ~ ${e}`;
}
export function shortMD(iso = "") {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso || "";
  return `${Number(m[2])}/${Number(m[3])}`;
}
/** 깃발 라벨용 짧은 날짜: 11/19, 11/19~21, 11/29~12/2 */
export function flagDateText(t) {
  t = t || {};
  const s = tripStart(t), e = tripEnd(t);
  if (!s) return "";
  if (!e || e === s) return shortMD(s);
  const a = shortMD(s), b = shortMD(e);
  const [am] = a.split("/"), [bm, bd] = b.split("/");
  return am === bm ? `${a}~${bd}` : `${a}~${b}`;
}
export function nightsText(t) {
  t = t || {};
  const s = tripStart(t), e = tripEnd(t);
  if (!s || !e) return "";
  const d = Math.round((new Date(e + "T00:00:00") - new Date(s + "T00:00:00")) / 86400000);
  if (!(d > 0)) return "당일";
  return `${d}박 ${d + 1}일`;
}

export function dataUrlKB(dataUrl) {
  const b64 = dataUrl.split(",")[1] || "";
  return Math.round((b64.length * 3) / 4 / 1024);
}

/* ── 사진 확대 보기(라이트박스) ── */
export function openLightbox(images, startIndex = 0) {
  const list = (images || []).filter(Boolean);
  if (!list.length) return null;
  let i = Math.max(0, Math.min(list.length - 1, startIndex || 0));

  const img = el("img", { class: "lbx-img", alt: "", draggable: "false" });
  const count = el("div", { class: "lbx-count" });
  const prev = el("button", { class: "lbx-nav prev", text: "‹", "aria-label": "이전 사진" });
  const next = el("button", { class: "lbx-nav next", text: "›", "aria-label": "다음 사진" });
  const closeBtn = el("button", { class: "lbx-x", text: "✕", "aria-label": "닫기" });
  const wrap = el("div", { class: "lbx", role: "dialog", "aria-modal": "true" }, [img, count, closeBtn, prev, next]);

  const paint = () => {
    img.src = list[i];
    count.textContent = `${i + 1} / ${list.length}`;
    prev.classList.toggle("hidden", list.length < 2);
    next.classList.toggle("hidden", list.length < 2);
    count.classList.toggle("hidden", list.length < 2);
  };
  const go = (d) => {
    if (list.length < 2) return;
    i = (i + d + list.length) % list.length;
    paint();
  };
  const close = () => {
    wrap.classList.add("closing");
    document.removeEventListener("keydown", onKey);
    document.body.style.overflow = bodyOverflow;
    setTimeout(() => wrap.remove(), 140);
  };
  const onKey = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); close(); }
    else if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "ArrowRight") go(1);
  };

  prev.addEventListener("click", (e) => { e.stopPropagation(); go(-1); });
  next.addEventListener("click", (e) => { e.stopPropagation(); go(1); });
  closeBtn.addEventListener("click", (e) => { e.stopPropagation(); close(); });
  wrap.addEventListener("click", (e) => { if (e.target === wrap || e.target === img) close(); });

  // 좌우로 밀어 넘기기
  let sx = 0, sy = 0, moved = false;
  wrap.addEventListener("touchstart", (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; moved = false; }, { passive: true });
  wrap.addEventListener("touchmove", (e) => { const t = e.touches[0]; if (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10) moved = true; }, { passive: true });
  wrap.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    else if (moved && Math.abs(dy) > 70) close();
  }, { passive: true });

  const bodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  document.addEventListener("keydown", onKey);
  paint();
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add("on"));
  return { close, go };
}

/* ── 소리 (Web Audio, iOS 대응) ── */
let audioCtx = null;
export function initAudio() {
  if (audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  audioCtx = new AC();
  return audioCtx;
}
export function beep(pattern = "soft") {
  const ctx = initAudio();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  const notes = pattern === "ding" ? [880, 1320] : pattern === "win" ? [660, 880, 1100] : [720, 960];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = f;
    const t0 = ctx.currentTime + i * 0.14;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + 0.26);
  });
}

export function vibrate(ms = 20) { if (navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }

/* ── 축하 색종이 (이미지 없이 이모지 + CSS, 데이터 0) ── */
export function confetti({ count = 26 } = {}) {
  if (document.body.classList.contains("calm")) return;
  const ICONS = ["🎉", "⭐", "✨", "🎊", "💛", "🌟", "🩵"];
  const wrap = el("div", { class: "confetti", "aria-hidden": "true" });
  for (let i = 0; i < count; i++) {
    const s = el("span", { text: ICONS[i % ICONS.length] });
    s.style.left = (Math.random() * 100).toFixed(1) + "%";
    s.style.fontSize = (13 + Math.random() * 15).toFixed(0) + "px";
    s.style.animationDelay = (Math.random() * 0.4).toFixed(2) + "s";
    s.style.animationDuration = (1.15 + Math.random() * 0.9).toFixed(2) + "s";
    s.style.setProperty("--dx", (Math.random() * 130 - 65).toFixed(0) + "px");
    wrap.append(s);
  }
  document.body.append(wrap);
  setTimeout(() => wrap.remove(), 2600);
}

/* ── 소리 내어 읽기 (기기 안에서만, 데이터 0) ── */
export function canSpeak() { return "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function"; }
export function speak(text, { rate = 0.95 } = {}) {
  if (!canSpeak()) return false;
  const t = String(text || "").trim();
  if (!t) return false;
  try {
    const u = new SpeechSynthesisUtterance(t.slice(0, 300));
    u.lang = "ko-KR";
    u.rate = rate;
    u.pitch = 1.05;
    const ko = (speechSynthesis.getVoices() || []).find((v) => /^ko/i.test(v.lang));
    if (ko) u.voice = ko;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    return true;
  } catch (e) { return false; }
}
export function stopSpeak() { try { speechSynthesis.cancel(); } catch (e) { /* noop */ } }

export function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const ta = el("textarea", { style: { position: "fixed", opacity: "0" } });
  ta.value = text; document.body.append(ta); ta.select();
  try { document.execCommand("copy"); } catch (e) {}
  ta.remove();
  return Promise.resolve();
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
