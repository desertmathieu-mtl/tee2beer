import { describe, expect, it } from 'vitest';
import type { BadgeCode } from './database.types';
import { BADGE_META } from './format';
import {
  BADGE_EMBLEM_METAL,
  SHARED_EMBLEM_DEFS_MARKUP,
  getBadgeEmblemSvgMarkup,
} from './badgeEmblems';

describe('badgeEmblems (20 emblèmes illustrés façon logo Tee2Beer)', () => {
  it('définit un métal (green/amber/red) et génère un SVG autonome pour chacun des 20 badges', () => {
    const allCodes = Object.keys(BADGE_META) as BadgeCode[];
    expect(allCodes).toHaveLength(20);

    const renderedArtworks = new Set<string>();
    for (const code of allCodes) {
      expect(['green', 'amber', 'red']).toContain(BADGE_EMBLEM_METAL[code]);
      const markup = getBadgeEmblemSvgMarkup(code, 'bonus', 64, `test-${code}`);
      expect(markup).toContain('<svg');
      expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(markup).toContain('viewBox="0 0 64 64"');
      expect(markup).toContain(`id="test-${code}-clip"`);
      expect(markup).toContain(`id="test-${code}-rim"`);
      // Vérifie que l'illustration est unique entre les 20 badges
      renderedArtworks.add(markup.replaceAll(`test-${code}`, 'NORM'));
    }

    expect(renderedArtworks.size).toBe(20);
  });

  it('génère des emblèmes de secours valides si aucun code badge n’est fourni', () => {
    const bonusSvg = getBadgeEmblemSvgMarkup(undefined, 'bonus', 64, 'fb-bonus');
    const malusSvg = getBadgeEmblemSvgMarkup(undefined, 'malus', 64, 'fb-malus');
    expect(bonusSvg).toContain('#095c44');
    expect(malusSvg).toContain('#a82721');
    expect(bonusSvg).not.toBe(malusSvg);
  });

  it('expose les dégradés mutualisés pour les 3 métaux et tous les matériaux', () => {
    expect(SHARED_EMBLEM_DEFS_MARKUP).toContain('id="t2b-sh-bg-green"');
    expect(SHARED_EMBLEM_DEFS_MARKUP).toContain('id="t2b-sh-bg-amber"');
    expect(SHARED_EMBLEM_DEFS_MARKUP).toContain('id="t2b-sh-bg-red"');
    expect(SHARED_EMBLEM_DEFS_MARKUP).toContain('id="t2b-sh-rim"');
    expect(SHARED_EMBLEM_DEFS_MARKUP).toContain('id="t2b-sh-ball"');
    expect(SHARED_EMBLEM_DEFS_MARKUP).toContain('id="t2b-sh-vortex"');
  });
});
