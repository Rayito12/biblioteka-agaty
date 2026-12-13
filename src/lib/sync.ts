import type { Book, LibraryState, YearlyGoal } from '../types';

const STORAGE_KEY = 'biblioteka_agaty_state_v1';
const PASSCODE_KEY = 'biblioteka_agaty_passcode_v1';

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function createInitialLibraryState(): LibraryState {
  const year = getCurrentYear();
  return {
    books: [],
    goals: {
      [year]: {
        year,
        target: 12,
        updatedAt: 0,
      },
    },
    updatedAt: 0,
  };
}

export function loadLocalState(): LibraryState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialLibraryState();
    const parsed = JSON.parse(raw) as LibraryState;
    if (!parsed || !Array.isArray(parsed.books) || typeof parsed.goals !== 'object') {
      return createInitialLibraryState();
    }
    return parsed;
  } catch {
    return createInitialLibraryState();
  }
}

export function saveLocalState(state: LibraryState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPasscode(): string {
  try {
    return localStorage.getItem(PASSCODE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePasscode(passcode: string): void {
  try {
    if (passcode.trim()) {
      localStorage.setItem(PASSCODE_KEY, passcode.trim());
    } else {
      localStorage.removeItem(PASSCODE_KEY);
    }
  } catch {
    // Ignore
  }
}

/**
 * Reads `?kod=...` from URL (for one-tap magic link pairing between iPhone & iPad)
 * and removes it from the address bar cleanly.
 */
export function extractPasscodeFromUrl(): string | null {
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('kod');
    if (code && code.trim().length >= 3) {
      const cleaned = code.trim();
      savePasscode(cleaned);
      url.searchParams.delete('kod');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      return cleaned;
    }
  } catch {
    // Ignore
  }
  return null;
}

/**
 * Deterministic hex vault hash from Agata's secret passcode.
 * Falls back cleanly when running over non-HTTPS local LAN (where crypto.subtle may be absent).
 */
export async function deriveVaultId(passcode: string): Promise<string> {
  const cleaned = passcode.trim().toLowerCase().normalize('NFC').replace(/\s+/g, ' ');
  const normalized = `biblioteka-agaty::${cleaned}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(normalized);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback 64-bit FNV-1a double hash (always 16+ hex chars)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const c = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}${(h1 ^ h2)
    .toString(16)
    .padStart(8, '0')}`;
}

/**
 * Conflict-safe last-write-wins merge per book ID (with deletedAt tombstones) and per goal year.
 */
export function mergeLibraryStates(local: LibraryState, remote: LibraryState): LibraryState {
  const bookMap = new Map<string, Book>();

  for (const book of local.books ?? []) {
    bookMap.set(book.id, book);
  }
  for (const remoteBook of remote.books ?? []) {
    const existing = bookMap.get(remoteBook.id);
    if (!existing || remoteBook.updatedAt > existing.updatedAt) {
      bookMap.set(remoteBook.id, remoteBook);
    }
  }

  const goals: Record<number, YearlyGoal> = { ...(local.goals ?? {}) };
  for (const [yearKey, remoteGoal] of Object.entries(remote.goals ?? {})) {
    const year = Number(yearKey);
    const existing = goals[year];
    if (!existing || remoteGoal.updatedAt > existing.updatedAt) {
      goals[year] = remoteGoal;
    }
  }

  const books = Array.from(bookMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    books,
    goals,
    updatedAt: Math.max(local.updatedAt ?? 0, remote.updatedAt ?? 0),
  };
}

const SYNC_API_URL = import.meta.env.PROD
  ? 'https://biblioteka-agaty-sync.fl400.workers.dev/api/sync'
  : '/api/sync';

export function getSyncWebSocketUrl(vaultId: string): string | null {
  if (!import.meta.env.PROD) return null;
  return `wss://biblioteka-agaty-sync.fl400.workers.dev/api/sync?vault=${encodeURIComponent(vaultId)}`;
}

export async function fetchRemoteState(vaultId: string): Promise<LibraryState> {
  const res = await fetch(
    `${SYNC_API_URL}?vault=${encodeURIComponent(vaultId)}&_t=${Date.now()}`,
    {
      method: 'GET',
      cache: 'no-store',
    },
  );
  if (!res.ok) {
    throw new Error(`Sync GET failed (${res.status})`);
  }
  const data = (await res.json()) as LibraryState;
  if (!data || !Array.isArray(data.books) || typeof data.goals !== 'object') {
    throw new Error('Invalid remote library format');
  }
  return data;
}

export async function pushRemoteState(
  vaultId: string,
  state: LibraryState,
  keepalive = false,
): Promise<LibraryState | null> {
  const res = await fetch(`${SYNC_API_URL}?vault=${encodeURIComponent(vaultId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state),
    keepalive,
  });
  if (!res.ok) {
    throw new Error(`Sync PUT failed (${res.status})`);
  }
  try {
    const data = (await res.json()) as { ok?: boolean; state?: LibraryState };
    if (data?.state && Array.isArray(data.state.books) && typeof data.state.goals === 'object') {
      return data.state;
    }
  } catch {
    // Local dev Vite plugin returns { ok, updatedAt } without state
  }
  return null;
}
