import { Sparkles } from 'lucide-react';

interface SparkleCelebrationProps {
  message: string | null;
}

const PARTICLES = [
  { left: '12%', delay: '0ms', size: 'text-xl', symbol: '✨' },
  { left: '24%', delay: '120ms', size: 'text-2xl', symbol: '💖' },
  { left: '37%', delay: '60ms', size: 'text-lg', symbol: '⭐' },
  { left: '50%', delay: '0ms', size: 'text-2xl', symbol: '🪄' },
  { left: '63%', delay: '140ms', size: 'text-xl', symbol: '✨' },
  { left: '76%', delay: '80ms', size: 'text-2xl', symbol: '🌸' },
  { left: '88%', delay: '160ms', size: 'text-xl', symbol: '⭐' },
];

export function SparkleCelebration({ message }: SparkleCelebrationProps) {
  if (!message) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center px-4 md:bottom-8">
      <div className="relative flex w-full max-w-md justify-center">
        {PARTICLES.map((p, idx) => (
          <span
            key={idx}
            style={{ left: p.left, animationDelay: p.delay }}
            className={`animate-sparkle-float absolute -top-4 select-none ${p.size}`}
          >
            {p.symbol}
          </span>
        ))}
      </div>
      <div className="animate-modal-rise flex items-center gap-2.5 rounded-2xl border border-pink-300 bg-gradient-to-r from-[#EC4899] to-[#DB2777] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-pink-500/25">
        <Sparkles className="h-4 w-4 shrink-0 text-amber-200" />
        <span>{message}</span>
      </div>
    </div>
  );
}
