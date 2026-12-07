// In-memory cache of the "reference" data (profile, foods, meals, schedule) backed by IndexedDB.
// Daily records and purchases are read on demand (see daylog.js / budget page).
import { db, openDB, exportAll, importAll, wipeAll } from './db.js';
import { buildSeed, DAYS } from './seed.js';
import { itemsTotals } from './calc.js';

export { DAYS };
export const state = { profile: null, foods: [], meals: [], schedule: [], settings: {} };
let foodMap = new Map(), mealMap = new Map();

const listeners = new Set();
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const notify = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
export const getFood = (id) => foodMap.get(id);
export const getMeal = (id) => mealMap.get(id);

function index() {
  foodMap = new Map(state.foods.map((f) => [f.id, f]));
  mealMap = new Map(state.meals.map((m) => [m.id, m]));
}

async function loadAll() {
  const [profile, foods, meals, schedule, settings] = await Promise.all([
    db.get('profile', 'me'), db.getAll('foods'), db.getAll('meals'), db.getAll('schedule'), db.getAll('settings'),
  ]);
  state.profile = profile;
  state.foods = foods.sort((a, b) => a.name.localeCompare(b.name));
  state.meals = meals.sort((a, b) => a.name.localeCompare(b.name));
  state.schedule = schedule;
  state.settings = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  index();
}

export async function init() {
  await openDB();
  const seeded = await db.get('settings', 'seeded');
  if (!seeded) {
    const s = buildSeed();
    await db.replace({ profile: [s.profile], foods: s.foods, meals: s.meals, schedule: s.schedule, settings: [{ key: 'seeded', value: true }] });
  }
  await loadAll();
  if (!state.profile) { const s = buildSeed(); state.profile = s.profile; await db.put('profile', s.profile); }
  try { navigator.storage?.persist?.(); } catch { /* ignore */ }
}

export async function reload() { await loadAll(); notify(); }

// ---- settings ----
export async function setSetting(key, value) { state.settings[key] = value; await db.put('settings', { key, value }); }

// ---- profile ----
export async function saveProfile(p) {
  state.profile = { ...state.profile, ...p, id: 'me' };
  await db.put('profile', state.profile); notify();
}

// ---- foods ----
export async function saveFood(f) {
  f.updatedAt = Date.now();
  if (!f.id) f.id = 'f_' + uid();
  const i = state.foods.findIndex((x) => x.id === f.id);
  if (i >= 0) state.foods[i] = f; else state.foods.push(f);
  state.foods.sort((a, b) => a.name.localeCompare(b.name));
  index(); await db.put('foods', f); notify(); return f;
}
export function foodUsage(id) {
  const inMeals = state.meals.filter((m) => m.items.some((i) => i.foodId === id)).length;
  const inSlots = state.schedule.filter((s) => s.items && s.items.some((i) => i.foodId === id)).length;
  return inMeals + inSlots;
}
export async function deleteFood(id) {
  state.foods = state.foods.filter((f) => f.id !== id); index(); await db.del('foods', id); notify();
}

// ---- meals ----
export async function saveMeal(m) {
  m.updatedAt = Date.now();
  if (!m.id) m.id = 'm_' + uid();
  const i = state.meals.findIndex((x) => x.id === m.id);
  if (i >= 0) state.meals[i] = m; else state.meals.push(m);
  state.meals.sort((a, b) => a.name.localeCompare(b.name));
  index(); await db.put('meals', m); notify(); return m;
}
export const mealUsage = (id) => state.schedule.filter((s) => s.mealId === id);
export async function deleteMeal(id) {
  state.meals = state.meals.filter((m) => m.id !== id);
  const slots = state.schedule.filter((s) => s.mealId === id);
  state.schedule = state.schedule.filter((s) => s.mealId !== id);
  const touched = [];
  for (const m of state.meals) if (m.alternatives?.includes(id)) { m.alternatives = m.alternatives.filter((a) => a !== id); touched.push(m); }
  index();
  await db.del('meals', id);
  for (const s of slots) await db.del('schedule', s.id);
  if (touched.length) await db.putMany('meals', touched);
  notify();
}

// ---- schedule ----
export const slotsFor = (day) => state.schedule.filter((s) => s.day === day).sort((a, b) => a.sort - b.sort || a.order - b.order);
export async function saveSlot(s) {
  if (!s.id) s.id = 's_' + uid();
  if (s.order == null) s.order = state.schedule.filter((x) => x.day === s.day).length;
  const i = state.schedule.findIndex((x) => x.id === s.id);
  if (i >= 0) state.schedule[i] = s; else state.schedule.push(s);
  await db.put('schedule', s); notify(); return s;
}
export async function deleteSlot(id) {
  state.schedule = state.schedule.filter((s) => s.id !== id); await db.del('schedule', id); notify();
}

// Planned items for a slot: its own override, else the meal template.
export function slotItems(slot) { return slot.items || getMeal(slot.mealId)?.items || []; }
export function slotTotals(slot) { return itemsTotals(slotItems(slot), getFood); }
export const mealTotals = (m) => itemsTotals(m.items, getFood);

// ---- reset / backup ----
export async function resetRoutineToWorkbook() {
  const s = buildSeed();
  await db.replace({ foods: s.foods, meals: s.meals, schedule: s.schedule });
  await loadAll(); notify();
}
export async function restoreBackup(obj) { await importAll(obj); await db.put('settings', { key: 'seeded', value: true }); await loadAll(); notify(); }
export async function deleteEverything() {
  await wipeAll();
  const s = buildSeed();
  await db.replace({ profile: [s.profile], foods: s.foods, meals: s.meals, schedule: s.schedule, settings: [{ key: 'seeded', value: true }] });
  await loadAll(); notify();
}
export { exportAll };
