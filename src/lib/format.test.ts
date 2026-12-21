import { describe, expect, it } from 'vitest';
import {
  BADGE_META,
  MANUAL_MATCH_BADGES,
  classifyHoleScore,
  computeReviewOverall,
  formatAuthErrorFr,
  formatMetricDisplay,
  formatRelativePar,
  getSafeHttpUrl,
  matchScannedCourse,
  resolveSeasonTitleDisplay,
} from './format';

describe('format helpers', () => {
  it('formats relative par scores', () => {
    expect(formatRelativePar(72, 72)).toBe('E');
    expect(formatRelativePar(83, 72)).toBe('+11');
    expect(formatRelativePar(70, 72)).toBe('-2');
  });

  it('classifies hole scores into golf notations', () => {
    expect(classifyHoleScore(3, 5)).toBe('eagle');
    expect(classifyHoleScore(3, 4)).toBe('birdie');
    expect(classifyHoleScore(4, 4)).toBe('par');
    expect(classifyHoleScore(5, 4)).toBe('bogey');
    expect(classifyHoleScore(6, 4)).toBe('double');
    expect(classifyHoleScore(8, 4)).toBe('double');
  });

  it('computes average overall review rating across non-null criteria', () => {
    const overall = computeReviewOverall({
      id: '1',
      group_id: 'g',
      course_id: 'c',
      player_id: 'p',
      price_per_person: 80,
      accessibility: 4,
      course_quality: 5,
      greens_quality: 4,
      difficulty: 3,
      practice_rating: null,
      location_rating: 4,
      value_rating: 4,
      beer_rating: 5,
      play_again: 'yes',
      comment: null,
    });
    expect(overall).toBeCloseTo(29 / 7, 4);
  });

  it('defines 6+6 automatic mirror badges and 4+4 manual match badges', () => {
    const entries = Object.values(BADGE_META);
    const auto = entries.filter((b) => b.source === 'auto');
    const manual = entries.filter((b) => b.source === 'manual');
    expect(auto.filter((b) => b.polarity === 'bonus')).toHaveLength(6);
    expect(auto.filter((b) => b.polarity === 'malus')).toHaveLength(6);
    expect(manual.filter((b) => b.polarity === 'bonus')).toHaveLength(4);
    expect(manual.filter((b) => b.polarity === 'malus')).toHaveLength(4);
    expect(MANUAL_MATCH_BADGES).toHaveLength(8);
    expect(MANUAL_MATCH_BADGES.filter((b) => b.category === 'chaos')).toHaveLength(4);
    expect(MANUAL_MATCH_BADGES.filter((b) => b.category === 'highlight')).toHaveLength(4);
  });

  it('matches known courses accurately without false positives on generic words', () => {
    const catalog = [
      { id: 'c1', name: 'Golf Tao' },
      { id: 'c2', name: 'Club de Golf Saint-Raphaël (Bleu)' },
      { id: 'c3', name: 'Golf La Prairie' },
    ];
    expect(matchScannedCourse('Golf Tao', catalog)).toBe('c1');
    expect(matchScannedCourse('Saint-Raphael', catalog)).toBe('c2');
    expect(matchScannedCourse('Club de Golf La Prairie', catalog)).toBe('c3');
    // Un nouveau parcours commençant par "Golf" ou "Club" ne doit PAS matcher un parcours existant
    expect(matchScannedCourse('Golf Mont-Tremblant', catalog)).toBeNull();
    expect(matchScannedCourse('Club de Golf Boucherville', catalog)).toBeNull();
    expect(matchScannedCourse(null, catalog)).toBeNull();
  });

  it('validates safe HTTP(S) URLs and rejects javascript/data schemes', () => {
    expect(getSafeHttpUrl('https://golfstraphael.com')).toBe('https://golfstraphael.com/');
    expect(getSafeHttpUrl('http://example.org/tee-time')).toBe('http://example.org/tee-time');
    expect(getSafeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeHttpUrl('data:text/html,hi')).toBeNull();
    expect(getSafeHttpUrl('not a url')).toBeNull();
  });

  it('formats technical sigma metrics, resolves dynamic French plurals (>1), and replaces château with Fébrile', () => {
    expect(formatMetricDisplay('σ 0.41')).toBe('Écart ±0.4');
    expect(formatMetricDisplay('1 victoire(s)')).toBe('1 victoire');
    expect(formatMetricDisplay('3 victoire(s)')).toBe('3 victoires');
    expect(formatMetricDisplay('1 dernière(s)')).toBe('1 dernière');
    expect(formatMetricDisplay('2 dernière(s)')).toBe('2 dernières');
    expect(formatMetricDisplay('1 titre(s) trous')).toBe('1 titre trous');
    expect(formatMetricDisplay('13 titre(s) trous')).toBe('13 titres trous');
    expect(formatMetricDisplay('1 remontada(s)')).toBe('1 remontada');
    expect(formatMetricDisplay('2 remontada(s)')).toBe('2 remontadas');
    expect(formatMetricDisplay('1 château(x)')).toBe('1× Fébrile');
    expect(formatMetricDisplay('2 château(x)')).toBe('2× Fébrile');
    expect(formatMetricDisplay('1 château')).toBe('1× Fébrile');
    expect(formatMetricDisplay('1 parties • 0 avis bière')).toBe('1 partie • 0 avis bière');
    expect(formatMetricDisplay('4 parties • 2 avis bière')).toBe('4 parties • 2 avis bière');
    expect(formatMetricDisplay('1 pars & mieux')).toBe('1 par & mieux');
    expect(formatMetricDisplay('1 doubles+')).toBe('1 double+');
    expect(formatAuthErrorFr('Invalid login credentials', 'Erreur')).toBe(
      'Courriel ou mot de passe incorrect.'
    );
    expect(formatAuthErrorFr('User already registered', 'Erreur')).toContain('existe déjà');
  });

  it('applique les intitulés renommés sur BADGE_META et les titres de saison', () => {
    expect(BADGE_META.sniper.label).toBe('Machine à par');
    expect(BADGE_META.house_of_cards.label).toBe('Fébrile');
    expect(BADGE_META.lumberjack.label).toBe('Trou noir');
    expect(BADGE_META.rollercoaster.label).toBe('Yo-Yo');
    expect(BADGE_META.red_lantern.label).toBe('Cuillère en bois');
    expect(BADGE_META.duel_victim.label).toBe('Jour sans');

    expect(resolveSeasonTitleDisplay('stroke', 'malus', 'Lanterne rouge')).toBe('Cuillère en bois');
    expect(resolveSeasonTitleDisplay('match_play', 'malus', 'Victime')).toBe('Jour sans');
    expect(resolveSeasonTitleDisplay('remontada', 'malus', 'Château de carte')).toBe(
      'Fébrile de la saison'
    );
    expect(resolveSeasonTitleDisplay('precision', 'bonus', 'Sniper')).toBe('Machine à par');
    expect(resolveSeasonTitleDisplay('precision', 'malus', 'Bûcheron')).toBe('Trou noir');
    expect(resolveSeasonTitleDisplay('regularity', 'malus', 'Montagnes russes')).toBe(
      'Yo-Yo de la saison'
    );
    expect(resolveSeasonTitleDisplay('clubhouse', 'bonus', 'Pilier de club-house')).toBe(
      'Pilier de club-house'
    );
  });
});

