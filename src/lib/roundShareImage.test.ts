import { describe, expect, it } from 'vitest';
import { buildRoundShareModel } from './roundShareImage';
import type { Course, Player, Round, RoundBadge, RoundPlayer } from './database.types';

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
  it('construit le podium, le classement trié et les badges fun sans doublonner les vainqueurs', () => {
    const model = buildRoundShareModel({
      round,
      course,
      parTotal: 72,
      participants,
      badges,
      playersById,
    });

    expect(model.strokeWinner).toEqual({
      name: 'Mathieu',
      totalStrokes: 83,
      relativePar: '+11',
    });
    expect(model.matchWinnerName).toBe('Pierre');
    expect(model.ranking.map((r) => r.playerName)).toEqual(['Mathieu', 'Pierre', 'Laurence']);
    expect(model.ranking[0].isWinner).toBe(true);

    // stroke_winner et match_play_king sont déjà en vedette -> on garde les badges fun en priorité
    expect(model.badges.map((b) => b.code)).toEqual(['remontada', 'house_of_cards', 'submarine']);
    expect(model.badges[0].detail).toBe('+7 coups remontés');
    expect(model.fileName).toBe('tee2beer-club-de-golf-saint-raphael-bleu-2026-09-14.png');
    expect(model.shareText).toContain('Mathieu');
    expect(model.shareText).toContain('tee2beer.com');
    expect(model.shareText.toLowerCase()).not.toContain('bonus');
    expect(model.shareText.toLowerCase()).not.toContain('malus');
  });

  it('conserve stroke_winner si aucun autre badge fun existe sur la partie', () => {
    const model = buildRoundShareModel({
      round: { ...round, hole_play_winner_id: null },
      course,
      parTotal: 72,
      participants,
      badges: [badges[0]],
      playersById,
    });

    expect(model.badges.map((b) => b.code)).toEqual(['stroke_winner']);
  });
});
