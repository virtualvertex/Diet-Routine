// Local-date helpers (YYYY-MM-DD strings, Monday-first weeks). Never use toISOString for dates — it shifts by timezone.
export const DAY_NAMES_MON = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const todayStr = () => ymd(new Date());
export const dayNameOf = (s) => DAY_NAMES_MON[(parseYmd(s).getDay() + 6) % 7];
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const weekStart = (s) => addDays(s, -((parseYmd(s).getDay() + 6) % 7));
export const monthStart = (s) => s.slice(0, 8) + '01';
export const daysInMonth = (s) => { const d = parseYmd(s); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
export const fmtLong = (s) => parseYmd(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtShort = (s) => parseYmd(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const fmtMonth = (s) => parseYmd(s).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
