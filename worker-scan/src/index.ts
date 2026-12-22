import {
  extractJsonObjectFromText,
  normalizeCourseLookupResult,
  normalizeScanImagesPayload,
  normalizeScannedScorecard,
  type CourseLookupSource,
} from './schema';
import { pingSupabaseKeepAlive } from './keepalive';

interface ScanWorkerEnv extends Env {
  GEMINI_API_KEY: string;
  GOOGLE_MAPS_API_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

const MAX_IMAGE_BASE64_BYTES = 8 * 1024 * 1024; // 8 Mo max par photo
const MAX_TOTAL_SCAN_BASE64_BYTES = 14 * 1024 * 1024; // 14 Mo max (Aller + Retour)
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const GEMINI_TIMEOUT_MS = 25_000;
const GEOCODE_TIMEOUT_MS = 8_000;
const AUTH_TIMEOUT_MS = 6_000;

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    course_name: { type: 'STRING', nullable: true },
    course_address: {
      type: 'STRING',
      nullable: true,
      description: 'Adresse postale du club si visible sur la carte',
    },
    course_city: {
      type: 'STRING',
      nullable: true,
      description: 'Ville / municipalité du club si visible',
    },
    course_website: {
      type: 'STRING',
      nullable: true,
      description: 'Site web du club si imprimé sur la carte',
    },
    played_on: { type: 'STRING', nullable: true, description: 'Format YYYY-MM-DD si lisible' },
    holes_played: { type: 'INTEGER' },
    holes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          hole_number: { type: 'INTEGER' },
          par: { type: 'INTEGER' },
          distance_yards: { type: 'INTEGER', nullable: true },
          stroke_index: { type: 'INTEGER', nullable: true },
        },
        required: ['hole_number', 'par'],
      },
    },
    players: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          raw_name: { type: 'STRING' },
          scores: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                hole_number: { type: 'INTEGER' },
                strokes: { type: 'INTEGER' },
              },
              required: ['hole_number', 'strokes'],
            },
          },
        },
        required: ['raw_name', 'scores'],
      },
    },
    confidence_notes: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
  },
  required: ['holes_played', 'holes', 'players'],
};

function sanitizeHintList(input: unknown, maxItems = 30, maxLen = 60): string[] {
  if (!Array.isArray(input)) return [];
  const cleaned: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const normalized = item.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
    if (normalized) cleaned.push(normalized);
    if (cleaned.length >= maxItems) break;
  }
  return cleaned;
}

function buildCorsHeaders(request: Request, env: ScanWorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  };

  if (allowed.includes('*')) {
    headers['Access-Control-Allow-Origin'] = '*';
  } else if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders,
    },
  });
}

/**
 * Vérification stricte (fail-closed) du jeton de session utilisateur avant tout
 * appel payant (Gemini) ou externe (géocodage).
 */
async function verifyUserSession(
  request: Request,
  env: ScanWorkerEnv
): Promise<{ ok: true } | { ok: false; status: 401 | 503; message: string }> {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    console.error(JSON.stringify({ event: 'auth_config_missing' }));
    return {
      ok: false,
      status: 503,
      message: 'Service momentanément indisponible. Réessaie dans quelques instants.',
    };
  }

  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ') || authHeader.length < 24) {
    return {
      ok: false,
      status: 401,
      message: 'Connecte-toi pour utiliser cette fonctionnalité.',
    };
  }

  try {
    const verifyRes = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        apikey: env.SUPABASE_ANON_KEY,
      },
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });
    if (!verifyRes.ok) {
      return {
        ok: false,
        status: 401,
        message: 'Ta session a expiré. Reconnecte-toi puis réessaie.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 503,
      message: 'Impossible de vérifier ta session pour le moment. Réessaie.',
    };
  }
}

async function geocodeSingleQuery(
  query: string,
  env: ScanWorkerEnv
): Promise<{
  latitude: number;
  longitude: number;
  address: string | null;
  city: string | null;
  display_name: string;
  provider: 'google' | 'nominatim';
} | null> {
  if (env.GOOGLE_MAPS_API_KEY) {
    try {
      const gUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      gUrl.searchParams.set('address', query);
      gUrl.searchParams.set('key', env.GOOGLE_MAPS_API_KEY);
      const gRes = await fetch(gUrl.toString(), {
        signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
      });
      if (gRes.ok) {
        const gJson = (await gRes.json()) as {
          results?: Array<{
            formatted_address: string;
            geometry: { location: { lat: number; lng: number } };
            address_components?: Array<{ long_name: string; types: string[] }>;
          }>;
        };
        const first = gJson.results?.[0];
        if (first) {
          const locality = first.address_components?.find((c) =>
            c.types.includes('locality')
          )?.long_name;
          return {
            latitude: Number(first.geometry.location.lat.toFixed(6)),
            longitude: Number(first.geometry.location.lng.toFixed(6)),
            address: first.formatted_address,
            city: locality ?? null,
            display_name: first.formatted_address,
            provider: 'google',
          };
        }
      }
    } catch {
      // Bascule sur Nominatim
    }
  }

  try {
    const nominatimUrl = new URL('https://nominatim.openstreetmap.org/search');
    nominatimUrl.searchParams.set('q', query);
    nominatimUrl.searchParams.set('format', 'json');
    nominatimUrl.searchParams.set('addressdetails', '1');
    nominatimUrl.searchParams.set('limit', '1');

    const res = await fetch(nominatimUrl.toString(), {
      headers: {
        'User-Agent': 'Tee2Beer-Golf-PWA/1.0 (https://tee2beer.com)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const items = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
      address?: {
        house_number?: string;
        road?: string;
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        state?: string;
      };
    }>;
    const first = items[0];
    if (!first) return null;

    const addr = first.address ?? {};
    const street = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
    const city = addr.city || addr.town || addr.village || addr.municipality || null;

    return {
      latitude: Number(Number(first.lat).toFixed(6)),
      longitude: Number(Number(first.lon).toFixed(6)),
      address: street || first.display_name,
      city: city ? (addr.state ? `${city}, ${addr.state}` : city) : null,
      display_name: first.display_name,
      provider: 'nominatim',
    };
  } catch {
    return null;
  }
}

async function handleGeocodeCourse(
  request: Request,
  env: ScanWorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await verifyUserSession(request, env);
  if (!auth.ok) {
    return jsonResponse({ error: auth.message }, auth.status, corsHeaders);
  }

  let body: { name?: string; address?: string | null; city?: string | null };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Requête invalide.' }, 400, corsHeaders);
  }

  const name = body.name?.trim().slice(0, 120) ?? '';
  const address = body.address?.trim().slice(0, 160) ?? '';
  const city = body.city?.trim().slice(0, 80) ?? '';

  if (!name && !address) {
    return jsonResponse({ error: 'Indique le nom ou l’adresse du parcours.' }, 400, corsHeaders);
  }

  const candidates = Array.from(
    new Set(
      [
        [name, address, city, 'Québec, Canada'].filter(Boolean).join(', '),
        [address, city, 'Québec, Canada'].filter(Boolean).join(', '),
        [name, city, 'Canada'].filter(Boolean).join(', '),
        name,
      ].filter((q) => q.length >= 3)
    )
  );

  for (const q of candidates) {
    const found = await geocodeSingleQuery(q, env);
    if (found) {
      console.log(
        JSON.stringify({
          event: 'course_geocoded',
          query: q,
          provider: found.provider,
          latitude: found.latitude,
          longitude: found.longitude,
        })
      );
      return jsonResponse(found, 200, corsHeaders);
    }
  }

  return jsonResponse(
    { error: 'Impossible de localiser ce parcours automatiquement. Précise la ville ou l’adresse.' },
    404,
    corsHeaders
  );
}

async function handleScanScorecard(
  request: Request,
  env: ScanWorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await verifyUserSession(request, env);
  if (!auth.ok) {
    return jsonResponse({ error: auth.message }, auth.status, corsHeaders);
  }

  if (!env.GEMINI_API_KEY) {
    console.error(JSON.stringify({ event: 'gemini_key_missing' }));
    return jsonResponse(
      { error: 'Le service de lecture photo est momentanément indisponible.' },
      503,
      corsHeaders
    );
  }

  const contentLength = Number(request.headers.get('Content-Length') ?? '0');
  if (contentLength > MAX_TOTAL_SCAN_BASE64_BYTES + 131_072) {
    return jsonResponse({ error: 'Photos trop volumineuses (max 14 Mo au total).' }, 413, corsHeaders);
  }

  let body: {
    image_base64?: string;
    mime_type?: string;
    images?: Array<{ image_base64?: string; mime_type?: string; label?: string }>;
    known_players?: string[];
    known_courses?: string[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Requête invalide.' }, 400, corsHeaders);
  }

  const normalizedImages = normalizeScanImagesPayload(body, {
    maxImages: 2,
    maxSingleBytes: MAX_IMAGE_BASE64_BYTES,
    maxTotalBytes: MAX_TOTAL_SCAN_BASE64_BYTES,
    allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
  });
  if (!normalizedImages.ok) {
    return jsonResponse(
      { error: normalizedImages.error },
      normalizedImages.status,
      corsHeaders
    );
  }
  const scanImages = normalizedImages.images;
  const isSplitAllerRetour = scanImages.length === 2;

  const knownPlayers = sanitizeHintList(body.known_players);
  const knownCourses = sanitizeHintList(body.known_courses);

  const knownPlayersHint =
    knownPlayers.length > 0 ? `Joueurs habituels du groupe : ${knownPlayers.join(', ')}.` : '';
  const knownCoursesHint =
    knownCourses.length > 0 ? `Parcours connus du groupe : ${knownCourses.join(', ')}.` : '';

  const splitHint = isSplitAllerRetour
    ? [
        'IMPORTANT — CARTE 18 TROUS EN 2 PHOTOS :',
        '- La Photo 1 montre l’ALLER (Front 9, trous 1 à 9).',
        '- La Photo 2 montre le RETOUR (Back 9, trous 10 à 18) de la MÊME partie.',
        '- Les scores et pars lus sur la Photo 2 doivent OBLIGATOIREMENT porter les numéros de trous 10 à 18 (même si la carte imprime 1 à 9 sur le deuxième 9 trous).',
        '- Fusionne les deux photos en UNE SEULE carte unifiée de 18 trous (holes 1..18, holes_played = 18 sauf si certains trous finaux n’ont pas été joués).',
        '- Unifie chaque joueur sur UNE SEULE entrée dans players avec ses scores des trous 1 à 18 : même si les noms ne sont écrits que sur l’Aller ou abrégés différemment sur le Retour, associe les lignes correspondantes dans l’ordre.',
      ].join('\n')
    : '';

  const prompt = [
    'Tu es un expert en lecture de cartes de score de golf (Québec / francophone / anglophone).',
    isSplitAllerRetour
      ? 'Extrais et fusionne fidèlement toutes les informations visibles sur ces deux photos (Aller puis Retour) de la même carte de score :'
      : 'Extrais fidèlement toutes les informations visibles sur cette photo de carte de score :',
    '- course_name : nom du club / parcours si lisible, sinon null.',
    '- course_address : adresse postale du club si imprimée sur la carte, sinon null.',
    '- course_city : ville du club si visible, sinon null.',
    '- course_website : site web du club si imprimé sur la carte, sinon null.',
    '- played_on : date au format YYYY-MM-DD si lisible, sinon null.',
    '- holes_played : 9, 10, 11 ou 18 selon le nombre de trous joués.',
    '- holes : par, distance en verges (distance_yards) et handicap/stroke_index pour chaque trou visible.',
    '- players : pour chaque ligne de joueur manuscrite ou imprimée, son nom (raw_name) et son score brut par numéro de trou.',
    '- confidence_notes : liste brève en français de tout chiffre ambigu ou rature à faire vérifier par l’utilisateur.',
    'Ne jamais inventer de scores manquants : omettre un trou illisible et le signaler dans confidence_notes.',
    splitHint,
    knownPlayersHint,
    knownCoursesHint,
  ]
    .filter(Boolean)
    .join('\n');

  const geminiParts: Array<
    { text: string } | { inline_data: { mime_type: string; data: string } }
  > = [{ text: prompt }];

  if (isSplitAllerRetour) {
    scanImages.forEach((img, idx) => {
      const sideLabel =
        img.label === 'aller'
          ? 'Photo 1 — ALLER (trous 1 à 9) :'
          : img.label === 'retour'
            ? 'Photo 2 — RETOUR (trous 10 à 18) :'
            : idx === 0
              ? 'Photo 1 — ALLER (trous 1 à 9) :'
              : 'Photo 2 — RETOUR (trous 10 à 18) :';
      geminiParts.push({ text: sideLabel });
      geminiParts.push({
        inline_data: {
          mime_type: img.mimeType,
          data: img.base64,
        },
      });
    });
  } else {
    geminiParts.push({
      inline_data: {
        mime_type: scanImages[0].mimeType,
        data: scanImages[0].base64,
      },
    });
  }

  const candidateModels = Array.from(
    new Set([
      env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3.6-flash',
      'gemini-3.8-flash',
    ])
  );

  const startedAt = Date.now();
  const attemptTimeoutMs = isSplitAllerRetour ? 22_000 : 18_000;
  let parsedRaw: unknown = null;
  let usedModel: string | null = null;
  let lastStatus = 0;
  let hadTimeout = false;
  let hadQuota = false;
  let hadOverload = false;

  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const attemptStartedAt = Date.now();

    let geminiRes: Response;
    try {
      geminiRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: geminiParts,
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: GEMINI_RESPONSE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(attemptTimeoutMs),
      });
    } catch (err) {
      hadTimeout = true;
      console.warn(
        JSON.stringify({
          event: 'gemini_scan_timeout_or_network',
          model,
          images_count: scanImages.length,
          duration_ms: Date.now() - attemptStartedAt,
          detail: err instanceof Error ? err.message : 'network error',
        })
      );
      continue;
    }

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      lastStatus = geminiRes.status;
      if (geminiRes.status === 429) hadQuota = true;
      if (geminiRes.status === 503 || geminiRes.status === 500) hadOverload = true;
      console.warn(
        JSON.stringify({
          event: 'gemini_scan_model_fallback',
          model,
          images_count: scanImages.length,
          status: geminiRes.status,
          duration_ms: Date.now() - attemptStartedAt,
          detail: errText.slice(0, 320),
        })
      );
      continue;
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const rawText = (geminiJson.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('\n');

    try {
      parsedRaw = JSON.parse(rawText);
    } catch {
      parsedRaw = extractJsonObjectFromText(rawText);
    }

    if (parsedRaw && typeof parsedRaw === 'object') {
      usedModel = model;
      break;
    }

    console.warn(
      JSON.stringify({
        event: 'gemini_scan_parse_fallback',
        model,
        images_count: scanImages.length,
        duration_ms: Date.now() - attemptStartedAt,
      })
    );
  }

  if (!parsedRaw || !usedModel) {
    console.error(
      JSON.stringify({
        event: 'gemini_scan_all_models_failed',
        models_tried: candidateModels,
        images_count: scanImages.length,
        last_status: lastStatus,
        had_timeout: hadTimeout,
        had_quota: hadQuota,
        had_overload: hadOverload,
        duration_ms: Date.now() - startedAt,
      })
    );

    if (hadQuota && !hadOverload) {
      return jsonResponse(
        {
          error:
            'Le quota de lecture photo est temporairement atteint. Patiente une minute puis réessaie.',
        },
        429,
        corsHeaders
      );
    }
    if (hadOverload) {
      return jsonResponse(
        {
          error:
            'Le service de lecture photo est momentanément saturé. Réessaie dans quelques secondes.',
        },
        503,
        corsHeaders
      );
    }
    if (hadTimeout) {
      return jsonResponse(
        { error: 'La lecture de la carte prend trop de temps. Réessaie dans quelques instants.' },
        504,
        corsHeaders
      );
    }
    return jsonResponse(
      { error: 'Carte difficile à lire. Réessaie avec une photo mieux éclairée et bien à plat.' },
      502,
      corsHeaders
    );
  }

  const scorecard = normalizeScannedScorecard(parsedRaw);

  console.log(
    JSON.stringify({
      event: 'scorecard_scanned',
      model: usedModel,
      images_count: scanImages.length,
      duration_ms: Date.now() - startedAt,
      holes_played: scorecard.holes_played,
      players_detected: scorecard.players.length,
    })
  );

  return jsonResponse({ scorecard }, 200, corsHeaders);
}

async function handleLookupCourse(
  request: Request,
  env: ScanWorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await verifyUserSession(request, env);
  if (!auth.ok) {
    return jsonResponse({ error: auth.message }, auth.status, corsHeaders);
  }

  let body: { query?: string; city?: string | null };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Requête invalide.' }, 400, corsHeaders);
  }

  const rawQuery = body.query?.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120) ?? '';
  const rawCity = body.city?.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80) ?? '';

  if (rawQuery.length < 2) {
    return jsonResponse(
      { error: 'Saisis au moins 2 caractères pour rechercher un parcours.' },
      400,
      corsHeaders
    );
  }

  const startedAt = Date.now();
  let parsedRaw: unknown = null;
  let sources: CourseLookupSource[] = [];
  let usedModel: string | null = null;

  if (env.GEMINI_API_KEY) {
    const searchContext = rawCity
      ? `${rawQuery} (${rawCity})`
      : `${rawQuery} (privilégie le Québec / Canada si aucun pays ou région n'est précisé)`;

    const prompt = [
      'Tu es un assistant golf expert. Utilise Google Search pour trouver les vraies informations officielles du parcours de golf suivant :',
      `Recherche : "${searchContext}".`,
      '',
      'Réponds UNIQUEMENT avec un objet JSON valide (sans texte avant ni après) respectant exactement cette structure :',
      '{',
      '  "name": "Nom officiel complet du club / parcours",',
      '  "hole_count": 18,',
      '  "par_total": 72,',
      '  "course_rating": 70.4,',
      '  "slope_rating": 124,',
      '  "address": "Adresse postale (numéro + rue) ou null",',
      '  "city": "Ville, QC ou null",',
      '  "website_url": "https://... ou null",',
      '  "estimated_price": 75,',
      '  "summary": "Résumé court en français (1 à 2 phrases max, style du parcours) ou null",',
      '  "holes": [',
      '    { "hole_number": 1, "par": 4, "distance_yards": 380, "stroke_index": 7 }',
      '  ]',
      '}',
      '',
      'Règles strictes :',
      '- hole_count doit être 9 ou 18.',
      '- course_rating et slope_rating : prends les jalons réguliers / blancs (hommes) si plusieurs tertres existent, sinon null.',
      '- estimated_price : tarif moyen adulte 18T (ou 9T) en CAD si trouvé sur le web, sinon null.',
      '- holes : remplis les trous (hole_number, par, et distance_yards/stroke_index si trouvés) UNIQUEMENT si tu trouves la vraie carte de score du parcours sur Internet. Ne JAMAIS inventer les pars trou par trou : renvoie "holes": [] si la carte de score exacte est introuvable.',
    ].join('\n');

    const candidateModels = Array.from(
      new Set([
        env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
        'gemini-3.6-flash',
        'gemini-3.1-flash-lite',
        'gemini-3.8-flash',
      ])
    );

    for (const model of candidateModels) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            generationConfig: {
              temperature: 0.1,
            },
          }),
          signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        });

        if (!res.ok) {
          const errText = await res.text();
          console.warn(
            JSON.stringify({
              event: 'course_lookup_model_fallback',
              model,
              status: res.status,
              detail: errText.slice(0, 260),
            })
          );
          continue;
        }

        const geminiJson = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
            groundingMetadata?: {
              groundingChunks?: Array<{
                web?: { uri?: string; title?: string };
              }>;
            };
          }>;
        };

        const candidate = geminiJson.candidates?.[0];
        const rawText = (candidate?.content?.parts ?? [])
          .map((p) => p.text ?? '')
          .join('\n');
        const extracted = extractJsonObjectFromText(rawText);

        if (extracted && typeof extracted === 'object') {
          parsedRaw = extracted;
          usedModel = model;
          const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];
          sources = chunks
            .map((c) => ({
              title: c.web?.title ?? '',
              url: c.web?.uri ?? '',
            }))
            .filter((s) => Boolean(s.url));
          break;
        }
      } catch (err) {
        console.warn(
          JSON.stringify({
            event: 'course_lookup_network_error',
            model,
            detail: err instanceof Error ? err.message : 'network error',
          })
        );
      }
    }
  }

  const normalized = normalizeCourseLookupResult(parsedRaw, rawQuery, sources);

  // Enrichissement GPS systématique via géocodage (Nominatim / Google Maps)
  const geoCandidates = Array.from(
    new Set(
      [
        [normalized.name, normalized.address, normalized.city, 'Canada'].filter(Boolean).join(', '),
        [normalized.address, normalized.city, 'Québec, Canada'].filter(Boolean).join(', '),
        [normalized.name, normalized.city || rawCity, 'Québec, Canada'].filter(Boolean).join(', '),
        [rawQuery, rawCity, 'Québec, Canada'].filter(Boolean).join(', '),
      ].filter((q) => q.length >= 3)
    )
  );

  for (const q of geoCandidates) {
    const found = await geocodeSingleQuery(q, env);
    if (found) {
      normalized.latitude = found.latitude;
      normalized.longitude = found.longitude;
      if (!normalized.address && found.address) normalized.address = found.address;
      if (!normalized.city && found.city) normalized.city = found.city;
      break;
    }
  }

  if (!parsedRaw && normalized.latitude === null) {
    return jsonResponse(
      {
        error:
          "Impossible de trouver ce parcours automatiquement pour le moment. Précise la ville ou complète la fiche manuellement.",
      },
      404,
      corsHeaders
    );
  }

  console.log(
    JSON.stringify({
      event: 'course_looked_up',
      query: rawQuery,
      model: usedModel ?? 'geocode-only',
      duration_ms: Date.now() - startedAt,
      holes_found: normalized.holes.length,
      has_coords: normalized.latitude !== null,
      sources_count: normalized.sources.length,
    })
  );

  return jsonResponse({ course: normalized }, 200, corsHeaders);
}

async function handleLegacyGeocode(
  request: Request,
  url: URL,
  env: ScanWorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await verifyUserSession(request, env);
  if (!auth.ok) {
    return jsonResponse({ error: auth.message }, auth.status, corsHeaders);
  }

  const query = url.searchParams.get('q')?.trim().slice(0, 160);
  if (!query || query.length < 3) {
    return jsonResponse({ error: 'Saisis au moins 3 caractères pour la recherche.' }, 400, corsHeaders);
  }
  const found = await geocodeSingleQuery(query, env);
  return jsonResponse({ results: found ? [found] : [] }, 200, corsHeaders);
}

export default {
  async fetch(request: Request, env: ScanWorkerEnv): Promise<Response> {
    const corsHeaders = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'tee2beer-scan',
          auth_enforced: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
          scan_ready: Boolean(env.GEMINI_API_KEY),
          multi_photo: true,
        },
        200,
        corsHeaders
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/scan-scorecard') {
      return handleScanScorecard(request, env, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/api/geocode-course') {
      return handleGeocodeCourse(request, env, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/api/lookup-course') {
      return handleLookupCourse(request, env, corsHeaders);
    }

    if (request.method === 'GET' && url.pathname === '/api/geocode') {
      return handleLegacyGeocode(request, url, env, corsHeaders);
    }

    return jsonResponse({ error: 'Service introuvable.' }, 404, corsHeaders);
  },

  async scheduled(controller: ScheduledController, env: ScanWorkerEnv): Promise<void> {
    await pingSupabaseKeepAlive(env, {
      cron: controller.cron,
      scheduledTime: controller.scheduledTime,
    });
  },
};
