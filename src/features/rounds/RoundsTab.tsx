import { useMemo, useState } from 'react';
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
import { BADGE_META, formatDateFr, formatDecimal, formatRelativePar } from '../../lib/format';
import { APP_ICONS } from '../../lib/iconRegistry';
import { BadgePill } from '../../components/BadgePill';
import { RoundDetailSheet } from './RoundDetailSheet';
import { RoundEditorModal } from './RoundEditorModal';

const StrokePlayIcon = APP_ICONS.strokePlay;
const RoundsFlagIcon = APP_ICONS.navRounds;
const GroupSparklesIcon = APP_ICONS.bonusFallback;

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
  onSelectPlayer,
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

  // Sur Desktop, affiche la partie sélectionnée ou automatiquement la plus récente du filtre
  const desktopRound = useMemo(
    () =>
      (selectedRound && filteredRounds.some((r) => r.id === selectedRound.id)
        ? selectedRound
        : filteredRounds[0]) ?? null,
    [selectedRound, filteredRounds]
  );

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

  const isMobileSubViewOpen = editorOpen || selectedRound !== null;

  return (
    <section className="space-y-5">
      {/* Bannière Hero Fun — masquée sur mobile quand on consulte une sous-vue */}
      <header
        className={`hero-fairway relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6 ${
          isMobileSubViewOpen ? 'hidden lg:block' : 'block'
        }`}
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
              <GroupSparklesIcon className="h-3.5 w-3.5" />
              {groupName}
            </span>
            <h1 className="font-display mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Carnet de parties
            </h1>
            <p className="mt-1 text-xs font-medium text-emerald-50 sm:text-sm">
              {filteredRounds.length} {filteredRounds.length > 1 ? 'parties enregistrées' : 'partie enregistrée'}
              {latestWinnerName ? ` • Dernier vainqueur : ${latestWinnerName}` : ''}
            </p>
          </div>

          <button
            id="add-round-btn"
            type="button"
            onClick={openNewRound}
            className="hero-beer inline-flex min-h-[46px] shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md transition hover:brightness-105 active:scale-95 sm:text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Nouvelle partie
          </button>
        </div>

        {/* Filtres de saison intégrés */}
        {seasons.length > 1 && (
          <div className="relative mt-4 flex gap-1.5 overflow-x-auto pb-0.5">
            {seasons.map((yr) => {
              const active = selectedSeason === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedSeason(yr)}
                  className={`min-h-[44px] shrink-0 rounded-full px-4 text-xs font-extrabold transition ${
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

      {/* Mise en page Master-Detail Desktop (12 cols) + Vues dédiées Mobile (zéro modale) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Colonne gauche : Liste des parties (masquée sur mobile si détail/éditeur ouvert) */}
        <div
          className={`space-y-3 lg:col-span-5 ${
            isMobileSubViewOpen ? 'hidden lg:block' : 'block'
          }`}
        >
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
            filteredRounds.map((round) => {
              const course = coursesById[round.course_id];
              const participants = roundPlayersMap.get(round.id) ?? [];
              const badges = roundBadgesMap.get(round.id) ?? [];
              const visibleBadges = badges.slice(0, 5);
              const hiddenCount = Math.max(0, badges.length - visibleBadges.length);
              const isSelectedOnDesktop = !editorOpen && desktopRound?.id === round.id;

              return (
                <button
                  key={round.id}
                  type="button"
                  onClick={() => {
                    setEditorOpen(false);
                    setSelectedRoundId(round.id);
                  }}
                  className={`fun-card block w-full rounded-3xl p-4 text-left transition active:scale-[0.995] ${
                    isSelectedOnDesktop
                      ? 'ring-2 ring-emerald-500 lg:border-emerald-400'
                      : 'hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-base font-extrabold text-[var(--color-ink)]">
                        {course?.name ?? 'Parcours inconnu'}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--color-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                          {formatDateFr(round.played_on)}
                        </span>
                        <span>•</span>
                        <span className="score-mono rounded-md bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800">
                          {round.holes_played}T
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                  </div>

                  {/* Badges Bonus & Malus */}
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
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                          +{hiddenCount}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Mini-classement */}
                  {participants.length > 0 && (
                    <div className="mt-3 divide-y divide-[var(--color-hairline)]/60 rounded-2xl bg-[var(--color-linen)] px-3 py-1">
                      {participants.map((rp, index) => {
                        const player = playersById[rp.player_id];
                        const isWinner = round.stroke_winner_id === rp.player_id;
                        return (
                          <div
                            key={rp.player_id}
                            className="flex items-center justify-between gap-2 py-1.5 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="score-mono flex w-4 shrink-0 justify-center text-[11px] font-extrabold text-[var(--color-muted)]">
                                {isWinner ? (
                                  <StrokePlayIcon className="h-3.5 w-3.5 text-amber-500" />
                                ) : (
                                  `${index + 1}.`
                                )}
                              </span>
                              <span
                                className={`truncate ${
                                  isWinner
                                    ? 'font-extrabold text-emerald-800'
                                    : 'font-semibold text-[var(--color-ink)]'
                                }`}
                              >
                                {player?.display_name ?? 'Joueur'}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-2.5">
                              <span className="score-mono hidden text-[11px] text-[var(--color-muted)] sm:inline">
                                Éq.18 {formatDecimal(rp.equiv_18, 1)}
                              </span>
                              <span className="score-mono min-w-[54px] text-right font-extrabold text-[var(--color-ink)]">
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
                </button>
              );
            })
          )}
        </div>

        {/* Colonne droite (Desktop) / Vue dédiée (Mobile) : Éditeur ou Carte de score complète */}
        <div
          className={`lg:col-span-7 lg:sticky lg:top-20 ${
            isMobileSubViewOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {editorOpen ? (
            <RoundEditorModal
              courses={courses}
              holes={holes}
              players={players}
              existingRound={editingRound}
              existingScores={
                editingRound ? roundScores.filter((s) => s.round_id === editingRound.id) : []
              }
              existingBadges={
                editingRound ? roundBadgesMap.get(editingRound.id) ?? [] : []
              }
              onClose={() => setEditorOpen(false)}
              onSave={async (payload) => {
                const id = await onSaveRound(payload);
                setEditorOpen(false);
                setSelectedRoundId(id);
              }}
            />
          ) : selectedRound || desktopRound ? (
            (() => {
              const target = selectedRound ?? desktopRound!;
              return (
                <RoundDetailSheet
                  key={target.id}
                  round={target}
                  course={coursesById[target.course_id]}
                  participants={roundPlayersMap.get(target.id) ?? []}
                  scores={roundScores.filter((s) => s.round_id === target.id)}
                  badges={roundBadgesMap.get(target.id) ?? []}
                  playersById={playersById}
                  onClose={() => setSelectedRoundId(null)}
                  onEdit={() => openEditRound(target)}
                  onDelete={async () => {
                    await onDeleteRound(target.id);
                    setSelectedRoundId(null);
                  }}
                  onSelectPlayer={onSelectPlayer}
                />
              );
            })()
          ) : (
            <div className="fun-card rounded-3xl p-10 text-center">
              <RoundsFlagIcon className="mx-auto h-10 w-10 text-emerald-500/50" />
              <p className="mt-3 font-display text-base font-extrabold text-[var(--color-ink)]">
                Sélectionne une partie
              </p>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                La carte de score trou par trou et tous les badges Bonus/Malus s'afficheront ici.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
