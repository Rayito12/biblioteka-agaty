import { useState } from 'react';

interface PinkStarsProps {
  rating?: number;
  onChange?: (rating: number) => void;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

const SIZE_MAP = {
  sm: 'w-4 h-4',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
};

export function PinkStars({ rating = 0, onChange, size = 'md', showLabel = false }: PinkStarsProps) {
  const [poppedStar, setPoppedStar] = useState<number | null>(null);
  const interactive = Boolean(onChange);

  const handleSelect = (star: number) => {
    if (!onChange) return;
    setPoppedStar(star);
    onChange(rating === star ? 0 : star);
    setTimeout(() => setPoppedStar(null), 260);
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <div
        className="inline-flex items-center gap-1"
        role={interactive ? 'radiogroup' : undefined}
        aria-label="Ocena w różowych gwiazdkach"
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= rating;
          const isPopping = poppedStar === star;

          if (!interactive) {
            return (
              <svg
                key={star}
                viewBox="0 0 24 24"
                className={`${SIZE_MAP[size]} shrink-0 transition-transform ${
                  filled
                    ? 'text-[#EC4899] drop-shadow-[0_1px_4px_rgba(236,72,153,0.45)]'
                    : 'text-[#F5C6D9]'
                }`}
                fill={filled ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth={filled ? 1.5 : 1.75}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"
                />
              </svg>
            );
          }

          return (
            <button
              key={star}
              type="button"
              onClick={() => handleSelect(star)}
              aria-label={`${star} z 5 różowych gwiazdek`}
              aria-checked={filled}
              className={`rounded-full p-0.5 transition-transform active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 ${
                isPopping ? 'animate-star-pop' : ''
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className={`${SIZE_MAP[size]} transition-colors ${
                  filled
                    ? 'text-[#EC4899] drop-shadow-[0_2px_6px_rgba(236,72,153,0.45)]'
                    : 'text-[#F3B8D0] hover:text-[#F472B6]'
                }`}
                fill={filled ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth={filled ? 1.4 : 1.75}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"
                />
              </svg>
            </button>
          );
        })}
      </div>
      {showLabel && rating > 0 && (
        <span className="text-xs font-semibold text-pink-600">{rating}/5</span>
      )}
    </div>
  );
}
