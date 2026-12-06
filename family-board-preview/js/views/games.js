// 아이들 학습 놀이 — 구구단·사칙연산 / 지리·국기 / 영어 단어 (인터넷 없이 동작)
import { $, el, esc, toast, shuffle, beep, vibrate, todayStr } from "../util.js";
import { mergePath } from "../db.js";
import { store } from "../store.js";
import { CAPITALS, FLAGS, KOREA_REGIONS, ENGLISH_WORDS } from "../games-data.js";

const GAMES = {
  math: { key: "math", icon: "🔢", title: "구구단·사칙연산", desc: "10문제 · 문제당 12초", color: "#ff7a59" },
  geo: { key: "geo", icon: "🌍", title: "지리·국기 퀴즈", desc: "수도·국기·우리 지역", color: "#1f9d92" },
  eng: { key: "eng", icon: "🔤", title: "영어 단어", desc: "생활 영단어 뜻 맞추기", color: "#6b7cff" },
};
const Q_COUNT = 10;
const Q_SECONDS = 12;

let root = null;
let playing = null; // {game, questions, idx, correct, timerId, deadline}
let resultShown = false;

export function mount(container) {
  root = container;
  renderLanding();
}

export function unmount() { stopTimer(); playing = null; resultShown = false; }

function stopTimer() {
  if (playing?.timerId) { clearInterval(playing.timerId); playing.timerId = null; }
  if (playing?.advanceId) { clearTimeout(playing.advanceId); playing.advanceId = null; }
}

export function update() {
  if (!root || !root.isConnected) return;
  if (!playing && !resultShown) renderLanding();
}

/* ── 랜딩 ── */
function renderLanding() {
  if (!root) return;
  resultShown = false;
  const me = store.meId;
  const myScores = store.scores?.[me] || {};
  root.innerHTML = `
    <section>
      <div class="card">
        <div class="card-h"><h3>🎲 오늘의 놀이</h3><span class="spacer"></span><span class="tiny muted">${me ? store.emojiOf(me) + " " + store.nameOf(me) : ""}</span></div>
        <p class="hint" style="margin:0">초2·초3 눈높이의 세 가지 놀이. 점수는 가족 보드에 쌓여서 랭킹으로 보여요.</p>
      </div>
      <div class="game-grid" id="g-grid"></div>
      <div class="card" style="margin-top:12px">
        <div class="card-h"><h3>🏆 우리 가족 랭킹</h3><span class="spacer"></span><span class="tiny muted">세 놀이 최고점 합계</span></div>
        <div id="g-rank"></div>
      </div>
    </section>`;
  const grid = $("#g-grid", root);
  for (const g of Object.values(GAMES)) {
    const s = myScores?.[g.key] || {};
    grid.append(el("div", { class: "game-card" }, [
      el("div", { class: "gc-ic", text: g.icon }),
      el("h3", { text: g.title }),
      el("div", { class: "gc-meta", text: g.desc }),
      el("div", { class: "gc-stats", html: `최고 <b>${s.best || 0}</b>점 · 오늘 <b>${s.lastDate === todayStr() ? s.todayPlays || 1 : 0}</b>번` }),
      el("button", { class: "btn wide", text: "시작하기", onclick: () => startGame(g.key) }),
    ]));
  }
  renderRanking();
}

function renderRanking() {
  const box = $("#g-rank", root);
  if (!box) return;
  box.innerHTML = "";
  const rows = store.memberList().map((m) => ({ ...m, total: store.totalBest(m.id) })).sort((a, b) => b.total - a.total);
  if (!rows.length) { box.append(el("div", { class: "empty", text: "구성원이 없어요." })); return; }
  rows.forEach((r, i) => {
    const s = store.scores?.[r.id] || {};
    box.append(el("div", { class: "rank-row" }, [
      el("span", { class: "pos", text: i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : String(i + 1) }),
      el("span", { text: `${r.emoji || ""} ${r.name}` }),
      el("span", { class: "tiny muted", text: `🔢${s.math?.best || 0} · 🌍${s.geo?.best || 0} · 🔤${s.eng?.best || 0}` }),
      el("span", { class: "sc", text: r.total + "점" }),
    ]));
  });
}

/* ── 문제 만들기 ── */
function pickDistractors(pool, answer, n = 3) {
  const set = new Set();
  const candidates = shuffle(pool.filter((x) => x !== answer));
  for (const c of candidates) { if (set.size >= n) break; set.add(c); }
  return [...set];
}

function makeMathQuestion() {
  const kinds = ["gugudan", "add", "sub", "mul"];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  let a, b, q, ans;
  if (kind === "gugudan") {
    a = 2 + Math.floor(Math.random() * 8); b = 1 + Math.floor(Math.random() * 9);
    q = `${a} × ${b} = ?`; ans = a * b;
  } else if (kind === "add") {
    a = 10 + Math.floor(Math.random() * 90); b = 10 + Math.floor(Math.random() * 90);
    q = `${a} + ${b} = ?`; ans = a + b;
  } else if (kind === "sub") {
    a = 30 + Math.floor(Math.random() * 70); b = 5 + Math.floor(Math.random() * (a - 5));
    q = `${a} − ${b} = ?`; ans = a - b;
  } else {
    a = 2 + Math.floor(Math.random() * 8); b = 2 + Math.floor(Math.random() * 9);
    q = `${a} × ${b} = ?`; ans = a * b;
  }
  const opts = new Set([ans]);
  while (opts.size < 4) {
    const delta = [-10, -5, -3, -2, -1, 1, 2, 3, 5, 10][Math.floor(Math.random() * 10)];
    const cand = ans + delta;
    if (cand > 0) opts.add(cand);
  }
  return { prompt: q, sub: "정답을 고르세요", answer: String(ans), options: shuffle([...opts].map(String)) };
}

function makeGeoQuestion() {
  const kind = Math.floor(Math.random() * 3);
  if (kind === 0) {
    const [country, capital] = CAPITALS[Math.floor(Math.random() * CAPITALS.length)];
    const opts = shuffle([capital, ...pickDistractors(CAPITALS.map((c) => c[1]), capital)]);
    return { prompt: country, sub: "수도는 어디일까요?", answer: capital, options: opts };
  }
  if (kind === 1) {
    const [flag, country] = FLAGS[Math.floor(Math.random() * FLAGS.length)];
    const opts = shuffle([country, ...pickDistractors(FLAGS.map((f) => f[1]), country)]);
    return { prompt: flag, sub: "이 국기는 어느 나라일까요?", answer: country, options: opts };
  }
  const [desc, region] = KOREA_REGIONS[Math.floor(Math.random() * KOREA_REGIONS.length)];
  const pool = KOREA_REGIONS.map((r) => r[1]);
  const opts = shuffle([region, ...pickDistractors(pool, region)]);
  return { prompt: desc, sub: "어느 지역일까요?", answer: region, options: opts };
}

function makeEngQuestion() {
  const [en, ko] = ENGLISH_WORDS[Math.floor(Math.random() * ENGLISH_WORDS.length)];
  const opts = shuffle([ko, ...pickDistractors(ENGLISH_WORDS.map((w) => w[1]), ko)]);
  return { prompt: en, sub: "뜻은 무엇일까요?", answer: ko, options: opts };
}

function buildQuestions(game) {
  const seen = new Set();
  const list = [];
  let guard = 0;
  while (list.length < Q_COUNT && guard++ < 400) {
    const q = game === "math" ? makeMathQuestion() : game === "geo" ? makeGeoQuestion() : makeEngQuestion();
    const key = q.prompt + q.answer;
    if (seen.has(key)) continue;
    if (q.options.length < 4) continue;
    seen.add(key);
    list.push(q);
  }
  return list;
}

/* ── 게임 진행 ── */
function startGame(game) {
  resultShown = false;
  playing = { game, questions: buildQuestions(game), idx: 0, correct: 0, timerId: null, advanceId: null, answered: false };
  renderQuestion();
}

function renderQuestion() {
  const g = GAMES[playing.game];
  const q = playing.questions[playing.idx];
  root.innerHTML = `
    <section>
      <div class="quiz-top">
        <button class="icon-btn" id="q-quit" aria-label="그만두기">←</button>
        <div class="quiz-bar"><i id="q-bar" style="width:100%"></i></div>
        <span class="tiny muted" id="q-count">${playing.idx + 1}/${playing.questions.length}</span>
      </div>
      <div class="card">
        <div class="quiz-q">
          <div class="prompt" id="q-prompt">${esc(q.prompt)}</div>
          <div class="sub" id="q-sub">${esc(q.sub)}</div>
        </div>
        <div class="quiz-opts" id="q-opts"></div>
      </div>
      <div class="row" style="justify-content:center;gap:8px">
        <span class="chip">${g.icon} ${g.title}</span>
        <span class="chip" id="q-score">맞힌 개수 ${playing.correct}</span>
      </div>
    </section>`;
  $("#q-quit", root).addEventListener("click", () => { stopTimer(); playing = null; renderLanding(); });

  const optsBox = $("#q-opts", root);
  q.options.forEach((opt) => {
    const b = el("button", { class: "quiz-opt", text: opt, onclick: () => answer(opt, b) });
    optsBox.append(b);
  });
  startTimer();
}

function startTimer() {
  const bar = $("#q-bar", root);
  const total = Q_SECONDS * 1000;
  playing.deadline = Date.now() + total;
  playing.answered = false;
  stopTimer();
  playing.timerId = setInterval(() => {
    const left = playing.deadline - Date.now();
    if (bar) bar.style.width = Math.max(0, (left / total) * 100) + "%";
    if (left <= 0) {
      clearInterval(playing.timerId);
      playing.timerId = null;
      if (!playing.answered) timeout();
    }
  }, 100);
}

function timeout() {
  playing.answered = true;
  const q = playing.questions[playing.idx];
  beep("soft");
  for (const b of root.querySelectorAll(".quiz-opt")) {
    if (b.textContent === q.answer) b.classList.add("ok");
    else b.classList.add("no");
  }
  playing.advanceId = setTimeout(next, 900);
}

function answer(choice, btn) {
  if (playing.answered) return;
  playing.answered = true;
  clearInterval(playing.timerId); playing.timerId = null;
  const q = playing.questions[playing.idx];
  const ok = choice === q.answer;
  if (ok) { playing.correct++; beep("ding"); vibrate(15); btn.classList.add("ok"); }
  else {
    btn.classList.add("no");
    beep("soft");
    for (const b of root.querySelectorAll(".quiz-opt")) if (b.textContent === q.answer) b.classList.add("ok");
  }
  const sc = $("#q-score", root);
  if (sc) sc.textContent = `맞힌 개수 ${playing.correct}`;
  playing.advanceId = setTimeout(next, ok ? 620 : 1000);
}

function next() {
  if (!playing) return;
  playing.idx++;
  if (playing.idx >= playing.questions.length) finish();
  else renderQuestion();
}

async function finish() {
  const { game, correct } = playing;
  stopTimer();
  playing = null;
  resultShown = true;
  const g = GAMES[game];
  const total = Q_COUNT;
  const me = store.meId;
  const cur = store.scores?.[me]?.[game] || {};
  const today = todayStr();
  const todayPlays = cur.lastDate === today ? (cur.todayPlays || 0) + 1 : 1;
  const best = Math.max(cur.best || 0, correct);
  if (me) {
    try {
      await mergePath(store.code, `scores/${me}/${game}`, { best, plays: (cur.plays || 0) + 1, lastDate: today, todayPlays });
    } catch (e) { console.warn(e); }
  }
  beep(correct >= 7 ? "win" : "ding");
  root.innerHTML = `
    <section>
      <div class="card quiz-done">
        <div style="font-size:2.4rem">${correct === total ? "🏆" : correct >= 7 ? "🎉" : correct >= 4 ? "👍" : "🌱"}</div>
        <h2 style="margin:8px 0">${g.icon} ${g.title}</h2>
        <div class="score">${correct}<span style="font-size:1.1rem;color:var(--muted)"> / ${total}</span></div>
        <p class="hint">${correct === total ? "완벽해요! 가족 최고 기록이에요." : correct >= 7 ? "아주 잘했어요!" : correct >= 4 ? "좋아요, 한 번 더 해 볼까요?" : "괜찮아요. 다시 하면 늘어요!"}</p>
        <div class="row" style="justify-content:center;gap:8px;margin-top:6px">
          <span class="chip">최고 ${best}점</span>
          <span class="chip">오늘 ${todayPlays}번째</span>
        </div>
        <div class="row" style="gap:8px;margin-top:18px">
          <button class="btn soft" id="q-home" style="flex:1">그만두기</button>
          <button class="btn" id="q-again" style="flex:1">한 번 더</button>
        </div>
      </div>
      <div class="card"><div class="card-h"><h3>🏆 우리 가족 랭킹</h3></div><div id="g-rank2"></div></div>
    </section>`;
  $("#q-home", root).addEventListener("click", renderLanding);
  $("#q-again", root).addEventListener("click", () => startGame(game));
  const box = $("#g-rank2", root);
  const rows = store.memberList().map((m) => ({ ...m, total: store.totalBest(m.id) })).sort((a, b) => b.total - a.total);
  rows.forEach((r, i) => {
    box.append(el("div", { class: "rank-row" }, [
      el("span", { class: "pos", text: i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : String(i + 1) }),
      el("span", { text: `${r.emoji || ""} ${r.name}` }),
      el("span", { class: "sc", text: r.total + "점" }),
    ]));
  });
  if (correct >= 9) toast("대단해요! 거의 다 맞혔어요", { icon: "🏆" });
}
