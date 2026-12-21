import { describe, expect, it } from 'vitest';
import type { Round } from './database.types';
import {
  buildCalendarMonths,
  formatFullMonthFr,
  formatShortDayMonthFr,
  formatShortMonthFr,
} from './roundsCalendar';

function makeRound(id: string, playedOn: string, winnerId: string | null): Round {
  return {
    id,
    group_id: 'g-1',
    course_id: 'c-1',
    played_on: playedOn,
    holes_played: 18,
    stroke_winner_id: winnerId,
    hole_play_winner_id: null,
    remontada_player_id: null,
    house_of_cards_player_id: null,
  };
}

describe('roundsCalendar helpers', () => {
  it('regroupe les parties par mois antéchronologique avec décalage Lundi=0 et multi-parties le même jour', () => {
    const rounds: Round[] = [
      makeRound('r1', '2026-09-14', 'p-mathieu'),
      makeRound('r2', '2026-08-29', 'p-mathieu'),
      makeRound('r3', '2026-08-29', 'p-pierre'),
      makeRound('r4', '2026-08-08', 'p-mathieu'),
      makeRound('r5', '2024-02-29', 'p-laurence'),
    ];

    const months = buildCalendarMonths(rounds);
    expect(months.map((m) => m.key)).toEqual(['2026-09', '2026-08', '2024-02']);

    // Septembre 2026 : 1er sept. 2026 est un mardi → mondayOffset = 1, 30 jours
    expect(months[0].daysInMonth).toBe(30);
    expect(months[0].mondayOffset).toBe(1);
    expect(months[0].roundsByDay.get(14)?.map((r) => r.id)).toEqual(['r1']);
    expect(months[0].topWinnerId).toBe('p-mathieu');

    // Août 2026 : 2 parties le 29 août, Mathieu 2 victoires > Pierre 1
    expect(months[1].daysInMonth).toBe(31);
    expect(months[1].roundsByDay.get(29)?.map((r) => r.id)).toEqual(['r2', 'r3']);
    expect(months[1].topWinnerId).toBe('p-mathieu');
    expect(months[1].topWinnerCount).toBe(2);

    // Février 2024 (année bissextile) : 29 jours
    expect(months[2].daysInMonth).toBe(29);
  });

  it('ne désigne pas de Boss du mois en cas d’égalité en tête', () => {
    const rounds: Round[] = [
      makeRound('r1', '2026-07-10', 'p-mathieu'),
      makeRound('r2', '2026-07-20', 'p-pierre'),
    ];
    const [july] = buildCalendarMonths(rounds);
    expect(july.topWinnerId).toBeNull();
    expect(july.topWinnerCount).toBe(0);
  });

  it('formate les libellés courts et complets des mois et jours en français', () => {
    expect(formatShortMonthFr(2026, 8, false)).toBe('Sept.');
    expect(formatShortMonthFr(2025, 7, true)).toBe('Août 25');
    expect(formatFullMonthFr(2026, 8)).toBe('Septembre 2026');
    expect(formatShortDayMonthFr('2026-09-14')).toBe('14 sept.');
  });
});
