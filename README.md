<p align="center">
  <img src="docs/assets/banner.svg" alt="quizforge: turn any text into a reviewed multiple-choice quiz" width="100%">
</p>

<p align="center">
  <img alt="Open source" src="https://img.shields.io/badge/open_source-%E2%9D%A4-6d28d9?style=flat">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-0e7490?style=flat"></a>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-18+-339933?style=flat&logo=nodedotjs&logoColor=white">
  <img alt="Zero dependencies" src="https://img.shields.io/badge/dependencies-zero-2ea44f?style=flat">
  <img alt="Tests" src="https://img.shields.io/badge/tests-30_passing-34d399?style=flat">
  <br>
  <a href="https://github.com/euron-sde-team/quizforge/stargazers"><img alt="Star this repo" src="https://img.shields.io/github/stars/euron-sde-team/quizforge?style=social&label=Star%20this%20repo"></a>
  <a href="https://github.com/euron-sde-team/quizforge/issues"><img alt="Open issues" src="https://img.shields.io/github/issues/euron-sde-team/quizforge?style=flat&color=6d28d9"></a>
  <a href="https://github.com/euron-sde-team/quizforge/pulls"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-34d399?style=flat"></a>
  <a href="https://euron.one/code-agent"><img alt="Built with Euron Code" src="https://img.shields.io/badge/built_with-Euron_Code-6d28d9?style=flat"></a>
</p>

<p align="center">
  <b><a href="#-quickstart">Quickstart</a></b> ·
  <b><a href="#-how-it-works">How it works</a></b> ·
  <b><a href="#%EF%B8%8F-screenshots">Screenshots</a></b> ·
  <b><a href="#-api">API</a></b> ·
  <b><a href="#-tests">Tests</a></b>
</p>

**quizforge** turns any text — lecture notes, an article, a study guide —
into a multiple-choice quiz with an answer key. A teacher reviews and edits the
generated questions, publishes the quiz, and students take it for an instant
score. Built with zero dependencies: Node's built-in `http` server, a JSON-file
store, and a plain HTML/CSS/JS frontend.

## ⚡ Quickstart

```bash
git clone https://github.com/euron-sde-team/quizforge.git
cd quizforge
npm start          # no npm install needed — zero dependencies
# open http://localhost:3700
```

PORT is configurable: `PORT=8080 npm start`.

## 🔁 How it works

1. **Create** — paste source text; QuizForge drafts fill-in-blank MCQs (keyword
   hidden, 3 distractors pulled from the text, seeded so the same seed
   reproduces the same quiz).
2. **Review** — the teacher sees every question with its source sentence, can
   flip the correct answer, rename the quiz, and publish or keep as draft.
3. **Take** — students open a published quiz, answer, and get a score with a
   per-question answer key. Drafts reject attempts (HTTP 409).

## 🖼️ Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/01-create.png" alt="Create view"><br><sub><b>Create.</b> Paste notes, pick a question count, generate — in the light theme.</sub></td>
    <td width="50%"><img src="docs/assets/screenshots/02-review.png" alt="Review view with answer key"><br><sub><b>Review.</b> Every question with its source sentence; correct the answer key, then publish.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/03-take.png" alt="Take view"><br><sub><b>Take.</b> Students answer as clickable option cards.</sub></td>
    <td width="50%"><img src="docs/assets/screenshots/04-result.png" alt="Score result with answer key"><br><sub><b>Result.</b> Instant score with a per-question answer key.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/05-review-dark.png" alt="Review view (dark)"><br><sub><b>Dark theme.</b> One click in the navbar switches; the choice is remembered.</sub></td>
  </tr>
</table>

## 🔌 API

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/quizzes` | Generate + store a draft quiz from `{title, text, count}` |
| `GET` | `/api/quizzes` | List quizzes (newest first, no question bodies) |
| `GET` | `/api/quizzes/:id` | Full quiz with questions and answer key |
| `PUT` | `/api/quizzes/:id` | Review: edit title/questions, set status `draft`/`published` |
| `POST` | `/api/quizzes/:id/submit` | Score `{answers: number[]}`; 409 if not published |

## 🧪 Tests

```bash
npm test    # 30 tests, node:test, no dependencies, no network
```

Covering sentence extraction, seeded deterministic generation (same seed →
same quiz; answer never appears in the stem), the JSON store (create/review/
publish/submit/scoring, persistence across restarts), and the HTTP API
(including 400/404/409 paths) against an ephemeral-port server.

## 🏗️ Architecture

QuizForge is a single zero-dependency Node process: a built-in `http` server
serves a plain HTML/CSS/JS frontend plus a JSON API, quiz generation is seeded
and deterministic (same seed → same quiz), and every side effect — the
generator, the JSON store, the server — takes injected dependencies so the
test suite runs offline against an ephemeral-port server and a temp-file store.

Full architecture document → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

<h3 align="center">Built with Euron Code</h3>

<p align="center">This repository was built with <b><a href="https://euron.one/code-agent">Euron Code</a></b>, the terminal coding agent for Euron students — from the people who build these platforms. If you like how this repository is built, come and see what we build with it.</p>

<p align="center">
  <a href="https://euron.one"><img src="https://img.shields.io/badge/Euron-learn_with_industry_experts-6d28d9?style=flat" alt="Euron"></a>
  <a href="https://www.instagram.com/euron_official"><img src="https://img.shields.io/badge/Instagram-E4405F?style=flat-square&logo=instagram&logoColor=white" alt="Instagram"></a>
  <a href="https://www.linkedin.com/company/euronone/posts/"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn"></a>
  <a href="https://x.com/euron712"><img src="https://img.shields.io/badge/X-000000?style=flat-square&logo=x&logoColor=white" alt="X"></a>
  <a href="https://www.youtube.com/@Euron-official"><img src="https://img.shields.io/badge/YouTube-FF0000?style=flat-square&logo=youtube&logoColor=white" alt="YouTube"></a>
</p>

---

## 📚 Table of contents

- [Quickstart](#-quickstart)
- [How it works](#-how-it-works)
- [Screenshots](#️-screenshots)
- [API](#-api)
- [Tests](#-tests)
- [Architecture](docs/ARCHITECTURE.md)
- [Contributing](#-contributing)
- [License](#-license)

## 🤝 Contributing

Issues and pull requests are welcome. Please run `npm test` before opening a PR —
the suite must stay green and must not require network access.

## 📄 License

[MIT](LICENSE) © ENGAGESPHERE TECHNOLOGY PRIVATE LIMITED