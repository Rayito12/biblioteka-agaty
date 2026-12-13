import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookHeart,
  BookOpen,
  Cloud,
  CloudOff,
  Crown,
  Library,
  LogIn,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { AddBookModal } from './components/AddBookModal';
import { BookCard } from './components/BookCard';
import { BookDetailModal } from './components/BookDetailModal';
import { GoalCard } from './components/GoalCard';
import { SparkleCelebration } from './components/SparkleCelebration';
import { SyncModal } from './components/SyncModal';
import { HOGWARTS_RANKS } from './data/magic';
import {
  onFirebaseAuthChanged,
  type FirebaseSessionUser,
} from './lib/firebase';
import {
  mergeLocalIntoFirestore,
  saveLibraryCloud,
  subscribeLibraryCloud,
} from './lib/firestoreSync';
import {
  deriveVaultId,
  extractPasscodeFromUrl,
  fetchRemoteState,
  getCurrentYear,
  getSyncWebSocketUrl,
  loadLocalState,
  loadPasscode,
  mergeLibraryStates,
  pushRemoteState,
  saveLocalState,
  savePasscode,
} from './lib/sync';
import type { Book, LibraryState, Shelf, SyncStatus } from './types';

type AppTab = 'shelves' | 'goal';
type SortMode = 'recent' | 'rating' | 'title';

function getBookFinishYear(book: Book): number {
  if (book.finishedAt && /^\d{4}/.test(book.finishedAt)) {
    return Number.parseInt(book.finishedAt.slice(0, 4), 10);
  }
  return new Date(book.updatedAt || book.createdAt).getFullYear();
}

export default function App() {
  const currentYear = getCurrentYear();

  const [state, setState] = useState<LibraryState>(() => loadLocalState());
  const [passcode, setPasscode] = useState<string>(() => {
    const fromUrl = extractPasscodeFromUrl();
    return fromUrl ?? loadPasscode();
  });
  const [firebaseUser, setFirebaseUser] = useState<FirebaseSessionUser | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    passcode ? 'syncing' : 'local',
  );
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('shelves');
  const [activeShelf, setActiveShelf] = useState<Shelf>('reading');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  const [addOpen, setAddOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const firebaseUserRef = useRef(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const celebrationTimerRef = useRef<number | null>(null);
  const pushTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const rerunSyncRef = useRef<boolean | null>(null);
  const hasDirtyLocalRef = useRef(false);

  const triggerCelebration = useCallback((msg: string) => {
    setCelebrationMsg(msg);
    if (celebrationTimerRef.current) {
      window.clearTimeout(celebrationTimerRef.current);
    }
    celebrationTimerRef.current = window.setTimeout(() => {
      setCelebrationMsg(null);
    }, 3400);
  }, []);

  // Track browser online / offline status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    return onFirebaseAuthChanged((user) => {
      setFirebaseUser(user);
      firebaseUserRef.current = user;
      if (!user && passcode.trim().length < 3) {
        setSyncStatus('local');
      }
    });
  }, [passcode]);

  // Real-time Cloud Firestore sync + automatic merge on sign-in
  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    let unsubCloud: (() => void) | null = null;
    const uid = firebaseUser.uid;

    setSyncStatus(navigator.onLine ? 'syncing' : 'error');

    void (async () => {
      try {
        const merged = await mergeLocalIntoFirestore(uid, stateRef.current);
        if (!active) return;

        if (JSON.stringify(merged) !== JSON.stringify(stateRef.current)) {
          stateRef.current = merged;
          setState(merged);
        }

        unsubCloud = subscribeLibraryCloud(
          uid,
          (remoteState, meta) => {
            if (!active) return;
            const combined = mergeLibraryStates(stateRef.current, remoteState);
            if (JSON.stringify(combined) !== JSON.stringify(stateRef.current)) {
              stateRef.current = combined;
              setState(combined);
            }
            if (!navigator.onLine) {
              setSyncStatus('error');
            } else if (meta.hasPendingWrites) {
              setSyncStatus('syncing');
            } else {
              setSyncStatus('synced');
              setLastSyncedAt(Date.now());
            }
          },
          () => {
            if (active) setSyncStatus('error');
          },
        );
      } catch {
        if (active) setSyncStatus('error');
      }
    })();

    return () => {
      active = false;
      if (unsubCloud) unsubCloud();
    };
  }, [firebaseUser]);

  // Persist locally whenever state changes
  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  // Core serialized sync routine (pull -> merge -> push if needed)
  const syncWithCloud = useCallback(
    async (pushLocal = false, silent = false) => {
      const code = passcode.trim();
      if (!code || code.length < 3) {
        if (!firebaseUserRef.current) {
          setSyncStatus('local');
        }
        return;
      }

      if (syncInFlightRef.current) {
        rerunSyncRef.current = Boolean(rerunSyncRef.current) || pushLocal;
        return;
      }

      syncInFlightRef.current = true;
      if (!silent) {
        setSyncStatus('syncing');
      }

      try {
        const vaultId = await deriveVaultId(code);
        let finalState: LibraryState;

        if (pushLocal) {
          hasDirtyLocalRef.current = false;
          const serverMerged = await pushRemoteState(vaultId, stateRef.current);
          if (serverMerged) {
            finalState = mergeLibraryStates(stateRef.current, serverMerged);
          } else {
            const remote = await fetchRemoteState(vaultId);
            finalState = mergeLibraryStates(stateRef.current, remote);
            if (JSON.stringify(finalState) !== JSON.stringify(remote)) {
              await pushRemoteState(vaultId, finalState);
            }
          }
        } else {
          const remote = await fetchRemoteState(vaultId);
          finalState = mergeLibraryStates(stateRef.current, remote);
          if (JSON.stringify(finalState) !== JSON.stringify(remote)) {
            const serverMerged = await pushRemoteState(vaultId, finalState);
            if (serverMerged) {
              finalState = mergeLibraryStates(finalState, serverMerged);
            }
          }
        }

        if (JSON.stringify(finalState) !== JSON.stringify(stateRef.current)) {
          stateRef.current = finalState;
          setState(finalState);
          if (firebaseUserRef.current) {
            void saveLibraryCloud(firebaseUserRef.current.uid, finalState).catch(() => undefined);
          }
        }

        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
      } catch {
        setSyncStatus('error');
      } finally {
        syncInFlightRef.current = false;
        if (rerunSyncRef.current !== null) {
          const nextPush = rerunSyncRef.current;
          rerunSyncRef.current = null;
          void syncWithCloud(nextPush, true);
        }
      }
    },
    [passcode],
  );

  // Sync on mount and passcode change
  useEffect(() => {
    if (passcode.trim().length >= 3) {
      void syncWithCloud(false, false);
    } else {
      if (!firebaseUserRef.current) {
        setSyncStatus('local');
      }
      setIsLiveConnected(false);
    }
  }, [passcode, syncWithCloud]);

  // Real-time WebSocket subscription (receives changes instantly without manual refresh)
  useEffect(() => {
    const code = passcode.trim();
    if (code.length < 3) {
      setIsLiveConnected(false);
      return;
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let backoffMs = 1500;

    const cleanupSocket = () => {
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
        ws = null;
      }
    };

    const connect = async () => {
      if (disposed) return;
      const vaultId = await deriveVaultId(code);
      const wsUrl = getSyncWebSocketUrl(vaultId);
      if (!wsUrl || disposed) return;

      cleanupSocket();

      try {
        const socket = new WebSocket(wsUrl);
        ws = socket;

        socket.onopen = () => {
          if (disposed) return;
          backoffMs = 1500;
          setIsLiveConnected(true);
          setSyncStatus('synced');
          pingTimer = window.setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send('ping');
            }
          }, 25000);
        };

        socket.onmessage = (event) => {
          if (disposed || typeof event.data !== 'string' || event.data === 'pong') return;
          try {
            const msg = JSON.parse(event.data) as { type?: string; state?: LibraryState };
            if (msg.type === 'state' && msg.state && Array.isArray(msg.state.books)) {
              const merged = mergeLibraryStates(stateRef.current, msg.state);
              if (JSON.stringify(merged) !== JSON.stringify(stateRef.current)) {
                setState(merged);
              }
              setSyncStatus('synced');
              setLastSyncedAt(Date.now());
            }
          } catch {
            // Ignore malformed message
          }
        };

        socket.onclose = () => {
          if (disposed) return;
          setIsLiveConnected(false);
          if (pingTimer !== null) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
          reconnectTimer = window.setTimeout(() => {
            backoffMs = Math.min(8000, backoffMs * 1.5);
            void connect();
          }, backoffMs);
        };

        socket.onerror = () => {
          socket.close();
        };
      } catch {
        setIsLiveConnected(false);
      }
    };

    void connect();

    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        void syncWithCloud(false, true);
        if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
          void connect();
        }
      }
    };

    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('focus', handleWake);
    window.addEventListener('pageshow', handleWake);
    window.addEventListener('online', handleWake);

    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('focus', handleWake);
      window.removeEventListener('pageshow', handleWake);
      window.removeEventListener('online', handleWake);
      cleanupSocket();
      setIsLiveConnected(false);
    };
  }, [passcode, syncWithCloud]);

  // Fallback silent polling (fast 4s if WS offline, 25s safety check if WS connected) + flush on hide
  useEffect(() => {
    const code = passcode.trim();
    if (code.length < 3) return;

    const pollMs = isLiveConnected ? 25000 : 4000;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncWithCloud(false, true);
      }
    }, pollMs);

    const flushBeforeHide = () => {
      if (!hasDirtyLocalRef.current) return;
      hasDirtyLocalRef.current = false;
      if (pushTimerRef.current) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      void deriveVaultId(code).then((vaultId) =>
        pushRemoteState(vaultId, stateRef.current, true).catch(() => {}),
      );
    };

    const handleVisibilityHide = () => {
      if (document.visibilityState === 'hidden') {
        flushBeforeHide();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityHide);
    window.addEventListener('pagehide', flushBeforeHide);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityHide);
      window.removeEventListener('pagehide', flushBeforeHide);
    };
  }, [passcode, isLiveConnected, syncWithCloud]);

  // Instant or short-debounced push on every local input
  const scheduleCloudPush = useCallback(
    (immediate = false) => {
      if (passcode.trim().length < 3) return;
      hasDirtyLocalRef.current = true;
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = window.setTimeout(
        () => {
          pushTimerRef.current = null;
          void syncWithCloud(true, true);
        },
        immediate ? 50 : 250,
      );
    },
    [passcode, syncWithCloud],
  );

  const pushStateToTargets = useCallback(
    (nextState: LibraryState, immediate = false) => {
      const fbUser = firebaseUserRef.current;
      if (fbUser) {
        setSyncStatus(navigator.onLine ? 'syncing' : 'error');
        void saveLibraryCloud(fbUser.uid, nextState)
          .then(() => {
            setSyncStatus(navigator.onLine ? 'synced' : 'error');
            setLastSyncedAt(Date.now());
          })
          .catch(() => {
            setSyncStatus('error');
          });
      }
      scheduleCloudPush(immediate);
    },
    [scheduleCloudPush],
  );

  const activeBooks = useMemo(
    () => state.books.filter((b) => !b.deletedAt),
    [state.books],
  );

  const selectedBook = useMemo(
    () => activeBooks.find((b) => b.id === selectedBookId) ?? null,
    [activeBooks, selectedBookId],
  );

  const shelfCounts = useMemo(() => {
    return {
      reading: activeBooks.filter((b) => b.shelf === 'reading').length,
      want: activeBooks.filter((b) => b.shelf === 'want').length,
      finished: activeBooks.filter((b) => b.shelf === 'finished').length,
    };
  }, [activeBooks]);

  const finishedBooks = useMemo(
    () => activeBooks.filter((b) => b.shelf === 'finished'),
    [activeBooks],
  );

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const y of Object.keys(state.goals)) {
      years.add(Number(y));
    }
    for (const b of finishedBooks) {
      years.add(getBookFinishYear(b));
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [currentYear, state.goals, finishedBooks]);

  const readInSelectedYear = useMemo(
    () => finishedBooks.filter((b) => getBookFinishYear(b) === selectedYear).length,
    [finishedBooks, selectedYear],
  );

  const targetForSelectedYear = state.goals[selectedYear]?.target ?? 12;

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeBooks.filter((b) => {
      if (b.shelf !== activeShelf) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        (b.notes ?? '').toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortMode === 'rating') {
        return (b.rating ?? 0) - (a.rating ?? 0) || b.updatedAt - a.updatedAt;
      }
      if (sortMode === 'title') {
        return a.title.localeCompare(b.title, 'pl');
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [activeBooks, activeShelf, searchQuery, sortMode]);

  const checkGoalCelebration = useCallback(
    (nextBooks: Book[], isFinishedAction: boolean) => {
      if (!isFinishedAction) return;
      const finishedInCurrent = nextBooks.filter(
        (b) => !b.deletedAt && b.shelf === 'finished' && getBookFinishYear(b) === currentYear,
      ).length;
      const target = stateRef.current.goals[currentYear]?.target ?? 12;

      if (finishedInCurrent === target) {
        triggerCelebration(`Koniec psot! Cel ${currentYear} osiągnięty (${target} książek)! 🏆✨`);
      } else {
        triggerCelebration('Magia! Kolejna książka ukończona i dodana do historii! ✨💖');
      }
    },
    [currentYear, triggerCelebration],
  );

  const handleAddBook = (draft: Omit<Book, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = Date.now();
    const newBook: Book = {
      ...draft,
      id: crypto.randomUUID ? crypto.randomUUID() : `book-${now}-${Math.random().toString(16).slice(2)}`,
      createdAt: now,
      updatedAt: now,
    };

    const prev = stateRef.current;
    const nextBooks = [newBook, ...prev.books];
    checkGoalCelebration(nextBooks, newBook.shelf === 'finished');
    const nextState: LibraryState = {
      ...prev,
      books: nextBooks,
      updatedAt: now,
    };
    stateRef.current = nextState;
    setState(nextState);
    setActiveShelf(newBook.shelf);
    pushStateToTargets(nextState, true);
  };

  const handleUpdateBook = (updated: Book, justFinished: boolean) => {
    const now = Date.now();
    const prev = stateRef.current;
    const nextBooks = prev.books.map((b) => (b.id === updated.id ? updated : b));
    checkGoalCelebration(nextBooks, justFinished);
    const nextState: LibraryState = {
      ...prev,
      books: nextBooks,
      updatedAt: now,
    };
    stateRef.current = nextState;
    setState(nextState);
    pushStateToTargets(nextState, justFinished);
  };

  const handleDeleteBook = (bookId: string) => {
    const now = Date.now();
    const prev = stateRef.current;
    const nextState: LibraryState = {
      ...prev,
      books: prev.books.map((b) =>
        b.id === bookId ? { ...b, deletedAt: now, updatedAt: now } : b,
      ),
      updatedAt: now,
    };
    stateRef.current = nextState;
    setState(nextState);
    pushStateToTargets(nextState, true);
  };

  const handleUpdateTarget = (newTarget: number) => {
    const now = Date.now();
    const prev = stateRef.current;
    const nextState: LibraryState = {
      ...prev,
      goals: {
        ...prev.goals,
        [selectedYear]: {
          year: selectedYear,
          target: newTarget,
          updatedAt: now,
        },
      },
      updatedAt: now,
    };
    stateRef.current = nextState;
    setState(nextState);
    pushStateToTargets(nextState, true);
  };

  const handleSavePasscode = (code: string) => {
    savePasscode(code);
    setPasscode(code);
  };

  const handleImportState = (imported: LibraryState) => {
    const now = Date.now();
    const merged = mergeLibraryStates(stateRef.current, { ...imported, updatedAt: now });
    stateRef.current = merged;
    setState(merged);
    pushStateToTargets(merged, true);
  };

  const handleQuickStartReading = (book: Book) => {
    handleUpdateBook(
      {
        ...book,
        shelf: 'reading',
        currentPage: book.currentPage ?? 0,
        updatedAt: Date.now(),
      },
      false,
    );
    setActiveShelf('reading');
  };

  const handleQuickProgressBump = (book: Book) => {
    const total = book.totalPages && book.totalPages > 0 ? book.totalPages : undefined;
    const nextPage = total
      ? Math.min(total, (book.currentPage ?? 0) + 10)
      : (book.currentPage ?? 0) + 10;
    const reachedEnd = Boolean(total && nextPage >= total);

    handleUpdateBook(
      {
        ...book,
        currentPage: nextPage,
        shelf: reachedEnd ? 'finished' : 'reading',
        finishedAt: reachedEnd ? book.finishedAt ?? new Date().toISOString().slice(0, 10) : book.finishedAt,
        updatedAt: Date.now(),
      },
      reachedEnd,
    );
  };

  const yearlyBreakdown = useMemo(() => {
    return availableYears.map((y) => {
      const count = finishedBooks.filter((b) => getBookFinishYear(b) === y).length;
      const goal = state.goals[y]?.target ?? 12;
      return { year: y, count, goal };
    });
  }, [availableYears, finishedBooks, state.goals]);

  return (
    <div className="min-h-screen bg-[#FFF7FA] text-[#3F1D2B] pb-24 md:pb-10">
      {/* Magical Top Header */}
      <header className="magic-header-glow pt-safe sticky top-0 z-30 border-b border-pink-200/70 bg-[#FFF7FA]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F472B6] to-[#DB2777] text-white shadow-sm shadow-pink-500/30">
              <BookHeart className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display truncate text-base font-bold tracking-tight text-[#3F1D2B] sm:text-xl">
                Biblioteka Agaty ✨
              </h1>
              <p className="truncate text-[11px] font-medium text-[#8A5A6E]">
                Różowy dziennik czytelniczy • Hogwart Edition
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Online / Offline / Synced Status Pill */}
            <button
              type="button"
              onClick={() => setSyncOpen(true)}
              title={
                !isOnline
                  ? 'Tryb offline — zapis lokalny'
                  : firebaseUser
                    ? 'Połączono z chmurą Firebase'
                    : isLiveConnected
                      ? 'Synchronizacja na żywo (iPhone ↔ iPad)'
                      : 'Online — zapis lokalny (zaloguj się, aby synchronizować)'
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition sm:px-3 sm:text-xs ${
                !isOnline
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : syncStatus === 'synced'
                    ? 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50/50'
                    : syncStatus === 'syncing'
                      ? 'border-pink-300 bg-pink-50 text-pink-700'
                      : syncStatus === 'error'
                        ? 'border-rose-300 bg-rose-50 text-rose-700'
                        : 'border-pink-200 bg-white text-[#6D3B50] hover:bg-pink-50'
              }`}
            >
              {!isOnline ? (
                <CloudOff className="h-3.5 w-3.5 text-amber-600" />
              ) : syncStatus === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-pink-500" />
              ) : syncStatus === 'error' ? (
                <CloudOff className="h-3.5 w-3.5" />
              ) : syncStatus === 'synced' || isLiveConnected ? (
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
              ) : (
                <Cloud className="h-3.5 w-3.5 text-emerald-500" />
              )}
              <span className="hidden sm:inline">
                {!isOnline
                  ? 'Offline'
                  : syncStatus === 'synced'
                    ? isLiveConnected && !firebaseUser
                      ? 'Na żywo'
                      : 'Zsynchronizowano'
                    : syncStatus === 'syncing'
                      ? 'Synchronizuję...'
                      : syncStatus === 'error'
                        ? 'Błąd sieci'
                        : 'Online'}
              </span>
              <span className="sm:hidden">
                {!isOnline
                  ? 'Offline'
                  : syncStatus === 'synced'
                    ? 'Sync'
                    : syncStatus === 'syncing'
                      ? '...'
                      : 'Online'}
              </span>
            </button>

            {/* Primary Login / Account Button (always visible on mobile & desktop) */}
            <button
              type="button"
              onClick={() => setSyncOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition sm:px-3.5 sm:text-xs ${
                firebaseUser
                  ? 'border-pink-200 bg-pink-50 text-pink-700 hover:bg-pink-100'
                  : 'border-pink-300 bg-white text-pink-700 shadow-xs hover:bg-pink-50'
              }`}
            >
              {firebaseUser ? (
                <>
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-pink-600" />
                  <span className="max-w-[90px] truncate sm:max-w-[140px]">
                    {firebaseUser.displayName || firebaseUser.email || 'Konto'}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="h-3.5 w-3.5 shrink-0 text-pink-600" />
                  <span>Zaloguj się</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="hidden items-center gap-1.5 rounded-full bg-gradient-to-r from-[#EC4899] to-[#DB2777] px-4 py-2 text-xs font-bold text-white shadow-md shadow-pink-500/25 transition hover:brightness-105 md:inline-flex"
            >
              <Plus className="h-4 w-4" />
              Dodaj książkę
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout: iPad Left Sidebar + Multi-Column Grid / iPhone Stacked */}
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 pt-5 sm:px-6 md:grid-cols-[340px_1fr]">
        {/* iPad Left Sidebar Rail */}
        <aside className="hidden space-y-5 md:block">
          <GoalCard
            year={selectedYear}
            readInYear={readInSelectedYear}
            totalFinishedAllTime={finishedBooks.length}
            target={targetForSelectedYear}
            onUpdateTarget={handleUpdateTarget}
            availableYears={availableYears}
            onSelectYear={setSelectedYear}
          />

          <nav className="rounded-3xl border border-pink-200/80 bg-white/95 p-3 shadow-xs">
            <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-pink-500">
              Nawigacja
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('shelves')}
              className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold transition ${
                activeTab === 'shelves'
                  ? 'bg-pink-500 text-white shadow-sm'
                  : 'text-[#6D3B50] hover:bg-pink-50'
              }`}
            >
              <Library className="h-4 w-4" />
              <span>Moje półki ({activeBooks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('goal')}
              className={`mt-1 flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold transition ${
                activeTab === 'goal'
                  ? 'bg-pink-500 text-white shadow-sm'
                  : 'text-[#6D3B50] hover:bg-pink-50'
              }`}
            >
              <Trophy className="h-4 w-4" />
              <span>Cel roczny i Rangi</span>
            </button>
          </nav>
        </aside>

        {/* Primary Content Column */}
        <div className="min-w-0 space-y-5">
          {/* Mobile Goal Summary Banner on Shelves Tab */}
          {activeTab === 'shelves' && (
            <div className="md:hidden">
              <GoalCard
                year={selectedYear}
                readInYear={readInSelectedYear}
                totalFinishedAllTime={finishedBooks.length}
                target={targetForSelectedYear}
                onUpdateTarget={handleUpdateTarget}
                availableYears={availableYears}
                onSelectYear={setSelectedYear}
              />
            </div>
          )}

          {activeTab === 'shelves' ? (
            <>
              {/* Shelf Pills */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid w-full grid-cols-3 gap-2 rounded-2xl border border-pink-200/80 bg-white/90 p-1.5 shadow-xs sm:w-auto sm:inline-grid">
                  {(
                    [
                      { id: 'reading', label: 'Teraz czytam', count: shelfCounts.reading },
                      { id: 'want', label: 'Chcę przeczytać', count: shelfCounts.want },
                      { id: 'finished', label: 'Przeczytane', count: shelfCounts.finished },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveShelf(tab.id)}
                      className={`rounded-xl px-3 py-2 text-xs font-bold transition sm:px-4 ${
                        activeShelf === tab.id
                          ? 'bg-gradient-to-r from-[#EC4899] to-[#DB2777] text-white shadow-sm'
                          : 'text-[#6D3B50] hover:bg-pink-50'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
                </div>

                {/* Search & Sort */}
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <div className="relative flex-1 sm:w-52">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-pink-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Szukaj na półce..."
                      className="w-full rounded-full border border-pink-200 bg-white py-1.5 pr-3 pl-8 text-xs font-medium focus:border-pink-400 focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Sortowanie"
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="rounded-full border border-pink-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#6D3B50] focus:border-pink-400 focus:outline-none"
                  >
                    <option value="recent">Najnowsze</option>
                    <option value="rating">Różowe gwiazdki</option>
                    <option value="title">Alfabetycznie</option>
                  </select>
                </div>
              </div>

              {/* Book Grid or Empty State */}
              {filteredBooks.length > 0 ? (
                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                  {filteredBooks.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      onOpen={(b) => setSelectedBookId(b.id)}
                      onQuickStartReading={
                        book.shelf === 'want' ? handleQuickStartReading : undefined
                      }
                      onQuickProgressBump={
                        book.shelf === 'reading' ? handleQuickProgressBump : undefined
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-3xl border border-dashed border-pink-300 bg-white/80 px-6 py-12 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-pink-100 text-pink-500">
                    <BookOpen className="h-7 w-7" />
                  </div>
                  <h3 className="font-display mt-4 text-lg font-bold text-[#3F1D2B]">
                    {searchQuery
                      ? 'Żadna książka nie pasuje do wyszukiwania'
                      : activeShelf === 'reading'
                        ? 'Na tej półce jeszcze nic się nie otwiera ✨'
                        : activeShelf === 'want'
                          ? 'Twoja lista życzeń czeka na pierwsze tytuły'
                          : 'Pierwsza przeczytana książka dopiero przed Tobą!'}
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#8A5A6E]">
                    Wpisz tytuł w wyszukiwarce poniżej, a aplikacja sama dobierze okładkę i pozwoli
                    Ci oceniać lektury różowymi gwiazdkami.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAddOpen(true)}
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#EC4899] to-[#DB2777] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pink-500/25 transition hover:brightness-105"
                  >
                    <Sparkles className="h-4 w-4" />
                    Dodaj pierwszą książkę
                  </button>
                </div>
              )}
            </>
          ) : (
            /* Goal & Hogwarts Rank Ladder Tab */
            <div className="space-y-5">
              <div className="md:hidden">
                <GoalCard
                  year={selectedYear}
                  readInYear={readInSelectedYear}
                  totalFinishedAllTime={finishedBooks.length}
                  target={targetForSelectedYear}
                  onUpdateTarget={handleUpdateTarget}
                  availableYears={availableYears}
                  onSelectYear={setSelectedYear}
                />
              </div>

              {/* Yearly History */}
              <section className="rounded-3xl border border-pink-200/90 bg-white/95 p-5 shadow-xs">
                <h3 className="font-display text-lg font-bold text-[#3F1D2B]">
                  Historia rocznych celów 📅
                </h3>
                <div className="mt-3 space-y-3">
                  {yearlyBreakdown.map((row) => {
                    const pct = Math.min(100, Math.round((row.count / Math.max(1, row.goal)) * 100));
                    return (
                      <button
                        key={row.year}
                        type="button"
                        onClick={() => setSelectedYear(row.year)}
                        className={`w-full rounded-2xl border p-3 text-left transition ${
                          row.year === selectedYear
                            ? 'border-pink-400 bg-pink-50/70'
                            : 'border-pink-100 bg-[#FFF7FA] hover:border-pink-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-[#3F1D2B]">Rok {row.year}</span>
                          <span className="text-pink-600">
                            {row.count} / {row.goal} książek ({pct}%)
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-pink-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#F472B6] to-[#EC4899]"
                            style={{ width: `${Math.max(pct, row.count > 0 ? 5 : 0)}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Hogwarts Rank Ladder */}
              <section className="rounded-3xl border border-pink-200/90 bg-white/95 p-5 shadow-xs">
                <div className="flex items-center gap-2">
                  <Crown className="h-5 w-5 text-pink-500" />
                  <h3 className="font-display text-lg font-bold text-[#3F1D2B]">
                    Drabinka Rang Hogwartu
                  </h3>
                </div>
                <p className="mt-1 text-xs text-[#8A5A6E]">
                  Łącznie przeczytanych książek: <strong className="text-pink-600">{finishedBooks.length}</strong>
                </p>

                <div className="mt-4 space-y-2.5">
                  {HOGWARTS_RANKS.map((rank) => {
                    const unlocked = finishedBooks.length >= rank.minBooks;
                    return (
                      <div
                        key={rank.title}
                        className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
                          unlocked
                            ? 'border-pink-300 bg-gradient-to-r from-[#FFF0F6] to-white'
                            : 'border-pink-100 bg-[#FFF7FA]/60 opacity-65'
                        }`}
                      >
                        <span className="text-2xl" aria-hidden="true">
                          {rank.emoji}
                        </span>
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-[#3F1D2B]">{rank.title}</p>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                unlocked
                                  ? 'bg-pink-500 text-white'
                                  : 'bg-pink-100 text-pink-700'
                              }`}
                            >
                              {rank.minBooks === 0 ? 'Start' : `${rank.minBooks}+ książek`}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#8A5A6E]">{rank.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (iPhone) */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-pink-200/80 bg-white/95 px-4 pt-2 backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveTab('shelves')}
            className={`flex flex-col items-center gap-0.5 px-4 py-1 text-[11px] font-bold ${
              activeTab === 'shelves' ? 'text-pink-600' : 'text-[#8A5A6E]'
            }`}
          >
            <Library className="h-5 w-5" />
            <span>Półki</span>
          </button>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            aria-label="Dodaj książkę"
            className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#F472B6] to-[#DB2777] text-white shadow-lg shadow-pink-500/35 ring-4 ring-[#FFF7FA] active:scale-95"
          >
            <Plus className="h-6 w-6" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('goal')}
            className={`flex flex-col items-center gap-0.5 px-4 py-1 text-[11px] font-bold ${
              activeTab === 'goal' ? 'text-pink-600' : 'text-[#8A5A6E]'
            }`}
          >
            <Trophy className="h-5 w-5" />
            <span>Cel i Ranga</span>
          </button>
        </div>
      </nav>

      {/* Modals & Celebration */}
      <AddBookModal
        open={addOpen}
        defaultShelf={activeShelf}
        onClose={() => setAddOpen(false)}
        onAdd={handleAddBook}
      />

      <BookDetailModal
        book={selectedBook}
        onClose={() => setSelectedBookId(null)}
        onUpdate={handleUpdateBook}
        onDelete={handleDeleteBook}
      />

      <SyncModal
        open={syncOpen}
        passcode={passcode}
        status={syncStatus}
        lastSyncedAt={lastSyncedAt}
        state={state}
        firebaseUser={firebaseUser}
        isOnline={isOnline}
        onClose={() => setSyncOpen(false)}
        onSavePasscode={handleSavePasscode}
        onSyncNow={() => void syncWithCloud(true)}
        onImportState={handleImportState}
      />

      <SparkleCelebration message={celebrationMsg} />
    </div>
  );
}
