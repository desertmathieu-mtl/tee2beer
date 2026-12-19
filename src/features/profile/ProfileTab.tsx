import { useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, LogOut, Shield, Smartphone, UserPlus, Users } from 'lucide-react';
import type { Group, GroupMember, Player } from '../../lib/database.types';
import { getInitials } from '../../lib/format';
import { supabase } from '../../lib/supabase';

interface ProfileTabProps {
  currentPlayer: Player;
  activeGroup: Group | null;
  groups: Group[];
  members: GroupMember[];
  isDemo: boolean;
  onSelectGroup: (groupId: string) => void;
  onJoinGroup: (inviteCode: string) => Promise<void>;
  onSignOut: () => void;
  onTestFirstLoginModal?: () => void;
}

export function ProfileTab({
  currentPlayer,
  activeGroup,
  groups,
  members,
  isDemo,
  onSelectGroup,
  onJoinGroup,
  onSignOut,
  onTestFirstLoginModal,
}: ProfileTabProps) {
  const [copied, setCopied] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdStatus, setPwdStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [updatingPwd, setUpdatingPwd] = useState(false);

  const [inviteInput, setInviteInput] = useState('');
  const [joinStatus, setJoinStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function handleCopyInvite() {
    if (!activeGroup) return;
    try {
      await navigator.clipboard.writeText(activeGroup.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API indisponible
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwdStatus(null);
    if (newPassword.length < 8) {
      setPwdStatus({ kind: 'err', text: '8 caractères minimum.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdStatus({ kind: 'err', text: 'Les mots de passe ne correspondent pas.' });
      return;
    }

    if (isDemo || !supabase) {
      setPwdStatus({ kind: 'ok', text: 'Mot de passe mis à jour (mode démo).' });
      setNewPassword('');
      setConfirmPassword('');
      return;
    }

    setUpdatingPwd(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setUpdatingPwd(false);
    if (error) {
      setPwdStatus({ kind: 'err', text: error.message });
    } else {
      setPwdStatus({ kind: 'ok', text: 'Mot de passe modifié avec succès.' });
      setNewPassword('');
      setConfirmPassword('');
    }
  }

  async function handleJoinGroup(e: FormEvent) {
    e.preventDefault();
    setJoinStatus(null);
    if (!inviteInput.trim()) return;
    try {
      await onJoinGroup(inviteInput.trim());
      setJoinStatus({ kind: 'ok', text: 'Groupe rejoint !' });
      setInviteInput('');
    } catch (err) {
      setJoinStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : "Code d'invitation invalide.",
      });
    }
  }

  return (
    <section className="space-y-5">
      {/* Bannière joueur */}
      <header className="hero-fairway relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6">
        <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="hero-beer flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-extrabold text-slate-950 shadow-sm">
              {getInitials(currentPlayer.display_name)}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
                Membre du club
              </p>
              <h1 className="font-display truncate text-2xl font-extrabold tracking-tight sm:text-3xl">
                {currentPlayer.display_name}
              </h1>
              <p className="truncate text-xs font-medium text-emerald-50">
                {currentPlayer.email ?? 'Profil invité'}
              </p>
            </div>
          </div>

          <button
            id="sign-out-btn"
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white/15 px-4 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-rose-500"
          >
            <LogOut className="h-4 w-4" />
            Se déconnecter
          </button>
        </div>
      </header>

      {/* Grille 2 colonnes sur Desktop */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Gestion du groupe */}
        {activeGroup && (
          <div className="fun-card space-y-4 rounded-3xl p-4 sm:p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-emerald-600" />
                <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                  Mon groupe
                </h2>
              </div>

              {groups.length > 1 && (
                <select
                  aria-label="Sélectionner un groupe"
                  value={activeGroup.id}
                  onChange={(e) => onSelectGroup(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)] px-3 py-1.5 text-xs font-bold"
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--color-linen)] px-4 py-3.5">
              <div className="min-w-0">
                <p className="truncate font-display text-base font-extrabold text-[var(--color-ink)]">
                  {activeGroup.name}
                </p>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Code d'invitation :{' '}
                  <span className="score-mono rounded-md bg-white px-2 py-0.5 font-extrabold tracking-wider text-emerald-700">
                    {activeGroup.invite_code}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs ring-1 ring-slate-200 transition hover:bg-emerald-50 hover:text-emerald-800"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    Copié
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-emerald-600" />
                    Copier le code
                  </>
                )}
              </button>
            </div>

            {/* Membres */}
            <div>
              <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Membres ({members.length})
              </p>
              <div className="divide-y divide-[var(--color-hairline)]/60 rounded-2xl border border-[var(--color-hairline)]">
                {members.map((m) => (
                  <div
                    key={m.player_id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 font-display text-xs font-extrabold text-emerald-800">
                        {getInitials(m.player?.display_name ?? 'M')}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[var(--color-ink)]">
                          {m.player?.display_name ?? 'Membre'}
                        </p>
                        {m.player?.email && (
                          <p className="truncate text-[11px] text-[var(--color-muted)]">
                            {m.player.email}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {m.player?.is_guest && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          Invité
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          m.role === 'owner'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {m.role === 'owner' ? 'Owner' : 'Membre'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Rejoindre un autre groupe */}
            <form onSubmit={handleJoinGroup} className="flex flex-wrap gap-2 pt-1">
              <label htmlFor="join-group-code" className="sr-only">
                Code d'invitation d'un groupe
              </label>
              <input
                id="join-group-code"
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                placeholder="Rejoindre avec un code…"
                className="score-mono min-h-[44px] min-w-[160px] flex-1 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3 py-2 text-xs font-bold uppercase focus:border-emerald-500 focus:bg-white"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white transition hover:bg-slate-800"
              >
                <UserPlus className="h-4 w-4" />
                Rejoindre
              </button>
            </form>
            {joinStatus && (
              <p
                className={`text-xs font-bold ${
                  joinStatus.kind === 'ok' ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {joinStatus.text}
              </p>
            )}
          </div>
        )}

        {/* Sécurité + PWA */}
        <div className="space-y-4 lg:col-span-5">
          <form onSubmit={handleChangePassword} className="fun-card space-y-3 rounded-3xl p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-emerald-600" />
              <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                Mot de passe
              </h2>
            </div>

            <div>
              <label
                htmlFor="profile-new-pwd"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]"
              >
                Nouveau mot de passe
              </label>
              <input
                id="profile-new-pwd"
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="8 caractères minimum"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="profile-confirm-pwd"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]"
              >
                Confirmer
              </label>
              <input
                id="profile-confirm-pwd"
                type="password"
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Répète le mot de passe"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:bg-white"
              />
            </div>

            {pwdStatus && (
              <p
                className={`text-xs font-bold ${
                  pwdStatus.kind === 'ok' ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {pwdStatus.text}
              </p>
            )}

            <button
              type="submit"
              disabled={updatingPwd}
              className="hero-fairway min-h-[46px] w-full rounded-2xl text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
            >
              {updatingPwd ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
            </button>

            {isDemo && onTestFirstLoginModal && (
              <button
                type="button"
                onClick={onTestFirstLoginModal}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Shield className="h-4 w-4 text-amber-600" />
                Tester l'écran 1re connexion (must_change_password)
              </button>
            )}
          </form>

          <div className="fun-card rounded-3xl p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="text-xs leading-relaxed text-[var(--color-muted)]">
                <p className="font-bold text-[var(--color-ink)]">Application installable (PWA)</p>
                <p className="mt-0.5">
                  Ajoute Tee2Beer sur l'écran d'accueil de ton téléphone ou de ton ordinateur pour
                  un accès plein écran. Les scores et classements sont toujours récupérés à jour
                  depuis Supabase.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
