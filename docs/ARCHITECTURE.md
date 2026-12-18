# Architecture

QuizForge turns any text — lecture notes, an article, a study guide — into a
reviewed multiple-choice quiz with an answer key. It is a single zero-dependency
Node.js process: a built-in `http` server serves a plain HTML/CSS/JS frontend
and a small JSON API, quiz generation is deterministic (seeded), and all state
lives in one JSON file so the app survives restarts without a database.

## Component overview

```mermaid
flowchart LR
    Browser["Browser (public/index.html + app.js)"]
    Server["src/server.js (node:http, createServer)"]
    Generator["src/generator.js (seeded MCQ generation)"]
    Store["src/store.js (JSON-file store)"]
    Data[("data/quizzes.json")]

    Browser -- "fetch /api/quizzes ..." --> Server
    Server -- "generateQuiz(text, seed)" --> Generator
    Server -- "createQuiz / updateQuiz / submitAttempt" --> Store
    Store -- "read + write" --> Data
    Server -- "static files" --> Browser
```

The root `server.js` is a thin entry point: it calls `createServer()` from
`src/server.js` and listens on `PORT` (default **3700**).

## Module map

| File | Responsibility |
|------|----------------|
| `server.js` | CLI entry point — creates the server, listens on `process.env.PORT` (default 3700), also exposed as the `quizforge` bin. |
| `src/server.js` | `createServer(opts)` — the whole HTTP layer: JSON API routing (`/api/...`), static-file serving with a path-traversal guard, 1 MB body-size cap, injectable `store` and `publicDir` for tests. |
| `src/generator.js` | Deterministic quiz generation: `extractSentences` (sentence splitter with a ≥20-char / ≥5-word filter), `mulberry32` seeded PRNG, `pickKeyword` (longest non-stopword ≥4 chars), `pickDistractors` (3 wrong options from the text pool), `generateQuiz` (blank the keyword, seeded option shuffle). |
| `src/store.js` | `createStore(file)` — JSON-file persistence with corrupt-file fallback, quiz CRUD (`createQuiz`, `getQuiz`, `listQuizzes`, `updateQuiz`) and attempt scoring (`submitAttempt`, `getAttempt`). |
| `public/index.html` | Single-page markup: Create, Review, Take views plus a toast root. |
| `public/app.js` | Frontend SPA logic: `fetch`-based `api()` helper, view switching, live question-count hint, review/edit UI, attempt submission and score display, theme toggle. |
| `public/style.css` | Hand-written CSS (layout, themes, skeletons, toasts). |
| `test/*.test.js` | `node:test` suites for generator, store, and the HTTP API. |

## Data model & storage

All state is one file, `data/quizzes.json`:

```jsonc
{
  "quizzes": [{
    "id": "a1b2c3d4e5f6",            // 6 random bytes, hex (crypto.randomBytes)
    "title": "Bio 101",              // string, trimmed to 120 chars
    "source": "...",                 // optional original text, max 2000 chars
    "status": "draft",               // draft | published | archived
    "questions": [{
      "stem": "Chlorophyll is _____ ...",
      "options": ["...", "...", "...", "..."],
      "answerIndex": 2,
      "sourceSentence": "the sentence the question was drawn from"
    }],
    "createdAt": "2025-01-01T00:00:00.000Z",
    "seq": 3                          // monotonic counter for newest-first ordering
  }],
  "attempts": [{
    "id": "f6e5d4c3b2a1",
    "quizId": "a1b2c3d4e5f6",
    "score": 4,
    "total": 6,
    "results": [{ "question": "...", "chosen": 2, "correctIndex": 2, "correct": true }],
    "submittedAt": "2025-01-01T00:05:00.000Z"
  }]
}
```

The store re-derives its `seq` counter from the file on load (so ordering
survives restarts) and never throws on a corrupt file — it starts fresh instead.
`listQuizzes` strips question bodies and adds `questionCount`.

### API surface

| Method | Path | Behaviour |
|--------|------|-----------|
| `POST` | `/api/quizzes` | `{title?, text, seed?, count?}` → generate + store a draft. 400 on empty text, 422 if no question could be generated. `count` is optional (auto-detected, one per usable sentence). |
| `GET` | `/api/quizzes` | List, newest first, no question bodies. |
| `GET` | `/api/quizzes/:id` | Full quiz incl. questions and answer key; 404 if missing. |
| `PUT` | `/api/quizzes/:id` | Review edits: `title`, `questions`, `status` (validated). |
| `POST` | `/api/quizzes/:id/submit` | `{answers: number[]}` → scored attempt; **409** if the quiz is not published, 404 if missing. |

## Key design decisions

- **Zero dependencies.** Only Node built-ins (`node:http`, `node:fs`,
  `node:path`, `node:crypto`). `npm start` works on a fresh clone with no
  `npm install`, which also keeps supply-chain risk at zero.
- **Deterministic generation.** A `mulberry32` PRNG seeded by `seed` drives both
  distractor choice and option shuffle, so the same seed reproduces the exact
  same quiz — the property the tests assert.
- **Injectable dependencies.** `createServer({store, publicDir})` lets tests
  swap in a temp-file store and the API tests run against an ephemeral-port
  server; nothing is hard-wired to the production data file.
- **Human review before publish.** Generation produces a *draft*; a teacher can
  flip the answer key or edit questions (`PUT`) before `status` becomes
  `published`. Attempts against unpublished quizzes are rejected with 409, so
  a flawed auto-generated question can never be graded.
- **Fail-soft persistence.** A corrupt or missing data file resets to empty
  state rather than crashing the server; writes are synchronous so a restart
  never loses a saved quiz.
- **Defensive static serving.** Path normalization plus a `startsWith`
  traversal guard, MIME by extension, and a 1 MB request-body cap.

## Testing strategy

Tests run with Node's built-in runner — `npm test` → `node --test test/*.test.js`
(30 tests) — with no dependencies and **no network access**: the API tests bind
an ephemeral port on 127.0.0.1 with `listen(0)` and use an injected store backed
by a unique temp file.

- `test/generator.test.js` — sentence extraction, seeded determinism (same seed
  → same quiz), answer-key integrity (answer never in the stem), distractor rules.
- `test/store.test.js` — create/review/publish/submit lifecycle, scoring,
  persistence across a simulated restart, corrupt-file recovery.
- `test/server.test.js` — full HTTP round-trips incl. the 400 (empty text),
  404 (unknown id), and 409 (submit on draft) paths.

The README's Contributing section requires the suite to stay green and
network-free before any PR is accepted.