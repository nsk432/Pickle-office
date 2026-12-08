// 📢 가족 공지 — 홈 요약 카드, 일정 탭 전체 목록, 작성·읽음·삭제
//  · 모든 구성원(거실 보드 포함)이 쓸 수 있어요.
//  · 읽음은 notices/{id}/readBy/{memberId} = 시각 으로 남습니다.
//  · 부모(role === "parent")는 모두의 공지를, 자녀·거실 보드는 본인이 쓴 공지만 지울 수 있어요.
import { el, toast, openModal, confirmDialog, todayStr, relTime, shortMD, dday } from "../util.js";
import { pushPath, writePath, removePath } from "../db.js";
import { store, BOARD_ID } from "../store.js";

const MAX_HOME = 3;

/* ── 목록 ── */
export function noticeList() {
  return Object.entries(store.notices || {})
    .map(([id, n]) => ({ id, ...n }))
    .sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || ((b.createdAt || 0) - (a.createdAt || 0)));
}

function homeList() {
  const all = noticeList();
  const out = all.filter((n) => n.pinned);
  for (const n of all) {
    if (out.length >= MAX_HOME) break;
    if (!n.pinned) out.push(n);
  }
  return out;
}

/* ── 권한 ── */
export function canDelete(n) {
  if (!n) return false;
  if (n.createdBy && n.createdBy === store.meId) return true;
  return store.members?.[store.meId]?.role === "parent";
}

/* ── 날짜 ── */
function dateText(n) {
  if (!n.startDate) return "";
  const s = shortMD(n.startDate);
  if (!n.endDate || n.endDate === n.startDate) return s;
  return `${s}~${shortMD(n.endDate)}`;
}
function isTodayNotice(n) {
  if (!n.startDate) return false;
  const d = todayStr();
  const e = n.endDate || n.startDate;
  return d >= n.startDate && d <= e;
}
function whenText(n) {
  const d = dateText(n);
  if (!d) return "";
  return `📅 ${d}${isTodayNotice(n) ? " · 오늘" : ""}`;
}

/* ── 읽음 ── */
function readAt(n) { return store.meId ? (n.readBy || {})[store.meId] || 0 : 0; }
function canMarkRead() { return !!store.meId && store.meId !== BOARD_ID; }

async function markRead(id) {
  if (!canMarkRead()) return;
  try {
    await writePath(store.code, `notices/${id}/readBy/${store.meId}`, Date.now());
  } catch (e) {
    toast("읽음 표시를 남기지 못했어요", { icon: "⚠️", sub: e?.message || "" });
  }
}

function readersRow(n) {
  const members = store.memberList();
  const row = el("div", { class: "nt-readers" });
  row.append(el("span", { class: "nr-lb", text: "👀" }));
  let cnt = 0;
  for (const m of members) {
    const at = (n.readBy || {})[m.id];
    if (at) cnt++;
    row.append(el("span", {
      class: "nr-badge" + (at ? " on" : ""),
      text: m.emoji || "🙂",
      title: `${m.name} · ${at ? "읽음 " + relTime(at) : "아직 안 읽음"}`,
    }));
  }
  row.append(el("span", { class: "nr-cnt", text: `${cnt}/${members.length} 읽음` }));
  return row;
}

/* ── 한 건 ── */
function noticeItem(n, { full = false } = {}) {
  const item = el("div", { class: "nt-item" + (n.pinned ? " pinned" : "") + (isTodayNotice(n) ? " today" : "") });

  const top = el("div", { class: "nt-top" });
  if (n.pinned) top.append(el("span", { class: "nt-pin", text: "📌", title: "맨 위에 고정" }));
  top.append(el("span", { class: "nt-ttl", text: n.title || "(제목 없음)" }));
  const w = whenText(n);
  if (w) top.append(el("span", { class: "nt-date", text: w }));
  item.append(top);

  if (n.body) item.append(el("div", { class: "nt-body" + (full ? "" : " clamp"), text: n.body }));

  const foot = el("div", { class: "nt-foot" });
  foot.append(el("span", { class: "nt-who", text: `${store.emojiOf(n.createdBy)} ${store.nameOf(n.createdBy)} · ${relTime(n.createdAt)}` }));
  foot.append(el("span", { class: "spacer" }));
  if (canMarkRead()) {
    if (readAt(n)) foot.append(el("span", { class: "nt-readok", text: "👀 읽음" }));
    else foot.append(el("button", { class: "btn sm soft", text: "👀 읽었어요", onclick: () => markRead(n.id) }));
  }
  if (canDelete(n)) {
    foot.append(el("button", {
      class: "nt-del", text: "🗑️", title: "공지 삭제", "aria-label": "공지 삭제",
      onclick: () => deleteNotice(n),
    }));
  }
  item.append(foot);
  item.append(readersRow(n));
  return item;
}

async function deleteNotice(n) {
  if (!canDelete(n)) return toast("이 공지는 지울 수 없어요", { icon: "🔒", sub: "부모님이나 쓴 사람만 지울 수 있어요" });
  const ok = await confirmDialog({
    title: "공지 삭제",
    message: `“${n.title || "(제목 없음)"}” 공지를 지울까요?`,
    okText: "삭제", danger: true,
  });
  if (!ok) return;
  try {
    await removePath(store.code, `notices/${n.id}`);
    toast("공지를 지웠어요", { icon: "🗑️" });
  } catch (e) {
    toast("지우지 못했어요", { icon: "⚠️", sub: e?.message || "" });
  }
}

/* 같은 내용으로 다시 그리지 않기 (접속 표시 등 다른 변경 때 목록이 깜박·이동하지 않도록) */
const lastSig = { home: "", full: "" };
function signature(kind) {
  return JSON.stringify([kind, store.meId, store.members || {}, store.notices || {}]);
}

/* ── 홈 요약 카드 ── */
export function renderHome(box) {
  if (!box) return;
  const compact = isNarrow();
  const sig = signature(compact ? "home-narrow" : "home");
  if (sig === lastSig.home && box.childElementCount) return;
  lastSig.home = sig;
  box.innerHTML = "";
  if (compact) return renderHomeCompact(box);
  const all = noticeList();
  const list = homeList();
  if (!all.length) {
    box.append(el("div", { class: "notice-empty" }, [
      el("span", { class: "ne-ic", text: "📢" }),
      el("span", { class: "ne-t", text: "가족에게 알릴 일이 있나요?" }),
      el("button", { class: "btn sm ghost", text: "공지 쓰기", onclick: () => openNoticeForm() }),
    ]));
    return;
  }

  const card = el("div", { class: "card notice-card" });
  card.append(el("div", { class: "card-h" }, [
    el("h3", { text: "📢 가족 공지" }),
    el("span", { class: "spacer" }),
    el("span", { class: "tiny muted", text: `${all.length}건` }),
  ]));
  const listBox = el("div", { class: "nt-list" });
  for (const n of list) listBox.append(noticeItem(n));
  card.append(listBox);

  card.append(el("div", { class: "nt-more" }, [
    el("button", { class: "btn sm soft", text: "전체 보기", onclick: openNoticesModal }),
    el("button", { class: "btn sm ghost", text: "+ 공지 쓰기", onclick: () => openNoticeForm() }),
  ]));
  box.append(card);
}

/* ── 휴대폰용 컴팩트 공지 — 제목·날짜·읽었어요 + 작은 칩 두 개 ── */
function isNarrow() {
  return window.matchMedia("(max-width: 820px)").matches && !document.body.classList.contains("board-mode");
}

function renderHomeCompact(box) {
  const all = noticeList();
  const list = homeList();
  if (!all.length) {
    box.append(el("div", { class: "notice-empty nc-empty" }, [
      el("span", { class: "ne-ic", text: "📢" }),
      el("span", { class: "ne-t", text: "가족에게 알릴 일이 있나요?" }),
      el("button", { class: "btn sm ghost", text: "공지 쓰기", onclick: () => openNoticeForm() }),
    ]));
    return;
  }

  const n = list[0];
  const card = el("div", { class: "card notice-card nc" + (isTodayNotice(n) ? " today" : "") });

  const r1 = el("div", { class: "nc-r1" });
  r1.append(el("span", { class: "nc-lab", text: "📢 가족 공지" }));
  if (all.length > 1) r1.append(el("span", { class: "nc-cnt", text: `${all.length}건` }));
  r1.append(el("span", { class: "spacer" }));
  if (canMarkRead()) {
    if (readAt(n)) r1.append(el("span", { class: "nc-read", text: "👀 읽음" }));
    else r1.append(el("button", { class: "btn sm nc-read-b", text: "👀 읽었어요", onclick: () => markRead(n.id) }));
  }
  card.append(r1);

  const r2 = el("button", { class: "nc-r2", type: "button", title: "공지 전체 보기", onclick: openNoticesModal });
  r2.append(el("span", { class: "nc-ttl", text: n.title || "(제목 없음)" }));
  const d = dateText(n);
  if (d) r2.append(el("span", { class: "nt-date", text: `📅 ${d}` }));
  const dd = n.startDate ? dday(n.startDate) : null;
  if (dd !== null && dd >= 0) r2.append(el("span", { class: "nc-dd", text: dd === 0 ? "오늘" : `D-${dd}` }));
  card.append(r2);

  card.append(el("div", { class: "nc-r3" }, [
    el("button", { class: "btn sm ghost", text: "+ 공지 쓰기", onclick: () => openNoticeForm() }),
    el("button", { class: "btn sm soft", text: "전체 보기", onclick: openNoticesModal }),
  ]));
  box.append(card);
}

/* ── 전체 목록 (일정 탭 · 전체 보기 모달) ── */
export function renderFull(box) {
  if (!box) return;
  const sig = signature("full");
  if (sig === lastSig.full && box.childElementCount) return;
  lastSig.full = sig;
  box.innerHTML = "";
  const all = noticeList();
  if (!all.length) {
    box.append(el("div", { class: "empty", html: "<span class='big'>📢</span>아직 가족 공지가 없어요.<br/>‘+ 공지’로 여행·나들이 계획이나 알릴 일을 남겨 보세요." }));
    return;
  }
  const listBox = el("div", { class: "nt-full-list" });
  for (const n of all) listBox.append(noticeItem(n, { full: true }));
  box.append(listBox);
}

export function openNoticesModal() {
  const body = el("div");
  const box = el("div");
  body.append(box);
  renderFull(box);
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn ghost", text: "+ 공지 쓰기", onclick: () => openNoticeForm() }),
    el("button", { class: "btn", text: "닫기", onclick: () => m.close() }),
  ]);
  const m = openModal({ title: "📢 가족 공지", body, footer: foot });
  // 공지가 바뀌면 모달 안 목록도 다시 그립니다
  const un = store.subscribe(() => { if (box.isConnected) renderFull(box); else un(); });
}

/* ── 작성 ── */
export function openNoticeForm() {
  if (!store.isDeviceUser(store.meId)) {
    return toast("이 기기에서 누구로 사용할지 먼저 골라 주세요", { icon: "👪" });
  }
  const title = el("input", { class: "input", placeholder: "예) 이번 주말 할머니 댁 방문", maxlength: "60" });
  const bodyTa = el("textarea", { class: "input", placeholder: "가족에게 알릴 내용을 적어 주세요. (예: 토요일 오전 10시 출발, 점심은 할머니 댁에서)", rows: "4" });
  const start = el("input", { class: "input", type: "date" });
  const end = el("input", { class: "input", type: "date" });
  const pin = el("input", { type: "checkbox", style: { width: "20px", height: "20px", flex: "none" } });

  const wrap = el("div");
  wrap.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "제목" }), title]));
  wrap.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "내용" }), bodyTa]));
  wrap.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "시작일 (선택)" }), start]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "종료일 (선택)" }), end]),
  ]));
  wrap.append(el("p", { class: "hint", style: { margin: "-4px 0 12px" }, text: "날짜는 비워도 돼요. 시작일만 적으면 하루, 종료일까지 적으면 그 기간 동안 보여요." }));
  wrap.append(el("label", { class: "row", style: { gap: "8px", margin: "0 0 4px" } }, [
    pin,
    el("span", { text: "📌 맨 위에 고정", style: { fontSize: ".9rem", fontWeight: "700" } }),
  ]));

  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }),
    el("button", {
      class: "btn", text: "올리기", onclick: async () => {
        const t = title.value.trim();
        const b = bodyTa.value.trim();
        if (!t && !b) return toast("제목이나 내용을 적어 주세요", { icon: "✏️" });
        if (start.value && end.value && end.value < start.value) return toast("종료일이 시작일보다 빨라요", { icon: "📅" });
        const data = {
          title: t || b.split("\n")[0].slice(0, 40),
          body: b,
          startDate: start.value || null,
          endDate: end.value || null,
          pinned: !!pin.checked,
          createdBy: store.meId,
          createdAt: Date.now(),
        };
        try {
          await pushPath(store.code, "notices", data);
          m.close();
          toast("가족 공지를 올렸어요", { icon: "📢", sub: "가족 모두가 홈 화면에서 볼 수 있어요" });
        } catch (e) {
          toast("공지를 올리지 못했어요", { icon: "⚠️", sub: e?.message || "" });
        }
      },
    }),
  ]);
  const m = openModal({ title: "📢 새 가족 공지", body: wrap, footer: foot });
  setTimeout(() => title.focus(), 120);
}
