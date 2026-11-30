# Survey-app — Implementation Plan

> Read with `docs/PROJECT_CONTEXT.md` (the spec) and `docs/TASKS.md` (who does what).
> Deadline: **today 18:00**. Strategy: **contract first, then parallel builds, core demo first, extras second.**

## Guiding rules

1. **TDD everywhere.** Each task starts with a failing test (unit and/or integration). A PR without tests is not reviewed.
2. **Contract first.** The backend's Pydantic schemas + OpenAPI (`/docs`) are the contract. Frontends code against `docs/api-examples.json` (sample payloads) until the real endpoints are merged.
3. **Vertical slices, small PRs.** One task = one branch = one PR into `dev` (aim ≤ 400 lines). Shreya reviews. Merge as soon as it's green.
4. **Wave 1 must be demo-able before anyone starts Wave 2.**
5. **Build to the mockups** (`docs/mockups/project/*.dc.html`). Copy tokens and copy text exactly.

## Architecture

```
┌──────────── mobile (Expo RN) ────────────┐      ┌──────────── web (Vite React + shadcn) ───────────┐
│ screens → api client (fetch + JWT)       │      │ pages → api client (fetch + JWT) → TanStack Query│
│ logic/visibility.ts  logic/aiMachine.ts  │      │ builder · results (Recharts) · ⌘K · settings     │
│ expo-speech (TTS)  expo-audio (record)   │      └───────────────────────┬──────────────────────────┘
└───────────────────┬──────────────────────┘                              │
                    │  REST /api  (JWT Bearer)                            │
              ┌─────▼─────────────────────────────────────────────────────▼─────┐
              │ FastAPI  routers → services → SQLAlchemy → SQLite                │
              │ services: auth · surveys/versions · responses · visibility ·    │
              │           results · ai_interpret (Gemini) · ai_analysis (Gemini) │
              └──────────────────────────────┬───────────────────────────────────┘
                                             │ google-genai (server-side only)
                                          Gemini
```

### Key libraries
| Area | Choice |
|---|---|
| Backend | fastapi, uvicorn, sqlalchemy 2, pydantic v2, pydantic-settings, passlib[bcrypt], pyjwt, python-multipart, google-genai, google-auth (SSO), openpyxl (later) · tests: pytest, httpx |
| Web | vite, react, typescript, react-router, @tanstack/react-query, react-hook-form + zod, shadcn/ui (+ charts / Recharts, Command), lucide-react · tests: vitest, @testing-library/react, msw |
| Mobile | expo (SDK latest), expo-router, react-hook-form + zod, expo-speech, expo-audio, expo-secure-store · tests: jest-expo, @testing-library/react-native |
| CI | GitHub Actions: 3 jobs (backend pytest, web vitest, mobile jest) on PRs to `dev` and `main` |

## Phases & timeline (today)

| Time | Phase | Outcome |
|---|---|---|
| T+0:00 – 0:30 | **0. Setup** | Repo, `main` + `dev`, branch protection, 3 scaffolds with one passing test each, CI green, `.env.example`, seed script skeleton, `docs/api-examples.json` |
| T+0:30 – 2:15 | **1. Wave 1: core demo** | Admin builds + publishes the survey, surveyor completes it in manual **and** AI mode, results dashboard + CSV + AI Analysis |
| T+2:15 – 2:30 | **Checkpoint** | `dev` to `main` PR for the core demo (tag `v0.1-core`) |
| T+2:30 – 3:15 | **2. Wave 2: mockup extras** | Assignments, password flows, request access, ⌘K, settings, builder hints + diff, KPI deltas, SSO |
| T+3:15 – 3:30 | **3. Demo hardening** | Seed realistic data (≈50 responses), run the full demo script on a real phone, fix blockers, `dev` to `main` (tag `v0.2-poc`) |

If we're behind at the checkpoint, Wave 2 is cut in this order (last one cut first): SSO → ⌘K → request access → builder diff/hints → KPI deltas.

## Phase 0: Setup (Ravi leads, Mihir pairs)

1. Create the GitHub repo `Survey-app`. Push `main` with README + docs. Create `dev` from `main`.
2. Branch protection on `main` and `dev`: PR required, 1 approval (Shreya), CI must pass, no direct pushes.
3. Scaffolds (each with 1 trivial passing test):
   - `backend/`: FastAPI app, `/api/health`, pytest + `conftest.py` (temp SQLite, `TestClient`, auth helpers, **`fake_gemini` fixture**).
   - `web/`: Vite React TS, Tailwind + shadcn init (Inter, primary `#4F46E5` as the `--primary` token), router, Vitest + RTL + MSW.
   - `mobile/`: Expo TS (expo-router), jest-expo + RNTL, theme file with mockup tokens.
4. `.github/workflows/ci.yml` (3 jobs).
5. `docs/api-examples.json`: sample responses for each endpoint (from PROJECT_CONTEXT §9), so frontends can mock.

## Phase 1: Wave 1 (core demo)

### Backend (Ravi)
- **B1 Models + DB + seed**: all tables (§7), `create_all` on startup, `python -m app.seed` (admin, 3 surveyors, NABARD survey published + assigned).
- **B2 Auth**: login (bcrypt + JWT, remember flag), `/me`, `require_role` dependency.
- **B3 Surveys & versions**: CRUD, code generator, draft/publish (immutable after), new version clone, `PUT /versions/{id}/questions` with validation (condition refers to an earlier question, option ids exist).
- **B4 Mobile endpoints + responses**: active/assigned surveys, by-code, create response (consent required, mobile regex, `public_id`), upsert answer, submit (visibility + required check), stats/today.
- **B5 AI interpret**: `services/gemini.py` (thin client wrapper, injectable), `services/ai_interpret.py` (prompt build, JSON schema, value validation, confidence), `POST /ai/interpret` (multipart, audio never written to disk).
- **B6 Results + export**: aggregates per question (n asked, counts, %, % correct), KPIs, filters (version / date / surveyor), responses table, CSV export.
- **B7 AI analysis**: computes quality flags, builds the prompt from aggregates + flags, Gemini returns JSON `{key_findings[], patterns[], quality_flags[]}`, stored in `analyses`.

### Mobile (Mihir)
- **M1 Shell + auth**: API client with JWT in SecureStore, login screen (M01), auth guard.
- **M2 Select survey + respondent**: M02 (code input + assigned list), M03 (intro script, name, +91 mobile, consent) creates the response.
- **M3 Question engine (manual)**: `logic/visibility.ts` (TDD first), one-question screen M04/M05, prev/next skipping hidden questions, save on change, drawer M06, review M12, success M13.
- **M4 AI mode**: `logic/aiMachine.ts` pure reducer (TDD first), TTS via expo-speech, recording via expo-audio, upload to `/ai/interpret`, screens M07–M11 (speaking / listening / captured / re-ask / confirm), skip reading / switch to manual / undo / ask again.

### Web (shared: Mihir builds admin CRUD, Ravi builds results)
- **W1 Shell + auth** (Mihir): layout with sidebar (W02 chrome), login (W01, without offline/languages), protected routes, API client.
- **W2 Surveys list + builder + publish** (Mihir): W02 table + status tabs, W03 builder (question cards, type, options, required, section, correct answer, "Show only if" rule, live preview, logic panel), W04 publish dialog + version history.
- **W3 Results dashboard** (Ravi): W05 KPIs, per-question chart cards (donut / horizontal bar / stacked T-F-DK / dependency notes), filters, responses table + drawer, Export CSV.
- **W4 AI Analysis panel** (Ravi): W06 key findings, patterns, quality flags, regenerate / copy.

## Phase 2: Wave 2 (mockup extras)

> **Owners below are superseded by `docs/TASKS.md` §2.** Each X item is split into `-API` (Ravi) and `-Web` / `-Mobile` (Mihir) so nobody edits the other's files.

| ID | Item | Owner |
|---|---|---|
| X1 | Surveyors page W07 + create with assignments + reset password + Requests tab | Mihir (web) + Ravi (API) |
| X2 | Must-change-password flow (API + web + mobile screen) | Ravi (API + web), Mihir (mobile) |
| X3 | Request access form (W01) + API | Ravi |
| X4 | ⌘K command palette + `/search` | Mihir |
| X5 | Settings page + `/settings` (threshold read by mobile from `/mobile/config`) | Ravi |
| X6 | Builder hints ("Asked to ~64%") + publish diff | Mihir (web) + Ravi (API) |
| X7 | KPI week-over-week deltas | Ravi |
| X8 | Google SSO (or "coming soon" fallback) | Ravi |
| X9 | Mobile dark mode (M04-dark) via `useColorScheme` | Mihir |

## Testing strategy (what "done" means)

| Layer | Required tests |
|---|---|
| Backend unit | visibility (nested, equals/includes), value validation, code generator, results aggregation math, quality flags, prompt builder |
| Backend integration | each router via `TestClient`: happy path + 401/403/404/409/422; Gemini replaced by `fake_gemini` |
| Web | component tests for builder rule row, chart card data mapping, publish dialog; page tests with MSW for login → surveys → builder → publish and results |
| Mobile | `visibility.ts`, `aiMachine.ts` (accept / re-ask / confirm / undo / ask-again / skip / manual), mobile validator, screen tests for respondent form + question navigation with mocked API, speech, recorder |
| Manual demo script | §Demo below, on a real phone, before each `dev` to `main` merge |

## Demo script (acceptance)

1. Web: log in as admin, open the NABARD survey in the builder, add a question, publish as **v1.1 – demo**.
2. Mobile: log in as `anita.sharma`, enter code **SRV-NAB1**, fill in Ramesh Kumar / 9876543210 / consent, then Proceed.
3. Turn on **AI mode** and answer Q1 by voice ("yes, some NGO people came once"): Q2 appears (dependent). Mumble twice on Q3 to get the re-ask then the confirm sheet.
4. Answer Q5 = No: Q6–Q8 are skipped. Review, then Submit, then the success screen shows a response ID.
5. Web: the Results page shows the new response, the AI-captured %, and the confirm count. Export CSV. Click **AI Analysis**.
