'use strict';

const API_URL = 'https://open.er-api.com/v6/latest/IDR';
const WATCHLIST_KEY = 'kursrupiah_watchlist_v1';
const DEFAULT_WATCHLIST = ['USD', 'EUR', 'SGD', 'JPY'];
const MAJOR_DISCS = ['USD', 'EUR', 'SGD', 'JPY', 'GBP', 'AUD', 'CNY', 'MYR'];

const CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$', region: 'ameu', vol: 0.011 },
  { code: 'EUR', name: 'Euro', symbol: 'EUR', region: 'ameu', vol: 0.014 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', region: 'asean', vol: 0.008 },
  { code: 'JPY', name: 'Japanese Yen', symbol: 'JPY', region: 'apac', vol: 0.018 },
  { code: 'GBP', name: 'British Pound', symbol: 'GBP', region: 'ameu', vol: 0.015 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', region: 'apac', vol: 0.016 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: 'CNY', region: 'apac', vol: 0.009 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', region: 'asean', vol: 0.010 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', region: 'ameu', vol: 0.013 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', region: 'ameu', vol: 0.012 },
  { code: 'THB', name: 'Thai Baht', symbol: 'THB', region: 'asean', vol: 0.011 },
  { code: 'KRW', name: 'South Korean Won', symbol: 'KRW', region: 'apac', vol: 0.014 },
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
let activeCode = 'USD';
let activeTimeframe = 30;
let activeRegion = 'all';
let searchTerm = '';
let selectedChartIndex = 29;
let toastTimer = null;
let lastQuoteText = '';

function loadWatchlist() {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [...DEFAULT_WATCHLIST];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_WATCHLIST];
    return parsed.filter((code) => CURRENCIES.some((c) => c.code === code));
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
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
}

function formatIDR(val, decimals = 0) {
  if (!Number.isFinite(val)) return '--';
  const digits = val < 100 ? Math.max(decimals, 2) : decimals;
  return 'Rp ' + val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function formatUnit(val, code) {
  if (!Number.isFinite(val)) return '--';
  if (code === 'IDR') return formatIDR(val, 0);
  const digits = val < 0.01 && val > 0 ? 6 : val >= 1 ? 2 : 4;
  return `${code} ${val.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  })}`;
}

function getRateIDR(code) {
  if (code === 'IDR') return 1;
  return rates[code] || FALLBACK_RATES[code] || 1;
}

function getCurrencyMeta(code) {
  return CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
}

// Deterministic 30-day series anchored smoothly to current spot rate, with 5-day SMA
function build30DaySeries(code) {
  const meta = getCurrencyMeta(code);
  const spot = getRateIDR(code);
  const seed = code.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);
  const series = [];
  const today = new Date();

  const offsetAt = (dayBack) => {
    const wave1 = Math.sin((dayBack + seed) * 0.42) * meta.vol * 0.72;
    const wave2 = Math.cos((dayBack * 1.7 + seed) * 0.27) * meta.vol * 0.45;
    const drift = ((dayBack - 15) / 30) * meta.vol * 0.55;
    return wave1 + wave2 - drift;
  };
  const baseOffset = offsetAt(0);

  for (let i = 29; i >= 0; i--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    const label = dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    const factor = i === 0 ? 1 : 1 + (offsetAt(i) - baseOffset);
    const rate = i === 0 ? spot : +(spot * factor).toFixed(spot < 100 ? 3 : 2);
    series.push({ label, rate });
  }

  return series.map((pt, idx) => {
    const start = Math.max(0, idx - 4);
    const slice = series.slice(start, idx + 1);
    const ma = slice.reduce((sum, item) => sum + item.rate, 0) / slice.length;
    return { ...pt, ma };
  });
}

function getActiveWindowSeries(code) {
  const full = build30DaySeries(code);
  return full.slice(full.length - activeTimeframe);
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

  dot.classList.remove('is-fallback', 'is-syncing');
  if (mode === 'syncing') {
    dot.classList.add('is-syncing');
    label.textContent = 'Syncing';
    badge.textContent = 'Syncing Spot';
  } else if (mode === 'online') {
    label.textContent = 'Live Feed';
    badge.textContent = 'open.er-api Live';
  } else {
    dot.classList.add('is-fallback');
    label.textContent = 'Offline Ref';
    badge.textContent = 'Fallback Ref';
  }
  footerUpdated.textContent = updatedLabel;
}

async function fetchRates(manual = false) {
  const btn = document.getElementById('btn-refresh');
  btn.disabled = true;
  btn.classList.add('is-loading');
  setConnectionStatus('syncing', 'Contacting IDR FX feed');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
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
    setConnectionStatus('online', `Synced ${stamp} local · open.er-api.com`);
    if (manual) showToast('FX spot rates updated from live feed.');
  } catch {
    rates = { ...FALLBACK_RATES };
    rateMode = 'fallback';
    setConnectionStatus('offline', 'Offline reference rates active');
    if (manual) showToast('Live feed unreachable; using fallback treasury rates.');
  } finally {
    btn.disabled = false;
    btn.classList.remove('is-loading');
    renderAll();
  }
}

function setActiveCurrency(code, scrollToChart = false) {
  if (!CURRENCIES.some((c) => c.code === code)) return;
  activeCode = code;
  selectedChartIndex = activeTimeframe - 1;
  renderCurrencyDiscs();
  renderFocalHero();
  renderTrendChart();
  renderWatchlist();
  renderDirectory();

  if (scrollToChart) {
    const hero = document.getElementById('focal-heading');
    if (hero) hero.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderCurrencyDiscs() {
  const wrap = document.getElementById('currency-discs');
  wrap.innerHTML = MAJOR_DISCS.map((code) => {
    const isActive = code === activeCode;
    return `
      <button type="button" role="tab"
        aria-selected="${isActive}"
        class="currency-disc ${isActive ? 'is-active' : ''}"
        data-disc-code="${code}">${code}</button>
    `;
  }).join('');
}

function renderFocalHero() {
  const meta = getCurrencyMeta(activeCode);
  const series = getActiveWindowSeries(activeCode);
  const vals = series.map((d) => d.rate);
  const current = vals[vals.length - 1];
  const first = vals[0];
  const high = Math.max(...vals);
  const low = Math.min(...vals);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const pct = ((current - first) / first) * 100;
  const isUp = pct >= 0;
  const dec = current < 200 ? 2 : 0;
  const eqv1M = 1000000 / current;
  const isPinned = pinnedCodes.includes(activeCode);

  document.getElementById('focal-heading').textContent = meta.name;
  document.getElementById('focal-pair-code').textContent = `${activeCode} / IDR`;
  document.getElementById('focal-rate').textContent = formatIDR(current, dec);

  const tagEl = document.getElementById('focal-tag');
  tagEl.textContent = `${activeCode} ${isUp ? '+' : ''}${pct.toFixed(2)}%`;
  tagEl.classList.toggle('is-down', !isUp);

  const pinBtn = document.getElementById('btn-focal-pin');
  pinBtn.textContent = isPinned ? 'Pinned' : 'Pin Pair';
  pinBtn.classList.toggle('btn-hairline--active', isPinned);
  pinBtn.setAttribute('aria-pressed', String(isPinned));

  document.getElementById('hero-metrics').innerHTML = `
    <div class="metric-cell">
      <span class="metric-label">${activeTimeframe}D High</span>
      <span class="metric-value tabular">${formatIDR(high, dec)}</span>
    </div>
    <div class="metric-cell">
      <span class="metric-label">${activeTimeframe}D Low</span>
      <span class="metric-value tabular">${formatIDR(low, dec)}</span>
    </div>
    <div class="metric-cell">
      <span class="metric-label">${activeTimeframe}D Avg</span>
      <span class="metric-value tabular">${formatIDR(avg, dec)}</span>
    </div>
    <div class="metric-cell">
      <span class="metric-label">1M IDR Eqv.</span>
      <span class="metric-value tabular">${formatUnit(eqv1M, activeCode)}</span>
    </div>
  `;
}

function renderTimeframeButtons() {
  document.querySelectorAll('#timeframe-discs [data-days]').forEach((btn) => {
    const days = Number(btn.dataset.days);
    btn.setAttribute('aria-pressed', String(days === activeTimeframe));
  });
}

function renderTrendChart() {
  const series = getActiveWindowSeries(activeCode);
  const vals = series.map((d) => d.rate);
  const maVals = series.map((d) => d.ma);
  const allVals = [...vals, ...maVals];
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const avgVal = vals.reduce((a, b) => a + b, 0) / vals.length;
  const current = vals[vals.length - 1];
  const changePct = ((current - vals[0]) / vals[0]) * 100;
  const dec = current < 200 ? 2 : 0;

  let peakIndex = 0;
  for (let i = 1; i < series.length; i++) {
    if (series[i].rate > series[peakIndex].rate) peakIndex = i;
  }

  selectedChartIndex = Math.min(Math.max(0, selectedChartIndex), series.length - 1);

  document.getElementById('chart-pair-sub').textContent = `${activeCode} / IDR · ${activeTimeframe}D`;

  const svg = document.getElementById('trend-svg');
  svg.setAttribute('aria-label', `${activeCode} to IDR ${activeTimeframe}-day exchange rate trajectory with 5-day moving average`);

  const W = 720;
  const H = 228;
  const padL = 74;
  const padR = 20;
  const padT = 16;
  const padB = 32;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const range = (maxVal - minVal) || (current * 0.01);

  const coords = series.map((pt, idx) => {
    const ratio = series.length > 1 ? idx / (series.length - 1) : 0;
    const x = padL + ratio * plotW;
    const y = padT + (1 - (pt.rate - minVal) / range) * plotH;
    const maY = padT + (1 - (pt.ma - minVal) / range) * plotH;
    return { x, y, maY, ...pt };
  });

  const spotPts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const maPts = coords.map((c) => `${c.x.toFixed(1)},${c.maY.toFixed(1)}`).join(' ');
  const areaPts = `${padL},${padT + plotH} ${spotPts} ${padL + plotW},${padT + plotH}`;

  const yTicks = [maxVal, (maxVal + minVal) / 2, minVal].map((v, idx) => {
    const y = padT + (idx / 2) * plotH;
    const formattedTick = v < 200
      ? v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : Math.round(v).toLocaleString('id-ID');
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#C6C8C2" stroke-width="1" />
      <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#636560" font-family="Jost, sans-serif">${formattedTick}</text>
    `;
  }).join('');

  const tickIndices = [...new Set([
    0,
    Math.round((series.length - 1) * 0.25),
    Math.round((series.length - 1) * 0.5),
    Math.round((series.length - 1) * 0.75),
    series.length - 1
  ])];

  const xTicks = tickIndices.map((idx) => {
    const pt = coords[idx];
    return `<text x="${pt.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#636560" font-family="Jost, sans-serif">${pt.label}</text>`;
  }).join('');

  const sel = coords[selectedChartIndex];
  const peak = coords[peakIndex];
  const vsAvgPct = ((sel.rate - avgVal) / avgVal) * 100;

  document.getElementById('readout-date').textContent = `${sel.label} · ${activeCode}/IDR`;
  document.getElementById('readout-rate').textContent = formatIDR(sel.rate, dec);
  const deltaEl = document.getElementById('readout-delta');
  const dirLabel = changePct >= 0 ? 'UP' : 'DOWN';
  deltaEl.textContent = `${dirLabel} ${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}% (${activeTimeframe}D) · ${vsAvgPct >= 0 ? '+' : ''}${vsAvgPct.toFixed(2)}% vs avg`;
  deltaEl.classList.toggle('is-negative', changePct < 0);

  const stepW = plotW / Math.max(1, coords.length - 1);
  const hitStrips = coords.map((c, idx) => {
    const rx = Math.max(padL, c.x - stepW / 2);
    const rw = Math.min(W - padR - rx, stepW);
    return `
      <rect class="chart-hit" data-idx="${idx}" x="${rx.toFixed(1)}" y="${padT}" width="${Math.max(10, rw).toFixed(1)}" height="${plotH}"
        fill="transparent" tabindex="0" role="button"
        aria-label="Inspect ${c.label}: ${formatIDR(c.rate, dec)}" />
    `;
  }).join('');

  const regularNodes = coords.map((c, idx) => {
    if (idx === selectedChartIndex) return '';
    return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="2.2" fill="#0A0A0A" pointer-events="none" />`;
  }).join('');

  const peakRing = `
    <circle cx="${peak.x.toFixed(1)}" cy="${peak.y.toFixed(1)}" r="8.5" fill="none" stroke="#F8B828" stroke-width="2" pointer-events="none" />
  `;

  const selectedNode = `
    <line x1="${sel.x.toFixed(1)}" y1="${padT}" x2="${sel.x.toFixed(1)}" y2="${padT + plotH}" stroke="#0A0A0A" stroke-width="1" stroke-dasharray="3 3" pointer-events="none" />
    <circle cx="${sel.x.toFixed(1)}" cy="${sel.y.toFixed(1)}" r="5.5" fill="#F8D028" stroke="#0A0A0A" stroke-width="1.6" pointer-events="none" />
  `;

  svg.innerHTML = `
    ${yTicks}
    <polygon points="${areaPts}" fill="rgba(10, 10, 10, 0.04)" />
    <polyline points="${maPts}" fill="none" stroke="#636560" stroke-width="1.5" stroke-dasharray="4 4" stroke-linejoin="miter" />
    <polyline points="${spotPts}" fill="none" stroke="#0A0A0A" stroke-width="2.2" stroke-linejoin="miter" stroke-linecap="square" />
    ${regularNodes}
    ${peakRing}
    ${selectedNode}
    ${xTicks}
    ${hitStrips}
  `;

  // Populate accessible tabular series fallback
  const tbody = document.getElementById('chart-series-body');
  tbody.innerHTML = [...series].reverse().map((pt) => {
    const diff = ((pt.rate - pt.ma) / pt.ma) * 100;
    return `
      <tr>
        <td class="tabular">${pt.label}</td>
        <td class="tabular">${formatIDR(pt.rate, dec)}</td>
        <td class="tabular">${formatIDR(pt.ma, dec)}</td>
        <td class="align-right tabular">${diff >= 0 ? '+' : ''}${diff.toFixed(2)}%</td>
      </tr>
    `;
  }).join('');
}

function renderWatchlist() {
  const list = document.getElementById('watchlist-grid');
  const count = document.getElementById('watchlist-count');
  count.textContent = `${String(pinnedCodes.length).padStart(2, '0')} Pinned`;

  if (!pinnedCodes.length) {
    list.innerHTML = `
      <div class="watch-empty">
        <span>No pinned currencies. Pin any currency from the directory or restore default pairs.</span>
        <button type="button" class="btn-noir-ghost" data-action="restore-defaults">Restore Defaults</button>
      </div>
    `;
    return;
  }

  list.innerHTML = pinnedCodes.map((code) => {
    const meta = getCurrencyMeta(code);
    const series = build30DaySeries(code);
    const first = series[0].rate;
    const last = series[series.length - 1].rate;
    const pct = ((last - first) / first) * 100;
    const isUp = pct >= 0;
    const isActive = code === activeCode;
    const dec = last < 200 ? 2 : 0;

    return `
      <div class="watch-row ${isActive ? 'is-active' : ''}" data-watch-code="${code}">
        <button type="button" class="watch-select-btn" data-action="inspect" data-code="${code}" aria-label="Inspect ${code} to IDR rate and chart">
          <span class="watch-dot" aria-hidden="true"></span>
          <span class="watch-pair-meta">
            <span class="watch-code">${code} / IDR</span>
            <span class="watch-name">${meta.name}</span>
          </span>
        </button>

        <div class="watch-figure-col">
          <span class="watch-rate tabular">${formatIDR(last, dec)}</span>
          <span class="watch-delta tabular ${isUp ? '' : 'is-down'}">${isUp ? '+' : ''}${pct.toFixed(2)}%</span>
        </div>

        <button type="button" class="watch-unpin" data-action="unpin" data-code="${code}" aria-label="Unpin ${code} from watchlist" title="Unpin ${code}">
          <svg class="icon-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
      </div>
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

  const optMarkup = allOptions.map((o) => `<option value="${o.code}">${o.code} : ${o.name}</option>`).join('');
  fromSel.innerHTML = optMarkup;
  toSel.innerHTML = optMarkup;
  spreadSel.innerHTML = CURRENCIES.slice(0, 8).map((c) => `<option value="${c.code}">${c.code} : ${c.name}</option>`).join('');

  fromSel.value = 'IDR';
  toSel.value = 'USD';
  spreadSel.value = 'USD';
}

function updateConverter() {
  const amountInput = document.getElementById('conv-amount');
  const errEl = document.getElementById('conv-error');
  const rawVal = amountInput.value.trim();
  const parsed = parseFloat(rawVal);

  if (rawVal === '' || !Number.isFinite(parsed) || parsed < 0) {
    errEl.textContent = 'Enter a non-negative amount to calculate conversion.';
    amountInput.setAttribute('aria-invalid', 'true');
  } else {
    errEl.textContent = '';
    amountInput.removeAttribute('aria-invalid');
  }

  const amount = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  const from = document.getElementById('conv-from').value;
  const to = document.getElementById('conv-to').value;

  const idrValue = amount * getRateIDR(from);
  const converted = idrValue / getRateIDR(to);
  const unitRate = getRateIDR(from) / getRateIDR(to);
  const reciprocalRate = getRateIDR(to) / getRateIDR(from);

  const inverseStr = from === to
    ? `1 ${from} = ${formatUnit(1, to)}`
    : from === 'IDR'
      ? `1 ${to} = ${formatIDR(reciprocalRate, reciprocalRate < 200 ? 2 : 0)} · 1 IDR = ${formatUnit(unitRate, to)}`
      : `1 ${from} = ${formatUnit(unitRate, to)}`;
  const outputStr = formatUnit(converted, to);

  document.getElementById('conv-inverse').textContent = inverseStr;
  document.getElementById('conv-output').textContent = outputStr;
  document.getElementById('conv-timestamp').textContent =
    `${rateMode === 'online' ? 'Live mid-market spot' : 'Offline treasury reference'} · ${formatIDR(idrValue, 0)} eqv.`;

  lastQuoteText = `${formatUnit(amount, from)} = ${outputStr} (${inverseStr}) | KursRupiah Live`;

  // Sync preset active visual state
  document.querySelectorAll('[data-preset-amt]').forEach((btn) => {
    const match = Number(btn.dataset.presetAmt) === amount && btn.dataset.presetCur === from;
    btn.classList.toggle('is-active', match);
  });

  const crossTargets = ['USD', 'EUR', 'SGD', 'JPY', 'GBP'].filter((c) => c !== to).slice(0, 4);
  const matrix = document.getElementById('cross-matrix');
  matrix.innerHTML = crossTargets.map((code) => {
    const val = idrValue / getRateIDR(code);
    return `
      <div class="cross-item">
        <span class="cross-code">${code}</span>
        <span class="cross-val tabular">${formatUnit(val, code)}</span>
      </div>
    `;
  }).join('');
}

async function copyCurrentQuote() {
  if (!lastQuoteText) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(lastQuoteText);
    } else {
      const ta = document.createElement('textarea');
      ta.value = lastQuoteText;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(`Copied quote: ${lastQuoteText}`);
  } catch {
    showToast(`Spot quote ready: ${lastQuoteText}`);
  }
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

  // Swiss Proportional Composition Tape
  const feeShare = principal > 0 ? Math.min(100, (feeIDR / principal) * 100) : 0;
  const spreadShare = principal > 0 ? Math.min(100 - feeShare, (spreadCostIDR / principal) * 100) : 0;
  const netShare = Math.max(0, 100 - feeShare - spreadShare);

  // Give tiny non-zero cost bands a minimum visual sliver (2%) while keeping legend exact
  const visSpread = spreadShare > 0 ? Math.max(3, spreadShare * 4) : 0;
  const visFee = feeShare > 0 ? Math.max(3, feeShare * 4) : 0;
  const visNet = Math.max(40, 100 - visSpread - visFee);

  document.getElementById('spread-tape').innerHTML = `
    <div class="prop-seg prop-seg--net tabular" style="flex: 0 0 ${visNet.toFixed(1)}%">
      ${visNet >= 30 ? `NET ${netShare.toFixed(2)}%` : ''}
    </div>
    ${visSpread > 0 ? `<div class="prop-seg prop-seg--spread tabular" style="flex: 0 0 ${visSpread.toFixed(1)}%">${visSpread >= 18 ? `SPREAD ${spreadShare.toFixed(2)}%` : ''}</div>` : ''}
    ${visFee > 0 ? `<div class="prop-seg prop-seg--fee tabular" style="flex: 0 0 ${visFee.toFixed(1)}%">${visFee >= 18 ? `FEE ${feeShare.toFixed(2)}%` : ''}</div>` : ''}
  `;

  document.getElementById('spread-tape-legend').innerHTML = `
    <span class="prop-legend-item"><span class="swatch-box swatch-box--ink" aria-hidden="true"></span>Net Converted ${netShare.toFixed(2)}%</span>
    <span class="prop-legend-item"><span class="swatch-box swatch-box--solar" aria-hidden="true"></span>Spread Cost ${spreadShare.toFixed(2)}%</span>
    <span class="prop-legend-item"><span class="swatch-box swatch-box--stone" aria-hidden="true"></span>Wire Fee ${feeShare.toFixed(2)}%</span>
  `;

  const dec = midSpot < 200 ? 2 : 0;
  document.getElementById('spread-summary').innerHTML = `
    <div class="ledger-line">
      <span class="ledger-line-label">Mid-Market Spot (1 ${code})</span>
      <span class="ledger-line-value tabular">${formatIDR(midSpot, dec)}</span>
    </div>
    <div class="ledger-line">
      <span class="ledger-line-label">Effective Desk Quote (1 ${code})</span>
      <span class="ledger-line-value tabular">${formatIDR(effectiveRate, dec)}</span>
    </div>
    <div class="ledger-line">
      <span class="ledger-line-label">Wire / Admin Fee</span>
      <span class="ledger-line-value tabular">${formatIDR(feeIDR, 0)}</span>
    </div>
    <div class="ledger-line">
      <span class="ledger-line-label">Implicit Spread Markup Cost</span>
      <span class="ledger-line-value tabular">${formatIDR(spreadCostIDR, 0)}</span>
    </div>
    <div class="ledger-line">
      <span class="ledger-line-label">Total Execution Friction</span>
      <span class="ledger-line-value tabular">${formatIDR(totalFrictionIDR, 0)} (${totalFrictionPct.toFixed(2)}%)</span>
    </div>
    <div class="ledger-line ledger-line--payout">
      <span class="ledger-line-label">Net Recipient Payout</span>
      <span class="ledger-line-value tabular">${formatUnit(bankPayout, code)}</span>
    </div>
    <div class="ledger-line">
      <span class="ledger-line-label">vs Retail Branch Counter (2.25%)</span>
      <span class="ledger-line-value tabular ${savingsIDR < 0 ? 'is-loss' : ''}">
        ${savingsIDR >= 0 ? 'Saves ' + formatIDR(savingsIDR, 0) : 'Costs ' + formatIDR(Math.abs(savingsIDR), 0) + ' more'}
      </span>
    </div>
  `;
}

function renderRegionTabs() {
  const container = document.getElementById('region-tabs');
  container.innerHTML = Object.entries(REGION_LABELS).map(([key, label]) => `
    <button type="button" role="tab" aria-selected="${key === activeRegion}"
      class="region-tab"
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
    body.innerHTML = `
      <tr>
        <td colspan="6" class="empty-ledger-cell">
          <div class="empty-ledger-inner">
            <span>No currencies match "${q || activeRegion}".</span>
            <button type="button" class="btn-hairline btn-hairline--quiet" data-dir-clear="true">Clear Filters</button>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  body.innerHTML = filtered.map((c, idx) => {
    const series = build30DaySeries(c.code);
    const spot = series[series.length - 1].rate;
    const pct = ((spot - series[0].rate) / series[0].rate) * 100;
    const isUp = pct >= 0;
    const isPinned = pinnedCodes.includes(c.code);
    const isFocused = c.code === activeCode;
    const eqv1M = 1000000 / spot;
    const dec = spot < 200 ? 2 : 0;

    return `
      <tr class="${isFocused ? 'is-focused-row' : ''}">
        <td class="row-index tabular">${String(idx + 1).padStart(2, '0')}</td>
        <td>
          <div class="currency-cell">
            <span class="row-dot" aria-hidden="true"></span>
            <div>
              <div class="currency-code">${c.code}</div>
              <div class="currency-name">${c.name}</div>
            </div>
          </div>
        </td>
        <td class="tabular">${formatIDR(spot, dec)}</td>
        <td class="tabular">${formatUnit(eqv1M, c.code)}</td>
        <td>
          <span class="delta-tag tabular ${isUp ? 'delta-tag--up' : 'delta-tag--down'}">
            ${isUp ? 'UP +' : 'DN '}${pct.toFixed(2)}%
          </span>
        </td>
        <td class="align-right">
          <div class="row-actions">
            <button type="button" class="btn-hairline btn-hairline--quiet" data-dir-chart="${c.code}">Inspect</button>
            <button type="button" class="btn-hairline ${isPinned ? 'btn-hairline--active' : 'btn-hairline--quiet'}" data-dir-pin="${c.code}" aria-pressed="${isPinned}">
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
  renderFocalHero();
  renderWatchlist();
  renderDirectory();
}

function resetWatchlist() {
  pinnedCodes = [...DEFAULT_WATCHLIST];
  saveWatchlist();
  renderFocalHero();
  renderWatchlist();
  renderDirectory();
  showToast('Watchlist restored to default pairs (USD, EUR, SGD, JPY).');
}

function renderAll() {
  renderCurrencyDiscs();
  renderFocalHero();
  renderTimeframeButtons();
  renderTrendChart();
  renderWatchlist();
  updateConverter();
  updateSpreadCalculator();
  renderRegionTabs();
  renderDirectory();
}

function bindEvents() {
  document.getElementById('btn-refresh').addEventListener('click', () => fetchRates(true));

  document.getElementById('currency-discs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-disc-code]');
    if (!btn) return;
    setActiveCurrency(btn.dataset.discCode, false);
  });

  document.getElementById('currency-discs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const idx = MAJOR_DISCS.indexOf(activeCode);
    const currentIdx = idx === -1 ? 0 : idx;
    const nextIdx = e.key === 'ArrowRight'
      ? (currentIdx + 1) % MAJOR_DISCS.length
      : (currentIdx - 1 + MAJOR_DISCS.length) % MAJOR_DISCS.length;
    e.preventDefault();
    setActiveCurrency(MAJOR_DISCS[nextIdx], false);
    const nextBtn = document.querySelector(`[data-disc-code="${MAJOR_DISCS[nextIdx]}"]`);
    if (nextBtn) nextBtn.focus();
  });

  document.getElementById('btn-focal-pin').addEventListener('click', () => togglePin(activeCode));

  document.getElementById('timeframe-discs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-days]');
    if (!btn) return;
    activeTimeframe = Number(btn.dataset.days);
    selectedChartIndex = activeTimeframe - 1;
    renderTimeframeButtons();
    renderFocalHero();
    renderTrendChart();
  });

  const trendSvg = document.getElementById('trend-svg');
  trendSvg.addEventListener('click', (e) => {
    const hit = e.target.closest('[data-idx]');
    if (!hit) return;
    selectedChartIndex = Number(hit.dataset.idx);
    renderTrendChart();
  });

  trendSvg.addEventListener('mousemove', (e) => {
    const hit = e.target.closest('[data-idx]');
    if (!hit) return;
    const idx = Number(hit.dataset.idx);
    if (idx !== selectedChartIndex) {
      selectedChartIndex = idx;
      renderTrendChart();
    }
  });

  trendSvg.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const hit = e.target.closest('[data-idx]');
    if (!hit) return;
    e.preventDefault();
    selectedChartIndex = Number(hit.dataset.idx);
    renderTrendChart();
  });

  document.getElementById('btn-reset-watchlist').addEventListener('click', resetWatchlist);

  document.getElementById('watchlist-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'restore-defaults') {
      resetWatchlist();
      return;
    }
    if (action === 'unpin') {
      togglePin(btn.dataset.code);
      return;
    }
    if (action === 'inspect') {
      setActiveCurrency(btn.dataset.code, false);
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

  document.getElementById('btn-copy-quote').addEventListener('click', copyCurrentQuote);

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
    const clearBtn = e.target.closest('[data-dir-clear]');
    if (clearBtn) {
      searchTerm = '';
      activeRegion = 'all';
      document.getElementById('dir-search').value = '';
      renderRegionTabs();
      renderDirectory();
      return;
    }
    const pinBtn = e.target.closest('[data-dir-pin]');
    if (pinBtn) {
      togglePin(pinBtn.dataset.dirPin);
      return;
    }
    const chartBtn = e.target.closest('[data-dir-chart]');
    if (chartBtn) {
      setActiveCurrency(chartBtn.dataset.dirChart, true);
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
