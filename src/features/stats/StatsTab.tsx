import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type {
  BadgeCode,
  HeadToHeadDuel,
  Player,
  PlayerStat,
  Round,
  RoundBadge,
  SeasonTitle,
} from '../../lib/database.types';
import { BADGE_META, formatDecimal, getInitials } from '../../lib/format';
import { APP_ICONS, getSeasonTitleBadgeCodes } from '../../lib/iconRegistry';
import { BadgeMedallion } from '../../components/BadgeMedallion';
import { BadgePill } from '../../components/BadgePill';

const AwardIcon = APP_ICONS.awards;
const StrokePlayIcon = APP_ICONS.strokePlay;
const MatchPlayIcon = APP_ICONS.matchPlay;
const DuelsIcon = APP_ICONS.duels;
const MedalIcon = APP_ICONS.medal;
const TrophyIcon = APP_ICONS.navStats;

interface StatsTabProps {
  groupId: string;
  rounds: Round[];
  roundBadges: RoundBadge[];
  playerStats: PlayerStat[];
  playersById: Record<string, Player>;
  duelsBySeason: Record<number, HeadToHeadDuel[]>;
  seasonTitlesByYear: Record<number, SeasonTitle[]>;
  onLoadSeasonDerived: (groupId: string, seasonYear: number) => Promise<void>;
  onSelectPlayer?: (playerId: string) => void;
}

const DEFAULT_SEASONS = [0, 2026, 2025, 2024];

export function StatsTab({
  groupId,
  rounds,
  roundBadges,
  playerStats,
  playersById,
  duelsBySeason,
  seasonTitlesByYear,
  onLoadSeasonDerived,
  onSelectPlayer,
}: StatsTabProps) {
  const [season, setSeason] = useState<number>(0);
  const [selectedDuelPlayerId, setSelectedDuelPlayerId] = useState<string>('all');
  const [inspectedBadgeCode, setInspectedBadgeCode] = useState<BadgeCode | null>(null);

  const availableSeasons = useMemo(() => {
    const yrs = new Set<number>(DEFAULT_SEASONS);
    for (const st of playerStats) yrs.add(st.season_year);
    const others = Array.from(yrs)
      .filter((y) => y !== 0)
      .sort((a, b) => b - a);
    return [0, ...others];
  }, [playerStats]);

  useEffect(() => {
    if (!duelsBySeason[season] || !seasonTitlesByYear[season]) {
      void onLoadSeasonDerived(groupId, season);
    }
  }, [groupId, season, duelsBySeason, seasonTitlesByYear, onLoadSeasonDerived]);

  const seasonStats = useMemo(() => {
    return playerStats
      .filter((st) => st.season_year === season)
      .sort((a, b) => {
        const idxA = a.handicap_index ?? 999;
        const idxB = b.handicap_index ?? 999;
        if (idxA !== idxB) return idxA - idxB;
        return (a.avg_equiv_18 ?? 999) - (b.avg_equiv_18 ?? 999);
      });
  }, [playerStats, season]);

  const topThree = seasonStats.slice(0, 3);

  const duels = duelsBySeason[season] ?? [];
  const filteredDuels = useMemo(() => {
    if (selectedDuelPlayerId === 'all') return duels;
    return duels.filter(
      (d) => d.player_a_id === selectedDuelPlayerId || d.player_b_id === selectedDuelPlayerId
    );
  }, [duels, selectedDuelPlayerId]);

  const seasonTitles = seasonTitlesByYear[season] ?? [];

  const badgeCountersByPlayer = useMemo(() => {
    const allowedRoundIds = new Set(
      rounds
        .filter((r) => season === 0 || Number(r.played_on.slice(0, 4)) === season)
        .map((r) => r.id)
    );
    const map = new Map<
      string,
      { bonusTotal: number; malusTotal: number; byCode: Partial<Record<BadgeCode, number>> }
    >();

    for (const rb of roundBadges) {
      if (!allowedRoundIds.has(rb.round_id)) continue;
      const entry = map.get(rb.player_id) ?? { bonusTotal: 0, malusTotal: 0, byCode: {} };
      if (rb.polarity === 'bonus') entry.bonusTotal += 1;
      else entry.malusTotal += 1;
      entry.byCode[rb.badge_code] = (entry.byCode[rb.badge_code] ?? 0) + 1;
      map.set(rb.player_id, entry);
    }

    return Array.from(map.entries()).sort(
      (a, b) => b[1].bonusTotal + b[1].malusTotal - (a[1].bonusTotal + a[1].malusTotal)
    );
  }, [rounds, roundBadges, season]);

  const inspectedMeta = inspectedBadgeCode ? BADGE_META[inspectedBadgeCode] : null;

  return (
    <section className="space-y-5">
      {/* Bannière Hero Fun */}
      <header className="hero-fairway relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
              Classement officiel • Calculs serveur Supabase
            </p>
            <h1 className="font-display mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Palmarès &amp; Duels
            </h1>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {availableSeasons.map((yr) => {
              const active = season === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSeason(yr)}
                  className={`min-h-[44px] shrink-0 rounded-full px-4 text-xs font-extrabold transition ${
                    active
                      ? 'hero-beer text-slate-950 shadow-sm'
                      : 'bg-white/15 text-emerald-50 hover:bg-white/25'
                  }`}
                >
                  {yr === 0 ? 'Toutes' : yr}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Podium Top 3 ludique */}
      {topThree.length >= 2 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {topThree.map((st, idx) => {
            const player = playersById[st.player_id];
            const podiumStyles = [
              {
                border: 'border-amber-300 bg-gradient-to-b from-amber-50 to-white',
                badge: 'bg-amber-400 text-slate-950',
                label: '1er • Leader',
              },
              {
                border: 'border-slate-300 bg-gradient-to-b from-slate-50 to-white',
                badge: 'bg-slate-300 text-slate-900',
                label: '2e place',
              },
              {
                border: 'border-orange-300 bg-gradient-to-b from-orange-50 to-white',
                badge: 'bg-orange-300 text-slate-950',
                label: '3e place',
              },
            ][idx];

            return (
              <button
                key={st.player_id}
                type="button"
                onClick={() => onSelectPlayer?.(st.player_id)}
                className={`fun-card block w-full rounded-3xl border-2 p-4 text-left transition hover:scale-[1.01] ${podiumStyles.border}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${podiumStyles.badge}`}
                  >
                    <MedalIcon className="h-3.5 w-3.5" />
                    {podiumStyles.label}
                  </span>
                  {st.handicap_index !== null && (
                    <BadgePill
                      kind={st.handicap_is_estimated ? 'estimated' : 'whs'}
                      label={st.handicap_is_estimated ? 'Estimé' : 'WHS'}
                    />
                  )}
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div className="hero-fairway flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-display text-sm font-extrabold text-white">
                    {getInitials(player?.display_name ?? 'J')}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-extrabold text-[var(--color-ink)]">
                      {player?.display_name ?? 'Joueur'}
                    </p>
                    <p className="text-xs font-medium text-[var(--color-muted)]">
                      {st.rounds_played} {st.rounds_played > 1 ? 'parties' : 'partie'} • Moy.{' '}
                      <span className="score-mono font-bold text-[var(--color-ink)]">
                        {formatDecimal(st.avg_equiv_18, 1)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-2xl bg-white/90 px-3 py-2 text-xs ring-1 ring-slate-200/70">
                  <span className="font-semibold text-[var(--color-muted)]">Index</span>
                  <span className="score-mono text-base font-extrabold text-emerald-700">
                    {st.handicap_index !== null ? formatDecimal(st.handicap_index, 1) : '< 3p'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 1. Classement complet — Tableau sur Desktop/Tablette, Cartes sur Mobile */}
      <div className="fun-card overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b border-[var(--color-hairline)] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <TrophyIcon className="h-4 w-4 text-amber-500" />
            <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Classement du groupe
            </h2>
          </div>
          <span className="rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
            {season === 0 ? 'Cumul' : `Saison ${season}`}
          </span>
        </div>

        {seasonStats.length === 0 ? (
          <p className="p-8 text-center text-xs text-[var(--color-muted)]">
            Aucune statistique enregistrée pour cette saison.
          </p>
        ) : (
          <>
            {/* Tableau Desktop & Tablette (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-linen)]/80 text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                    <th className="px-4 py-3 text-left">#</th>
                    <th className="px-4 py-3 text-left">Joueur</th>
                    <th className="px-3 py-3 text-right">Parties</th>
                    <th className="px-3 py-3 text-right">Index</th>
                    <th className="px-3 py-3 text-right">Moy. Éq.18</th>
                    <th className="px-3 py-3 text-right">Record Éq.18</th>
                    <th className="px-3 py-3 text-right">Stroke Play</th>
                    <th className="px-4 py-3 text-right">Match Play</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-hairline)]/60">
                  {seasonStats.map((st, idx) => {
                    const player = playersById[st.player_id];
                    return (
                      <tr key={st.player_id} className="hover:bg-emerald-50/40">
                        <td className="px-4 py-3">
                          <span
                            className={`score-mono flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${
                              idx === 0
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-[var(--color-linen)] text-[var(--color-muted)]'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onSelectPlayer?.(st.player_id)}
                            className="inline-flex min-h-[36px] items-center gap-2 text-left font-bold text-[var(--color-ink)] underline decoration-emerald-400/70 underline-offset-2 hover:text-emerald-700"
                          >
                            {player?.display_name ?? 'Joueur'}
                          </button>
                          {player?.is_guest && (
                            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                              Invité
                            </span>
                          )}
                        </td>
                        <td className="score-mono px-3 py-3 text-right font-semibold text-[var(--color-muted)]">
                          {st.rounds_played}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {st.handicap_index !== null ? (
                            <div className="inline-flex items-center gap-1.5">
                              <BadgePill
                                kind={st.handicap_is_estimated ? 'estimated' : 'whs'}
                                label={st.handicap_is_estimated ? 'Estimé' : 'WHS'}
                              />
                              <span className="score-mono text-base font-extrabold text-emerald-700">
                                {formatDecimal(st.handicap_index, 1)}
                              </span>
                            </div>
                          ) : (
                            <span className="score-mono text-xs text-[var(--color-muted)]">
                              &lt; 3 parties
                            </span>
                          )}
                        </td>
                        <td className="score-mono px-3 py-3 text-right font-bold text-[var(--color-ink)]">
                          {formatDecimal(st.avg_equiv_18, 1)}
                        </td>
                        <td className="score-mono px-3 py-3 text-right font-bold text-emerald-700">
                          {formatDecimal(st.best_equiv_18, 1)}
                        </td>
                        <td className="score-mono px-3 py-3 text-right font-extrabold text-emerald-700">
                          <span className="inline-flex items-center gap-1">
                            <StrokePlayIcon className="h-3.5 w-3.5 text-amber-500" />
                            {st.stroke_wins}
                          </span>
                        </td>
                        <td className="score-mono px-4 py-3 text-right font-extrabold text-sky-700">
                          <span className="inline-flex items-center gap-1">
                            <MatchPlayIcon className="h-3.5 w-3.5" />
                            {st.hole_play_wins}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Cartes Mobile (< md) */}
            <div className="divide-y divide-[var(--color-hairline)]/60 md:hidden">
              {seasonStats.map((st, idx) => {
                const player = playersById[st.player_id];
                return (
                  <button
                    key={st.player_id}
                    type="button"
                    onClick={() => onSelectPlayer?.(st.player_id)}
                    className="block w-full px-4 py-3.5 text-left transition hover:bg-emerald-50/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`score-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-[var(--color-linen)] text-[var(--color-muted)]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-[var(--color-ink)] underline decoration-emerald-400/70 underline-offset-2">
                            {player?.display_name ?? 'Joueur'}
                          </p>
                          <p className="text-[11px] font-medium text-[var(--color-muted)]">
                            {st.rounds_played} {st.rounds_played > 1 ? 'parties' : 'partie'}
                            {player?.is_guest ? ' • Invité' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        {st.handicap_index !== null ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <BadgePill
                              kind={st.handicap_is_estimated ? 'estimated' : 'whs'}
                              label={st.handicap_is_estimated ? 'Estimé' : 'WHS'}
                            />
                            <span className="score-mono text-base font-extrabold text-emerald-700">
                              {formatDecimal(st.handicap_index, 1)}
                            </span>
                          </div>
                        ) : (
                          <span className="score-mono text-xs font-semibold text-[var(--color-muted)]">
                            &lt; 3 parties
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-linen)] px-3 py-2 text-center">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-[var(--color-muted)]">
                          Moy. Éq.18
                        </p>
                        <p className="score-mono text-xs font-extrabold text-[var(--color-ink)]">
                          {formatDecimal(st.avg_equiv_18, 1)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-[var(--color-muted)]">
                          Stroke Play
                        </p>
                        <p className="score-mono inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700">
                          <StrokePlayIcon className="h-3.5 w-3.5 text-amber-500" />
                          {st.stroke_wins}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-[var(--color-muted)]">
                          Match Play
                        </p>
                        <p className="score-mono inline-flex items-center gap-1 text-xs font-extrabold text-sky-700">
                          <MatchPlayIcon className="h-3.5 w-3.5" />
                          {st.hole_play_wins}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 2. Titres de saison (Bonus ↔ Malus) — Médaillons ronds colorés façon Profil */}
      <div className="fun-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <AwardIcon className="h-5 w-5 text-emerald-600" />
              <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                Titres de saison (Bonus ↔ Malus)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Médaillons colorés pour les titulaires de la période, grisés tant que non attribués.
            </p>
          </div>
          <span className="rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
            {season === 0 ? 'Toutes saisons' : `Saison ${season}`}
          </span>
        </div>

        {seasonTitles.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
            Aucun titre calculé pour cette période.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-2">
            {seasonTitles.map((item) => {
              const badgeCodes = getSeasonTitleBadgeCodes(item.category_code);
              const bonusUnlocked = Boolean(item.bonus_player_id);
              const malusUnlocked = Boolean(item.malus_player_id);
              const bonusName = item.bonus_player_id
                ? playersById[item.bonus_player_id]?.display_name ?? '—'
                : 'Non attribué';
              const malusName = item.malus_player_id
                ? playersById[item.malus_player_id]?.display_name ?? '—'
                : 'Non attribué';

              return (
                <div key={item.category_code} className="grid grid-cols-2 gap-2.5">
                  {/* Carte Titre Bonus */}
                  <button
                    type="button"
                    disabled={!bonusUnlocked}
                    onClick={() => item.bonus_player_id && onSelectPlayer?.(item.bonus_player_id)}
                    className={`group flex min-h-[146px] flex-col items-center justify-between rounded-2xl border p-3 text-center transition sm:p-3.5 ${
                      bonusUnlocked
                        ? 'border-emerald-200/90 bg-gradient-to-b from-emerald-50/75 to-white hover:border-emerald-400 hover:shadow-xs'
                        : 'border-dashed border-slate-200 bg-slate-50/70 disabled:cursor-default'
                    }`}
                  >
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                        bonusUnlocked
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200/70 text-slate-500'
                      }`}
                    >
                      Bonus
                    </span>

                    <div className="my-2">
                      <BadgeMedallion
                        code={badgeCodes?.bonus}
                        polarity="bonus"
                        unlocked={bonusUnlocked}
                        size="md"
                        interactiveHover={bonusUnlocked}
                      />
                    </div>

                    <div className="w-full min-w-0 space-y-1">
                      <p
                        className={`line-clamp-2 text-[11px] font-extrabold leading-tight sm:text-xs ${
                          bonusUnlocked ? 'text-emerald-900' : 'text-slate-400'
                        }`}
                      >
                        {item.bonus_title}
                      </p>
                      <p
                        className={`truncate font-display text-sm font-extrabold sm:text-base ${
                          bonusUnlocked
                            ? 'text-[var(--color-ink)] underline decoration-emerald-400/60 underline-offset-2 group-hover:text-emerald-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {bonusName}
                      </p>
                      <p
                        className={`score-mono truncate text-[11px] font-bold ${
                          bonusUnlocked ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {item.bonus_metric ?? '—'}
                      </p>
                    </div>
                  </button>

                  {/* Carte Titre Malus */}
                  <button
                    type="button"
                    disabled={!malusUnlocked}
                    onClick={() => item.malus_player_id && onSelectPlayer?.(item.malus_player_id)}
                    className={`group flex min-h-[146px] flex-col items-center justify-between rounded-2xl border p-3 text-center transition sm:p-3.5 ${
                      malusUnlocked
                        ? 'border-rose-200/90 bg-gradient-to-b from-rose-50/75 to-white hover:border-rose-400 hover:shadow-xs'
                        : 'border-dashed border-slate-200 bg-slate-50/70 disabled:cursor-default'
                    }`}
                  >
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                        malusUnlocked
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-200/70 text-slate-500'
                      }`}
                    >
                      Malus
                    </span>

                    <div className="my-2">
                      <BadgeMedallion
                        code={badgeCodes?.malus}
                        polarity="malus"
                        unlocked={malusUnlocked}
                        size="md"
                        interactiveHover={malusUnlocked}
                      />
                    </div>

                    <div className="w-full min-w-0 space-y-1">
                      <p
                        className={`line-clamp-2 text-[11px] font-extrabold leading-tight sm:text-xs ${
                          malusUnlocked ? 'text-rose-800' : 'text-slate-400'
                        }`}
                      >
                        {item.malus_title}
                      </p>
                      <p
                        className={`truncate font-display text-sm font-extrabold sm:text-base ${
                          malusUnlocked
                            ? 'text-[var(--color-ink)] underline decoration-rose-400/60 underline-offset-2 group-hover:text-rose-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {malusName}
                      </p>
                      <p
                        className={`score-mono truncate text-[11px] font-bold ${
                          malusUnlocked ? 'text-rose-600' : 'text-slate-400'
                        }`}
                      >
                        {item.malus_metric ?? '—'}
                      </p>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3 & 4. Compteur de badges (médaillons fun) + Duels face-à-face côte à côte sur Desktop */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {/* Compteurs de badges façon vitrine Profil */}
        <div className="fun-card space-y-3.5 rounded-3xl p-4 sm:p-5">
          <div>
            <div className="flex items-center gap-2">
              <AwardIcon className="h-5 w-5 text-emerald-600" />
              <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                Compteur de badges
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Cumul des médaillons Bonus et Malus — appuie sur un badge pour voir sa règle.
            </p>
          </div>

          {/* Détail inline du médaillon inspecté (tactile + clavier, zéro modale) */}
          {inspectedBadgeCode && inspectedMeta && (
            <div
              className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 text-xs ${
                inspectedMeta.polarity === 'bonus'
                  ? 'border-emerald-200 bg-emerald-50/80'
                  : 'border-rose-200 bg-rose-50/80'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <BadgeMedallion
                  code={inspectedBadgeCode}
                  polarity={inspectedMeta.polarity}
                  unlocked
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-display text-xs font-extrabold text-[var(--color-ink)]">
                      {inspectedMeta.label}
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                        inspectedMeta.polarity === 'bonus'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {inspectedMeta.polarity === 'bonus' ? 'Bonus' : 'Malus'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                    {inspectedMeta.description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedBadgeCode(null)}
                aria-label="Fermer le détail du badge"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[var(--color-muted)] ring-1 ring-slate-200 transition hover:text-[var(--color-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {badgeCountersByPlayer.length === 0 ? (
            <p className="rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
              Aucun badge attribué sur cette période.
            </p>
          ) : (
            <div className="space-y-3">
              {badgeCountersByPlayer.map(([playerId, counts]) => {
                const player = playersById[playerId];
                const codes = (Object.entries(counts.byCode) as Array<[BadgeCode, number]>).sort(
                  (a, b) => {
                    const polA = BADGE_META[a[0]].polarity === 'bonus' ? 0 : 1;
                    const polB = BADGE_META[b[0]].polarity === 'bonus' ? 0 : 1;
                    if (polA !== polB) return polA - polB;
                    return b[1] - a[1];
                  }
                );

                return (
                  <div
                    key={playerId}
                    className="rounded-2xl border border-[var(--color-hairline)]/80 bg-[var(--color-linen)]/75 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectPlayer?.(playerId)}
                        className="inline-flex min-h-[36px] items-center gap-2 text-left"
                      >
                        <span className="hero-fairway flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-extrabold text-white shadow-2xs">
                          {getInitials(player?.display_name ?? 'J')}
                        </span>
                        <span className="font-display text-sm font-extrabold text-[var(--color-ink)] underline decoration-emerald-400/70 underline-offset-2 hover:text-emerald-700">
                          {player?.display_name ?? 'Joueur'}
                        </span>
                      </button>

                      <div className="score-mono flex items-center gap-1.5 text-[11px] font-extrabold">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                          +{counts.bonusTotal} Bonus
                        </span>
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-700">
                          {counts.malusTotal} Malus
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4">
                      {codes.map(([code, qty]) => {
                        const meta = BADGE_META[code];
                        const isSelected = inspectedBadgeCode === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() =>
                              setInspectedBadgeCode((prev) => (prev === code ? null : code))
                            }
                            title={`${meta.label} — ${meta.description}`}
                            className={`group flex flex-col items-center rounded-2xl p-1.5 text-center transition ${
                              isSelected
                                ? 'bg-white ring-2 ring-emerald-400'
                                : 'hover:bg-white/80'
                            }`}
                          >
                            <BadgeMedallion
                              code={code}
                              polarity={meta.polarity}
                              unlocked
                              count={qty}
                              size="md"
                              interactiveHover
                            />
                            <span className="mt-1.5 line-clamp-2 text-[10px] font-extrabold leading-tight text-[var(--color-ink)] sm:text-[11px]">
                              {meta.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Duels face-à-face */}
        <div className="fun-card rounded-3xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <DuelsIcon className="h-5 w-5 text-sky-600" />
              <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                Duels face-à-face
              </h2>
            </div>

            <select
              aria-label="Filtrer les duels par joueur"
              value={selectedDuelPlayerId}
              onChange={(e) => setSelectedDuelPlayerId(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)] px-3 py-1.5 text-xs font-bold text-[var(--color-ink)]"
            >
              <option value="all">Tous les duels</option>
              {Object.values(playersById).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                </option>
              ))}
            </select>
          </div>

          {filteredDuels.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
              Aucun duel disponible pour cette sélection.
            </p>
          ) : (
            <div className="mt-3.5 space-y-2.5">
              {filteredDuels.map((d) => {
                const pA = playersById[d.player_a_id]?.display_name ?? 'Joueur A';
                const pB = playersById[d.player_b_id]?.display_name ?? 'Joueur B';
                const total = Math.max(1, d.matches_played);
                const pctA = Math.round((d.player_a_wins / total) * 100);
                const pctB = Math.round((d.player_b_wins / total) * 100);

                return (
                  <div
                    key={`${d.player_a_id}-${d.player_b_id}`}
                    className="rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[var(--color-ink)]">
                      <button
                        type="button"
                        onClick={() => onSelectPlayer?.(d.player_a_id)}
                        className="truncate text-left underline decoration-emerald-400/70 underline-offset-2 hover:text-emerald-700"
                      >
                        {pA}
                      </button>
                      <span className="score-mono shrink-0 rounded-full bg-white px-3 py-1 text-xs shadow-2xs ring-1 ring-slate-200/80">
                        {d.player_a_wins} – {d.ties} – {d.player_b_wins}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectPlayer?.(d.player_b_id)}
                        className="truncate text-right underline decoration-emerald-400/70 underline-offset-2 hover:text-emerald-700"
                      >
                        {pB}
                      </button>
                    </div>

                    <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-slate-200">
                      <div style={{ width: `${pctA}%` }} className="bg-emerald-500 transition-all" />
                      <div
                        style={{ width: `${Math.max(0, 100 - pctA - pctB)}%` }}
                        className="bg-slate-400/50"
                      />
                      <div style={{ width: `${pctB}%` }} className="bg-amber-400 transition-all" />
                    </div>

                    <p className="mt-1.5 text-center text-[11px] font-medium text-[var(--color-muted)]">
                      {d.matches_played} {d.matches_played > 1 ? 'confrontations' : 'confrontation'}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
