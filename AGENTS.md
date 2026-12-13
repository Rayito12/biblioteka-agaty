# AGENTS.md — Biblioteka Agaty

## Architecture Overview
- **Frontend**: Vite + React 19 + TypeScript + Tailwind CSS v4 (`src/`).
- **Static Host / Permanent URL (DO NOT CHANGE)**: GitHub Pages at `https://rayito12.github.io/biblioteka-agaty/` built via `.github/workflows/deploy.yml` on pushes to `main`.
- **Primary Cloud Auth & Cross-Device Sync**: Firebase Auth (Google Sign-In with iOS redirect fallback + Email/Password + password reset) and Cloud Firestore (`src/lib/firebase.ts`, `src/lib/firestoreSync.ts`), with multi-tab IndexedDB offline persistence (`persistentLocalCache` + `persistentMultipleTabManager`), `localStorage` offline fallback (`biblioteka_agaty_state_v1`), automatic local/legacy → Firestore merge on sign-in, one-click legacy-code import, and legacy Cloudflare Worker vault sync (`https://biblioteka-agaty-sync.fl400.workers.dev/api/sync`) preserved in `SyncModal.tsx`.
- **Offline PWA**: `public/manifest.webmanifest`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`, `public/sw.js` (`biblioteka-agaty-v6`: Network-First for HTML, Stale-While-Revalidate for static assets, automatic zero-click SW updates in `src/main.tsx`).

## Permanent Deployment & Environment Variables
- **GitHub Pages Build**: `.github/workflows/deploy.yml` injects public `VITE_FIREBASE_*` repository variables (`vars.VITE_FIREBASE_*`) into `npm run build`.
- **Local Dev**: `.env.local` holds `VITE_FIREBASE_*` and is strictly ignored by `.gitignore` (`git check-ignore -v .env.local`). `.env.local.example` holds blank keys and is tracked.
- **Deploy Command**: Push cleanly to `main` (`git push origin main`) to trigger GitHub Pages deployment at `https://rayito12.github.io/biblioteka-agaty/`.

## Firebase & Security Rules
- **Firebase Project ID**: `antigravity-ai-cockpit`
- **Firestore Region / Mode**: `eur3`, Production Mode (`firestore.rules`, `firebase.json`)
- **Security Rules**: Only `request.auth != null && request.auth.uid == userId` can read/write `users/{userId}/{document=**}`; all other paths are denied.
- **Biblioteka Agaty Firestore Path**:
  - `users/{uid}/bibliotekaAgaty/state` (`books`, `goals`, `updatedAt`)
- **Deploy Firestore Rules**:
  ```bash
  firebase deploy --only firestore:rules --project antigravity-ai-cockpit
  ```
