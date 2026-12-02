import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const PHOTO_DIR = path.join(DATA_DIR, 'private_photos');
const DB_PATH = path.join(DATA_DIR, 'klinik_muhammadiyah_ende.sqlite');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PHOTO_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// Runtime key for session signing & biometric envelope encryption (in-memory fallback if env var not provided)
export const RUNTIME_SECRET: Buffer = process.env.SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest()
  : crypto.randomBytes(32);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function encryptEmbedding(embedding: number[]): {
  encrypted: string;
  iv: string;
  tag: string;
} {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', RUNTIME_SECRET, iv);
  const json = JSON.stringify(embedding);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encrypted: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  };
}

export function decryptEmbedding(encryptedB64: string, ivB64: string, tagB64: string): number[] | null {
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      RUNTIME_SECRET,
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedB64, 'base64')),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString('utf8'));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!denom) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'petugas_administrasi', 'petugas_keamanan')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS visitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      identity_number TEXT,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      gender TEXT,
      default_category TEXT NOT NULL CHECK(default_category IN ('penunggu_pasien', 'pengunjung_pasien', 'tamu_umum', 'tamu_instansi', 'lainnya')),
      photo_filename TEXT,
      consent_privacy INTEGER NOT NULL DEFAULT 1,
      consent_biometric INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_name TEXT NOT NULL,
      medical_record_no TEXT NOT NULL UNIQUE,
      room_number TEXT NOT NULL,
      ward_name TEXT NOT NULL,
      admission_date TEXT NOT NULL,
      max_companions INTEGER NOT NULL DEFAULT 2,
      status TEXT NOT NULL DEFAULT 'dirawat' CHECK(status IN ('dirawat', 'pulang')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visit_code TEXT NOT NULL UNIQUE,
      visitor_id INTEGER NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
      patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
      category TEXT NOT NULL CHECK(category IN ('penunggu_pasien', 'pengunjung_pasien', 'tamu_umum', 'tamu_instansi', 'lainnya')),
      institution_name TEXT,
      relationship_to_patient TEXT,
      purpose TEXT NOT NULL,
      visit_date TEXT NOT NULL,
      check_in_time TEXT NOT NULL,
      check_out_time TEXT,
      status TEXT NOT NULL DEFAULT 'menunggu_verifikasi' CHECK(status IN ('menunggu_verifikasi', 'sedang_di_klinik', 'sudah_keluar', 'dibatalkan')),
      verified_by_method TEXT NOT NULL DEFAULT 'manual' CHECK(verified_by_method IN ('manual', 'face_recognition', 'qr_code')),
      checkin_officer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      checkout_officer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS face_data (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id INTEGER NOT NULL UNIQUE REFERENCES visitors(id) ON DELETE CASCADE,
      embedding_encrypted TEXT NOT NULL,
      embedding_iv TEXT NOT NULL,
      embedding_tag TEXT NOT NULL,
      consent_given INTEGER NOT NULL DEFAULT 1,
      retention_until TEXT NOT NULL,
      last_matched_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS face_recognition_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id INTEGER REFERENCES visitors(id) ON DELETE SET NULL,
      visit_id INTEGER REFERENCES visits(id) ON DELETE SET NULL,
      confidence_score REAL NOT NULL,
      officer_confirmed INTEGER NOT NULL DEFAULT 0,
      officer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      method TEXT NOT NULL DEFAULT 'face_recognition',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_visits_date ON visits(visit_date);
    CREATE INDEX IF NOT EXISTS idx_visits_status ON visits(status);
    CREATE INDEX IF NOT EXISTS idx_visits_visitor ON visits(visitor_id);
    CREATE INDEX IF NOT EXISTS idx_visitors_phone ON visitors(phone);
  `);
}

function formatDateOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function seedInitialData(): void {
  const settingsCount = db.prepare('SELECT COUNT(*) as c FROM system_settings').get() as { c: number };
  if (settingsCount.c === 0) {
    const upsertSetting = db.prepare(
      'INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)'
    );
    const defaults: Array<[string, string]> = [
      ['clinic_name', 'Klinik Utama Rawat Inap Muhammadiyah Ende'],
      ['clinic_address', 'Jl. Kesehatan No. 14, Kel. Paupire, Kec. Ende Tengah, Kab. Ende, NTT'],
      ['visiting_hours_start', '09:00'],
      ['visiting_hours_end', '20:00'],
      ['default_max_companions', '2'],
      ['biometric_retention_days', '90'],
      ['require_officer_confirmation', 'true'],
    ];
    for (const [k, v] of defaults) {
      upsertSetting.run(k, v);
    }
  }

  const patientsCount = db.prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number };
  if (patientsCount.c === 0) {
    const insertPatient = db.prepare(`
      INSERT INTO patients (patient_name, medical_record_no, room_number, ward_name, admission_date, max_companions, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertPatient.run('Hj. Siti Aminah', 'RM-2026-0104', 'Melati 01', 'Ruang Rawat Inap Melati', formatDateOffset(-3), 2, 'dirawat');
    insertPatient.run('Bpk. Ahmad Yusuf', 'RM-2026-0109', 'Mawar 02', 'Ruang Rawat Inap Mawar', formatDateOffset(-2), 2, 'dirawat');
    insertPatient.run('Ibu Maria Goreti', 'RM-2026-0115', 'Anggrek 03', 'Ruang Rawat Inap Anggrek', formatDateOffset(-1), 1, 'dirawat');
    insertPatient.run('An. Muhammad Rizky', 'RM-2026-0118', 'Dahlia VIP 01', 'Ruang Anak & VIP Dahlia', formatDateOffset(-1), 2, 'dirawat');
    insertPatient.run('Bpk. Ibrahim Hasan', 'RM-2026-0121', 'Kamboja 04', 'Ruang Rawat Inap Kamboja', formatDateOffset(0), 2, 'dirawat');
  }

  const visitorsCount = db.prepare('SELECT COUNT(*) as c FROM visitors').get() as { c: number };
  if (visitorsCount.c === 0) {
    const insertVisitor = db.prepare(`
      INSERT INTO visitors (full_name, identity_number, phone, address, gender, default_category, consent_privacy, consent_biometric)
      VALUES (?, ?, ?, ?, ?, ?, 1, 0)
    `);
    const v1 = Number(insertVisitor.run('Rahmawati Yusuf', '5308014502890001', '081239440112', 'Jl. Wirajaya, Ende Timur', 'Perempuan', 'penunggu_pasien').lastInsertRowid);
    const v2 = Number(insertVisitor.run('Fajar Pratama', '5308021206940003', '085253118820', 'Jl. El Tari, Ende Tengah', 'Laki-laki', 'pengunjung_pasien').lastInsertRowid);
    const v3 = Number(insertVisitor.run('Drs. Sulaiman Daud', '5308010509750002', '081338009941', 'Kantor PDM Kab. Ende', 'Laki-laki', 'tamu_instansi').lastInsertRowid);
    const v4 = Number(insertVisitor.run('Yohanes Ndona', '5308031911910004', '082144771209', 'Kel. Roworena, Ende Utara', 'Laki-laki', 'penunggu_pasien').lastInsertRowid);
    const v5 = Number(insertVisitor.run('Nurul Hidayah', '5308015204960005', '085337890044', 'Jl. Soekarno, Ende Selatan', 'Perempuan', 'pengunjung_pasien').lastInsertRowid);
    const v6 = Number(insertVisitor.run('Hendrikus Laki', null, '081237651100', 'Jl. Diponegoro, Ende', 'Laki-laki', 'tamu_umum').lastInsertRowid);

    const today = formatDateOffset(0);
    const y1 = formatDateOffset(-1);
    const y2 = formatDateOffset(-2);
    const y3 = formatDateOffset(-3);
    const y4 = formatDateOffset(-4);

    const insertVisit = db.prepare(`
      INSERT INTO visits (visit_code, visitor_id, patient_id, category, institution_name, relationship_to_patient, purpose, visit_date, check_in_time, check_out_time, status, verified_by_method)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Historical visits for rich 7-day chart & reports
    insertVisit.run('KME-H001', v2, 1, 'pengunjung_pasien', null, 'Keponakan', 'Menjenguk pasien rawat inap', y4, `${y4} 10:15:00`, `${y4} 11:30:00`, 'sudah_keluar', 'manual');
    insertVisit.run('KME-H002', v3, null, 'tamu_instansi', 'Pimpinan Daerah Muhammadiyah Ende', null, 'Koordinasi layanan kesehatan klinik', y3, `${y3} 09:00:00`, `${y3} 10:45:00`, 'sudah_keluar', 'manual');
    insertVisit.run('KME-H003', v5, 2, 'pengunjung_pasien', null, 'Adik Kandung', 'Membawakan keperluan pribadi pasien', y2, `${y2} 14:20:00`, `${y2} 15:50:00`, 'sudah_keluar', 'manual');
    insertVisit.run('KME-H004', v1, 2, 'penunggu_pasien', null, 'Istri', 'Mendampingi pasien selama rawat inap', y1, `${y1} 08:30:00`, `${y1} 19:45:00`, 'sudah_keluar', 'manual');
    insertVisit.run('KME-H005', v6, null, 'tamu_umum', null, null, 'Pengantaran paket logistik farmasi', y1, `${y1} 13:10:00`, `${y1} 13:35:00`, 'sudah_keluar', 'manual');

    // Today's active & recent visits
    insertVisit.run('KME-T101', v1, 2, 'penunggu_pasien', null, 'Istri', 'Menunggu pasien di ruang Mawar 02', today, `${today} 07:45:00`, null, 'sedang_di_klinik', 'manual');
    insertVisit.run('KME-T102', v4, 3, 'penunggu_pasien', null, 'Suami', 'Penunggu pasien Ruang Anggrek 03', today, `${today} 08:15:00`, null, 'sedang_di_klinik', 'manual');
    insertVisit.run('KME-T103', v2, 1, 'pengunjung_pasien', null, 'Keponakan', 'Besuk pagi keluarga', today, `${today} 09:30:00`, `${today} 10:40:00`, 'sudah_keluar', 'qr_code');
    insertVisit.run('KME-T104', v3, null, 'tamu_instansi', 'Dinas Kesehatan Kab. Ende', null, 'Visitasi administrasi mutu klinik', today, `${today} 10:05:00`, null, 'sedang_di_klinik', 'manual');
    insertVisit.run('KME-T105', v5, 4, 'pengunjung_pasien', null, 'Tante', 'Menjenguk pasien anak di Dahlia VIP 01', today, `${today} 11:20:00`, null, 'menunggu_verifikasi', 'manual');

    db.prepare(`
      INSERT INTO activity_logs (actor_name, actor_role, action, target_type, target_id, details)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('Sistem Klinik', 'system', 'INISIALISASI_DATA', 'system', '1', 'Basis data awal Klinik Utama Rawat Inap Muhammadiyah Ende disiapkan.');
  }
}

export function logActivity(params: {
  userId?: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | number | null;
  details: string;
}): void {
  db.prepare(`
    INSERT INTO activity_logs (user_id, actor_name, actor_role, action, target_type, target_id, details)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.userId ?? null,
    params.actorName,
    params.actorRole,
    params.action,
    params.targetType,
    params.targetId !== undefined && params.targetId !== null ? String(params.targetId) : null,
    params.details
  );
}
