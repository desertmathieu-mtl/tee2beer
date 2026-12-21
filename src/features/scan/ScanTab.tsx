import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Link2,
  Loader2,
  LocateFixed,
  Plus,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { APP_ICONS } from '../../lib/iconRegistry';

const { navScan: Camera, navCourses: MapPin, bonusFallback: Sparkles } = APP_ICONS;
import type {
  Course,
  ManualBadgeAssignment,
  ManualBadgeCode,
  Player,
  ScannedScorecard,
} from '../../lib/database.types';
import type { CreateCoursePayload, SaveRoundPayload } from '../../hooks/useTee2BeerData';
import { matchScannedCourse } from '../../lib/format';
import {
  autoMatchScannedPlayers,
  buildScanSaveScores,
  computeScannedColumnSummary,
  updatePlayerMappingWithSwap,
} from '../../lib/scanMapping';
import { ManualBadgesPicker } from '../../components/ManualBadgesPicker';
import {
  compressScorecardImage,
  geocodeCourseWithWorker,
  isScanWorkerConfigured,
  scanScorecardWithWorker,
} from '../../lib/scanApi';

interface ScanTabProps {
  courses: Course[];
  players: Player[];
  accessToken?: string;
  isDemo: boolean;
  onSaveRound: (payload: SaveRoundPayload) => Promise<string>;
  onCreateCourse: (payload: CreateCoursePayload) => Promise<Course>;
  onSavedNavigateToRounds: () => void;
}

export function ScanTab({
  courses,
  players,
  accessToken,
  isDemo,
  onSaveRound,
  onCreateCourse,
  onSavedNavigateToRounds,
}: ScanTabProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [lastImagePayload, setLastImagePayload] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // État de validation humaine après scan IA
  const [scanned, setScanned] = useState<ScannedScorecard | null>(null);
  const [courseMode, setCourseMode] = useState<'existing' | 'new'>('existing');
  const [courseAutoMatched, setCourseAutoMatched] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseAddress, setNewCourseAddress] = useState('');
  const [newCourseCity, setNewCourseCity] = useState('');
  const [newCourseWebsite, setNewCourseWebsite] = useState('');
  const [newCourseLat, setNewCourseLat] = useState<number | null>(null);
  const [newCourseLng, setNewCourseLng] = useState<number | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [geocodeMsg, setGeocodeMsg] = useState<string | null>(null);

  const [playedOn, setPlayedOn] = useState(new Date().toISOString().slice(0, 10));
  const [playerMapping, setPlayerMapping] = useState<Record<number, string>>({});
  const [editablePars, setEditablePars] = useState<Record<number, number>>({});
  const [editableScores, setEditableScores] = useState<Record<string, number>>({});
  const [manualBadges, setManualBadges] = useState<Partial<Record<ManualBadgeCode, string>>>({});

  function hydrateValidationForm(card: ScannedScorecard) {
    setScanned(card);
    const matchedCourseId = matchScannedCourse(card.course_name, courses);
    if (matchedCourseId) {
      setCourseAutoMatched(true);
      setCourseMode('existing');
      setSelectedCourseId(matchedCourseId);
    } else {
      setCourseAutoMatched(false);
      setCourseMode('new');
      setSelectedCourseId(courses[0]?.id ?? '');
    }
    setNewCourseName(card.course_name ?? '');
    setNewCourseAddress(card.course_address ?? '');
    setNewCourseCity(card.course_city ?? '');
    setNewCourseWebsite(card.course_website ?? '');
    setNewCourseLat(null);
    setNewCourseLng(null);
    setGeocodeMsg(null);
    setManualBadges({});
    setPlayedOn(card.played_on ?? new Date().toISOString().slice(0, 10));

    const map = autoMatchScannedPlayers(
      card.players.map((row) => row.raw_name),
      players
    );
    setPlayerMapping(map);

    const pars: Record<number, number> = {};
    for (let h = 1; h <= 18; h++) {
      const hole = card.holes.find((item) => item.hole_number === h);
      pars[h] = hole?.par ?? 4;
    }
    setEditablePars(pars);

    const grid: Record<string, number> = {};
    card.players.forEach((row, pIdx) => {
      for (let h = 1; h <= 18; h++) {
        const val = row.scores[h];
        if (typeof val === 'number' && val >= 1 && val <= 20) {
          grid[`${pIdx}:${h}`] = val;
        }
      }
    });
    setEditableScores(grid);
  }

  async function handleGeocodeNewCourse() {
    if (!newCourseName.trim()) {
      setGeocodeMsg("Indique d'abord le nom du parcours.");
      return;
    }
    setGeocoding(true);
    setGeocodeMsg(null);
    try {
      const res = await geocodeCourseWithWorker({
        name: newCourseName.trim(),
        address: newCourseAddress.trim() || null,
        city: newCourseCity.trim() || null,
        accessToken,
      });
      setNewCourseLat(res.latitude);
      setNewCourseLng(res.longitude);
      if (!newCourseAddress.trim() && res.address) setNewCourseAddress(res.address);
      if (!newCourseCity.trim() && res.city) setNewCourseCity(res.city);
      setGeocodeMsg(`GPS trouvé (${res.latitude.toFixed(4)}, ${res.longitude.toFixed(4)})`);
    } catch (err) {
      setGeocodeMsg(
        err instanceof Error
          ? err.message
          : 'Localisation automatique impossible — le parcours restera enregistrable.'
      );
    } finally {
      setGeocoding(false);
    }
  }

  async function runScanWithPayload(payload: { base64: string; mimeType: string }) {
    setError(null);
    setSuccessMsg(null);
    setScanning(true);

    try {
      const card = await scanScorecardWithWorker({
        imageBase64: payload.base64,
        mimeType: payload.mimeType,
        knownPlayers: players.map((p) => p.display_name),
        knownCourses: courses.map((c) => c.name),
        accessToken,
      });

      hydrateValidationForm(card);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la lecture de la carte.');
    } finally {
      setScanning(false);
    }
  }

  async function handleImagePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setSuccessMsg(null);
    setScanning(true);

    try {
      const { base64, mimeType, previewUrl: url } = await compressScorecardImage(file);
      setPreviewUrl(url);
      const payload = { base64, mimeType };
      setLastImagePayload(payload);
      await runScanWithPayload(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la lecture de la carte.');
      setScanning(false);
    }
  }

  function runDemoScanSimulation() {
    setError(null);
    setSuccessMsg(null);
    setPreviewUrl(null);
    const simulated: ScannedScorecard = {
      course_name: courses[0]?.name ?? 'Club de Golf Saint-Raphaël (Bleu)',
      course_address: '1111 Montée de l’Église',
      course_city: "L'Île-Bizard, QC",
      course_website: 'https://www.golfstraphael.com',
      played_on: new Date().toISOString().slice(0, 10),
      holes_played: 9,
      holes: [
        { hole_number: 1, par: 4, distance_yards: 375, stroke_index: 5 },
        { hole_number: 2, par: 5, distance_yards: 508, stroke_index: 1 },
        { hole_number: 3, par: 3, distance_yards: 162, stroke_index: 15 },
        { hole_number: 4, par: 4, distance_yards: 392, stroke_index: 7 },
        { hole_number: 5, par: 4, distance_yards: 355, stroke_index: 11 },
        { hole_number: 6, par: 3, distance_yards: 148, stroke_index: 17 },
        { hole_number: 7, par: 5, distance_yards: 515, stroke_index: 3 },
        { hole_number: 8, par: 4, distance_yards: 381, stroke_index: 9 },
        { hole_number: 9, par: 4, distance_yards: 404, stroke_index: 13 },
      ],
      players: [
        {
          raw_name: 'Mathieu',
          scores: { 1: 4, 2: 5, 3: 3, 4: 5, 5: 4, 6: 3, 7: 6, 8: 4, 9: 5 },
        },
        {
          raw_name: 'Pierre',
          scores: { 1: 5, 2: 5, 3: 4, 4: 4, 5: 5, 6: 3, 7: 5, 8: 5, 9: 4 },
        },
        {
          raw_name: 'Laurence',
          scores: { 1: 5, 2: 6, 3: 3, 4: 5, 5: 4, 6: 4, 7: 6, 8: 4, 9: 5 },
        },
      ],
      confidence_notes: [
        'Aperçu démo : vérifie les scores détectés puis enregistre la partie pour mettre à jour les classements et badges.',
      ],
    };
    hydrateValidationForm(simulated);
  }

  function resetScan() {
    setScanned(null);
    setPreviewUrl(null);
    setLastImagePayload(null);
    setError(null);
    setSuccessMsg(null);
    setGeocodeMsg(null);
  }

  const effectiveHoleCount = useMemo(() => {
    if (!scanned) return 0;
    let maxFilled = 0;
    for (const key of Object.keys(editableScores)) {
      const h = Number(key.split(':')[1]);
      if (Number.isFinite(h) && h > maxFilled) maxFilled = h;
    }
    if (courseMode === 'existing' && selectedCourseId) {
      const existingCourse = courses.find((c) => c.id === selectedCourseId);
      if (existingCourse && existingCourse.hole_count >= 9 && existingCourse.hole_count <= 18) {
        return Math.max(existingCourse.hole_count, maxFilled);
      }
    }
    return Math.max(scanned.holes_played, maxFilled);
  }, [scanned, editableScores, courseMode, selectedCourseId, courses]);

  const holeNumbers = useMemo(
    () => Array.from({ length: effectiveHoleCount }, (_, i) => i + 1),
    [effectiveHoleCount]
  );

  const parTotal = useMemo(
    () => holeNumbers.reduce((acc, h) => acc + (editablePars[h] ?? 4), 0),
    [holeNumbers, editablePars]
  );

  const playerSummaries = useMemo(() => {
    if (!scanned) return [];
    return scanned.players.map((row, idx) => {
      const mappedId = playerMapping[idx] ?? '';
      const matchedPlayer = players.find((p) => p.id === mappedId) ?? null;
      const summary = computeScannedColumnSummary(idx, holeNumbers, editableScores);
      return {
        idx,
        rawName: row.raw_name,
        mappedId,
        matchedPlayer,
        ...summary,
      };
    });
  }, [scanned, playerMapping, players, holeNumbers, editableScores]);

  function handleSwapTwoPlayers() {
    if (!scanned || scanned.players.length !== 2) return;
    setPlayerMapping((prev) => ({
      ...prev,
      0: prev[1] ?? '',
      1: prev[0] ?? '',
    }));
  }

  async function handleConfirmAndSave() {
    if (!scanned) return;
    setError(null);
    setSaving(true);

    try {
      let targetCourseId = selectedCourseId;
      if (courseMode === 'new') {
        if (!newCourseName.trim()) {
          throw new Error('Indique le nom du nouveau parcours.');
        }

        let lat = newCourseLat;
        let lng = newCourseLng;
        let resolvedAddress = newCourseAddress.trim() || null;
        let resolvedCity = newCourseCity.trim() || null;

        if (lat === null && lng === null && isScanWorkerConfigured && !isDemo) {
          try {
            const geo = await geocodeCourseWithWorker({
              name: newCourseName.trim(),
              address: resolvedAddress,
              city: resolvedCity,
              accessToken,
            });
            lat = geo.latitude;
            lng = geo.longitude;
            if (!resolvedAddress && geo.address) resolvedAddress = geo.address;
            if (!resolvedCity && geo.city) resolvedCity = geo.city;
          } catch {
            // Non-bloquant
          }
        }

        const created = await onCreateCourse({
          name: newCourseName.trim(),
          hole_count: effectiveHoleCount <= 12 ? effectiveHoleCount : 18,
          par_total: parTotal,
          address: resolvedAddress,
          city: resolvedCity,
          latitude: lat,
          longitude: lng,
          website_url: newCourseWebsite.trim() || null,
          holes: holeNumbers.map((h) => {
            const orig = scanned.holes.find((item) => item.hole_number === h);
            return {
              hole_number: h,
              par: editablePars[h] ?? 4,
              distance_yards: orig?.distance_yards ?? null,
              stroke_index: orig?.stroke_index ?? null,
            };
          }),
        });
        targetCourseId = created.id;
      } else if (!targetCourseId) {
        throw new Error('Sélectionne un parcours existant ou crée un nouveau parcours.');
      }

      const mappedScores = buildScanSaveScores({
        scanned,
        holeNumbers,
        playerMapping,
        editablePars,
        editableScores,
      });

      if (mappedScores.length === 0) {
        throw new Error('Associe au moins un joueur du groupe avec des scores valides.');
      }

      const manualAssignments: ManualBadgeAssignment[] = Object.entries(manualBadges)
        .filter(([, pid]) => Boolean(pid))
        .map(([code, pid]) => ({
          badge_code: code as ManualBadgeCode,
          player_id: pid as string,
        }));

      await onSaveRound({
        courseId: targetCourseId,
        playedOn,
        holesPlayed: effectiveHoleCount,
        scores: mappedScores,
        manualBadges: manualAssignments,
      });

      setSuccessMsg('Carte enregistrée et calculs WHS / badges mis à jour !');
      setTimeout(() => {
        resetScan();
        onSavedNavigateToRounds();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      {/* Bannière Hero compacte */}
      <header className="hero-fairway relative overflow-hidden rounded-3xl p-4 text-white shadow-lg sm:p-5">
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Scanner une carte
          </h1>
          {scanned && (
            <button
              type="button"
              onClick={resetScan}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-white/15 px-3.5 text-xs font-extrabold text-white transition hover:bg-white/25"
            >
              <RotateCcw className="h-4 w-4" />
              Nouveau scan
            </button>
          )}
        </div>
      </header>

      {/* Inputs fichiers cachés */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImagePicked}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImagePicked}
        className="hidden"
      />

      {!scanned ? (
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="fun-card rounded-3xl p-5 text-center sm:p-7">
            <div className="hero-fairway mx-auto flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-md">
              {scanning ? (
                <Loader2 className="h-8 w-8 animate-spin text-amber-300" />
              ) : (
                <Camera className="h-8 w-8 text-amber-300" />
              )}
            </div>

            <h2 className="font-display mt-4 text-lg font-extrabold text-[var(--color-ink)] sm:text-xl">
              {scanning ? 'Lecture en cours…' : 'Photo de la carte'}
            </h2>
            <p className="mx-auto mt-1 max-w-xs text-xs text-[var(--color-muted)]">
              Parcours, pars et scores détectés automatiquement.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                id="scan-camera-btn"
                type="button"
                disabled={scanning}
                onClick={() => cameraInputRef.current?.click()}
                className="hero-fairway flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
              >
                <Camera className="h-5 w-5" />
                Prendre photo
              </button>

              <button
                id="scan-upload-btn"
                type="button"
                disabled={scanning}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-[var(--color-hairline)] bg-[var(--color-linen)] px-4 text-sm font-extrabold text-[var(--color-ink)] transition hover:border-emerald-300 hover:bg-white active:scale-[0.99] disabled:opacity-60"
              >
                <Upload className="h-5 w-5 text-emerald-600" />
                Importer une image
              </button>
            </div>
          </div>

          {!isScanWorkerConfigured && (
            <div className="rounded-3xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-bold">Scan photo momentanément indisponible</p>
                  <p className="mt-0.5 leading-relaxed">
                    Tu peux saisir ta partie manuellement dans l’onglet Parties, ou tester le flux
                    de validation ci-dessous.
                  </p>
                </div>
              </div>
              {isDemo && (
                <button
                  id="simulate-scan-btn"
                  type="button"
                  onClick={runDemoScanSimulation}
                  className="hero-beer mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl text-xs font-extrabold text-slate-950 shadow-sm"
                >
                  <Sparkles className="h-4 w-4" />
                  Simuler un scan IA (tester la validation)
                </button>
              )}
            </div>
          )}

          {isDemo && isScanWorkerConfigured && (
            <button
              id="simulate-scan-btn"
              type="button"
              onClick={runDemoScanSimulation}
              className="hero-beer flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-105"
            >
              <Sparkles className="h-4 w-4" />
              Simuler un scan IA (aperçu démo)
            </button>
          )}

          {error && (
            <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700">
              <p>{error}</p>
              {lastImagePayload && (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void runScanWithPayload(lastImagePayload)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-extrabold text-rose-800 shadow-2xs ring-1 ring-rose-200 transition hover:bg-rose-100 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Réessayer avec cette photo
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Écran de validation responsive : 2 colonnes sur Desktop, empilé sur Mobile */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Colonne gauche : Aperçu + Étapes 1 & 2 */}
          <div className="space-y-4 lg:col-span-5">
            {previewUrl && (
              <div className="fun-card overflow-hidden rounded-3xl">
                <img
                  src={previewUrl}
                  alt="Aperçu de la carte scannée"
                  className="max-h-56 w-full object-cover"
                />
              </div>
            )}

            {scanned.confidence_notes && scanned.confidence_notes.length > 0 && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
                {scanned.confidence_notes.map((note, idx) => (
                  <p key={idx}>• {note}</p>
                ))}
              </div>
            )}

            {/* Étape 1 : Parcours & Date */}
            <div className="fun-card space-y-3 rounded-3xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                  1. Parcours &amp; Date
                </h2>
                {courseAutoMatched ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Parcours reconnu
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Parcours non reconnu
                  </span>
                )}
              </div>

              {!courseAutoMatched && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
                  {scanned.course_name ? (
                    <>
                      Parcours lu sur la carte :{' '}
                      <strong className="font-extrabold">« {scanned.course_name} »</strong>{' '}
                      (nouveau parcours). Choisis de le{' '}
                      <strong className="font-extrabold">rattacher à un parcours existant</strong>{' '}
                      ou de <strong className="font-extrabold">créer un nouveau parcours</strong>.
                    </>
                  ) : (
                    <>
                      Nom du parcours non détecté sur la carte. Rattache cette partie à un parcours
                      existant ou crée un nouveau parcours ci-dessous.
                    </>
                  )}
                </div>
              )}

              {/* Choix explicite 1-tap : Existant vs Nouveau */}
              <div
                role="tablist"
                aria-label="Choix du parcours"
                className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)] p-1"
              >
                <button
                  id="scan-course-mode-existing"
                  type="button"
                  role="tab"
                  aria-selected={courseMode === 'existing'}
                  disabled={courses.length === 0}
                  onClick={() => {
                    setCourseMode('existing');
                    if (!selectedCourseId && courses[0]) {
                      setSelectedCourseId(courses[0].id);
                    }
                  }}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold transition disabled:opacity-50 ${
                    courseMode === 'existing'
                      ? 'bg-white text-emerald-800 shadow-xs ring-1 ring-emerald-200'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Parcours existant</span>
                </button>
                <button
                  id="scan-course-mode-new"
                  type="button"
                  role="tab"
                  aria-selected={courseMode === 'new'}
                  onClick={() => setCourseMode('new')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold transition ${
                    courseMode === 'new'
                      ? 'hero-fairway text-white shadow-xs'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Nouveau parcours</span>
                </button>
              </div>

              {courseMode === 'existing' ? (
                <div>
                  <label
                    htmlFor="scan-course-select"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
                  >
                    Rattacher à un parcours existant ({courses.length})
                  </label>
                  <select
                    id="scan-course-select"
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3 py-2 text-sm font-semibold focus:border-emerald-500 focus:bg-white"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 p-3.5">
                  <div>
                    <label
                      htmlFor="scan-new-course-name"
                      className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
                    >
                      Nom du nouveau parcours
                    </label>
                    <input
                      id="scan-new-course-name"
                      type="text"
                      value={newCourseName}
                      onChange={(e) => {
                        setNewCourseName(e.target.value);
                        setNewCourseLat(null);
                        setNewCourseLng(null);
                      }}
                      placeholder="Nom détecté sur la carte"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--color-hairline)] bg-white px-3 py-2 text-sm focus:border-emerald-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="scan-new-course-address"
                        className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
                      >
                        Adresse (optionnel)
                      </label>
                      <input
                        id="scan-new-course-address"
                        type="text"
                        value={newCourseAddress}
                        onChange={(e) => setNewCourseAddress(e.target.value)}
                        placeholder="Ex. 1295 Rang St-Raphaël"
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-1.5 text-xs focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="scan-new-course-city"
                        className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
                      >
                        Ville (optionnel)
                      </label>
                      <input
                        id="scan-new-course-city"
                        type="text"
                        value={newCourseCity}
                        onChange={(e) => setNewCourseCity(e.target.value)}
                        placeholder="Ex. La Prairie, QC"
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-1.5 text-xs focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="scan-new-course-website"
                      className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
                    >
                      Site web / réservation (optionnel)
                    </label>
                    <input
                      id="scan-new-course-website"
                      type="url"
                      value={newCourseWebsite}
                      onChange={(e) => setNewCourseWebsite(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-1.5 text-xs focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-muted)]">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                      {newCourseLat !== null && newCourseLng !== null
                        ? `GPS prêt (${newCourseLat.toFixed(4)}, ${newCourseLng.toFixed(4)})`
                        : 'Localisation auto à la sauvegarde'}
                    </span>
                    {isScanWorkerConfigured && (
                      <button
                        type="button"
                        disabled={geocoding}
                        onClick={() => void handleGeocodeNewCourse()}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-emerald-700 ring-1 ring-emerald-300 hover:bg-emerald-50 disabled:opacity-60"
                      >
                        {geocoding ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <LocateFixed className="h-3.5 w-3.5" />
                        )}
                        Localiser
                      </button>
                    )}
                  </div>

                  {geocodeMsg && (
                    <p className="text-[11px] font-bold text-emerald-700">{geocodeMsg}</p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="scan-played-on"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
                >
                  Date de la partie
                </label>
                <input
                  id="scan-played-on"
                  type="date"
                  value={playedOn}
                  onChange={(e) => setPlayedOn(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3 py-2 text-sm focus:border-emerald-500 focus:bg-white"
                />
              </div>
            </div>

            {/* Étape 2 : Association des joueurs */}
            <div className="fun-card space-y-3 rounded-3xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                  2. Associe les joueurs détectés
                </h2>
                {scanned.players.length === 2 && (
                  <button
                    id="scan-swap-players-btn"
                    type="button"
                    onClick={handleSwapTwoPlayers}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                    title="Inverser l'association des deux joueurs"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Inverser
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {playerSummaries.map((ps) => (
                  <div
                    key={ps.idx}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 ${
                      ps.mappedId
                        ? 'border-[var(--color-hairline)] bg-white/80'
                        : 'border-amber-200 bg-amber-50/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`scan-player-map-${ps.idx}`}
                        className="block truncate text-xs font-semibold text-[var(--color-muted)]"
                      >
                        Carte : <strong className="text-[var(--color-ink)]">{ps.rawName}</strong>
                      </label>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="score-mono inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-700">
                          {ps.totalStrokes > 0
                            ? `${ps.totalStrokes} coups (${ps.holesCompleted}T)`
                            : 'Aucun score'}
                        </span>
                        {!ps.mappedId && (
                          <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                            À associer
                          </span>
                        )}
                      </div>
                    </div>
                    <select
                      id={`scan-player-map-${ps.idx}`}
                      value={ps.mappedId}
                      onChange={(e) =>
                        setPlayerMapping((prev) =>
                          updatePlayerMappingWithSwap(prev, ps.idx, e.target.value)
                        )
                      }
                      className="min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-2.5 py-1.5 text-xs font-bold sm:w-44"
                    >
                      <option value="">Ignorer cette ligne</option>
                      {players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.display_name} {p.is_guest ? '(invité)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Colonne droite : Étape 3 (Grille trou par trou + Sauvegarde) */}
          <div className="space-y-4 lg:col-span-7">
            <div className="fun-card rounded-3xl p-4 sm:p-5">
              <h2 className="mb-3 font-display text-base font-extrabold text-[var(--color-ink)]">
                3. Corrige les scores ({effectiveHoleCount} trous)
              </h2>

              <div className="scorecard-scroll overflow-x-auto pb-1">
                <table className="w-full min-w-[260px] border-collapse text-center text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-hairline)] text-[10px] font-extrabold uppercase text-[var(--color-muted)]">
                      <th className="py-2 text-left">Trou</th>
                      <th className="py-2">Par</th>
                      {playerSummaries.map((ps) => (
                        <th key={ps.idx} className="max-w-[96px] px-1 py-2 align-bottom">
                          <div
                            className={`truncate text-[11px] font-extrabold ${
                              ps.matchedPlayer ? 'text-[var(--color-ink)]' : 'text-rose-600'
                            }`}
                          >
                            {ps.matchedPlayer ? ps.matchedPlayer.display_name : 'Ignoré'}
                          </div>
                          <div className="truncate text-[9px] font-semibold normal-case text-[var(--color-muted)]">
                            Carte : {ps.rawName}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-hairline)]/60">
                    {holeNumbers.map((h) => (
                      <tr key={h}>
                        <td className="score-mono py-1.5 text-left font-extrabold text-[var(--color-muted)]">
                          #{h}
                        </td>
                        <td className="px-1 py-1">
                          <select
                            aria-label={`Par trou ${h}`}
                            value={editablePars[h] ?? 4}
                            onChange={(e) =>
                              setEditablePars((prev) => ({ ...prev, [h]: Number(e.target.value) }))
                            }
                            className="score-mono min-h-[38px] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)] px-2 text-xs font-bold"
                          >
                            {[3, 4, 5, 6].map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </td>
                        {playerSummaries.map((ps) => {
                          const val = editableScores[`${ps.idx}:${h}`] ?? '';
                          const isUnmapped = !ps.mappedId;
                          return (
                            <td key={ps.idx} className="px-1 py-1">
                              <input
                                type="number"
                                inputMode="numeric"
                                aria-label={`Score ${ps.matchedPlayer?.display_name ?? ps.rawName} trou ${h}`}
                                min={1}
                                max={20}
                                value={val}
                                onChange={(e) => {
                                  const parsed = Number.parseInt(e.target.value, 10);
                                  setEditableScores((prev) => {
                                    const next = { ...prev };
                                    if (Number.isNaN(parsed) || parsed < 1) {
                                      delete next[`${ps.idx}:${h}`];
                                    } else {
                                      next[`${ps.idx}:${h}`] = Math.min(20, parsed);
                                    }
                                    return next;
                                  });
                                }}
                                className={`score-mono min-h-[40px] w-14 rounded-xl border border-[var(--color-hairline)] py-1 text-center text-sm font-extrabold focus:border-emerald-500 ${
                                  isUnmapped
                                    ? 'bg-slate-100/80 text-slate-400 opacity-60'
                                    : 'bg-white text-[var(--color-ink)]'
                                }`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[var(--color-hairline)] bg-[var(--color-linen)]/70">
                      <td className="py-2 text-left text-[11px] font-extrabold uppercase text-[var(--color-ink)]">
                        TOT
                      </td>
                      <td className="score-mono px-1 py-2 text-xs font-extrabold text-[var(--color-muted)]">
                        {parTotal}
                      </td>
                      {playerSummaries.map((ps) => (
                        <td key={ps.idx} className="px-1 py-2">
                          <div
                            className={`score-mono text-sm font-extrabold ${
                              ps.matchedPlayer ? 'text-emerald-800' : 'text-slate-400'
                            }`}
                          >
                            {ps.totalStrokes > 0 ? ps.totalStrokes : '—'}
                          </div>
                          <div className="score-mono text-[10px] font-semibold text-[var(--color-muted)]">
                            {ps.holesCompleted}T
                          </div>
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Étape 4 : Badges de match manuels (Chaos / Coups d'éclat) */}
            <div className="fun-card rounded-3xl p-4 sm:p-5">
              <h2 className="mb-2 font-display text-base font-extrabold text-[var(--color-ink)]">
                4. Badges de match (optionnels)
              </h2>
              <ManualBadgesPicker
                players={(() => {
                  const mappedIds = new Set(Object.values(playerMapping).filter(Boolean));
                  const mapped = players.filter((p) => mappedIds.has(p.id));
                  return mapped.length > 0 ? mapped : players;
                })()}
                value={manualBadges}
                onChange={setManualBadges}
              />
            </div>

            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {successMsg}
              </div>
            )}

            {/* Récapitulatif final avant enregistrement */}
            {(() => {
              const mappedWithScores = playerSummaries.filter(
                (ps) => ps.matchedPlayer && ps.holesCompleted > 0
              );
              const unmappedWithScores = playerSummaries.filter(
                (ps) => !ps.matchedPlayer && ps.holesCompleted > 0
              );
              return (
                <div
                  id="scan-presave-recap"
                  className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs"
                >
                  <p className="font-extrabold uppercase tracking-wider text-emerald-900">
                    Résumé avant enregistrement
                  </p>
                  {mappedWithScores.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {mappedWithScores.map((ps) => (
                        <span
                          key={ps.idx}
                          className="score-mono inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 py-1 font-extrabold text-[var(--color-ink)] shadow-2xs"
                        >
                          <span>{ps.matchedPlayer?.display_name}</span>
                          <span className="text-emerald-700">
                            {ps.totalStrokes} ({ps.holesCompleted}T)
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 font-semibold text-amber-800">
                      Aucun joueur associé avec des scores pour le moment.
                    </p>
                  )}
                  {unmappedWithScores.length > 0 && (
                    <p className="mt-2 font-semibold text-amber-800">
                      {unmappedWithScores.length > 1 ? 'Lignes ignorées' : 'Ligne ignorée'} :{' '}
                      {unmappedWithScores
                        .map((ps) => `${ps.rawName} (${ps.totalStrokes})`)
                        .join(', ')}
                      .
                    </p>
                  )}
                </div>
              );
            })()}

            <button
              id="confirm-scan-save-btn"
              type="button"
              disabled={saving}
              onClick={handleConfirmAndSave}
              className="hero-fairway flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-105 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Enregistrement de la partie…' : 'Valider et enregistrer la partie'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
