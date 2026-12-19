import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2, RefreshCw } from 'lucide-react';
import type { ActiveTab } from './lib/database.types';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { useTee2BeerData } from './hooks/useTee2BeerData';
import { BottomNav } from './components/BottomNav';
import { LoginScreen } from './features/auth/LoginScreen';
import { ForcePasswordChangeModal } from './features/auth/ForcePasswordChangeModal';
import { RoundsTab } from './features/rounds/RoundsTab';
import { ScanTab } from './features/scan/ScanTab';
import { CoursesTab } from './features/courses/CoursesTab';
import { StatsTab } from './features/stats/StatsTab';
import { ProfileTab } from './features/profile/ProfileTab';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [isDemo, setIsDemo] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('rounds');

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

  const memberPlayers = useMemo(
    () =>
      data.members
        .map((m) => m.player)
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [data.members]
  );

  async function handleSignOut() {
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
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--color-fairway)]" />
      </div>
    );
  }

  if (!session && !isDemo) {
    return <LoginScreen onEnterDemo={() => setIsDemo(true)} />;
  }

  // Blocage strict 1re connexion tant que player.must_change_password === true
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
    <div className="mx-auto min-h-dvh max-w-[460px] pb-24">
      {/* Bandeau démo discret si non relié à Supabase */}
      {isDemo && (
        <div className="sticky top-0 z-30 flex items-center justify-between bg-[var(--color-ink)] px-4 py-2 text-[11px] font-medium text-white">
          <span>Mode aperçu démo • Les Golfeurs du dimanche</span>
          <button
            type="button"
            onClick={() => setIsDemo(false)}
            className="underline decoration-[var(--color-amber)] underline-offset-2"
          >
            Connexion
          </button>
        </div>
      )}

      {/* Erreur globale de chargement */}
      {data.error && (
        <div className="mx-4 mt-4 space-y-2 rounded-2xl border border-[var(--color-clay)]/25 bg-[var(--color-clay-soft)] px-3.5 py-3 text-xs text-[var(--color-clay)]">
          <p className="break-words leading-relaxed">{data.error}</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void data.refresh()}
              className="inline-flex shrink-0 items-center gap-1 font-semibold underline"
            >
              <RefreshCw className="h-3 w-3" />
              Réessayer
            </button>
            {!data.currentPlayer && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="font-semibold underline opacity-80 hover:opacity-100"
              >
                Se déconnecter
              </button>
            )}
          </div>
        </div>
      )}

      <main className="px-4 pt-5">
        {data.loading && !data.currentPlayer ? (
          <div className="flex flex-col items-center justify-center py-24 text-xs text-[var(--color-muted)]">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--color-fairway)]" />
            <p className="mt-3">Chargement du club…</p>
          </div>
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
                onSaveRound={data.saveRound}
                onDeleteRound={data.deleteRound}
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
                onSavedNavigateToRounds={() => setActiveTab('rounds')}
              />
            )}

            {activeTab === 'courses' && (
              <CoursesTab
                courses={data.courses}
                holes={data.holes}
                reviews={data.reviews}
                rounds={data.rounds}
                roundPlayers={data.roundPlayers}
                playersById={data.playersById}
                currentPlayerId={data.currentPlayer?.id ?? null}
                accessToken={session?.access_token}
                onUpsertReview={data.upsertReview}
                onUpdateCourseGeo={data.updateCourseGeo}
              />
            )}

            {activeTab === 'stats' && data.activeGroup && (
              <StatsTab
                groupId={data.activeGroup.id}
                rounds={data.rounds}
                roundBadges={data.roundBadges}
                playerStats={data.playerStats}
                playersById={data.playersById}
                duelsBySeason={data.duelsBySeason}
                seasonTitlesByYear={data.seasonTitlesByYear}
                onLoadSeasonDerived={data.loadSeasonDerived}
              />
            )}

            {activeTab === 'profile' && data.currentPlayer && (
              <ProfileTab
                currentPlayer={data.currentPlayer}
                activeGroup={data.activeGroup}
                groups={data.groups}
                members={data.members}
                isDemo={isDemo}
                onSelectGroup={data.setActiveGroupId}
                onJoinGroup={data.joinGroupByCode}
                onSignOut={handleSignOut}
                onTestFirstLoginModal={data.toggleDemoFirstLoginModal}
              />
            )}
          </>
        )}
      </main>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
    </div>
  );
}

export default App;
