# PRISMA POS (POSO) — Backend API (Node.js + Express + MySQL)

> **Migrasi Resmi dari Google Apps Script ke MySQL**:  
> Seluruh layanan backend dan basis data POSO (**PRISMA POS**) telah dimigrasikan dari Google Apps Script / Google Sheets ke **Node.js + Express 5 REST API** dengan basis data relasional **MySQL** (*Dual-Mode*: **MySQL Lokal / MariaDB / XAMPP** dan **Cloud Aiven for MySQL**).

---

## Struktur Direktori Backend (`server/`)

```text
server/
├── server.js                  # Entry point Express API server (default port 5001)
├── config/
│   └── db.js                  # Connection pool MySQL + Dynamic Hot-Swap Proxy + SSL resolver
├── controllers/
│   ├── authController.js      # Login, registrasi agen, MFA (OTP Email / TOTP), profil & sesi
│   ├── ticketController.js    # CRUD tiket, thread chat, lampiran, SLA & Request Reopen
│   ├── userController.js      # Manajemen user, role, izin granular, regions & offices
│   ├── approvalController.js  # Persetujuan / penolakan registrasi akun baru
│   ├── analyticsController.js # Statistik monitoring, kinerja operator, audit log & Telegram
│   └── dbConfigController.js  # Uji koneksi, hot-swap DB online/offline & migrasi via web
├── database/
│   ├── migrate.js             # Migrasi skema & seeding master (regions, offices, roles, permissions)
│   ├── harden.js              # Security hardening migration (MFA, sessions, trusted_devices, limits)
│   ├── migrate_agen_pos.js    # Penambahan kolom phone & nopen untuk Portal Mitra Agen Pos
│   ├── seed_portfolio.js      # Seeding akun demo & data tiket/thread lengkap
│   └── test-connection.js     # Uji koneksi MySQL (npm run test:db)
├── middleware/                # Auth JWT, RBAC permission guard, security headers & rate limit
├── routes/
│   └── api.js                 # Definisi endpoint /api/*
└── utils/                     # Helper auth, TOTP, email SMTP (Nodemailer), Telegram & audit
```

---

## Perintah Cepat Backend

Jalankan dari direktori root proyek (`POSO/`):

```bash
# 1. Uji koneksi ke MySQL (lokal atau Aiven) sesuai .env
npm run test:db

# 2. Inisialisasi skema tabel & data master (regions, offices, roles, permissions)
npm run migrate

# 3. Pastikan kolom khusus Agen Pos (phone, nopen) tersedia
node server/database/migrate_agen_pos.js

# 4. (Opsional) Isi data demo akun & tiket untuk pengujian/portofolio
node server/database/seed_portfolio.js

# 5. Jalankan backend API saja (watch mode di http://127.0.0.1:5001)
npm run server

# 6. Jalankan backend + frontend bersamaan
npm run dev
```

---

## Panduan Lengkap & Arsip Legacy

- Panduan instalasi lengkap MySQL Lokal (XAMPP/MariaDB/Ubuntu) dan Cloud Aiven: lihat [PANDUAN_SETUP_BACKEND.md](./PANDUAN_SETUP_BACKEND.md).
- Script Google Apps Script lama (`Code.gs` / `appsscript.json`) sudah **dinonaktifkan** dan diarsipkan di [`../archive/legacy_gas/`](../archive/legacy_gas/).
