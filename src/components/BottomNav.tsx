import { Camera, Flag, MapPin, Trophy, User } from 'lucide-react';
import type { ActiveTab } from '../lib/database.types';

interface BottomNavProps {
  activeTab: ActiveTab;
  onChange: (tab: ActiveTab) => void;
}

const NAV_ITEMS: Array<{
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

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--color-hairline)] bg-white/95 backdrop-blur-md safe-bottom"
    >
      <div className="mx-auto grid max-w-[460px] grid-cols-5 items-end px-2 pt-1.5">
        {NAV_ITEMS.map(({ id, label, icon: Icon, featured }) => {
          const isActive = activeTab === id;

          if (featured) {
            return (
              <button
                key={id}
                id={`nav-tab-${id}`}
                type="button"
                onClick={() => onChange(id)}
                className="group flex flex-col items-center -mt-4 pb-0.5 focus:outline-none"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-md transition-all duration-150 ${
                    isActive
                      ? 'bg-[var(--color-amber)] text-white scale-105 shadow-[var(--color-amber)]/30'
                      : 'bg-[var(--color-fairway)] text-white group-active:scale-95'
                  }`}
                >
                  <Icon className="h-5 w-5" strokeWidth={2.2} />
                </span>
                <span
                  className={`mt-1 text-[11px] font-semibold tracking-tight ${
                    isActive ? 'text-[var(--color-amber)]' : 'text-[var(--color-fairway)]'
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
              className={`flex flex-col items-center py-1 transition-colors focus:outline-none ${
                isActive
                  ? 'text-[var(--color-fairway)]'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              <span
                className={`flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[var(--color-fairway-soft)]' : ''
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.3 : 1.9} />
              </span>
              <span className={`mt-0.5 text-[11px] ${isActive ? 'font-semibold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
