# GridStars Game Day: notes for Claude Code

A companion app for a kids' football card game (Vite + React + TypeScript PWA, deployed by zip upload to Netlify, project "gridstars-gameday").

## Privacy (never break these)
- No accounts, sign-in, or personal names beyond the coach nicknames already in the app.
- All data stays in the device's localStorage. No server, no network calls beyond loading the app.
- No analytics, ads, tracking, crash reporting, or third-party SDKs/scripts/fonts/images of any kind. Don't add any dependency that phones home.

## Working rules
- Every number lives in `src/rules/rookie-v0.3.1.ts`; rule readings go in `RULES-NOTES.md`.
- The engine is event-sourced (setup + actions → replay). Saved games must keep replaying the same way.
- Run `npm test` and `npx tsc -b` before deploying; keep the README's test count current.
