import { Beer, Star } from 'lucide-react';

interface RatingBarProps {
  value: number | null;
  onChange?: (next: number) => void;
  variant?: 'star' | 'beer';
  label?: string;
}

export function RatingBar({ value, onChange, variant = 'star', label }: RatingBarProps) {
  const numeric = value ?? 0;
  const Icon = variant === 'beer' ? Beer : Star;
  const activeColor = variant === 'beer' ? 'text-[var(--color-amber)]' : 'text-[var(--color-fairway)]';

  return (
    <div className="flex items-center justify-between gap-2">
      {label && <span className="text-sm font-medium text-[var(--color-ink)]">{label}</span>}
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((step) => {
          const filled = numeric >= step - 0.25;
          if (!onChange) {
            return (
              <Icon
                key={step}
                className={`h-4 w-4 ${filled ? activeColor : 'text-[var(--color-hairline)]'}`}
                fill={filled && variant === 'star' ? 'currentColor' : 'none'}
              />
            );
          }
          return (
            <button
              key={step}
              type="button"
              onClick={() => onChange(step)}
              className="rounded-md p-1 transition-transform active:scale-90"
              aria-label={`${label ?? 'Note'} : ${step} sur 5`}
            >
              <Icon
                className={`h-5 w-5 ${filled ? activeColor : 'text-[var(--color-hairline)]'}`}
                fill={filled && variant === 'star' ? 'currentColor' : 'none'}
              />
            </button>
          );
        })}
        <span className="score-mono ml-1.5 w-7 text-right text-xs font-semibold text-[var(--color-muted)]">
          {value !== null && value !== undefined ? value.toFixed(1) : '—'}
        </span>
      </div>
    </div>
  );
}
