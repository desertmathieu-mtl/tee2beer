import type { Player, ScannedScorecard } from './database.types';
import type { SaveRoundPayload } from '../hooks/useTee2BeerData';

function normalizeName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Associe automatiquement les noms bruts détectés par l'IA aux joueurs du groupe :
 * - Priorité aux correspondances exactes (insensibles aux accents/casse).
 * - Correspondance par préfixe uniquement si elle est NON ambiguë (ex. "Ma" entre Marc et Mathieu reste à confirmer).
 * - Un même joueur ne peut jamais être pré-associé automatiquement à deux lignes différentes.
 */
export function autoMatchScannedPlayers(
  rawNames: string[],
  players: Player[]
): Record<number, string> {
  const result: Record<number, string> = {};
  const usedIds = new Set<string>();

  // Passe 1 : correspondance exacte (prénom complet ou 1er mot exact)
  rawNames.forEach((raw, idx) => {
    const norm = normalizeName(raw);
    if (!norm) return;
    const exact = players.find((p) => {
      if (usedIds.has(p.id)) return false;
      const pNorm = normalizeName(p.display_name);
      const firstWord = pNorm.split(' ')[0] ?? pNorm;
      return pNorm === norm || firstWord === norm;
    });
    if (exact) {
      result[idx] = exact.id;
      usedIds.add(exact.id);
    }
  });

  // Passe 2 : correspondance par préfixe strictement non ambiguë
  rawNames.forEach((raw, idx) => {
    if (result[idx]) return;
    const norm = normalizeName(raw);
    if (!norm) {
      result[idx] = '';
      return;
    }

    const candidates = players.filter((p) => {
      if (usedIds.has(p.id)) return false;
      const pNorm = normalizeName(p.display_name);
      if (pNorm.startsWith(norm)) return true;
      if (norm.length >= 3 && pNorm.length >= 3 && norm.startsWith(pNorm.slice(0, 3))) {
        return true;
      }
      return false;
    });

    if (candidates.length === 1) {
      result[idx] = candidates[0].id;
      usedIds.add(candidates[0].id);
    } else {
      result[idx] = '';
    }
  });

  return result;
}

/**
 * Met à jour l'association d'une ligne de joueur en permutant automatiquement
 * si le joueur choisi était déjà associé à une autre ligne (évite tout doublon).
 */
export function updatePlayerMappingWithSwap(
  prev: Record<number, string>,
  targetIdx: number,
  nextPlayerId: string
): Record<number, string> {
  const next = { ...prev };
  const previousPlayerId = prev[targetIdx] ?? '';

  if (nextPlayerId) {
    const existingEntry = Object.entries(prev).find(
      ([idxStr, pid]) => Number(idxStr) !== targetIdx && pid === nextPlayerId
    );
    if (existingEntry) {
      next[Number(existingEntry[0])] = previousPlayerId;
    }
  }

  next[targetIdx] = nextPlayerId;
  return next;
}

/**
 * Retourne les identifiants de joueurs associés plus d'une fois (pour bloquer une sauvegarde incohérente).
 */
export function findDuplicatePlayerIds(mapping: Record<number, string>): string[] {
  const counts = new Map<string, number>();
  for (const pid of Object.values(mapping)) {
    if (!pid) continue;
    counts.set(pid, (counts.get(pid) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .filter(([, count]) => count > 1)
    .map(([pid]) => pid);
}

/**
 * Calcule le total de coups et le nombre de trous remplis pour une colonne de joueur scanné.
 */
export function computeScannedColumnSummary(
  pIdx: number,
  holeNumbers: number[],
  editableScores: Record<string, number>
): { totalStrokes: number; holesCompleted: number } {
  let totalStrokes = 0;
  let holesCompleted = 0;
  for (const h of holeNumbers) {
    const strokes = editableScores[`${pIdx}:${h}`];
    if (typeof strokes === 'number' && strokes >= 1 && strokes <= 20) {
      totalStrokes += strokes;
      holesCompleted += 1;
    }
  }
  return { totalStrokes, holesCompleted };
}

/**
 * Construit le tableau de scores envoyé à `save_round_with_scores`,
 * garantissant que chaque colonne `pIdx` est strictement rattachée à `playerMapping[pIdx]`.
 */
export function buildScanSaveScores(params: {
  scanned: ScannedScorecard;
  holeNumbers: number[];
  playerMapping: Record<number, string>;
  editablePars: Record<number, number>;
  editableScores: Record<string, number>;
}): SaveRoundPayload['scores'] {
  const { scanned, holeNumbers, playerMapping, editablePars, editableScores } = params;
  const duplicates = findDuplicatePlayerIds(playerMapping);
  if (duplicates.length > 0) {
    throw new Error(
      'Un même joueur est associé à deux lignes différentes. Corrige l’association des joueurs avant d’enregistrer.'
    );
  }

  const mappedScores: SaveRoundPayload['scores'] = [];
  scanned.players.forEach((_row, pIdx) => {
    const playerId = playerMapping[pIdx];
    if (!playerId) return;
    for (const h of holeNumbers) {
      const strokes = editableScores[`${pIdx}:${h}`];
      if (typeof strokes === 'number' && strokes >= 1 && strokes <= 20) {
        mappedScores.push({
          player_id: playerId,
          hole_number: h,
          par: editablePars[h] ?? 4,
          strokes,
        });
      }
    }
  });

  return mappedScores;
}
