"use strict";

const test = require("node:test");
const assert = require("node:assert");

const { createServer } = require("../src/server.js");
const { createStore } = require("../src/store.js");

function startTestServer() {
  const store = createStore(require("node:path").join(require("node:os").tmpdir(), `qf-api-${Date.now()}-${Math.random().toString(36).slice(2)}.json`));
  const server = createServer({ store });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, store, port: server.address().port }));
  });
}

async function req(port, method, path, body) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  return { status: res.status, data };
}

test("POST /api/quizzes: generates quiz from text", async () => {
  const { server, port } = await startTestServer();
  try {
    const text = "Photosynthesis is the process by which green plants convert sunlight into energy. Chlorophyll is the pigment that captures light in plant cells.";
    const r = await req(port, "POST", "/api/quizzes", { title: "Bio", text });
    assert.strictEqual(r.status, 201);
    assert.ok(r.data.quiz.id);
    assert.strictEqual(r.data.quiz.status, "draft");
    assert.ok(r.data.quiz.questions.length >= 1);
    assert.strictEqual(r.data.quiz.questionCount, r.data.quiz.questions.length,
      "created quiz must carry questionCount so the UI can show it");
  } finally { server.close(); }
});

test("POST /api/quizzes: rejects empty text", async () => {
  const { server, port } = await startTestServer();
  try {
    const r = await req(port, "POST", "/api/quizzes", { text: "" });
    assert.strictEqual(r.status, 400);
  } finally { server.close(); }
});

test("GET /api/quizzes: lists quizzes", async () => {
  const { server, port } = await startTestServer();
  try {
    await req(port, "POST", "/api/quizzes", { text: "Water travels from roots to leaves through tiny tubes called xylem in plants." });
    const r = await req(port, "GET", "/api/quizzes");
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.quizzes.length, 1);
  } finally { server.close(); }
});

test("GET /api/quizzes/:id: returns full quiz", async () => {
  const { server, port } = await startTestServer();
  try {
    const c = await req(port, "POST", "/api/quizzes", { text: "The heart pumps blood through the body and cells need oxygen to survive properly." });
    const r = await req(port, "GET", `/api/quizzes/${c.data.quiz.id}`);
    assert.strictEqual(r.status, 200);
    assert.ok(Array.isArray(r.data.questions));
    const nf = await req(port, "GET", "/api/quizzes/nope");
    assert.strictEqual(nf.status, 404);
  } finally { server.close(); }
});

test("PUT /api/quizzes/:id: review updates and publish", async () => {
  const { server, port } = await startTestServer();
  try {
    const c = await req(port, "POST", "/api/quizzes", { text: "Glucose is a simple sugar produced by plants during photosynthesis in leaves." });
    const id = c.data.quiz.id;
    const u = await req(port, "PUT", `/api/quizzes/${id}`, { title: "Fixed title", status: "published" });
    assert.strictEqual(u.status, 200);
    assert.strictEqual(u.data.title, "Fixed title");
    assert.strictEqual(u.data.status, "published");
  } finally { server.close(); }
});

test("POST /api/quizzes/:id/submit: scores published quiz only", async () => {
  const { server, port } = await startTestServer();
  try {
    const c = await req(port, "POST", "/api/quizzes", { text: "Glucose is a simple sugar produced by plants during photosynthesis in leaves.", count: 1 });
    const id = c.data.quiz.id;
    const denied = await req(port, "POST", `/api/quizzes/${id}/submit`, { answers: [0] });
    assert.strictEqual(denied.status, 409, "draft quiz must not accept attempts");

    await req(port, "PUT", `/api/quizzes/${id}`, { status: "published" });
    const q = await req(port, "GET", `/api/quizzes/${id}`);
    const answers = q.data.questions.map((qq) => qq.answerIndex);
    const sub = await req(port, "POST", `/api/quizzes/${id}/submit`, { answers });
    assert.strictEqual(sub.status, 201);
    assert.strictEqual(sub.data.score, sub.data.total);
  } finally { server.close(); }
});