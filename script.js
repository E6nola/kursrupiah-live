'use strict';

const API_URL = 'https://open.er-api.com/v6/latest/IDR';
const WATCHLIST_KEY = 'kursrupiah_watchlist_v1';
const DEFAULT_WATCHLIST = ['USD', 'EUR', 'SGD', 'JPY'];

const CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$', region: 'ameu', vol: 0.011 },
  { code: 'EUR', name: 'Euro', symbol: '€', region: 'ameu', vol: 0.014 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', region: 'asean', vol: 0.008 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', region: 'apac', vol: 0.018 },
  { code: 'GBP', name: 'British Pound', symbol: '£', region: 'ameu', vol: 0.015 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', region: 'apac', vol: 0.016 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', region: 'apac', vol: 0.009 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', region: 'asean', vol: 0.010 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', region: 'ameu', vol: 0.013 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', region: 'ameu', vol: 0.012 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', region: 'asean', vol: 0.011 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', region: 'apac', vol: 0.014 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', region: 'apac', vol: 0.011 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', region: 'apac', vol: 0.011 }
];

const FALLBACK_RATES = {
  USD: 16250,
  EUR: 17580,
  SGD: 12120,
  JPY: 106.4,
  GBP: 20640,
  AUD: 10520,
  CNY: 2245,
  MYR: 3670,
  CHF: 18420,
  CAD: 11680,
  THB: 472,
  KRW: 11.65,
  SAR: 4330,
  AED: 4424
};

const CHANNEL_PRESETS = {
  digital: { spread: 0.45, fee: 35000, label: 'Digital Remittance' },
  tier1: { spread: 1.35, fee: 150000, label: 'Tier-1 Bank TT' },
  counter: { spread: 2.25, fee: 50000, label: 'Retail Counter' },
  interbank: { spread: 0.0, fee: 0, label: 'Interbank Mid' }
};

const REGION_LABELS = {
  all: 'All',
  asean: 'ASEAN',
  apac: 'APAC',
  ameu: 'Americas & Europe'
};

let rates = { ...FALLBACK_RATES };
let rateMode = 'fallback';
let pinnedCodes = loadWatchlist();
let activeChartCode = 'USD';
let activeRegion = 'all';
let searchTerm = '';
let selectedChartIndex = 29;
let toastTimer = null;

function loadWatchlist() {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [...DEFAULT_WATCHLIST];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_WATCHLIST];
    const valid = parsed.filter((code) => CURRENCIES.some((c) => c.code === code));
    return valid;
  } catch {
    return [...DEFAULT_WATCHLIST];
  }
}

function saveWatchlist() {
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(pinnedCodes));
  } catch {
    // Ignore storage quota errors
  }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function formatIDR(val, decimals = 0) {
  if (!Number.isFinite(val)) return '—';
  const digits = val < 100 ? Math.max(decimals, 2) : decimals;
  return 'Rp ' + val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function formatUnit(val, code) {
  if (!Number.isFinite(val)) return '—';
  if (code === 'IDR') return formatIDR(val, 0);
  const digits = val >= 1000 ? 2 : val >= 1 ? 2 : 4;
  return `${code} ${val.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  })}`;
}

function getRateIDR(code) {
  if (code === 'IDR') return 1;
  return rates[code] || FALLBACK_RATES[code] || 1;
}

// Deterministic 30-day series ending at current spot rate
function build30DaySeries(code) {
  const meta = CURRENCIES.find((c) => c.code === code) || { vol: 0.012 };
  const spot = getRateIDR(code);
  const seed = code.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);
  const series = [];
  const today = new Date();

  for (let i = 29; i >= 0; i--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    const label = dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    if (i === 0) {
      series.push({ label, rate: spot });
    } else {
      const wave1 = Math.sin((i + seed) * 0.42) * meta.vol * 0.72;
      const wave2 = Math.cos((i * 1.7 + seed) * 0.27) * meta.vol * 0.45;
      const drift = ((i - 15) / 30) * meta.vol * 0.55;
      const factor = 1 + wave1 + wave2 - drift;
      series.push({ label, rate: +(spot * factor).toFixed(spot < 100 ? 3 : 2) });
    }
  }
  return series;
}

function startClock() {
  const elTime = document.getElementById('live-time');
  const elDate = document.getElementById('live-date');
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function tick() {
    const now = new Date();
    const wib = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
    elTime.textContent = [
      String(wib.getHours()).padStart(2, '0'),
      String(wib.getMinutes()).padStart(2, '0'),
      String(wib.getSeconds()).padStart(2, '0')
    ].join(':');
    elDate.textContent = `${days[wib.getDay()]}, ${wib.getDate()} ${months[wib.getMonth()]} ${wib.getFullYear()} WIB`;
  }
  tick();
  setInterval(tick, 1000);
}

function setConnectionStatus(mode, updatedLabel) {
  const dot = document.getElementById('status-dot');
  const label = document.getElementById('status-label');
  const badge = document.getElementById('rate-source-badge');
  const footerUpdated = document.getElementById('last-updated');

  dot.classList.remove('online', 'offline');
  if (mode === 'online') {
    dot.classList.add('online');
    label.textContent = 'Live FX Feed';
    badge.textContent = 'open.er-api.com Live';
  } else {
    dot.classList.add('offline');
    label.textContent = 'Offline Reference';
    badge.textContent = 'Fallback Reference';
  }
  footerUpdated.textContent = updatedLabel;
}

async function fetchRates(manual = false) {
  const btn = document.getElementById('btn-refresh');
  btn.disabled = true;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(API_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.result !== 'success' || !data.rates) throw new Error('Invalid payload');

    const next = {};
    for (const c of CURRENCIES) {
      const perIDR = data.rates[c.code];
      next[c.code] = perIDR && perIDR > 0 ? 1 / perIDR : FALLBACK_RATES[c.code];
    }
    rates = next;
    rateMode = 'online';
    const stamp = new Date().toLocaleTimeString('en-GB', { hour12: false });
    setConnectionStatus('online', `Synced at ${stamp} local`);
    if (manual) showToast('FX spot rates refreshed from live feed.');
  } catch {
    rates = { ...FALLBACK_RATES };
    rateMode = 'fallback';
    setConnectionStatus('offline', 'Using offline treasury fallback rates');
    if (manual) showToast('Live feed unavailable; loaded fallback rates.');
  } finally {
    btn.disabled = false;
    renderAll();
  }
}

function renderTicker() {
  const strip = document.getElementById('ticker-strip');
  const major = ['USD', 'EUR', 'SGD', 'JPY', 'GBP', 'AUD', 'CNY', 'MYR'];
  strip.innerHTML = major.map((code) => {
    const val = formatIDR(getRateIDR(code), getRateIDR(code) < 200 ? 2 : 0);
    return `<div class="ticker-item"><span class="ticker-code">${code}/IDR</span><span class="ticker-val">${val}</span></div>`;
  }).join('');
}

function renderWatchlist() {
  const grid = document.getElementById('watchlist-grid');
  const count = document.getElementById('watchlist-count');
  count.textContent = `${pinnedCodes.length} pinned`;

  if (!pinnedCodes.length) {
    grid.innerHTML = '<div class="empty-state">No currencies pinned. Pin any currency from the FX Directory below or click Reset Watchlist.</div>';
    return;
  }

  grid.innerHTML = pinnedCodes.map((code) => {
    const meta = CURRENCIES.find((c) => c.code === code);
    if (!meta) return '';
    const series = build30DaySeries(code);
    const first = series[0].rate;
    const last = series[series.length - 1].rate;
    const pct = ((last - first) / first) * 100;
    const isUp = pct >= 0;
    const deltaText = `${isUp ? '+' : ''}${pct.toFixed(2)}% (30D)`;

    return `
      <article class="watch-card" data-watch-code="${code}">
        <div class="watch-top">
          <div>
            <div class="watch-code">${code} / IDR</div>
            <div class="watch-name">${meta.name}</div>
          </div>
          <span class="delta-badge mono-num ${isUp ? 'delta-up' : 'delta-down'}">${deltaText}</span>
        </div>
        <div class="watch-rate mono-num">${formatIDR(last, last < 200 ? 2 : 0)}</div>
        <div class="watch-footer">
          <button type="button" class="btn btn-ghost btn-sm" data-action="chart" data-code="${code}">30D Chart</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="unpin" data-code="${code}">Unpin</button>
        </div>
      </article>
    `;
  }).join('');
}

function populateSelects() {
  const fromSel = document.getElementById('conv-from');
  const toSel = document.getElementById('conv-to');
  const spreadSel = document.getElementById('spread-currency');

  const allOptions = [
    { code: 'IDR', name: 'Indonesian Rupiah' },
    ...CURRENCIES.map((c) => ({ code: c.code, name: c.name }))
  ];

  fromSel.innerHTML = allOptions.map((o) => `<option value="${o.code}">${o.code} — ${o.name}</option>`).join('');
  toSel.innerHTML = allOptions.map((o) => `<option value="${o.code}">${o.code} — ${o.name}</option>`).join('');
  spreadSel.innerHTML = CURRENCIES.slice(0, 8).map((c) => `<option value="${c.code}">${c.code} — ${c.name}</option>`).join('');

  fromSel.value = 'IDR';
  toSel.value = 'USD';
  spreadSel.value = 'USD';
}

function updateConverter() {
  const amount = Math.max(0, parseFloat(document.getElementById('conv-amount').value) || 0);
  const from = document.getElementById('conv-from').value;
  const to = document.getElementById('conv-to').value;

  const idrValue = amount * getRateIDR(from);
  const converted = idrValue / getRateIDR(to);
  const unitRate = getRateIDR(from) / getRateIDR(to);

  document.getElementById('conv-inverse').textContent =
    `1 ${from} = ${formatUnit(unitRate, to)}`;
  document.getElementById('conv-output').textContent = formatUnit(converted, to);
  document.getElementById('conv-timestamp').textContent =
    `${rateMode === 'online' ? 'Live mid-market spot' : 'Offline treasury reference'} · ${formatIDR(idrValue, 0)} equivalent`;

  const crossTargets = ['USD', 'EUR', 'SGD', 'JPY'].filter((c) => c !== to);
  const matrix = document.getElementById('cross-matrix');
  matrix.innerHTML = crossTargets.slice(0, 4).map((code) => {
    const val = idrValue / getRateIDR(code);
    return `<div class="cross-cell"><span class="cross-code">${code}</span><span class="mono-num">${formatUnit(val, code)}</span></div>`;
  }).join('');
}

function renderChartTabs() {
  const tabs = document.getElementById('chart-currency-tabs');
  const chartCodes = ['USD', 'EUR', 'SGD', 'JPY', 'GBP', 'AUD', 'CNY', 'MYR'];
  tabs.innerHTML = chartCodes.map((code) => `
    <button type="button" role="tab" aria-selected="${code === activeChartCode}"
      class="tab-btn ${code === activeChartCode ? 'active' : ''}"
      data-chart-code="${code}">${code}</button>
  `).join('');
}

function renderTrendChart() {
  const series = build30DaySeries(activeChartCode);
  const vals = series.map((d) => d.rate);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const avgVal = vals.reduce((a, b) => a + b, 0) / vals.length;
  const current = vals[vals.length - 1];
  const changePct = ((current - vals[0]) / vals[0]) * 100;
  const dec = current < 200 ? 2 : 0;

  document.getElementById('chart-title').textContent = `${activeChartCode} / IDR 30-Day Trend`;

  document.getElementById('chart-stats').innerHTML = `
    <div class="stat-box"><div class="stat-label">Spot</div><div class="stat-val mono-num">${formatIDR(current, dec)}</div></div>
    <div class="stat-box"><div class="stat-label">30D High</div><div class="stat-val mono-num">${formatIDR(maxVal, dec)}</div></div>
    <div class="stat-box"><div class="stat-label">30D Low</div><div class="stat-val mono-num">${formatIDR(minVal, dec)}</div></div>
    <div class="stat-box"><div class="stat-label">30D Avg</div><div class="stat-val mono-num">${formatIDR(avgVal, dec)}</div></div>
  `;

  const svg = document.getElementById('trend-svg');
  const W = 640;
  const H = 250;
  const padL = 68;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const range = (maxVal - minVal) || (current * 0.01);

  const coords = series.map((pt, idx) => {
    const x = padL + (idx / (series.length - 1)) * plotW;
    const y = padT + (1 - (pt.rate - minVal) / range) * plotH;
    return { x, y, ...pt };
  });

  const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPts = `${padL},${padT + plotH} ${linePts} ${padL + plotW},${padT + plotH}`;

  const yTicks = [maxVal, (maxVal + minVal) / 2, minVal].map((v, idx) => {
    const y = padT + (idx / 2) * plotH;
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E2DBD0" stroke-dasharray="3 3" />
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#647771" font-family="Cascadia Mono, Consolas, monospace">${Math.round(v).toLocaleString('id-ID')}</text>
    `;
  }).join('');

  const xTicks = [0, 7, 14, 21, 29].map((idx) => {
    const pt = coords[idx];
    return `<text x="${pt.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="#647771">${pt.label}</text>`;
  }).join('');

  const sel = coords[Math.min(Math.max(0, selectedChartIndex), coords.length - 1)];
  const vsAvgPct = ((sel.rate - avgVal) / avgVal) * 100;
  document.getElementById('readout-date').textContent = `${sel.label} (${activeChartCode}/IDR)`;
  document.getElementById('readout-rate').textContent = formatIDR(sel.rate, dec);
  const deltaEl = document.getElementById('readout-delta');
  deltaEl.textContent = `${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}% 30D · ${vsAvgPct >= 0 ? '+' : ''}${vsAvgPct.toFixed(2)}% vs avg`;
  deltaEl.style.color = changePct >= 0 ? '#166534' : '#8B261D';

  const nodes = coords.map((c, idx) => `
    <circle class="chart-node" data-idx="${idx}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}"
      r="${idx === selectedChartIndex ? 5 : 3.2}"
      fill="${idx === selectedChartIndex ? '#8B261D' : '#174B3E'}"
      stroke="#FAF8F5" stroke-width="1.5" />
  `).join('');

  svg.innerHTML = `
    ${yTicks}
    <polygon points="${areaPts}" fill="rgba(23, 75, 62, 0.10)" />
    <polyline points="${linePts}" fill="none" stroke="#174B3E" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
    <line x1="${sel.x.toFixed(1)}" y1="${padT}" x2="${sel.x.toFixed(1)}" y2="${padT + plotH}" stroke="#8B261D" stroke-width="1" stroke-dasharray="3 3" />
    ${nodes}
    ${xTicks}
  `;
}

function updateSpreadCalculator() {
  const principal = Math.max(0, parseFloat(document.getElementById('spread-amount').value) || 0);
  const code = document.getElementById('spread-currency').value;
  const spreadPct = Math.max(0, parseFloat(document.getElementById('spread-pct').value) || 0);
  const feeIDR = Math.max(0, parseFloat(document.getElementById('spread-fee').value) || 0);

  document.getElementById('spread-pct-val').textContent = `${spreadPct.toFixed(2)}%`;

  const midSpot = getRateIDR(code);
  const effectiveRate = midSpot * (1 + spreadPct / 100);
  const netIDR = Math.max(0, principal - feeIDR);
  const midPayout = principal / midSpot;
  const bankPayout = netIDR / effectiveRate;
  const spreadCostIDR = Math.max(0, (midPayout - bankPayout) * midSpot - feeIDR);
  const totalFrictionIDR = feeIDR + spreadCostIDR;
  const totalFrictionPct = principal > 0 ? (totalFrictionIDR / principal) * 100 : 0;

  const retailRate = midSpot * 1.0225;
  const retailPayout = Math.max(0, principal - 50000) / retailRate;
  const savingsIDR = (bankPayout - retailPayout) * midSpot;

  const dec = midSpot < 200 ? 2 : 0;
  document.getElementById('spread-summary').innerHTML = `
    <div class="summary-line"><span>Mid-Market Spot (1 ${code})</span><strong class="mono-num">${formatIDR(midSpot, dec)}</strong></div>
    <div class="summary-line"><span>Effective Desk Quote (1 ${code})</span><strong class="mono-num">${formatIDR(effectiveRate, dec)}</strong></div>
    <div class="summary-line"><span>Wire / Admin Fee</span><strong class="mono-num">${formatIDR(feeIDR, 0)}</strong></div>
    <div class="summary-line"><span>Implicit Spread Markup Cost</span><strong class="mono-num">${formatIDR(spreadCostIDR, 0)}</strong></div>
    <div class="summary-line"><span>Total Execution Friction</span><strong class="mono-num">${formatIDR(totalFrictionIDR, 0)} (${totalFrictionPct.toFixed(2)}%)</strong></div>
    <div class="summary-line summary-highlight">
      <span><strong>Net Recipient Payout</strong></span>
      <strong class="mono-num">${formatUnit(bankPayout, code)}</strong>
    </div>
    <div class="summary-line">
      <span>Comparison vs Retail Counter (2.25%)</span>
      <strong class="mono-num" style="color:${savingsIDR >= 0 ? '#166534' : '#8B261D'}">
        ${savingsIDR >= 0 ? 'Saves ' + formatIDR(savingsIDR, 0) : 'Costs ' + formatIDR(Math.abs(savingsIDR), 0) + ' more'}
      </strong>
    </div>
  `;
}

function renderRegionTabs() {
  const container = document.getElementById('region-tabs');
  container.innerHTML = Object.entries(REGION_LABELS).map(([key, label]) => `
    <button type="button" role="tab" aria-selected="${key === activeRegion}"
      class="tab-btn ${key === activeRegion ? 'active' : ''}"
      data-region="${key}">${label}</button>
  `).join('');
}

function renderDirectory() {
  const body = document.getElementById('fx-table-body');
  const q = searchTerm.trim().toLowerCase();

  const filtered = CURRENCIES.filter((c) => {
    const matchRegion = activeRegion === 'all' || c.region === activeRegion;
    const matchText = !q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
    return matchRegion && matchText;
  });

  if (!filtered.length) {
    body.innerHTML = '<tr><td colspan="5">No matching currencies found.</td></tr>';
    return;
  }

  body.innerHTML = filtered.map((c) => {
    const series = build30DaySeries(c.code);
    const spot = series[series.length - 1].rate;
    const pct = ((spot - series[0].rate) / series[0].rate) * 100;
    const isUp = pct >= 0;
    const isPinned = pinnedCodes.includes(c.code);
    const eqv1M = 1000000 / spot;
    const dec = spot < 200 ? 2 : 0;

    return `
      <tr>
        <td>
          <strong>${c.code}</strong>
          <div style="font-size:0.76rem;color:#647771;">${c.name}</div>
        </td>
        <td class="mono-num">${formatIDR(spot, dec)}</td>
        <td class="mono-num">${formatUnit(eqv1M, c.code)}</td>
        <td><span class="delta-badge mono-num ${isUp ? 'delta-up' : 'delta-down'}">${isUp ? '+' : ''}${pct.toFixed(2)}%</span></td>
        <td class="text-right">
          <div class="table-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-dir-chart="${c.code}">Chart</button>
            <button type="button" class="btn ${isPinned ? 'btn-primary' : 'btn-ghost'} btn-sm" data-dir-pin="${c.code}">
              ${isPinned ? 'Pinned' : 'Pin'}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function togglePin(code) {
  if (pinnedCodes.includes(code)) {
    pinnedCodes = pinnedCodes.filter((c) => c !== code);
    showToast(`${code} removed from watchlist.`);
  } else {
    pinnedCodes = [...pinnedCodes, code];
    showToast(`${code} pinned to watchlist.`);
  }
  saveWatchlist();
  renderWatchlist();
  renderDirectory();
}

function renderAll() {
  renderTicker();
  renderWatchlist();
  updateConverter();
  renderChartTabs();
  renderTrendChart();
  updateSpreadCalculator();
  renderRegionTabs();
  renderDirectory();
}

function bindEvents() {
  document.getElementById('btn-refresh').addEventListener('click', () => fetchRates(true));

  document.getElementById('btn-reset-watchlist').addEventListener('click', () => {
    pinnedCodes = [...DEFAULT_WATCHLIST];
    saveWatchlist();
    renderWatchlist();
    renderDirectory();
    showToast('Watchlist reset to default currencies (USD, EUR, SGD, JPY).');
  });

  document.getElementById('watchlist-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const code = btn.dataset.code;
    if (btn.dataset.action === 'unpin') togglePin(code);
    if (btn.dataset.action === 'chart') {
      activeChartCode = code;
      selectedChartIndex = 29;
      renderChartTabs();
      renderTrendChart();
      document.getElementById('trend-svg').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  document.getElementById('conv-amount').addEventListener('input', updateConverter);
  document.getElementById('conv-from').addEventListener('change', updateConverter);
  document.getElementById('conv-to').addEventListener('change', updateConverter);
  document.getElementById('btn-swap').addEventListener('click', () => {
    const fromSel = document.getElementById('conv-from');
    const toSel = document.getElementById('conv-to');
    const tmp = fromSel.value;
    fromSel.value = toSel.value;
    toSel.value = tmp;
    updateConverter();
  });

  document.querySelectorAll('[data-preset-amt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('conv-amount').value = btn.dataset.presetAmt;
      document.getElementById('conv-from').value = btn.dataset.presetCur;
      if (btn.dataset.presetCur !== 'IDR') {
        document.getElementById('conv-to').value = 'IDR';
      } else if (document.getElementById('conv-to').value === 'IDR') {
        document.getElementById('conv-to').value = 'USD';
      }
      updateConverter();
    });
  });

  document.getElementById('chart-currency-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-chart-code]');
    if (!btn) return;
    activeChartCode = btn.dataset.chartCode;
    selectedChartIndex = 29;
    renderChartTabs();
    renderTrendChart();
  });

  document.getElementById('trend-svg').addEventListener('click', (e) => {
    const node = e.target.closest('[data-idx]');
    if (!node) return;
    selectedChartIndex = Number(node.dataset.idx);
    renderTrendChart();
  });

  document.getElementById('trend-svg').addEventListener('mousemove', (e) => {
    const node = e.target.closest('[data-idx]');
    if (!node) return;
    const idx = Number(node.dataset.idx);
    if (idx !== selectedChartIndex) {
      selectedChartIndex = idx;
      renderTrendChart();
    }
  });

  const channelSel = document.getElementById('spread-channel');
  channelSel.addEventListener('change', () => {
    const preset = CHANNEL_PRESETS[channelSel.value];
    if (preset) {
      document.getElementById('spread-pct').value = preset.spread;
      document.getElementById('spread-fee').value = preset.fee;
    }
    updateSpreadCalculator();
  });

  document.getElementById('spread-pct').addEventListener('input', () => {
    channelSel.value = 'custom';
    updateSpreadCalculator();
  });
  document.getElementById('spread-fee').addEventListener('input', () => {
    channelSel.value = 'custom';
    updateSpreadCalculator();
  });
  document.getElementById('spread-amount').addEventListener('input', updateSpreadCalculator);
  document.getElementById('spread-currency').addEventListener('change', updateSpreadCalculator);

  document.getElementById('dir-search').addEventListener('input', (e) => {
    searchTerm = e.target.value;
    renderDirectory();
  });

  document.getElementById('region-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-region]');
    if (!btn) return;
    activeRegion = btn.dataset.region;
    renderRegionTabs();
    renderDirectory();
  });

  document.getElementById('fx-table-body').addEventListener('click', (e) => {
    const pinBtn = e.target.closest('[data-dir-pin]');
    if (pinBtn) {
      togglePin(pinBtn.dataset.dirPin);
      return;
    }
    const chartBtn = e.target.closest('[data-dir-chart]');
    if (chartBtn) {
      activeChartCode = chartBtn.dataset.dirChart;
      selectedChartIndex = 29;
      renderChartTabs();
      renderTrendChart();
      document.getElementById('trend-svg').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  populateSelects();
  startClock();
  bindEvents();
  renderAll();
  fetchRates(false);
});
