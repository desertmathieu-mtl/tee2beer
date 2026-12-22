interface StudioFooterProps {
  className?: string;
}

const COPYRIGHT_YEAR = Math.max(2026, new Date().getFullYear());

/**
 * Pied de page discret avec le blason circulaire LH Studio et la mention copyright.
 */
export function StudioFooter({ className = '' }: StudioFooterProps) {
  return (
    <footer
      data-testid="studio-footer"
      className={`flex items-center justify-center gap-2.5 text-xs text-[var(--color-muted)] ${className}`}
    >
      <img
        src="/lh-studio-logo.png"
        alt="LH Studio"
        width={28}
        height={28}
        loading="lazy"
        decoding="async"
        className="h-7 w-7 shrink-0 rounded-full object-contain shadow-2xs ring-1 ring-[#162742]/15"
      />
      <p className="text-[11px] font-semibold tracking-tight text-[var(--color-muted)]">
        © {COPYRIGHT_YEAR}{' '}
        <span className="font-extrabold text-[var(--color-ink)]">LH Studio</span>
        <span className="mx-1.5 opacity-45">•</span>
        <span>Tous droits réservés</span>
      </p>
    </footer>
  );
}
