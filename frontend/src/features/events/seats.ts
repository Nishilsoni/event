/** At or below this many seats, the event shows "Few seats left". */
export const FEW_SEATS = 10;

export type Availability = 'sold-out' | 'few' | 'available';

export function availability(seats: number): Availability {
  if (seats === 0) return 'sold-out';
  if (seats <= FEW_SEATS) return 'few';
  return 'available';
}
