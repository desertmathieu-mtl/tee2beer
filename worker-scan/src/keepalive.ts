export interface KeepAliveEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

export interface KeepAliveResult {
  ok: boolean;
  skipped?: boolean;
  status?: number;
  durationMs: number;
  error?: string;
}

const KEEPALIVE_TIMEOUT_MS = 10_000;

/**
 * Effectue une requête légère PostgREST/PostgreSQL pour éviter la mise en pause
 * automatique du plan gratuit Supabase après 7 jours d'inactivité.
 * Retourne [] (2 octets) grâce à la RLS sans exposer aucune donnée.
 */
export async function pingSupabaseKeepAlive(
  env: KeepAliveEnv,
  meta?: { cron?: string; scheduledTime?: number },
  fetchImpl: typeof fetch = fetch
): Promise<KeepAliveResult> {
  const startedAt = Date.now();
  const baseUrl = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = env.SUPABASE_ANON_KEY?.trim();

  if (!baseUrl || !anonKey) {
    const result: KeepAliveResult = {
      ok: false,
      skipped: true,
      durationMs: Date.now() - startedAt,
      error: 'SUPABASE_URL or SUPABASE_ANON_KEY missing',
    };
    console.warn(
      JSON.stringify({
        event: 'supabase_keepalive_ping',
        ...result,
        cron: meta?.cron ?? null,
      })
    );
    return result;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), KEEPALIVE_TIMEOUT_MS);

  try {
    const response = await fetchImpl(`${baseUrl}/rest/v1/courses?select=id&limit=1`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    // Consomme le corps (2 octets) pour libérer proprement la connexion Workers
    await response.text().catch(() => '');

    const result: KeepAliveResult = {
      ok: response.ok,
      status: response.status,
      durationMs: Date.now() - startedAt,
    };

    const payload = JSON.stringify({
      event: 'supabase_keepalive_ping',
      ...result,
      cron: meta?.cron ?? null,
      scheduled_time: meta?.scheduledTime ? new Date(meta.scheduledTime).toISOString() : null,
    });

    if (response.ok) {
      console.log(payload);
    } else {
      console.error(payload);
    }

    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    const result: KeepAliveResult = {
      ok: false,
      durationMs: Date.now() - startedAt,
      error: message,
    };
    console.error(
      JSON.stringify({
        event: 'supabase_keepalive_ping',
        ...result,
        cron: meta?.cron ?? null,
        scheduled_time: meta?.scheduledTime ? new Date(meta.scheduledTime).toISOString() : null,
      })
    );
    return result;
  } finally {
    clearTimeout(timer);
  }
}
