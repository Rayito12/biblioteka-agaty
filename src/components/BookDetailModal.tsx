import { useState } from 'react';
import { MessageSquareQuote, Plus, Trash2, X } from 'lucide-react';
import type { Book, Quote, Shelf } from '../types';
import { BookCover } from './BookCover';
import { PinkStars } from './PinkStars';

interface BookDetailModalProps {
  book: Book | null;
  onClose: () => void;
  onUpdate: (updated: Book, justFinished: boolean) => void;
  onDelete: (bookId: string) => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function BookDetailModal({ book, onClose, onUpdate, onDelete }: BookDetailModalProps) {
  const [quoteText, setQuoteText] = useState('');
  const [quotePage, setQuotePage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!book) return null;

  const total = book.totalPages && book.totalPages > 0 ? book.totalPages : undefined;
  const current = book.currentPage ?? 0;
  const pct = total ? Math.min(100, Math.round((current / total) * 100)) : 0;

  const patchBook = (patch: Partial<Book>) => {
    const wasFinished = book.shelf === 'finished';
    const nextShelf = patch.shelf ?? book.shelf;
    const justFinished = !wasFinished && nextShelf === 'finished';

    const next: Book = {
      ...book,
      ...patch,
      updatedAt: Date.now(),
    };

    if (justFinished && !next.finishedAt) {
      next.finishedAt = todayIso();
    }
    if (justFinished && total) {
      next.currentPage = total;
    }

    onUpdate(next, justFinished);
  };

  const handleAddQuote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteText.trim()) return;
    const newQuote: Quote = {
      id: crypto.randomUUID ? crypto.randomUUID() : `q-${Date.now()}`,
      text: quoteText.trim(),
      page: quotePage.trim() || undefined,
      createdAt: Date.now(),
    };
    patchBook({ quotes: [newQuote, ...book.quotes] });
    setQuoteText('');
    setQuotePage('');
  };

  const handleRemoveQuote = (quoteId: string) => {
    patchBook({ quotes: book.quotes.filter((q) => q.id !== quoteId) });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#3F1D2B]/40 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-rise max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-pink-200 bg-[#FFF7FA] p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-4">
            <BookCover
              title={book.title}
              author={book.author}
              coverUrl={book.coverUrl}
              className="h-32 w-22 sm:h-36 sm:w-24"
            />
            <div>
              <h2 className="font-display text-xl font-bold leading-snug text-[#3F1D2B]">
                {book.title}
              </h2>
              <p className="mt-1 text-sm font-medium text-[#8A5A6E]">{book.author}</p>

              <div className="mt-3">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-pink-600">
                  Ocena w różowych gwiazdkach
                </p>
                <PinkStars
                  rating={book.rating ?? 0}
                  onChange={(r) => patchBook({ rating: r || undefined })}
                  size="lg"
                  showLabel
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="rounded-full bg-pink-100 p-2 text-pink-700 transition hover:bg-pink-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Shelf Switcher */}
        <div className="mt-5">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6D3B50]">Półka</p>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'want', label: 'Chcę przeczytać' },
                { id: 'reading', label: 'Teraz czytam' },
                { id: 'finished', label: 'Przeczytane' },
              ] as Array<{ id: Shelf; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => patchBook({ shelf: opt.id })}
                className={`rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                  book.shelf === opt.id
                    ? 'border-pink-500 bg-pink-500 text-white shadow-sm'
                    : 'border-pink-200 bg-white text-[#6D3B50] hover:bg-pink-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Reading Progress */}
        {book.shelf === 'reading' && (
          <div className="mt-4 rounded-2xl border border-pink-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-pink-700">
                Postęp czytania {total ? `(${pct}%)` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  patchBook({
                    currentPage: total ? Math.min(total, current + 10) : current + 10,
                  })
                }
                className="rounded-full bg-pink-100 px-3 py-1 text-xs font-bold text-pink-700 hover:bg-pink-200"
              >
                +10 stron
              </button>
            </div>

            {total && (
              <input
                type="range"
                min={0}
                max={total}
                value={Math.min(total, current)}
                onChange={(e) => patchBook({ currentPage: Number(e.target.value) })}
                className="mt-3 w-full accent-pink-500"
              />
            )}

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#6D3B50]">Przeczytane strony</label>
                <input
                  type="number"
                  min={0}
                  max={total}
                  value={current}
                  onChange={(e) =>
                    patchBook({ currentPage: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="mt-1 w-full rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-1.5 text-sm font-semibold focus:border-pink-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#6D3B50]">Wszystkie strony</label>
                <input
                  type="number"
                  min={1}
                  value={book.totalPages ?? ''}
                  placeholder="Np. 320"
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10);
                    patchBook({ totalPages: val > 0 ? val : undefined });
                  }}
                  className="mt-1 w-full rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-1.5 text-sm focus:border-pink-400 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Finish Date */}
        {book.shelf === 'finished' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pink-200 bg-white p-3.5">
            <label className="text-xs font-bold uppercase tracking-wide text-pink-700">
              Data ukończenia (liczy się do celu rocznego)
            </label>
            <input
              type="date"
              value={book.finishedAt ?? todayIso()}
              onChange={(e) => patchBook({ finishedAt: e.target.value })}
              className="rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-1.5 text-sm font-semibold text-[#3F1D2B] focus:border-pink-400 focus:outline-none"
            />
          </div>
        )}

        {/* Personal Notes */}
        <div className="mt-4">
          <label className="text-xs font-bold uppercase tracking-wide text-[#6D3B50]">
            Moje notatki i wrażenia
          </label>
          <textarea
            rows={3}
            value={book.notes ?? ''}
            onChange={(e) => patchBook({ notes: e.target.value })}
            placeholder="Co najbardziej Ci się podobało w tej historii?"
            className="mt-1.5 w-full rounded-2xl border border-pink-200 bg-white p-3 text-sm text-[#3F1D2B] placeholder:text-pink-300 focus:border-pink-400 focus:outline-none"
          />
        </div>

        {/* Favorite Quotes */}
        <div className="mt-4 rounded-2xl border border-pink-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-pink-700">
            <MessageSquareQuote className="h-4 w-4" />
            <span>Ulubione cytaty</span>
          </div>

          <form onSubmit={handleAddQuote} className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={quoteText}
              onChange={(e) => setQuoteText(e.target.value)}
              placeholder="Zapisz ulubiony cytat z książki..."
              className="flex-1 rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-2 text-sm focus:border-pink-400 focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={quotePage}
                onChange={(e) => setQuotePage(e.target.value)}
                placeholder="Str."
                className="w-16 rounded-xl border border-pink-200 bg-[#FFF7FA] px-2.5 py-2 text-sm focus:border-pink-400 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-pink-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-pink-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Dodaj
              </button>
            </div>
          </form>

          {book.quotes.length > 0 && (
            <ul className="mt-3 space-y-2">
              {book.quotes.map((q) => (
                <li
                  key={q.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-pink-100 bg-[#FFF7FA] px-3 py-2 text-sm"
                >
                  <div>
                    <p className="italic text-[#4C1D33]">„{q.text}”</p>
                    {q.page && (
                      <span className="mt-0.5 block text-[11px] font-semibold text-pink-600">
                        str. {q.page}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveQuote(q.id)}
                    aria-label="Usuń cytat"
                    className="rounded-lg p-1 text-pink-400 hover:bg-pink-100 hover:text-pink-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Delete Book */}
        <div className="mt-5 flex items-center justify-between border-t border-pink-200/70 pt-4">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-rose-700">Usunąć tę książkę?</span>
              <button
                type="button"
                onClick={() => {
                  onDelete(book.id);
                  onClose();
                }}
                className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                Tak, usuń
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-xl bg-pink-100 px-3 py-1.5 text-xs font-semibold text-pink-800"
              >
                Anuluj
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Usuń z biblioteki
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl bg-pink-500 px-5 py-2 text-sm font-bold text-white shadow-xs hover:bg-pink-600"
          >
            Gotowe
          </button>
        </div>
      </div>
    </div>
  );
}
