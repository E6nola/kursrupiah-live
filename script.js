/* ═══════════════════════════════════════════════════════════
   KursRupiah Live — script.js  v2
   Features: live clock · API fetch · sparklines · sentiment
             bar · converter presets · copy-to-clipboard
═══════════════════════════════════════════════════════════ */
'use strict';

// ─── API ──────────────────────────────────────────────────
const API_URL = 'https://open.er-api.com/v6/latest/IDR';

// ─── Currency Catalogue ───────────────────────────────────
const CURRENCIES = [
  { code: 'USD', name: 'Dollar AS',          symbol: '$',   region: 'ameu' },
  { code: 'EUR', name: 'Euro',               symbol: '€',   region: 'ameu' },
  { code: 'GBP', name: 'Pound Inggris',      symbol: '£',   region: 'ameu' },
  { code: 'CAD', name: 'Dollar Kanada',      symbol: 'C$',  region: 'ameu' },
  { code: 'CHF', name: 'Franc Swiss',        symbol: '₣',   region: 'ameu' },
  { code: 'SGD', name: 'Dollar Singapura',   symbol: 'S$',  region: 'sea'  },
  { code: 'MYR', name: 'Ringgit Malaysia',   symbol: 'RM',  region: 'sea'  },
  { code: 'THB', name: 'Baht Thailand',      symbol: '฿',   region: 'sea'  },
  { code: 'PHP', name: 'Peso Filipina',      symbol: '₱',   region: 'sea'  },
  { code: 'VND', name: 'Dong Vietnam',       symbol: '₫',   region: 'sea'  },
  { code: 'JPY', name: 'Yen Jepang',         symbol: '¥',   region: 'apac' },
  { code: 'CNY', name: 'Yuan Tiongkok',      symbol: '¥',   region: 'apac' },
  { code: 'KRW', name: 'Won Korea Selatan',  symbol: '₩',   region: 'apac' },
  { code: 'HKD', name: 'Dollar Hong Kong',  symbol: 'HK$', region: 'apac' },
  { code: 'AUD', name: 'Dollar Australia',   symbol: 'A$',  region: 'apac' },
  { code: 'NZD', name: 'Dollar Selandia Baru', symbol: 'NZ$', region: 'apac' },
  { code: 'INR', name: 'Rupee India',        symbol: '₹',   region: 'apac' },
  { code: 'SAR', name: 'Riyal Arab Saudi',   symbol: '﷼',  region: 'me'   },
  { code: 'AED', name: 'Dirham UAE',         symbol: 'د.إ', region: 'me'   },
  { code: 'QAR', name: 'Riyal Qatar',        symbol: '﷼',  region: 'me'   },
];

const FALLBACK_RATES = {
  USD: 15850, EUR: 17200, GBP: 20100, CAD: 11700, CHF: 17800,
  SGD: 11900, MYR: 3380,  THB: 440,   PHP: 278,   VND: 0.633,
  JPY: 105,   CNY: 2190,  KRW: 11.9,  HKD: 2030,  AUD: 10400,
  NZD: 9600,  INR: 191,   SAR: 4220,  AED: 4315,  QAR: 4350,
};

const REGION_LABELS = {
  all: 'Semua', sea: 'Asia Tenggara', apac: 'Asia Pasifik',
  ameu: 'Amerika & Eropa', me: 'Timur Tengah',
};

const TOP_CODES = ['USD', 'EUR', 'SGD', 'JPY'];

// ─── State ────────────────────────────────────────────────
let ratesCache   = {};
let prevRates    = {};
let sparkHistory = {};   // code -> [10 float values]
let activeRegion = 'all';
let isFetching   = false;
let toastTimer   = null;

// ─── Live Clock ───────────────────────────────────────────
function startClock() {
  const elTime = document.getElementById('live-time');
  const elDate = document.getElementById('live-date');
  const DAYS   = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
  const MONTHS = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agt','Sep','Okt','Nov','Des'];

  function tick() {
    const now = new Date();
    const wib = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
    const hh  = String(wib.getHours()).padStart(2, '0');
    const mm  = String(wib.getMinutes()).padStart(2, '0');
    const ss  = String(wib.getSeconds()).padStart(2, '0');
    elTime.textContent = `${hh}:${mm}:${ss}`;
    elDate.textContent =
      `${DAYS[wib.getDay()]}, ${wib.getDate()} ${MONTHS[wib.getMonth()]} ${wib.getFullYear()}  WIB`;
  }
  tick();
  setInterval(tick, 1000);
}

// ─── Status indicator ─────────────────────────────────────
function setStatus(state) {
  const dot   = document.getElementById('status-dot');
  const label = document.getElementById('status-label');
  dot.className = 'status-dot-el';
  if (state === 'online') {
    dot.classList.add('online');
    label.textContent = 'Data Live';
    label.style.color = '#0f3f49';
  } else if (state === 'offline') {
    dot.classList.add('offline');
    label.textContent = 'Data Cadangan';
    label.style.color = '#7f0508';
  } else {
    label.textContent = 'Memuat…';
    label.style.color = '#b45309';
  }
}

// ─── Sparkline history management ─────────────────────────
/**
 * Adds the latest rate to the rolling 10-point history for a currency.
 * Simulates intra-day variance with ±0.4% micro-jitter so the chart
 * always shows meaningful shape rather than a flat line.
 */
function pushSparkHistory(code, rate) {
  if (!sparkHistory[code]) {
    // Seed history with 9 generated values that converge to current rate
    const seed = [];
    for (let i = 0; i < 9; i++) {
      const age  = (9 - i) / 9;
      const jitter = (Math.random() - 0.5) * 2 * 0.004 * rate * age;
      seed.push(+(rate + jitter).toFixed(4));
    }
    sparkHistory[code] = seed;
  }
  sparkHistory[code].push(rate);
  if (sparkHistory[code].length > 10) sparkHistory[code].shift();
}

// ─── Sparkline SVG renderer ───────────────────────────────
/**
 * Draws a sparkline polyline + area fill into an <svg> element.
 * @param {string} code
 * @param {'up'|'down'|'neutral'} dir
 */
function renderSparkline(code, dir) {
  const svg  = document.getElementById(`spark-${code}`);
  if (!svg) return;
  const data = sparkHistory[code];
  if (!data || data.length < 2) { svg.innerHTML = ''; return; }

  const W = 120, H = 32, PAD = 2;
  const minV = Math.min(...data);
  const maxV = Math.max(...data);
  const range = maxV - minV || 1;

  // Map data to SVG coordinates
  const pts = data.map((v, i) => {
    const x = PAD + (i / (data.length - 1)) * (W - PAD * 2);
    const y = H - PAD - ((v - minV) / range) * (H - PAD * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const lineClass  = dir === 'neutral' ? 'up' : dir;
  const areaPoints =
    `${PAD},${H} ` + pts.join(' ') + ` ${W - PAD},${H}`;

  svg.innerHTML = `
    <polygon class="spark-area ${lineClass}" points="${areaPoints}"/>
    <polyline class="spark-line  ${lineClass}" points="${pts.join(' ')}"/>
  `;
}

// ─── High / Low 24h simulation ────────────────────────────
/**
 * Generates plausible 24h High/Low range from the current rate
 * and history, then renders the progress bar + labels.
 */
function renderHLBar(code, rate) {
  const history = sparkHistory[code] || [rate];
  const minH    = Math.min(...history) * (1 - 0.003);
  const maxH    = Math.max(...history) * (1 + 0.003);
  const pct     = ((rate - minH) / (maxH - minH || 1)) * 100;

  const elLow   = document.getElementById(`low-${code}`);
  const elHigh  = document.getElementById(`high-${code}`);
  const elFill  = document.getElementById(`hlfill-${code}`);

  if (!elLow) return;
  elLow.textContent  = formatIDR(minH, true, true);
  elHigh.textContent = formatIDR(maxH, true, true);
  elFill.style.width = `${Math.max(5, Math.min(95, pct)).toFixed(1)}%`;
}

// ─── Formatting helpers ───────────────────────────────────
/**
 * Format a number as abbreviated IDR string.
 * @param {number} value
 * @param {boolean} compact
 * @param {boolean} abbrev  - omit "Rp " prefix, use shortened format
 */
function formatIDR(value, compact = true, abbrev = false) {
  if (!isFinite(value)) return abbrev ? '—' : 'N/A';
  const prefix = abbrev ? '' : 'Rp ';
  if (compact) {
    if (value >= 1000) return prefix + Math.round(value).toLocaleString('id-ID');
    if (value >= 1)    return prefix + value.toFixed(2);
    return prefix + value.toFixed(4);
  }
  return value.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

/**
 * Format an amount in any given currency.
 */
function formatAmount(amount, code) {
  if (!isFinite(amount)) return 'N/A';
  if (code === 'IDR') return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
  if (amount >= 10000) return amount.toLocaleString('id-ID', { maximumFractionDigits: 0 });
  if (amount >= 1)     return amount.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return amount.toLocaleString('id-ID', { minimumFractionDigits: 4, maximumFractionDigits: 6 });
}

/**
 * Returns trend direction and percentage.
 */
function getTrend(code) {
  const cur  = ratesCache[code];
  const prev = prevRates[code];
  if (!prev || !cur) return { pct: 0, dir: 'neutral' };
  const pct = ((cur - prev) / prev) * 100;
  if (Math.abs(pct) < 0.005) return { pct: 0, dir: 'neutral' };
  return { pct, dir: pct > 0 ? 'up' : 'down' };
}

function trendBadge({ pct, dir }) {
  if (dir === 'neutral') return '▬ 0.00%';
  return `${dir === 'up' ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%`;
}

// ─── Fetch ────────────────────────────────────────────────
async function fetchRates() {
  if (isFetching) return;
  isFetching = true;

  const icon = document.getElementById('refresh-icon');
  const btn  = document.getElementById('btn-refresh');
  icon.classList.add('spinning');
  btn.disabled = true;
  setStatus('loading');

  try {
    const res  = await fetch(API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.result !== 'success' || !data.rates) throw new Error('Invalid response');

    prevRates  = { ...ratesCache };
    ratesCache = {};
    for (const c of CURRENCIES) {
      const apiRate = data.rates[c.code];
      if (apiRate && apiRate > 0) ratesCache[c.code] = 1 / apiRate;
    }

    setStatus('online');
    const now = new Date();
    const wib = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
    document.getElementById('last-updated').textContent =
      `Diperbarui: ${wib.toLocaleTimeString('id-ID')} WIB`;
  } catch (_) {
    prevRates  = { ...ratesCache };
    ratesCache = { ...FALLBACK_RATES };
    setStatus('offline');
    document.getElementById('last-updated').textContent = 'Data cadangan aktif';
  } finally {
    icon.classList.remove('spinning');
    btn.disabled  = false;
    isFetching    = false;

    // Push new rates into sparkline history
    for (const c of CURRENCIES) {
      if (ratesCache[c.code]) pushSparkHistory(c.code, ratesCache[c.code]);
    }

    renderTopCards();
    renderSentimentBar();
    populateConverterSelects();
    renderTable();
    convertCurrency();
  }
}

// ─── Top Cards ────────────────────────────────────────────
function renderTopCards() {
  for (const code of TOP_CODES) {
    const rate  = ratesCache[code];
    const trend = getTrend(code);
    if (!rate) continue;

    // Rate
    const rateEl = document.getElementById(`rate-${code}`);
    if (rateEl) rateEl.textContent = formatIDR(rate);

    // Trend badge
    const trendEl = document.getElementById(`trend-${code}`);
    if (trendEl) {
      trendEl.textContent = trendBadge(trend);
      trendEl.className   = `card-trend-badge ${trend.dir}`;
    }

    // Sparkline
    renderSparkline(code, trend.dir);

    // High/Low bar
    renderHLBar(code, rate);
  }
}

// ─── Sentiment Bar ────────────────────────────────────────
/**
 * Calculates how many currencies strengthened vs weakened vs IDR
 * (comparing current rate to previous snapshot) and updates the bar.
 */
function renderSentimentBar() {
  const textEl  = document.getElementById('sentiment-text');
  const chipsEl = document.getElementById('sentiment-chips');
  if (!textEl || !chipsEl) return;

  if (!Object.keys(prevRates).length) {
    textEl.textContent = 'Snapshot sebelumnya belum tersedia.';
    chipsEl.innerHTML  = '';
    return;
  }

  let up = 0, dn = 0, neutral = 0;
  const upCodes = [], dnCodes = [];

  for (const c of CURRENCIES) {
    const t = getTrend(c.code);
    if (t.dir === 'up')   { up++;  upCodes.push(c.code); }
    else if (t.dir === 'down') { dn++;  dnCodes.push(c.code); }
    else neutral++;
  }

  // Build text
  if (up === 0 && dn === 0) {
    textEl.textContent = 'Kurs stabil, tidak ada pergerakan berarti.';
    textEl.style.color = '#94A3B8';
  } else {
    // "IDR menguat" when a foreign currency drops (IDR takes fewer to buy 1 foreign unit)
    const idrStronger = dn; // foreign rate dropped ➜ IDR is stronger against it
    const idrWeaker   = up; // foreign rate rose ➜ IDR is weaker
    textEl.innerHTML =
      `IDR <strong style="color:#a8d8dd">menguat</strong> terhadap ` +
      `<strong style="color:#a8d8dd">${idrStronger}</strong> mata uang, ` +
      `<strong style="color:#ffb3b5">melemah</strong> terhadap ` +
      `<strong style="color:#ffb3b5">${idrWeaker}</strong> mata uang.`;
  }

  // Build chips for top movers (max 4 each direction)
  const MAX = 3;
  const topUp = upCodes.slice(0, MAX);
  const topDn = dnCodes.slice(0, MAX);

  chipsEl.innerHTML =
    topDn.map(c => `<span class="sentiment-chip up">↑ ${c}</span>`).join('') +
    topUp.map(c => `<span class="sentiment-chip down">↓ ${c}</span>`).join('');
}

// ─── Converter ────────────────────────────────────────────
function populateConverterSelects() {
  const allOptions = [{ code: 'IDR', name: 'Rupiah Indonesia' }, ...CURRENCIES];
  const fromSel = document.getElementById('conv-from');
  const toSel   = document.getElementById('conv-to');

  for (const sel of [fromSel, toSel]) {
    const prev = sel.value;
    sel.innerHTML = '';
    for (const c of allOptions) {
      const opt = document.createElement('option');
      opt.value = c.code;
      opt.textContent = `${c.code} — ${c.name}`;
      sel.appendChild(opt);
    }
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  }

  if (!fromSel.value || fromSel.value === 'IDR') fromSel.value = 'USD';
  if (!toSel.value)   toSel.value   = 'IDR';
}

function convertCurrency() {
  const amount    = parseFloat(document.getElementById('conv-amount').value) || 0;
  const fromCode  = document.getElementById('conv-from').value;
  const toCode    = document.getElementById('conv-to').value;
  const resultEl  = document.getElementById('conv-result');
  const summaryEl = document.getElementById('conv-summary');

  if (!Object.keys(ratesCache).length) {
    resultEl.value      = '';
    summaryEl.innerHTML = 'Menunggu data kurs…';
    return;
  }

  const fromRate = fromCode === 'IDR' ? 1 : (ratesCache[fromCode] || 0);
  const toRate   = toCode   === 'IDR' ? 1 : (ratesCache[toCode]   || 0);

  if (!fromRate || !toRate) {
    resultEl.value      = '—';
    summaryEl.innerHTML = 'Kurs tidak tersedia.';
    return;
  }

  const amountIDR = amount * fromRate;
  const result    = amountIDR / toRate;
  resultEl.value  = formatAmount(result, toCode);

  const rate1 = fromRate / toRate;
  summaryEl.innerHTML =
    `1 <strong style="color:#0f3f49">${fromCode}</strong> = ` +
    `<strong style="color:#0f3f49;font-family:'Playfair Display',serif;">${formatAmount(rate1, toCode)} ${toCode}</strong>`;
}

function swapCurrencies() {
  const fromSel = document.getElementById('conv-from');
  const toSel   = document.getElementById('conv-to');
  const btn     = document.getElementById('btn-swap');

  [fromSel.value, toSel.value] = [toSel.value, fromSel.value];
  btn.classList.add('swapping');
  setTimeout(() => btn.classList.remove('swapping'), 350);
  convertCurrency();
}

/**
 * Preset amount button handler.
 * Sets the amount field and switches from-currency.
 * @param {number} amount
 * @param {string} currency
 */
function setPreset(amount, currency) {
  document.getElementById('conv-amount').value = amount;
  document.getElementById('conv-from').value   = currency;
  // Set a sensible to-currency
  const toSel = document.getElementById('conv-to');
  if (currency === 'IDR' && toSel.value === 'IDR') toSel.value = 'USD';
  if (currency !== 'IDR' && toSel.value === currency) toSel.value = 'IDR';

  // Highlight active preset button
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active-preset'));
  document.querySelectorAll('.preset-btn').forEach(b => {
    if (b.getAttribute('onclick') === `setPreset(${amount}, '${currency}')`) {
      b.classList.add('active-preset');
    }
  });

  convertCurrency();
}

// ─── Full Table ───────────────────────────────────────────
function renderTable() {
  const searchVal  = (document.getElementById('search-input').value || '').toLowerCase().trim();
  const tbody      = document.getElementById('currency-table-body');

  const filtered = CURRENCIES.filter(c => {
    const matchRegion = activeRegion === 'all' || c.region === activeRegion;
    const matchSearch = !searchVal ||
      c.code.toLowerCase().includes(searchVal) ||
      c.name.toLowerCase().includes(searchVal);
    return matchRegion && matchSearch;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="px-5 py-12 text-center" style="color:#2D3A52;">
      Tidak ada mata uang yang cocok.
    </td></tr>`;
    return;
  }

  // Fade-out → swap content → fade-in
  tbody.style.opacity = '0';
  tbody.style.transition = 'opacity 0.15s ease';

  setTimeout(() => {
    const rows = filtered.map((c, idx) => {
      const rate         = ratesCache[c.code];
      const trend        = getTrend(c.code);
      const rateStr      = rate ? formatIDR(rate) : '—';
      const trendStr     = trendBadge(trend);
      const regionLabel  = REGION_LABELS[c.region] || c.region;
      const delay        = Math.min(idx * 20, 200);

      return `<tr style="animation-delay:${delay}ms" class="row-animate">
        <td class="px-5 py-3.5 text-xs font-medium" style="color:#2D3A52;">${idx + 1}</td>
        <td class="px-5 py-3.5">
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="currency-badge" data-code="${c.code}" style="width:32px;height:32px;font-size:0.72rem;flex-shrink:0;">
              <span class="badge-symbol">${c.symbol}</span>
            </div>
            <div>
              <div class="row-code">${c.code}</div>
              <div class="row-name">${c.name}</div>
            </div>
          </div>
        </td>
        <td class="px-5 py-3.5 text-right row-rate">${rateStr}</td>
        <td class="px-5 py-3.5 text-right hidden sm:table-cell">
          <span class="row-trend ${trend.dir}">${trendStr}</span>
        </td>
        <td class="px-5 py-3.5 text-right hidden md:table-cell">
          <span class="row-region">${regionLabel}</span>
        </td>
        <td class="px-5 py-3.5 text-right hidden sm:table-cell">
          <button class="copy-btn" onclick="copyRate('${c.code}', '${rateStr}', this)">
            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"/>
            </svg>
            Salin
          </button>
        </td>
      </tr>`;
    });

    tbody.innerHTML = rows.join('');
    tbody.style.opacity = '1';
  }, 150);
}

// ─── Copy to Clipboard ────────────────────────────────────
/**
 * Copies the rate string to clipboard and shows a toast.
 * @param {string} code
 * @param {string} rateStr
 * @param {HTMLElement} btn
 */
function copyRate(code, rateStr, btn) {
  const text = `1 ${code} = ${rateStr}`;
  navigator.clipboard.writeText(text).then(() => {
    btn.classList.add('copied');
    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg> Disalin!`;
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"/></svg> Salin`;
    }, 2000);
    showToast(text);
  }).catch(() => {
    // Fallback for browsers that block clipboard without HTTPS
    showToast(`${code}: ${rateStr}`);
  });
}

function showToast(msg) {
  const toast = document.getElementById('copy-toast');
  const span  = document.getElementById('copy-toast-msg');
  span.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// ─── Filter helpers ───────────────────────────────────────
function filterTable() { renderTable(); }

function setRegion(el, region) {
  activeRegion = region;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  renderTable();
}

// ─── Event listeners ──────────────────────────────────────
function bindEvents() {
  document.getElementById('conv-amount').addEventListener('input', convertCurrency);
  document.getElementById('conv-from').addEventListener('change', convertCurrency);
  document.getElementById('conv-to').addEventListener('change', convertCurrency);
}

// ─── Auto-refresh every 5 minutes ─────────────────────────
function startAutoRefresh() {
  setInterval(fetchRates, 5 * 60 * 1000);
}

// ─── Bootstrap ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  startClock();
  bindEvents();
  fetchRates();
  startAutoRefresh();
});
