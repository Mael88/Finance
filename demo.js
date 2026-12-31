'use strict';
/* Invented figures, used only for "Look around with sample figures". */
window.sampleData = function () {
  const t = new Date(), y = t.getFullYear(), m = t.getMonth() + 1, day = t.getDate();
  const serial = (yy, mm, d, h) => Date.UTC(yy, mm - 1, d, h || 12) / 864e5 + 25569;
  const list = [
    [1, 0, 'Affitto', 900, ''], [1, 0, 'Abbonamenti', 12.5, 'Music'], [2, 0, 'Assicurazioni e Utenze', 84, 'Electricity'],
    [3, 0, 'Spesa', 96.4, ''], [4, 0, 'Investimenti', 400, ''], [5, 0, 'Macchina', 58, 'Petrol'], [7, 0, 'Ristoranti', 46, 'Pizza'],
    [9, 0, 'Spesa', 112.3, ''], [11, 0, 'Guilt-free', 25, 'Cinema'], [13, 0, 'Salute', 30, ''], [15, 0, 'Spesa', 88.9, ''],
    [17, 0, 'Regali', 60, 'Birthday'], [18, 0, 'Bambino', 74, 'Shoes'], [20, 0, 'Spesa', 104.2, ''], [22, 0, 'Ristoranti', 71, ''],
    [24, 0, 'Vacanze', 260, 'Train'], [26, 0, 'Spesa', 93.1, ''], [28, 1, 'Stipendio fisso', 3000, '']
  ];
  const moves = [];
  for (let back = 3; back >= 0; back--) {
    const d = new Date(y, m - 1 - back, 1), yy = d.getFullYear(), mm = d.getMonth() + 1;
    list.forEach(([n, inc, cat, amount, note], i) => {
      if (back === 0 && n > day) return;
      moves.push([serial(yy, mm, n, 9 + i % 9), yy, mm, inc, cat, Math.round(amount * (1 + ((i * 7 + back * 5) % 11 - 5) / 50) * 100) / 100, note, '', 0]);
    });
  }
  moves.push([serial(y, m, 1, 8), y, m, 1, 'Stipendio fisso', 3000, '', '', 0]);
  const grow = (start, monthly, years, from) => {
    const rows = [];
    for (let i = 0; i <= years; i++) {
      const fv = (r) => { const q = r / 12, n = i * 12; return start * Math.pow(1 + q, n) + monthly * (Math.pow(1 + q, n) - 1) / q; };
      rows.push([from + i, start * 0.9 + monthly * 12 * i, fv(0.03), fv(0.05), fv(0.07)]);
    }
    return rows;
  };
  return {
    ok: true, v: 1, at: new Date().toISOString(),
    budget: {
      moves, years: [{ year: y, from: 1, income: 3000, fixed: 1000, living: 600, fun: 400, invest: 400, surprise: 80 }],
      paydays: new Array(12).fill(28),
      split: { month: '', items: [['Partner', 'half of the groceries', 300], ['Fixed costs', 'rent, bills, investments', 1900], ['Everyday account', 'fun and surprises', 800]], total: 3000 },
      bills: { month: 'Gennaio', list: [['Rent', 900, 1], ['Electricity', 84, 0], ['Internet', 25, 0], ['Music', 12.5, 1]] }, form: '',
      goals: { list: [['Bike', 450, 1200, serial(y + 1, 6, 30)], ['Holiday', 1500, 1500, serial(y, 12, 31)]], fund: { saved: 6400, months: 6, month: 1600 }, note: '' }
    },
    crypto: { value: 12000, invested: 10000, pea: 9600, crypto: 2400, peaTarget: 0.9, btc: 1500, avax: 700, btcTarget: 0.8, vesting: 500, kill: 0.92, trigger: 0.5, rates: [0.03, 0.05, 0.07], inflation: 0.02, nominal: true, months: 300, chart: grow(12000, 400, 25, y), form: '' },
    kids: { list: [{ name: 'Sample', value: 1050, btc: 200, etf: 800, cash: 50, paid: 1000, btcTarget: 0.2, etfTarget: 0.8, deposit: 50, toBtc: 20, parts: 12, toEtf: 72, left: 8, rates: [0.03, 0.05, 0.07], inflation: 0.02, nominal: true, months: 192, chart: grow(1050, 50, 16, y) }], form: '' }
  };
};
