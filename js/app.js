import { init, subscribe, notify, state } from './store.js';
import { dashboard, syncToday } from './pages/dashboard.js';
import { routine } from './pages/routine.js';
import { foods } from './pages/foods.js';
import { meals } from './pages/meals.js';
import { budget } from './pages/budget.js';
import { history } from './pages/history.js';
import { settings } from './pages/settings.js';
import { icon, esc, toast } from './ui.js';

const more = {
  title: 'More',
  async render() {
    return `<div class="page-head"><h1>More</h1></div><div class="stack">
      ${[['foods', 'Food Library', 'Calories, protein and prices for every food'], ['meals', 'Meal Manager', 'Build meals, set alternatives, assign days'], ['settings', 'Profile & Settings', 'Targets, backup & restore, install']]
        .map(([k, t, d]) => `<a class="card link-card" href="#/${k}"><span class="lc-ic">${icon(k)}</span><div><b>${esc(t)}</b><div class="muted small">${esc(d)}</div></div>${icon('right')}</a>`).join('')}</div>`;
  },
  actions: {},
};

const routes = { today: dashboard, routine, foods, meals, budget, history, settings, more };
const NAV = [
  ['today', 'Today', 'today', 'main'], ['routine', 'Routine', 'routine', 'main'], ['foods', 'Foods', 'foods', 'extra'], ['meals', 'Meals', 'meals', 'extra'],
  ['budget', 'Spend', 'budget', 'main'], ['history', 'History', 'history', 'main'], ['settings', 'Settings', 'settings', 'extra'],
];
const MORE_ROUTES = ['foods', 'meals', 'settings', 'more'];

const view = document.getElementById('view');
const nav = document.getElementById('nav');
let current = dashboard, currentKey = 'today', rendering = false, again = false, lastKey = null;

function routeKey() { const k = (location.hash || '#/today').replace(/^#\//, '').split('?')[0]; return routes[k] ? k : 'today'; }

function drawNav() {
  nav.innerHTML = NAV.map(([k, label, ic, kind]) => `<a href="#/${k}" class="nav-i n-${kind} ${currentKey === k ? 'on' : ''}" ${currentKey === k ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`).join('')
    + `<a href="#/more" class="nav-i n-more ${MORE_ROUTES.includes(currentKey) ? 'on' : ''}">${icon('more')}<span>More</span></a>`;
}

async function render() {
  if (rendering) { again = true; return; }
  rendering = true;
  try {
    do {
      again = false;
      currentKey = routeKey(); current = routes[currentKey];
      const y = lastKey === currentKey ? window.scrollY : 0;
      drawNav(); document.title = `${current.title} · Plate`;
      const html = await current.render();
      if (routeKey() !== currentKey) { again = true; continue; }
      view.innerHTML = html;
      await current.mount?.(view);
      window.scrollTo(0, y); lastKey = currentKey;
    } while (again);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><h3>Something went wrong</h3><p class="muted">${esc(e.message || e)}</p><button class="btn" onclick="location.reload()">Reload</button></div>`;
  } finally { rendering = false; }
}

view.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = current.actions?.[el.dataset.act]; if (!fn) return;
  try { await fn(el, e); } catch (err) { console.error(err); toast(err.message || 'Something went wrong', 'warn'); }
});
view.addEventListener('input', (e) => current.onInput?.(e.target, e));
window.addEventListener('hashchange', render);
subscribe(render);
document.addEventListener('visibilitychange', () => { if (!document.hidden && (syncToday() || currentKey === 'today')) render(); });
setInterval(() => { if (syncToday()) render(); }, 60000);

(async () => {
  try {
    await init();
    await render();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW failed', e));
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><h3>Couldn't start</h3><p class="muted">${esc(e.message || e)}</p><p class="muted small">Plate stores data in your browser's IndexedDB. Private/incognito windows or blocked site data can prevent that.</p></div>`;
  }
})();
