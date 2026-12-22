import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Loader2, Plus } from 'lucide-react';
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
import { resolvePlayerAvatar } from '../../lib/avatar';
import { formatDateFr } from '../../lib/format';
import { APP_ICONS } from '../../lib/iconRegistry';
import { computeStrokeWinnerDiffVsSecond, formatSignedDiff } from '../../lib/roundHighlights';
import {
  buildCalendarMonths,
  filterRoundsByScope,
  formatFullMonthFr,
  formatShortDayMonthFr,
  formatShortMonthFr,
  parseIsoDay,
  type RoundsScope,
} from '../../lib/roundsCalendar';
import { scrollPageToTop } from '../../lib/scroll';
import { PlayerAvatar } from '../../components/PlayerAvatar';

const RoundDetailSheet = lazy(() =>
  import('./RoundDetailSheet').then((m) => ({ default: m.RoundDetailSheet }))
);
const RoundEditorModal = lazy(() =>
  import('./RoundEditorModal').then((m) => ({ default: m.RoundEditorModal }))
);

function RoundSubViewFallback() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-xs font-semibold text-[var(--color-muted)]">
      <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
      <p className="mt-2.5">Chargement de la partie…</p>
    </div>
  );
}

const StrokePlayIcon = APP_ICONS.strokePlay;
const MatchPlayIcon = APP_ICONS.matchPlay;
const RoundsFlagIcon = APP_ICONS.navRounds;

const WEEKDAYS_FR = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const RECENT_TICKETS_LIMIT = 5;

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
  onEnsureRoundScores?: (roundId: string) => Promise<void>;
  onEnsureHoles?: () => Promise<void>;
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
  onEnsureRoundScores,
  onEnsureHoles,
  onSaveRound,
  onDeleteRound,
  onSelectPlayer,
}: RoundsTabProps) {
  const [roundScope, setRoundScope] = useState<RoundsScope>('mine');
  const [selectedSeason, setSelectedSeason] = useState<number>(0);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(initialRoundId ?? null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRound, setEditingRound] = useState<Round | null>(null);
  const [activeMonthKey, setActiveMonthKey] = useState<string | null>(null);
  const [selectedCalDay, setSelectedCalDay] = useState<number | null>(null);

  const myRounds = useMemo(
    () => filterRoundsByScope(rounds, roundPlayers, currentPlayerId, 'mine'),
    [rounds, roundPlayers, currentPlayerId]
  );

  const effectiveScope: RoundsScope = currentPlayerId ? roundScope : 'group';

  const scopeRounds = useMemo(
    () => (effectiveScope === 'mine' ? myRounds : rounds),
    [effectiveScope, myRounds, rounds]
  );

  useEffect(() => {
    if (!initialRoundId) return;
    if (currentPlayerId && !myRounds.some((r) => r.id === initialRoundId)) {
      setRoundScope('group');
    }
    setSelectedSeason(0);
    setEditorOpen(false);
    setSelectedRoundId(initialRoundId);
    onConsumeInitialRound?.();
  }, [initialRoundId, onConsumeInitialRound, currentPlayerId, myRounds]);

  useEffect(() => {
    if (selectedRoundId) {
      void onEnsureRoundScores?.(selectedRoundId);
    }
  }, [selectedRoundId, onEnsureRoundScores]);

  useEffect(() => {
    if (!editorOpen) return;
    void onEnsureHoles?.();
    if (editingRound) {
      void onEnsureRoundScores?.(editingRound.id);
    }
  }, [editorOpen, editingRound, onEnsureHoles, onEnsureRoundScores]);

  useEffect(() => {
    if (selectedRoundId || editorOpen) {
      scrollPageToTop();
    }
  }, [selectedRoundId, editorOpen]);

  const { seasons, seasonCounts } = useMemo(() => {
    const counts: Record<number, number> = { 0: scopeRounds.length };
    for (const r of scopeRounds) {
      const y = Number(r.played_on.slice(0, 4));
      if (!Number.isNaN(y)) {
        counts[y] = (counts[y] ?? 0) + 1;
      }
    }
    const years = Object.keys(counts)
      .map(Number)
      .filter((y) => y !== 0)
      .sort((a, b) => b - a);
    return { seasons: [0, ...years], seasonCounts: counts };
  }, [scopeRounds]);

  const effectiveSeason = seasons.includes(selectedSeason) ? selectedSeason : 0;

  const filteredRounds = useMemo(() => {
    if (effectiveSeason === 0) return scopeRounds;
    return scopeRounds.filter((r) => Number(r.played_on.slice(0, 4)) === effectiveSeason);
  }, [scopeRounds, effectiveSeason]);

  function selectScope(nextScope: RoundsScope) {
    setRoundScope(nextScope);
    setSelectedSeason(0);
    setActiveMonthKey(null);
    setSelectedCalDay(null);
  }

  const calendarMonths = useMemo(() => buildCalendarMonths(filteredRounds), [filteredRounds]);

  // Mois actif courant : retombe automatiquement sur le mois le plus récent si le filtre saison change
  const activeMonthIndex = useMemo(() => {
    if (calendarMonths.length === 0) return -1;
    if (!activeMonthKey) return 0;
    const found = calendarMonths.findIndex((m) => m.key === activeMonthKey);
    return found >= 0 ? found : 0;
  }, [calendarMonths, activeMonthKey]);

  const activeMonth = activeMonthIndex >= 0 ? calendarMonths[activeMonthIndex] : null;

  // Jour sélectionné dans le mois actif : par défaut le jour le plus récent joué ce mois-là
  const effectiveCalDay = useMemo(() => {
    if (!activeMonth) return null;
    if (selectedCalDay !== null && activeMonth.roundsByDay.has(selectedCalDay)) {
      return selectedCalDay;
    }
    const latestInMonth = activeMonth.rounds[0];
    return latestInMonth ? parseIsoDay(latestInMonth.played_on) : null;
  }, [activeMonth, selectedCalDay]);

  const selectedDayRounds = useMemo(() => {
    if (!activeMonth || effectiveCalDay === null) return [];
    return activeMonth.roundsByDay.get(effectiveCalDay) ?? [];
  }, [activeMonth, effectiveCalDay]);

  const hasMultipleYearsInCalendar = useMemo(() => {
    const yrs = new Set(calendarMonths.map((m) => m.year));
    return yrs.size > 1;
  }, [calendarMonths]);

  const recentRounds = useMemo(
    () => filteredRounds.slice(0, RECENT_TICKETS_LIMIT),
    [filteredRounds]
  );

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

  function openRoundDetail(roundId: string) {
    setEditorOpen(false);
    setSelectedRoundId(roundId);
    scrollPageToTop();
  }

  function selectCalendarMonth(monthKey: string) {
    setActiveMonthKey(monthKey);
    const bucket = calendarMonths.find((m) => m.key === monthKey);
    setSelectedCalDay(bucket?.rounds[0] ? parseIsoDay(bucket.rounds[0].played_on) : null);
  }

  function getStrokeSummary(round: Round): {
    winner: Player | null;
    scoreLabel: string | null;
  } {
    const winner = round.stroke_winner_id ? playersById[round.stroke_winner_id] ?? null : null;
    const participants = roundPlayersMap.get(round.id) ?? [];
    const winnerEntry = round.stroke_winner_id
      ? participants.find((p) => p.player_id === round.stroke_winner_id) ?? participants[0]
      : participants[0];
    if (!winnerEntry) return { winner, scoreLabel: null };

    const diff = computeStrokeWinnerDiffVsSecond(participants, round.stroke_winner_id);
    const scoreLabel =
      diff !== null && diff !== 0
        ? `${winnerEntry.total_strokes} (${formatSignedDiff(diff)})`
        : String(winnerEntry.total_strokes);
    return { winner, scoreLabel };
  }

  // Vue éditeur dédiée pleine largeur (Mobile & Desktop — zéro modale, zéro double scroll)
  if (editorOpen) {
    return (
      <section className="mx-auto max-w-4xl">
        <Suspense fallback={<RoundSubViewFallback />}>
          <RoundEditorModal
            courses={courses}
            holes={holes}
            players={players}
            currentPlayerId={currentPlayerId}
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
        </Suspense>
      </section>
    );
  }

  // Vue détail partie pleine largeur (Mobile & Desktop — zéro double ascenseur)
  if (selectedRound) {
    return (
      <section className="mx-auto max-w-5xl">
        <Suspense fallback={<RoundSubViewFallback />}>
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
        </Suspense>
      </section>
    );
  }

  // Navigation mois précédent (plus ancien = index + 1) / suivant (plus récent = index - 1)
  const olderMonth =
    activeMonthIndex >= 0 && activeMonthIndex < calendarMonths.length - 1
      ? calendarMonths[activeMonthIndex + 1]
      : null;
  const newerMonth = activeMonthIndex > 0 ? calendarMonths[activeMonthIndex - 1] : null;
  const monthBoss =
    activeMonth?.topWinnerId ? playersById[activeMonth.topWinnerId] ?? null : null;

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

        {/* Sélecteur Mes parties / Groupe + Filtres de saison intégrés */}
        {(Boolean(currentPlayerId) || seasons.length > 1) && (
          <div className="relative mt-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            {currentPlayerId && (
              <div
                role="group"
                aria-label="Portée des parties"
                className="inline-flex w-full shrink-0 rounded-2xl bg-black/20 p-1 ring-1 ring-white/15 sm:w-auto"
              >
                <button
                  type="button"
                  data-testid="rounds-scope-mine"
                  aria-pressed={effectiveScope === 'mine'}
                  onClick={() => selectScope('mine')}
                  className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition sm:flex-none sm:min-h-[40px] sm:px-3.5 ${
                    effectiveScope === 'mine'
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-emerald-50/90 hover:text-white'
                  }`}
                >
                  <span>Mes parties</span>
                  <span
                    className={`score-mono rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      effectiveScope === 'mine'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-white/15 text-emerald-50'
                    }`}
                  >
                    {myRounds.length}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="rounds-scope-group"
                  aria-pressed={effectiveScope === 'group'}
                  onClick={() => selectScope('group')}
                  className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition sm:flex-none sm:min-h-[40px] sm:px-3.5 ${
                    effectiveScope === 'group'
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-emerald-50/90 hover:text-white'
                  }`}
                >
                  <span>Groupe</span>
                  <span
                    className={`score-mono rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      effectiveScope === 'group'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-white/15 text-emerald-50'
                    }`}
                  >
                    {rounds.length}
                  </span>
                </button>
              </div>
            )}

            {seasons.length > 1 && (
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                {seasons.map((yr) => {
                  const active = effectiveSeason === yr;
                  const count = seasonCounts[yr] ?? 0;
                  return (
                    <button
                      key={yr}
                      type="button"
                      data-testid={yr === 0 ? 'rounds-season-all' : `rounds-season-${yr}`}
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedSeason(yr);
                        setActiveMonthKey(null);
                        setSelectedCalDay(null);
                      }}
                      className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-extrabold transition sm:min-h-[40px] sm:px-3.5 ${
                        active
                          ? 'bg-white text-emerald-900 shadow-xs'
                          : 'bg-white/15 text-emerald-50 hover:bg-white/25'
                      }`}
                    >
                      <span>{yr === 0 ? 'Toutes' : yr}</span>
                      <span
                        className={`score-mono rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                          active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-white/15 text-emerald-50'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </header>

      {filteredRounds.length === 0 ? (
        <div className="fun-card rounded-3xl border-dashed p-8 text-center">
          <RoundsFlagIcon className="mx-auto h-9 w-9 text-emerald-500/60" />
          <p className="mt-3 text-sm font-bold text-[var(--color-ink)]">
            {effectiveScope === 'mine' && rounds.length > 0
              ? 'Aucune de tes parties enregistrée'
              : 'Aucune partie enregistrée'}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            {effectiveScope === 'mine' && rounds.length > 0
              ? `Scanne une carte ou consulte les ${rounds.length} ${rounds.length > 1 ? 'parties' : 'partie'} du groupe.`
              : 'Scanne une carte de score papier ou saisis une partie manuellement.'}
          </p>
          {effectiveScope === 'mine' && rounds.length > 0 && (
            <button
              type="button"
              data-testid="rounds-switch-to-group-btn"
              onClick={() => selectScope('group')}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-emerald-700 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-800"
            >
              Voir les {rounds.length} {rounds.length > 1 ? 'parties' : 'partie'} du groupe
            </button>
          )}
        </div>
      ) : (
        <>
          {/* 1. CARROUSEL BILLETS DE DÉPART — Dernières parties */}
          <div className="space-y-2.5" data-testid="recent-rounds-carousel">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-emerald-800 sm:text-sm">
                {recentRounds.length > 1
                  ? `${recentRounds.length} dernières parties`
                  : 'Dernière partie'}
              </h2>
              {recentRounds.length > 1 && (
                <span className="text-[11px] font-bold text-[var(--color-muted)] xl:hidden">
                  Glisse →
                </span>
              )}
            </div>

            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 xl:grid xl:grid-cols-5 xl:overflow-visible">
              {recentRounds.map((round, idx) => {
                const course = coursesById[round.course_id];
                const { winner, scoreLabel } = getStrokeSummary(round);
                const isLatest = idx === 0;

                return (
                  <button
                    key={round.id}
                    type="button"
                    data-testid={`round-ticket-${idx}`}
                    onClick={() => openRoundDetail(round.id)}
                    className={`ticket-notch flex w-[238px] shrink-0 snap-start flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] sm:w-[258px] xl:w-auto ${
                      isLatest
                        ? 'hero-fairway border-[#d0b56e]/55 text-white shadow-md hover:brightness-105'
                        : 'fun-card border-[var(--color-hairline)] text-[var(--color-ink)] hover:border-[#d0b56e]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-extrabold uppercase tracking-wider ${
                            isLatest ? 'text-[#f7ecc4]' : 'text-emerald-700'
                          }`}
                        >
                          {isLatest ? '★ ' : ''}
                          {formatShortDayMonthFr(round.played_on)}
                        </span>
                        <span
                          className={`score-mono rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            isLatest
                              ? 'bg-white/15 text-[#f7f2e1]'
                              : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {round.holes_played}T
                        </span>
                      </div>

                      <h3 className="mt-1.5 truncate font-display text-sm font-extrabold leading-snug sm:text-[15px]">
                        {course?.name ?? 'Parcours inconnu'}
                      </h3>
                    </div>

                    <div>
                      <div
                        className={`my-2.5 border-t border-dashed ${
                          isLatest ? 'border-white/25' : 'border-slate-200'
                        }`}
                      />

                      <div className="flex items-center justify-between gap-2">
                        {winner ? (
                          <div className="flex min-w-0 items-center gap-2">
                            <PlayerAvatar
                              name={winner.display_name}
                              config={resolvePlayerAvatar(winner, idx)}
                              size="xs"
                              className="h-7 w-7 text-[10px] ring-2 ring-white/80"
                            />
                            <span className="truncate text-xs font-extrabold">
                              {winner.display_name}
                            </span>
                          </div>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              isLatest ? 'text-emerald-100' : 'text-[var(--color-muted)]'
                            }`}
                          >
                            Voir la carte
                          </span>
                        )}

                        {scoreLabel && (
                          <span
                            className={`score-mono shrink-0 text-xs font-extrabold ${
                              isLatest ? 'text-[#f7ecc4]' : 'text-amber-700'
                            }`}
                          >
                            {scoreLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. CALENDRIER INTERACTIF DE SAISON */}
          {activeMonth && (
            <div
              data-testid="rounds-season-calendar"
              className="fun-card rounded-3xl p-4 sm:p-5"
            >
              {/* En-tête du calendrier + navigation mois */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <Calendar className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h2
                      data-testid="calendar-month-title"
                      className="font-display text-base font-extrabold text-[var(--color-ink)] sm:text-lg"
                    >
                      {formatFullMonthFr(activeMonth.year, activeMonth.monthIndex)}
                    </h2>
                    <p className="text-[11px] font-semibold text-[var(--color-muted)]">
                      {activeMonth.rounds.length}{' '}
                      {activeMonth.rounds.length > 1 ? 'parties jouées' : 'partie jouée'}
                      {monthBoss ? ` • Boss : ${monthBoss.display_name}` : ''}
                    </p>
                  </div>
                </div>

                {calendarMonths.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="calendar-older-month-btn"
                      disabled={!olderMonth}
                      onClick={() => olderMonth && selectCalendarMonth(olderMonth.key)}
                      aria-label="Mois précédent"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-hairline)] bg-[#fafaf8] text-[var(--color-ink)] transition hover:border-emerald-300 hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      data-testid="calendar-newer-month-btn"
                      disabled={!newerMonth}
                      onClick={() => newerMonth && selectCalendarMonth(newerMonth.key)}
                      aria-label="Mois suivant"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-hairline)] bg-[#fafaf8] text-[var(--color-ink)] transition hover:border-emerald-300 hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Pilules de raccourci vers tous les mois contenant des parties */}
              {calendarMonths.length > 1 && (
                <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
                  {calendarMonths.map((bucket) => {
                    const isCurrent = bucket.key === activeMonth.key;
                    return (
                      <button
                        key={bucket.key}
                        type="button"
                        data-testid={`calendar-month-pill-${bucket.key}`}
                        onClick={() => selectCalendarMonth(bucket.key)}
                        className={`min-h-[36px] shrink-0 rounded-full px-3 text-xs font-extrabold transition ${
                          isCurrent
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-[var(--color-linen)] text-[var(--color-muted)] hover:bg-emerald-50 hover:text-emerald-800'
                        }`}
                      >
                        {formatShortMonthFr(
                          bucket.year,
                          bucket.monthIndex,
                          hasMultipleYearsInCalendar
                        )}
                        <span
                          className={`score-mono ml-1.5 text-[10px] ${
                            isCurrent ? 'text-emerald-100' : 'text-slate-400'
                          }`}
                        >
                          {bucket.rounds.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Corps responsive : Calendrier à gauche + Aperçu du jour / mois à droite sur Desktop */}
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
                {/* Grille mensuelle L -> D */}
                <div className="space-y-2.5 lg:col-span-7">
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    {WEEKDAYS_FR.map((dayLabel, i) => (
                      <span key={`${dayLabel}-${i}`}>{dayLabel}</span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                    {Array.from({ length: activeMonth.mondayOffset }).map((_, idx) => (
                      <div key={`pad-${idx}`} className="h-10 sm:h-11" aria-hidden="true" />
                    ))}

                    {Array.from({ length: activeMonth.daysInMonth }).map((_, idx) => {
                      const day = idx + 1;
                      const dayRounds = activeMonth.roundsByDay.get(day);
                      if (!dayRounds || dayRounds.length === 0) {
                        return (
                          <div
                            key={day}
                            className="flex h-10 items-center justify-center text-xs font-medium text-slate-400 sm:h-11"
                          >
                            {day}
                          </div>
                        );
                      }

                      const isSelected = effectiveCalDay === day;
                      const currentPlayerWon =
                        Boolean(currentPlayerId) &&
                        dayRounds.some((r) => r.stroke_winner_id === currentPlayerId);
                      const multiCount = dayRounds.length;

                      return (
                        <button
                          key={day}
                          type="button"
                          data-testid={`calendar-day-${day}`}
                          aria-pressed={isSelected}
                          aria-label={`${day} ${formatFullMonthFr(activeMonth.year, activeMonth.monthIndex)} — ${multiCount} ${multiCount > 1 ? 'parties' : 'partie'}`}
                          onClick={() => setSelectedCalDay(day)}
                          className={`relative flex h-10 w-full flex-col items-center justify-center rounded-xl font-mono text-xs font-extrabold transition sm:h-11 ${
                            isSelected
                              ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-[#d0b56e]'
                              : currentPlayerWon
                                ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                                : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                          }`}
                        >
                          <span className="leading-none">{day}</span>
                          <span className="mt-1 flex items-center gap-0.5">
                            {Array.from({ length: Math.min(multiCount, 3) }).map((__, dotIdx) => (
                              <span
                                key={dotIdx}
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isSelected
                                    ? 'bg-[#f7ecc4]'
                                    : currentPlayerWon
                                      ? 'bg-emerald-600'
                                      : 'bg-amber-600'
                                }`}
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Légende compacte */}
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-[11px] font-bold text-[var(--color-muted)]">
                    {currentPlayerId && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                        Ta victoire
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                      {currentPlayerId ? 'Autre vainqueur' : 'Jour joué'}
                    </span>
                  </div>
                </div>

                {/* Aperçu de la journée sélectionnée (+ autres parties du mois sur Desktop) */}
                <div className="space-y-3 lg:col-span-5">
                  <div className="space-y-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                      {selectedDayRounds.length > 1
                        ? `${selectedDayRounds.length} parties ce jour-là`
                        : 'Partie sélectionnée'}
                    </p>

                    {selectedDayRounds.map((round) => {
                      const course = coursesById[round.course_id];
                      const { winner, scoreLabel } = getStrokeSummary(round);
                      const matchWinner = round.hole_play_winner_id
                        ? playersById[round.hole_play_winner_id] ?? null
                        : null;

                      return (
                        <button
                          key={round.id}
                          type="button"
                          data-testid="calendar-selected-round-card"
                          onClick={() => openRoundDetail(round.id)}
                          className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-[#d0b56e] bg-[#fafaf8] p-3.5 text-left shadow-2xs transition hover:bg-white active:scale-[0.99]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {winner ? (
                              <PlayerAvatar
                                name={winner.display_name}
                                config={resolvePlayerAvatar(winner, 0)}
                                size="sm"
                                className="h-10 w-10 shrink-0 text-xs"
                              />
                            ) : (
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                                <RoundsFlagIcon className="h-5 w-5" />
                              </span>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate font-display text-sm font-extrabold text-[var(--color-ink)]">
                                  {course?.name ?? 'Parcours inconnu'}
                                </p>
                                <span className="score-mono shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                  {round.holes_played}T
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] font-semibold text-[var(--color-muted)]">
                                {formatDateFr(round.played_on)}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-bold">
                                {winner && (
                                  <span className="inline-flex items-center gap-1 text-amber-800">
                                    <StrokePlayIcon className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                                    <span>{winner.display_name}</span>
                                    {scoreLabel && (
                                      <span className="score-mono text-[10px] text-[var(--color-muted)]">
                                        {scoreLabel}
                                      </span>
                                    )}
                                  </span>
                                )}
                                {matchWinner && (
                                  <span className="inline-flex items-center gap-1 text-sky-700">
                                    <MatchPlayIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span>{matchWinner.display_name}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-extrabold text-white shadow-2xs transition group-hover:bg-emerald-700 sm:w-auto sm:px-3">
                            <span className="hidden sm:inline">Ouvrir</span>
                            <ChevronRight className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Sur Desktop, accès direct aux autres parties du même mois sans scroll */}
                  {activeMonth.rounds.length > 1 && (
                    <div className="hidden space-y-1.5 border-t border-[var(--color-hairline)] pt-3 lg:block">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                        Toutes les parties de {formatFullMonthFr(activeMonth.year, activeMonth.monthIndex)}
                      </p>
                      <div className="space-y-1">
                        {activeMonth.rounds.map((r) => {
                          const c = coursesById[r.course_id];
                          const rDay = parseIsoDay(r.played_on);
                          const { winner, scoreLabel } = getStrokeSummary(r);
                          const isCurrentDay = rDay === effectiveCalDay;

                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => openRoundDetail(r.id)}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                                isCurrentDay
                                  ? 'bg-emerald-50/90 font-extrabold text-emerald-900'
                                  : 'bg-white font-semibold text-[var(--color-ink)] hover:bg-[var(--color-linen)]'
                              }`}
                            >
                              <span className="min-w-0 truncate">
                                <span className="score-mono mr-2 text-[11px] font-bold text-emerald-700">
                                  {formatShortDayMonthFr(r.played_on)}
                                </span>
                                {c?.name ?? 'Parcours'}
                              </span>
                              <span className="shrink-0 text-[11px] font-bold text-[var(--color-muted)]">
                                {winner ? winner.display_name : ''}
                                {scoreLabel ? ` · ${scoreLabel}` : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
