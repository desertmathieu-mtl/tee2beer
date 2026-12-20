import { Beer, Camera, Flag, MapPin, RefreshCw, Trophy, User } from 'lucide-react';
import type { ActiveTab, Group, Player } from '../lib/database.types';
import { getInitials } from '../lib/format';

interface NavProps {
  activeTab: ActiveTab;
  onChange: (tab: ActiveTab) => void;
}

interface TopBarProps extends NavProps {
  activeGroup: Group | null;
  groups: Group[];
  currentPlayer: Player | null;
  isDemo: boolean;
  loading: boolean;
  onSelectGroup: (groupId: string) => void;
  onRefresh: () => void;
  onExitDemo?: () => void;
}

export const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  icon: typeof Flag;
  featured?: boolean;
}> = [
  { id: 'rounds', label: 'Parties', icon: Flag },
  { id: 'courses', label: 'Parcours', icon: MapPin },
  { id: 'scan', label: 'Scanner', icon: Camera, featured: true },
  { id: 'stats', label: 'Palmarès', icon: Trophy },
  { id: 'profile', label: 'Profil', icon: User },
];

/**
 * Barre supérieure adaptative :
 * - Desktop (lg+) : Logo + sélecteur de groupe + 5 onglets horizontaux + profil rapide
 * - Mobile (< lg) : En-tête compact brandé + nom du groupe + bouton rafraîchir (respecte safe-area-top)
 */
export function AppHeader({
  activeTab,
  onChange,
  activeGroup,
  groups,
  currentPlayer,
  isDemo,
  loading,
  onSelectGroup,
  onRefresh,
  onExitDemo,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-hairline)] bg-white/92 backdrop-blur-md safe-top">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:h-16 lg:px-8">
        {/* Identité Tee2Beer + Groupe actif */}
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden lg:flex-none">
          <button
            type="button"
            onClick={() => onChange('rounds')}
            className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-2xl pr-1 text-left transition hover:opacity-90"
          >
            <span className="hero-fairway flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm">
              <Beer className="h-5 w-5 text-amber-300" strokeWidth={2.3} />
            </span>
            <div className="min-w-0 overflow-hidden">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-lg font-extrabold tracking-tight text-[var(--color-ink)] sm:text-xl">
                  Tee<span className="text-[var(--color-fairway)]">2</span>Beer
                </span>
                {isDemo && (
                  <span className="hidden shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-800 sm:inline-block">
                    Démo
                  </span>
                )}
              </div>
              {activeGroup && (
                <p className="truncate text-[11px] font-semibold text-[var(--color-muted)]">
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
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold transition ${
                    isActive
                      ? 'hero-beer text-slate-950 shadow-md shadow-amber-500/25'
                      : 'hero-fairway text-white shadow-sm hover:brightness-105'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={2.3} />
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
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                  isActive
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'text-[var(--color-muted)] hover:bg-slate-100 hover:text-[var(--color-ink)]'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={isActive ? 2.4 : 2} />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Actions droite : rafraîchir + profil / sortie démo */}
        <div className="flex shrink-0 items-center gap-1.5">
          {isDemo && onExitDemo && (
            <button
              type="button"
              onClick={onExitDemo}
              className="inline-flex min-h-[40px] items-center rounded-xl border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
            >
              Connexion
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Rafraîchir les données"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)] text-[var(--color-muted)] transition hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>

          {currentPlayer && (
            <button
              type="button"
              onClick={() => onChange('profile')}
              className="hidden min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white pl-1.5 pr-3 transition hover:border-emerald-300 lg:inline-flex"
            >
              <span className="hero-fairway flex h-8 w-8 items-center justify-center rounded-xl font-display text-xs font-extrabold text-white">
                {getInitials(currentPlayer.display_name)}
              </span>
              <span className="max-w-[110px] truncate text-xs font-bold text-[var(--color-ink)]">
                {currentPlayer.display_name}
              </span>
            </button>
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
                  <Icon className="h-5 w-5" strokeWidth={2.3} />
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
              className={`flex min-h-[48px] flex-col items-center justify-center py-1 transition-colors ${
                isActive
                  ? 'text-emerald-700'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-emerald-100' : ''
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.4 : 2} />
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
