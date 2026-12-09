// 일정 — 매일 루틴 + 요일별 고정 일정
import { $, el, esc, toast, openModal, confirmDialog, DAY_KO, toMin, vibrate } from "../util.js";
import { mergePath, pushPath, removePath } from "../db.js";
import { store } from "../store.js";
import { toggleRoutine, routineHint } from "../routines.js";
import { renderFull as renderNotices, openNoticeForm } from "./notices.js";

let root = null;

export function mount(container) {
  root = container;
  container.innerHTML = `
    <section>
      <div class="card">
        <div class="card-h">
          <h3>📢 가족 공지</h3>
          <span class="spacer"></span>
          <button class="btn sm ghost" id="s-add-notice">+ 공지</button>
        </div>
        <div id="s-notices"></div>
      </div>
      <div class="card">
        <div class="card-h">
          <h3>✅ 오늘의 루틴</h3>
          <span class="spacer"></span>
          <button class="btn sm ghost" id="s-add-routine">+ 루틴</button>
        </div>
        <div id="s-routines"></div>
      </div>
      <div class="card">
        <div class="card-h">
          <h3>🗓️ 고정 일정</h3>
          <span class="spacer"></span>
          <button class="btn sm ghost" id="s-add-event">+ 일정</button>
        </div>
        <div id="s-events"></div>
      </div>
    </section>`;
  $("#s-add-routine", root).addEventListener("click", () => routineForm());
  $("#s-add-event", root).addEventListener("click", () => eventForm());
  $("#s-add-notice", root).addEventListener("click", () => openNoticeForm());
  update();
}

export function update() {
  if (!root || !root.isConnected) return;
  renderNotices($("#s-notices", root));
  renderRoutines();
  renderEvents();
}

function renderRoutines() {
  const box = $("#s-routines", root);
  if (!box) return;
  box.innerHTML = "";
  const members = store.memberList();
  let any = false;
  for (const m of members) {
    const list = store.routinesFor(m.id);
    if (!list.length) continue;
    any = true;
    const doneCount = list.filter((r) => store.isRoutineDone(r.id)).length;
    const pct = Math.round((doneCount / list.length) * 100);
    const card = el("div", { style: { marginBottom: "16px" } });
    card.append(el("div", { class: "row", style: { marginBottom: "6px" } }, [
      el("span", { text: `${m.emoji || ""} ${m.name}`, style: { fontWeight: "800", fontSize: ".9rem" } }),
      el("span", { class: "spacer" }),
      el("span", { class: "tiny muted", text: `🌟 ${store.praiseStats(m.id).total} · ${doneCount}/${list.length}` }),
    ]));
    card.append(el("div", { class: "routine-progress" }, [el("i", { style: { width: pct + "%" } })]));
    card.append(el("div", { class: "routine-hint" + (doneCount === list.length ? " done" : ""), text: routineHint(m.id, doneCount, list.length) }));
    const items = el("div", { class: "routine-list" });
    for (const r of list) {
      const done = store.isRoutineDone(r.id);
      const item = el("div", { class: "routine-item" + (done ? " done" : "") }, [
        el("button", {
          class: "ck", text: "✓", "aria-label": "완료 표시",
          onclick: () => toggleRoutine(m.id, r.id, !done),
        }),
        el("span", { class: "rt", text: `${r.emoji ? r.emoji + " " : ""}${r.title}` }),
        el("button", { class: "del", text: "✕", "aria-label": "루틴 삭제", onclick: () => removeRoutine(r.id, r.title) }),
      ]);
      item.addEventListener("dblclick", () => toggleRoutine(m.id, r.id, !done));
      items.append(item);
    }
    card.append(items);
    box.append(card);
  }
  const stamps = store.praiseStats(store.meId).total;
  if (!any) {
    box.append(el("div", { class: "empty", html: "<span class='big'>🌱</span>아직 루틴이 없어요.<br/>‘+ 루틴’으로 양치·숙제·가방 챙기기를 더해 보세요." }));
  } else {
    box.append(el("div", { class: "stamp-row" }, [el("span", { html: `🌟 오늘 등록된 루틴을 <b>모두</b> 마쳐야 칭찬 스티커가 하루 1장 붙어요 (지금 내 스티커 ${stamps}개) · 날짜가 바뀌면 체크가 새로 시작돼요` })]));
  }
}

/* 한 사람의 오늘 상태를 한 줄로 — 몇 개 남았는지, 오늘 스티커를 받았는지 */

async function removeRoutine(id, title) {
  if (!(await confirmDialog({ title: "루틴 삭제", message: `“${title}” 루틴을 지울까요?`, okText: "삭제", danger: true }))) return;
  await removePath(store.code, `routines/${id}`);
}

/* 여러 명을 한 번에 고르는 '누구' 칩 — 루틴과 고정 일정이 함께 쓴다 */
function whoPicker({ members, initial = [], label, aria }) {
  const picked = new Set(initial.filter(Boolean));
  const chipOf = new Map();
  const count = el("span", { class: "who-count" });
  const chips = el("div", { class: "who-chips", role: "group", "aria-label": aria });

  const sync = () => {
    for (const [id, b] of chipOf) {
      const on = picked.has(id);
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const n = picked.size;
    count.textContent = n ? `${n}명 선택` : "아무도 없음";
    count.classList.toggle("warn", !n);
  };

  for (const mem of members) {
    const b = el("button", { type: "button", class: "chip who-chip", "aria-pressed": "false", onclick: () => {
      if (picked.has(mem.id)) picked.delete(mem.id); else picked.add(mem.id);
      vibrate(8);
      sync();
    } }, [
      el("span", { text: `${mem.emoji || "🙂"} ${mem.name}` }),
      el("span", { class: "tick", text: "✓" }),
    ]);
    chipOf.set(mem.id, b);
    chips.append(b);
  }

  const setPick = (list) => {
    picked.clear();
    list.forEach((mem) => picked.add(mem.id));
    sync();
  };
  const kids = store.children();
  const quick = el("div", { class: "who-quick" });
  if (kids.length) quick.append(el("button", { type: "button", class: "chip", text: "👦👧 아이들만", onclick: () => setPick(kids) }));
  quick.append(el("button", { type: "button", class: "chip", text: "👪 모두", onclick: () => setPick(members) }));
  quick.append(el("button", { type: "button", class: "chip", text: "선택 해제", onclick: () => setPick([]) }));
  sync();

  const block = el("div", { class: "fld who-block" }, [
    el("div", { class: "who-head" }, [el("span", { class: "lb", text: label }), count]),
    chips,
    quick,
  ]);
  return {
    block,
    ids: () => members.filter((mem) => picked.has(mem.id)).map((mem) => mem.id),
    names: () => members.filter((mem) => picked.has(mem.id)).map((mem) => mem.name),
    size: () => picked.size,
  };
}

export function routineForm() {
  const members = store.memberList();
  if (!members.length) return toast("구성원을 먼저 추가해 주세요", { icon: "👪" });

  /* 누구의 루틴인가요 — 여러 명을 한 번에 고를 수 있는 칩 */
  const who = whoPicker({
    members,
    initial: [store.defaultMemberId() || members[0].id],
    label: "누구의 루틴인가요",
    aria: "루틴을 받을 가족",
  });

  const title = el("input", { class: "input", placeholder: "예) 숙제하기, 양치질, 가방 챙기기" });
  const emoji = el("input", { class: "input", placeholder: "🌱", value: "🌱", maxlength: "2" });
  const body = el("div");
  body.append(who.block);
  body.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "루틴 이름" }), title]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "이모지" }), emoji]),
  ]));
  body.append(el("p", { class: "hint", text: "여러 명을 고르면 같은 루틴이 각자에게 하나씩 생겨요. 체크는 본인이나 보호자가 할 수 있어요." }));

  const addBtn = el("button", { class: "btn", text: "추가" });
  addBtn.addEventListener("click", async () => {
    if (addBtn.disabled) return;
    if (!who.size()) return toast("루틴을 받을 가족을 1명 이상 골라 주세요", { icon: "👪", sub: "이름을 눌러 켜고 끌 수 있어요" });
    if (!title.value.trim()) return toast("루틴 이름을 적어 주세요", { icon: "✏️" });
    const ids = who.ids();
    const name = title.value.trim();
    const icon = emoji.value.trim() || "🌱";
    const base = Date.now();
    addBtn.disabled = true;
    addBtn.textContent = "추가 중…";
    try {
      await Promise.all(ids.map((memberId, i) => pushPath(store.code, "routines", {
        memberId, title: name, emoji: icon, order: base + i, createdAt: base, createdBy: store.meId || null,
      })));
    } catch (e) {
      addBtn.disabled = false;
      addBtn.textContent = "추가";
      return toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
    }
    m.close();
    if (ids.length > 1) {
      toast(`${who.names().join("·")} 루틴을 함께 만들었어요`, { icon: "🌱", sub: `${ids.length}명에게 같은 루틴을 넣었어요`, ms: 4000 });
    } else {
      toast("루틴을 추가했어요", { icon: "🌱" });
    }
  });
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }),
    addBtn,
  ]);
  const m = openModal({ title: "새 루틴", body, footer: foot });
  setTimeout(() => title.focus(), 100);
}

/* ── 고정 일정 ── */
function renderEvents() {
  const box = $("#s-events", root);
  if (!box) return;
  box.innerHTML = "";
  const members = store.memberList();
  const day = new Date().getDay();
  let any = false;
  for (const m of members) {
    const all = Object.entries(store.events || {}).map(([id, e]) => ({ id, ...e })).filter((e) => e.memberId === m.id).sort((a, b) => (a.start || "").localeCompare(b.start || ""));
    if (!all.length) continue;
    any = true;
    box.append(el("div", { class: "row", style: { margin: "12px 0 4px" } }, [
      el("span", { text: `${m.emoji || ""} ${m.name}`, style: { fontWeight: "800", fontSize: ".9rem" } }),
      el("span", { class: "spacer" }),
      el("span", { class: "tiny muted", text: `${all.length}개` }),
    ]));
    for (const ev of all) {
      const days = el("div", { class: "days" }, DAY_KO.map((d, i) => el("span", { class: (ev.days || []).includes(i) ? "on" : "", text: d })));
      const tr = el("div", { class: "evt" + ((ev.days || []).includes(day) ? " today" : "") }, [
        el("div", { class: "time", html: `${esc(ev.start || "")}<small>${esc(ev.end || "")}</small>` }),
        el("div", { class: "body" }, [
          el("div", { class: "ttl", text: ev.title }),
          el("div", { class: "meta", text: [ev.place, ev.supplies ? "준비물: " + ev.supplies : "", ev.notify ? "🔔 알림" : ""].filter(Boolean).join(" · ") }),
          days,
        ]),
        el("button", { class: "edit", text: "✎", "aria-label": "일정 수정", onclick: () => eventForm(ev) }),
      ]);
      box.append(tr);
    }
  }
  if (!any) {
    box.append(el("div", { class: "empty", html: "<span class='big'>📚</span>등록된 고정 일정이 없어요.<br/>학원·수업 시간을 추가하면 현황판 타임라인에 표시되고, 시작 10분 전에 알림을 보내 드려요." }));
  }
}

function eventForm(ev = null) {
  const members = store.memberList();
  if (!members.length) return toast("구성원을 먼저 추가해 주세요", { icon: "👪" });

  /* 누구 일정인가요 — 아이들 2명처럼 같은 일정은 여러 명을 한 번에 고른다 */
  const who = whoPicker({
    members,
    initial: [ev?.memberId || store.defaultMemberId() || members[0].id],
    label: "누구 일정인가요",
    aria: "일정을 넣을 가족",
  });
  const title = el("input", { class: "input", placeholder: "예) 수학 학원, 태권도, 피아노", value: ev?.title || "" });
  const start = el("input", { class: "input", type: "time", value: ev?.start || "16:00" });
  const end = el("input", { class: "input", type: "time", value: ev?.end || "18:00" });
  const place = el("input", { class: "input", placeholder: "예) 운정 2호점", value: ev?.place || "" });
  const supplies = el("input", { class: "input", placeholder: "예) 체육복, 물병", value: ev?.supplies || "" });
  const dayChips = el("div", { class: "row wrap", style: { gap: "5px" } });
  const days = new Set(ev?.days?.length ? ev.days : [new Date().getDay()]);
  DAY_KO.forEach((d, i) => {
    const b = el("button", { class: "chip toggle-day" + (days.has(i) ? " on" : ""), text: d });
    b.addEventListener("click", () => {
      if (days.has(i)) days.delete(i); else days.add(i);
      b.classList.toggle("on", days.has(i));
    });
    dayChips.append(b);
  });
  const notify = el("input", { type: "checkbox", checked: ev ? ev.notify !== false : true, style: { width: "20px", height: "20px" } });
  const body = el("div");
  body.append(who.block);
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "일정 이름" }), title]));
  body.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "시작" }), start]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "끝" }), end]),
  ]));
  body.append(el("div", { class: "fld" }, [el("span", { class: "lb", text: "요일" }), dayChips]));
  body.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "장소" }), place]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "준비물" }), supplies]),
  ]));
  body.append(el("label", { class: "row", style: { gap: "8px", margin: "4px 0 12px" } }, [notify, el("span", { text: "시작 10분 전에 알림 받기", style: { fontSize: ".88rem" } })]));
  body.append(el("p", { class: "hint", text: "여러 명을 고르면 같은 일정이 각자에게 하나씩 생겨요. 나중에 한 사람 것만 고쳐도 다른 사람 일정은 그대로예요." }));

  const foot = el("div", { class: "modal-foot" });
  if (ev) {
    foot.append(el("button", {
      class: "btn danger", text: "삭제", onclick: async () => {
        if (!(await confirmDialog({ title: "일정 삭제", message: `“${ev.title}” 일정을 지울까요?`, okText: "삭제", danger: true }))) return;
        await removePath(store.code, `events/${ev.id}`);
        m.close();
      },
    }));
  }
  foot.append(el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }));
  const saveBtn = el("button", {
    class: "btn", text: ev ? "저장" : "추가", onclick: async () => {
      if (saveBtn.disabled) return;
      if (!title.value.trim()) return toast("일정 이름을 적어 주세요", { icon: "✏️" });
      if (!days.size) return toast("요일을 하나 이상 골라 주세요", { icon: "🗓️" });
      if (!who.size()) return toast("일정을 넣을 가족을 1명 이상 골라 주세요", { icon: "👪", sub: "이름을 눌러 켜고 끌 수 있어요" });
      const ids = who.ids();
      const data = {
        title: title.value.trim(),
        start: start.value,
        end: end.value,
        days: [...days].sort(),
        place: place.value.trim(),
        supplies: supplies.value.trim(),
        notify: notify.checked,
        updatedAt: Date.now(),
      };
      saveBtn.disabled = true;
      saveBtn.textContent = ev ? "저장 중…" : "추가 중…";
      try {
        if (ev) {
          await mergePath(store.code, `events/${ev.id}`, { ...data, memberId: ids[0] });
          await Promise.all(ids.slice(1).map((memberId, i) => pushPath(store.code, "events", { ...data, memberId, createdAt: Date.now() + i, createdBy: store.meId })));
        } else {
          await Promise.all(ids.map((memberId, i) => pushPath(store.code, "events", { ...data, memberId, createdAt: Date.now() + i, createdBy: store.meId })));
        }
      } catch (e) {
        saveBtn.disabled = false;
        saveBtn.textContent = ev ? "저장" : "추가";
        return toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
      }
      m.close();
      if (ids.length > 1) toast(`${who.names().join("·")}에게 같은 일정을 넣었어요`, { icon: "🗓️", sub: `${ids.length}명에게 하나씩 등록했어요`, ms: 4000 });
      else toast(ev ? "일정을 저장했어요" : "일정을 추가했어요", { icon: "🗓️" });
    },
  });
  foot.append(saveBtn);
  const m = openModal({ title: ev ? "일정 수정" : "새 고정 일정", body, footer: foot });
  setTimeout(() => title.focus(), 100);
}
