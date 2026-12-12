# PANDUAN LENGKAP SETTING & DEPLOYMENT BACKEND "POSO (PRISMA POS)"
## Node.js + Express REST API + Database Relasional MySQL

Panduan ini berisi langkah-langkah praktis untuk memasang, mengonfigurasi, melakukan migrasi database, dan menjalankan backend aplikasi **POSO (PRISMA POS)** menggunakan **Node.js, Express 5, dan MySQL** (*mendukung mode **MySQL Lokal / XAMPP / MariaDB / Ubuntu** maupun **Cloud Aiven for MySQL***).

> **Catatan Migrasi:** Backend lama berbasis Google Apps Script & Google Sheets sudah tidak digunakan lagi dan diarsipkan di [`archive/legacy_gas/`](../archive/legacy_gas/). Seluruh penyimpanan data kini menggunakan MySQL relasional.

---

## DAFTAR ISI
1. [Prasyarat](#1-prasyarat)
2. [Langkah 1: Menyiapkan Database MySQL (Lokal atau Cloud)](#2-langkah-1-menyiapkan-database-mysql-lokal-atau-cloud)
3. [Langkah 2: Mengatur Variabel Lingkungan (`.env`)](#3-langkah-2-mengatur-variabel-lingkungan-env)
4. [Langkah 3: Instalasi Dependensi & Uji Koneksi Database](#4-langkah-3-instalasi-dependensi--uji-koneksi-database)
5. [Langkah 4: Migrasi Skema & Seeding Data Demo](#5-langkah-4-migrasi-skema--seeding-data-demo)
6. [Langkah 5: Menjalankan Server Backend & Aplikasi](#6-langkah-5-menjalankan-server-backend--aplikasi)
7. [Langkah 6: Berpindah Mode Database via Web Admin](#7-langkah-6-berpindah-mode-database-via-web-admin)
8. [Daftar Akun Default (Demo & Pengujian)](#8-daftar-akun-default-demo--pengujian)
9. [Troubleshooting & Kendala Umum](#9-troubleshooting--kendala-umum)

---

## 1. PRASYARAT
- **Node.js** versi `18.x` atau `20.x` LTS (disertai `npm`).
- **Database MySQL** (pilih salah satu):
  - **Mode Lokal / On-Premise:** MySQL `5.7+` / `8.0+` atau MariaDB `10.3+` (misalnya **XAMPP**, **Laragon**, atau **MySQL Server di Ubuntu**).
  - **Mode Cloud:** Kluster **Aiven for MySQL** (lengkap dengan sertifikat CA `ca.pem` untuk koneksi SSL/TLS).

---

## 2. LANGKAH 1: MENYIAPKAN DATABASE MYSQL (LOKAL ATAU CLOUD)

### Opsi A: Menggunakan MySQL Lokal (XAMPP / Laragon / Ubuntu Server)
1. Nyalakan layanan **MySQL** (pada XAMPP Control Panel, klik **Start** pada modul `MySQL`).
2. Buka **phpMyAdmin** (`http://localhost/phpmyadmin/`) atau terminal MySQL, lalu buat database kosong bernama `defaultdb` (atau nama lain sesuai preferensi Anda):
   ```sql
   CREATE DATABASE IF NOT EXISTS defaultdb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. Catat parameter koneksi lokal:
   - Host: `127.0.0.1`
   - Port: `3306`
   - User: `root` (atau user MySQL yang Anda buat)
   - Password: *(kosong pada default XAMPP)*
   - SSL: `false`

### Opsi B: Menggunakan Cloud Aiven for MySQL
1. Buat atau buka layanan **MySQL** di [Aiven Console](https://console.aiven.io/).
2. Salin **Host**, **Port** (umumnya bukan `3306`, misal `21970`), **User** (`avnadmin`), **Password**, dan **Database** (`defaultdb`).
3. Unduh **CA Certificate** (`ca.pem`) dari Aiven Console dan simpan di folder root proyek `POSO/ca.pem`.

---

## 3. LANGKAH 2: MENGATUR VARIABEL LINGKUNGAN (`.env`)

Salin file contoh `.env.example` menjadi `.env` di folder root `POSO/`:

```bash
cp .env.example .env
```

### Contoh Konfigurasi `.env` untuk MySQL Lokal (XAMPP / MariaDB):
```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=defaultdb
DB_SSL=false

PORT=5001
JWT_SECRET=ganti_dengan_kunci_rahasia_jwt_yang_panjang_dan_aman

# SMTP Mailer (Opsional: untuk pengiriman kode OTP MFA via Email)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=email-anda@gmail.com
SMTP_PASS=app-password-16-karakter
EMAIL_FROM="PRISMA POS Helpdesk Agen" <email-anda@gmail.com>

# Telegram Bot Gateway (Opsional: notifikasi grup helpdesk)
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
TELEGRAM_NOTIF_ENABLED=false
APP_BASE_URL=http://localhost:3000
```

### Contoh Penyesuaian `.env` untuk Cloud Aiven for MySQL:
```env
DB_HOST=your-mysql-host.aivencloud.com
DB_PORT=21970
DB_USER=avnadmin
DB_PASSWORD=YOUR_AIVEN_PASSWORD
DB_NAME=defaultdb
DB_SSL=true
DB_SSL_CA=ca.pem
```

---

## 4. LANGKAH 3: INSTALASI DEPENDENSI & UJI KONEKSI DATABASE

Dari direktori root proyek (`POSO/`), jalankan:

```bash
# 1. Pasang seluruh package backend & frontend
npm install

# 2. Uji koneksi ke server MySQL
npm run test:db
```

Jika berhasil, terminal akan menampilkan:
```text
Status      : Terhubung (CONNECTED)
Query 1+2   : 3 (Expected: 3)
Database    : defaultdb (Expected: defaultdb)
```

---

## 5. LANGKAH 4: MIGRASI SKEMA & SEEDING DATA DEMO

Jalankan skrip migrasi untuk membuat seluruh 18 tabel relasional (berdasarkan `schema.sql` dan `server/database/harden.js`) beserta data master organisasi & hak akses:

```bash
# 1. Buat skema tabel, indeks keamanan, regions, offices, roles, & permissions
npm run migrate

# 2. Pastikan kolom phone & nopen untuk Portal Agen Pos tersedia di tabel users
node server/database/migrate_agen_pos.js

# 3. (Opsional) Isi data demo akun pengguna, tiket contoh, & percakapan awal
node server/database/seed_portfolio.js
```

> **Catatan:** File SQL mentah juga tersedia di [`schema.sql`](../schema.sql) dan [`database/poso_helpdesk.sql`](../database/poso_helpdesk.sql), namun menjalankan `npm run migrate` sangat disarankan karena otomatis menyinkronkan indeks keamanan (`harden.js`) dan katalog RBAC terbaru.

---

## 6. LANGKAH 5: MENJALANKAN SERVER BACKEND & APLIKASI

```bash
# Menjalankan Backend API saja (http://127.0.0.1:5001)
npm run server

# ATAU menjalankan Backend + Frontend Vite sekaligus (disarankan untuk development)
npm run dev
```

Verifikasi kesehatan API backend dengan membuka endpoint berikut di browser atau terminal:
- Root server: `http://127.0.0.1:5001/`
- Health check + latensi MySQL: `http://127.0.0.1:5001/api/health`
- Status SMTP email: `http://127.0.0.1:5001/api/smtp-status`
- Frontend aplikasi (dengan proxy `/api` otomatis ke port `5001`): `http://localhost:3000`

---

## 7. LANGKAH 6: BERPINDAH MODE DATABASE VIA WEB ADMIN

POSO (PRISMA POS) memiliki fitur **Dynamic Database Switcher** tanpa perlu restart server:
1. Masuk sebagai **Administrator** (`admin@poso.local`).
2. Buka menu **Pengaturan layanan** di sidebar kiri (`/dashboard?view=settings`).
3. Pilih preset **Mode Offline (MySQL Lokal / XAMPP)** atau **Mode Online (Aiven MySQL)**.
4. Klik **Uji Koneksi Target** untuk memeriksa latensi & ketersediaan tabel, lalu simpan konfigurasi (otomatis diperbarui ke `.env` dan tercatat di `audit_logs`).
5. Jika target database masih kosong, klik tombol **Inisialisasi Skema & Akun** untuk menjalankan migrasi langsung dari antarmuka web.

---

## 8. DAFTAR AKUN DEFAULT (DEMO & PENGUJIAN)

Setelah menjalankan `seed_portfolio.js`, akun berikut tersedia untuk login (lihat detail lengkap di [`AKUN_DEMO_LOGIN.txt`](../AKUN_DEMO_LOGIN.txt)):

| Peran (Role) | Alamat Email | Kata Sandi | Cakupan (*Scope*) | Keterangan |
|---|---|---|---|---|
| **ADMIN** | `admin@poso.local` | `Admin123!` | GLOBAL | Super Administrator (Pusat) |
| **PETUGAS_UPT** | `operator@poso.local` | `Operator123!` | GLOBAL | Petugas Helpdesk & Triase |
| **PETUGAS_UPT** | `upt.ti@poso.local` | `Poso123!` | GLOBAL | UPT TI & Sistem Informasi |
| **PETUGAS_UPT** | `upt.sarpras@poso.local` | `Poso123!` | GLOBAL | UPT Sarana & Prasarana |
| **UPT_LUAR** | `andi.cabang@poso.local` | `Poso123!` | OFFICE | Staf Operasional KCU Bandung |
| **UPT_LUAR** | `budi.regional3@poso.local` | `Poso123!` | OFFICE | Supervisor Regional 3 |
| **UPT_LUAR** | `dewi@gmail.com` | `Poso123!` | OFFICE | Pelapor / Mitra Eksternal (MFA OTP Email) |
| **UPT_LUAR (Pending)** | `hendra.pending@poso.local` | `Poso123!` | OFFICE | Menunggu persetujuan Admin |

---

## 9. TROUBLESHOOTING & KENDALA UMUM

### Q1: Error `ECONNREFUSED 127.0.0.1:3306` saat menjalankan `npm run test:db`
- **Penyebab:** Layanan MySQL lokal (XAMPP / Laragon / service MySQL) belum berjalan, atau port MySQL berbeda.
- **Solusi:** Pastikan MySQL aktif pada port `3306` dan cocokkan `DB_HOST` serta `DB_PORT` di `.env`.

### Q2: Error `ER_BAD_DB_ERROR: Unknown database 'defaultdb'`
- **Penyebab:** Database target (`defaultdb` atau nama di `DB_NAME`) belum dibuat di server MySQL lokal.
- **Solusi:** Buat database terlebih dahulu lewat phpMyAdmin atau perintah `CREATE DATABASE defaultdb;`, lalu jalankan `npm run migrate`.

### Q3: Frontend menampilkan error `503 Backend API PRISMA POS (port 5001) tidak merespons`
- **Penyebab:** Server frontend Vite (`localhost:3000`) berjalan tanpa server backend (`127.0.0.1:5001`).
- **Solusi:** Jalankan `npm run dev` (menjalankan backend dan frontend sekaligus) atau jalankan `npm run server` di terminal terpisah.

### Q4: Koneksi ke Aiven MySQL gagal dengan error sertifikat / handshake SSL
- **Penyebab:** `DB_SSL` belum bernilai `true` atau file `ca.pem` tidak ditemukan.
- **Solusi:** Pastikan `DB_SSL=true` di `.env` dan file `ca.pem` berada di root folder `POSO/` (atau atur path di `DB_SSL_CA`).
