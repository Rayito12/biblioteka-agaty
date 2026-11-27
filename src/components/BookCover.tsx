import { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface BookCoverProps {
  title: string;
  author: string;
  coverUrl?: string;
  className?: string;
}

export function BookCover({ title, author, coverUrl, className = 'w-20 h-28' }: BookCoverProps) {
  const [imgError, setImgError] = useState(false);

  if (coverUrl && !imgError) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-xl border border-pink-200/80 bg-pink-50 shadow-sm ${className}`}
      >
        <img
          src={coverUrl}
          alt={`Okładka książki ${title}`}
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex shrink-0 flex-col justify-between overflow-hidden rounded-xl border border-pink-300/80 bg-gradient-to-br from-[#F9A8D4] via-[#EC4899] to-[#BE185D] p-2 text-white shadow-sm ${className}`}
    >
      <div className="flex items-center justify-between opacity-90">
        <Sparkles className="h-3.5 w-3.5 text-amber-200" />
        <span className="text-[9px] font-semibold uppercase tracking-wider text-pink-100">
          Tom
        </span>
      </div>
      <div className="my-auto py-1">
        <p className="font-display line-clamp-3 text-[11px] font-bold leading-tight text-white drop-shadow-sm">
          {title}
        </p>
      </div>
      <p className="line-clamp-1 text-[9px] font-medium text-pink-100/95">{author}</p>
    </div>
  );
}
