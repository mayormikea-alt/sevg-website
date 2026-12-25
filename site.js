// Main page: pre-orders, newsletter and events
(function injectSiteStyles() {
  if (document.getElementById('sevg-site-styles')) return;
  const style = document.createElement('style');
  style.id = 'sevg-site-styles';
  style.textContent = `
    dialog#order.sevg-order-dialog {
      background: rgba(18, 5, 33, 0.96);
      color: #f3ecfa;
      border: 1px solid rgba(168, 85, 247, 0.55);
      border-radius: 1rem;
      padding: 1.5rem;
      width: min(22rem, calc(100vw - 2rem));
      box-shadow: 0 0 40px rgba(147, 51, 234, 0.35), inset 0 0 20px rgba(168, 85, 247, 0.08);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
    }
    dialog#order.sevg-order-dialog::backdrop {
      background: rgba(5, 2, 8, 0.78);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
    }
    .sevg-order-form {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .sevg-order-title {
      font-family: 'Rajdhani', 'Orbitron', sans-serif;
      font-weight: 700;
      font-size: 1.35rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #ffffff;
      margin: 0 0 0.25rem;
    }
    .sevg-order-input {
      width: 100%;
      padding: 0.65rem 0.85rem;
      border-radius: 0.6rem;
      border: 1px solid rgba(168, 85, 247, 0.35);
      background: rgba(5, 2, 8, 0.65);
      color: #f3ecfa;
      font-size: 0.875rem;
      outline: none;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }
    .sevg-order-input::placeholder {
      color: rgba(216, 180, 254, 0.55);
    }
    .sevg-order-input:focus {
      border-color: #e879f9;
      box-shadow: 0 0 0 3px rgba(168, 85, 247, 0.25);
    }
    .sevg-order-submit {
      width: 100%;
      padding: 0.65rem 1rem;
      border-radius: 0.6rem;
      border: 1px solid rgba(192, 132, 252, 0.55);
      background: linear-gradient(90deg, #7e22ce 0%, #c026d3 100%);
      color: #ffffff;
      font-family: 'Rajdhani', 'Orbitron', sans-serif;
      font-weight: 700;
      font-size: 0.85rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      cursor: pointer;
      transition: filter 0.2s ease, transform 0.2s ease;
    }
    .sevg-order-submit:hover {
      filter: brightness(1.1);
      transform: translateY(-1px);
    }
    .sevg-order-cancel {
      width: 100%;
      padding: 0.45rem 0.75rem;
      border-radius: 0.6rem;
      border: 1px solid transparent;
      background: transparent;
      color: #d8b4fe;
      font-size: 0.8rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      cursor: pointer;
      transition: color 0.2s ease, border-color 0.2s ease;
    }
    .sevg-order-cancel:hover {
      color: #ffffff;
      border-color: rgba(168, 85, 247, 0.35);
    }
    .sevg-live-event-card {
      margin-top: 1rem;
      padding: 1.25rem;
      border-radius: 1rem;
      background: rgba(16, 6, 28, 0.62);
      border: 1px solid rgba(168, 85, 247, 0.28);
      box-shadow: 0 0 24px rgba(147, 51, 234, 0.14);
      transition: transform 0.25s ease, border-color 0.25s ease;
    }
    .sevg-live-event-card:hover {
      transform: translateY(-2px);
      border-color: rgba(232, 121, 249, 0.6);
    }
    .sevg-live-event-title {
      font-family: 'Rajdhani', 'Orbitron', sans-serif;
      font-weight: 700;
      font-size: 1.25rem;
      color: #ffffff;
      margin: 0;
    }
    .sevg-live-event-time {
      margin: 0.3rem 0 0;
      font-size: 0.85rem;
      color: #e9d5ff;
    }
  `;
  document.head.appendChild(style);
})();

document.body.insertAdjacentHTML('beforeend', `<dialog id="order" class="sevg-order-dialog">
<form id="order-form" class="sevg-order-form"><h3 id="order-item" class="sevg-order-title"></h3>
${[['name','Your name'],['contact','Phone, email or Discord'],['size','Size (if it applies)']].map(([n,l]) => `<input name="${n}" placeholder="${l}" aria-label="${l}" ${n === 'size' ? '' : 'required'} class="sevg-order-input">`).join('')}
<button class="sevg-order-submit">Send pre-order</button>
<button type="button" onclick="order.close()" class="sevg-order-cancel">Cancel</button></form></dialog>`);

const order = document.getElementById('order');
let item;
window.addToCart = name => { item = name; document.getElementById('order-item').textContent = name; order.showModal(); };

document.getElementById('order-form').onsubmit = async e => {
  e.preventDefault();
  const form = e.target;
  const submitBtn = form.querySelector('.sevg-order-submit');
  const payload = { item, ...Object.fromEntries(new FormData(form)) };
  payload.size = (payload.size || '').trim() || null;

  if (submitBtn) submitBtn.disabled = true;
  try {
    const { error } = await sb.from('orders').insert(payload);
    if (!error) { form.reset(); order.close(); }
    showToast(error ? 'Could not send. Please try again.' : 'Pre-order sent. We will contact you.');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
};

window.handleNewsletter = async e => {
  e.preventDefault();
  const form = e.target;
  const submitBtn = form.querySelector('button[type="submit"]');
  const input = form.querySelector('input');
  const email = (input?.value || '').trim().toLowerCase();
  if (!email) return;

  if (submitBtn) submitBtn.disabled = true;
  try {
    const { error } = await sb.from('subscribers').insert({ email });
    if (error && error.code !== '23505') return showToast('Could not sign you up. Please try again.');
    form.reset();
    showToast('You are on the list.');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
};

function loadPublicEvents() {
  sb.from('events').select('*').gte('starts_at', new Date().toISOString()).order('starts_at').then(({ data, error }) => {
    if (error) {
      console.error('loadPublicEvents error:', error.message);
      return;
    }
    const container = document.querySelector('#matches > div');
    if (!container) return;
    container.querySelectorAll('[data-db-event="1"]').forEach(n => n.remove());
    if (!data?.length) return;
    container.insertAdjacentHTML('beforeend', data.map(v => `<div data-db-event="1" class="sevg-live-event-card"><h3 class="sevg-live-event-title">${esc(v.title)}</h3><p class="sevg-live-event-time">${new Date(v.starts_at).toLocaleString()}</p></div>`).join(''));
  });
}

loadPublicEvents();
const siteEventsChannel = sb.channel('site-events-live')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => loadPublicEvents())
  .subscribe();

window.addEventListener('beforeunload', () => {
  if (siteEventsChannel) {
    sb.removeChannel(siteEventsChannel);
  }
});
