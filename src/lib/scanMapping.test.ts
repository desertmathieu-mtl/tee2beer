import { describe, expect, it } from 'vitest';
import type { Player, ScannedScorecard } from './database.types';
import {
  autoMatchScannedPlayers,
  buildScanSaveScores,
  computeScannedColumnSummary,
  findDuplicatePlayerIds,
  updatePlayerMappingWithSwap,
} from './scanMapping';

const PLAYERS: Player[] = [
  { id: 'p-laurence', auth_user_id: null, display_name: 'Laurence', email: null, must_change_password: false, is_guest: false },
  { id: 'p-marc', auth_user_id: null, display_name: 'Marc', email: null, must_change_password: false, is_guest: true },
  { id: 'p-mathieu', auth_user_id: null, display_name: 'Mathieu', email: null, must_change_password: false, is_guest: false },
  { id: 'p-pierre', auth_user_id: null, display_name: 'Pierre', email: null, must_change_password: false, is_guest: false },
];

describe('scanMapping', () => {
  it('évite les faux positifs sur préfixes ambigus (ex. Ma entre Marc et Mathieu)', () => {
    const map = autoMatchScannedPlayers(['Ma', 'Pierre'], PLAYERS);
    expect(map[0]).toBe('');
    expect(map[1]).toBe('p-pierre');

    const exact = autoMatchScannedPlayers(['Mathieu', 'Pierre'], PLAYERS);
    expect(exact[0]).toBe('p-mathieu');
    expect(exact[1]).toBe('p-pierre');
  });

  it('ne pré-associe jamais deux lignes au même joueur', () => {
    const map = autoMatchScannedPlayers(['Pierre', 'Pie'], PLAYERS);
    expect(map[0]).toBe('p-pierre');
    expect(map[1]).toBe('');
  });

  it('permute proprement deux joueurs quand on choisit un joueur déjà associé', () => {
    const swapped = updatePlayerMappingWithSwap(
      { 0: 'p-mathieu', 1: 'p-pierre' },
      0,
      'p-pierre'
    );
    expect(swapped).toEqual({ 0: 'p-pierre', 1: 'p-mathieu' });
    expect(findDuplicatePlayerIds(swapped)).toEqual([]);
  });

  it('rattache strictement chaque colonne pIdx au joueur mappé sans jamais inverser les scores', () => {
    const scanned: ScannedScorecard = {
      course_name: 'Golf Tao',
      played_on: '2026-08-22',
      holes_played: 3,
      holes: [
        { hole_number: 1, par: 3, distance_yards: null, stroke_index: null },
        { hole_number: 2, par: 4, distance_yards: null, stroke_index: null },
        { hole_number: 3, par: 4, distance_yards: null, stroke_index: null },
      ],
      players: [
        { raw_name: 'P', scores: { 1: 4, 2: 6, 3: 7 } },
        { raw_name: 'M', scores: { 1: 4, 2: 5, 3: 5 } },
      ],
    };

    const editableScores = {
      '0:1': 4, '0:2': 6, '0:3': 7, // total 17
      '1:1': 4, '1:2': 5, '1:3': 5, // total 14
    };
    const editablePars = { 1: 3, 2: 4, 3: 4 };
    const holeNumbers = [1, 2, 3];

    expect(computeScannedColumnSummary(0, holeNumbers, editableScores)).toEqual({
      totalStrokes: 17,
      holesCompleted: 3,
    });
    expect(computeScannedColumnSummary(1, holeNumbers, editableScores)).toEqual({
      totalStrokes: 14,
      holesCompleted: 3,
    });

    const payload = buildScanSaveScores({
      scanned,
      holeNumbers,
      playerMapping: { 0: 'p-pierre', 1: 'p-mathieu' },
      editablePars,
      editableScores,
    });

    const pierreTotal = payload
      .filter((s) => s.player_id === 'p-pierre')
      .reduce((acc, s) => acc + s.strokes, 0);
    const mathieuTotal = payload
      .filter((s) => s.player_id === 'p-mathieu')
      .reduce((acc, s) => acc + s.strokes, 0);

    expect(pierreTotal).toBe(17);
    expect(mathieuTotal).toBe(14);

    // Bloque si deux lignes pointent vers le même joueur
    expect(() =>
      buildScanSaveScores({
        scanned,
        holeNumbers,
        playerMapping: { 0: 'p-pierre', 1: 'p-pierre' },
        editablePars,
        editableScores,
      })
    ).toThrow(/deux lignes différentes/i);
  });
});
