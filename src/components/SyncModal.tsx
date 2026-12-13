import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  KeyRound,
  LogOut,
  RefreshCw,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { deriveVaultId, fetchRemoteState } from '../lib/sync';
import {
  consumePolishRedirectError,
  formatPolishAuthError,
  isFirebaseConfigured,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutFirebase,
  signUpWithEmail,
  type FirebaseSessionUser,
} from '../lib/firebase';
import type { LibraryState, SyncStatus } from '../types';

interface SyncModalProps {
  open: boolean;
  passcode: string;
  status: SyncStatus;
  lastSyncedAt: number | null;
  state: LibraryState;
  firebaseUser: FirebaseSessionUser | null;
  isOnline: boolean;
  onClose: () => void;
  onSavePasscode: (code: string) => void;
  onSyncNow: () => void;
  onImportState: (imported: LibraryState) => void;
}

type ModalTab = 'account' | 'passcode';
type EmailAuthMode = 'signin' | 'signup' | 'reset';

export function SyncModal({
  open,
  passcode,
  status,
  lastSyncedAt,
  state,
  firebaseUser,
  isOnline,
  onClose,
  onSavePasscode,
  onSyncNow,
  onImportState,
}: SyncModalProps) {
  const [modalTab, setModalTab] = useState<ModalTab>('account');
  const [emailMode, setEmailMode] = useState<EmailAuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [importCode, setImportCode] = useState(passcode);
  const [importingCode, setImportingCode] = useState(false);
  const [legacyImportMsg, setLegacyImportMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [draftCode, setDraftCode] = useState(passcode);
  const [vaultBadge, setVaultBadge] = useState('');
  const [copied, setCopied] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraftCode(passcode);
      setImportCode(passcode);
      setAuthError(consumePolishRedirectError());
      setAuthInfo(null);
      setLegacyImportMsg(null);
      setPassword('');
    }
  }, [open, passcode]);

  useEffect(() => {
    const code = passcode.trim();
    if (code.length < 3) {
      setVaultBadge('');
      return;
    }
    let cancelled = false;
    void deriveVaultId(code).then((id) => {
      if (!cancelled) {
        setVaultBadge(`#${id.slice(0, 4).toUpperCase()}`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [passcode]);

  if (!open) return null;

  const activeBookCount = state.books.filter((b) => !b.deletedAt).length;
  const firebaseReady = isFirebaseConfigured();

  const magicLink = draftCode.trim()
    ? `${window.location.origin}${window.location.pathname}?kod=${encodeURIComponent(draftCode.trim())}`
    : '';

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setSubmitting(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        onClose();
      } else {
        setAuthInfo('Przekierowywanie do logowania Google…');
      }
    } catch (err) {
      setAuthError(formatPolishAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLegacyCodeImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = importCode.trim();
    if (cleaned.length < 3) {
      setLegacyImportMsg({
        type: 'err',
        text: 'Wpisz stary tajny kod (minimum 3 znaki).',
      });
      return;
    }
    setImportingCode(true);
    setLegacyImportMsg(null);
    try {
      const vaultId = await deriveVaultId(cleaned);
      const remote = await fetchRemoteState(vaultId);
      const count = remote.books.filter((b) => !b.deletedAt).length;
      if (count === 0) {
        setLegacyImportMsg({
          type: 'err',
          text: 'Nie znaleziono książek dla tego kodu.',
        });
        return;
      }
      onImportState(remote);
      setLegacyImportMsg({
        type: 'ok',
        text: `Zaimportowano i połączono z kontem (${count} książek) ✨`,
      });
    } catch {
      setLegacyImportMsg({
        type: 'err',
        text: 'Nie udało się pobrać danych ze starego kodu. Sprawdź połączenie.',
      });
    } finally {
      setImportingCode(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    setSubmitting(true);
    try {
      if (emailMode === 'reset') {
        await sendPasswordReset(email);
        setAuthInfo('Link do zmiany hasła został wysłany na podany e-mail.');
      } else if (emailMode === 'signup') {
        await signUpWithEmail(email, password, displayName);
        setPassword('');
        onClose();
      } else {
        await signInWithEmail(email, password);
        setPassword('');
        onClose();
      }
    } catch (err) {
      setAuthError(formatPolishAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setSubmitting(true);
    try {
      await signOutFirebase();
      setAuthInfo('Wylogowano. Twoje książki pozostają zapisane lokalnie na tym urządzeniu.');
    } catch (err) {
      setAuthError(formatPolishAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMagicLink = async () => {
    if (!magicLink) return;
    try {
      await navigator.clipboard.writeText(magicLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePasscode(draftCode.trim());
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `biblioteka-agaty-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as LibraryState;
      if (!parsed || !Array.isArray(parsed.books) || typeof parsed.goals !== 'object') {
        setImportMsg('Nieprawidłowy plik kopii zapasowej.');
        return;
      }
      onImportState(parsed);
      setImportMsg('Zaimportowano bibliotekę ✨');
    } catch {
      setImportMsg('Nie udało się odczytać pliku.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#3F1D2B]/40 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-rise max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-pink-200 bg-[#FFF7FA] p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-pink-500" />
            <h2 className="font-display text-xl font-bold text-[#3F1D2B]">
              Konto i synchronizacja ✨
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="rounded-full bg-pink-100 p-2 text-pink-700 hover:bg-pink-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Method Tabs: Firebase Account vs Legacy Passcode */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-pink-100/80 p-1">
          <button
            type="button"
            onClick={() => {
              setModalTab('account');
              setAuthError(null);
              setAuthInfo(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
              modalTab === 'account'
                ? 'bg-white text-pink-700 shadow-xs'
                : 'text-[#8A5A6E] hover:text-[#3F1D2B]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Konto (Google / E-mail)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setModalTab('passcode');
              setAuthError(null);
              setAuthInfo(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
              modalTab === 'passcode'
                ? 'bg-white text-pink-700 shadow-xs'
                : 'text-[#8A5A6E] hover:text-[#3F1D2B]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Kod iPhone ↔ iPad</span>
          </button>
        </div>

        {modalTab === 'account' ? (
          <div className="mt-4">
            {!firebaseReady && (
              <div className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                Logowanie w chmurze nie jest skonfigurowane w tej kompilacji. Działa zapis lokalny
                oraz zakładka „Kod iPhone ↔ iPad”.
              </div>
            )}

            {firebaseUser ? (
              <div className="space-y-3 rounded-2xl border border-pink-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-pink-500">
                      Zalogowano w chmurze
                    </p>
                    <p className="mt-0.5 text-base font-bold text-[#3F1D2B]">
                      {firebaseUser.displayName || firebaseUser.email || 'Agata'}
                    </p>
                    {firebaseUser.email && (
                      <p className="text-xs text-[#8A5A6E]">{firebaseUser.email}</p>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      !isOnline
                        ? 'bg-amber-100 text-amber-800'
                        : status === 'syncing'
                          ? 'bg-pink-100 text-pink-700'
                          : status === 'error'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {!isOnline
                      ? 'Offline (lokalnie)'
                      : status === 'syncing'
                        ? 'Synchronizuję...'
                        : status === 'error'
                          ? 'Błąd sieci'
                          : 'Zsynchronizowano'}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#6D3B50]">
                  Masz zapisanych <strong className="text-pink-600">{activeBookCount}</strong>{' '}
                  książek. Zmiany zapisują się automatycznie na iPhonie, iPadzie i komputerze —
                  również w trybie offline.
                </p>

                {lastSyncedAt && (
                  <p className="text-[11px] text-[#8A5A6E]">
                    Ostatnia synchronizacja: {new Date(lastSyncedAt).toLocaleTimeString('pl-PL')}
                  </p>
                )}

                {authInfo && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    {authInfo}
                  </div>
                )}
                {authError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {authError}
                  </div>
                )}

                <form
                  onSubmit={handleLegacyCodeImport}
                  className="space-y-2 rounded-xl border border-pink-100 bg-[#FFF7FA] p-3"
                >
                  <p className="text-xs font-bold text-[#3F1D2B]">
                    Przenieś książki ze starego kodu
                  </p>
                  <p className="text-[11px] leading-relaxed text-[#8A5A6E]">
                    Masz książki zapisane pod starym kodem iPhone ↔ iPad? Wpisz go raz, aby połączyć
                    z kontem Google/E-mail.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={importCode}
                      onChange={(e) => setImportCode(e.target.value)}
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="np. agata-potter"
                      className="flex-1 rounded-xl border border-pink-200 bg-white px-3 py-1.5 text-xs font-medium focus:border-pink-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={importingCode}
                      className="shrink-0 rounded-xl bg-pink-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-pink-600 disabled:opacity-50"
                    >
                      {importingCode ? 'Pobieram…' : 'Zaimportuj do konta'}
                    </button>
                  </div>
                  {legacyImportMsg && (
                    <div
                      className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                        legacyImportMsg.type === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {legacyImportMsg.text}
                    </div>
                  )}
                </form>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/60 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Wyloguj się
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl bg-gradient-to-r from-[#EC4899] to-[#DB2777] px-4 py-2 text-xs font-bold text-white shadow-sm hover:brightness-105"
                  >
                    Gotowe
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <p className="text-xs leading-relaxed text-[#6D3B50]">
                  Zaloguj się przez Google albo swój e-mail, aby Twoja biblioteczka i cele
                  czytelnicze automatycznie synchronizowały się między wszystkimi urządzeniami.
                </p>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={submitting || !firebaseReady}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-pink-200 bg-white px-4 py-2.5 text-sm font-bold text-[#3F1D2B] shadow-xs transition hover:bg-pink-50 disabled:opacity-50"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Zaloguj przez Google</span>
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className="grow border-t border-pink-200" />
                  <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#8A5A6E]">
                    lub e-mail i hasło
                  </span>
                  <div className="grow border-t border-pink-200" />
                </div>

                <div className="grid grid-cols-3 gap-1 rounded-xl bg-pink-100/70 p-1 text-xs">
                  {(
                    [
                      ['signin', 'Zaloguj się'],
                      ['signup', 'Załóż konto'],
                      ['reset', 'Resetuj hasło'],
                    ] as const
                  ).map(([modeKey, label]) => (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() => {
                        setEmailMode(modeKey);
                        setAuthError(null);
                        setAuthInfo(null);
                      }}
                      className={`rounded-lg py-1.5 font-bold transition ${
                        emailMode === modeKey
                          ? 'bg-white text-pink-700 shadow-xs'
                          : 'text-[#8A5A6E] hover:text-[#3F1D2B]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3">
                  {emailMode === 'signup' && (
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wide text-pink-700">
                        Twoje imię (opcjonalnie)
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="np. Agata"
                        className="mt-1 w-full rounded-2xl border border-pink-200 bg-white px-3.5 py-2 text-sm focus:border-pink-400 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-pink-700">
                      Adres e-mail
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="agata@example.com"
                      className="mt-1 w-full rounded-2xl border border-pink-200 bg-white px-3.5 py-2 text-sm focus:border-pink-400 focus:outline-none"
                    />
                  </div>

                  {emailMode !== 'reset' && (
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold uppercase tracking-wide text-pink-700">
                          Hasło (min. 6 znaków)
                        </label>
                        {emailMode === 'signin' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEmailMode('reset');
                              setAuthError(null);
                              setAuthInfo(null);
                            }}
                            className="text-[11px] font-bold text-pink-600 hover:underline"
                          >
                            Nie pamiętasz hasła?
                          </button>
                        )}
                      </div>
                      <input
                        type="password"
                        required
                        minLength={6}
                        autoComplete={emailMode === 'signin' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        className="mt-1 w-full rounded-2xl border border-pink-200 bg-white px-3.5 py-2 text-sm focus:border-pink-400 focus:outline-none"
                      />
                    </div>
                  )}

                  {authInfo && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                      {authInfo}
                    </div>
                  )}

                  {authError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !firebaseReady}
                    className="w-full rounded-2xl bg-gradient-to-r from-[#EC4899] to-[#DB2777] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
                  >
                    {submitting
                      ? 'Chwileczkę...'
                      : emailMode === 'signup'
                        ? 'Załóż konto'
                        : emailMode === 'reset'
                          ? 'Wyślij link resetujący'
                          : 'Zaloguj się'}
                  </button>
                </form>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4">
            <p className="text-xs leading-relaxed text-[#6D3B50]">
              Wpisz swój tajny kod (np. <span className="font-semibold">agata-lumos-2026</span>) na
              iPhonie i iPadzie — albo wyślij sobie magiczny link jednym kliknięciem.
            </p>

            <form onSubmit={handleSave} className="mt-3 space-y-3">
              <div>
                <label className="text-xs font-bold uppercase tracking-wide text-pink-700">
                  Tajny kod synchronizacji
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    value={draftCode}
                    onChange={(e) => setDraftCode(e.target.value)}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Wpisz min. 3 znaki, np. agata-potter"
                    className="flex-1 rounded-2xl border border-pink-200 bg-white px-3.5 py-2 text-sm font-medium focus:border-pink-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-2xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600"
                  >
                    Połącz
                  </button>
                </div>
              </div>
            </form>

            {passcode && (
              <div className="mt-4 space-y-3 rounded-2xl border border-pink-200 bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#6D3B50]">
                      Status:{' '}
                      <strong className="text-pink-600">
                        {status === 'syncing'
                          ? 'Synchronizuję...'
                          : status === 'synced'
                            ? 'Zsynchronizowano'
                            : status === 'error'
                              ? 'Błąd połączenia'
                              : 'Tylko lokalnie'}
                      </strong>
                    </span>
                    {vaultBadge && (
                      <span
                        title="ID skarbca — powinno być takie samo na obu urządzeniach"
                        className="rounded-full bg-pink-100 px-2 py-0.5 text-[10px] font-bold text-pink-700"
                      >
                        {vaultBadge} • {activeBookCount} ks.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onSyncNow}
                    className="inline-flex items-center gap-1 rounded-full bg-pink-100 px-3 py-1 text-xs font-bold text-pink-700 hover:bg-pink-200"
                  >
                    <RefreshCw className={`h-3 w-3 ${status === 'syncing' ? 'animate-spin' : ''}`} />
                    Synchronizuj teraz
                  </button>
                </div>

                {lastSyncedAt && (
                  <p className="text-[11px] text-[#8A5A6E]">
                    Ostatnia synchronizacja: {new Date(lastSyncedAt).toLocaleTimeString('pl-PL')}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleCopyMagicLink}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-2 text-xs font-bold text-pink-700 transition hover:bg-pink-50"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Skopiowano magiczny link!' : 'Kopiuj magiczny link dla iPada'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Backup / Restore */}
        <div className="mt-4 rounded-2xl border border-pink-200/80 bg-white p-3.5">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6D3B50]">
            Kopia zapasowa (JSON)
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-1.5 text-xs font-semibold text-pink-700 hover:bg-pink-50"
            >
              <Download className="h-3.5 w-3.5" />
              Pobierz kopię
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-1.5 text-xs font-semibold text-pink-700 hover:bg-pink-50">
              <Upload className="h-3.5 w-3.5" />
              Wczytaj z pliku
              <input
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
          </div>
          {importMsg && <p className="mt-2 text-xs font-semibold text-pink-600">{importMsg}</p>}
        </div>
      </div>
    </div>
  );
}
