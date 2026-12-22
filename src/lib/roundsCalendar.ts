import type { Round, RoundPlayer } from './database.types';

export type RoundsScope = 'mine' | 'group';

/**
 * Filtre les parties selon la portée choisie :
 * - 'mine' : uniquement les parties auxquelles le joueur actif a participé
 * - 'group' : toutes les parties du groupe
 * Si aucun joueur actif n'est connu, retourne toutes les parties du groupe.
 */
export function filterRoundsByScope(
  rounds: Round[],
  roundPlayers: Pick<RoundPlayer, 'round_id' | 'player_id'>[],
  currentPlayerId: string | null,
  scope: RoundsScope
): Round[] {
  if (scope === 'group' || !currentPlayerId) return rounds;
  const participatedIds = new Set<string>();
  for (const rp of roundPlayers) {
    if (rp.player_id === currentPlayerId) {
      participatedIds.add(rp.round_id);
    }
  }
  return rounds.filter((r) => participatedIds.has(r.id));
}

/**
 * Calcule la sélection initiale de joueurs dans l'éditeur de partie :
 * - En édition (scores existants) : conserve exactement les joueurs de la partie.
 * - En création : pré-sélectionne uniquement le joueur connecté (jamais les autres membres).
 */
export function getInitialRoundEditorPlayerIds(
  existingScores: Pick<{ player_id: string }, 'player_id'>[],
  players: Pick<{ id: string }, 'id'>[],
  currentPlayerId: string | null
): string[] {
  if (existingScores.length > 0) {
    return Array.from(new Set(existingScores.map((s) => s.player_id)));
  }
  if (currentPlayerId && players.some((p) => p.id === currentPlayerId)) {
    return [currentPlayerId];
  }
  return [];
}

export interface CalendarMonthBucket {
  /** Clé triable YYYY-MM (ex: "2026-09") */
  key: string;
  year: number;
  /** 0 = janvier .. 11 = décembre */
  monthIndex: number;
  /** Nombre exact de jours dans ce mois (28..31) */
  daysInMonth: number;
  /** Décalage avant le 1er jour (0 = lundi .. 6 = dimanche) */
  mondayOffset: number;
  /** Parties de ce mois triées du plus récent au plus ancien */
  rounds: Round[];
  /** Parties indexées par jour du mois (1..31) */
  roundsByDay: Map<number, Round[]>;
  /** Joueur avec le plus de victoires Stroke Play sur ce mois (null si égalité/aucune) */
  topWinnerId: string | null;
  topWinnerCount: number;
}

const SHORT_MONTHS_FR = [
  'Janv.',
  'Févr.',
  'Mars',
  'Avr.',
  'Mai',
  'Juin',
  'Juil.',
  'Août',
  'Sept.',
  'Oct.',
  'Nov.',
  'Déc.',
];

const FULL_MONTHS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export function formatShortMonthFr(
  year: number,
  monthIndex: number,
  includeYear: boolean
): string {
  const base = SHORT_MONTHS_FR[monthIndex] ?? '';
  if (!includeYear) return base;
  return `${base} ${String(year).slice(-2)}`;
}

export function formatFullMonthFr(year: number, monthIndex: number): string {
  return `${FULL_MONTHS_FR[monthIndex] ?? ''} ${year}`.trim();
}

export function formatShortDayMonthFr(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const [, month, day] = parts;
  const shortMonth = (SHORT_MONTHS_FR[month - 1] ?? '').toLowerCase();
  return `${day} ${shortMonth}`;
}

export function parseIsoDay(isoDate: string): number {
  const day = Number(isoDate.slice(8, 10));
  return Number.isNaN(day) ? 1 : day;
}

/**
 * Regroupe les parties par mois calendrier (ordre antéchronologique)
 * avec grille Lundi→Dimanche et détection du « Boss du mois ».
 */
export function buildCalendarMonths(rounds: Round[]): CalendarMonthBucket[] {
  const grouped = new Map<string, Round[]>();

  for (const round of rounds) {
    const key = round.played_on.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const list = grouped.get(key) ?? [];
    list.push(round);
    grouped.set(key, list);
  }

  const keys = Array.from(grouped.keys()).sort((a, b) => b.localeCompare(a));

  return keys.map((key) => {
    const year = Number(key.slice(0, 4));
    const monthIndex = Number(key.slice(5, 7)) - 1;
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const firstUtcDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(); // 0=dim..6=sam
    const mondayOffset = (firstUtcDay + 6) % 7;

    const monthRounds = [...(grouped.get(key) ?? [])].sort((a, b) =>
      b.played_on.localeCompare(a.played_on)
    );

    const roundsByDay = new Map<number, Round[]>();
    const winCounts = new Map<string, number>();

    for (const r of monthRounds) {
      const day = parseIsoDay(r.played_on);
      const dayList = roundsByDay.get(day) ?? [];
      dayList.push(r);
      roundsByDay.set(day, dayList);

      if (r.stroke_winner_id) {
        winCounts.set(r.stroke_winner_id, (winCounts.get(r.stroke_winner_id) ?? 0) + 1);
      }
    }

    const sortedWinners = Array.from(winCounts.entries()).sort((a, b) => b[1] - a[1]);
    let topWinnerId: string | null = null;
    let topWinnerCount = 0;
    if (sortedWinners.length > 0) {
      const [bestId, bestCount] = sortedWinners[0];
      const secondCount = sortedWinners[1]?.[1] ?? 0;
      if (bestCount > secondCount) {
        topWinnerId = bestId;
        topWinnerCount = bestCount;
      }
    }

    return {
      key,
      year,
      monthIndex,
      daysInMonth,
      mondayOffset,
      rounds: monthRounds,
      roundsByDay,
      topWinnerId,
      topWinnerCount,
    };
  });
}
