// 아이들 학습 놀이 — 8종 · 난이도(쉬움 / 보통 / 어려움) 선택 (인터넷 없이 동작)
import { $, el, esc, toast, shuffle, beep, vibrate, todayStr } from "../util.js";
import { mergePath } from "../db.js";
import { store } from "../store.js";
import {
  GAME_KEYS, CAPITALS, FLAGS, KOREA_REGIONS, ENGLISH_WORDS, ENGLISH_SPLIT,
  HISTORY_QUIZ, CHOSUNG_WORDS,
} from "../games-data.js";

/* ── 난이도 ── */
const LEVELS = [
  { key: "easy", icon: "🌱", label: "쉬움", sec: 18 },
  { key: "normal", icon: "🌿", label: "보통", sec: 12 },
  { key: "hard", icon: "🔥", label: "어려움", sec: 8 },
];
const LS_DIFF = "wb.gameDiff";
let level = 1; // 기본 = 보통
try {
  const i = LEVELS.findIndex((l) => l.key === localStorage.getItem(LS_DIFF));
  if (i >= 0) level = i;
} catch (e) { /* 저장소를 못 쓰면 보통으로 */ }
const cur = () => LEVELS[level];
const Q_COUNT = 10;

/* ── 게임별 난이도 설정 ── */
const MATCH_CFG = [
  { pairs: 6, cols: 4, rows: 3, target: 25, label: "4×3 · 12장" },
  { pairs: 8, cols: 4, rows: 4, target: 32, label: "4×4 · 16장" },
  { pairs: 12, cols: 6, rows: 4, target: 55, label: "6×4 · 24장" },
];
const STROOP_CFG = [
  { count: 10, sec: 5 },
  { count: 12, sec: 3.5 },
  { count: 15, sec: 2.5 },
];
const SPEED_CFG = [
  { n: 16, cols: 4, rows: 4, target: 18 },
  { n: 25, cols: 5, rows: 5, target: 30 },
  { n: 36, cols: 6, rows: 6, target: 45 },
];

const GAMES = {
  math: {
    icon: "🔢", title: "구구단·사칙연산",
    meta: () => [`10문제 · ${cur().sec}초`, ["2~5단 기초 셈", "두 자리 셈·2~9단", "곱셈·나눗셈 심화"][level]],
  },
  geo: {
    icon: "🌍", title: "지리·국기 퀴즈",
    meta: () => [`10문제 · ${cur().sec}초`, ["유명한 나라·우리 지역", "수도·국기·지역", "덜 알려진 나라까지"][level]],
  },
  eng: {
    icon: "🔤", title: "영어 단어",
    meta: () => [`10문제 · ${cur().sec}초`, ["기초 생활 단어", "생활 영단어", "긴 단어·문장 표현"][level]],
  },
  hist: {
    icon: "🇰🇷", title: "한국사·상식·속담",
    meta: () => [`10문제 · ${cur().sec}초`, ["쉬운 상식·속담", "한국사·속담", "연도·인물 심화"][level]],
  },
  cho: {
    icon: "🧩", title: "초성 퀴즈",
    meta: () => [`10문제 · ${cur().sec}초`, ["힌트 있는 초성", "초성 + 힌트", "초성만 보고"][level]],
  },
  match: {
    icon: "🃏", title: "같은 그림 짝맞추기",
    meta: () => [MATCH_CFG[level].label, `짝 ${MATCH_CFG[level].pairs}쌍`],
  },
  stroop: {
    icon: "🎨", title: "색깔·글자 순발력",
    meta: () => [`${STROOP_CFG[level].count}문제 · ${STROOP_CFG[level].sec}초`, "글자 색깔 고르기"],
  },
  speed: {
    icon: "⚡", title: "숫자 순서 누르기",
    meta: () => [`1 → ${SPEED_CFG[level].n}`, `${SPEED_CFG[level].cols}×${SPEED_CFG[level].rows} 판`],
  },
};

/* 점수: 0~120점 (어려움일수록 최고점이 높음) */
const scoreOf = (ratio, lv = level) => Math.round(Math.min(1, Math.max(0, ratio)) * 100 * (1 + 0.1 * lv));

let root = null;
let playing = null; // {game, questions, idx, correct, timerId, advanceId, deadline, answered, ...}
let resultShown = false;

export function mount(container) {
  root = container;
  renderLanding();
}

export function unmount() { stopTimer(); playing = null; resultShown = false; }

function stopTimer() {
  if (!playing) return;
  if (playing.timerId) { clearInterval(playing.timerId); playing.timerId = null; }
  if (playing.advanceId) { clearTimeout(playing.advanceId); playing.advanceId = null; }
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
        <p class="hint" style="margin:0 0 10px">초2·초3 눈높이의 여덟 가지 놀이. 난이도를 고르면 모든 놀이에 바로 적용돼요.</p>
        <div class="diff-seg" id="g-diff" role="group" aria-label="난이도">
          ${LEVELS.map((l, i) => `<button class="diff-btn lv-${l.key}${i === level ? " on" : ""}" data-lv="${i}" type="button"><span class="di">${l.icon}</span>${l.label}</button>`).join("")}
        </div>
      </div>
      <div class="game-grid" id="g-grid"></div>
      <div class="card" style="margin-top:12px">
        <div class="card-h"><h3>🏆 우리 가족 랭킹</h3><span class="spacer"></span><span class="tiny muted">여덟 놀이 최고점 합계</span></div>
        <div id="g-rank"></div>
      </div>
    </section>`;

  $("#g-diff", root).addEventListener("click", (e) => {
    const b = e.target.closest(".diff-btn");
    if (!b) return;
    const i = Number(b.dataset.lv);
    if (i === level) return;
    level = i;
    try { localStorage.setItem(LS_DIFF, cur().key); } catch (err) { /* noop */ }
    root.querySelectorAll(".diff-btn").forEach((x) => x.classList.toggle("on", Number(x.dataset.lv) === level));
    renderCards();
    vibrate(10);
  });
  renderCards();
  buildRank($("#g-rank", root));
}

function renderCards() {
  const grid = $("#g-grid", root);
  if (!grid) return;
  const myScores = store.scores?.[store.meId] || {};
  grid.innerHTML = "";
  for (const key of GAME_KEYS) {
    const g = GAMES[key];
    const s = myScores?.[key] || {};
    const [m1, m2] = g.meta();
    const today = s.lastDate === todayStr() ? (s.todayPlays || 1) : 0;
    grid.append(el("div", { class: "game-card" }, [
      el("div", { class: "gc-top" }, [
        el("span", { class: "gc-ic", text: g.icon }),
        el("h3", { text: g.title }),
      ]),
      el("div", { class: "gc-meta" }, [
        el("span", { class: "m1", text: m1 }),
        el("span", { class: "m2", text: m2 }),
      ]),
      el("div", { class: "gc-stats", html: `최고 <b>${s.best || 0}</b>점 · 오늘 <b>${today}</b>번` }),
      el("button", { class: "btn gc-start", text: "시작", onclick: () => startGame(key) }),
    ]));
  }
}

/* 가족 랭킹 — 8종 배지는 둘째 줄에 모아 좁은 화면에서도 넘치지 않게 */
function buildRank(box) {
  if (!box) return;
  box.innerHTML = "";
  const rows = store.memberList().map((m) => ({ ...m, total: store.totalBest(m.id) }))
    .sort((a, b) => b.total - a.total || String(a.name).localeCompare(String(b.name), "ko"));
  if (!rows.length) { box.append(el("div", { class: "empty", text: "구성원이 없어요." })); return; }
  rows.forEach((r, i) => {
    const s = store.scores?.[r.id] || {};
    const badges = GAME_KEYS
      .map((k) => ({ k, best: s?.[k]?.best || 0 }))
      .filter((x) => x.best > 0)
      .map((x) => `<span class="gb"><span class="gb-ic">${GAMES[x.k].icon}</span><b>${x.best}</b></span>`)
      .join("");
    box.append(el("div", { class: "rank-row2" }, [
      el("div", { class: "rr-top" }, [
        el("span", { class: "pos", text: i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : String(i + 1) }),
        el("span", { class: "rr-name", text: `${r.emoji || ""} ${r.name}` }),
        el("span", { class: "sc", text: r.total + "점" }),
      ]),
      el("div", { class: "rr-badges", html: badges || `<span class="tiny muted">아직 놀이 기록이 없어요</span>` }),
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
const lvPool = (rows) => rows.filter((r) => (r[2] || 1) <= level + 1);
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

function makeMathQuestion() {
  const kinds = level === 0 ? ["gugudan", "add", "sub"]
    : level === 1 ? ["gugudan", "add", "sub", "mul"]
      : ["gugudan", "mul", "div", "add"];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  let q, ans;
  if (kind === "gugudan") {
    const a = level === 0 ? rand(2, 5) : level === 1 ? rand(2, 9) : rand(6, 9);
    const b = rand(2, 9);
    q = `${a} × ${b} = ?`; ans = a * b;
  } else if (kind === "add") {
    if (level === 0) { const a = rand(2, 9), b = rand(2, 9); q = `${a} + ${b} = ?`; ans = a + b; }
    else if (level === 1) { const a = rand(10, 89), b = rand(10, 89); q = `${a} + ${b} = ?`; ans = a + b; }
    else { const a = rand(120, 899), b = rand(120, 899); q = `${a} + ${b} = ?`; ans = a + b; }
  } else if (kind === "sub") {
    let a, b;
    if (level === 0) { a = rand(5, 18); b = rand(1, a - 1); } else { a = rand(30, 99); b = rand(5, a - 5); }
    q = `${a} − ${b} = ?`; ans = a - b;
  } else if (kind === "mul") {
    const a = rand(11, 49), b = rand(2, 9);
    q = `${a} × ${b} = ?`; ans = a * b;
  } else {
    const b = rand(2, 9), c = rand(2, 9);
    q = `${b * c} ÷ ${b} = ?`; ans = c;
  }
  const opts = new Set([ans]);
  const deltas = ans > 100 ? [-20, -10, -5, -2, -1, 1, 2, 5, 10, 20] : [-10, -5, -3, -2, -1, 1, 2, 3, 5, 10];
  while (opts.size < 4) {
    const cand = ans + deltas[Math.floor(Math.random() * deltas.length)];
    if (cand > 0) opts.add(cand);
  }
  return { prompt: q, sub: "정답을 고르세요", answer: String(ans), options: shuffle([...opts].map(String)) };
}

function makeGeoQuestion() {
  const caps = lvPool(CAPITALS), flags = lvPool(FLAGS), regions = lvPool(KOREA_REGIONS);
  const kinds = [];
  if (caps.length >= 4) kinds.push("capital");
  if (flags.length >= 4) kinds.push("flag");
  if (regions.length >= 4) kinds.push("region");
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  if (kind === "flag") {
    const [flag, country] = flags[Math.floor(Math.random() * flags.length)];
    return { prompt: flag, sub: "이 국기는 어느 나라일까요?", answer: country, options: shuffle([country, ...pickDistractors(flags.map((f) => f[1]), country)]) };
  }
  if (kind === "region") {
    const [desc, region] = regions[Math.floor(Math.random() * regions.length)];
    return { prompt: desc, sub: "어느 지역일까요?", answer: region, options: shuffle([region, ...pickDistractors(regions.map((r) => r[1]), region)]) };
  }
  const [country, capital] = caps[Math.floor(Math.random() * caps.length)];
  return { prompt: country, sub: "수도는 어디일까요?", answer: capital, options: shuffle([capital, ...pickDistractors(caps.map((c) => c[1]), capital)]) };
}

function makeEngQuestion() {
  const pool = ENGLISH_WORDS.slice(0, ENGLISH_SPLIT[level]);
  const [en, ko] = pool[Math.floor(Math.random() * pool.length)];
  return { prompt: en, sub: "뜻은 무엇일까요?", answer: ko, options: shuffle([ko, ...pickDistractors(pool.map((w) => w[1]), ko)]) };
}

function makeHistQuestion() {
  const pool = HISTORY_QUIZ.filter((x) => x.lv <= level + 1);
  const item = pool[Math.floor(Math.random() * pool.length)];
  return { prompt: item.q, sub: "정답을 고르세요", answer: item.a, options: shuffle([item.a, ...item.w]), long: item.q.length > 16 };
}

const CHO_LIST = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
function chosungOf(word) {
  return [...String(word)].map((ch) => {
    const code = ch.charCodeAt(0);
    if (code < 0xac00 || code > 0xd7a3) return ch;
    return CHO_LIST[Math.floor((code - 0xac00) / 588)];
  }).join("");
}

function makeChoQuestion() {
  const pool = CHOSUNG_WORDS.filter((x) => x.lv <= level + 1);
  const item = pool[Math.floor(Math.random() * pool.length)];
  const sameCat = pool.filter((x) => x.cat === item.cat && x.w !== item.w).map((x) => x.w);
  const allWords = pool.map((x) => x.w);
  const distractorPool = sameCat.length >= 3 ? sameCat : allWords;
  const sub = level === 2 ? `${item.cat}` : `${item.cat} · ${item.tip}`;
  return { prompt: chosungOf(item.w), sub, answer: item.w, options: shuffle([item.w, ...pickDistractors(distractorPool, item.w)]), cho: true };
}

function buildQuestions(game) {
  const seen = new Set();
  const list = [];
  const make = game === "math" ? makeMathQuestion
    : game === "geo" ? makeGeoQuestion
      : game === "eng" ? makeEngQuestion
        : game === "hist" ? makeHistQuestion : makeChoQuestion;
  let guard = 0;
  while (list.length < Q_COUNT && guard++ < 600) {
    const q = make();
    const key = q.prompt + "|" + q.answer;
    if (seen.has(key)) continue;
    if (q.options.length < 4) continue;
    seen.add(key);
    list.push(q);
  }
  return list;
}

/* ── 게임 시작 ── */
function startGame(game) {
  resultShown = false;
  stopTimer();
  if (game === "match") return startMatch();
  if (game === "stroop") return startStroop();
  if (game === "speed") return startSpeed();
  playing = { game, kind: "quiz", questions: buildQuestions(game), idx: 0, correct: 0, timerId: null, advanceId: null, answered: false };
  renderQuestion();
}

/* ── 퀴즈 (math / geo / eng / hist / cho) ── */
function quizTopHTML() {
  return `
    <div class="quiz-top">
      <button class="icon-btn" id="q-quit" aria-label="그만두기">←</button>
      <div class="quiz-bar"><i id="q-bar" style="width:100%"></i></div>
      <span class="tiny muted" id="q-count">${playing.idx + 1}/${playing.questions.length}</span>
    </div>`;
}

function renderQuestion() {
  const g = GAMES[playing.game];
  const q = playing.questions[playing.idx];
  const promptStyle = q.cho ? "letter-spacing:.16em" : q.long ? "font-size:1.16rem;line-height:1.45" : "";
  root.innerHTML = `
    <section>
      ${quizTopHTML()}
      <div class="card">
        <div class="quiz-q">
          <div class="prompt${q.cho ? " cho" : ""}" id="q-prompt" style="${promptStyle}">${esc(q.prompt)}</div>
          <div class="sub" id="q-sub">${esc(q.sub)}</div>
        </div>
        <div class="quiz-opts" id="q-opts"></div>
      </div>
      <div class="row" style="justify-content:center;gap:8px">
        <span class="chip">${g.icon} ${g.title}</span>
        <span class="chip lv-chip lv-${cur().key}">${cur().icon} ${cur().label}</span>
        <span class="chip" id="q-score">맞힌 개수 ${playing.correct}</span>
      </div>
    </section>`;
  $("#q-quit", root).addEventListener("click", quitToLanding);

  const optsBox = $("#q-opts", root);
  q.options.forEach((opt) => {
    const b = el("button", { class: "quiz-opt", text: opt, onclick: () => answer(opt, b) });
    optsBox.append(b);
  });
  startTimer(cur().sec);
}

function startTimer(seconds) {
  const bar = $("#q-bar", root);
  const total = seconds * 1000;
  playing.deadline = Date.now() + total;
  playing.answered = false;
  if (playing.timerId) clearInterval(playing.timerId);
  playing.timerId = setInterval(() => {
    if (!playing) return;
    const left = playing.deadline - Date.now();
    if (bar) bar.style.width = Math.max(0, (left / total) * 100) + "%";
    if (left <= 0) {
      clearInterval(playing.timerId); playing.timerId = null;
      if (!playing.answered) timeout();
    }
  }, 100);
}

function revealAnswer() {
  const active = playing;
  const q = active.kind === "quiz" ? active.questions[active.idx] : active.q;
  if (!q) return;
  root.querySelectorAll(".quiz-opt").forEach((b) => {
    if (b.dataset.val === q.answer || b.textContent === q.answer) b.classList.add("ok");
    else b.classList.add("no");
  });
}

function timeout() {
  playing.answered = true;
  beep("soft");
  revealAnswer();
  playing.advanceId = setTimeout(nextStep, 900);
}

function answer(choice, btn) {
  if (!playing || playing.answered) return;
  playing.answered = true;
  clearInterval(playing.timerId); playing.timerId = null;
  const q = playing.questions[playing.idx];
  const ok = choice === q.answer;
  if (ok) { playing.correct++; beep("ding"); vibrate(15); btn.classList.add("ok"); }
  else {
    btn.classList.add("no");
    beep("soft");
    root.querySelectorAll(".quiz-opt").forEach((b) => { if (b.textContent === q.answer) b.classList.add("ok"); });
  }
  const sc = $("#q-score", root);
  if (sc) sc.textContent = `맞힌 개수 ${playing.correct}`;
  playing.advanceId = setTimeout(nextStep, ok ? 620 : 1000);
}

function nextStep() {
  if (!playing) return;
  playing.idx++;
  if (playing.idx >= playing.questions.length) {
    const { game, correct, questions } = playing;
    stopTimer();
    finishRun({ game, score: scoreOf(correct / questions.length), detail: `${questions.length}문제 중 ${correct}개 정답` });
  } else renderQuestion();
}

/* ── 🎨 스트룹 (색깔·글자 순발력) ── */
const STROOP_COLORS = [
  { name: "빨강", hex: "#e2463a" },
  { name: "파랑", hex: "#2f6bff" },
  { name: "초록", hex: "#12915a" },
  { name: "노랑", hex: "#e0a700" },
  { name: "보라", hex: "#8a4fd8" },
  { name: "주황", hex: "#f0761f" },
];

function startStroop() {
  const cfg = STROOP_CFG[level];
  playing = { game: "stroop", kind: "stroop", idx: 0, total: cfg.count, correct: 0, q: null, timerId: null, advanceId: null, answered: false };
  nextStroop();
}

function nextStroop() {
  if (!playing) return;
  const ink = Math.floor(Math.random() * STROOP_COLORS.length);
  let wordIdx;
  if (Math.random() < 0.2) wordIdx = ink;
  else { do { wordIdx = Math.floor(Math.random() * STROOP_COLORS.length); } while (wordIdx === ink); }
  const others = shuffle([0, 1, 2, 3, 4, 5].filter((i) => i !== ink)).slice(0, 3);
  playing.q = {
    word: STROOP_COLORS[wordIdx].name,
    answer: STROOP_COLORS[ink].name,
    inkHex: STROOP_COLORS[ink].hex,
    options: shuffle([ink, ...others]).map((i) => STROOP_COLORS[i]),
  };
  playing.answered = false;
  const cfg = STROOP_CFG[level];
  root.innerHTML = `
    <section>
      <div class="quiz-top">
        <button class="icon-btn" id="q-quit" aria-label="그만두기">←</button>
        <div class="quiz-bar"><i id="q-bar" style="width:100%"></i></div>
        <span class="tiny muted">${playing.idx + 1}/${playing.total}</span>
      </div>
      <div class="card">
        <div class="stroop-stage">
          <div class="stroop-word" style="color:${playing.q.inkHex}">${esc(playing.q.word)}</div>
          <div class="sub" style="font-size:1.02rem;font-weight:800;color:var(--ink)">글자 색깔을 고르세요!</div>
        </div>
        <div class="stroop-opts" id="s-opts"></div>
      </div>
      <div class="row" style="justify-content:center;gap:8px">
        <span class="chip">🎨 색깔·글자 순발력</span>
        <span class="chip lv-chip lv-${cur().key}">${cur().icon} ${cur().label}</span>
        <span class="chip" id="s-score">정답 ${playing.correct}</span>
      </div>
    </section>`;
  $("#q-quit", root).addEventListener("click", quitToLanding);
  const box = $("#s-opts", root);
  for (const c of playing.q.options) {
    const b = el("button", { class: "stroop-opt" }, [
      el("span", { class: "so-dot", style: { background: c.hex } }),
      el("span", { class: "so-name", text: c.name }),
    ]);
    b.dataset.val = c.name;
    b.addEventListener("click", () => answerStroop(c.name, b));
    box.append(b);
  }
  startStroopTimer(cfg.sec);
}

function startStroopTimer(seconds) {
  const bar = $("#q-bar", root);
  const total = seconds * 1000;
  playing.deadline = Date.now() + total;
  if (playing.timerId) clearInterval(playing.timerId);
  playing.timerId = setInterval(() => {
    if (!playing) return;
    const left = playing.deadline - Date.now();
    if (bar) bar.style.width = Math.max(0, (left / total) * 100) + "%";
    if (left <= 0) {
      clearInterval(playing.timerId); playing.timerId = null;
      if (!playing.answered) {
        playing.answered = true;
        beep("soft");
        root.querySelectorAll(".stroop-opt").forEach((b) => { if (b.dataset.val === playing.q.answer) b.classList.add("ok"); });
        playing.advanceId = setTimeout(stepStroop, 800);
      }
    }
  }, 100);
}

function answerStroop(name, btn) {
  if (!playing || playing.answered) return;
  playing.answered = true;
  clearInterval(playing.timerId); playing.timerId = null;
  const ok = name === playing.q.answer;
  if (ok) { playing.correct++; beep("ding"); vibrate(12); btn.classList.add("ok"); }
  else {
    btn.classList.add("no");
    beep("soft");
    root.querySelectorAll(".stroop-opt").forEach((b) => { if (b.dataset.val === playing.q.answer) b.classList.add("ok"); });
  }
  const sc = $("#s-score", root);
  if (sc) sc.textContent = `정답 ${playing.correct}`;
  playing.advanceId = setTimeout(stepStroop, ok ? 420 : 750);
}

function stepStroop() {
  if (!playing) return;
  playing.idx++;
  if (playing.idx >= playing.total) {
    const { correct, total } = playing;
    stopTimer();
    finishRun({ game: "stroop", score: scoreOf(correct / total), detail: `${total}문제 중 ${correct}개 정답` });
  } else nextStroop();
}

/* ── 🃏 같은 그림 짝맞추기 ── */
const MATCH_FACES = ["🐶", "🐱", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐷", "🐸", "🐵", "🍎", "🍓", "🍇", "🍉", "🍌", "🍒"];

function startMatch() {
  const cfg = MATCH_CFG[level];
  const faces = shuffle(MATCH_FACES).slice(0, cfg.pairs);
  const tiles = shuffle([...faces, ...faces]);
  playing = {
    game: "match", kind: "match", cfg, tiles, first: null, lock: false, matched: 0,
    mismatches: 0, flips: 0, startedAt: null, timerId: null, advanceId: null,
  };
  root.innerHTML = `
    <section>
      <div class="quiz-top">
        <button class="icon-btn" id="q-quit" aria-label="그만두기">←</button>
        <div class="quiz-bar"><i id="m-bar" style="width:0%"></i></div>
        <span class="tiny muted" id="m-time">0:00</span>
      </div>
      <div class="row" style="justify-content:center;gap:8px;margin-bottom:10px">
        <span class="chip">🃏 짝맞추기</span>
        <span class="chip lv-chip lv-${cur().key}">${cur().icon} ${cur().label}</span>
        <span class="chip" id="m-pairs">0/${cfg.pairs}쌍</span>
        <span class="chip" id="m-miss">실수 0</span>
      </div>
      <div class="match-grid" id="m-grid" style="grid-template-columns:repeat(${cfg.cols},1fr)"></div>
      <p class="hint" style="text-align:center;margin-top:10px">카드를 눌러 같은 그림을 찾아 보세요. 빨리 찾을수록 점수가 높아요.</p>
    </section>`;
  $("#q-quit", root).addEventListener("click", quitToLanding);
  const grid = $("#m-grid", root);
  tiles.forEach((face, i) => {
    const t = el("button", { class: "mtile", type: "button", "aria-label": "카드" }, [el("span", { class: "mt-face", text: face })]);
    t.dataset.i = String(i);
    t.addEventListener("click", () => flipTile(t, face));
    grid.append(t);
  });
}

function matchClock() {
  const el2 = $("#m-time", root);
  const bar = $("#m-bar", root);
  if (!playing || !playing.startedAt || !el2) return;
  const sec = (Date.now() - playing.startedAt) / 1000;
  el2.textContent = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  if (bar) bar.style.width = Math.min(100, (sec / (playing.cfg.target * 2)) * 100) + "%";
}

function flipTile(tile, face) {
  if (!playing || playing.lock) return;
  if (tile.classList.contains("up") || tile.classList.contains("matched")) return;
  if (!playing.startedAt) {
    playing.startedAt = Date.now();
    playing.timerId = setInterval(matchClock, 200);
  }
  tile.classList.add("up");
  beep("soft");
  if (!playing.first) { playing.first = { tile, face }; return; }
  if (playing.first.tile === tile) return;
  playing.flips++;
  if (playing.first.face === face) {
    playing.first.tile.classList.add("matched");
    tile.classList.add("matched");
    playing.first = null;
    playing.matched++;
    beep("ding");
    const p = $("#m-pairs", root); if (p) p.textContent = `${playing.matched}/${playing.cfg.pairs}쌍`;
    if (playing.matched >= playing.cfg.pairs) {
      const sec = Math.max(1, Math.round((Date.now() - playing.startedAt) / 1000));
      const { mismatches, cfg } = playing;
      stopTimer();
      const ratio = Math.min(1, cfg.target / sec) * ((cfg.pairs * 2) / (cfg.pairs * 2 + mismatches * 2));
      finishRun({
        game: "match",
        score: scoreOf(ratio),
        detail: `${sec}초 · 실수 ${mismatches}번`,
        extra: [{ label: "시간", value: `${sec}초` }, { label: "실수", value: `${mismatches}번` }],
      });
    }
  } else {
    playing.lock = true;
    playing.mismatches++;
    const m = $("#m-miss", root); if (m) m.textContent = `실수 ${playing.mismatches}`;
    const a = playing.first.tile, b = tile;
    playing.advanceId = setTimeout(() => {
      a.classList.remove("up"); b.classList.remove("up");
      if (playing) { playing.first = null; playing.lock = false; }
    }, 720);
  }
}

/* ── ⚡ 숫자 순서 누르기 ── */
function startSpeed() {
  const cfg = SPEED_CFG[level];
  const nums = shuffle(Array.from({ length: cfg.n }, (_, i) => i + 1));
  playing = { game: "speed", kind: "speed", cfg, next: 1, wrong: 0, startedAt: null, timerId: null, advanceId: null };
  root.innerHTML = `
    <section>
      <div class="quiz-top">
        <button class="icon-btn" id="q-quit" aria-label="그만두기">←</button>
        <div class="quiz-bar"><i id="v-bar" style="width:0%"></i></div>
        <span class="tiny muted" id="v-time">0:00</span>
      </div>
      <div class="speed-head">
        <div class="speed-next">다음 <b id="v-next">1</b></div>
        <div class="speed-miss">실수 <b id="v-miss">0</b>번</div>
      </div>
      <div class="speed-grid" id="v-grid" style="grid-template-columns:repeat(${cfg.cols},1fr)"></div>
      <div class="row" style="justify-content:center;gap:8px;margin-top:10px">
        <span class="chip">⚡ 숫자 순서</span>
        <span class="chip lv-chip lv-${cur().key}">${cur().icon} ${cur().label}</span>
        <span class="chip">1 → ${cfg.n}</span>
      </div>
    </section>`;
  $("#q-quit", root).addEventListener("click", quitToLanding);
  const grid = $("#v-grid", root);
  nums.forEach((n) => {
    const b = el("button", { class: "stile", type: "button", text: String(n) });
    b.dataset.n = String(n);
    b.addEventListener("click", () => tapNumber(b, n));
    grid.append(b);
  });
}

function tapNumber(btn, n) {
  if (!playing || playing.game !== "speed") return;
  if (!playing.startedAt) {
    playing.startedAt = Date.now();
    playing.timerId = setInterval(() => {
      const t = $("#v-time", root), bar = $("#v-bar", root);
      if (!playing || !playing.startedAt) return;
      const sec = (Date.now() - playing.startedAt) / 1000;
      if (t) t.textContent = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
      if (bar) bar.style.width = Math.min(100, (sec / (playing.cfg.target * 2)) * 100) + "%";
    }, 200);
  }
  if (n === playing.next) {
    btn.classList.add("done");
    btn.disabled = true;
    beep("soft");
    vibrate(8);
    playing.next++;
    const nx = $("#v-next", root); if (nx) nx.textContent = String(Math.min(playing.cfg.n, playing.next));
    if (playing.next > playing.cfg.n) {
      const sec = Math.max(1, Math.round((Date.now() - playing.startedAt) / 1000));
      const { wrong, cfg } = playing;
      stopTimer();
      const ratio = Math.min(1, cfg.target / sec) * (cfg.n / (cfg.n + wrong * 2));
      finishRun({
        game: "speed",
        score: scoreOf(ratio),
        detail: `${sec}초 · 실수 ${wrong}번`,
        extra: [{ label: "시간", value: `${sec}초` }, { label: "실수", value: `${wrong}번` }],
      });
    }
  } else if (!btn.classList.contains("done")) {
    playing.wrong++;
    beep("soft");
    btn.classList.add("shake");
    setTimeout(() => btn.classList.remove("shake"), 320);
    const ms = $("#v-miss", root); if (ms) ms.textContent = String(playing.wrong);
  }
}

/* ── 결과 ── */
function quitToLanding() {
  stopTimer();
  playing = null;
  renderLanding();
}

async function finishRun({ game, score, detail = "", extra = [] }) {
  stopTimer();
  playing = null;
  resultShown = true;
  const g = GAMES[game];
  const me = store.meId;
  const curRec = store.scores?.[me]?.[game] || {};
  const today = todayStr();
  const todayPlays = curRec.lastDate === today ? (curRec.todayPlays || 0) + 1 : 1;
  const prevBest = curRec.best || 0;
  const best = Math.max(prevBest, score);
  const isNew = score > prevBest;
  if (me) {
    const rec = {
      best, plays: (curRec.plays || 0) + 1, lastDate: today, todayPlays,
      lastScore: score, lastDiff: cur().key,
    };
    try {
      await mergePath(store.code, `scores/${me}/${game}`, rec);
      // 랭킹을 바로 맞게 보여 주려고 이 기기 상태에도 반영합니다 (다른 화면 갱신은 DB 구독이 합니다)
      store.scores = { ...(store.scores || {}) };
      store.scores[me] = { ...(store.scores[me] || {}) };
      store.scores[me][game] = { ...(store.scores[me][game] || {}), ...rec };
    } catch (e) { console.warn(e); }
  }
  beep(isNew ? "win" : "ding");
  const lines = score >= 100 ? "완벽에 가까워요! 정말 대단해요." : score >= 80 ? "아주 잘했어요!" : score >= 55 ? "좋아요, 한 번 더 해 볼까요?" : "괜찮아요. 다시 하면 늘어요!";
  root.innerHTML = `
    <section>
      <div class="card quiz-done">
        <div style="font-size:2.4rem">${isNew ? "🏆" : score >= 80 ? "🎉" : score >= 55 ? "👍" : "🌱"}</div>
        <h2 style="margin:8px 0">${g.icon} ${g.title}</h2>
        <div class="score">${score}<span style="font-size:1.1rem;color:var(--muted)">점</span></div>
        <p class="hint" style="margin:4px 0 0">${esc(detail)}</p>
        <p class="hint">${isNew ? "새 최고 기록이에요!" : lines}</p>
        <div class="row" style="justify-content:center;gap:8px;margin-top:6px;flex-wrap:wrap">
          <span class="chip">최고 ${best}점</span>
          <span class="chip">오늘 ${todayPlays}번째</span>
          <span class="chip lv-chip lv-${cur().key}">${cur().icon} ${cur().label}</span>
          ${extra.map((x) => `<span class="chip">${esc(x.label)} ${esc(x.value)}</span>`).join("")}
        </div>
        <div class="row" style="gap:8px;margin-top:18px">
          <button class="btn soft" id="q-home" style="flex:1">그만두기</button>
          <button class="btn" id="q-again" style="flex:1">한 번 더</button>
        </div>
      </div>
      <div class="card"><div class="card-h"><h3>🏆 우리 가족 랭킹</h3><span class="spacer"></span><span class="tiny muted">여덟 놀이 합계</span></div><div id="g-rank2"></div></div>
    </section>`;
  $("#q-home", root).addEventListener("click", renderLanding);
  $("#q-again", root).addEventListener("click", () => startGame(game));
  buildRank($("#g-rank2", root));
  if (isNew && score >= 100) toast("새 최고 기록! 정말 잘했어요", { icon: "🏆" });
}
