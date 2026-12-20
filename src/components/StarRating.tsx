import { APP_ICONS } from '../lib/iconRegistry';

interface RatingBarProps {
  value: number | null;
  onChange?: (next: number) => void;
  variant?: 'star' | 'beer';
  label?: string;
}

export function RatingBar({ value, onChange, variant = 'star', label }: RatingBarProps) {
  const numeric = value ?? 0;
  const Icon = variant === 'beer' ? APP_ICONS.beer : APP_ICONS.star;
  const activeColor = variant === 'beer' ? 'text-amber-500' : 'text-emerald-600';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {label && <span className="text-sm font-semibold text-[var(--color-ink)]">{label}</span>}
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((step) => {
          const filled = numeric >= step - 0.25;
          if (!onChange) {
            return (
              <Icon
                key={step}
                className={`h-4 w-4 ${filled ? activeColor : 'text-slate-200'}`}
                fill={filled && variant === 'star' ? 'currentColor' : 'none'}
              />
            );
          }
          return (
            <button
              key={step}
              type="button"
              onClick={() => onChange(step)}
              className="flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-slate-100 active:scale-90 sm:h-11 sm:w-11"
              aria-label={`${label ?? 'Note'} : ${step} sur 5`}
              aria-pressed={numeric === step}
            >
              <Icon
                className={`h-5 w-5 ${filled ? activeColor : 'text-slate-300'}`}
                fill={filled && variant === 'star' ? 'currentColor' : 'none'}
              />
            </button>
          );
        })}
        <span className="score-mono ml-1 w-8 text-right text-xs font-bold text-[var(--color-muted)]">
          {value !== null && value !== undefined ? value.toFixed(1) : '—'}
        </span>
      </div>
    </div>
  );
}
