// Builds the morning bill-reminder notification. Pure: no network, no clock.

export const LEAD_DAYS = 3;

// The calendar date and hour at `date` in time zone `tz`.
export function localParts(date, tz) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(date)) p[x.type] = x.value;
  return { ymd: p.year + '-' + p.month + '-' + p.day, hour: +p.hour };
}

const DAY = 86400000;
const utc = (y, m, d) => Date.UTC(y, m, d);
const ymdOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// Next date (UTC ms) with day-of-month `day` on or after `today` ('YYYY-MM-DD'); short months clamp.
function nextOccurrence(day, today) {
  const [y, m, d] = today.split('-').map(Number);
  const t = utc(y, m - 1, d);
  const clamped = (yy, mm) => utc(yy, mm, Math.min(day, new Date(utc(yy, mm + 1, 0)).getUTCDate()));
  const thisMonth = clamped(y, m - 1);
  return thisMonth >= t ? { ms: thisMonth, days: (thisMonth - t) / DAY } : (() => { const n = clamped(y, m); return { ms: n, days: (n - t) / DAY }; })();
}

const money = (n) => '$' + (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = (days) => (days === 0 ? 'due today' : days === 1 ? 'due tomorrow' : 'due in ' + days + ' days');

// state is shaped like the app's data ({debts, subs}); today is 'YYYY-MM-DD' in the owners' time zone.
export function buildMessage(state, today) {
  const s = state || {};
  const debts = Array.isArray(s.debts) ? s.debts : [];
  const subs = Array.isArray(s.subs) ? s.subs : [];
  const items = [];
  for (const b of debts) {
    if (!b || b.freq !== 'monthly') continue;
    const dd = +b.dueDay;
    if (!(dd >= 1 && dd <= 31)) continue;
    const { ms, days } = nextOccurrence(Math.floor(dd), today);
    if (days > LEAD_DAYS) continue;
    const ym = ymdOf(ms).slice(0, 7);
    const hist = Array.isArray(b.history) ? b.history : [];
    if (hist.some((h) => h && typeof h.date === 'string' && h.date.slice(0, 7) === ym)) continue;
    items.push({ days, line: String(b.name || 'Bill') + ' ' + money(b.payment) + ' ' + when(days) });
  }
  const affirm = Array.isArray(s.affirm) ? s.affirm : [];
  for (const loan of affirm) {
    if (!loan || loan.status === 'paidOff' || !(loan.remaining >= .01) || !loan.dueDay || !/^\d{4}-\d{2}-\d{2}$/.test(loan.nextDue || '')) continue;
    const days = (Date.parse(loan.nextDue) - Date.parse(today)) / DAY;
    if (!(days >= 0 && days <= LEAD_DAYS)) continue;
    const amount = loan.paymentsLeft <= 1 ? loan.remaining : Math.min(loan.remaining, loan.payment);
    items.push({ days, line: String(loan.name || 'Affirm') + ' (Affirm) ' + money(amount) + ' ' + when(days) });
  }
  for (const u of subs) {
    if (!u) continue;
    const { days } = nextOccurrence(Math.min(31, Math.max(1, Math.floor(+u.day) || 1)), today);
    if (days === 1) items.push({ days, line: String(u.name || 'Subscription') + ' ' + money(u.amount) + ' renews tomorrow' });
  }
  if (!items.length) return null;
  items.sort((a, b) => a.days - b.days);
  return { title: 'Financial Freedom', body: items.map((i) => i.line).join('\n') };
}
