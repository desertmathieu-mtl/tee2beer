export type GroupRole = 'owner' | 'member';
export type PlayAgain = 'yes' | 'maybe' | 'no';

export interface Player {
  id: string;
  auth_user_id: string | null;
  display_name: string;
  email: string | null;
  must_change_password: boolean;
  is_guest: boolean;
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
  city?: string | null;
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
  accessibility_rating: number | null;
  course_quality_rating: number | null;
  greens_quality_rating: number | null;
  difficulty_rating: number | null;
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
  played_on: string | null;
  holes_played: number;
  holes: ScannedHole[];
  players: ScannedPlayerRow[];
  confidence_notes?: string[];
}

export type ActiveTab = 'rounds' | 'scan' | 'courses' | 'stats' | 'profile';
