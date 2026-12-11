// 🌟 칭찬 스티커 — 보호자가 도장을 찍으면 판이 차고, 다 차면 보상(책 구입권)이 쌓입니다.
import { el, toast, openModal, confirmDialog, confetti, beep, vibrate, speak, sha256 } from "../util.js";
import { mergePath, increment, writePath, removePath } from "../db.js";
import { store } from "../store.js";

/* ── 보상 정하기 권한 ──
   아이는 자기 보상만, 보호자는 모든 아이의 보상을 정할 수 있어요.
   거실 공용 보드는 보기 전용입니다(도장과 마찬가지). */
export function canEditReward(member) {
  if (!member || store.isBoard()) return false;
  if (!store.isMemberId(store.meId)) return false;
  return member.id === store.meId || store.roleOf(store.meId) === "parent";
}

export function renderCard(target, { compact = false, board = false } = {}) {
  if (!target) return;
  if (board) return renderBoardCard(target);
  const box = target;
  box.innerHTML = "";
  const card = el("div", { class: "card praise-card" + (compact ? " compact" : "") });

  // 엄마·아빠 줄은 빼고 자녀만 (자녀가 없으면 전체 구성원) — 카드 높이를 절반으로
  const members = membersForBoard();
  const rewards = members.map((m) => store.praiseRewardFor(m.id));
  const sameReward = rewards.length > 0 && rewards.every((r) => r === rewards[0]);
  card.append(el("div", { class: "card-h praise-h" }, [
    el("h3", { html: "🌟 칭찬 스티커" }),
    el("span", { class: "spacer" }),
    el("span", { class: "praise-goal tiny muted", text: store.canPraise() ? `${store.praiseGoal()}개 = ${sameReward ? rewards[0] : "보상 1개"}` : "부모님이 도장을 찍어 주세요" }),
  ]));

  if (!members.length) {
    card.append(el("div", { class: "prep-empty", text: "구성원을 추가하면 칭찬 스티커를 쓸 수 있어요." }));
    box.append(card);
    return;
  }

  const list = el("div", { class: "praise-list" });
  for (const m of members) list.append(praiseRow(m, compact));
  card.append(list);
  box.append(card);
}

function membersForBoard() {
  const kids = store.children();
  return (kids.length ? kids : store.memberList()).slice(0, 4);
}

function praiseRow(m, compact) {
  const st = store.praiseStats(m.id);
  const can = store.canPraise();
  const plate = el("div", { class: "plate" + (st.plate === 0 && st.total > 0 ? " full" : ""), title: st.plate === 0 && st.total > 0 ? `판 완성! 다음 도장부터 새 판 (${st.plate}/${st.goal})` : `이번 판 ${st.plate}/${st.goal}` });
  for (let i = 1; i <= st.goal; i++) {
    plate.append(el("i", { class: i <= st.plate ? "on" : "" }));
  }
  if (st.plate === 0 && st.total > 0) plate.append(el("span", { class: "plate-done", text: "🎉" }));
  const books = el("span", { class: "praise-books", title: `지금까지 ${st.total}개`, html: `📚 <b>${st.books}</b>` });

  const right = el("div", { class: "praise-right" }, [
    books,
    can && m.id !== store.meId ? el("button", {
      class: "praise-add", "aria-label": `${m.name} 칭찬 스티커 주기`,
      onclick: (e) => { e.stopPropagation(); give(m); },
    }, [el("span", { text: "🌟" }), el("span", { class: "pa-t", text: "도장" })]) : null,
  ].filter(Boolean));

  const row = el("div", {
    class: "praise-row" + (st.plate === 0 && st.total > 0 ? " just-full" : ""),
    onclick: () => openDetail(m),
  }, [
    el("span", { class: "pr-emoji", text: m.emoji || "🙂" }),
    el("span", { class: "pr-name" }, [
      el("span", { class: "pr-n", text: m.name }),
      el("span", { class: "pr-lv", text: "Lv." + st.level }),
    ]),
    plate,
    right,
  ]);
  // 아이별 보상 한 줄 — 정해 두었으면 그 보상을, 아직 없으면 '받을 선물 정하기'를 보여 줍니다.
  // 본인(아이)이거나 보호자면 그 줄을 눌러 바로 정할 수 있어요.
  const own = store.praiseOwnReward(m.id);
  const mine = canEditReward(m);
  if (own || mine) row.append(rewardLine(m, own, mine));
  return row;
}

/* 이름 아래 보상 줄 — 누를 수 있으면 버튼으로 그립니다 */
function rewardLine(m, own, editable) {
  const label = own || "받을 선물 정하기";
  const parts = [
    el("span", { class: "pw-ic", text: "🎁" }),
    el("span", { class: "pw-t", text: label }),
  ];
  const cls = "praise-rw" + (own ? " has" : " empty") + (editable ? " act" : "");
  if (!editable) {
    return el("span", { class: cls, title: `${m.name} 보상 · ${label}` }, parts);
  }
  parts.push(el("span", { class: "pw-pen", text: "✏️" }));
  return el("button", {
    type: "button", class: cls,
    title: own ? `${m.name} 보상 · ${own} (눌러서 바꾸기)` : `${m.name}이(가) 받을 선물 정하기`,
    "aria-label": own ? `${m.name} 보상 바꾸기` : `${m.name} 받을 선물 정하기`,
    onclick: (e) => { e.stopPropagation(); openRewardForm(m); },
  }, parts);
}

/* ── 🎁 받을 선물 정하기 — 아이가 직접, 보호자는 아이 대신 ── */
const REWARD_IDEAS = ["📚 책 1권", "🍦 아이스크림 1개", "🎮 게임 30분", "🧸 갖고 싶은 장난감", "🍗 치킨 한 마리", "🎬 영화 보기"];

export function openRewardForm(member) {
  if (!member) return;
  if (!canEditReward(member)) {
    toast("내 선물만 정할 수 있어요", { icon: "🔒", sub: `${member.name} 선물은 ${member.name}이(가) 직접 정해요` });
    return;
  }
  const base = store.praiseReward();
  const own = store.praiseOwnReward(member.id);
  const isMe = member.id === store.meId;
  const t = el("input", {
    class: "input", value: own, maxlength: "20",
    placeholder: `예) ${base}`,
    "aria-label": "받을 선물",
  });
  const body = el("div");
  body.append(el("p", {
    class: "hint", style: { marginTop: "0" },
    text: isMe
      ? `도장 ${store.praiseGoal()}개를 다 모으면 받을 선물을 적어 봐요. 부모님과 정한 걸 적어도 좋아요.`
      : `${member.name} 도장판을 다 채우면 받는 선물이에요. 비워 두면 기본 보상(‘${base}’)을 써요.`,
  }));
  body.append(t);
  const chips = el("div", { class: "rw-ideas" });
  for (const idea of REWARD_IDEAS) {
    chips.append(el("button", {
      type: "button", class: "rw-idea", text: idea,
      onclick: () => { t.value = idea; t.focus(); },
    }));
  }
  body.append(chips);
  body.append(el("p", { class: "hint", style: { marginBottom: "0" }, text: `지금 쓰는 기본 보상 · ${base}` }));

  const foot = el("div", { class: "modal-foot" });
  if (own) {
    foot.append(el("button", {
      class: "btn soft", text: "기본 보상으로",
      onclick: async () => {
        try {
          await removePath(store.code, `meta/praiseRewards/${member.id}`);
        } catch (e) {
          toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
          return;
        }
        mm.close();
        toast(`${member.name} 선물은 기본 보상(‘${base}’)을 써요`, { icon: "↩️" });
      },
    }));
  }
  foot.append(el("button", { class: "btn soft", text: "취소", onclick: () => mm.close() }));
  foot.append(el("button", {
    class: "btn", text: "저장", onclick: async () => {
      const v = t.value.trim().slice(0, 20);
      try {
        if (v) await writePath(store.code, `meta/praiseRewards/${member.id}`, v);
        else await removePath(store.code, `meta/praiseRewards/${member.id}`);
      } catch (e) {
        toast("선물을 저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
        return;
      }
      mm.close();
      toast(v ? `${member.name} 선물 · ${v}` : `${member.name} 선물은 기본 보상을 써요`, { icon: "🎁" });
      beep("ding");
    },
  }));
  const mm = openModal({ title: isMe ? "🎁 내가 받을 선물" : `${member.emoji || "🙂"} ${member.name} 받을 선물`, body, footer: foot });
  setTimeout(() => t.focus(), 120);
}

async function give(m) {
  if (!store.canPraise()) {
    // 거실 공용 보드 — 보호자만 찍을 수 있게 한 번 더 확인합니다
    if (store.isBoard()) return boardGive(m);
    toast("칭찬 스티커는 부모님만 줄 수 있어요", { icon: "🔒", sub: "보호자 폰이나 거실 보드에서 찍어 주세요" });
    return;
  }
  return applyGive(m);
}

/* 거실 보드에서 도장 찍기 — 보호자 확인 (PIN이 있으면 PIN까지) */
async function boardGive(m) {
  const pin = store.meta?.pinHash;
  if (!pin) {
    const ok = await confirmDialog({
      title: "🌟 칭찬 도장",
      message: `‘${m.name}’에게 칭찬 도장을 하나 찍을까요? 거실 보드에서는 보호자만 찍어 주세요.`,
      okText: "도장 찍기",
    });
    if (ok) applyGive(m);
    return;
  }
  const input = el("input", { class: "input pin-input", type: "password", inputmode: "numeric", maxlength: "6", placeholder: "••••" });
  const body = el("div");
  body.append(el("p", { class: "hint", text: `‘${m.name}’에게 도장을 찍으려면 보호자 PIN이 필요해요.` }), input);
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "취소", onclick: () => mm.close() }),
    el("button", {
      class: "btn", text: "도장 찍기",
      onclick: async () => {
        const h = await sha256(`${store.code}:${input.value.trim()}`);
        if (h !== pin) { toast("PIN이 맞지 않아요", { icon: "🔒" }); input.value = ""; input.focus(); return; }
        mm.close();
        applyGive(m);
      },
    }),
  ]);
  const mm = openModal({ title: "🌟 칭찬 도장", body, footer: foot });
  setTimeout(() => input.focus(), 120);
}

async function applyGive(m) {
  const goal = store.praiseGoal();
  const before = store.praiseStats(m.id);
  const total = before.total + 1;
  try {
    await mergePath(store.code, `praise/${m.id}`, {
      total: increment(1), lastAt: Date.now(), lastBy: store.meId,
    });
  } catch (e) {
    toast("스티커를 저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
    return;
  }
  const plate = total % goal;
  const reward = store.praiseRewardFor(m.id);
  beep(plate === 0 ? "win" : "ding");
  vibrate(18);
  if (plate === 0) {
    confetti({ count: 34 });
    celebrate(m, { ...before, total, plate, books: Math.floor(total / goal) });
  } else {
    confetti({ count: 14 });
    toast(`${m.name} 칭찬 도장 +1`, { icon: "🌟", sub: `${goal - plate}개 더 모으면 ${reward}` });
  }
}

/* 도장판이 다 찼을 때 — 아이가 보는 축하 화면 */
function celebrate(m, st) {
  const reward = store.praiseRewardFor(m.id);
  const body = el("div", { class: "stamp-done" }, [
    el("div", { class: "sd-ring" }, [el("span", { class: "sd-emoji", text: m.emoji || "🙂" }), el("span", { class: "sd-stamp", text: "참 잘했어요" })]),
    el("div", { class: "sd-title", text: "도장판 완성!" }),
    el("div", { class: "sd-sub", text: `${m.name} · ${reward} 받았어요!` }),
    el("div", { class: "sd-foot", html: "🌟 스스로 해내는 힘이 자라고 있어요" }),
  ]);
  speak(`${m.name}, 칭찬 도장 다 모았어요! ${reward} 받았어요. 정말 잘했어요!`);
  const mm = openModal({
    title: "🎉 칭찬 도장판 완성",
    body,
    footer: el("div", { class: "modal-foot" }, [
      el("button", { class: "btn", text: "좋아요!", onclick: () => mm.close() }),
    ]),
  });
}

function openDetail(m) {
  const st = store.praiseStats(m.id);
  const reward = store.praiseRewardFor(m.id);
  const own = store.praiseOwnReward(m.id);
  const body = el("div");
  body.append(el("div", { class: "praise-sum" }, [
    el("div", { class: "ps-n", html: `🌟 <b>${st.total}</b>개` }),
    el("div", { class: "ps-b" }, [el("span", { text: `🎁 ${reward}` })]),
    el("div", { class: "ps-l", text: `Lv.${st.level} · 이번 판 ${st.plate}/${st.goal} · 받은 보상 ${st.books}개` }),
  ]));
  const plate = el("div", { class: "plate big" });
  for (let i = 1; i <= st.goal; i++) plate.append(el("i", { class: i <= st.plate ? "on" : "" }));
  body.append(plate);
  body.append(el("p", { class: "hint", style: { marginTop: "10px" }, text: `도장 ${st.goal}개를 다 채우면 보상이 하나 쌓여요. ${store.canPraise() ? "아래에서 바로 찍거나, 잘못 찍었으면 하나 되돌릴 수 있어요." : "스티커는 부모님이 찍어 주세요."}` }));
  body.append(el("p", { class: "hint", text: own ? `${m.name} 보상 · ${reward} (${m.name}만의 보상이에요)` : `${m.name} 보상 · ${reward} (가족 공통 보상)` }));
  if (canEditReward(m)) {
    body.append(el("button", {
      type: "button", class: "rw-edit",
      onclick: () => { mm.close(); openRewardForm(m); },
    }, [
      el("span", { class: "rw-ic", text: "🎁" }),
      el("span", { class: "rw-t", text: own ? "보상 바꾸기" : "받을 선물 정하기" }),
      el("span", { class: "rw-pen", text: "✏️" }),
    ]));
  }

  const last = store.praiseOf(m.id);
  if (last.lastAt) body.append(el("p", { class: "hint", text: `마지막 도장 · ${new Date(last.lastAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}` }));

  const foot = el("div", { class: "modal-foot" });
  const canGive = (store.canPraise() || store.isBoard()) && m.id !== store.meId;
  if ((store.canPraise() || store.isBoard()) && st.total > 0 && m.id !== store.meId) {
    foot.append(el("button", {
      class: "btn soft", text: "하나 되돌리기",
      onclick: async () => {
        if (!(await confirmDialog({ title: "도장 되돌리기", message: `“${m.name}” 님 도장을 하나 줄일까요?`, okText: "되돌리기", danger: true }))) return;
        await mergePath(store.code, `praise/${m.id}`, { total: increment(-1), updatedAt: Date.now() });
        mm.close();
        toast("도장을 하나 되돌렸어요", { icon: "↩️" });
      },
    }));
  }
  if (canGive) {
    foot.append(el("button", { class: "btn", text: "🌟 도장 찍기", onclick: () => { mm.close(); give(m); } }));
  } else {
    foot.append(el("button", { class: "btn soft", text: "닫기", onclick: () => mm.close() }));
  }
  const mm = openModal({ title: `${m.emoji || ""} ${m.name} 칭찬 스티커`, body, footer: foot });
}

/* ── 📺 거실 보드 위젯 — 칭찬 스티커 판 ── */
function renderBoardCard(box) {
  box.innerHTML = "";
  const kids = membersForBoard();
  const card = el("div", { class: "card praise-card bcard" });
  card.append(el("div", { class: "card-h bh-h" }, [
    el("h3", { html: "🌟 칭찬 스티커" }),
    el("span", { class: "spacer" }),
    el("span", { class: "bchip", text: `${store.praiseGoal()}칸` }),
  ]));
  if (!kids.length) {
    card.append(el("div", { class: "bempty" }, [el("b", { text: "구성원이 아직 없어요" })]));
    box.append(card);
    return;
  }
  const list = el("div", { class: "bpraise-list" });
  for (const m of kids) list.append(boardRow(m));
  card.append(list);
  const ownKids = kids.filter((k) => store.praiseOwnReward(k.id));
  // 아이별 보상이 있으면 줄마다 보여 주니 하단 안내는 생략 (낮은 보드에서 글이 넘치지 않게)
  if (!ownKids.length) {
    card.append(el("div", { class: "bpraise-cap", text: `칸을 다 채우면 ${store.praiseReward()}` }));
  }
  box.append(card);
}

function boardRow(m) {
  const st = store.praiseStats(m.id);
  const can = store.canPraise() || store.isBoard();
  const plate = el("span", { class: "bpr-plate", title: `이번 판 ${st.plate}/${st.goal}` });
  for (let i = 1; i <= st.goal; i++) plate.append(el("i", { class: i <= st.plate ? "on" : "" }));
  return el("div", { class: "bpraise-row" }, [
    el("span", { class: "bpr-n", text: m.name, title: m.name }),
    plate,
    el("span", { class: "bpr-books", html: `📚 <b>${st.books}</b>`, title: `도장 ${st.total}개 · ${store.praiseRewardFor(m.id)} ${st.books}` }),
    can && m.id !== store.meId ? el("button", {
      class: "bpr-go", type: "button", text: "🌟",
      title: `${m.name} 칭찬 도장 찍기`, "aria-label": `${m.name} 칭찬 도장 찍기`,
      onclick: () => give(m),
    }) : null,
    store.praiseOwnReward(m.id) ? el("span", { class: "bpr-rw", text: `🎁 ${store.praiseRewardFor(m.id)}`, title: `${m.name} 보상 · ${store.praiseRewardFor(m.id)}` }) : null,
  ].filter(Boolean));
}
