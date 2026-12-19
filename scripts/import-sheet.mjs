import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { parse } from 'csv-parse/sync';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.seed', override: true });

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const GROUP_NAME = process.env.GROUP_NAME || 'Les Golfeurs du dimanche';

if (!supabaseUrl || !serviceRoleKey) {
  console.error('❌ SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis dans .env.seed');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DATA_DIR = path.resolve('data');
const RECAP_CSV = process.env.RECAP_CSV || path.join(DATA_DIR, 'recap.csv');
const SCORES_CSV = process.env.SCORES_CSV || path.join(DATA_DIR, 'donnees_brut.csv');
const MAPPING_JSON = path.join(DATA_DIR, 'course-mapping.json');

function normalizeKey(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function parseNumber(val) {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).trim().replace(',', '.').replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parsePlayAgain(val) {
  const norm = normalizeKey(val);
  if (norm === 'oui' || norm === 'yes' || norm === 'y') return 'yes';
  if (norm === 'non' || norm === 'no' || norm === 'n') return 'no';
  return 'maybe';
}

function parseIsoDate(raw) {
  const str = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const fr = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (fr) {
    const [, d, m, y] = fr;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const dt = new Date(str);
  if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  return null;
}

function loadCourseMapping() {
  if (!fs.existsSync(MAPPING_JSON)) return {};
  return JSON.parse(fs.readFileSync(MAPPING_JSON, 'utf8'));
}

function resolveCourseName(rawName, mapping) {
  const trimmed = String(rawName ?? '').trim();
  return mapping[trimmed] || mapping[normalizeKey(trimmed)] || trimmed;
}

function readCsvNormalized(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const rows = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  });
  return rows.map((row) => {
    const norm = {};
    for (const [k, v] of Object.entries(row)) {
      norm[normalizeKey(k)] = v;
    }
    return norm;
  });
}

function pick(row, keys) {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== '') return row[k];
  }
  return null;
}

async function ensureCourse(name, holeCount = 18, parTotal = 72) {
  const { data: existing } = await supabase
    .from('courses')
    .select('*')
    .eq('name', name)
    .maybeSingle();
  if (existing) return existing;

  const { data: created, error } = await supabase
    .from('courses')
    .insert({ name, hole_count: holeCount, par_total: parTotal })
    .select('*')
    .single();
  if (error) throw error;
  return created;
}

async function main() {
  const mapping = loadCourseMapping();

  const { data: group, error: gErr } = await supabase
    .from('groups')
    .select('*')
    .eq('name', GROUP_NAME)
    .single();
  if (gErr) throw new Error(`Groupe « ${GROUP_NAME} » introuvable. Lance d'abord seed-users.mjs.`);

  const { data: players, error: pErr } = await supabase.from('players').select('*');
  if (pErr) throw pErr;
  const playerByNorm = new Map(players.map((p) => [normalizeKey(p.display_name), p]));

  // 1. Import Recap (parcours & avis)
  if (fs.existsSync(RECAP_CSV)) {
    const recapRows = readCsvNormalized(RECAP_CSV);
    let reviewsImported = 0;

    for (const row of recapRows) {
      const rawCourse = pick(row, ['parcours', 'golf', 'course', 'course_name', 'nom']);
      const rawPlayer = pick(row, ['joueur', 'player', 'membre', 'qui']);
      if (!rawCourse || !rawPlayer) continue;

      const courseName = resolveCourseName(rawCourse, mapping);
      const player = playerByNorm.get(normalizeKey(rawPlayer));
      if (!player) {
        console.warn(`  ⚠️ Joueur inconnu ignoré dans Recap : ${rawPlayer}`);
        continue;
      }

      const holesCount = parseNumber(pick(row, ['trous', 'hole_count', 'nb_trous'])) || 18;
      const parTotal = parseNumber(pick(row, ['par', 'par_total'])) || (holesCount <= 9 ? 36 : 72);
      const course = await ensureCourse(courseName, holesCount <= 9 ? 9 : 18, parTotal);

      const { error: revErr } = await supabase.from('course_reviews').upsert(
        {
          group_id: group.id,
          course_id: course.id,
          player_id: player.id,
          price_per_person: parseNumber(pick(row, ['prix', 'tarif_pers', 'price_per_person', 'prix_par_personne'])),
          accessibility: parseNumber(pick(row, ['accessibilite', 'accessibility'])),
          course_quality: parseNumber(pick(row, ['qualite_du_golf', 'qualite_golf', 'course_quality'])),
          greens_quality: parseNumber(pick(row, ['qualite_des_greens', 'greens', 'greens_quality'])),
          difficulty: parseNumber(pick(row, ['difficulte', 'difficulty'])),
          practice_rating: parseNumber(pick(row, ['practice', 'practice_rating'])),
          location_rating: parseNumber(pick(row, ['lieu', 'cadre', 'location', 'location_rating'])),
          value_rating: parseNumber(pick(row, ['tarif', 'rapport_qualite_prix', 'value_rating'])),
          beer_rating: parseNumber(pick(row, ['biere', 'biere_d_apres_game', 'biere_apres_game', 'beer_rating'])),
          play_again: parsePlayAgain(pick(row, ['a_refaire', 'refaire', 'play_again'])),
          comment: pick(row, ['commentaire', 'comment', 'remarques', 'notes']),
        },
        { onConflict: 'group_id,course_id,player_id' }
      );
      if (revErr) throw revErr;
      reviewsImported += 1;
    }
    console.log(`✅ Recap importé : ${reviewsImported} avis traités.`);
  } else {
    console.log(`ℹ️ Fichier Recap absent (${RECAP_CSV}), étape ignorée.`);
  }

  // 2. Import Données brut (scores trou par trou)
  if (fs.existsSync(SCORES_CSV)) {
    const scoreRows = readCsvNormalized(SCORES_CSV);
    const groupedRounds = new Map();

    for (const row of scoreRows) {
      const rawCourse = pick(row, ['parcours', 'golf', 'course', 'course_name']);
      const rawDate = pick(row, ['date', 'played_on', 'jour']);
      const rawPlayer = pick(row, ['joueur', 'player', 'membre']);
      const holeNumber = parseNumber(pick(row, ['trou', 'hole', 'hole_number']));
      const par = parseNumber(pick(row, ['par'])) || 4;
      const strokes = parseNumber(pick(row, ['score', 'coups', 'strokes']));

      const playedOn = parseIsoDate(rawDate);
      if (!rawCourse || !playedOn || !rawPlayer || !holeNumber || !strokes) continue;

      const courseName = resolveCourseName(rawCourse, mapping);
      const player = playerByNorm.get(normalizeKey(rawPlayer));
      if (!player) {
        console.warn(`  ⚠️ Joueur inconnu ignoré dans Données brut : ${rawPlayer}`);
        continue;
      }

      const roundKey = `${courseName}::${playedOn}`;
      if (!groupedRounds.has(roundKey)) {
        groupedRounds.set(roundKey, { courseName, playedOn, scores: [] });
      }
      groupedRounds.get(roundKey).scores.push({
        player_id: player.id,
        hole_number: holeNumber,
        par,
        strokes,
      });
    }

    let roundsImported = 0;
    for (const { courseName, playedOn, scores } of groupedRounds.values()) {
      const maxHole = Math.max(...scores.map((s) => s.hole_number));
      const course = await ensureCourse(courseName, maxHole <= 9 ? 9 : 18, maxHole <= 9 ? 36 : 72);

      const { error: rpcErr } = await supabase.rpc('save_round_with_scores', {
        p_group_id: group.id,
        p_course_id: course.id,
        p_played_on: playedOn,
        p_holes_played: maxHole,
        p_scores: scores,
      });
      if (rpcErr) throw rpcErr;
      roundsImported += 1;
    }

    console.log(`✅ Données brut importées : ${roundsImported} parties finalisées via RPC.`);
  } else {
    console.log(`ℹ️ Fichier Données brut absent (${SCORES_CSV}), étape ignorée.`);
  }
}

main().catch((err) => {
  console.error('❌ Erreur import-sheet:', err);
  process.exit(1);
});
