import { useMemo, useState } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import type { BadgeCode } from '../lib/database.types';
import { BADGE_META } from '../lib/format';
import { APP_ICONS } from '../lib/iconRegistry';
import { BadgeMedallion } from './BadgeMedallion';

interface BadgeTrophyWallProps {
  countsByCode: Partial<Record<BadgeCode, number>>;
  playerName?: string;
}

type TrophyFilter = 'all' | 'unlocked' | 'bonus' | 'malus';

interface BadgeGroupConfig {
  id: 'highlight' | 'chaos' | 'auto_bonus' | 'auto_malus';
  title: string;
  subtitle: string;
  codes: BadgeCode[];
}

export const PROFILE_BADGE_GROUPS: BadgeGroupConfig[] = [
  {
    id: 'highlight',
    title: "Coups d'éclat",
    subtitle: 'Attribués à la carte',
    codes: ['longest_drive', 'best_iron_7', 'best_approach', 'best_putter'],
  },
  {
    id: 'chaos',
    title: 'Chaos & chambrage',
    subtitle: 'Attribués à la carte',
    codes: ['woodcutter', 'sandbox', 'submarine', 'windshield_wiper'],
  },
  {
    id: 'auto_bonus',
    title: 'Trophées automatiques',
    subtitle: 'Attribués automatiquement',
    codes: [
      'stroke_winner',
      'match_play_king',
      'remontada',
      'sniper',
      'metronome',
      'clubhouse_pillar',
    ],
  },
  {
    id: 'auto_malus',
    title: 'Malus automatiques',
    subtitle: 'Attribués automatiquement',
    codes: [
      'red_lantern',
      'duel_victim',
      'house_of_cards',
      'lumberjack',
      'rollercoaster',
      'course_ghost',
    ],
  },
];

export const ALL_PROFILE_BADGE_CODES: BadgeCode[] = PROFILE_BADGE_GROUPS.flatMap((g) => g.codes);

const AwardIcon = APP_ICONS.awards;
const EmptySparklesIcon = APP_ICONS.bonusFallback;

/**
 * Vitrine de badges ronds façon MisterProno sur carte blanche lumineuse :
 * - Tous les titres possibles sont affichés (grisé tant que count === 0).
 * - Dès qu'un titre est débloqué (count >= 1), le médaillon passe en couleur avec sa pastille de décompte.
 * - Clic sur un médaillon : affiche son détail inline sans modale.
 */
export function BadgeTrophyWall({ countsByCode, playerName }: BadgeTrophyWallProps) {
  const [filter, setFilter] = useState<TrophyFilter>('all');
  const [selectedCode, setSelectedCode] = useState<BadgeCode | null>(null);

  const summary = useMemo(() => {
    let unlockedCount = 0;
    let totalEarned = 0;
    let bonusEarned = 0;
    let malusEarned = 0;
    for (const code of ALL_PROFILE_BADGE_CODES) {
      const qty = countsByCode[code] ?? 0;
      if (qty > 0) {
        unlockedCount += 1;
        totalEarned += qty;
        if (BADGE_META[code].polarity === 'bonus') bonusEarned += qty;
        else malusEarned += qty;
      }
    }
    const pct = Math.round((unlockedCount / ALL_PROFILE_BADGE_CODES.length) * 100);
    return { unlockedCount, totalEarned, bonusEarned, malusEarned, pct };
  }, [countsByCode]);

  const visibleGroups = useMemo(() => {
    return PROFILE_BADGE_GROUPS.map((group) => {
      const codes = group.codes.filter((code) => {
        const qty = countsByCode[code] ?? 0;
        if (filter === 'unlocked') return qty > 0;
        if (filter === 'bonus') return BADGE_META[code].polarity === 'bonus';
        if (filter === 'malus') return BADGE_META[code].polarity === 'malus';
        return true;
      });
      return { ...group, codes };
    }).filter((g) => g.codes.length > 0);
  }, [countsByCode, filter]);

  const activeSelection: BadgeCode | null = useMemo(() => {
    if (selectedCode) return selectedCode;
    const firstUnlocked = ALL_PROFILE_BADGE_CODES.find((c) => (countsByCode[c] ?? 0) > 0);
    return firstUnlocked ?? ALL_PROFILE_BADGE_CODES[0];
  }, [selectedCode, countsByCode]);

  const activeMeta = activeSelection ? BADGE_META[activeSelection] : null;
  const activeQty = activeSelection ? countsByCode[activeSelection] ?? 0 : 0;

  return (
    <div className="fun-card space-y-4 rounded-3xl p-4 sm:p-5">
      {/* En-tête + filtres */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <AwardIcon className="h-5 w-5 text-emerald-600" />
            <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Collection de badges
            </h3>
            <span className="score-mono rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200">
              {summary.unlockedCount}/{ALL_PROFILE_BADGE_CODES.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            {summary.totalEarned > 0
              ? `${summary.totalEarned} badge${summary.totalEarned > 1 ? 's' : ''} cumulé${summary.totalEarned > 1 ? 's' : ''} (+${summary.bonusEarned} Bonus • ${summary.malusEarned} Malus)`
              : 'Grisés tant que non débloqués — clique sur un médaillon pour voir la règle.'}
          </p>
        </div>

        {/* Filtres tactiles >= 44px */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `Tous (${ALL_PROFILE_BADGE_CODES.length})` },
              { id: 'unlocked', label: `Débloqués (${summary.unlockedCount})` },
              { id: 'bonus', label: 'Bonus' },
              { id: 'malus', label: 'Malus' },
            ] as const
          ).map((tab) => {
            const isActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[44px] rounded-full px-3.5 text-xs font-extrabold transition ${
                  isActive
                    ? 'hero-fairway text-white shadow-xs'
                    : 'border border-[var(--color-hairline)] bg-[var(--color-linen)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Jauge de complétion */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-[var(--color-muted)]">
          <span>Progression de la vitrine</span>
          <span className="score-mono font-extrabold text-emerald-700">{summary.pct} %</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200/70">
          <div
            style={{ width: `${summary.pct}%` }}
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-400 transition-all duration-500"
          />
        </div>
      </div>

      {/* Panneau de détail inline du médaillon sélectionné (zéro modale) */}
      {activeSelection && activeMeta && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-xs transition ${
            activeQty > 0
              ? activeMeta.polarity === 'bonus'
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-rose-200 bg-rose-50/70'
              : 'border-[var(--color-hairline)] bg-[var(--color-linen)]/80'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <BadgeMedallion
              code={activeSelection}
              polarity={activeMeta.polarity}
              unlocked={activeQty > 0}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="font-display text-sm font-extrabold text-[var(--color-ink)]">
                  {activeMeta.label}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                    activeMeta.polarity === 'bonus'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {activeMeta.polarity === 'bonus' ? 'Bonus' : 'Malus'}
                </span>
                <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-bold text-[var(--color-muted)] ring-1 ring-slate-200">
                  {activeMeta.source === 'manual' ? 'Scan / carte' : 'Auto'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">{activeMeta.description}</p>
            </div>
          </div>

          <div className="shrink-0">
            {activeQty > 0 ? (
              <span className="score-mono inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-extrabold text-amber-300 shadow-2xs">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Débloqué ×{activeQty}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-500 ring-1 ring-slate-200">
                <Lock className="h-3.5 w-3.5" />
                Verrouillé
              </span>
            )}
          </div>
        </div>
      )}

      {/* Grilles de médaillons ronds par famille */}
      {visibleGroups.length === 0 ? (
        <div className="rounded-2xl bg-[var(--color-linen)] p-6 text-center text-xs text-[var(--color-muted)]">
          <EmptySparklesIcon className="mx-auto mb-1.5 h-5 w-5 text-slate-400" />
          {playerName ? `${playerName} n'a` : 'Tu n’as'} pas encore débloqué de badge dans ce
          filtre.
        </div>
      ) : (
        <div className="space-y-5">
          {visibleGroups.map((group) => (
            <div key={group.id} className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 border-b border-[var(--color-hairline)]/70 pb-1.5">
                <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--color-ink)]">
                  {group.title}
                </h4>
                <span className="text-[11px] font-semibold text-[var(--color-muted)]">
                  {group.subtitle}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-x-2 gap-y-3.5 sm:grid-cols-4 md:grid-cols-6">
                {group.codes.map((code) => {
                  const meta = BADGE_META[code];
                  const qty = countsByCode[code] ?? 0;
                  const unlocked = qty > 0;
                  const isSelected = activeSelection === code;

                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setSelectedCode(code)}
                      aria-pressed={isSelected}
                      title={`${meta.label} — ${meta.description}`}
                      className={`group flex flex-col items-center rounded-2xl p-1.5 text-center transition ${
                        isSelected
                          ? 'bg-emerald-50/80 ring-2 ring-emerald-400'
                          : 'hover:bg-[var(--color-linen)]/80'
                      }`}
                    >
                      <BadgeMedallion
                        code={code}
                        polarity={meta.polarity}
                        unlocked={unlocked}
                        count={qty}
                        size="lg"
                        interactiveHover
                      />

                      <span
                        className={`mt-2 line-clamp-2 text-[11px] font-extrabold leading-tight ${
                          unlocked ? 'text-[var(--color-ink)]' : 'text-slate-400'
                        }`}
                      >
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
