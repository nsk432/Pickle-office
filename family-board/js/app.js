// 앱 진입점 — 온보딩, 라우팅, 실시간 구독, 알림, 테마
import {
  $, el, esc, toast, openModal, confirmDialog, todayStr, hhmm, dateLabel, randomCode, randomId,
  copyText, beep, initAudio, DAY_KO, speak,
} from "./util.js";
import { initDb, listen, writePath, mergePath, readPath, setPresence } from "./db.js";
import { store, resetStore, DEFAULT_MEMBERS, COLORS, BOARD_ID, BOARD_EMOJI, BOARD_LABEL, BOARD_DESC } from "./store.js";
import * as Home from "./views/home.js";
import * as Schedule from "./views/schedule.js";
import * as Chat from "./views/chat.js";
import * as Trips from "./views/trips.js";
import * as Games from "./views/games.js";
import * as Settings from "./views/settings.js";

const VIEWS = { home: Home, schedule: Schedule, chat: Chat, trips: Trips, games: Games, settings: Settings };
const KEY_CODE = "wb.code";
const KEY_MEMBER = (code) => `wb.member.${code}`;
const KEY_THEME = "wb.theme";
const KEY_BOARD = "wb.board";
const KEY_BOARD_AUTO = "wb.boardAuto"; // 거실 보드 선택 때문에 자동으로 켠 큰 글씨 모드인지
const KEY_INSTALL_HIDE = "wb.installHide";

let activeTab = "home";
let unsubs = [];
let currentDay = todayStr();
let firstMessages = true;
let lastMsgCount = 0;
let installPrompt = null;
let draftMembers = [];
let mePrompted = false;
let firstPrep = true;
let lastPrepOpen = 0;
let syncViewport = () => {}; // 화면 높이·키보드 상태 다시 계산 (initViewport가 채워 넣습니다)

/* ───────── 부팅 ───────── */
boot();

async function boot() {
  initTheme();
  initViewport();
  registerSW();
  initInstall();
  try { initDb(); } catch (e) { console.error(e); }

  const urlCode = new URLSearchParams(location.search).get("code");
  if (urlCode) {
    const code = urlCode.trim().toUpperCase();
    const meta = await safeReadMeta(code);
    if (meta) {
      localStorage.setItem(KEY_CODE, code); // 초대 링크로 들어온 코드 기억 (홈 화면 앱으로 열어도 이어지게)
      await enterBoard(code);
      refreshInstallUI();
      hideBoot();
      return;
    }
    else { toast("가족 코드를 찾을 수 없어요", { icon: "🔍", sub: code }); history.replaceState(null, "", location.pathname); }
  }

  const saved = localStorage.getItem(KEY_CODE);
  if (saved) {
    const meta = await safeReadMeta(saved);
    if (meta) { await enterBoard(saved); hideBoot(); return; }
    localStorage.removeItem(KEY_CODE);
  }
  hideBoot();
  renderOnboarding();
}

async function safeReadMeta(code) {
  try { return await readPath(code, "meta"); } catch (e) { console.warn(e); return null; }
}

function hideBoot() {
  const b = $("#boot");
  if (b) b.remove();
}

/* ───────── 온보딩 ───────── */

function renderOnboarding() {
  const screen = $("#screen-onboarding");
  screen.classList.remove("hidden");
  const body = $("#onb-body");
  body.innerHTML = "";
  const card = el("div", { class: "onb-card" });
  const tabs = el("div", { class: "onb-tabs" }, [
    el("button", { class: "on", text: "새 보드 만들기" }),
    el("button", { text: "가족 코드로 들어가기" }),
  ]);
  const panel = el("div");
  card.append(tabs, panel);
  body.append(card);

  const showCreate = () => { tabs.children[0].classList.add("on"); tabs.children[1].classList.remove("on"); renderCreate(panel); };
  const showJoin = () => { tabs.children[1].classList.add("on"); tabs.children[0].classList.remove("on"); renderJoin(panel); };
  tabs.children[0].addEventListener("click", showCreate);
  tabs.children[1].addEventListener("click", showJoin);
  showCreate();
}

function renderCreate(panel) {
  panel.innerHTML = "";
  const nameInput = el("input", { class: "input", value: "우리 가족", placeholder: "예) 승규네 가족" });
  panel.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "가족 이름" }), nameInput]));

  draftMembers = [
    { name: "엄마", emoji: "👩", role: "parent" },
    { name: "아빠", emoji: "👨", role: "parent" },
    { name: "첫째", emoji: "👦", role: "child" },
    { name: "둘째", emoji: "👧", role: "child" },
  ];
  const rows = el("div");
  const draw = () => {
    rows.innerHTML = "";
    draftMembers.forEach((m, i) => {
      const emoji = el("input", { class: "input", value: m.emoji, maxlength: "2", style: { textAlign: "center", padding: "10px 4px" } });
      const nm = el("input", { class: "input", value: m.name, placeholder: "호칭" });
      const role = el("select", { class: "input" }, [
        el("option", { value: "parent", text: "보호자" }),
        el("option", { value: "child", text: "자녀" }),
      ]);
      role.value = m.role;
      emoji.addEventListener("input", () => (m.emoji = emoji.value));
      nm.addEventListener("input", () => (m.name = nm.value));
      role.addEventListener("change", () => (m.role = role.value));
      const del = el("button", { class: "modal-x", text: "✕", "aria-label": "삭제", onclick: () => { draftMembers.splice(i, 1); draw(); } });
      rows.append(el("div", { class: "member-edit-row" }, [emoji, nm, role, del]));
    });
  };
  draw();
  panel.append(el("div", { class: "sec-title" }, [el("h2", { text: "구성원" }), el("span", { class: "spacer" }), el("button", { class: "btn sm soft", text: "+ 추가", onclick: () => { draftMembers.push({ name: "할머니", emoji: "👵", role: "parent" }); draw(); } })]));
  panel.append(rows);
  panel.append(el("p", { class: "hint", text: "호칭·이모지는 나중에 설정에서 언제든 바꿀 수 있어요." }));
  const create = el("button", { class: "btn lg", style: { marginTop: "14px" }, text: "우리 가족 보드 만들기" });
  create.addEventListener("click", async () => {
    create.disabled = true; create.textContent = "만드는 중…";
    try {
      const code = await makeUniqueCode();
      const members = draftMembers.filter((m) => m.name.trim());
      await writePath(code, "meta", { name: nameInput.value.trim() || "우리 가족", createdAt: Date.now(), version: 1 });
      const updates = {};
      members.forEach((m, i) => {
        const id = "m" + (i + 1) + randomId("").slice(0, 4);
        updates[`members/${id}`] = { name: m.name.trim(), emoji: m.emoji || "🙂", role: m.role, color: COLORS[i % COLORS.length], order: i, createdAt: Date.now() };
      });
      await mergePath(code, "", updates);
      localStorage.setItem(KEY_CODE, code);
      mePrompted = true;
      await enterBoard(code, { picker: false });
      showSharePanel(code);
    } catch (e) {
      console.error(e);
      create.disabled = false; create.textContent = "우리 가족 보드 만들기";
      toast("보드를 만들지 못했어요", { icon: "⚠️", sub: e?.message || "잠시 후 다시 시도해 주세요" });
    }
  });
  panel.append(create);
}

function renderJoin(panel, prefill = "") {
  panel.innerHTML = "";
  const codeInput = el("input", { class: "input", placeholder: "예) H7K2QW", maxlength: "6", value: prefill, style: { textTransform: "uppercase", letterSpacing: ".2em", fontWeight: "800", textAlign: "center", fontSize: "1.3rem" } });
  panel.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "가족 코드 6자리" }), codeInput]));
  panel.append(el("p", { class: "hint", text: "가족이 보내 준 코드나 초대 링크로 들어올 수 있어요. 같은 보드를 함께 실시간으로 봅니다." }));
  const go = el("button", { class: "btn lg", style: { marginTop: "14px" }, text: "들어가기" });
  go.addEventListener("click", async () => {
    const code = codeInput.value.trim().toUpperCase();
    if (code.length < 4) return toast("가족 코드를 확인해 주세요", { icon: "🔑" });
    go.disabled = true; go.textContent = "확인 중…";
    const meta = await safeReadMeta(code);
    if (!meta) {
      go.disabled = false; go.textContent = "들어가기";
      toast("그런 가족 코드가 없어요", { icon: "🔍", sub: "코드를 다시 확인해 주세요" });
      return;
    }
    localStorage.setItem(KEY_CODE, code);
    await enterBoard(code);
  });
  codeInput.addEventListener("keydown", (e) => { if (e.key === "Enter") go.click(); });
  panel.append(go);
}

async function makeUniqueCode() {
  for (let i = 0; i < 10; i++) {
    const code = randomCode(6);
    const meta = await safeReadMeta(code);
    if (!meta) return code;
  }
  throw new Error("코드를 만들지 못했어요");
}

/* ───────── 보드 입장 ───────── */
async function enterBoard(code, { picker = true } = {}) {
  store.code = code;
  $("#screen-onboarding")?.classList.add("hidden");
  const main = $("#screen-main");
  main.classList.remove("hidden");
  hideBoot();

  attachListeners(code);
  bindShell();

  const savedMember = localStorage.getItem(KEY_MEMBER(code));
  const members = store.members || {};
  if (savedMember && store.isDeviceUser(savedMember)) {
    setMe(savedMember);
  } else if (picker && Object.keys(members).length) {
    mePrompted = true;
    setTimeout(() => openMemberPicker(), 300);
  }

  const hashTab = (location.hash || "").replace("#", "");
  // 접속 표시: 새로고침 직후 이전 연결의 종료 신호에 덮이지 않도록 주기적으로 갱신
  // (거실 공용 보드는 누구의 접속 표시도 켜지 않습니다)
  clearInterval(window.__presenceTimer);
  window.__presenceTimer = setInterval(() => {
    if (store.code && store.meId && store.meId !== BOARD_ID) setPresence(store.code, store.meId).catch(() => {});
  }, 60000);
  setTimeout(() => { if (store.code && store.meId && store.meId !== BOARD_ID) setPresence(store.code, store.meId).catch(() => {}); }, 4000);

  showTab(VIEWS[hashTab] ? hashTab : "home");
  applyTheme();
  document.title = `${store.meta?.name || "우리 가족"} · 현황판`;
  setInterval(tickTopbar, 15000);
  tickTopbar();
  setInterval(checkRollover, 30000);
  setInterval(checkReminders, 30000);

  if (document.visibilityState === "visible") setTimeout(checkReminders, 1500);
}

function showSharePanel(code) {
  const link = `${location.origin}${location.pathname}?code=${code}`;
  const body = el("div");
  body.append(el("p", { class: "hint", text: "가족에게 아래 코드나 링크를 보내 주세요. 같은 보드를 함께 봅니다." }));
  body.append(el("div", { class: "code-box", style: { margin: "12px 0" } }, [
    el("span", { class: "code", text: code }),
    el("span", { class: "spacer" }),
    el("button", { class: "btn sm soft", text: "복사", onclick: async () => { await copyText(code); toast("코드를 복사했어요", { icon: "📋" }); } }),
  ]));
  const linkBox = el("div", { class: "hint", text: link, style: { wordBreak: "break-all", background: "var(--bg2)", padding: "10px", borderRadius: "12px" } });
  body.append(linkBox);
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "링크 복사", onclick: async () => { await copyText(link); toast("초대 링크를 복사했어요", { icon: "🔗" }); } }),
    el("button", { class: "btn", text: "시작하기", onclick: () => { m.close(); if (!store.meId) { mePrompted = false; openMemberPicker(); } } }),
  ]);
  const m = openModal({ title: "가족 보드가 만들어졌어요 🎉", body, footer: foot });
}

/* ───────── 실시간 구독 ───────── */
function attachListeners(code) {
  detach();
  const on = (path, fn, opts) => unsubs.push(listen(code, path, fn, opts));
  on("meta", (v) => { store.meta = v || {}; document.title = `${store.meta?.name || "우리 가족"} · 현황판`; emit(); });
  on("members", (v) => {
    store.members = v || {};
    const saved = localStorage.getItem(KEY_MEMBER(code));
    if (!store.meId && saved && store.isDeviceUser(saved)) setMe(saved);
    emit();
  });
  on("status", (v) => { store.status = v || {}; emit(); });
  on(`pickup/${todayStr()}`, (v) => { store.pickup = v || {}; emit(); });
  on("events", (v) => { store.events = v || {}; emit(); checkReminders(); });
  on("routines", (v) => { store.routines = v || {}; emit(); });
  on(`routineDone/${todayStr()}`, (v) => { store.routineDone = v || {}; emit(); });
  on("prep", (v) => { store.prep = v || {}; emit(); onPrepChanged(); });
  on("praise", (v) => { store.praise = v || {}; emit(); });
  on("days", (v) => { store.days = v || {}; emit(); });
  on("messages", (v) => { store.messages = Object.values(v || {}) || []; emit(); onMessagesChanged(); }, { limit: 100 });
  on("trips", (v) => { store.trips = v || {}; emit(); });
  on("notices", (v) => { store.notices = v || {}; emit(); });
  on("scores", (v) => { store.scores = v || {}; emit(); });
  on("presence", (v) => { store.presence = v || {}; emit(); });
}

function detach() {
  unsubs.forEach((u) => { try { u(); } catch (e) {} });
  unsubs = [];
}

function emit() {
  store.emit();
  if (!store.meId && !mePrompted && Object.keys(store.members || {}).length) {
    mePrompted = true;
    setTimeout(() => { if (!store.meId) openMemberPicker(); }, 350);
  }
  const mod = VIEWS[activeTab];
  if (mod && mod.update) { try { mod.update(); } catch (e) { console.error(e); } }
  tickTopbar();
  updateChatBadge();
}

function setMe(id) {
  const prev = store.meId;
  store.meId = id;
  localStorage.setItem(KEY_MEMBER(store.code), id);
  applyBoardMode(id);
  if (store.code) {
    if (id === BOARD_ID) {
      // 이 기기가 앞서 켜 두었던 구성원 표시만 꺼 줍니다 (다른 기기의 표시는 그대로)
      if (prev && prev !== BOARD_ID) clearPresence(store.code, prev);
    } else {
      setPresence(store.code, id).catch(() => {});
    }
  }
  emit();
}

function clearPresence(code, memberId) {
  writePath(code, `presence/${memberId}`, { online: false, at: Date.now() }).catch(() => {});
}

/* 거실 공용 보드를 고르면 큰 글씨 모드를 함께 켜고, 구성원으로 돌아오면 되돌립니다 */
function applyBoardMode(id) {
  if (id === BOARD_ID) {
    if (!document.body.classList.contains("board-mode")) {
      document.body.classList.add("board-mode");
      localStorage.setItem(KEY_BOARD, "1");
      localStorage.setItem(KEY_BOARD_AUTO, "1");
      window.dispatchEvent(new CustomEvent("wb:layout"));
    }
    return;
  }
  if (localStorage.getItem(KEY_BOARD_AUTO) === "1") {
    document.body.classList.remove("board-mode");
    localStorage.setItem(KEY_BOARD, "0");
    localStorage.removeItem(KEY_BOARD_AUTO);
    window.dispatchEvent(new CustomEvent("wb:layout"));
  }
}

/* ───────── 구성원 선택 ───────── */
function openMemberPicker() {
  const members = store.memberList();
  const body = el("div");
  body.append(el("p", { class: "hint", text: "이 기기(또는 탭)에서 누구로 사용할까요? 나중에 설정에서 바꿀 수 있어요." }));
  const grid = el("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "12px" } });
  for (const m of members) {
    grid.append(el("button", {
      class: "btn soft", style: { padding: "16px 10px", flexDirection: "column", gap: "4px" },
      onclick: () => { setMe(m.id); m2.close(); toast(`${m.emoji || ""} ${m.name}(으)로 시작해요`, { icon: "🙌" }); },
    }, [el("span", { style: { fontSize: "1.6rem" }, text: m.emoji || "🙂" }), el("span", { text: m.name })]));
  }
  body.append(grid);

  /* 거실 태블릿용 — 구성원이 아닌 기기 사용자 */
  body.append(el("div", { class: "me-sep", text: "거실 태블릿으로 둘 때" }));
  body.append(el("button", {
    type: "button",
    class: "board-pick" + (store.isBoard() ? " on" : ""),
    onclick: () => {
      setMe(BOARD_ID);
      m2.close();
      toast("📺 거실 공용 보드로 바꿨어요", { icon: "📺", sub: "현황판만 크게 보여 드려요" });
    },
  }, [
    el("span", { class: "bp-ic", text: BOARD_EMOJI }),
    el("span", { class: "bp-tx" }, [
      el("span", { class: "bp-t", text: BOARD_LABEL }),
      el("span", { class: "bp-d", text: BOARD_DESC }),
    ]),
  ]));

  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn ghost", text: "+ 새 구성원 추가", onclick: () => { m2.close(); addNewMemberInline(); } }),
  ]);
  const m2 = openModal({ title: "누구로 사용할까요?", body, footer: foot });
}

function addNewMemberInline() {
  const name = el("input", { class: "input", placeholder: "호칭 (예: 할머니, 막내)" });
  const emoji = el("input", { class: "input", placeholder: "🙂", value: "🙂", maxlength: "2" });
  const role = el("select", { class: "input" }, [el("option", { value: "child", text: "자녀" }), el("option", { value: "parent", text: "보호자" })]);
  const body = el("div");
  body.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "호칭" }), name]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "이모지" }), emoji]),
  ]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "역할" }), role]));
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "취소", onclick: () => mm.close() }),
    el("button", {
      class: "btn", text: "추가하고 시작", onclick: async () => {
        if (!name.value.trim()) return toast("호칭을 적어 주세요", { icon: "✏️" });
        const id = "m_" + Math.random().toString(36).slice(2, 8);
        await writePath(store.code, `members/${id}`, { name: name.value.trim(), emoji: emoji.value.trim() || "🙂", role: role.value, color: COLORS[store.memberList().length % COLORS.length], order: Date.now(), createdAt: Date.now() });
        setMe(id);
        mm.close();
      },
    }),
  ]);
  const mm = openModal({ title: "새 구성원", body, footer: foot });
}

/* ───────── 화면 전환 ───────── */
function bindShell() {
  if (bindShell.done) return;
  bindShell.done = true;
  $("#tabbar").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab");
    if (!btn) return;
    showTab(btn.dataset.tab);
    initAudio();
  });
  $("#btn-dark").addEventListener("click", () => {
    const cur = localStorage.getItem(KEY_THEME) || "auto";
    const next = cur === "auto" ? (document.body.classList.contains("dark") ? "light" : "dark") : cur === "dark" ? "light" : "dark";
    localStorage.setItem(KEY_THEME, next);
    applyTheme();
    toast(next === "dark" ? "밤 모드로 바꿨어요" : "낮 모드로 바꿨어요", { icon: next === "dark" ? "🌙" : "☀️" });
  });
  $("#btn-board").addEventListener("click", () => {
    const on = document.body.classList.toggle("board-mode");
    localStorage.setItem(KEY_BOARD, on ? "1" : "0");
    localStorage.removeItem(KEY_BOARD_AUTO); // 직접 켜고 끄면 자동 설정은 해제
    syncViewport();
    window.dispatchEvent(new CustomEvent("wb:layout"));
    toast(on ? "거실 보드 모드 (큰 글씨)" : "보드 모드 해제", { icon: "📺" });
  });
  window.addEventListener("wb:pickme", openMemberPicker);
  window.addEventListener("wb:read", updateChatBadge);
  window.addEventListener("wb:install", doInstall);
  window.addEventListener("wb:notify", (e) => {
    const d = e.detail || {};
    showSystemNotification(d.title || "우리 가족 현황판", d.body || "", d.tag || "test");
  });
  window.addEventListener("wb:toggletheme", () => $("#btn-dark").click());
  window.addEventListener("wb:toggleboard", () => $("#btn-board").click());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkReminders(); });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Enter") initAudio();
  }, { once: true });
}

function showTab(name) {
  if (!VIEWS[name]) name = "home";
  const prev = VIEWS[activeTab];
  if (prev && prev.unmount) prev.unmount();
  activeTab = name;
  document.body.dataset.tab = name; // 가족톡에서는 하단 설치 배너를 CSS로 숨김
  syncViewport();                   // 탭을 옮기면 키보드 상태도 다시 계산 (다른 탭에서 키보드가 올라와도 안전)
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  const view = $("#view");
  view.innerHTML = "";
  const mod = VIEWS[name];
  mod.mount(view);
  if (mod.onShow) mod.onShow();
  if (name === "chat") { updateChatBadge(true); }
  refreshInstallUI(); // 가족톡에서는 하단 설치 배너를 숨겨 입력창을 가리지 않게 합니다
  window.scrollTo({ top: 0 });
  try { history.replaceState(null, "", name === "home" ? location.pathname + location.search : `#${name}`); } catch (e) {}
}

/* ───────── 채팅 배지 ───────── */
function onMessagesChanged() {
  updateChatBadge();
  if (firstMessages) { firstMessages = false; lastMsgCount = (store.messages || []).length; return; }
  const msgs = store.messages || [];
  if (msgs.length > lastMsgCount) {
    const latest = msgs.reduce((a, b) => ((b.ts || 0) > (a.ts || 0) ? b : a), {});
    if (latest.memberId !== store.meId && activeTab !== "chat") {
      const who = store.nameOf(latest.memberId);
      toast(`${who}: ${latest.text}`, { icon: store.emojiOf(latest.memberId), sub: "가족톡" });
      beep("ding");
      if (document.hidden) showSystemNotification(`${who} · 가족톡`, latest.text, "chat");
    }
    // 🔊 읽어 주기를 켜 두면 새 메시지를 소리 내어 읽어 줍니다 (거실 태블릿)
    if (latest.memberId !== store.meId && ttsOn()) speak(`${store.nameOf(latest.memberId)}: ${latest.text}`);
  }
  lastMsgCount = msgs.length;
}

function ttsOn() { try { return localStorage.getItem(`wb.tts.${store.code}`) === "1"; } catch (e) { return false; } }

/* 🙋 아이가 준비물을 부탁하면 보호자 화면에 알려 줍니다 */
function onPrepChanged() {
  const n = store.prepList().filter((p) => p.request && !p.done).length;
  if (firstPrep) { firstPrep = false; lastPrepOpen = n; return; }
  if (n > lastPrepOpen && (store.isBoard() || store.roleOf(store.meId) === "parent")) {
    const list = store.prepList().filter((p) => p.request && !p.done);
    const latest = list.reduce((a, b) => ((b.createdAt || 0) > (a.createdAt || 0) ? b : a), {});
    if (latest.createdBy !== store.meId) {
      toast(`🙋 ${store.prepWho(latest.memberId)} 부탁 · ${latest.title}`, { icon: "🙋", sub: "준비물을 챙겨 주세요", ms: 5200 });
      beep("ding");
    }
  }
  lastPrepOpen = n;
}

function updateChatBadge(forceRead = false) {
  const badge = $("#chat-badge");
  if (!badge) return;
  const lastRead = Number(localStorage.getItem(`wb.lastRead.${store.code}.${store.meId}`) || 0);
  let n = 0;
  if (forceRead) {
    localStorage.setItem(`wb.lastRead.${store.code}.${store.meId}`, String(Date.now()));
  } else {
    n = (store.messages || []).filter((m) => (m.ts || 0) > lastRead && m.memberId !== store.meId).length;
  }
  if (n > 0) { badge.textContent = n > 9 ? "9+" : String(n); badge.classList.remove("hidden"); }
  else badge.classList.add("hidden");
}

/* ───────── 상단 시계 ───────── */
function tickTopbar() {
  const fam = $("#tb-family");
  const clock = $("#tb-clock");
  if (fam) fam.textContent = store.meta?.name || "우리 가족";
  if (clock) {
    const d = new Date();
    clock.textContent = `${dateLabel(d)} · ${hhmm(d.getTime())}`;
  }
  const darkBtn = $("#btn-dark");
  if (darkBtn) darkBtn.textContent = document.body.classList.contains("dark") ? "☀️" : "🌙";
  const boardBtn = $("#btn-board");
  if (boardBtn) boardBtn.classList.toggle("on", document.body.classList.contains("board-mode"));
}

/* ───────── 날짜가 바뀌면 루틴/픽업 새로 구독 ───────── */
function checkRollover() {
  const d = todayStr();
  if (d === currentDay) return;
  currentDay = d;
  if (!store.code) return;
  attachListeners(store.code);
  toast("날짜가 바뀌어 오늘의 루틴을 새로 시작해요", { icon: "🌅" });
}

/* ───────── 일정 알림 ───────── */
function checkReminders() {
  if (!store.code || !store.events) return;
  const now = new Date();
  const day = now.getDay();
  const mins = now.getHours() * 60 + now.getMinutes();
  for (const [id, ev] of Object.entries(store.events)) {
    if (!ev || ev.notify === false || !ev.start) continue;
    if (!(ev.days || []).includes(day)) continue;
    const [h, m] = ev.start.split(":").map(Number);
    const start = h * 60 + (m || 0);
    for (const [offset, label] of [[10, "10분 뒤 시작"], [0, "지금 시작"]]) {
      const key = `wb.notified.${store.code}.${todayStr()}.${id}.${offset}`;
      if (localStorage.getItem(key)) continue;
      if (mins >= start - offset && mins <= start - offset + 1) {
        localStorage.setItem(key, "1");
        fireReminder(ev, label);
      }
    }
  }
}

function fireReminder(ev, label) {
  const who = store.nameOf(ev.memberId);
  const title = `${store.emojiOf(ev.memberId)} ${who} · ${ev.title}`;
  const sub = [label, ev.start, ev.place].filter(Boolean).join(" · ");
  toast(title, { icon: "🔔", sub, ms: 6000 });
  beep("ding");
  showSystemNotification(title, sub, "event-" + ev.start + ev.title);
}

async function showSystemNotification(title, body, tag) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg && reg.showNotification) { await reg.showNotification(title, { body, tag, icon: "icons/icon-192.png", badge: "icons/icon-192.png" }); return; }
  } catch (e) { /* 폴백 */ }
  try { new Notification(title, { body, tag, icon: "icons/icon-192.png" }); } catch (e) { /* 모바일 Chrome은 생성자 미지원 */ }
}

/* ───────── 테마 ───────── */
function initTheme() {
  if (localStorage.getItem(KEY_BOARD) === "1") document.body.classList.add("board-mode");
  applyTheme();
  setInterval(applyTheme, 60 * 1000);
}

/* 키보드가 올라와도 가족톡 입력창이 가려지지 않게, 지금 보이는 화면(visualViewport) 높이를 --vvh로 알려 줍니다.
   키보드가 올라온 것으로 보이면 body.kbd-open을 켜서 가족톡 화면을 키보드 바로 위까지만 쓰고
   하단 탭바는 잠깐 내립니다. 키보드가 닫히면(포커스가 빠지면) 원래대로 돌아옵니다. */
function initViewport() {
  const root = document.documentElement;
  let baseH = 0;   // 키보드가 없을 때의 화면 높이 (입력 중이 아닐 때 계속 갱신)
  let raf = 0;

  const typing = () => {
    const a = document.activeElement;
    return !!a && (a.tagName === "TEXTAREA" || !!a.closest?.(".chat-input-bar"));
  };

  const apply = () => {
    raf = 0;
    const vv = window.visualViewport;
    const h = Math.round((vv && vv.height) || window.innerHeight || 0);
    const top = Math.round((vv && vv.offsetTop) || 0);
    if (h > 0) {
      root.style.setProperty("--vvh", h + "px");
      root.style.setProperty("--vvt", top + "px");
    }
    const onChat = activeTab === "chat" && !document.body.classList.contains("board-mode");
    const isTyping = onChat && typing();
    if (!isTyping) baseH = h; // 입력 중이 아니면 이 높이가 ‘키보드 없을 때’ 높이
    // 화면이 120px 넘게 줄었는데 입력 중이면 키보드가 올라온 것으로 봅니다 (크롬·안드로이드 앱 모두)
    const kbd = isTyping && baseH - h >= 120;
    if (kbd !== document.body.classList.contains("kbd-open")) {
      document.body.classList.toggle("kbd-open", kbd);
      const box = $("#c-list");
      if (box) box.scrollTop = box.scrollHeight; // 방금 온 메시지가 키보드 위에서 바로 보이게
    }
  };

  const sync = () => { if (!raf) raf = requestAnimationFrame(apply); };
  syncViewport = sync;

  sync();
  window.addEventListener("resize", sync);
  window.addEventListener("orientationchange", () => { baseH = 0; sync(); });
  window.visualViewport?.addEventListener("resize", sync);
  window.visualViewport?.addEventListener("scroll", sync);
  document.addEventListener("focusin", sync);
  document.addEventListener("focusout", () => setTimeout(sync, 60));
}

function applyTheme() {
  const pref = localStorage.getItem(KEY_THEME) || "auto";
  const h = new Date().getHours();
  const dark = pref === "dark" || (pref === "auto" && (h >= 21 || h < 7));
  document.body.classList.toggle("dark", dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#16151a" : "#fff8f2");
  const btn = $("#btn-dark");
  if (btn) btn.textContent = dark ? "☀️" : "🌙";
}

/* ───────── PWA (홈 화면 설치) ───────── */
function registerSW() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW", e));
    });
  }
}

function isStandalone() {
  try {
    return (window.matchMedia && (window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches || window.matchMedia("(display-mode: minimal-ui)").matches))
      || window.navigator.standalone === true
      || (document.referrer || "").startsWith("android-app://");
  } catch (e) { return false; }
}

function initInstall() {
  const onbBtn = $("#onb-install");
  if (onbBtn) onbBtn.addEventListener("click", () => doInstall());
  const goBtn = $("#ib-go");
  if (goBtn) goBtn.addEventListener("click", () => doInstall());
  const xBtn = $("#ib-x");
  if (xBtn) xBtn.addEventListener("click", () => {
    localStorage.setItem(KEY_INSTALL_HIDE, String(Date.now()));
    refreshInstallUI();
  });
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    refreshInstallUI();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    localStorage.removeItem(KEY_INSTALL_HIDE);
    toast("홈 화면에 앱으로 설치했어요", { icon: "📲", sub: "이제 아이콘으로 바로 열려요" });
    refreshInstallUI();
  });
  try {
    const mq = window.matchMedia("(display-mode: standalone)");
    if (mq.addEventListener) mq.addEventListener("change", refreshInstallUI);
  } catch (e) { /* noop */ }
  setTimeout(refreshInstallUI, 400);
}

function refreshInstallUI() {
  const standalone = isStandalone();
  const hidAt = Number(localStorage.getItem(KEY_INSTALL_HIDE) || 0);
  const dismissed = hidAt > 0 && Date.now() - hidAt < 7 * 86400000; // 닫으면 일주일은 다시 안 보여 줌
  const onbBtn = $("#onb-install");
  if (onbBtn) onbBtn.classList.toggle("hidden", standalone);
  const bar = $("#install-bar");
  if (bar) {
    const main = $("#screen-main");
    const inBoard = !!(main && !main.classList.contains("hidden"));
    bar.classList.toggle("hidden", standalone || dismissed || !inBoard || activeTab === "chat");
  }
  const setBtn = $("#set-install");
  if (setBtn) setBtn.textContent = standalone ? "설치됨" : "설치";
  window.__pwa = { standalone, promptReady: !!installPrompt, ua: navigator.userAgent };
}

/* 설치 안내 (설치 프롬프트를 지원하지 않는 브라우저용) */
function detectPlatform() {
  const ua = navigator.userAgent || "";
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

const INSTALL_GUIDE = {
  samsung: { label: "갤럭시 · 삼성 인터넷", steps: [
    "화면 <b>맨 아래 가운데의 ≡ 메뉴</b> 버튼을 누르세요.",
    "목록에서 <b>‘홈 화면에 추가’</b>를 누르고 <b>‘추가’</b>를 확인하세요.",
  ] },
  android: { label: "안드로이드 크롬", steps: [
    "오른쪽 위 <b>⋮ 메뉴</b>를 누르세요.",
    "<b>‘앱 설치’</b>(또는 ‘홈 화면에 추가’)를 누르고 <b>‘설치’</b>를 확인하세요.",
  ] },
  ios: { label: "아이폰 · 아이패드 사파리", steps: [
    "사파리 아래쪽의 <b>공유 버튼(⬆️)</b>을 누르세요.",
    "목록을 내려 <b>‘홈 화면에 추가’</b>를 누른 뒤 오른쪽 위 <b>‘추가’</b>를 확인하세요.",
  ] },
  desktop: { label: "컴퓨터 브라우저", steps: [
    "주소창 오른쪽의 <b>설치 아이콘</b>이나 <b>⋮ 메뉴 → ‘앱 설치’</b>를 누르세요.",
    "<b>‘설치’</b>를 확인하면 앱처럼 창이 열립니다.",
  ] },
};

function openInstallGuide() {
  const order = ["samsung", "android", "ios", "desktop"];
  let cur = detectPlatform();
  const tabs = el("div", { class: "ig-tabs" });
  const list = el("div", { class: "ig-steps" });
  for (const key of order) {
    tabs.append(el("button", {
      class: "chip" + (key === cur ? " on" : ""),
      text: INSTALL_GUIDE[key].label,
      onclick: () => { cur = key; paint(); },
    }));
  }
  function paint() {
    tabs.querySelectorAll(".chip").forEach((b, i) => b.classList.toggle("on", order[i] === cur));
    list.innerHTML = "";
    INSTALL_GUIDE[cur].steps.forEach((s, i) => {
      list.append(el("div", { class: "ig-step" }, [
        el("span", { class: "ig-num", text: String(i + 1) }),
        el("div", { class: "ig-t", html: s }),
      ]));
    });
  }
  paint();
  const body = el("div");
  body.append(el("p", { class: "hint", style: { marginTop: "0" }, text: "설치하면 주소창 없는 전체 화면 앱으로 열려요. 가족마다 각자 폰·태블릿에 한 번씩 설치하면 돼요." }));
  body.append(tabs);
  body.append(list);
  body.append(el("p", { class: "hint", style: { marginTop: "12px" }, html: "💡 <b>아이들 폰</b>은 보호자 폰에서 만든 가족 코드를 넣고 설치하면 같은 보드를 함께 봐요." }));
  const modal = openModal({
    title: "홈 화면에 앱으로 설치하기",
    body,
    footer: el("div", { class: "modal-foot" }, [el("button", { class: "btn", text: "확인", onclick: () => modal.close() })]),
  });
}

async function doInstall() {
  if (isStandalone()) {
    toast("이미 앱으로 실행 중이에요", { icon: "✅", sub: "홈 화면 아이콘으로 열면 주소창이 없어요" });
    return;
  }
  if (installPrompt) {
    const ev = installPrompt;
    installPrompt = null;
    try {
      ev.prompt();
      const res = await ev.userChoice;
      if (res && res.outcome === "accepted") {
        localStorage.removeItem(KEY_INSTALL_HIDE);
        toast("앱을 설치했어요", { icon: "📲", sub: "홈 화면 아이콘으로 바로 열려요" });
      } else {
        toast("설치는 나중에 언제든 할 수 있어요", { icon: "🙂" });
      }
    } catch (e) {
      openInstallGuide();
    }
    refreshInstallUI();
    return;
  }
  openInstallGuide();
}

