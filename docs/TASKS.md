# Survey-app — Task Board

**Owners:** Ravi (backend, web results/analysis/settings) · Mihir (mobile, web admin CRUD) · **Reviewer: Shreya** (every PR)
**Flow:** branch from `dev`, write the failing test, implement, open a PR into `dev`, Shreya + the other dev review, squash merge.
**Status:** ☐ todo · ◐ in progress · ☑ merged. Update this file in your PR.

## Phase 0: Setup

| ID | Task | Owner | Branch | Done when |
|---|---|---|---|---|
| S0.1 | Create GitHub repo `Survey-app`, push `main`, create `dev`, branch protection (PR + 1 review + CI) | Ravi | `main` | Repo live, Mihir + Shreya invited |
| S0.2 | Backend scaffold: FastAPI, `/api/health`, settings, pytest conftest (temp DB, client, `fake_gemini`) | Ravi | `chore/backend-scaffold` | `pytest` green in CI |
| S0.3 | Web scaffold: Vite React TS, Tailwind + shadcn (Inter, indigo tokens), router, Vitest + RTL + MSW | Mihir | `chore/web-scaffold` | `npm test` green in CI |
| S0.4 | Mobile scaffold: Expo TS + expo-router, theme tokens, jest-expo + RNTL | Mihir | `chore/mobile-scaffold` | `npm test` green, runs in Expo Go |
| S0.5 | CI workflow (3 jobs) + `docs/api-examples.json` | Ravi | `chore/ci` | PR checks show 3 green jobs |

## Phase 1: Wave 1 (core demo)

### Backend: Ravi
| ID | Task | Branch | Tests first | Depends |
|---|---|---|---|---|
| ☐ B1 | Models, DB init, seed (admin, 3 surveyors, NABARD v1.0 published + assigned) | `feat/backend-models-seed` | seed creates expected rows; constraints (unique code, unique answer per question) | S0.2 |
| ☐ B2 | Auth: login (remember), `/me`, `require_role` | `feat/backend-auth` | wrong password 401, surveyor on admin route 403, token expiry by remember flag | B1 |
| ☐ B3 | Surveys + versions: CRUD, code gen, questions PUT + validation, publish, new version | `feat/backend-surveys` | PUT on published → 409; condition referencing a later question → 422; publish needs a version name | B2 |
| ☐ B4 | Mobile endpoints + responses: assigned/active list, by-code, create (consent, mobile regex, public_id), upsert answer, submit, stats/today | `feat/backend-responses` | visibility unit tests; submit rejects missing required *visible* answers and ignores hidden; answer on submitted response → 409 | B3 |
| ☐ B5 | AI interpret: gemini wrapper, prompt builder, value validation, `POST /ai/interpret` | `feat/backend-ai-interpret` | prompt contains options; invalid option id → low confidence; multi returns ≥1; Gemini error → 502 | B4 |
| ☐ B6 | Results, responses table, CSV export, filters | `feat/backend-results` | aggregation counts/%; "asked to n" uses visible base; % correct; CSV header + row | B4 |
| ☐ B7 | AI analysis + quality flags | `feat/backend-ai-analysis` | flags (<2 min, confirmations per Q, duplicate mobiles); analysis stored + latest returned | B6 |

### Mobile: Mihir
| ID | Task | Screens | Branch | Tests first | Depends |
|---|---|---|---|---|---|
| ☐ M1 | API client + SecureStore token + login + guard | M01 | `feat/mobile-auth` | login form validation; token saved; 401 → logout | S0.4 |
| ☐ M2 | Select survey + respondent details | M02, M03 | `feat/mobile-survey-start` | mobile regex; consent required; code not found message | M1 |
| ☐ M3 | Question engine (manual): `visibility.ts`, one-question screen, drawer, review, success | M04, M05, M06, M12, M13 | `feat/mobile-questions` | visibility (nested, equals/includes, clear hidden); next skips hidden; required blocks Next | M2 |
| ☐ M4 | AI mode: `aiMachine.ts`, TTS, recording, upload, AI screens + controls | M07–M11 | `feat/mobile-ai-mode` | machine: accept ≥0.7, re-ask once, confirm after 2, undo, ask-again resets, skip, manual | M3, B5 |

### Web
| ID | Task | Screens | Owner | Branch | Tests first | Depends |
|---|---|---|---|---|---|---|
| ☐ W1 | App shell (sidebar, header, workspace label), login, protected routes, API client | W01, W02 chrome | Mihir | `feat/web-shell-auth` | login error shown; redirect when unauthenticated | S0.3 |
| ☐ W2 | Surveys list + builder + publish dialog + version history | W02, W03, W04 | Mihir | `feat/web-builder` | rule row only lists earlier questions; dependent card indented; publish requires a name; read-only when published | W1, B3 |
| ☐ W3 | Results dashboard: KPIs, chart cards, filters, responses table + drawer, Export CSV | W05 | Ravi | `feat/web-results` | data mapping per chart type; "Asked to x of y" note; source badges in drawer | W1, B6 |
| ☐ W4 | AI Analysis panel | W06 | Ravi | `feat/web-ai-analysis` | renders sections from JSON; loading + error states; regenerate calls POST | W3, B7 |

**Checkpoint:** the demo script in IMPLEMENTATION_PLAN passes, then a PR from `dev` to `main`, tag `v0.1-core`.

## Phase 2: Wave 2 (mockup extras): only after the checkpoint

| ID | Task | Owner | Branch |
|---|---|---|---|
| ☐ X1 | Surveyors page (W07): list, add with assignments, reset password, Requests tab | Mihir (web) · Ravi (API) | `feat/surveyors` |
| ☐ X2 | Must-change-password (API, web screen, mobile screen) | Ravi (API+web) · Mihir (mobile) | `feat/change-password` |
| ☐ X3 | Request access (W01 form + API) | Ravi | `feat/access-requests` |
| ☐ X4 | ⌘K command palette + `/search` | Mihir | `feat/web-command-palette` |
| ☐ X5 | Settings page + `/settings` + `/mobile/config` (confidence threshold) | Ravi | `feat/settings` |
| ☐ X6 | Builder "Asked to ~x%" hints + publish diff | Mihir (web) · Ravi (API) | `feat/builder-insights` |
| ☐ X7 | KPI week-over-week deltas | Ravi | `feat/results-deltas` |
| ☐ X8 | Google SSO (fallback "coming soon") | Ravi | `feat/sso` |
| ☐ X9 | Mobile dark mode | Mihir | `feat/mobile-dark` |

## Phase 3: Demo hardening (both)
| ID | Task | Owner |
|---|---|---|
| ☐ D1 | Seed ≈50 realistic responses so the charts look like the mockup | Ravi |
| ☐ D2 | Run the demo script on a real phone, fix blockers | Mihir |
| ☐ D3 | PR from `dev` to `main`, tag `v0.2-poc`, update README run steps | Ravi |

## Review checklist (Shreya)
- [ ] Tests were written first and cover the "Tests first" column; CI green
- [ ] Matches the mockup (layout, copy, colours) for the touched screens
- [ ] No Gemini key or calls outside `backend/`
- [ ] API change reflected in `docs/api-examples.json` / PROJECT_CONTEXT §9
- [ ] TASKS.md status updated
