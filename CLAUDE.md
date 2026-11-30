# CLAUDE.md

AI-driven survey POC. Monorepo: `backend/` (FastAPI + SQLite), `web/` (Vite React + shadcn), `mobile/` (Expo RN).

- **Read `docs/PROJECT_CONTEXT.md` first**. It holds every decision, the API contract, the data model, and the AI-mode state machine.
- Tasks: `docs/TASKS.md`. Plan: `docs/IMPLEMENTATION_PLAN.md`.
- TDD is mandatory: write the failing test first. Mock Gemini in all tests.
- Branch from `dev` (`feat/<area>-<short>`), PR into `dev`. Never commit to `main`.
- The Gemini key stays in `backend/.env`. Never call Gemini from web or mobile.
