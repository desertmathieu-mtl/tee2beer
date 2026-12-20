import { useState, type FormEvent } from 'react';
import { Beer, Camera, Flame, Lock, Mail, MapPin, Sparkles, Trophy, UserPlus } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

interface LoginScreenProps {
  onEnterDemo: () => void;
}

export function LoginScreen({ onEnterDemo }: LoginScreenProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    setNotice(null);

    if (mode === 'signin') {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError(
          authErr.message === 'Invalid login credentials'
            ? 'Courriel ou mot de passe incorrect. Si c’est ta 1re visite, utilise « Activer mon compte ».'
            : authErr.message
        );
      }
    } else {
      if (password.length < 8) {
        setError('Choisis un mot de passe d’au moins 8 caractères.');
        setSubmitting(false);
        return;
      }
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (signUpErr) {
        setError(signUpErr.message);
      } else if (!data.session) {
        setNotice(
          'Compte créé ! Vérifie ta boîte courriel pour confirmer ton adresse, puis connecte-toi.'
        );
        setMode('signin');
      }
    }

    setSubmitting(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-10">
        {/* Panneau vitrine ludique (compact sur mobile, hero plein sur Desktop) */}
        <section className="hero-fairway relative overflow-hidden rounded-3xl p-6 text-white shadow-xl lg:col-span-6 lg:p-10">
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-amber-300/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 -left-10 h-48 w-48 rounded-full bg-emerald-300/20 blur-2xl" />

          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200 backdrop-blur-xs">
              <Beer className="h-3.5 w-3.5" />
              Les Golfeurs du dimanche
            </div>

            <div className="mt-4 flex items-center gap-3.5">
              <img
                src="/icon-192.png"
                alt="Logo Tee2Beer"
                width={56}
                height={56}
                className="h-14 w-14 shrink-0 rounded-2xl object-cover shadow-md ring-2 ring-amber-300/60"
              />
              <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
                Tee<span className="text-amber-300">2</span>Beer
              </h1>
            </div>

            <p className="mt-4 max-w-md text-sm leading-relaxed text-emerald-50 sm:text-base">
              Des fairways jusqu'à la terrasse du 19e trou : scanne tes cartes papier, suis ton
              index WHS et chambre tes potes avec les badges{' '}
              <strong className="text-amber-200">Bonus ↔ Malus</strong>.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2.5 text-xs">
              <div className="flex items-center gap-2 rounded-2xl bg-white/12 px-3 py-2.5 font-semibold backdrop-blur-xs">
                <Camera className="h-4 w-4 shrink-0 text-amber-300" />
                Scan IA de cartes
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-white/12 px-3 py-2.5 font-semibold backdrop-blur-xs">
                <Flame className="h-4 w-4 shrink-0 text-amber-300" />
                Remontada & Malus
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-white/12 px-3 py-2.5 font-semibold backdrop-blur-xs">
                <MapPin className="h-4 w-4 shrink-0 text-amber-300" />
                Carte GPS & Bières
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-white/12 px-3 py-2.5 font-semibold backdrop-blur-xs">
                <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
                Duels & Index WHS
              </div>
            </div>
          </div>
        </section>

        {/* Panneau connexion / activation */}
        <section className="mx-auto w-full max-w-md lg:col-span-6">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--color-hairline)] bg-white p-1.5 shadow-2xs">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setNotice(null);
              }}
              className={`min-h-[44px] rounded-xl text-xs font-extrabold transition ${
                mode === 'signin'
                  ? 'hero-fairway text-white shadow-sm'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setNotice(null);
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
                mode === 'signup'
                  ? 'hero-fairway text-white shadow-sm'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Activer mon compte
            </button>
          </div>

          <form onSubmit={handleSubmit} className="fun-card mt-3 space-y-4 rounded-3xl p-5 sm:p-6">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]"
              >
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
                  placeholder="desert.mathieu@gmail.com"
                  className="min-h-[46px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 py-3 pl-10 pr-3.5 text-sm text-[var(--color-ink)] transition focus:border-emerald-500 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]"
              >
                Mot de passe
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
                <input
                  id="login-password"
                  type="password"
                  required
                  minLength={mode === 'signup' ? 8 : undefined}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? '8 caractères minimum' : '••••••••'}
                  className="min-h-[46px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 py-3 pl-10 pr-3.5 text-sm text-[var(--color-ink)] transition focus:border-emerald-500 focus:bg-white"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                {notice}
              </div>
            )}

            <button
              id="login-submit"
              type="submit"
              disabled={submitting}
              className="hero-fairway flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting
                ? mode === 'signin'
                  ? 'Connexion…'
                  : 'Activation…'
                : mode === 'signin'
                  ? 'Se connecter au club'
                  : 'Activer et lier mon profil'}
            </button>
          </form>

          {!isSupabaseConfigured && (
            <div className="mt-4 rounded-3xl border border-amber-300 bg-amber-50/90 p-4 shadow-2xs">
              <div className="flex items-start gap-2.5">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="text-xs leading-relaxed text-amber-950">
                  <p className="font-bold">Mode aperçu disponible</p>
                  <p className="mt-0.5">
                    Explore les parties, la carte interactive, les badges Bonus/Malus et le scanner
                    sans connexion Supabase.
                  </p>
                </div>
              </div>
              <button
                id="enter-demo-btn"
                type="button"
                onClick={onEnterDemo}
                className="hero-beer mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-105 active:scale-[0.99]"
              >
                <Beer className="h-4 w-4" />
                Ouvrir l'aperçu démo (Les Golfeurs du dimanche)
              </button>
            </div>
          )}

          <p className="mt-5 text-center text-[11px] font-medium text-[var(--color-muted)]">
            Desktop & Mobile PWA • Calculs WHS & Badges côté serveur Supabase
          </p>
        </section>
      </div>
    </main>
  );
}
