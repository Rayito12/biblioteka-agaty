import { BookOpen, Calendar, MessageSquareQuote, Play } from 'lucide-react';
import type { Book } from '../types';
import { BookCover } from './BookCover';
import { PinkStars } from './PinkStars';

interface BookCardProps {
  book: Book;
  onOpen: (book: Book) => void;
  onQuickStartReading?: (book: Book) => void;
  onQuickProgressBump?: (book: Book) => void;
}

export function BookCard({
  book,
  onOpen,
  onQuickStartReading,
  onQuickProgressBump,
}: BookCardProps) {
  const total = book.totalPages && book.totalPages > 0 ? book.totalPages : undefined;
  const current = book.currentPage ?? 0;
  const pct = total ? Math.min(100, Math.round((current / total) * 100)) : 0;

  return (
    <article
      onClick={() => onOpen(book)}
      className="group flex cursor-pointer gap-3.5 rounded-3xl border border-pink-200/80 bg-white/95 p-3.5 shadow-xs transition hover:border-pink-300 hover:shadow-md hover:shadow-pink-200/40 active:scale-[0.99]"
    >
      <BookCover
        title={book.title}
        author={book.author}
        coverUrl={book.coverUrl}
        className="h-28 w-20 sm:h-32 sm:w-22"
      />

      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div>
          <h3 className="font-display line-clamp-2 text-base font-bold leading-snug text-[#3F1D2B] group-hover:text-pink-700">
            {book.title}
          </h3>
          <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[#8A5A6E]">
            {book.author}
          </p>
        </div>

        {/* Shelf-specific footer */}
        <div className="mt-2.5 space-y-2">
          {book.shelf === 'finished' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PinkStars rating={book.rating ?? 0} size="sm" />
              {book.finishedAt && (
                <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2 py-0.5 text-[11px] font-medium text-pink-700">
                  <Calendar className="h-3 w-3" />
                  {book.finishedAt}
                </span>
              )}
            </div>
          )}

          {book.shelf === 'reading' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-pink-700">
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="h-3 w-3" />
                  {total ? `${current} / ${total} str. (${pct}%)` : `${current} str. przeczytanych`}
                </span>
                {onQuickProgressBump && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickProgressBump(book);
                    }}
                    className="rounded-full bg-pink-100 px-2 py-0.5 text-[11px] font-bold text-pink-700 transition hover:bg-pink-200"
                  >
                    +10 str.
                  </button>
                )}
              </div>
              {total && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-pink-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#F472B6] to-[#EC4899] transition-all"
                    style={{ width: `${Math.max(pct, current > 0 ? 4 : 0)}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {book.shelf === 'want' && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#8A5A6E]">
                {total ? `${total} stron` : 'Na magicznej liście'}
              </span>
              {onQuickStartReading && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickStartReading(book);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-pink-500 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-pink-600"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Zacznij czytać
                </button>
              )}
            </div>
          )}

          {(book.quotes.length > 0 || (book.notes && book.notes.trim().length > 0)) && (
            <div className="flex items-center gap-2 text-[11px] font-medium text-pink-600">
              {book.quotes.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2 py-0.5">
                  <MessageSquareQuote className="h-3 w-3" />
                  {book.quotes.length}{' '}
                  {book.quotes.length === 1 ? 'cytat' : book.quotes.length < 5 ? 'cytaty' : 'cytatów'}
                </span>
              )}
              {book.notes && book.notes.trim().length > 0 && (
                <span className="rounded-full bg-pink-50 px-2 py-0.5">📝 Notatka</span>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
