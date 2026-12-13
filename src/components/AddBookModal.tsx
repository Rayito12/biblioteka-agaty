import { useEffect, useState } from 'react';
import { Loader2, Search, Sparkles, X } from 'lucide-react';
import { searchBooks } from '../lib/booksApi';
import type { Book, BookSearchResult, Shelf } from '../types';
import { BookCover } from './BookCover';
import { PinkStars } from './PinkStars';

interface AddBookModalProps {
  open: boolean;
  defaultShelf: Shelf;
  onClose: () => void;
  onAdd: (book: Omit<Book, 'id' | 'createdAt' | 'updatedAt'>) => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AddBookModal({ open, defaultShelf, onClose, onAdd }: AddBookModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [totalPages, setTotalPages] = useState('');
  const [shelf, setShelf] = useState<Shelf>(defaultShelf);
  const [rating, setRating] = useState(5);
  const [finishedAt, setFinishedAt] = useState(todayIso());

  useEffect(() => {
    if (open) {
      setShelf(defaultShelf);
    }
  }, [open, defaultShelf]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(false);
      try {
        const found = await searchBooks(trimmed, controller.signal);
        setResults(found);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError(true);
        }
      } finally {
        setSearching(false);
      }
    }, 360);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, open]);

  if (!open) return null;

  const pickResult = (item: BookSearchResult) => {
    setTitle(item.title);
    setAuthor(item.author);
    setCoverUrl(item.coverUrl ?? '');
    setTotalPages(item.totalPages ? String(item.totalPages) : '');
    setResults([]);
    setQuery('');
  };

  const resetForm = () => {
    setQuery('');
    setResults([]);
    setTitle('');
    setAuthor('');
    setCoverUrl('');
    setTotalPages('');
    setRating(5);
    setFinishedAt(todayIso());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const pagesNum = totalPages ? Number.parseInt(totalPages, 10) : undefined;
    const validPages = pagesNum && pagesNum > 0 ? pagesNum : undefined;

    onAdd({
      title: title.trim(),
      author: author.trim() || 'Autor nieznany',
      coverUrl: coverUrl.trim() || undefined,
      shelf,
      rating: shelf === 'finished' ? rating || undefined : undefined,
      currentPage: shelf === 'finished' ? validPages : shelf === 'reading' ? 0 : undefined,
      totalPages: validPages,
      finishedAt: shelf === 'finished' ? finishedAt || todayIso() : undefined,
      notes: '',
      quotes: [],
    });

    resetForm();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#3F1D2B]/40 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-rise max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-pink-200 bg-[#FFF7FA] p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-pink-500" />
            <h2 className="font-display text-xl font-bold text-[#3F1D2B]">Dodaj książkę</h2>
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

        {/* Auto-search box */}
        <div className="mt-4">
          <label className="block text-xs font-bold uppercase tracking-wide text-pink-700">
            Wyszukaj książkę (okładka pobierze się automatycznie)
          </label>
          <div className="relative mt-1.5">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-pink-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Np. Harry Potter i Kamień Filozoficzny..."
              className="w-full rounded-2xl border border-pink-200 bg-white py-2.5 pr-10 pl-10 text-sm text-[#3F1D2B] placeholder:text-pink-300 focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-300/60"
            />
            {searching && (
              <Loader2 className="absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 animate-spin text-pink-500" />
            )}
          </div>

          {searchError && (
            <p className="mt-1.5 text-xs text-pink-700">
              Nie udało się połączyć z wyszukiwarką książek — możesz wpisać dane ręcznie poniżej.
            </p>
          )}

          {results.length > 0 && (
            <div className="mt-2 max-h-60 space-y-1.5 overflow-y-auto rounded-2xl border border-pink-200 bg-white p-2 shadow-sm">
              {results.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => pickResult(item)}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-pink-50"
                >
                  <BookCover
                    title={item.title}
                    author={item.author}
                    coverUrl={item.coverUrl}
                    className="h-14 w-10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-sm font-bold text-[#3F1D2B]">{item.title}</p>
                    <p className="line-clamp-1 text-xs text-[#8A5A6E]">{item.author}</p>
                    <p className="text-[11px] text-pink-500">
                      {item.publishedYear ? `${item.publishedYear} • ` : ''}
                      {item.totalPages ? `${item.totalPages} str.` : 'Kliknij, aby wybrać'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Book Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="flex items-start gap-3.5 rounded-2xl border border-pink-200/80 bg-white p-3">
            <BookCover
              title={title || 'Tytuł książki'}
              author={author || 'Autor'}
              coverUrl={coverUrl || undefined}
              className="h-24 w-16"
            />
            <div className="flex-1 space-y-2.5">
              <div>
                <label className="text-xs font-semibold text-[#6D3B50]">Tytuł *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Wpisz tytuł książki"
                  className="mt-0.5 w-full rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-1.5 text-sm font-medium focus:border-pink-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#6D3B50]">Autor</label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Np. J.K. Rowling"
                  className="mt-0.5 w-full rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-1.5 text-sm focus:border-pink-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[#6D3B50]">Liczba stron</label>
              <input
                type="number"
                min={1}
                value={totalPages}
                onChange={(e) => setTotalPages(e.target.value)}
                placeholder="Opcjonalnie"
                className="mt-1 w-full rounded-xl border border-pink-200 bg-white px-3 py-2 text-sm focus:border-pink-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#6D3B50]">Adres okładki (URL)</label>
              <input
                type="url"
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="Uzupełnia się automatycznie"
                className="mt-1 w-full rounded-xl border border-pink-200 bg-white px-3 py-2 text-sm focus:border-pink-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Shelf selector */}
          <div>
            <label className="text-xs font-semibold text-[#6D3B50]">Półka</label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'want', label: 'Chcę przeczytać' },
                  { id: 'reading', label: 'Teraz czytam' },
                  { id: 'finished', label: 'Przeczytane' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setShelf(opt.id)}
                  className={`rounded-2xl border px-2.5 py-2 text-xs font-bold transition ${
                    shelf === opt.id
                      ? 'border-pink-500 bg-pink-500 text-white shadow-sm'
                      : 'border-pink-200 bg-white text-[#6D3B50] hover:bg-pink-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {shelf === 'finished' && (
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-pink-200 bg-white p-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#6D3B50]">
                  Ocena w różowych gwiazdkach
                </label>
                <div className="mt-1.5">
                  <PinkStars rating={rating} onChange={setRating} size="md" showLabel />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#6D3B50]">
                  Data ukończenia
                </label>
                <input
                  type="date"
                  value={finishedAt}
                  onChange={(e) => setFinishedAt(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-pink-200 bg-[#FFF7FA] px-3 py-1.5 text-sm focus:border-pink-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl border border-pink-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#6D3B50] hover:bg-pink-50"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="rounded-2xl bg-gradient-to-r from-[#EC4899] to-[#DB2777] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-pink-500/25 transition hover:brightness-105"
            >
              Zapisz na półce ✨
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
