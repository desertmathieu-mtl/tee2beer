export type AvatarThemeId = 'beer' | 'fairway' | 'sky' | 'coral' | 'slate' | 'violet';

export type AvatarSymbolId =
  | 'initials'
  | 'flag'
  | 'golfer'
  | 'beer'
  | 'trophy'
  | 'eagle'
  | 'flame'
  | 'target';

export interface PlayerAvatarConfig {
  theme: AvatarThemeId;
  symbol: AvatarSymbolId;
}

export const DEFAULT_AVATAR_CONFIG: PlayerAvatarConfig = {
  theme: 'beer',
  symbol: 'initials',
};

export const AVATAR_THEMES: Array<{
  id: AvatarThemeId;
  label: string;
  bgClass: string;
  textClass: string;
}> = [
  {
    id: 'beer',
    label: 'Bière dorée',
    bgClass: 'bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500',
    textClass: 'text-slate-950',
  },
  {
    id: 'fairway',
    label: 'Fairway',
    bgClass: 'bg-gradient-to-br from-emerald-400 via-emerald-600 to-teal-700',
    textClass: 'text-white',
  },
  {
    id: 'sky',
    label: 'Ciel bleu',
    bgClass: 'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600',
    textClass: 'text-white',
  },
  {
    id: 'coral',
    label: 'Corail',
    bgClass: 'bg-gradient-to-br from-rose-400 via-rose-500 to-red-600',
    textClass: 'text-white',
  },
  {
    id: 'violet',
    label: 'Clubhouse',
    bgClass: 'bg-gradient-to-br from-violet-400 via-purple-600 to-indigo-700',
    textClass: 'text-white',
  },
  {
    id: 'slate',
    label: 'Ardoise',
    bgClass: 'bg-gradient-to-br from-slate-600 via-slate-800 to-slate-950',
    textClass: 'text-amber-300',
  },
];

export const AVATAR_SYMBOLS: Array<{
  id: AvatarSymbolId;
  label: string;
  emoji: string | null;
}> = [
  { id: 'initials', label: 'Initiales', emoji: null },
  { id: 'flag', label: 'Drapeau', emoji: '⛳' },
  { id: 'golfer', label: 'Golfeur', emoji: '🏌️' },
  { id: 'beer', label: '19e trou', emoji: '🍺' },
  { id: 'trophy', label: 'Trophée', emoji: '🏆' },
  { id: 'eagle', label: 'Eagle', emoji: '🦅' },
  { id: 'flame', label: 'En feu', emoji: '🔥' },
  { id: 'target', label: 'Sniper', emoji: '🎯' },
];

export function sanitizeAvatarConfig(raw: unknown): PlayerAvatarConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_AVATAR_CONFIG;
  const candidate = raw as Partial<PlayerAvatarConfig>;
  const validTheme = AVATAR_THEMES.some((t) => t.id === candidate.theme)
    ? (candidate.theme as AvatarThemeId)
    : DEFAULT_AVATAR_CONFIG.theme;
  const validSymbol = AVATAR_SYMBOLS.some((s) => s.id === candidate.symbol)
    ? (candidate.symbol as AvatarSymbolId)
    : DEFAULT_AVATAR_CONFIG.symbol;
  return { theme: validTheme, symbol: validSymbol };
}

export const AVATAR_CANVAS_THEMES: Record<
  AvatarThemeId,
  { colors: [string, string]; fg: string }
> = {
  beer: { colors: ['#fcd34d', '#f97316'], fg: '#0f172a' },
  fairway: { colors: ['#34d399', '#0f766e'], fg: '#ffffff' },
  sky: { colors: ['#38bdf8', '#4f46e5'], fg: '#ffffff' },
  coral: { colors: ['#fb7185', '#dc2626'], fg: '#ffffff' },
  violet: { colors: ['#a78bfa', '#4338ca'], fg: '#ffffff' },
  slate: { colors: ['#475569', '#0f172a'], fg: '#fcd34d' },
};

const FALLBACK_THEME_ORDER: AvatarThemeId[] = [
  'fairway',
  'sky',
  'beer',
  'coral',
  'violet',
  'slate',
];

/**
 * Résout l'avatar d'un joueur : utilise sa config persistée (`player.avatar_config`)
 * si définie, sinon un thème d'initiales déterministe.
 */
export function resolvePlayerAvatar(
  player?: { avatar_config?: unknown } | null,
  fallbackIndex = 0
): PlayerAvatarConfig {
  if (player?.avatar_config && typeof player.avatar_config === 'object') {
    return sanitizeAvatarConfig(player.avatar_config);
  }
  const theme = FALLBACK_THEME_ORDER[Math.abs(fallbackIndex) % FALLBACK_THEME_ORDER.length];
  return { theme, symbol: 'initials' };
}

export function getAvatarSymbolEmoji(symbol: AvatarSymbolId): string | null {
  return AVATAR_SYMBOLS.find((s) => s.id === symbol)?.emoji ?? null;
}

export function readLocalAvatar(playerId: string): PlayerAvatarConfig {
  if (typeof window === 'undefined') return DEFAULT_AVATAR_CONFIG;
  try {
    const raw = window.localStorage.getItem(`tee2beer:avatar:${playerId}`);
    if (!raw) return DEFAULT_AVATAR_CONFIG;
    return sanitizeAvatarConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_AVATAR_CONFIG;
  }
}

export function writeLocalAvatar(playerId: string, config: PlayerAvatarConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`tee2beer:avatar:${playerId}`, JSON.stringify(config));
  } catch {
    // Stockage local indisponible
  }
}
