const sb = window.supabase.createClient('https://fgecnsmrtrfwpgrdjwoc.supabase.co','sb_publishable_b-35T48d3ihy5jXpEWYF8Q_spseEpQP');
const GAMES = ['ROS Legacy','Valorant','Mobile Legends','CS2','Call of Duty'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pageFor = r => r === 'Admin' ? 'admin.html' : r === 'Leader' ? 'leader.html' : 'member.html';
async function getProfile() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  return data;
}
async function requireRole(...roles) {
  const p = await getProfile();
  if (!p) { location.href = 'login.html'; return null; }
  if (roles.length && !roles.includes(p.role)) { location.href = pageFor(p.role); return null; }
  return p;
}
async function logout() { await sb.auth.signOut(); location.href = 'login.html'; }
