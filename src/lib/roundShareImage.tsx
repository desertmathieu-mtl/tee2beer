import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  BadgeCode,
  BadgePolarity,
  Course,
  Player,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
} from './database.types';
import {
  BADGE_META,
  formatDateFr,
  formatDecimal,
  formatRelativePar,
  getInitials,
} from './format';
import { APP_ICONS, getBadgeVisual, type IconComponent } from './iconRegistry';
import {
  computeMatchWinnerMargin,
  computeRoundHoleHighlights,
  computeStrokeWinnerDiffVsSecond,
  formatSignedDiff,
  groupRoundBadgesByPlayer,
} from './roundHighlights';

export interface RoundShareInput {
  round: Round;
  course?: Course;
  parTotal: number;
  participants: RoundPlayer[];
  scores?: RoundScore[];
  badges: RoundBadge[];
  playersById: Record<string, Player>;
}

export interface ShareBadgePill {
  id: string;
  code: BadgeCode;
  polarity: BadgePolarity;
  label: string;
}

export interface SharePlayerBadgesRow {
  playerId: string;
  playerName: string;
  rankIndex: number;
  badges: ShareBadgePill[];
}

export interface ShareHoleHighlightEntry {
  playerId: string;
  playerName: string;
  holes: number[];
  holeLabel: string;
}

export interface ShareRankEntry {
  rank: number;
  playerName: string;
  totalStrokes: number;
  relativePar: string;
  equiv18: string;
  isWinner: boolean;
}

export interface RoundShareModel {
  courseName: string;
  dateLabel: string;
  holesLabel: string;
  parTotal: number;
  strokeWinner: {
    name: string;
    totalStrokes: number | null;
    relativePar: string | null;
    diffVsSecond: number | null;
  } | null;
  matchWinner: {
    name: string;
    holesWon: number;
    runnerUpHolesWon: number;
    diff: number;
  } | null;
  eagles: ShareHoleHighlightEntry[];
  birdies: ShareHoleHighlightEntry[];
  totalEagles: number;
  totalBirdies: number;
  ranking: ShareRankEntry[];
  badgesByPlayer: SharePlayerBadgesRow[];
  fileName: string;
  shareTitle: string;
  shareText: string;
}

export interface GeneratedRoundShareImage {
  blob: Blob;
  file: File;
  objectUrl: string;
  fileName: string;
  shareTitle: string;
  shareText: string;
  width: number;
  height: number;
}

const SHARE_BADGE_PRIORITY: Record<BadgeCode, number> = {
  remontada: 1,
  house_of_cards: 2,
  longest_drive: 3,
  best_iron_7: 4,
  best_approach: 5,
  best_putter: 6,
  woodcutter: 7,
  sandbox: 8,
  submarine: 9,
  windshield_wiper: 10,
  sniper: 11,
  lumberjack: 12,
  metronome: 13,
  rollercoaster: 14,
  red_lantern: 15,
  duel_victim: 16,
  clubhouse_pillar: 17,
  course_ghost: 18,
  stroke_winner: 19,
  match_play_king: 20,
};

function slugifyCourseName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

function formatHoleTags(holes: number[]): string {
  return holes.map((h) => `T${h}`).join(', ');
}

/**
 * Construit le modèle de données aligné sur le récap de partie :
 * Podium Stroke Play & Match Play, exploits Eagles/Birdies, classement et badges par joueur (Option A).
 */
export function buildRoundShareModel(input: RoundShareInput): RoundShareModel {
  const { round, course, parTotal, participants, scores = [], badges, playersById } = input;
  const courseName = course?.name ?? 'Partie de golf';
  const dateLabel = formatDateFr(round.played_on);
  const holesLabel = `${round.holes_played}T`;

  const sortedParticipants = [...participants].sort((a, b) => a.total_strokes - b.total_strokes);
  const rankIndexByPlayer = new Map<string, number>();
  sortedParticipants.forEach((p, idx) => rankIndexByPlayer.set(p.player_id, idx));

  const strokeWinnerPlayer = round.stroke_winner_id ? playersById[round.stroke_winner_id] : null;
  const strokeWinnerRow = round.stroke_winner_id
    ? sortedParticipants.find((p) => p.player_id === round.stroke_winner_id) ?? null
    : sortedParticipants[0] ?? null;

  const fallbackWinnerPlayer =
    strokeWinnerPlayer ?? (strokeWinnerRow ? playersById[strokeWinnerRow.player_id] ?? null : null);

  const effectiveStrokeWinnerId = round.stroke_winner_id ?? strokeWinnerRow?.player_id ?? null;
  const strokeDiffVsSecond = computeStrokeWinnerDiffVsSecond(
    sortedParticipants,
    effectiveStrokeWinnerId
  );

  const strokeWinner = fallbackWinnerPlayer
    ? {
        name: fallbackWinnerPlayer.display_name,
        totalStrokes: strokeWinnerRow ? strokeWinnerRow.total_strokes : null,
        relativePar: strokeWinnerRow
          ? formatRelativePar(strokeWinnerRow.total_strokes, strokeWinnerRow.par_total)
          : null,
        diffVsSecond: strokeDiffVsSecond,
      }
    : null;

  const matchWinnerPlayer = round.hole_play_winner_id
    ? playersById[round.hole_play_winner_id] ?? null
    : null;
  const matchMargin = computeMatchWinnerMargin(
    sortedParticipants,
    scores,
    round.hole_play_winner_id
  );
  const matchWinner =
    matchWinnerPlayer && matchMargin
      ? {
          name: matchWinnerPlayer.display_name,
          holesWon: matchMargin.holesWon,
          runnerUpHolesWon: matchMargin.runnerUpHolesWon,
          diff: matchMargin.diff,
        }
      : null;

  const holeHighlights = computeRoundHoleHighlights(scores, sortedParticipants);
  const eagles: ShareHoleHighlightEntry[] = holeHighlights.eagles.map((item) => ({
    playerId: item.playerId,
    playerName: playersById[item.playerId]?.display_name ?? 'Joueur',
    holes: item.holes,
    holeLabel: formatHoleTags(item.holes),
  }));
  const birdies: ShareHoleHighlightEntry[] = holeHighlights.birdies.map((item) => ({
    playerId: item.playerId,
    playerName: playersById[item.playerId]?.display_name ?? 'Joueur',
    holes: item.holes,
    holeLabel: formatHoleTags(item.holes),
  }));

  const ranking: ShareRankEntry[] = sortedParticipants.slice(0, 6).map((rp, idx) => ({
    rank: idx + 1,
    playerName: playersById[rp.player_id]?.display_name ?? 'Joueur',
    totalStrokes: rp.total_strokes,
    relativePar: formatRelativePar(rp.total_strokes, rp.par_total),
    equiv18: formatDecimal(rp.equiv_18, 1),
    isWinner:
      round.stroke_winner_id !== null
        ? rp.player_id === round.stroke_winner_id
        : idx === 0,
  }));

  // Option A : badges regroupés par joueur, sans stroke_winner ni match_play_king
  const sortedBadges = [...badges].sort((a, b) => {
    if (a.polarity !== b.polarity) return a.polarity === 'bonus' ? -1 : 1;
    return (SHARE_BADGE_PRIORITY[a.badge_code] ?? 99) - (SHARE_BADGE_PRIORITY[b.badge_code] ?? 99);
  });

  const badgesByPlayer: SharePlayerBadgesRow[] = groupRoundBadgesByPlayer(
    sortedBadges,
    sortedParticipants
  ).map((group, rowIdx) => ({
    playerId: group.playerId,
    playerName: playersById[group.playerId]?.display_name ?? 'Joueur',
    rankIndex: rankIndexByPlayer.get(group.playerId) ?? rowIdx,
    badges: group.badges.map((rb) => ({
      id: rb.id,
      code: rb.badge_code,
      polarity: rb.polarity,
      label: BADGE_META[rb.badge_code]?.shortLabel ?? rb.badge_code,
    })),
  }));

  const slug = slugifyCourseName(courseName) || 'partie';
  const fileName = `tee2beer-${slug}-${round.played_on}.png`;
  const shareTitle = `Tee2Beer — ${courseName}`;

  const textLines: string[] = [
    `⛳ ${courseName} — ${dateLabel} (${holesLabel}, Par ${parTotal})`,
  ];
  if (strokeWinner) {
    const strokeScoreSuffix =
      strokeWinner.totalStrokes !== null
        ? strokeWinner.diffVsSecond !== null && strokeWinner.diffVsSecond !== 0
          ? ` • ${strokeWinner.totalStrokes} (${formatSignedDiff(strokeWinner.diffVsSecond)})`
          : ` • ${strokeWinner.totalStrokes} (${strokeWinner.relativePar})`
        : '';
    textLines.push(`🏆 Stroke Play : ${strokeWinner.name}${strokeScoreSuffix}`);
  }
  if (matchWinner) {
    textLines.push(
      `🚩 Match Play : ${matchWinner.name}${
        matchWinner.diff > 0
          ? ` (${formatSignedDiff(matchWinner.diff)} ${matchWinner.diff > 1 ? 'trous' : 'trou'})`
          : ''
      }`
    );
  }
  if (eagles.length > 0) {
    textLines.push(
      `🦅 Eagle : ${eagles.map((e) => `${e.playerName} (${e.holeLabel})`).join(', ')}`
    );
  }
  if (birdies.length > 0) {
    textLines.push(
      `🐦 Birdie : ${birdies.map((b) => `${b.playerName} (${b.holeLabel})`).join(', ')}`
    );
  }
  if (ranking.length > 1) {
    textLines.push(
      ranking
        .map((r) => `${r.rank}. ${r.playerName} ${r.totalStrokes} (${r.relativePar})`)
        .join(' | ')
    );
  }
  if (badgesByPlayer.length > 0) {
    textLines.push(
      badgesByPlayer
        .map((row) => `${row.playerName} : ${row.badges.map((b) => b.label).join(', ')}`)
        .join(' • ')
    );
  }
  textLines.push('🍺 tee2beer.com');

  return {
    courseName,
    dateLabel,
    holesLabel,
    parTotal,
    strokeWinner,
    matchWinner,
    eagles,
    birdies,
    totalEagles: holeHighlights.totalEagles,
    totalBirdies: holeHighlights.totalBirdies,
    ranking,
    badgesByPlayer,
    fileName,
    shareTitle,
    shareText: textLines.join('\n'),
  };
}

// ============================================================================
// PALETTES MÉDAILLONS CANVAS (MIROIR DE iconRegistry.tsx & RoundDetailSheet)
// ============================================================================

const MEDALLION_GRADIENTS: Record<BadgeCode, [string, string]> = {
  longest_drive: ['#fbbf24', '#d97706'],
  best_iron_7: ['#facc15', '#f97316'],
  best_approach: ['#34d399', '#047857'],
  best_putter: ['#38bdf8', '#4f46e5'],
  woodcutter: ['#f43f5e', '#b45309'],
  sandbox: ['#fb923c', '#e11d48'],
  submarine: ['#06b6d4', '#4338ca'],
  windshield_wiper: ['#d946ef', '#db2777'],
  stroke_winner: ['#10b981', '#0f766e'],
  match_play_king: ['#10b981', '#0f766e'],
  remontada: ['#10b981', '#0f766e'],
  sniper: ['#10b981', '#0f766e'],
  metronome: ['#10b981', '#0f766e'],
  clubhouse_pillar: ['#10b981', '#0f766e'],
  red_lantern: ['#f43f5e', '#b91c1c'],
  duel_victim: ['#f43f5e', '#b91c1c'],
  house_of_cards: ['#f43f5e', '#b91c1c'],
  lumberjack: ['#f43f5e', '#b91c1c'],
  rollercoaster: ['#f43f5e', '#b91c1c'],
  course_ghost: ['#f43f5e', '#b91c1c'],
};

const PLAYER_AVATAR_PALETTES: Array<{ bg: string; fg: string }> = [
  { bg: '#059669', fg: '#ffffff' },
  { bg: '#0284c7', fg: '#ffffff' },
  { bg: '#f59e0b', fg: '#0f172a' },
  { bg: '#e11d48', fg: '#ffffff' },
  { bg: '#4f46e5', fg: '#ffffff' },
];

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function renderIconToImage(
  Icon: IconComponent,
  color = '#ffffff',
  size = 64
): Promise<HTMLImageElement | null> {
  try {
    let markup = renderToStaticMarkup(
      createElement(Icon, {
        width: size,
        height: size,
        color,
        strokeWidth: 2.2,
      })
    );
    if (!markup.includes('xmlns=')) {
      markup = markup.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    markup = markup.replaceAll('currentColor', color);
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
    return loadImage(dataUrl);
  } catch {
    return Promise.resolve(null);
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(truncateText(ctx, current, maxWidth));
  }
  return lines.length > 0 ? lines : [truncateText(ctx, text, maxWidth)];
}

interface PillLayoutItem<T> {
  item: T;
  x: number;
  y: number;
  w: number;
}

function layoutWrappedPills<T>(
  items: T[],
  measureWidth: (item: T) => number,
  maxWidth: number,
  pillH: number,
  gapX: number,
  gapY: number
): { placements: PillLayoutItem<T>[]; totalHeight: number } {
  const placements: PillLayoutItem<T>[] = [];
  let curX = 0;
  let curY = 0;

  for (const item of items) {
    const w = Math.min(measureWidth(item), maxWidth);
    if (curX > 0 && curX + w > maxWidth) {
      curX = 0;
      curY += pillH + gapY;
    }
    placements.push({ item, x: curX, y: curY, w });
    curX += w + gapX;
  }

  const totalHeight = placements.length > 0 ? curY + pillH : 0;
  return { placements, totalHeight };
}

function drawGlowingMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  gradColors: [string, string],
  ringColor: string,
  shadowColor: string,
  iconImg: HTMLImageElement | null,
  iconSize: number,
  cornerTag?: { text: string; bg: string }
) {
  const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  grad.addColorStop(0, gradColors[0]);
  grad.addColorStop(1, gradColors[1]);

  ctx.save();
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  if (iconImg) {
    ctx.drawImage(iconImg, cx - iconSize / 2, cy - iconSize / 2, iconSize, iconSize);
  }

  if (cornerTag) {
    ctx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
    const tw = ctx.measureText(cornerTag.text).width;
    const pw = Math.max(46, tw + 18);
    const ph = 30;
    const px = cx + radius - pw * 0.42;
    const py = cy - radius - 4;

    drawRoundedRect(ctx, px, py, pw, ph, ph / 2);
    ctx.fillStyle = cornerTag.bg;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cornerTag.text, px + pw / 2, py + ph / 2 + 1);
    ctx.textAlign = 'left';
  }
}

/**
 * Génère une carte PNG haute résolution (1080px de large) festive & prête pour WhatsApp,
 * miroir fidèle du récap de partie : Podium Stroke Play & Match Play façon médaillons,
 * exploits Eagles & Birdies, classement et badges regroupés par joueur (Option A).
 */
export async function generateRoundShareImage(
  input: RoundShareInput
): Promise<GeneratedRoundShareImage> {
  const model = buildRoundShareModel(input);

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => window.setTimeout(resolve, 400)),
    ]);
  }

  const W = 1080;
  const PAD = 56;
  const CONTENT_W = W - PAD * 2;
  const sectionSpacing = 26;

  // Canvas de mesure pour calculer les hauteurs dynamiques sans jamais couper ni chevaucher
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');

  let courseLines = [model.courseName];
  if (mCtx) {
    mCtx.font = '800 46px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    courseLines = wrapTextLines(mCtx, model.courseName, CONTENT_W, 2);
  }

  const headerH = 110 + courseLines.length * 54 + 48;

  // Podium Vainqueurs (Stroke Play & Match Play)
  const hasStroke = Boolean(model.strokeWinner);
  const hasMatch = Boolean(model.matchWinner);
  const hasBothWinners = hasStroke && hasMatch;
  const podiumCardH = hasStroke || hasMatch ? (hasBothWinners ? 276 : 196) : 0;

  // Exploits Eagles / Birdies
  const hasEagles = model.totalEagles > 0;
  const hasBirdies = model.totalBirdies > 0;
  const hasBothHighlights = hasEagles && hasBirdies;
  const highlightGap = 22;
  const highlightCardW = hasBothHighlights ? (CONTENT_W - highlightGap) / 2 : CONTENT_W;
  const highlightTextW = highlightCardW - 158;
  const highlightPillH = 38;

  const measureHighlightPillW = (entry: ShareHoleHighlightEntry): number => {
    if (!mCtx) return 180;
    mCtx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
    const nameW = mCtx.measureText(entry.playerName).width;
    mCtx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
    const holesW = mCtx.measureText(entry.holeLabel).width;
    return Math.ceil(nameW + holesW + 38);
  };

  const eagleLayout = hasEagles
    ? layoutWrappedPills(model.eagles, measureHighlightPillW, highlightTextW, highlightPillH, 10, 10)
    : { placements: [], totalHeight: 0 };
  const birdieLayout = hasBirdies
    ? layoutWrappedPills(
        model.birdies,
        measureHighlightPillW,
        highlightTextW,
        highlightPillH,
        10,
        10
      )
    : { placements: [], totalHeight: 0 };

  const highlightCardH =
    hasEagles || hasBirdies
      ? Math.max(124, 62 + Math.max(eagleLayout.totalHeight, birdieLayout.totalHeight) + 22)
      : 0;

  // Classement
  const rankingCardH =
    model.ranking.length > 0 ? 74 + model.ranking.length * 60 + 18 : 0;

  // Option A — Badges par joueur (lignes compactes + pilules wrappées sans 3e ligne)
  const badgeRowLeftW = 224;
  const badgePillAreaW = CONTENT_W - 64 - badgeRowLeftW - 16;
  const badgePillH = 48;

  const measureBadgePillW = (pill: ShareBadgePill): number => {
    if (!mCtx) return 170;
    mCtx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
    return Math.ceil(46 + mCtx.measureText(pill.label).width + 22);
  };

  const playerBadgeLayouts = model.badgesByPlayer.map((row) => {
    const laid = layoutWrappedPills(
      row.badges,
      measureBadgePillW,
      badgePillAreaW,
      badgePillH,
      12,
      10
    );
    const rowH = Math.max(82, laid.totalHeight + 34);
    return { row, laid, rowH };
  });

  const badgesCardH =
    playerBadgeLayouts.length > 0
      ? 68 + playerBadgeLayouts.reduce((acc, r) => acc + r.rowH, 0) + 14
      : 0;

  const footerH = 88;
  let totalH = PAD + headerH;
  if (podiumCardH > 0) totalH += sectionSpacing + podiumCardH;
  if (highlightCardH > 0) totalH += sectionSpacing + highlightCardH;
  if (rankingCardH > 0) totalH += sectionSpacing + rankingCardH;
  if (badgesCardH > 0) totalH += sectionSpacing + badgesCardH;
  totalH += 32 + footerH + 26;

  const H = Math.max(1080, Math.round(totalH));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error("Impossible d'initialiser le rendu d'image sur cet appareil.");
  }

  // Préchargement en parallèle du logo + icônes SVG officielles d'iconRegistry.tsx
  const uniqueBadgeCodes = Array.from(
    new Set(model.badgesByPlayer.flatMap((r) => r.badges.map((b) => b.code)))
  );
  const [logoImg, crownImg, matchFlagImg, eagleImg, birdieImg, beerImg, ...badgeImgs] =
    await Promise.all([
      loadImage('/icon-192.png'),
      renderIconToImage(APP_ICONS.strokePlay, '#ffffff', 64),
      renderIconToImage(APP_ICONS.matchPlay, '#ffffff', 64),
      hasEagles ? renderIconToImage(APP_ICONS.eagle, '#ffffff', 52) : Promise.resolve(null),
      hasBirdies ? renderIconToImage(APP_ICONS.birdie, '#ffffff', 52) : Promise.resolve(null),
      renderIconToImage(APP_ICONS.beer, '#fbbf24', 36),
      ...uniqueBadgeCodes.map((code) => {
        const visual = getBadgeVisual(code);
        return renderIconToImage(visual.icon, '#ffffff', 36);
      }),
    ]);

  const badgeIconMap = new Map<BadgeCode, HTMLImageElement | null>();
  uniqueBadgeCodes.forEach((code, idx) => {
    badgeIconMap.set(code, badgeImgs[idx] ?? null);
  });

  // --------------------------------------------------------------------------
  // 1. FOND FAIRWAY + AMBIANCE 19e TROU
  // --------------------------------------------------------------------------
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#065f46');
  bgGrad.addColorStop(0.45, '#047857');
  bgGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glowTop = ctx.createRadialGradient(W - 110, 120, 20, W - 110, 120, 420);
  glowTop.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
  glowTop.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, W, H);

  const glowBottom = ctx.createRadialGradient(140, H - 140, 20, 140, H - 140, 460);
  glowBottom.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
  glowBottom.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(W * 0.9, 120 + i * 28, 220 + i * 95, Math.PI * 0.5, Math.PI * 1.35);
    ctx.stroke();
  }
  const confetti = [
    { x: 96, y: 200, r: 5, c: 'rgba(251,191,36,0.45)' },
    { x: 965, y: 250, r: 7, c: 'rgba(251,191,36,0.5)' },
    { x: 910, y: 155, r: 4, c: 'rgba(167,243,208,0.55)' },
    { x: 145, y: 310, r: 4, c: 'rgba(167,243,208,0.4)' },
    { x: 990, y: 390, r: 5, c: 'rgba(251,191,36,0.35)' },
  ];
  for (const dot of confetti) {
    ctx.fillStyle = dot.c;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  let y = PAD;

  // --------------------------------------------------------------------------
  // 2. EN-TÊTE MARQUE + PARCOURS
  // --------------------------------------------------------------------------
  const logoSize = 72;
  ctx.save();
  ctx.beginPath();
  ctx.arc(PAD + logoSize / 2, y + logoSize / 2, logoSize / 2 + 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PAD + logoSize / 2, y + logoSize / 2, logoSize / 2, 0, Math.PI * 2);
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, PAD, y, logoSize, logoSize);
  } else {
    ctx.fillStyle = '#059669';
    ctx.fillRect(PAD, y, logoSize, logoSize);
  }
  ctx.restore();

  ctx.font = '800 38px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const brandX = PAD + logoSize + 18;
  const brandY = y + logoSize / 2 + 1;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Tee', brandX, brandY);
  const teeW = ctx.measureText('Tee').width;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('2', brandX + teeW, brandY);
  const twoW = ctx.measureText('2').width;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Beer', brandX + teeW + twoW, brandY);

  const metaPillText = `${model.holesLabel} • PAR ${model.parTotal}`;
  ctx.font = '800 22px "JetBrains Mono", ui-monospace, monospace';
  const pillTextW = ctx.measureText(metaPillText).width;
  const pillW = pillTextW + 44;
  const pillH = 48;
  const pillX = W - PAD - pillW;
  const pillY = y + (logoSize - pillH) / 2;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'center';
  ctx.fillText(metaPillText, pillX + pillW / 2, pillY + pillH / 2 + 1);
  ctx.textAlign = 'left';

  y += logoSize + 32;

  ctx.font = '800 46px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  for (const line of courseLines) {
    ctx.fillText(line, PAD, y);
    y += 54;
  }

  y += 6;
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#a7f3d0';
  ctx.fillText(model.dateLabel, PAD, y);
  y += 36;

  // --------------------------------------------------------------------------
  // 3. PODIUM VAINQUEURS (STROKE PLAY & MATCH PLAY — STYLE MÉDAILLONS PROFIL)
  // --------------------------------------------------------------------------
  if (podiumCardH > 0) {
    y += sectionSpacing;
    const podiumGap = 24;

    if (hasBothWinners && model.strokeWinner && model.matchWinner) {
      const cardW = (CONTENT_W - podiumGap) / 2;

      const drawPodiumCard = (
        x: number,
        config: {
          bgTop: string;
          border: string;
          label: string;
          labelColor: string;
          winnerName: string;
          bigValue: string;
          unit: string;
          unitColor: string;
          grad: [string, string];
          ring: string;
          shadow: string;
          icon: HTMLImageElement | null;
          tag?: { text: string; bg: string };
        }
      ) => {
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
        ctx.shadowBlur = 28;
        ctx.shadowOffsetY = 10;
        drawRoundedRect(ctx, x, y, cardW, podiumCardH, 32);
        const cardGrad = ctx.createLinearGradient(x, y, x, y + podiumCardH);
        cardGrad.addColorStop(0, config.bgTop);
        cardGrad.addColorStop(1, '#ffffff');
        ctx.fillStyle = cardGrad;
        ctx.fill();
        ctx.restore();

        drawRoundedRect(ctx, x, y, cardW, podiumCardH, 32);
        ctx.strokeStyle = config.border;
        ctx.lineWidth = 3;
        ctx.stroke();

        const cx = x + cardW / 2;
        drawGlowingMedallion(
          ctx,
          cx,
          y + 72,
          42,
          config.grad,
          config.ring,
          config.shadow,
          config.icon,
          48,
          config.tag
        );

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = config.labelColor;
        ctx.fillText(config.label, cx, y + 132);

        ctx.font = '800 34px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(truncateText(ctx, config.winnerName, cardW - 44), cx, y + 160);

        if (config.bigValue) {
          ctx.font = '800 40px "JetBrains Mono", ui-monospace, monospace';
          const numW = ctx.measureText(config.bigValue).width;
          ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
          const unitW = config.unit ? ctx.measureText(config.unit).width + 10 : 0;
          const startX = cx - (numW + unitW) / 2;

          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          ctx.font = '800 40px "JetBrains Mono", ui-monospace, monospace';
          ctx.fillStyle = '#0f172a';
          ctx.fillText(config.bigValue, startX, y + 248);

          if (config.unit) {
            ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
            ctx.fillStyle = config.unitColor;
            ctx.fillText(config.unit, startX + numW + 10, y + 246);
          }
        } else if (config.unit) {
          ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillStyle = config.unitColor;
          ctx.fillText(config.unit, cx, y + 216);
        }

        ctx.textAlign = 'left';
      };

      const strokeUnit =
        model.strokeWinner.totalStrokes !== null
          ? model.strokeWinner.diffVsSecond !== null && model.strokeWinner.diffVsSecond !== 0
            ? `(${formatSignedDiff(model.strokeWinner.diffVsSecond)})`
            : 'coups'
          : '';

      drawPodiumCard(PAD, {
        bgTop: '#fffbeb',
        border: '#fcd34d',
        label: 'STROKE PLAY',
        labelColor: '#b45309',
        winnerName: model.strokeWinner.name,
        bigValue:
          model.strokeWinner.totalStrokes !== null ? String(model.strokeWinner.totalStrokes) : '',
        unit: strokeUnit,
        unitColor: '#92400e',
        grad: ['#fbbf24', '#ea580c'],
        ring: 'rgba(253, 230, 138, 0.9)',
        shadow: 'rgba(245, 158, 11, 0.45)',
        icon: crownImg,
        tag: model.strokeWinner.relativePar
          ? { text: model.strokeWinner.relativePar, bg: '#d97706' }
          : undefined,
      });

      drawPodiumCard(PAD + cardW + podiumGap, {
        bgTop: '#f0f9ff',
        border: '#7dd3fc',
        label: 'MATCH PLAY',
        labelColor: '#0369a1',
        winnerName: model.matchWinner.name,
        bigValue:
          model.matchWinner.diff > 0 ? formatSignedDiff(model.matchWinner.diff) : '',
        unit:
          model.matchWinner.diff > 0
            ? model.matchWinner.diff > 1
              ? 'trous'
              : 'trou'
            : 'Trou par trou',
        unitColor: '#075985',
        grad: ['#38bdf8', '#4f46e5'],
        ring: 'rgba(186, 230, 253, 0.9)',
        shadow: 'rgba(14, 165, 233, 0.42)',
        icon: matchFlagImg,
        tag:
          model.matchWinner.diff > 0
            ? { text: formatSignedDiff(model.matchWinner.diff), bg: '#0369a1' }
            : undefined,
      });
    } else if (model.strokeWinner) {
      // Carte large unique si seul Stroke Play existe
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      drawRoundedRect(ctx, PAD, y, CONTENT_W, podiumCardH, 32);
      const winGrad = ctx.createLinearGradient(PAD, y, PAD + CONTENT_W, y + podiumCardH);
      winGrad.addColorStop(0, '#fffbeb');
      winGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = winGrad;
      ctx.fill();
      ctx.restore();

      drawRoundedRect(ctx, PAD, y, CONTENT_W, podiumCardH, 32);
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 3;
      ctx.stroke();

      drawGlowingMedallion(
        ctx,
        PAD + 84,
        y + podiumCardH / 2,
        46,
        ['#fbbf24', '#ea580c'],
        'rgba(253, 230, 138, 0.9)',
        'rgba(245, 158, 11, 0.45)',
        crownImg,
        52,
        model.strokeWinner.relativePar
          ? { text: model.strokeWinner.relativePar, bg: '#d97706' }
          : undefined
      );

      ctx.textBaseline = 'top';
      ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#b45309';
      ctx.fillText('STROKE PLAY', PAD + 160, y + 48);

      ctx.font = '800 48px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(truncateText(ctx, model.strokeWinner.name, 520), PAD + 160, y + 80);

      if (model.strokeWinner.totalStrokes !== null) {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.font = '800 54px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(String(model.strokeWinner.totalStrokes), PAD + CONTENT_W - 40, y + 84);
        ctx.font = '800 24px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = '#92400e';
        const soloUnit =
          model.strokeWinner.diffVsSecond !== null && model.strokeWinner.diffVsSecond !== 0
            ? `(${formatSignedDiff(model.strokeWinner.diffVsSecond)})`
            : 'coups';
        ctx.fillText(soloUnit, PAD + CONTENT_W - 40, y + 132);
        ctx.textAlign = 'left';
      }
    }

    y += podiumCardH;
  }

  // --------------------------------------------------------------------------
  // 4. EXPLOITS EAGLES (-2) & BIRDIES (-1) — UNIQUEMENT S'IL Y EN A
  // --------------------------------------------------------------------------
  if (highlightCardH > 0) {
    y += sectionSpacing;

    const drawHighlightCard = (
      x: number,
      w: number,
      config: {
        bgLeft: string;
        bgRight: string;
        border: string;
        title: string;
        titleColor: string;
        grad: [string, string];
        ring: string;
        shadow: string;
        icon: HTMLImageElement | null;
        deltaTag: { text: string; bg: string };
        pillBg: string;
        pillBorder: string;
        pillText: string;
        pillHole: string;
        placements: PillLayoutItem<ShareHoleHighlightEntry>[];
      }
    ) => {
      drawRoundedRect(ctx, x, y, w, highlightCardH, 28);
      const grad = ctx.createLinearGradient(x, y, x + w, y);
      grad.addColorStop(0, config.bgLeft);
      grad.addColorStop(0.6, '#ffffff');
      grad.addColorStop(1, config.bgRight);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = config.border;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      drawGlowingMedallion(
        ctx,
        x + 62,
        y + highlightCardH / 2,
        34,
        config.grad,
        config.ring,
        config.shadow,
        config.icon,
        38,
        config.deltaTag
      );

      const contentX = x + 136;
      ctx.textBaseline = 'top';
      ctx.font = '800 18px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = config.titleColor;
      ctx.fillText(config.title, contentX, y + 22);

      const pillsTop = y + 54;
      for (const p of config.placements) {
        const px = contentX + p.x;
        const py = pillsTop + p.y;
        drawRoundedRect(ctx, px, py, p.w, highlightPillH, highlightPillH / 2);
        ctx.fillStyle = config.pillBg;
        ctx.fill();
        ctx.strokeStyle = config.pillBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textBaseline = 'middle';
        ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = config.pillText;
        ctx.fillText(p.item.playerName, px + 14, py + highlightPillH / 2 + 1);
        const nw = ctx.measureText(p.item.playerName).width;

        ctx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = config.pillHole;
        ctx.fillText(p.item.holeLabel, px + 14 + nw + 10, py + highlightPillH / 2 + 1);
      }
    };

    let hx = PAD;
    if (hasEagles) {
      drawHighlightCard(hx, highlightCardW, {
        bgLeft: '#fffbeb',
        bgRight: '#fef3c7',
        border: '#fcd34d',
        title: model.totalEagles > 1 ? `EAGLES (${model.totalEagles})` : 'EAGLE',
        titleColor: '#b45309',
        grad: ['#fbbf24', '#ea580c'],
        ring: 'rgba(253, 230, 138, 0.9)',
        shadow: 'rgba(245, 158, 11, 0.35)',
        icon: eagleImg,
        deltaTag: { text: '-2', bg: '#d97706' },
        pillBg: '#fef3c7',
        pillBorder: '#fcd34d',
        pillText: '#451a03',
        pillHole: '#b45309',
        placements: eagleLayout.placements,
      });
      hx += highlightCardW + highlightGap;
    }

    if (hasBirdies) {
      drawHighlightCard(hx, highlightCardW, {
        bgLeft: '#ecfdf5',
        bgRight: '#d1fae5',
        border: '#6ee7b7',
        title: model.totalBirdies > 1 ? `BIRDIES (${model.totalBirdies})` : 'BIRDIE',
        titleColor: '#047857',
        grad: ['#34d399', '#0d9488'],
        ring: 'rgba(167, 243, 208, 0.9)',
        shadow: 'rgba(16, 185, 129, 0.35)',
        icon: birdieImg,
        deltaTag: { text: '-1', bg: '#047857' },
        pillBg: '#d1fae5',
        pillBorder: '#6ee7b7',
        pillText: '#022c22',
        pillHole: '#047857',
        placements: birdieLayout.placements,
      });
    }

    y += highlightCardH;
  }

  // --------------------------------------------------------------------------
  // 5. CLASSEMENT RAPIDE DES JOUEURS
  // --------------------------------------------------------------------------
  if (model.ranking.length > 0) {
    y += sectionSpacing;

    drawRoundedRect(ctx, PAD, y, CONTENT_W, rankingCardH, 32);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();

    ctx.textBaseline = 'top';
    ctx.font = '800 20px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#047857';
    ctx.fillText('CLASSEMENT', PAD + 32, y + 24);

    ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText('BRUT   ÉQ.18', PAD + CONTENT_W - 32, y + 25);
    ctx.textAlign = 'left';

    let rowY = y + 62;
    const rankColors = ['#fbbf24', '#cbd5e1', '#fdba74'];

    model.ranking.forEach((row, idx) => {
      if (idx > 0) {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(PAD + 32, rowY);
        ctx.lineTo(PAD + CONTENT_W - 32, rowY);
        ctx.stroke();
      }

      const midY = rowY + 30;
      if (row.isWinner) {
        drawRoundedRect(ctx, PAD + 16, rowY + 5, CONTENT_W - 32, 50, 16);
        ctx.fillStyle = 'rgba(236, 253, 245, 0.95)';
        ctx.fill();
      }

      const circleX = PAD + 52;
      ctx.beginPath();
      ctx.arc(circleX, midY, 17, 0, Math.PI * 2);
      ctx.fillStyle = rankColors[idx] ?? '#e2e8f0';
      ctx.fill();

      ctx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(row.rank), circleX, midY + 1);
      ctx.textAlign = 'left';

      ctx.font = '800 25px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(truncateText(ctx, row.playerName, 440), PAD + 86, midY + 1);

      ctx.textAlign = 'right';
      ctx.font = '700 21px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#64748b';
      ctx.fillText(row.equiv18, PAD + CONTENT_W - 32, midY + 1);

      ctx.font = '800 24px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = row.isWinner ? '#047857' : '#0f172a';
      ctx.fillText(`${row.totalStrokes} (${row.relativePar})`, PAD + CONTENT_W - 148, midY + 1);
      ctx.textAlign = 'left';

      rowY += 60;
    });

    y += rankingCardH;
  }

  // --------------------------------------------------------------------------
  // 6. BADGES PAR JOUEUR (OPTION A — LIGNES COMPACTES + PILULES, SANS 3e LIGNE)
  // --------------------------------------------------------------------------
  if (playerBadgeLayouts.length > 0) {
    y += sectionSpacing;

    drawRoundedRect(ctx, PAD, y, CONTENT_W, badgesCardH, 32);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();

    ctx.textBaseline = 'top';
    ctx.font = '800 20px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#047857';
    ctx.fillText('BADGES PAR JOUEUR', PAD + 32, y + 24);

    let rowY = y + 60;
    const pillsStartX = PAD + 32 + badgeRowLeftW + 16;

    playerBadgeLayouts.forEach(({ row, laid, rowH }, idx) => {
      if (idx > 0) {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(PAD + 32, rowY);
        ctx.lineTo(PAD + CONTENT_W - 32, rowY);
        ctx.stroke();
      }

      const rowMidY = rowY + rowH / 2;
      const palette =
        PLAYER_AVATAR_PALETTES[row.rankIndex % PLAYER_AVATAR_PALETTES.length] ??
        PLAYER_AVATAR_PALETTES[0];

      // Avatar rond avec initiale(s)
      const avX = PAD + 56;
      ctx.beginPath();
      ctx.arc(avX, rowMidY, 22, 0, Math.PI * 2);
      ctx.fillStyle = palette.bg;
      ctx.fill();

      ctx.font = '800 18px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = palette.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getInitials(row.playerName), avX, rowMidY + 1);
      ctx.textAlign = 'left';

      // Prénom + nombre de badges
      ctx.font = '800 23px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'bottom';
      ctx.fillText(truncateText(ctx, row.playerName, badgeRowLeftW - 64), PAD + 90, rowMidY + 1);

      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.textBaseline = 'top';
      ctx.fillText(
        `${row.badges.length} ${row.badges.length > 1 ? 'badges' : 'badge'}`,
        PAD + 90,
        rowMidY + 4
      );

      // Pilules compactes centrées verticalement dans la ligne
      const pillsTopY = rowY + (rowH - laid.totalHeight) / 2;
      for (const p of laid.placements) {
        const px = pillsStartX + p.x;
        const py = pillsTopY + p.y;
        const isPositive = p.item.polarity === 'bonus';

        drawRoundedRect(ctx, px, py, p.w, badgePillH, badgePillH / 2);
        ctx.fillStyle = isPositive ? '#ecfdf5' : '#fff1f2';
        ctx.fill();
        ctx.strokeStyle = isPositive ? '#6ee7b7' : '#fda4af';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Mini médaillon coloré avec icône officielle
        const mCx = px + 24;
        const mCy = py + badgePillH / 2;
        const mR = 17;
        const [c1, c2] =
          MEDALLION_GRADIENTS[p.item.code] ??
          (isPositive ? ['#10b981', '#0f766e'] : ['#f43f5e', '#b91c1c']);
        const mGrad = ctx.createLinearGradient(mCx - mR, mCy - mR, mCx + mR, mCy + mR);
        mGrad.addColorStop(0, c1);
        mGrad.addColorStop(1, c2);

        ctx.beginPath();
        ctx.arc(mCx, mCy, mR, 0, Math.PI * 2);
        ctx.fillStyle = mGrad;
        ctx.fill();

        const iconImg = badgeIconMap.get(p.item.code);
        if (iconImg) {
          ctx.drawImage(iconImg, mCx - 11, mCy - 11, 22, 22);
        }

        // Titre court uniquement (zéro 3e ligne)
        ctx.textBaseline = 'middle';
        ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = isPositive ? '#065f46' : '#9f1239';
        ctx.fillText(truncateText(ctx, p.item.label, p.w - 60), px + 48, py + badgePillH / 2 + 1);
      }

      rowY += rowH;
    });

    y += badgesCardH;
  }

  // --------------------------------------------------------------------------
  // 7. PIED DE PAGE TEE2BEER
  // --------------------------------------------------------------------------
  const footerY = H - 80;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, footerY - 22);
  ctx.lineTo(W - PAD, footerY - 22);
  ctx.stroke();

  if (beerImg) {
    ctx.drawImage(beerImg, PAD, footerY - 2, 32, 32);
  }
  ctx.textBaseline = 'middle';
  ctx.font = '800 24px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('tee2beer.com', PAD + 44, footerY + 15);

  ctx.textAlign = 'right';
  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(209, 250, 229, 0.85)';
  ctx.fillText('Du fairway au 19e trou', W - PAD, footerY + 15);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (res) => {
        if (res) resolve(res);
        else reject(new Error("Impossible de générer l'image PNG."));
      },
      'image/png',
      0.95
    );
  });

  const file = new File([blob], model.fileName, { type: 'image/png' });
  const objectUrl = URL.createObjectURL(blob);

  return {
    blob,
    file,
    objectUrl,
    fileName: model.fileName,
    shareTitle: model.shareTitle,
    shareText: model.shareText,
    width: W,
    height: H,
  };
}
