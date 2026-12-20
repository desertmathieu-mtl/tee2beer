import type { BadgeCode } from '../lib/database.types';
import { getBadgeIcon, GolfFlagHoleIcon } from '../lib/iconRegistry';

export { getBadgeIcon, GolfFlagHoleIcon };

interface BadgePillProps {
  kind: 'bonus' | 'malus' | 'whs' | 'estimated';
  label: string;
  code?: BadgeCode;
  title?: string;
}

export function BadgePill({ kind, label, code, title }: BadgePillProps) {
  if (kind === 'whs') {
    return (
      <span
        title={title}
        className="inline-flex items-center rounded-lg bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-800"
      >
        {label}
      </span>
    );
  }

  if (kind === 'estimated') {
    return (
      <span
        title={title}
        className="inline-flex items-center rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-800"
      >
        {label}
      </span>
    );
  }

  const Icon = getBadgeIcon(code, kind);

  if (kind === 'bonus') {
    return (
      <span
        title={title}
        className="inline-flex items-center gap-1 rounded-full border border-emerald-300/80 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 shadow-2xs"
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        {label}
      </span>
    );
  }

  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 rounded-full border border-rose-300/80 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 shadow-2xs"
    >
      <Icon className="h-3.5 w-3.5 shrink-0 text-rose-500" />
      {label}
    </span>
  );
}
