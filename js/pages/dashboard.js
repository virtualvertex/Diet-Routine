import { state, slotsFor, notify, getFood, getMeal } from '../store.js';
import { getDay, recordTotals, slotView, markDone, undoDone, skipMeal, toggleItemDone, useAlternative, resetPlanned, setSlotItems, addFoodToSlot, addExtra, editExtra, removeExtra } from '../daylog.js';
import { todayStr, dayNameOf, addDays, fmtLong, parseYmd } from '../dates.js';
import { rankAlternatives, dayPlan, foodSuggestions, proteinAlternative } from '../suggest.js';
import { itemNutrition, availabilityLabel, compatibleUnits } from '../calc.js';
import { esc, fmtKcal, fmtG, fmtMoney, fmtItem, fmtQty, signed, icon, openSheet, mountItemsEditor, toast, UNIT_OPTIONS } from '../ui.js';

let viewDate = todayStr();
let lastToday = todayStr();
const open = { alts: new Set(), tips: new Set() };
export const gotoDate = (d) => { viewDate = d; };
export function syncToday() { const t = todayStr(); if (t !== lastToday) { if (viewDate === lastToday) viewDate = t; lastToday = t; return true; } return false; }

const slotById = (id) => state.schedule.find((s) => s.id === id);
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

function bar(label, cur, target, unit, fmt) {
  const p = pct(cur, target); const left = target - cur;
  return `<div class="prog">
    <div class="ring" style="--p:${Math.min(p, 100)}" role="progressbar" aria-label="${label}" aria-valuenow="${Math.min(p, 100)}" aria-valuemin="0" aria-valuemax="100"><div class="ring-inner"><b>${p}%</b><small>${label}</small></div></div>
    <div class="prog-detail"><div class="prog-top"><span class="lbl">${label}</span><span class="pct">${p}%</span></div>
    <div class="prog-num"><b>${fmt(cur)}</b><span> / ${fmt(target)} ${unit}</span></div>
    <div class="prog-sub">${left >= 0 ? `${fmt(left)} ${unit} remaining` : `${fmt(-left)} ${unit} over target`}</div></div>
  </div>`;
}

function itemList(items, checks = []) {
  if (!items.length) return '<li class="muted">No food items</li>';
  return items.map((it, i) => {
    const checked = !!checks[i];
    const n = it.kcal != null ? { kcal: it.kcal, protein: it.protein } : itemNutrition(getFood(it.foodId), it.qty, it.unit);
    return `<li class="food-check-row ${checked ? 'checked' : ''}"><button type="button" class="food-tick ${checked ? 'on' : ''}" data-act="toggleItem" data-slot-index="${i}" aria-label="${checked ? 'Mark not eaten' : 'Mark eaten'}: ${esc(it.name || getFood(it.foodId)?.name || 'food item')}" aria-pressed="${checked}"><span>${checked ? icon('check') : ''}</span></button><span class="food-check-copy"><b>${esc(fmtItem(it, it.name))}</b><small>${fmtKcal(n.kcal)} kcal · ${fmtG(n.protein)} g protein</small></span></li>`;
  }).join('');
}

function mealCard(v, ctx) {
  const { slot, st, status } = v;
  const done = status === 'done', partial = status === 'partial', skipped = status === 'skipped';
  const shown = (done || partial) ? v.consumed : v.planned;
  const list = v.items;
  const checks = Array.isArray(st.itemChecks) ? st.itemChecks : list.map(() => done);
  const isOpenAlt = open.alts.has(slot.id), isOpenTip = open.tips.has(slot.id);
  let alts = '';
  if (isOpenAlt) {
    const meal = getMeal(slot.mealId);
    const base = v.planned;
    const rows = rankAlternatives(done ? v.consumed : base, { excludeId: st.mealId || slot.mealId, explicitIds: meal?.alternatives || [] });
    alts = `<div class="alts"><p class="hint">Approximate matches to the planned <b>${fmtKcal(done ? v.consumed.kcal : base.kcal)} kcal · ${fmtG(done ? v.consumed.protein : base.protein)} g</b> — similar, not identical. At-home options are ranked first.</p>
      ${rows.length ? rows.map((r) => `<div class="alt">
        <div class="alt-top"><b>${esc(r.meal.name)}</b>${r.explicit ? '<span class="badge soft">Yours</span>' : ''}${r.meal.source === 'suggested' ? '<span class="badge soft">Suggested</span>' : ''}</div>
        <div class="alt-items">${esc(r.meal.items.map((i) => fmtItem(i)).join(' + '))}</div>
        <div class="alt-n">${fmtKcal(r.t.kcal)} kcal · ${fmtG(r.t.protein)} g · ${fmtMoney(r.t.cost)}${r.t.priceMissing ? '*' : ''}
          <span class="badge av-${r.avail.key}">${esc(r.avail.text)}</span></div>
        <div class="alt-diff">vs original: ${signed(r.dk)} kcal · ${signed(r.dp, fmtG)} g protein${r.dc ? ` · ${signed(r.dc, fmtMoney)} cost` : ''}</div>
        <button class="btn small" data-act="useAlt" data-slot="${slot.id}" data-alt="${r.meal.id}">${icon('swap')} Use this${done ? ' (updates eaten)' : ''}</button>
      </div>`).join('') : '<p class="muted">No similar meals yet. Add some in Meal Manager.</p>'}
      ${v.replaced || v.customised ? `<button class="btn small ghost" data-act="resetPlan" data-slot="${slot.id}" ${done ? 'disabled' : ''}>Reset to routine meal</button>` : ''}
    </div>`;
  }
  let tips = '';
  const sg = ctx.sugg.get(slot.id);
  if (sg && (sg.foods.length || sg.alt)) {
    const top = sg.foods[0];
    tips = `<div class="tips"><div class="tip-head">${icon('bulb')} <span>Optional suggestion for ${esc(slot.label.toLowerCase())}</span>
      ${sg.foods.length + (sg.alt ? 1 : 0) > 1 ? `<button class="link" data-act="toggleTips" data-slot="${slot.id}">${isOpenTip ? 'Less' : 'More'}</button>` : ''}</div>`;
    const showFoods = isOpenTip ? sg.foods : sg.foods.slice(0, 1);
    tips += showFoods.map((s) => `<div class="tip"><span>${s.inMeal ? 'Increase' : 'Add'} <b>${esc(fmtItem({ foodId: s.food.id, qty: s.qty, unit: s.unit }))}</b>
        <small>+${fmtKcal(s.n.kcal)} kcal · +${fmtG(s.n.protein)} g${s.n.cost ? ` · ${fmtMoney(s.n.cost)}` : ' · at home'}</small></span>
        <button class="btn small" data-act="sugAdd" data-slot="${slot.id}" data-food="${s.food.id}" data-qty="${s.qty}" data-unit="${s.unit}">${icon('plus')} Add</button></div>`).join('');
    if (sg.alt && (isOpenTip || !top)) tips += `<div class="tip"><span>Choose <b>${esc(sg.alt.meal.name)}</b> <small>${signed(sg.alt.dp, fmtG)} g protein · ${signed(sg.alt.dk)} kcal</small></span>
        <button class="btn small" data-act="useAlt" data-slot="${slot.id}" data-alt="${sg.alt.meal.id}">${icon('swap')} Use</button></div>`;
    tips += '</div>';
  }
  return `<article class="card meal ${done ? 'is-done' : ''} ${skipped ? 'is-skipped' : ''}" data-slot-card="${slot.id}">
    <header class="meal-head">
      <div><h3>${esc(slot.label)}</h3><div class="time">${icon('clock')} ${esc(slot.time)}${slot.optional ? ' · <span class="opt">Optional</span>' : ''}</div></div>
      ${done ? `<span class="badge ok">${icon('check')} Done</span>` : partial ? '<span class="badge soft">Partially eaten</span>' : skipped ? '<span class="badge">Skipped</span>' : ''}
    </header>
    ${v.name !== slot.label ? `<div class="meal-name">${esc(v.name)}${v.replaced ? ' <span class="badge soft">Alternative</span>' : ''}</div>` : ''}
    <ul class="items food-check-list">${itemList(list, checks)}</ul>
    <div class="nutri"><span><b>${done ? '' : '≈ '}${fmtKcal(shown.kcal)}</b> kcal</span><span><b>${done ? '' : '≈ '}${fmtG(shown.protein)}</b> g protein</span>${shown.cost ? `<span>${fmtMoney(shown.cost)}</span>` : '<span class="muted">no extra cost</span>'}${!done && v.planned.priceMissing ? '<span class="muted">price not set*</span>' : ''}</div>
    ${(done || partial) && v.planned.kcal && Math.abs(v.planned.kcal - v.consumed.kcal) > 1 ? `<div class="muted small">Planned ${fmtKcal(v.planned.kcal)} kcal · ${fmtG(v.planned.protein)} g</div>` : ''}
    ${slot.note ? `<div class="note">${esc(slot.note)}</div>` : ''}
    <div class="actions">
      ${done ? `<button class="btn" data-act="undo" data-slot="${slot.id}">${icon('undo')} Clear meal</button><button class="btn" data-act="editSlot" data-slot="${slot.id}">${icon('edit')} Edit eaten</button>`
        : partial ? `<button class="btn primary grow" data-act="done" data-slot="${slot.id}">${icon('check')} Mark remaining done</button><button class="btn" data-act="undo" data-slot="${slot.id}">Clear ticks</button>`
          : skipped ? `<button class="btn" data-act="undo" data-slot="${slot.id}">${icon('undo')} Undo skip</button>`
          : `<button class="btn primary grow" data-act="done" data-slot="${slot.id}">${icon('check')} Mark as Done</button><button class="btn" data-act="skip" data-slot="${slot.id}">${icon('skip')} Skip</button>`}
    </div>
    ${tips}
    <div class="sub-actions">
      <button class="link" data-act="toggleAlts" data-slot="${slot.id}" aria-expanded="${isOpenAlt}">Alternative Meals ${icon('chev', isOpenAlt ? 'flip' : '')}</button>
      ${!done && !skipped ? `<button class="link" data-act="editSlot" data-slot="${slot.id}">${icon('edit')} Edit quantities</button>` : ''}
    </div>
    ${alts}
  </article>`;
}

function activityRow(slot) {
  const ic = /gym|workout/i.test(slot.label) ? 'gym' : 'clock';
  return `<div class="activity"><span class="a-ic">${icon(ic)}</span><div><b>${esc(slot.label)}</b> <span class="muted">· ${esc(slot.time)}</span>
    ${slot.note ? `<div class="note">${esc(slot.note)}</div>` : ''}</div></div>`;
}

async function build() {
  const date = viewDate, today = todayStr();
  const rec = await getDay(date);
  const dayName = dayNameOf(date);
  const slots = slotsFor(dayName);
  const rows = slots.map((s) => slotView(rec, s));
  const known = new Set(slots.map((s) => s.id));
  const orphans = Object.entries(rec.slots).filter(([id, st]) => !known.has(id) && st.status === 'done');
  const tot = recordTotals(rec);
  const live = date >= today;
  const tK = live ? state.profile.calorieTarget : rec.targetKcal, tP = live ? state.profile.proteinTarget : rec.targetProtein;

  const pending = rows.filter((r) => r.slot.type === 'meal' && r.status === 'pending' && !r.slot.optional);
  const plan = dayPlan({ targetKcal: tK, targetProtein: tP, consumed: tot, pendingRows: pending });
  const sugg = new Map();
  let extraSug = [];
  if (date === today) {
    if (pending.length) {
      const shareK = plan.gapK / pending.length, shareP = plan.gapP / pending.length;
      for (const r of pending) {
        const foods = foodSuggestions({ gapK: shareK, gapP: shareP, limit: 3, preferFoods: r.items.map((i) => i.foodId) });
        const alt = proteinAlternative(r, shareK, shareP);
        if (foods.length || alt) sugg.set(r.slot.id, { foods, alt });
      }
    } else if (plan.remK > 60 || plan.remP > 3) {
      extraSug = foodSuggestions({ gapK: plan.remK, gapP: plan.remP, limit: 3 });
    }
  }
  return { date, today, rec, dayName, rows, orphans, tot, tK, tP, plan, sugg, extraSug, pending };
}

function restCard(c) {
  if (c.date !== c.today) return '';
  const { plan } = c;
  let msg, cls = '';
  if (!plan.n) {
    msg = plan.remK > 60 || plan.remP > 3 ? `All scheduled meals are handled, but you still have <b>${fmtKcal(Math.max(plan.remK, 0))} kcal</b> and <b>${fmtG(Math.max(plan.remP, 0))} g</b> protein left. An optional extra is below.` : 'Targets reached for today.';
  } else if (plan.gapK >= 60 || plan.gapP >= 3) {
    msg = `Even if you eat every remaining meal as planned you would be about <b>${fmtKcal(Math.max(plan.gapK, 0))} kcal</b> and <b>${fmtG(Math.max(plan.gapP, 0))} g</b> protein short. Optional tips appear on the meals below.`;
  } else if (plan.gapK < -150) {
    msg = `Remaining meals plan about <b>${fmtKcal(-plan.gapK)} kcal</b> more than you need. Totally optional: smaller portions.`; cls = 'warn';
  } else msg = 'Remaining planned meals cover your targets.';
  return `<section class="card rest ${cls}">
    <div class="rest-grid"><div><small>Still to eat today</small><b>${fmtKcal(Math.max(plan.remK, 0))} kcal · ${fmtG(Math.max(plan.remP, 0))} g</b></div>
    <div><small>Remaining planned meals</small><b>${fmtKcal(plan.plannedK)} kcal · ${fmtG(plan.plannedP)} g</b></div></div>
    <p>${msg}</p>
    ${c.extraSug.map((s) => `<div class="tip"><span>Add <b>${esc(fmtItem({ foodId: s.food.id, qty: s.qty, unit: s.unit }))}</b> <small>+${fmtKcal(s.n.kcal)} kcal · +${fmtG(s.n.protein)} g${s.n.cost ? ` · ${fmtMoney(s.n.cost)}` : ' · at home'}</small></span>
      <button class="btn small" data-act="sugExtra" data-food="${s.food.id}" data-qty="${s.qty}" data-unit="${s.unit}">${icon('plus')} Add</button></div>`).join('')}
  </section>`;
}

export const dashboard = {
  title: 'Today',
  async render() {
    const c = await build();
    const isToday = c.date === c.today;
    const name = state.profile.name ? `, ${esc(state.profile.name.split(' ')[0])}` : '';
    const dateRel = c.date === c.today ? 'Today' : c.date === addDays(c.today, -1) ? 'Yesterday' : c.date === addDays(c.today, 1) ? 'Tomorrow' : '';
    const welcome = !state.settings.welcomeDismissed ? `<section class="card welcome"><b>Welcome${name}.</b> Your weekly routine from the workbook is loaded. Targets are set to ${fmtKcal(state.profile.calorieTarget)} kcal and ${fmtG(state.profile.proteinTarget)} g protein — change them in Settings.
      <div class="row gap mt"><a class="btn small" href="#/settings">Open Settings</a><button class="btn small ghost" data-act="dismissWelcome">Dismiss</button></div></section>` : '';
    return `
    <div class="date-bar">
      <button class="icon-btn" data-act="prevDay" aria-label="Previous day">${icon('left')}</button>
      <div class="date-mid"><h1>${esc(dateRel || c.dayName)}</h1><div class="muted">${esc(fmtLong(c.date))}</div></div>
      <button class="icon-btn" data-act="nextDay" aria-label="Next day">${icon('right')}</button>
    </div>
    ${!isToday ? `<div class="pill-note">${c.date < c.today ? 'Viewing a past day — edits are saved to that date.' : 'Planning ahead.'} <button class="link" data-act="goToday">Back to today</button></div>` : ''}
    ${welcome}
    <section class="card progress">
      ${bar('Calories', c.tot.kcal, c.tK, 'kcal', fmtKcal)}
      ${bar('Protein', c.tot.protein, c.tP, 'g', fmtG)}
      <div class="prog-foot"><span>${c.tot.done} meal${c.tot.done === 1 ? '' : 's'} done${c.tot.skipped ? ` · ${c.tot.skipped} skipped` : ''}</span>${c.tot.extraCount ? `<span>+ extras ${fmtKcal(c.tot.extraKcal)} kcal</span>` : ''}</div>
    </section>
    ${restCard(c)}
    <div class="timeline">
      ${c.rows.length ? c.rows.map((v) => (v.slot.type === 'meal' ? mealCard(v, c) : activityRow(v.slot))).join('') : '<div class="card empty">No routine for this day. Add one in Weekly Routine.</div>'}
      ${c.orphans.map(([id, st]) => `<div class="card"><b>${esc(st.label || 'Meal')}</b> <span class="muted">(removed from routine, still logged)</span> — ${fmtKcal(st.consumed.reduce((a, e) => a + e.kcal, 0))} kcal
        <div class="actions"><button class="btn small" data-act="undoOrphan" data-id="${esc(id)}">${icon('undo')} Undo</button></div></div>`).join('')}
    </div>
    <section class="card extras">
      <div class="row between"><h3>Extra food</h3><button class="btn small" data-act="addExtra">${icon('plus')} Add food</button></div>
      <p class="muted small">Anything eaten outside the routine. Counts immediately.</p>
      ${c.rec.extras.length ? c.rec.extras.map((e) => `<div class="extra"><div><b>${esc(fmtItem(e, e.name))}</b><div class="muted small">${fmtKcal(e.kcal)} kcal · ${fmtG(e.protein)} g${e.cost ? ` · ${fmtMoney(e.cost)}` : ''}</div></div>
        <div class="row"><button class="icon-btn" data-act="editExtra" data-id="${e.id}" aria-label="Edit">${icon('edit')}</button><button class="icon-btn" data-act="rmExtra" data-id="${e.id}" aria-label="Remove">${icon('trash')}</button></div></div>`).join('') : '<div class="muted small">Nothing added yet.</div>'}
    </section>
    <p class="foot-note">All nutrition and cost values are estimates. * = a food in this meal has no price set.</p>`;
  },

  actions: {
    prevDay() { viewDate = addDays(viewDate, -1); notify(); },
    nextDay() { viewDate = addDays(viewDate, 1); notify(); },
    goToday() { viewDate = todayStr(); notify(); },
    async dismissWelcome() { const { setSetting } = await import('../store.js'); await setSetting('welcomeDismissed', true); notify(); },
    done(el) { el.disabled = true; markDone(viewDate, slotById(el.dataset.slot)); },
    toggleItem(el) { const card = el.closest('[data-slot-card]'); toggleItemDone(viewDate, slotById(card?.dataset.slotCard), Number(el.dataset.slotIndex)); },
    undo(el) { el.disabled = true; undoDone(viewDate, slotById(el.dataset.slot)); },
    skip(el) { el.disabled = true; skipMeal(viewDate, slotById(el.dataset.slot)); },
    async undoOrphan(el) { const { db } = await import('../db.js'); const rec = await getDay(viewDate); const st = rec.slots[el.dataset.id]; if (st) { st.status = 'pending'; st.consumed = null; await db.put('days', rec); notify(); } },
    toggleAlts(el) { const id = el.dataset.slot; open.alts.has(id) ? open.alts.delete(id) : open.alts.add(id); notify(); },
    toggleTips(el) { const id = el.dataset.slot; open.tips.has(id) ? open.tips.delete(id) : open.tips.add(id); notify(); },
    async useAlt(el) {
      const slot = slotById(el.dataset.slot), alt = getMeal(el.dataset.alt);
      await useAlternative(viewDate, slot, alt); toast(`Switched to ${alt.name}`);
    },
    resetPlan(el) { resetPlanned(viewDate, slotById(el.dataset.slot)); },
    async sugAdd(el) {
      const slot = slotById(el.dataset.slot);
      await addFoodToSlot(viewDate, slot, el.dataset.food, Number(el.dataset.qty), el.dataset.unit);
      toast('Added to this meal');
    },
    async sugExtra(el) { await addExtra(viewDate, el.dataset.food, Number(el.dataset.qty), el.dataset.unit); toast('Added as extra food'); },
    async editSlot(el) {
      const slot = slotById(el.dataset.slot);
      const rec = await getDay(viewDate); const v = slotView(rec, slot);
      const done = v.status === 'done';
      const init = done ? v.st.consumed.map((e) => ({ foodId: e.foodId, qty: e.qty, unit: e.unit, _entryId: e.id })) : v.items.map((i) => ({ ...i }));
      openSheet({
        title: `${done ? 'Edit eaten' : 'Edit'}: ${slot.label}`,
        html: `<p class="muted">${done ? 'Change what you actually ate. Today\'s totals update immediately; other days are untouched.' : 'Applies to this day only — your routine and food library are not changed.'}</p><div id="ed"></div>
          <div class="row end gap mt"><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-save>Save</button></div>`,
        onMount(api) {
          const ed = mountItemsEditor(api.body.querySelector('#ed'), init);
          api.body.querySelector('[data-cancel]').onclick = api.close;
          api.body.querySelector('[data-save]').onclick = async () => { await setSlotItems(viewDate, slot, ed.getItems()); api.close(); toast('Saved'); };
        },
      });
    },
    addExtra() { extraModal(); },
    async editExtra(el) {
      const rec = await getDay(viewDate); const e = rec.extras.find((x) => x.id === el.dataset.id); if (!e) return;
      openSheet({
        title: `Edit ${e.name}`, size: 'small',
        html: `<div class="row gap"><label class="field grow"><span>Quantity</span><input id="q" type="number" step="any" min="0" value="${e.qty}"></label>
          <label class="field"><span>Unit</span><select id="u">${compatibleUnits(e.unit).map((u) => `<option ${u === e.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></label></div>
          <div class="row end gap mt"><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-save>Save</button></div>`,
        onMount(api) {
          api.body.querySelector('[data-cancel]').onclick = api.close;
          api.body.querySelector('[data-save]').onclick = async () => { await editExtra(viewDate, e.id, Number(api.body.querySelector('#q').value), api.body.querySelector('#u').value); api.close(); };
        },
      });
    },
    rmExtra(el) { removeExtra(viewDate, el.dataset.id); },
  },
};

function extraModal() {
  const quick = state.foods.filter((f) => !['Meals', 'Drinks'].includes(f.category)).slice(0, 0);
  openSheet({
    title: 'Add extra food',
    html: `<label class="field"><span>Food</span><select id="xf">${state.foods.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select></label>
      <div class="row gap"><label class="field grow"><span>Quantity</span><input id="xq" type="number" inputmode="decimal" step="any" min="0"></label>
      <label class="field"><span>Unit</span><select id="xu"></select></label></div>
      <div class="preview" id="xp"></div>
      <p class="muted small">Need a food that isn't listed? Add it in the <a href="#/foods">Food Library</a> first.</p>
      <div class="row end gap mt"><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-save>Add</button></div>`,
    onMount(api) {
      const b = api.body, fsel = b.querySelector('#xf'), q = b.querySelector('#xq'), u = b.querySelector('#xu'), p = b.querySelector('#xp');
      const setFood = () => { const f = getFood(fsel.value); q.value = f.refQty; u.innerHTML = compatibleUnits(f.unit).map((x) => `<option ${x === f.unit ? 'selected' : ''}>${x}</option>`).join(''); upd(); };
      const upd = () => { const f = getFood(fsel.value); const n = itemNutrition(f, Number(q.value), u.value); p.innerHTML = `<b>${fmtKcal(n.kcal)}</b> kcal · <b>${fmtG(n.protein)}</b> g protein${n.cost ? ` · ${fmtMoney(n.cost)}` : ''}`; };
      fsel.onchange = setFood; q.oninput = upd; u.onchange = upd; setFood();
      b.querySelector('[data-cancel]').onclick = api.close;
      b.querySelector('[data-save]').onclick = async () => {
        if (!(Number(q.value) > 0)) { toast('Enter a quantity', 'warn'); return; }
        await addExtra(viewDate, fsel.value, Number(q.value), u.value); api.close(); toast('Extra food added');
      };
    },
  });
}
