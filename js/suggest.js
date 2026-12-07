// Alternative-meal ranking and "rest of the day" adjustment suggestions. Everything here is optional advice —
// nothing changes targets or meals automatically.
import { state, getFood, mealTotals } from './store.js';
import { itemNutrition, availabilityLabel } from './calc.js';

// Rank alternatives for a meal with planned totals `base` ({kcal, protein, cost}).
// Order of importance: similar calories → similar protein → available at home → lower cost.
export function rankAlternatives(base, { excludeId, explicitIds = [], limit = 6 } = {}) {
  const k0 = Math.max(base.kcal, 1), p0 = Math.max(base.protein, 1);
  const rows = [];
  for (const m of state.meals) {
    if (m.id === excludeId || !m.items.length) continue;
    const t = mealTotals(m);
    const dk = t.kcal - base.kcal, dp = t.protein - base.protein, dc = t.cost - base.cost;
    const explicit = explicitIds.includes(m.id);
    const kErr = Math.abs(dk) / k0, pErr = Math.abs(dp) / p0;
    if (!explicit && kErr > 0.3) continue;                    // too different to call "similar"
    const buyShare = t.cost / (t.cost + 50);                  // 0 when everything is at home
    const score = 3 * kErr + 2 * Math.min(pErr, 1.5) + 0.6 * buyShare + 0.002 * Math.max(t.cost, 0);
    rows.push({ meal: m, t, dk, dp, dc, explicit, score, avail: availabilityLabel(t) });
  }
  rows.sort((a, b) => (b.explicit - a.explicit) || a.score - b.score);
  return rows.slice(0, Math.max(limit, explicitIds.length));
}

// ---- remaining-day maths ----
export function dayPlan({ targetKcal, targetProtein, consumed, pendingRows }) {
  const remK = targetKcal - consumed.kcal, remP = targetProtein - consumed.protein;
  let pk = 0, pp = 0;
  for (const r of pendingRows) { pk += r.planned.kcal; pp += r.planned.protein; }
  return { remK, remP, plannedK: pk, plannedP: pp, gapK: remK - pk, gapP: remP - pp, n: pendingRows.length };
}

const SKIP_CATS = new Set(['Meals', 'Drinks']);
const portionQty = (f) => f.refQty;

// Foods that would help close a gap. Prefers foods at home, then cheaper ones; never suggests huge overshoots.
export function foodSuggestions({ gapK, gapP, limit = 3, preferFoods = [] }) {
  if (gapK < 60 && gapP < 3) return [];
  const wP = gapP >= 3 ? 0.55 : 0.1;
  const out = [];
  for (const f of state.foods) {
    if (SKIP_CATS.has(f.category) || f.kcal <= 0) continue;
    let best = null;
    for (const m of [1, 2, 3]) {
      const qty = portionQty(f) * m;
      const n = itemNutrition(f, qty, f.unit);
      if (gapK > 0 && n.kcal > gapK * 1.35 + 40) continue;
      const coverK = gapK > 0 ? Math.min(n.kcal, gapK) / gapK : 0;
      const coverP = gapP > 0 ? Math.min(n.protein, gapP) / gapP : 0;
      const home = f.availability === 'home' ? 0.25 : f.availability === 'both' ? 0.1 : 0;
      const score = (1 - wP) * coverK + wP * coverP + home - n.cost / 200 - (m - 1) * 0.04 + (preferFoods.includes(f.id) ? 0.08 : 0);
      if (!best || score > best.score) best = { food: f, qty, unit: f.unit, mult: m, n, score, inMeal: preferFoods.includes(f.id) };
    }
    if (best && best.score > 0.05) out.push(best);
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, limit);
}

// A higher-protein alternative that doesn't blow past the calorie gap.
export function proteinAlternative(row, shareK, shareP) {
  if (shareP < 3) return null;
  const alts = rankAlternatives(row.planned, { excludeId: row.st.mealId || row.slot.mealId, explicitIds: state.meals.find((m) => m.id === row.slot.mealId)?.alternatives || [], limit: 12 });
  const good = alts.filter((a) => a.dp >= 3 && a.dk <= Math.max(shareK, 0) + 120 && a.dk >= -150);
  good.sort((a, b) => b.dp - a.dp || a.t.cost - b.t.cost);
  return good[0] || null;
}
