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
} from './database.types';
import { BADGE_META, formatDateFr, formatDecimal, formatRelativePar } from './format';
import { APP_ICONS, getBadgeVisual, type IconComponent } from './iconRegistry';

export interface RoundShareInput {
  round: Round;
  course?: Course;
  parTotal: number;
  participants: RoundPlayer[];
  badges: RoundBadge[];
  playersById: Record<string, Player>;
}

export interface ShareBadgeEntry {
  id: string;
  code: BadgeCode;
  polarity: BadgePolarity;
  label: string;
  playerName: string;
  detail: string | null;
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
  } | null;
  matchWinnerName: string | null;
  ranking: ShareRankEntry[];
  badges: ShareBadgeEntry[];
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

function formatShareBadgeDetail(badge: RoundBadge): string | null {
  const m = badge.meta_json;
  if (!m) return null;
  if (typeof m.deficit_overcome === 'number') return `+${m.deficit_overcome} coups remontés`;
  if (typeof m.lost_lead === 'number') return `${m.lost_lead} coups perdus`;
  if (typeof m.pars_or_better === 'number') return `${m.pars_or_better} pars+`;
  if (typeof m.big_scores === 'number') return `${m.big_scores} doubles+`;
  if (typeof m.std_dev === 'number') return `Écart ±${m.std_dev}`;
  return null;
}

function slugifyCourseName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

/**
 * Construit le modèle de données propre pour la carte image et le texte de partage WhatsApp.
 */
export function buildRoundShareModel(input: RoundShareInput): RoundShareModel {
  const { round, course, parTotal, participants, badges, playersById } = input;
  const courseName = course?.name ?? 'Partie de golf';
  const dateLabel = formatDateFr(round.played_on);
  const holesLabel = `${round.holes_played}T`;

  const sortedParticipants = [...participants].sort((a, b) => a.total_strokes - b.total_strokes);

  const strokeWinnerPlayer = round.stroke_winner_id ? playersById[round.stroke_winner_id] : null;
  const strokeWinnerRow = round.stroke_winner_id
    ? sortedParticipants.find((p) => p.player_id === round.stroke_winner_id) ?? null
    : sortedParticipants[0] ?? null;

  const fallbackWinnerPlayer =
    strokeWinnerPlayer ?? (strokeWinnerRow ? playersById[strokeWinnerRow.player_id] ?? null : null);

  const strokeWinner = fallbackWinnerPlayer
    ? {
        name: fallbackWinnerPlayer.display_name,
        totalStrokes: strokeWinnerRow ? strokeWinnerRow.total_strokes : null,
        relativePar: strokeWinnerRow
          ? formatRelativePar(strokeWinnerRow.total_strokes, strokeWinnerRow.par_total)
          : null,
      }
    : null;

  const matchWinnerName = round.hole_play_winner_id
    ? playersById[round.hole_play_winner_id]?.display_name ?? null
    : null;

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

  // Priorise les badges fun / chambrage / retournement ; retire stroke_winner / match_play_king
  // s'il y a déjà d'autres badges car les vainqueurs sont en vedette en haut de l'image.
  const nonRedundant = badges.filter(
    (b) =>
      !(b.badge_code === 'stroke_winner' && strokeWinner) &&
      !(b.badge_code === 'match_play_king' && matchWinnerName)
  );
  const chosenBadges = (nonRedundant.length > 0 ? nonRedundant : badges)
    .slice()
    .sort((a, b) => {
      if (a.polarity !== b.polarity) return a.polarity === 'bonus' ? -1 : 1;
      return (SHARE_BADGE_PRIORITY[a.badge_code] ?? 99) - (SHARE_BADGE_PRIORITY[b.badge_code] ?? 99);
    })
    .slice(0, 9);

  const shareBadges: ShareBadgeEntry[] = chosenBadges.map((rb) => {
    const meta = BADGE_META[rb.badge_code];
    return {
      id: rb.id,
      code: rb.badge_code,
      polarity: rb.polarity,
      label: meta?.shortLabel ?? rb.badge_code,
      playerName: playersById[rb.player_id]?.display_name ?? 'Joueur',
      detail: formatShareBadgeDetail(rb),
    };
  });

  const slug = slugifyCourseName(courseName) || 'partie';
  const fileName = `tee2beer-${slug}-${round.played_on}.png`;
  const shareTitle = `Tee2Beer — ${courseName}`;

  const textLines: string[] = [
    `⛳ ${courseName} — ${dateLabel} (${holesLabel}, Par ${parTotal})`,
  ];
  if (strokeWinner) {
    textLines.push(
      `🏆 ${strokeWinner.name}${
        strokeWinner.totalStrokes !== null
          ? ` • ${strokeWinner.totalStrokes} (${strokeWinner.relativePar})`
          : ''
      }`
    );
  }
  if (matchWinnerName) {
    textLines.push(`🚩 Match Play : ${matchWinnerName}`);
  }
  if (ranking.length > 1) {
    textLines.push(
      ranking
        .map((r) => `${r.rank}. ${r.playerName} ${r.totalStrokes} (${r.relativePar})`)
        .join(' | ')
    );
  }
  if (shareBadges.length > 0) {
    textLines.push(shareBadges.slice(0, 6).map((b) => `${b.label} : ${b.playerName}`).join(' • '));
  }
  textLines.push('🍺 tee2beer.com');

  return {
    courseName,
    dateLabel,
    holesLabel,
    parTotal,
    strokeWinner,
    matchWinnerName,
    ranking,
    badges: shareBadges,
    fileName,
    shareTitle,
    shareText: textLines.join('\n'),
  };
}

// ============================================================================
// PALETTES MÉDAILLONS CANVAS (MIROIR DE iconRegistry.tsx)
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
    // Remplace currentColor par la couleur explicite pour le rendu canvas SVG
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

/**
 * Génère une carte PNG haute résolution (1080px de large) festive & prête pour WhatsApp,
 * réutilisant les icônes officielles d'iconRegistry.tsx et le logo Tee2Beer.
 */
export async function generateRoundShareImage(
  input: RoundShareInput
): Promise<GeneratedRoundShareImage> {
  const model = buildRoundShareModel(input);

  // Attendre les polices web si disponibles (Outfit / Plus Jakarta Sans / JetBrains Mono)
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => window.setTimeout(resolve, 400)),
    ]);
  }

  const W = 1080;
  const PAD = 56;
  const CONTENT_W = W - PAD * 2;

  // Pré-calcul des dimensions dynamiques
  const badgeCount = model.badges.length;
  const badgeCols = badgeCount <= 2 ? Math.max(badgeCount, 1) : badgeCount === 4 ? 2 : 3;
  const badgeRows = badgeCount > 0 ? Math.ceil(badgeCount / badgeCols) : 0;
  const badgeTileH = 224;
  const badgeGap = 20;

  // Mesure rapide des lignes du nom de parcours
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  let courseLines = [model.courseName];
  if (mCtx) {
    mCtx.font = '800 46px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    courseLines = wrapTextLines(mCtx, model.courseName, CONTENT_W, 2);
  }

  const headerH = 112 + courseLines.length * 54 + 54;
  const winnerCardH = model.strokeWinner ? (model.matchWinnerName ? 268 : 206) : 0;
  const rankingCardH =
    model.ranking.length > 0 ? 78 + model.ranking.length * 64 + 20 : 0;
  const badgesSectionH =
    badgeCount > 0 ? 64 + badgeRows * badgeTileH + Math.max(0, badgeRows - 1) * badgeGap : 0;
  const footerH = 92;

  const sectionSpacing = 28;
  let totalH = PAD + headerH;
  if (winnerCardH > 0) totalH += sectionSpacing + winnerCardH;
  if (rankingCardH > 0) totalH += sectionSpacing + rankingCardH;
  if (badgesSectionH > 0) totalH += sectionSpacing + badgesSectionH;
  totalH += 34 + footerH + 28;

  const H = Math.max(1080, Math.round(totalH));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error("Impossible d'initialiser le rendu d'image sur cet appareil.");
  }

  // Préchargement en parallèle du logo + icônes SVG officielles
  const uniqueBadgeCodes = Array.from(new Set(model.badges.map((b) => b.code)));
  const [logoImg, crownImg, flagImg, beerImg, ...badgeImgs] = await Promise.all([
    loadImage('/icon-192.png'),
    renderIconToImage(APP_ICONS.strokePlay, '#ffffff', 64),
    renderIconToImage(APP_ICONS.matchPlay, '#0369a1', 36),
    renderIconToImage(APP_ICONS.beer, '#fbbf24', 36),
    ...uniqueBadgeCodes.map((code) => {
      const visual = getBadgeVisual(code);
      return renderIconToImage(visual.icon, '#ffffff', 54);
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

  // Halo doré festif en haut à droite
  const glowTop = ctx.createRadialGradient(W - 110, 120, 20, W - 110, 120, 420);
  glowTop.addColorStop(0, 'rgba(251, 191, 36, 0.30)');
  glowTop.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, W, H);

  // Halo émeraude doux en bas à gauche
  const glowBottom = ctx.createRadialGradient(140, H - 140, 20, 140, H - 140, 460);
  glowBottom.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
  glowBottom.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, W, H);

  // Courbes de fairway discrètes en arrière-plan
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(W * 0.9, 120 + i * 28, 220 + i * 95, Math.PI * 0.5, Math.PI * 1.35);
    ctx.stroke();
  }
  // Confettis dorés / menthe discrets autour du haut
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
  // Logo Tee2Beer rond avec anneau doré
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

  // Wordmark Tee2Beer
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

  // Pill Trous • Par à droite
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

  y += logoSize + 34;

  // Nom du parcours (jusqu'à 2 lignes)
  ctx.font = '800 46px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  for (const line of courseLines) {
    ctx.fillText(line, PAD, y);
    y += 54;
  }

  // Date
  y += 6;
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#a7f3d0';
  ctx.fillText(model.dateLabel, PAD, y);
  y += 40;

  // --------------------------------------------------------------------------
  // 3. CARTE VEDETTE VAINQUEUR (STROKE PLAY + MATCH PLAY)
  // --------------------------------------------------------------------------
  if (model.strokeWinner) {
    y += sectionSpacing;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.32)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    drawRoundedRect(ctx, PAD, y, CONTENT_W, winnerCardH, 36);
    const winGrad = ctx.createLinearGradient(PAD, y, PAD + CONTENT_W, y + winnerCardH);
    winGrad.addColorStop(0, '#fffbeb');
    winGrad.addColorStop(0.55, '#ffffff');
    winGrad.addColorStop(1, '#ecfdf5');
    ctx.fillStyle = winGrad;
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, PAD, y, CONTENT_W, winnerCardH, 36);
    ctx.strokeStyle = '#fcd34d';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Médaillon Couronne dorée
    const medalCx = PAD + 78;
    const medalCy = y + 96;
    const medalR = 46;
    const goldGrad = ctx.createLinearGradient(
      medalCx - medalR,
      medalCy - medalR,
      medalCx + medalR,
      medalCy + medalR
    );
    goldGrad.addColorStop(0, '#fbbf24');
    goldGrad.addColorStop(1, '#d97706');
    ctx.save();
    ctx.shadowColor = 'rgba(245, 158, 11, 0.45)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(medalCx, medalCy, medalR, 0, Math.PI * 2);
    ctx.fillStyle = goldGrad;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(medalCx, medalCy, medalR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 4;
    ctx.stroke();

    if (crownImg) {
      ctx.drawImage(crownImg, medalCx - 26, medalCy - 26, 52, 52);
    }

    // Score pill à droite
    let scorePillW = 0;
    if (model.strokeWinner.totalStrokes !== null) {
      const scoreText = `${model.strokeWinner.totalStrokes} (${model.strokeWinner.relativePar})`;
      ctx.font = '800 32px "JetBrains Mono", ui-monospace, monospace';
      scorePillW = ctx.measureText(scoreText).width + 48;
      const spH = 66;
      const spX = PAD + CONTENT_W - 32 - scorePillW;
      const spY = medalCy - spH / 2;

      drawRoundedRect(ctx, spX, spY, scorePillW, spH, 24);
      const spGrad = ctx.createLinearGradient(spX, spY, spX + scorePillW, spY + spH);
      spGrad.addColorStop(0, '#fbbf24');
      spGrad.addColorStop(1, '#f59e0b');
      ctx.fillStyle = spGrad;
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(scoreText, spX + scorePillW / 2, spY + spH / 2 + 1);
      ctx.textAlign = 'left';
    }

    // Texte Vainqueur Stroke Play
    const textX = PAD + 148;
    const textMaxW = CONTENT_W - 148 - (scorePillW > 0 ? scorePillW + 52 : 36);
    ctx.textBaseline = 'top';
    ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#b45309';
    ctx.fillText('CHAMPION STROKE PLAY', textX, y + 48);

    ctx.font = '800 50px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(truncateText(ctx, model.strokeWinner.name, textMaxW), textX, y + 80);

    // Ruban Match Play en bas de la carte vainqueur si présent
    if (model.matchWinnerName) {
      const mpY = y + 178;
      const mpH = 60;
      const mpX = PAD + 30;
      const mpW = CONTENT_W - 60;
      drawRoundedRect(ctx, mpX, mpY, mpW, mpH, 20);
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (flagImg) {
        ctx.drawImage(flagImg, mpX + 20, mpY + 14, 32, 32);
      }

      ctx.textBaseline = 'middle';
      ctx.font = '800 21px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#0369a1';
      ctx.fillText('MATCH PLAY', mpX + 64, mpY + mpH / 2 + 1);

      const mpLabelW = ctx.measureText('MATCH PLAY').width;
      ctx.font = '800 25px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(
        truncateText(ctx, `• ${model.matchWinnerName}`, mpW - 92 - mpLabelW),
        mpX + 76 + mpLabelW,
        mpY + mpH / 2 + 1
      );
    }

    y += winnerCardH;
  }

  // --------------------------------------------------------------------------
  // 4. CLASSEMENT RAPIDE DES JOUEURS
  // --------------------------------------------------------------------------
  if (model.ranking.length > 0) {
    y += sectionSpacing;

    drawRoundedRect(ctx, PAD, y, CONTENT_W, rankingCardH, 32);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();

    ctx.textBaseline = 'top';
    ctx.font = '800 20px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#047857';
    ctx.fillText('CLASSEMENT', PAD + 32, y + 26);

    ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText('BRUT   ÉQ.18', PAD + CONTENT_W - 32, y + 27);
    ctx.textAlign = 'left';

    let rowY = y + 66;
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

      const midY = rowY + 32;
      if (row.isWinner) {
        drawRoundedRect(ctx, PAD + 16, rowY + 6, CONTENT_W - 32, 52, 16);
        ctx.fillStyle = 'rgba(236, 253, 245, 0.95)';
        ctx.fill();
      }

      // Pastille rang
      const circleX = PAD + 52;
      ctx.beginPath();
      ctx.arc(circleX, midY, 18, 0, Math.PI * 2);
      ctx.fillStyle = rankColors[idx] ?? '#e2e8f0';
      ctx.fill();

      ctx.font = '800 19px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(row.rank), circleX, midY + 1);
      ctx.textAlign = 'left';

      // Nom
      ctx.font = '800 26px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(truncateText(ctx, row.playerName, 440), PAD + 88, midY + 1);

      // Score brut + écart au par + éq. 18
      ctx.textAlign = 'right';
      ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#64748b';
      ctx.fillText(row.equiv18, PAD + CONTENT_W - 32, midY + 1);

      ctx.font = '800 25px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = row.isWinner ? '#047857' : '#0f172a';
      ctx.fillText(`${row.totalStrokes} (${row.relativePar})`, PAD + CONTENT_W - 148, midY + 1);
      ctx.textAlign = 'left';

      rowY += 64;
    });

    y += rankingCardH;
  }

  // --------------------------------------------------------------------------
  // 5. GRILLE DE BADGES FUN (ICÔNES OFFICIELLES + COULEURS)
  // --------------------------------------------------------------------------
  if (model.badges.length > 0) {
    y += sectionSpacing;

    ctx.textBaseline = 'top';
    ctx.font = '800 22px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('BADGES DE LA PARTIE', PAD + 4, y);
    y += 42;

    const tileW = (CONTENT_W - badgeGap * (badgeCols - 1)) / badgeCols;

    model.badges.forEach((badge, index) => {
      const col = index % badgeCols;
      const row = Math.floor(index / badgeCols);
      const tx = PAD + col * (tileW + badgeGap);
      const ty = y + row * (badgeTileH + badgeGap);
      const isPositive = badge.polarity === 'bonus';

      // Carte badge
      drawRoundedRect(ctx, tx, ty, tileW, badgeTileH, 28);
      ctx.fillStyle = isPositive ? 'rgba(236, 253, 245, 0.96)' : 'rgba(255, 241, 242, 0.96)';
      ctx.fill();
      ctx.strokeStyle = isPositive ? '#6ee7b7' : '#fda4af';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Médaillon rond coloré
      const cx = tx + tileW / 2;
      const cy = ty + 62;
      const r = 38;
      const [c1, c2] = MEDALLION_GRADIENTS[badge.code] ?? (isPositive ? ['#10b981', '#0f766e'] : ['#f43f5e', '#b91c1c']);
      const mGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      mGrad.addColorStop(0, c1);
      mGrad.addColorStop(1, c2);

      ctx.save();
      ctx.shadowColor = isPositive ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = mGrad;
      ctx.fill();
      ctx.restore();

      const iconImg = badgeIconMap.get(badge.code);
      if (iconImg) {
        ctx.drawImage(iconImg, cx - 22, cy - 22, 44, 44);
      }

      // Libellé du badge
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isPositive ? '#065f46' : '#be123c';
      ctx.fillText(truncateText(ctx, badge.label.toUpperCase(), tileW - 28), cx, ty + 114);

      // Nom du joueur
      ctx.font = '800 25px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(truncateText(ctx, badge.playerName, tileW - 28), cx, ty + 142);

      // Détail chiffré optionnel
      if (badge.detail) {
        ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = '#475569';
        ctx.fillText(truncateText(ctx, badge.detail, tileW - 28), cx, ty + 180);
      }
      ctx.textAlign = 'left';
    });

    y += badgeRows * badgeTileH + Math.max(0, badgeRows - 1) * badgeGap;
  }

  // --------------------------------------------------------------------------
  // 6. PIED DE PAGE TEE2BEER
  // --------------------------------------------------------------------------
  const footerY = H - 82;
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
