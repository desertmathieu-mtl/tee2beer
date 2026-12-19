import 'dotenv/config';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.seed', override: true });

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('❌ SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis dans .env.seed');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const GROUP_NAME = process.env.GROUP_NAME || 'Les Golfeurs du dimanche';
const GROUP_INVITE_CODE = process.env.GROUP_INVITE_CODE || 'TEE2BEER';
const TEMP_PASSWORD = process.env.INITIAL_TEMP_PASSWORD || 'ChangeMeTee2Beer2026!';

const AUTH_USERS = [
  {
    display_name: 'Mathieu',
    email: process.env.MATHIEU_EMAIL || 'mathieu@tee2beer.club',
    role: 'owner',
    must_change_password: false,
  },
  {
    display_name: 'Pierre',
    email: process.env.PIERRE_EMAIL || 'pierre@tee2beer.club',
    role: 'member',
    must_change_password: true,
  },
  {
    display_name: 'Laurence',
    email: process.env.LAURENCE_EMAIL || 'laurence@tee2beer.club',
    role: 'member',
    must_change_password: true,
  },
];

const GUEST_PLAYERS = ['Marc', 'Nicolas'];

async function ensureAuthUser(email, password) {
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listErr) throw listErr;

  const existing = listData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (existing) {
    console.log(`  • Compte Auth existant réutilisé : ${email}`);
    return existing.id;
  }

  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createErr) throw createErr;
  console.log(`  + Compte Auth créé : ${email}`);
  return created.user.id;
}

async function ensurePlayer({ display_name, email = null, auth_user_id = null, must_change_password = false, is_guest = false }) {
  if (auth_user_id) {
    const { data: existing } = await supabase
      .from('players')
      .select('*')
      .eq('auth_user_id', auth_user_id)
      .maybeSingle();

    if (existing) {
      const { data: updated, error } = await supabase
        .from('players')
        .update({ display_name, email, is_guest: false })
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) throw error;
      return updated;
    }
  } else {
    const { data: existingGuest } = await supabase
      .from('players')
      .select('*')
      .eq('display_name', display_name)
      .eq('is_guest', true)
      .maybeSingle();
    if (existingGuest) return existingGuest;
  }

  const { data: inserted, error } = await supabase
    .from('players')
    .insert({
      display_name,
      email,
      auth_user_id,
      must_change_password,
      is_guest,
    })
    .select('*')
    .single();
  if (error) throw error;
  console.log(`  + Profil joueur créé : ${display_name}${is_guest ? ' (invité)' : ''}`);
  return inserted;
}

async function main() {
  console.log('⛳ Initialisation des utilisateurs et du groupe Tee2Beer…');

  const seededPlayers = [];
  for (const spec of AUTH_USERS) {
    const authUserId = await ensureAuthUser(spec.email, TEMP_PASSWORD);
    const player = await ensurePlayer({
      display_name: spec.display_name,
      email: spec.email,
      auth_user_id: authUserId,
      must_change_password: spec.must_change_password,
      is_guest: false,
    });
    seededPlayers.push({ player, role: spec.role });
  }

  for (const guestName of GUEST_PLAYERS) {
    const guest = await ensurePlayer({
      display_name: guestName,
      is_guest: true,
    });
    seededPlayers.push({ player: guest, role: 'member' });
  }

  const owner = seededPlayers.find((item) => item.role === 'owner')?.player;

  let { data: group } = await supabase
    .from('groups')
    .select('*')
    .eq('name', GROUP_NAME)
    .maybeSingle();

  if (!group) {
    const { data: createdGroup, error: gErr } = await supabase
      .from('groups')
      .insert({
        name: GROUP_NAME,
        invite_code: GROUP_INVITE_CODE,
        created_by: owner?.id ?? null,
      })
      .select('*')
      .single();
    if (gErr) throw gErr;
    group = createdGroup;
    console.log(`  + Groupe créé : ${group.name} (code ${group.invite_code})`);
  } else {
    console.log(`  • Groupe existant : ${group.name} (code ${group.invite_code})`);
  }

  for (const { player, role } of seededPlayers) {
    const { error: gmErr } = await supabase
      .from('group_members')
      .upsert(
        { group_id: group.id, player_id: player.id, role },
        { onConflict: 'group_id,player_id' }
      );
    if (gmErr) throw gmErr;
  }

  console.log(`✅ Terminé : ${seededPlayers.length} membres rattachés à « ${group.name} ».`);
}

main().catch((err) => {
  console.error('❌ Erreur seed-users:', err);
  process.exit(1);
});
