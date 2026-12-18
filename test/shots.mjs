// QuizForge README screenshots via CDP.
// Quiz data is seeded through the API (deterministic); the browser only renders.
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { mkdir, writeFile } from "node:fs/promises";

const PORT = 3700;
const API = `http://localhost:${PORT}`;
const BIN = "/Users/aashishjha/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const CDP = 9351;
const OUT = new URL("../docs/assets/screenshots/", import.meta.url).pathname;
await mkdir(OUT, { recursive: true });

async function api(path, method = "GET", body) {
  const res = await fetch(API + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

// --- reset: delete existing quizzes if the API supports it ---
const TEXT = [
  "Node.js is a JavaScript runtime built on Chrome's V8 engine.",
  "The process.env object contains the user's environment.",
  "Express is a minimal and flexible Node.js web application framework.",
  "In Node.js, the __filename variable holds the current module's file name.",
].join(" ");

const { quizzes } = await api("/api/quizzes").catch(() => ({ quizzes: [] }));
for (const q of quizzes ?? []) await api(`/api/quizzes/${q.id}`, "DELETE").catch(() => {});

const chrome = spawn(BIN, [
  `--remote-debugging-port=${CDP}`,
  `--user-data-dir=/tmp/qf-shots-${Date.now()}`,
  "--no-first-run", "--headless=new", "--force-color-profile=srgb",
  "--window-size=1280,900",
  `http://localhost:${PORT}/`,
], { stdio: "ignore" });

let page;
for (let i = 0; i < 40; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json();
    page = list.find((t) => t.type === "page" && t.url.includes(String(PORT)));
    if (page) break;
  } catch {}
  await sleep(250);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise((res) => {
  const i = ++id;
  pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
const ev = async (expr) =>
  (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send("Runtime.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false });

async function save(name) {
  await sleep(700);
  const r = await send("Page.captureScreenshot", { format: "png" });
  if (r.result?.data) {
    await writeFile(`${OUT}${name}.png`, Buffer.from(r.result.data, "base64"));
    console.log("saved", name);
  }
}
const until = async (expr, tries = 30) => {
  for (let i = 0; i < tries; i++) {
    if (await ev(expr)) return true;
    await sleep(300);
  }
  return false;
};

// 01 — create view (empty state)
await ev(`location.hash = "#/create"`);
await until(`document.querySelector("#view-create") && !document.querySelector("#view-create").hidden`);
await ev(`window.scrollTo(0, 0)`);
await save("01-create");

// 02 — create a quiz through the form
await ev(`document.querySelector("#q-title").value = "Node.js Basics"`);
await ev(`document.querySelector("#q-text").value = ${JSON.stringify(TEXT)}`);
await ev(`document.querySelector("#create-form button[type=submit]").click()`);
await until(`location.hash.startsWith("#/review/")`);

// 03 — review with answer key
await ev(`window.scrollTo(0, 0)`);
await save("02-review");

// Pick the FIRST quiz: quizzes[0] may be a leftover draft, and the take view
// refuses drafts (that silently left the take/result frames identical).
const quiz = quizzes.find((z) => z.status === "published") ?? quizzes[0];
const full = await api(`/api/quizzes/${quiz.id}`);
const n = full.questions.length;
// answer all incorrect (for a visible mixed result):
// pick the option that is NOT correctIndex for each question and is != -1
const answers = full.questions.map((q) => {
  const wrong = q.options.findIndex((_, oi) => oi !== q.correctIndex);
  return wrong >= 0 ? wrong : 0;
});
const attempt = await api(`/api/quizzes/${quiz.id}/submit`, "POST", { answers });

// 04 — take view
await ev(`location.hash = "#/take/${quiz.id}"`);
await until(`document.querySelectorAll("#take-form input[type=radio]").length > 0`);
await sleep(500); // let the option-transition animation finish before capture
// select the correct option for each question (first radio group)
await ev(`
  (() => {
    const form = document.querySelector("#take-form");
    form.querySelectorAll(".q-block").forEach((block, i) => {
      const radios = block.querySelectorAll("input[type=radio]");
      if (radios.length) { radios[0].checked = true; radios[0].dispatchEvent(new Event("change", { bubbles: true })); }
    });
  })()
`);
await ev(`window.scrollTo(0, 0)`);
await save("03-take");

// 05 — submit + score result
// the submit button is async (POST /submit before the result renders):
// wait until the result actually appears, not just until it becomes visible
for (let i = 0; i < 60; i++) {
  if (await ev(`document.querySelector("#take-form button")`)) break;
  await sleep(300);
}
await ev(`document.querySelector("#take-form button").click()`);
await until(`!document.querySelector("#take-result").hidden && document.querySelector("#take-result").textContent.trim().length > 0`);
await sleep(600); // let the score-panel reveal animation finish
await ev(`window.scrollTo(0, 0)`);
await save("04-result");

// 06 — dark theme on review
// restore the light theme first: the theme choice is persisted, so a previous
// dark run would otherwise leave the whole capture dark
await ev(`document.documentElement.dataset.theme === "dark" && document.querySelector("#theme-toggle").click()`);
await until(`document.documentElement.dataset.theme !== "dark"`);
await ev(`document.querySelector("#theme-toggle").click()`);
await until(`document.documentElement.dataset.theme === "dark"`);
await ev(`location.hash = "#/review/${quiz.id}"`);
await until(`!document.querySelector("#view-review").hidden`);
await sleep(400);
await ev(`window.scrollTo(0, 0)`);
await save("05-review-dark");

ws.close();
chrome.kill();
process.exit(0);