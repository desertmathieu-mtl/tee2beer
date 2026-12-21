import { describe, expect, it } from 'vitest';
import { buildRoundShareModel } from './roundShareImage';
import type { Course, Player, Round, RoundBadge, RoundPlayer, RoundScore } from './database.types';

const course: Course = {
  id: 'c-1',
  name: 'Club de Golf Saint-Raphaël (Bleu)',
  hole_count: 18,
  par_total: 72,
  course_rating: 71.2,
  slope_rating: 128,
  address: null,
  city: 'Île-Bizard',
  latitude: 45.49,
  longitude: -73.88,
  website_url: null,
};

const playersById: Record<string, Player> = {
  'p-1': {
    id: 'p-1',
    auth_user_id: null,
    display_name: 'Mathieu',
    email: null,
    must_change_password: false,
    is_guest: false,
    club_distances: null,
    avatar_config: { theme: 'slate', symbol: 'golfer' },
  },
  'p-2': {
    id: 'p-2',
    auth_user_id: null,
    display_name: 'Pierre',
    email: null,
    must_change_password: false,
    is_guest: false,
    club_distances: null,
  },
  'p-3': {
    id: 'p-3',
    auth_user_id: null,
    display_name: 'Laurence',
    email: null,
    must_change_password: false,
    is_guest: false,
    club_distances: null,
  },
};

const round: Round = {
  id: 'r-1',
  group_id: 'g-1',
  course_id: 'c-1',
  played_on: '2026-09-14',
  holes_played: 18,
  stroke_winner_id: 'p-1',
  hole_play_winner_id: 'p-2',
  remontada_player_id: 'p-1',
  house_of_cards_player_id: 'p-2',
};

const participants: RoundPlayer[] = [
  {
    round_id: 'r-1',
    player_id: 'p-2',
    holes_completed: 18,
    total_strokes: 87,
    par_total: 72,
    equiv_18: 87,
    score_differential: 14.0,
    is_whs_exact: true,
  },
  {
    round_id: 'r-1',
    player_id: 'p-1',
    holes_completed: 18,
    total_strokes: 83,
    par_total: 72,
    equiv_18: 83,
    score_differential: 10.4,
    is_whs_exact: true,
  },
  {
    round_id: 'r-1',
    player_id: 'p-3',
    holes_completed: 18,
    total_strokes: 92,
    par_total: 72,
    equiv_18: 92,
    score_differential: 18.4,
    is_whs_exact: true,
  },
];

const scores: RoundScore[] = [
  // Trou 4 : Mathieu Birdie (3 sur Par 4), Pierre 4, Laurence 5 -> Mathieu gagne seul
  { round_id: 'r-1', player_id: 'p-1', hole_number: 4, par: 4, strokes: 3 },
  { round_id: 'r-1', player_id: 'p-2', hole_number: 4, par: 4, strokes: 4 },
  { round_id: 'r-1', player_id: 'p-3', hole_number: 4, par: 4, strokes: 5 },
  // Trou 9 : Pierre Birdie (2 sur Par 3), Mathieu 4, Laurence 4 -> Pierre gagne seul
  { round_id: 'r-1', player_id: 'p-1', hole_number: 9, par: 3, strokes: 4 },
  { round_id: 'r-1', player_id: 'p-2', hole_number: 9, par: 3, strokes: 2 },
  { round_id: 'r-1', player_id: 'p-3', hole_number: 9, par: 3, strokes: 4 },
  // Trou 14 : Pierre Eagle (3 sur Par 5), Mathieu 5, Laurence 6 -> Pierre gagne seul
  { round_id: 'r-1', player_id: 'p-1', hole_number: 14, par: 5, strokes: 5 },
  { round_id: 'r-1', player_id: 'p-2', hole_number: 14, par: 5, strokes: 3 },
  { round_id: 'r-1', player_id: 'p-3', hole_number: 14, par: 5, strokes: 6 },
];

const badges: RoundBadge[] = [
  { id: 'b1', round_id: 'r-1', player_id: 'p-1', badge_code: 'stroke_winner', polarity: 'bonus' },
  { id: 'b2', round_id: 'r-1', player_id: 'p-2', badge_code: 'match_play_king', polarity: 'bonus' },
  {
    id: 'b3',
    round_id: 'r-1',
    player_id: 'p-1',
    badge_code: 'remontada',
    polarity: 'bonus',
    meta_json: { deficit_overcome: 7 },
  },
  {
    id: 'b4',
    round_id: 'r-1',
    player_id: 'p-2',
    badge_code: 'house_of_cards',
    polarity: 'malus',
    meta_json: { lost_lead: 7 },
  },
  {
    id: 'b5',
    round_id: 'r-1',
    player_id: 'p-3',
    badge_code: 'submarine',
    polarity: 'malus',
    source: 'manual',
  },
];

describe('buildRoundShareModel', () => {
  it('construit le podium Stroke/Match Play, les Eagles/Birdies et les badges par joueur sans doublonner les vainqueurs', () => {
    const model = buildRoundShareModel({
      round,
      course,
      parTotal: 72,
      participants,
      scores,
      badges,
      playersById,
    });

    expect(model.strokeWinner).toEqual({
      name: 'Mathieu',
      totalStrokes: 83,
      relativePar: '+11',
      diffVsSecond: -4,
    });
    expect(model.matchWinner).toEqual({
      name: 'Pierre',
      holesWon: 2,
      runnerUpHolesWon: 1,
      diff: 1,
    });
    expect(model.totalEagles).toBe(1);
    expect(model.eagles).toEqual([
      { playerId: 'p-2', playerName: 'Pierre', holes: [14], holeLabel: 'T14' },
    ]);
    expect(model.totalBirdies).toBe(2);
    expect(model.birdies).toEqual([
      { playerId: 'p-1', playerName: 'Mathieu', holes: [4], holeLabel: 'T4' },
      { playerId: 'p-2', playerName: 'Pierre', holes: [9], holeLabel: 'T9' },
    ]);

    expect(model.ranking.map((r) => r.playerName)).toEqual(['Mathieu', 'Pierre', 'Laurence']);
    expect(model.ranking[0].isWinner).toBe(true);

    // Option A : regroupé par joueur, sans stroke_winner ni match_play_king
    expect(model.badgesByPlayer.map((r) => r.playerName)).toEqual([
      'Mathieu',
      'Pierre',
      'Laurence',
    ]);
    expect(model.badgesByPlayer[0].badges.map((b) => b.code)).toEqual(['remontada']);
    expect(model.badgesByPlayer[0].avatarConfig).toEqual({ theme: 'slate', symbol: 'golfer' });
    expect(model.badgesByPlayer[1].badges.map((b) => b.code)).toEqual(['house_of_cards']);
    expect(model.badgesByPlayer[1].badges[0].label).toBe('Fébrile');
    expect(model.badgesByPlayer[2].badges.map((b) => b.code)).toEqual(['submarine']);

    expect(model.fileName).toBe('tee2beer-club-de-golf-saint-raphael-bleu-2026-09-14.png');
    expect(model.shareText).toContain('Mathieu • 83 (-4)');
    expect(model.shareText).toContain('Pierre (+1 trou)');
    expect(model.shareText).toContain('Eagle : Pierre (T14)');
    expect(model.shareText).toContain('Birdie : Mathieu (T4), Pierre (T9)');
    expect(model.shareText).toContain('tee2beer.com');
    expect(model.shareText.toLowerCase()).not.toContain('bonus');
    expect(model.shareText.toLowerCase()).not.toContain('malus');
  });

  it('n’affiche pas de section badges ni exploits quand seuls les vainqueurs existent sans birdie/eagle', () => {
    const model = buildRoundShareModel({
      round: { ...round, hole_play_winner_id: null },
      course,
      parTotal: 72,
      participants,
      scores: [],
      badges: [badges[0]],
      playersById,
    });

    expect(model.matchWinner).toBeNull();
    expect(model.totalEagles).toBe(0);
    expect(model.totalBirdies).toBe(0);
    expect(model.badgesByPlayer).toEqual([]);
  });
});
