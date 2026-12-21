import { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronRight, Plus } from 'lucide-react';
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
import { formatDateFr } from '../../lib/format';
import { APP_ICONS } from '../../lib/iconRegistry';
import { scrollPageToTop } from '../../lib/scroll';
import { RoundDetailSheet } from './RoundDetailSheet';
import { RoundEditorModal } from './RoundEditorModal';

const StrokePlayIcon = APP_ICONS.strokePlay;
const RoundsFlagIcon = APP_ICONS.navRounds;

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
  currentPlayerId: string | null;
  isCurrentUserOwner: boolean;
  isDemo: boolean;
  initialRoundId?: string | null;
  onConsumeInitialRound?: () => void;
  onSaveRound: (payload: SaveRoundPayload) => Promise<string>;
  onDeleteRound: (roundId: string) => Promise<void>;
  onSelectPlayer?: (playerId: string) => void;
}

const CARD_BADGE_PRIORITY: Record<string, number> = {
  stroke_winner: 1,
  match_play_king: 2,
  remontada: 3,
  house_of_cards: 4,
  longest_drive: 5,
  woodcutter: 6,
  submarine: 7,
  sandbox: 8,
  windshield_wiper: 9,
  best_iron_7: 10,
  best_approach: 11,
  best_putter: 12,
  sniper: 13,
  lumberjack: 14,
  metronome: 15,
  rollercoaster: 16,
  red_lantern: 17,
  duel_victim: 18,
};

export function RoundsTab({
  groupName: _groupName,
  rounds,
  roundPlayers,
  roundScores,
  roundBadges,
  courses,
  coursesById,
  holes,
  players,
  playersById,
  currentPlayerId,
  isCurrentUserOwner,
  isDemo,
  initialRoundId,
  onConsumeInitialRound,
  onSaveRound,
  onDeleteRound,
  onSelectPlayer,
}: RoundsTabProps) {
  const [selectedSeason, setSelectedSeason] = useState<number>(0);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(initialRoundId ?? null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRound, setEditingRound] = useState<Round | null>(null);

  useEffect(() => {
    if (!initialRoundId) return;
    setSelectedSeason(0);
    setEditorOpen(false);
    setSelectedRoundId(initialRoundId);
    onConsumeInitialRound?.();
  }, [initialRoundId, onConsumeInitialRound]);

  useEffect(() => {
    if (selectedRoundId || editorOpen) {
      scrollPageToTop();
    }
  }, [selectedRoundId, editorOpen]);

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

  const roundScoresMap = useMemo(() => {
    const map = new Map<string, RoundScore[]>();
    for (const s of roundScores) {
      const list = map.get(s.round_id) ?? [];
      list.push(s);
      map.set(s.round_id, list);
    }
    return map;
  }, [roundScores]);

  const selectedRound = useMemo(
    () => rounds.find((r) => r.id === selectedRoundId) ?? null,
    [rounds, selectedRoundId]
  );

  const selectedIndexInFiltered = useMemo(() => {
    if (!selectedRound) return -1;
    return filteredRounds.findIndex((r) => r.id === selectedRound.id);
  }, [filteredRounds, selectedRound]);

  // Liste triée du plus récent (index 0) au plus ancien :
  // "Précédente" remonte dans le temps (index + 1), "Suivante" avance vers la plus récente (index - 1)
  const newerRound =
    selectedIndexInFiltered > 0 ? filteredRounds[selectedIndexInFiltered - 1] : null;
  const olderRound =
    selectedIndexInFiltered >= 0 && selectedIndexInFiltered < filteredRounds.length - 1
      ? filteredRounds[selectedIndexInFiltered + 1]
      : null;

  const latestWinnerName = useMemo(() => {
    const latest = filteredRounds[0];
    if (!latest?.stroke_winner_id) return null;
    return playersById[latest.stroke_winner_id]?.display_name ?? null;
  }, [filteredRounds, playersById]);

  function openNewRound() {
    setEditingRound(null);
    setEditorOpen(true);
  }

  function openEditRound(round: Round) {
    setEditingRound(round);
    setEditorOpen(true);
  }

  // Vue éditeur dédiée pleine largeur (Mobile & Desktop — zéro modale, zéro double scroll)
  if (editorOpen) {
    return (
      <section className="mx-auto max-w-4xl">
        <RoundEditorModal
          courses={courses}
          holes={holes}
          players={players}
          existingRound={editingRound}
          existingScores={editingRound ? roundScoresMap.get(editingRound.id) ?? [] : []}
          existingBadges={editingRound ? roundBadgesMap.get(editingRound.id) ?? [] : []}
          onClose={() => setEditorOpen(false)}
          onSave={async (payload) => {
            const id = await onSaveRound(payload);
            setEditorOpen(false);
            setSelectedRoundId(id);
          }}
        />
      </section>
    );
  }

  // Vue détail partie pleine largeur (Mobile & Desktop — zéro double ascenseur)
  if (selectedRound) {
    return (
      <section className="mx-auto max-w-5xl">
        <RoundDetailSheet
          key={selectedRound.id}
          round={selectedRound}
          course={coursesById[selectedRound.course_id]}
          participants={roundPlayersMap.get(selectedRound.id) ?? []}
          scores={roundScoresMap.get(selectedRound.id) ?? []}
          badges={roundBadgesMap.get(selectedRound.id) ?? []}
          playersById={playersById}
          currentPlayerId={currentPlayerId}
          isCurrentUserOwner={isCurrentUserOwner}
          isDemo={isDemo}
          onClose={() => {
            setSelectedRoundId(null);
            scrollPageToTop();
          }}
          onSelectPrevious={
            olderRound
              ? () => {
                  setSelectedRoundId(olderRound.id);
                  scrollPageToTop();
                }
              : undefined
          }
          onSelectNext={
            newerRound
              ? () => {
                  setSelectedRoundId(newerRound.id);
                  scrollPageToTop();
                }
              : undefined
          }
          onEdit={() => openEditRound(selectedRound)}
          onDelete={async () => {
            await onDeleteRound(selectedRound.id);
            setSelectedRoundId(null);
          }}
          onSelectPlayer={onSelectPlayer}
        />
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {/* Bannière Hero compacte */}
      <header className="hero-fairway relative overflow-hidden rounded-3xl p-4 text-white shadow-lg sm:p-5">
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Parties
            </h1>
            <p className="mt-0.5 truncate text-xs font-medium text-emerald-50/95">
              {filteredRounds.length} {filteredRounds.length > 1 ? 'parties' : 'partie'}
              {latestWinnerName ? ` • Dernier : ${latestWinnerName}` : ''}
            </p>
          </div>

          <button
            id="add-round-btn"
            type="button"
            onClick={openNewRound}
            className="hero-beer inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-md transition hover:brightness-105 active:scale-95 sm:px-4 sm:text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Nouvelle
          </button>
        </div>

        {/* Filtres de saison intégrés */}
        {seasons.length > 1 && (
          <div className="relative mt-3.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {seasons.map((yr) => {
              const active = selectedSeason === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedSeason(yr)}
                  className={`min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-extrabold transition sm:min-h-[44px] sm:px-4 ${
                    active
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'bg-white/15 text-emerald-50 hover:bg-white/25'
                  }`}
                >
                  {yr === 0 ? `Toutes (${rounds.length})` : yr}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Grille responsive pleine largeur (1 col mobile, 2 cols tablette, 3 cols desktop) */}
      {filteredRounds.length === 0 ? (
        <div className="fun-card rounded-3xl border-dashed p-8 text-center">
          <RoundsFlagIcon className="mx-auto h-9 w-9 text-emerald-500/60" />
          <p className="mt-3 text-sm font-bold text-[var(--color-ink)]">
            Aucune partie enregistrée
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Scanne une carte de score papier ou saisis une partie manuellement.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredRounds.map((round) => {
            const course = coursesById[round.course_id];
            const winnerName = round.stroke_winner_id
              ? playersById[round.stroke_winner_id]?.display_name ?? null
              : null;

            return (
              <button
                key={round.id}
                type="button"
                onClick={() => {
                  setEditorOpen(false);
                  setSelectedRoundId(round.id);
                  scrollPageToTop();
                }}
                className="fun-card flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition hover:border-emerald-300 active:scale-[0.995]"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-display text-sm font-extrabold text-[var(--color-ink)] sm:text-base">
                      {course?.name ?? 'Parcours inconnu'}
                    </h2>
                    <span className="score-mono shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      {round.holes_played}T
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[var(--color-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                      {formatDateFr(round.played_on)}
                    </span>

                    {winnerName && (
                      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-900 ring-1 ring-amber-200/80">
                        <StrokePlayIcon className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <span className="truncate">{winnerName}</span>
                      </span>
                    )}
                  </div>
                </div>

                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
