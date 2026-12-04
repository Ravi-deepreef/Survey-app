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

### Prerequisites
- **Python 3.12+** (3.14 tested)
- **Node.js 22.12+** (the web tests use Vitest 5, which needs Node 22)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)
- An Android or iOS phone with **Expo Go**, on the **same Wi-Fi** as your laptop

### 1. Backend (http://localhost:8000, API docs at `/docs`)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate              # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                   # then set GEMINI_API_KEY and a random JWT_SECRET
python -m app.seed --demo              # admin, 3 surveyors, survey SRV-NAB1 + ~50 demo responses
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

- `python -m app.seed` (without `--demo`) seeds only the users and the survey. Use a fresh `survey.db` before `--demo`, because it adds its 50 responses on top of any existing ones.
- `--host 0.0.0.0` is required so the phone can reach the API over Wi-Fi.
- **Existing database (e.g. the demo server after a redeploy):** run `python -m app.seed` once (no `--demo`) to add any missing demo users and publish SRV-NAB1 **v1.1** with the open-ended Q9. It keeps all existing data. Restarting the backend upgrades an old database so it accepts open-ended questions.

### 2. Web admin (http://localhost:5173)

```bash
cd web
npm install
cp .env.example .env                   # VITE_API_URL defaults to http://localhost:8000/api
npm run dev
```

### 3. Mobile surveyor app (Expo Go)

```bash
cd mobile
npm install
cp .env.example .env                   # set EXPO_PUBLIC_API_URL=http://<your-laptop-LAN-IP>:8000/api
npx expo start --lan
```

Open Expo Go on the phone and scan the QR code, or enter `exp://<your-laptop-LAN-IP>:8081`.

- Find your LAN IP with `ipconfig` (Windows) or `ipconfig getifaddr en0` (macOS) and use the Wi-Fi adapter's IPv4 address.
- **If you change Wi-Fi, your IP changes.** Update `mobile/.env`, then restart with `npx expo start --lan --clear`.

### Demo logins (from the seed)

| Role | Username | Password | Where |
|---|---|---|---|
| Admin | `admin@survey.app` | `admin123` | Web |
| Surveyor | `anita.sharma` (also `rahul.verma`, `priya.nair`) | `survey123` | Mobile |
| Surveyor (Hindi) | `सुनीता` (name सुनीता देवी; type it with a Hindi keyboard) | `survey123` | Mobile |

Survey code: **`SRV-NAB1`**. The demo script is in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md#demo-script-acceptance).

### Troubleshooting

| Symptom | Fix |
|---|---|
| AI mode / AI Analysis shows "AI service unavailable" | Run the backend check below to see the real Gemini error. |
| Gemini `429 RESOURCE_EXHAUSTED` | Free-tier daily quota is used up (about 20 requests/day per model; each spoken answer is 1 request). Wait for the reset, switch `GEMINI_MODEL`, or enable billing. |
| Gemini `404 … no longer available to new users` | Your key can't use that model. Set `GEMINI_MODEL` to a current one (default `gemini-3.5-flash-lite`). |
| Gemini `503 UNAVAILABLE` | The model is overloaded. Retry later or use another model. |
| Phone can't connect / login spins | Phone and laptop must be on the same Wi-Fi, `EXPO_PUBLIC_API_URL` must use the current LAN IP, and Windows Firewall must allow Python on port 8000. |

Backend check for Gemini (run in `backend/` with the venv active):

```bash
python -c "from app.config import Settings; from app.services.gemini import GeminiClient as G; s=Settings(); print(G(s.gemini_api_key, s.gemini_model).analyze(prompt='Return {\"ok\": true}', schema={'type':'object','properties':{'ok':{'type':'boolean'}}}))"
```

## Tests (TDD)

```bash
cd backend && pytest                 # API + services (Gemini is always faked)
cd web && npm test -- --run          # Vitest + Testing Library + MSW
cd mobile && npm test                # jest-expo + React Native Testing Library
```

CI runs all three on every PR into `dev` and `main`.

## Git workflow

- `main`: protected and stable. Only merged from `dev` via a reviewed PR, and **only with Udit's approval**.
- `dev`: the integration branch (the default branch).
- Feature branches come off `dev`: `feat/<area>-<short>`, `fix/…`, `chore/…`, then a PR into `dev`. It needs 1 approval (Mihir or Shreya) and green CI.
- Conventional commits, e.g. `feat(backend): add publish endpoint`.
