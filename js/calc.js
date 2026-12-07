// Units, nutrition and cost maths. Pure functions — no storage access here.

// Units in the same family convert to each other. Count-type units (piece, cup...) only match themselves.
export const UNITS = {
  g: { fam: 'mass', f: 1 }, kg: { fam: 'mass', f: 1000 },
  ml: { fam: 'vol', f: 1 }, litre: { fam: 'vol', f: 1000 },
  piece: { fam: 'piece', f: 1 }, slice: { fam: 'slice', f: 1 }, serving: { fam: 'serving', f: 1 },
  cup: { fam: 'cup', f: 1 }, bowl: { fam: 'bowl', f: 1 }, tbsp: { fam: 'tbsp', f: 1 }, tsp: { fam: 'tsp', f: 1 },
};
export const UNIT_LIST = Object.keys(UNITS);

export function convert(qty, from, to) {
  if (from === to) return qty;
  const a = UNITS[from], b = UNITS[to];
  if (a && b && a.fam === b.fam) return (qty * a.f) / b.f;
  return null;
}
export function compatibleUnits(unit) {
  const u = UNITS[unit];
  return u ? UNIT_LIST.filter((x) => UNITS[x].fam === u.fam) : [unit];
}

// Nutrition + cost for `qty` (in `unit`, default the food's own unit) of a food.
// kcal = (kcal per reference qty / reference qty) × actual qty   (same for protein)
// cost = (price / price qty) × actual qty — zero for foods "available at home".
export function itemNutrition(food, qty, unit) {
  if (!food) return { kcal: 0, protein: 0, cost: 0, priceMissing: false, missing: true };
  qty = Number(qty) || 0;
  let q = convert(qty, unit || food.unit, food.unit);
  if (q == null) q = qty;
  const kcal = (food.kcal / food.refQty) * q;
  const protein = (food.protein / food.refQty) * q;
  let cost = 0, priceMissing = false;
  if (food.availability !== 'home') {
    if (food.price == null || food.price === '' || !food.priceQty) priceMissing = true;
    else {
      const pq = convert(food.priceQty, food.priceUnit || food.unit, food.unit);
      if (pq == null || pq === 0) priceMissing = true;
      else cost = (food.price / pq) * q;
    }
  }
  return { kcal, protein, cost, priceMissing, missing: false };
}

export function itemsTotals(items, getFood) {
  const t = { kcal: 0, protein: 0, cost: 0, priceMissing: false, needsBuy: false, anyHome: false, count: 0 };
  for (const it of items || []) {
    const f = getFood(it.foodId);
    const n = itemNutrition(f, it.qty, it.unit);
    t.kcal += n.kcal; t.protein += n.protein; t.cost += n.cost; t.count++;
    if (n.priceMissing) t.priceMissing = true;
    if (f) { if (f.availability === 'home') t.anyHome = true; else t.needsBuy = true; }
  }
  return t;
}

export function entriesTotals(entries) {
  const t = { kcal: 0, protein: 0, cost: 0 };
  for (const e of entries || []) { t.kcal += e.kcal; t.protein += e.protein; t.cost += e.cost || 0; }
  return t;
}

export function availabilityLabel(t) {
  if (!t.count) return { key: 'none', text: '—' };
  if (!t.needsBuy) return { key: 'home', text: 'All at home' };
  if (t.anyHome) return { key: 'mixed', text: 'Part home, part buy' };
  return { key: 'buy', text: 'Needs purchase' };
}

// ---- Time helpers ----
// Returns minutes since midnight of the first time in a string like "6:00–6:30 AM"; null if none.
export function parseStartMin(t) {
  if (!t) return null;
  const re = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/gi;
  const list = []; let m;
  while ((m = re.exec(t))) list.push(m);
  if (!list.length) return null;
  const first = list[0];
  let ap = first[3];
  if (!ap) for (const x of list) if (x[3]) { ap = x[3]; break; }
  if (!ap) return null;
  let h = (+first[1]) % 12; if (ap.toUpperCase() === 'PM') h += 12;
  return h * 60 + (+first[2] || 0);
}
