import { useEffect, useMemo, useState } from 'react';
import { Award, Crown, ShieldAlert, Sparkles, Swords, Trophy } from 'lucide-react';
import type {
  BadgeCode,
  HeadToHeadDuel,
  Player,
  PlayerStat,
  Round,
  RoundBadge,
  SeasonTitle,
} from '../../lib/database.types';
import { BADGE_META, formatDecimal } from '../../lib/format';
import { BadgePill } from '../../components/BadgePill';

interface StatsTabProps {
  groupId: string;
  rounds: Round[];
  roundBadges: RoundBadge[];
  playerStats: PlayerStat[];
  playersById: Record<string, Player>;
  duelsBySeason: Record<number, HeadToHeadDuel[]>;
  seasonTitlesByYear: Record<number, SeasonTitle[]>;
  onLoadSeasonDerived: (groupId: string, seasonYear: number) => Promise<void>;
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
}: StatsTabProps) {
  const [season, setSeason] = useState<number>(0);
  const [selectedDuelPlayerId, setSelectedDuelPlayerId] = useState<string>('all');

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

  const duels = duelsBySeason[season] ?? [];
  const filteredDuels = useMemo(() => {
    if (selectedDuelPlayerId === 'all') return duels;
    return duels.filter(
      (d) => d.player_a_id === selectedDuelPlayerId || d.player_b_id === selectedDuelPlayerId
    );
  }, [duels, selectedDuelPlayerId]);

  const seasonTitles = seasonTitlesByYear[season] ?? [];

  // Agrégation d'affichage des compteurs de badges Bonus & Malus issus de round_badges pour la saison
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

  return (
    <section className="space-y-5">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-fairway)]">
          Calculs serveur Supabase (RPC)
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-ink)]">
          Palmarès & Duels
        </h1>
      </header>

      {/* Filtre de saison */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {availableSeasons.map((yr) => {
          const active = season === yr;
          return (
            <button
              key={yr}
              type="button"
              onClick={() => setSeason(yr)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-[var(--color-ink)] text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              {yr === 0 ? 'Toutes' : yr}
            </button>
          );
        })}
      </div>

      {/* 1. Classement général (issu de player_stats) */}
      <div className="overflow-hidden rounded-3xl border border-[var(--color-hairline)] bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-[var(--color-hairline)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[var(--color-amber)]" />
            <h2 className="text-sm font-bold text-[var(--color-ink)]">Classement du groupe</h2>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
            {season === 0 ? 'Cumul' : `Saison ${season}`}
          </span>
        </div>

        {seasonStats.length === 0 ? (
          <p className="p-6 text-center text-xs text-[var(--color-muted)]">
            Aucune statistique enregistrée pour cette saison.
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-hairline)]/60">
            {seasonStats.map((st, idx) => {
              const player = playersById[st.player_id];
              return (
                <div key={st.player_id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`score-mono flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          idx === 0
                            ? 'bg-[var(--color-amber-soft)] text-[#9e5d06]'
                            : 'bg-[var(--color-linen)] text-[var(--color-muted)]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--color-ink)]">
                          {player?.display_name ?? 'Joueur'}
                        </p>
                        <p className="text-[11px] text-[var(--color-muted)]">
                          {st.rounds_played} {st.rounds_played > 1 ? 'parties' : 'partie'}
                          {player?.is_guest ? ' • Invité' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {st.handicap_index !== null ? (
                        <div className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <BadgePill
                              kind={st.handicap_is_estimated ? 'estimated' : 'whs'}
                              label={st.handicap_is_estimated ? 'Estimé' : 'WHS'}
                            />
                            <span className="score-mono text-base font-bold text-[var(--color-fairway)]">
                              {formatDecimal(st.handicap_index, 1)}
                            </span>
                          </div>
                          <p className="text-[10px] text-[var(--color-muted)]">Index</p>
                        </div>
                      ) : (
                        <div className="text-right">
                          <span className="score-mono text-xs font-semibold text-[var(--color-muted)]">
                            &lt; 3 parties
                          </span>
                          <p className="text-[10px] text-[var(--color-muted)]">Index WHS</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-linen)]/75 px-3 py-2 text-center">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[var(--color-muted)]">
                        Moy. Éq.18
                      </p>
                      <p className="score-mono text-xs font-bold text-[var(--color-ink)]">
                        {formatDecimal(st.avg_equiv_18, 1)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[var(--color-muted)]">
                        Stroke Play
                      </p>
                      <p className="score-mono inline-flex items-center gap-1 text-xs font-bold text-[var(--color-fairway)]">
                        <Crown className="h-3 w-3" />
                        {st.stroke_wins}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[var(--color-muted)]">
                        Match Play
                      </p>
                      <p className="score-mono inline-flex items-center gap-1 text-xs font-bold text-[#1e4b7a]">
                        <Swords className="h-3 w-3" />
                        {st.hole_play_wins}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Titres de saison (Bonus ↔ Malus) */}
      <div className="rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-[var(--color-fairway)]" />
          <h2 className="text-sm font-bold text-[var(--color-ink)]">
            Titres de saison (Bonus ↔ Malus)
          </h2>
        </div>

        {seasonTitles.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[var(--color-linen)]/70 p-4 text-center text-xs text-[var(--color-muted)]">
            Aucun titre calculé pour cette période.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {seasonTitles.map((item) => {
              const bonusName = item.bonus_player_id
                ? playersById[item.bonus_player_id]?.display_name ?? '—'
                : '—';
              const malusName = item.malus_player_id
                ? playersById[item.malus_player_id]?.display_name ?? '—'
                : '—';

              return (
                <div
                  key={item.category_code}
                  className="grid grid-cols-2 gap-2"
                >
                  <div className="rounded-2xl border border-[var(--color-fairway)]/20 bg-[var(--color-fairway-soft)]/55 p-3">
                    <div className="flex items-start gap-1 text-[11px] font-bold leading-tight text-[var(--color-fairway)]">
                      <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>{item.bonus_title}</span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-bold text-[var(--color-ink)]">
                      {bonusName}
                    </p>
                    <p className="score-mono mt-0.5 text-[10px] font-medium text-[var(--color-fairway)]">
                      {item.bonus_metric ?? '—'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[var(--color-clay)]/20 bg-[var(--color-clay-soft)]/60 p-3">
                    <div className="flex items-start gap-1 text-[11px] font-bold leading-tight text-[var(--color-clay)]">
                      <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>{item.malus_title}</span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-bold text-[var(--color-ink)]">
                      {malusName}
                    </p>
                    <p className="score-mono mt-0.5 text-[10px] font-medium text-[var(--color-clay)]">
                      {item.malus_metric ?? '—'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Compteurs de badges Bonus & Malus par joueur */}
      <div className="rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs">
        <h2 className="text-sm font-bold text-[var(--color-ink)]">Compteur de badges</h2>
        <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
          Cumul des badges Bonus (vert) et Malus (rouge) décrochés sur la période
        </p>

        {badgeCountersByPlayer.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[var(--color-linen)]/70 p-4 text-center text-xs text-[var(--color-muted)]">
            Aucun badge attribué sur cette période.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {badgeCountersByPlayer.map(([playerId, counts]) => {
              const player = playersById[playerId];
              const codes = Object.entries(counts.byCode) as Array<[BadgeCode, number]>;
              return (
                <div
                  key={playerId}
                  className="rounded-2xl bg-[var(--color-linen)]/70 p-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--color-ink)]">
                      {player?.display_name ?? 'Joueur'}
                    </span>
                    <div className="score-mono flex items-center gap-2 text-[11px] font-bold">
                      <span className="text-[var(--color-fairway)]">+{counts.bonusTotal} Bonus</span>
                      <span className="text-[var(--color-muted)]">•</span>
                      <span className="text-[var(--color-clay)]">{counts.malusTotal} Malus</span>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {codes.map(([code, qty]) => {
                      const meta = BADGE_META[code];
                      return (
                        <BadgePill
                          key={code}
                          kind={meta.polarity}
                          code={code}
                          label={`${meta.shortLabel} ×${qty}`}
                          title={meta.description}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Duels face-à-face */}
      <div className="rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-[var(--color-fairway)]" />
            <h2 className="text-sm font-bold text-[var(--color-ink)]">Duels face-à-face</h2>
          </div>

          <select
            aria-label="Filtrer les duels par joueur"
            value={selectedDuelPlayerId}
            onChange={(e) => setSelectedDuelPlayerId(e.target.value)}
            className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)] outline-none"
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
          <p className="mt-3 rounded-2xl bg-[var(--color-linen)]/70 p-4 text-center text-xs text-[var(--color-muted)]">
            Aucun duel disponible pour cette sélection.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {filteredDuels.map((d) => {
              const pA = playersById[d.player_a_id]?.display_name ?? 'Joueur A';
              const pB = playersById[d.player_b_id]?.display_name ?? 'Joueur B';
              const total = Math.max(1, d.matches_played);
              const pctA = Math.round((d.player_a_wins / total) * 100);
              const pctB = Math.round((d.player_b_wins / total) * 100);

              return (
                <div
                  key={`${d.player_a_id}-${d.player_b_id}`}
                  className="rounded-2xl border border-[var(--color-hairline)]/70 bg-[var(--color-linen)]/45 p-3"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--color-ink)]">
                    <span className="truncate">{pA}</span>
                    <span className="score-mono rounded-full bg-white px-2.5 py-0.5 text-[11px] shadow-2xs">
                      {d.player_a_wins} – {d.ties} – {d.player_b_wins}
                    </span>
                    <span className="truncate text-right">{pB}</span>
                  </div>

                  <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-[var(--color-hairline)]">
                    <div
                      style={{ width: `${pctA}%` }}
                      className="bg-[var(--color-fairway)] transition-all"
                    />
                    <div
                      style={{ width: `${Math.max(0, 100 - pctA - pctB)}%` }}
                      className="bg-[var(--color-muted)]/35"
                    />
                    <div
                      style={{ width: `${pctB}%` }}
                      className="bg-[var(--color-amber)] transition-all"
                    />
                  </div>

                  <p className="mt-1.5 text-center text-[10px] text-[var(--color-muted)]">
                    {d.matches_played} {d.matches_played > 1 ? 'confrontations' : 'confrontation'}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
