import { useState, type FormEvent } from 'react';
import { KeyRound, ShieldAlert } from 'lucide-react';
import type { Player } from '../../lib/database.types';

interface ForcePasswordChangeModalProps {
  player: Player;
  onSubmitPassword: (newPassword: string) => Promise<void>;
  onSignOut: () => void;
}

/**
 * Écran plein dédié affiché tant que player.must_change_password === true (sans overlay modal).
 * Met à jour le mot de passe Supabase Auth puis repasse must_change_password à false.
 */
export function ForcePasswordChangeModal({
  player,
  onSubmitPassword,
  onSignOut,
}: ForcePasswordChangeModalProps) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (password !== confirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitPassword(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de mettre à jour le mot de passe.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <section aria-labelledby="force-pwd-title" className="fun-card rounded-3xl p-6 sm:p-7">
        <div className="hero-beer flex h-13 w-13 items-center justify-center rounded-2xl text-slate-950 shadow-sm">
          <ShieldAlert className="h-6 w-6" />
        </div>

        <h1
          id="force-pwd-title"
          className="font-display mt-4 text-2xl font-extrabold text-[var(--color-ink)]"
        >
          Bienvenue, {player.display_name} !
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
          Première connexion détectée. Choisis ton mot de passe personnel pour entrer dans le club{' '}
          <span className="font-bold text-emerald-700">Tee2Beer</span>.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="block text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]"
            >
              Nouveau mot de passe
            </label>
            <input
              id="new-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8 caractères minimum"
              className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]"
            >
              Confirmer le mot de passe
            </label>
            <input
              id="confirm-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Répète le mot de passe"
              className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:bg-white"
            />
          </div>

          {error && (
            <p className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          <button
            id="force-pwd-submit"
            type="submit"
            disabled={submitting}
            className="hero-fairway flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-105 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            {submitting ? 'Mise à jour…' : 'Enregistrer mon mot de passe'}
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[44px] w-full rounded-2xl text-xs font-bold text-[var(--color-muted)] hover:bg-slate-100 hover:text-[var(--color-ink)]"
          >
            Se déconnecter
          </button>
        </form>
      </section>
    </main>
  );
}
