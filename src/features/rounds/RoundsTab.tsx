import { useMemo, useState } from 'react';
import { Calendar, ChevronRight, Flag, Plus } from 'lucide-react';
import type {
  Course,
  Hole,
  Player,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
} from '../../lib/database.types';
import type { SaveRoundPayload } from '../../hooks/useTee2BeerData';
import { BADGE_META, formatDateFr, formatDecimal, formatRelativePar } from '../../lib/format';
import { BadgePill } from '../../components/BadgePill';
import { RoundDetailSheet } from './RoundDetailSheet';
import { RoundEditorModal } from './RoundEditorModal';

interface RoundsTabProps {
  groupName: string;
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  roundScores: RoundScore[];
  roundBadges: RoundBadge[];
  courses: Course[];
  coursesById: Record<string, Course>;
  holes: Hole[];
  players: Player[];
  playersById: Record<string, Player>;
  onSaveRound: (payload: SaveRoundPayload) => Promise<string>;
  onDeleteRound: (roundId: string) => Promise<void>;
}

const CARD_BADGE_PRIORITY: Record<string, number> = {
  stroke_winner: 1,
  match_play_king: 2,
  remontada: 3,
  house_of_cards: 4,
  sniper: 5,
  lumberjack: 6,
  metronome: 7,
  rollercoaster: 8,
  red_lantern: 9,
  duel_victim: 10,
};

export function RoundsTab({
  groupName,
  rounds,
  roundPlayers,
  roundScores,
  roundBadges,
  courses,
  coursesById,
  holes,
  players,
  playersById,
  onSaveRound,
  onDeleteRound,
}: RoundsTabProps) {
  const [selectedSeason, setSelectedSeason] = useState<number>(0);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRound, setEditingRound] = useState<Round | null>(null);

  const seasons = useMemo(() => {
    const yrs = new Set<number>();
    for (const r of rounds) {
      const y = Number(r.played_on.slice(0, 4));
      if (!Number.isNaN(y)) yrs.add(y);
    }
    return [0, ...Array.from(yrs).sort((a, b) => b - a)];
  }, [rounds]);

  const filteredRounds = useMemo(() => {
    if (selectedSeason === 0) return rounds;
    return rounds.filter((r) => Number(r.played_on.slice(0, 4)) === selectedSeason);
  }, [rounds, selectedSeason]);

  const roundPlayersMap = useMemo(() => {
    const map = new Map<string, RoundPlayer[]>();
    for (const rp of roundPlayers) {
      const list = map.get(rp.round_id) ?? [];
      list.push(rp);
      map.set(rp.round_id, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.total_strokes - b.total_strokes);
    }
    return map;
  }, [roundPlayers]);

  const roundBadgesMap = useMemo(() => {
    const map = new Map<string, RoundBadge[]>();
    for (const rb of roundBadges) {
      const list = map.get(rb.round_id) ?? [];
      list.push(rb);
      map.set(rb.round_id, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) => (CARD_BADGE_PRIORITY[a.badge_code] ?? 99) - (CARD_BADGE_PRIORITY[b.badge_code] ?? 99)
      );
    }
    return map;
  }, [roundBadges]);

  const selectedRound = useMemo(
    () => rounds.find((r) => r.id === selectedRoundId) ?? null,
    [rounds, selectedRoundId]
  );

  function openNewRound() {
    setEditingRound(null);
    setEditorOpen(true);
  }

  function openEditRound(round: Round) {
    setSelectedRoundId(null);
    setEditingRound(round);
    setEditorOpen(true);
  }

  return (
    <section className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-fairway)]">
            {groupName}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-ink)]">
            Parties
          </h1>
        </div>

        <button
          id="add-round-btn"
          type="button"
          onClick={openNewRound}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-fairway)] px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--color-fairway-dark)] active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Ajouter
        </button>
      </header>

      {/* Filtres de saison */}
      {seasons.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {seasons.map((yr) => {
            const active = selectedSeason === yr;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedSeason(yr)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[var(--color-ink)] text-white'
                    : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {yr === 0 ? `Toutes (${rounds.length})` : yr}
              </button>
            );
          })}
        </div>
      )}

      {/* Liste des parties */}
      {filteredRounds.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--color-hairline)] bg-white/70 p-8 text-center">
          <Flag className="mx-auto h-8 w-8 text-[var(--color-muted)]/50" />
          <p className="mt-3 text-sm font-semibold text-[var(--color-ink)]">
            Aucune partie enregistrée
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Scanne une carte de score papier ou saisis une partie manuellement.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRounds.map((round) => {
            const course = coursesById[round.course_id];
            const participants = roundPlayersMap.get(round.id) ?? [];
            const badges = roundBadgesMap.get(round.id) ?? [];
            const visibleBadges = badges.slice(0, 6);
            const hiddenCount = Math.max(0, badges.length - visibleBadges.length);

            return (
              <article
                key={round.id}
                onClick={() => setSelectedRoundId(round.id)}
                className="cursor-pointer rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs transition hover:border-[var(--color-fairway)]/40 active:scale-[0.995]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-bold text-[var(--color-ink)]">
                      {course?.name ?? 'Parcours inconnu'}
                    </h2>
                    <div className="mt-1 flex items-center gap-2 text-xs text-[var(--color-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDateFr(round.played_on)}
                      </span>
                      <span>•</span>
                      <span className="score-mono font-semibold text-[var(--color-ink)]">
                        {round.holes_played}T
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                </div>

                {/* Badges Bonus (vert) & Malus (rouge) calculés côté serveur */}
                {visibleBadges.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {visibleBadges.map((rb) => {
                      const meta = BADGE_META[rb.badge_code];
                      const playerName = playersById[rb.player_id]?.display_name ?? 'Joueur';
                      return (
                        <BadgePill
                          key={rb.id}
                          kind={rb.polarity}
                          code={rb.badge_code}
                          label={`${meta.shortLabel} : ${playerName}`}
                          title={meta.description}
                        />
                      );
                    })}
                    {hiddenCount > 0 && (
                      <span className="inline-flex items-center rounded-full bg-[var(--color-linen)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-muted)]">
                        +{hiddenCount}
                      </span>
                    )}
                  </div>
                )}

                {/* Mini-classement de la partie */}
                {participants.length > 0 && (
                  <div className="mt-3 divide-y divide-[var(--color-hairline)]/60 rounded-2xl bg-[var(--color-linen)]/75 px-3 py-1">
                    {participants.map((rp, index) => {
                      const player = playersById[rp.player_id];
                      const isWinner = round.stroke_winner_id === rp.player_id;
                      return (
                        <div
                          key={rp.player_id}
                          className="flex items-center justify-between py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="score-mono w-4 text-[11px] font-semibold text-[var(--color-muted)]">
                              {index + 1}.
                            </span>
                            <span
                              className={`truncate ${
                                isWinner
                                  ? 'font-bold text-[var(--color-fairway)]'
                                  : 'font-medium text-[var(--color-ink)]'
                              }`}
                            >
                              {player?.display_name ?? 'Joueur'}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="score-mono text-[11px] text-[var(--color-muted)]">
                              Éq.18 {formatDecimal(rp.equiv_18, 1)}
                            </span>
                            <span className="score-mono min-w-[52px] text-right font-bold text-[var(--color-ink)]">
                              {rp.total_strokes}{' '}
                              <span className="font-medium text-[var(--color-muted)]">
                                ({formatRelativePar(rp.total_strokes, rp.par_total)})
                              </span>
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Détail complet de la carte de score */}
      {selectedRound && (
        <RoundDetailSheet
          round={selectedRound}
          course={coursesById[selectedRound.course_id]}
          participants={roundPlayersMap.get(selectedRound.id) ?? []}
          scores={roundScores.filter((s) => s.round_id === selectedRound.id)}
          badges={roundBadgesMap.get(selectedRound.id) ?? []}
          playersById={playersById}
          onClose={() => setSelectedRoundId(null)}
          onEdit={() => openEditRound(selectedRound)}
          onDelete={async () => {
            await onDeleteRound(selectedRound.id);
            setSelectedRoundId(null);
          }}
        />
      )}

      {/* Ajout / Édition manuelle */}
      {editorOpen && (
        <RoundEditorModal
          courses={courses}
          holes={holes}
          players={players}
          existingRound={editingRound}
          existingScores={
            editingRound ? roundScores.filter((s) => s.round_id === editingRound.id) : []
          }
          onClose={() => setEditorOpen(false)}
          onSave={async (payload) => {
            const id = await onSaveRound(payload);
            setEditorOpen(false);
            setSelectedRoundId(id);
          }}
        />
      )}
    </section>
  );
}
