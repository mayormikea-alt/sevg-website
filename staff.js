// Shared by leader and admin pages: tryout inbox and member search
const box = document.querySelector('body > div');
box.insertAdjacentHTML('beforeend', `<section class="glass-card rounded-2xl p-5">
  <h2 class="font-display font-bold text-xl text-white mb-3">Tryout applications</h2><div id="inbox" class="space-y-3 text-sm"></div></section>`);
document.querySelector('table').parentElement.insertAdjacentHTML('beforebegin',
  `<div class="p-3"><input id="search" type="search" placeholder="Search members" aria-label="Search members" class="w-full px-3 py-2 rounded-lg bg-[#120521] border border-purple-500/30 text-sm text-white"></div>`);
const filterRows = () => {
  const q = document.getElementById('search').value.toLowerCase();
  document.querySelectorAll('tbody tr').forEach(r => r.hidden = !r.cells[0].textContent.toLowerCase().includes(q));
};
document.getElementById('search').oninput = filterRows;
new MutationObserver(filterRows).observe(document.querySelector('tbody'), { childList: true });
async function loadInbox() {
  const { data, error } = await sb.from('applications').select('*').order('created_at', { ascending: false });
  document.getElementById('inbox').innerHTML = error ? 'Could not load applications.' : (data.length ? data.map(a => `
    <article class="border-t border-purple-500/20 pt-3">
      <div class="flex justify-between gap-3"><strong>${esc(a.gamer_tag)}, ${esc(a.game)}</strong><button onclick="dismiss(${Number(a.id)})" class="text-rose-300">Delete</button></div>
      <div class="text-purple-300">${esc(a.contact)}</div><p>${esc(a.message)}</p>
    </article>`).join('') : 'No applications yet. New tryouts from the main page appear here.');
}
async function dismiss(id) { if (confirm('Delete this application?')) { await sb.from('applications').delete().eq('id', id); loadInbox(); } }
loadInbox(); setInterval(loadInbox, 30000);

// Events and pre-orders
box.insertAdjacentHTML('beforeend', `<section class="glass-card rounded-2xl p-5 text-sm"><h2 class="font-display font-bold text-xl text-white mb-3">Events</h2>
<form id="event-form" class="flex flex-wrap gap-2"><input name="title" required placeholder="Event title" aria-label="Event title" class="flex-1 px-3 py-2 rounded bg-[#120521]"><input name="starts_at" type="datetime-local" required aria-label="Date and time" class="px-3 py-2 rounded bg-[#120521]"><button class="px-4 rounded bg-purple-600">Add event</button></form><div id="events"></div></section>
<section class="glass-card rounded-2xl p-5 text-sm"><h2 class="font-display font-bold text-xl text-white mb-3">Pre-orders</h2><div id="orders"></div></section>`);
async function loadList(table, el, sort, text) {
  const { data, error } = await sb.from(table).select('*').order(sort);
  document.getElementById(el).innerHTML = error ? 'Could not load. Check that update.sql was run.' : data.map(r => `<p class="flex justify-between gap-3 py-2"><span>${text(r)}</span><button onclick="removeRow('${table}', ${Number(r.id)})" class="text-rose-300">Delete</button></p>`).join('') || 'Nothing here yet.';
}
const loadExtras = () => {
  loadList('events', 'events', 'starts_at', r => `${esc(r.title)}, ${new Date(r.starts_at).toLocaleString()}`);
  loadList('orders', 'orders', 'created_at', r => `${esc(r.item)} ${esc(r.size)}: ${esc(r.name)}, ${esc(r.contact)}`);
};
async function removeRow(table, id) { if (confirm('Delete this?')) { await sb.from(table).delete().eq('id', id); loadExtras(); } }
document.getElementById('event-form').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target);
  const { error } = await sb.from('events').insert({ title: f.get('title'), starts_at: new Date(f.get('starts_at')).toISOString() });
  if (error) return alert(error.message);
  e.target.reset(); loadExtras();
};
loadExtras();
