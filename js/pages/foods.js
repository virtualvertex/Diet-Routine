import { state, saveFood, deleteFood, foodUsage, notify, uid } from '../store.js';
import { convert, compatibleUnits, itemNutrition } from '../calc.js';
import { esc, fmtKcal, fmtG, fmtMoney, fmtNum, fmtQty, icon, openSheet, confirmDialog, toast, UNIT_OPTIONS, badgeAvail } from '../ui.js';

let q = '', avail = 'all', cat = 'all';
const CATS = ['Fruit', 'Dairy', 'Protein', 'Legumes', 'Nuts', 'Staples', 'Meals', 'Drinks', 'Other'];

function list() {
  const s = q.trim().toLowerCase();
  const rows = state.foods.filter((f) => (avail === 'all' || f.availability === avail) && (cat === 'all' || f.category === cat) && (!s || f.name.toLowerCase().includes(s) || (f.category || '').toLowerCase().includes(s)));
  if (!rows.length) return '<div class="card empty">No foods match.</div>';
  return rows.map((f) => {
    const priceTxt = f.price == null || f.price === '' ? '<span class="muted">Price not set</span>'
      : `${fmtMoney(f.price)} for ${fmtQty(f.priceQty, f.priceUnit)}${(() => { const pq = convert(f.priceQty, f.priceUnit, f.unit); return pq && f.availability !== 'home' ? ` <span class="muted">(≈ ${fmtMoney(f.price / pq * f.refQty)} per ${fmtQty(f.refQty, f.unit)})</span>` : ''; })()}`;
    return `<article class="card food">
      <div class="row between top"><div><h3>${esc(f.name)}</h3><div class="muted small">${esc(f.category || 'Other')}</div></div>${badgeAvail(f.availability)}</div>
      <div class="nutri"><span>Per <b>${esc(fmtQty(f.refQty, f.unit))}</b></span><span><b>${fmtNum(f.kcal)}</b> kcal</span><span><b>${fmtNum(f.protein)}</b> g protein</span></div>
      <div class="small">${priceTxt}</div>
      ${f.note ? `<div class="note">${esc(f.note)}</div>` : ''}
      <div class="actions"><button class="btn small" data-act="edit" data-id="${f.id}">${icon('edit')} Edit</button><button class="btn small ghost" data-act="del" data-id="${f.id}">${icon('trash')} Delete</button></div>
    </article>`;
  }).join('');
}

function form(f) {
  const isNew = !f;
  f = f || { name: '', category: 'Other', refQty: 1, unit: 'piece', kcal: '', protein: '', price: '', priceQty: 1, priceUnit: 'piece', availability: 'buyable', note: '' };
  openSheet({
    title: isNew ? 'Add food' : 'Edit food',
    html: `<form id="ff" novalidate>
      <label class="field"><span>Food name</span><input name="name" required value="${esc(f.name)}"></label>
      <label class="field"><span>Category</span><input name="category" list="cats" value="${esc(f.category)}"><datalist id="cats">${CATS.map((c) => `<option>${c}</option>`).join('')}</datalist></label>
      <div class="row gap"><label class="field grow"><span>Reference quantity</span><input name="refQty" type="number" inputmode="decimal" step="any" min="0" value="${esc(f.refQty)}"></label>
        <label class="field"><span>Unit</span><select name="unit">${UNIT_OPTIONS(f.unit)}</select></label></div>
      <div class="row gap"><label class="field grow"><span>Calories (kcal)</span><input name="kcal" type="number" inputmode="decimal" step="any" min="0" value="${esc(f.kcal)}"></label>
        <label class="field grow"><span>Protein (g)</span><input name="protein" type="number" inputmode="decimal" step="any" min="0" value="${esc(f.protein)}"></label></div>
      <div class="row gap"><label class="field grow"><span>Price (leave empty if unknown)</span><input name="price" type="number" inputmode="decimal" step="any" min="0" value="${f.price == null ? '' : esc(f.price)}"></label>
        <label class="field grow"><span>Price quantity</span><input name="priceQty" type="number" inputmode="decimal" step="any" min="0" value="${esc(f.priceQty ?? 1)}"></label>
        <label class="field"><span>Price unit</span><select name="priceUnit">${UNIT_OPTIONS(f.priceUnit || f.unit)}</select></label></div>
      <label class="field"><span>Availability</span><select name="availability">
        <option value="home" ${f.availability === 'home' ? 'selected' : ''}>Available at Home</option><option value="buyable" ${f.availability === 'buyable' ? 'selected' : ''}>Buyable</option><option value="both" ${f.availability === 'both' ? 'selected' : ''}>Both</option></select></label>
      <label class="field"><span>Note (optional)</span><input name="note" value="${esc(f.note || '')}"></label>
      <div class="preview" id="pv"></div><div class="error" id="err" role="alert"></div>
      <div class="row end gap mt"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary" type="submit">Save</button></div>
    </form>`,
    onMount(api) {
      const form = api.body.querySelector('#ff'), pv = api.body.querySelector('#pv'), err = api.body.querySelector('#err');
      const read = () => {
        const d = Object.fromEntries(new FormData(form));
        return { ...f, name: d.name.trim(), category: d.category.trim() || 'Other', refQty: Number(d.refQty), unit: d.unit, kcal: Number(d.kcal), protein: Number(d.protein),
          price: d.price === '' ? null : Number(d.price), priceQty: Number(d.priceQty) || 1, priceUnit: d.priceUnit, availability: d.availability, note: d.note.trim() };
      };
      const preview = () => {
        const x = read(); if (!(x.refQty > 0)) { pv.textContent = ''; return; }
        const bits = [];
        if (x.price != null && convert(x.priceQty, x.priceUnit, x.unit)) {
          const per = x.price / convert(x.priceQty, x.priceUnit, x.unit);
          bits.push(`1 ${x.unit} costs ${fmtMoney(per)}`, `${fmtNum(x.refQty * 3)} ${x.unit} costs ${fmtMoney(per * x.refQty * 3)}`);
        }
        bits.push(`Per 1 ${x.unit}: ${fmtKcal(x.kcal / x.refQty)} kcal, ${fmtG(x.protein / x.refQty)} g`);
        pv.textContent = bits.join(' · ');
      };
      form.addEventListener('input', preview); form.addEventListener('change', preview); preview();
      api.body.querySelector('[data-cancel]').onclick = api.close;
      form.onsubmit = async (e) => {
        e.preventDefault(); const x = read(); err.textContent = '';
        if (!x.name) return (err.textContent = 'Please enter a food name.');
        if (!(x.refQty > 0)) return (err.textContent = 'Reference quantity must be greater than 0.');
        if (!(x.kcal >= 0) || !(x.protein >= 0) || Number.isNaN(x.kcal) || Number.isNaN(x.protein)) return (err.textContent = 'Calories and protein must be numbers (0 or more).');
        if (x.price != null && (!(x.price >= 0) || convert(x.priceQty, x.priceUnit, x.unit) == null)) return (err.textContent = `The price unit (${x.priceUnit}) can't be converted to ${x.unit}. Use a matching kind of unit (e.g. g with kg, ml with litre).`);
        if (state.foods.some((o) => o.id !== x.id && o.name.toLowerCase() === x.name.toLowerCase())) return (err.textContent = 'A food with this name already exists.');
        if (isNew) x.id = 'f_' + uid();
        x.estimate = true;
        await saveFood(x); api.close(); toast(isNew ? 'Food added' : 'Food updated');
      };
    },
  });
}

export const foods = {
  title: 'Food Library',
  async render() {
    const cats = [...new Set(state.foods.map((f) => f.category || 'Other'))].sort();
    return `<div class="page-head"><h1>Food Library</h1><button class="btn primary" data-act="add">${icon('plus')} Add food</button></div>
      <p class="muted">The single source of truth for calories, protein and cost. Edit a food and future calculations use the new values — past records keep their own snapshot.</p>
      <div class="search">${icon('search')}<input id="fq" type="search" placeholder="Search foods" value="${esc(q)}" aria-label="Search foods"></div>
      <div class="chips" role="group" aria-label="Filter by availability">${[['all', 'All'], ['home', 'At home'], ['buyable', 'Buyable'], ['both', 'Both']].map(([k, l]) => `<button class="chip ${avail === k ? 'on' : ''}" data-act="avail" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="chips" role="group" aria-label="Filter by category"><button class="chip ${cat === 'all' ? 'on' : ''}" data-act="cat" data-v="all">All categories</button>${cats.map((c) => `<button class="chip ${cat === c ? 'on' : ''}" data-act="cat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div id="flist" class="stack">${list()}</div>`;
  },
  onInput(el) { if (el.id === 'fq') { q = el.value; document.getElementById('flist').innerHTML = list(); } },
  actions: {
    add() { form(null); },
    edit(el) { form(state.foods.find((f) => f.id === el.dataset.id)); },
    avail(el) { avail = el.dataset.v; notify(); },
    cat(el) { cat = el.dataset.v; notify(); },
    async del(el) {
      const f = state.foods.find((x) => x.id === el.dataset.id); const n = foodUsage(f.id);
      if (n) { toast(`"${f.name}" is used in ${n} meal${n > 1 ? 's' : ''}. Remove it from them first.`, 'warn'); return; }
      if (await confirmDialog({ title: 'Delete food?', message: `Delete "${f.name}" from the Food Library? Past daily records are not affected.`, confirmText: 'Delete', danger: true })) { await deleteFood(f.id); toast('Food deleted'); }
    },
  },
};
