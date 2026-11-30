# web: Survey admin (Vite + React + TS + shadcn/ui)

```bash
cp .env.example .env   # VITE_API_URL=http://localhost:8000/api
npm install
npm run dev            # http://localhost:5173
npm test               # Vitest + React Testing Library + MSW
npm run build          # type-check + production build
```

## Layout
- `src/components/ui/`: shadcn components (generated; all installed up front in S0.3)
- `src/lib/utils.ts`: `cn()` helper
- `src/test/setup.ts`: jest-dom matchers + MSW server (unhandled requests fail the test)
- `src/test/msw/handlers.ts`: default API mocks, shaped like `docs/api-examples.json`
- `src/index.css`: Tailwind v4 + theme tokens from the mockups (Inter, primary `#4F46E5`)

## Rules (see `docs/TASKS.md` §1)
- Don't run `npm install <pkg>` or `shadcn add` in feature PRs. Missing deps go in a `chore/web-deps` PR (Mihir).
- `src/features/results|analysis|settings/**` are Ravi's; everything else in `web/` is Mihir's.
