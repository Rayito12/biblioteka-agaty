import { doc, getDoc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';
import { getFirebaseDb } from './firebase';
import { createInitialLibraryState, mergeLibraryStates } from './sync';
import type { LibraryState } from '../types';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function normalizeRemoteState(raw: unknown): LibraryState {
  const fallback = createInitialLibraryState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<LibraryState>;
  return {
    books: Array.isArray(obj.books) ? obj.books : fallback.books,
    goals: obj.goals && typeof obj.goals === 'object' ? obj.goals : fallback.goals,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : fallback.updatedAt,
  };
}

export async function mergeLocalIntoFirestore(
  uid: string,
  localState: LibraryState,
): Promise<LibraryState> {
  const db = getFirebaseDb();
  if (!db) return localState;

  const ref = doc(db, 'users', uid, 'bibliotekaAgaty', 'state');
  const snap = await getDoc(ref).catch(() => null);
  const remoteState = snap?.exists()
    ? normalizeRemoteState(snap.data())
    : createInitialLibraryState();

  const merged = mergeLibraryStates(localState, remoteState);
  const hasAnyData =
    merged.books.length > 0 ||
    Object.values(merged.goals).some((g) => (g.updatedAt || 0) > 0);

  if (hasAnyData || !snap?.exists()) {
    await setDoc(ref, stripUndefined(merged), { merge: true });
  }
  return merged;
}

export function subscribeLibraryCloud(
  uid: string,
  onData: (state: LibraryState, meta: { hasPendingWrites: boolean; fromCache: boolean }) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) return () => undefined;

  const ref = doc(db, 'users', uid, 'bibliotekaAgaty', 'state');
  return onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        onData(createInitialLibraryState(), {
          hasPendingWrites: snap.metadata.hasPendingWrites,
          fromCache: snap.metadata.fromCache,
        });
        return;
      }
      onData(normalizeRemoteState(snap.data()), {
        hasPendingWrites: snap.metadata.hasPendingWrites,
        fromCache: snap.metadata.fromCache,
      });
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export async function saveLibraryCloud(uid: string, state: LibraryState): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  const ref = doc(db, 'users', uid, 'bibliotekaAgaty', 'state');
  await setDoc(ref, stripUndefined(state), { merge: true });
}
