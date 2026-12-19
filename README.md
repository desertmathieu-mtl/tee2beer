# Tee2Beer (V1)

PWA mobile-first de suivi de parties de golf entre amis (**Les Golfeurs du dimanche**) : scores trou par trou, scan IA de carte de score via Gemini Flash, index WHS, badges automatiques (*Remontada* / *Château de carte*) et avis de parcours (*bière d'après-game*).

## Stack
- **Front-end (PWA)** : Vite + React + TypeScript + Tailwind CSS v4 + `lucide-react`
- **Backend / BDD / Auth** : Supabase (PostgreSQL, Auth, RLS multi-groupes, RPC serveur)
- **Scan IA & Géocodage** : Cloudflare Worker (`worker-scan/`) appelant Gemini Flash
- **Hébergement** : Cloudflare Pages (`tee2beer.pages.dev`)

## Structure
- `src/` : Application PWA mobile-first (5 onglets : `rounds`, `courses`, `scan`, `stats`, `profile`)
- `supabase/migrations/0001_init.sql` : Schéma (11 tables dont `round_badges`), index, `GRANT` explicites et politiques RLS multi-groupes
- `supabase/migrations/0002_rpc_stats.sql` : RPC PostgreSQL (`recompute_player_handicap`, `finalize_round_outcomes`, `get_season_titles`, `get_head_to_head_duels`, `save_round_with_scores`)
- `scripts/seed-users.mjs` : Provisionne le groupe *Les Golfeurs du dimanche*, les comptes Auth (`must_change_password = true`) et les invités (`npm run seed:users`)
- `scripts/import-sheet.mjs` : Importe les CSV Google Sheets (`data/recap.csv` et `data/donnees_brut.csv`) de façon idempotente (`npm run import:sheet`)
- `worker-scan/` : Cloudflare Worker (`POST /api/scan-scorecard`, `GET /api/geocode`, `GET /health`)

## Configuration locale

### 1. Front-end
Copier `.env.example` vers `.env.local` :
```bash
cp .env.example .env.local
```
Renseigner :
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (clé Publishable `sb_publishable_...`)
- `VITE_SCAN_WORKER_URL` (URL du Worker `worker-scan`)

Puis démarrer :
```bash
npm install
npm run dev
```

### 2. Cloudflare Worker (`worker-scan`)
```bash
cd worker-scan
npm install
cp .dev.vars.example .dev.vars   # ajouter GEMINI_API_KEY
npm run dev
```

Déploiement production :
```bash
cd worker-scan
npx wrangler secret put GEMINI_API_KEY
npm run deploy
```

## Déploiement Cloudflare Pages (`tee2beer.pages.dev`)
- Build command : `npm run build`
- Build output directory : `dist`
- Variables d'environnement : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SCAN_WORKER_URL`