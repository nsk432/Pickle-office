// Firebase Realtime Database 연결과 경로 도우미
// families/{가족코드} 아래에만 접근합니다 (보안 규칙도 동일하게 설정됨).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase, ref, set, get, update, remove, push, onValue, onDisconnect, query, limitToLast,
  serverTimestamp, off, goOnline, increment,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./config.js";

let app = null;
let db = null;

export function initDb() {
  if (db) return db;
  app = initializeApp(firebaseConfig);
  db = getDatabase(app);
  goOnline(db);
  return db;
}

export function fref(code, path = "") {
  return ref(initDb(), `families/${code}${path ? "/" + path : ""}`);
}

export function rref(path) {
  return ref(initDb(), path);
}

export async function readPath(code, path = "") {
  const snap = await get(fref(code, path));
  return snap.exists() ? snap.val() : null;
}

export async function writePath(code, path, value) {
  return set(fref(code, path), value);
}

export async function mergePath(code, path, value) {
  return update(fref(code, path), value);
}

export async function removePath(code, path) {
  return remove(fref(code, path));
}

export async function pushPath(code, path, value) {
  const r = push(fref(code, path));
  await set(r, value);
  return r.key;
}

/** 실시간 구독. 반환값은 해제 함수. */
export function listen(code, path, cb, { limit = 0 } = {}) {
  let r = fref(code, path);
  if (limit) r = query(r, limitToLast(limit));
  const un = onValue(r, (snap) => cb(snap.exists() ? snap.val() : null), (err) => {
    console.warn("[db] listen error", path, err?.code || err?.message);
  });
  return () => { try { off(r, "value", un); } catch (e) { /* noop */ } };
}

export async function setPresence(code, memberId) {
  const r = fref(code, `presence/${memberId}`);
  try {
    await onDisconnect(r).set({ online: false, at: Date.now() });
    await set(r, { online: true, at: Date.now() });
  } catch (e) { console.warn("presence", e?.message); }
  window.addEventListener("beforeunload", () => { try { set(r, { online: false, at: Date.now() }); } catch (e) {} });
}

export { serverTimestamp, increment };
