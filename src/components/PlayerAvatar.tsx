import {
  AVATAR_SYMBOLS,
  AVATAR_THEMES,
  DEFAULT_AVATAR_CONFIG,
  type PlayerAvatarConfig,
} from '../lib/avatar';
import { getInitials } from '../lib/format';

interface PlayerAvatarProps {
  name: string;
  config?: PlayerAvatarConfig | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, { box: string; text: string; emoji: string }> = {
  xs: { box: 'h-7 w-7', text: 'text-[11px]', emoji: 'text-sm' },
  sm: { box: 'h-8 w-8', text: 'text-xs', emoji: 'text-base' },
  md: { box: 'h-12 w-12', text: 'text-base', emoji: 'text-2xl' },
  lg: { box: 'h-16 w-16', text: 'text-xl', emoji: 'text-3xl' },
};

export function PlayerAvatar({
  name,
  config,
  size = 'sm',
  className = '',
}: PlayerAvatarProps) {
  const effective = config ?? DEFAULT_AVATAR_CONFIG;
  const theme = AVATAR_THEMES.find((t) => t.id === effective.theme) ?? AVATAR_THEMES[0];
  const sym = AVATAR_SYMBOLS.find((s) => s.id === effective.symbol) ?? AVATAR_SYMBOLS[0];
  const dims = SIZE_CLASSES[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-display font-extrabold shadow-xs ${dims.box} ${theme.bgClass} ${theme.textClass} ${className}`}
    >
      {sym.emoji ? (
        <span className={dims.emoji} aria-hidden="true">
          {sym.emoji}
        </span>
      ) : (
        <span className={dims.text}>{getInitials(name)}</span>
      )}
    </span>
  );
}
