"use strict";

const $ = (id) => document.getElementById(id);
let currentWord = null; // mot affiché sur la carte (mode libre ou session)

// ---------- Audio (synthèse vocale chinoise) ----------
function speak(text) {
  if (!("speechSynthesis" in window) || !text) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  u.rate = 0.9;
  const zhVoice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith("zh"));
  if (zhVoice) u.voice = zhVoice;
  window.speechSynthesis.speak(u);
}
// Précharge les voix (nécessaire sur certains navigateurs)
if ("speechSynthesis" in window) window.speechSynthesis.getVoices();

// ---------- Onglets ----------
const tabs = ["flashcards", "quiz", "list"];
tabs.forEach((t) => {
  $("tab-" + t).addEventListener("click", () => {
    tabs.forEach((x) => {
      $("tab-" + x).classList.toggle("active", x === t);
      $("view-" + x).classList.toggle("active", x === t);
    });
  });
});

// ---------- Sélecteurs de chapitre ----------
const chapters = [...new Set(WORDS.map((w) => w.c))].sort((a, b) => a - b);
function fillChapterSelect(sel) {
  sel.innerHTML = "";
  const optAll = document.createElement("option");
  optAll.value = "all";
  optAll.textContent = "Tous";
  sel.appendChild(optAll);
  chapters.forEach((c) => {
    const o = document.createElement("option");
    o.value = c;
    o.textContent = "Chapitre " + c;
    sel.appendChild(o);
  });
}
fillChapterSelect($("chapter-select"));
fillChapterSelect($("quiz-chapter-select"));

// ---------- Fiches ----------
let deck = [];
let cardIdx = 0;

function wordsFor(chapter) {
  return chapter === "all" ? WORDS.slice() : WORDS.filter((w) => w.c === Number(chapter));
}

function buildDeck() {
  deck = wordsFor($("chapter-select").value);
  cardIdx = 0;
  renderCard();
}

function renderCard() {
  if (!deck.length) return;
  const w = deck[cardIdx];
  currentWord = w;
  $("card").classList.remove("flipped");
  $("card-hanzi").textContent = w.h;
  $("card-hanzi-back").textContent = w.h;
  $("card-pinyin").textContent = w.p;
  $("card-translation").textContent = w.f;
  $("card-counter").textContent = (cardIdx + 1) + " / " + deck.length;
}

$("card-speak").addEventListener("click", (e) => {
  e.stopPropagation();
  speak(currentWord && currentWord.h);
});
$("card-speak-back").addEventListener("click", (e) => {
  e.stopPropagation();
  speak(currentWord && currentWord.h);
});

$("card").addEventListener("click", () => $("card").classList.toggle("flipped"));
$("next-card").addEventListener("click", () => {
  if (deck.length) { cardIdx = (cardIdx + 1) % deck.length; renderCard(); }
});
$("prev-card").addEventListener("click", () => {
  if (deck.length) { cardIdx = (cardIdx - 1 + deck.length) % deck.length; renderCard(); }
});
$("shuffle-btn").addEventListener("click", () => {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  cardIdx = 0;
  renderCard();
});
$("chapter-select").addEventListener("change", () => {
  if (session) quitSession();
  buildDeck();
});
buildDeck();

// ---------- Session d'apprentissage (batch de 50, cartes ratées à revoir) ----------
const SESSION_SIZE = 50;
let session = null; // { queue, known, review, round, total, seen }

function showCard(word) {
  currentWord = word;
  const c = $("card");
  c.classList.remove("flipped");
  $("card-hanzi").textContent = word.h;
  $("card-hanzi-back").textContent = word.h;
  $("card-pinyin").textContent = word.p;
  $("card-translation").textContent = word.f;
}

function updateSessionStats() {
  const s = session;
  $("session-stats").textContent =
    "🎯 Manche " + s.round + " — Reste : " + s.queue.length +
    " | ✓ Acquises : " + s.known.length +
    " | ✗ À revoir : " + s.review.length +
    " (sur " + s.total + " cartes)";
}

function startSession() {
  const pool = shuffle(wordsFor($("chapter-select").value));
  if (!pool.length) return;
  session = {
    queue: pool.slice(0, SESSION_SIZE),
    known: [],
    review: [],
    round: 1,
    total: Math.min(pool.length, SESSION_SIZE),
    seen: 0
  };
  $("session-bar").classList.remove("hidden");
  $("session-result").classList.add("hidden");
  document.querySelectorAll(".free-only").forEach((el) => el.classList.add("hidden"));
  $("rate-buttons").classList.remove("hidden");
  updateSessionStats();
  showCard(session.queue[0]);
}

function rateCard(known) {
  const s = session;
  if (!s || !s.queue.length) return;
  const w = s.queue.shift();
  if (known) s.known.push(w); else s.review.push(w);
  s.seen++;
  if (s.queue.length) {
    updateSessionStats();
    showCard(s.queue[0]);
  } else {
    endRound();
  }
}

function endRound() {
  const s = session;
  updateSessionStats();
  if (s.review.length) {
    // Nouvelle manche avec uniquement les cartes ratées (mélangées)
    s.queue = shuffle(s.review);
    s.review = [];
    s.round++;
    updateSessionStats();
    showCard(s.queue[0]);
  } else {
    // Session terminée : toutes les cartes acquises
    $("rate-buttons").classList.add("hidden");
    $("card").classList.add("hidden");
    const res = $("session-result");
    res.classList.remove("hidden");
    res.innerHTML = "<h3>🎉 Bravo, session terminée !</h3>" +
      "<p>Les " + s.total + " cartes ont toutes été acquises en " + s.round + " manche(s).<br>" +
      "Nombre total de réponses : " + s.seen + ".</p>";
    const btn = document.createElement("button");
    btn.textContent = "Nouvelle session";
    btn.addEventListener("click", () => { quitSession(); startSession(); });
    res.appendChild(btn);
  }
}

function quitSession() {
  session = null;
  $("session-bar").classList.add("hidden");
  $("session-result").classList.add("hidden");
  $("rate-buttons").classList.add("hidden");
  $("card").classList.remove("hidden");
  document.querySelectorAll(".free-only").forEach((el) => el.classList.remove("hidden"));
  renderCard();
}

$("session-btn").addEventListener("click", startSession);
$("session-quit").addEventListener("click", quitSession);
$("rate-known").addEventListener("click", () => rateCard(true));
$("rate-wrong").addEventListener("click", () => rateCard(false));

// Raccourcis clavier pendant la session : ← à revoir, → acquise
document.addEventListener("keydown", (e) => {
  if (!session) return;
  if (e.key === "ArrowLeft") rateCard(false);
  else if (e.key === "ArrowRight") rateCard(true);
});

// ---------- Quiz ----------
const QUIZ_LEN = 50;
let quizQuestions = [];
let quizIdx = 0;
let quizScore = 0;
let quizErrors = [];

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startQuiz(customPool) {
  const source = customPool || shuffle(wordsFor($("quiz-chapter-select").value));
  if (source.length < 1) return;
  if (!customPool && source.length < 4) return;
  quizQuestions = shuffle(source).slice(0, Math.min(QUIZ_LEN, source.length));
  quizIdx = 0;
  quizScore = 0;
  quizErrors = [];
  $("quiz-result").classList.add("hidden");
  $("quiz-result").innerHTML = "";
  $("quiz-next").classList.add("hidden");
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const w = quizQuestions[quizIdx];
  $("quiz-progress").textContent = "Question " + (quizIdx + 1) + " / " + quizQuestions.length +
    " — Score : " + quizScore;
  $("quiz-question").textContent = w.h;
  $("quiz-speak").onclick = () => speak(w.h);
  $("quiz-feedback").textContent = "";
  const pool = shuffle(WORDS.filter((x) => x.h !== w.h));
  const choices = shuffle([w, ...pool.slice(0, 3)]);
  const box = $("quiz-choices");
  box.innerHTML = "";
  choices.forEach((c) => {
    const btn = document.createElement("button");
    btn.className = "choice";
    btn.textContent = c.f;
    btn.addEventListener("click", () => answer(btn, c, w));
    box.appendChild(btn);
  });
}

function answer(btn, chosen, correct) {
  const buttons = document.querySelectorAll(".choice");
  buttons.forEach((b) => (b.disabled = true));
  if (chosen.h === correct.h) {
    btn.classList.add("correct");
    quizScore++;
    $("quiz-feedback").textContent = "✓ 正确 ! " + correct.h + " (" + correct.p + ") = " + correct.f;
  } else {
    btn.classList.add("wrong");
    if (!quizErrors.some((w) => w.h === correct.h)) quizErrors.push(correct);
    buttons.forEach((b) => {
      if (b.textContent === correct.f) b.classList.add("correct");
    });
    $("quiz-feedback").textContent = "✗ 正确答案 : " + correct.h + " (" + correct.p + ") = " + correct.f;
  }
  $("quiz-progress").textContent = "Question " + (quizIdx + 1) + " / " + quizQuestions.length +
    " — Score : " + quizScore;
  $("quiz-next").classList.remove("hidden");
}

$("quiz-next").addEventListener("click", () => {
  quizIdx++;
  if (quizIdx < quizQuestions.length) {
    $("quiz-next").classList.add("hidden");
    renderQuizQuestion();
  } else {
    $("quiz-next").classList.add("hidden");
    $("quiz-choices").innerHTML = "";
    $("quiz-question").textContent = "";
    $("quiz-feedback").textContent = "";
    showQuizResult();
  }
});

function showQuizResult() {
  const res = $("quiz-result");
  res.classList.remove("hidden");
  const pct = Math.round((quizScore / quizQuestions.length) * 100);
  res.innerHTML = "";
  const scoreLine = document.createElement("p");
  scoreLine.textContent = "Score final : " + quizScore + " / " + quizQuestions.length +
    " (" + pct + "%)";
  res.appendChild(scoreLine);
  const actions = document.createElement("div");
  actions.className = "quiz-actions";
  const againBtn = document.createElement("button");
  againBtn.className = "quiz-action-btn";
  againBtn.textContent = "Refaire un quiz";
  againBtn.addEventListener("click", () => startQuiz());
  actions.appendChild(againBtn);
  if (quizErrors.length > 0) {
    const errBtn = document.createElement("button");
    errBtn.className = "quiz-action-btn";
    errBtn.textContent = "Rejouer mes erreurs (" + quizErrors.length + ")";
    const pool = quizErrors.slice();
    errBtn.addEventListener("click", () => startQuiz(pool));
    actions.appendChild(errBtn);
  }
  res.appendChild(actions);
}
$("quiz-chapter-select").addEventListener("change", startQuiz);
startQuiz();

// ---------- Liste de mots ----------
function renderList() {
  const q = $("search-input").value.trim().toLowerCase();
  const rows = WORDS.filter((w) =>
    !q || w.h.includes(q) || w.p.toLowerCase().includes(q) || w.f.toLowerCase().includes(q)
  );
  const tbody = $("word-tbody");
  tbody.innerHTML = "";
  rows.forEach((w) => {
    const tr = document.createElement("tr");
    const tdS = document.createElement("td");
    const btnS = document.createElement("button");
    btnS.className = "speak-cell";
    btnS.textContent = "🔊";
    btnS.title = "Écouter";
    btnS.addEventListener("click", () => speak(w.h));
    tdS.appendChild(btnS);
    const tdH = document.createElement("td");
    tdH.textContent = w.h;
    const tdP = document.createElement("td");
    tdP.textContent = w.p;
    const tdF = document.createElement("td");
    tdF.textContent = w.f;
    const tdC = document.createElement("td");
    tdC.textContent = w.c;
    tr.append(tdS, tdH, tdP, tdF, tdC);
    tbody.appendChild(tr);
  });
}
$("search-input").addEventListener("input", renderList);
renderList();
