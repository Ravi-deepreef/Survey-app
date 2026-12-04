# Survey-app — Project Context (Knowledge Doc)

> Single source of truth for the AI-Driven Survey POC. Read this before writing code.
> Team: **Ravi** + **Mihir** (developers) · **Shreya** (reviewer)
> Deadline: **working POC today (2026-11-30), 18:00**

---

## 1. Problem statement

Field surveys (example: NABARD Rural Financial Inclusion Survey, see `TTS and STT Prototype.docx`) are long, read aloud by a surveyor, and answered verbally by a respondent. We are building a POC of an **AI-driven survey system**:

- A **web app** where an admin builds surveys, publishes them, and analyses results.
- A **mobile app** where a surveyor fills surveys — manually, or in **AI mode** where the app speaks each question, listens to the spoken answer, and records the matching answer automatically.

## 2. Goal of the POC

A **working end-to-end demo**:

1. The admin logs in on the web, creates a survey with questions (including conditional ones), and publishes it.
2. The surveyor logs in on mobile, picks the survey, enters the respondent's details, and completes it in AI mode.
3. The admin sees the results on a dashboard with charts, exports CSV, and clicks **AI Analysis**.

### Non-goals (POC)
Offline mode · multiple languages (English only) · audio storage · consent flow · multiple admin roles · survey assignment per surveyor · Postgres · deployment · PDF export.

## 3. Decisions log

| # | Topic | Decision |
|---|---|---|
| 1 | Language | English only |
| 2 | Connectivity | Online required. Offline comes later |
| 3 | AI provider | **Google Gemini** (via backend only; the key never ships to clients) |
| 4 | Low confidence | AI asks **twice**. After the 2nd failure, the **surveyor confirms** manually |
| 5 | Mobile | React Native + **Expo** (TypeScript), **React Hook Form** |
| 5 | Web | **React** (Vite + TS) + **shadcn/ui** (+ shadcn charts / Recharts) |
| 5 | Backend | **FastAPI** (Python), SQLAlchemy, **SQLite** (Postgres later) |
| 6 | Users | One **admin** role + **surveyor** login |
| 7 | Audio / consent | Audio is **not stored**. Consent is a single checkbox on the respondent screen (mock M03) |
| 8 | Versioning | Each published version has a **version name** |
| 9 | Repo | **One monorepo**: `Survey-app` |
| 10 | TTS | `expo-speech` (on-device) |
| 11 | STT + answer mapping | Audio is sent to FastAPI, and **one Gemini call** transcribes it and maps it to the answer with a confidence score |
| 12 | Survey code | Auto-generated (`SRV-XXXX`). The admin can edit it |
| 13 | Published versions | Immutable. Editing creates a new draft version |
| 14 | Dependent questions | Nested to any depth. Conditions are `equals` / `includes` |
| 15 | Partial progress | Each answer is saved to the server as it is given. Submitted responses are locked |
| 16 | Mobile number | Indian 10-digit: `^[6-9]\d{9}$` |
| 17 | Export | CSV (P0), XLSX (P1) |
| 18 | AI Analysis | Aggregated results go to Gemini. The analysis is saved and shown as markdown |
| 19 | Run target | Local: backend on LAN IP, web on localhost, phone on Expo Go over the same Wi-Fi |
| 20 | Tests | pytest · Vitest + React Testing Library · Jest (jest-expo) + RN Testing Library |
| 22 | UI source of truth | **The Claude Design mockups (§18). Build to match them.** Where the mockups and this doc differ, §18 lists the resolution |
| 21 | Question types | **POC: only `single_choice` and `multi_choice` (MCQ)**. Dependent questions are still supported. Text / number / grid / "other-specify" come later |

## 4. Users & roles

| Role | Where | Can |
|---|---|---|
| `admin` | Web | Manage surveys, versions, questions, surveyors, and view results / analysis / export |
| `surveyor` | Mobile | Log in, list active surveys, fill responses |

Auth: username + password returns a **JWT** (Bearer). The admin is seeded from env. Surveyors are created by the admin (API is P0, web UI is P1. A seed script creates `surveyor1`).

## 5. User flows

### 5.1 Mobile (surveyor)
1. **Login**
2. **Select survey**: enter a survey code **or** pick from the dropdown of active surveys. Show the title + version name to confirm.
3. **Respondent details**: name (required), mobile (10-digit validated). Tap **Proceed** to create a response (`in_progress`).
4. **Intro screen**: show the intro script. In AI mode it is read aloud.
5. **Question screen**
   - Exactly **one question** is visible. Progress shows "Q 3 of 12".
   - **Prev / Next** buttons. Next is blocked if a required question is unanswered.
   - **Hamburger drawer** lists all *visible* questions with status (answered ✓ / pending •). Tap one to jump to it.
   - **AI mode toggle** in the header (see §8).
   - Hidden (unmet-condition) questions are skipped automatically. Their stale answers are cleared.
6. **Review & Submit**: list of answers, then **Submit** (locks the response).
7. **Done**: shows "Start new respondent" or "Change survey".

### 5.2 Web (admin)
1. **Login**
2. **Surveys list**: title, code, status, latest version, response count, and a **+ New survey** button.
3. **Survey builder** (current draft version)
   - Survey meta: title, description, intro script, code.
   - Question list (drag or up/down to reorder). Each question has: text, type, required, options, an "Allow other (specify)" option, and **Show only if** (parent question + operator + option).
   - **Preview** panel (P1).
   - **Publish** asks for a version name (e.g. `v1.0 – initial`).
   - **New version** clones the latest published version into a draft.
   - Status: draft → active → closed.
4. **Surveyors** page (P1 UI): list and create surveyors.
5. **Results dashboard** (§10).

## 6. Question types

**POC scope: only these two types.**

| Type | Example from the doc | Answer `value` shape |
|---|---|---|
| `single_choice` | Yes / No · True / False / Don't know | `{"option_id": "o1"}` |
| `multi_choice` (MCQ) | "Who organized… (multiple allowed)" | `{"option_ids": ["o1","o3"]}` |
| `open_text` (open-ended) | "What did you use your last loan for?" | `{"text": "Seeds and fertilizer"}` |

`open_text` has `options: []`, no correct answer, and can't be a condition parent. Text is trimmed, 1–1000 characters. In AI mode the Gemini transcript is the answer. Results list the latest 50 answers (`text_answers`); the CSV cell holds the text.

Later: `number`, `number`, `grid`, "Other (specify)". A grid is entered as consecutive `single_choice` questions. Options are `[{id, label}]`.

### Conditional (dependent) questions
```json
"condition": { "question_id": 12, "operator": "equals",   "option_id": "o1" }
"condition": { "question_id": 12, "operator": "includes", "option_id": "o4" }
```
A question is **visible** if it has no condition, **or** its parent is visible **and** the parent's answer meets the condition (`equals` for single choice, `includes` for multi choice). This logic is implemented in mobile (`visibility.ts`) and validated again in the backend on submit. **Unit-test it heavily.**

## 7. Data model (SQLite via SQLAlchemy)

```
users            id, username (uniq; admin uses an email as username), name, region, password_hash,
                 role[admin|surveyor], must_change_password(bool), last_active_at, created_at
access_requests  id, name, email, note, status[pending|approved|rejected], created_at
settings         key (PK), value   -- workspace_name, workspace_region, confidence_threshold, gemini_model
survey_assignments  surveyor_id→users, survey_id→surveys  (PK both)  -- mock W07: per-surveyor surveys
surveys          id, code (uniq), title, description, intro_script, status[draft|active|closed], created_at
survey_versions  id, survey_id→surveys, version_number, version_name, status[draft|published],
                 published_at, created_at
questions        id, version_id→survey_versions, position, text, type, required(bool),
                 options JSON [{id, label}], condition JSON | null, help_text,
                 section (e.g. "Financial knowledge"), correct_option_id | null  -- mock M05/W05
responses        id, version_id→survey_versions, surveyor_id→users, respondent_name,
                 respondent_mobile, consent(bool), status[in_progress|submitted], ai_mode_used(bool),
                 public_id ("R-0249"), started_at, submitted_at
answers          id, response_id→responses, question_id→questions, value JSON,
                 source[manual|ai|ai_confirmed], transcript, confidence, attempts, updated_at
                 UNIQUE(response_id, question_id)
analyses         id, survey_id, version_id | null, content_md, created_by, created_at
```

Versioning rules:
- One `draft` version per survey at most. Only drafts are editable.
- Publishing sets `status=published`, `published_at`, and requires a `version_name`.
- Mobile always loads the **latest published** version. A response stays tied to its `version_id`.
- A survey is visible on mobile only when `surveys.status == active` and it has a published version.

## 8. AI mode (core feature)

### 8.1 Pipeline
```
[Mobile] expo-speech speaks question + options
   ↓
[Mobile] expo-audio records answer (tap-to-stop or silence/timeout ~8s)
   ↓  multipart POST /ai/interpret  (audio file + question_id)
[Backend] Gemini (audio + question JSON + output schema) → structured JSON
   ↓
[Mobile] decide: accept / re-ask / surveyor confirm
```

### 8.2 Gemini contract
- SDK: `google-genai` (Python). Model from env `GEMINI_MODEL` (default `gemini-3.5-flash-lite`; new API keys can no longer use `gemini-2.5-flash`).
- Structured output (`response_mime_type="application/json"` + response schema):
```json
{
  "transcript": "yes some NGO people told us once",
  "value": {"option_id": "o1"},        // same shape as §6, or null
  "confidence": 0.92,                   // 0..1
  "needs_clarification": false,
  "reason": "Respondent clearly said yes"
}
```
- The prompt includes: question text, type, options (id + label), the instruction to map synonyms ("yeah/sure/correct" → Yes), to allow several options for `multi_choice` ("NGOs and the bank" → two ids), to never invent an option, and to return `value=null` + `needs_clarification=true` if unclear.
- The backend validates `value` against the question (the option ids exist, single choice has exactly one, multi choice has at least one). An invalid value is treated as low confidence.
- `GEMINI_API_KEY` lives only in `backend/.env`. Tests **mock** the Gemini client.

### 8.3 Per-question state machine (mobile)
```
SPEAKING → LISTENING → PROCESSING
  ├─ confidence ≥ 0.7 & valid value → ACCEPTED: save answer (source=ai),
  │      speak "Got it: <label>", auto-advance after ~1s
  └─ else attempts += 1
        ├─ attempts < 2 → RE-ASK: speak "Sorry, could you repeat?" → SPEAKING
        └─ attempts == 2 → SURVEYOR_CONFIRM: show transcript + AI best guess pre-filled;
               surveyor confirms/edits → save (source=ai_confirmed) → next
```
- The surveyor can **pause** AI mode at any time, or override any answer manually (source becomes `manual`).
- The state machine is a pure reducer (`aiModeMachine.ts`), so it can be **unit tested without audio**.
- Constants: `CONFIDENCE_THRESHOLD = 0.7`, `MAX_ATTEMPTS = 2`.

## 9. API (FastAPI, prefix `/api`)

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/auth/login` | any | `{username, password, remember}` → `{access_token, user}` |
| GET | `/auth/me` | any | Current user |
| POST | `/auth/change-password` | any | `{old_password, new_password}` → clears `must_change_password` |
| POST | `/auth/google` | public | `{id_token}` → token, only for admin emails already in `users` |
| POST | `/access-requests` | public | Request access (W01) |
| GET / PATCH | `/access-requests[/{id}]` | admin | List / approve or reject |
| POST | `/users/{id}/reset-password` | admin | Returns a temporary password and sets `must_change_password` |
| GET / PUT | `/settings` | admin | Workspace name/region, confidence threshold, Gemini model |
| GET | `/search?q=` | admin | ⌘K: surveys + surveyors |
| GET | `/versions/{id}/diff` | admin | Draft vs latest published (W04) |
| GET / POST | `/users` | admin | List (with response counts and last active) / create surveyors `{name, username, password, region, survey_ids[]}` |
| PUT | `/users/{id}/assignments` | admin | `{survey_ids[]}` |
| GET | `/mobile/stats/today` | surveyor | `{responses_today}` (mock M13) |
| GET / POST | `/surveys` | admin | List / create survey (creates a draft v1) |
| GET / PATCH | `/surveys/{id}` | admin | Detail (with versions) / update meta & status |
| POST | `/surveys/{id}/versions` | admin | New draft cloned from latest published |
| GET | `/versions/{id}` | admin | Version + questions |
| PUT | `/versions/{id}/questions` | admin | Replace full question list (draft only) |
| POST | `/versions/{id}/publish` | admin | `{version_name}` publishes the draft |
| GET | `/mobile/surveys` | surveyor | Assigned + active surveys (id, code, title, version_name, question_count) |
| GET | `/mobile/surveys/by-code/{code}` | surveyor | Latest published version + questions |
| POST | `/responses` | surveyor | `{version_id, respondent_name, respondent_mobile}` |
| GET | `/responses/{id}` | surveyor | Response + answers (resume) |
| PUT | `/responses/{id}/answers/{question_id}` | surveyor | Upsert answer |
| POST | `/responses/{id}/submit` | surveyor | Validate required + visibility, then lock |
| POST | `/ai/interpret` | surveyor | multipart `audio`, `question_id` → §8.2 JSON |
| GET | `/surveys/{id}/results?version_id=` | admin | KPIs + per-question aggregates |
| GET | `/surveys/{id}/responses` | admin | Responses table (paged) |
| GET | `/surveys/{id}/export.csv` | admin | CSV (one row per response, one column per question) |
| POST / GET | `/surveys/{id}/analysis` | admin | Generate / get latest AI analysis |

FastAPI auto-docs at `/docs` are the living contract. Errors use `{"detail": "..."}` with proper status codes (401/403/404/409/422).

## 10. Results dashboard (web)

```
┌ Survey: NABARD XIII · Version [All ▾] · Date range ─────── [Export CSV] [✨ AI Analysis] ┐
│ [Total responses] [Completed %] [Avg duration] [AI-captured %] [Surveyor confirmations] │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ Per-question cards (grid):                                                               │
│   single_choice → bar / donut      multi_choice → horizontal bar (% of respondents)      │
│   dependent Q → note "shown to 34 of 80 (said Yes to Q1)"                                │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ Responses table: respondent · surveyor · version · status · AI% · submitted at → drawer │
│   drawer: each answer + source badge (AI / AI-confirmed / Manual) + transcript           │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ AI Analysis panel: key findings · notable patterns · free-text themes · data-quality     │
│   flags (very fast interviews, many low-confidence answers) · generated-at timestamp     │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

## 11. Repo structure

```
Survey-app/
├── README.md
├── CLAUDE.md                 # pointers for AI assistants
├── docs/
│   ├── PROJECT_CONTEXT.md    # this file
│   ├── IMPLEMENTATION_PLAN.md
│   └── TASKS.md
├── backend/                  # FastAPI
│   ├── app/ (main.py, config.py, db.py, models/, schemas/, routers/, services/{gemini,results,visibility}.py, seed.py)
│   ├── tests/ (unit/, integration/)
│   ├── pyproject.toml / requirements.txt
│   └── .env.example
├── web/                      # Vite + React + TS + shadcn
│   └── src/ (api/, pages/, components/, features/{builder,results,auth}/, __tests__)
└── mobile/                   # Expo + RN + TS
    └── src/ (api/, screens/, components/, logic/{visibility,aiModeMachine}.ts, hooks/, __tests__)
```

## 12. Git workflow

- `main`: protected, never committed to directly. It only receives merges from `dev` after review.
- `dev`: the integration branch.
- Feature branches come off `dev`: `feat/<area>-<short>` · `fix/...` · `test/...` · `chore/...`
  e.g. `feat/backend-auth`, `feat/mobile-ai-mode`.
- PR into `dev`, reviewed by the teammate + **Shreya**, then squash merge. `dev` goes to `main` via PR when a milestone is green.
- Conventional commits: `feat(backend): add survey publish endpoint`.
- PR must include: what/why, test evidence, and screenshots for UI.

## 13. Testing (TDD)

Red → Green → Refactor. Write the failing test first, in the same PR as the code.

| Layer | Unit | Integration |
|---|---|---|
| Backend | services (visibility, results aggregation, Gemini response validation, code generation) | API tests via FastAPI `TestClient` + temp SQLite; Gemini **mocked** |
| Web | components/hooks (Vitest + RTL) | page flows with mocked API (MSW) |
| Mobile | `visibility.ts`, `aiModeMachine.ts`, validators (Jest) | screens with RNTL + mocked API / speech / recorder |

Must-have test cases:
- Conditional visibility (nested, equals/includes, hidden answers cleared)
- AI state machine: accept, re-ask once, surveyor confirm after 2 failures
- Publish makes the version immutable (PUT questions → 409)
- Submit rejects missing required *visible* answers and ignores hidden ones
- Results aggregation counts and percentages
- Auth: surveyor cannot hit admin routes (403)

Commands: `pytest` · `npm test` (web) · `npm test` (mobile).

## 14. Environment

```
backend/.env
  DATABASE_URL=sqlite:///./survey.db
  JWT_SECRET=change-me
  ADMIN_USERNAME=admin
  ADMIN_PASSWORD=admin123
  GEMINI_API_KEY=...
  GEMINI_MODEL=gemini-3.5-flash-lite
  CORS_ORIGINS=http://localhost:5173
  GOOGLE_CLIENT_ID=...            # SSO (optional; button falls back to "coming soon")
  WORKSPACE_NAME=NABARD Field Pilot
  WORKSPACE_REGION=Odisha
web/.env      VITE_API_URL=http://localhost:8000/api
mobile/.env   EXPO_PUBLIC_API_URL=http://<LAN-IP>:8000/api
```

## 15. Demo seed data

`python -m app.seed` creates the admin, `surveyor1 / survey123`, and an **active** survey `SRV-NAB1` "NABARD – Financial Knowledge (Section XIII)" with:
1. Exposed to financial awareness sessions in the past 3 years? (single: Yes/No)
2. ↳ if Q1=Yes: Who organized? (multi: NGOs, Financial literacy centres, Banks/co-ops/MFIs, Govt agencies, School/College, Any other)
3. High risk = high return: True/False/Don't know (single)
4. High inflation = cost of living rises rapidly: True/False/Don't know (single)
5. Was any loan taken in kind? (single: Yes/No)
6. ↳ if Q5=Yes: Nature of the loan (multi: Fertilizers, Seeds, Livestock feed, Farm equipment, Any other)
7. ↳ if Q5=Yes: Amount of the loan (single: < ₹10k, ₹10k–50k, ₹50k–1L, > ₹1L)
8. ↳ if Q5=Yes: Repayment mode (single: Share in output, Cash, Labour, Any other)

Those 8 are version **v1.0 – initial**. The seed also publishes **v1.1 – open question**: the same 8 plus
9. What did you use your last loan for? (open_text, section "Your views", asked to everyone)

Re-running `python -m app.seed` on an existing database adds v1.1 if it is missing (it skips while a draft exists). Demo responses (`--demo`) go into v1.0.

## 16. Priorities for today

- **P0 (demo blockers):** auth · survey CRUD + questions + conditional + publish with version name · mobile flow (select, respondent, one-question, drawer, submit) · AI mode with ask-twice → confirm · results KPIs + per-question charts + responses table · CSV export · AI Analysis.
- **P1 (if time):** surveyor management UI · builder preview · XLSX export · resume in-progress responses on mobile · date filters.
- **Later:** offline sync, Postgres, multilingual, audio storage + consent, deployment.

## 18. Mockups (UI source of truth)

- **Canvas:** https://claude.ai/artifact/FvSieyLSmCw6Jc61w4Bbxt (ask Ravi for access if needed)
- **PNG exports (quickest to view):** `docs/mockups/png/` (e.g. `W05-Results-dashboard.png`). These still show "Works offline" / "6 languages"; leave those out of the build (see the table below).
- **Local copies:** `docs/mockups/project/*.dc.html` (the HTML source for each screen. Copy colours, spacing and copy text from here. They need the canvas runtime to render, so open the canvas link to see them.)
- **Design tokens:** Inter font · page background `#F8FAFC` · text `#18181B` / `#3F3F46` / `#52525B` · border `#E4E4E7` · primary `#4F46E5` (hover `#4338CA`, tint `#EEF2FF`, ring `rgba(79,70,229,.15)`) · success `#16A34A` · warning amber · cards radius 16–20 px · buttons 56 px tall, radius 14 px · mobile frame 393×852 · web 1440 with left sidebar.

| Screen | File | Built in |
|---|---|---|
| M01 Login | `Main.dc.html` | mobile |
| M02 Select survey (code + active list) | `M02-select-survey` | mobile |
| M03 Respondent details + intro script | `M03-respondent` | mobile |
| M04 Question – multi (+ dark mode) | `M04-question-multi(-dark)` | mobile |
| M05 Question – single | `M05-question-single` | mobile |
| M06 Question drawer | `M06-drawer` | mobile |
| M07–M11 AI: speaking / listening / captured / re-ask / confirm | `M07`…`M11` | mobile |
| M12 Review & submit · M13 Success | `M12-review`, `M13-success` | mobile |
| W01 Admin login · W02 Surveys list | `W01`, `W02` | web |
| W03 Builder (+ live preview, logic panel) · W04 Publish + version history | `W03`, `W04` | web |
| W05 Results · W06 AI Analysis · W07 Surveyors | `W05`, `W06`, `W07` | web |

### Where the mockups differ from earlier decisions (resolved: follow the mockups)
| Mockup shows | Resolution for the POC |
|---|---|
| M03 "Respondent agreed to take part" checkbox | **Build it.** Required to proceed. Stored as `responses.consent`. Still no audio storage. |
| M05 / W05 question "section" label and filter chips (Financial awareness / Knowledge / Credit in kind) | Add `questions.section`. |
| W05 "Correct: True" on knowledge questions | Add optional `questions.correct_option_id`. The results card shows "% answered correctly". |
| W07 "Assigned surveys" per surveyor | Add `survey_assignments`. Mobile lists only **assigned + active** surveys. A code can open any assigned survey. |
| W07 surveyor "region" (Khordha) | Add `users.region`. |
| W01 email login | The admin username is an email (e.g. `admin@survey.app`). |
| M07 "Skip reading" / "Switch to manual" · M09 "Undo / Change" · M11 "Ask again" | **Build them**: Skip goes straight to LISTENING · Switch to manual turns AI mode off · Undo clears the answer and re-asks · Ask again resets attempts to 0. |
| M12 duration, M13 "Response ID R-0249" + "Today: 7 responses collected" | Compute from `started_at` / `submitted_at`. Add `public_id`. Add `GET /mobile/stats/today`. |
| W05 KPI deltas ("+32 this week") and version / date / surveyor filters | Build them (simple SQL on `submitted_at`). |
| W06 Patterns + data-quality flags | The backend computes the flags (interviews under 2 min, confirmation count per question, duplicate mobiles) and sends them to Gemini with the aggregates. Gemini returns `{key_findings[], patterns[], quality_flags[]}` as JSON and the web app renders the sections. |
| W03 "Asked to ~64% in v1.0" hints · W04 "Changes since v1.0" diff | **Build them.** Hints come from the latest published version's results. The diff compares draft and published questions by position (added / edited / removed / +options). |
| **Hidden:** "Works offline" (M01, W01), "6 languages" (W01) | **Remove from the UI.** Not part of the POC. |
| Forgot password (M01, W01) | Opens a dialog: "Contact your admin". The admin resets it from W07 with a **Reset password** action that generates a temporary password. |
| "Require password change on first sign-in" (W07) | Build it: `users.must_change_password`. After login, the app shows a Change password screen (mobile + web) and `POST /auth/change-password`. |
| Remember me (W01) | Checked gives a 7-day token, unchecked gives 8 hours. Stored in localStorage vs sessionStorage. |
| Request access (W01) | Form (name, email, note) → `access_requests` table → listed for the admin on W07 in a "Requests" tab. |
| Continue with SSO (W01) | **Google sign-in** for admins whose email is already in `users` (Google ID token verified in the backend). If time runs out, the button shows "SSO coming soon". |
| ⌘K search (web) | Command palette (shadcn `Command`): jump to a survey, surveyor or page. |
| Workspace switcher ("NABARD Field Pilot · Odisha") | One workspace. Name + region set from env/settings. Shown, no switching. |
| Help & docs · Settings (web) | Help opens the README on GitHub. Settings page: workspace name, Gemini model, AI confidence threshold (default 0.7), and admin password change. |
| M05 "Answer saved on this device" | The copy says **"Answer saved"** (it's saved to the server, there's no offline mode). |

## 17. Glossary
- **Surveyor**: the field person operating the mobile app.
- **Respondent**: the person being interviewed (name + mobile captured, no login).
- **Version**: a frozen, named snapshot of a survey's questions.
- **AI-confirmed**: an answer where the AI failed twice and the surveyor confirmed it.
