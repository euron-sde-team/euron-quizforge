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

test("generateQuiz: auto-detects question count when none is given", () => {
  // one question per usable sentence, no count passed
  const text = [
    "Photosynthesis converts sunlight into chemical energy inside leaves.",
    "Chlorophyll captures light inside the plant cell structures.",
    "Xylem carries water upward from the roots to the canopy.",
    "Phloem distributes sugars produced by the leaf tissues.",
    "Stomata regulate gas exchange between the plant and air.",
    "Transpiration pulls water through the narrow vessel walls.",
  ].join(" ");
  const quiz = generateQuiz(text);
  assert.strictEqual(quiz.questions.length, 6, "one question per usable sentence, auto-detected");
});

// distinct, >=4-char topic words: sentences with a repeated "answer" get
// deduped, so the fixture must not repeat one.
const TOPIC_WORDS = ["photosynthesis","chloroplast","transpiration","germination","respiration",
  "fermentation","nitrogenase","germplasm","cytokinin","callustissue","stomatal","xerophyte",
  "pollination","meristem","turgidity","osmolarity","phototropism","thigmotropism",
  "senescence","abscission","glycolysis","krebscycle","chemotaxis","bioluminescence",
  "sporulation","conjugation","transformant","plasmolysis","cambial","epidermis"];

test("generateQuiz: auto mode has no cap", () => {
  // each sentence uses a distinct topic word so no question is deduped away
  const many = TOPIC_WORDS.map((n, i) =>
    `Topic ${i} in the course covers the process known as ${n}.`).join(" ");
  const quiz = generateQuiz(many);
  // every sentence yields one question, well beyond the old cap of 20
  assert.ok(quiz.questions.length > 20, `expected more than 20 questions, got ${quiz.questions.length}`);
  assert.strictEqual(quiz.questions.length, extractSentences(many).length);
});

test("generateQuiz: auto mode is deterministic per seed", () => {
  const a = generateQuiz(SAMPLE, { seed: 42 });
  const b = generateQuiz(SAMPLE, { seed: 42 });
  assert.deepStrictEqual(a.questions, b.questions);
});

test("generateQuiz: an answer is never one of its own distractors", () => {
  // the sentence keywords double as the distractor pool; without the fix a
  // later sentence's keyword can land in an earlier question's options and
  // the dedupe then silently drops that sentence.
  const many = TOPIC_WORDS.map((n, i) =>
    `Topic ${i} in the course covers the process known as ${n}.`).join(" ");
  for (const seed of [1, 2, 7, 42, 999]) {
    const quiz = generateQuiz(many, { seed });
    assert.strictEqual(quiz.questions.length, TOPIC_WORDS.length,
      `seed ${seed}: every sentence should yield one question`);
    for (const q of quiz.questions) {
      const answer = q.options[q.answerIndex];
      for (let i = 0; i < q.options.length; i++) {
        if (i !== q.answerIndex) {
          assert.notStrictEqual(q.options[i].toLowerCase(), answer.toLowerCase(),
            `seed ${seed}: distractor must not equal the answer`);
        }
      }
    }
  }
});

test("generateQuiz: empty input in auto mode gives zero questions", () => {
  const quiz = generateQuiz("   ");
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