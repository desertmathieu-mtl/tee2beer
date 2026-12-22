import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2, RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import type { ActiveTab, ProfileSection } from './lib/database.types';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { scrollPageToTop } from './lib/scroll';
import {
  PWA_RESUME_REFRESH_MS,
  SPLASH_MAX_WAIT_MS,
  dismissBootSplash,
  getSplashMinDurationMs,
  shouldDismissSplash,
} from './lib/splash';
import { clearAllPersistentDataCaches } from './lib/localDataCache';
import { clearPhotoBlobCache } from './lib/photoCache';
import { useTee2BeerData } from './hooks/useTee2BeerData';
import { usePwaInstall } from './hooks/usePwaInstall';
import { AppHeader, BottomNav } from './components/BottomNav';
import { StudioFooter } from './components/StudioFooter';
import { BadgeEmblemSharedDefs } from './lib/badgeEmblems';
import { ProfileTab } from './features/profile/ProfileTab';
import { PlayerProfileView } from './features/profile/PlayerProfileView';

const APP_BOOT_AT_MS = Date.now();

const PwaInstallModal = lazy(() =>
  import('./components/PwaInstallModal').then((m) => ({ default: m.PwaInstallModal }))
);
const LoginScreen = lazy(() =>
  import('./features/auth/LoginScreen').then((m) => ({ default: m.LoginScreen }))
);
const ForcePasswordChangeModal = lazy(() =>
  import('./features/auth/ForcePasswordChangeModal').then((m) => ({
    default: m.ForcePasswordChangeModal,
  }))
);
const RoundsTab = lazy(() =>
  import('./features/rounds/RoundsTab').then((m) => ({ default: m.RoundsTab }))
);
const ScanTab = lazy(() =>
  import('./features/scan/ScanTab').then((m) => ({ default: m.ScanTab }))
);
const CoursesTab = lazy(() =>
  import('./features/courses/CoursesTab').then((m) => ({ default: m.CoursesTab }))
);
const StatsTab = lazy(() =>
  import('./features/stats/StatsTab').then((m) => ({ default: m.StatsTab }))
);
const GroupOnboardingCard = lazy(() =>
  import('./components/GroupOnboardingCard').then((m) => ({ default: m.GroupOnboardingCard }))
);

function ScreenFallback() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-xs font-semibold text-[var(--color-muted)]">
      <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
      <p className="mt-2.5">Chargement…</p>
    </div>
  );
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [isDemo, setIsDemo] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('profile');
  const [profileSection, setProfileSection] = useState<ProfileSection>('golfer');
  const [viewingPlayerId, setViewingPlayerId] = useState<string | null>(null);
  const [pendingRoundId, setPendingRoundId] = useState<string | null>(null);
  const [swUpdateReg, setSwUpdateReg] = useState<ServiceWorkerRegistration | null>(null);
  const [splashDismissed, setSplashDismissed] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const hiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleSwUpdate = (ev: Event) => {
      const reg = (ev as CustomEvent<ServiceWorkerRegistration>).detail;
      if (reg) setSwUpdateReg(reg);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('tee2beer-sw-update', handleSwUpdate);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('tee2beer-sw-update', handleSwUpdate);
    };
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let mounted = true;
    const readyFallbackTimer = window.setTimeout(() => {
      if (mounted) setAuthReady(true);
    }, 3000);

    const markReady = (nextSession: Session | null) => {
      if (!mounted) return;
      window.clearTimeout(readyFallbackTimer);
      setSession(nextSession);
      setAuthReady(true);
    };

    supabase.auth
      .getSession()
      .then(({ data }) => {
        markReady(data.session);
      })
      .catch(() => {
        if (!mounted) return;
        window.clearTimeout(readyFallbackTimer);
        setAuthReady(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_OUT') {
        void clearAllPersistentDataCaches();
        void clearPhotoBlobCache();
      }
      markReady(nextSession);
    });

    return () => {
      mounted = false;
      window.clearTimeout(readyFallbackTimer);
      listener.subscription.unsubscribe();
    };
  }, []);

  const data = useTee2BeerData(session, isDemo, authReady);
  const pwaInstall = usePwaInstall(
    Boolean(session || isDemo) && !data.currentPlayer?.must_change_password
  );

  // Prolonge harmonieusement le splash screen PWA pendant le chargement initial en arrière-plan
  const bootDataReady = authReady && (isDemo || !session || data.initialLoadSettled);

  useEffect(() => {
    if (splashDismissed) return;
    const minDurationMs = getSplashMinDurationMs(pwaInstall.isStandalone);
    const elapsedMs = Date.now() - APP_BOOT_AT_MS;

    const finish = () => {
      dismissBootSplash();
      setSplashDismissed(true);
    };

    if (shouldDismissSplash({ elapsedMs, minDurationMs, dataReady: bootDataReady })) {
      finish();
      return;
    }

    const remainingMax = Math.max(0, SPLASH_MAX_WAIT_MS - elapsedMs);
    const maxTimer = window.setTimeout(finish, remainingMax);

    let readyTimer: number | undefined;
    if (bootDataReady) {
      const remainingMin = Math.max(0, minDurationMs - elapsedMs);
      readyTimer = window.setTimeout(finish, remainingMin);
    }

    return () => {
      window.clearTimeout(maxTimer);
      if (readyTimer !== undefined) window.clearTimeout(readyTimer);
    };
  }, [splashDismissed, bootDataReady, pwaInstall.isStandalone]);

  // Au retour sur la PWA après une longue veille (>= 5 min), rafraîchit discrètement les données
  useEffect(() => {
    if (!session || isDemo) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        return;
      }
      if (
        document.visibilityState === 'visible' &&
        hiddenAtRef.current !== null &&
        Date.now() - hiddenAtRef.current >= PWA_RESUME_REFRESH_MS
      ) {
        hiddenAtRef.current = null;
        void data.refresh();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [session, isDemo, data.refresh]);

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

  const handleChangeTab = useCallback((next: ActiveTab) => {
    setViewingPlayerId(null);
    if (next === 'profile') {
      setProfileSection('golfer');
    }
    setActiveTab(next);
  }, []);

  const handleOpenProfileSection = useCallback((section: ProfileSection) => {
    setViewingPlayerId(null);
    setProfileSection(section);
    setActiveTab('profile');
  }, []);

  const handleSelectPlayer = useCallback(
    (playerId: string) => {
      if (data.currentPlayer && playerId === data.currentPlayer.id) {
        setViewingPlayerId(null);
        setProfileSection('golfer');
        setActiveTab('profile');
        return;
      }
      setViewingPlayerId(playerId);
    },
    [data.currentPlayer]
  );

  const handleSelectRound = useCallback((roundId: string) => {
    setViewingPlayerId(null);
    setPendingRoundId(roundId);
    setActiveTab('rounds');
  }, []);

  useEffect(() => {
    scrollPageToTop();
  }, [activeTab, profileSection, viewingPlayerId]);

  // Charge les trous et scores détaillés uniquement lorsqu'un onglet qui les exploite est ouvert
  useEffect(() => {
    if (!data.activeGroup) return;
    if (activeTab === 'courses') {
      void data.ensureHoles();
      void data.ensureAllRoundScores();
    } else if (activeTab === 'profile' || Boolean(viewingPlayerId)) {
      void data.ensureAllRoundScores();
    }
  }, [
    activeTab,
    viewingPlayerId,
    data.activeGroup,
    data.ensureHoles,
    data.ensureAllRoundScores,
  ]);

  const handleConsumeInitialRound = useCallback(() => {
    setPendingRoundId(null);
  }, []);

  const handleSelectGroup = useCallback(
    (groupId: string) => {
      setViewingPlayerId(null);
      setPendingRoundId(null);
      data.setActiveGroupId(groupId);
    },
    [data]
  );

  const handleApplySwUpdate = useCallback(() => {
    if (swUpdateReg?.waiting) {
      swUpdateReg.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  }, [swUpdateReg]);

  async function handleSignOut() {
    setViewingPlayerId(null);
    setActiveTab('profile');
    setProfileSection('golfer');
    if (isDemo) {
      setIsDemo(false);
      return;
    }
    await Promise.all([clearAllPersistentDataCaches(), clearPhotoBlobCache()]);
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
    return (
      <Suspense fallback={<ScreenFallback />}>
        <LoginScreen onEnterDemo={() => setIsDemo(true)} />
      </Suspense>
    );
  }

  // Blocage strict 1re connexion tant que player.must_change_password === true (écran plein, sans modale)
  if (data.currentPlayer?.must_change_password) {
    return (
      <Suspense fallback={<ScreenFallback />}>
        <ForcePasswordChangeModal
          player={data.currentPlayer}
          onSubmitPassword={data.completeFirstPasswordChange}
          onSignOut={handleSignOut}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <BadgeEmblemSharedDefs />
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
        onRefresh={() => void data.refresh(undefined, { force: true })}
        onExitDemo={() => {
          setViewingPlayerId(null);
          setActiveTab('profile');
          setProfileSection('golfer');
          setIsDemo(false);
        }}
      />

      {/* Bandeau discret de nouvelle version disponible */}
      {swUpdateReg && (
        <div
          role="status"
          className="border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-950"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2.5 text-center">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              Une nouvelle version de Tee2Beer est disponible.
            </span>
            <button
              type="button"
              onClick={handleApplySwUpdate}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-emerald-700 px-3 text-[11px] font-extrabold text-white shadow-2xs transition hover:bg-emerald-800"
            >
              <RefreshCw className="h-3 w-3" />
              Actualiser
            </button>
          </div>
        </div>
      )}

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
                onClick={() => void data.refresh(undefined, { force: true })}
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
        ) : data.currentPlayer &&
          !data.loading &&
          data.groups.length === 0 &&
          (activeTab !== 'profile' || profileSection === 'golfer') ? (
          <Suspense fallback={<ScreenFallback />}>
            <GroupOnboardingCard
              playerName={data.currentPlayer.display_name}
              onJoinGroup={data.joinGroupByCode}
              onCreateGroup={data.createGroup}
            />
          </Suspense>
        ) : viewingPlayer && data.activeGroup ? (
          /* Vue dédiée inline de la fiche profil d'un autre joueur (zéro modale) */
          <Suspense fallback={<ScreenFallback />}>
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
          </Suspense>
        ) : (
          <Suspense fallback={<ScreenFallback />}>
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
                currentPlayerId={data.currentPlayer?.id ?? null}
                isCurrentUserOwner={data.members.some(
                  (m) => m.player_id === data.currentPlayer?.id && m.role === 'owner'
                )}
                isDemo={isDemo}
                initialRoundId={pendingRoundId}
                onConsumeInitialRound={handleConsumeInitialRound}
                onEnsureRoundScores={data.ensureRoundScores}
                onEnsureHoles={data.ensureHoles}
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
                courseWishlist={data.courseWishlist}
                courseWishlistVotes={data.courseWishlistVotes}
                rounds={data.rounds}
                roundPlayers={data.roundPlayers}
                roundScores={data.roundScores}
                playersById={data.playersById}
                currentPlayerId={data.currentPlayer?.id ?? null}
                isCurrentUserOwner={data.members.some(
                  (m) => m.player_id === data.currentPlayer?.id && m.role === 'owner'
                )}
                isDemo={isDemo}
                accessToken={session?.access_token}
                onUpsertReview={data.upsertReview}
                onUpdateCourseGeo={data.updateCourseGeo}
                onCreateCourse={data.createCourseWithHoles}
                onAddCourseToWishlist={data.addCourseToWishlist}
                onRemoveCourseFromWishlist={data.removeCourseFromWishlist}
                onToggleCourseWishlistVote={data.toggleCourseWishlistVote}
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
                onRemoveMemberFromGroup={data.removeMemberFromGroup}
                onLeaveGroup={data.leaveGroup}
                onSaveClubDistances={data.saveClubDistances}
                onUpdateMyProfile={data.updateMyProfile}
                onSelectPlayer={handleSelectPlayer}
                onTestFirstLoginModal={data.toggleDemoFirstLoginModal}
              />
            )}
          </Suspense>
        )}

        <StudioFooter className="mt-8 border-t border-[var(--color-hairline)]/70 pt-5" />
      </main>

      <BottomNav activeTab={activeTab} onChange={handleChangeTab} />

      {pwaInstall.isOpen && (
        <Suspense fallback={null}>
          <PwaInstallModal
            isOpen={pwaInstall.isOpen}
            platform={pwaInstall.platform}
            iosBrowser={pwaInstall.iosBrowser}
            canPromptNatively={pwaInstall.canPromptNatively}
            installing={pwaInstall.installing}
            onInstall={pwaInstall.triggerNativeInstall}
            onDismiss={pwaInstall.dismissModal}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
