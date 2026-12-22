import { describe, expect, it } from 'vitest';
import type { Round } from './database.types';
import {
  diffSyncVersions,
  findStaleScoreRoundIds,
  type CachedRoundScoresEntry,
  type GroupSyncVersions,
} from './localDataCache';

const BASE_VERSIONS: GroupSyncVersions = {
  user_groups_version: 'p1:2026-12-22:abc',
  members_version: '4:2026-12-22:def',
  courses_version: '12:2026-12-20:216:ghi',
  reviews_version: '8:2026-12-21|2:2026-12-20|5:2026-12-21',
  rounds_version: '30:2026-12-22|92:2026-12-22|16:2026-12-22',
};

describe('localDataCache sync diff & stale score detection', () => {
  it('détecte 0 changement quand toutes les empreintes concordent', () => {
    const diff = diffSyncVersions(BASE_VERSIONS, { ...BASE_VERSIONS });
    expect(diff).toEqual({
      anyChanged: false,
      userGroups: false,
      members: false,
      courses: false,
      reviews: false,
      rounds: false,
    });
  });

  it('isole uniquement le bloc modifié lorsqu’une seule partie ou un seul avis change', () => {
    const diff = diffSyncVersions(BASE_VERSIONS, {
      ...BASE_VERSIONS,
      rounds_version: '31:2026-12-23|96:2026-12-23|16:2026-12-23',
    });
    expect(diff).toEqual({
      anyChanged: true,
      userGroups: false,
      members: false,
      courses: false,
      reviews: false,
      rounds: true,
    });
  });

  it('marque tous les blocs à recharger si aucun snapshot local n’existe', () => {
    const diff = diffSyncVersions(null, BASE_VERSIONS);
    expect(diff.anyChanged).toBe(true);
    expect(diff.courses).toBe(true);
    expect(diff.rounds).toBe(true);
  });

  it('ne demande que les round_scores absents ou modifiés depuis le dernier cache', () => {
    const rounds: Round[] = [
      {
        id: 'r1',
        group_id: 'g1',
        course_id: 'c1',
        played_on: '2026-08-01',
        holes_played: 18,
        stroke_winner_id: null,
        hole_play_winner_id: null,
        remontada_player_id: null,
        house_of_cards_player_id: null,
        updated_at: '2026-08-01T18:00:00Z',
      },
      {
        id: 'r2',
        group_id: 'g1',
        course_id: 'c1',
        played_on: '2026-08-15',
        holes_played: 18,
        stroke_winner_id: null,
        hole_play_winner_id: null,
        remontada_player_id: null,
        house_of_cards_player_id: null,
        updated_at: '2026-08-16T10:00:00Z', // éditée après la mise en cache
      },
      {
        id: 'r3',
        group_id: 'g1',
        course_id: 'c2',
        played_on: '2026-09-01',
        holes_played: 9,
        stroke_winner_id: null,
        hole_play_winner_id: null,
        remontada_player_id: null,
        house_of_cards_player_id: null,
        updated_at: '2026-09-01T17:00:00Z', // absente du cache
      },
    ];

    const cached: Record<string, CachedRoundScoresEntry> = {
      r1: {
        key: 'u1:r1',
        userId: 'u1',
        groupId: 'g1',
        roundId: 'r1',
        updatedAt: '2026-08-01T18:00:00Z',
        scores: [],
        savedAt: 1000,
      },
      r2: {
        key: 'u1:r2',
        userId: 'u1',
        groupId: 'g1',
        roundId: 'r2',
        updatedAt: '2026-08-15T18:00:00Z',
        scores: [],
        savedAt: 1000,
      },
    };

    expect(findStaleScoreRoundIds(rounds, cached)).toEqual(['r2', 'r3']);
  });
});
