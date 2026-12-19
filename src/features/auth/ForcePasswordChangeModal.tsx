import { useState, type FormEvent } from 'react';
import { KeyRound, ShieldAlert } from 'lucide-react';
import type { Player } from '../../lib/database.types';

interface ForcePasswordChangeModalProps {
  player: Player;
  onSubmitPassword: (newPassword: string) => Promise<void>;
  onSignOut: () => void;
}

/**
 * Écran bloquant affiché exclusivement tant que player.must_change_password === true.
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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pwd-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/75 px-5 backdrop-blur-xs"
    >
      <div className="w-full max-w-[400px] rounded-3xl border border-[var(--color-hairline)] bg-white p-6 shadow-xl">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-amber-soft)] text-[var(--color-amber)]">
          <ShieldAlert className="h-6 w-6" />
        </div>

        <h1
          id="force-pwd-title"
          className="font-display mt-4 text-2xl font-bold text-[var(--color-ink)]"
        >
          Bienvenue, {player.display_name}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
          Première connexion détectée. Choisis ton mot de passe personnel pour accéder au club{' '}
          <span className="font-semibold text-[var(--color-ink)]">Tee2Beer</span>.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label
              htmlFor="new-password"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]"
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
              className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-fairway)] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]"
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
              className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-fairway)] focus:bg-white"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[var(--color-clay-soft)] px-3 py-2 text-xs font-medium text-[var(--color-clay)]">
              {error}
            </p>
          )}

          <button
            id="force-pwd-submit"
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-fairway)] py-3 text-sm font-semibold text-white transition hover:bg-[var(--color-fairway-dark)] disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            {submitting ? 'Mise à jour…' : 'Enregistrer mon mot de passe'}
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full py-2 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)]"
          >
            Se déconnecter
          </button>
        </form>
      </div>
    </div>
  );
}
