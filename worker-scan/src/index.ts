import { normalizeScannedScorecard } from './schema';

interface ScanWorkerEnv extends Env {
  GEMINI_API_KEY: string;
  GOOGLE_MAPS_API_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

const MAX_IMAGE_BASE64_BYTES = 8 * 1024 * 1024; // 8 Mo max

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    course_name: { type: 'STRING', nullable: true },
    course_address: { type: 'STRING', nullable: true, description: 'Adresse postale du club si visible sur la carte' },
    course_city: { type: 'STRING', nullable: true, description: 'Ville / municipalité du club si visible' },
    course_website: { type: 'STRING', nullable: true, description: 'Site web du club si imprimé sur la carte' },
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

function buildCorsHeaders(request: Request, env: ScanWorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allowOrigin =
    allowed.length === 0 || allowed.includes('*')
      ? '*'
      : allowed.includes(origin)
        ? origin
        : allowed[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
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
      ...corsHeaders,
    },
  });
}

async function verifySupabaseJwtIfConfigured(
  request: Request,
  env: ScanWorkerEnv
): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return true;
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return false;

  const verifyRes = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      apikey: env.SUPABASE_ANON_KEY,
    },
  });
  return verifyRes.ok;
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
    const gUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    gUrl.searchParams.set('address', query);
    gUrl.searchParams.set('key', env.GOOGLE_MAPS_API_KEY);
    const gRes = await fetch(gUrl.toString());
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
  }

  const nominatimUrl = new URL('https://nominatim.openstreetmap.org/search');
  nominatimUrl.searchParams.set('q', query);
  nominatimUrl.searchParams.set('format', 'json');
  nominatimUrl.searchParams.set('addressdetails', '1');
  nominatimUrl.searchParams.set('limit', '1');

  const res = await fetch(nominatimUrl.toString(), {
    headers: {
      'User-Agent': 'Tee2Beer-Golf-PWA/1.0 (https://tee2beer.pages.dev)',
      Accept: 'application/json',
    },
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
}

async function handleGeocodeCourse(
  request: Request,
  env: ScanWorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const authorized = await verifySupabaseJwtIfConfigured(request, env);
  if (!authorized) {
    return jsonResponse({ error: 'Authentification requise.' }, 401, corsHeaders);
  }

  let body: { name?: string; address?: string | null; city?: string | null };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Corps JSON invalide.' }, 400, corsHeaders);
  }

  const name = body.name?.trim() ?? '';
  const address = body.address?.trim() ?? '';
  const city = body.city?.trim() ?? '';

  if (!name && !address) {
    return jsonResponse({ error: 'Nom ou adresse du parcours requis.' }, 400, corsHeaders);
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
  if (!env.GEMINI_API_KEY) {
    return jsonResponse(
      { error: 'GEMINI_API_KEY manquant sur le Worker Cloudflare.' },
      500,
      corsHeaders
    );
  }

  const authorized = await verifySupabaseJwtIfConfigured(request, env);
  if (!authorized) {
    return jsonResponse({ error: 'Authentification requise.' }, 401, corsHeaders);
  }

  const contentLength = Number(request.headers.get('Content-Length') ?? '0');
  if (contentLength > MAX_IMAGE_BASE64_BYTES + 65536) {
    return jsonResponse({ error: 'Image trop volumineuse (max 8 Mo).' }, 413, corsHeaders);
  }

  let body: {
    image_base64?: string;
    mime_type?: string;
    known_players?: string[];
    known_courses?: string[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Corps JSON invalide.' }, 400, corsHeaders);
  }

  if (!body.image_base64 || typeof body.image_base64 !== 'string') {
    return jsonResponse({ error: 'Champ image_base64 requis.' }, 400, corsHeaders);
  }
  if (body.image_base64.length > MAX_IMAGE_BASE64_BYTES) {
    return jsonResponse({ error: 'Image encodée trop volumineuse.' }, 413, corsHeaders);
  }

  const mimeType =
    typeof body.mime_type === 'string' && body.mime_type.startsWith('image/')
      ? body.mime_type
      : 'image/jpeg';

  const knownPlayersHint =
    Array.isArray(body.known_players) && body.known_players.length > 0
      ? `Joueurs habituels du groupe : ${body.known_players.join(', ')}.`
      : '';
  const knownCoursesHint =
    Array.isArray(body.known_courses) && body.known_courses.length > 0
      ? `Parcours connus du groupe : ${body.known_courses.join(', ')}.`
      : '';

  const prompt = [
    'Tu es un expert en lecture OCR de cartes de score de golf (Québec / francophone / anglophone).',
    'Extrais fidèlement toutes les informations visibles sur cette photo de carte de score :',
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
    knownPlayersHint,
    knownCoursesHint,
  ]
    .filter(Boolean)
    .join('\n');

  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const startedAt = Date.now();
  const geminiRes = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: body.image_base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: GEMINI_RESPONSE_SCHEMA,
      },
    }),
  });

  if (!geminiRes.ok) {
    const errText = await geminiRes.text();
    let apiMessage = '';
    try {
      const parsedErr = JSON.parse(errText) as { error?: { message?: string } };
      apiMessage = parsedErr.error?.message?.trim() ?? '';
    } catch {
      apiMessage = '';
    }
    console.error(
      JSON.stringify({
        event: 'gemini_scan_error',
        model,
        status: geminiRes.status,
        duration_ms: Date.now() - startedAt,
        detail: errText.slice(0, 400),
      })
    );
    return jsonResponse(
      {
        error: apiMessage
          ? `Gemini API indisponible (HTTP ${geminiRes.status}) : ${apiMessage.slice(0, 180)}`
          : `Gemini API indisponible (HTTP ${geminiRes.status}).`,
      },
      502,
      corsHeaders
    );
  }

  const geminiJson = (await geminiRes.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawText);
  } catch {
    return jsonResponse(
      { error: 'Réponse IA non structurée. Réessaie avec une photo mieux éclairée.' },
      502,
      corsHeaders
    );
  }

  const scorecard = normalizeScannedScorecard(parsedRaw);

  console.log(
    JSON.stringify({
      event: 'scorecard_scanned',
      model,
      duration_ms: Date.now() - startedAt,
      holes_played: scorecard.holes_played,
      players_detected: scorecard.players.length,
    })
  );

  return jsonResponse({ scorecard }, 200, corsHeaders);
}

async function handleLegacyGeocode(
  url: URL,
  env: ScanWorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const query = url.searchParams.get('q')?.trim();
  if (!query || query.length < 3) {
    return jsonResponse({ error: 'Paramètre q requis (min 3 caractères).' }, 400, corsHeaders);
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
          model: env.GEMINI_MODEL,
          gemini_configured: Boolean(env.GEMINI_API_KEY),
          geocode_provider: env.GOOGLE_MAPS_API_KEY ? 'google' : 'nominatim',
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

    if (request.method === 'GET' && url.pathname === '/api/geocode') {
      return handleLegacyGeocode(url, env, corsHeaders);
    }

    return jsonResponse({ error: 'Route introuvable.' }, 404, corsHeaders);
  },
} satisfies ExportedHandler<ScanWorkerEnv>;
