// 🎂 다가오는 날 — 생일·행사·시험처럼 날짜가 정해진 일을 D-day로 보여 줍니다.
import { el, toast, openModal, confirmDialog, dday, ddayLabel, mdwLabel, addDaysStr } from "../util.js";
import { pushPath, mergePath, removePath } from "../db.js";
import { store } from "../store.js";

export function renderCard(target, { compact = false, board = false, renderPickup = null } = {}) {
  if (!target) return;
  if (board) return renderBoardCard(target, renderPickup);
  const box = target;
  box.innerHTML = "";
  const card = el("div", { class: "card days-card" + (compact ? " compact" : "") });

  const all = store.daysList({ upcomingOnly: true });
  const limit = compact ? 3 : 5;
  const shown = all.slice(0, limit);

  card.append(el("div", { class: "card-h days-h" }, [
    el("h3", { html: "🎂 다가오는 날" }),
    el("span", { class: "spacer" }),
    el("button", { class: "btn sm ghost", text: compact ? "+" : "+ 추가", "aria-label": "다가오는 날 추가", onclick: () => openForm() }),
  ]));

  if (!shown.length) {
    card.append(el("div", { class: "prep-empty", html: compact ? "다가오는 날 없음" : "생일·행사·시험 날짜를 적어 두면<br/>며칠 남았는지 여기에 보여요." }));
    box.append(card);
    return;
  }

  const list = el("div", { class: compact ? "days-chips" : "days-list" });
  for (const d of shown) list.append(compact ? dayChip(d) : dayRow(d));
  card.append(list);
  if (!compact && all.length > shown.length) {
    card.append(el("button", { class: "prep-all", text: `전체 보기 (${all.length}개)`, onclick: openAll }));
  }
  box.append(card);
}

function dayRow(d) {
  const n = dday(d.date);
  const soon = n !== null && n <= 7;
  return el("div", { class: "day-row" + (n === 0 ? " today" : ""), onclick: () => openForm(d) }, [
    el("span", { class: "day-dd" + (soon ? " soon" : ""), text: n === 0 ? "오늘" : ddayLabel(d.date) }),
    el("div", { class: "day-main" }, [
      el("div", { class: "day-t", text: d.title }),
      el("div", { class: "day-meta" }, [
        el("span", { text: mdwLabel(d.date) }),
        ...whoBadges(d),
      ]),
    ]),
  ]);
}

function whoBadges(d) {
  const ids = (d.memberIds || []).filter((id) => store.isMemberId(id));
  if (!ids.length) return [el("span", { class: "day-who", text: "가족" })];
  return ids.map((id) => el("span", { class: "day-who", text: store.emojiOf(id) + " " + store.nameOf(id) }));
}

function dayChip(d) {
  const n = dday(d.date);
  return el("button", {
    class: "day-chip" + (n === 0 ? " today" : ""),
    title: `${d.title} · ${mdwLabel(d.date)}`,
    onclick: () => openRow(d),
  }, [
    el("span", { class: "dc-dd", text: n === 0 ? "오늘" : ddayLabel(d.date) }),
    el("span", { class: "dc-t", text: d.title }),
  ]);
}

function openRow(d) {
  // 보드에서는 작은 칩을 눌러도 수정 창이 열리도록
  openForm(d);
}

function openAll() {
  const body = el("div");
  const all = store.daysList();
  if (!all.length) body.append(el("div", { class: "empty", text: "등록된 날이 없어요." }));
  const list = el("div", { class: "days-list" });
  for (const d of all) list.append(dayRow(d));
  body.append(list);
  body.append(el("p", { class: "hint", style: { marginTop: "10px" }, text: "지난 날짜는 목록에서 지울 수 있어요." }));
  const m = openModal({
    title: "🎂 다가오는 날 전체",
    body,
    footer: el("div", { class: "modal-foot" }, [
      el("button", { class: "btn soft", text: "닫기", onclick: () => m.close() }),
      el("button", { class: "btn", text: "+ 추가", onclick: () => { m.close(); openForm(); } }),
    ]),
  });
}

/* ── 📺 거실 보드 위젯 — 다가오는 날 + 오늘 픽업 담당 ── */
function renderBoardCard(box, renderPickup) {
  box.innerHTML = "";
  const all = store.daysList({ upcomingOnly: true });
  const card = el("div", { class: "card days-card bcard" });

  card.append(el("div", { class: "card-h bh-h" }, [
    el("h3", { html: "🎂 다가오는 날" }),
    el("span", { class: "spacer" }),
    el("button", { class: "badd", type: "button", text: "+", "aria-label": "다가오는 날 추가", title: "다가오는 날 추가", onclick: () => openForm() }),
  ]));

  if (!all.length) {
    card.append(el("div", { class: "bempty bempty-mini" }, [
      el("b", { text: "다가오는 날 없음" }),
      el("span", { text: "생일·행사 날짜를 적어 두면 여기에 보여요" }),
    ]));
  } else {
    const d = all[0];
    const n = dday(d.date);
    card.append(el("div", { class: "bdays-line" }, [
      el("button", { class: "bdays-main", type: "button", onclick: () => openForm(d) }, [
        el("span", { class: "bdays-dd num", text: n === 0 ? "오늘" : ddayLabel(d.date) }),
        el("span", { class: "bdays-tx" }, [
          el("b", { text: d.title }),
          el("span", { text: mdwLabel(d.date) }),
        ]),
      ]),
      all.length > 1 ? el("button", { class: "bdays-more", type: "button", text: `+${all.length - 1}`, title: `다가오는 날 ${all.length}개 모두 보기`, onclick: openAll }) : null,
    ]));
  }

  card.append(el("div", { class: "bsplit" }));
  const pickupBox = el("div", { class: "bpickup" });
  card.append(pickupBox);
  box.append(card);
  if (typeof renderPickup === "function") renderPickup(pickupBox);
}

export function openForm(item = null) {
  const title = el("input", { class: "input", placeholder: "예) 다온 생일, 주짓수 대회, 기말고사", value: item?.title || "", maxlength: "40" });
  const date = el("input", { class: "input", type: "date", value: item?.date || "" });
  const quick = el("div", { class: "row wrap", style: { gap: "6px", marginTop: "6px" } });
  for (const [label, days] of [["오늘", 0], ["내일", 1], ["이번 주", 7]]) {
    quick.append(el("button", {
      class: "chip", type: "button", text: label,
      onclick: () => { date.value = addDaysStr(days); },
    }));
  }
  const chips = el("div", { class: "row wrap", style: { gap: "6px" } });
  const picked = new Set(item?.memberIds || []);
  for (const m of store.memberList()) {
    const b = el("button", { type: "button", class: "chip" + (picked.has(m.id) ? " on" : ""), text: `${m.emoji || ""} ${m.name}` });
    b.addEventListener("click", () => {
      if (picked.has(m.id)) picked.delete(m.id); else picked.add(m.id);
      b.classList.toggle("on", picked.has(m.id));
    });
    chips.append(b);
  }

  const body = el("div");
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "무슨 날인가요" }), title]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "날짜" }), date, quick]));
  body.append(el("div", { class: "fld" }, [el("span", { class: "lb", text: "누구의 날인가요 (선택)" }), chips]));
  body.append(el("p", { class: "hint", text: "생일·행사·시험처럼 날짜가 정해진 일을 적어 두면 며칠 남았는지 보여 드려요." }));

  const foot = el("div", { class: "modal-foot" });
  if (item) {
    foot.append(el("button", {
      class: "btn danger", text: "삭제",
      onclick: async () => {
        if (!(await confirmDialog({ title: "지우기", message: `“${item.title}”을(를) 지울까요?`, okText: "삭제", danger: true }))) return;
        await removePath(store.code, `days/${item.id}`);
        m.close();
        toast("지웠어요", { icon: "🗑️" });
      },
    }));
  }
  foot.append(el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }));
  foot.append(el("button", {
    class: "btn", text: item ? "저장" : "추가",
    onclick: async () => {
      if (!title.value.trim()) return toast("무슨 날인지 적어 주세요", { icon: "✏️" });
      if (!date.value) return toast("날짜를 골라 주세요", { icon: "🗓️" });
      const data = { title: title.value.trim().slice(0, 40), date: date.value, memberIds: [...picked], updatedAt: Date.now() };
      try {
        if (item) await mergePath(store.code, `days/${item.id}`, data);
        else await pushPath(store.code, "days", { ...data, createdBy: store.meId, createdAt: Date.now() });
        m.close();
        toast(item ? "저장했어요" : "다가오는 날에 추가했어요", { icon: "🎂" });
      } catch (e) {
        toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
      }
    },
  }));
  const m = openModal({ title: item ? "다가오는 날 수정" : "다가오는 날 추가", body, footer: foot });
  setTimeout(() => title.focus(), 120);
}
