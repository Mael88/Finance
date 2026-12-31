'use strict';

/* ---------- storage: the connection and the last figures stay on this phone ---------- */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('finance.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('finance.' + k, JSON.stringify(v)); } catch { /* storage full or off */ } },
  del(k) { try { localStorage.removeItem('finance.' + k); } catch { /* nothing to remove */ } }
};

let link = store.get('link');          // { url, key }
let data = link ? store.get('data') : null;
let demo = false, busy = false, problem = '', month = null, span = 'month', child = 0, wantFresh = false;

/* ---------- small helpers ---------- */
const $ = (s, el) => (el || document).querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isNum = (n) => typeof n === 'number' && isFinite(n);
const fmt = (n, d) => Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
const eur = (n, d = 0) => (!isNum(n) ? '–' : (Number(n.toFixed(d)) < 0 ? '−' : '') + '€\u00a0' + fmt(n, d));
const signed = (n, d = 0) => (!isNum(n) ? '–' : (n < 0 ? '−' : '+') + '€\u00a0' + fmt(n, d));
const pct = (n, d = 0) => (!isNum(n) ? '–' : (n < 0 ? '−' : '') + fmt(n * 100, d) + '%');
const rate = (r) => +(r * 100).toFixed(2) + '%';
const short = (n) => (!isNum(n) ? '–' : n >= 999500 ? '€\u00a0' + (n / 1e6).toFixed(2) + 'M' : n >= 1e5 ? '€\u00a0' + Math.round(n / 1000) + 'k' : eur(n));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const IT = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const english = (s) => String(s).replace(/[a-z]+/gi, (w) => MONTHS[IT.indexOf(w.toLowerCase())] || w);
const now = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; };
const daysIn = (y, m) => new Date(y, m, 0).getDate();
const idx = (y, m) => y * 12 + m - 1;
const fromIdx = (i) => ({ y: Math.floor(i / 12), m: (i % 12) + 1 });
const dateOf = (serial) => { const d = new Date(Math.round((serial - 25569) * 864e5)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const dayNo = (o) => Math.round(Date.UTC(o.y, o.m - 1, o.d) / 864e5);
function when(serial) {
  const o = dateOf(serial), n = dayNo(now()) - dayNo(o);
  return n === 0 ? 'today' : n === 1 ? 'yesterday' : o.d + ' ' + MONTHS[o.m - 1].slice(0, 3);
}
const ICON = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', month: '<path d="M4 7h16M4 12h11M4 17h7"/>',
  add: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>', invested: '<path d="M4 17l5-6 4 3 7-8M15 6h5v5"/>',
  family: '<circle cx="12" cy="8" r="4"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>', right: '<path d="M9 5l7 7-7 7"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', refresh: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>'
};
const icon = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

/* ---------- budget arithmetic: same grouping as the sheet ---------- */
const GROUPS = [
  ['Spese Fisse', 'fixed', ['Affitto', 'Abbonamenti', 'Assicurazioni e Utenze']],
  ['Spese', 'living', ['Spesa', 'Lavoro', 'Bambino', 'Macchina', 'Moto']],
  ['Guilt-free', 'fun', ['Ristoranti', 'Vestiti', 'Guilt-free', 'Vacanze', 'Regali']],
  ['Imprevisti', 'surprise', ['Tasse', 'Salute', 'Imprevisti']],
  ['Investimenti', 'invest', ['Formazione', 'Investimenti', 'Investimenti Bambini']]
];
const groupOf = {};
GROUPS.forEach((g) => g[2].forEach((c) => { groupOf[c] = g[0]; }));

function budgetFor(y, m) {
  const ys = data.budget.years;
  let i = ys.findIndex((b) => b.year === y);
  if (i < 0) i = y < ys[0].year ? 0 : ys.length - 1;
  else if (m < ys[i].from && i > 0) i--;
  return ys[i];
}

function monthSum(y, m) {
  const rows = data.budget.moves.filter((r) => r[1] === y && r[2] === m), plan = budgetFor(y, m);
  const out = rows.filter((r) => !r[3]), sum = (a) => a.reduce((t, r) => t + r[5], 0);
  const groups = GROUPS.map(([name, key]) => {
    const mine = out.filter((r) => groupOf[r[4]] === name);
    return { name, key, budget: plan[key], spent: sum(mine), rows: mine };
  });
  const other = out.filter((r) => !groupOf[r[4]]);
  if (other.length) groups.push({ name: 'Other', key: 'other', budget: 0, spent: sum(other), rows: other });
  const income = sum(rows.filter((r) => r[3])), spent = sum(out);
  return { y, m, income, spent, out, groups, budget: GROUPS.reduce((t, g) => t + plan[g[1]], 0) };
}

/* the goal comes from the sheet; 50% only until the script sends it */
const savingGoal = () => (isNum(data.budget.savingGoal) && data.budget.savingGoal > 0 ? data.budget.savingGoal : 0.5);

/* For the current year only the months up to now count, as in the sheet. */
function yearSum(y) {
  const t = now(), used = data.budget.moves.filter((r) => r[1] === y).map((r) => r[2]);
  const n = y < t.y ? 12 : y === t.y ? t.m : Math.max(1, ...used), months = [];
  for (let m = 1; m <= n; m++) months.push(monthSum(y, m));
  const add = (f) => months.reduce((s, x) => s + f(x), 0), names = [...new Set(months.flatMap((x) => x.groups.map((g) => g.name)))];
  const groups = names.map((name) => {
    const g = months.map((x) => x.groups.find((k) => k.name === name)).filter(Boolean);
    return { name, key: g[0].key, budget: g.reduce((s, k) => s + k.budget, 0), spent: g.reduce((s, k) => s + k.spent, 0), rows: g.flatMap((k) => k.rows) };
  });
  return { y, n, months, income: add((x) => x.income), spent: add((x) => x.spent), groups };
}

/* ---------- drawings ---------- */
const points = (v, w, h, max) => v.map((a, i) => (v.length > 1 ? i * w / (v.length - 1) : 0).toFixed(1) + ' ' + (h - Math.max(0, a) / max * h).toFixed(1));

function spendChart(s) {
  const W = 330, H = 104, days = daysIn(s.y, s.m), t = now(), cur = idx(t.y, t.m) - idx(s.y, s.m);
  const upTo = cur === 0 ? t.d : days, first = Date.UTC(s.y, s.m - 1, 1) / 864e5;
  const per = new Array(days + 1).fill(0);
  s.out.forEach((r) => { const k = dayNo(dateOf(r[0])) - first + 1; per[Math.min(upTo, Math.max(1, k))] += r[5]; });
  const cum = []; let run = 0;
  for (let d = 1; d <= upTo; d++) { run += per[d]; cum.push(run); }
  const max = Math.max(s.budget, ...cum, 1) * 1.1, X = (d) => (d - 1) * W / (days - 1), Y = (v) => H - Math.max(0, v) / max * H;
  const P = cum.map((v, i) => X(i + 1).toFixed(1) + ' ' + Y(v).toFixed(1));
  let over = -1;
  if (run > s.budget) { over = cum.length - 1; while (over > 0 && cum[over - 1] > s.budget) over--; }
  const blue = over < 0 ? P : P.slice(0, over + 1), amber = over < 0 ? [] : P.slice(over);
  const line = (p, c) => (p.length > 1 ? `<path d="M${p.join(' L')}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : '');
  const mark = over < 0 ? '' : (() => {
    const x = X(over + 1), a = x < 60 ? 'start' : x > W - 60 ? 'end' : 'middle';
    return `<line x1="${x}" y1="${Y(s.budget)}" x2="${x}" y2="${H}" stroke="#8c8c94"/><text x="${x}" y="${H + 16}" text-anchor="${a}" style="fill:#d1d1d6">passed on ${over + 1} ${MONTHS[s.m - 1].slice(0, 3)}</text>`;
  })();
  const ex = X(upTo), hideL = over >= 0 && X(over + 1) < 75, hideR = over >= 0 && X(over + 1) > W - 75;
  const label = `Running total of spending in ${MONTHS[s.m - 1]}: ${eur(run)} of ${eur(s.budget)}`;
  const nearTop = Y(s.budget) < 16;
  return `<svg class="chart" viewBox="0 ${nearTop ? -8 : 0} ${W} ${H + (nearTop ? 28 : 20)}" role="img" aria-label="${esc(label)}">
<path d="M${P.join(' L')} L${ex} ${H} L0 ${H} Z" fill="#63d2ff" fill-opacity=".16"/>
<line x1="0" y1="${Y(s.budget)}" x2="${W}" y2="${Y(s.budget)}" stroke="#8c8c94" stroke-width="1.5" stroke-dasharray="4 4"/>
<text x="0" y="${Y(s.budget) - 6}">Budget ${eur(s.budget)}</text>
${line(blue, '#63d2ff')}${line(amber, '#ffb340')}<circle cx="${ex}" cy="${Y(run)}" r="4.5" fill="${over < 0 ? '#63d2ff' : '#ffb340'}"/>
${mark}${hideL ? '' : `<text x="0" y="${H + 16}">1</text>`}${hideR ? '' : `<text x="${W}" y="${H + 16}" text-anchor="end">${days}</text>`}</svg>`;
}

function growth(o, title) {
  const c = o.chart, max = Math.max(...c.map((r) => Math.max(r[1], r[2], r[3], r[4]))) * 1.02, W = 330, H = 112;
  const col = ['#8fb0c6', '#63d2ff', '#30d158'], last = c[c.length - 1];
  const path = (k, stroke, w, dash) => `<path d="M${points(c.map((r) => r[k]), W, H, max).join(' L')}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${dash ? ' stroke-dasharray="6 5"' : ''}/>`;
  const today = o.nominal && isNum(o.months) && isNum(o.inflation) ? last[3] / Math.pow(1 + o.inflation, o.months / 12) : null;
  return `<section class="card"><div class="row"><h2>${esc(title)}</h2><span class="s13 dim">dashed = paid in, ${short(last[1])}</span></div>
<div class="three">${o.rates.map((r, i) => `<div><div class="leg s13 mid"><i style="background:${col[i]}"></i>${rate(r)} a year</div><div class="b" style="font-size:18px">${short(last[i + 2])}</div></div>`).join('')}</div>
<svg class="chart" viewBox="0 0 ${W} ${H + 20}" role="img" aria-label="Possible growth until ${last[0]} at three yearly returns, against the money paid in"><line x1="0" y1="${H}" x2="${W}" y2="${H}" stroke="#3a3a3c"/>${path(1, '#a0a0a6', 2, 1)}${path(2, col[0], 2)}${path(4, col[2], 2)}${path(3, col[1], 3.5)}<text x="0" y="${H + 16}">${c[0][0]}</text><text x="${W}" y="${H + 16}" text-anchor="end">${last[0]}</text></svg>
<p class="s13 mid">${today === null ? 'Amounts in today’s euros.' : `The ${rate(o.rates[1])} case is worth about ${short(today)} in today’s euros.`} Assumptions, not forecasts.</p></section>`;
}

function alloc(l, r, nowParts, target, cl, cr) {
  const bar = (parts, f) => `<div class="stack${f ? ' faded' : ''}">${parts.map(([p, c]) => (p > 0 ? `<i style="flex:${p} 1 0;background:${c}"></i>` : '')).join('')}</div>`;
  return `<div style="display:flex;flex-direction:column;gap:6px"><div class="row s14 b"><span style="color:${cl}">${l}</span><span style="color:${cr}">${r}</span></div>
<div class="alloc"><span>Now</span>${bar(nowParts)}</div><div class="alloc"><span>Target</span>${bar([[target, cl], [1 - target, cr]], 1)}</div></div>`;
}

/* ---------- screens ---------- */
const syncButton = () => {
  if (demo) return '<span class="sync">Sample figures</span>';
  const d = data ? new Date(data.at) : null, t = d && d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const same = d && d.toDateString() === new Date().toDateString();
  return `<button class="sync${busy ? ' busy' : ''}" data-do="refresh" aria-label="Refresh the figures">${busy ? 'Updating' : d ? (same ? t : d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + ', ' + t) : 'Refresh'} ${icon('refresh', 16)}</button>`;
};
const head = (t) => `<div class="head"><h1>${esc(t)}</h1>${syncButton()}</div>` + notice();
const notice = () => (demo ? '<div class="note"><span>These figures are invented.</span><button data-do="setup">Connect mine</button></div>'
  : problem ? `<div class="note" role="status"><span>${esc(problem)}</span>${problem === SAY.key ? '<button data-do="setup">Connect</button>' : '<button data-do="refresh">Retry</button>'}</div>` : '');
const broken = (name, e) => `<section class="card"><h2>${esc(name)} could not be read</h2><p class="s14 mid">The sheet’s layout may have changed. Send this line to Claude: ${esc(e)}</p></section>`;
const moveRow = (r) => {
  const amount = (r[3] ? 1 : -1) * r[5], note = r[6] || r[4];
  return `<li class="row"><span class="two"><span style="font-weight:500">${esc(note)}</span><span class="s13 dim">${esc((r[6] ? r[4] + ' · ' : '') + when(r[0]))}</span></span><span style="font-weight:500"${amount > 0 ? ' class="green"' : ''}>${signed(amount, 2)}</span></li>`;
};
const latest = (n) => data.budget.moves.filter((r) => !r[8]).sort((a, b) => b[0] - a[0]).slice(0, n);
const kidsName = () => { const k = data && data.kids; return k && k.list && k.list.length === 1 ? k.list[0].name : 'Children'; };

function home() {
  const t = now(), b = data.budget, c = data.crypto, k = data.kids;
  let h = head(MONTHS[t.m - 1]);
  if (b.error) h += broken('Budget', b.error);
  else {
    const s = monthSum(t.y, t.m), left = s.budget - s.spent;
    h += `<section class="card"><div><div class="s14 dim">${left >= 0 ? 'Left this month' : 'Over budget this month'}</div>
<div class="big${left < 0 ? ' amber' : ''}">${eur(Math.abs(left))}</div><div class="s14 mid">${eur(s.spent)} spent of ${eur(s.budget)}, investments included</div></div>${spendChart(s)}</section>`;
    if (b.form) h += `<a class="cta" href="${esc(b.form)}" target="_blank" rel="noopener" data-form>Add an expense ${icon('add')}</a>`;
  }
  const tile = (href, name, v, base) => `<a class="card tile" href="${href}"><span class="s14 dim">${esc(name)}</span><span class="v">${eur(v)}</span><span class="s14 ${v >= base ? 'green' : 'amber'}">${signed(v - base)} · ${v >= base ? '+' : ''}${pct(base ? v / base - 1 : 0, 1)}</span></a>`;
  const kid = k.error ? null : k.list.reduce((a, x) => [a[0] + x.value, a[1] + x.paid], [0, 0]);
  h += `<div class="pair">${c.error ? '' : tile('#invested', 'Invested', c.value, c.invested)}${kid ? tile('#family', kidsName(), kid[0], kid[1]) : ''}</div>`;
  if (!b.error) h += goalsCard(b.goals) + `<section class="card"><h2>Latest entries</h2><ul>${latest(3).map(moveRow).join('') || '<li class="dim">No entries yet.</li>'}</ul></section>`;
  return h;
}

/* whole months left, counted like the sheet does */
function monthsTo(o) {
  const t = now(), n = idx(o.y, o.m) - idx(t.y, t.m) - (o.d < t.d ? 1 : 0);
  return dayNo(o) < dayNo(t) ? -1 : Math.max(1, n);
}

function goalsCard(g) {
  if (!g || (!g.list.length && !g.fund)) return '';
  const row = (name, saved, target, sub, right) => {
    const p = target > 0 ? Math.min(1, Math.max(0, saved / target)) : 0, done = saved >= target;
    return `<li style="display:flex;flex-direction:column;gap:6px"><div class="row"><span class="b">${esc(name)}</span><span class="s14 ${done ? 'green' : 'mid'}">${right}</span></div>
<div class="bar"><i style="left:0;width:${p * 100}%;background:${done ? '#30d158' : '#63d2ff'}"></i></div><span class="s13 dim">${sub}</span></li>`;
  };
  const items = g.list.map(([name, saved, target, by]) => {
    const o = isNum(by) ? dateOf(by) : null, n = o ? monthsTo(o) : 0, left = target - saved;
    const sub = left <= 0 ? 'Reached' : !o ? eur(left) + ' to go' : n < 0 ? `The date has passed, ${eur(left)} to go`
      : `Needs ${eur(left / n)} a month until ${MONTHS[o.m - 1].slice(0, 3)} ${o.y}`;
    return row(name, saved, target, sub, `${eur(saved)} of ${eur(target)}`);
  });
  if (g.fund && g.fund.month > 0) {
    const f = g.fund, target = f.months * f.month, left = target - f.saved;
    items.push(row('Emergency fund', f.saved, target, left <= 0 ? `${fmt(f.saved / f.month, 1)} months of essentials, goal reached` : `${fmt(f.saved / f.month, 1)} of ${f.months} months of essentials, ${eur(left)} to go`, `${eur(f.saved)} of ${eur(target)}`));
  }
  return `<section class="card" style="gap:14px"><h2>Goals</h2><ul style="gap:16px">${items.join('')}</ul>${g.note && g.fund ? `<p class="s13 dim">${esc(g.note)}</p>` : ''}</section>`;
}

function flowRow(income, spent) {
  const saved = income - spent;
  return `<div class="three">${[['In', eur(income), ''], ['Out', eur(spent), ''], ['Saved', eur(saved), saved < 0 ? ' amber' : ' green']].map((x) => `<div><div class="s13 dim">${x[0]}</div><div class="b${x[2]}" style="font-size:20px;letter-spacing:-.02em">${x[1]}</div></div>`).join('')}</div>`;
}

function groupsCard(groups, title) {
  return `<section class="card" style="gap:6px"><div class="row"><h2>${title}</h2><span class="s13 dim">white mark = budget</span></div>${groups.map((g, i) => {
    const inv = g.key === 'invest', r = g.budget > 0 ? Math.max(0, g.spent) / g.budget : g.spent > 0 ? 9 : 0, d = g.budget - g.spent, over = !inv && d < -0.5;
    const base = Math.min(1, r) / 1.5 * 100, extra = Math.min(0.5, Math.max(0, r - 1)) / 1.5 * 100, col = inv ? '#30d158' : '#63d2ff';
    const say = inv ? (d <= 0.5 ? 'plan reached' : eur(d) + ' to go') : over ? eur(-d) + ' over' : eur(Math.max(0, d)) + ' left';
    return `<button class="group" data-do="group" data-i="${i}"><span class="row"><span class="b">${esc(g.name)}</span><span class="s14 ${over ? 'amber' : inv && d <= 0.5 ? 'green' : 'mid'}">${say}</span></span>
<span class="bar" style="display:block"><i style="left:0;width:${base}%;background:${col}${extra ? ';border-radius:5px 0 0 5px' : ''}"></i>${extra ? `<i style="left:66.67%;width:${extra}%;background:${inv ? col : '#ffb340'};border-radius:0 5px 5px 0"></i>` : ''}<b style="left:66.67%"></b></span>
<span class="s13 dim">${eur(g.spent)} of ${eur(g.budget)}</span></button>`;
  }).join('')}</section>`;
}

const stepper = (title, first, last) => `<div class="seg" role="group" aria-label="Period">${[['month', 'Month'], ['year', 'Year']].map((x) => `<button data-do="span" data-i="${x[0]}" aria-pressed="${span === x[0]}">${x[1]}</button>`).join('')}</div>
<div class="head"><button class="icon" data-do="prev" aria-label="Previous ${span}"${first ? ' disabled' : ''}>${icon('left')}</button><h1 style="font-size:24px;line-height:30px;text-align:center" aria-live="polite">${title}</h1><button class="icon" data-do="next" aria-label="Next ${span}"${last ? ' disabled' : ''}>${icon('right')}</button></div>${notice()}`;

function yearView(lo, hi) {
  const y = fromIdx(month).y, s = yearSum(y), saved = s.income - s.spent, r = s.income > 0 ? saved / s.income : null, goal = savingGoal(), gap = s.income * goal - saved;
  const max = Math.max(1, ...s.months.map((x) => Math.max(x.income, x.spent))), t = now(), soFar = y === t.y && t.m < 12 ? ' so far' : '';
  const col = (v, c) => `<i style="height:${Math.max(0, v) / max * 100}%;background:${c}"></i>`;
  return stepper(y, y <= fromIdx(lo).y, y >= fromIdx(hi).y) + `<section class="card"><div><div class="s14 dim">Savings rate${soFar}</div><div class="big${r !== null && r < 0 ? ' amber' : ''}">${pct(r, 1)}</div></div>
<div class="bar"><i style="left:0;width:${Math.min(1, Math.max(0, r || 0)) * 100}%;background:${gap <= 0 ? '#30d158' : '#63d2ff'}"></i><b style="left:${Math.min(1, goal) * 100}%"></b></div>
<p class="s14 mid">${r === null ? 'No income recorded yet.' : gap <= 0 ? `Above the ${rate(goal)} goal.` : `${eur(gap)} short of the ${rate(goal)} goal (white mark).`} Investments count as spending.</p></section>
<section class="card">${flowRow(s.income, s.spent)}<p class="s13 dim">On average ${eur(s.income / s.n)} in and ${eur(s.spent / s.n)} out a month.</p></section>
<section class="card"><div class="row"><h2>Month by month</h2><span class="s13 mid" style="display:flex;gap:12px"><span class="leg"><i style="background:#63d2ff"></i>In</span><span class="leg"><i style="background:#ffb340"></i>Out</span></span></div>
<div class="cols">${MONTHS.map((n, i) => { const x = s.months[i]; return x ? `<button data-do="open" data-i="${idx(y, i + 1)}" aria-label="${n}: ${eur(x.income)} in, ${eur(x.spent)} out"><span>${col(x.income, '#63d2ff')}${col(x.spent, '#ffb340')}</span>${n[0]}</button>` : `<div><span></span>${n[0]}</div>`; }).join('')}</div><p class="s13 dim">Tap a month to open it. The tallest bar is ${eur(max)}.</p></section>` + groupsCard(s.groups, soFar ? 'Budget so far' : 'Against the budget');
}

function monthView() {
  const b = data.budget;
  if (b.error) return head('Month') + broken('Budget', b.error);
  const t = now(), cur = idx(t.y, t.m), all = b.moves.map((r) => idx(r[1], r[2]));
  const lo = Math.min(cur, ...all), hi = Math.max(cur, ...all);
  if (month === null) month = cur;
  month = Math.min(hi, Math.max(lo, month));
  if (span === 'year') return yearView(lo, hi);
  const { y, m } = fromIdx(month), s = monthSum(y, m);
  let h = stepper(MONTHS[m - 1] + ' ' + y, month <= lo, month >= hi);
  h += `<section class="card">${flowRow(s.income, s.spent)}</section>` + groupsCard(s.groups, 'Against the budget');
  if (b.split && b.split.items.length) h += `<section class="card"><div class="row"><h2>Where the salary goes</h2><span class="s13 dim">${esc(english(b.split.month))} budget</span></div><ul>${b.split.items.map((x) => `<li class="row"><span class="two"><span style="font-weight:500">${esc(x[0])}</span><span class="s13 dim">${esc(x[1])}</span></span><span class="b">${eur(x[2], 2)}</span></li>`).join('')}</ul></section>`;
  const due = b.bills.list.filter((x) => !x[2]), paid = b.bills.list.length - due.length;
  if (b.bills.list.length) {
    const pd = (yy, mm) => { const d = b.paydays[mm - 1]; return d ? { y: yy, m: mm, d } : null; };
    let next = pd(t.y, t.m); if (next && next.d < t.d) { const n = fromIdx(cur + 1); next = pd(n.y, n.m); }
    h += `<section class="card"><details><summary class="row"><span class="two"><span class="b">Bills still due, ${esc(english(b.bills.month).split(' ')[0])}</span><span class="s13 dim">${paid} of ${b.bills.list.length} paid · tap for the list</span></span><span class="b">${eur(due.reduce((a, x) => a + x[1], 0), 2)}</span></summary>
<ul>${due.concat(b.bills.list.filter((x) => x[2])).map((x) => `<li class="row s14${x[2] ? ' dim' : ''}"><span>${esc(x[0])}</span><span>${x[2] ? '✓ ' : ''}${eur(x[1], 2)}</span></li>`).join('')}</ul></details>
${next ? `<p class="s13 mid">Next salary on ${next.d} ${MONTHS[next.m - 1]}.</p>` : ''}</section>`;
  }
  return h;
}

function openGroup(i) {
  const { y, m } = fromIdx(month), yr = span === 'year' ? yearSum(y) : null, g = (yr || monthSum(y, m)).groups[i], by = {};
  if (!g) return;
  g.rows.forEach((r) => { (by[r[4]] = by[r[4]] || []).push(r); });
  const cats = Object.entries(by).map(([n, r]) => [n, r.reduce((t, x) => t + x[5], 0), r]).sort((a, b) => b[1] - a[1]);
  const box = $('#sheet');
  box.innerHTML = `<div class="inner"><div class="head"><div><h1 style="font-size:22px;line-height:28px">${esc(g.name)}</h1><span class="s13 dim">${yr ? '' : MONTHS[m - 1] + ' '}${y} · ${eur(g.spent, 2)}</span></div><button class="icon" style="background:var(--soft)" data-do="close" aria-label="Close">${icon('close')}</button></div>
${yr ? `<ul>${cats.map(([n, t]) => `<li class="row"><span class="two"><span class="b">${esc(n)}</span><span class="s13 dim">${eur(t / yr.n)} a month</span></span><span class="b">${eur(t, 2)}</span></li>`).join('')}</ul>` : cats.map(([n, t, rows]) => `<section style="display:flex;flex-direction:column;gap:10px"><div class="row b"><span>${esc(n)}</span><span>${eur(t, 2)}</span></div><ul>${rows.sort((a, b) => b[0] - a[0]).map((r) => `<li class="row s14"><span class="two"><span class="mid">${esc(r[6] || (r[8] ? 'Correction' : n))}</span><span class="s13 dim">${esc(when(r[0]) + (r[7] ? ' · ' + r[7] : ''))}</span></span><span${r[5] < 0 ? ' class="green"' : ''}>${eur(r[5], 2)}</span></li>`).join('')}</ul></section>`).join('') || '<p class="dim">Nothing here this month.</p>'}</div>`;
  box.showModal(); box.scrollTop = 0;
}

function addView() {
  const f = [];
  const kidLabel = data.kids.list && data.kids.list.length === 1 ? data.kids.list[0].name : 'Children';
  if (data.budget.form) f.push(['Expense or income', 'goes to the budget', data.budget.form]);
  if (data.crypto.form) f.push(['Crypto or PEA', 'a purchase, sale or deposit', data.crypto.form]);
  if (data.kids.form) f.push([kidLabel, 'a deposit, gift or purchase', data.kids.form]);
  let h = head('Add');
  h += f.map((x, i) => `<a class="${i ? 'card' : 'cta'}" style="flex-direction:row;align-items:center;justify-content:space-between;min-height:68px" href="${esc(x[2])}" target="_blank" rel="noopener" data-form><span class="two"><span class="b" style="font-size:17px">${esc(x[0])}</span><span class="s14${i ? ' dim' : ''}" style="font-weight:400">${x[1]}</span></span>${icon('right')}</a>`).join('');
  if (!f.length) h += '<section class="card"><p class="mid">Your forms appear here once your sheets are connected.</p></section>';
  if (!data.budget.error) h += `<section class="card"><h2>Last entries, to check they arrived</h2><ul>${latest(6).map(moveRow).join('')}</ul></section>`;
  if (!demo) h += '<button class="plain" data-do="forget">Disconnect this phone</button>';
  return h;
}

function investedView() {
  const c = data.crypto;
  if (c.error) return head('Invested') + broken('Investments', c.error);
  const g = c.value - c.invested, pair = c.btc + c.avax, ok = c.kill > c.trigger;
  return head('Invested') + `<div><div class="big">${eur(c.value)}</div><div style="font-size:15px;line-height:21px"><span class="b ${g >= 0 ? 'green' : 'amber'}">${signed(g)} · ${g >= 0 ? '+' : ''}${pct(g / c.invested)}</span> <span class="dim">on ${eur(c.invested)} put in</span></div></div>
<section class="card" style="gap:14px">${alloc(`PEA ${eur(c.pea)} · ${pct(c.pea / c.value)}`, `Crypto ${eur(c.crypto)} · ${pct(c.crypto / c.value)}`, [[c.pea, '#63d2ff'], [c.crypto, '#ffb340']], c.peaTarget, '#63d2ff', '#ffb340')}
${alloc(`BTC ${eur(c.btc)} · ${pct(c.btc / pair)}`, `AVAX ${eur(c.avax)} · ${pct(c.avax / pair)}`, [[c.btc, '#ffb340'], [c.avax, '#ff8f8f']], c.btcTarget, '#ffb340', '#ff8f8f')}
<p class="s13 dim">Not counted above: ${eur(c.vesting)} vesting or locked.</p></section>
<section class="card"><div class="row"><h2>AVAX kill-switch</h2><span class="s14 b ${ok ? 'green' : 'amber'}">${ok ? 'Fine' : 'Triggered'}, at ${pct(c.kill)}</span></div>
<div class="bar"><i style="left:0;width:${Math.min(100, Math.max(0, c.kill * 100))}%;background:${ok ? '#30d158' : '#ffb340'}"></i><b style="left:${c.trigger * 100}%"></b></div><p class="s13 dim" style="text-align:center">triggers at ${pct(c.trigger)} of the reference</p></section>${growth(c, 'At 65')}`;
}

function familyView() {
  const k = data.kids;
  if (k.error) return head('Children') + broken('Children', k.error);
  child = Math.min(child, k.list.length - 1);
  const x = k.list[child], g = x.value - x.paid, inv = x.etf + x.btc + x.cash;
  const line = (a, b) => `<li class="row"><span class="mid">${esc(a)}</span><span class="b">${b}</span></li>`;
  return head(x.name) + (k.list.length > 1 ? `<div class="seg">${k.list.map((c, i) => `<button data-do="child" data-i="${i}" aria-pressed="${i === child}">${esc(c.name)}</button>`).join('')}</div>` : '') +
`<div><div class="big">${eur(x.value)}</div><div style="font-size:15px;line-height:21px"><span class="b ${g >= 0 ? 'green' : 'amber'}">${signed(g)} · ${g >= 0 ? '+' : ''}${pct(x.paid ? g / x.paid : 0, 1)}</span> <span class="dim">on ${eur(x.paid)} paid in</span></div></div>
<section class="card">${alloc(`ETFs ${eur(x.etf)} · ${pct(x.etf / inv)}`, `Bitcoin ${eur(x.btc)} · ${pct(x.btc / inv)}`, [[x.etf, '#63d2ff'], [x.btc, '#ffb340'], [x.cash, '#8c8c94']], x.etfTarget, '#63d2ff', '#ffb340')}${x.cash > 0.5 ? `<p class="s13 dim">Grey: ${eur(x.cash)} in cash, waiting for the next purchase.</p>` : ''}</section>
<section class="card"><div class="row"><h2>Next deposit</h2><span class="s14 dim">${eur(x.deposit)}${x.cash > 0.5 ? ' + ' + eur(x.cash) + ' cash' : ''}</span></div><ul style="gap:8px">${line('Bitcoin', eur(x.toBtc, 2))}${line('DCAM' + (x.parts ? `, ${x.parts} parts at ${eur(x.toEtf / x.parts, 2)}` : ''), eur(x.toEtf, 2))}${line('Stays in cash', eur(x.left, 2))}</ul></section>${growth(x, 'At 18')}`;
}

function setupView() {
  return `<div style="padding-top:8vh;display:flex;flex-direction:column;gap:20px"><div style="display:flex;flex-direction:column;gap:8px"><h1>Connect your sheets</h1><p class="mid">Paste the two lines from your Google script. They stay on this phone.</p></div>
<form id="connect"><label>Script address<input name="url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://script.google.com/…/exec" required></label>
<label>Private key<input name="key" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
<p class="err" role="alert" hidden></p><button class="cta" type="submit" style="justify-content:center">Connect</button></form>
<button class="plain" data-do="demo">Look around with sample figures</button>${data ? '<button class="plain" data-do="back">Back</button>' : ''}</div>`;
}

/* ---------- navigation ---------- */
const TABS = [['home', 'Home', home], ['month', 'Month', monthView], ['add', 'Add', addView], ['invested', 'Invested', investedView], ['family', '', familyView]];
let shown = '', settingUp = !link;

function draw() {
  const v = $('#view'), nav = $('#tabs');
  if (settingUp || (!data && !link)) {
    nav.hidden = true; v.className = 'bare'; v.innerHTML = setupView(); shown = 'setup'; return;
  }
  if (!data) {
    nav.hidden = true; v.className = 'bare';
    v.innerHTML = `<div class="head"><h1>Finance</h1></div>${problem ? notice() + '<button class="plain" data-do="setup">Change the connection</button>' : '<p class="mid" role="status">Reading your sheets…</p>'}`;
    return;
  }
  const tab = TABS.find((t) => '#' + t[0] === location.hash) || TABS[0];
  v.className = '';
  try { v.innerHTML = tab[2](); }
  catch (e) { v.innerHTML = head(tab[1] || kidsName()) + broken('This screen', e.message); }
  nav.hidden = false;
  nav.innerHTML = TABS.map((t) => `<a href="#${t[0]}"${t === tab ? ' aria-current="page"' : ''}>${icon(t[0], 25)}${esc(t[1] || kidsName())}</a>`).join('');
  if (shown !== tab[0]) window.scrollTo(0, 0);
  shown = tab[0];
}

/* ---------- talking to the script ---------- */
const URL_OK = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

async function ask(c) {
  if (navigator.onLine === false) throw new Error('offline');
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45000);
  let text;
  try {
    // sent as plain text on purpose: Google's script servers don't accept the browser's extra check for JSON
    const r = await fetch(c.url, { method: 'POST', body: JSON.stringify({ key: c.key }), credentials: 'omit', redirect: 'follow', signal: stop.signal });
    text = await r.text();
  } catch { throw new Error('net'); } finally { clearTimeout(timer); }
  let o;
  try { o = JSON.parse(text); } catch { throw new Error('html'); }
  if (!o || !o.ok) throw new Error(o && o.error === 'key' ? 'key' : 'html');
  return o;
}
const SAY = {
  offline: 'You’re offline. These are the last figures.', net: 'Google didn’t answer. These are the last figures.',
  key: 'The key was refused. Connect again with the new one.', html: 'The script gave an unexpected answer. Check that it is still deployed.'
};

async function refresh() {
  if (demo || !link || busy) return;
  busy = true; draw();
  const mine = link;
  try {
    const o = await ask(mine);
    if (link === mine && !demo) { data = o; problem = ''; store.set('data', o); }
  } catch (e) {
    if (link === mine) problem = data || (e.message !== 'offline' && e.message !== 'net') ? SAY[e.message] : e.message === 'offline' ? 'You’re offline.' : 'Google didn’t answer.';
  }
  busy = false; draw();
}
const stale = (ms) => !data || Date.now() - new Date(data.at).getTime() > ms;

/* ---------- actions ---------- */
const DO = {
  refresh,
  prev() { month -= span === 'year' ? 12 : 1; draw(); }, next() { month += span === 'year' ? 12 : 1; draw(); },
  span(el) { span = el.dataset.i; draw(); },
  open(el) { month = +el.dataset.i; span = 'month'; draw(); window.scrollTo(0, 0); },
  group(el) { openGroup(+el.dataset.i); }, close() { $('#sheet').close(); },
  child(el) { child = +el.dataset.i; draw(); },
  demo() { demo = true; settingUp = false; problem = ''; data = window.sampleData(); month = null; location.hash = '#home'; draw(); },
  setup() { settingUp = true; if (demo) { demo = false; data = link ? store.get('data') : null; } problem = ''; draw(); window.scrollTo(0, 0); },
  back() { settingUp = false; draw(); },
  forget() {
    const box = $('#sheet');
    box.innerHTML = '<div class="inner"><div style="padding-top:12px;display:flex;flex-direction:column;gap:6px"><h1 style="font-size:22px;line-height:28px">Disconnect this phone?</h1><p class="mid">The key and the saved figures are removed from here. Your sheets don’t change.</p></div><button class="cta" style="justify-content:center;background:var(--amber);color:#2b1a00" data-do="forgetNow">Disconnect</button><button class="plain" data-do="close">Keep it</button></div>';
    box.showModal();
  },
  forgetNow() { $('#sheet').close(); store.del('link'); store.del('data'); link = null; data = null; problem = ''; settingUp = true; draw(); }
};
document.addEventListener('click', (e) => {
  if (e.target === $('#sheet')) { $('#sheet').close(); return; }
  const a = e.target.closest('[data-form]');
  if (a) { if (demo) e.preventDefault(); wantFresh = true; return; }
  const el = e.target.closest('[data-do]');
  if (el && !el.disabled) DO[el.dataset.do](el);
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, err = $('.err', f), b = $('button', f), c = { url: f.url.value.trim(), key: f.key.value.trim() };
  const fail = (m) => { err.textContent = m; err.hidden = false; b.disabled = false; b.textContent = 'Connect'; };
  err.hidden = true;
  if (!URL_OK.test(c.url)) return fail('That isn’t the script’s address. It starts with https://script.google.com/macros/s/ and ends with /exec.');
  b.disabled = true; b.textContent = 'Connecting…';
  try {
    const o = await ask(c);
    link = c; data = o; demo = false; settingUp = false; problem = ''; month = null;
    store.set('link', c); store.set('data', o); location.hash = '#home'; draw();
  } catch (x) {
    fail({ key: 'The key was refused. Copy the whole line, or run newKey again.', offline: 'You’re offline.', net: 'Google didn’t answer. Check the address and that “Who has access” is set to Anyone.', html: 'The address works, but the script didn’t answer as expected. Check that “Who has access” is set to Anyone.' }[x.message]);
  }
});
window.addEventListener('hashchange', () => { if ($('#sheet').open) $('#sheet').close(); draw(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || settingUp) return;
  if (wantFresh || stale(5 * 60000)) { wantFresh = false; refresh(); } else draw();
});

draw();
if (link) refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
