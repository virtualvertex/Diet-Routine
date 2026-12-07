// Initial data, taken from Weekly_Routine_Tracker.xlsx (Weekly Routines + Food Reference sheets).
// All nutrition values and costs are ESTIMATES and are editable in the app.
// Meals/foods marked source:'suggested' are NOT from the workbook — they are optional alternatives.
import { parseStartMin } from './calc.js';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// id, name, category, refQty, unit, kcal, protein, price, priceQty, priceUnit, availability, note
const F = [
  ['f_egg', 'Whole egg', 'Protein', 1, 'piece', 72, 6.3, 30, 1, 'piece', 'buyable', 'Rs. 30/egg derived from the workbook breakfast cost (Rs. 60 for 2 eggs).'],
  ['f_milk', 'Whole milk', 'Dairy', 250, 'ml', 150, 8, 300, 1, 'litre', 'buyable', 'Workbook: milk at Rs. 300/L.'],
  ['f_yogurt', 'Plain yogurt', 'Dairy', 100, 'g', 65, 3.5, 25, 100, 'g', 'buyable', 'Workbook: yogurt estimated at Rs. 25/100 g.'],
  ['f_chicken', 'Cooked chicken', 'Protein', 100, 'g', 165, 31, null, 100, 'g', 'home', 'Price not given in workbook.'],
  ['f_daal', 'Cooked daal', 'Meals', 1, 'cup', 200, 14, null, 1, 'cup', 'home', ''],
  ['f_chickpea', 'Boiled chickpeas (channa)', 'Legumes', 100, 'g', 164, 9, 12, 100, 'g', 'buyable', 'Cost based on 40 g dry channa ≈ 100 g cooked (about Rs. 12). Workbook values range Rs. 12–30; edit if needed.'],
  ['f_chickpea_dry', 'Dry chickpeas (for cost planning)', 'Legumes', 40, 'g', 146, 8, 12, 40, 'g', 'both', '40 g dry yields roughly 100 g cooked.'],
  ['f_roasted', 'Roasted channa', 'Legumes', 30, 'g', 120, 6, 16, 30, 'g', 'buyable', 'Price estimated from workbook meal costs; actual local price may vary.'],
  ['f_peanut', 'Peanuts', 'Nuts', 30, 'g', 170, 7, null, 30, 'g', 'both', 'Peanut cost not confirmed in workbook — set a price to include it in cost estimates.'],
  ['f_roti', 'Medium roti', 'Staples', 1, 'piece', 120, 4, null, 1, 'piece', 'home', 'Household roti.'],
  ['f_bread', 'Bread', 'Staples', 1, 'slice', 75, 3, null, 1, 'slice', 'home', ''],
  ['f_banana', 'Medium banana', 'Fruit', 1, 'piece', 105, 1.3, 100, 12, 'piece', 'buyable', 'Rs. 100 per dozen (≈ Rs. 8.33 each).'],
  ['f_date', 'Medium date', 'Fruit', 1, 'piece', 23, 0.2, null, 1, 'piece', 'home', 'Workbook: dates already available.'],
  ['f_rice', 'Cooked rice', 'Staples', 1, 'cup', 205, 4, null, 1, 'cup', 'home', ''],
  ['f_oats', 'Oats', 'Staples', 30, 'g', 115, 4, null, 30, 'g', 'buyable', 'Price not given in workbook.'],
  ['f_peas', 'Boiled peas', 'Legumes', 100, 'g', 84, 5, null, 100, 'g', 'both', 'Price not given in workbook.'],
  ['f_paratha', 'Paratha', 'Staples', 1, 'piece', 250, 5, null, 1, 'piece', 'home', 'Household paratha; size and oil change calories.'],
  ['f_pulao', 'Chicken pulao', 'Meals', 370, 'g', 550, 20, 200, 370, 'g', 'buyable', 'University pulao, Rs. 200. Workbook plans range 550–700 kcal / 20–30 g.'],
  ['f_chaat', 'Fruit chaat', 'Fruit', 1, 'serving', 150, 3, 200, 1.5, 'serving', 'buyable', 'Reference 150 kcal/serving; the Tuesday optional snack (225 kcal, Rs. 200) is 1.5 servings.'],
  ['f_tea', 'Tea (with milk & sugar)', 'Drinks', 1, 'cup', 131, 2.4, null, 1, 'cup', 'home', 'Derived: workbook breakfast total 775 kcal / 25 g minus parathas and eggs.'],
  ['f_curry_lunch', 'Household curry (lunch bowl)', 'Meals', 1, 'bowl', 250, 11, null, 1, 'bowl', 'home', 'Derived from workbook lunch totals. Varies with daal/chicken/vegetable curry — edit freely.'],
  ['f_curry_dinner', 'Household curry (dinner bowl)', 'Meals', 1, 'bowl', 150, 5, null, 1, 'bowl', 'home', 'Derived from workbook dinner totals. Varies by curry — edit freely.'],
];

// key, name, category, items [foodKey, qty]
const MEALS = [
  ['bf_paratha', 'Paratha, eggs & tea', 'Breakfast', [['paratha', 2], ['egg', 2], ['tea', 1]]],
  ['bf_egg_bread', 'Eggs, banana & bread', 'Breakfast', [['egg', 2], ['banana', 1], ['bread', 2]]],
  ['snack_bcd', 'Banana, dates & boiled channa', 'Snack', [['banana', 1], ['date', 2], ['chickpea', 100]]],
  ['lunch_100y', 'Rotis, curry & yogurt (100 g)', 'Lunch', [['roti', 2], ['curry_lunch', 1], ['yogurt', 100]]],
  ['lunch_150y', 'Rotis, curry & yogurt (150 g)', 'Lunch', [['roti', 2], ['curry_lunch', 1], ['yogurt', 150]]],
  ['snack_by', 'Banana & yogurt', 'Snack', [['banana', 1], ['yogurt', 100]]],
  ['pre_banana', 'Banana', 'Pre-workout', [['banana', 1]]],
  ['dinner_milk1', 'Roti, curry & milk', 'Dinner', [['roti', 1], ['curry_dinner', 1], ['milk', 250]]],
  ['dinner_milk2', 'Rotis (2), curry & milk', 'Dinner', [['roti', 2], ['curry_dinner', 1], ['milk', 250]]],
  ['lunch_pulao', 'Chicken pulao (370 g)', 'Lunch', [['pulao', 370]]],
  ['chaat', 'Fruit chaat', 'Snack', [['chaat', 1.5]]],
  ['eve_yog_bc', 'Yogurt, banana & roasted channa', 'Snack', [['yogurt', 200], ['banana', 1], ['roasted', 30]]],
  ['univ_snack', 'Banana & 2 dates', 'Snack', [['banana', 1], ['date', 2]]],
  ['snack_bc_milk', 'Banana, roasted channa & milk', 'Snack', [['banana', 1], ['roasted', 30], ['milk', 250]]],
  ['dinner_dry', 'Rotis (2) & curry', 'Dinner', [['roti', 2], ['curry_dinner', 1]]],
  ['snack_cbd', 'Boiled channa, banana & dates', 'Snack', [['chickpea', 100], ['banana', 1], ['date', 2]]],
  ['milk', 'Milk (250 ml)', 'Snack', [['milk', 250]]],
  ['eve_yog_peas', 'Yogurt & boiled peas', 'Snack', [['yogurt', 200], ['peas', 100]]],
  ['eve_yog_peanuts', 'Yogurt & peanuts', 'Snack', [['yogurt', 200], ['peanut', 30]]],
  ['dinner_post_gym', 'Roti, milk, banana & dates', 'Dinner', [['roti', 1], ['milk', 250], ['banana', 1], ['date', 2]]],
  ['sat_break', 'Banana, dates & peanuts (short break)', 'Snack', [['banana', 1], ['date', 2], ['peanut', 20]]],
  ['snack_br', 'Banana & roasted channa', 'Snack', [['banana', 1], ['roasted', 30]]],
  ['pre_big', '2 bananas & 4 dates', 'Pre-workout', [['banana', 2], ['date', 4]]],
  ['snack_bp', 'Banana & peanuts', 'Snack', [['banana', 1], ['peanut', 30]]],
];

// Suggested alternatives (not from the workbook) — optional, editable, deletable.
const ALTS = [
  ['a_bf_para_egg_milk', 'Paratha, egg & milk', 'Breakfast', [['paratha', 2], ['egg', 1], ['milk', 250]]],
  ['a_bf_oats', 'Oats, milk, banana & eggs', 'Breakfast', [['oats', 60], ['milk', 250], ['banana', 1], ['egg', 2]]],
  ['a_bf_egg_sandwich', 'Egg sandwich & milk', 'Breakfast', [['egg', 2], ['bread', 4], ['milk', 250]]],
  ['a_lunch_roti_daal', 'Rotis, daal & yogurt', 'Lunch', [['roti', 2], ['daal', 1], ['yogurt', 100]]],
  ['a_lunch_rice_daal', 'Rice, daal & roti', 'Lunch', [['rice', 1], ['daal', 1], ['roti', 1]]],
  ['a_lunch_chicken_rice', 'Chicken, rice & yogurt', 'Lunch', [['chicken', 150], ['rice', 1], ['yogurt', 100]]],
  ['a_snack_pnb', 'Peanuts, banana & dates', 'Snack', [['peanut', 30], ['banana', 1], ['date', 2]]],
  ['a_snack_yog_pn', 'Yogurt, peanuts & banana', 'Snack', [['yogurt', 100], ['peanut', 30], ['banana', 1]]],
  ['a_snack_milk_banana', 'Milk, banana & dates', 'Snack', [['milk', 250], ['banana', 1], ['date', 2]]],
  ['a_snack_oats_milk', 'Oats with milk', 'Snack', [['oats', 30], ['milk', 250]]],
  ['a_pre_dates', '4 dates', 'Pre-workout', [['date', 4]]],
  ['a_dinner_roti_daal_milk', 'Roti, daal & milk', 'Dinner', [['roti', 1], ['daal', 1], ['milk', 250]]],
  ['a_dinner_rice_chicken', 'Rice & chicken', 'Dinner', [['rice', 1], ['chicken', 100]]],
];

// Explicit alternatives per workbook meal (auto-ranking also finds similar meals).
const ALT_LINKS = {
  bf_paratha: ['a_bf_para_egg_milk', 'a_bf_oats', 'a_bf_egg_sandwich'],
  bf_egg_bread: ['a_bf_egg_sandwich', 'a_bf_para_egg_milk'],
  lunch_100y: ['a_lunch_roti_daal', 'a_lunch_rice_daal', 'a_lunch_chicken_rice'],
  lunch_150y: ['a_lunch_roti_daal', 'a_lunch_rice_daal', 'a_lunch_chicken_rice'],
  lunch_pulao: ['a_lunch_chicken_rice', 'a_lunch_rice_daal'],
  dinner_milk1: ['a_dinner_roti_daal_milk', 'a_dinner_rice_chicken'],
  dinner_milk2: ['a_dinner_roti_daal_milk', 'a_dinner_rice_chicken'],
  dinner_dry: ['a_dinner_rice_chicken', 'a_dinner_roti_daal_milk'],
  dinner_post_gym: ['a_dinner_roti_daal_milk'],
  snack_bcd: ['a_snack_pnb', 'a_snack_milk_banana'],
  snack_cbd: ['a_snack_pnb', 'a_snack_milk_banana'],
  snack_by: ['a_snack_yog_pn', 'a_snack_milk_banana'],
  eve_yog_peas: ['eve_yog_peanuts', 'a_snack_yog_pn'],
  eve_yog_peanuts: ['eve_yog_peas'],
  eve_yog_bc: ['a_snack_yog_pn', 'a_snack_milk_banana'],
  snack_bc_milk: ['a_snack_milk_banana', 'a_snack_oats_milk'],
  pre_banana: ['a_pre_dates'],
};

// Weekly routine. Meal rows:    [time, label, mealKey, note, wbKcal, wbProtein, wbCost, opts]
//                  Activity rows: [time, label, null, note]
// wb* = the workbook's own estimate (kept for reference; shown as text, values may be ranges).
const A = null;
const R = {
  Monday: [
    ['6:00–6:30 AM', 'Wake + namaz', A, 'Wake up, namaz'],
    ['6:30–7:30 AM', 'Breakfast', 'bf_paratha', 'Household parathas/tea assumed', 775, 25, 60],
    ['11:00 AM', 'Snack', 'snack_bcd', 'Dates already available; channa cost estimated', 315, 11, 38],
    ['12:30–2:00 PM', 'Lunch', 'lunch_100y', 'Varies with daal/chicken/vegetable curry', 550, 22, 25],
    ['4:30 PM', 'Snack', 'snack_by', 'Yogurt cost estimated at Rs. 25/100 g', 170, 5, 33],
    ['7:00–7:15 PM', 'Pre-workout', 'pre_banana', '', 105, 1, 8],
    ['8:00–9:00 PM', 'Gym', A, 'Workout'],
    ['9:15–9:45 PM', 'Dinner', 'dinner_milk1', 'Household roti/curry assumed; milk at Rs. 300/L', 425, 16, 75],
  ],
  Tuesday: [
    ['6:00–6:30 AM', 'Wake + namaz', A, 'Wake up, namaz'],
    ['6:30–7:30 AM', 'Breakfast', 'bf_paratha', 'Leave for university at 8:30 AM', 775, 25, 60],
    ['10:00 AM–1:00 PM', 'Class', A, 'University class'],
    ['1:00 PM', 'Lunch at university', 'lunch_pulao', 'User-provided price Rs. 200; nutrition is estimated', 625, 25, 200],
    ['2:00–5:00 PM', 'Class', A, 'University class'],
    ['3:00 PM (optional)', 'Optional snack', 'chaat', 'Only if hungry; optional additional expense', 225, 3, 200, { optional: true }],
    ['6:30–7:00 PM', 'Evening snack', 'eve_yog_bc', 'Alternative: boiled peas; values vary', 385, 16, 66],
    ['7:45–8:00 PM', 'Pre-workout', 'pre_banana', 'Adjust if gym starts later', 105, 1, 8],
    ['8:00–9:00 / 9:30 PM', 'Gym', A, 'Workout. Gym timing can shift.'],
    ['After gym', 'Dinner', 'dinner_milk2', '1–2 rotis; household roti/curry assumed', 510, 20, 75, { afterGym: true }],
  ],
  Wednesday: [
    ['6:00–6:30 AM', 'Wake + namaz', A, 'Wake up, namaz'],
    ['6:30–7:30 AM', 'Breakfast', 'bf_paratha', 'Same breakfast as Monday and Tuesday', 775, 25, 60],
    ['9:30 AM', 'Departure', A, 'Leave for university'],
    ['10:30 AM', 'University snack', 'univ_snack', 'Carry from home; eat if hungry', 151, 1.7, 8],
    ['11:00 AM–2:00 PM', 'Class', A, 'University class'],
    ['3:30–4:00 PM', 'Lunch at home', 'lunch_150y', 'Nutrition varies by curry; yogurt cost estimated at Rs. 37.50', 625, 26, 38],
    ['6:30 PM', 'Afternoon snack', 'snack_bc_milk', 'Approx. Rs. 99 including banana, milk and estimated roasted channa; actual local channa price may vary.', 375, 15, 99],
    ['7:15–7:30 PM', 'Pre-workout', 'pre_banana', 'Have around 30–60 minutes before gym', 105, 1, 8],
    ['8:00–9:30 PM', 'Gym', A, 'Assumed gym session; adjust if not attending'],
    ['9:45–10:15 PM', 'Dinner', 'dinner_dry', '1–2 rotis; household meal, milk already included at 6:30 PM', 400, 15, 0],
  ],
  Thursday: [
    ['6:15–7:15 AM', 'Breakfast', 'bf_paratha', 'Leave for university around 7:30 AM', 775, 25, 60],
    ['7:30 AM', 'Departure', A, 'Leave for university'],
    ['9:00 AM–12:00 PM', 'Class', A, 'University class'],
    ['10:30 AM (between class, if possible)', 'University snack', 'univ_snack', 'Carry from home; eat during a break', 151, 1.7, 8],
    ['1:00–1:30 PM (adjust to arrival)', 'Lunch at home', 'lunch_150y', 'If vegetable curry, add a bowl of daal; values vary by curry', 625, 26, 38],
    ['4:30 PM', 'Afternoon snack', 'snack_cbd', '40 g dry channa roughly makes 100 g cooked; dates already available', 292, 10, 20],
    ['6:30 PM', 'Evening snack', 'milk', '', 150, 8, 75],
    ['7:15–7:30 PM', 'Pre-workout', 'pre_banana', 'Have around 30–60 minutes before training', 105, 1, 8],
    ['8:00–9:30 PM', 'Gym', A, 'Assumed same gym window as Wednesday; adjust if needed'],
    ['9:45–10:15 PM', 'Dinner', 'dinner_dry', '1–2 rotis; household dinner assumed', 400, 15, 0],
  ],
  Friday: [
    ['5:50–6:15 AM', 'Breakfast', 'bf_egg_bread', 'Prepare eggs the night before.', 327, 19, 60],
    ['6:30 AM', 'Leave for university', A, 'Travel to university'],
    ['8:00–11:00 AM', 'Classes', A, 'No food'],
    ['After 11:00 AM, before proper break', 'Lunch', 'lunch_pulao', 'Pulao is the only food you can eat before the proper break.', '550–700', '20–30', 200],
    ['11:00 AM–2:00 PM', 'Classes / proper break', A, 'No yogurt at university; no additional snack planned. Do not pack yogurt for university.'],
    ['2:00–5:00 PM', 'Classes', A, 'No food'],
    ['7:00–8:00 PM', 'Evening snack', 'eve_yog_peas', 'At home; choose peas or peanuts (see Alternative Meals).', '214–300', '12–14', '50–75'],
    ['8:00–9:30 PM', 'Gym', A, 'Workout'],
    ['After gym', 'Dinner', 'dinner_post_gym', 'Post-gym meal as requested.', 441, 14, 83, { afterGym: true }],
  ],
  Saturday: [
    ['5:50–6:15 AM', 'Breakfast', 'bf_egg_bread', 'Same morning timing as Friday.', 327, 19, 60],
    ['6:30 AM', 'Leave for university', A, 'Travel to university'],
    ['8:00–10:50 AM', 'Classes', A, 'No food'],
    ['10:50–11:00 AM', 'Short-break snack', 'sat_break', 'Portable snack; quick to eat.', 264, 7, '25–35'],
    ['11:00 AM–2:00 PM', 'Classes', A, 'No substantial meal during class. Keep university food minimal and portable.'],
    ['2:00–3:30 PM', 'Travel home', A, 'Commute (about 1.5 hours)'],
    ['3:30–4:00 PM', 'Lunch', 'lunch_150y', 'Household curry/rotis; yogurt cost estimated.', 550, 22, 38],
    ['5:30 PM', 'Snack', 'snack_br', '', 225, 7, '18–25'],
    ['7:00–7:30 PM', 'Pre-workout meal', 'pre_big', 'More substantial pre-workout snack.', 302, 3, '17–20'],
    ['8:00–9:30 PM', 'Gym', A, 'Workout'],
    ['After gym', 'Dinner', 'dinner_post_gym', 'Post-gym meal.', 441, 14, 83, { afterGym: true }],
  ],
  Sunday: [
    ['6:00–6:30 AM', 'Wake + namaz', A, 'Morning routine. Rest day; no gym.'],
    ['6:30–7:30 AM', 'Breakfast', 'bf_paratha', 'Paratha size and oil change calories.', 775, 25, 60],
    ['11:00 AM', 'Snack', 'snack_bcd', 'Dates already available; dry channa cost estimated.', 315, 11, '20–25'],
    ['1:00–2:00 PM', 'Lunch', 'lunch_150y', 'Household curry varies; household meal cost excluded.', '500–700', '18–30', 38],
    ['4:30 PM', 'Snack', 'snack_bp', 'Peanut cost not confirmed.', 275, 8, '8 + peanut cost'],
    ['7:00 PM', 'Evening snack', 'milk', 'Can move later if preferred.', 150, 8, 75],
    ['8:30–9:00 PM', 'Dinner', 'dinner_dry', 'Household meal cost excluded.', '350–550', '12–22', 0],
    ['All day', 'Workout', A, 'Rest day — no gym. No pre-workout snack needed.', null, null, null, { sort: 1500 }],
  ],
};

export function buildSeed() {
  const now = Date.now();
  const foods = F.map(([id, name, category, refQty, unit, kcal, protein, price, priceQty, priceUnit, availability, note]) => ({
    id, name, category, refQty, unit, kcal, protein, price, priceQty, priceUnit, availability, note, estimate: true, updatedAt: now,
  }));
  const fid = (k) => 'f_' + k;
  const mk = (rows, source) => rows.map(([key, name, category, items]) => ({
    id: source === 'suggested' ? key : 'm_' + key,
    name, category, source, estimate: true,
    items: items.map(([fk, qty]) => ({ foodId: fid(fk), qty, unit: foods.find((f) => f.id === fid(fk)).unit })),
    alternatives: [], time: '', updatedAt: now,
  }));
  const meals = [...mk(MEALS, 'workbook'), ...mk(ALTS, 'suggested')];
  const mid = (k) => (k.startsWith('a_') ? k : 'm_' + k);
  for (const [k, alts] of Object.entries(ALT_LINKS)) {
    const m = meals.find((x) => x.id === mid(k)); if (m) m.alternatives = alts.map(mid);
  }
  const schedule = [];
  for (const day of DAYS) {
    let gymStart = null;
    R[day].forEach((row, i) => {
      const [time, label, mealKey, note, wk, wp, wc, opts = {}] = row;
      let sort = opts.sort ?? parseStartMin(time);
      if (label.startsWith('Gym')) gymStart = sort;
      if (opts.afterGym) sort = (gymStart ?? 1200) + 100;
      if (sort == null) sort = 0;
      const isMeal = !!mealKey;
      schedule.push({
        id: `${day.slice(0, 3).toLowerCase()}_${i + 1}`,
        day, order: i, sort, time, label, type: isMeal ? 'meal' : 'activity',
        mealId: isMeal ? 'm_' + mealKey : null,
        items: null, optional: !!opts.optional, note: note || '',
        wb: isMeal ? { kcal: wk, protein: wp, cost: wc } : null,
      });
    });
  }
  return {
    profile: { id: 'me', name: '', age: null, calorieTarget: 2500, proteinTarget: 85, currency: 'PKR', createdAt: now },
    foods, meals, schedule,
  };
}
