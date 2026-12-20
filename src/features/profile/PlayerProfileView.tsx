import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Beer,
  Calendar,
  ChevronRight,
  Crown,
  Flag,
  Swords,
  Trophy,
} from 'lucide-react';
import type {
  BadgeCode,
  Course,
  CourseReview,
  GroupMember,
  HeadToHeadDuel,
  Player,
  PlayerStat,
  Round,
  RoundBadge,
  RoundPlayer,
} from '../../lib/database.types';
import {
  BADGE_META,
  computeReviewOverall,
  formatDateFr,
  formatDecimal,
  formatRelativePar,
  getInitials,
} from '../../lib/format';
import { BadgePill } from '../../components/BadgePill';

interface PlayerProfileViewProps {
  player: Player;
  groupId: string;
  groupName: string;
  memberRole?: GroupMember['role'];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  roundBadges: RoundBadge[];
  coursesById: Record<string, Course>;
  reviews: CourseReview[];
  playerStats: PlayerStat[];
  playersById: Record<string, Player>;
  duelsBySeason: Record<number, HeadToHeadDuel[]>;
  onLoadSeasonDerived: (groupId: string, seasonYear: number) => Promise<void>;
  onSelectPlayer?: (playerId: string) => void;
  onBack?: () => void;
  embedded?: boolean;
}

const DEFAULT_SEASONS = [0, 2026, 2025, 2024];

/**
 * Fiche complète d'un joueur (stats, index WHS/estimé, badges Bonus/Malus, duels, historique et avis).
 * Utilisée inline dans l'onglet Profil (pour soi-même) et comme vue dédiée sans modale lorsqu'on clique sur un autre joueur.
 */
export function PlayerProfileView({
  player,
  groupId,
  groupName,
  memberRole,
  rounds,
  roundPlayers,
  roundBadges,
  coursesById,
  reviews,
  playerStats,
  playersById,
  duelsBySeason,
  onLoadSeasonDerived,
  onSelectPlayer,
  onBack,
  embedded = false,
}: PlayerProfileViewProps) {
  const [season, setSeason] = useState<number>(0);

  const availableSeasons = useMemo(() => {
    const yrs = new Set<number>(DEFAULT_SEASONS);
    for (const r of rounds) {
      const y = Number(r.played_on.slice(0, 4));
      if (!Number.isNaN(y)) yrs.add(y);
    }
    const others = Array.from(yrs)
      .filter((y) => y !== 0)
      .sort((a, b) => b - a);
    return [0, ...others];
  }, [rounds]);

  useEffect(() => {
    if (!duelsBySeason[season]) {
      void onLoadSeasonDerived(groupId, season);
    }
  }, [groupId, season, duelsBySeason, onLoadSeasonDerived]);

  const stat = useMemo(
    () =>
      playerStats.find((st) => st.player_id === player.id && st.season_year === season) ?? null,
    [playerStats, player.id, season]
  );

  const scopedRoundIds = useMemo(
    () =>
      new Set(
        rounds
          .filter((r) => season === 0 || Number(r.played_on.slice(0, 4)) === season)
          .map((r) => r.id)
      ),
    [rounds, season]
  );

  const playerRounds = useMemo(() => {
    const rpByRound = new Map<string, RoundPlayer>();
    for (const rp of roundPlayers) {
      if (rp.player_id === player.id && scopedRoundIds.has(rp.round_id)) {
        rpByRound.set(rp.round_id, rp);
      }
    }
    return rounds
      .filter((r) => rpByRound.has(r.id))
      .sort((a, b) => b.played_on.localeCompare(a.played_on))
      .map((r) => ({ round: r, rp: rpByRound.get(r.id)! }));
  }, [rounds, roundPlayers, player.id, scopedRoundIds]);

  const badgeCounts = useMemo(() => {
    let bonusTotal = 0;
    let malusTotal = 0;
    const byCode = new Map<BadgeCode, number>();
    for (const rb of roundBadges) {
      if (rb.player_id !== player.id || !scopedRoundIds.has(rb.round_id)) continue;
      if (rb.polarity === 'bonus') bonusTotal += 1;
      else malusTotal += 1;
      byCode.set(rb.badge_code, (byCode.get(rb.badge_code) ?? 0) + 1);
    }
    const entries = Array.from(byCode.entries()).sort((a, b) => b[1] - a[1]);
    return { bonusTotal, malusTotal, entries };
  }, [roundBadges, player.id, scopedRoundIds]);

  const playerDuels = useMemo(() => {
    const list = duelsBySeason[season] ?? [];
    return list
      .filter((d) => d.player_a_id === player.id || d.player_b_id === player.id)
      .map((d) => {
        const isA = d.player_a_id === player.id;
        return {
          opponentId: isA ? d.player_b_id : d.player_a_id,
          wins: isA ? d.player_a_wins : d.player_b_wins,
          losses: isA ? d.player_b_wins : d.player_a_wins,
          ties: d.ties,
          matches: d.matches_played,
        };
      })
      .sort((a, b) => b.matches - a.matches);
  }, [duelsBySeason, season, player.id]);

  const playerReviews = useMemo(
    () => reviews.filter((r) => r.player_id === player.id),
    [reviews, player.id]
  );

  return (
    <div className="space-y-5">
      {/* Barre Retour + Hero si consultation du profil d'un autre joueur */}
      {!embedded && (
        <>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white px-4 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300"
            >
              <ArrowLeft className="h-4 w-4 text-emerald-600" />
              Retour
            </button>
          )}

          <header className="hero-fairway relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6">
            <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="hero-beer flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-extrabold text-slate-950 shadow-sm">
                  {getInitials(player.display_name)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
                      {groupName}
                    </span>
                    {player.is_guest && (
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
                        Invité
                      </span>
                    )}
                    {memberRole === 'owner' && (
                      <span className="rounded-full bg-amber-300/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                        Owner
                      </span>
                    )}
                  </div>
                  <h1 className="font-display mt-0.5 truncate text-2xl font-extrabold tracking-tight sm:text-3xl">
                    {player.display_name}
                  </h1>
                </div>
              </div>

              <div className="rounded-2xl bg-white/15 px-4 py-2.5 text-right backdrop-blur-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                  Index {stat?.handicap_is_estimated ? 'estimé' : 'WHS'}
                </p>
                <p className="score-mono text-2xl font-extrabold text-amber-300">
                  {stat?.handicap_index !== null && stat?.handicap_index !== undefined
                    ? formatDecimal(stat.handicap_index, 1)
                    : '< 3p'}
                </p>
              </div>
            </div>
          </header>
        </>
      )}

      {/* Filtre de saison + KPIs de statistiques */}
      <div className="fun-card space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" />
            <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              {embedded ? 'Mes statistiques' : `Statistiques de ${player.display_name}`}
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {availableSeasons.map((yr) => {
              const active = season === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSeason(yr)}
                  className={`min-h-[40px] rounded-full px-3.5 text-xs font-extrabold transition ${
                    active
                      ? 'hero-fairway text-white shadow-xs'
                      : 'border border-[var(--color-hairline)] bg-[var(--color-linen)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {yr === 0 ? 'Toutes' : yr}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl bg-emerald-50/80 p-3 text-center ring-1 ring-emerald-200/70">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
              Index
            </p>
            <p className="score-mono mt-1 text-xl font-extrabold text-emerald-700">
              {stat?.handicap_index !== null && stat?.handicap_index !== undefined
                ? formatDecimal(stat.handicap_index, 1)
                : '< 3p'}
            </p>
            {stat?.handicap_index !== null && stat?.handicap_index !== undefined && (
              <div className="mt-1 flex justify-center">
                <BadgePill
                  kind={stat.handicap_is_estimated ? 'estimated' : 'whs'}
                  label={stat.handicap_is_estimated ? 'Estimé' : 'WHS'}
                />
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[var(--color-linen)] p-3 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              Parties
            </p>
            <p className="score-mono mt-1 text-xl font-extrabold text-[var(--color-ink)]">
              {stat?.rounds_played ?? playerRounds.length}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--color-linen)] p-3 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              Moy. Éq.18
            </p>
            <p className="score-mono mt-1 text-xl font-extrabold text-[var(--color-ink)]">
              {formatDecimal(stat?.avg_equiv_18, 1)}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--color-linen)] p-3 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              Record Éq.18
            </p>
            <p className="score-mono mt-1 text-xl font-extrabold text-emerald-700">
              {formatDecimal(stat?.best_equiv_18, 1)}
            </p>
          </div>

          <div className="rounded-2xl bg-amber-50/80 p-3 text-center ring-1 ring-amber-200/70">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900">
              Stroke Play
            </p>
            <p className="score-mono mt-1 inline-flex items-center justify-center gap-1 text-xl font-extrabold text-amber-700">
              <Crown className="h-4 w-4 text-amber-500" />
              {stat?.stroke_wins ?? 0}
            </p>
          </div>

          <div className="rounded-2xl bg-sky-50/80 p-3 text-center ring-1 ring-sky-200/70">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-900">
              Match Play
            </p>
            <p className="score-mono mt-1 inline-flex items-center justify-center gap-1 text-xl font-extrabold text-sky-700">
              <Swords className="h-4 w-4" />
              {stat?.hole_play_wins ?? 0}
            </p>
          </div>
        </div>
      </div>

      {/* Badges & Duels côte à côte sur Desktop */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {/* Badges décrochés */}
        <div className="fun-card rounded-3xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-emerald-600" />
              <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                Badges ({badgeCounts.bonusTotal + badgeCounts.malusTotal})
              </h3>
            </div>
            <div className="score-mono flex items-center gap-2 text-xs font-extrabold">
              <span className="text-emerald-700">+{badgeCounts.bonusTotal} Bonus</span>
              <span className="text-slate-300">•</span>
              <span className="text-rose-600">{badgeCounts.malusTotal} Malus</span>
            </div>
          </div>

          {badgeCounts.entries.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
              Aucun badge décroché sur cette période.
            </p>
          ) : (
            <div className="mt-3.5 flex flex-wrap gap-2">
              {badgeCounts.entries.map(([code, qty]) => {
                const meta = BADGE_META[code];
                return (
                  <BadgePill
                    key={code}
                    kind={meta.polarity}
                    code={code}
                    label={`${meta.label} ×${qty}`}
                    title={meta.description}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Duels face-à-face du joueur */}
        <div className="fun-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Swords className="h-5 w-5 text-sky-600" />
            <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Bilan en duels
            </h3>
          </div>

          {playerDuels.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
              Aucune confrontation enregistrée sur cette période.
            </p>
          ) : (
            <div className="mt-3.5 space-y-2">
              {playerDuels.map((d) => {
                const opp = playersById[d.opponentId];
                const total = Math.max(1, d.matches);
                const pctW = Math.round((d.wins / total) * 100);
                const pctL = Math.round((d.losses / total) * 100);

                return (
                  <div
                    key={d.opponentId}
                    className="rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                      <span className="text-[var(--color-muted)]">vs</span>
                      {onSelectPlayer && opp ? (
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(opp.id)}
                          className="inline-flex min-h-[32px] items-center gap-1 truncate font-extrabold text-emerald-800 underline decoration-emerald-400/70 underline-offset-2 hover:text-emerald-600"
                        >
                          {opp.display_name}
                          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                        </button>
                      ) : (
                        <span className="truncate text-[var(--color-ink)]">
                          {opp?.display_name ?? 'Adversaire'}
                        </span>
                      )}
                      <span className="score-mono ml-auto rounded-full bg-white px-2.5 py-0.5 text-xs shadow-2xs ring-1 ring-slate-200/80">
                        <span className="text-emerald-700">{d.wins}V</span> – {d.ties}N –{' '}
                        <span className="text-rose-600">{d.losses}D</span>
                      </span>
                    </div>
                    <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <div style={{ width: `${pctW}%` }} className="bg-emerald-500" />
                      <div
                        style={{ width: `${Math.max(0, 100 - pctW - pctL)}%` }}
                        className="bg-slate-400/50"
                      />
                      <div style={{ width: `${pctL}%` }} className="bg-rose-400" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Historique des parties & Avis de parcours */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        <div className="fun-card rounded-3xl p-4 sm:p-5 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-emerald-600" />
            <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Dernières parties ({playerRounds.length})
            </h3>
          </div>

          {playerRounds.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
              Aucune partie jouée sur cette période.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[var(--color-hairline)]/70">
              {playerRounds.slice(0, 10).map(({ round, rp }) => {
                const course = coursesById[round.course_id];
                const isWinner = round.stroke_winner_id === player.id;
                return (
                  <div
                    key={round.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isWinner && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                        <p className="truncate font-bold text-[var(--color-ink)]">
                          {course?.name ?? 'Parcours'}
                        </p>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--color-muted)]">
                        <Calendar className="h-3 w-3" />
                        {formatDateFr(round.played_on)} • {rp.holes_completed}T
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="score-mono rounded-lg bg-[var(--color-linen)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-muted)]">
                        Éq.18 {formatDecimal(rp.equiv_18, 1)}
                      </span>
                      <span className="score-mono font-extrabold text-[var(--color-ink)]">
                        {rp.total_strokes}{' '}
                        <span className="font-semibold text-[var(--color-muted)]">
                          ({formatRelativePar(rp.total_strokes, rp.par_total)})
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="fun-card rounded-3xl p-4 sm:p-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Beer className="h-5 w-5 text-amber-500" />
            <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Avis parcours ({playerReviews.length})
            </h3>
          </div>

          {playerReviews.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
              Aucun avis de parcours rédigé dans ce groupe.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {playerReviews.slice(0, 6).map((rev) => {
                const course = coursesById[rev.course_id];
                const overall = computeReviewOverall(rev);
                return (
                  <div key={rev.id} className="rounded-2xl bg-[var(--color-linen)] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-bold text-[var(--color-ink)]">
                        {course?.name ?? 'Parcours'}
                      </p>
                      <span className="score-mono shrink-0 font-extrabold text-emerald-700">
                        {formatDecimal(overall, 1)}/5
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--color-muted)]">
                      <span className="score-mono inline-flex items-center gap-1 font-bold text-amber-800">
                        <Beer className="h-3 w-3 text-amber-500" />
                        {formatDecimal(rev.beer_rating, 1)}
                      </span>
                      {rev.comment && <span className="truncate italic">« {rev.comment} »</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
