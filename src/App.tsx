import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2, RefreshCw, WifiOff } from 'lucide-react';
import type { ActiveTab, ProfileSection } from './lib/database.types';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { useTee2BeerData } from './hooks/useTee2BeerData';
import { usePwaInstall } from './hooks/usePwaInstall';
import { AppHeader, BottomNav } from './components/BottomNav';
import { PwaInstallModal } from './components/PwaInstallModal';
import { LoginScreen } from './features/auth/LoginScreen';
import { ForcePasswordChangeModal } from './features/auth/ForcePasswordChangeModal';
import { RoundsTab } from './features/rounds/RoundsTab';
import { ScanTab } from './features/scan/ScanTab';
import { CoursesTab } from './features/courses/CoursesTab';
import { StatsTab } from './features/stats/StatsTab';
import { ProfileTab } from './features/profile/ProfileTab';
import { PlayerProfileView } from './features/profile/PlayerProfileView';
import { GroupOnboardingCard } from './components/GroupOnboardingCard';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [isDemo, setIsDemo] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('rounds');
  const [profileSection, setProfileSection] = useState<ProfileSection>('golfer');
  const [viewingPlayerId, setViewingPlayerId] = useState<string | null>(null);
  const [pendingRoundId, setPendingRoundId] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const data = useTee2BeerData(session, isDemo);
  const pwaInstall = usePwaInstall(
    Boolean(session || isDemo) && !data.currentPlayer?.must_change_password
  );

  const memberPlayers = useMemo(
    () =>
      data.members
        .map((m) => m.player)
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [data.members]
  );

  const viewingPlayer = useMemo(() => {
    if (!viewingPlayerId) return null;
    return data.playersById[viewingPlayerId] ?? null;
  }, [viewingPlayerId, data.playersById]);

  function handleChangeTab(next: ActiveTab) {
    setViewingPlayerId(null);
    if (next === 'profile') {
      setProfileSection('golfer');
    }
    setActiveTab(next);
  }

  function handleOpenProfileSection(section: ProfileSection) {
    setViewingPlayerId(null);
    setProfileSection(section);
    setActiveTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectPlayer(playerId: string) {
    if (data.currentPlayer && playerId === data.currentPlayer.id) {
      setViewingPlayerId(null);
      setProfileSection('golfer');
      setActiveTab('profile');
      return;
    }
    setViewingPlayerId(playerId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectRound(roundId: string) {
    setViewingPlayerId(null);
    setPendingRoundId(roundId);
    setActiveTab('rounds');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectGroup(groupId: string) {
    setViewingPlayerId(null);
    setPendingRoundId(null);
    data.setActiveGroupId(groupId);
  }

  async function handleSignOut() {
    setViewingPlayerId(null);
    if (isDemo) {
      setIsDemo(false);
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
  }

  if (!authReady) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        <p className="text-xs font-semibold text-[var(--color-muted)]">Préparation du départ…</p>
      </div>
    );
  }

  if (!session && !isDemo) {
    return <LoginScreen onEnterDemo={() => setIsDemo(true)} />;
  }

  // Blocage strict 1re connexion tant que player.must_change_password === true (écran plein, sans modale)
  if (data.currentPlayer?.must_change_password) {
    return (
      <ForcePasswordChangeModal
        player={data.currentPlayer}
        onSubmitPassword={data.completeFirstPasswordChange}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        activeTab={activeTab}
        onChange={handleChangeTab}
        activeGroup={data.activeGroup}
        groups={data.groups}
        currentPlayer={data.currentPlayer}
        avatarConfig={data.avatarConfig}
        activeProfileSection={profileSection}
        isDemo={isDemo}
        loading={data.loading}
        showPwaInstall={!pwaInstall.isStandalone}
        onSelectGroup={handleSelectGroup}
        onOpenProfileSection={handleOpenProfileSection}
        onOpenPwaInstall={pwaInstall.openModal}
        onSignOut={() => void handleSignOut()}
        onRefresh={() => void data.refresh()}
        onExitDemo={() => {
          setViewingPlayerId(null);
          setIsDemo(false);
        }}
      />

      {/* Bandeau réseau hors-ligne */}
      {isOffline && (
        <div
          role="status"
          className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-900"
        >
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            Connexion interrompue — les scores et classements seront actualisés dès le retour du réseau.
          </span>
        </div>
      )}

      {/* Erreur globale de chargement */}
      {data.error && (
        <div className="mx-auto mt-4 w-full max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <p className="min-w-0 flex-1 break-words font-medium leading-relaxed">{data.error}</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void data.refresh()}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 font-bold text-rose-700 shadow-2xs ring-1 ring-rose-200 hover:bg-rose-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Réessayer
              </button>
              {!data.currentPlayer && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="min-h-[36px] font-bold underline"
                >
                  Se déconnecter
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-6">
        {data.loading && !data.currentPlayer ? (
          <div className="flex flex-col items-center justify-center py-24 text-xs font-semibold text-[var(--color-muted)]">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
            <p className="mt-3">Chargement du club-house…</p>
          </div>
        ) : data.currentPlayer && !data.loading && data.groups.length === 0 && activeTab !== 'profile' ? (
          <GroupOnboardingCard
            playerName={data.currentPlayer.display_name}
            onJoinGroup={data.joinGroupByCode}
            onCreateGroup={data.createGroup}
          />
        ) : viewingPlayer && data.activeGroup ? (
          /* Vue dédiée inline de la fiche profil d'un autre joueur (zéro modale) */
          <PlayerProfileView
            player={viewingPlayer}
            groupId={data.activeGroup.id}
            groupName={data.activeGroup.name}
            memberRole={data.members.find((m) => m.player_id === viewingPlayer.id)?.role}
            rounds={data.rounds}
            roundPlayers={data.roundPlayers}
            roundScores={data.roundScores}
            roundBadges={data.roundBadges}
            playerStats={data.playerStats}
            playersById={data.playersById}
            duelsBySeason={data.duelsBySeason}
            onLoadSeasonDerived={data.loadSeasonDerived}
            onSelectPlayer={handleSelectPlayer}
            onBack={() => setViewingPlayerId(null)}
          />
        ) : (
          <>
            {activeTab === 'rounds' && (
              <RoundsTab
                groupName={data.activeGroup?.name ?? 'Mon club'}
                rounds={data.rounds}
                roundPlayers={data.roundPlayers}
                roundScores={data.roundScores}
                roundBadges={data.roundBadges}
                courses={data.courses}
                coursesById={data.coursesById}
                holes={data.holes}
                players={memberPlayers}
                playersById={data.playersById}
                initialRoundId={pendingRoundId}
                onConsumeInitialRound={() => setPendingRoundId(null)}
                onSaveRound={data.saveRound}
                onDeleteRound={data.deleteRound}
                onSelectPlayer={handleSelectPlayer}
              />
            )}

            {activeTab === 'scan' && (
              <ScanTab
                courses={data.courses}
                players={memberPlayers}
                accessToken={session?.access_token}
                isDemo={isDemo}
                onSaveRound={data.saveRound}
                onCreateCourse={data.createCourseWithHoles}
                onSavedNavigateToRounds={() => handleChangeTab('rounds')}
              />
            )}

            {activeTab === 'courses' && (
              <CoursesTab
                courses={data.courses}
                holes={data.holes}
                reviews={data.reviews}
                rounds={data.rounds}
                roundPlayers={data.roundPlayers}
                roundScores={data.roundScores}
                playersById={data.playersById}
                currentPlayerId={data.currentPlayer?.id ?? null}
                accessToken={session?.access_token}
                onUpsertReview={data.upsertReview}
                onUpdateCourseGeo={data.updateCourseGeo}
                onSelectRound={handleSelectRound}
              />
            )}

            {activeTab === 'stats' && data.activeGroup && (
              <StatsTab
                groupId={data.activeGroup.id}
                playerStats={data.playerStats}
                playersById={data.playersById}
                duelsBySeason={data.duelsBySeason}
                seasonTitlesByYear={data.seasonTitlesByYear}
                onLoadSeasonDerived={data.loadSeasonDerived}
                onSelectPlayer={handleSelectPlayer}
              />
            )}

            {activeTab === 'profile' && data.currentPlayer && (
              <ProfileTab
                section={profileSection}
                onChangeSection={setProfileSection}
                currentPlayer={data.currentPlayer}
                avatarConfig={data.avatarConfig}
                activeGroup={data.activeGroup}
                groups={data.groups}
                members={data.members}
                rounds={data.rounds}
                roundPlayers={data.roundPlayers}
                roundScores={data.roundScores}
                roundBadges={data.roundBadges}
                playerStats={data.playerStats}
                playersById={data.playersById}
                duelsBySeason={data.duelsBySeason}
                isDemo={isDemo}
                onLoadSeasonDerived={data.loadSeasonDerived}
                onSelectGroup={handleSelectGroup}
                onJoinGroup={data.joinGroupByCode}
                onCreateGroup={data.createGroup}
                onAddGuestToGroup={data.addGuestToGroup}
                onSaveClubDistances={data.saveClubDistances}
                onUpdateMyProfile={data.updateMyProfile}
                onSelectPlayer={handleSelectPlayer}
                onTestFirstLoginModal={data.toggleDemoFirstLoginModal}
              />
            )}
          </>
        )}
      </main>

      <BottomNav activeTab={activeTab} onChange={handleChangeTab} />

      <PwaInstallModal
        isOpen={pwaInstall.isOpen}
        platform={pwaInstall.platform}
        iosBrowser={pwaInstall.iosBrowser}
        canPromptNatively={pwaInstall.canPromptNatively}
        installing={pwaInstall.installing}
        onInstall={pwaInstall.triggerNativeInstall}
        onDismiss={pwaInstall.dismissModal}
      />
    </div>
  );
}

export default App;
