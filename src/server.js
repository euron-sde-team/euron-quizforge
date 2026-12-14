"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { generateQuiz } = require("./generator.js");
const { createStore } = require("./store.js");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
};

/**
 * Create the QuizForge HTTP server.
 * @param {{store?: object, publicDir?: string, fetchImpl?: Function}} [opts]
 */
function createServer(opts = {}) {
  const store = opts.store || createStore(path.join(__dirname, "..", "data", "quizzes.json"));
  const publicDir = opts.publicDir || path.join(__dirname, "..", "public");

  function sendJson(res, status, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": Buffer.byteLength(body),
    });
    res.end(body);
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let raw = "";
      req.on("data", (c) => {
        raw += c;
        if (raw.length > 1_000_000) { reject(new Error("body too large")); req.destroy(); }
      });
      req.on("end", () => {
        if (!raw) return resolve({});
        try { resolve(JSON.parse(raw)); } catch { reject(new Error("invalid JSON")); }
      });
      req.on("error", reject);
    });
  }

  async function handleApi(req, res, url) {
    const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]

    // POST /api/quizzes  {title?, text, seed?, source?} — count auto-detected (one per sentence); pass `count` only to cap it
    if (req.method === "POST" && url.pathname === "/api/quizzes") {
      let body;
      try { body = await readBody(req); } catch (e) { return sendJson(res, 400, { error: e.message }); }
      const text = typeof body.text === "string" ? body.text : "";
      if (!text.trim()) return sendJson(res, 400, { error: "text is required" });
      const quiz = generateQuiz(text, { count: body.count, seed: body.seed });
      if (quiz.questions.length === 0) return sendJson(res, 422, { error: "could not generate questions from this text" });
      const created = store.createQuiz({ title: body.title || "Untitled quiz", questions: quiz.questions, source: body.source });
      return sendJson(res, 201, { quiz: { ...created, questionCount: created.questions.length } });
    }

    // GET /api/quizzes
    if (req.method === "GET" && url.pathname === "/api/quizzes") {
      return sendJson(res, 200, { quizzes: store.listQuizzes() });
    }

    // GET /api/quizzes/:id
    if (req.method === "GET" && parts[1] === "quizzes" && parts[2] && !parts[3]) {
      const quiz = store.getQuiz(parts[2]);
      if (!quiz) return sendJson(res, 404, { error: "quiz not found" });
      return sendJson(res, 200, quiz);
    }

    // PUT /api/quizzes/:id  (review: edit title/questions/status)
    if (req.method === "PUT" && parts[1] === "quizzes" && parts[2] && !parts[3]) {
      let body;
      try { body = await readBody(req); } catch (e) { return sendJson(res, 400, { error: e.message }); }
      const updated = store.updateQuiz(parts[2], body);
      if (!updated) return sendJson(res, 404, { error: "quiz not found" });
      return sendJson(res, 200, updated);
    }

    // POST /api/quizzes/:id/submit  {answers: number[]}
    if (req.method === "POST" && parts[1] === "quizzes" && parts[2] && parts[3] === "submit") {
      let body;
      try { body = await readBody(req); } catch (e) { return sendJson(res, 400, { error: e.message }); }
      const attempt = store.submitAttempt(parts[2], { answers: body.answers });
      if (!attempt) {
        const quiz = store.getQuiz(parts[2]);
        return sendJson(res, quiz ? 409 : 404, { error: quiz ? "quiz is not published" : "quiz not found" });
      }
      return sendJson(res, 201, attempt);
    }

    return sendJson(res, 404, { error: "not found" });
  }

  function serveStatic(res, url) {
    let rel = url.pathname === "/" ? "/index.html" : url.pathname;
    const full = path.join(publicDir, path.normalize(rel));
    // path traversal guard
    if (!full.startsWith(publicDir)) { res.writeHead(403); return res.end("forbidden"); }
    fs.readFile(full, (err, buf) => {
      if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("not found"); }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      res.end(buf);
    });
  }

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    try {
      if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
      return serveStatic(res, url);
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  });
}

module.exports = { createServer };