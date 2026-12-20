import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  KeyRound,
  LogOut,
  Palette,
  Plus,
  Shield,
  Smartphone,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { APP_ICONS } from '../../lib/iconRegistry';

const { groups: Users } = APP_ICONS;
import type {
  ClubDistances,
  Group,
  GroupMember,
  HeadToHeadDuel,
  Player,
  PlayerStat,
  ProfileSection,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
} from '../../lib/database.types';
import {
  AVATAR_SYMBOLS,
  AVATAR_THEMES,
  type PlayerAvatarConfig,
} from '../../lib/avatar';
import { formatAuthErrorFr, getInitials } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { PlayerAvatar } from '../../components/PlayerAvatar';
import { HandicapRingBadge, PlayerProfileView } from './PlayerProfileView';

interface ProfileTabProps {
  section: ProfileSection;
  onChangeSection: (next: ProfileSection) => void;
  currentPlayer: Player;
  avatarConfig: PlayerAvatarConfig;
  activeGroup: Group | null;
  groups: Group[];
  members: GroupMember[];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  roundScores: RoundScore[];
  roundBadges: RoundBadge[];
  playerStats: PlayerStat[];
  playersById: Record<string, Player>;
  duelsBySeason: Record<number, HeadToHeadDuel[]>;
  isDemo: boolean;
  onLoadSeasonDerived: (groupId: string, seasonYear: number) => Promise<void>;
  onSelectGroup: (groupId: string) => void;
  onJoinGroup: (inviteCode: string) => Promise<void>;
  onCreateGroup: (name: string) => Promise<Group>;
  onAddGuestToGroup: (displayName: string) => Promise<void>;
  onRemoveMemberFromGroup: (groupId: string, playerId: string) => Promise<void>;
  onLeaveGroup: (groupId: string) => Promise<void>;
  onSaveClubDistances: (next: ClubDistances) => Promise<{ persistedToServer: boolean }>;
  onUpdateMyProfile: (payload: {
    displayName: string;
    avatar: PlayerAvatarConfig;
  }) => Promise<void>;
  onSelectPlayer: (playerId: string) => void;
  onTestFirstLoginModal?: () => void;
}

const SECTION_META: Record<
  ProfileSection,
  { label: string; eyebrow: string; subtitle: string }
> = {
  golfer: {
    label: 'Golfeur',
    eyebrow: 'Espace Golfeur',
    subtitle: 'Statistiques, badges ronds, distances de clubs & duels',
  },
  groups: {
    label: 'Mes groupes',
    eyebrow: 'Mes groupes',
    subtitle: 'Bascule de groupe, création, codes d’invitation & membres',
  },
  account: {
    label: 'Mon profil',
    eyebrow: 'Mon profil',
    subtitle: 'Avatar personnalisé, nom d’affichage & sécurité du compte',
  },
};

export function ProfileTab({
  section,
  onChangeSection,
  currentPlayer,
  avatarConfig,
  activeGroup,
  groups,
  members,
  rounds,
  roundPlayers,
  roundScores,
  roundBadges,
  playerStats,
  playersById,
  duelsBySeason,
  isDemo,
  onLoadSeasonDerived,
  onSelectGroup,
  onJoinGroup,
  onCreateGroup,
  onAddGuestToGroup,
  onRemoveMemberFromGroup,
  onLeaveGroup,
  onSaveClubDistances,
  onUpdateMyProfile,
  onSelectPlayer,
  onTestFirstLoginModal,
}: ProfileTabProps) {
  // États "Mon profil" (avatar + nom + mot de passe)
  const [displayNameDraft, setDisplayNameDraft] = useState(currentPlayer.display_name);
  const [avatarDraft, setAvatarDraft] = useState<PlayerAvatarConfig>(avatarConfig);
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountStatus, setAccountStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdStatus, setPwdStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [updatingPwd, setUpdatingPwd] = useState(false);

  // États "Mes groupes"
  const [copiedGroupId, setCopiedGroupId] = useState<string | null>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [createGroupStatus, setCreateGroupStatus] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [inviteInput, setInviteInput] = useState('');
  const [joinStatus, setJoinStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [guestName, setGuestName] = useState('');
  const [addingGuest, setAddingGuest] = useState(false);
  const [guestStatus, setGuestStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [confirmLeaveGroupId, setConfirmLeaveGroupId] = useState<string | null>(null);
  const [leavingGroupId, setLeavingGroupId] = useState<string | null>(null);
  const [leaveGroupStatus, setLeaveGroupStatus] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [confirmRemovePlayerId, setConfirmRemovePlayerId] = useState<string | null>(null);
  const [removingPlayerId, setRemovingPlayerId] = useState<string | null>(null);
  const [memberActionStatus, setMemberActionStatus] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    setDisplayNameDraft(currentPlayer.display_name);
  }, [currentPlayer.display_name]);

  useEffect(() => {
    setAvatarDraft(avatarConfig);
  }, [avatarConfig]);

  const isCurrentUserOwner = members.some(
    (m) => m.player_id === currentPlayer.id && m.role === 'owner'
  );

  const overallStat =
    playerStats.find((st) => st.player_id === currentPlayer.id && st.season_year === 0) ?? null;

  async function handleSaveAccount(e: FormEvent) {
    e.preventDefault();
    setAccountStatus(null);
    setSavingAccount(true);
    try {
      await onUpdateMyProfile({
        displayName: displayNameDraft,
        avatar: avatarDraft,
      });
      setAccountStatus({ kind: 'ok', text: 'Avatar et profil enregistrés !' });
    } catch (err) {
      setAccountStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible de mettre à jour le profil.',
      });
    } finally {
      setSavingAccount(false);
    }
  }

  async function handleCopyInvite(group: Group) {
    try {
      await navigator.clipboard.writeText(group.invite_code);
      setCopiedGroupId(group.id);
      setTimeout(() => setCopiedGroupId(null), 1800);
    } catch {
      // Clipboard API indisponible
    }
  }

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    setCreateGroupStatus(null);
    if (!newGroupName.trim()) return;
    setCreatingGroup(true);
    try {
      const created = await onCreateGroup(newGroupName.trim());
      setCreateGroupStatus({
        kind: 'ok',
        text: `Groupe « ${created.name} » créé ! Code d'invitation : ${created.invite_code}`,
      });
      setNewGroupName('');
    } catch (err) {
      setCreateGroupStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible de créer le groupe.',
      });
    } finally {
      setCreatingGroup(false);
    }
  }

  async function handleJoinGroup(e: FormEvent) {
    e.preventDefault();
    setJoinStatus(null);
    if (!inviteInput.trim()) return;
    try {
      await onJoinGroup(inviteInput.trim());
      setJoinStatus({ kind: 'ok', text: 'Groupe rejoint et activé !' });
      setInviteInput('');
    } catch (err) {
      setJoinStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : "Code d'invitation invalide.",
      });
    }
  }

  async function handleAddGuest(e: FormEvent) {
    e.preventDefault();
    setGuestStatus(null);
    if (!guestName.trim()) return;
    setAddingGuest(true);
    try {
      await onAddGuestToGroup(guestName.trim());
      setGuestStatus({ kind: 'ok', text: `${guestName.trim()} ajouté comme joueur invité.` });
      setGuestName('');
    } catch (err) {
      setGuestStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : "Impossible d'ajouter cet invité.",
      });
    } finally {
      setAddingGuest(false);
    }
  }

  async function handleLeaveGroup(group: Group) {
    setLeaveGroupStatus(null);
    setLeavingGroupId(group.id);
    try {
      await onLeaveGroup(group.id);
      setConfirmLeaveGroupId(null);
      setLeaveGroupStatus({
        kind: 'ok',
        text: `Tu as quitté le groupe « ${group.name} ».`,
      });
    } catch (err) {
      setLeaveGroupStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible de quitter ce groupe.',
      });
    } finally {
      setLeavingGroupId(null);
    }
  }

  async function handleRemoveMember(member: GroupMember) {
    if (!activeGroup) return;
    setMemberActionStatus(null);
    setRemovingPlayerId(member.player_id);
    try {
      await onRemoveMemberFromGroup(activeGroup.id, member.player_id);
      setConfirmRemovePlayerId(null);
      setMemberActionStatus({
        kind: 'ok',
        text: `${member.player?.display_name ?? 'Le membre'} a été retiré du groupe.`,
      });
    } catch (err) {
      setMemberActionStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible de retirer ce membre.',
      });
    } finally {
      setRemovingPlayerId(null);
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
      setPwdStatus({
        kind: 'err',
        text: formatAuthErrorFr(error.message, 'Impossible de modifier le mot de passe.'),
      });
    } else {
      setPwdStatus({ kind: 'ok', text: 'Mot de passe modifié avec succès.' });
      setNewPassword('');
      setConfirmPassword('');
    }
  }

  const currentMeta = SECTION_META[section];

  return (
    <section className="space-y-5">
      {/* Bannière joueur collector — navigation des sections via le menu contextuel en haut */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-slate-900 p-5 text-white shadow-xl sm:p-6">
        <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="relative shrink-0">
              <PlayerAvatar
                name={currentPlayer.display_name}
                config={avatarConfig}
                size="lg"
                className="shadow-md ring-4 ring-white/20"
              />
              {isCurrentUserOwner && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-slate-950 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/50">
                  Capitaine
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
                {currentMeta.eyebrow} • {activeGroup?.name ?? 'Club'}
              </p>
              <h1 className="font-display truncate text-2xl font-extrabold tracking-tight sm:text-3xl">
                {currentPlayer.display_name}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-emerald-100/90">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <HandicapRingBadge
            handicapIndex={overallStat?.handicap_index}
            isEstimated={Boolean(overallStat?.handicap_is_estimated)}
          />
        </div>
      </header>

      {/* VUE 1 : GOLFEUR (stats, badges ronds, distances de clubs, duels) */}
      {section === 'golfer' && activeGroup && (
        <PlayerProfileView
          player={currentPlayer}
          groupId={activeGroup.id}
          groupName={activeGroup.name}
          memberRole={isCurrentUserOwner ? 'owner' : 'member'}
          rounds={rounds}
          roundPlayers={roundPlayers}
          roundScores={roundScores}
          roundBadges={roundBadges}
          playerStats={playerStats}
          playersById={playersById}
          duelsBySeason={duelsBySeason}
          canEditClubDistances
          onSaveClubDistances={onSaveClubDistances}
          onLoadSeasonDerived={onLoadSeasonDerived}
          onSelectPlayer={onSelectPlayer}
          embedded
        />
      )}

      {/* VUE 2 : MES GROUPES (liste, création, rejoindre, quitter, membres & retrait) */}
      {section === 'groups' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          <div className="fun-card space-y-5 rounded-3xl p-4 sm:p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-emerald-600" />
                <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                  Mes groupes ({groups.length})
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[var(--color-muted)]">
                Clique sur un groupe pour basculer
              </span>
            </div>

            {leaveGroupStatus && (
              <p
                role="status"
                className={`rounded-2xl border px-3.5 py-2.5 text-xs font-bold ${
                  leaveGroupStatus.kind === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-700'
                }`}
              >
                {leaveGroupStatus.text}
              </p>
            )}

            {/* Liste des groupes */}
            <div className="space-y-2">
              {groups.map((g) => {
                const isActive = activeGroup?.id === g.id;
                const isConfirmingLeave = confirmLeaveGroupId === g.id;
                const isLeaving = leavingGroupId === g.id;

                return (
                  <div
                    key={g.id}
                    data-testid="my-group-card"
                    className={`space-y-2.5 rounded-2xl border p-3.5 transition ${
                      isActive
                        ? 'border-emerald-400 bg-emerald-50/70 ring-1 ring-emerald-300'
                        : 'border-[var(--color-hairline)] bg-[var(--color-linen)]/60 hover:border-emerald-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectGroup(g.id)}
                        className="min-h-[44px] min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate font-display text-sm font-extrabold text-[var(--color-ink)]">
                            {g.name}
                          </span>
                          {isActive && (
                            <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                              Actif
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                          Code :{' '}
                          <span className="score-mono font-extrabold text-emerald-700">
                            {g.invite_code}
                          </span>
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyInvite(g)}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs ring-1 ring-slate-200 hover:bg-emerald-50"
                        >
                          {copiedGroupId === g.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              Copié
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-emerald-600" />
                              Copier
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setLeaveGroupStatus(null);
                            setConfirmLeaveGroupId((prev) => (prev === g.id ? null : g.id));
                          }}
                          aria-label={`Quitter le groupe ${g.name}`}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50/80 px-3 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Quitter
                        </button>
                      </div>
                    </div>

                    {/* Confirmation inline pour quitter le groupe (zéro modale) */}
                    {isConfirmingLeave && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs">
                        <p className="min-w-0 flex-1 font-semibold text-rose-900">
                          Quitter « {g.name} » ? Tes scores passés restent conservés dans le groupe.
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmLeaveGroupId(null)}
                            className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[var(--color-muted)]"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            disabled={isLeaving}
                            onClick={() => void handleLeaveGroup(g)}
                            className="min-h-[38px] rounded-xl bg-rose-600 px-3.5 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
                          >
                            {isLeaving ? 'Départ…' : 'Confirmer'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Créer un nouveau groupe */}
            <form
              onSubmit={handleCreateGroup}
              className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5"
            >
              <label
                htmlFor="create-group-name"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-emerald-900"
              >
                Créer un nouveau groupe
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="create-group-name"
                  type="text"
                  minLength={2}
                  maxLength={80}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Ex. Les Golfeurs du samedi, Ligue bureau…"
                  className="min-h-[44px] min-w-[180px] flex-1 rounded-xl border border-[var(--color-hairline)] bg-white px-3 py-2 text-xs font-semibold focus:border-emerald-500"
                />
                <button
                  id="create-group-btn"
                  type="submit"
                  disabled={creatingGroup}
                  className="hero-fairway inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105 disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  {creatingGroup ? 'Création…' : 'Créer'}
                </button>
              </div>
              {createGroupStatus && (
                <p
                  className={`text-xs font-bold ${
                    createGroupStatus.kind === 'ok' ? 'text-emerald-800' : 'text-rose-700'
                  }`}
                >
                  {createGroupStatus.text}
                </p>
              )}
            </form>

            {/* Rejoindre un groupe existant par code */}
            <form onSubmit={handleJoinGroup} className="space-y-2">
              <label
                htmlFor="join-group-code"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
              >
                Rejoindre un autre groupe
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="join-group-code"
                  type="text"
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                  placeholder="Code d'invitation (ex. TEE2BEER)"
                  className="score-mono min-h-[44px] min-w-[160px] flex-1 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3 py-2 text-xs font-bold uppercase focus:border-emerald-500 focus:bg-white"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white transition hover:bg-slate-800"
                >
                  <UserPlus className="h-4 w-4" />
                  Rejoindre
                </button>
              </div>
              {joinStatus && (
                <p
                  className={`text-xs font-bold ${
                    joinStatus.kind === 'ok' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {joinStatus.text}
                </p>
              )}
            </form>
          </div>

          {/* Membres du groupe actif */}
          {activeGroup && (
            <div className="fun-card space-y-3 rounded-3xl p-4 sm:p-5 lg:col-span-5">
              <div>
                <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                  Membres de « {activeGroup.name} » ({members.length})
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Clique sur un partenaire pour ouvrir sa fiche Golfeur.
                </p>
              </div>

              {memberActionStatus && (
                <p
                  role="status"
                  className={`rounded-2xl border px-3 py-2 text-xs font-bold ${
                    memberActionStatus.kind === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {memberActionStatus.text}
                </p>
              )}

              <div className="divide-y divide-[var(--color-hairline)]/60 rounded-2xl border border-[var(--color-hairline)]">
                {members.map((m) => {
                  const isMe = m.player_id === currentPlayer.id;
                  const canRemove = isCurrentUserOwner && !isMe;
                  const isConfirmingRemove = confirmRemovePlayerId === m.player_id;
                  const isRemoving = removingPlayerId === m.player_id;

                  return (
                    <div
                      key={m.player_id}
                      data-testid="group-member-row"
                      className={`px-3 py-2 text-xs transition ${
                        isMe ? 'bg-emerald-50/40' : 'hover:bg-emerald-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isMe) onChangeSection('golfer');
                            else onSelectPlayer(m.player_id);
                          }}
                          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          {isMe ? (
                            <PlayerAvatar
                              name={currentPlayer.display_name}
                              config={avatarConfig}
                              size="sm"
                            />
                          ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-display text-xs font-extrabold text-emerald-800">
                              {getInitials(m.player?.display_name ?? 'M')}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[var(--color-ink)]">
                              {m.player?.display_name ?? 'Membre'}
                              {isMe && (
                                <span className="ml-1.5 text-[10px] font-extrabold text-emerald-700">
                                  (toi)
                                </span>
                              )}
                            </p>
                            {m.player?.email && (
                              <p className="truncate text-[11px] text-[var(--color-muted)]">
                                {m.player.email}
                              </p>
                            )}
                          </div>
                        </button>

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
                            {m.role === 'owner' ? 'Capitaine' : 'Membre'}
                          </span>
                          {canRemove ? (
                            <button
                              type="button"
                              aria-label={`Retirer ${m.player?.display_name ?? 'ce membre'} du groupe`}
                              title="Retirer du groupe"
                              onClick={() => {
                                setMemberActionStatus(null);
                                setConfirmRemovePlayerId((prev) =>
                                  prev === m.player_id ? null : m.player_id
                                );
                              }}
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-rose-50/80 text-rose-600 transition hover:bg-rose-100"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" />
                          )}
                        </div>
                      </div>

                      {/* Confirmation inline de retrait d'un membre (capitaine uniquement, zéro modale) */}
                      {canRemove && isConfirmingRemove && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs">
                          <span className="font-semibold text-rose-900">
                            Retirer {m.player?.display_name ?? 'ce membre'} du groupe ?
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmRemovePlayerId(null)}
                              className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-[var(--color-muted)]"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              disabled={isRemoving}
                              onClick={() => void handleRemoveMember(m)}
                              className="min-h-[36px] rounded-xl bg-rose-600 px-3 text-[11px] font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              {isRemoving ? 'Retrait…' : 'Retirer'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Ajouter un joueur invité (owner uniquement) */}
              {isCurrentUserOwner && (
                <form onSubmit={handleAddGuest} className="space-y-1.5 border-t border-[var(--color-hairline)] pt-3">
                  <label
                    htmlFor="add-guest-name"
                    className="block text-[11px] font-bold text-[var(--color-muted)]"
                  >
                    Ajouter un joueur invité (sans compte) dans ce groupe
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      id="add-guest-name"
                      type="text"
                      minLength={2}
                      maxLength={50}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Prénom du joueur invité…"
                      className="min-h-[44px] min-w-[160px] flex-1 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3 py-2 text-xs font-semibold focus:border-emerald-500 focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={addingGuest}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {addingGuest ? 'Ajout…' : 'Ajouter invité'}
                    </button>
                  </div>
                  {guestStatus && (
                    <p
                      className={`text-xs font-bold ${
                        guestStatus.kind === 'ok' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {guestStatus.text}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* VUE 3 : MON PROFIL (avatar, nom d'affichage, mot de passe & PWA) */}
      {section === 'account' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Personnalisation avatar & nom */}
          <form
            onSubmit={handleSaveAccount}
            className="fun-card space-y-5 rounded-3xl p-4 sm:p-5 lg:col-span-7"
          >
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-emerald-600" />
              <h2 className="font-display text-base font-extrabold text-[var(--color-ink)]">
                Mon avatar &amp; identité
              </h2>
            </div>

            {/* Aperçu en direct */}
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 p-4">
              <PlayerAvatar
                name={displayNameDraft || currentPlayer.display_name}
                config={avatarDraft}
                size="lg"
                className="ring-4 ring-white shadow-md"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-extrabold text-[var(--color-ink)]">
                  {displayNameDraft || currentPlayer.display_name}
                </p>
                <p className="truncate text-xs font-medium text-[var(--color-muted)]">
                  {currentPlayer.email ?? 'Profil invité'}
                </p>
              </div>
            </div>

            {/* Couleur de fond */}
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Couleur de l’avatar
              </p>
              <div className="flex flex-wrap gap-2">
                {AVATAR_THEMES.map((theme) => {
                  const active = avatarDraft.theme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() =>
                        setAvatarDraft((prev) => ({ ...prev, theme: theme.id }))
                      }
                      aria-pressed={active}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl border px-3 text-xs font-extrabold transition ${
                        active
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200'
                          : 'border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:border-emerald-300'
                      }`}
                    >
                      <span
                        className={`h-5 w-5 rounded-full ${theme.bgClass} ring-2 ring-white shadow-2xs`}
                      />
                      {theme.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Symbole ou initiales */}
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Symbole de l’avatar
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {AVATAR_SYMBOLS.map((sym) => {
                  const active = avatarDraft.symbol === sym.id;
                  return (
                    <button
                      key={sym.id}
                      type="button"
                      onClick={() =>
                        setAvatarDraft((prev) => ({ ...prev, symbol: sym.id }))
                      }
                      aria-pressed={active}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-extrabold transition ${
                        active
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200'
                          : 'border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:border-emerald-300'
                      }`}
                    >
                      <span className="text-base" aria-hidden="true">
                        {sym.emoji ?? getInitials(displayNameDraft || currentPlayer.display_name)}
                      </span>
                      <span>{sym.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nom d'affichage */}
            <div>
              <label
                htmlFor="profile-display-name"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]"
              >
                Nom d’affichage
              </label>
              <input
                id="profile-display-name"
                type="text"
                minLength={2}
                maxLength={50}
                value={displayNameDraft}
                onChange={(e) => setDisplayNameDraft(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-500 focus:bg-white"
              />
            </div>

            {accountStatus && (
              <p
                className={`text-xs font-bold ${
                  accountStatus.kind === 'ok' ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {accountStatus.text}
              </p>
            )}

            <button
              id="save-account-btn"
              type="submit"
              disabled={savingAccount}
              className="hero-fairway inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              {savingAccount ? 'Enregistrement…' : 'Enregistrer mon profil'}
            </button>
          </form>

          {/* Mot de passe + PWA */}
          <div className="space-y-4 lg:col-span-5">
            <form
              onSubmit={handleChangePassword}
              className="fun-card space-y-3 rounded-3xl p-4 sm:p-5"
            >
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
                  Aperçu de l'écran de première connexion
                </button>
              )}
            </form>

            <div className="fun-card rounded-3xl p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div className="text-xs leading-relaxed text-[var(--color-muted)]">
                  <p className="font-bold text-[var(--color-ink)]">Application sur l'écran d'accueil</p>
                  <p className="mt-0.5">
                    Ajoute Tee2Beer sur l'écran d'accueil de ton téléphone ou de ton ordinateur pour
                    un accès plein écran. Tes scores et classements restent toujours synchronisés en
                    temps réel.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
