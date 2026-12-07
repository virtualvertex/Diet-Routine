// Daily records. Completed food is stored as a *snapshot* (kcal/protein/cost at that moment),
// so later edits to the food library or routine never change history.
import { db } from './db.js';
import { state, getFood, getMeal, slotsFor, slotItems, uid, notify } from './store.js';
import { itemNutrition, convert, entriesTotals, itemsTotals } from './calc.js';
import { dayNameOf, todayStr } from './dates.js';

export function snapshotItem(it) {
  const f = getFood(it.foodId);
  const unit = it.unit || f?.unit;
  const n = itemNutrition(f, it.qty, unit);
  return {
    id: uid(), foodId: it.foodId, name: f ? f.name : 'Unknown food', qty: Number(it.qty) || 0, unit,
    kcal: n.kcal, protein: n.protein, cost: n.cost, availability: f?.availability || 'buyable', category: f?.category || '',
  };
}

export function emptyRecord(date) {
  return {
    date, dayName: dayNameOf(date),
    targetKcal: state.profile.calorieTarget, targetProtein: state.profile.proteinTarget,
    slots: {}, extras: [], scheduled: 0, updatedAt: Date.now(),
  };
}
export async function getDay(date) { return (await db.get('days', date)) || emptyRecord(date); }

async function saveDay(rec) {
  rec.updatedAt = Date.now();
  if (rec.date === todayStr()) {          // live targets only for today; past days stay frozen
    rec.targetKcal = state.profile.calorieTarget; rec.targetProtein = state.profile.proteinTarget;
  }
  const meals = slotsFor(rec.dayName).filter((s) => s.type === 'meal' && !s.optional);
  if (rec.date >= todayStr() || !rec.scheduled) rec.scheduled = meals.length;
  await db.put('days', rec);
}

// All writes are serialised so rapid double-taps can never double-count a meal.
let chain = Promise.resolve();
function mutate(date, fn) {
  const p = chain.then(async () => {
    const rec = await getDay(date);
    const changed = fn(rec);
    if (changed === false) return false;
    await saveDay(rec); notify(); return true;
  });
  chain = p.catch(() => {});
  return p;
}

const stateOf = (rec, slot) => (rec.slots[slot.id] ||= { status: 'pending' });
const stamp = (st, slot) => { st.label = slot.label; st.time = slot.time; };

export const markDone = (date, slot) => mutate(date, (rec) => {
  const st = stateOf(rec, slot);
  if (st.status === 'done') return false;            // never count twice
  const items = st.plannedItems ?? slotItems(slot);
  st.itemChecks = items.map(() => true);
  st.consumed = items.map(snapshotItem);
  st.mealName ??= getMeal(slot.mealId)?.name || slot.label;
  st.status = 'done'; stamp(st, slot);
});
export const undoDone = (date, slot) => mutate(date, (rec) => {
  const st = rec.slots[slot.id]; if (!st || st.status === 'pending') return false;
  st.status = 'pending'; st.consumed = null; st.itemChecks = null;
});
// Toggle one food item independently. Partial meals count only checked items.
export const toggleItemDone = (date, slot, index) => mutate(date, (rec) => {
  const st = stateOf(rec, slot);
  if (st.status === 'skipped') return false;
  const items = st.plannedItems ?? slotItems(slot);
  if (!Number.isInteger(index) || index < 0 || index >= items.length) return false;
  // Older records have no item-level state. A previously completed meal starts fully checked.
  if (!Array.isArray(st.itemChecks)) st.itemChecks = items.map(() => st.status === 'done');
  st.itemChecks[index] = !st.itemChecks[index];
  st.consumed = items.filter((_, i) => st.itemChecks[i]).map(snapshotItem);
  const count = st.itemChecks.filter(Boolean).length;
  st.status = count === 0 ? 'pending' : count === items.length ? 'done' : 'partial';
  st.mealName ??= getMeal(slot.mealId)?.name || slot.label;
  stamp(st, slot);
});

export const skipMeal = (date, slot) => mutate(date, (rec) => {
  const st = stateOf(rec, slot); if (st.status !== 'pending') return false;
  st.status = 'skipped'; st.consumed = null; st.mealName ??= getMeal(slot.mealId)?.name || slot.label; stamp(st, slot);
});

// Replace a meal with an alternative. Pending → planned values change. Done → consumed values are replaced (no double count).
export const useAlternative = (date, slot, alt) => mutate(date, (rec) => {
  const st = stateOf(rec, slot);
  st.mealName = alt.name; st.mealId = alt.id; stamp(st, slot);
  const items = alt.items.map((i) => ({ ...i }));
  st.plannedItems = items;                       // so an undo returns to the chosen alternative
  if (st.status === 'done') { st.itemChecks = items.map(() => true); st.consumed = items.map(snapshotItem); }
  else if (st.status === 'partial') { st.status = 'pending'; st.itemChecks = null; st.consumed = null; }
});
export const resetPlanned = (date, slot) => mutate(date, (rec) => {
  const st = rec.slots[slot.id]; if (!st || st.status === 'done') return false;
  delete st.plannedItems; delete st.mealName; delete st.mealId;
  if (st.status === 'pending') delete rec.slots[slot.id];
});

// Edit quantities / add / remove foods. For completed meals existing entries are scaled from their own snapshot.
export const setSlotItems = (date, slot, items) => mutate(date, (rec) => {
  const st = stateOf(rec, slot);
  if (st.status === 'done') {
    const old = new Map((st.consumed || []).map((e) => [e.id, e]));
    st.consumed = items.map((it) => {
      const e = it._entryId && old.get(it._entryId);
      if (e && e.foodId === it.foodId) {
        const q = convert(Number(it.qty), it.unit || e.unit, e.unit);
        if (q != null && e.qty > 0) { const r = q / e.qty; return { ...e, qty: Number(it.qty), unit: it.unit || e.unit, kcal: e.kcal * r, protein: e.protein * r, cost: (e.cost || 0) * r }; }
      }
      return snapshotItem(it);
    });
  } else {
    st.plannedItems = items.map(({ foodId, qty, unit }) => ({ foodId, qty: Number(qty), unit }));
    st.itemChecks = null;
    stamp(st, slot);
  }
});

// Add a food to a meal (used by suggestions). Increases the quantity if the food is already in the meal.
export const addFoodToSlot = (date, slot, foodId, qty, unit) => mutate(date, (rec) => {
  const st = stateOf(rec, slot);
  if (st.status === 'done') return false;
  const items = (st.plannedItems ?? slotItems(slot)).map((i) => ({ ...i }));
  const ex = items.find((i) => i.foodId === foodId);
  if (ex) { const q = convert(qty, unit, ex.unit || unit); ex.qty = Math.round((Number(ex.qty) + (q ?? qty)) * 100) / 100; }
  else items.push({ foodId, qty, unit });
  st.plannedItems = items; stamp(st, slot);
  st.mealName ??= getMeal(slot.mealId)?.name || slot.label;
});

// Extra food (not in the routine)
export const addExtra = (date, foodId, qty, unit) => mutate(date, (rec) => {
  const e = snapshotItem({ foodId, qty, unit }); e.at = Date.now(); rec.extras.push(e);
});
export const editExtra = (date, id, qty, unit) => mutate(date, (rec) => {
  const e = rec.extras.find((x) => x.id === id); if (!e) return false;
  const q = convert(Number(qty), unit || e.unit, e.unit);
  if (q != null && e.qty > 0) { const r = q / e.qty; e.kcal *= r; e.protein *= r; e.cost = (e.cost || 0) * r; e.qty = Number(qty); e.unit = unit || e.unit; }
});
export const removeExtra = (date, id) => mutate(date, (rec) => {
  const n = rec.extras.length; rec.extras = rec.extras.filter((x) => x.id !== id); return rec.extras.length !== n;
});

// ---- totals ----
export function recordTotals(rec) {
  let kcal = 0, protein = 0, cost = 0, done = 0, skipped = 0;
  for (const st of Object.values(rec.slots)) {
    if (st.status === 'done' || st.status === 'partial') { const t = entriesTotals(st.consumed); kcal += t.kcal; protein += t.protein; cost += t.cost; done++; }
    else if (st.status === 'skipped') skipped++;
  }
  const ex = entriesTotals(rec.extras);
  return { kcal: kcal + ex.kcal, protein: protein + ex.protein, cost: cost + ex.cost, done, skipped, extraKcal: ex.kcal, extraProtein: ex.protein, extraCount: rec.extras.length };
}

// Planned view of one slot on a given day record.
export function slotView(rec, slot) {
  const st = rec.slots[slot.id] || { status: 'pending' };
  const items = st.plannedItems ?? slotItems(slot);
  const planned = itemsTotals(items, getFood);
  const consumed = st.status === 'done' || st.status === 'partial' ? entriesTotals(st.consumed) : null;
  const baseName = getMeal(slot.mealId)?.name || slot.label;
  return { slot, st, status: st.status, items, planned, consumed, name: st.mealName || baseName, replaced: !!st.mealName && st.mealName !== baseName, customised: !!st.plannedItems };
}
