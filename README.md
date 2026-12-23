# KursRupiah Live

![kursrupiah-live preview](assets/preview.png)


## Overview
**KursRupiah Live** is a live Indonesian Rupiah (IDR) foreign exchange broadsheet and treasury desk combining a `61.8%` Daylight Pure White FX broadsheet (`#FFFFFF`) with a `38.2%` Ink Black live currency board and Tri-Band quick converter rail (`#0A0A0A`, `#141414`, `#F8D028`), set in `Bodoni Moda` and `Jost` with tabular numerals. It connects to the live ExchangeRate-API IDR feed with instant offline treasury fallback rates so spot inspection, multi-currency conversion, trend trajectories, and spread analysis remain available at all times.

## Features
- **Live FX Feed & Offline Fallback**: Fetches live spot rates from `https://open.er-api.com/v6/latest/IDR` and falls back cleanly to built-in reference rates across 14 global currencies (`USD`, `EUR`, `SGD`, `JPY`, `GBP`, `AUD`, `CNY`, `MYR`, `CHF`, `CAD`, `THB`, `KRW`, `SAR`, `AED`) when offline.
- **Focal Spot Broadsheet & Circular Currency Selector**: Switch focal currencies directly from the masthead circular discs (`USD` through `MYR`) to inspect the monumental spot figure, period change badge, high/low/average metrics, and 1M IDR equivalent.
- **Interactive Daylight Rate Trajectory (`7D` / `14D` / `30D`)**: Inspect spot price traces against a 5-day rolling moving average with interactive day crosshairs, peak highlight rings, keyboard navigation, and an accessible tabular series breakdown.
- **Noir Live Currency Board & Tri-Band Quick Converter**: Pin or unpin currencies (`localStorage` persisted), convert bidirectionally with amount presets, inline validation, simultaneous cross-rates, and one-click spot quote copy.
- **Bank Spread & Transfer Execution Desk**: Compare Interbank mid-market benchmarks against Digital Remittance, Tier-1 Bank Telegraphic Transfer, Retail Branch Counter, or custom quotes using a proportional cost tape and net payout breakdown.
- **Open Hairline FX Rate Directory**: Search by currency code or name, filter by region (`ASEAN`, `APAC`, `Americas & Europe`), inspect trajectories, or pin pairs directly to the live board.

## Tech Stack
- Semantic HTML5
- Modular CSS3 (`Bodoni Moda` + `Jost`, `tabular-nums`, Phi `61.8%:38.2%` CSS Grid & Flexbox)
- Vanilla ES6+ JavaScript (`fetch`, `AbortController`, `localStorage`, inline SVG data visualization)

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
- [`index.html`](index.html): Broadsheet & Noir rail markup
- [`style.css`](style.css): Daylight Broadsheet + Noir Rail stylesheet
- [`script.js`](script.js): Live FX fetch, 7D/14D/30D trajectory SVG, spread execution desk, converter, and watchlist state
- [`docs/archive/`](docs/archive/): Archived project screenshots (`Screenshot_Hasil_Pengujian_Gabungan.jpg`, `Screenshot_Prompt_IBM_Bob_Gabungan.jpg`, and historical prompt captures)

## Author
Muhammad Sultan Hafidz Herawan · S1 Sistem Informasi · Fakultas Teknologi Cerdas (FTC) · Universitas Dian Nuswantoro (UDINUS)
