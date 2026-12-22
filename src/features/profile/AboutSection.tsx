import { BadgeMedallion } from '../../components/BadgeMedallion';
import { PROFILE_BADGE_GROUPS } from '../../components/BadgeTrophyWall';
import { BADGE_META } from '../../lib/format';
import { APP_ICONS } from '../../lib/iconRegistry';

const AwardIcon = APP_ICONS.awards;
const COPYRIGHT_YEAR = Math.max(2026, new Date().getFullYear());

const ABOUT_BADGE_SECTIONS: Array<{
  id: (typeof PROFILE_BADGE_GROUPS)[number]['id'];
  title: string;
  tag: string;
}> = [
  { id: 'auto_bonus', title: 'Trophées automatiques', tag: 'Calculé sur la carte' },
  { id: 'auto_malus', title: 'Chambrage automatique', tag: 'Calculé sur la carte' },
  { id: 'highlight', title: "Coups d'éclat", tag: 'Attribué en partie' },
  { id: 'chaos', title: 'Chaos & chambrage', tag: 'Attribué en partie' },
];

/**
 * Page « À propos » accessible depuis le menu du joueur :
 * - Guide synthétique des 20 badges Tee2Beer (source unique BADGE_META + médaillons illustrés)
 * - Crédit créateur LH Studio avec le blason circulaire
 */
export function AboutSection() {
  const groupsById = new Map(PROFILE_BADGE_GROUPS.map((g) => [g.id, g]));

  return (
    <div className="space-y-4 sm:space-y-5" data-testid="about-section">
      {/* Guide des 20 badges */}
      <div className="fun-card space-y-5 rounded-3xl p-4 sm:p-6">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-100/80 text-amber-700">
            <AwardIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-extrabold text-[var(--color-ink)] sm:text-lg">
              Les 20 badges Tee2Beer
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-muted)]">
              Les trophées automatiques sont calculés à partir des scores ; les coups d’éclat et le
              chambrage s’attribuent entre amis à la fin de la partie.
            </p>
          </div>
        </div>

        <div className="space-y-5">
          {ABOUT_BADGE_SECTIONS.map((section) => {
            const group = groupsById.get(section.id);
            if (!group) return null;

            return (
              <div key={section.id} className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-hairline)]/80 pb-1.5">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                    {section.title}
                  </h3>
                  <span className="rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--color-muted)]">
                    {section.tag}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {group.codes.map((code) => {
                    const meta = BADGE_META[code];
                    return (
                      <div
                        key={code}
                        className="flex items-center gap-3 rounded-2xl border border-[var(--color-hairline)]/70 bg-[var(--color-linen)]/45 p-2.5"
                      >
                        <BadgeMedallion
                          code={code}
                          polarity={meta.polarity}
                          size="sm"
                          unlocked
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-[var(--color-ink)]">
                            {meta.label}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted)]">
                            {meta.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Crédit créateur LH Studio */}
      <div
        data-testid="lh-studio-credit"
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f1f3a] via-[#162742] to-[#0a1529] p-5 text-white shadow-lg sm:p-6"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#d0b56e]/20 blur-2xl" />
        <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <img
            src="/lh-studio-logo.png"
            alt="Logo LH Studio"
            width={64}
            height={64}
            loading="lazy"
            decoding="async"
            className="h-16 w-16 shrink-0 rounded-full object-contain shadow-lg ring-2 ring-[#d0b56e]/50"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#e5c97b]">
              Conception &amp; développement
            </p>
            <h2 className="font-display mt-0.5 text-lg font-extrabold tracking-tight text-white">
              LH Studio
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-200/90">
              Tee2Beer est imaginé et développé par{' '}
              <strong className="font-extrabold text-white">LH Studio</strong> pour suivre vos
              parties de golf entre amis, du fairway jusqu’au 19e trou.
            </p>
            <p className="mt-2 text-[11px] font-semibold text-slate-300/80">
              © {COPYRIGHT_YEAR} LH Studio • Tous droits réservés
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
