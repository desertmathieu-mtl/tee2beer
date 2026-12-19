import type { CourseReview, PlayAgain } from './database.types';

export type GroupVerdict = PlayAgain | 'unrated';

export interface UserCoords {
  latitude: number;
  longitude: number;
}

/**
 * Calcule la distance à vol d'oiseau en kilomètres (formule de Haversine).
 */
export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceKm(km: number | null | undefined): string {
  if (km === null || km === undefined || Number.isNaN(km)) return '—';
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

/**
 * Détermine le verdict majoritaire du groupe (« À refaire ? ») pour colorer les marqueurs sur la carte :
 * - Vert ('yes') : majorité ou égalité favorable « Oui »
 * - Orange ('maybe') : indécis / partagé
 * - Rouge ('no') : majorité « Non »
 * - Gris ('unrated') : aucun avis
 */
export function computeGroupVerdict(reviews: CourseReview[]): GroupVerdict {
  if (reviews.length === 0) return 'unrated';
  let yes = 0;
  let maybe = 0;
  let no = 0;
  for (const r of reviews) {
    if (r.play_again === 'yes') yes += 1;
    else if (r.play_again === 'no') no += 1;
    else maybe += 1;
  }
  if (yes > no && yes >= maybe) return 'yes';
  if (no > yes && no >= maybe) return 'no';
  return 'maybe';
}

export const VERDICT_META: Record<
  GroupVerdict,
  { label: string; color: string; pillClass: string }
> = {
  yes: {
    label: 'À refaire',
    color: '#104431',
    pillClass: 'bg-[#e6f0eb] text-[#104431]',
  },
  maybe: {
    label: 'Peut-être',
    color: '#d48417',
    pillClass: 'bg-[#fdf3e1] text-[#9e5d06]',
  },
  no: {
    label: 'À éviter',
    color: '#c44536',
    pillClass: 'bg-[#fbece9] text-[#c44536]',
  },
  unrated: {
    label: 'Non évalué',
    color: '#6b7280',
    pillClass: 'bg-[#ecebe6] text-[#5a6a62]',
  },
};

export function buildDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
