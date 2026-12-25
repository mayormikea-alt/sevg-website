const sb = window.supabase.createClient('https://fgecnsmrtrfwpgjdwoc.supabase.co','sb_publishable_b-35T48d3ihy5JjXpEWYF8Q_spseEpQP');
const GAMES = ['ROS Legacy','Valorant','Mobile Legends','CS2','Call of Duty'];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => '&#'+c.charCodeAt(0)+';');
const pageFor = r => r === 'Admin' ? 'admin.html' : r === 'Leader' ? 'leader.html' : 'member.html';

async function getProfile() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  const { data, error } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (error) {
    console.error('getProfile error:', error.message);
    return null;
  }
  return data;
}

async function requireRole(...roles) {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) { location.href = 'login.html'; return null; }
  if (!user.email_confirmed_at) {
    await sb.auth.signOut();
    location.href = 'login.html?status=unconfirmed';
    return null;
  }
  const p = await getProfile();
  if (!p) { location.href = 'login.html?status=no_profile'; return null; }
  if (!p.approved && p.role !== 'Admin') {
    await sb.auth.signOut();
    location.href = 'login.html?status=pending_approval';
    return null;
  }
  if (roles.length && !roles.includes(p.role)) { location.href = pageFor(p.role); return null; }
  return p;
}

async function logout() {
  await sb.auth.signOut();
  location.href = 'login.html';
}
