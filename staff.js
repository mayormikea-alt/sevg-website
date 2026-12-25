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
      <div class="flex justify-between gap-3"><strong>${esc(a.gamer_tag)}, ${esc(a.game)}</strong><button data-confirm="0" onclick="dismiss(${Number(a.id)}, this)" class="text-rose-300">Delete</button></div>
      <div class="text-purple-300">${esc(a.contact)}</div><p>${esc(a.message)}</p>
    </article>`).join('') : 'No applications yet. New tryouts from the main page appear here.');
}

async function dismiss(id, btn) {
  if (btn && btn.dataset.confirm !== '1') {
    btn.dataset.confirm = '1';
    btn.textContent = 'Confirm?';
    setTimeout(() => { if (btn.isConnected) { btn.dataset.confirm = '0'; btn.textContent = 'Delete'; } }, 4000);
    return;
  }
  const { error } = await sb.from('applications').delete().eq('id', id);
  if (error) { setStaffStatus(error.message, true); return; }
  setStaffStatus('Application deleted.');
  loadInbox();
}
const inboxTimer = setInterval(loadInbox, 30000);
loadInbox();

// Events and pre-orders
box.insertAdjacentHTML('beforeend', `<section class="glass-card rounded-2xl p-5 text-sm"><h2 class="font-display font-bold text-xl text-white mb-3">Events</h2>
<form id="event-form" class="flex flex-wrap gap-2"><input name="title" required placeholder="Event title" aria-label="Event title" class="flex-1 px-3 py-2 rounded bg-[#120521]"><input name="starts_at" type="datetime-local" required aria-label="Date and time" class="px-3 py-2 rounded bg-[#120521]"><button class="px-4 rounded bg-purple-600">Add event</button></form><div id="events"></div></section>
<section class="glass-card rounded-2xl p-5 text-sm"><h2 class="font-display font-bold text-xl text-white mb-3">Pre-orders</h2><div id="orders"></div></section>
<div id="staff-status" role="status" class="text-xs text-fuchsia-300 min-h-[1.25rem]"></div>`);

function setStaffStatus(msg, isError = false) {
  const el = document.getElementById('staff-status');
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#fda4af' : '#f0abfc';
}

async function loadList(table, el, sort, text) {
  const { data, error } = await sb.from(table).select('*').order(sort);
  document.getElementById(el).innerHTML = error ? 'Could not load. Check that full_setup.sql was run.' : data.map(r => `<p class="flex justify-between gap-3 py-2"><span>${text(r)}</span><button data-confirm="0" onclick="removeRow('${table}', ${Number(r.id)}, this)" class="text-rose-300">Delete</button></p>`).join('') || 'Nothing here yet.';
}

const loadExtras = () => {
  loadList('events', 'events', 'starts_at', r => `${esc(r.title)}, ${new Date(r.starts_at).toLocaleString()}`);
  loadList('orders', 'orders', 'created_at', r => `${esc(r.item)} ${esc(r.size || '')}: ${esc(r.name)}, ${esc(r.contact)}`);
};

async function removeRow(table, id, btn) {
  if (btn && btn.dataset.confirm !== '1') {
    btn.dataset.confirm = '1';
    btn.textContent = 'Confirm?';
    setTimeout(() => { if (btn.isConnected) { btn.dataset.confirm = '0'; btn.textContent = 'Delete'; } }, 4000);
    return;
  }
  const { error } = await sb.from(table).delete().eq('id', id);
  if (error) { setStaffStatus(error.message, true); return; }
  setStaffStatus('Removed.');
  loadExtras();
}

document.getElementById('event-form').onsubmit = async e => {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button');
  const f = new FormData(form);
  if (btn) btn.disabled = true;
  try {
    const { error } = await sb.from('events').insert({ title: f.get('title'), starts_at: new Date(f.get('starts_at')).toISOString() });
    if (error) { setStaffStatus(error.message, true); return; }
    form.reset();
    setStaffStatus('Event added.');
    loadExtras();
  } finally {
    if (btn) btn.disabled = false;
  }
};

loadExtras();
const staffExtrasChannel = sb.channel('staff-extras-live')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'applications' }, () => loadInbox())
  .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => loadExtras())
  .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadExtras())
  .subscribe();

window.addEventListener('beforeunload', () => {
  clearInterval(inboxTimer);
  if (staffExtrasChannel) sb.removeChannel(staffExtrasChannel);
});
