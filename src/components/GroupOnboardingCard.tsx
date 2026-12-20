import { useState, type FormEvent } from 'react';
import { Plus, UserPlus } from 'lucide-react';
import { APP_ICONS } from '../lib/iconRegistry';

const Users = APP_ICONS.groups;
import type { Group } from '../lib/database.types';

interface GroupOnboardingCardProps {
  playerName: string;
  onJoinGroup: (inviteCode: string) => Promise<void>;
  onCreateGroup: (name: string) => Promise<Group>;
}

/**
 * Écran d'accueil inline (zéro modale) affiché à un nouveau joueur qui a créé son compte
 * sans saisir de code de groupe, pour créer ou rejoindre son premier groupe en un instant.
 */
export function GroupOnboardingCard({
  playerName,
  onJoinGroup,
  onCreateGroup,
}: GroupOnboardingCardProps) {
  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  const [groupName, setGroupName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    setJoinErr(null);
    if (!inviteCode.trim()) return;
    setJoining(true);
    try {
      await onJoinGroup(inviteCode.trim());
    } catch (err) {
      setJoinErr(err instanceof Error ? err.message : "Code d'invitation invalide.");
    } finally {
      setJoining(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setCreateErr(null);
    if (groupName.trim().length < 2) {
      setCreateErr('Indique un nom de groupe (2 caractères minimum).');
      return;
    }
    setCreating(true);
    try {
      await onCreateGroup(groupName.trim());
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Impossible de créer le groupe.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <header className="hero-fairway relative overflow-hidden rounded-3xl p-6 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex items-center gap-3.5">
          <img
            src="/icon-192.png"
            alt="Logo Tee2Beer"
            width={52}
            height={52}
            className="h-13 w-13 shrink-0 rounded-2xl object-cover shadow-md ring-2 ring-amber-300/60"
          />
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
              Bienvenue sur Tee2Beer
            </p>
            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Salut {playerName} !
            </h1>
            <p className="mt-0.5 text-xs text-emerald-50 sm:text-sm">
              Rejoins le groupe de tes amis avec un code d’invitation ou crée ton propre club pour
              démarrer.
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <form onSubmit={handleJoin} className="fun-card space-y-3 rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-emerald-600" />
            <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Rejoindre un groupe
            </h2>
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            Saisis le code partagé par le propriétaire d’un groupe existant.
          </p>
          <input
            type="text"
            required
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="Ex. ABC12345"
            className="score-mono min-h-[46px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3.5 py-2.5 text-sm font-bold uppercase focus:border-emerald-500 focus:bg-white"
          />
          {joinErr && <p className="text-xs font-bold text-rose-700">{joinErr}</p>}
          <button
            type="submit"
            disabled={joining}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 text-xs font-extrabold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            {joining ? 'Connexion au groupe…' : 'Rejoindre ce groupe'}
          </button>
        </form>

        <form onSubmit={handleCreate} className="fun-card space-y-3 rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-amber-500" />
            <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Créer mon premier groupe
            </h2>
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            Un code d’invitation unique sera généré automatiquement pour inviter tes partenaires.
          </p>
          <input
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Ex. Les Golfeurs du samedi"
            className="min-h-[46px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-500 focus:bg-white"
          />
          {createErr && <p className="text-xs font-bold text-rose-700">{createErr}</p>}
          <button
            type="submit"
            disabled={creating}
            className="hero-fairway inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {creating ? 'Création…' : 'Créer le groupe'}
          </button>
        </form>
      </div>
    </section>
  );
}
