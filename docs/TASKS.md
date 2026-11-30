# Survey-app — Task Split (conflict-free)

**Ravi** · **Mihir** · Reviewer: **Shreya** (every PR)
Live status is in **GitHub Issues** (labels `owner:ravi` / `owner:mihir`, milestones per phase). This file is the rulebook; don't edit it to update task status.

## 1. File ownership: the rule that prevents merge conflicts

Each path has **one owner**. You only edit files you own. If you need a change in someone else's file, ask them (or they open the PR).

| Path | Owner | Notes |
|---|---|---|
| `backend/**` | **Ravi** | All API, models, services, seed, backend tests |
| `docs/api-examples.json` | **Ravi** | The API contract samples frontends mock against |
| `.github/**` (CI, CODEOWNERS) | **Ravi** | |
| `mobile/**` | **Mihir** | The whole Expo app |
| `web/**` (everything except below) | **Mihir** | Shell, routing, layout, sidebar, `api/client.ts`, auth/login, surveys, builder, surveyors, ⌘K, change-password |
| `web/src/features/results/**` | **Ravi** | W05 results dashboard, KPI deltas |
| `web/src/features/analysis/**` | **Ravi** | W06 AI Analysis |
| `web/src/features/settings/**` | **Ravi** | Settings page |
| `docs/PROJECT_CONTEXT.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/TASKS.md`, `README.md` | Ravi | Mihir suggests changes in PR comments |

### Shared touch points (set up once, then frozen)
1. **Web routes**: in W1, Mihir creates `web/src/app/routes.tsx` with **every** route, pointing at placeholder files he creates once inside Ravi's folders: `features/results/ResultsPage.tsx`, `features/analysis/AnalysisPanel.tsx`, `features/settings/SettingsPage.tsx`. After that, Ravi owns those files and Mihir never touches them.
2. **Web dependencies + shadcn components**: S0.3 installs **all** packages and shadcn components up front (button, card, input, label, select, checkbox, switch, radio-group, badge, table, tabs, dialog, sheet, dropdown-menu, command, chart, tooltip, skeleton, sonner, separator, avatar, textarea). Nobody runs `npm install <pkg>` or `shadcn add` in a feature PR. If one is missing, Mihir adds it in a tiny `chore/web-deps` PR.
3. **Web API calls**: `web/src/api/client.ts` (fetch + JWT) belongs to Mihir. Ravi's calls go in `features/<his-feature>/api.ts` and import the client. They never edit it.
4. **Backend contract**: frontends read `docs/api-examples.json` + `/docs`. API changes go through Ravi's PR only.
5. **Lockfiles**: `package-lock.json` changes only in the owner's PRs (mobile → Mihir, web → Mihir's `chore/web-deps`).

### Git habits
- Branch from the latest `dev`: `git switch dev && git pull && git switch -c feat/<area>-<short>`.
- Before opening a PR: `git fetch && git rebase origin/dev`, then run the tests.
- Small PRs, squash merge, delete the branch after merging. Link the issue (`Closes #12`).

## 2. Who does what

### Ravi: backend + web results/analysis/settings + CI
| ID | Task |
|---|---|
| S0.1 | Repo, branches, protection, invites |
| S0.2 | Backend scaffold |
| S0.5 | CI workflow + `docs/api-examples.json` |
| B1–B7 | Models/seed · auth · surveys/versions · responses · AI interpret · results/CSV · AI analysis |
| W3, W4 | Results dashboard (W05) · AI Analysis (W06) |
| X1-API, X2-API, X3-API, X4-API, X6-API, X8-API | Backend for Wave 2 features |
| X5 | Settings (API + web page + `/mobile/config`) |
| X7 | KPI week-over-week deltas |
| D1, D3 | Demo seed data · final release PR + tag |

### Mihir: mobile + web admin
| ID | Task |
|---|---|
| S0.3, S0.4 | Web scaffold (all deps + shadcn) · mobile scaffold |
| M1–M4 | Mobile auth · survey start · question engine · AI mode |
| W1, W2 | Web shell/auth/routes · surveys list + builder + publish |
| X1-Web, X2-Web, X2-Mobile, X3-Web, X4-Web, X5-Mobile, X6-Web, X8-Web, X9 | Web/mobile UI for Wave 2 features |
| D2 | Real-phone demo run + fixes |

### How the two streams connect (no blocking)
- Mihir builds against `docs/api-examples.json` (mock with MSW on web, a mock fetch on mobile) and switches to the real API when Ravi's issue is merged.
- Ravi's web pages depend only on W1's routes and client, which merge early (W1 is first on Mihir's list after the scaffolds).

## 3. Order of work

| Phase | Ravi | Mihir |
|---|---|---|
| 0 · Setup | S0.1 → S0.2 → S0.5 | S0.3 → S0.4 |
| 1 · Core | B1 → B2 → B3 → B4 → B5 → B6 → B7 → W3 → W4 | W1 → M1 → M2 → M3 → W2 → M4 |
| ✔ Checkpoint | `dev` to `main` PR, tag `v0.1-core` | Demo script on a phone |
| 2 · Extras | X1/X2/X3/X4/X6/X8-API → X5 → X7 | X1-Web → X2-Web/Mobile → X3-Web → X4-Web → X6-Web → X5-Mobile → X8-Web → X9 |
| 3 · Hardening | D1 → D3 | D2 |

## 4. Review checklist (Shreya)
- [ ] Only files owned by the PR author are changed (see §1)
- [ ] Tests were written first and cover the issue's "Tests first" list; CI green
- [ ] Matches the mockup PNG for the touched screens (`docs/mockups/png/`)
- [ ] No Gemini key or Gemini calls outside `backend/`
- [ ] API change reflected in `docs/api-examples.json`
- [ ] PR body has `Closes #<issue>`
