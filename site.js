// Main page: pre-orders, newsletter and events
document.body.insertAdjacentHTML('beforeend', `<dialog id="order" class="rounded-2xl p-6 w-80 bg-[#120521] text-white border border-purple-500/50">
<form id="order-form" class="space-y-3"><h3 id="order-item" class="font-display font-bold text-xl"></h3>
${[['name','Your name'],['contact','Phone, email or Discord'],['size','Size (if it applies)']].map(([n,l]) => `<input name="${n}" placeholder="${l}" aria-label="${l}" ${n === 'size' ? '' : 'required'} class="w-full px-3 py-2 rounded bg-black/40">`).join('')}
<button class="w-full py-2 rounded bg-purple-600">Send pre-order</button>
<button type="button" onclick="order.close()" class="w-full text-purple-300">Cancel</button></form></dialog>`);
const order = document.getElementById('order');
let item;
window.addToCart = name => { item = name; document.getElementById('order-item').textContent = name; order.showModal(); };
document.getElementById('order-form').onsubmit = async e => {
  e.preventDefault();
  const { error } = await sb.from('orders').insert({ item, ...Object.fromEntries(new FormData(e.target)) });
  if (!error) { e.target.reset(); order.close(); }
  showToast(error ? 'Could not send. Please try again.' : 'Pre-order sent. We will contact you.');
};
window.handleNewsletter = async e => {
  e.preventDefault(); const form = e.target;
  const { error } = await sb.from('subscribers').insert({ email: form.querySelector('input').value.trim().toLowerCase() });
  if (error && error.code !== '23505') return showToast('Could not sign you up. Please try again.');
  form.reset(); showToast('You are on the list.');
};
sb.from('events').select('*').gte('starts_at', new Date().toISOString()).order('starts_at').then(({ data }) => {
  if (!data?.length) return;
  document.querySelector('#matches > div').insertAdjacentHTML('beforeend', data.map(v => `<div class="glass-card rounded-2xl p-5 mt-4"><h3 class="font-display font-bold text-xl text-white">${esc(v.title)}</h3><p class="text-sm text-purple-200">${new Date(v.starts_at).toLocaleString()}</p></div>`).join(''));
});
