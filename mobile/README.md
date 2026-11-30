# Survey mobile

Expo (TypeScript) app with expo-router. Screens live in `app/`, shared code in `src/` (design tokens in `src/theme.ts`).

## Run

```bash
cd mobile
npm install
cp .env.example .env   # set EXPO_PUBLIC_API_URL to http://<your LAN IP>:8000/api
npx expo start
```

Scan the QR code with Expo Go. The phone and the computer must be on the same Wi-Fi network.

## Test

```bash
npm test             # jest-expo + React Native Testing Library
npx tsc --noEmit     # typecheck
```

Never put the Gemini key in this app. All AI calls go through the backend.
