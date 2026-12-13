# GEMINI.md — Biblioteka Agaty

## Architecture & Hosting
- **Frontend**: Vite + React 19 + TypeScript + Tailwind CSS v4 (`src/`).
- **Static Host / Permanent URL (DO NOT CHANGE)**: GitHub Pages at `https://rayito12.github.io/biblioteka-agaty/` built via `.github/workflows/deploy.yml` on pushes to `main`.
- **Cloud Auth & Sync**: Firebase Auth (Google with iOS redirect fallback + Email/Password + password reset) and Cloud Firestore (`src/lib/firebase.ts`, `src/lib/firestoreSync.ts`) with multi-tab IndexedDB persistence (`persistentLocalCache` + `persistentMultipleTabManager`), `localStorage` fallback (`biblioteka_agaty_state_v1`), automatic local/legacy → Firestore merge, one-click legacy-code import, and legacy Cloudflare Worker vault sync (`https://biblioteka-agaty-sync.fl400.workers.dev/api/sync`) preserved in `SyncModal.tsx`.
- **Offline PWA**: `public/manifest.webmanifest`, icons, `public/sw.js` (`biblioteka-agaty-v6`: Network-First HTML, Stale-While-Revalidate static assets), with zero-click auto-updates in `src/main.tsx`.

## Permanent Deployment & Environment Variables
- **Deploy Command**: Push cleanly to `main` (`git push origin main`) to trigger GitHub Pages deployment via `.github/workflows/deploy.yml`, which injects public `VITE_FIREBASE_*` repository variables (`vars.VITE_FIREBASE_*`) into `npm run build`.
- **Local Dev**: `.env.local` holds `VITE_FIREBASE_*` and is strictly ignored by `.gitignore` (`git check-ignore -v .env.local`). `.env.local.example` holds blank keys and is tracked.

## Firebase & Security Rules
- **Firebase Project**: `antigravity-ai-cockpit` (Firestore `(default)` in `eur3`, `firestore.rules`, `firebase.json`).
- **Security Rules**: Only `request.auth != null && request.auth.uid == userId` can read/write `users/{userId}/{document=**}`; all other paths are denied.
- **Biblioteka Agaty Path**: `users/{uid}/bibliotekaAgaty/state` (`books`, `goals`, `updatedAt`).
- **Deploy Rules**: `firebase deploy --only firestore:rules --project antigravity-ai-cockpit`.
