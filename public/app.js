"use strict";

const $ = (sel) => document.querySelector(sel);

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

function showView(name) {
  for (const v of ["create", "review", "take"]) {
    $(`#view-${v}`).hidden = v !== name;
  }
  document.querySelectorAll("nav a").forEach((a) => {
    a.classList.toggle("active", a.dataset.view === name);
  });
}

// ---- create ----
$("#create-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = $("#create-error");
  errEl.hidden = true;
  try {
    const data = await api("POST", "/api/quizzes", {
      title: $("#q-title").value,
      text: $("#q-text").value,
      count: Number($("#q-count").value) || 5,
    });
    await loadReview();
    openReview(data.quiz.id);
    showView("review");
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  }
});

// ---- review ----
let reviewQuiz = null;

async function loadReview() {
  const data = await api("GET", "/api/quizzes");
  const list = $("#quiz-list");
  list.innerHTML = "";
  if (data.quizzes.length === 0) {
    list.innerHTML = '<p class="sub">No quizzes yet — create one first.</p>';
    return;
  }
  for (const q of data.quizzes) {
    const card = document.createElement("div");
    card.className = "quiz-card";
    card.innerHTML = `
      <div>
        <strong></strong>
        <div class="review-note"></div>
      </div>`;
    card.querySelector("strong").textContent = q.title;
    card.querySelector(".review-note").textContent = `${q.questionCount} question(s) · ${q.createdAt.slice(0, 10)}`;
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = q.status;
    if (q.status === "published") badge.classList.add("published");
    const right = document.createElement("div");
    right.style.display = "flex";
    right.style.gap = "8px";
    right.style.alignItems = "center";
    right.appendChild(badge);
    if (q.status === "published") {
      const takeBtn = document.createElement("button");
      takeBtn.textContent = "Take quiz";
      takeBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openTake(q.id);
      });
      right.appendChild(takeBtn);
    }
    card.appendChild(right);
    card.addEventListener("click", () => openReview(q.id));
    list.appendChild(card);
  }
}

async function openReview(id) {
  reviewQuiz = await api("GET", `/api/quizzes/${id}`);
  $("#review-panel").hidden = false;
  $("#review-title").textContent = `${reviewQuiz.title} (${reviewQuiz.status})`;
  const wrap = $("#review-questions");
  wrap.innerHTML = "";
  reviewQuiz.questions.forEach((q, i) => {
    const block = document.createElement("div");
    block.className = "q-block";
    const stem = document.createElement("div");
    stem.className = "stem";
    stem.textContent = `${i + 1}. ${q.stem}`;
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
  $("#btn-publish").textContent = reviewQuiz.status === "published" ? "Keep published" : "Publish";
}

$("#btn-publish").addEventListener("click", async () => {
  if (!reviewQuiz) return;
  await api("PUT", `/api/quizzes/${reviewQuiz.id}`, {
    title: reviewQuiz.title,
    questions: reviewQuiz.questions,
    status: "published",
  });
  await loadReview();
});

$("#btn-unpublish").addEventListener("click", async () => {
  if (!reviewQuiz) return;
  await api("PUT", `/api/quizzes/${reviewQuiz.id}`, { status: "draft" });
  await loadReview();
});

// ---- take (published quizzes from the list open in take mode) ----
async function openTake(id) {
  const quiz = await api("GET", `/api/quizzes/${id}`);
  if (quiz.status !== "published") return openReview(id);
  $("#view-take").hidden = false;
  $("#view-review").hidden = true;
  $("#view-create").hidden = true;
  $("#take-title").textContent = quiz.title;
  $("#take-result").hidden = true;
  const form = $("#take-form");
  form.innerHTML = "";
  quiz.questions.forEach((q, i) => {
    const block = document.createElement("div");
    block.className = "q-block";
    const stem = document.createElement("div");
    stem.className = "stem";
    stem.textContent = `${i + 1}. ${q.stem}`;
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
  const btn = document.createElement("button");
  btn.className = "primary";
  btn.textContent = "Submit answers";
  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    const answers = quiz.questions.map((_, i) => {
      const sel = form.querySelector(`input[name="take-q-${i}"]:checked`);
      return sel ? Number(sel.value) : -1;
    });
    const attempt = await api("POST", `/api/quizzes/${quiz.id}/submit`, { answers });
    const r = $("#take-result");
    r.hidden = false;
    r.innerHTML = `<div class="result-good ${attempt.score < attempt.total ? "result-bad" : ""}">
      Score: ${attempt.score} / ${attempt.total}</div>`;
    attempt.results.forEach((res, i) => {
      const line = document.createElement("div");
      line.textContent = `${i + 1}. ${res.correct ? "✓" : "✗"} ${res.question}`;
      if (!res.correct) {
        line.textContent += ` — correct answer: ${quiz.questions[i].options[res.correctIndex]}`;
      }
      r.appendChild(line);
    });
    form.hidden = true;
  });
  form.appendChild(btn);
}

// ---- nav ----
document.querySelectorAll("nav a").forEach((a) => {
  a.addEventListener("click", async (e) => {
    e.preventDefault();
    location.hash = `#/${a.dataset.view}`;
    showView(a.dataset.view);
    if (a.dataset.view === "review") {
      $("#review-panel").hidden = true;
      await loadReview();
    }
  });
});

// quiz cards in review open take-mode for published quizzes via button;
// clicking card opens review.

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
  } else {
    showView("create");
  }
}

window.addEventListener("hashchange", routeFromHash);
routeFromHash();