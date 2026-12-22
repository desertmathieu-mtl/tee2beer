import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Info, LogOut, RefreshCw } from 'lucide-react';
import type { ActiveTab, Group, Player, ProfileSection } from '../lib/database.types';
import type { PlayerAvatarConfig } from '../lib/avatar';
import { APP_ICONS, type IconComponent } from '../lib/iconRegistry';
import { PlayerAvatar } from './PlayerAvatar';

const AccountSettingsIcon = APP_ICONS.accountSettings;
const AwardsIcon = APP_ICONS.awards;
const GroupsIcon = APP_ICONS.groups;
const InstallAppIcon = APP_ICONS.installApp;

interface NavProps {
  activeTab: ActiveTab;
  onChange: (tab: ActiveTab) => void;
}

interface TopBarProps extends NavProps {
  activeGroup: Group | null;
  groups: Group[];
  currentPlayer: Player | null;
  avatarConfig?: PlayerAvatarConfig | null;
  activeProfileSection: ProfileSection;
  isDemo: boolean;
  loading: boolean;
  showPwaInstall?: boolean;
  onSelectGroup: (groupId: string) => void;
  onOpenProfileSection: (section: ProfileSection) => void;
  onOpenPwaInstall?: () => void;
  onSignOut: () => void;
  onRefresh: () => void;
  onExitDemo?: () => void;
}

export const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  icon: IconComponent;
  featured?: boolean;
}> = [
  { id: 'rounds', label: 'Parties', icon: APP_ICONS.menuRounds },
  { id: 'courses', label: 'Parcours', icon: APP_ICONS.menuCourses },
  { id: 'scan', label: 'Scanner', icon: APP_ICONS.menuScan, featured: true },
  { id: 'stats', label: 'Palmarès', icon: APP_ICONS.menuStats },
  { id: 'profile', label: 'Golfeur', icon: APP_ICONS.menuProfile },
];

/**
 * Barre supérieure adaptative :
 * - Desktop (lg+) : Logo + sélecteur de groupe + 5 onglets horizontaux + rafraîchir + menu utilisateur
 * - Mobile (< lg) : En-tête compact brandé + nom du groupe + rafraîchir + menu contextuel utilisateur (safe-area-top)
 */
export function AppHeader({
  activeTab,
  onChange,
  activeGroup,
  groups,
  currentPlayer,
  avatarConfig,
  activeProfileSection,
  isDemo,
  loading,
  showPwaInstall = false,
  onSelectGroup,
  onOpenProfileSection,
  onOpenPwaInstall,
  onSignOut,
  onRefresh,
  onExitDemo,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  function handleSelectSection(section: ProfileSection) {
    setMenuOpen(false);
    onOpenProfileSection(section);
  }

  function handleSignOutClick() {
    setMenuOpen(false);
    onSignOut();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-hairline)] bg-white/92 backdrop-blur-md safe-top">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-1.5 px-2.5 sm:gap-2 sm:px-6 lg:h-16 lg:px-8">
        {/* Identité Tee2Beer + Groupe actif */}
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden lg:flex-none">
          <button
            type="button"
            onClick={() => onChange('rounds')}
            className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-2xl pr-1 text-left transition hover:opacity-90"
          >
            <img
              src="/logo-96.png"
              alt="Logo Tee2Beer"
              width={40}
              height={40}
              className="h-9 w-9 shrink-0 rounded-2xl object-cover shadow-sm ring-1 ring-emerald-900/15 sm:h-10 sm:w-10"
            />
            <div className="min-w-0 overflow-hidden">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-base font-extrabold tracking-tight text-[var(--color-ink)] sm:text-xl">
                  Tee<span className="text-[var(--color-fairway)]">2</span>Beer
                </span>
                {isDemo && (
                  <span className="hidden shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-800 sm:inline-block">
                    Démo
                  </span>
                )}
              </div>
              {activeGroup && (
                <p className="truncate text-[10px] font-semibold text-[var(--color-muted)] sm:text-[11px]">
                  {activeGroup.name}
                </p>
              )}
            </div>
          </button>

          {groups.length > 1 && activeGroup && (
            <select
              aria-label="Changer de groupe"
              value={activeGroup.id}
              onChange={(e) => onSelectGroup(e.target.value)}
              className="hidden min-h-[38px] max-w-[180px] rounded-xl border border-emerald-200 bg-emerald-50/70 px-2.5 text-xs font-extrabold text-emerald-900 sm:inline-block"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Navigation horizontale Desktop (lg+) */}
        <nav aria-label="Navigation principale Desktop" className="hidden items-center gap-1.5 lg:flex">
          {NAV_ITEMS.map(({ id, label, icon: Icon, featured }) => {
            const isActive = activeTab === id;
            if (featured) {
              return (
                <button
                  key={id}
                  id={`desktop-nav-${id}`}
                  type="button"
                  onClick={() => onChange(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold transition ${
                    isActive
                      ? 'hero-beer text-slate-950 shadow-md shadow-amber-500/25'
                      : 'hero-fairway text-white shadow-sm hover:brightness-105'
                  }`}
                >
                  <Icon className="h-6 w-6 shrink-0 transition-transform duration-150 group-hover:scale-105" />
                  {label}
                </button>
              );
            }

            return (
              <button
                key={id}
                id={`desktop-nav-${id}`}
                type="button"
                onClick={() => onChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-extrabold transition ${
                  isActive
                    ? 'bg-emerald-100/90 text-emerald-900 ring-1 ring-emerald-700/15'
                    : 'text-[var(--color-muted)] hover:bg-slate-100 hover:text-[var(--color-ink)]'
                }`}
              >
                <Icon
                  className={`h-6 w-6 shrink-0 transition-all duration-150 ${
                    isActive
                      ? 'scale-105 opacity-100'
                      : 'opacity-85 group-hover:scale-105 group-hover:opacity-100'
                  }`}
                />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Actions droite : sortie démo + rafraîchir + menu contextuel utilisateur */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {isDemo && onExitDemo && (
            <button
              type="button"
              onClick={onExitDemo}
              className="hidden min-h-[40px] items-center rounded-xl border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 sm:inline-flex"
            >
              Connexion
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Rafraîchir les données"
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)] text-[var(--color-muted)] transition hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50 sm:h-11 sm:w-11"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>

          {currentPlayer && (
            <div ref={menuContainerRef} className="relative">
              <button
                id="user-menu-trigger"
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls="user-context-menu"
                onClick={() => setMenuOpen((prev) => !prev)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border bg-white pl-1.5 pr-2 transition sm:gap-2 sm:pr-2.5 ${
                  menuOpen
                    ? 'border-emerald-400 ring-2 ring-emerald-200/70'
                    : 'border-[var(--color-hairline)] hover:border-emerald-300'
                }`}
              >
                <PlayerAvatar
                  name={currentPlayer.display_name}
                  config={avatarConfig}
                  size="xs"
                />
                <span className="max-w-[64px] truncate text-xs font-extrabold text-[var(--color-ink)] sm:max-w-[115px]">
                  {currentPlayer.display_name}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-[var(--color-muted)] transition-transform duration-150 ${
                    menuOpen ? 'rotate-180 text-emerald-700' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                <div
                  id="user-context-menu"
                  role="menu"
                  aria-label="Menu utilisateur"
                  className="absolute right-0 top-full z-50 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5"
                >
                  {/* Identité en tête du menu */}
                  <div className="flex items-center gap-2.5 border-b border-[var(--color-hairline)]/80 px-2.5 py-2">
                    <PlayerAvatar
                      name={currentPlayer.display_name}
                      config={avatarConfig}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-extrabold text-[var(--color-ink)]">
                        {currentPlayer.display_name}
                      </p>
                      <p className="truncate text-[11px] font-medium text-[var(--color-muted)]">
                        {currentPlayer.email ?? 'Profil invité'}
                      </p>
                    </div>
                  </div>

                  {/* Options de navigation */}
                  <div className="space-y-0.5 py-1">
                    <button
                      id="menu-opt-account"
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectSection('account')}
                      className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                        activeTab === 'profile' && activeProfileSection === 'account'
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'text-[var(--color-ink)] hover:bg-[var(--color-linen)]'
                      }`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100/80 text-emerald-700">
                        <AccountSettingsIcon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold">Mon profil</span>
                        <span className="block truncate text-[11px] text-[var(--color-muted)]">
                          Avatar, nom &amp; mot de passe
                        </span>
                      </span>
                    </button>

                    <button
                      id="menu-opt-golfer"
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectSection('golfer')}
                      className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                        activeTab === 'profile' && activeProfileSection === 'golfer'
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'text-[var(--color-ink)] hover:bg-[var(--color-linen)]'
                      }`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100/80 text-amber-700">
                        <AwardsIcon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold">Golfeur</span>
                        <span className="block truncate text-[11px] text-[var(--color-muted)]">
                          Stats, badges, sac &amp; duels
                        </span>
                      </span>
                    </button>

                    <button
                      id="menu-opt-groups"
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectSection('groups')}
                      className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                        activeTab === 'profile' && activeProfileSection === 'groups'
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'text-[var(--color-ink)] hover:bg-[var(--color-linen)]'
                      }`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-100/80 text-sky-700">
                        <GroupsIcon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold">Mes groupes</span>
                        <span className="block truncate text-[11px] text-[var(--color-muted)]">
                          Groupes, codes &amp; membres ({groups.length})
                        </span>
                      </span>
                    </button>

                    <button
                      id="menu-opt-about"
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectSection('about')}
                      className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                        activeTab === 'profile' && activeProfileSection === 'about'
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'text-[var(--color-ink)] hover:bg-[var(--color-linen)]'
                      }`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                        <Info className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold">À propos</span>
                        <span className="block truncate text-[11px] text-[var(--color-muted)]">
                          Guide des badges &amp; LH Studio
                        </span>
                      </span>
                    </button>
                  </div>

                  {/* Installation PWA (si l'app ne tourne pas encore en mode standalone) */}
                  {showPwaInstall && onOpenPwaInstall && (
                    <div className="border-t border-[var(--color-hairline)]/80 py-1">
                      <button
                        id="menu-opt-install-pwa"
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenPwaInstall();
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[var(--color-ink)] transition hover:bg-emerald-50"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                          <InstallAppIcon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-extrabold">Installer l&apos;app</span>
                          <span className="block truncate text-[11px] text-[var(--color-muted)]">
                            Ajouter sur l&apos;écran d&apos;accueil
                          </span>
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Déconnexion */}
                  <div className="border-t border-[var(--color-hairline)]/80 pt-1">
                    <button
                      id="menu-opt-signout"
                      type="button"
                      role="menuitem"
                      onClick={handleSignOutClick}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-extrabold text-rose-600 transition hover:bg-rose-50"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-100/80 text-rose-600">
                        <LogOut className="h-4 w-4" />
                      </span>
                      Déconnecter
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sélecteur rapide multi-groupes sur petit mobile (< sm) si ≥ 2 groupes */}
      {groups.length > 1 && activeGroup && (
        <div className="border-t border-[var(--color-hairline)]/70 bg-[var(--color-linen)]/90 px-3 py-1.5 sm:hidden">
          <div className="flex items-center gap-2">
            <label
              htmlFor="mobile-group-switcher"
              className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800"
            >
              Groupe :
            </label>
            <select
              id="mobile-group-switcher"
              value={activeGroup.id}
              onChange={(e) => onSelectGroup(e.target.value)}
              className="min-h-[36px] min-w-0 flex-1 rounded-xl border border-emerald-200 bg-white px-2.5 text-xs font-extrabold text-[var(--color-ink)]"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </header>
  );
}

/**
 * Barre inférieure mobile/tablette (< lg) avec cibles tactiles >= 44px et safe-area-bottom.
 */
export function BottomNav({ activeTab, onChange }: NavProps) {
  return (
    <nav
      aria-label="Navigation principale Mobile"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--color-hairline)] bg-white/95 backdrop-blur-md safe-bottom lg:hidden"
    >
      <div className="mx-auto grid max-w-xl grid-cols-5 items-end px-1 pt-1.5 sm:px-3">
        {NAV_ITEMS.map(({ id, label, icon: Icon, featured }) => {
          const isActive = activeTab === id;

          if (featured) {
            return (
              <button
                key={id}
                id={`nav-tab-${id}`}
                type="button"
                onClick={() => onChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className="group -mt-4 flex min-h-[52px] flex-col items-center justify-center pb-0.5"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg transition-all duration-150 ${
                    isActive
                      ? 'hero-beer scale-105 text-slate-950 shadow-amber-500/35'
                      : 'hero-fairway text-white shadow-emerald-600/30 group-active:scale-95'
                  }`}
                >
                  <Icon className="h-7 w-7 shrink-0" />
                </span>
                <span
                  className={`mt-1 text-[10px] font-extrabold tracking-tight sm:text-[11px] ${
                    isActive ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={id}
              id={`nav-tab-${id}`}
              type="button"
              onClick={() => onChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex min-h-[48px] flex-col items-center justify-center py-1 transition-colors ${
                isActive
                  ? 'text-emerald-800'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              <span
                className={`flex h-8 w-12 items-center justify-center rounded-2xl transition-colors ${
                  isActive ? 'bg-emerald-100/90 ring-1 ring-emerald-700/15' : ''
                }`}
              >
                <Icon
                  className={`h-6 w-6 shrink-0 transition-all duration-150 ${
                    isActive ? 'scale-105 opacity-100' : 'opacity-85 group-active:scale-95'
                  }`}
                />
              </span>
              <span
                className={`mt-0.5 text-[10px] sm:text-[11px] ${
                  isActive ? 'font-extrabold' : 'font-semibold'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
