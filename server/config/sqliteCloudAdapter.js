import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { get as blobGet, put as blobPut } from '@vercel/blob';
import { hashPassword } from '../utils/auth.js';
import { seedRegions, seedOffices, seedRoles, seedPermissions } from '../database/catalog.js';

const BLOB_PATHNAME = process.env.SQLITE_BLOB_PATH || 'poso-db/poso_v1.sqlite';
const JSON_COLUMNS = new Set(['attachments', 'mfa_backup_codes']);
const DATETIME_REGEX = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const ISO_INPUT_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

function toUtcSqlDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 19).replace('T', ' ');
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function parseSqlDateMs(val) {
  if (!val) return NaN;
  if (val instanceof Date) return val.getTime();
  const s = String(val).trim();
  if (DATETIME_REGEX.test(s)) return new Date(s.replace(' ', 'T') + '.000Z').getTime();
  return new Date(s).getTime();
}

function unitToMs(unit) {
  switch (String(unit || '').toUpperCase()) {
    case 'SECOND': return 1000;
    case 'MINUTE': return 60 * 1000;
    case 'HOUR': return 3600 * 1000;
    case 'DAY': return 86400 * 1000;
    default: return 1000;
  }
}

async function streamToBuffer(readableStream) {
  const reader = readableStream.getReader();
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

function registerMysqlFunctions(db, dbName) {
  let sqliteVer = '3.49';
  try {
    const r = db.prepare('SELECT sqlite_version() AS v').get();
    if (r?.v) sqliteVer = r.v;
  } catch {}

  db.function('NOW', () => toUtcSqlDate(new Date()));
  db.function('DATABASE', () => dbName || 'defaultdb');
  db.function('VERSION', () => `${sqliteVer}-VercelCloudBlob`);
  db.function('IF', (cond, truthy, falsy) => (cond && cond !== 0 && cond !== '0' ? truthy : falsy));
  db.function('GET_LOCK', (_name, _timeout) => 1);
  db.function('RELEASE_LOCK', (_name) => 1);
  db.function('JSON_LENGTH', (val) => {
    if (val === null || val === undefined || val === '') return 0;
    try {
      const parsed = typeof val === 'string' ? JSON.parse(val) : val;
      if (Array.isArray(parsed)) return parsed.length;
      if (parsed && typeof parsed === 'object') return Object.keys(parsed).length;
      return 0;
    } catch {
      return 0;
    }
  });
  db.function('MYSQL_DATE_ADD', (baseVal, amount, unit) => {
    const baseMs = parseSqlDateMs(baseVal);
    const startMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
    const deltaMs = Number(amount || 0) * unitToMs(unit);
    return toUtcSqlDate(new Date(startMs + deltaMs));
  });
  db.function('MYSQL_TIMESTAMPDIFF', (unit, startVal, endVal) => {
    const startMs = parseSqlDateMs(startVal);
    const endMs = parseSqlDateMs(endVal);
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
    return (endMs - startMs) / unitToMs(unit);
  });
}

const CORE_SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS regions (
  region_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS offices (
  office_id TEXT PRIMARY KEY,
  region_id TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'KC',
  address TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_offices_region_id ON offices (region_id);
CREATE INDEX IF NOT EXISTS idx_offices_code ON offices (code);

CREATE TABLE IF NOT EXISTS roles (
  role_code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT DEFAULT NULL,
  default_scope TEXT NOT NULL DEFAULT 'OFFICE',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_permissions_module ON permissions (module);

CREATE TABLE IF NOT EXISTS role_permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_code TEXT NOT NULL,
  permission_id INTEGER NOT NULL,
  effect TEXT NOT NULL DEFAULT 'ALLOW',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (role_code, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT DEFAULT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'UPT_LUAR',
  is_active INTEGER NOT NULL DEFAULT 1,
  account_status TEXT NOT NULL DEFAULT 'ACTIVE',
  region_id TEXT DEFAULT NULL,
  office_id TEXT DEFAULT NULL,
  data_scope TEXT NOT NULL DEFAULT 'OFFICE',
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT DEFAULT NULL,
  last_login_at TEXT DEFAULT NULL,
  nip TEXT DEFAULT NULL,
  nopen TEXT DEFAULT NULL,
  department TEXT DEFAULT NULL,
  role_title TEXT DEFAULT NULL,
  position TEXT DEFAULT NULL,
  created_by TEXT DEFAULT NULL,
  password_reset_required INTEGER NOT NULL DEFAULT 0,
  totp_secret TEXT DEFAULT NULL,
  totp_pending_secret TEXT DEFAULT NULL,
  totp_pending_until TEXT DEFAULT NULL,
  totp_last_step INTEGER NOT NULL DEFAULT 0,
  mfa_backup_codes TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  permission_id INTEGER NOT NULL,
  effect TEXT NOT NULL DEFAULT 'ALLOW',
  granted_by TEXT DEFAULT 'system',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, permission_id)
);

CREATE TABLE IF NOT EXISTS tickets (
  ticket_id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  category TEXT NOT NULL,
  department TEXT DEFAULT NULL,
  topic TEXT DEFAULT NULL,
  location TEXT DEFAULT NULL,
  region_id TEXT DEFAULT NULL,
  office_id TEXT DEFAULT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'open',
  channel TEXT NOT NULL DEFAULT 'web',
  requester_id TEXT DEFAULT NULL,
  requester_name TEXT DEFAULT NULL,
  requester_email TEXT NOT NULL,
  requester_phone TEXT DEFAULT NULL,
  requester_nip TEXT DEFAULT NULL,
  assigned_upt TEXT DEFAULT NULL,
  assigned_operator TEXT DEFAULT NULL,
  sla_due_at TEXT DEFAULT NULL,
  resolved_at TEXT DEFAULT NULL,
  closed_at TEXT DEFAULT NULL,
  is_archived INTEGER NOT NULL DEFAULT 0,
  reopen_status TEXT NOT NULL DEFAULT 'NONE',
  attachments TEXT DEFAULT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  idempotency_key TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (requester_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_tickets_created ON tickets (created_at);
CREATE INDEX IF NOT EXISTS idx_tickets_requester ON tickets (requester_email);
CREATE INDEX IF NOT EXISTS idx_ticket_scope_created ON tickets (office_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_requester_created ON tickets (requester_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_status_created ON tickets (status, created_at);

CREATE TABLE IF NOT EXISTS threads (
  thread_id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  message TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'public',
  idempotency_key TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (ticket_id, sender_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_thread_ticket_date ON threads (ticket_id, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  log_id TEXT PRIMARY KEY,
  ticket_id TEXT DEFAULT NULL,
  actor_id TEXT DEFAULT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT DEFAULT NULL,
  entity_id TEXT DEFAULT NULL,
  details TEXT DEFAULT NULL,
  description TEXT DEFAULT NULL,
  ip_address TEXT DEFAULT NULL,
  user_agent TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_actor_action_date ON audit_logs (actor_id, action, created_at);

CREATE TABLE IF NOT EXISTS settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL,
  description TEXT DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS registration_approvals (
  approval_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  reviewed_by TEXT DEFAULT NULL,
  reviewer_name TEXT DEFAULT NULL,
  rejection_reason TEXT DEFAULT NULL,
  reviewed_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reg_status ON registration_approvals (status);

CREATE TABLE IF NOT EXISTS mfa_challenges (
  challenge_id TEXT PRIMARY KEY,
  challenge_token TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  otp_code TEXT DEFAULT NULL,
  otp_hash TEXT DEFAULT NULL,
  expires_at TEXT NOT NULL,
  is_used INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  remember_me INTEGER NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT 'email',
  purpose TEXT NOT NULL DEFAULT 'login',
  last_sent_at TEXT DEFAULT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_challenge_user ON mfa_challenges (user_id);

CREATE TABLE IF NOT EXISTS login_sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  ip_address TEXT DEFAULT NULL,
  user_agent TEXT DEFAULT NULL,
  last_activity_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  is_revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON login_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON login_sessions (expires_at, is_revoked);

CREATE TABLE IF NOT EXISTS ticket_reopen_requests (
  request_id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  requester_id TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  requester_email TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  reviewed_by TEXT DEFAULT NULL,
  reviewer_name TEXT DEFAULT NULL,
  review_note TEXT DEFAULT NULL,
  reviewed_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reopen_ticket ON ticket_reopen_requests (ticket_id);
CREATE INDEX IF NOT EXISTS idx_reopen_status ON ticket_reopen_requests (status);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS request_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_limit_expiry ON request_limits (expires_at);

CREATE TABLE IF NOT EXISTS trusted_devices (
  device_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  device_token_hash TEXT NOT NULL,
  device_name TEXT DEFAULT NULL,
  ip_address TEXT DEFAULT NULL,
  user_agent TEXT DEFAULT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_trusted_user ON trusted_devices (user_id);
CREATE INDEX IF NOT EXISTS idx_trusted_token ON trusted_devices (device_token_hash);
CREATE INDEX IF NOT EXISTS idx_trusted_expiry ON trusted_devices (expires_at);
`;

async function seedInitialDatabase(db) {
  db.exec(CORE_SQLITE_SCHEMA);

  const regStmt = db.prepare('INSERT OR IGNORE INTO regions (region_id, code, name, description) VALUES (?, ?, ?, ?)');
  for (const r of seedRegions) regStmt.run(r.region_id, r.code, r.name, r.description);

  const offStmt = db.prepare('INSERT OR IGNORE INTO offices (office_id, region_id, code, name, type, address) VALUES (?, ?, ?, ?, ?, ?)');
  for (const o of seedOffices) offStmt.run(o.office_id, o.region_id, o.code, o.name, o.type, o.address);

  const roleStmt = db.prepare('INSERT OR IGNORE INTO roles (role_code, name, description, default_scope) VALUES (?, ?, ?, ?)');
  for (const r of seedRoles) roleStmt.run(r.role_code, r.name, r.description, r.default_scope);

  const permStmt = db.prepare('INSERT OR IGNORE INTO permissions (code, name, module, action, description) VALUES (?, ?, ?, ?, ?)');
  for (const p of seedPermissions) permStmt.run(p.code, p.name, p.module, p.action, p.desc);

  const allPerms = db.prepare('SELECT id, code FROM permissions').all();
  const staffCodes = [
    'dashboard.view', 'ticket.view', 'ticket.create', 'ticket.update', 'ticket.reply',
    'ticket.assign', 'ticket.claim', 'ticket.change_status', 'ticket.change_priority',
    'ticket.triage', 'ticket.request_info', 'ticket.resolve', 'ticket.reopen',
    'ticket.close', 'ticket.export', 'monitoring.view', 'analytics.view', 'sla.view'
  ];
  const reporterCodes = ['dashboard.view', 'ticket.create', 'ticket.view_own', 'ticket.reply_own'];
  const rpStmt = db.prepare('INSERT OR IGNORE INTO role_permissions (role_code, permission_id, effect) VALUES (?, ?, ?)');
  for (const role of ['ADMIN', 'PETUGAS_UPT', 'UPT_LUAR']) {
    for (const perm of allPerms) {
      const effect = role === 'ADMIN' || (role === 'PETUGAS_UPT' ? staffCodes : reporterCodes).includes(perm.code) ? 'ALLOW' : 'DENY';
      rpStmt.run(role, perm.id, effect);
    }
  }

  db.prepare("INSERT OR IGNORE INTO schema_migrations (version) VALUES ('20260910-security-v1')").run();

  const userCountRow = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (Number(userCountRow?.c || 0) > 0) return false;

  const adminPass = await hashPassword('Admin123!');
  const opPass = await hashPassword('Operator123!');
  const defaultPass = await hashPassword('Poso123!');

  const users = [
    ['USR-ADMIN01', 'Administrator PRISMA POS', 'admin@poso.local', '081122334455', adminPass, 'ADMIN', 1, 'ACTIVE', 'REG-PUSAT', 'OFC-PUSAT', 'GLOBAL', 'Direktorat Operasi & TI Kantor Pusat', 'Super Administrator', 'Head of Service Desk Operations', '198801152010121001', 'POS-PUSAT-001'],
    ['USR-OP01', 'Rian Pratama, S.Kom', 'operator@poso.local', '081234567890', opPass, 'PETUGAS_UPT', 1, 'ACTIVE', 'REG-PUSAT', 'OFC-PUSAT', 'GLOBAL', 'UPT Pengendalian Operasi & Transportasi', 'Helpdesk Senior', 'Petugas Helpdesk & Triase', '199203102015031002', 'OP-PUSAT-01'],
    ['USR-OP02', 'Dimas Wicaksono', 'upt.ti@poso.local', '081345678901', defaultPass, 'PETUGAS_UPT', 1, 'ACTIVE', 'REG-PUSAT', 'OFC-PUSAT', 'GLOBAL', 'UPT TI & Sistem Informasi', 'Network & System Engineer', 'Spesialis Jaringan & Infrastruktur', '199407222018021003', 'OP-TI-02'],
    ['USR-OP03', 'Fajar Nugraha', 'upt.sarpras@poso.local', '081456789012', defaultPass, 'PETUGAS_UPT', 1, 'ACTIVE', 'REG-PUSAT', 'OFC-PUSAT', 'GLOBAL', 'UPT Sarana & Prasarana (CGS)', 'Facility Management Officer', 'Petugas Sarana & Prasarana', '199011052014011004', 'OP-CGS-03'],
    ['USR-UPT01', 'Andi Saputra', 'andi.cabang@poso.local', '081223344556', defaultPass, 'UPT_LUAR', 1, 'ACTIVE', 'REG-03', 'OFC-KCU-BDG', 'OFFICE', 'Operasional Loket KCU Bandung', 'Petugas Layanan Loket', 'Customer Service & Loket Pos', '199605142020121005', '6812001'],
    ['USR-UPT02', 'Budi Hartono', 'budi.regional3@poso.local', '081399887766', defaultPass, 'UPT_LUAR', 1, 'ACTIVE', 'REG-03', 'OFC-KC-CMH', 'OFFICE', 'Mitra Agen Pos Cimahi Tengah', 'Pengelola Mitra Agen', 'Mitra Agen Pos Mandiri', '6812002', '6812002'],
    ['USR-UPT03', 'Dewi Lestari', 'dewi@gmail.com', '081544332211', defaultPass, 'UPT_LUAR', 1, 'ACTIVE', 'REG-03', 'OFC-KCU-BDG', 'OFFICE', 'Mitra Agen Pos Dago', 'Pelapor / Pengelola Agen', 'Mitra Agen Pos', '6812003', '6812003'],
    ['USR-PEND01', 'Hendra Gunawan', 'hendra.pending@poso.local', '081809112233', defaultPass, 'UPT_LUAR', 0, 'PENDING', 'REG-03', 'OFC-KC-CMH', 'OFFICE', 'Agen Pos Cimahi Selatan', 'Calon Mitra Agen Pos', 'Pemilik Agen Pos Baru', '6812099', '6812099'],
    ['USR-PEND02', 'Siti Rahmawati', 'siti.pending@poso.local', '081298765432', defaultPass, 'UPT_LUAR', 0, 'PENDING', 'REG-03', 'OFC-KCU-BDG', 'OFFICE', 'Agen Pos Sukajadi Bandung', 'Calon Mitra Agen Pos', 'Pemilik Agen Pos Baru', '6812100', '6812100']
  ];

  const userStmt = db.prepare(`
    INSERT OR IGNORE INTO users (
      user_id, name, email, phone, password_hash, role, is_active, account_status,
      region_id, office_id, data_scope, department, role_title, position, nip, nopen
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of users) userStmt.run(...u);

  const upStmt = db.prepare("INSERT OR IGNORE INTO user_permissions (user_id, permission_id, effect, granted_by) VALUES ('USR-ADMIN01', ?, 'ALLOW', 'system')");
  for (const p of allPerms) upStmt.run(p.id);

  const twoHoursAgo = toUtcSqlDate(new Date(Date.now() - 2 * 3600000));
  const threeHoursAgo = toUtcSqlDate(new Date(Date.now() - 3 * 3600000));
  const oneHourAgo = toUtcSqlDate(new Date(Date.now() - 3600000));
  const fortyFiveMinAgo = toUtcSqlDate(new Date(Date.now() - 45 * 60000));

  const aprStmt = db.prepare('INSERT OR IGNORE INTO registration_approvals (approval_id, user_id, status, reviewer_name, rejection_reason, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  aprStmt.run('APR-2026-001', 'USR-PEND01', 'PENDING', null, null, twoHoursAgo);
  aprStmt.run('APR-2026-002', 'USR-PEND02', 'PENDING', null, null, twoHoursAgo);
  aprStmt.run('APR-2026-003', 'USR-UPT01', 'APPROVED', 'Administrator PRISMA POS', null, twoHoursAgo);

  const sampleTickets = [
    ['TKT-2026-001', 'Kendala Sinkronisasi Manifest & Barcode Resi PosAja Gagal Terbit', 'Pengendalian Operasi', 'Pengendalian Operasi', 'PosAja & Drop Point', 'KCU Bandung 40000', 'REG-03', 'OFC-KCU-BDG', 'Terjadi kegagalan sinkronisasi saat kurir melakukan submit data manifest pengiriman barang malam hari. Resi tidak terbaca di server pusat dan status stuck di pending sync. Mohon bantuan re-indexing dan sinkronisasi manual.', 'Urgent', 'open', 'web', 'Andi Saputra', 'andi.cabang@poso.local', '081223344556', '6812001', 'USR-UPT01', 'UPT Pengendalian Operasi & Transportasi', null, toUtcSqlDate(new Date(Date.now() + 4 * 3600000)), null, null, 0, threeHoursAgo],
    ['TKT-2026-002', 'Koneksi Jaringan VPN Kantor Cabang Cimahi Sering Terputus (RTO)', 'TI & Sistem Informasi', 'TI & Sistem Informasi', 'Jaringan Wi-Fi, LAN, & VPN', 'KC Cimahi 40500', 'REG-03', 'OFC-KC-CMH', 'Sejak pukul 08:30 WIB, koneksi VPN kantor pos cabang Cimahi mengalami request timed out (RTO) berulang setiap 5 menit. Layanan loket terganggu saat memproses transaksi nasabah.', 'High', 'in_progress', 'web', 'Budi Hartono', 'budi.regional3@poso.local', '081399887766', '6812002', 'USR-UPT02', 'UPT TI & Sistem Informasi', 'USR-OP02', toUtcSqlDate(new Date(Date.now() + 6 * 3600000)), null, null, 0, threeHoursAgo],
    ['TKT-2026-003', 'Permintaan Reset Password Akun POSPay Loket Kasir Agen Dago', 'Pengendalian Operasi', 'Pengendalian Operasi', 'POSPay & Giropos Loket Agen', 'KCU Bandung 40000', 'REG-03', 'OFC-KCU-BDG', 'Akun kasir loket POSPay atas nama Agen Pos Dago terblokir karena 3 kali salah memasukkan PIN transaksi harian. Mohon bantuan unlock dan kirimkan temporary password ke WhatsApp terdaftar.', 'Medium', 'waiting', 'web', 'Dewi Lestari', 'dewi@gmail.com', '081544332211', '6812003', 'USR-UPT03', 'UPT Pengendalian Operasi & Transportasi', 'USR-OP01', toUtcSqlDate(new Date(Date.now() + 12 * 3600000)), null, null, 0, threeHoursAgo],
    ['TKT-2026-004', 'Printer Thermal Bukti Transaksi Loket Mengeluarkan Karakter Cacat', 'TI & Sistem Informasi', 'TI & Sistem Informasi', 'Perangkat Kasir & POS Terminal', 'KCU Bandung 40000', 'REG-03', 'OFC-KCU-BDG', 'Printer cetak resi loket 02 mengeluarkan karakter simbol acak setiap kali mencetak struk POSPay. Driver sudah di-reinstall namun kendala tetap terjadi.', 'Medium', 'resolved', 'web', 'Andi Saputra', 'andi.cabang@poso.local', '081223344556', '6812001', 'USR-UPT01', 'UPT TI & Sistem Informasi', 'USR-OP02', toUtcSqlDate(new Date(Date.now() + 8 * 3600000)), null, oneHourAgo, 0, threeHoursAgo],
    ['TKT-2026-005', 'AC Ruang Server Kantor Pusat Cilaki Suhu Melebihi Batas Normal (31°C)', 'Corporate General Services (CGS)', 'Corporate General Services (CGS)', 'Fasilitas Gedung, Listrik, & AC', 'Kantor Pusat Cilaki Bandung', 'REG-PUSAT', 'OFC-PUSAT', 'Sensor suhu di ruang data center utama mendeteksi kenaikan suhu hingga 31 derajat Celsius akibat AC split unit 2 mengalami kebocoran freon. Diperlukan penanganan cepat oleh teknisi pendingin.', 'High', 'closed', 'web', 'Dimas Wicaksono', 'upt.ti@poso.local', '081345678901', '199407222018021003', 'USR-OP02', 'UPT Sarana & Prasarana (CGS)', 'USR-OP03', toUtcSqlDate(new Date(Date.now() - 86400000)), toUtcSqlDate(new Date(Date.now() - 72000000)), toUtcSqlDate(new Date(Date.now() - 75000000)), 1, threeHoursAgo],
    ['TKT-2026-006', 'Selisih Pembukuan Setoran Agen Pos via Virtual Account Giro Harian', 'Pengendalian Operasi', 'Pengendalian Operasi', 'POSPay & Giropos Loket Agen', 'KC Cimahi 40500', 'REG-03', 'OFC-KC-CMH', 'Terdapat ketidaksesuaian nominal setoran sebesar Rp 1.250.000 pada mutasi rekening koran harian dengan laporan mutasi sistem loket POSPay tanggal 13 Oktober.', 'Urgent', 'in_progress', 'web', 'Budi Hartono', 'budi.regional3@poso.local', '081399887766', '6812002', 'USR-UPT02', 'UPT Pengendalian Operasi & Transportasi', 'USR-OP01', toUtcSqlDate(new Date(Date.now() + 5 * 3600000)), null, null, 0, threeHoursAgo],
    ['TKT-2026-007', 'Pengajuan Penambahan Kuota Bandwidth Internet KCU Surabaya Jelang Peak Season', 'TI & Sistem Informasi', 'TI & Sistem Informasi', 'Jaringan Wi-Fi, LAN, & VPN', 'KCU Surabaya 60000', 'REG-05', 'OFC-KCU-SBY', 'Menghadapi lonjakan kiriman e-commerce akhir tahun, KCU Surabaya mengajukan eskalasi bandwidth dari 50 Mbps menjadi 150 Mbps untuk mendukung kelancaran sorter otomatis.', 'Low', 'open', 'web', 'Surabaya Dispatch', 'dispatch.sby@posindonesia.co.id', '081765432109', '198902112014021008', null, 'UPT TI & Sistem Informasi', null, toUtcSqlDate(new Date(Date.now() + 48 * 3600000)), null, null, 0, threeHoursAgo]
  ];

  const tktStmt = db.prepare(`
    INSERT OR IGNORE INTO tickets (
      ticket_id, subject, category, department, topic, location,
      region_id, office_id, description, priority, status, channel,
      requester_name, requester_email, requester_phone, requester_nip, requester_id,
      assigned_upt, assigned_operator, sla_due_at, closed_at, resolved_at, is_archived, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const t of sampleTickets) tktStmt.run(...t);

  const thStmt = db.prepare('INSERT OR IGNORE INTO threads (thread_id, ticket_id, sender_id, sender_name, sender_role, message, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  thStmt.run('TH-001-1', 'TKT-2026-002', 'USR-UPT02', 'Budi Hartono', 'UPT_LUAR', 'Mohon dicek apakah gateway router pusat sedang mengalami gangguan packet loss.', 'public', oneHourAgo);
  thStmt.run('TH-001-2', 'TKT-2026-002', 'USR-OP02', 'Dimas Wicaksono', 'PETUGAS_UPT', 'Halo Pak Budi, kami sedang melakukan trace route dari server pusat ke IP public KC Cimahi. Terlihat ada fluktuasi pada hop ke-4 ISP Telkom. Kami sedang koordinasi dengan NOC Telkom.', 'public', oneHourAgo);
  thStmt.run('TH-001-3', 'TKT-2026-002', 'USR-OP02', 'Dimas Wicaksono', 'PETUGAS_UPT', '[Internal] Telah dibuatkan tiket eskalasi ke Telkom Enterprise #INC-889102.', 'internal', oneHourAgo);
  thStmt.run('TH-002-1', 'TKT-2026-004', 'USR-OP02', 'Dimas Wicaksono', 'PETUGAS_UPT', 'Driver baud rate printer thermal diatur ulang ke 9600 bps via remote desktop. Struk uji cetak sudah rapi dan jelas kembali.', 'public', oneHourAgo);
  thStmt.run('TH-002-2', 'TKT-2026-004', 'USR-UPT01', 'Andi Saputra', 'UPT_LUAR', 'Terima kasih Mas Dimas, hasil cetak loket 02 sudah normal kembali.', 'public', oneHourAgo);

  const logStmt = db.prepare('INSERT OR IGNORE INTO audit_logs (log_id, ticket_id, actor_id, actor_name, actor_role, action, entity_type, entity_id, details, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  logStmt.run('LOG-001', 'TKT-2026-002', 'USR-OP02', 'Dimas Wicaksono', 'PETUGAS_UPT', 'STATUS_CHANGE', 'TICKET', 'TKT-2026-002', 'Status diubah dari open menjadi in_progress', 'Operator Dimas Wicaksono mengklaim dan memulai investigasi kendala jaringan VPN KC Cimahi.', fortyFiveMinAgo);
  logStmt.run('LOG-002', 'TKT-2026-004', 'USR-OP02', 'Dimas Wicaksono', 'PETUGAS_UPT', 'RESOLVE_TICKET', 'TICKET', 'TKT-2026-004', 'Status diubah menjadi resolved. Solusi: reset baud rate printer ke 9600 bps.', 'Tiket berhasil diselesaikan oleh UPT TI & Jaringan.', fortyFiveMinAgo);
  logStmt.run('LOG-003', 'TKT-2026-005', 'USR-OP03', 'Fajar Nugraha', 'PETUGAS_UPT', 'CLOSE_TICKET', 'TICKET', 'TKT-2026-005', 'Status diubah menjadi closed', 'Perbaikan AC server room selesai, suhu stabil di 20°C.', fortyFiveMinAgo);
  logStmt.run('LOG-004', null, 'USR-ADMIN01', 'Administrator PRISMA POS', 'ADMIN', 'USER_APPROVAL', 'USER', 'USR-UPT01', 'Persetujuan akun mitra Andi Saputra (KCU Bandung)', 'Admin menyetujui akun registrasi baru dan mengaktifkan akses layanan.', fortyFiveMinAgo);
  logStmt.run('LOG-005', null, 'USR-ADMIN01', 'Administrator PRISMA POS', 'ADMIN', 'SYSTEM_CONFIG', 'SYSTEM', 'DATABASE', 'Inisialisasi klaster database Vercel Cloud SQLite + Private Blob aktif', 'Konfigurasi mode layanan cloud PRISMA POS berhasil diverifikasi.', fortyFiveMinAgo);

  return true;
}

function normalizeParam(val) {
  if (val === undefined || val === null) return null;
  if (val instanceof Date) return toUtcSqlDate(val);
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'string' && ISO_INPUT_REGEX.test(val)) {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) return toUtcSqlDate(parsed);
  }
  return val;
}

function normalizeRow(rawRow) {
  if (!rawRow || typeof rawRow !== 'object') return rawRow;
  const out = {};
  for (const [k, v] of Object.entries(rawRow)) {
    if (typeof v === 'string') {
      if (JSON_COLUMNS.has(k)) {
        try {
          out[k] = JSON.parse(v);
          continue;
        } catch {}
      }
      if (DATETIME_REGEX.test(v)) {
        out[k] = v.replace(' ', 'T') + '.000Z';
        continue;
      }
    }
    out[k] = v;
  }
  return out;
}

function convertMysqlCreateTable(sql) {
  let s = sql
    .replace(/\)\s*ENGINE\s*=[\s\S]*$/i, ')')
    .replace(/\bINT\s+AUTO_INCREMENT\s+PRIMARY\s+KEY\b/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT')
    .replace(/\bENUM\s*\([^)]*\)/gi, 'TEXT')
    .replace(/\bVARCHAR\s*\(\d+\)/gi, 'TEXT')
    .replace(/\bLONGTEXT\b/gi, 'TEXT')
    .replace(/\bJSON\b/gi, 'TEXT')
    .replace(/\bDATETIME\b/gi, 'TEXT')
    .replace(/\bTINYINT\s*\(\d+\)/gi, 'INTEGER')
    .replace(/\bTINYINT\b/gi, 'INTEGER')
    .replace(/\bBIGINT\b/gi, 'INTEGER')
    .replace(/\bON\s+UPDATE\s+CURRENT_TIMESTAMP\b/gi, '')
    .replace(/\bCOLLATE\s*=?\s*[\w_]+/gi, '')
    .replace(/,\s*UNIQUE\s+KEY\s+`?\w+`?\s*\(([^)]+)\)/gi, ', UNIQUE ($1)')
    .replace(/,\s*(?:INDEX|KEY)\s+`?\w+`?\s*\(([^)]+)\)/gi, '');
  return s;
}

function translateDmlSql(rawSql) {
  let sql = rawSql.trim().replace(/;+\s*$/, '');

  // Strip row-level locking clause (SQLite serializes writes at DB level)
  sql = sql.replace(/\s+FOR\s+UPDATE\b/gi, '');

  // INSERT IGNORE -> INSERT OR IGNORE
  sql = sql.replace(/^\s*INSERT\s+IGNORE\s+INTO\b/i, 'INSERT OR IGNORE INTO');

  // Multi-table UPDATE in harden.js
  if (/^UPDATE\s+tickets\s+t\s+JOIN\s+users\s+u\b/i.test(sql)) {
    return `UPDATE tickets SET requester_id = (SELECT u.user_id FROM users u WHERE LOWER(tickets.requester_email) = LOWER(u.email) LIMIT 1) WHERE requester_id IS NULL`;
  }

  // DELETE ... LIMIT N
  const delLimit = /^DELETE\s+FROM\s+`?(\w+)`?\s+WHERE\s+([\s\S]+?)\s+LIMIT\s+(\d+)\s*$/i.exec(sql);
  if (delLimit) {
    sql = `DELETE FROM ${delLimit[1]} WHERE rowid IN (SELECT rowid FROM ${delLimit[1]} WHERE ${delLimit[2]} LIMIT ${delLimit[3]})`;
  }

  // DATE_ADD / DATE_SUB -> MYSQL_DATE_ADD
  let prev;
  do {
    prev = sql;
    sql = sql.replace(
      /DATE_ADD\(\s*([^,()]+(?:\([^)]*\))?)\s*,\s*INTERVAL\s+(\?|-?\d+)\s+(SECOND|MINUTE|HOUR|DAY)\s*\)/gi,
      (_, base, amt, unit) => `MYSQL_DATE_ADD(${base.trim()}, ${amt}, '${unit.toUpperCase()}')`
    );
    sql = sql.replace(
      /DATE_SUB\(\s*([^,()]+(?:\([^)]*\))?)\s*,\s*INTERVAL\s+(\?|-?\d+)\s+(SECOND|MINUTE|HOUR|DAY)\s*\)/gi,
      (_, base, amt, unit) => amt === '?' ? `MYSQL_DATE_ADD(${base.trim()}, (0 - ?), '${unit.toUpperCase()}')` : `MYSQL_DATE_ADD(${base.trim()}, -(${amt}), '${unit.toUpperCase()}')`
    );
  } while (sql !== prev);

  // TIMESTAMPDIFF(UNIT, start, end) -> MYSQL_TIMESTAMPDIFF('UNIT', start, end)
  sql = sql.replace(
    /TIMESTAMPDIFF\(\s*(SECOND|MINUTE|HOUR|DAY)\s*,\s*([^,]+?)\s*,\s*([^)]+?)\s*\)/gi,
    (_, unit, startExpr, endExpr) => `MYSQL_TIMESTAMPDIFF('${unit.toUpperCase()}', ${startExpr.trim()}, ${endExpr.trim()})`
  );

  // ON DUPLICATE KEY UPDATE -> ON CONFLICT DO UPDATE SET ... VALUES(x) -> excluded.x
  const dupIdx = sql.search(/\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/i);
  if (dupIdx !== -1) {
    const before = sql.slice(0, dupIdx);
    const after = sql
      .slice(dupIdx)
      .replace(/^ON\s+DUPLICATE\s+KEY\s+UPDATE\s+/i, '')
      .replace(/\bVALUES\(\s*`?(\w+)`?\s*\)/gi, 'excluded.$1');
    sql = `${before} ON CONFLICT DO UPDATE SET ${after}`;
  }

  return sql;
}

export function createSqliteCloudPool(options = {}) {
  const dbName = options.database || process.env.DB_NAME || 'defaultdb';
  const hasBlobToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const sqliteFilePath = options.filePath || (
    process.env.VERCEL
      ? path.join(os.tmpdir(), 'poso_cloud.sqlite')
      : path.resolve(process.cwd(), '.data', 'poso_cloud.sqlite')
  );

  let db = null;
  let initialized = false;
  let currentEtag = null;
  let lastSyncCheckAt = 0;

  // Async mutex queue to serialize transactions and Blob syncs safely
  let lockChain = Promise.resolve();
  function acquireLock() {
    let releaseFn;
    const nextLock = new Promise((resolve) => { releaseFn = resolve; });
    const waitForPrev = lockChain;
    lockChain = lockChain.then(() => nextLock);
    return waitForPrev.then(() => releaseFn);
  }

  function openLocalDb() {
    const dir = path.dirname(sqliteFilePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (db) {
      try { db.close(); } catch {}
    }
    db = new DatabaseSync(sqliteFilePath);
    db.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = OFF;');
    registerMysqlFunctions(db, dbName);
  }

  async function pullFromBlobIfNeeded(force = false) {
    if (!hasBlobToken) return false;
    const now = Date.now();
    if (!force && initialized && now - lastSyncCheckAt < 1500) return false;
    lastSyncCheckAt = now;

    try {
      const res = await blobGet(BLOB_PATHNAME, {
        access: 'private',
        useCache: false,
        ...(currentEtag ? { ifNoneMatch: currentEtag } : {})
      });
      if (!res) return false; // Not created in Blob yet
      if (res.statusCode === 304) {
        if (res.blob?.etag) currentEtag = res.blob.etag;
        return true;
      }
      if (res.statusCode === 200 && res.stream) {
        const buf = await streamToBuffer(res.stream);
        if (buf.length >= 100 && buf.subarray(0, 15).toString('utf8') === 'SQLite format 3') {
          if (db) {
            try { db.close(); } catch {}
            db = null;
          }
          const dir = path.dirname(sqliteFilePath);
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(sqliteFilePath, buf);
          currentEtag = res.blob?.etag || null;
          openLocalDb();
          return true;
        }
      }
    } catch (err) {
      if (err?.name !== 'BlobNotFoundError') {
        console.warn('[CloudSQLite] Notice reading Blob snapshot:', err.message);
      }
    }
    return false;
  }

  async function pushToBlob() {
    if (!hasBlobToken || !fs.existsSync(sqliteFilePath)) return;
    try {
      const buf = fs.readFileSync(sqliteFilePath);
      const uploaded = await blobPut(BLOB_PATHNAME, buf, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/vnd.sqlite3'
      });
      if (uploaded?.etag) currentEtag = uploaded.etag;
      lastSyncCheckAt = Date.now();
    } catch (err) {
      console.error('[CloudSQLite] Failed persisting snapshot to Vercel Blob:', err.message);
    }
  }

  async function ensureReady(skipSyncCheck = false) {
    if (!initialized) {
      const loadedFromBlob = await pullFromBlobIfNeeded(true);
      if (!db) openLocalDb();
      const seeded = await seedInitialDatabase(db);
      initialized = true;
      if (!loadedFromBlob || seeded) {
        await pushToBlob();
      }
      return;
    }
    if (!skipSyncCheck) {
      await pullFromBlobIfNeeded(false);
    }
    if (!db) openLocalDb();
  }

  function isEphemeralQuery(sql) {
    return /\brequest_limits\b|\bGET_LOCK\b|\bRELEASE_LOCK\b/i.test(sql);
  }

  function isMutationSql(sql) {
    return /^\s*(INSERT|UPDATE|DELETE|REPLACE|ALTER|CREATE|DROP)\b/i.test(sql);
  }

  function executeRaw(rawSql, rawParams = []) {
    const trimmed = String(rawSql || '')
      .replace(/^(?:\s*(?:--[^\r\n]*(?:[\r\n]+|$)|\/\*[\s\S]*?\*\/))+/, '')
      .trim()
      .replace(/;+\s*$/, '');
    if (!trimmed) return [[]];

    const params = Array.isArray(rawParams) ? rawParams.map(normalizeParam) : [];

    try {
      // 1. Metadata queries: SHOW TABLES / DESCRIBE / SHOW COLUMNS / SHOW INDEX
      if (/^SHOW\s+TABLES$/i.test(trimmed)) {
        const rows = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
        return [rows.map(r => ({ [`Tables_in_${dbName}`]: r.name }))];
      }

      const descMatch = /^DESCRIBE\s+`?(\w+)`?$/i.exec(trimmed);
      if (descMatch) {
        const cols = db.prepare(`PRAGMA table_info(\`${descMatch[1]}\`)`).all();
        return [cols.map(c => ({
          Field: c.name,
          Type: c.type || 'TEXT',
          Null: c.notnull ? 'NO' : 'YES',
          Key: c.pk ? 'PRI' : ''
        }))];
      }

      const showColsMatch = /^SHOW\s+COLUMNS\s+FROM\s+`?(\w+)`?(?:\s+LIKE\s+(?:\?|'([^']*)'))?$/i.exec(trimmed);
      if (showColsMatch) {
        const table = showColsMatch[1];
        const targetCol = showColsMatch[2] !== undefined ? showColsMatch[2] : (params[0] ? String(params[0]) : null);
        const cols = db.prepare(`PRAGMA table_info(\`${table}\`)`).all();
        const filtered = targetCol ? cols.filter(c => c.name.toLowerCase() === targetCol.toLowerCase()) : cols;
        return [filtered.map(c => ({
          Field: c.name,
          Type: table.toLowerCase() === 'tickets' && c.name.toLowerCase() === 'status'
            ? "enum('open','in_progress','waiting','resolved','closed')"
            : (c.type || 'TEXT')
        }))];
      }

      const showIdxMatch = /^SHOW\s+INDEX\s+FROM\s+`?(\w+)`?(?:\s+WHERE\s+Key_name\s*=\s*(?:\?|'([^']*)'))?$/i.exec(trimmed);
      if (showIdxMatch) {
        const table = showIdxMatch[1];
        const idxName = showIdxMatch[2] !== undefined ? showIdxMatch[2] : (params[0] ? String(params[0]) : null);
        const idxList = db.prepare(`PRAGMA index_list(\`${table}\`)`).all();
        const filtered = idxName ? idxList.filter(i => i.name === idxName) : idxList;
        return [filtered.map(i => ({ Table: table, Key_name: i.name, Non_unique: i.unique ? 0 : 1 }))];
      }

      // 2. DDL translations: ALTER TABLE / CREATE TABLE
      if (/^ALTER\s+TABLE\s+`?\w+`?\s+MODIFY\b/i.test(trimmed)) {
        return [{ affectedRows: 0 }];
      }

      const addIdxMatch = /^ALTER\s+TABLE\s+`?(\w+)`?\s+ADD\s+(UNIQUE\s+)?INDEX\s+`?(\w+)`?\s*\(([^)]+)\)$/i.exec(trimmed);
      if (addIdxMatch) {
        const [, table, isUniq, idxName, cols] = addIdxMatch;
        db.exec(`CREATE ${isUniq ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS \`${idxName}\` ON \`${table}\` (${cols})`);
        return [{ affectedRows: 0 }];
      }

      const addColMatch = /^ALTER\s+TABLE\s+`?(\w+)`?\s+ADD\s+COLUMN\s+`?(\w+)`?\s+([\s\S]+)$/i.exec(trimmed);
      if (addColMatch) {
        const [, table, colName, rawDef] = addColMatch;
        const existing = db.prepare(`PRAGMA table_info(\`${table}\`)`).all();
        if (!existing.some(c => c.name.toLowerCase() === colName.toLowerCase())) {
          const cleanDef = rawDef
            .replace(/\s+AFTER\s+`?\w+`?$/i, '')
            .replace(/\bENUM\s*\([^)]*\)/gi, 'TEXT')
            .replace(/\bVARCHAR\s*\(\d+\)/gi, 'TEXT')
            .replace(/\bJSON\b/gi, 'TEXT')
            .replace(/\bDATETIME\b/gi, 'TEXT')
            .replace(/\bTINYINT(?:\(\d+\))?\b/gi, 'INTEGER')
            .replace(/\bBIGINT\b/gi, 'INTEGER');
          db.exec(`ALTER TABLE \`${table}\` ADD COLUMN \`${colName}\` ${cleanDef}`);
        }
        return [{ affectedRows: 0 }];
      }

      if (/^CREATE\s+TABLE\b/i.test(trimmed)) {
        db.exec(convertMysqlCreateTable(trimmed));
        return [{ affectedRows: 0 }];
      }

      // 3. Standard SELECT / INSERT / UPDATE / DELETE
      const sql = translateDmlSql(trimmed);
      const stmt = db.prepare(sql);

      if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(sql)) {
        const rows = stmt.all(...params).map(normalizeRow);
        return [rows];
      }

      const info = stmt.run(...params);
      return [{
        affectedRows: Number(info?.changes || 0),
        insertId: Number(info?.lastInsertRowid || 0)
      }];
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE constraint failed')) {
        const dupErr = new Error(err.message);
        dupErr.code = 'ER_DUP_ENTRY';
        throw dupErr;
      }
      throw err;
    }
  }

  return {
    isSqliteCloud: true,
    hasBlobStorage: hasBlobToken,
    filePath: sqliteFilePath,

    async query(sql, params = []) {
      const ephemeral = isEphemeralQuery(sql);
      const release = await acquireLock();
      try {
        await ensureReady(ephemeral);
        const result = executeRaw(sql, params);
        if (!ephemeral && isMutationSql(sql)) {
          await pushToBlob();
        }
        return result;
      } finally {
        release();
      }
    },

    async getConnection() {
      const releaseMutex = await acquireLock();
      let released = false;
      let inTx = false;
      let mutated = false;

      try {
        await ensureReady(false);
      } catch (err) {
        releaseMutex();
        throw err;
      }

      return {
        async query(sql, params = []) {
          const res = executeRaw(sql, params);
          if (!isEphemeralQuery(sql) && isMutationSql(sql)) {
            if (inTx) {
              mutated = true;
            } else {
              await pushToBlob();
            }
          }
          return res;
        },
        async beginTransaction() {
          if (!inTx) {
            db.exec('BEGIN IMMEDIATE');
            inTx = true;
            mutated = false;
          }
        },
        async commit() {
          if (inTx) {
            db.exec('COMMIT');
            inTx = false;
            if (mutated) {
              mutated = false;
              await pushToBlob();
            }
          }
        },
        async rollback() {
          if (inTx) {
            try { db.exec('ROLLBACK'); } catch {}
            inTx = false;
            mutated = false;
          }
        },
        release() {
          if (released) return;
          if (inTx) {
            try { db.exec('ROLLBACK'); } catch {}
            inTx = false;
            mutated = false;
          }
          released = true;
          releaseMutex();
        }
      };
    },

    async end() {
      if (db) {
        try { db.close(); } catch {}
        db = null;
      }
      initialized = false;
    }
  };
}
