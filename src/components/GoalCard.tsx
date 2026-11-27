import { useState } from 'react';
import { Check, Pencil, Sparkles, Trophy, Wand2 } from 'lucide-react';
import { getHogwartsRank, getMotivationalPhrases } from '../data/magic';

interface GoalCardProps {
  year: number;
  readInYear: number;
  totalFinishedAllTime: number;
  target: number;
  onUpdateTarget: (newTarget: number) => void;
  availableYears?: number[];
  onSelectYear?: (year: number) => void;
  compact?: boolean;
}

export function GoalCard({
  year,
  readInYear,
  totalFinishedAllTime,
  target,
  onUpdateTarget,
  availableYears,
  onSelectYear,
  compact = false,
}: GoalCardProps) {
  const [editing, setEditing] = useState(false);
  const [draftTarget, setDraftTarget] = useState(String(target));
  const [phraseIndex, setPhraseIndex] = useState(0);

  const safeTarget = Math.max(1, target);
  const percent = Math.min(100, Math.round((readInYear / safeTarget) * 100));
  const phrases = getMotivationalPhrases(readInYear, safeTarget);
  const activePhrase = phrases[phraseIndex % phrases.length];
  const rank = getHogwartsRank(totalFinishedAllTime);

  const handleSaveTarget = () => {
    const parsed = Number.parseInt(draftTarget, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 365) {
      onUpdateTarget(parsed);
    } else {
      setDraftTarget(String(target));
    }
    setEditing(false);
  };

  return (
    <section className="rounded-3xl border border-pink-200/90 bg-white/95 p-4 shadow-sm shadow-pink-200/40 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-pink-100 text-pink-600">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-[#3F1D2B] sm:text-lg">
                Cel na rok {year}
              </h2>
              {availableYears && availableYears.length > 1 && onSelectYear && (
                <select
                  aria-label="Wybierz rok"
                  value={year}
                  onChange={(e) => onSelectYear(Number(e.target.value))}
                  className="rounded-full border border-pink-200 bg-pink-50 px-2 py-0.5 text-xs font-semibold text-pink-700 focus:outline-none focus:ring-2 focus:ring-pink-400"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <p className="text-xs text-[#8A5A6E]">
              Przeczytano{' '}
              <span className="font-bold text-pink-600">
                {readInYear} z {safeTarget}
              </span>{' '}
              książek ({percent}%)
            </p>
          </div>
        </div>

        {editing ? (
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={365}
              value={draftTarget}
              onChange={(e) => setDraftTarget(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSaveTarget()}
              aria-label="Liczba książek do przeczytania w roku"
              className="w-16 rounded-xl border border-pink-300 bg-pink-50/70 px-2.5 py-1 text-center text-sm font-bold text-pink-800 focus:outline-none focus:ring-2 focus:ring-pink-400"
              autoFocus
            />
            <button
              type="button"
              onClick={handleSaveTarget}
              className="inline-flex items-center gap-1 rounded-xl bg-pink-500 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-pink-600"
            >
              <Check className="h-3.5 w-3.5" />
              Zapisz
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftTarget(String(target));
              setEditing(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50/80 px-3 py-1.5 text-xs font-semibold text-pink-700 transition hover:bg-pink-100"
          >
            <Pencil className="h-3 w-3" />
            Zmień cel
          </button>
        )}
      </div>

      {/* Pink magical progress bar */}
      <div className="mt-3.5">
        <div className="h-3.5 w-full overflow-hidden rounded-full bg-pink-100 p-0.5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#F472B6] via-[#EC4899] to-[#DB2777] transition-all duration-500"
            style={{ width: `${Math.max(percent, readInYear > 0 ? 6 : 0)}%` }}
          />
        </div>
      </div>

      {/* Hogwarts Rank Pill */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-pink-100 bg-[#FFF7FA] px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-base" aria-hidden="true">
            {rank.current.emoji}
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-pink-500">
              Ranga Hogwartu
            </p>
            <p className="text-xs font-bold text-[#3F1D2B]">{rank.current.title}</p>
          </div>
        </div>
        {rank.next ? (
          <span className="rounded-full bg-pink-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-pink-700">
            Jeszcze {rank.booksToNext} do: {rank.next.emoji}
          </span>
        ) : (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            Najwyższa ranga!
          </span>
        )}
      </div>

      {/* Harry Potter Motivational Quote */}
      {!compact && (
        <div className="mt-3 rounded-2xl border border-pink-200/70 bg-gradient-to-br from-[#FFF0F6] to-[#FFE4F0] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-pink-600">
              <Wand2 className="h-3.5 w-3.5" />
              <span>{activePhrase.tag}</span>
            </div>
            <button
              type="button"
              onClick={() => setPhraseIndex((i) => i + 1)}
              className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-pink-700 shadow-xs transition hover:bg-white"
            >
              <Sparkles className="h-3 w-3 text-pink-500" />
              Inne zaklęcie
            </button>
          </div>
          <p className="mt-1.5 text-sm font-medium leading-relaxed text-[#4C1D33]">
            {activePhrase.text}
          </p>
        </div>
      )}
    </section>
  );
}
