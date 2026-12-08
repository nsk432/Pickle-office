// 🎒 준비물 — 오늘·내일 챙길 것을 현황판 메인에서 바로 보고 체크합니다.
// (거실 보드에서는 한 줄 칩으로 납작하게 보여 줍니다)
import { el, toast, openModal, confirmDialog, dday, ddayLabel, addDaysStr, beep, vibrate } from "../util.js";
import { pushPath, mergePath, removePath } from "../db.js";
import { store } from "../store.js";

/* 메인 카드 — home.js가 #h-prep 에 그립니다 */
export function renderCard(target, { compact = false, board = false } = {}) {
  if (!target) return;
  if (board) return renderBoardCard(target);
  const box = target;
  box.innerHTML = "";
  const items = store.prepToday(1);
  const reqN = store.prepPendingRequests();
  const canEdit = true;

  const card = el("div", { class: "card prep-card" + (compact ? " compact" : "") });

  const head = el("div", { class: "card-h prep-h" }, [
    el("h3", { html: "🎒 준비물" }),
    reqN ? el("span", { class: "prep-reqbadge", text: "🙋 부탁 " + reqN }) : null,
    el("span", { class: "spacer" }),
    compact ? null : el("span", { class: "tiny muted", id: "prep-count", text: items.length ? `${items.filter((p) => p.done).length}/${items.length} 완료` : "" }),
    el("button", { class: "btn sm ghost", text: compact ? "+" : "+ 추가", "aria-label": "준비물 추가", onclick: () => openForm() }),
  ].filter(Boolean));
  card.append(head);

  if (!items.length) {
    card.append(el("div", { class: "prep-empty", html: compact ? "오늘 챙길 준비물 없음" : "오늘·내일 챙길 준비물이 없어요.<br/>‘+ 추가’로 적어 두면 여기에 바로 보여요." }));
    box.append(card);
    return;
  }

  if (compact) {
    const row = el("div", { class: "prep-chips" });
    const shown = items.slice(0, compact ? 3 : 4);
    for (const p of shown) {
      const who = p.memberId && p.memberId !== "family" ? store.nameOf(p.memberId) : "";
      row.append(el("button", {
        class: "prep-chip" + (p.done ? " done" : "") + (p.request ? " req" : ""),
        title: [store.prepWho(p.memberId), ddayLabel(p.dueDate) || "오늘"].filter(Boolean).join(" · "),
        onclick: () => toggle(p),
      }, [
        el("span", { class: "pc-ic", text: p.done ? "☑" : "☐" }),
        el("span", { class: "pc-t", text: who ? `${who} ${p.title}` : p.title }),
        p.dueDate ? el("span", { class: "pc-d", text: ddayLabel(p.dueDate) }) : null,
      ].filter(Boolean)));
    }
    if (items.length > shown.length) row.append(el("span", { class: "prep-more", text: "+" + (items.length - shown.length) }));
    card.append(row);
    box.append(card);
    return;
  }

  const list = el("div", { class: "prep-list" });
  for (const p of items) list.append(prepRow(p));
  card.append(list);

  if (canEdit && store.prepList().length > items.length) {
    card.append(el("button", { class: "prep-all", text: `전체 보기 (${store.prepList().length}개)`, onclick: openAll }));
  }
  box.append(card);
}

function prepRow(p) {
  const d = p.dueDate ? dday(p.dueDate) : 0;
  const late = d !== null && d < 0 && !p.done;
  const dueText = p.dueDate ? ddayLabel(p.dueDate) : "오늘";
  return el("div", { class: "prep-item" + (p.done ? " done" : "") + (p.request ? " req" : "") }, [
    el("button", {
      class: "prep-ck", "aria-label": p.done ? "준비물 완료 취소" : "챙겼어요", "aria-pressed": p.done ? "true" : "false",
      onclick: () => toggle(p),
    }, [el("span", { text: "✓" })]),
    el("div", { class: "prep-main", onclick: () => openForm(p) }, [
      el("div", { class: "prep-t", text: p.title }),
      el("div", { class: "prep-meta" }, [
        el("span", { class: "prep-who", text: (p.memberId && p.memberId !== "family" ? store.emojiOf(p.memberId) + " " : "👨‍👩‍👧‍👦 ") + store.prepWho(p.memberId) }),
        el("span", { class: "prep-dot", text: "·" }),
        el("span", { class: "prep-due" + (d === 0 ? " today" : "") + (late ? " late" : ""), text: dueText }),
        p.request && !p.done ? el("span", { class: "prep-tag", text: "🙋 부탁" }) : null,
      ].filter(Boolean)),
    ]),
  ]);
}

async function toggle(p) {
  const next = !p.done;
  try {
    await mergePath(store.code, `prep/${p.id}`, {
      done: next, doneAt: next ? Date.now() : null, doneBy: next ? store.meId : null,
    });
    if (next) {
      beep("ding");
      vibrate(12);
      const left = store.prepToday(1).filter((x) => !x.done && x.id !== p.id).length;
      toast(`${p.title} 챙겼어요`, { icon: "✅", sub: left ? `${left}개 남았어요` : "오늘 챙길 건 다 챙겼어요!" });
    }
  } catch (e) {
    toast("준비물을 저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
  }
}

/* 준비물 추가/수정 */
export function openForm(item = null) {
  const title = el("input", { class: "input", placeholder: "예) 수영복, 체육복, 색종이와 풀", value: item?.title || "", maxlength: "40" });
  const memberSel = el("select", { class: "input" }, [
    el("option", { value: "family", text: "👨‍👩‍👧‍👦 가족 모두" }),
    ...store.memberList().map((m) => el("option", { value: m.id, text: `${m.emoji || ""} ${m.name}` })),
  ]);
  memberSel.value = item?.memberId || (store.isMemberId(store.meId) ? store.meId : "family");

  const dateInput = el("input", { class: "input", type: "date", value: item?.dueDate || "" });
  const quick = el("div", { class: "row wrap", style: { gap: "6px", marginTop: "6px" } });
  for (const [label, days] of [["오늘", 0], ["내일", 1], ["모레", 2], ["이번 주 금요일", null]]) {
    quick.append(el("button", {
      class: "chip" + ((item?.dueDate || "") === (days === null ? nextDow(5) : addDaysStr(days)) ? " on" : ""),
      type: "button", text: label,
      onclick: () => { dateInput.value = days === null ? nextDow(5) : addDaysStr(days); },
    }));
  }

  const req = el("input", { type: "checkbox", checked: !!item?.request, style: { width: "20px", height: "20px" } });

  const body = el("div");
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "무엇을 챙길까요" }), title]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "누구 준비물인가요" }), memberSel]));
  body.append(el("div", { class: "fld" }, [el("span", { class: "lb", text: "언제까지 (선택)" }), dateInput, quick]));
  body.append(el("label", { class: "row", style: { gap: "8px", margin: "2px 0 10px" } }, [
    req, el("span", { style: { fontSize: ".88rem" }, html: "<b>🙋 부모님께 부탁</b> — 사야 할 것을 부탁해요" }),
  ]));
  body.append(el("p", { class: "hint", text: "날짜를 비워 두면 ‘오늘’ 준비물로 보여요. 체크하면 목록에서 흐리게 표시돼요." }));

  const foot = el("div", { class: "modal-foot" });
  if (item) {
    foot.append(el("button", {
      class: "btn danger", text: "삭제",
      onclick: async () => {
        if (!(await confirmDialog({ title: "준비물 삭제", message: `“${item.title}”을(를) 목록에서 지울까요?`, okText: "삭제", danger: true }))) return;
        await removePath(store.code, `prep/${item.id}`);
        m.close();
        toast("준비물을 지웠어요", { icon: "🗑️" });
      },
    }));
  }
  foot.append(el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }));
  foot.append(el("button", {
    class: "btn", text: item ? "저장" : "추가",
    onclick: async () => {
      const t = title.value.trim();
      if (!t) return toast("무엇을 챙길지 적어 주세요", { icon: "✏️" });
      const data = {
        title: t.slice(0, 40),
        memberId: memberSel.value,
        dueDate: dateInput.value || "",
        request: req.checked,
        updatedAt: Date.now(),
      };
      try {
        if (item) await mergePath(store.code, `prep/${item.id}`, data);
        else await pushPath(store.code, "prep", { ...data, createdBy: store.meId, createdAt: Date.now(), done: false });
        m.close();
        toast(item ? "준비물을 저장했어요" : "준비물을 추가했어요", { icon: "🎒", sub: req.checked ? "부모님께 부탁으로 올렸어요" : "" });
      } catch (e) {
        toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
      }
    },
  }));
  const m = openModal({ title: item ? "준비물 수정" : "준비물 추가", body, footer: foot });
  setTimeout(() => title.focus(), 120);
}

function nextDow(dow) {
  const d = new Date();
  const diff = (dow - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* 전체 목록 — 지난 것까지 */
function openAll() {
  const body = el("div");
  const all = store.prepList();
  const groups = [
    ["챙길 것", all.filter((p) => !p.done)],
    ["마친 것", all.filter((p) => p.done)],
  ];
  for (const [label, list] of groups) {
    if (!list.length) continue;
    body.append(el("div", { class: "place-gt", text: `${label} · ${list.length}` }));
    const wrap = el("div", { class: "prep-list" });
    for (const p of list) wrap.append(prepRow(p));
    body.append(wrap);
  }
  if (!all.length) body.append(el("div", { class: "empty", text: "준비물이 없어요." }));
  body.append(el("p", { class: "hint", style: { marginTop: "10px" }, text: "지난 날짜의 준비물은 여기서 지울 수 있어요." }));
  const m = openModal({
    title: "🎒 준비물 전체",
    body,
    footer: el("div", { class: "modal-foot" }, [
      el("button", { class: "btn soft", text: "닫기", onclick: () => m.close() }),
      el("button", { class: "btn", text: "+ 추가", onclick: () => { m.close(); openForm(); } }),
    ]),
  });
}
  // (준비물 카드 끝)

/* ── 📺 거실 보드 위젯 — 큰 글씨 한 칸 ── */
function renderBoardCard(box) {
  box.innerHTML = "";
  const items = store.prepToday(1);
  const reqN = store.prepPendingRequests();
  const card = el("div", { class: "card prep-card bcard" });

  card.append(el("div", { class: "card-h bh-h" }, [
    el("h3", { html: "🎒 준비물" }),
    reqN ? el("span", { class: "bchip req", text: `🙋 ${reqN}` }) : null,
    el("span", { class: "spacer" }),
    items.length ? el("span", { class: "bchip", text: `${items.filter((p) => p.done).length}/${items.length}` }) : null,
    el("button", { class: "badd", type: "button", text: "+", "aria-label": "준비물 추가", title: "준비물 추가", onclick: () => openForm() }),
  ].filter(Boolean)));

  if (!items.length) {
    card.append(el("div", { class: "bempty" }, [
      el("b", { text: "오늘 챙길 준비물 없음" }),
      el("span", { text: "‘+’를 누르면 여기에 바로 보여요" }),
    ]));
    box.append(card);
    return;
  }

  const shown = items.slice(0, 3);
  const list = el("div", { class: "bprep-list" });
  for (const p of shown) {
    const who = p.memberId && p.memberId !== "family" ? store.nameOf(p.memberId) : "";
    list.append(el("div", { class: "bprep-row" + (p.done ? " done" : "") + (p.request ? " req" : "") }, [
      el("button", {
        class: "bprep-ck", type: "button",
        "aria-label": p.done ? `${p.title} 완료 취소` : `${p.title} 챙겼어요`,
        onclick: () => toggle(p),
      }, [el("span", { text: "✓" })]),
      el("button", { class: "bprep-main", type: "button", onclick: () => openForm(p) }, [
        el("span", { class: "bprep-t", text: p.title }),
        el("span", { class: "bprep-m", text: [who, p.dueDate ? ddayLabel(p.dueDate) : "오늘", p.request && !p.done ? "🙋 부탁" : ""].filter(Boolean).join(" · ") }),
      ]),
    ]));
  }
  card.append(list);
  if (items.length > shown.length) {
    card.append(el("button", { class: "bprep-more", type: "button", text: `전체 ${items.length}개 보기`, onclick: openAll }));
  }
  box.append(card);
}