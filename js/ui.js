// Shared UI helpers: escaping, formatting, icons, bottom sheets, confirm dialogs, toasts, items editor.
import { state, getFood } from './store.js';
import { itemNutrition, compatibleUnits, UNIT_LIST, itemsTotals } from './calc.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- number formats ----
export const fmtKcal = (n) => Math.round(n || 0).toLocaleString('en-US');
export const fmtG = (n) => { const r = Math.round((n || 0) * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
export const fmtNum = (n) => { const r = Math.round((n || 0) * 100) / 100; return Number.isInteger(r) ? String(r) : String(r); };
export const signed = (n, f = fmtKcal) => (n > 0 ? '+' : n < 0 ? '−' : '±') + f(Math.abs(n));
const SYMBOLS = { PKR: 'Rs.', USD: '$', EUR: '€', GBP: '£', AED: 'AED', INR: '₹', SAR: 'SAR' };
export function fmtMoney(n) {
  const sym = SYMBOLS[state.profile?.currency] || state.profile?.currency || 'Rs.';
  const v = Math.round((n || 0) * 100) / 100;
  const s = Number.isInteger(v) ? v.toLocaleString('en-US') : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return /[.A-Z]$/.test(sym) ? `${sym} ${s}` : `${sym}${s}`;
}
export const currencyList = Object.keys(SYMBOLS);

const UNIT_SHORT = { litre: 'L', piece: '', slice: 'slice', serving: 'serving', cup: 'cup', bowl: 'bowl', tbsp: 'tbsp', tsp: 'tsp', g: 'g', kg: 'kg', ml: 'ml' };
export function fmtQty(qty, unit) {
  const q = fmtNum(qty);
  if (unit === 'piece') return q;
  const u = UNIT_SHORT[unit] ?? unit;
  const plural = ['slice', 'serving', 'cup', 'bowl'].includes(u) && Number(qty) !== 1 ? u + 's' : u;
  return `${q} ${plural}`.trim();
}
// "2 × Paratha", "100 g Plain yogurt"
export function fmtItem(it, name) {
  const f = getFood(it.foodId);
  const nm = name ?? it.name ?? f?.name ?? 'Unknown food';
  const unit = it.unit || f?.unit;
  return unit === 'piece' ? `${fmtNum(it.qty)} × ${nm}` : `${fmtQty(it.qty, unit)} ${nm}`;
}

// ---- icons ----
const P = {
  today: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  routine: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  foods: '<path d="M12 21c-4 0-8-3-8-8 0-4 3-6 5-6 1.5 0 2 .8 3 .8s1.5-.8 3-.8c2 0 5 2 5 6 0 5-4 8-8 8z"/><path d="M12 7c0-2 1-4 3-5"/>',
  meals: '<path d="M4 3v7a3 3 0 0 0 3 3v8M7 3v6M10 3v7a3 3 0 0 1-3 3M17 21V3c-2 1-3 4-3 8v3h3"/>',
  budget: '<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7l2-3h12v3M16 14h2"/>',
  history: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14 3h-4l-.6 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2L10 21h4l.6-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  chev: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  skip: '<path d="M5 5l9 7-9 7zM19 5v14"/>', bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z"/>',
  gym: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

// ---- toast ----
let toastTimer;
export function toast(msg, kind = '') {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.className = 'toast show ' + kind; t.textContent = msg;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---- bottom sheet / modal ----
export function openSheet({ title, html = '', onMount, size = '' }) {
  const back = document.createElement('div'); back.className = 'sheet-back';
  back.innerHTML = `<div class="sheet ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="sheet-body">${html}</div></div>`;
  document.body.append(back); document.body.classList.add('lock');
  const sheet = back.querySelector('.sheet'), body = back.querySelector('.sheet-body');
  const close = () => { back.classList.add('out'); document.body.classList.remove('lock'); document.removeEventListener('keydown', onKey); setTimeout(() => back.remove(), 160); api.onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  back.querySelector('[data-close]').addEventListener('click', close);
  back.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) close(); });
  requestAnimationFrame(() => back.classList.add('in'));
  const api = { el: sheet, body, close, setHtml: (h) => { body.innerHTML = h; } };
  onMount?.(api);
  return api;
}

export function confirmDialog({ title, message, confirmText = 'Confirm', danger = false, requireText = '' }) {
  return new Promise((resolve) => {
    let result = false;
    const s = openSheet({
      title, size: 'small',
      html: `<p class="muted">${esc(message)}</p>
        ${requireText ? `<label class="field"><span>Type <b>${esc(requireText)}</b> to confirm</span><input id="cf-text" autocomplete="off" autocapitalize="characters"></label>` : ''}
        <div class="row end gap"><button class="btn" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes ${requireText ? 'disabled' : ''}>${esc(confirmText)}</button></div>`,
      onMount(api) {
        const yes = api.body.querySelector('[data-yes]');
        api.body.querySelector('[data-no]').onclick = () => api.close();
        const inp = api.body.querySelector('#cf-text');
        if (inp) inp.oninput = () => { yes.disabled = inp.value.trim() !== requireText; };
        yes.onclick = () => { result = true; api.close(); };
      },
    });
    s.onClose = () => resolve(result);
  });
}

// ---- items editor (food rows with quantity + unit, live totals) ----
// Returns { getItems(), destroy() }. Each item: { foodId, qty, unit, _entryId? }
export function mountItemsEditor(host, initial, { onChange, showCost = true } = {}) {
  let items = initial.map((i) => ({ ...i, unit: i.unit || getFood(i.foodId)?.unit }));
  const foodOptions = (sel) => state.foods.map((f) => `<option value="${esc(f.id)}" ${f.id === sel ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
  const unitOptions = (it) => { const f = getFood(it.foodId); const us = compatibleUnits(f?.unit || it.unit); return us.map((u) => `<option ${u === it.unit ? 'selected' : ''}>${u}</option>`).join(''); };
  function draw() {
    host.innerHTML = `<div class="items-ed">${items.map((it, i) => {
      const n = itemNutrition(getFood(it.foodId), it.qty, it.unit);
      return `<div class="item-row" data-i="${i}">
        <select data-f="food" aria-label="Food">${foodOptions(it.foodId)}</select>
        <input data-f="qty" type="number" inputmode="decimal" min="0" step="any" value="${esc(it.qty)}" aria-label="Quantity">
        <select data-f="unit" aria-label="Unit">${unitOptions(it)}</select>
        <button type="button" class="icon-btn" data-rm aria-label="Remove">${icon('trash')}</button>
        <div class="item-n">${fmtKcal(n.kcal)} kcal · ${fmtG(n.protein)} g${showCost && n.cost ? ` · ${fmtMoney(n.cost)}` : ''}${n.priceMissing ? ' · <i>price not set</i>' : ''}</div>
      </div>`;
    }).join('')}
      <button type="button" class="btn small" data-add>${icon('plus')} Add food</button>
      <div class="totals" data-totals></div></div>`;
    totals();
  }
  function totals() {
    const t = itemsTotals(items, getFood);
    host.querySelector('[data-totals]').innerHTML = `<b>${fmtKcal(t.kcal)}</b> kcal · <b>${fmtG(t.protein)}</b> g protein${showCost ? ` · est. cost <b>${fmtMoney(t.cost)}</b>${t.priceMissing ? ' <i>(some prices not set)</i>' : ''}` : ''}`;
    onChange?.(items, t);
  }
  host.addEventListener('input', (e) => {
    const row = e.target.closest('.item-row'); if (!row) return;
    const it = items[+row.dataset.i];
    if (e.target.dataset.f === 'qty') {
      it.qty = e.target.value === '' ? 0 : Number(e.target.value);
      const n = itemNutrition(getFood(it.foodId), it.qty, it.unit);
      row.querySelector('.item-n').innerHTML = `${fmtKcal(n.kcal)} kcal · ${fmtG(n.protein)} g${showCost && n.cost ? ` · ${fmtMoney(n.cost)}` : ''}${n.priceMissing ? ' · <i>price not set</i>' : ''}`;
      totals();
    }
  });
  host.addEventListener('change', (e) => {
    const row = e.target.closest('.item-row'); if (!row) return;
    const it = items[+row.dataset.i]; const k = e.target.dataset.f;
    if (k === 'food') { const f = getFood(e.target.value); it.foodId = f.id; it.unit = f.unit; it.qty = f.refQty; it.name = undefined; delete it._entryId; draw(); }
    if (k === 'unit') { it.unit = e.target.value; draw(); }
  });
  host.addEventListener('click', (e) => {
    if (e.target.closest('[data-rm]')) { items.splice(+e.target.closest('.item-row').dataset.i, 1); draw(); }
    if (e.target.closest('[data-add]')) { const f = state.foods[0]; if (f) { items.push({ foodId: f.id, qty: f.refQty, unit: f.unit }); draw(); } }
  });
  draw();
  return { getItems: () => items.filter((i) => i.foodId && i.qty > 0).map((i) => ({ ...i })) };
}

export const UNIT_OPTIONS = (sel) => UNIT_LIST.map((u) => `<option ${u === sel ? 'selected' : ''}>${u}</option>`).join('');
export const badgeAvail = (a) => `<span class="badge av-${a}">${a === 'home' ? 'At home' : a === 'buyable' ? 'Buyable' : 'Both'}</span>`;
