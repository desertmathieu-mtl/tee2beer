import type { BadgeCode, RoundBadge, RoundPlayer, RoundScore } from './database.types';
import { classifyHoleScore } from './format';

/** Badges déjà mis en avant dans le podium Vainqueurs (Stroke Play / Match Play). */
export const PODIUM_BADGE_CODES = new Set<BadgeCode>(['stroke_winner', 'match_play_king']);

export interface PlayerHoleHighlight {
  playerId: string;
  holes: number[];
}

export interface RoundHoleHighlights {
  eagles: PlayerHoleHighlight[];
  birdies: PlayerHoleHighlight[];
  totalEagles: number;
  totalBirdies: number;
}

export interface PlayerRoundBadges {
  playerId: string;
  badges: RoundBadge[];
}

function buildParticipantOrder(participants: RoundPlayer[]): Map<string, number> {
  const order = new Map<string, number>();
  participants.forEach((p, idx) => {
    order.set(p.player_id, idx);
  });
  return order;
}

/**
 * Compte le nombre de trous remportés seul (score strictement le plus bas sur un trou
 * joué par au moins 2 joueurs), à l'identique du calcul SQL Match Play.
 * Utilisé uniquement pour afficher le compteur sur la carte du vainqueur Match Play.
 */
export function computeMatchPlaySoloWins(scores: RoundScore[]): Record<string, number> {
  const byHole = new Map<number, RoundScore[]>();
  for (const s of scores) {
    if (s.strokes <= 0) continue;
    const list = byHole.get(s.hole_number);
    if (list) list.push(s);
    else byHole.set(s.hole_number, [s]);
  }

  const wins: Record<string, number> = {};
  for (const holeScores of byHole.values()) {
    if (holeScores.length < 2) continue;
    let minStrokes = Infinity;
    for (const s of holeScores) {
      if (s.strokes < minStrokes) minStrokes = s.strokes;
    }
    const leaders = holeScores.filter((s) => s.strokes === minStrokes);
    if (leaders.length === 1) {
      const pid = leaders[0].player_id;
      wins[pid] = (wins[pid] ?? 0) + 1;
    }
  }
  return wins;
}

/**
 * Extrait les Eagles (-2 et mieux) et Birdies (-1) réalisés durant une partie,
 * regroupés par joueur (ordonnés selon le classement de la partie) avec leurs numéros de trous.
 */
export function computeRoundHoleHighlights(
  scores: RoundScore[],
  participants: RoundPlayer[]
): RoundHoleHighlights {
  const eagleMap = new Map<string, number[]>();
  const birdieMap = new Map<string, number[]>();

  for (const s of scores) {
    if (s.strokes <= 0 || s.par <= 0) continue;
    const kind = classifyHoleScore(s.strokes, s.par);
    if (kind === 'eagle') {
      const list = eagleMap.get(s.player_id) ?? [];
      list.push(s.hole_number);
      eagleMap.set(s.player_id, list);
    } else if (kind === 'birdie') {
      const list = birdieMap.get(s.player_id) ?? [];
      list.push(s.hole_number);
      birdieMap.set(s.player_id, list);
    }
  }

  const order = buildParticipantOrder(participants);

  const toSortedList = (map: Map<string, number[]>): PlayerHoleHighlight[] =>
    Array.from(map.entries())
      .map(([playerId, holes]) => ({
        playerId,
        holes: [...holes].sort((a, b) => a - b),
      }))
      .sort((a, b) => {
        const ra = order.get(a.playerId) ?? 999;
        const rb = order.get(b.playerId) ?? 999;
        if (ra !== rb) return ra - rb;
        return b.holes.length - a.holes.length;
      });

  const eagles = toSortedList(eagleMap);
  const birdies = toSortedList(birdieMap);

  return {
    eagles,
    birdies,
    totalEagles: eagles.reduce((acc, item) => acc + item.holes.length, 0),
    totalBirdies: birdies.reduce((acc, item) => acc + item.holes.length, 0),
  };
}

/**
 * Regroupe les badges d'une partie par joueur (hors Stroke Play / Match Play déjà mis en avant
 * dans le podium), triés selon l'ordre du classement de la partie puis bonus avant malus.
 */
export function groupRoundBadgesByPlayer(
  badges: RoundBadge[],
  participants: RoundPlayer[]
): PlayerRoundBadges[] {
  const filtered = badges.filter((b) => !PODIUM_BADGE_CODES.has(b.badge_code));
  if (filtered.length === 0) return [];

  const byPlayer = new Map<string, RoundBadge[]>();
  for (const b of filtered) {
    const list = byPlayer.get(b.player_id);
    if (list) list.push(b);
    else byPlayer.set(b.player_id, [b]);
  }

  const order = buildParticipantOrder(participants);

  return Array.from(byPlayer.entries())
    .map(([playerId, list]) => ({
      playerId,
      badges: [...list].sort((a, b) => {
        if (a.polarity !== b.polarity) return a.polarity === 'bonus' ? -1 : 1;
        return 0;
      }),
    }))
    .sort((a, b) => {
      const ra = order.get(a.playerId) ?? 999;
      const rb = order.get(b.playerId) ?? 999;
      if (ra !== rb) return ra - rb;
      return b.badges.length - a.badges.length;
    });
}
