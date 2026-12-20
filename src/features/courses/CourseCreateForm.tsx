import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  CheckCircle2,
  Globe,
  Loader2,
  LocateFixed,
  MapPin,
  Sparkles,
} from 'lucide-react';
import type { Course } from '../../lib/database.types';
import type {
  AddCourseWishlistPayload,
  CreateCoursePayload,
} from '../../hooks/useTee2BeerData';
import { getSafeHttpUrl } from '../../lib/format';
import { geocodeCourseWithWorker, isScanWorkerConfigured } from '../../lib/scanApi';

interface CourseCreateFormProps {
  existingCourses: Course[];
  wishlistCourseIds: Set<string>;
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

/**
 * Formulaire dédié inline (zéro modale) pour ajouter un parcours sans scanner de carte
 * et le proposer dans la liste « À faire » du groupe.
 */
export function CourseCreateForm({
  existingCourses,
  wishlistCourseIds,
  accessToken,
  onCancel,
  onCreateCourse,
  onAddToWishlist,
  onCreated,
}: CourseCreateFormProps) {
  const [name, setName] = useState('');
  const [holeCount, setHoleCount] = useState<9 | 18>(18);
  const [parTotal, setParTotal] = useState('72');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [note, setNote] = useState('');
  const [addToWishlist, setAddToWishlist] = useState(true);

  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  function handleSelectHoleCount(next: 9 | 18) {
    setHoleCount(next);
    setParTotal((curr) => {
      const n = Number(curr);
      if (next === 9 && (Number.isNaN(n) || n > 45)) return '36';
      if (next === 18 && (Number.isNaN(n) || n < 54)) return '72';
      return curr;
    });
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

      const created = await onCreateCourse({
        name: trimmedName,
        hole_count: holeCount,
        par_total: parsedPar,
        city: resolvedCity,
        address: resolvedAddress,
        latitude: resolvedLat,
        longitude: resolvedLng,
        website_url: safeUrl,
        holes: [],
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
              Ajoute un terrain à découvrir pour bâtir la liste « À faire » et laisser tes amis voter.
            </p>
          </div>
        </header>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-4 sm:p-6">
          {/* Nom du parcours */}
          <div>
            <label
              htmlFor="new-course-name"
              className="block text-xs font-extrabold text-[var(--color-ink)]"
            >
              Nom du parcours *
            </label>
            <input
              id="new-course-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="Ex. Club de Golf Le Diable, Golf Owl's Head…"
              className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm font-semibold text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>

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

          {/* Trous + Par total */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-extrabold text-[var(--color-ink)]">
                Format du parcours
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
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
                    {cnt} trous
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
                className="score-mono mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm font-bold text-[var(--color-ink)] focus:border-emerald-500 focus:bg-white focus:outline-none"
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
                placeholder="Ex. Mont-Tremblant, QC"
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
                placeholder="Ex. 1000 Rue des Saisons"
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
                    'Tu peux tester la localisation maintenant ou laisser l’appli la trouver à l’enregistrement.'}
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
                  placeholder="https://golfexemple.com"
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
                placeholder="Ex. 75"
                className="score-mono mt-1.5 min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm font-bold text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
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
                  placeholder="Ex. Parcours superbe en montagne, parfait pour notre sortie de juillet !"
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
