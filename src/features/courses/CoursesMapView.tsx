import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { Beer, Flag, Navigation, Star } from 'lucide-react';
import type { Course } from '../../lib/database.types';
import { formatDecimal, formatPriceCad } from '../../lib/format';
import {
  VERDICT_META,
  buildDirectionsUrl,
  formatDistanceKm,
  type GroupVerdict,
  type UserCoords,
} from '../../lib/geo';

export interface MapCourseItem {
  course: Course;
  avgOverall: number | null;
  avgBeer: number | null;
  avgPrice: number | null;
  verdict: GroupVerdict;
  roundsCount: number;
  bestEquiv18: number | null;
  distanceKm: number | null;
}

interface CoursesMapViewProps {
  items: MapCourseItem[];
  userCoords: UserCoords | null;
  onSelectCourse: (courseId: string) => void;
}

const DEFAULT_CENTER: [number, number] = [45.52, -73.56]; // Grand Montréal

function createPinIcon(color: string, label?: string): L.DivIcon {
  const html = `
    <div style="position:relative;display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 4px 10px rgba(20,32,27,0.32);color:#ffffff;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;">
      ${label ?? '⛳'}
    </div>
  `;
  return L.divIcon({
    html,
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

function createUserLocationIcon(): L.DivIcon {
  const html = `
    <div style="position:relative;width:18px;height:18px;">
      <span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(37,99,235,0.22);"></span>
      <span style="position:absolute;inset:0;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(37,99,235,0.45);"></span>
    </div>
  `;
  return L.divIcon({
    html,
    className: '',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function FitBoundsController({
  coords,
  userCoords,
}: {
  coords: Array<[number, number]>;
  userCoords: UserCoords | null;
}) {
  const map = useMap();

  useEffect(() => {
    const pts: Array<[number, number]> = [...coords];
    if (userCoords) pts.push([userCoords.latitude, userCoords.longitude]);
    if (pts.length === 0) {
      map.setView(DEFAULT_CENTER, 10);
      return;
    }
    if (pts.length === 1) {
      map.setView(pts[0], 13);
      return;
    }
    const bounds = L.latLngBounds(pts);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
  }, [map, coords, userCoords]);

  return null;
}

export function CoursesMapView({
  items,
  userCoords,
  onSelectCourse,
}: CoursesMapViewProps) {
  const geocodedItems = useMemo(
    () =>
      items.filter(
        (item) =>
          typeof item.course.latitude === 'number' &&
          typeof item.course.longitude === 'number'
      ),
    [items]
  );

  const boundsCoords = useMemo<Array<[number, number]>>(
    () =>
      geocodedItems.map((item) => [
        item.course.latitude as number,
        item.course.longitude as number,
      ]),
    [geocodedItems]
  );

  const userIcon = useMemo(() => createUserLocationIcon(), []);

  return (
    <div className="space-y-2.5">
      {/* Légende couleurs verdict À refaire */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {(['yes', 'maybe', 'no', 'unrated'] as const).map((verdict) => {
            const meta = VERDICT_META[verdict];
            return (
              <span key={verdict} className="inline-flex items-center gap-1.5 font-medium text-[var(--color-ink)]">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: meta.color }}
                />
                {meta.label}
              </span>
            );
          })}
        </div>
        <span className="score-mono text-[10px] font-semibold text-[var(--color-muted)]">
          {geocodedItems.length}/{items.length} GPS
        </span>
      </div>

      {/* Carte Leaflet OpenStreetMap */}
      <div className="relative h-[58dvh] min-h-[380px] w-full overflow-hidden rounded-3xl border border-[var(--color-hairline)] bg-[#e9ece7] shadow-xs">
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={10}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <FitBoundsController coords={boundsCoords} userCoords={userCoords} />

          {userCoords && (
            <Marker
              position={[userCoords.latitude, userCoords.longitude]}
              icon={userIcon}
            >
              <Popup>
                <div className="p-3 text-xs font-semibold text-[var(--color-ink)]">
                  Ta position actuelle
                </div>
              </Popup>
            </Marker>
          )}

          {geocodedItems.map((item) => {
            const meta = VERDICT_META[item.verdict];
            const scoreBadge =
              item.avgOverall !== null ? item.avgOverall.toFixed(1) : `${item.course.hole_count}`;
            const icon = createPinIcon(meta.color, scoreBadge);
            const lat = item.course.latitude as number;
            const lng = item.course.longitude as number;

            return (
              <Marker key={item.course.id} position={[lat, lng]} icon={icon}>
                <Popup>
                  <div className="p-3.5 text-[var(--color-ink)]">
                    <div className="pr-4">
                      <p className="text-[13px] font-bold leading-snug">{item.course.name}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                        {item.course.city || 'Parcours'} • {item.course.hole_count}T
                        {item.distanceKm !== null ? ` • ${formatDistanceKm(item.distanceKm)}` : ''}
                      </p>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`rounded-full px-2 py-0.5 font-bold ${meta.pillClass}`}>
                        {meta.label}
                      </span>
                      {item.avgPrice !== null && (
                        <span className="score-mono rounded-full bg-[var(--color-linen)] px-2 py-0.5 font-semibold">
                          ~{formatPriceCad(item.avgPrice)}
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--color-linen)] p-2 text-center">
                      <div>
                        <p className="text-[9px] font-bold uppercase text-[var(--color-muted)]">Note</p>
                        <p className="score-mono mt-0.5 inline-flex items-center gap-0.5 text-xs font-bold text-[var(--color-fairway)]">
                          <Star className="h-3 w-3 fill-current" />
                          {formatDecimal(item.avgOverall, 1)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold uppercase text-[var(--color-muted)]">Bière</p>
                        <p className="score-mono mt-0.5 inline-flex items-center gap-0.5 text-xs font-bold text-[var(--color-amber)]">
                          <Beer className="h-3 w-3" />
                          {formatDecimal(item.avgBeer, 1)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold uppercase text-[var(--color-muted)]">Éq.18</p>
                        <p className="score-mono mt-0.5 text-xs font-bold text-[var(--color-ink)]">
                          {formatDecimal(item.bestEquiv18, 1)}
                        </p>
                      </div>
                    </div>

                    <p className="mt-2 flex items-center gap-1 text-[11px] text-[var(--color-muted)]">
                      <Flag className="h-3 w-3" />
                      {item.roundsCount} {item.roundsCount > 1 ? 'parties jouées' : 'partie jouée'} par le groupe
                    </p>

                    <div className="mt-3 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectCourse(item.course.id)}
                        className="rounded-xl bg-[var(--color-fairway)] px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-[var(--color-fairway-dark)]"
                      >
                        Voir la fiche
                      </button>
                      <a
                        href={buildDirectionsUrl(lat, lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-2 text-[11px] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-linen)]"
                      >
                        <Navigation className="h-3 w-3 text-[var(--color-fairway)]" />
                        Itinéraire
                      </a>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}

/**
 * Mini-carte compacte intégrée dans la Fiche Parcours.
 */
export function CourseMiniMap({
  latitude,
  longitude,
  verdict,
}: {
  latitude: number;
  longitude: number;
  verdict: GroupVerdict;
}) {
  const icon = useMemo(
    () => createPinIcon(VERDICT_META[verdict].color, '⛳'),
    [verdict]
  );

  return (
    <div className="h-36 w-full overflow-hidden rounded-2xl border border-[var(--color-hairline)]">
      <MapContainer
        center={[latitude, longitude]}
        zoom={13}
        dragging={false}
        scrollWheelZoom={false}
        zoomControl={false}
        doubleClickZoom={false}
        attributionControl={false}
        className="h-full w-full"
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Marker position={[latitude, longitude]} icon={icon} />
      </MapContainer>
    </div>
  );
}
