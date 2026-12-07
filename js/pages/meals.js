import { state, getMeal, saveMeal, deleteMeal, mealUsage, saveSlot, deleteSlot, mealTotals, notify, uid, DAYS } from '../store.js';
import { availabilityLabel, parseStartMin } from '../calc.js';
import { esc, fmtKcal, fmtG, fmtMoney, fmtItem, icon, openSheet, confirmDialog, toast, mountItemsEditor } from '../ui.js';

let q = '', cat = 'all';
export const MEAL_CATS = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Pre-workout', 'Post-workout', 'Other'];

// ---- Meal editor (create / edit). Also lets you assign the meal to weekdays. ----
export function openMealEditor(mealId, { onSaved, presetDay } = {}) {
  const m = mealId ? getMeal(mealId) : null;
  const isNew = !m;
  const meal = m ? { ...m, items: m.items.map((i) => ({ ...i })) } : { name: '', category: 'Snack', items: [], alternatives: [], time: '', source: 'user' };
  const used = m ? mealUsage(m.id) : [];
  const dayRows = DAYS.map((d) => {
    const slots = used.filter((s) => s.day === d);
    return { d, on: !!slots.length || presetDay === d, time: slots[0]?.time || meal.time || '' };
  });
  const others = state.meals.filter((x) => x.id !== meal.id);
  openSheet({
    title: isNew ? 'New meal' : 'Edit meal', size: 'tall',
    html: `<form id="mf" novalidate>
      <label class="field"><span>Meal name</span><input name="name" required value="${esc(meal.name)}"></label>
      <div class="row gap"><label class="field grow"><span>Category</span><input name="category" list="mcats" value="${esc(meal.category)}"><datalist id="mcats">${MEAL_CATS.map((c) => `<option>${c}</option>`).join('')}</datalist></label>
      <label class="field grow"><span>Default time (optional)</span><input name="time" placeholder="e.g. 4:30 PM" value="${esc(meal.time || '')}"></label></div>
      <h4>Food items</h4><div id="ie"></div>
      <h4>Alternative meals</h4><p class="muted small">Pick meals you consider roughly equivalent. Similar meals are also ranked automatically.</p>
      <div class="altbox">${others.map((o) => { const t = mealTotals(o); return `<label class="check"><input type="checkbox" name="alt" value="${o.id}" ${meal.alternatives?.includes(o.id) ? 'checked' : ''}><span>${esc(o.name)} <small class="muted">${fmtKcal(t.kcal)} kcal · ${fmtG(t.protein)} g</small></span></label>`; }).join('') || '<span class="muted">No other meals yet.</span>'}</div>
      <h4>Assign to days</h4><p class="muted small">Adds or removes this meal in the weekly routine. Edit the routine itself on the Weekly Routine page.</p>
      <div class="days-assign">${dayRows.map((r) => `<div class="da-row"><label class="check"><input type="checkbox" data-day="${r.d}" ${r.on ? 'checked' : ''}><span>${r.d}</span></label><input class="da-time" data-time="${r.d}" placeholder="time" value="${esc(r.time)}" aria-label="${r.d} time"></div>`).join('')}</div>
      <div class="error" id="err" role="alert"></div>
      <div class="row end gap mt"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary" type="submit">Save meal</button></div>
    </form>`,
    onMount(api) {
      const b = api.body, form = b.querySelector('#mf'), err = b.querySelector('#err');
      const ed = mountItemsEditor(b.querySelector('#ie'), meal.items);
      b.querySelector('[data-cancel]').onclick = api.close;
      form.onsubmit = async (e) => {
        e.preventDefault(); err.textContent = '';
        const d = Object.fromEntries(new FormData(form));
        const items = ed.getItems().map(({ foodId, qty, unit }) => ({ foodId, qty, unit }));
        if (!d.name.trim()) return (err.textContent = 'Please name the meal.');
        if (!items.length) return (err.textContent = 'Add at least one food item with a quantity above 0.');
        const saved = await saveMeal({ ...meal, name: d.name.trim(), category: d.category.trim() || 'Other', time: d.time.trim(), items, estimate: true,
          alternatives: [...form.querySelectorAll('input[name=alt]:checked')].map((i) => i.value) });
        for (const day of DAYS) {
          const on = form.querySelector(`[data-day="${day}"]`).checked, time = form.querySelector(`[data-time="${day}"]`).value.trim();
          const existing = mealUsage(saved.id).filter((s) => s.day === day);
          if (!on) { for (const s of existing) await deleteSlot(s.id); continue; }
          if (existing.length) {
            const s = existing[0];
            if (time && time !== s.time) await saveSlot({ ...s, time, sort: parseStartMin(time) ?? s.sort });
          } else {
            await saveSlot({ day, time: time || saved.time || '12:00 PM', label: saved.category, type: 'meal', mealId: saved.id, items: null, optional: false, note: '', wb: null,
              sort: parseStartMin(time || saved.time) ?? 720 });
          }
        }
        api.close(); toast('Meal saved'); onSaved?.(saved);
      };
    },
  });
}

// Alternatives-only picker (used from Weekly Routine)
export function openAltPicker(mealId) {
  const m = getMeal(mealId); if (!m) return;
  const others = state.meals.filter((x) => x.id !== m.id);
  openSheet({
    title: `Alternatives for ${m.name}`, size: 'tall',
    html: `<p class="muted small">These show first under "Alternative Meals". This applies to the meal everywhere it is used.</p>
      <div class="altbox big">${others.map((o) => { const t = mealTotals(o); return `<label class="check"><input type="checkbox" value="${o.id}" ${m.alternatives?.includes(o.id) ? 'checked' : ''}><span>${esc(o.name)} <small class="muted">${fmtKcal(t.kcal)} kcal · ${fmtG(t.protein)} g</small></span></label>`; }).join('')}</div>
      <div class="row between mt"><button class="btn ghost" data-new>${icon('plus')} New meal</button><div class="row gap"><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-save>Save</button></div></div>`,
    onMount(api) {
      api.body.querySelector('[data-cancel]').onclick = api.close;
      api.body.querySelector('[data-new]').onclick = () => { api.close(); openMealEditor(null); };
      api.body.querySelector('[data-save]').onclick = async () => {
        await saveMeal({ ...m, alternatives: [...api.body.querySelectorAll('input[type=checkbox]:checked')].map((i) => i.value) });
        api.close(); toast('Alternatives saved');
      };
    },
  });
}

function list() {
  const s = q.trim().toLowerCase();
  const rows = state.meals.filter((m) => (cat === 'all' || m.category === cat) && (!s || m.name.toLowerCase().includes(s)));
  if (!rows.length) return '<div class="card empty">No meals match.</div>';
  return rows.map((m) => {
    const t = mealTotals(m), av = availabilityLabel(t), use = mealUsage(m.id);
    const days = [...new Set(use.map((u) => u.day.slice(0, 3)))];
    return `<article class="card meal-lib">
      <div class="row between top"><div><h3>${esc(m.name)}</h3><div class="muted small">${esc(m.category)}${m.source === 'suggested' ? ' · suggested alternative' : ''}</div></div><span class="badge av-${av.key}">${esc(av.text)}</span></div>
      <div class="small">${esc(m.items.map((i) => fmtItem(i)).join(' + '))}</div>
      <div class="nutri"><span><b>${fmtKcal(t.kcal)}</b> kcal</span><span><b>${fmtG(t.protein)}</b> g protein</span><span>${fmtMoney(t.cost)}${t.priceMissing ? '*' : ''}</span></div>
      <div class="small muted">${days.length ? `Used on: ${days.join(', ')}` : 'Not in the weekly routine'} · ${m.alternatives?.length || 0} alternative${m.alternatives?.length === 1 ? '' : 's'}</div>
      <div class="actions"><button class="btn small" data-act="edit" data-id="${m.id}">${icon('edit')} Edit</button><button class="btn small" data-act="dup" data-id="${m.id}">${icon('copy')} Duplicate</button><button class="btn small ghost" data-act="del" data-id="${m.id}">${icon('trash')} Delete</button></div>
    </article>`;
  }).join('');
}

export const meals = {
  title: 'Meal Manager',
  async render() {
    const cats = [...new Set(state.meals.map((m) => m.category))].sort();
    return `<div class="page-head"><h1>Meal Manager</h1><button class="btn primary" data-act="new">${icon('plus')} New meal</button></div>
      <p class="muted">Meals are built from foods in your library. Totals update automatically. * = a price is missing.</p>
      <div class="search">${icon('search')}<input id="mq" type="search" placeholder="Search meals" value="${esc(q)}" aria-label="Search meals"></div>
      <div class="chips"><button class="chip ${cat === 'all' ? 'on' : ''}" data-act="cat" data-v="all">All</button>${cats.map((c) => `<button class="chip ${cat === c ? 'on' : ''}" data-act="cat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div id="mlist" class="stack">${list()}</div>`;
  },
  onInput(el) { if (el.id === 'mq') { q = el.value; document.getElementById('mlist').innerHTML = list(); } },
  actions: {
    new() { openMealEditor(null); },
    edit(el) { openMealEditor(el.dataset.id); },
    cat(el) { cat = el.dataset.v; notify(); },
    async dup(el) {
      const m = getMeal(el.dataset.id);
      await saveMeal({ ...m, id: 'm_' + uid(), name: m.name + ' (copy)', items: m.items.map((i) => ({ ...i })), alternatives: [...(m.alternatives || [])], source: 'user' });
      toast('Meal duplicated');
    },
    async del(el) {
      const m = getMeal(el.dataset.id); const use = mealUsage(m.id);
      const msg = use.length ? `"${m.name}" is used ${use.length} time${use.length > 1 ? 's' : ''} in your weekly routine. Deleting it removes those routine entries too. Past records are not affected.` : `Delete "${m.name}"?`;
      if (await confirmDialog({ title: 'Delete meal?', message: msg, confirmText: 'Delete', danger: true })) { await deleteMeal(m.id); toast('Meal deleted'); }
    },
  },
};
