import { describe, expect, it } from 'vitest';
import type { BadgeCode } from './database.types';
import { BADGE_META } from './format';
import {
  APP_ICONS,
  BADGE_VISUALS,
  BirdieScoreIcon,
  BlowupBombIcon,
  BullseyeArrowIcon,
  BunkerRakeIcon,
  CannonDriveIcon,
  EagleScoreIcon,
  GolfBallTeeIcon,
  GolfFlagHoleIcon,
  HouseOfCardsIcon,
  IronSevenIcon,
  MenuCoursesIcon,
  MenuProfileIcon,
  MenuRoundsIcon,
  MenuScanIcon,
  MenuStatsIcon,
  MetronomeIcon,
  PeriscopeIcon,
  PhoenixComebackIcon,
  PutterHoleIcon,
  RollercoasterPeaksIcon,
  SEASON_TITLE_BADGE_MAP,
  TreeRicochetIcon,
  WhiteFlagIcon,
  WindshieldWiperIcon,
  WoodenSpoonIcon,
  ApproachPinIcon,
  getBadgeIcon,
  getBadgeVisual,
  getSeasonTitleBadgeCodes,
} from './iconRegistry';

describe('iconRegistry (source unique de vérité des icônes)', () => {
  it('définit un visuel complet et une icône distincte pour chacun des 20 badges', () => {
    const allCodes = Object.keys(BADGE_META) as BadgeCode[];
    expect(allCodes).toHaveLength(20);

    const uniqueIcons = new Set();
    for (const code of allCodes) {
      const visual = BADGE_VISUALS[code];
      expect(visual, `Visuel manquant pour ${code}`).toBeDefined();
      expect(visual.icon).toBeTruthy();
      expect(visual.discClass.length).toBeGreaterThan(10);
      expect(visual.pillClass.length).toBeGreaterThan(5);
      expect(visual.canvasColors).toHaveLength(2);
      expect(visual.canvasRing).toMatch(/^#[0-9a-f]{6}$/i);
      expect(visual.canvasIconColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(getBadgeIcon(code)).toBe(visual.icon);
      uniqueIcons.add(visual.icon);
    }

    // Les 20 badges possèdent désormais 20 icônes uniques (zéro doublon)
    expect(uniqueIcons.size).toBe(20);
  });

  it('garantit des icônes idempotentes entre APP_ICONS et les 20 BADGE_VISUALS choisis', () => {
    expect(APP_ICONS.matchPlay).toBe(GolfFlagHoleIcon);
    expect(APP_ICONS.eagle).toBe(EagleScoreIcon);
    expect(APP_ICONS.birdie).toBe(BirdieScoreIcon);
    expect(APP_ICONS.par).toBe(GolfBallTeeIcon);

    expect(BADGE_VISUALS.longest_drive.icon).toBe(CannonDriveIcon);
    expect(BADGE_VISUALS.best_iron_7.icon).toBe(IronSevenIcon);
    expect(BADGE_VISUALS.best_approach.icon).toBe(ApproachPinIcon);
    expect(BADGE_VISUALS.best_putter.icon).toBe(PutterHoleIcon);
    expect(BADGE_VISUALS.woodcutter.icon).toBe(TreeRicochetIcon);
    expect(BADGE_VISUALS.sandbox.icon).toBe(BunkerRakeIcon);
    expect(BADGE_VISUALS.submarine.icon).toBe(PeriscopeIcon);
    expect(BADGE_VISUALS.windshield_wiper.icon).toBe(WindshieldWiperIcon);
    expect(BADGE_VISUALS.stroke_winner.icon).toBe(APP_ICONS.strokePlay);
    expect(BADGE_VISUALS.match_play_king.icon).toBe(APP_ICONS.matchPlay);
    expect(BADGE_VISUALS.remontada.icon).toBe(PhoenixComebackIcon);
    expect(BADGE_VISUALS.sniper.icon).toBe(BullseyeArrowIcon);
    expect(BADGE_VISUALS.metronome.icon).toBe(MetronomeIcon);
    expect(BADGE_VISUALS.clubhouse_pillar.icon).toBe(APP_ICONS.beer);
    expect(BADGE_VISUALS.red_lantern.icon).toBe(WoodenSpoonIcon);
    expect(BADGE_VISUALS.duel_victim.icon).toBe(WhiteFlagIcon);
    expect(BADGE_VISUALS.house_of_cards.icon).toBe(HouseOfCardsIcon);
    expect(BADGE_VISUALS.lumberjack.icon).toBe(BlowupBombIcon);
    expect(BADGE_VISUALS.rollercoaster.icon).toBe(RollercoasterPeaksIcon);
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

  it('enregistre les 5 icônes illustrées couleur du menu principal (1A..5A)', () => {
    expect(APP_ICONS.menuRounds).toBe(MenuRoundsIcon);
    expect(APP_ICONS.menuCourses).toBe(MenuCoursesIcon);
    expect(APP_ICONS.menuScan).toBe(MenuScanIcon);
    expect(APP_ICONS.menuStats).toBe(MenuStatsIcon);
    expect(APP_ICONS.menuProfile).toBe(MenuProfileIcon);
  });
});
