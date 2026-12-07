import { db } from '../db.js';
import { state, notify } from '../store.js';
import { recordTotals } from '../daylog.js';
import { todayStr, addDays, weekStart, monthStart, daysInMonth, parseYmd, ymd, fmtLong, fmtMonth, fmtShort, dayNameOf } from '../dates.js';
import { esc, fmtKcal, fmtG, fmtMoney, fmtItem, icon } from '../ui.js';
import { gotoDate } from './dashboard.js';

let month = monthStart(todayStr());
let selected = todayStr();

// Simple responsive SVG bar chart. data: [{label, value}], target draws a dashed line.
function barChart(data, { target, unit = '', color = 'var(--ink)' } = {}) {
  const W = 320, H = 150, L = 34, B = 20, T = 10, R = 6;
  const max = Math.max(target || 0, ...data.map((d) => d.value), 1) * 1.1;
  const bw = (W - L - R) / data.length;
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const ticks = [0, max / 2, max].map((v) => Math.round(v / (unit === 'g' ? 5 : 50)) * (unit === 'g' ? 5 : 50));
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart">
    ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end" class="ax">${v}</text>`).join('')}
    ${data.map((d, i) => `<rect x="${L + i * bw + bw * 0.18}" y="${y(d.value)}" width="${bw * 0.64}" height="${Math.max(H - B - y(d.value), d.value ? 1 : 0)}" rx="2" fill="${color}" opacity="${d.value ? 1 : 0.15}"><title>${esc(d.label)}: ${Math.round(d.value)} ${unit}</title></rect>
      <text x="${L + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle" class="ax">${esc(d.label)}</text>`).join('')}
    ${target ? `<line x1="${L}" x2="${W - R}" y1="${y(target)}" y2="${y(target)}" stroke="var(--ok)" stroke-width="1.5" stroke-dasharray="4 3"/>` : ''}
  </svg>`;
}

function calendar(map) {
  const first = parseYmd(month), lead = (first.getDay() + 6) % 7, n = daysInMonth(month), t = todayStr();
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let d = 1; d <= n; d++) {
    const ds = month.slice(0, 8) + String(d).padStart(2, '0'); const r = map.get(ds);
    const tot = r ? recordTotals(r) : null; const has = tot && (tot.kcal > 0 || tot.skipped);
    const hit = has && r.targetKcal && tot.kcal >= r.targetKcal * 0.9;
    cells += `<button class="cal-d ${ds === selected ? 'sel' : ''} ${ds === t ? 'tod' : ''}" data-act="pick" data-d="${ds}" aria-label="${fmtLong(ds)}">${d}<i class="${has ? (hit ? 'dot ok' : 'dot') : ''}"></i></button>`;
  }
  return `<div class="cal-head">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div><div class="cal">${cells}</div>`;
}

function detail(rec, purchases) {
  if (!rec) return `<p class="muted">No record for this day. Meals you mark as done appear here.</p><button class="btn small" data-act="open" data-d="${selected}">Open on dashboard</button>`;
  const t = recordTotals(rec);
  const spent = purchases.filter((p) => p.date === rec.date).reduce((a, p) => a + p.amount, 0);
  const sl = Object.values(rec.slots);
  const eaten = sl.filter((s) => s.status === 'done'), skipped = sl.filter((s) => s.status === 'skipped');
  return `<div class="kv"><div><small>Calories</small><b>${fmtKcal(t.kcal)} / ${fmtKcal(rec.targetKcal)}</b></div><div><small>Protein</small><b>${fmtG(t.protein)} / ${fmtG(rec.targetProtein)} g</b></div></div>
    <div class="kv"><div><small>Meals completed</small><b>${t.done}${rec.scheduled ? ` / ${rec.scheduled}` : ''}</b></div><div><small>Meals skipped</small><b>${t.skipped}</b></div></div>
    <div class="kv"><div><small>Estimated cost of food eaten</small><b>${fmtMoney(t.cost)}</b></div><div><small>Purchases that day</small><b>${fmtMoney(spent)}</b></div></div>
    ${eaten.length ? `<h4>Eaten</h4>${eaten.map((s) => `<div class="h-meal"><b>${esc(s.label || 'Meal')}</b> <span class="muted">${esc(s.time || '')}</span><div class="small">${esc(s.mealName || '')}</div><div class="small muted">${esc(s.consumed.map((e) => fmtItem(e, e.name)).join(' + '))} — ${fmtKcal(s.consumed.reduce((a, e) => a + e.kcal, 0))} kcal</div></div>`).join('')}` : ''}
    ${skipped.length ? `<h4>Skipped</h4>${skipped.map((s) => `<div class="h-meal"><b>${esc(s.label || 'Meal')}</b> <span class="muted">${esc(s.time || '')}</span></div>`).join('')}` : ''}
    ${rec.extras.length ? `<h4>Additional food</h4>${rec.extras.map((e) => `<div class="h-meal"><b>${esc(fmtItem(e, e.name))}</b> <span class="muted small">${fmtKcal(e.kcal)} kcal · ${fmtG(e.protein)} g</span></div>`).join('')}` : ''}
    <button class="btn small mt" data-act="open" data-d="${rec.date}">Open on dashboard</button>`;
}

export const history = {
  title: 'History',
  async render() {
    const days = await db.getAll('days'); const purchases = await db.getAll('purchases');
    const map = new Map(days.map((d) => [d.date, d]));
    const t = todayStr();
    const last14 = []; for (let i = 13; i >= 0; i--) { const d = addDays(t, -i); const r = map.get(d); last14.push({ label: String(+d.slice(8)), value: r ? recordTotals(r).kcal : 0, p: r ? recordTotals(r).protein : 0 }); }
    const weeks = []; for (let i = 7; i >= 0; i--) {
      const a = addDays(weekStart(t), -7 * i); const recs = []; for (let k = 0; k < 7; k++) { const r = map.get(addDays(a, k)); if (r && recordTotals(r).kcal > 0) recs.push(recordTotals(r)); }
      weeks.push({ label: fmtShort(a).replace(' ', ' ').slice(0, 6), kcal: recs.length ? recs.reduce((x, r) => x + r.kcal, 0) / recs.length : 0, p: recs.length ? recs.reduce((x, r) => x + r.protein, 0) / recs.length : 0, n: recs.length });
    }
    const hasData = days.some((d) => recordTotals(d).kcal > 0);
    return `<div class="page-head"><h1>History</h1></div>
      <section class="card">
        <div class="row between"><button class="icon-btn" data-act="prevMonth" aria-label="Previous month">${icon('left')}</button><h3>${esc(fmtMonth(month))}</h3><button class="icon-btn" data-act="nextMonth" aria-label="Next month">${icon('right')}</button></div>
        ${calendar(map)}
        <p class="legend"><i class="dot ok"></i> reached ≥ 90% of calorie target <i class="dot"></i> logged</p>
      </section>
      <section class="card"><h3>${esc(fmtLong(selected))}</h3>${detail(map.get(selected), purchases)}</section>
      ${hasData ? '' : '<div class="card empty">Charts fill in as you complete meals.</div>'}
      <section class="card"><h3>Daily calories <small class="muted">last 14 days</small></h3>${barChart(last14, { target: state.profile.calorieTarget, unit: 'kcal' })}</section>
      <section class="card"><h3>Daily protein <small class="muted">last 14 days</small></h3>${barChart(last14.map((d) => ({ label: d.label, value: d.p })), { target: state.profile.proteinTarget, unit: 'g' })}</section>
      <section class="card"><h3>Weekly average calories</h3>${barChart(weeks.map((w) => ({ label: w.label, value: w.kcal })), { target: state.profile.calorieTarget, unit: 'kcal' })}<p class="muted small">Average over days with logged food. Dashed line = current target.</p></section>
      <section class="card"><h3>Weekly average protein</h3>${barChart(weeks.map((w) => ({ label: w.label, value: w.p })), { target: state.profile.proteinTarget, unit: 'g' })}</section>`;
  },
  actions: {
    prevMonth() { const d = parseYmd(month); month = ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)); notify(); },
    nextMonth() { const d = parseYmd(month); month = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 1)); notify(); },
    pick(el) { selected = el.dataset.d; notify(); },
    open(el) { gotoDate(el.dataset.d); location.hash = '#/today'; },
  },
};
