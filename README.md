# Survey-app

AI-driven field survey POC.

- **Web app (admin):** build surveys with single-choice / multiple-choice and dependent questions, publish named versions, see results with charts, export CSV, and run **AI Analysis**.
- **Mobile app (surveyor):** pick a survey by code or from a list, capture respondent details, answer one question at a time, or switch on **AI mode**. In AI mode the app reads each question aloud, listens to the answer, and Gemini maps it to an option. It asks twice, then the surveyor confirms.

## Stack

| Part | Tech |
|---|---|
| Mobile | React Native + Expo (TypeScript), React Hook Form, expo-speech, expo-audio |
| Web | React (Vite + TS), shadcn/ui, Recharts, TanStack Query |
| Backend | FastAPI, SQLAlchemy, SQLite (Postgres later) |
| AI | Google Gemini (server-side only) |

## Repo layout

```
backend/   FastAPI API + tests
web/       Admin web app
mobile/    Expo surveyor app
docs/      Project context, plan, tasks, mockups
```

## Docs. Start here
- [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md): the spec (decisions, data model, API, AI mode, mockup mapping)
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md): phases, architecture, demo script
- [docs/TASKS.md](docs/TASKS.md): task board (Ravi / Mihir, reviewed by Shreya)
- [docs/mockups/](docs/mockups/): HTML source for each mockup screen

## Getting started

> These commands will work once the scaffolds are merged (tasks S0.2–S0.4).

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # add GEMINI_API_KEY
python -m app.seed
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000   # API docs: http://localhost:8000/docs

# Web
cd web && npm install && cp .env.example .env && npm run dev   # http://localhost:5173

# Mobile (phone with Expo Go on the same Wi-Fi)
cd mobile && npm install && cp .env.example .env   # set EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:8000/api
npx expo start
```

Demo logins (from the seed): admin `admin@survey.app` / `admin123` · surveyor `anita.sharma` / `survey123`

## Tests (TDD)

```bash
cd backend && pytest
cd web && npm test
cd mobile && npm test
```

## Git workflow

- `main`: protected and stable. Only merged from `dev` via a reviewed PR.
- `dev`: the integration branch.
- Feature branches come off `dev`: `feat/<area>-<short>`, `fix/…`, `chore/…`, then a PR into `dev`. It needs a review from Shreya and green CI.
- Conventional commits, e.g. `feat(backend): add publish endpoint`.
