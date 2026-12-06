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

export function dataUrlKB(dataUrl) {
  const b64 = dataUrl.split(",")[1] || "";
  return Math.round((b64.length * 3) / 4 / 1024);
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
