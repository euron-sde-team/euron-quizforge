"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

/**
 * Simple JSON-file quiz store. All state lives in one file so the app has
 * zero dependencies and survives restarts.
 * @param {string} file - path to the JSON data file
 */
function createStore(file) {
  let data = { quizzes: [], attempts: [] };

  function load() {
    try {
      if (fs.existsSync(file)) {
        data = JSON.parse(fs.readFileSync(file, "utf8"));
        if (!Array.isArray(data.quizzes)) data.quizzes = [];
        if (!Array.isArray(data.attempts)) data.attempts = [];
      }
    } catch {
      // corrupt file: start fresh rather than crash
      data = { quizzes: [], attempts: [] };
    }
  }

  function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  }

  load();

  let counter = data.quizzes.reduce((m, q) => Math.max(m, q.seq || 0), 0);

  return {
    createQuiz({ title, questions, source, status }) {
      const quiz = {
        id: crypto.randomBytes(6).toString("hex"),
        title: String(title || "Untitled quiz").slice(0, 120),
        source: typeof source === "string" ? source.slice(0, 2000) : undefined,
        status: ["draft", "published", "archived"].includes(status) ? status : "draft",
        questions: Array.isArray(questions) ? questions : [],
        createdAt: new Date().toISOString(),
        seq: ++counter,
      };
      data.quizzes.push(quiz);
      save();
      return quiz;
    },

    getQuiz(id) {
      return data.quizzes.find((q) => q.id === id) || null;
    },

    listQuizzes() {
      return [...data.quizzes]
        .sort((a, b) => (b.seq || 0) - (a.seq || 0) || b.createdAt.localeCompare(a.createdAt))
        .map(({ questions, ...rest }) => ({ ...rest, questionCount: questions.length }));
    },

    updateQuiz(id, patch) {
      const quiz = data.quizzes.find((q) => q.id === id);
      if (!quiz) return null;
      if (typeof patch.title === "string") quiz.title = patch.title.slice(0, 120);
      if (Array.isArray(patch.questions)) quiz.questions = patch.questions;
      if (["draft", "published", "archived"].includes(patch.status)) quiz.status = patch.status;
      save();
      return quiz;
    },

    submitAttempt(quizId, { answers }) {
      const quiz = data.quizzes.find((q) => q.id === quizId);
      if (!quiz || quiz.status !== "published") return null;
      const answersArr = Array.isArray(answers) ? answers : [];
      const results = quiz.questions.map((q, i) => {
        const chosen = answersArr[i];
        const correctIndex = Number.isInteger(q.answerIndex) ? q.answerIndex : -1;
        return {
          question: q.stem,
          chosen: Number.isInteger(chosen) ? chosen : null,
          correctIndex,
          correct: chosen === correctIndex,
        };
      });
      const score = results.filter((r) => r.correct).length;
      const attempt = {
        id: crypto.randomBytes(6).toString("hex"),
        quizId,
        score,
        total: quiz.questions.length,
        results,
        submittedAt: new Date().toISOString(),
      };
      data.attempts.push(attempt);
      save();
      return attempt;
    },

    getAttempt(id) {
      return data.attempts.find((a) => a.id === id) || null;
    },
  };
}

module.exports = { createStore };