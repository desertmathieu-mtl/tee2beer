import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  ListChecks,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Course, ScannedHole } from '../../lib/database.types';
import type {
  AddCourseWishlistPayload,
  CreateCoursePayload,
} from '../../hooks/useTee2BeerData';
import { formatPriceCad, getSafeHttpUrl } from '../../lib/format';
import {
  buildDemoCourseLookup,
  geocodeCourseWithWorker,
  isScanWorkerConfigured,
  lookupCourseWithWorker,
  type CourseLookupResult,
} from '../../lib/scanApi';

interface CourseCreateFormProps {
  existingCourses: Course[];
  wishlistCourseIds: Set<string>;
  isDemo: boolean;
  accessToken?: string;
  onCancel: () => void;
  onCreateCourse: (payload: CreateCoursePayload) => Promise<Course>;
  onAddToWishlist: (payload: AddCourseWishlistPayload) => Promise<void>;
  onCreated: (courseId: string) => void;
}

function normalizeCourseName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function buildDefaultHoles(count: 9 | 18): ScannedHole[] {
  return Array.from({ length: count }, (_, idx) => ({
    hole_number: idx + 1,
    par: 4,
    distance_yards: null,
    stroke_index: null,
  }));
}

/**
 * Formulaire dédié inline (zéro modale) pour ajouter un parcours sans scanner de carte :
 * - Recherche automatique sur le web (infos officielles, Rating/Slope, GPS et carte trou par trou)
 *   avec panneau de confirmation explicite avant application + lien direct Google.
 * - Édition complète des infos du parcours et de la carte de score (trou, par, verges, HDCP).
 * - Proposition directe dans la liste « À faire » du groupe.
 */
export function CourseCreateForm({
  existingCourses,
  wishlistCourseIds,
  isDemo,
  accessToken,
  onCancel,
  onCreateCourse,
  onAddToWishlist,
  onCreated,
}: CourseCreateFormProps) {
  const [name, setName] = useState('');
  const [holeCount, setHoleCount] = useState<9 | 18>(18);
  const [parTotal, setParTotal] = useState('72');
  const [courseRating, setCourseRating] = useState('');
  const [slopeRating, setSlopeRating] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [note, setNote] = useState('');
  const [addToWishlist, setAddToWishlist] = useState(true);

  // Carte de score optionnelle (trous + par + verges + HDCP)
  const [holesDraft, setHolesDraft] = useState<ScannedHole[]>([]);
  const [scorecardOpen, setScorecardOpen] = useState(false);

  // Recherche web & confirmation
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupPreview, setLookupPreview] = useState<CourseLookupResult | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canRunLookup = isDemo || (isScanWorkerConfigured && Boolean(accessToken));

  const googleVerifyUrl = useMemo(() => {
    const q = [name.trim() || 'club de golf', city.trim(), 'golf scorecard par'].filter(Boolean).join(' ');
    return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }, [name, city]);

  const matchingExisting = useMemo(() => {
    const norm = normalizeCourseName(name);
    if (norm.length < 3) return null;
    return (
      existingCourses.find((c) => normalizeCourseName(c.name) === norm) ??
      existingCourses.find(
        (c) =>
          normalizeCourseName(c.name).includes(norm) ||
          norm.includes(normalizeCourseName(c.name))
      ) ??
      null
    );
  }, [existingCourses, name]);

  const frontHoles = useMemo(
    () => holesDraft.filter((h) => h.hole_number <= 9),
    [holesDraft]
  );
  const backHoles = useMemo(
    () => holesDraft.filter((h) => h.hole_number > 9),
    [holesDraft]
  );
  const outPar = useMemo(() => frontHoles.reduce((acc, h) => acc + h.par, 0), [frontHoles]);
  const inPar = useMemo(() => backHoles.reduce((acc, h) => acc + h.par, 0), [backHoles]);

  function handleSelectHoleCount(next: 9 | 18) {
    setHoleCount(next);
    if (holesDraft.length > 0) {
      const resized: ScannedHole[] = Array.from({ length: next }, (_, idx) => {
        const existing = holesDraft.find((h) => h.hole_number === idx + 1);
        return (
          existing ?? {
            hole_number: idx + 1,
            par: 4,
            distance_yards: null,
            stroke_index: null,
          }
        );
      });
      setHolesDraft(resized);
      setParTotal(String(resized.reduce((acc, h) => acc + h.par, 0)));
      return;
    }

    setParTotal((curr) => {
      const n = Number(curr);
      if (next === 9 && (Number.isNaN(n) || n > 45)) return '36';
      if (next === 18 && (Number.isNaN(n) || n < 54)) return '72';
      return curr;
    });
  }

  function handleUpdateHole(holeNumber: number, patch: Partial<ScannedHole>) {
    setHolesDraft((prev) => {
      const next = prev.map((h) => (h.hole_number === holeNumber ? { ...h, ...patch } : h));
      if (patch.par !== undefined) {
        setParTotal(String(next.reduce((acc, h) => acc + h.par, 0)));
      }
      return next;
    });
  }

  function handleInitManualScorecard() {
    const fresh = buildDefaultHoles(holeCount);
    setHolesDraft(fresh);
    setParTotal(String(fresh.reduce((acc, h) => acc + h.par, 0)));
    setScorecardOpen(true);
  }

  async function handleLookupCourse() {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setLookupError('Saisis au moins le début du nom du golf (ex. « Golf Les Légendes »).');
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    setAppliedNotice(null);
    try {
      const found = isDemo
        ? buildDemoCourseLookup(trimmed, city)
        : await lookupCourseWithWorker({
            query: trimmed,
            city: city.trim() || null,
            accessToken,
          });
      setLookupPreview(found);
    } catch (err) {
      setLookupPreview(null);
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Impossible de trouver ce parcours pour le moment. Tu peux vérifier sur Google ou remplir manuellement.'
      );
    } finally {
      setLookingUp(false);
    }
  }

  function handleApplyLookup(found: CourseLookupResult) {
    setName(found.name);
    setHoleCount(found.hole_count);
    setParTotal(String(found.par_total));
    setCourseRating(found.course_rating !== null ? String(found.course_rating) : '');
    setSlopeRating(found.slope_rating !== null ? String(found.slope_rating) : '');
    if (found.city) setCity(found.city);
    if (found.address) setAddress(found.address);
    if (found.website_url) setWebsiteUrl(found.website_url);
    if (found.estimated_price !== null && !estimatedPrice.trim()) {
      setEstimatedPrice(String(Math.round(found.estimated_price)));
    }
    if (found.latitude !== null && found.longitude !== null) {
      setLatitude(found.latitude);
      setLongitude(found.longitude);
      setGeoNotice(`Position GPS prête (${found.latitude.toFixed(4)}, ${found.longitude.toFixed(4)}).`);
    }
    if (found.holes.length > 0) {
      const normalizedHoles: ScannedHole[] = Array.from({ length: found.hole_count }, (_, idx) => {
        const match = found.holes.find((h) => h.hole_number === idx + 1);
        return (
          match ?? {
            hole_number: idx + 1,
            par: 4,
            distance_yards: null,
            stroke_index: null,
          }
        );
      });
      setHolesDraft(normalizedHoles);
      setParTotal(String(normalizedHoles.reduce((acc, h) => acc + h.par, 0)));
      setScorecardOpen(true);
    }
    setLookupPreview(null);
    setAppliedNotice(
      found.holes.length > 0
        ? `Infos et carte de score (${found.holes.length} trous) appliquées — vérifie et ajuste si besoin !`
        : 'Infos du parcours appliquées — vérifie et ajuste si besoin !'
    );
  }

  async function handleGeocode() {
    if (!name.trim()) {
      setGeoNotice('Indique au moins le nom du parcours avant de le localiser.');
      return;
    }
    setGeocoding(true);
    setGeoNotice(null);
    try {
      const res = await geocodeCourseWithWorker({
        name: name.trim(),
        city: city.trim() || null,
        address: address.trim() || null,
        accessToken,
      });
      setLatitude(res.latitude);
      setLongitude(res.longitude);
      if (!city.trim() && res.city) setCity(res.city);
      if (!address.trim() && res.address) setAddress(res.address);
      setGeoNotice(`Position trouvée (${res.latitude.toFixed(4)}, ${res.longitude.toFixed(4)}).`);
    } catch (err) {
      setGeoNotice(
        err instanceof Error
          ? err.message
          : 'Position introuvable automatiquement — tu pourras la compléter sur la fiche.'
      );
    } finally {
      setGeocoding(false);
    }
  }

  async function handleAttachExisting(course: Course) {
    setSubmitting(true);
    setError(null);
    try {
      const parsedPrice = estimatedPrice.trim()
        ? Number(estimatedPrice.replace(',', '.'))
        : null;
      await onAddToWishlist({
        courseId: course.id,
        note: note.trim() || null,
        estimatedPrice:
          parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice >= 0
            ? parsedPrice
            : null,
      });
      onCreated(course.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible d'ajouter ce parcours à la liste « À faire »."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Indique le nom du parcours de golf.');
      return;
    }

    const parsedPar = Number(parTotal);
    if (!Number.isInteger(parsedPar) || parsedPar < 27 || parsedPar > 80) {
      setError('Le par total doit être compris entre 27 et 80.');
      return;
    }

    const parsedRating = courseRating.trim()
      ? Number(courseRating.replace(',', '.'))
      : null;
    if (parsedRating !== null && (!Number.isFinite(parsedRating) || parsedRating < 25 || parsedRating > 85)) {
      setError('Le Course Rating doit être compris entre 25,0 et 85,0.');
      return;
    }

    const parsedSlope = slopeRating.trim() ? Number(slopeRating) : null;
    if (
      parsedSlope !== null &&
      (!Number.isInteger(parsedSlope) || parsedSlope < 55 || parsedSlope > 155)
    ) {
      setError('Le Slope Rating doit être un entier compris entre 55 et 155.');
      return;
    }

    let safeUrl: string | null = null;
    if (websiteUrl.trim()) {
      const candidate = /^https?:\/\//i.test(websiteUrl.trim())
        ? websiteUrl.trim()
        : `https://${websiteUrl.trim()}`;
      safeUrl = getSafeHttpUrl(candidate);
      if (!safeUrl) {
        setError('Adresse de site web invalide (ex. https://golfexemple.com).');
        return;
      }
    }

    const parsedPrice = estimatedPrice.trim()
      ? Number(estimatedPrice.replace(',', '.'))
      : null;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setError('Le tarif estimé doit être un nombre positif.');
      return;
    }

    // Si un parcours porte exactement le même nom, on le réutilise au lieu d'échouer
    const exactExisting = existingCourses.find(
      (c) => normalizeCourseName(c.name) === normalizeCourseName(trimmedName)
    );
    if (exactExisting) {
      if (addToWishlist) {
        await handleAttachExisting(exactExisting);
      } else {
        onCreated(exactExisting.id);
      }
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      let resolvedLat = latitude;
      let resolvedLng = longitude;
      let resolvedCity = city.trim() || null;
      let resolvedAddress = address.trim() || null;

      // Tentative discrète de géocodage auto pour placer le pin directement sur la carte (session connectée)
      if (resolvedLat === null && resolvedLng === null && isScanWorkerConfigured && accessToken) {
        try {
          const geo = await geocodeCourseWithWorker({
            name: trimmedName,
            city: resolvedCity,
            address: resolvedAddress,
            accessToken,
          });
          resolvedLat = geo.latitude;
          resolvedLng = geo.longitude;
          if (!resolvedCity && geo.city) resolvedCity = geo.city;
          if (!resolvedAddress && geo.address) resolvedAddress = geo.address;
        } catch {
          // Non bloquant : le parcours est créé même sans coordonnées GPS immédiates
        }
      }

      const validHoles =
        holesDraft.length > 0
          ? holesDraft.slice(0, holeCount).map((h, idx) => ({
              hole_number: idx + 1,
              par: Math.min(6, Math.max(3, Math.round(h.par))),
              distance_yards:
                h.distance_yards !== null && h.distance_yards >= 50 && h.distance_yards <= 750
                  ? Math.round(h.distance_yards)
                  : null,
              stroke_index:
                h.stroke_index !== null && h.stroke_index >= 1 && h.stroke_index <= 18
                  ? Math.round(h.stroke_index)
                  : null,
            }))
          : [];

      const created = await onCreateCourse({
        name: trimmedName,
        hole_count: holeCount,
        par_total:
          validHoles.length === holeCount
            ? validHoles.reduce((acc, h) => acc + h.par, 0)
            : parsedPar,
        course_rating: parsedRating !== null ? Number(parsedRating.toFixed(1)) : null,
        slope_rating: parsedSlope,
        city: resolvedCity,
        address: resolvedAddress,
        latitude: resolvedLat,
        longitude: resolvedLng,
        website_url: safeUrl,
        holes: validHoles,
      });

      if (addToWishlist) {
        await onAddToWishlist({
          courseId: created.id,
          note: note.trim() || null,
          estimatedPrice: parsedPrice,
        });
      }

      onCreated(created.id);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.toLowerCase().includes('duplicate') || raw.includes('23505')) {
        setError('Un parcours portant ce nom existe déjà dans le catalogue.');
      } else {
        setError(raw || "Impossible d'ajouter ce parcours pour le moment.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function renderHoleRows(list: ScannedHole[], title: string, subtotalPar: number) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
          <span>{title}</span>
          <span className="score-mono rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">
            Par {subtotalPar}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          {list.map((h) => (
            <div
              key={h.hole_number}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-2"
            >
              <span className="score-mono flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-900">
                {h.hole_number}
              </span>

              {/* Sélecteur rapide Par 3 / 4 / 5 */}
              <div className="flex items-center gap-1" role="group" aria-label={`Par trou ${h.hole_number}`}>
                {([3, 4, 5] as const).map((parVal) => (
                  <button
                    key={parVal}
                    type="button"
                    onClick={() => handleUpdateHole(h.hole_number, { par: parVal })}
                    className={`score-mono h-7 w-7 rounded-lg text-xs font-extrabold transition ${
                      h.par === parVal
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-[var(--color-linen)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {parVal}
                  </button>
                ))}
              </div>

              {/* Verges optionnelles */}
              <input
                type="number"
                min={50}
                max={750}
                aria-label={`Distance en verges trou ${h.hole_number}`}
                value={h.distance_yards ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  handleUpdateHole(h.hole_number, {
                    distance_yards: val === '' ? null : Number(val),
                  });
                }}
                placeholder="vg"
                className="score-mono w-14 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-1.5 py-1 text-right text-[11px] font-bold text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-400 focus:bg-white focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <button
        type="button"
        onClick={onCancel}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300"
      >
        <ArrowLeft className="h-4 w-4 text-emerald-600" />
        Retour aux parcours
      </button>

      <div className="fun-card overflow-hidden rounded-3xl">
        <header className="hero-fairway relative overflow-hidden px-5 py-5 text-white sm:px-6">
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-violet-400/25 blur-2xl" />
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              Proposer un golf au groupe
            </span>
            <h1 className="font-display mt-2 text-xl font-extrabold leading-tight sm:text-2xl">
              Nouveau parcours (sans carte de score)
            </h1>
            <p className="mt-1 text-xs font-medium text-emerald-50">
              Saisis le nom du golf et lance une recherche web pour pré-remplir automatiquement la fiche et les trous.
            </p>
          </div>
        </header>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-4 sm:p-6">
          {/* Nom du parcours + Recherche web + Lien Google */}
          <div className="space-y-2">
            <label
              htmlFor="new-course-name"
              className="block text-xs font-extrabold text-[var(--color-ink)]"
            >
              Nom du parcours *
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="new-course-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                  setLookupError(null);
                }}
                placeholder="Ex. Golf Les Légendes, Club de Golf Le Diable…"
                className="min-h-[44px] flex-1 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm font-semibold text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
              />

              {canRunLookup && (
                <button
                  id="lookup-course-btn"
                  type="button"
                  disabled={lookingUp || name.trim().length < 2}
                  onClick={() => void handleLookupCourse()}
                  className="hero-beer inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold text-slate-950 shadow-xs transition hover:brightness-105 disabled:opacity-50"
                >
                  {lookingUp ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Recherche…
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      Rechercher les infos
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-muted)]">
              <span>
                Trouve automatiquement adresse, GPS, Rating/Slope, site web et carte de score.
              </span>
              <a
                href={googleVerifyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-extrabold text-sky-700 underline decoration-sky-400/70 underline-offset-2 hover:text-sky-900"
              >
                Vérifier sur Google
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          {lookupError && (
            <p
              role="alert"
              className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900"
            >
              {lookupError}
            </p>
          )}

          {appliedNotice && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{appliedNotice}</span>
            </p>
          )}

          {/* Carte inline de confirmation des infos trouvées sur Internet (zéro modale) */}
          {lookupPreview && (
            <div
              data-testid="course-lookup-preview"
              className="space-y-3 rounded-2xl border-2 border-sky-300 bg-gradient-to-br from-sky-50/90 via-white to-emerald-50/60 p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-800">
                    <Sparkles className="h-3 w-3" />
                    Infos trouvées sur le web — à confirmer
                  </span>
                  <h2 className="mt-1.5 font-display text-base font-extrabold text-[var(--color-ink)]">
                    {lookupPreview.name}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-[var(--color-muted)]">
                    {[lookupPreview.address, lookupPreview.city].filter(Boolean).join(', ') ||
                      'Adresse à préciser'}
                  </p>
                </div>

                <div className="score-mono flex flex-wrap gap-1.5 text-[11px] font-extrabold">
                  <span className="rounded-xl bg-emerald-100 px-2.5 py-1 text-emerald-900">
                    {lookupPreview.hole_count}T • Par {lookupPreview.par_total}
                  </span>
                  {lookupPreview.course_rating !== null && (
                    <span className="rounded-xl bg-white px-2.5 py-1 text-[var(--color-ink)] ring-1 ring-slate-200">
                      Rating {lookupPreview.course_rating}
                    </span>
                  )}
                  {lookupPreview.slope_rating !== null && (
                    <span className="rounded-xl bg-white px-2.5 py-1 text-[var(--color-ink)] ring-1 ring-slate-200">
                      Slope {lookupPreview.slope_rating}
                    </span>
                  )}
                  {lookupPreview.estimated_price !== null && (
                    <span className="rounded-xl bg-amber-100 px-2.5 py-1 text-amber-900">
                      ~{formatPriceCad(lookupPreview.estimated_price)}
                    </span>
                  )}
                </div>
              </div>

              {lookupPreview.summary && (
                <p className="text-xs leading-relaxed text-[var(--color-ink)]">
                  {lookupPreview.summary}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    lookupPreview.holes.length > 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {lookupPreview.holes.length > 0
                    ? `Carte de score détectée (${lookupPreview.holes.length}/${lookupPreview.hole_count} trous)`
                    : 'Carte trou par trou non trouvée (modifiable ci-dessous)'}
                </span>

                {lookupPreview.latitude !== null && (
                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-sky-800">
                    GPS prêt pour la carte
                  </span>
                )}
              </div>

              {lookupPreview.sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  <span className="font-bold text-[var(--color-muted)]">Sources :</span>
                  {lookupPreview.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900"
                    >
                      <span className="max-w-[200px] truncate">{src.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-sky-200/80 pt-2.5">
                <button
                  type="button"
                  onClick={() => setLookupPreview(null)}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                >
                  Ignorer
                </button>
                <button
                  id="apply-lookup-btn"
                  type="button"
                  onClick={() => handleApplyLookup(lookupPreview)}
                  className="hero-fairway inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105"
                >
                  <Check className="h-4 w-4" />
                  Appliquer à la fiche
                </button>
              </div>
            </div>
          )}

          {/* Suggestion si un parcours similaire existe déjà */}
          {matchingExisting && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-violet-200 bg-violet-50/80 p-3 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-violet-900">
                  Parcours déjà présent : {matchingExisting.name}
                </p>
                <p className="mt-0.5 text-[11px] text-violet-700">
                  {wishlistCourseIds.has(matchingExisting.id)
                    ? 'Ce golf est déjà dans la liste « À faire » du groupe.'
                    : 'Tu peux directement le mettre dans la liste « À faire » sans créer de doublon.'}
                </p>
              </div>
              {wishlistCourseIds.has(matchingExisting.id) ? (
                <button
                  type="button"
                  onClick={() => onCreated(matchingExisting.id)}
                  className="min-h-[40px] shrink-0 rounded-xl bg-violet-600 px-3 text-xs font-extrabold text-white hover:bg-violet-700"
                >
                  Ouvrir sa fiche
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleAttachExisting(matchingExisting)}
                  className="min-h-[40px] shrink-0 rounded-xl bg-violet-600 px-3 text-xs font-extrabold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  Mettre en « À faire »
                </button>
              )}
            </div>
          )}

          {/* Trous + Par total + Rating + Slope */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-1">
              <span className="block text-xs font-extrabold text-[var(--color-ink)]">
                Format
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {([18, 9] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => handleSelectHoleCount(cnt)}
                    className={`min-h-[44px] rounded-2xl border text-xs font-extrabold transition ${
                      holeCount === cnt
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-400'
                        : 'border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:border-emerald-300'
                    }`}
                  >
                    {cnt}T
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="new-course-par"
                className="block text-xs font-extrabold text-[var(--color-ink)]"
              >
                Par total
              </label>
              <input
                id="new-course-par"
                type="number"
                min={27}
                max={80}
                value={parTotal}
                onChange={(e) => setParTotal(e.target.value)}
                className="score-mono mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2.5 text-sm font-bold text-[var(--color-ink)] focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-course-rating"
                className="block text-xs font-extrabold text-[var(--color-ink)]"
              >
                Rating (WHS)
              </label>
              <input
                id="new-course-rating"
                type="number"
                min={25}
                max={85}
                step="0.1"
                value={courseRating}
                onChange={(e) => setCourseRating(e.target.value)}
                placeholder="Ex. 70.1"
                className="score-mono mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2.5 text-sm font-bold text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-course-slope"
                className="block text-xs font-extrabold text-[var(--color-ink)]"
              >
                Slope (WHS)
              </label>
              <input
                id="new-course-slope"
                type="number"
                min={55}
                max={155}
                step="1"
                value={slopeRating}
                onChange={(e) => setSlopeRating(e.target.value)}
                placeholder="Ex. 124"
                className="score-mono mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2.5 text-sm font-bold text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Ville + Adresse */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-course-city"
                className="block text-xs font-extrabold text-[var(--color-ink)]"
              >
                Ville / région
              </label>
              <input
                id="new-course-city"
                type="text"
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex. Saint-Jean-sur-Richelieu, QC"
                className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-course-address"
                className="block text-xs font-extrabold text-[var(--color-ink)]"
              >
                Adresse (optionnelle)
              </label>
              <input
                id="new-course-address"
                type="text"
                maxLength={140}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ex. 600 Rue des Légendes"
                className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Localisation GPS optionnelle pour la carte */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/65 p-3">
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <MapPin
                className={`h-4 w-4 shrink-0 ${
                  latitude !== null ? 'text-emerald-600' : 'text-[var(--color-muted)]'
                }`}
              />
              <div className="min-w-0">
                <p className="font-bold text-[var(--color-ink)]">
                  {latitude !== null && longitude !== null
                    ? 'Position GPS prête pour la carte'
                    : 'Placement automatique sur la carte'}
                </p>
                <p className="text-[11px] text-[var(--color-muted)]">
                  {geoNotice ??
                    'Trouvée automatiquement par la recherche web ou à l’enregistrement.'}
                </p>
              </div>
            </div>

            {isScanWorkerConfigured && accessToken && (
              <button
                type="button"
                disabled={geocoding || !name.trim()}
                onClick={() => void handleGeocode()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-emerald-800 shadow-2xs ring-1 ring-emerald-200 transition hover:bg-emerald-50 disabled:opacity-50"
              >
                {geocoding ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : latitude !== null ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5" />
                )}
                {latitude !== null ? 'Repositionner' : 'Localiser'}
              </button>
            )}
          </div>

          {/* Site web + Tarif estimé */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-course-website"
                className="block text-xs font-extrabold text-[var(--color-ink)]"
              >
                Site web / réservation (optionnel)
              </label>
              <div className="relative mt-1.5">
                <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
                <input
                  id="new-course-website"
                  type="text"
                  maxLength={200}
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://golfleslegendes.com"
                  className="min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 py-2.5 pl-10 pr-3.5 text-sm font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="new-course-price"
                className="block text-xs font-extrabold text-[var(--color-ink)]"
              >
                Tarif estimé $ / pers (optionnel)
              </label>
              <input
                id="new-course-price"
                type="number"
                min={0}
                max={999}
                step="1"
                value={estimatedPrice}
                onChange={(e) => setEstimatedPrice(e.target.value)}
                placeholder="Ex. 78"
                className="score-mono mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm font-bold text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Carte de score trou par trou (dépliable inline, pré-remplie si trouvée sur le web) */}
          <div
            data-testid="course-scorecard-editor"
            className="space-y-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/55 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={scorecardOpen}
                onClick={() => {
                  if (!scorecardOpen && holesDraft.length === 0) {
                    handleInitManualScorecard();
                  } else {
                    setScorecardOpen((prev) => !prev);
                  }
                }}
                className="flex min-h-[40px] items-center gap-2 text-left"
              >
                <ListChecks className="h-4 w-4 text-emerald-600" />
                <div>
                  <p className="text-xs font-extrabold text-[var(--color-ink)]">
                    Carte de score — Trous &amp; Pars{' '}
                    <span className="score-mono ml-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-slate-200">
                      {holesDraft.length > 0 ? `${holesDraft.length} trous` : 'optionnel'}
                    </span>
                  </p>
                  <p className="text-[11px] text-[var(--color-muted)]">
                    {holesDraft.length > 0
                      ? `Par calculé : ${outPar + inPar} — clique sur 3, 4 ou 5 pour ajuster un trou`
                      : 'Renseigne les pars par trou maintenant ou laisse la recherche web les trouver'}
                  </p>
                </div>
                {scorecardOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                )}
              </button>

              {holesDraft.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHolesDraft([]);
                    setScorecardOpen(false);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-white px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Effacer
                </button>
              )}
            </div>

            {scorecardOpen && holesDraft.length > 0 && (
              <div className="space-y-4 border-t border-[var(--color-hairline)] pt-3">
                {renderHoleRows(frontHoles, 'Aller (Trous 1 à 9)', outPar)}
                {backHoles.length > 0 && renderHoleRows(backHoles, 'Retour (Trous 10 à 18)', inPar)}
              </div>
            )}
          </div>

          {/* Option Liste À faire + Note de proposition */}
          <div className="space-y-3 rounded-2xl border border-violet-200/90 bg-violet-50/55 p-3.5">
            <label className="flex min-h-[40px] cursor-pointer items-center gap-3">
              <input
                id="new-course-wishlist-toggle"
                type="checkbox"
                checked={addToWishlist}
                onChange={(e) => setAddToWishlist(e.target.checked)}
                className="h-5 w-5 rounded border-violet-300 text-violet-600 focus:ring-violet-500"
              />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-violet-950">
                  Ajouter à la liste « À faire » du groupe
                </p>
                <p className="text-[11px] text-violet-700">
                  Affiché en violet sur la carte et ouvert aux votes « Chaud ! » des membres.
                </p>
              </div>
            </label>

            {addToWishlist && (
              <div>
                <label
                  htmlFor="new-course-note"
                  className="block text-[11px] font-extrabold text-violet-900"
                >
                  Pourquoi on devrait y aller ? (optionnel)
                </label>
                <textarea
                  id="new-course-note"
                  rows={2}
                  maxLength={280}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ex. Parcours superbe en Montérégie, parfait pour notre sortie de juillet !"
                  className="mt-1 w-full resize-none rounded-2xl border border-violet-200 bg-white px-3.5 py-2.5 text-xs font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-violet-400 focus:outline-none"
                />
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-hairline)] pt-3">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-2xl border border-[var(--color-hairline)] bg-white px-4 text-xs font-bold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
            >
              Annuler
            </button>
            <button
              id="submit-new-course-btn"
              type="submit"
              disabled={submitting || !name.trim()}
              className="hero-fairway inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Enregistrement…
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-4 w-4" />
                  {addToWishlist ? 'Proposer dans « À faire »' : 'Ajouter le parcours'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
