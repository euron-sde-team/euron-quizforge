"use strict";

/**
 * Split text into sentences (testable unit).
 * @param {string} text
 * @returns {string[]}
 */
function extractSentences(text) {
  if (!text || !text.trim()) return [];
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 20 && s.split(/\s+/).length >= 5);
}

/**
 * Deterministic PRNG (mulberry32) so a seed reproduces a quiz.
 * @param {number} seed
 * @returns {() => number}
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STOPWORDS = new Set([
  "the","a","an","and","or","but","is","are","was","were","be","been","being",
  "to","of","in","on","at","for","with","by","from","as","that","this","these",
  "those","it","its","into","through","during","above","below","between",
  "which","who","whom","whose","what","when","where","how","why","all","any",
  "each","every","some","more","most","other","such","no","nor","not","only",
  "own","same","so","than","too","very","can","will","just","should","now",
]);

/**
 * Pick a blank-able keyword from a sentence: longest non-stopword, >= 4 chars.
 * @param {string} sentence
 * @returns {string|null}
 */
function pickKeyword(sentence) {
  const words = sentence.split(/\s+/);
  let best = null;
  for (const w of words) {
    const clean = w.replace(/[^A-Za-z]/g, "");
    if (clean.length < 4) continue;
    if (STOPWORDS.has(clean.toLowerCase())) continue;
    if (!best || clean.length > best.length) best = clean;
  }
  return best;
}

/**
 * Generate distractor options for a keyword: 3 plausible wrong words
 * drawn from the rest of the text, never equal to the answer.
 * @param {string} answer - the correct word
 * @param {string[]} pool - candidate words from surrounding text
 * @param {(i: number) => number} rand
 * @returns {string[]} 3 distractors
 */
function pickDistractors(answer, pool, rand) {
  const lower = answer.toLowerCase();
  const candidates = [...new Set(pool)]
    .filter((w) => w.length >= 4 && w.toLowerCase() !== lower);
  const out = [];
  // shuffle pool with rand, take first 3
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (const w of candidates) {
    if (out.length >= 3) break;
    if (!out.some((o) => o.toLowerCase() === w.toLowerCase())) out.push(w);
  }
  // pad if text is too small
  const pads = ["Option", "Method", "System", "Process", "Factor", "Element",
    "Apparatus", "Structure", "Mechanism", "Component", "Procedure", "Variant"];
  let p = 0;
  while (out.length < 3) {
    const cand = pads[p % pads.length] + p;
    if (!out.includes(cand) && cand.toLowerCase() !== lower) out.push(cand);
    p++;
  }
  return out;
}

/**
 * Generate a multiple-choice quiz from source text.
 * Fill-in-blank style: one keyword per sentence is hidden; options are
 * that keyword plus 3 distractors from the text; answerIndex is where the
 * keyword sits among the 4 options.
 * The question count is auto-detected: one question per usable sentence,
 * with no cap. Pass `count` only to limit it (used by tests/legacy calls).
 * @param {string} text - source material (article, notes, page text)
 * @param {{count?: number, seed?: number}} [opts]
 * @returns {{title: string, questions: {stem: string, options: string[], answerIndex: number, sourceSentence: string}[]}}
 */
function generateQuiz(text, opts = {}) {
  const count = opts.count == null ? Infinity : Math.max(1, opts.count);
  const seed = opts.seed ?? 1;
  const rand = mulberry32(seed);

  const sentences = extractSentences(text);
  const pool = [];
  for (const s of sentences) {
    for (const w of s.split(/\s+/)) {
      const clean = w.replace(/[^A-Za-z]/g, "");
      if (clean) pool.push(clean);
    }
  }

  const questions = [];
  for (const sentence of sentences) {
    if (questions.length >= count) break;
    const keyword = pickKeyword(sentence);
    if (!keyword) continue;

    // avoid duplicates of the same keyword
    if (questions.some((q) => q.options[q.answerIndex]?.toLowerCase() === keyword.toLowerCase())) continue;

    // exclude every keyword already used as an answer: the pool doubles as the
    // distractor source, and a later sentence's keyword landing here would make
    // the dedupe above drop this sentence entirely.
    const usedAnswers = new Set(questions.map((q) => q.options[q.answerIndex].toLowerCase()));
    usedAnswers.add(keyword.toLowerCase());
    const poolForQuestion = pool.filter((w) => !usedAnswers.has(w.toLowerCase()));
    const distractors = pickDistractors(keyword, poolForQuestion, rand);
    const options = [keyword, ...distractors];
    // seeded shuffle of options
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    const answerIndex = options.findIndex((o) => o.toLowerCase() === keyword.toLowerCase());

    // stem = sentence with the keyword blanked out (case-insensitive)
    const re = new RegExp(`\\b${keyword}\\b`, "i");
    const stem = sentence.replace(re, "_____").replace(/\s+/g, " ").trim();

    questions.push({ stem, options, answerIndex, sourceSentence: sentence });
  }

  return { title: "Generated quiz", questions };
}

module.exports = { generateQuiz, extractSentences, pickKeyword };