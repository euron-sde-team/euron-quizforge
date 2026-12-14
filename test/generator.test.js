"use strict";

const test = require("node:test");
const assert = require("node:assert");

const { generateQuiz, extractSentences } = require("../src/generator.js");

const SAMPLE = `
Photosynthesis is the process by which green plants convert sunlight into energy.
Chlorophyll is the pigment that captures light in plant cells.
Water travels from roots to leaves through tiny tubes called xylem.
The heart pumps blood through the body. Cells need oxygen to survive.
Glucose is a simple sugar produced by plants during photosynthesis.
`.trim();

test("extractSentences: splits text into sentences", () => {
  const sents = extractSentences(SAMPLE);
  assert.ok(sents.length >= 4);
  assert.ok(sents[0].startsWith("Photosynthesis is"));
});

test("extractSentences: handles very short input", () => {
  assert.deepStrictEqual(extractSentences(""), []);
  assert.deepStrictEqual(extractSentences("   "), []);
});

test("generateQuiz: returns questions with stem, options, answer index", () => {
  const quiz = generateQuiz(SAMPLE, { count: 3 });
  assert.strictEqual(quiz.questions.length, 3);
  for (const q of quiz.questions) {
    assert.ok(q.stem.length > 5);
    assert.strictEqual(q.options.length, 4);
    assert.ok(q.answerIndex >= 0 && q.answerIndex < 4);
    assert.strictEqual(new Set(q.options).size, 4, "options must be unique");
  }
});

test("generateQuiz: clamps count to available sentences", () => {
  const quiz = generateQuiz("One short sentence that is long enough to count here.", { count: 10 });
  assert.strictEqual(quiz.questions.length, 1);
});

test("generateQuiz: empty input gives zero questions", () => {
  const quiz = generateQuiz("", { count: 5 });
  assert.strictEqual(quiz.questions.length, 0);
});

test("generateQuiz: answer is deterministic per quiz seed", () => {
  const a = generateQuiz(SAMPLE, { count: 3, seed: 42 });
  const b = generateQuiz(SAMPLE, { count: 3, seed: 42 });
  assert.deepStrictEqual(a.questions, b.questions);
});

test("generateQuiz: different seeds shuffle differently", () => {
  const a = generateQuiz(SAMPLE, { count: 3, seed: 1 });
  const b = generateQuiz(SAMPLE, { count: 3, seed: 999 });
  const differs = a.questions.some((q, i) => q.options !== b.questions[i]?.options || q.stem !== b.questions[i]?.stem);
  assert.ok(differs);
});

test("generateQuiz: fill-in-blank style - correct word removed from stem", () => {
  const quiz = generateQuiz(SAMPLE, { count: 3, seed: 7 });
  for (const q of quiz.questions) {
    // the answer word should not appear verbatim in the stem
    const answer = q.options[q.answerIndex];
    assert.ok(!q.stem.toLowerCase().includes(answer.toLowerCase()),
      `stem "${q.stem}" must not contain answer "${answer}"`);
  }
});