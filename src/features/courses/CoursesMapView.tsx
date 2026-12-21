import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import type { Course } from '../../lib/database.types';
import { APP_ICONS } from '../../lib/iconRegistry';

const { beer: Beer, navRounds: Flag, navigation: Navigation, star: Star } = APP_ICONS;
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
  inWishlist?: boolean;
  wishlistVotesCount?: number;
  wishlistEstimatedPrice?: number | null;
  wishlistProposerName?: string | null;
}

interface CoursesMapViewProps {
  items: MapCourseItem[];
  userCoords: UserCoords | null;
  onSelectCourse: (courseId: string) => void;
}

const DEFAULT_CENTER: [number, number] = [45.52, -73.56]; // Grand Montréal
const pinIconCache = new Map<string, L.DivIcon>();

function createPinIcon(color: string, label?: string): L.DivIcon {
  const cacheKey = `${color}::${label ?? '⛳'}`;
  const cached = pinIconCache.get(cacheKey);
  if (cached) return cached;

  const html = `
    <div style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 6px 14px rgba(15,23,42,0.34);color:#ffffff;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:800;">
      ${label ?? '⛳'}
    </div>
  `;
  const icon = L.divIcon({
    html,
    className: '',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
  pinIconCache.set(cacheKey, icon);
  return icon;
}

function createUserLocationIcon(): L.DivIcon {
  const html = `
    <div style="position:relative;width:18px;height:18px;">
      <span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(37,99,235,0.24);"></span>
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
  boundsKey,
  userCoords,
}: {
  coords: Array<[number, number]>;
  boundsKey: string;
  userCoords: UserCoords | null;
}) {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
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
    }, 60);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, boundsKey, userCoords?.latitude, userCoords?.longitude]);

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

  const boundsKey = useMemo(
    () =>
      geocodedItems
        .map((item) => `${item.course.id}:${item.course.latitude}:${item.course.longitude}`)
        .sort()
        .join('|'),
    [geocodedItems]
  );

  const userIcon = useMemo(() => createUserLocationIcon(), []);

  return (
    <div className="space-y-2.5">
      {/* Légende couleurs verdict À refaire & À faire */}
      <div className="fun-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {(['todo', 'yes', 'maybe', 'no', 'unrated'] as const).map((verdict) => {
            const meta = VERDICT_META[verdict];
            return (
              <span
                key={verdict}
                className="inline-flex items-center gap-1.5 font-bold text-[var(--color-ink)]"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: meta.color }}
                />
                {meta.label}
              </span>
            );
          })}
        </div>
        <span className="score-mono rounded-full bg-[var(--color-linen)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-muted)]">
          {geocodedItems.length}/{items.length} GPS
        </span>
      </div>

      {/* Carte Leaflet OpenStreetMap — fluide Mobile + Split Desktop */}
      <div className="fun-card relative h-[56dvh] min-h-[380px] w-full overflow-hidden rounded-3xl bg-[#e6ece7] lg:h-[calc(100dvh-265px)] lg:min-h-[540px]">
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

          <FitBoundsController
            coords={boundsCoords}
            boundsKey={boundsKey}
            userCoords={userCoords}
          />

          {userCoords && (
            <Marker position={[userCoords.latitude, userCoords.longitude]} icon={userIcon}>
              <Popup>
                <div className="p-3 text-xs font-bold text-[var(--color-ink)]">
                  Ta position actuelle
                </div>
              </Popup>
            </Marker>
          )}

          {geocodedItems.map((item) => {
            const meta = VERDICT_META[item.verdict];
            const scoreBadge =
              item.avgOverall !== null
                ? item.avgOverall.toFixed(1)
                : item.verdict === 'todo'
                  ? '★'
                  : `${item.course.hole_count}`;
            const icon = createPinIcon(meta.color, scoreBadge);
            const lat = item.course.latitude as number;
            const lng = item.course.longitude as number;
            const displayPrice = item.avgPrice ?? item.wishlistEstimatedPrice ?? null;

            return (
              <Marker key={item.course.id} position={[lat, lng]} icon={icon}>
                <Popup>
                  <div className="p-3.5 text-[var(--color-ink)]">
                    <div className="pr-5">
                      <p className="font-display text-sm font-extrabold leading-snug">
                        {item.course.name}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[var(--color-muted)]">
                        {item.course.city || 'Parcours'} • {item.course.hole_count}T
                        {item.distanceKm !== null ? ` • ${formatDistanceKm(item.distanceKm)}` : ''}
                      </p>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`rounded-full px-2 py-0.5 font-extrabold ${meta.pillClass}`}>
                        {meta.label}
                      </span>
                      {item.inWishlist && item.verdict !== 'todo' && (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 font-extrabold text-violet-800">
                          À faire
                        </span>
                      )}
                      {displayPrice !== null && (
                        <span className="score-mono rounded-full bg-[var(--color-linen)] px-2 py-0.5 font-bold">
                          ~{formatPriceCad(displayPrice)}
                        </span>
                      )}
                    </div>

                    {item.inWishlist && item.roundsCount === 0 ? (
                      <div className="mt-2.5 rounded-2xl bg-violet-50 px-2.5 py-2 text-[11px] font-semibold text-violet-900">
                        {item.wishlistProposerName ? (
                          <p>Proposé par {item.wishlistProposerName}</p>
                        ) : (
                          <p>Dans la liste « À faire » du groupe</p>
                        )}
                        <p className="score-mono mt-0.5 font-extrabold text-violet-700">
                          🔥 {item.wishlistVotesCount ?? 0}{' '}
                          {(item.wishlistVotesCount ?? 0) > 1 ? 'chauds' : 'chaud'}
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--color-linen)] p-2 text-center">
                          <div>
                            <p className="text-[9px] font-extrabold uppercase text-[var(--color-muted)]">
                              Note
                            </p>
                            <p className="score-mono mt-0.5 inline-flex items-center gap-0.5 text-xs font-extrabold text-emerald-700">
                              <Star className="h-3 w-3 fill-current" />
                              {formatDecimal(item.avgOverall, 1)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[9px] font-extrabold uppercase text-[var(--color-muted)]">
                              Bière
                            </p>
                            <p className="score-mono mt-0.5 inline-flex items-center gap-0.5 text-xs font-extrabold text-amber-600">
                              <Beer className="h-3 w-3" />
                              {formatDecimal(item.avgBeer, 1)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[9px] font-extrabold uppercase text-[var(--color-muted)]">
                              Éq.18
                            </p>
                            <p className="score-mono mt-0.5 text-xs font-extrabold text-[var(--color-ink)]">
                              {formatDecimal(item.bestEquiv18, 1)}
                            </p>
                          </div>
                        </div>

                        <p className="mt-2 flex items-center gap-1 text-[11px] font-medium text-[var(--color-muted)]">
                          <Flag className="h-3 w-3 text-emerald-600" />
                          {item.roundsCount}{' '}
                          {item.roundsCount > 1 ? 'parties jouées' : 'partie jouée'} par le groupe
                        </p>
                      </>
                    )}

                    <div className="mt-3 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectCourse(item.course.id)}
                        className="hero-fairway min-h-[38px] rounded-xl px-2.5 py-2 text-[11px] font-extrabold text-white"
                      >
                        Voir la fiche
                      </button>
                      <a
                        href={buildDirectionsUrl(lat, lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-2 text-[11px] font-extrabold text-[var(--color-ink)] hover:bg-[var(--color-linen)]"
                      >
                        <Navigation className="h-3 w-3 text-emerald-600" />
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
  const icon = useMemo(() => createPinIcon(VERDICT_META[verdict].color, '⛳'), [verdict]);

  return (
    <div className="h-44 w-full overflow-hidden rounded-2xl border border-[var(--color-hairline)] sm:h-52">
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
