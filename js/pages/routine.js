import { state, slotsFor, saveSlot, deleteSlot, getMeal, slotItems, slotTotals, notify, uid, DAYS } from '../store.js';
import { parseStartMin } from '../calc.js';
import { dayNameOf, todayStr } from '../dates.js';
import { esc, fmtKcal, fmtG, fmtMoney, fmtItem, icon, openSheet, confirmDialog, toast, mountItemsEditor } from '../ui.js';
import { openMealEditor, openAltPicker, MEAL_CATS } from './meals.js';

let day = dayNameOf(todayStr());
const byId = (id) => state.schedule.find((s) => s.id === id);

function mealOptions(sel) {
  const groups = {};
  state.meals.forEach((m) => (groups[m.category] ||= []).push(m));
  return Object.keys(groups).sort().map((c) => `<optgroup label="${esc(c)}">${groups[c].map((m) => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>`).join('');
}

function slotForm(slot, dayName) {
  const isNew = !slot;
  const s = slot || { day: dayName, type: 'meal', label: 'Snack', time: '', mealId: state.meals[0]?.id, optional: false, note: '', items: null };
  openSheet({
    title: isNew ? `Add to ${dayName}` : `Edit ${s.label}`,
    html: `<form id="sf" novalidate>
      ${isNew ? `<div class="chips"><button type="button" class="chip on" data-type="meal">Meal</button><button type="button" class="chip" data-type="activity">Activity / note</button></div>` : ''}
      <label class="field"><span>Label</span><input name="label" required value="${esc(s.label)}" list="labels"><datalist id="labels">${MEAL_CATS.map((c) => `<option>${c}</option>`).join('')}<option>Gym</option><option>Class</option></datalist></label>
      <label class="field"><span>Time</span><input name="time" required placeholder="e.g. 4:30 PM or 8:00–9:30 PM" value="${esc(s.time)}"></label>
      <div id="mealpart" ${s.type === 'activity' ? 'hidden' : ''}>
        <label class="field"><span>Meal</span><select name="mealId">${mealOptions(s.mealId)}</select></label>
        <div class="row between"><label class="check"><input type="checkbox" name="optional" ${s.optional ? 'checked' : ''}><span>Optional (only if hungry — not counted as pending)</span></label></div>
        <button type="button" class="btn small ghost" data-newmeal>${icon('plus')} Create new meal</button>
      </div>
      <label class="field"><span>Note / restriction</span><input name="note" value="${esc(s.note || '')}"></label>
      <div class="error" id="err" role="alert"></div>
      <div class="row end gap mt"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary" type="submit">Save</button></div>
    </form>`,
    onMount(api) {
      const b = api.body, form = b.querySelector('#sf'), err = b.querySelector('#err');
      let type = s.type;
      b.querySelectorAll('[data-type]').forEach((c) => (c.onclick = () => {
        type = c.dataset.type; b.querySelectorAll('[data-type]').forEach((x) => x.classList.toggle('on', x === c)); b.querySelector('#mealpart').hidden = type === 'activity';
      }));
      b.querySelector('[data-newmeal]')?.addEventListener('click', () => { api.close(); openMealEditor(null, { presetDay: dayName }); });
      b.querySelector('[data-cancel]').onclick = api.close;
      form.onsubmit = async (e) => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(form));
        if (!d.label.trim() || !d.time.trim()) return (err.textContent = 'Label and time are required.');
        if (type === 'meal' && !d.mealId) return (err.textContent = 'Choose a meal (or create one).');
        const parsed = parseStartMin(d.time);
        await saveSlot({
          ...s, day: s.day, type, label: d.label.trim(), time: d.time.trim(), note: d.note.trim(),
          mealId: type === 'meal' ? d.mealId : null, items: type === 'meal' && d.mealId === s.mealId ? s.items ?? null : null,
          optional: type === 'meal' && !!d.optional, sort: parsed ?? s.sort ?? 720,
          wb: s.wb || null,
        });
        api.close(); toast('Saved');
      };
    },
  });
}

function qtyForm(slot) {
  const meal = getMeal(slot.mealId);
  openSheet({
    title: `Quantities: ${slot.label} (${slot.day})`,
    html: `<p class="muted">Changes apply to this ${esc(slot.day)} slot only. The shared meal "${esc(meal?.name || '')}" and the food library stay untouched.</p><div id="ed"></div>
      <div class="row between mt"><button class="btn ghost" data-reset ${slot.items ? '' : 'disabled'}>Reset to meal</button><div class="row gap"><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-save>Save</button></div></div>`,
    onMount(api) {
      const ed = mountItemsEditor(api.body.querySelector('#ed'), slotItems(slot).map((i) => ({ ...i })));
      api.body.querySelector('[data-cancel]').onclick = api.close;
      api.body.querySelector('[data-reset]').onclick = async () => { await saveSlot({ ...slot, items: null }); api.close(); toast('Reset to meal'); };
      api.body.querySelector('[data-save]').onclick = async () => {
        const items = ed.getItems().map(({ foodId, qty, unit }) => ({ foodId, qty, unit }));
        if (!items.length) { toast('Add at least one food', 'warn'); return; }
        await saveSlot({ ...slot, items }); api.close(); toast('Quantities saved');
      };
    },
  });
}

function copyForm(slot) {
  openSheet({
    title: `Copy "${slot.label}" to…`, size: 'small',
    html: `<div class="stack tight">${DAYS.filter((d) => d !== slot.day).map((d) => `<label class="check"><input type="checkbox" value="${d}"><span>${d}</span></label>`).join('')}</div>
      <div class="row end gap mt"><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-save>Copy</button></div>`,
    onMount(api) {
      api.body.querySelector('[data-cancel]').onclick = api.close;
      api.body.querySelector('[data-save]').onclick = async () => {
        const days = [...api.body.querySelectorAll('input:checked')].map((i) => i.value);
        if (!days.length) { toast('Pick at least one day', 'warn'); return; }
        for (const d of days) await saveSlot({ ...slot, id: 's_' + uid(), day: d, order: slotsFor(d).length, items: slot.items ? slot.items.map((i) => ({ ...i })) : null });
        api.close(); toast(`Copied to ${days.length} day${days.length > 1 ? 's' : ''}`);
      };
    },
  });
}

function slotCard(s) {
  if (s.type !== 'meal') {
    return `<div class="card rt-act"><div class="row between top"><div><b>${esc(s.label)}</b> <span class="muted">· ${esc(s.time)}</span>${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}</div>
      <div class="row"><button class="icon-btn" data-act="edit" data-id="${s.id}" aria-label="Edit">${icon('edit')}</button><button class="icon-btn" data-act="copy" data-id="${s.id}" aria-label="Copy to another day">${icon('copy')}</button><button class="icon-btn" data-act="rm" data-id="${s.id}" aria-label="Remove">${icon('trash')}</button></div></div></div>`;
  }
  const meal = getMeal(s.mealId), t = slotTotals(s), items = slotItems(s);
  const wb = s.wb && (s.wb.kcal != null) ? `Workbook estimate: ${s.wb.kcal} kcal · ${s.wb.protein} g · Rs. ${s.wb.cost}` : '';
  return `<article class="card rt-meal">
    <div class="row between top"><div><h3>${esc(s.label)}${s.optional ? ' <span class="opt">Optional</span>' : ''}</h3><div class="time">${icon('clock')} ${esc(s.time)}</div></div>
      <div class="row"><button class="icon-btn" data-act="copy" data-id="${s.id}" aria-label="Copy to another day">${icon('copy')}</button><button class="icon-btn" data-act="rm" data-id="${s.id}" aria-label="Remove">${icon('trash')}</button></div></div>
    <div class="meal-name">${esc(meal?.name || 'Missing meal')}${s.items ? ' <span class="badge soft">Custom quantities</span>' : ''}</div>
    <div class="small">${esc(items.map((i) => fmtItem(i)).join(' + '))}</div>
    <div class="nutri"><span><b>≈ ${fmtKcal(t.kcal)}</b> kcal</span><span><b>≈ ${fmtG(t.protein)}</b> g</span><span>${fmtMoney(t.cost)}${t.priceMissing ? '*' : ''}</span></div>
    ${wb ? `<div class="muted small">${esc(wb)}</div>` : ''}
    ${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}
    <div class="actions wrap"><button class="btn small" data-act="edit" data-id="${s.id}">${icon('swap')} Time / meal</button><button class="btn small" data-act="qty" data-id="${s.id}">${icon('edit')} Quantities</button><button class="btn small" data-act="alts" data-id="${s.id}">Alternatives (${meal?.alternatives?.length || 0})</button></div>
  </article>`;
}

export const routine = {
  title: 'Weekly Routine',
  async render() {
    const slots = slotsFor(day);
    const meals = slots.filter((s) => s.type === 'meal' && !s.optional);
    let k = 0, p = 0, c = 0, miss = false;
    meals.forEach((s) => { const t = slotTotals(s); k += t.kcal; p += t.protein; c += t.cost; miss ||= t.priceMissing; });
    const opt = slots.filter((s) => s.type === 'meal' && s.optional).reduce((a, s) => a + slotTotals(s).cost, 0);
    return `<div class="page-head"><h1>Weekly Routine</h1></div>
      <div class="daytabs" role="tablist">${DAYS.map((d) => `<button role="tab" aria-selected="${d === day}" class="${d === day ? 'on' : ''} ${d === dayNameOf(todayStr()) ? 'is-today' : ''}" data-act="day" data-d="${d}">${d.slice(0, 3)}</button>`).join('')}</div>
      <section class="card day-sum"><h3>${day}</h3>
        <div class="nutri"><span><b>${fmtKcal(k)}</b> kcal</span><span><b>${fmtG(p)}</b> g protein</span><span>${fmtMoney(c)} est. cost${miss ? '*' : ''}</span></div>
        <div class="muted small">Planned meals (optional ones excluded${opt ? `: +${fmtMoney(opt)} if eaten` : ''}). Estimates only.</div></section>
      <div class="stack">${slots.map(slotCard).join('') || '<div class="card empty">Nothing scheduled.</div>'}</div>
      <button class="btn primary block" data-act="add">${icon('plus')} Add to ${day}</button>`;
  },
  actions: {
    day(el) { day = el.dataset.d; notify(); },
    add() { slotForm(null, day); },
    edit(el) { const s = byId(el.dataset.id); slotForm(s, s.day); },
    qty(el) { qtyForm(byId(el.dataset.id)); },
    alts(el) { const s = byId(el.dataset.id); if (s.mealId) openAltPicker(s.mealId); },
    copy(el) { copyForm(byId(el.dataset.id)); },
    async rm(el) {
      const s = byId(el.dataset.id);
      if (await confirmDialog({ title: 'Remove from routine?', message: `Remove "${s.label}" (${s.time}) from ${s.day}? Past daily records are not affected.`, confirmText: 'Remove', danger: true })) { await deleteSlot(s.id); toast('Removed'); }
    },
  },
};
