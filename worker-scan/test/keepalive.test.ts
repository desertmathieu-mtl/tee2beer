import { describe, expect, it, vi } from 'vitest';
import { pingSupabaseKeepAlive } from '../src/keepalive';

describe('pingSupabaseKeepAlive', () => {
  it('envoie un GET léger sur PostgREST avec les en-têtes anon et retourne ok: true sur HTTP 200', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })
    );

    const res = await pingSupabaseKeepAlive(
      {
        SUPABASE_URL: 'https://example.supabase.co/',
        SUPABASE_ANON_KEY: 'sb_publishable_test_key',
      },
      { cron: '0 10 * * 1,4', scheduledTime: Date.UTC(2026, 11, 21, 10, 0, 0) },
      fetchMock
    );

    expect(res.ok).toBe(true);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.supabase.co/rest/v1/courses?select=id&limit=1');
    expect(init?.method).toBe('GET');
    expect(init?.headers).toMatchObject({
      apikey: 'sb_publishable_test_key',
      Authorization: 'Bearer sb_publishable_test_key',
    });
  });

  it('retourne skipped: true si SUPABASE_URL ou SUPABASE_ANON_KEY manque', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const res = await pingSupabaseKeepAlive({ SUPABASE_URL: '' }, undefined, fetchMock);
    expect(res.ok).toBe(false);
    expect(res.skipped).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('gère proprement une erreur réseau sans lever d’exception', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error('network down'));
    const res = await pingSupabaseKeepAlive(
      {
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_ANON_KEY: 'sb_publishable_test_key',
      },
      undefined,
      fetchMock
    );
    expect(res.ok).toBe(false);
    expect(res.error).toBe('network down');
  });
});
