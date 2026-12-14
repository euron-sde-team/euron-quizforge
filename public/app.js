"use strict";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || `HTTP ${res.status}`);
  return data;
}

// ---- toast ----
function toast(message, kind = "success") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = message;
  $("#toast-root").appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.3s ease";
    setTimeout(() => el.remove(), 300);
  }, 2600);
}

function showView(name) {
  for (const v of ["create", "review", "take", "404"]) {
    $(`#view-${v}`).hidden = v !== name;
  }
  document.querySelectorAll("nav [data-view]").forEach((a) => {
    a.classList.toggle("active", a.dataset.view === name);
  });
}

function skeletons(container, n = 3) {
  container.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const s = document.createElement("div");
    s.className = "skeleton";
    container.appendChild(s);
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- create ----
// question count is auto-detected: no field, just a live hint of how many
// questions the current text supports (one per usable sentence).
const countHint = $("#count-hint");
function updateCountHint() {
  const text = $("#q-text").value;
  const sentences = text.split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 20 && s.split(/\s+/).length >= 5);
  countHint.textContent = sentences.length === 0
    ? "Auto-detected: paste text with at least 5-word sentences."
    : `Auto-detected: ${sentences.length} question${sentences.length === 1 ? "" : "s"} from this text.`;
}
$("#q-text").addEventListener("input", updateCountHint);
updateCountHint();

$("#create-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = $("#create-error");
  errEl.hidden = true;
  const btn = $('button[type="submit"]');
  btn.classList.add("is-loading");
  btn.disabled = true;
  try {
    const data = await api("POST", "/api/quizzes", {
      title: $("#q-title").value,
      text: $("#q-text").value,
    });
    toast(`Draft created — ${data.quiz.questionCount} questions`);
    $("#create-form").reset();
    updateCountHint();
    await loadReview();
    openReview(data.quiz.id);
    showView("review");
    location.hash = `#/review/${data.quiz.id}`;
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  } finally {
    btn.classList.remove("is-loading");
    btn.disabled = false;
  }
});

// ---- review ----
let reviewQuiz = null;

async function loadReview() {
  const list = $("#quiz-list");
  skeletons(list);
  let data;
  try {
    data = await api("GET", "/api/quizzes");
  } catch (err) {
    list.innerHTML = "";
    toast(err.message, "error");
    return;
  }
  list.innerHTML = "";
  if (data.quizzes.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <p class="display-emoji">📝</p>
        <p><b>No quizzes yet.</b></p>
        <p class="mt-2">Paste any text and QuizForge will draft a quiz for you.</p>
        <a href="#/create" class="button is-primary mt-4">Create your first quiz</a>
      </div>`;
    return;
  }
  for (const q of data.quizzes) {
    const card = document.createElement("div");
    card.className = "quiz-card";
    card.innerHTML = `
      <div>
        <div class="quiz-name"></div>
        <div class="quiz-meta"></div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <span class="tag status-${q.status}">${q.status}</span>
        ${q.status === "published" ? '<button class="button is-small is-primary">Take quiz</button>' : '<span class="button is-small is-light" style="cursor:default">Review</span>'}
      </div>`;
    card.querySelector(".quiz-name").textContent = q.title;
    card.querySelector(".quiz-meta").textContent = `${q.questionCount} question${q.questionCount === 1 ? "" : "s"} · created ${q.createdAt.slice(0, 10)}`;
    if (q.status === "published") {
      card.querySelector("button").addEventListener("click", (ev) => {
        ev.stopPropagation();
        location.hash = `#/take/${q.id}`;
      });
    }
    card.addEventListener("click", () => { location.hash = `#/review/${q.id}`; });
    list.appendChild(card);
  }
}

async function openReview(id) {
  let quiz;
  try {
    quiz = await api("GET", `/api/quizzes/${id}`);
  } catch (err) {
    toast(err.message, "error");
    showView("404");
    return;
  }
  reviewQuiz = quiz;
  $("#review-panel").hidden = false;
  $("#review-title").textContent = quiz.title;
  const status = $("#review-status");
  status.textContent = quiz.status;
  status.className = `tag status-${quiz.status}`;
  const wrap = $("#review-questions");
  wrap.innerHTML = "";
  quiz.questions.forEach((q, i) => {
    const block = document.createElement("div");
    block.className = "q-block";
    const stem = document.createElement("div");
    stem.className = "stem";
    stem.innerHTML = `<span class="q-num">${i + 1}</span>${escapeHtml(q.stem)}`;
    block.appendChild(stem);
    q.options.forEach((opt, oi) => {
      const label = document.createElement("label");
      label.className = "opt";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `review-q-${i}`;
      radio.checked = oi === q.answerIndex;
      label.appendChild(radio);
      label.appendChild(document.createTextNode(` ${opt}`));
      radio.addEventListener("change", () => {
        reviewQuiz.questions[i].answerIndex = oi;
      });
      block.appendChild(label);
    });
    const note = document.createElement("div");
    note.className = "review-note";
    note.textContent = `Source: ${q.sourceSentence}`;
    block.appendChild(note);
    wrap.appendChild(block);
  });
  $("#btn-publish").textContent = quiz.status === "published" ? "Keep published" : "Publish";
}

$("#btn-publish").addEventListener("click", async () => {
  if (!reviewQuiz) return;
  try {
    await api("PUT", `/api/quizzes/${reviewQuiz.id}`, {
      title: reviewQuiz.title,
      questions: reviewQuiz.questions,
      status: "published",
    });
    reviewQuiz.status = "published";
    await loadReview();
    openReview(reviewQuiz.id);
    toast("Quiz published — students can take it now");
  } catch (err) {
    toast(err.message, "error");
  }
});

$("#btn-unpublish").addEventListener("click", async () => {
  if (!reviewQuiz) return;
  try {
    await api("PUT", `/api/quizzes/${reviewQuiz.id}`, { status: "draft" });
    reviewQuiz.status = "draft";
    await loadReview();
    openReview(reviewQuiz.id);
    toast("Moved back to draft", "success");
  } catch (err) {
    toast(err.message, "error");
  }
});

// ---- take ----
async function openTake(id) {
  const quiz = await api("GET", `/api/quizzes/${id}`).catch(() => null);
  if (!quiz) { showView("404"); return; }
  if (quiz.status !== "published") { location.hash = `#/review/${id}`; return; }
  showView("take");
  $("#take-title").textContent = quiz.title;
  $("#take-result").hidden = true;
  const form = $("#take-form");
  form.innerHTML = "";
  form.hidden = false;
  quiz.questions.forEach((q, i) => {
    const block = document.createElement("div");
    block.className = "q-block";
    const stem = document.createElement("div");
    stem.className = "stem";
    stem.innerHTML = `<span class="q-num">${i + 1}</span>${escapeHtml(q.stem)}`;
    block.appendChild(stem);
    q.options.forEach((opt, oi) => {
      const label = document.createElement("label");
      label.className = "opt";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `take-q-${i}`;
      radio.value = oi;
      label.appendChild(radio);
      label.appendChild(document.createTextNode(` ${opt}`));
      block.appendChild(label);
    });
    form.appendChild(block);
  });
  const unansweredHint = document.createElement("p");
  unansweredHint.className = "help is-warning";
  unansweredHint.hidden = true;
  unansweredHint.textContent = "Some questions are still unanswered.";
  form.appendChild(unansweredHint);
  const btnRow = document.createElement("div");
  btnRow.className = "field is-grouped is-grouped-right mt-4";
  btnRow.innerHTML = `<div class="control"><button class="button is-primary is-medium">Submit answers</button></div>`;
  form.appendChild(btnRow);
  btnRow.querySelector("button").addEventListener("click", async (e) => {
    e.preventDefault();
    const answers = quiz.questions.map((_, i) => {
      const sel = form.querySelector(`input[name="take-q-${i}"]:checked`);
      return sel ? Number(sel.value) : -1;
    });
    if (answers.some((a) => a < 0)) {
      unansweredHint.hidden = false;
      const firstMissing = answers.findIndex((a) => a < 0);
      form.querySelector(`input[name="take-q-${firstMissing}"]`).focus();
      return;
    }
    let attempt;
    try {
      attempt = await api("POST", `/api/quizzes/${quiz.id}/submit`, { answers });
    } catch (err) {
      toast(err.message, "error");
      return;
    }
    const r = $("#take-result");
    r.hidden = false;
    const pct = Math.round((attempt.score / attempt.total) * 100);
    r.innerHTML = `
      <div class="result-headline">
        <span class="result-score ${attempt.score < attempt.total ? "bad" : ""}">${attempt.score} / ${attempt.total}</span>
        <span class="result-label">${pct}% · ${attempt.score === attempt.total ? "perfect score 🎉" : "see the answer key below"}</span>
      </div>
      <div id="result-lines"></div>`;
    const lines = r.querySelector("#result-lines");
    attempt.results.forEach((res, i) => {
      const line = document.createElement("div");
      line.className = "result-line";
      line.innerHTML = `<span class="mark ${res.correct ? "ok" : "no"}">${res.correct ? "✓" : "✗"}</span>${escapeHtml(res.question)}`;
      if (!res.correct) {
        const fix = document.createElement("span");
        fix.className = "fix";
        fix.textContent = `Correct answer: ${quiz.questions[i].options[res.correctIndex]}`;
        line.appendChild(fix);
      }
      lines.appendChild(line);
    });
    r.scrollIntoView({ behavior: "smooth" });
    form.hidden = true;
  });
}

/* ---- theme ---- */
const themeRoot = document.documentElement;
function applyTheme(theme) {
  themeRoot.dataset.theme = theme;
  const icon = document.querySelector("#theme-toggle .theme-icon");
  if (icon) icon.textContent = theme === "dark" ? "☀️" : "🌙";
}
function storedTheme() {
  try { return localStorage.getItem("qf-theme"); } catch { return null; }
}
function systemTheme() {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function toggleTheme(e) {
  if (e) e.preventDefault();
  const next = themeRoot.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("qf-theme", next); } catch {}
  applyTheme(next);
}
applyTheme(storedTheme() || systemTheme());
const themeBtn = document.querySelector("#theme-toggle");
if (themeBtn) themeBtn.addEventListener("click", toggleTheme);

// ---- nav ----
$$("nav [data-view]").forEach((a) => {
  a.addEventListener("click", () => {
    if (a.dataset.view === "review") $("#review-panel").hidden = true;
  });
});

// mobile burger
const burger = document.querySelector(".navbar-burger");
if (burger) {
  burger.addEventListener("click", () => {
    burger.classList.toggle("is-active");
    $("#main-nav").classList.toggle("is-active");
  });
}

// ---- hash routing: #create, #review, #review/<id>, #take/<id> ----
async function routeFromHash() {
  const hash = location.hash.replace(/^#\/?/, "");
  const [view, id] = hash.split("/");
  if (view === "review") {
    showView("review");
    $("#review-panel").hidden = true;
    await loadReview();
    if (id) await openReview(id);
  } else if (view === "take" && id) {
    await openTake(id);
  } else if (view) {
    showView("404");
  } else {
    showView("create");
  }
}

window.addEventListener("hashchange", routeFromHash);
routeFromHash();