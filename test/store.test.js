"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createStore } = require("../src/store.js");

function tmpStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qf-"));
  return createStore(path.join(dir, "data.json"));
}

test("createQuiz: assigns id and status draft", () => {
  const store = tmpStore();
  const quiz = store.createQuiz({ title: "Biology 101", questions: [{ stem: "q?", options: ["a","b","c","d"], answerIndex: 0 }] });
  assert.ok(quiz.id);
  assert.strictEqual(quiz.status, "draft");
  assert.strictEqual(quiz.title, "Biology 101");
});

test("getQuiz: returns quiz or null", () => {
  const store = tmpStore();
  const quiz = store.createQuiz({ title: "T", questions: [] });
  assert.strictEqual(store.getQuiz(quiz.id).title, "T");
  assert.strictEqual(store.getQuiz("nope"), null);
});

test("updateQuiz: teacher review can edit questions", () => {
  const store = tmpStore();
  const quiz = store.createQuiz({ title: "T", questions: [] });
  const updated = store.updateQuiz(quiz.id, {
    title: "Reviewed",
    questions: [{ stem: "edited?", options: ["a","b","c","d"], answerIndex: 1 }],
    status: "published",
  });
  assert.strictEqual(updated.title, "Reviewed");
  assert.strictEqual(updated.status, "published");
  assert.strictEqual(updated.questions.length, 1);
});

test("updateQuiz: rejects unknown id", () => {
  const store = tmpStore();
  assert.strictEqual(store.updateQuiz("nope", { title: "x" }), null);
});

test("submitAttempt: scores correctly, hides answers", () => {
  const store = tmpStore();
  const quiz = store.createQuiz({
    title: "T",
    status: "published",
    questions: [
      { stem: "q1?", options: ["a","b","c","d"], answerIndex: 0 },
      { stem: "q2?", options: ["a","b","c","d"], answerIndex: 2 },
    ],
  });
  const attempt = store.submitAttempt(quiz.id, { answers: [0, 0] }); // q1 right, q2 wrong
  assert.strictEqual(attempt.score, 1);
  assert.strictEqual(attempt.total, 2);
  assert.strictEqual(attempt.results[0].correct, true);
  assert.strictEqual(attempt.results[1].correct, false);
  assert.strictEqual(attempt.results[1].correctIndex, 2);
});

test("submitAttempt: null for unpublished or unknown quiz", () => {
  const store = tmpStore();
  const draft = store.createQuiz({ title: "T", questions: [{ stem: "q?", options: ["a","b","c","d"], answerIndex: 0 }] });
  assert.strictEqual(store.submitAttempt(draft.id, { answers: [0] }), null);
  store.updateQuiz(draft.id, { status: "published" });
  assert.ok(store.submitAttempt(draft.id, { answers: [0] }));
  assert.strictEqual(store.submitAttempt("nope", { answers: [] }), null);
});

test("listQuizzes: returns all, newest first, without full question bodies", () => {
  const store = tmpStore();
  store.createQuiz({ title: "A", questions: [] });
  store.createQuiz({ title: "B", questions: [] });
  const list = store.listQuizzes();
  assert.strictEqual(list.length, 2);
  assert.strictEqual(list[0].title, "B");
  assert.ok(!("questions" in list[0]));
});

test("data persists across store instances", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qf-"));
  const file = path.join(dir, "data.json");
  const s1 = createStore(file);
  const quiz = s1.createQuiz({ title: "Persist", questions: [] });
  const s2 = createStore(file);
  assert.strictEqual(s2.getQuiz(quiz.id).title, "Persist");
  fs.rmSync(dir, { recursive: true, force: true });
});