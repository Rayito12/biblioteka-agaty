import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

export interface FirebaseSessionUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

const FIREBASE_CONFIG = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    FIREBASE_CONFIG.apiKey &&
      FIREBASE_CONFIG.authDomain &&
      FIREBASE_CONFIG.projectId &&
      FIREBASE_CONFIG.appId,
  );
}

function isIosStandalonePwa(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  const isIosDevice =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIosDevice) return false;
  return (
    nav.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true
  );
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let redirectChecked = false;
let lastRedirectError: unknown = null;

function ensureFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (appInstance && authInstance && dbInstance) {
    return { app: appInstance, auth: authInstance, db: dbInstance };
  }

  appInstance = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  authInstance = getAuth(appInstance);
  if (!redirectChecked) {
    redirectChecked = true;
    getRedirectResult(authInstance).catch((err) => {
      lastRedirectError = err;
    });
  }
  try {
    dbInstance = initializeFirestore(appInstance, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    dbInstance = getFirestore(appInstance);
  }

  return { app: appInstance, auth: authInstance, db: dbInstance };
}

export function consumePolishRedirectError(): string | null {
  if (!lastRedirectError) return null;
  const err = lastRedirectError;
  lastRedirectError = null;
  return formatPolishAuthError(err);
}

export function getFirebaseDb(): Firestore | null {
  return ensureFirebase()?.db ?? null;
}

function toSessionUser(user: User | null): FirebaseSessionUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

export function onFirebaseAuthChanged(
  cb: (user: FirebaseSessionUser | null) => void,
): () => void {
  const fb = ensureFirebase();
  if (!fb) {
    cb(null);
    return () => undefined;
  }
  return onAuthStateChanged(fb.auth, (user) => cb(toSessionUser(user)));
}

export async function signInWithGoogle(): Promise<FirebaseSessionUser | null> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error('Logowanie w chmurze nie jest skonfigurowane dla tego wdrożenia.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(fb.auth, provider);
    const mapped = toSessionUser(cred.user);
    if (!mapped) throw new Error('Nie udało się odczytać danych konta Google.');
    return mapped;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported' ||
      (isIosStandalonePwa() && code === 'auth/internal-error')
    ) {
      await signInWithRedirect(fb.auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<FirebaseSessionUser> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error('Logowanie w chmurze nie jest skonfigurowane dla tego wdrożenia.');
  }
  const cred = await signInWithEmailAndPassword(fb.auth, email.trim(), password);
  const mapped = toSessionUser(cred.user);
  if (!mapped) throw new Error('Nie udało się zalogować.');
  return mapped;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<FirebaseSessionUser> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error('Logowanie w chmurze nie jest skonfigurowane dla tego wdrożenia.');
  }
  const cred = await createUserWithEmailAndPassword(fb.auth, email.trim(), password);
  const cleanName = (displayName || '').trim();
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);
  }
  const mapped = toSessionUser(cred.user);
  if (!mapped) throw new Error('Nie udało się utworzyć konta.');
  return mapped;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error('Logowanie w chmurze nie jest skonfigurowane dla tego wdrożenia.');
  }
  await sendPasswordResetEmail(fb.auth, email.trim());
}

export async function signOutFirebase(): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  await signOut(fb.auth);
}

export function formatPolishAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Nieprawidłowy e-mail lub hasło.';
    case 'auth/email-already-in-use':
      return 'Konto z tym adresem e-mail już istnieje. Wybierz „Zaloguj się”.';
    case 'auth/weak-password':
      return 'Hasło musi mieć co najmniej 6 znaków.';
    case 'auth/invalid-email':
      return 'Wpisz poprawny adres e-mail.';
    case 'auth/popup-closed-by-user':
      return 'Okno logowania Google zostało zamknięte przed zakończeniem.';
    case 'auth/popup-blocked':
      return 'Przeglądarka zablokowała okno Google. Zezwól na wyskakujące okna i spróbuj ponownie.';
    case 'auth/operation-not-allowed':
      return 'Ta metoda logowania nie jest włączona w Firebase Auth.';
    case 'auth/unauthorized-domain':
      return 'Ta domena nie jest autoryzowana w ustawieniach Firebase Auth.';
    case 'auth/too-many-requests':
      return 'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.';
    case 'auth/network-request-failed':
      return 'Brak połączenia z siecią. Sprawdź internet i spróbuj ponownie.';
    default:
      return err instanceof Error ? err.message : 'Nie udało się zalogować.';
  }
}
