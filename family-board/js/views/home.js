// 홈 — 가족 현황판
import { $, el, esc, toast, openModal, todayStr, dateLabel, hhmm, toMin, addMinutes, nowMin, DAY_KO, relTime, shortMD, dday } from "../util.js";
import { mergePath, writePath } from "../db.js";
import { store, STATUS_OPTIONS } from "../store.js";
import { renderHome as renderNotices, noticeList, openNoticeForm, openNoticesModal } from "./notices.js";
import * as Prep from "./prep.js";
import * as Praise from "./praise.js";
import * as Days from "./days.js";
import * as Weather from "../weather.js";
import { loadHomeLayout, visibleSections, HOME_LAYOUT_EVENT } from "../home-sections.js";
import { toggleRoutine, canToggleRoutine } from "../routines.js";
import { routineForm } from "./schedule.js";

let root = null;
let clockTimer = null;
let wxAt = 0;
let renderedSig = null; // 지금 그려 둔 레이아웃 (보드 / 일반 + 현황판 화면 구성)

const isBoardLayout = () => document.body.classList.contains("board-mode");

/* ── 상태 변경 권한 — 이 기기의 '나'(meId) 카드만 바꿀 수 있습니다 ──
   meId가 비어 있거나 거실 보드(__board__)면 어떤 카드도 바꿀 수 없어요. */
function canEditMember(memberId) {
  return !!memberId && store.isMemberId(store.meId) && memberId === store.meId;
}
function lockNotice() {
  const sub = store.isBoard()
    ? "거실 보드는 보기 전용이에요"
    : store.isMemberId(store.meId)
      ? `${store.nameOf(store.meId)} 님 카드에서만 바꿀 수 있어요`
      : "설정에서 이 기기의 사용자를 먼저 골라 주세요";
  toast("본인 상태만 바꿀 수 있어요", { icon: "🔒", sub });
}
function blockEdit(memberId) {
  if (canEditMember(memberId)) return false;
  lockNotice();
  return true;
}

/* ── 일반(폰·태블릿) 레이아웃 ──
   휴대폰(≤820px)에서는 hero를 CSS로 숨기고 상단 헤더가 그 역할을 합니다.
   가족 카드는 공지 바로 아래(2×2)에 와서 스크롤 없이 네 명이 다 보입니다.
   각 섹션은 설정 > 현황판 화면 구성에서 켜고 끄거나 순서를 바꿀 수 있어요(기기별 저장). */
const SECTION_HTML = {
  hero: () => `
      <div class="card hero" data-sec="hero">
        <div>
          <div class="fam" id="h-fam">우리 가족</div>
          <div class="sub" id="h-sub">가족들의 지금 모습</div>
        </div>
        <div class="now">
          <div class="t" id="h-time">--:--</div>
          <div class="d"><span id="h-date"></span><span class="wx hidden" id="h-wx"></span></div>
        </div>
      </div>`,
  notices: () => `      <div id="h-notices" data-sec="notices"></div>`,
  members: () => `      <div class="member-grid" id="h-members" data-sec="members"></div>`,
  routines: () => `
      <div class="card" id="h-routines-card" data-sec="routines">
        <div class="card-h">
          <h3>✅ 오늘의 루틴</h3>
          <span class="spacer"></span>
          <button class="btn sm ghost" id="h-routines-add" type="button">+ 루틴</button>
        </div>
        <div id="h-routines"></div>
      </div>`,
  prep: () => `      <div id="h-prep" data-sec="prep"></div>`,
  praise: () => `      <div id="h-praise" data-sec="praise"></div>`,
  days: () => `      <div id="h-days" data-sec="days"></div>`,
  pickup: () => `
      <div class="card" data-sec="pickup">
        <div class="card-h"><h3>🚗 오늘 픽업 담당</h3><span class="spacer"></span><span class="tiny muted" id="h-pickup-date"></span></div>
        <div id="h-pickup"></div>
      </div>`,
  timeline: () => `
      <div class="card" data-sec="timeline">
        <div class="card-h"><h3>🕒 오늘의 타임라인</h3><span class="spacer"></span><span class="pill-now" id="h-nowpill">지금</span></div>
        <div class="tl" id="h-timeline"></div>
      </div>`,
  today: () => `
      <div class="card" id="h-today-events-card" data-sec="today">
        <div class="card-h"><h3>📌 오늘 챙길 일</h3><span class="spacer"></span><span class="tiny muted" id="h-today-count"></span></div>
        <div id="h-today-events"></div>
      </div>`,
};

function normalMarkup() {
  const ids = visibleSections(loadHomeLayout(store.code));
  const body = ids.map((id) => SECTION_HTML[id]?.() || "").filter(Boolean).join("\n");
  return `\n    <section class="home">\n${body}\n    </section>`;
}

/* ── 📺 거실 보드 레이아웃 (2안: 상단 4열 가로형 + 하단 3열 위젯) ── */
const boardMarkup = () => `
    <section class="home board-home">
      <header class="bh">
        <div class="bh-brand">
          <span class="bh-logo">🏠</span>
          <span class="bh-brand-t"><b id="h-fam">우리 가족</b><i>현황판</i></span>
        </div>
        <div class="bh-now">
          <b class="num" id="h-time">--:--</b>
          <span class="num" id="h-date"></span>
        </div>
        <div class="bh-right">
          <div class="bh-wx" id="h-wx" title="현재 위치 날씨"></div>
          <button class="bh-btn" id="bh-dark" type="button" title="낮/밤 모드" aria-label="낮/밤 모드">🌙</button>
          <button class="bh-btn" id="bh-board" type="button" title="보드 모드 끄기" aria-label="보드 모드">📺</button>
        </div>
      </header>
      <div class="bh-banner" id="h-banner"></div>
      <div class="bh-members" id="h-members"></div>
      <div class="bh-routines" id="h-routines-b"></div>
      <div class="bh-widgets">
        <div class="bh-w" id="h-prep"></div>
        <div class="bh-w" id="h-praise"></div>
        <div class="bh-w" id="h-days"></div>
      </div>
      <div class="bh-tl" id="h-timeline"></div>
    </section>`;

export function mount(container) {
  root = container;
  wxAt = 0;
  renderedSig = null;
  container.innerHTML = "";
  window.addEventListener("wb:layout", onLayout);
  window.addEventListener(HOME_LAYOUT_EVENT, onLayout);
  narrowMq.addEventListener?.("change", onNarrowChange);
  ensureLayout();
  tickClock();
  clockTimer = setInterval(tickClock, 1000 * 15);
  update();
}

function onLayout() { if (root && root.isConnected) update(); }

/* ── 휴대폰 폭(≤820px)에서만 다른 배치: 상단 헤더에 날씨, 공지는 한 줄 요약 ── */
const narrowMq = window.matchMedia("(max-width: 820px)");
function onNarrowChange() { wxAt = 0; if (root && root.isConnected) update(); }

/* 이번에 그릴 뼈대의 지문 — 보드/일반 모드 + 현황판 화면 구성(보이는 섹션·순서) */
function layoutSignature() {
  if (isBoardLayout()) return "board";
  const { order, hidden } = loadHomeLayout(store.code);
  return `normal|${order.join(",")}|${hidden.join(",")}`;
}

/* 보드 ↔ 일반 레이아웃이나 화면 구성이 바뀌면 뼈대를 다시 그립니다 */
function ensureLayout() {
  if (!root) return;
  const board = isBoardLayout();
  const sig = layoutSignature();
  if (renderedSig === sig) return;
  renderedSig = sig;
  wxAt = 0;
  root.innerHTML = board ? boardMarkup() : normalMarkup();
  if (board) {
    $("#bh-dark", root)?.addEventListener("click", () => {
      window.dispatchEvent(new CustomEvent("wb:toggletheme"));
      setTimeout(syncBoardBtns, 40);
    });
    $("#bh-board", root)?.addEventListener("click", () => window.dispatchEvent(new CustomEvent("wb:toggleboard")));
    syncBoardBtns();
  } else {
    $("#h-routines-add", root)?.addEventListener("click", () => routineForm());
  }
  tickClock(); // 보드 ↔ 일반 전환 직후에도 시계가 --:--로 남지 않게
}

function syncBoardBtns() {
  const dark = $("#bh-dark", root || document);
  if (dark) dark.textContent = document.body.classList.contains("dark") ? "☀️" : "🌙";
  const bb = $("#bh-board", root || document);
  if (bb) bb.classList.toggle("on", document.body.classList.contains("board-mode"));
}

export function unmount() {
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  window.removeEventListener("wb:layout", onLayout);
  window.removeEventListener(HOME_LAYOUT_EVENT, onLayout);
  narrowMq.removeEventListener?.("change", onNarrowChange);
}

function tickClock() {
  const t = $("#h-time", root || document);
  if (!t) return;
  const d = new Date();
  t.textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const dt = $("#h-date", root || document);
  if (dt) dt.textContent = dateLabel(d);
  if (isBoardLayout()) renderBoardTimeline();
  else paintNowLine();
  syncBoardBtns();
}

function paintNowLine() {
  const tl = $("#h-timeline", root || document);
  if (!tl) return;
  const pct = posPct(nowMin(new Date()));
  tl.querySelectorAll(".tl-now").forEach((n) => (n.style.left = pct + "%"));
}

const TL_START = 6 * 60, TL_END = 24 * 60;
function posPct(min) {
  const clamped = Math.min(TL_END, Math.max(TL_START, min));
  return ((clamped - TL_START) / (TL_END - TL_START)) * 100;
}

export function update() {
  if (!root || !root.isConnected) return;
  ensureLayout();
  if (isBoardLayout()) { updateBoard(); return; }
  const fam = $("#h-fam", root);
  if (fam) fam.textContent = store.meta?.name || "우리 가족";
  const sub = $("#h-sub", root);
  if (sub) {
    const online = Object.values(store.presence || {}).filter((p) => p?.online).length;
    const home = store.memberList().filter((m) => store.statusOf(m.id)?.state === "home").length;
    sub.textContent = `${store.memberList().length}명 · 지금 접속 ${online}명 · 집에 ${home}명`;
  }
  renderMembers();
  renderNotices($("#h-notices", root));
  renderGlance();
  renderRoutines();
  renderPickup($("#h-pickup", root));
  renderTimeline();
  renderTodayEvents();
}

/* ── 📺 보드 레이아웃 갱신 ── */
function updateBoard() {
  const fam = $("#h-fam", root);
  if (fam) fam.textContent = store.meta?.name || "우리 가족";
  renderBoardBanner();
  renderBoardMembers();
  renderBoardRoutines();
  renderBoardGlance();
  renderBoardTimeline();
  paintWeather(true);
}

/* ── 🎒 준비물 · 🌟 칭찬 · 🎂 다가오는 날 · 🚗 픽업 (보드는 3칸 위젯) ── */
function renderGlance() {
  Prep.renderCard($("#h-prep", root), {});
  Praise.renderCard($("#h-praise", root), {});
  Days.renderCard($("#h-days", root), {});
  paintWeather(false);
}

function renderBoardGlance() {
  Prep.renderCard($("#h-prep", root), { board: true });
  Praise.renderCard($("#h-praise", root), { board: true });
  Days.renderCard($("#h-days", root), { board: true, renderPickup: (node) => renderPickup(node, { board: true }) });
  paintWeather(true);
}

/* ── ✅ 오늘의 루틴 ──
   자녀 기기에서는 본인의 루틴만, 보호자 기기에서는 가족 모두의 루틴을 보여 줍니다.
   (아이는 자기 것만 바로 체크, 부모는 아이들이 했는지 한눈에 확인) */
function routineGroups() {
  const me = store.isMemberId(store.meId) ? store.member(store.meId) : null;
  const mineOnly = !!me && me.role !== "parent";
  const list = store.memberList();
  const groups = [];
  for (const m of list) {
    if (mineOnly && m.id !== store.meId) continue;
    const items = store.routinesFor(m.id);
    if (items.length) groups.push({ m, items });
  }
  if (!mineOnly) {
    // 보호자 기기: 아이들 루틴을 위로, 그다음 내 것, 그다음 나머지
    const rank = (m) => (m.role === "child" ? 0 : m.id === store.meId ? 1 : 2);
    groups.sort((a, b) => rank(a.m) - rank(b.m));
  }
  return { groups, mineOnly };
}

function renderRoutines() {
  const box = $("#h-routines", root);
  if (!box) return;
  box.innerHTML = "";
  const { groups, mineOnly } = routineGroups();
  if (!groups.length) {
    box.append(el("div", {
      class: "empty",
      html: mineOnly
        ? "<span class='big'>🌱</span>아직 내 루틴이 없어요.<br/>‘+ 루틴’으로 양치·숙제를 더해 보세요."
        : "<span class='big'>🌱</span>아직 등록된 루틴이 없어요.<br/>‘+ 루틴’으로 양치·숙제·가방 챙기기를 더해 보세요.",
    }));
    return;
  }
  for (const { m, items } of groups) {
    const mine = m.id === store.meId;
    const done = items.filter((r) => store.isRoutineDone(r.id)).length;
    const allDone = done === items.length;
    const wrap = el("div", { class: "hm-r" + (mine ? " mine" : "") });
    wrap.append(el("div", { class: "hm-r-h" }, [
      el("span", { class: "hm-r-who", text: mine ? `${m.emoji || "🙂"} 내 루틴` : `${m.emoji || "🙂"} ${m.name}` }),
      el("span", { class: "spacer" }),
      el("span", { class: "hm-r-cnt" + (allDone ? " done" : ""), text: allDone ? "모두 완료 🌟" : `${done}/${items.length}` }),
    ]));
    const list = el("div", { class: "hm-r-list" });
    for (const r of items) {
      const isDone = store.isRoutineDone(r.id);
      const canDo = canToggleRoutine(m.id);
      list.append(el("button", {
        type: "button",
        class: "hm-r-it" + (isDone ? " done" : "") + (canDo ? "" : " lock"),
        "aria-pressed": isDone ? "true" : "false",
        "aria-label": `${r.title} ${isDone ? "완료 취소" : "완료로 표시"}`,
        onclick: () => toggleRoutine(m.id, r.id, !isDone),
      }, [
        el("span", { class: "hm-r-ck", text: "✓" }),
        el("span", { class: "hm-r-t", text: `${r.emoji ? r.emoji + " " : ""}${r.title}` }),
      ]));
    }
    wrap.append(list);
    box.append(wrap);
  }
  const gotToday = store.isMemberId(store.meId) && store.praiseOf(store.meId).lastAutoDate === todayStr();
  box.append(el("button", {
    type: "button", class: "hm-r-more",
    text: gotToday ? "🌟 오늘 스티커 받았어요 · 일정 탭에서 관리" : "일정 탭에서 루틴 관리 ›",
    onclick: () => document.querySelector('.tab[data-tab="schedule"]')?.click(),
  }));
}

/* ── 📺 보드: 가족 모두의 오늘의 루틴 (읽기 전용) ── */
function renderBoardRoutines() {
  const box = $("#h-routines-b", root);
  if (!box) return;
  box.innerHTML = "";
  const rows = [];
  for (const m of store.memberList()) {
    const items = store.routinesFor(m.id);
    if (items.length) rows.push({ m, items });
  }
  if (!rows.length) { box.hidden = true; return; }
  box.hidden = false;
  box.append(el("div", { class: "br-lab" }, [
    el("span", { class: "br-lab-ic", text: "✅" }),
    el("span", { class: "br-lab-t", text: "오늘의 루틴" }),
  ]));
  for (const { m, items } of rows) {
    const done = items.filter((r) => store.isRoutineDone(r.id)).length;
    const allDone = done === items.length;
    const col = el("div", { class: "br-col" + (allDone ? " done" : "") + (items.length > 3 ? " many" : "") });
    col.style.setProperty("--mc", m.color || store.colorOf(m.id));
    col.append(el("div", { class: "br-h" }, [
      el("span", { class: "br-em", text: m.emoji || "🙂" }),
      el("span", { class: "br-nm", text: m.name }),
      el("span", { class: "br-ct" + (allDone ? " done" : ""), text: `${done}/${items.length}` }),
    ]));
    const rows = el("div", { class: "br-items" });
    for (const r of items) {
      const isDone = store.isRoutineDone(r.id);
      rows.append(el("div", { class: "br-it" + (isDone ? " done" : ""), title: `${r.title} · ${isDone ? "완료" : "남음"}` }, [
        el("span", { class: "br-ck", text: isDone ? "☑" : "☐" }),
        el("span", { class: "br-t", text: r.title }),
      ]));
    }
    col.append(rows);
    col.append(el("div", { class: "br-prog" }, [el("i", { style: { width: Math.round((done / items.length) * 100) + "%" } })]));
    box.append(col);
  }
}

function paintWeather(boardMode) {
  // 휴대폰 일반 화면은 hero 카드가 없으므로 상단 헤더의 칩에 그립니다
  const mobile = !boardMode && narrowMq.matches;
  const node = mobile ? $("#tb-wx", document) : $("#h-wx", root);
  if (!node) return;
  if (Date.now() - wxAt < 60000 && node.childElementCount) return;
  wxAt = Date.now();
  // 지역 이름은 GPS로 얻은 실제 위치에서 가져옵니다.
  if (boardMode) Weather.paint(node, { compact: true, forcePop: true });
  else Weather.paint(node, { compact: false });
}

function renderMembers() {
  const box = $("#h-members", root);
  if (!box) return;
  const members = store.memberList();
  box.innerHTML = "";
  if (!members.length) {
    box.append(el("div", { class: "empty", html: "<span class='big'>👪</span>구성원을 먼저 추가해 주세요.<br/>설정 화면에서 추가할 수 있어요." }));
    return;
  }
  for (const m of members) {
    const st = store.statusOf(m.id) || {};
    const color = m.color || store.colorOf(m.id);
    const on = !!store.presence?.[m.id]?.online; // 접속 중일 때만 초록 점 (오프라인은 표시 안 함)
    const mine = m.id === store.meId;
    const opt = STATUS_OPTIONS.find((o) => o.key === st.state);
    const card = el("div", { class: "member-card" + (mine ? " mine" : " readonly"), style: { "--mc": color } });
    // 휴대폰에서는 카드를 눌러 상태를 바꿉니다 (빠른 상태 버튼은 CSS로 숨김)
    if (mine) card.addEventListener("click", () => { if (narrowMq.matches) openBoardEdit(m.id); });
    const left = el("div", { class: "mc-left" });
    const head = [
      el("span", { class: "mc-emoji", text: m.emoji || "🙂" }),
      el("span", { class: "mc-name" }, [
        el("span", { class: "mc-name-t", text: m.name }),
        // 넓은 화면에서는 이름 뒤 ' (나)', 휴대폰에서는 이름 옆 작은 '나' 배지
        mine ? el("span", { class: "mc-me-txt", text: " (나)" }) : null,
      ]),
      mine ? el("span", { class: "mc-me", text: "나" }) : null,
      on ? el("span", { class: "mc-online on", title: "앱 사용 중" }) : null,
    ];
    if (mine) head.push(el("button", { class: "mc-edit", text: "상태 바꾸기", title: "내 상태 바꾸기", onclick: () => openBoardEdit(m.id) }));
    left.append(el("div", { class: "mc-head" }, head));
    // 상태 글씨 — 휴대폰에서는 아이콘 없이 큼직하게(17px), 아이콘은 오른쪽 원형 배지가 맡습니다
    const stateLine = el("div", { class: "mc-state" + (opt ? "" : " is-none") }, [
      opt ? el("span", { class: "mc-st-ic", text: opt.icon }) : null,
      el("span", { class: "mc-st-tx", text: opt ? opt.label : (mine ? "상태를 알려 주세요" : "상태 없음") }),
    ]);
    if (st.place) stateLine.append(el("span", { class: "mc-place", text: "📍 " + st.place }));
    left.append(stateLine);
    card.append(left);
    // 위치·귀가 시간·한마디·상태 버튼은 본인 카드에만
    if (mine) {
      left.append(el("button", {
        class: "mc-loc" + (st.place ? " on" : ""),
        text: st.place ? "📍 위치 바꾸기" : "📍 어디에요?",
        onclick: () => openLocation(m.id),
      }));
    }
    if (st.place) left.append(el("div", { class: "mc-place-b", text: "📍 " + st.place }));
    // 귀가 시간은 있을 때만 둥근 칩 한 줄 (없으면 자리를 차지하지 않음)
    if (st.eta) {
      left.append(el("div", { class: "mc-eta" }, [
        el("span", { class: "mc-eta-lab", text: "🕒 귀가 예정 " }),
        el("b", { class: "num", text: st.eta }),
        el("span", { class: "mc-eta-unit", text: "귀가" }),
        st.updatedAt ? el("span", { class: "mc-eta-sub", text: ` · ${relTime(st.updatedAt)} 업데이트` }) : null,
      ]));
    } else if (mine) {
      left.append(el("div", { class: "mc-eta is-empty", text: "🕒 귀가 예정 시간 없음" }));
    }
    // 위치·한마디는 휴대폰에서 한 줄로 접어 보여 줍니다
    const metaBits = [st.place ? "📍 " + st.place : "", st.note ? "📝 " + st.note : ""].filter(Boolean);
    if (metaBits.length) left.append(el("div", { class: "mc-meta", text: metaBits.join("  ·  "), title: metaBits.join(" · ") }));
    if (st.note) {
      left.append(el("div", { class: "mc-note" }, [
        el("span", { class: "mc-note-ic", text: "📝 " }),
        el("span", { text: st.note }),
      ]));
    }
    // 카드 오른쪽 — 파스텔 원형 배지 안에 큰 상태 이모지 (휴대폰 2안)
    card.append(el("div", { class: "mc-orb" + (opt ? "" : " is-none"), "aria-hidden": "true" }, [
      el("span", { class: "mc-orb-ic", text: opt ? opt.icon : "🙂" }),
    ]));

    if (mine) {
      const chips = el("div", { class: "mc-chips" });
      for (const o of STATUS_OPTIONS) {
        chips.append(el("button", {
          class: st.state === o.key ? "on" : "",
          text: `${o.icon} ${o.label}`,
          onclick: () => setStatus(m.id, o.key),
        }));
      }
      card.append(chips);

      card.append(el("div", { class: "mc-foot" }, [
        el("button", { class: "mini", text: "🕒 귀가 시간", onclick: () => openEta(m.id) }),
        el("button", { class: "mini", text: "📝 한마디", onclick: () => openNote(m.id) }),
      ]));
    } else {
      card.title = `${m.name} 님 상태 · 본인만 바꿀 수 있어요`;
      card.addEventListener("click", () => lockNotice());
    }
    box.append(card);
  }
}

/* ── 📺 보드: 전폭 공지 배너 ── */
function renderBoardBanner() {
  const box = $("#h-banner", root);
  if (!box) return;
  box.innerHTML = "";
  const list = noticeList();
  const n = list.find((x) => x.pinned) || list[0];

  box.append(el("span", { class: "bn-lab" }, [el("em", { text: "📢" }), el("span", { text: "가족 공지" })]));
  if (!n) {
    box.append(el("span", { class: "bn-txt bn-empty", text: "가족에게 알릴 일을 남겨 보세요" }));
  } else {
    box.append(el("span", { class: "bn-txt", text: n.title || "(제목 없음)", title: n.title || "" }));
    if (n.startDate) {
      const s = shortMD(n.startDate);
      const e = n.endDate && n.endDate !== n.startDate ? shortMD(n.endDate) : "";
      box.append(el("span", { class: "bn-sub num", text: e ? `${s} ~ ${e}` : s }));
      const d = dday(n.startDate);
      if (d !== null && d >= 0) box.append(el("span", { class: "bn-dd num", text: d === 0 ? "오늘" : `D-${d}` }));
    }
  }
  box.append(el("span", { class: "spacer" }));
  box.append(el("button", { class: "bn-btn", type: "button", text: "+ 공지 쓰기", onclick: () => openNoticeForm() }));
  box.append(el("button", { class: "bn-btn ghost", type: "button", text: "전체 보기", onclick: () => openNoticesModal() }));
}

/* ── 📺 보드: 가족 4명 가로 카드 ── */
function renderBoardMembers() {
  const box = $("#h-members", root);
  if (!box) return;
  const members = store.memberList();
  box.style.setProperty("--cols", String(Math.min(Math.max(members.length, 1), 4) || 4));
  box.innerHTML = "";
  if (!members.length) {
    box.append(el("div", { class: "bm-empty", html: "<b>👪 구성원을 먼저 추가해 주세요</b><span>설정 화면에서 추가할 수 있어요</span>" }));
    return;
  }
  for (const m of members) {
    const st = store.statusOf(m.id) || {};
    const color = m.color || store.colorOf(m.id);
    const on = store.presence?.[m.id]?.online;
    const opt = STATUS_OPTIONS.find((o) => o.key === st.state);
    const mine = m.id === store.meId;
    const card = el("div", {
      class: "bm" + (opt ? "" : " none") + (mine ? " mine" : " ro"),
      title: mine ? "내 상태 바꾸기" : `${m.name} 님 상태 · 본인만 바꿀 수 있어요`,
      role: mine ? "button" : null,
      tabindex: mine ? "0" : null,
    });
    card.style.setProperty("--mc", color);
    card.addEventListener("click", () => { if (mine) openBoardEdit(m.id); else lockNotice(); });
    if (mine) {
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openBoardEdit(m.id); }
      });
    }
    card.append(el("div", { class: "bm-top" }, [
      el("span", { class: "bm-av", text: m.emoji || "🙂" }),
      el("span", { class: "bm-nm", text: m.name + (mine ? " (나)" : "") }),
      el("span", { class: "bm-on" + (on ? " on" : ""), title: on ? "앱 사용 중" : "오프라인" }),
    ]));
    card.append(el("div", { class: "bm-st" }, [
      el("span", { class: "bm-st-ic", text: opt ? opt.icon : "🙂" }),
      el("span", { class: "bm-st-tx", text: opt ? opt.label : "상태 없음" }),
    ]));
    const meta = boardMetaEl(m, st, mine);
    if (meta) card.append(meta);
    card.append(el("div", { class: "bm-line" }));
    box.append(card);
  }
}

/* 카드 아래 한 줄 — 픽업 담당 · 귀가 예정 · 지금 있는 곳 (mutable: 본인 카드에만 조작 안내) */
function boardMetaEl(m, st, mine = false) {
  const pick = store.pickup || {};
  const kids = store.children();
  const pickMine = kids.find((k) => pick[k.id]?.by === m.id);
  let ic = "", strong = "", txt = "";
  if (pickMine) {
    ic = "🚗";
    strong = pick[pickMine.id]?.time || "";
    txt = kids.length > 1 && pick[pickMine.id]?.time ? `${pickMine.name} 픽업` : "오늘 픽업 담당";
  } else if (m.role === "child" && pick[m.id]?.time) {
    ic = "🚸";
    strong = pick[m.id].time;
    txt = "하원";
  } else if (st.eta) {
    ic = "🕗";
    strong = st.eta;
    txt = "귀가 예정";
  } else if (st.place) {
    ic = "📍";
    txt = st.place;
  }
  if (!txt && !mine) return null; // 다른 사람 카드에는 조작 안내를 띄우지 않아요
  const node = el("div", { class: "bm-meta" + (txt ? "" : " is-none") });
  if (!txt) {
    node.append(el("span", { class: "bm-meta-none", text: "눌러서 상태 바꾸기" }));
    return node;
  }
  node.append(el("span", { class: "bm-meta-ic", text: ic }));
  if (strong) node.append(el("b", { class: "num", text: strong }));
  node.append(el("span", { class: "bm-meta-tx", text: txt }));
  return node;
}

/* ── 📺 보드: 맨 아래 슬림 타임라인 바 ── */
function renderBoardTimeline() {
  const box = $("#h-timeline", root);
  if (!box || !box.isConnected) return;
  box.innerHTML = "";
  box.append(el("span", { class: "btl-lab" }, [el("span", { text: "🕗" }), el("span", { text: "오늘의 타임라인" })]));
  const strip = el("div", { class: "btl-evs" });
  const day = new Date().getDay();
  const events = store.eventsFor(null, day).filter((e) => e.start);
  if (!events.length) {
    strip.append(el("span", { class: "btl-none", text: "오늘 등록된 일정이 없어요" }));
  } else {
    const now = nowMin(new Date());
    let nextIdx = events.findIndex((e) => (toMin(e.start) ?? 0) >= now);
    if (nextIdx < 0) nextIdx = events.length - 1;
    events.slice(0, 7).forEach((ev, i) => {
      strip.append(el("span", { class: "btl-ev" + (i === nextIdx ? " on" : "") }, [
        el("span", { class: "btl-t num", text: ev.start }),
        el("span", { class: "btl-dot" }),
        el("span", { class: "btl-l", text: [store.emojiOf(ev.memberId), ev.title].filter(Boolean).join(" ") }),
      ]));
    });
  }
  box.append(strip);
}

async function setStatus(memberId, state) {
  if (blockEdit(memberId)) return;
  try {
    const patch = { state, updatedAt: Date.now(), by: store.meId };
    // 집·잠으로 바뀌면 위치는 자동으로 지웁니다
    if (state === "home" || state === "sleep") {
      patch.place = null;
      const st = store.statusOf(memberId) || {};
      if (st.eta) patch.eta = null;
    }
    await mergePath(store.code, `status/${memberId}`, patch);
    if (state === "out" || state === "moving" || state === "academy") openLocation(memberId);
  } catch (e) {
    toast("상태를 저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
  }
}

/* ── 거실 보드: 카드에서 한 번에 상태·위치·귀가시간·한마디 바꾸기 ── */
function openBoardEdit(memberId) {
  if (blockEdit(memberId)) return;
  const st = store.statusOf(memberId) || {};
  const who = store.nameOf(memberId);
  let state = st.state || null;

  const body = el("div");

  /* 7가지 상태 */
  const grid = el("div", { class: "status-grid" });
  const btns = [];
  const paint = () => btns.forEach((b, i) => b.classList.toggle("on", STATUS_OPTIONS[i].key === state));
  for (const o of STATUS_OPTIONS) {
    const b = el("button", {
      type: "button", class: "status-btn",
      onclick: () => { state = state === o.key ? null : o.key; paint(); },
    }, [
      el("span", { class: "sb-ic", text: o.icon }),
      el("span", { class: "sb-tx", text: o.label }),
    ]);
    btns.push(b);
    grid.append(b);
  }
  paint();
  body.append(el("div", { class: "place-gt", style: { marginTop: "0" }, text: "지금 상태" }), grid);

  /* 위치 */
  const placeInput = el("input", { class: "input", placeholder: "예) 이마트 운정점, 국립항공박물관, 할머니 댁", value: st.place || "", maxlength: "30" });
  body.append(el("div", { class: "place-gt", text: "어디에 있나요?" }), placeInput);
  const fav = el("div", { class: "place-chips" });
  const favBtns = [];
  const paintFav = () => favBtns.forEach((b, i) => b.classList.toggle("on", FREQUENT_PLACES[i] === placeInput.value.trim()));
  for (const p of FREQUENT_PLACES) {
    const b = el("button", {
      type: "button", class: "chip", text: p,
      onclick: () => { placeInput.value = placeInput.value.trim() === p ? "" : p; paintFav(); },
    });
    favBtns.push(b);
    fav.append(b);
  }
  paintFav();
  body.append(fav);

  /* 귀가 예정 시간 */
  const timeInput = el("input", { class: "input", type: "time", value: st.eta || "" });
  body.append(el("div", { class: "place-gt", text: "귀가 예정 시간" }), timeInput);
  const quick = el("div", { class: "row wrap", style: { marginTop: "6px" } });
  for (const [label, delta] of [["+30분", 30], ["+1시간", 60], ["+2시간", 120]]) {
    quick.append(el("button", {
      type: "button", class: "chip", text: label,
      onclick: () => { timeInput.value = addMinutes(hhmm(Date.now()), delta); },
    }));
  }
  body.append(quick);

  /* 한마디 */
  const ta = el("textarea", { class: "input", placeholder: "예) 야근해서 9시쯤 들어가요", value: st.note || "" });
  body.append(el("div", { class: "place-gt", text: "한마디" }), ta);

  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "닫기", onclick: () => m.close() }),
    el("button", {
      class: "btn", text: "저장",
      onclick: async () => {
        const place = placeInput.value.trim().slice(0, 30);
        const patch = {
          state: state || null,
          place: place || null,
          eta: timeInput.value || "",
          note: ta.value.trim(),
          updatedAt: Date.now(),
          by: store.meId,
        };
        // 집·잠으로 바꾸면 위치·귀가 시간은 지웁니다
        if (state === "home" || state === "sleep") { patch.place = null; patch.eta = ""; }
        try {
          await mergePath(store.code, `status/${memberId}`, patch);
          if (place) addRecentPlace(place);
          m.close();
          toast(`${who} · ${state ? store.statusLabel({ state }, false) : "상태 없음"}`, { icon: "✅" });
        } catch (e) {
          toast("상태를 저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
        }
      },
    }),
  ]);
  const m = openModal({ title: `${store.emojiOf(memberId)} ${who} 상태 바꾸기`, body, footer: foot });
}

/* ── 지금 어디에 있는지 (위치 텍스트) ── */
const FREQUENT_PLACES = ["마트", "병원", "놀이터", "카페", "친정/시댁", "친구집", "공원", "시장"];

function recentKey() { return `wb.places.${store.code}`; }
function getRecentPlaces() {
  try { return (JSON.parse(localStorage.getItem(recentKey()) || "[]") || []).filter(Boolean); } catch (e) { return []; }
}
function addRecentPlace(p) {
  const list = getRecentPlaces().filter((x) => x !== p);
  list.unshift(p);
  try { localStorage.setItem(recentKey(), JSON.stringify(list.slice(0, 8))); } catch (e) {}
}

async function savePlace(memberId, place) {
  if (blockEdit(memberId)) return false;
  const val = String(place || "").trim().slice(0, 30);
  const st = store.statusOf(memberId) || {};
  const patch = { place: val || null, updatedAt: Date.now(), by: store.meId };
  if (val && !st.state) patch.state = "out";
  try {
    await mergePath(store.code, `status/${memberId}`, patch);
    if (val) addRecentPlace(val);
    toast(val ? `${store.nameOf(memberId)} 📍 ${val}` : "위치를 지웠어요", { icon: val ? "📍" : "🧹" });
    return true;
  } catch (e) {
    toast("위치를 저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
    return false;
  }
}

function openLocation(memberId) {
  if (blockEdit(memberId)) return;
  const st = store.statusOf(memberId) || {};
  const who = store.nameOf(memberId);
  const input = el("input", {
    class: "input", placeholder: "예) 이마트 운정점, 국립항공박물관, 할머니 댁",
    value: st.place || "", maxlength: "30",
  });
  const body = el("div");
  body.append(el("p", { class: "hint", style: { margin: "0 0 8px" }, text: `${who} 님이 지금 어디에 있나요?` }));
  body.append(input);

  const fav = el("div", { class: "place-chips" });
  for (const p of FREQUENT_PLACES) {
    fav.append(el("button", {
      class: "chip" + (st.place === p ? " on" : ""), text: p,
      onclick: async () => { if (await savePlace(memberId, p)) m.close(); },
    }));
  }
  body.append(el("div", { class: "place-gt", text: "자주 가는 곳" }));
  body.append(fav);

  const recent = getRecentPlaces();
  if (recent.length) {
    const row = el("div", { class: "place-chips" });
    for (const p of recent.slice(0, 4)) {
      row.append(el("button", {
        class: "chip" + (st.place === p ? " on" : ""), text: "🕘 " + p,
        onclick: async () => { if (await savePlace(memberId, p)) m.close(); },
      }));
    }
    body.append(el("div", { class: "place-gt", text: "최근에 적은 곳" }));
    body.append(row);
  }

  const foot = el("div", { class: "modal-foot" }, [
    el("button", {
      class: "btn soft", text: "위치 비우기",
      onclick: async () => {
        await mergePath(store.code, `status/${memberId}`, { place: null, updatedAt: Date.now(), by: store.meId });
        m.close();
        toast(`${who} 위치를 비쳤어요`, { icon: "🧹" });
      },
    }),
    el("button", {
      class: "btn", text: "저장",
      onclick: async () => {
        if (!input.value.trim()) { toast("위치를 적거나 ‘위치 비우기’를 눌러 주세요", { icon: "📍" }); return; }
        if (await savePlace(memberId, input.value)) m.close();
      },
    }),
  ]);
  const m = openModal({ title: "📍 지금 어디에 있나요?", body, footer: foot });
  setTimeout(() => input.focus(), 160);
}

function openEta(memberId) {
  if (blockEdit(memberId)) return;
  const cur = store.statusOf(memberId)?.eta || "";
  const wrap = el("div");
  wrap.append(el("p", { class: "hint", text: `${store.nameOf(memberId)} 님이 몇 시쯤 집에 오나요?` }));
  const timeInput = el("input", { class: "input", type: "time", value: cur || addMinutes(hhmm(Date.now()), 60) });
  wrap.append(timeInput);
  const quick = el("div", { class: "row wrap", style: { marginTop: "10px" } });
  for (const [label, delta] of [["+30분", 30], ["+1시간", 60], ["+2시간", 120], ["+3시간", 180]]) {
    quick.append(el("button", {
      class: "chip", text: label,
      onclick: () => { timeInput.value = addMinutes(hhmm(Date.now()), delta); },
    }));
  }
  wrap.append(quick);
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "지우기", onclick: async () => { await mergePath(store.code, `status/${memberId}`, { eta: "", updatedAt: Date.now(), by: store.meId }); m.close(); } }),
    el("button", {
      class: "btn", text: "저장",
      onclick: async () => {
        await mergePath(store.code, `status/${memberId}`, { eta: timeInput.value, updatedAt: Date.now(), by: store.meId });
        m.close();
        toast(`${store.nameOf(memberId)} 귀가 ${timeInput.value}`, { icon: "🕒" });
      },
    }),
  ]);
  const m = openModal({ title: "귀가 예정 시간", body: wrap, footer: foot });
}

function openNote(memberId) {
  if (blockEdit(memberId)) return;
  const cur = store.statusOf(memberId)?.note || "";
  const ta = el("textarea", { class: "input", placeholder: "예) 야근해서 9시쯤 들어가요", value: cur });
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "지우기", onclick: async () => { await mergePath(store.code, `status/${memberId}`, { note: "" }); m.close(); } }),
    el("button", {
      class: "btn", text: "저장", onclick: async () => {
        await mergePath(store.code, `status/${memberId}`, { note: ta.value.trim(), updatedAt: Date.now(), by: store.meId });
        m.close();
      },
    }),
  ]);
  const m = openModal({ title: `${store.nameOf(memberId)} 한마디`, body: ta, footer: foot });
}

function renderPickup(box, { board = false } = {}) {
  if (!box) return;
  const dateEl = $("#h-pickup-date", root);
  if (dateEl) dateEl.textContent = dateLabel();
  const today = todayStr();
  box.innerHTML = "";
  if (board) box.append(el("div", { class: "bpk-cap" }, [el("span", { text: "🚗" }), el("span", { text: "오늘 픽업 담당" })]));
  const kids = store.children();
  if (!kids.length) {
    box.append(el("div", { class: board ? "bempty-s" : "empty", text: board ? "자녀를 추가하면 픽업 담당을 정할 수 있어요" : "자녀 구성원을 추가하면 픽업 담당을 정할 수 있어요." }));
    return;
  }
  const parents = store.parents().length ? store.parents() : store.memberList();
  for (const kid of kids) {
    const saved = (store.pickup || {})[kid.id] || {};
    const select = el("select", { class: "input" }, [
      el("option", { value: "", text: board ? "담당 없음" : "아직 없음" }),
      ...parents.map((p) => el("option", { value: p.id, text: `${p.emoji || ""} ${p.name}`, selected: saved.by === p.id })),
      ...store.memberList().filter((m) => m.role !== "parent").map((p) => el("option", { value: p.id, text: `${p.emoji || ""} ${p.name}`, selected: saved.by === p.id })),
    ]);
    const time = el("input", { type: "time", value: saved.time || "" });
    const save = async () => {
      const val = { by: select.value, time: time.value };
      if (!val.by && !val.time) await writePath(store.code, `pickup/${today}/${kid.id}`, null);
      else await writePath(store.code, `pickup/${today}/${kid.id}`, val);
    };
    select.addEventListener("change", save);
    time.addEventListener("change", save);
    box.append(el("div", { class: "pickup-item" }, [
      el("span", { class: "who", text: `${kid.emoji || "🧒"} ${kid.name}` }),
      board ? null : el("span", { class: "muted tiny", text: "→" }),
      select, time,
    ]));
  }
  if (!board) box.append(el("div", { class: "hint", style: { marginTop: "8px" }, text: "날짜가 바뀌면 자동으로 새로 시작해요. 아이가 둘 이상이면 각각 정할 수 있어요." }));
}

function renderTimeline() {
  const box = $("#h-timeline", root);
  if (!box) return;
  const members = store.memberList();
  const day = new Date().getDay();
  const events = store.eventsFor(null, day);
  box.innerHTML = "";
  const head = el("div", { class: "tl-head" });
  for (const h of [6, 9, 12, 15, 18, 21, 24]) {
    head.append(el("span", { text: h === 24 ? "24" : h + "시" }));
  }
  box.append(head);

  if (!events.length && !members.some((m) => store.statusOf(m.id)?.eta)) {
    box.append(el("div", { class: "empty", html: "<span class='big'>🗓️</span>오늘 등록된 고정 일정이 없어요.<br/>‘일정’ 탭에서 학원·학교 일정을 추가해 보세요." }));
    return;
  }

  for (const m of members) {
    const color = m.color || store.colorOf(m.id);
    const track = el("div", { class: "tl-track", style: { "--mc": color } });
    for (const h of [9, 12, 15, 18, 21]) track.append(el("div", { class: "tl-gridline", style: { left: posPct(h * 60) + "%" } }));
    const mine = events.filter((e) => e.memberId === m.id);
    for (const ev of mine) {
      if (!ev.start) continue;
      const s = toMin(ev.start);
      let e = ev.end ? toMin(ev.end) : s + 60;
      if (e <= s) e = s + 30;
      const left = posPct(s), right = posPct(e);
      track.append(el("div", {
        class: "tl-bar",
        style: { left: left + "%", width: Math.max(2.5, right - left) + "%" },
        title: `${ev.title} ${ev.start}${ev.end ? "~" + ev.end : ""}`,
        text: ev.title,
      }));
    }
    const eta = store.statusOf(m.id)?.eta;
    if (eta) {
      const etaMin = toMin(eta);
      if (etaMin !== null && etaMin >= TL_START) {
        track.append(el("div", { class: "tl-eta", style: { left: posPct(etaMin) + "%" }, title: `귀가 예정 ${eta}` }));
      }
    }
    track.append(el("div", { class: "tl-now", style: { left: posPct(nowMin(new Date())) + "%" } }));
    box.append(el("div", { class: "tl-row" }, [
      el("div", { class: "tl-name", text: `${m.emoji || ""} ${m.name}` }),
      track,
    ]));
  }
  box.append(el("div", { class: "hint", style: { marginTop: "6px" }, text: "빨간 선이 지금 시각, ▼ 표시가 귀가 예정 시간이에요." }));
}

function renderTodayEvents() {
  const box = $("#h-today-events", root);
  if (!box) return;
  const day = new Date().getDay();
  const list = store.eventsFor(null, day);
  const cnt = $("#h-today-count", root);
  if (cnt) cnt.textContent = list.length ? `${list.length}개` : "";
  box.innerHTML = "";
  if (!list.length) {
    box.append(el("div", { class: "empty", text: "오늘은 등록된 일정이 없어요. 여유로운 하루!" }));
    return;
  }
  const now = nowMin(new Date());
  for (const ev of list) {
    const s = toMin(ev.start) ?? 0;
    const passed = s < now - 30;
    box.append(el("div", { class: "evt" + (passed ? "" : ""), style: passed ? { opacity: ".55" } : {} }, [
      el("div", { class: "time", html: `${esc(ev.start || "")}<small>${esc(ev.end || "")}</small>` }),
      el("div", { class: "body" }, [
        el("div", { class: "ttl", text: `${store.emojiOf(ev.memberId)} ${ev.title}` }),
        el("div", { class: "meta", text: [store.nameOf(ev.memberId), ev.place, ev.supplies].filter(Boolean).join(" · ") }),
      ]),
    ]));
  }
}
