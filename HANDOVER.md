# HANDOVER.md — Biblioteka Agaty Recovery & Cloud Sync Upgrade

## Live Production Target
- **Permanent URL (Unchanged)**: https://rayito12.github.io/biblioteka-agaty/
- **Deploy Pipeline**: GitHub Actions (`.github/workflows/deploy.yml`) → GitHub Pages (`main` branch)
- **Legacy Sync Worker (Preserved)**: `biblioteka-agaty-sync` (`https://biblioteka-agaty-sync.fl400.workers.dev/api/sync`)

## Firebase Configuration
- **Firebase Project ID**: `antigravity-ai-cockpit`
- **Web App ID**: `1:262356809544:web:577e9c5664d23ee38e257d` (`Antigravity Cockpit Web`)
- **Auth Providers Enabled**: Google (`GoogleAuthProvider` + `signInWithPopup`) and Email/Password (`signInWithEmailAndPassword`, `createUserWithEmailAndPassword`, `sendPasswordResetEmail`)
- **Authorized Domain**: `rayito12.github.io` (added alongside `localhost` and `*.fl400.workers.dev`)
- **Cloud Firestore**: Database `(default)` in `eur3` with strict per-user rules (`users/{uid}/bibliotekaAgaty/state`)

## What Was Fixed & Upgraded
1. **Repository Source Recovery**:
   - Restored full source tree onto `main` from GitHub commit `c2fde770baefac8b5d6e29f512998c3f6992aec1` (after `main` had been reset to an empty commit on Dec 9, 2026).
2. **Visible Login & Firebase Cloud Sync (Polish UI)**:
   - Added `Zaloguj się` (or user profile pill when signed in) and an **Online / Offline / Zsynchronizowano** indicator directly in the top header on both mobile iPhone and desktop/iPad (`src/App.tsx`).
   - Upgraded `src/components/SyncModal.tsx` with a primary **Konto (Google / E-mail)** tab supporting Google Sign-In, Email/Password sign-in, account creation, and password reset — while preserving **Kod iPhone ↔ iPad** (legacy Cloudflare KV vault sync) and **Kopia zapasowa (JSON)** export/import.
   - Added `src/lib/firebase.ts` and `src/lib/firestoreSync.ts` with IndexedDB multi-tab offline persistence, `localStorage` fallback, and conflict-safe `mergeLibraryStates` merging local/legacy books into Firestore automatically upon sign-in.
3. **Offline PWA & Cache Refresh**:
   - Upgraded `public/sw.js` (`biblioteka-agaty-v5`) to Network-First HTML + Stale-While-Revalidate static assets, added `updateViaCache: 'none'` in `src/main.tsx`, added `public/_headers`, and configured `VITE_FIREBASE_*` GitHub Actions repository variables in `.github/workflows/deploy.yml`.

## Verification Notes (2026-12-13)
- **Typecheck & Production Build**: `npm run build` (`tsc -b && vite build`) exited `0`.
- **Gitignore & Secret Scan**: `git check-ignore -v .env.local` confirmed `.env.local` is ignored; zero secret strings staged.
- **Firestore Security Rules Check**: Unauthenticated REST `GET` to `users/unauth-test/bibliotekaAgaty/state` returned `HTTP 403 PERMISSION_DENIED`.
- **GitHub Pages Deploy & Live Browser Check**: Verified `Deploy Biblioteka Agaty to GitHub Pages` workflow passed and inspected `https://rayito12.github.io/biblioteka-agaty/` at desktop (`1280x800`) and mobile (`390x844`) with zero console errors, visible `Zaloguj się` header button, working Auth modal (`Zaloguj przez Google` + Email/Password + `Kod iPhone ↔ iPad`), and zero horizontal overflow.
- **Zero-Click PWA Updates, iOS Redirect Fallback & Legacy Import**: Added `signInWithRedirect` + `getRedirectResult` fallback (`src/lib/firebase.ts`), zero-click automatic Service Worker updates (`biblioteka-agaty-v6` in `public/sw.js` & `src/main.tsx`), and automatic + one-click legacy `Kod iPhone ↔ iPad` → Firestore import (`src/App.tsx`, `src/components/SyncModal.tsx`).
