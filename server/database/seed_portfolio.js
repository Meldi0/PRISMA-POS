import { pool } from '../config/db.js';
import { hashPassword } from '../utils/auth.js';
import { runMigration } from './migrate.js';

async function seedPortfolio() {
  console.log('====================================================');
  console.log('MEMULAI SEED DATA LENGKAP UNTUK PORTFOLIO PRISMA POS');
  console.log('====================================================\n');

  // 1. Jalankan migrasi dasar skema dan katalog
  await runMigration();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    console.log('1. Menyiapkan Akun Pengguna...');
    const adminPass = await hashPassword('Admin123!');
    const opPass = await hashPassword('Operator123!');
    const defaultPass = await hashPassword('Poso123!');

    // Daftar Akun Pengguna Lengkap
    const users = [
      {
        user_id: 'USR-ADMIN01',
        name: 'Administrator PRISMA POS',
        email: 'admin@poso.local',
        phone: '081122334455',
        password_hash: adminPass,
        role: 'ADMIN',
        is_active: 1,
        account_status: 'ACTIVE',
        region_id: 'REG-PUSAT',
        office_id: 'OFC-PUSAT',
        data_scope: 'GLOBAL',
        department: 'Direktorat Operasi & TI Kantor Pusat',
        role_title: 'Super Administrator',
        position: 'Head of Service Desk Operations',
        nip: '198801152010121001',
        nopen: 'POS-PUSAT-001'
      },
      {
        user_id: 'USR-OP01',
        name: 'Rian Pratama, S.Kom',
        email: 'operator@poso.local',
        phone: '081234567890',
        password_hash: opPass,
        role: 'PETUGAS_UPT',
        is_active: 1,
        account_status: 'ACTIVE',
        region_id: 'REG-PUSAT',
        office_id: 'OFC-PUSAT',
        data_scope: 'GLOBAL',
        department: 'UPT Pengendalian Operasi & Transportasi',
        role_title: 'Helpdesk Senior',
        position: 'Petugas Helpdesk & Triase',
        nip: '199203102015031002',
        nopen: 'OP-PUSAT-01'
      },
      {
        user_id: 'USR-OP02',
        name: 'Dimas Wicaksono',
        email: 'upt.ti@poso.local',
        phone: '081345678901',
        password_hash: defaultPass,
        role: 'PETUGAS_UPT',
        is_active: 1,
        account_status: 'ACTIVE',
        region_id: 'REG-PUSAT',
        office_id: 'OFC-PUSAT',
        data_scope: 'GLOBAL',
        department: 'UPT TI & Sistem Informasi',
        role_title: 'Network & System Engineer',
        position: 'Spesialis Jaringan & Infrastruktur',
        nip: '199407222018021003',
        nopen: 'OP-TI-02'
      },
      {
        user_id: 'USR-OP03',
        name: 'Fajar Nugraha',
        email: 'upt.sarpras@poso.local',
        phone: '081456789012',
        password_hash: defaultPass,
        role: 'PETUGAS_UPT',
        is_active: 1,
        account_status: 'ACTIVE',
        region_id: 'REG-PUSAT',
        office_id: 'OFC-PUSAT',
        data_scope: 'GLOBAL',
        department: 'UPT Sarana & Prasarana (CGS)',
        role_title: 'Facility Management Officer',
        position: 'Petugas Sarana & Prasarana',
        nip: '199011052014011004',
        nopen: 'OP-CGS-03'
      },
      {
        user_id: 'USR-UPT01',
        name: 'Andi Saputra',
        email: 'andi.cabang@poso.local',
        phone: '081223344556',
        password_hash: defaultPass,
        role: 'UPT_LUAR',
        is_active: 1,
        account_status: 'ACTIVE',
        region_id: 'REG-03',
        office_id: 'OFC-KCU-BDG',
        data_scope: 'OFFICE',
        department: 'Operasional Loket KCU Bandung',
        role_title: 'Petugas Layanan Loket',
        position: 'Customer Service & Loket Pos',
        nip: '199605142020121005',
        nopen: '6812001'
      },
      {
        user_id: 'USR-UPT02',
        name: 'Budi Hartono',
        email: 'budi.regional3@poso.local',
        phone: '081399887766',
        password_hash: defaultPass,
        role: 'UPT_LUAR',
        is_active: 1,
        account_status: 'ACTIVE',
        region_id: 'REG-03',
        office_id: 'OFC-KC-CMH',
        data_scope: 'OFFICE',
        department: 'Mitra Agen Pos Cimahi Tengah',
        role_title: 'Pengelola Mitra Agen',
        position: 'Mitra Agen Pos Mandiri',
        nip: '6812002',
        nopen: '6812002'
      },
      {
        user_id: 'USR-UPT03',
        name: 'Dewi Lestari',
        email: 'dewi@gmail.com',
        phone: '081544332211',
        password_hash: defaultPass,
        role: 'UPT_LUAR',
        is_active: 1,
        account_status: 'ACTIVE',
        region_id: 'REG-03',
        office_id: 'OFC-KCU-BDG',
        data_scope: 'OFFICE',
        department: 'Mitra Agen Pos Dago',
        role_title: 'Pelapor / Pengelola Agen',
        position: 'Mitra Agen Pos',
        nip: '6812003',
        nopen: '6812003'
      },
      {
        user_id: 'USR-PEND01',
        name: 'Hendra Gunawan',
        email: 'hendra.pending@poso.local',
        phone: '081809112233',
        password_hash: defaultPass,
        role: 'UPT_LUAR',
        is_active: 0,
        account_status: 'PENDING',
        region_id: 'REG-03',
        office_id: 'OFC-KC-CMH',
        data_scope: 'OFFICE',
        department: 'Agen Pos Cimahi Selatan',
        role_title: 'Calon Mitra Agen Pos',
        position: 'Pemilik Agen Pos Baru',
        nip: '6812099',
        nopen: '6812099'
      },
      {
        user_id: 'USR-PEND02',
        name: 'Siti Rahmawati',
        email: 'siti.pending@poso.local',
        phone: '081298765432',
        password_hash: defaultPass,
        role: 'UPT_LUAR',
        is_active: 0,
        account_status: 'PENDING',
        region_id: 'REG-03',
        office_id: 'OFC-KCU-BDG',
        data_scope: 'OFFICE',
        department: 'Agen Pos Sukajadi Bandung',
        role_title: 'Calon Mitra Agen Pos',
        position: 'Pemilik Agen Pos Baru',
        nip: '6812100',
        nopen: '6812100'
      }
    ];

    for (const u of users) {
      await conn.query(`
        INSERT INTO users (
          user_id, name, email, phone, password_hash, role, is_active, account_status,
          region_id, office_id, data_scope, department, role_title, position, nip, nopen
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          name = VALUES(name),
          phone = VALUES(phone),
          password_hash = VALUES(password_hash),
          role = VALUES(role),
          is_active = VALUES(is_active),
          account_status = VALUES(account_status),
          region_id = VALUES(region_id),
          office_id = VALUES(office_id),
          data_scope = VALUES(data_scope),
          department = VALUES(department),
          role_title = VALUES(role_title),
          position = VALUES(position),
          nip = VALUES(nip),
          nopen = VALUES(nopen),
          mfa_enabled = 0,
          totp_secret = NULL
      `, [
        u.user_id, u.name, u.email, u.phone, u.password_hash, u.role, u.is_active, u.account_status,
        u.region_id, u.office_id, u.data_scope, u.department, u.role_title, u.position, u.nip, u.nopen
      ]);
    }
    console.log(`✓ Berhasil menyiapkan ${users.length} akun pengguna.`);

    // 2. Berikan izin Super Admin lengkap
    const [allPerms] = await conn.query('SELECT id FROM permissions');
    for (const p of allPerms) {
      await conn.query(`
        INSERT INTO user_permissions (user_id, permission_id, effect, granted_by)
        VALUES ('USR-ADMIN01', ?, 'ALLOW', 'system')
        ON DUPLICATE KEY UPDATE effect = 'ALLOW'
      `, [p.id]);
    }
    console.log('✓ Hak akses Super Admin terkonfigurasi penuh.');

    // 3. Persetujuan Akun Pendaftaran (registration_approvals)
    await conn.query('DELETE FROM registration_approvals');
    const approvals = [
      {
        approval_id: 'APR-2026-001',
        user_id: 'USR-PEND01',
        status: 'PENDING',
        reviewer_name: null,
        rejection_reason: null
      },
      {
        approval_id: 'APR-2026-002',
        user_id: 'USR-PEND02',
        status: 'PENDING',
        reviewer_name: null,
        rejection_reason: null
      },
      {
        approval_id: 'APR-2026-003',
        user_id: 'USR-UPT01',
        status: 'APPROVED',
        reviewer_name: 'Administrator PRISMA POS',
        rejection_reason: null
      }
    ];

    for (const a of approvals) {
      await conn.query(`
        INSERT INTO registration_approvals (approval_id, user_id, status, reviewer_name, rejection_reason, created_at)
        VALUES (?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 2 HOUR))
      `, [a.approval_id, a.user_id, a.status, a.reviewer_name, a.rejection_reason]);
    }
    console.log(`✓ Berhasil menambahkan antrean persetujuan akun registrasi.`);

    // 4. Data Tiket Lengkap & Realistis
    await conn.query('DELETE FROM threads');
    await conn.query('DELETE FROM ticket_reopen_requests');
    await conn.query('DELETE FROM tickets');

    const sampleTickets = [
      {
        ticket_id: 'TKT-2026-001',
        subject: 'Kendala Sinkronisasi Manifest & Barcode Resi PosAja Gagal Terbit',
        category: 'Bisnis Kurir & Logistik: Kendala PosAja & Drop Point',
        department: 'Pengendalian Operasi',
        topic: 'PosAja & Drop Point',
        location: 'KCU Bandung 40000',
        region_id: 'REG-03',
        office_id: 'OFC-KCU-BDG',
        description: 'Terjadi kegagalan sinkronisasi saat kurir melakukan submit data manifest pengiriman barang malam hari. Resi tidak terbaca di server pusat dan status stuck di pending sync. Mohon bantuan re-indexing dan sinkronisasi manual.',
        priority: 'Urgent',
        status: 'open',
        channel: 'web',
        requester_name: 'Andi Saputra',
        requester_email: 'andi.cabang@poso.local',
        requester_phone: '081223344556',
        requester_nip: '6812001',
        requester_id: 'USR-UPT01',
        assigned_upt: 'UPT Pengendalian Operasi & Transportasi',
        assigned_operator: null,
        sla_due_at: new Date(Date.now() + 4 * 3600000)
      },
      {
        ticket_id: 'TKT-2026-002',
        subject: 'Koneksi Jaringan VPN Kantor Cabang Cimahi Sering Terputus (RTO)',
        category: 'TI & Sistem Informasi: Jaringan Wi-Fi, LAN, & VPN',
        department: 'TI & Sistem Informasi',
        topic: 'Jaringan Wi-Fi, LAN, & VPN',
        location: 'KC Cimahi 40500',
        region_id: 'REG-03',
        office_id: 'OFC-KC-CMH',
        description: 'Sejak pukul 08:30 WIB, koneksi VPN kantor pos cabang Cimahi mengalami request timed out (RTO) berulang setiap 5 menit. Layanan loket terganggu saat memproses transaksi nasabah.',
        priority: 'High',
        status: 'in_progress',
        channel: 'web',
        requester_name: 'Budi Hartono',
        requester_email: 'budi.regional3@poso.local',
        requester_phone: '081399887766',
        requester_nip: '6812002',
        requester_id: 'USR-UPT02',
        assigned_upt: 'UPT TI & Sistem Informasi',
        assigned_operator: 'Dimas Wicaksono',
        sla_due_at: new Date(Date.now() + 6 * 3600000)
      },
      {
        ticket_id: 'TKT-2026-003',
        subject: 'Permintaan Reset Password Akun POSPay Loket Kasir Agen Dago',
        category: 'Jasa Keuangan: POSPay & Giropos Loket Agen',
        department: 'Pengendalian Operasi',
        topic: 'POSPay & Giropos Loket Agen',
        location: 'KCU Bandung 40000',
        region_id: 'REG-03',
        office_id: 'OFC-KCU-BDG',
        description: 'Akun kasir loket POSPay atas nama Agen Pos Dago terblokir karena 3 kali salah memasukkan PIN transaksi harian. Mohon bantuan unlock dan kirimkan temporary password ke WhatsApp terdaftar.',
        priority: 'Medium',
        status: 'waiting',
        channel: 'web',
        requester_name: 'Dewi Lestari',
        requester_email: 'dewi@gmail.com',
        requester_phone: '081544332211',
        requester_nip: '6812003',
        requester_id: 'USR-UPT03',
        assigned_upt: 'UPT Pengendalian Operasi & Transportasi',
        assigned_operator: 'Rian Pratama, S.Kom',
        sla_due_at: new Date(Date.now() + 12 * 3600000)
      },
      {
        ticket_id: 'TKT-2026-004',
        subject: 'Printer Thermal Bukti Transaksi Loket Mengeluarkan Karakter Cacat',
        category: 'TI & Sistem Informasi: Perangkat Kasir & POS Terminal',
        department: 'TI & Sistem Informasi',
        topic: 'Perangkat Kasir & POS Terminal',
        location: 'KCU Bandung 40000',
        region_id: 'REG-03',
        office_id: 'OFC-KCU-BDG',
        description: 'Printer cetak resi loket 02 mengeluarkan karakter simbol acak setiap kali mencetak struk POSPay. Driver sudah di-reinstall namun kendala tetap terjadi.',
        priority: 'Medium',
        status: 'resolved',
        channel: 'web',
        requester_name: 'Andi Saputra',
        requester_email: 'andi.cabang@poso.local',
        requester_phone: '081223344556',
        requester_nip: '6812001',
        requester_id: 'USR-UPT01',
        assigned_upt: 'UPT TI & Sistem Informasi',
        assigned_operator: 'Dimas Wicaksono',
        sla_due_at: new Date(Date.now() + 8 * 3600000),
        resolved_at: new Date(Date.now() - 3600000)
      },
      {
        ticket_id: 'TKT-2026-005',
        subject: 'AC Ruang Server Kantor Pusat Cilaki Suhu Melebihi Batas Normal (31°C)',
        category: 'Sarana & Prasarana: Fasilitas Gedung, Listrik, & AC',
        department: 'Corporate General Services (CGS)',
        topic: 'Fasilitas Gedung, Listrik, & AC',
        location: 'Kantor Pusat Cilaki Bandung',
        region_id: 'REG-PUSAT',
        office_id: 'OFC-PUSAT',
        description: 'Sensor suhu di ruang data center utama mendeteksi kenaikan suhu hingga 31 derajat Celsius akibat AC split unit 2 mengalami kebocoran freon. Diperlukan penanganan cepat oleh teknisi pendingin.',
        priority: 'High',
        status: 'closed',
        channel: 'web',
        requester_name: 'Dimas Wicaksono',
        requester_email: 'upt.ti@poso.local',
        requester_phone: '081345678901',
        requester_nip: '199407222018021003',
        requester_id: 'USR-OP02',
        assigned_upt: 'UPT Sarana & Prasarana (CGS)',
        assigned_operator: 'Fajar Nugraha',
        sla_due_at: new Date(Date.now() - 86400000),
        closed_at: new Date(Date.now() - 72000000)
      },
      {
        ticket_id: 'TKT-2026-006',
        subject: 'Selisih Pembukuan Setoran Agen Pos via Virtual Account Giro Harian',
        category: 'Jasa Keuangan: POSPay & Giropos Loket Agen',
        department: 'Pengendalian Operasi',
        topic: 'POSPay & Giropos Loket Agen',
        location: 'KC Cimahi 40500',
        region_id: 'REG-03',
        office_id: 'OFC-KC-CMH',
        description: 'Terdapat ketidaksesuaian nominal setoran sebesar Rp 1.250.000 pada mutasi rekening koran harian dengan laporan mutasi sistem loket POSPay tanggal 13 Oktober.',
        priority: 'Urgent',
        status: 'in_progress',
        channel: 'web',
        requester_name: 'Budi Hartono',
        requester_email: 'budi.regional3@poso.local',
        requester_phone: '081399887766',
        requester_nip: '6812002',
        requester_id: 'USR-UPT02',
        assigned_upt: 'UPT Pengendalian Operasi & Transportasi',
        assigned_operator: 'Rian Pratama, S.Kom',
        sla_due_at: new Date(Date.now() + 5 * 3600000)
      },
      {
        ticket_id: 'TKT-2026-007',
        subject: 'Pengajuan Penambahan Kuota Bandwidth Internet KCU Surabaya Jelang Peak Season',
        category: 'TI & Sistem Informasi: Jaringan Wi-Fi, LAN, & VPN',
        department: 'TI & Sistem Informasi',
        topic: 'Jaringan Wi-Fi, LAN, & VPN',
        location: 'KCU Surabaya 60000',
        region_id: 'REG-05',
        office_id: 'OFC-KCU-SBY',
        description: 'Menghadapi lonjakan kiriman e-commerce akhir tahun, KCU Surabaya mengajukan eskalasi bandwidth dari 50 Mbps menjadi 150 Mbps untuk mendukung kelancaran sorter otomatis.',
        priority: 'Low',
        status: 'open',
        channel: 'web',
        requester_name: 'Surabaya Dispatch',
        requester_email: 'dispatch.sby@posindonesia.co.id',
        requester_phone: '081765432109',
        requester_nip: '198902112014021008',
        requester_id: null,
        assigned_upt: 'UPT TI & Sistem Informasi',
        assigned_operator: null,
        sla_due_at: new Date(Date.now() + 48 * 3600000)
      }
    ];

    for (const t of sampleTickets) {
      await conn.query(`
        INSERT INTO tickets (
          ticket_id, subject, category, department, topic, location,
          region_id, office_id, description, priority, status, channel,
          requester_name, requester_email, requester_phone, requester_nip, requester_id,
          assigned_upt, assigned_operator, sla_due_at, closed_at, resolved_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 3 HOUR))
      `, [
        t.ticket_id, t.subject, t.category, t.department, t.topic, t.location,
        t.region_id, t.office_id, t.description, t.priority, t.status, t.channel,
        t.requester_name, t.requester_email, t.requester_phone, t.requester_nip, t.requester_id,
        t.assigned_upt, t.assigned_operator, t.sla_due_at, t.closed_at || null, t.resolved_at || null
      ]);
    }
    console.log(`✓ Berhasil menambahkan ${sampleTickets.length} tiket operasional.`);

    // 5. Thread Pesan & Diskusi Tiket Realistis
    const threads = [
      {
        thread_id: 'TH-001-1',
        ticket_id: 'TKT-2026-002',
        sender_id: 'USR-UPT02',
        sender_name: 'Budi Hartono',
        sender_role: 'UPT_LUAR',
        message: 'Mohon dicek apakah gateway router pusat sedang mengalami gangguan packet loss.',
        visibility: 'public'
      },
      {
        thread_id: 'TH-001-2',
        ticket_id: 'TKT-2026-002',
        sender_id: 'USR-OP02',
        sender_name: 'Dimas Wicaksono',
        sender_role: 'PETUGAS_UPT',
        message: 'Halo Pak Budi, kami sedang melakukan trace route dari server pusat ke IP public KC Cimahi. Terlihat ada fluktuasi pada hop ke-4 ISP Telkom. Kami sedang koordinasi dengan NOC Telkom.',
        visibility: 'public'
      },
      {
        thread_id: 'TH-001-3',
        ticket_id: 'TKT-2026-002',
        sender_id: 'USR-OP02',
        sender_name: 'Dimas Wicaksono',
        sender_role: 'PETUGAS_UPT',
        message: '[Internal] Telah dibuatkan tiket eskalasi ke Telkom Enterprise #INC-889102.',
        visibility: 'internal'
      },
      {
        thread_id: 'TH-002-1',
        ticket_id: 'TKT-2026-004',
        sender_id: 'USR-OP02',
        sender_name: 'Dimas Wicaksono',
        sender_role: 'PETUGAS_UPT',
        message: 'Driver baud rate printer thermal diatur ulang ke 9600 bps via remote desktop. Struk uji cetak sudah rapi dan jelas kembali.',
        visibility: 'public'
      },
      {
        thread_id: 'TH-002-2',
        ticket_id: 'TKT-2026-004',
        sender_id: 'USR-UPT01',
        sender_name: 'Andi Saputra',
        sender_role: 'UPT_LUAR',
        message: 'Terima kasih Mas Dimas, hasil cetak loket 02 sudah normal kembali.',
        visibility: 'public'
      }
    ];

    for (const th of threads) {
      await conn.query(`
        INSERT INTO threads (thread_id, ticket_id, sender_id, sender_name, sender_role, message, visibility, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 1 HOUR))
      `, [th.thread_id, th.ticket_id, th.sender_id, th.sender_name, th.sender_role, th.message, th.visibility]);
    }
    console.log(`✓ Berhasil menambahkan riwayat diskusi (threads) tiket.`);

    // 6. Log Audit Autentik (audit_logs)
    await conn.query('DELETE FROM audit_logs');
    const auditLogs = [
      {
        log_id: 'LOG-001',
        ticket_id: 'TKT-2026-002',
        actor_id: 'USR-OP02',
        actor_name: 'Dimas Wicaksono',
        actor_role: 'PETUGAS_UPT',
        action: 'STATUS_CHANGE',
        entity_type: 'TICKET',
        entity_id: 'TKT-2026-002',
        details: 'Status diubah dari open menjadi in_progress',
        description: 'Operator Dimas Wicaksono mengklaim dan memulai investigasi kendala jaringan VPN KC Cimahi.'
      },
      {
        log_id: 'LOG-002',
        ticket_id: 'TKT-2026-004',
        actor_id: 'USR-OP02',
        actor_name: 'Dimas Wicaksono',
        actor_role: 'PETUGAS_UPT',
        action: 'RESOLVE_TICKET',
        entity_type: 'TICKET',
        entity_id: 'TKT-2026-004',
        details: 'Status diubah menjadi resolved. Solusi: reset baud rate printer ke 9600 bps.',
        description: 'Tiket berhasil diselesaikan oleh UPT TI & Jaringan.'
      },
      {
        log_id: 'LOG-003',
        ticket_id: 'TKT-2026-005',
        actor_id: 'USR-OP03',
        actor_name: 'Fajar Nugraha',
        actor_role: 'PETUGAS_UPT',
        action: 'CLOSE_TICKET',
        entity_type: 'TICKET',
        entity_id: 'TKT-2026-005',
        details: 'Status diubah menjadi closed',
        description: 'Perbaikan AC server room selesai, suhu stabil di 20°C.'
      },
      {
        log_id: 'LOG-004',
        ticket_id: null,
        actor_id: 'USR-ADMIN01',
        actor_name: 'Administrator PRISMA POS',
        actor_role: 'ADMIN',
        action: 'USER_APPROVAL',
        entity_type: 'USER',
        entity_id: 'USR-UPT01',
        details: 'Persetujuan akun mitra Andi Saputra (KCU Bandung)',
        description: 'Admin menyetujui akun registrasi baru dan mengaktifkan akses layanan.'
      },
      {
        log_id: 'LOG-005',
        ticket_id: null,
        actor_id: 'USR-ADMIN01',
        actor_name: 'Administrator PRISMA POS',
        actor_role: 'ADMIN',
        action: 'SYSTEM_CONFIG',
        entity_type: 'SYSTEM',
        entity_id: 'DATABASE',
        details: 'Sinkronisasi klaster database offline localhost aktif',
        description: 'Konfigurasi mode layanan PRISMA POS berhasil diverifikasi.'
      }
    ];

    for (const al of auditLogs) {
      await conn.query(`
        INSERT INTO audit_logs (log_id, ticket_id, actor_id, actor_name, actor_role, action, entity_type, entity_id, details, description, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 45 MINUTE))
      `, [al.log_id, al.ticket_id, al.actor_id, al.actor_name, al.actor_role, al.action, al.entity_type, al.entity_id, al.details, al.description]);
    }
    console.log(`✓ Berhasil menambahkan riwayat audit logs sistem.`);

    await conn.commit();
    console.log('\n====================================================');
    console.log('SEED DATA PORTFOLIO BERHASIL DILAKUKAN 100%!');
    console.log('Kredensial Login Admin:');
    console.log('Email    : admin@poso.local');
    console.log('Password : Admin123!');
    console.log('Role     : Super Administrator (Full Control)');
    console.log('====================================================\n');
  } catch (err) {
    await conn.rollback();
    console.error('SEEDING GAGAL:', err);
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

seedPortfolio().catch(err => {
  console.error(err);
  process.exit(1);
});
