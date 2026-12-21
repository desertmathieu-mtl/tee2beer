import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type {
  BadgeCode,
  ClubDistances,
  GroupMember,
  HeadToHeadDuel,
  Player,
  PlayerStat,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
} from '../../lib/database.types';
import type { PlayerAvatarConfig } from '../../lib/avatar';
import { formatDecimal, getInitials } from '../../lib/format';
import { computePlayerHolePerformance } from '../../lib/holeStats';
import { APP_ICONS } from '../../lib/iconRegistry';
import { BadgePill } from '../../components/BadgePill';
import { BadgeTrophyWall } from '../../components/BadgeTrophyWall';
import { ClubDistancesCard } from '../../components/ClubDistancesCard';
import { DuelMatchupCard } from '../../components/DuelMatchupCard';
import { HolePerformanceCard } from '../../components/HolePerformanceCard';
import { PlayerAvatar } from '../../components/PlayerAvatar';

const StrokePlayIcon = APP_ICONS.strokePlay;
const MatchPlayIcon = APP_ICONS.matchPlay;
const DuelsIcon = APP_ICONS.duels;
const TrophyIcon = APP_ICONS.navStats;

interface PlayerProfileViewProps {
  player: Player;
  avatarConfig?: PlayerAvatarConfig;
  groupId: string;
  groupName: string;
  memberRole?: GroupMember['role'];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  roundScores: RoundScore[];
  roundBadges: RoundBadge[];
  playerStats: PlayerStat[];
  playersById: Record<string, Player>;
  duelsBySeason: Record<number, HeadToHeadDuel[]>;
  canEditClubDistances?: boolean;
  onSaveClubDistances?: (next: ClubDistances) => Promise<{ persistedToServer: boolean }>;
  onLoadSeasonDerived: (groupId: string, seasonYear: number) => Promise<void>;
  onSelectPlayer?: (playerId: string) => void;
  onBack?: () => void;
  embedded?: boolean;
}

const DEFAULT_SEASONS = [0, 2026, 2025, 2024];

/**
 * Anneau circulaire SVG d'Index WHS / Estimé :
 * plus l'index est bas (0 -> 54), plus l'anneau doré est rempli.
 */
export function HandicapRingBadge({
  handicapIndex,
  isEstimated,
}: {
  handicapIndex: number | null | undefined;
  isEstimated: boolean;
}) {
  const hasIndex = handicapIndex !== null && handicapIndex !== undefined;
  const normalized = hasIndex ? Math.max(0.08, Math.min(1, 1 - handicapIndex / 54)) : 0;
  const circumference = 113.1; // 2 * pi * 18
  const dashOffset = circumference * (1 - normalized);

  return (
    <div className="flex shrink-0 items-center gap-2.5 rounded-2xl bg-white/12 px-3 py-1.5 backdrop-blur-xs ring-1 ring-white/20">
      <svg className="h-9 w-9 shrink-0 -rotate-90 sm:h-10 sm:w-10" viewBox="0 0 44 44" aria-hidden="true">
        <circle
          cx="22"
          cy="22"
          r="18"
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="4"
        />
        {hasIndex && (
          <circle
            cx="22"
            cy="22"
            r="18"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="4"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        )}
      </svg>
      <div className="text-right">
        <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-100 sm:text-[10px]">
          Index {isEstimated ? 'est.' : 'WHS'}
        </p>
        <p className="score-mono text-xl font-extrabold leading-tight text-amber-300 sm:text-2xl">
          {hasIndex ? formatDecimal(handicapIndex, 1) : '< 3p'}
        </p>
      </div>
    </div>
  );
}

/**
 * En-tête unifié Golfeur & Fiche joueur : compact sur mobile, identique pour soi et les partenaires.
 */
export function PlayerHeroHeader({
  player,
  avatarConfig,
  groupName,
  memberRole,
  handicapIndex,
  isEstimated,
}: {
  player: Player;
  avatarConfig?: PlayerAvatarConfig;
  groupName: string;
  memberRole?: GroupMember['role'];
  handicapIndex: number | null | undefined;
  isEstimated: boolean;
}) {
  return (
    <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-slate-900 p-4 text-white shadow-xl sm:p-5">
      <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-amber-300/20 blur-2xl" />
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {avatarConfig ? (
            <PlayerAvatar
              name={player.display_name}
              config={avatarConfig}
              size="md"
              className="h-12 w-12 shrink-0 text-base shadow-md ring-3 ring-white/20 sm:h-14 sm:w-14 sm:text-lg"
            />
          ) : (
            <div className="hero-beer flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-base font-extrabold text-slate-950 shadow-md ring-3 ring-white/20 sm:h-14 sm:w-14 sm:text-lg">
              {getInitials(player.display_name)}
            </div>
          )}

          <div className="min-w-0">
            <h1 className="font-display truncate text-xl font-extrabold tracking-tight sm:text-2xl">
              {player.display_name}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span className="truncate text-[11px] font-semibold text-emerald-100/90">
                {groupName}
              </span>
              {memberRole === 'owner' && (
                <span className="rounded-full bg-amber-300/25 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-200">
                  Capitaine
                </span>
              )}
              {player.is_guest && (
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                  Invité
                </span>
              )}
            </div>
          </div>
        </div>

        <HandicapRingBadge handicapIndex={handicapIndex} isEstimated={isEstimated} />
      </div>
    </header>
  );
}

/**
 * Fiche complète d'un joueur (soi-même ou partenaire) :
 * - En-tête unifié avec anneau d'Index
 * - KPIs de saison + Eagles / Birdies / Pars & espérance
 * - Vitrine de 20 badges ronds
 * - Sac & distances par club
 * - Bilan en duels
 */
export function PlayerProfileView({
  player,
  avatarConfig,
  groupId,
  groupName,
  memberRole,
  rounds,
  roundPlayers,
  roundScores,
  roundBadges,
  playerStats,
  playersById,
  duelsBySeason,
  canEditClubDistances = false,
  onSaveClubDistances,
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

  const overallStat = useMemo(
    () => playerStats.find((st) => st.player_id === player.id && st.season_year === 0) ?? null,
    [playerStats, player.id]
  );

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

  const roundsPlayedFallback = useMemo(() => {
    let count = 0;
    for (const rp of roundPlayers) {
      if (rp.player_id === player.id && scopedRoundIds.has(rp.round_id)) {
        count += 1;
      }
    }
    return count;
  }, [roundPlayers, player.id, scopedRoundIds]);

  const holePerformance = useMemo(
    () => computePlayerHolePerformance(roundScores, player.id, scopedRoundIds),
    [roundScores, player.id, scopedRoundIds]
  );

  const countsByCode = useMemo(() => {
    const map: Partial<Record<BadgeCode, number>> = {};
    for (const rb of roundBadges) {
      if (rb.player_id !== player.id || !scopedRoundIds.has(rb.round_id)) continue;
      map[rb.badge_code] = (map[rb.badge_code] ?? 0) + 1;
    }
    return map;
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

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Bouton Retour (consultation d'un partenaire) + En-tête unifié */}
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

          <PlayerHeroHeader
            player={player}
            avatarConfig={avatarConfig}
            groupName={groupName}
            memberRole={memberRole}
            handicapIndex={overallStat?.handicap_index}
            isEstimated={Boolean(overallStat?.handicap_is_estimated)}
          />
        </>
      )}

      {/* Filtre de saison + KPIs de statistiques */}
      <div className="fun-card space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrophyIcon className="h-5 w-5 text-amber-500" />
            <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Statistiques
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
                  className={`min-h-[40px] rounded-full px-3 text-xs font-extrabold transition sm:min-h-[44px] sm:px-3.5 ${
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
              {stat?.rounds_played ?? roundsPlayedFallback}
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
              <StrokePlayIcon className="h-4 w-4 text-amber-500" />
              {stat?.stroke_wins ?? 0}
            </p>
          </div>

          <div className="rounded-2xl bg-sky-50/80 p-3 text-center ring-1 ring-sky-200/70">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-900">
              Match Play
            </p>
            <p className="score-mono mt-1 inline-flex items-center justify-center gap-1 text-xl font-extrabold text-sky-700">
              <MatchPlayIcon className="h-4 w-4" />
              {stat?.hole_play_wins ?? 0}
            </p>
          </div>
        </div>
      </div>

      {/* Suivi Eagles, Birdies, Pars & espérance de coups sur Par 3, Par 4 et Par 5 */}
      <HolePerformanceCard
        performance={holePerformance}
        seasonLabel={season === 0 ? 'Toutes saisons' : `Saison ${season}`}
      />

      {/* Vitrine de badges ronds façon MisterProno */}
      <BadgeTrophyWall countsByCode={countsByCode} playerName={player.display_name} />

      {/* Mon sac & distances par club (plage ±10 % + courbe pointillée vers drapeau) */}
      <ClubDistancesCard
        distances={player.club_distances}
        playerName={player.display_name}
        canEdit={canEditClubDistances}
        onSave={onSaveClubDistances}
      />

      {/* Duels face-à-face du joueur */}
      <div className="fun-card rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <DuelsIcon className="h-5 w-5 text-sky-600" />
          <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
            Bilan en duels
          </h3>
        </div>

        {playerDuels.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
            Aucune confrontation enregistrée sur cette période.
          </p>
        ) : (
          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {playerDuels.map((d) => {
              const opp = playersById[d.opponentId];
              return (
                <DuelMatchupCard
                  key={d.opponentId}
                  leftName={player.display_name}
                  rightName={opp?.display_name ?? 'Adversaire'}
                  leftWins={d.wins}
                  ties={d.ties}
                  rightWins={d.losses}
                  matches={d.matches}
                  onClickRight={onSelectPlayer && opp ? () => onSelectPlayer(opp.id) : undefined}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
