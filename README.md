# KursRupiah Live — Editorial Financial Dashboard

**KursRupiah Live** adalah portal pemantauan nilai tukar Rupiah (IDR) terhadap mata uang asing dunia secara real-time yang mengadopsi estetika koran finansial premium (*High-End Editorial Financial Journal*) dengan palet warna aristokrat: **Concrete** (`#ece6df`), **Aquamarine** (`#0f3f49`), dan **Burgundy** (`#7f0508`).

Proyek ini dibangun sebagai tugas akhir **Capstone Project** dalam program **Hacktiv8 x IBM SkillsBuild University Education** menggunakan **IBM Bob** (mode *Agent*) dengan metodologi **3-Layer Prompting & Targeted Refinement**.

---

## 🌐 Live Demo & Repository
* **Live Demo (GitHub Pages):** [https://e6nola.github.io/kursrupiah-live/](https://e6nola.github.io/kursrupiah-live/)
* **GitHub Repository:** [https://github.com/E6nola/kursrupiah-live](https://github.com/E6nola/kursrupiah-live)

---

## ✨ Fitur Utama
1. **Live Header & Real-time Clock**: Penunjuk jam dan tanggal WIB yang berdetak secara langsung, indikator denyut koneksi API, dan tombol perbarui data kurs.
2. **Kartu Valuta Utama (Top Currencies)**: Kartu sorotan kurs untuk 4 mata uang terpopuler (**USD, EUR, SGD, JPY**) lengkap dengan format nominal Rupiah dan indikator tren naik/turun.
3. **Kalkulator Konversi Valas Cepat**: Konversi dua arah (IDR ke Valas / Valas ke IDR) dengan tombol tukar (*swap*) dan tombol preset nominal cepat (`Rp 500 Rb`, `Rp 1 Juta`, `Rp 5 Juta`, `$100`, `$500`).
4. **Katalog Kurs Lengkap & Filter Wilayah**: Daftar 15+ mata uang dunia dengan kolom pencarian instan dan tab filter wilayah (*Semua*, *Asia Tenggara*, *Asia Pasifik*, *Amerika & Eropa*, *Timur Tengah*).
5. **Zero-Auth Real-time API**: Mengambil data kurs terbaru secara langsung menggunakan `fetch()` ke endpoint publik bebas API key (`https://open.er-api.com/v6/latest/IDR`).

---

## 🎨 Palet Warna & Tipografi Editorial
* **Concrete (`#ece6df`)**: Latar belakang bernuansa ivory/krem hangat khas koran finansial premium.
* **Aquamarine (`#0f3f49`)**: Deep teal tegas untuk teks primer, logo, dan kontainer utama.
* **Burgundy (`#7f0508`)**: Aksen marun anggur untuk penekanan tren dan aksi khusus.
* **Tipografi**:
  * *Playfair Display* (Headings & Brand Title)
  * *Plus Jakarta Sans* (Body Text & Labels)
  * *JetBrains Mono* (Tabular Currency Numbers)

---

## 🏗️ Struktur Berkas
```
IMB-IT/
├── index.html     # Struktur semantik antarmuka web
├── style.css      # Styling kustom palet editorial & animasi
├── script.js       # Logika realtime fetch API & kalkulator
└── README.md      # Dokumentasi resmi proyek
```
