import type {
  Course,
  CourseReview,
  CourseWishlistItem,
  CourseWishlistVote,
  Group,
  GroupMember,
  HeadToHeadDuel,
  Hole,
  Player,
  PlayerStat,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
  SeasonTitle,
} from './database.types';

/**
 * Jeu de données d'aperçu utilisé UNIQUEMENT en mode démo hors-ligne
 * lorsque VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY ne sont pas encore configurés.
 */
export const DEMO_PLAYERS: Player[] = [
  {
    id: 'p-mathieu',
    auth_user_id: 'auth-mathieu',
    display_name: 'Mathieu',
    email: 'mathieu@tee2beer.club',
    must_change_password: false,
    is_guest: false,
    avatar_config: { theme: 'slate', symbol: 'golfer' },
    club_distances: {
      driver: 240,
      wood_3: 215,
      hybrid: 195,
      iron_6: 168,
      iron_7: 155,
      iron_8: 142,
      iron_9: 128,
      pw: 112,
      sw: 85,
    },
  },
  {
    id: 'p-pierre',
    auth_user_id: 'auth-pierre',
    display_name: 'Pierre',
    email: 'pierre@tee2beer.club',
    must_change_password: true,
    is_guest: false,
    club_distances: {
      driver: 255,
      wood_3: 225,
      hybrid: 205,
      iron_6: 175,
      iron_7: 162,
      iron_8: 150,
      iron_9: 135,
      pw: 118,
      sw: 90,
    },
  },
  {
    id: 'p-laurence',
    auth_user_id: 'auth-laurence',
    display_name: 'Laurence',
    email: 'laurence@tee2beer.club',
    must_change_password: true,
    is_guest: false,
  },
  {
    id: 'p-marc',
    auth_user_id: null,
    display_name: 'Marc',
    email: null,
    must_change_password: false,
    is_guest: true,
  },
  {
    id: 'p-nicolas',
    auth_user_id: null,
    display_name: 'Nicolas',
    email: null,
    must_change_password: false,
    is_guest: true,
  },
];

export const DEMO_GROUP: Group = {
  id: 'g-dimanche',
  name: 'Les Golfeurs du dimanche',
  invite_code: 'TEE2BEER',
  created_by: 'p-mathieu',
};

export const DEMO_MEMBERS: GroupMember[] = DEMO_PLAYERS.map((player) => ({
  group_id: DEMO_GROUP.id,
  player_id: player.id,
  role: player.id === 'p-mathieu' ? 'owner' : 'member',
  player,
}));

export const DEMO_COURSES: Course[] = [
  {
    id: 'c-st-raphael',
    name: 'Club de Golf Saint-Raphaël (Bleu)',
    hole_count: 18,
    par_total: 72,
    course_rating: 70.4,
    slope_rating: 126,
    latitude: 45.4892,
    longitude: -73.9228,
    address: '1111 Montée de l’Église',
    city: "L'Île-Bizard, QC",
    website_url: 'https://www.golfstraphael.com',
  },
  {
    id: 'c-la-prairie',
    name: 'Golf La Prairie',
    hole_count: 18,
    par_total: 71,
    course_rating: 69.2,
    slope_rating: 121,
    latitude: 45.3987,
    longitude: -73.4951,
    address: '900 Chemin Saint-José',
    city: 'La Prairie, QC',
    website_url: 'https://www.golflaprairie.com',
  },
  {
    id: 'c-parc-olympique',
    name: 'Golf Municipal de Montréal',
    hole_count: 9,
    par_total: 32,
    course_rating: null,
    slope_rating: null,
    latitude: 45.5635,
    longitude: -73.5536,
    address: '4235 Rue Viau',
    city: 'Montréal, QC',
    website_url: 'https://www.golfmontreal.com',
  },
  {
    id: 'c-le-maitre',
    name: 'Golf Le Maître (Mont-Tremblant)',
    hole_count: 18,
    par_total: 72,
    course_rating: null,
    slope_rating: null,
    latitude: 46.1538,
    longitude: -74.6143,
    address: '1000 Rue des Saisons',
    city: 'Mont-Tremblant, QC',
    website_url: 'https://www.clublink.ca',
  },
];

const PARS_ST_RAPHAEL = [4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4];
const YARDS_ST_RAPHAEL = [375, 508, 162, 392, 355, 148, 515, 381, 404, 368, 395, 174, 522, 360, 412, 155, 498, 405];

const PARS_LA_PRAIRIE = [4, 4, 3, 5, 4, 4, 3, 4, 4, 4, 5, 3, 4, 4, 3, 5, 4, 4];
const YARDS_LA_PRAIRIE = [362, 384, 158, 496, 370, 344, 165, 391, 378, 350, 502, 149, 388, 366, 172, 510, 374, 396];

const PARS_MTL = [4, 3, 4, 3, 4, 3, 4, 3, 4];
const YARDS_MTL = [312, 142, 325, 136, 308, 155, 340, 128, 318];

export const DEMO_HOLES: Hole[] = [
  ...PARS_ST_RAPHAEL.map((par, idx) => ({
    id: `h-sr-${idx + 1}`,
    course_id: 'c-st-raphael',
    hole_number: idx + 1,
    par,
    stroke_index: ((idx * 5) % 18) + 1,
    distance_yards: YARDS_ST_RAPHAEL[idx],
  })),
  ...PARS_LA_PRAIRIE.map((par, idx) => ({
    id: `h-lp-${idx + 1}`,
    course_id: 'c-la-prairie',
    hole_number: idx + 1,
    par,
    stroke_index: ((idx * 7) % 18) + 1,
    distance_yards: YARDS_LA_PRAIRIE[idx],
  })),
  ...PARS_MTL.map((par, idx) => ({
    id: `h-mt-${idx + 1}`,
    course_id: 'c-parc-olympique',
    hole_number: idx + 1,
    par,
    stroke_index: idx + 1,
    distance_yards: YARDS_MTL[idx],
  })),
];

export const DEMO_REVIEWS: CourseReview[] = [
  {
    id: 'rev-1',
    group_id: DEMO_GROUP.id,
    course_id: 'c-st-raphael',
    player_id: 'p-mathieu',
    price_per_person: 88,
    accessibility: 4.5,
    course_quality: 4.5,
    greens_quality: 4.8,
    difficulty: 4.0,
    practice_rating: 4.2,
    location_rating: 4.7,
    value_rating: 4.0,
    beer_rating: 4.8,
    play_again: 'yes',
    comment: 'Superbes greens rapides et terrasse parfaite pour la pinte d’après-partie.',
  },
  {
    id: 'rev-2',
    group_id: DEMO_GROUP.id,
    course_id: 'c-st-raphael',
    player_id: 'p-pierre',
    price_per_person: 88,
    accessibility: 4.0,
    course_quality: 4.6,
    greens_quality: 4.5,
    difficulty: 4.2,
    practice_rating: 4.0,
    location_rating: 4.6,
    value_rating: 3.8,
    beer_rating: 4.5,
    play_again: 'yes',
    comment: 'Le 17 pardonne zéro slice mais super entretien.',
  },
  {
    id: 'rev-3',
    group_id: DEMO_GROUP.id,
    course_id: 'c-la-prairie',
    player_id: 'p-laurence',
    price_per_person: 72,
    accessibility: 4.8,
    course_quality: 4.0,
    greens_quality: 3.9,
    difficulty: 3.5,
    practice_rating: 3.5,
    location_rating: 4.1,
    value_rating: 4.5,
    beer_rating: 4.2,
    play_again: 'yes',
    comment: 'Bon rapport qualité/prix sur la Rive-Sud, rythme de jeu fluide.',
  },
  {
    id: 'rev-4',
    group_id: DEMO_GROUP.id,
    course_id: 'c-parc-olympique',
    player_id: 'p-mathieu',
    price_per_person: 34,
    accessibility: 5.0,
    course_quality: 3.2,
    greens_quality: 3.0,
    difficulty: 2.5,
    practice_rating: 2.5,
    location_rating: 4.2,
    value_rating: 4.6,
    beer_rating: 3.6,
    play_again: 'maybe',
    comment: 'Idéal en fin d’après-midi pour un 9 trous rapide en ville.',
  },
];

const R1_MATHIEU = [6, 6, 4, 5, 5, 4, 6, 5, 5, 5, 5, 3, 4, 4, 4, 3, 5, 4]; // 83
const R1_PIERRE =  [4, 5, 3, 4, 5, 3, 5, 4, 4, 4, 4, 5, 7, 6, 6, 5, 6, 5]; // 85
const R1_LAURENCE = [5, 6, 4, 5, 5, 4, 6, 5, 5, 5, 5, 4, 5, 5, 5, 4, 6, 5]; // 89

const R2_MATHIEU = [5, 5, 3, 6, 5, 4, 4, 5, 5, 4, 6, 4, 5, 5, 4, 5, 5, 4]; // 84
const R2_PIERRE =  [4, 5, 4, 5, 4, 5, 3, 4, 5, 5, 5, 3, 5, 4, 4, 6, 4, 5]; // 80
const R2_MARC =    [6, 5, 4, 6, 5, 5, 4, 6, 5, 5, 6, 4, 6, 5, 4, 6, 5, 5]; // 92

const R3_LAURENCE = [4, 4, 5, 3, 5, 3, 4, 4, 4]; // 36
const R3_MATHIEU =  [5, 3, 4, 4, 5, 4, 5, 3, 5]; // 38
const R3_NICOLAS =  [5, 4, 5, 4, 5, 4, 5, 4, 5]; // 41

const R4_MATHIEU =  [6, 7, 4, 6, 5, 5, 5, 5, 5, 6, 5, 4, 5, 5, 4, 4, 5, 4]; // 90
const R4_PIERRE =   [5, 6, 3, 5, 5, 4, 5, 4, 5, 5, 5, 4, 5, 5, 4, 4, 5, 5]; // 84

function buildScores(roundId: string, playerId: string, pars: number[], strokes: number[]): RoundScore[] {
  return strokes.map((s, idx) => ({
    id: `${roundId}-${playerId}-${idx + 1}`,
    round_id: roundId,
    player_id: playerId,
    hole_number: idx + 1,
    par: pars[idx],
    strokes: s,
  }));
}

export const DEMO_ROUNDS: Round[] = [
  {
    id: 'r-2026-09-14',
    group_id: DEMO_GROUP.id,
    course_id: 'c-st-raphael',
    played_on: '2026-09-14',
    holes_played: 18,
    stroke_winner_id: 'p-mathieu',
    hole_play_winner_id: 'p-pierre',
    remontada_player_id: 'p-mathieu',
    house_of_cards_player_id: 'p-pierre',
  },
  {
    id: 'r-2026-08-22',
    group_id: DEMO_GROUP.id,
    course_id: 'c-la-prairie',
    played_on: '2026-08-22',
    holes_played: 18,
    stroke_winner_id: 'p-pierre',
    hole_play_winner_id: 'p-pierre',
    remontada_player_id: null,
    house_of_cards_player_id: null,
  },
  {
    id: 'r-2025-10-04',
    group_id: DEMO_GROUP.id,
    course_id: 'c-parc-olympique',
    played_on: '2025-10-04',
    holes_played: 9,
    stroke_winner_id: 'p-laurence',
    hole_play_winner_id: 'p-laurence',
    remontada_player_id: null,
    house_of_cards_player_id: null,
  },
  {
    id: 'r-2025-07-19',
    group_id: DEMO_GROUP.id,
    course_id: 'c-st-raphael',
    played_on: '2025-07-19',
    holes_played: 18,
    stroke_winner_id: 'p-pierre',
    hole_play_winner_id: 'p-pierre',
    remontada_player_id: null,
    house_of_cards_player_id: null,
  },
];

export const DEMO_ROUND_SCORES: RoundScore[] = [
  ...buildScores('r-2026-09-14', 'p-mathieu', PARS_ST_RAPHAEL, R1_MATHIEU),
  ...buildScores('r-2026-09-14', 'p-pierre', PARS_ST_RAPHAEL, R1_PIERRE),
  ...buildScores('r-2026-09-14', 'p-laurence', PARS_ST_RAPHAEL, R1_LAURENCE),
  ...buildScores('r-2026-08-22', 'p-mathieu', PARS_LA_PRAIRIE, R2_MATHIEU),
  ...buildScores('r-2026-08-22', 'p-pierre', PARS_LA_PRAIRIE, R2_PIERRE),
  ...buildScores('r-2026-08-22', 'p-marc', PARS_LA_PRAIRIE, R2_MARC),
  ...buildScores('r-2025-10-04', 'p-laurence', PARS_MTL, R3_LAURENCE),
  ...buildScores('r-2025-10-04', 'p-mathieu', PARS_MTL, R3_MATHIEU),
  ...buildScores('r-2025-10-04', 'p-nicolas', PARS_MTL, R3_NICOLAS),
  ...buildScores('r-2025-07-19', 'p-mathieu', PARS_ST_RAPHAEL, R4_MATHIEU),
  ...buildScores('r-2025-07-19', 'p-pierre', PARS_ST_RAPHAEL, R4_PIERRE),
];

export const DEMO_ROUND_PLAYERS: RoundPlayer[] = [
  { round_id: 'r-2026-09-14', player_id: 'p-mathieu', holes_completed: 18, total_strokes: 83, par_total: 72, equiv_18: 83.0, score_differential: 11.3, is_whs_exact: true },
  { round_id: 'r-2026-09-14', player_id: 'p-pierre', holes_completed: 18, total_strokes: 85, par_total: 72, equiv_18: 85.0, score_differential: 13.1, is_whs_exact: true },
  { round_id: 'r-2026-09-14', player_id: 'p-laurence', holes_completed: 18, total_strokes: 89, par_total: 72, equiv_18: 89.0, score_differential: 16.7, is_whs_exact: true },

  { round_id: 'r-2026-08-22', player_id: 'p-pierre', holes_completed: 18, total_strokes: 80, par_total: 71, equiv_18: 80.0, score_differential: 10.1, is_whs_exact: true },
  { round_id: 'r-2026-08-22', player_id: 'p-mathieu', holes_completed: 18, total_strokes: 84, par_total: 71, equiv_18: 84.0, score_differential: 13.8, is_whs_exact: true },
  { round_id: 'r-2026-08-22', player_id: 'p-marc', holes_completed: 18, total_strokes: 92, par_total: 71, equiv_18: 92.0, score_differential: 21.3, is_whs_exact: true },

  { round_id: 'r-2025-10-04', player_id: 'p-laurence', holes_completed: 9, total_strokes: 36, par_total: 32, equiv_18: 72.0, score_differential: 8.0, is_whs_exact: false },
  { round_id: 'r-2025-10-04', player_id: 'p-mathieu', holes_completed: 9, total_strokes: 38, par_total: 32, equiv_18: 76.0, score_differential: 12.0, is_whs_exact: false },
  { round_id: 'r-2025-10-04', player_id: 'p-nicolas', holes_completed: 9, total_strokes: 41, par_total: 32, equiv_18: 82.0, score_differential: 18.0, is_whs_exact: false },

  { round_id: 'r-2025-07-19', player_id: 'p-pierre', holes_completed: 18, total_strokes: 84, par_total: 72, equiv_18: 84.0, score_differential: 12.2, is_whs_exact: true },
  { round_id: 'r-2025-07-19', player_id: 'p-mathieu', holes_completed: 18, total_strokes: 90, par_total: 72, equiv_18: 90.0, score_differential: 17.6, is_whs_exact: true },
];

export const DEMO_ROUND_BADGES: RoundBadge[] = [
  // Round 1 (Saint-Raphaël)
  { id: 'rb-1', round_id: 'r-2026-09-14', player_id: 'p-mathieu', badge_code: 'stroke_winner', polarity: 'bonus', meta_json: { total_strokes: 83 } },
  { id: 'rb-2', round_id: 'r-2026-09-14', player_id: 'p-laurence', badge_code: 'red_lantern', polarity: 'malus', meta_json: { total_strokes: 89 } },
  { id: 'rb-3', round_id: 'r-2026-09-14', player_id: 'p-pierre', badge_code: 'match_play_king', polarity: 'bonus' },
  { id: 'rb-4', round_id: 'r-2026-09-14', player_id: 'p-laurence', badge_code: 'duel_victim', polarity: 'malus' },
  { id: 'rb-5', round_id: 'r-2026-09-14', player_id: 'p-mathieu', badge_code: 'remontada', polarity: 'bonus', meta_json: { deficit_overcome: 11, at_hole: 11 } },
  { id: 'rb-6', round_id: 'r-2026-09-14', player_id: 'p-pierre', badge_code: 'house_of_cards', polarity: 'malus', meta_json: { lost_lead: 11, at_hole: 11 } },
  { id: 'rb-7', round_id: 'r-2026-09-14', player_id: 'p-pierre', badge_code: 'sniper', polarity: 'bonus', meta_json: { pars_or_better: 10 } },
  { id: 'rb-8', round_id: 'r-2026-09-14', player_id: 'p-pierre', badge_code: 'rollercoaster', polarity: 'malus', meta_json: { std_dev: 0.96 } },
  { id: 'rb-9', round_id: 'r-2026-09-14', player_id: 'p-laurence', badge_code: 'metronome', polarity: 'bonus', meta_json: { std_dev: 0.23 } },
  // Round 2 (La Prairie)
  { id: 'rb-10', round_id: 'r-2026-08-22', player_id: 'p-pierre', badge_code: 'stroke_winner', polarity: 'bonus', meta_json: { total_strokes: 80 } },
  { id: 'rb-11', round_id: 'r-2026-08-22', player_id: 'p-marc', badge_code: 'red_lantern', polarity: 'malus', meta_json: { total_strokes: 92 } },
  { id: 'rb-12', round_id: 'r-2026-08-22', player_id: 'p-pierre', badge_code: 'match_play_king', polarity: 'bonus' },
  { id: 'rb-13', round_id: 'r-2026-08-22', player_id: 'p-marc', badge_code: 'lumberjack', polarity: 'malus', meta_json: { big_scores: 4 } },
  { id: 'rb-14', round_id: 'r-2026-08-22', player_id: 'p-pierre', badge_code: 'sniper', polarity: 'bonus', meta_json: { pars_or_better: 9 } },
  // Round 3 (Montréal)
  { id: 'rb-15', round_id: 'r-2025-10-04', player_id: 'p-laurence', badge_code: 'stroke_winner', polarity: 'bonus', meta_json: { total_strokes: 36 } },
  { id: 'rb-16', round_id: 'r-2025-10-04', player_id: 'p-nicolas', badge_code: 'red_lantern', polarity: 'malus', meta_json: { total_strokes: 41 } },
  { id: 'rb-17', round_id: 'r-2025-10-04', player_id: 'p-laurence', badge_code: 'match_play_king', polarity: 'bonus' },
  { id: 'rb-18', round_id: 'r-2025-10-04', player_id: 'p-nicolas', badge_code: 'metronome', polarity: 'bonus', meta_json: { std_dev: 0.0 } },
  // Badges manuels de match (démo)
  { id: 'rb-m1', round_id: 'r-2026-09-14', player_id: 'p-mathieu', badge_code: 'longest_drive', polarity: 'bonus', source: 'manual' },
  { id: 'rb-m2', round_id: 'r-2026-09-14', player_id: 'p-pierre', badge_code: 'submarine', polarity: 'malus', source: 'manual' },
  { id: 'rb-m3', round_id: 'r-2026-09-14', player_id: 'p-laurence', badge_code: 'best_putter', polarity: 'bonus', source: 'manual' },
  { id: 'rb-m4', round_id: 'r-2026-08-22', player_id: 'p-marc', badge_code: 'woodcutter', polarity: 'malus', source: 'manual' },
  { id: 'rb-m5', round_id: 'r-2026-08-22', player_id: 'p-mathieu', badge_code: 'sandbox', polarity: 'malus', source: 'manual' },
  { id: 'rb-m6', round_id: 'r-2026-08-22', player_id: 'p-pierre', badge_code: 'best_iron_7', polarity: 'bonus', source: 'manual' },
];

export const DEMO_SEASON_TITLES: SeasonTitle[] = [
  {
    category_code: 'stroke',
    bonus_title: 'Champion Stroke Play',
    bonus_player_id: 'p-mathieu',
    bonus_metric: '1 victoire (81.0)',
    malus_title: 'Lanterne rouge',
    malus_player_id: 'p-marc',
    malus_metric: '1 dernière',
  },
  {
    category_code: 'match_play',
    bonus_title: 'Champion Trou par Trou',
    bonus_player_id: 'p-pierre',
    bonus_metric: '2 titres trous',
    malus_title: 'Cible favorite',
    malus_player_id: 'p-laurence',
    malus_metric: '1 revers',
  },
  {
    category_code: 'remontada',
    bonus_title: 'Roi de la Remontada',
    bonus_player_id: 'p-mathieu',
    bonus_metric: '1 remontada',
    malus_title: 'Architecte de Château de carte',
    malus_player_id: 'p-pierre',
    malus_metric: '1 château',
  },
  {
    category_code: 'drive_wood',
    bonus_title: 'Big Bertha de la saison',
    bonus_player_id: 'p-mathieu',
    bonus_metric: '1× Big Bertha',
    malus_title: 'Grand Bûcheron',
    malus_player_id: 'p-marc',
    malus_metric: '1× Bûcheron',
  },
  {
    category_code: 'iron_sand',
    bonus_title: 'Lucky 7 de la saison',
    bonus_player_id: 'p-pierre',
    bonus_metric: '1× Lucky 7',
    malus_title: 'Roi du Bac à sable',
    malus_player_id: 'p-mathieu',
    malus_metric: '1× Bac à sable',
  },
  {
    category_code: 'approach_water',
    bonus_title: 'Chirurgien de la saison',
    bonus_player_id: null,
    bonus_metric: null,
    malus_title: 'Amiral Sous-marin',
    malus_player_id: 'p-pierre',
    malus_metric: '1× Sous-marin',
  },
  {
    category_code: 'putter_wiper',
    bonus_title: 'Sniper des greens',
    bonus_player_id: 'p-laurence',
    bonus_metric: '1× Sniper',
    malus_title: "Essuie-glace d'or",
    malus_player_id: null,
    malus_metric: null,
  },
  {
    category_code: 'regularity',
    bonus_title: 'Métronome de la saison',
    bonus_player_id: 'p-laurence',
    bonus_metric: 'Écart ±0.4',
    malus_title: 'Grand Huit',
    malus_player_id: 'p-pierre',
    malus_metric: 'Écart ±0.9',
  },
];

export const DEMO_PLAYER_STATS: PlayerStat[] = [
  { group_id: DEMO_GROUP.id, player_id: 'p-mathieu', season_year: 0, rounds_played: 3, avg_equiv_18: 81.0, best_equiv_18: 76.0, stroke_wins: 1, hole_play_wins: 0, remontada_count: 1, house_of_cards_count: 0, handicap_index: 9.3, handicap_is_estimated: true },
  { group_id: DEMO_GROUP.id, player_id: 'p-pierre', season_year: 0, rounds_played: 2, avg_equiv_18: 82.5, best_equiv_18: 80.0, stroke_wins: 1, hole_play_wins: 2, remontada_count: 0, house_of_cards_count: 1, handicap_index: null, handicap_is_estimated: false },
  { group_id: DEMO_GROUP.id, player_id: 'p-laurence', season_year: 0, rounds_played: 2, avg_equiv_18: 80.5, best_equiv_18: 72.0, stroke_wins: 1, hole_play_wins: 1, remontada_count: 0, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: true },
  { group_id: DEMO_GROUP.id, player_id: 'p-marc', season_year: 0, rounds_played: 1, avg_equiv_18: 92.0, best_equiv_18: 92.0, stroke_wins: 0, hole_play_wins: 0, remontada_count: 0, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: false },
  { group_id: DEMO_GROUP.id, player_id: 'p-nicolas', season_year: 0, rounds_played: 1, avg_equiv_18: 82.0, best_equiv_18: 82.0, stroke_wins: 0, hole_play_wins: 0, remontada_count: 0, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: true },
  { group_id: DEMO_GROUP.id, player_id: 'p-pierre', season_year: 2026, rounds_played: 2, avg_equiv_18: 82.5, best_equiv_18: 80.0, stroke_wins: 1, hole_play_wins: 2, remontada_count: 0, house_of_cards_count: 1, handicap_index: null, handicap_is_estimated: false },
  { group_id: DEMO_GROUP.id, player_id: 'p-mathieu', season_year: 2026, rounds_played: 2, avg_equiv_18: 83.5, best_equiv_18: 83.0, stroke_wins: 1, hole_play_wins: 0, remontada_count: 1, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: false },
  { group_id: DEMO_GROUP.id, player_id: 'p-laurence', season_year: 2026, rounds_played: 1, avg_equiv_18: 89.0, best_equiv_18: 89.0, stroke_wins: 0, hole_play_wins: 0, remontada_count: 0, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: false },
  { group_id: DEMO_GROUP.id, player_id: 'p-marc', season_year: 2026, rounds_played: 1, avg_equiv_18: 92.0, best_equiv_18: 92.0, stroke_wins: 0, hole_play_wins: 0, remontada_count: 0, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: false },
  { group_id: DEMO_GROUP.id, player_id: 'p-laurence', season_year: 2025, rounds_played: 1, avg_equiv_18: 72.0, best_equiv_18: 72.0, stroke_wins: 1, hole_play_wins: 1, remontada_count: 0, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: true },
  { group_id: DEMO_GROUP.id, player_id: 'p-mathieu', season_year: 2025, rounds_played: 1, avg_equiv_18: 76.0, best_equiv_18: 76.0, stroke_wins: 0, hole_play_wins: 0, remontada_count: 0, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: true },
  { group_id: DEMO_GROUP.id, player_id: 'p-nicolas', season_year: 2025, rounds_played: 1, avg_equiv_18: 82.0, best_equiv_18: 82.0, stroke_wins: 0, hole_play_wins: 0, remontada_count: 0, house_of_cards_count: 0, handicap_index: null, handicap_is_estimated: true },
];

export const DEMO_DUELS: HeadToHeadDuel[] = [
  { player_a_id: 'p-mathieu', player_b_id: 'p-pierre', matches_played: 2, player_a_wins: 1, player_b_wins: 1, ties: 0, avg_stroke_diff: -1.0 },
  { player_a_id: 'p-laurence', player_b_id: 'p-mathieu', matches_played: 2, player_a_wins: 1, player_b_wins: 1, ties: 0, avg_stroke_diff: -2.0 },
  { player_a_id: 'p-laurence', player_b_id: 'p-pierre', matches_played: 1, player_a_wins: 0, player_b_wins: 1, ties: 0, avg_stroke_diff: -4.0 },
  { player_a_id: 'p-marc', player_b_id: 'p-mathieu', matches_played: 1, player_a_wins: 0, player_b_wins: 1, ties: 0, avg_stroke_diff: -8.0 },
  { player_a_id: 'p-marc', player_b_id: 'p-pierre', matches_played: 1, player_a_wins: 0, player_b_wins: 1, ties: 0, avg_stroke_diff: -12.0 },
  { player_a_id: 'p-mathieu', player_b_id: 'p-nicolas', matches_played: 1, player_a_wins: 1, player_b_wins: 0, ties: 0, avg_stroke_diff: 3.0 },
];

export const DEMO_COURSE_WISHLIST: CourseWishlistItem[] = [
  {
    group_id: DEMO_GROUP.id,
    course_id: 'c-le-maitre',
    proposed_by: 'p-mathieu',
    note: 'Parcours magnifique le long de la rivière du Diable, parfait pour une virée de groupe cet été !',
    estimated_price: 95,
    created_at: '2026-09-18T14:00:00Z',
  },
];

export const DEMO_COURSE_WISHLIST_VOTES: CourseWishlistVote[] = [
  { group_id: DEMO_GROUP.id, course_id: 'c-le-maitre', player_id: 'p-mathieu' },
  { group_id: DEMO_GROUP.id, course_id: 'c-le-maitre', player_id: 'p-pierre' },
];
