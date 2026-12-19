import { useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, LogOut, Shield, UserPlus, Users } from 'lucide-react';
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
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-fairway)]">
          Compte & Club
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-ink)]">
          Profil
        </h1>
      </header>

      {/* Carte joueur */}
      <div className="flex items-center gap-3.5 rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs">
        <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-fairway)] font-display text-lg font-bold text-white">
          {getInitials(currentPlayer.display_name)}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold text-[var(--color-ink)]">
            {currentPlayer.display_name}
          </h2>
          <p className="truncate text-xs text-[var(--color-muted)]">
            {currentPlayer.email ?? 'Profil invité'}
          </p>
        </div>
        <button
          id="sign-out-btn"
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-clay)]/25 px-3 py-2 text-xs font-semibold text-[var(--color-clay)] hover:bg-[var(--color-clay-soft)]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Quitter
        </button>
      </div>

      {/* Gestion du groupe */}
      {activeGroup && (
        <div className="space-y-3 rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--color-fairway)]" />
              <h2 className="text-sm font-bold text-[var(--color-ink)]">Mon groupe</h2>
            </div>

            {groups.length > 1 && (
              <select
                value={activeGroup.id}
                onChange={(e) => onSelectGroup(e.target.value)}
                className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)] px-2.5 py-1 text-xs font-semibold"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-[var(--color-linen)]/80 px-3.5 py-3">
            <div>
              <p className="text-sm font-bold text-[var(--color-ink)]">{activeGroup.name}</p>
              <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                Code d'invitation :{' '}
                <span className="score-mono font-bold tracking-wider text-[var(--color-fairway)]">
                  {activeGroup.invite_code}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[var(--color-ink)] shadow-2xs hover:bg-[var(--color-fairway-soft)]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--color-fairway)]" />
                  Copié
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copier
                </>
              )}
            </button>
          </div>

          {/* Liste des membres */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              Membres ({members.length})
            </p>
            <div className="divide-y divide-[var(--color-hairline)]/60 rounded-2xl border border-[var(--color-hairline)]/80">
              {members.map((m) => (
                <div
                  key={m.player_id}
                  className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[var(--color-ink)]">
                      {m.player?.display_name ?? 'Membre'}
                    </span>
                    {m.player?.email && (
                      <p className="text-[10px] text-[var(--color-muted)]">{m.player.email}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {m.player?.is_guest && (
                      <span className="rounded-full bg-[var(--color-linen)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-muted)]">
                        Invité
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        m.role === 'owner'
                          ? 'bg-[var(--color-fairway-soft)] text-[var(--color-fairway)]'
                          : 'bg-[var(--color-linen)] text-[var(--color-muted)]'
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
          <form onSubmit={handleJoinGroup} className="flex gap-2 pt-1">
            <input
              type="text"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
              placeholder="Rejoindre avec un code…"
              className="score-mono flex-1 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2 text-xs font-semibold uppercase outline-none focus:border-[var(--color-fairway)] focus:bg-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--color-ink)] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Rejoindre
            </button>
          </form>
          {joinStatus && (
            <p
              className={`text-xs font-medium ${
                joinStatus.kind === 'ok'
                  ? 'text-[var(--color-fairway)]'
                  : 'text-[var(--color-clay)]'
              }`}
            >
              {joinStatus.text}
            </p>
          )}
        </div>
      )}

      {/* Changement de mot de passe */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-3 rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[var(--color-fairway)]" />
          <h2 className="text-sm font-bold text-[var(--color-ink)]">Mot de passe</h2>
        </div>

        <input
          type="password"
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Nouveau mot de passe (8 car. min.)"
          className="w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-fairway)] focus:bg-white"
        />
        <input
          type="password"
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Confirmer le mot de passe"
          className="w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-fairway)] focus:bg-white"
        />

        {pwdStatus && (
          <p
            className={`text-xs font-medium ${
              pwdStatus.kind === 'ok'
                ? 'text-[var(--color-fairway)]'
                : 'text-[var(--color-clay)]'
            }`}
          >
            {pwdStatus.text}
          </p>
        )}

        <button
          type="submit"
          disabled={updatingPwd}
          className="w-full rounded-xl bg-[var(--color-fairway)] py-2.5 text-xs font-semibold text-white hover:bg-[var(--color-fairway-dark)] disabled:opacity-60"
        >
          {updatingPwd ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
        </button>

        {isDemo && onTestFirstLoginModal && (
          <button
            type="button"
            onClick={onTestFirstLoginModal}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--color-amber)]/40 bg-[var(--color-amber-soft)]/70 py-2 text-xs font-semibold text-[#9e5d06]"
          >
            <Shield className="h-3.5 w-3.5" />
            Tester le blocage 1re connexion (must_change_password)
          </button>
        )}
      </form>
    </section>
  );
}
