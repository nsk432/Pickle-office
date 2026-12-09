// 설정 — 가족 이름, 구성원, 마스터 PIN, 알림, 초대, 앱 설치
import { $, el, esc, toast, openModal, confirmDialog, copyText, sha256, beep } from "../util.js";
import { mergePath, writePath, removePath, readPath } from "../db.js";
import { store, COLORS, BOARD_LABEL } from "../store.js";
import { APP_VERSION } from "../config.js";
import {
  loadHomeLayout, saveHomeLayout, resetHomeLayout, sectionMeta,
} from "../home-sections.js";

let root = null;

export function mount(container) {
  root = container;
  update();
}

export function update() {
  if (!root || !root.isConnected) return;
  if (isLocked()) renderLock();
  else renderSettings();
}

function isLocked() {
  const pin = store.meta?.pinHash;
  if (!pin) return false;
  return sessionStorage.getItem(`wb.unlocked.${store.code}`) !== "1";
}

export function unlock() { sessionStorage.setItem(`wb.unlocked.${store.code}`, "1"); update(); }

function renderLock() {
  root.innerHTML = `
    <section>
      <div class="card lock-wrap">
        <div class="lk">🔒</div>
        <h2 style="margin:10px 0 4px">설정이 잠겨 있어요</h2>
        <p class="hint">보호자가 정한 마스터 PIN을 입력해 주세요.</p>
        <div style="max-width:240px;margin:16px auto 0">
          <input id="pin-input" class="input pin-input" type="password" inputmode="numeric" maxlength="6" placeholder="••••" />
          <button class="btn wide" id="pin-go" style="margin-top:10px">열기</button>
          <div id="pin-err" class="hint" style="color:#e2564a;margin-top:8px"></div>
        </div>
      </div>
    </section>`;
  const go = async () => {
    const v = $("#pin-input", root).value.trim();
    const h = await sha256(`${store.code}:${v}`);
    if (h === store.meta.pinHash) { unlock(); toast("설정을 열었어요", { icon: "🔓" }); }
    else { $("#pin-err", root).textContent = "PIN이 맞지 않아요."; $("#pin-input", root).value = ""; }
  };
  $("#pin-go", root).addEventListener("click", go);
  $("#pin-input", root).addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
}

function renderSettings() {
  const link = `${location.origin}${location.pathname}?code=${store.code}`;
  root.innerHTML = `
    <section>
      <div class="card">
        <div class="card-h"><h3>🏡 가족 정보</h3><span class="spacer"></span><button class="btn sm soft" id="set-name">이름 수정</button></div>
        <div class="row" style="gap:10px">
          <div style="font-size:1.6rem">🏡</div>
          <div>
            <div style="font-weight:800">${esc(store.meta?.name || "우리 가족")}</div>
            <div class="tiny muted">구성원 ${store.memberList().length}명 · 가족 코드 ${esc(store.code)}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-h"><h3>👪 구성원</h3><span class="spacer"></span><button class="btn sm ghost" id="set-add-member">+ 추가</button></div>
        <div id="set-members"></div>
        <p class="hint" style="margin:10px 0 0">호칭·이모지·역할은 언제든 바꿀 수 있어요. 이 기기에서 누구로 사용할지는 아래에서 고릅니다.</p>
      </div>

      <div class="card">
        <div class="card-h"><h3>🌟 칭찬 스티커</h3></div>
        <div class="set-line">
          <div><div class="sl-t">보상 목표</div><div class="sl-d">스티커 ${store.praiseGoal()}개 모으면 보상 1개</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-praise-goal">바꾸기</button>
        </div>
        <div class="set-line">
          <div><div class="sl-t">기본 보상</div><div class="sl-d">${esc(store.praiseReward())}</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-praise-reward">바꾸기</button>
        </div>
        <div id="set-praise-rewards"></div>
        <p class="hint" style="margin:10px 0 0">아이마다 받을 보상을 따로 정할 수 있어요. 비워 두면 기본 보상을 써요. 스티커는 보호자(역할이 ‘보호자’인 폰)에서 줄 수 있고, 아이가 <b>오늘의 루틴을 모두</b> 마치면 하루 1장 자동으로 붙어요.</p>
      </div>

      <div class="card">
        <div class="card-h">
          <h3>🧩 현황판 화면 구성</h3>
          <span class="spacer"></span>
          <button class="btn sm ghost" id="set-sec-reset">기본값으로</button>
        </div>
        <div class="sec-cfg-count tiny muted" id="set-sec-count"></div>
        <div id="set-sections"></div>
        <p class="hint" style="margin:8px 0 0">스위치를 끄면 현황판에서 빠지고, ↑↓로 순서를 바꿔요.</p>
      </div>

      <div class="card">
        <div class="card-h"><h3>📱 이 기기</h3></div>
        <div class="set-line">
          <div>
            <div class="sl-t">${deviceTitle()}</div>
            <div class="sl-d">${store.isBoard() ? "현황판만 띄우고, 누구의 접속 표시도 켜지 않아요" : "기기를 가족 구성원과 연결합니다"}</div>
          </div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-me">변경</button>
        </div>
        <div class="set-line">
          <div><div class="sl-t">가족 코드 복사</div><div class="sl-d">${esc(store.code)}</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-copy-code">복사</button>
        </div>
        <div class="set-line">
          <div><div class="sl-t">초대 링크</div><div class="sl-d" style="word-break:break-all">${esc(link)}</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-copy-link">복사</button>
        </div>
      </div>

      <div class="card">
        <div class="card-h"><h3>🔔 알림</h3></div>
        <div class="set-line">
          <div>
            <div class="sl-t">브라우저 알림</div>
            <div class="sl-d" id="set-noti-state">확인 중…</div>
          </div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-noti">허용하기</button>
        </div>
        <div class="set-line">
          <div><div class="sl-t">알림 테스트</div><div class="sl-d">소리와 화면 알림이 함께 나와요</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-noti-test">보내기</button>
        </div>
      </div>

      <div class="card">
        <div class="card-h"><h3>🔒 보안</h3></div>
        <div class="set-line">
          <div>
            <div class="sl-t">마스터 PIN</div>
            <div class="sl-d">${store.meta?.pinHash ? "설정됨 · 설정 화면을 열 때 PIN이 필요해요" : "설정하지 않음"}</div>
          </div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-pin">${store.meta?.pinHash ? "변경/해제" : "설정"}</button>
        </div>
      </div>

      <div class="card">
        <div class="card-h"><h3>✨ 앱</h3></div>
        <div class="set-line">
          <div><div class="sl-t">홈 화면에 추가</div><div class="sl-d">앱처럼 전체 화면으로 열려요</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-install">설치</button>
        </div>
        <div class="set-line">
          <div><div class="sl-t">화면 모드</div><div class="sl-d">밤 9시~아침 7시에는 자동으로 어두워져요</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-theme">전환</button>
        </div>
        <div class="set-line">
          <div><div class="sl-t">거실 보드 모드</div><div class="sl-d">태블릿을 거실에 두고 크게 볼 때</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-board">전환</button>
        </div>
        <div class="set-line">
          <div><div class="sl-t">데이터 백업</div><div class="sl-d">가족 보드 전체를 JSON으로 저장</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-export">내보내기</button>
        </div>
        <div class="set-line">
          <div><div class="sl-t">이 기기에서 연결 해제</div><div class="sl-d">보드 데이터는 그대로 남고, 이 기기만 로그아웃해요</div></div>
          <span class="spacer"></span>
          <button class="btn sm soft" id="set-leave">해제</button>
        </div>
      </div>

      <p class="hint center" style="margin:8px 0 4px">우리 가족 현황판 v${esc(APP_VERSION)} · 무료 Firebase Spark 요금제 · 데이터는 가족 코드로만 접근</p>
    </section>`;

  renderMembers();
  renderPraiseRewards();
  renderSectionConfig();
  paintNotiState();

  $("#set-sec-reset", root).addEventListener("click", resetSections);
  $("#set-name", root).addEventListener("click", editFamilyName);
  $("#set-add-member", root).addEventListener("click", () => memberForm());
  $("#set-praise-goal", root).addEventListener("click", praiseGoalForm);
  $("#set-praise-reward", root).addEventListener("click", () => praiseRewardForm());
  $("#set-me", root).addEventListener("click", () => { window.dispatchEvent(new CustomEvent("wb:pickme")); });
  $("#set-copy-code", root).addEventListener("click", async () => { await copyText(store.code); toast("가족 코드를 복사했어요", { icon: "📋" }); });
  $("#set-copy-link", root).addEventListener("click", async () => { await copyText(link); toast("초대 링크를 복사했어요", { icon: "🔗" }); });
  $("#set-noti", root).addEventListener("click", askNotifications);
  $("#set-noti-test", root).addEventListener("click", () => {
    beep("ding");
    toast("알림 테스트", { icon: "🔔", sub: "이렇게 알려 드려요" });
    if ("Notification" in window && Notification.permission === "granted") {
      window.dispatchEvent(new CustomEvent("wb:notify", { detail: { title: "우리 가족 현황판", body: "알림이 잘 도착해요!", tag: "test" } }));
    }
  });
  $("#set-pin", root).addEventListener("click", pinForm);
  $("#set-install", root).addEventListener("click", () => window.dispatchEvent(new CustomEvent("wb:install")));
  $("#set-theme", root).addEventListener("click", () => window.dispatchEvent(new CustomEvent("wb:toggletheme")));
  $("#set-board", root).addEventListener("click", () => window.dispatchEvent(new CustomEvent("wb:toggleboard")));
  $("#set-export", root).addEventListener("click", exportData);
  $("#set-leave", root).addEventListener("click", leaveDevice);
}

/* ── 🧩 현황판 화면 구성 — 보일 섹션 고르기 + 순서 바꾸기 (이 기기 localStorage) ── */
function renderSectionConfig() {
  const box = $("#set-sections", root);
  if (!box) return;
  const layout = loadHomeLayout(store.code);
  box.innerHTML = "";
  for (const id of layout.order) {
    const m = sectionMeta(id);
    if (!m) continue;
    const on = !layout.hidden.includes(id);
    const i = layout.order.indexOf(id);
    box.append(el("div", { class: "sec-cfg" + (on ? "" : " off") }, [
      el("span", { class: "sc-ic", text: m.icon }),
      el("div", { class: "sc-nm" }, [
        el("b", { text: m.label }),
        m.note ? el("i", { text: m.note }) : null,
      ]),
      el("button", {
        class: "sc-tg" + (on ? " on" : ""), type: "button", role: "switch",
        "aria-checked": on ? "true" : "false",
        "aria-label": `${m.label} ${on ? "숨기기" : "보이기"}`,
        title: on ? "현황판에서 숨기기" : "현황판에 보이기",
        onclick: () => toggleSection(id),
      }, [el("span", { class: "sc-knob" })]),
      el("button", {
        class: "sc-ar", type: "button", text: "↑",
        "aria-label": `${m.label} 위로 이동`, title: "위로",
        disabled: i === 0, onclick: () => moveSection(id, -1),
      }),
      el("button", {
        class: "sc-ar", type: "button", text: "↓",
        "aria-label": `${m.label} 아래로 이동`, title: "아래로",
        disabled: i === layout.order.length - 1, onclick: () => moveSection(id, 1),
      }),
    ]));
  }
  const cnt = $("#set-sec-count", root);
  if (cnt) cnt.textContent = `${layout.order.length}개 중 ${layout.order.length - layout.hidden.length}개 보임 · 이 기기에만 저장(무료 · 데이터 0)`;
}

function toggleSection(id) {
  const layout = loadHomeLayout(store.code);
  const hidden = new Set(layout.hidden);
  const meta = sectionMeta(id);
  if (hidden.has(id)) {
    hidden.delete(id);
  } else {
    if (layout.order.length - hidden.size <= 1) return toast("섹션은 하나 이상 보여야 해요", { icon: "👀" });
    hidden.add(id);
  }
  saveHomeLayout(store.code, { order: layout.order, hidden: [...hidden] });
  renderSectionConfig();
  toast(hidden.has(id) ? `${meta.label} 숨김` : `${meta.label} 보이기`, { icon: hidden.has(id) ? "🙈" : "👁️", ms: 1600 });
}

function moveSection(id, dir) {
  const layout = loadHomeLayout(store.code);
  const i = layout.order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= layout.order.length) return;
  const order = [...layout.order];
  [order[i], order[j]] = [order[j], order[i]];
  saveHomeLayout(store.code, { order, hidden: layout.hidden });
  renderSectionConfig();
}

function resetSections() {
  resetHomeLayout(store.code);
  renderSectionConfig();
  toast("현황판을 기본 구성으로 되돌렸어요", { icon: "↩️" });
}

function deviceTitle() {
  if (store.isBoard()) return `📺 ${esc(BOARD_LABEL)}(으)로 사용 중`;
  if (store.meId) return store.emojiOf(store.meId) + " " + esc(store.nameOf(store.meId)) + "(으)로 사용 중";
  return "사용자 미지정";
}

function renderMembers() {
  const box = $("#set-members", root);
  if (!box) return;
  box.innerHTML = "";
  const list = store.memberList();
  if (!list.length) { box.append(el("div", { class: "empty", text: "구성원을 추가해 주세요." })); return; }
  for (const m of list) {
    box.append(el("div", { class: "member-line" }, [
      el("span", { class: "em", text: m.emoji || "🙂" }),
      el("div", {}, [
        el("div", { class: "nm", text: m.name + (m.id === store.meId ? " · 이 기기" : "") }),
        el("div", { class: "rl", text: m.role === "parent" ? "보호자" : "자녀" }),
      ]),
      el("div", { class: "acts" }, [
        el("button", { class: "btn sm soft", text: "수정", onclick: () => memberForm(m) }),
        el("button", { class: "btn sm soft", text: "삭제", onclick: () => deleteMember(m) }),
      ]),
    ]));
  }
}

/* ── 🌟 아이별 보상 — 자녀마다 따로 정하고, 비워 두면 기본 보상을 씁니다 ── */
function renderPraiseRewards() {
  const box = $("#set-praise-rewards", root);
  if (!box) return;
  box.innerHTML = "";
  const kids = store.children();
  if (!kids.length) {
    box.append(el("p", { class: "hint", style: { margin: "4px 0 0" }, text: "자녀 구성원을 추가하면 아이별 보상을 정할 수 있어요." }));
    return;
  }
  const base = store.praiseReward();
  for (const k of kids) {
    const own = store.praiseOwnReward(k.id);
    const d = el("div", { class: "sl-d" }, [
      el("span", { text: own || base }),
      el("span", { class: "tiny muted", text: own ? ` · ${k.name}만` : " · 기본 보상" }),
    ]);
    box.append(el("div", { class: "set-line" }, [
      el("div", {}, [
        el("div", { class: "sl-t", text: `${k.emoji || "🙂"} ${k.name} 보상` }),
        d,
      ]),
      el("span", { class: "spacer" }),
      el("button", {
        class: "btn sm soft", type: "button", id: `set-praise-reward-${k.id}`,
        "aria-label": `${k.name} 보상 바꾸기`,
        onclick: () => praiseRewardForm(k),
      }, [document.createTextNode("바꾸기")]),
    ]));
  }
}

function editFamilyName() {
  const input = el("input", { class: "input", value: store.meta?.name || "우리 가족" });
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }),
    el("button", {
      class: "btn", text: "저장", onclick: async () => {
        await mergePath(store.code, "meta", { name: input.value.trim() || "우리 가족", updatedAt: Date.now() });
        m.close(); toast("가족 이름을 바꿨어요", { icon: "🏡" });
      },
    }),
  ]);
  const m = openModal({ title: "가족 이름", body: input, footer: foot });
  setTimeout(() => input.focus(), 100);
}

function praiseGoalForm() {
  const n = el("input", { class: "input", type: "number", min: "2", max: "20", step: "1", value: String(store.praiseGoal()) });
  const body = el("div");
  body.append(el("p", { class: "hint", style: { marginTop: "0" }, text: "스티커를 몇 개 모으면 보상 하나를 줄까요? (2~20개)" }));
  body.append(n);
  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }),
    el("button", {
      class: "btn", text: "저장", onclick: async () => {
        const v = Math.round(Number(n.value));
        if (!(v >= 2 && v <= 20)) return toast("2~20 사이로 정해 주세요", { icon: "🔢" });
        await mergePath(store.code, "meta", { praiseGoal: v, updatedAt: Date.now() });
        m.close();
        toast(`이제 스티커 ${v}개 = 보상 1개`, { icon: "🌟" });
      },
    }),
  ]);
  const m = openModal({ title: "칭찬 보상 목표", body, footer: foot });
  setTimeout(() => n.focus(), 120);
}

function praiseRewardForm(member = null) {
  const base = store.praiseReward();
  const own = member ? store.praiseOwnReward(member.id) : "";
  const t = el("input", { class: "input", value: own, maxlength: "20", placeholder: member ? base : "예) 책 1권, 아이스크림 1개" });
  const body = el("div");
  body.append(el("p", {
    class: "hint", style: { marginTop: "0" },
    text: member
      ? `${member.name} 도장판을 다 채우면 받는 보상이에요. 비워 두고 저장하면 기본 보상(‘${base}’)을 써요.`
      : "도장판을 다 채웠을 때 아이가 받는 보상이에요. 아이별 보상을 따로 정하지 않은 아이에게 쓰여요.",
  }));
  body.append(t);
  const foot = el("div", { class: "modal-foot" });
  if (member && own) {
    foot.append(el("button", {
      class: "btn soft", text: "기본 보상으로",
      onclick: async () => {
        try {
          await removePath(store.code, `meta/praiseRewards/${member.id}`);
        } catch (e) {
          toast("저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
          return;
        }
        m.close();
        toast(`${member.name} 보상을 기본 보상으로 되돌렸어요`, { icon: "↩️" });
      },
    }));
  }
  foot.append(el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }));
  foot.append(el("button", {
    class: "btn", text: "저장", onclick: async () => {
      const v = t.value.trim().slice(0, 20);
      try {
        if (member) {
          if (v) await writePath(store.code, `meta/praiseRewards/${member.id}`, v);
          else await removePath(store.code, `meta/praiseRewards/${member.id}`);
        } else {
          await mergePath(store.code, "meta", { praiseReward: v || "책 1권", updatedAt: Date.now() });
        }
      } catch (e) {
        toast("보상을 저장하지 못했어요", { icon: "⚠️", sub: e?.message || "" });
        return;
      }
      m.close();
      if (!member) return toast("기본 보상을 바꿨어요", { icon: "🎁" });
      toast(v ? `${member.name} 보상 · ${v}` : `${member.name} 보상은 기본 보상을 써요`, { icon: "🎁" });
    },
  }));
  const m = openModal({ title: member ? `${member.emoji || "🙂"} ${member.name} 보상` : "칭찬 기본 보상", body, footer: foot });
  setTimeout(() => t.focus(), 120);
}

function memberForm(member = null) {
  const name = el("input", { class: "input", placeholder: "호칭 (예: 엄마, 첫째, 할머니)", value: member?.name || "" });
  const emoji = el("input", { class: "input", placeholder: "🙂", value: member?.emoji || "🙂", maxlength: "2" });
  const role = el("select", { class: "input" }, [
    el("option", { value: "parent", text: "보호자" }),
    el("option", { value: "child", text: "자녀" }),
  ]);
  role.value = member?.role || "child";
  const colorRow = el("div", { class: "row wrap", style: { gap: "6px" } });
  let color = member?.color || COLORS[store.memberList().length % COLORS.length];
  for (const c of COLORS) {
    const b = el("button", { style: { width: "30px", height: "30px", borderRadius: "10px", background: c, outline: color === c ? "3px solid var(--ink)" : "none" } });
    b.addEventListener("click", () => {
      color = c;
      [...colorRow.children].forEach((x) => (x.style.outline = "none"));
      b.style.outline = "3px solid var(--ink)";
    });
    colorRow.append(b);
  }
  const body = el("div");
  body.append(el("div", { class: "field-row" }, [
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "호칭" }), name]),
    el("label", { class: "fld" }, [el("span", { class: "lb", text: "이모지" }), emoji]),
  ]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "역할" }), role]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "색" }), colorRow]));
  body.append(el("p", { class: "hint", text: "이모지는 폰 키보드의 이모지 버튼으로 골라도 돼요." }));

  const foot = el("div", { class: "modal-foot" }, [
    el("button", { class: "btn soft", text: "취소", onclick: () => m.close() }),
    el("button", {
      class: "btn", text: member ? "저장" : "추가", onclick: async () => {
        if (!name.value.trim()) return toast("호칭을 적어 주세요", { icon: "✏️" });
        const data = { name: name.value.trim(), emoji: emoji.value.trim() || "🙂", role: role.value, color };
        if (member) await mergePath(store.code, `members/${member.id}`, data);
        else {
          const id = "m_" + Math.random().toString(36).slice(2, 8);
          await writePath(store.code, `members/${id}`, { ...data, order: Date.now(), createdAt: Date.now() });
          if (!store.meId) window.dispatchEvent(new CustomEvent("wb:pickme"));
        }
        m.close();
        toast(member ? "구성원 정보를 저장했어요" : "구성원을 추가했어요", { icon: "👪" });
      },
    }),
  ]);
  const m = openModal({ title: member ? "구성원 수정" : "구성원 추가", body, footer: foot });
  setTimeout(() => name.focus(), 100);
}

async function deleteMember(member) {
  const ok = await confirmDialog({ title: "구성원 삭제", message: `“${member.name}” 님을 가족 보드에서 지울까요? 상태·일정은 남지만 표시되지 않아요.`, okText: "삭제", danger: true });
  if (!ok) return;
  await removePath(store.code, `members/${member.id}`);
  await removePath(store.code, `status/${member.id}`);
  await removePath(store.code, `meta/praiseRewards/${member.id}`);
  if (store.meId === member.id) { localStorage.removeItem(`wb.member.${store.code}`); location.reload(); }
  toast("삭제했어요", { icon: "🗑️" });
}

function paintNotiState() {
  const t = $("#set-noti-state", root);
  if (!t) return;
  if (!("Notification" in window)) { t.textContent = "이 브라우저는 알림을 지원하지 않아요 (화면 알림으로 대신해요)"; return; }
  const p = Notification.permission;
  t.textContent = p === "granted" ? "허용됨 · 일정 시작 10분 전과 정시에 알려 드려요" : p === "denied" ? "차단됨 · 브라우저 설정에서 허용해 주세요" : "아직 허용하지 않았어요";
}

async function askNotifications() {
  if (!("Notification" in window)) return toast("이 브라우저는 알림을 지원하지 않아요", { icon: "🔕" });
  try {
    const p = await Notification.requestPermission();
    paintNotiState();
    toast(p === "granted" ? "알림을 허용했어요" : "알림이 허용되지 않았어요", { icon: "🔔" });
    if (p === "granted") window.dispatchEvent(new CustomEvent("wb:notify", { detail: { title: "우리 가족 현황판", body: "이제 일정 알림을 보내 드릴게요!", tag: "welcome" } }));
  } catch (e) { toast("알림을 켜지 못했어요", { icon: "⚠️" }); }
}

function pinForm() {
  const has = !!store.meta?.pinHash;
  const body = el("div");
  const pin = el("input", { class: "input pin-input", type: "password", inputmode: "numeric", maxlength: "6", placeholder: "••••" });
  const pin2 = el("input", { class: "input pin-input", type: "password", inputmode: "numeric", maxlength: "6", placeholder: "••••" });
  body.append(el("p", { class: "hint", text: has ? "새 PIN을 입력하거나, 비워 두고 ‘해제’를 누르면 PIN을 없앱니다." : "4~6자리 숫자를 정해 주세요. 설정 화면을 열 때 필요해요." }));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: has ? "새 PIN" : "PIN" }), pin]));
  body.append(el("label", { class: "fld" }, [el("span", { class: "lb", text: "한 번 더" }), pin2]));
  const foot = el("div", { class: "modal-foot" });
  if (has) foot.append(el("button", { class: "btn soft", text: "해제", onclick: async () => {
    await mergePath(store.code, "meta", { pinHash: null });
    sessionStorage.removeItem(`wb.unlocked.${store.code}`);
    m.close(); toast("PIN을 해제했어요", { icon: "🔓" });
  } }));
  foot.append(el("button", {
    class: "btn", text: "저장", onclick: async () => {
      const v = pin.value.trim();
      if (!/^\d{4,6}$/.test(v)) return toast("4~6자리 숫자로 정해 주세요", { icon: "🔢" });
      if (v !== pin2.value.trim()) return toast("두 번 입력한 PIN이 달라요", { icon: "🔁" });
      const h = await sha256(`${store.code}:${v}`);
      await mergePath(store.code, "meta", { pinHash: h, pinSetAt: Date.now() });
      unlock();
      m.close(); toast("마스터 PIN을 설정했어요", { icon: "🔒" });
    },
  }));
  const m = openModal({ title: "마스터 PIN", body, footer: foot });
  setTimeout(() => pin.focus(), 120);
}

async function exportData() {
  try {
    const data = await readPath(store.code);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `family-board-${store.code}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast("백업 파일을 저장했어요", { icon: "💾" });
  } catch (e) { toast("내보내지 못했어요", { icon: "⚠️" }); }
}

async function leaveDevice() {
  const ok = await confirmDialog({ title: "이 기기에서 연결 해제", message: "이 기기에서 가족 보드를 닫습니다. 보드 데이터는 그대로 남아 있어요. 다시 들어오려면 가족 코드가 필요해요.", okText: "해제", danger: true });
  if (!ok) return;
  localStorage.removeItem("wb.code");
  localStorage.removeItem(`wb.member.${store.code}`);
  location.href = location.pathname;
}
