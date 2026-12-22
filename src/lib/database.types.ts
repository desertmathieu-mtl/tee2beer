export type GroupRole = 'owner' | 'member';
export type PlayAgain = 'yes' | 'maybe' | 'no';
export type BadgePolarity = 'bonus' | 'malus';

export type ManualBadgeCode =
  | 'woodcutter'
  | 'sandbox'
  | 'submarine'
  | 'windshield_wiper'
  | 'longest_drive'
  | 'best_iron_7'
  | 'best_approach'
  | 'best_putter';

export type BadgeCode =
  | 'remontada'
  | 'house_of_cards'
  | 'sniper'
  | 'lumberjack'
  | 'metronome'
  | 'rollercoaster'
  | 'stroke_winner'
  | 'red_lantern'
  | 'match_play_king'
  | 'duel_victim'
  | 'clubhouse_pillar'
  | 'course_ghost'
  | ManualBadgeCode;

export interface ManualBadgeAssignment {
  badge_code: ManualBadgeCode;
  player_id: string;
}

export type ClubKey =
  | 'driver'
  | 'wood_3'
  | 'hybrid'
  | 'iron_6'
  | 'iron_7'
  | 'iron_8'
  | 'iron_9'
  | 'pw'
  | 'sw';

export type ClubDistances = Partial<Record<ClubKey, number>>;

export interface Player {
  id: string;
  auth_user_id: string | null;
  display_name: string;
  email: string | null;
  must_change_password: boolean;
  is_guest: boolean;
  club_distances?: ClubDistances | null;
  avatar_config?: { theme: string; symbol: string } | null;
  created_at?: string;
}

export interface Group {
  id: string;
  name: string;
  invite_code: string;
  created_by: string | null;
  created_at?: string;
}

export interface GroupMember {
  group_id: string;
  player_id: string;
  role: GroupRole;
  joined_at?: string;
  player?: Player;
}

export interface Course {
  id: string;
  name: string;
  hole_count: number;
  par_total: number;
  course_rating: number | null;
  slope_rating: number | null;
  latitude: number | null;
  longitude: number | null;
  address?: string | null;
  city?: string | null;
  website_url?: string | null;
}

export interface Hole {
  id: string;
  course_id: string;
  hole_number: number;
  par: number;
  stroke_index: number | null;
  distance_yards: number | null;
}

export interface CourseReview {
  id: string;
  group_id: string;
  course_id: string;
  player_id: string;
  price_per_person: number | null;
  accessibility: number | null;
  course_quality: number | null;
  greens_quality: number | null;
  difficulty: number | null;
  practice_rating: number | null;
  location_rating: number | null;
  value_rating: number | null;
  beer_rating: number | null;
  play_again: PlayAgain;
  comment: string | null;
  updated_at?: string;
}

export interface Round {
  id: string;
  group_id: string;
  course_id: string;
  played_on: string; // YYYY-MM-DD
  holes_played: number;
  stroke_winner_id: string | null;
  hole_play_winner_id: string | null;
  remontada_player_id: string | null;
  house_of_cards_player_id: string | null;
  created_at?: string;
  updated_at?: string | null;
}

export interface RoundScore {
  id?: string;
  round_id: string;
  player_id: string;
  hole_number: number;
  par: number;
  strokes: number;
}

export interface RoundPlayer {
  id?: string;
  round_id: string;
  player_id: string;
  holes_completed: number;
  total_strokes: number;
  par_total: number;
  equiv_18: number;
  score_differential: number;
  is_whs_exact: boolean;
}

export interface RoundBadge {
  id: string;
  round_id: string;
  player_id: string;
  badge_code: BadgeCode;
  polarity: BadgePolarity;
  source?: 'auto' | 'manual';
  meta_json?: Record<string, unknown>;
  created_at?: string;
}

export interface SeasonTitle {
  category_code: string;
  bonus_title: string;
  bonus_player_id: string | null;
  bonus_metric: string | null;
  malus_title: string;
  malus_player_id: string | null;
  malus_metric: string | null;
}

export interface PlayerStat {
  id?: string;
  group_id: string;
  player_id: string;
  season_year: number; // 0 = Toutes saisons
  rounds_played: number;
  avg_equiv_18: number | null;
  best_equiv_18: number | null;
  stroke_wins: number;
  hole_play_wins: number;
  remontada_count: number;
  house_of_cards_count: number;
  handicap_index: number | null;
  handicap_is_estimated: boolean;
}

export interface HeadToHeadDuel {
  player_a_id: string;
  player_b_id: string;
  matches_played: number;
  player_a_wins: number;
  player_b_wins: number;
  ties: number;
  avg_stroke_diff: number;
}

export interface ScannedHole {
  hole_number: number;
  par: number;
  distance_yards: number | null;
  stroke_index: number | null;
}

export interface ScannedPlayerRow {
  raw_name: string;
  scores: Record<number, number | null>;
}

export interface ScannedScorecard {
  course_name: string | null;
  course_address?: string | null;
  course_city?: string | null;
  course_website?: string | null;
  played_on: string | null;
  holes_played: number;
  holes: ScannedHole[];
  players: ScannedPlayerRow[];
  confidence_notes?: string[];
}

export const REACTION_EMOJIS = ['🔥', '😂', '🍺', '⛳', '👏', '💀'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export interface RoundComment {
  id: string;
  round_id: string;
  group_id: string;
  player_id: string;
  body: string;
  created_at: string;
}

export interface RoundCommentReaction {
  comment_id: string;
  player_id: string;
  emoji: ReactionEmoji;
  created_at?: string;
}

export interface RoundPhoto {
  id: string;
  round_id: string;
  group_id: string;
  player_id: string;
  storage_path: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  size_bytes: number;
  mime_type: 'image/webp' | 'image/jpeg';
  created_at: string;
  /** URL signée résolue côté client (non stockée en base) */
  signed_url?: string;
}

export interface CourseWishlistItem {
  group_id: string;
  course_id: string;
  proposed_by: string;
  note: string | null;
  estimated_price: number | null;
  created_at: string;
}

export interface CourseWishlistVote {
  group_id: string;
  course_id: string;
  player_id: string;
  created_at?: string;
}

export type ActiveTab = 'rounds' | 'scan' | 'courses' | 'stats' | 'profile';
export type ProfileSection = 'golfer' | 'groups' | 'account' | 'about';

