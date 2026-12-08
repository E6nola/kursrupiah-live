# KursRupiah Live

## Overview
**KursRupiah Live** is an executive IDR foreign exchange and treasury dashboard built with an editorial financial aesthetic (`#FAF8F5` paper surface, forest/slate ink, and `tabular-nums` monospace figures). It connects to the live ExchangeRate-API IDR feed with instant offline treasury fallback rates so conversion, trend inspection, and spread analysis remain available at all times.

## Features
- **Live FX Feed & Offline Fallback**: Fetches live spot rates from `https://open.er-api.com/v6/latest/IDR` and switches cleanly to built-in fallback rates (`USD`, `EUR`, `SGD`, `JPY`, `GBP`, `AUD`, `CNY`, `MYR`, and additional major pairs) when offline.
- **Pinned Watchlist (`localStorage`)**: Pin or unpin currencies from the FX Directory, inspect 30-day deltas, and restore defaults anytime with the **Reset Watchlist** button.
- **Multi-Currency Converter**: Bidirectional conversion across IDR and major global currencies with quick amount presets, currency swap, and simultaneous cross-rate outputs.
- **30-Day Interactive SVG Rate Trend Chart**: Inspect 30-day high, low, and average statistics across major pairs with interactive crosshair nodes and live date/rate readouts.
- **Bank Spread & Transfer Fee Calculator**: Compare Interbank mid-market benchmarks against Digital Remittance, Tier-1 Bank Telegraphic Transfer, Retail Branch Counter, or custom spread/fee configurations.

## Tech Stack
- Semantic HTML5
- Custom Editorial CSS3 (`tabular-nums`, responsive CSS Grid & Flexbox)
- Vanilla ES6+ JavaScript (`fetch`, `AbortController`, `localStorage`, inline SVG rendering)

## Live Demo
- [https://e6nola.github.io/kursrupiah-live/](https://e6nola.github.io/kursrupiah-live/)

## Local Run
```bash
git clone https://github.com/E6nola/kursrupiah-live.git
cd kursrupiah-live
python -m http.server 8000
```
Open `http://localhost:8000` in your browser.

## Project Structure & Archive
- [`index.html`](index.html) — Dashboard markup
- [`style.css`](style.css) — Editorial financial stylesheet
- [`script.js`](script.js) — Live FX fetch, trend SVG, spread calculator, and watchlist state
- [`docs/archive/`](docs/archive/) — Archived project screenshots (`Screenshot_Hasil_Pengujian_Gabungan.jpg`, `Screenshot_Prompt_IBM_Bob_Gabungan.jpg`, and historical prompt captures)
