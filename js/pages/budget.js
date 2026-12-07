// Budget & Expenses. Three separate things are never mixed:
//   1. Estimated food cost  – planned buyable food in the routine (from the Food Library prices)
//   2. Actual purchases     – what you really paid, entered once per purchase (never charged again per meal)
//   3. Availability         – foods marked "At home" cost nothing in the estimate
import { db } from '../db.js';
import { state, slotsFor, slotItems, slotTotals, getFood, notify, uid, DAYS } from '../store.js';
import { itemNutrition, convert, UNIT_LIST } from '../calc.js';
import { todayStr, addDays, weekStart, monthStart, daysInMonth, dayNameOf, parseYmd, fmtShort, fmtMonth, ymd } from '../dates.js';
import { esc, fmtMoney, fmtQty, fmtNum, icon, openSheet, confirmDialog, toast } from '../ui.js';

const sum = (a) => a.reduce((x, p) => x + p.amount, 0);
const inRange = (p, a, b) => p.date >= a && p.date <= b;

function dayEstimate(dayName) {
  let c = 0, miss = false;
  for (const s of slotsFor(dayName)) if (s.type === 'meal' && !s.optional) { const t = slotTotals(s); c += t.cost; miss ||= t.priceMissing; }
  return { cost: c, miss };
}
function monthEstimate(from, to) {
  let c = 0; for (let d = from; d <= to; d = addDays(d, 1)) c += dayEstimate(dayNameOf(d)).cost; return c;
}
function weeklyShopping() {
  const map = new Map();
  for (const d of DAYS) for (const s of slotsFor(d)) {
    if (s.type !== 'meal' || s.optional) continue;
    for (const it of slotItems(s)) {
      const f = getFood(it.foodId); if (!f || f.availability === 'home') continue;
      const n = itemNutrition(f, it.qty, it.unit);
      const e = map.get(f.id) || { f, qty: 0, cost: 0, miss: false };
      e.qty += convert(Number(it.qty), it.unit || f.unit, f.unit) ?? Number(it.qty); e.cost += n.cost; e.miss ||= n.priceMissing; map.set(f.id, e);
    }
  }
  return [...map.values()].sort((a, b) => b.cost - a.cost);
}

function purchaseForm(p) {
  const isNew = !p;
  p = p || { item: '', qty: 1, unit: 'piece', amount: '', date: todayStr() };
  openSheet({
    title: isNew ? 'Record a purchase' : 'Edit purchase', size: 'small',
    html: `<form id="pf" novalidate>
      <p class="muted small">Enter the whole purchase once — e.g. 12 bananas for Rs. 100. Eating them later never charges you again.</p>
      <label class="field"><span>Item name</span><input name="item" list="pitems" required value="${esc(p.item)}"><datalist id="pitems">${state.foods.map((f) => `<option>${esc(f.name)}</option>`).join('')}</datalist></label>
      <div class="row gap"><label class="field grow"><span>Quantity purchased</span><input name="qty" type="number" inputmode="decimal" step="any" min="0" value="${esc(p.qty)}"></label>
        <label class="field"><span>Unit</span><select name="unit">${UNIT_LIST.map((u) => `<option ${u === p.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></label></div>
      <div class="row gap"><label class="field grow"><span>Total amount paid</span><input name="amount" type="number" inputmode="decimal" step="any" min="0" required value="${esc(p.amount)}"></label>
        <label class="field grow"><span>Purchase date</span><input name="date" type="date" required value="${esc(p.date)}"></label></div>
      <div class="error" id="err" role="alert"></div>
      <div class="row end gap mt"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`,
    onMount(api) {
      const form = api.body.querySelector('#pf'), err = api.body.querySelector('#err');
      api.body.querySelector('[data-cancel]').onclick = api.close;
      form.onsubmit = async (e) => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(form));
        if (!d.item.trim()) return (err.textContent = 'Enter the item name.');
        if (!(Number(d.amount) >= 0) || d.amount === '') return (err.textContent = 'Enter the total amount paid.');
        if (!d.date) return (err.textContent = 'Pick a purchase date.');
        await db.put('purchases', { id: p.id || 'p_' + uid(), item: d.item.trim(), qty: Number(d.qty) || 0, unit: d.unit, amount: Number(d.amount), date: d.date, createdAt: p.createdAt || Date.now() });
        api.close(); toast('Purchase saved'); notify();
      };
    },
  });
}

function spendModal(all) {
  const t = todayStr(); let period = 'month';
  const ranges = { week: [weekStart(t), addDays(weekStart(t), 6)], month: [monthStart(t), addDays(monthStart(t), daysInMonth(t) - 1)], all: ['0000-01-01', '9999-12-31'] };
  openSheet({
    title: 'Total spend cost', size: 'tall',
    onMount(api) {
      const draw = () => {
        const [a, b] = ranges[period]; const rows = all.filter((p) => inRange(p, a, b)).sort((x, y) => y.date.localeCompare(x.date));
        const groups = new Map();
        for (const p of rows) { const k = p.item.toLowerCase(); const g = groups.get(k) || { item: p.item, amount: 0, qtys: new Map(), n: 0 }; g.amount += p.amount; g.n++; g.qtys.set(p.unit, (g.qtys.get(p.unit) || 0) + p.qty); groups.set(k, g); }
        const gl = [...groups.values()].sort((x, y) => y.amount - x.amount);
        api.setHtml(`<div class="chips">${[['week', 'This week'], ['month', 'This month'], ['all', 'All time']].map(([k, l]) => `<button class="chip ${period === k ? 'on' : ''}" data-p="${k}">${l}</button>`).join('')}</div>
          <div class="big-total"><small>Total spending</small><b>${fmtMoney(sum(rows))}</b><span class="muted">${rows.length} purchase${rows.length === 1 ? '' : 's'}</span></div>
          <h4>By food item</h4>
          ${gl.length ? `<table class="tbl"><thead><tr><th>Item</th><th>Quantity</th><th class="r">Paid</th></tr></thead><tbody>${gl.map((g) => `<tr><td>${esc(g.item)}</td><td>${[...g.qtys].map(([u, q]) => esc(fmtQty(q, u))).join(' + ')}</td><td class="r">${fmtMoney(g.amount)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No purchases in this period.</p>'}
          <h4>All purchases</h4>
          ${rows.length ? `<table class="tbl"><thead><tr><th>Date</th><th>Item</th><th>Qty</th><th class="r">Paid</th></tr></thead><tbody>${rows.map((p) => `<tr><td>${fmtShort(p.date)}</td><td>${esc(p.item)}</td><td>${esc(fmtQty(p.qty, p.unit))}</td><td class="r">${fmtMoney(p.amount)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3"><b>Total</b></td><td class="r"><b>${fmtMoney(sum(rows))}</b></td></tr></tfoot></table>` : ''}`);
        api.body.querySelectorAll('[data-p]').forEach((c) => (c.onclick = () => { period = c.dataset.p; draw(); }));
      };
      draw();
    },
  });
}

function summaryRows(all) {
  const t = todayStr(); const wk = [], mo = [];
  for (let i = 0; i < 6; i++) { const a = addDays(weekStart(t), -7 * i); wk.push({ label: `${fmtShort(a)} – ${fmtShort(addDays(a, 6))}`, v: sum(all.filter((p) => inRange(p, a, addDays(a, 6)))) }); }
  const base = parseYmd(monthStart(t));
  for (let i = 0; i < 6; i++) { const d = new Date(base.getFullYear(), base.getMonth() - i, 1); const a = ymd(d); mo.push({ label: fmtMonth(a), v: sum(all.filter((p) => p.date.slice(0, 7) === a.slice(0, 7))) }); }
  return { wk, mo };
}
const barRows = (rows) => { const max = Math.max(...rows.map((r) => r.v), 1); return rows.map((r) => `<div class="brow"><span>${esc(r.label)}</span><div class="bbar"><i style="width:${(r.v / max) * 100}%"></i></div><b>${fmtMoney(r.v)}</b></div>`).join(''); };

export const budget = {
  title: 'Budget & Expenses',
  async render() {
    const all = await db.getAll('purchases'); const t = todayStr();
    const ms = monthStart(t), me = addDays(ms, daysInMonth(t) - 1), ws = weekStart(t), we = addDays(ws, 6);
    const spentMonth = sum(all.filter((p) => inRange(p, ms, me))), spentWeek = sum(all.filter((p) => inRange(p, ws, we)));
    const estMonth = monthEstimate(ms, me), estRest = monthEstimate(t, me);
    const perDay = DAYS.map((d) => ({ d, ...dayEstimate(d) }));
    const estWeek = perDay.reduce((a, x) => a + x.cost, 0), anyMiss = perDay.some((x) => x.miss);
    const maxDay = Math.max(...perDay.map((x) => x.cost), 1);
    const shop = weeklyShopping();
    const { wk, mo } = summaryRows(all);
    const recent = [...all].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 15);
    return `<div class="page-head"><h1>Budget &amp; Expenses</h1><button class="btn primary" data-act="addPurchase">${icon('plus')} Purchase</button></div>
      <section class="card">
        <div class="kv big"><div><small>Spent this month</small><b>${fmtMoney(spentMonth)}</b></div><div><small>Spent this week</small><b>${fmtMoney(spentWeek)}</b></div></div>
        <div class="kv"><div><small>Estimated food cost — ${esc(fmtMonth(ms))}</small><b>${fmtMoney(estMonth)}</b></div><div><small>Estimated for rest of month</small><b>${fmtMoney(estRest)}</b></div></div>
        <button class="btn block" data-act="spend">Show Total Spend Cost</button>
        <p class="muted small">Estimated cost comes from buyable foods in your routine${anyMiss ? ' (some prices are not set, so it may be low)' : ''}. Actual spending comes only from purchases you record. They are never added together.</p>
      </section>
      <section class="card"><h3>Estimated cost by weekday</h3>
        ${perDay.map((x) => `<div class="brow"><span>${x.d.slice(0, 3)}</span><div class="bbar"><i style="width:${(x.cost / maxDay) * 100}%"></i></div><b>${fmtMoney(x.cost)}${x.miss ? '*' : ''}</b></div>`).join('')}
        <div class="row between mt"><b>Weekly plan</b><b>${fmtMoney(estWeek)}</b></div>
        <p class="muted small">Foods marked "At home" are free here. Optional snacks (e.g. Tuesday fruit chaat) are excluded.</p>
      </section>
      <section class="card"><h3>Weekly shopping estimate</h3>
        ${shop.length ? `<table class="tbl"><thead><tr><th>Food</th><th>Per week</th><th class="r">Est.</th></tr></thead><tbody>${shop.map((e) => `<tr><td>${esc(e.f.name)}</td><td>${esc(fmtQty(Math.round(e.qty * 10) / 10, e.f.unit))}</td><td class="r">${e.miss ? '<span class="muted">no price</span>' : fmtMoney(e.cost)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nothing to buy.</p>'}
      </section>
      <section class="card"><h3>Weekly spending</h3>${barRows(wk)}</section>
      <section class="card"><h3>Monthly spending</h3>${barRows(mo)}</section>
      <section class="card"><h3>Recent purchases</h3>
        ${recent.length ? recent.map((p) => `<div class="extra"><div><b>${esc(p.item)}</b><div class="muted small">${fmtShort(p.date)} · ${esc(fmtQty(p.qty, p.unit))} · ${fmtMoney(p.amount)}</div></div>
          <div class="row"><button class="icon-btn" data-act="editPurchase" data-id="${p.id}" aria-label="Edit">${icon('edit')}</button><button class="icon-btn" data-act="delPurchase" data-id="${p.id}" aria-label="Delete">${icon('trash')}</button></div></div>`).join('') : '<p class="muted">No purchases yet. Tap "Purchase" to add one.</p>'}
      </section>`;
  },
  actions: {
    addPurchase() { purchaseForm(null); },
    async editPurchase(el) { purchaseForm(await db.get('purchases', el.dataset.id)); },
    async delPurchase(el) {
      const p = await db.get('purchases', el.dataset.id);
      if (await confirmDialog({ title: 'Delete purchase?', message: `Delete "${p.item}" (${fmtMoney(p.amount)})?`, confirmText: 'Delete', danger: true })) { await db.del('purchases', p.id); notify(); toast('Purchase deleted'); }
    },
    async spend() { spendModal(await db.getAll('purchases')); },
  },
};
