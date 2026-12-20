import { X } from 'lucide-react';
import type { ManualBadgeCode, Player } from '../lib/database.types';
import { MANUAL_MATCH_BADGES } from '../lib/format';
import { APP_ICONS, getBadgeIcon } from '../lib/iconRegistry';

const ChaosIcon = APP_ICONS.chaosCategory;
const HighlightIcon = APP_ICONS.highlightCategory;

interface ManualBadgesPickerProps {
  players: Player[];
  value: Partial<Record<ManualBadgeCode, string>>;
  onChange: (next: Partial<Record<ManualBadgeCode, string>>) => void;
}

/**
 * Sélecteur ludique des 8 badges de match manuels (optionnels, 1 titulaire max par badge) :
 * - Chaos / chambrage : Bûcheron, Bac à sable, Sous-marin, Essuie-glace
 * - Coups d'éclat     : Plus long driver, Plus beau 7, L'approche, Le putter
 */
export function ManualBadgesPicker({ players, value, onChange }: ManualBadgesPickerProps) {
  const chaosBadges = MANUAL_MATCH_BADGES.filter((b) => b.category === 'chaos');
  const highlightBadges = MANUAL_MATCH_BADGES.filter((b) => b.category === 'highlight');

  function toggleBadgeHolder(code: ManualBadgeCode, playerId: string) {
    const next = { ...value };
    if (next[code] === playerId) {
      delete next[code];
    } else {
      next[code] = playerId;
    }
    onChange(next);
  }

  function clearBadge(code: ManualBadgeCode) {
    const next = { ...value };
    delete next[code];
    onChange(next);
  }

  const assignedCount = Object.values(value).filter(Boolean).length;

  function renderBadgeCard(badge: (typeof MANUAL_MATCH_BADGES)[number]) {
    const Icon = getBadgeIcon(badge.code, badge.polarity);
    const selectedId = value[badge.code] ?? '';
    const isChaos = badge.category === 'chaos';

    return (
      <div
        key={badge.code}
        className={`rounded-2xl border p-3 transition ${
          selectedId
            ? isChaos
              ? 'border-rose-300 bg-rose-50/70'
              : 'border-emerald-300 bg-emerald-50/70'
            : 'border-[var(--color-hairline)] bg-[var(--color-linen)]/60'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                isChaos ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-[var(--color-ink)]">
                {badge.label}
              </p>
              <p className="truncate text-[10px] font-medium text-[var(--color-muted)]">
                {badge.description}
              </p>
            </div>
          </div>

          {selectedId && (
            <button
              type="button"
              onClick={() => clearBadge(badge.code)}
              aria-label={`Retirer le badge ${badge.label}`}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[var(--color-muted)] shadow-2xs hover:text-[var(--color-ink)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {players.map((p) => {
            const active = selectedId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleBadgeHolder(badge.code, p.id)}
                className={`min-h-[36px] rounded-full px-3 text-[11px] font-extrabold transition ${
                  active
                    ? isChaos
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-emerald-600 text-white shadow-xs'
                    : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:border-slate-300 hover:text-[var(--color-ink)]'
                }`}
              >
                {p.display_name}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-[var(--color-muted)]">
          Optionnel — 1 titulaire max par badge (appuie à nouveau pour retirer)
        </p>
        {assignedCount > 0 && (
          <span className="score-mono rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
            {assignedCount} attribué{assignedCount > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {players.length === 0 ? (
        <p className="rounded-2xl bg-[var(--color-linen)] p-4 text-center text-xs text-[var(--color-muted)]">
          Associe ou sélectionne d'abord au moins un joueur pour attribuer les badges de match.
        </p>
      ) : (
        <div className="space-y-4">
          {/* Chaos / chambrage */}
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
              <ChaosIcon className="h-3.5 w-3.5" />
              Chaos / chambrage
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {chaosBadges.map(renderBadgeCard)}
            </div>
          </div>

          {/* Coups d'éclat */}
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
              <HighlightIcon className="h-3.5 w-3.5" />
              Coups d'éclat
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {highlightBadges.map(renderBadgeCard)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
