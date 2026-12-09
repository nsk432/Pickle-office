// 가족톡 — 앱 안에서 바로 주고받는 실시간 메시지
import { $, el, esc, toast, hhmm, todayStr, dateLabel, speak, stopSpeak, canSpeak } from "../util.js";
import { pushPath, writePath } from "../db.js";
import { store, QUICK_MESSAGES, BOARD_ID } from "../store.js";

let root = null;
let inputEl = null;
let listEl = null;
let mounted = false;

export function mount(container) {
  root = container;
  container.innerHTML = `
    <section class="chat-wrap">
      <div class="chat-list" id="c-list"></div>
      <div class="tts-row">
        <button class="chip" id="c-tts">🔇 읽어 주기</button>
        <span class="tiny muted">새 메시지를 소리 내어 읽어요</span>
      </div>
      <div class="quick-row" id="c-quick"></div>
      <div class="chat-input-bar">
        <textarea id="c-input" rows="1" placeholder="${store.isBoard() ? "거실 보드 이름으로 보내요…" : "가족에게 한마디…"}" enterkeyhint="send"></textarea>
        <button class="send-btn" id="c-send" aria-label="보내기">➤</button>
      </div>
    </section>`;
  inputEl = $("#c-input", root);
  listEl = $("#c-list", root);
  mounted = true;

  // 전송·빠른 버튼을 눌러도 입력창 포커스(키보드)가 유지되게 — 누르는 순간 포커스가 빠져 화면이 들떴다 돌아오지 않아요
  let keepFocus = false;
  const holdFocus = (e) => {
    keepFocus = document.activeElement === inputEl;
    if (keepFocus) e.preventDefault(); // 포커스를 빼앗기지 않음 (클릭은 그대로 동작)
  };
  const sendFromButton = () => {
    send(inputEl.value);
    if (keepFocus) inputEl.focus({ preventScroll: true });
  };

  const quick = $("#c-quick", root);
  for (const q of QUICK_MESSAGES) {
    const b = el("button", { text: q, onclick: () => { send(q); if (keepFocus) inputEl.focus({ preventScroll: true }); } });
    b.addEventListener("pointerdown", holdFocus);
    b.addEventListener("mousedown", holdFocus);
    quick.append(b);
  }
  const sendBtn = $("#c-send", root);
  sendBtn.addEventListener("pointerdown", holdFocus);
  sendBtn.addEventListener("mousedown", holdFocus);
  sendBtn.addEventListener("click", sendFromButton);
  $("#c-tts", root).addEventListener("click", () => toggleTts());
  paintTts();
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(inputEl.value); }
  });
  inputEl.addEventListener("input", () => {
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(90, inputEl.scrollHeight) + "px";
    // 글이 길어져 입력창이 커지면 메시지 목록도 같이 올려 방금 쓴 글자가 가려지지 않게
    if (listEl) listEl.scrollTop = listEl.scrollHeight;
  });
  update();
}

export function unmount() { mounted = false; stopSpeak(); }

function ttsOn() { try { return localStorage.getItem(`wb.tts.${store.code}`) === "1"; } catch (e) { return false; } }
function paintTts() {
  const b = $("#c-tts", root);
  if (!b) return;
  const on = ttsOn();
  b.classList.toggle("on", on);
  b.textContent = on ? "🔊 읽어 주기 켜짐" : "🔇 읽어 주기";
}
function toggleTts() {
  if (!canSpeak()) return toast("이 브라우저는 읽어 주기를 지원하지 않아요", { icon: "🔇" });
  const next = !ttsOn();
  try { localStorage.setItem(`wb.tts.${store.code}`, next ? "1" : "0"); } catch (e) { /* noop */ }
  paintTts();
  if (next) speak("좋아요, 새 메시지를 소리 내어 읽어 줄게요.");
  else stopSpeak();
}

export function update() {
  if (!root || !root.isConnected || !mounted) return;
  const box = listEl;
  if (!box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  box.innerHTML = "";
  const msgs = [...(store.messages || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0));
  if (!msgs.length) {
    box.append(el("div", { class: "empty", html: "<span class='big'>💬</span>첫 인사를 남겨 보세요.<br/>‘도착했어요!’ 같은 빠른 버튼도 있어요." }));
  }
  let lastDay = "";
  for (const m of msgs) {
    const day = todayStr(new Date(m.ts || Date.now()));
    if (day !== lastDay) {
      lastDay = day;
      const d = new Date(m.ts || Date.now());
      const label = day === todayStr() ? "오늘" : dateLabel(d);
      box.append(el("div", { class: "chat-day", text: label }));
    }
    // 거실 보드는 여러 사람이 같이 쓰는 기기라 내 메시지도 이름으로 보여 줍니다
    const me = m.memberId === store.meId && store.meId !== BOARD_ID;
    box.append(el("div", { class: "msg" + (me ? " me" : "") }, [
      el("div", { class: "av", text: store.emojiOf(m.memberId) }),
      el("div", {}, [
        el("div", { class: "nm", text: me ? "나" : store.nameOf(m.memberId) }),
        el("div", { class: "bub" }, [
          el("div", { class: "txt", text: m.text || "" }),
          el("div", { class: "tm" }, [
            el("span", { text: hhmm(m.ts || Date.now()) }),
            canSpeak() ? el("button", {
              class: "msg-say", text: "🔊", "aria-label": "소리 내어 읽기",
              onclick: (e) => { e.stopPropagation(); speak(`${store.nameOf(m.memberId)}: ${m.text || ""}`); },
            }) : null,
          ].filter(Boolean)),
        ]),
      ]),
    ]));
  }
  markRead();
  if (nearBottom) box.scrollTop = box.scrollHeight;
  else box.scrollTop = box.scrollHeight;
}

function markRead() {
  const key = `wb.lastRead.${store.code}.${store.meId}`;
  localStorage.setItem(key, String(Date.now()));
  store.unread = 0;
  window.dispatchEvent(new CustomEvent("wb:read"));
}

async function send(text) {
  const t = String(text || "").trim();
  if (!t) return;
  if (!store.meId) return toast("이 기기에서 누구로 사용할지 먼저 골라 주세요", { icon: "👪" });
  inputEl.value = "";
  inputEl.style.height = "auto";
  try {
    await pushPath(store.code, "messages", { memberId: store.meId, text: t.slice(0, 500), ts: Date.now() });
    setTimeout(() => { const box = listEl; if (box) box.scrollTop = box.scrollHeight; }, 50);
  } catch (e) {
    toast("메시지를 보내지 못했어요", { icon: "⚠️", sub: e?.message || "" });
  }
}

// 새 메시지 알림용 (app.js에서 호출)
export function isActive() { return mounted && root?.isConnected; }
