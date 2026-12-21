import type { BadgeCode } from '../lib/database.types';
import { getBadgeIcon, GolfFlagHoleIcon } from '../lib/iconRegistry';
import { BadgeMedallion } from './BadgeMedallion';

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

  return (
    <span
      title={title}
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/95 bg-[#fafaf8] py-0.5 pl-0.5 pr-2.5 text-[11px] font-bold text-[var(--color-ink)] shadow-2xs"
    >
      <BadgeMedallion code={code} polarity={kind} size="xs" />
      {label}
    </span>
  );
}
