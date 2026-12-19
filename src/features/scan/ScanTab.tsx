import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  LocateFixed,
  MapPin,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Course, Player, ScannedScorecard } from '../../lib/database.types';
import type { CreateCoursePayload, SaveRoundPayload } from '../../hooks/useTee2BeerData';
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

function fuzzyMatchPlayer(rawName: string, players: Player[]): string {
  const norm = rawName.trim().toLowerCase();
  if (!norm) return '';
  const exact = players.find((p) => p.display_name.toLowerCase() === norm);
  if (exact) return exact.id;
  const starts = players.find(
    (p) =>
      p.display_name.toLowerCase().startsWith(norm) ||
      norm.startsWith(p.display_name.toLowerCase().slice(0, 3))
  );
  return starts?.id ?? '';
}

function fuzzyMatchCourse(rawName: string | null, courses: Course[]): string {
  if (!rawName) return courses[0]?.id ?? '__new__';
  const norm = rawName.trim().toLowerCase();
  const match = courses.find(
    (c) =>
      c.name.toLowerCase().includes(norm) ||
      norm.includes(c.name.toLowerCase().split(' ')[0] ?? '')
  );
  return match?.id ?? '__new__';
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
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // État de validation humaine après scan IA
  const [scanned, setScanned] = useState<ScannedScorecard | null>(null);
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

  function hydrateValidationForm(card: ScannedScorecard) {
    setScanned(card);
    const matchedCourse = fuzzyMatchCourse(card.course_name, courses);
    setSelectedCourseId(matchedCourse);
    setNewCourseName(card.course_name ?? '');
    setNewCourseAddress(card.course_address ?? '');
    setNewCourseCity(card.course_city ?? '');
    setNewCourseWebsite(card.course_website ?? '');
    setNewCourseLat(null);
    setNewCourseLng(null);
    setGeocodeMsg(null);
    setPlayedOn(card.played_on ?? new Date().toISOString().slice(0, 10));

    const map: Record<number, string> = {};
    card.players.forEach((row, idx) => {
      map[idx] = fuzzyMatchPlayer(row.raw_name, players);
    });
    setPlayerMapping(map);

    const pars: Record<number, number> = {};
    for (let h = 1; h <= card.holes_played; h++) {
      const hole = card.holes.find((item) => item.hole_number === h);
      pars[h] = hole?.par ?? 4;
    }
    setEditablePars(pars);

    const grid: Record<string, number> = {};
    card.players.forEach((row, pIdx) => {
      for (let h = 1; h <= card.holes_played; h++) {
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
        err instanceof Error ? err.message : 'Géocodage impossible — le parcours restera enregistrable.'
      );
    } finally {
      setGeocoding(false);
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

      const card = await scanScorecardWithWorker({
        imageBase64: base64,
        mimeType,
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
        'Simulation démo : vérifie les scores détectés puis enregistre pour déclencher finalize_round_outcomes.',
      ],
    };
    hydrateValidationForm(simulated);
  }

  function resetScan() {
    setScanned(null);
    setPreviewUrl(null);
    setError(null);
    setSuccessMsg(null);
    setGeocodeMsg(null);
  }

  const holeNumbers = useMemo(
    () => (scanned ? Array.from({ length: scanned.holes_played }, (_, i) => i + 1) : []),
    [scanned]
  );

  async function handleConfirmAndSave() {
    if (!scanned) return;
    setError(null);
    setSaving(true);

    try {
      let targetCourseId = selectedCourseId;
      if (targetCourseId === '__new__') {
        if (!newCourseName.trim()) {
          throw new Error('Indique le nom du nouveau parcours.');
        }

        let lat = newCourseLat;
        let lng = newCourseLng;
        let resolvedAddress = newCourseAddress.trim() || null;
        let resolvedCity = newCourseCity.trim() || null;

        // Géocodage automatique non-bloquant si le Worker est configuré et les coords absentes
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
            // Ne jamais bloquer l'enregistrement d'une partie si Nominatim échoue
          }
        }

        const parTotal = holeNumbers.reduce((acc, h) => acc + (editablePars[h] ?? 4), 0);
        const created = await onCreateCourse({
          name: newCourseName.trim(),
          hole_count: scanned.holes_played <= 11 ? scanned.holes_played : 18,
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
      }

      const mappedScores: SaveRoundPayload['scores'] = [];
      scanned.players.forEach((_row, pIdx) => {
        const playerId = playerMapping[pIdx];
        if (!playerId) return;
        for (const h of holeNumbers) {
          const strokes = editableScores[`${pIdx}:${h}`];
          if (strokes && strokes >= 1 && strokes <= 20) {
            mappedScores.push({
              player_id: playerId,
              hole_number: h,
              par: editablePars[h] ?? 4,
              strokes,
            });
          }
        }
      });

      if (mappedScores.length === 0) {
        throw new Error('Associe au moins un joueur du groupe avec des scores valides.');
      }

      await onSaveRound({
        courseId: targetCourseId,
        playedOn,
        holesPlayed: scanned.holes_played,
        scores: mappedScores,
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
    <section className="space-y-4">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-amber)]">
          Cloudflare Worker • Gemini Flash + GPS
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-ink)]">
          Scanner une carte
        </h1>
      </header>

      {/* Inputs fichiers cachés (caméra native + galerie) */}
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
        <div className="space-y-4">
          <div className="rounded-3xl border border-[var(--color-hairline)] bg-white p-5 text-center shadow-2xs">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--color-fairway-soft)] text-[var(--color-fairway)]">
              {scanning ? (
                <Loader2 className="h-8 w-8 animate-spin" />
              ) : (
                <Camera className="h-8 w-8" />
              )}
            </div>

            <h2 className="mt-4 text-base font-bold text-[var(--color-ink)]">
              {scanning
                ? 'Analyse Gemini Flash en cours…'
                : 'Photographie ta carte de score papier'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
              Le worker IA extrait le parcours, son adresse/ville (pour la carte GPS), la date, le
              par par trou et les scores de chaque joueur. Tu valides avant sauvegarde.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                id="scan-camera-btn"
                type="button"
                disabled={scanning}
                onClick={() => cameraInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-2xl bg-[var(--color-fairway)] py-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--color-fairway-dark)] active:scale-[0.99] disabled:opacity-60"
              >
                <Camera className="h-4 w-4" />
                Prendre photo
              </button>

              <button
                id="scan-upload-btn"
                type="button"
                disabled={scanning}
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)] py-3.5 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-white active:scale-[0.99] disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                Importer photo
              </button>
            </div>
          </div>

          {!isScanWorkerConfigured && (
            <div className="rounded-2xl border border-[var(--color-amber)]/35 bg-[var(--color-amber-soft)]/70 p-4 text-xs text-[#704204]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-amber)]" />
                <div>
                  <p className="font-semibold">Worker de scan non configuré</p>
                  <p className="mt-0.5 leading-relaxed">
                    Déploie <code className="rounded bg-white/70 px-1">worker-scan</code> sur
                    Cloudflare avec le secret{' '}
                    <code className="rounded bg-white/70 px-1">GEMINI_API_KEY</code>, puis renseigne{' '}
                    <code className="rounded bg-white/70 px-1">VITE_SCAN_WORKER_URL</code>.
                  </p>
                </div>
              </div>
              {isDemo && (
                <button
                  id="simulate-scan-btn"
                  type="button"
                  onClick={runDemoScanSimulation}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--color-ink)] py-2.5 text-xs font-semibold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--color-amber)]" />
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
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[var(--color-ink)] py-3 text-xs font-semibold text-white"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-amber)]" />
              Simuler un scan IA (aperçu démo)
            </button>
          )}

          {error && (
            <div className="rounded-2xl border border-[var(--color-clay)]/25 bg-[var(--color-clay-soft)] p-3.5 text-xs font-medium text-[var(--color-clay)]">
              {error}
            </div>
          )}
        </div>
      ) : (
        /* Écran de validation / correction humaine avant enregistrement */
        <div className="space-y-4">
          {previewUrl && (
            <div className="overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-white">
              <img
                src={previewUrl}
                alt="Aperçu de la carte scannée"
                className="max-h-44 w-full object-cover"
              />
            </div>
          )}

          {scanned.confidence_notes && scanned.confidence_notes.length > 0 && (
            <div className="rounded-2xl bg-[var(--color-amber-soft)]/80 px-3.5 py-2.5 text-xs text-[#704204]">
              {scanned.confidence_notes.map((note, idx) => (
                <p key={idx}>• {note}</p>
              ))}
            </div>
          )}

          {/* Validation Parcours & Date */}
          <div className="space-y-3 rounded-3xl border border-[var(--color-hairline)] bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--color-ink)]">
                1. Vérifie le parcours & la date
              </h2>
              <button
                type="button"
                onClick={resetScan}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Refaire
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Parcours
              </label>
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2 text-sm font-medium outline-none focus:border-[var(--color-fairway)]"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="__new__">+ Créer un nouveau parcours…</option>
              </select>
            </div>

            {selectedCourseId === '__new__' && (
              <div className="space-y-2.5 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/45 p-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    Nom du nouveau parcours
                  </label>
                  <input
                    type="text"
                    value={newCourseName}
                    onChange={(e) => {
                      setNewCourseName(e.target.value);
                      setNewCourseLat(null);
                      setNewCourseLng(null);
                    }}
                    placeholder="Nom détecté sur la carte"
                    className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--color-fairway)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                      Adresse (optionnel)
                    </label>
                    <input
                      type="text"
                      value={newCourseAddress}
                      onChange={(e) => setNewCourseAddress(e.target.value)}
                      placeholder="Ex. 1295 Rang St-Raphaël"
                      className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--color-fairway)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                      Ville (optionnel)
                    </label>
                    <input
                      type="text"
                      value={newCourseCity}
                      onChange={(e) => setNewCourseCity(e.target.value)}
                      placeholder="Ex. La Prairie, QC"
                      className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--color-fairway)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    Site web / réservation (optionnel)
                  </label>
                  <input
                    type="url"
                    value={newCourseWebsite}
                    onChange={(e) => setNewCourseWebsite(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[var(--color-fairway)]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-muted)]">
                    <MapPin className="h-3.5 w-3.5 text-[var(--color-fairway)]" />
                    {newCourseLat !== null && newCourseLng !== null
                      ? `GPS prêt (${newCourseLat.toFixed(4)}, ${newCourseLng.toFixed(4)})`
                      : 'Géocodage auto à la sauvegarde'}
                  </span>
                  {isScanWorkerConfigured && (
                    <button
                      type="button"
                      disabled={geocoding}
                      onClick={() => void handleGeocodeNewCourse()}
                      className="inline-flex items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-fairway)] ring-1 ring-[var(--color-fairway)]/30 hover:bg-[var(--color-fairway-soft)] disabled:opacity-60"
                    >
                      {geocoding ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <LocateFixed className="h-3 w-3" />
                      )}
                      Géocoder
                    </button>
                  )}
                </div>

                {geocodeMsg && (
                  <p className="text-[11px] font-medium text-[var(--color-fairway)]">{geocodeMsg}</p>
                )}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Date de la partie
              </label>
              <input
                type="date"
                value={playedOn}
                onChange={(e) => setPlayedOn(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2 text-sm outline-none focus:border-[var(--color-fairway)]"
              />
            </div>
          </div>

          {/* Correspondance joueurs */}
          <div className="space-y-2.5 rounded-3xl border border-[var(--color-hairline)] bg-white p-4">
            <h2 className="text-sm font-bold text-[var(--color-ink)]">
              2. Associe les joueurs détectés
            </h2>
            {scanned.players.map((row, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3">
                <span className="truncate text-xs font-semibold text-[var(--color-muted)]">
                  Carte : <strong className="text-[var(--color-ink)]">{row.raw_name}</strong>
                </span>
                <select
                  value={playerMapping[idx] ?? ''}
                  onChange={(e) =>
                    setPlayerMapping((prev) => ({ ...prev, [idx]: e.target.value }))
                  }
                  className="w-44 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-2.5 py-1.5 text-xs font-semibold outline-none"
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

          {/* Correction trou par trou */}
          <div className="rounded-3xl border border-[var(--color-hairline)] bg-white p-4">
            <h2 className="mb-2 text-sm font-bold text-[var(--color-ink)]">
              3. Corrige les scores ({scanned.holes_played} trous)
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-center text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)] text-[10px] font-bold uppercase text-[var(--color-muted)]">
                    <th className="py-1.5 text-left">Trou</th>
                    <th className="py-1.5">Par</th>
                    {scanned.players.map((row, idx) => {
                      const matched = players.find((p) => p.id === playerMapping[idx]);
                      return (
                        <th key={idx} className="max-w-[68px] truncate px-1 py-1.5">
                          {matched?.display_name ?? row.raw_name}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-hairline)]/50">
                  {holeNumbers.map((h) => (
                    <tr key={h}>
                      <td className="score-mono py-1.5 text-left font-bold text-[var(--color-muted)]">
                        #{h}
                      </td>
                      <td className="px-1 py-1">
                        <select
                          value={editablePars[h] ?? 4}
                          onChange={(e) =>
                            setEditablePars((prev) => ({ ...prev, [h]: Number(e.target.value) }))
                          }
                          className="score-mono rounded-lg border border-[var(--color-hairline)] bg-[var(--color-linen)] px-1.5 py-1 text-xs font-semibold"
                        >
                          {[3, 4, 5, 6].map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </td>
                      {scanned.players.map((_row, pIdx) => {
                        const val = editableScores[`${pIdx}:${h}`] ?? '';
                        return (
                          <td key={pIdx} className="px-1 py-1">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={20}
                              value={val}
                              onChange={(e) => {
                                const parsed = Number.parseInt(e.target.value, 10);
                                setEditableScores((prev) => {
                                  const next = { ...prev };
                                  if (Number.isNaN(parsed) || parsed < 1) {
                                    delete next[`${pIdx}:${h}`];
                                  } else {
                                    next[`${pIdx}:${h}`] = Math.min(20, parsed);
                                  }
                                  return next;
                                });
                              }}
                              className="score-mono w-12 rounded-lg border border-[var(--color-hairline)] bg-white py-1 text-center text-sm font-bold text-[var(--color-ink)] outline-none focus:border-[var(--color-fairway)]"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {error && (
            <div className="rounded-2xl bg-[var(--color-clay-soft)] px-4 py-3 text-xs font-medium text-[var(--color-clay)]">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--color-fairway-soft)] px-4 py-3 text-xs font-semibold text-[var(--color-fairway)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMsg}
            </div>
          )}

          <button
            id="confirm-scan-save-btn"
            type="button"
            disabled={saving}
            onClick={handleConfirmAndSave}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--color-fairway)] py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--color-fairway-dark)] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Enregistrement & calcul serveur…' : 'Valider et enregistrer la partie'}
          </button>
        </div>
      )}
    </section>
  );
}
