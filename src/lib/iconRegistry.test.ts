import { describe, expect, it } from 'vitest';
import type { BadgeCode } from './database.types';
import { BADGE_META } from './format';
import {
  APP_ICONS,
  BADGE_VISUALS,
  BirdieScoreIcon,
  EagleScoreIcon,
  GolfBallTeeIcon,
  GolfFlagHoleIcon,
  SEASON_TITLE_BADGE_MAP,
  getBadgeIcon,
  getBadgeVisual,
  getSeasonTitleBadgeCodes,
} from './iconRegistry';

describe('iconRegistry (source unique de vérité des icônes)', () => {
  it('définit un visuel complet (icône + disque + pastille) pour les 20 badges', () => {
    const allCodes = Object.keys(BADGE_META) as BadgeCode[];
    expect(allCodes).toHaveLength(20);

    for (const code of allCodes) {
      const visual = BADGE_VISUALS[code];
      expect(visual, `Visuel manquant pour ${code}`).toBeDefined();
      expect(visual.icon).toBeTruthy();
      expect(visual.discClass.length).toBeGreaterThan(10);
      expect(visual.pillClass.length).toBeGreaterThan(5);
      expect(getBadgeIcon(code)).toBe(visual.icon);
    }
  });

  it('garantit des icônes idempotentes entre APP_ICONS et BADGE_VISUALS', () => {
    expect(APP_ICONS.matchPlay).toBe(GolfFlagHoleIcon);
    expect(APP_ICONS.eagle).toBe(EagleScoreIcon);
    expect(APP_ICONS.birdie).toBe(BirdieScoreIcon);
    expect(APP_ICONS.par).toBe(GolfBallTeeIcon);
    expect(BADGE_VISUALS.match_play_king.icon).toBe(APP_ICONS.matchPlay);
    expect(BADGE_VISUALS.stroke_winner.icon).toBe(APP_ICONS.strokePlay);
    expect(BADGE_VISUALS.clubhouse_pillar.icon).toBe(APP_ICONS.beer);
    expect(BADGE_VISUALS.duel_victim.icon).toBe(APP_ICONS.malusFallback);
  });

  it('associe les 10 catégories de titres de saison à leurs badges miroirs Bonus/Malus', () => {
    const expectedCategories = [
      'stroke',
      'match_play',
      'remontada',
      'drive_wood',
      'iron_sand',
      'approach_water',
      'putter_wiper',
      'precision',
      'regularity',
      'clubhouse',
    ];

    expect(Object.keys(SEASON_TITLE_BADGE_MAP).sort()).toEqual(expectedCategories.sort());

    for (const category of expectedCategories) {
      const mapping = getSeasonTitleBadgeCodes(category);
      expect(mapping).not.toBeNull();
      expect(BADGE_META[mapping!.bonus].polarity).toBe('bonus');
      expect(BADGE_META[mapping!.malus].polarity).toBe('malus');
      expect(BADGE_VISUALS[mapping!.bonus]).toBeDefined();
      expect(BADGE_VISUALS[mapping!.malus]).toBeDefined();
    }

    expect(getSeasonTitleBadgeCodes('unknown_category')).toBeNull();
  });

  it('retourne les icônes de secours cohérentes si le code badge est absent', () => {
    expect(getBadgeVisual(undefined, 'bonus').icon).toBe(APP_ICONS.strokePlay);
    expect(getBadgeVisual(undefined, 'malus').icon).toBe(APP_ICONS.malusFallback);
  });
});
