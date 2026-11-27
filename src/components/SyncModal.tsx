import { useEffect, useState } from 'react';
import { Check, Cloud, Copy, Download, RefreshCw, Upload, X } from 'lucide-react';
import { deriveVaultId } from '../lib/sync';
import type { LibraryState, SyncStatus } from '../types';

interface SyncModalProps {
  open: boolean;
  passcode: string;
  status: SyncStatus;
  lastSyncedAt: number | null;
  state: LibraryState;
  onClose: () => void;
  onSavePasscode: (code: string) => void;
  onSyncNow: () => void;
  onImportState: (imported: LibraryState) => void;
}

export function SyncModal({
  open,
  passcode,
  status,
  lastSyncedAt,
  state,
  onClose,
  onSavePasscode,
  onSyncNow,
  onImportState,
}: SyncModalProps) {
  const [draftCode, setDraftCode] = useState(passcode);
  const [vaultBadge, setVaultBadge] = useState('');
  const [copied, setCopied] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraftCode(passcode);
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

  const magicLink = draftCode.trim()
    ? `${window.location.origin}${window.location.pathname}?kod=${encodeURIComponent(draftCode.trim())}`
    : '';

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
              Synchronizacja iPhone ↔ iPad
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

        <p className="mt-2 text-xs leading-relaxed text-[#6D3B50]">
          Wpisz swój tajny kod (np. <span className="font-semibold">agata-lumos-2026</span>) na
          iPhonie i iPadzie — albo wyślij sobie magiczny link jednym kliknięciem.
        </p>

        <form onSubmit={handleSave} className="mt-4 space-y-3">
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
