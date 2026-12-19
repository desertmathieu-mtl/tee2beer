import { useState, type FormEvent } from 'react';
import { Beer, Flag, Lock, Mail, Sparkles } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

interface LoginScreenProps {
  onEnterDemo: () => void;
}

export function LoginScreen({ onEnterDemo }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setError(
        "Supabase n'est pas encore configuré (.env.local). Utilise l'aperçu démo ci-dessous ou ajoute VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY."
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authErr) {
      setError(
        authErr.message === 'Invalid login credentials'
          ? 'Courriel ou mot de passe incorrect.'
          : authErr.message
      );
    }
    setSubmitting(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[460px] flex-col justify-between px-5 py-10">
      <div className="pt-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-fairway)] text-white shadow-sm">
            <Flag className="h-6 w-6 text-[var(--color-amber)]" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--color-ink)]">
              Tee2Beer
            </h1>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-muted)]">
              Les Golfeurs du dimanche
            </p>
          </div>
        </div>

        <p className="mt-5 text-[15px] leading-relaxed text-[var(--color-muted)]">
          Scanne ta carte de score, suis l'index WHS du groupe, débloque les badges{' '}
          <span className="font-semibold text-[var(--color-ink)]">Remontada</span> et note la bière
          du 19e trou.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-7 space-y-4 rounded-3xl border border-[var(--color-hairline)] bg-white p-5 shadow-xs"
        >
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              Courriel
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="mathieu@exemple.com"
                className="w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 py-3 pl-10 pr-3.5 text-sm text-[var(--color-ink)] outline-none transition focus:border-[var(--color-fairway)] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              Mot de passe
            </label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 py-3 pl-10 pr-3.5 text-sm text-[var(--color-ink)] outline-none transition focus:border-[var(--color-fairway)] focus:bg-white"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-[var(--color-clay)]/25 bg-[var(--color-clay-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-clay)]">
              {error}
            </div>
          )}

          <button
            id="login-submit"
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-fairway)] py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--color-fairway-dark)] active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

        {!isSupabaseConfigured && (
          <div className="mt-4 rounded-2xl border border-[var(--color-amber)]/35 bg-[var(--color-amber-soft)]/70 p-4">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-amber)]" />
              <div className="text-xs leading-relaxed text-[#704204]">
                <p className="font-semibold">Base Supabase non encore reliée</p>
                <p className="mt-0.5">
                  Ajoute <code className="rounded bg-white/70 px-1">VITE_SUPABASE_URL</code> et{' '}
                  <code className="rounded bg-white/70 px-1">VITE_SUPABASE_ANON_KEY</code> dans{' '}
                  <code className="rounded bg-white/70 px-1">.env.local</code>, ou explore la V1 dès
                  maintenant en mode démo.
                </p>
              </div>
            </div>
            <button
              id="enter-demo-btn"
              type="button"
              onClick={onEnterDemo}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] py-2.5 text-xs font-semibold text-white transition hover:bg-black active:scale-[0.99]"
            >
              <Beer className="h-4 w-4 text-[var(--color-amber)]" />
              Ouvrir l'aperçu démo (Les Golfeurs du dimanche)
            </button>
          </div>
        )}
      </div>

      <footer className="pt-8 text-center text-[11px] text-[var(--color-muted)]">
        PWA Mobile-First • Calculs WHS & Badges côté serveur Supabase
      </footer>
    </main>
  );
}
