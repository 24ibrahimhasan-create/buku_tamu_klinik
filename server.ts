import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import {
  PHOTO_DIR,
  RUNTIME_SECRET,
  cosineSimilarity,
  db,
  decryptEmbedding,
  encryptEmbedding,
  hashPassword,
  initSchema,
  logActivity,
  seedInitialData,
  verifyPassword,
} from './src/db/database.ts';
import type { UserRole, VisitStatus, VisitorCategory } from './src/types/clinic.ts';

dotenv.config();

initSchema();
seedInitialData();

const PORT = 3000;
const VALID_CATEGORIES: VisitorCategory[] = [
  'penunggu_pasien',
  'pengunjung_pasien',
  'tamu_umum',
  'tamu_instansi',
  'lainnya',
];
const VALID_ROLES: UserRole[] = ['admin', 'petugas_administrasi', 'petugas_keamanan'];

interface TokenPayload {
  uid: number;
  role: UserRole;
  exp: number;
}

interface AuthenticatedUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
}

function signToken(payload: TokenPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', RUNTIME_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', RUNTIME_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function requireAuth(...allowedRoles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.' });
      return;
    }
    const token = header.slice(7).trim();
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir.' });
      return;
    }
    const user = db
      .prepare('SELECT id, name, username, email, role, is_active, created_at FROM users WHERE id = ?')
      .get(payload.uid) as AuthenticatedUser | undefined;
    if (!user || user.is_active !== 1) {
      res.status(401).json({ error: 'Akun petugas tidak aktif atau tidak ditemukan.' });
      return;
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur ini.' });
      return;
    }
    req.authUser = user;
    next();
  };
}

function nowParts(): { date: string; datetime: string } {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return {
    date: `${yyyy}-${mm}-${dd}`,
    datetime: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
  };
}

function addDaysToDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function generateVisitCode(): string {
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `KME-${rnd}`;
}

function saveBase64Photo(dataUrl: string | undefined | null): string | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const ext = match[1] === 'png' ? 'png' : 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) return null;
  const filename = `vis_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const targetPath = path.resolve(PHOTO_DIR, filename);
  if (!targetPath.startsWith(PHOTO_DIR + path.sep)) return null;
  fs.writeFileSync(targetPath, buffer);
  return filename;
}

function getSetting(key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

function safeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function mapVisitQuery(whereClause = '', params: Array<string | number> = []) {
  return db
    .prepare(
      `
      SELECT
        v.id,
        v.visit_code,
        v.visitor_id,
        vis.full_name AS visitor_name,
        vis.phone AS visitor_phone,
        vis.identity_number AS visitor_identity,
        vis.address AS visitor_address,
        vis.gender AS visitor_gender,
        vis.photo_filename AS visitor_photo,
        vis.consent_biometric,
        v.patient_id,
        p.patient_name,
        p.room_number,
        p.ward_name,
        v.category,
        v.institution_name,
        v.relationship_to_patient,
        v.purpose,
        v.visit_date,
        v.check_in_time,
        v.check_out_time,
        v.status,
        v.verified_by_method,
        u1.name AS checkin_officer_name,
        u2.name AS checkout_officer_name,
        v.notes,
        v.created_at
      FROM visits v
      JOIN visitors vis ON vis.id = v.visitor_id
      LEFT JOIN patients p ON p.id = v.patient_id
      LEFT JOIN users u1 ON u1.id = v.checkin_officer_id
      LEFT JOIN users u2 ON u2.id = v.checkout_officer_id
      ${whereClause}
      ORDER BY v.id DESC
    `
    )
    .all(...params);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // --- AUTH ROUTES ---
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const adminRow = db
      .prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'")
      .get() as { c: number };
    const envPass = (process.env.ADMIN_PASSCODE ?? '').trim();
    res.json({
      needsAdminClaim: adminRow.c === 0 && envPass.length === 0,
      hasEnvPasscode: envPass.length > 0,
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    const envPass = (process.env.ADMIN_PASSCODE ?? '').trim();
    const adminRow = db
      .prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'")
      .get() as { c: number };
    if (envPass.length > 0 || adminRow.c > 0) {
      res.status(409).json({
        error: 'Akun Administrator sudah aktif. Silakan masuk melalui formulir login.',
      });
      return;
    }

    const name = String(req.body?.name ?? '').trim();
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (name.length < 3 || username.length < 3 || !email.includes('@') || password.length < 6) {
      res.status(400).json({
        error: 'Lengkapi nama, username (min. 3 karakter), email valid, dan password minimal 6 karakter.',
      });
      return;
    }

    try {
      const passwordHash = hashPassword(password);
      const info = db
        .prepare(
          `INSERT INTO users (name, username, email, password_hash, role, is_active)
           VALUES (?, ?, ?, ?, 'admin', 1)`
        )
        .run(name, username, email, passwordHash);

      const userId = Number(info.lastInsertRowid);
      const user = db
        .prepare('SELECT id, name, username, email, role, is_active, created_at FROM users WHERE id = ?')
        .get(userId) as unknown as AuthenticatedUser;

      logActivity({
        userId,
        actorName: user.name,
        actorRole: user.role,
        action: 'AKTIVASI_ADMIN_PERTAMA',
        targetType: 'user',
        targetId: userId,
        details: `Akun Administrator pertama (${user.username}) berhasil diaktifkan.`,
      });

      const token = signToken({
        uid: user.id,
        role: user.role,
        exp: Date.now() + 12 * 60 * 60 * 1000,
      });

      res.status(201).json({ token, user });
    } catch {
      res.status(400).json({ error: 'Username atau email sudah digunakan.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const identifier = String(req.body?.identifier ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!identifier || !password) {
      res.status(400).json({ error: 'Username/email dan password wajib diisi.' });
      return;
    }

    const envPass = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPass.length > 0 && (identifier === 'admin' || identifier === 'admin@klinikmuhammadiyah.id')) {
      const expectedBuf = Buffer.from(envPass);
      const givenBuf = Buffer.from(password);
      if (expectedBuf.length === givenBuf.length && crypto.timingSafeEqual(expectedBuf, givenBuf)) {
        let admin = db
          .prepare("SELECT id, name, username, email, role, is_active, created_at FROM users WHERE role = 'admin' LIMIT 1")
          .get() as AuthenticatedUser | undefined;
        if (!admin) {
          const info = db
            .prepare(
              `INSERT INTO users (name, username, email, password_hash, role, is_active)
               VALUES ('Administrator Klinik', 'admin', 'admin@klinikmuhammadiyah.id', ?, 'admin', 1)`
            )
            .run(hashPassword(envPass));
          admin = db
            .prepare('SELECT id, name, username, email, role, is_active, created_at FROM users WHERE id = ?')
            .get(Number(info.lastInsertRowid)) as unknown as AuthenticatedUser;
        }
        const token = signToken({
          uid: admin.id,
          role: admin.role,
          exp: Date.now() + 12 * 60 * 60 * 1000,
        });
        logActivity({
          userId: admin.id,
          actorName: admin.name,
          actorRole: admin.role,
          action: 'LOGIN',
          targetType: 'auth',
          details: 'Login Administrator menggunakan passcode lingkungan server.',
        });
        res.json({ token, user: admin });
        return;
      }
    }

    const row = db
      .prepare(
        `SELECT id, name, username, email, password_hash, role, is_active, created_at
         FROM users WHERE lower(username) = ? OR lower(email) = ? LIMIT 1`
      )
      .get(identifier, identifier) as (AuthenticatedUser & { password_hash: string }) | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Username/email atau password tidak sesuai.' });
      return;
    }
    if (row.is_active !== 1) {
      res.status(403).json({ error: 'Akun ini sedang dinonaktifkan oleh Administrator.' });
      return;
    }

    const user: AuthenticatedUser = {
      id: row.id,
      name: row.name,
      username: row.username,
      email: row.email,
      role: row.role,
      is_active: row.is_active,
      created_at: row.created_at,
    };

    const token = signToken({
      uid: user.id,
      role: user.role,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });

    logActivity({
      userId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'LOGIN',
      targetType: 'auth',
      details: `${user.name} (${user.role}) masuk ke sistem.`,
    });

    res.json({ token, user });
  });

  app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // --- PUBLIC VISITOR KIOSK ROUTES ---
  app.get('/api/public/clinic-info', (_req, res) => {
    const rooms = db
      .prepare(
        `SELECT p.id, p.room_number, p.ward_name, p.patient_name, p.max_companions,
                (SELECT COUNT(*) FROM visits v WHERE v.patient_id = p.id AND v.category = 'penunggu_pasien' AND v.status IN ('menunggu_verifikasi', 'sedang_di_klinik')) AS active_companions
         FROM patients p
         WHERE p.status = 'dirawat'
         ORDER BY p.room_number ASC`
      )
      .all();

    res.json({
      clinic_name: getSetting('clinic_name', 'Klinik Utama Rawat Inap Muhammadiyah Ende'),
      clinic_address: getSetting('clinic_address', 'Jl. Kesehatan No. 14, Ende, NTT'),
      visiting_hours_start: getSetting('visiting_hours_start', '09:00'),
      visiting_hours_end: getSetting('visiting_hours_end', '20:00'),
      default_max_companions: Number(getSetting('default_max_companions', '2')),
      biometric_retention_days: Number(getSetting('biometric_retention_days', '90')),
      rooms,
    });
  });

  app.post('/api/public/register', async (req, res) => {
    const body = req.body ?? {};
    const fullName = String(body.full_name ?? '').trim();
    const identityNumber = String(body.identity_number ?? '').trim() || null;
    const phone = String(body.phone ?? '').trim();
    const address = String(body.address ?? '').trim();
    const gender = String(body.gender ?? '').trim() || null;
    const category = String(body.category ?? '') as VisitorCategory;
    const patientId = body.patient_id ? Number(body.patient_id) : null;
    const institutionName = String(body.institution_name ?? '').trim() || null;
    const relationship = String(body.relationship_to_patient ?? '').trim() || null;
    const purpose = String(body.purpose ?? '').trim();
    const consentPrivacy = Boolean(body.consent_privacy);
    const consentBiometric = Boolean(body.consent_biometric);
    const photoBase64 = typeof body.photo_base64 === 'string' ? body.photo_base64 : null;
    const faceDescriptor = Array.isArray(body.face_descriptor)
      ? body.face_descriptor.map(Number).filter((n: number) => Number.isFinite(n))
      : [];

    if (!fullName || fullName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi (minimal 2 karakter).' });
      return;
    }
    if (!phone || phone.length < 6) {
      res.status(400).json({ error: 'Nomor HP aktif wajib diisi.' });
      return;
    }
    if (!address || address.length < 3) {
      res.status(400).json({ error: 'Alamat tempat tinggal wajib diisi.' });
      return;
    }
    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Kategori pengunjung tidak valid.' });
      return;
    }
    if (!purpose || purpose.length < 3) {
      res.status(400).json({ error: 'Keperluan kunjungan wajib diisi.' });
      return;
    }
    if (!consentPrivacy) {
      res.status(400).json({ error: 'Persetujuan pemrosesan data pribadi wajib dicentang.' });
      return;
    }
    if ((category === 'penunggu_pasien' || category === 'pengunjung_pasien') && !patientId) {
      res.status(400).json({ error: 'Pilih pasien dan nomor kamar yang dikunjungi.' });
      return;
    }
    if (category === 'tamu_instansi' && !institutionName) {
      res.status(400).json({ error: 'Nama instansi/organisasi wajib diisi untuk Tamu Instansi.' });
      return;
    }

    // Check patient existence & companion limit warning
    let companionWarning: string | null = null;
    if (patientId) {
      const patient = db
        .prepare("SELECT id, patient_name, room_number, max_companions FROM patients WHERE id = ? AND status = 'dirawat'")
        .get(patientId) as { id: number; patient_name: string; room_number: string; max_companions: number } | undefined;
      if (!patient) {
        res.status(400).json({ error: 'Data pasien rawat inap tidak ditemukan atau sudah pulang.' });
        return;
      }
      if (category === 'penunggu_pasien') {
        const activeComp = db
          .prepare(
            "SELECT COUNT(*) as c FROM visits WHERE patient_id = ? AND category = 'penunggu_pasien' AND status IN ('menunggu_verifikasi', 'sedang_di_klinik')"
          )
          .get(patientId) as { c: number };
        if (activeComp.c >= patient.max_companions) {
          companionWarning = `Catatan: Kamar ${patient.room_number} sudah mencapai batas ${patient.max_companions} penunggu. Petugas akan meninjau persetujuan tambahan.`;
        }
      }
    }

    // Prevent accidental duplicate active registration/check-in by phone
    const existingVisitor = db
      .prepare('SELECT id FROM visitors WHERE phone = ? LIMIT 1')
      .get(phone) as { id: number } | undefined;

    let visitorId: number;
    const savedPhoto = saveBase64Photo(photoBase64);

    if (existingVisitor) {
      const activeVisit = db
        .prepare(
          "SELECT visit_code, status FROM visits WHERE visitor_id = ? AND status IN ('menunggu_verifikasi', 'sedang_di_klinik') LIMIT 1"
        )
        .get(existingVisitor.id) as { visit_code: string; status: VisitStatus } | undefined;
      if (activeVisit) {
        res.status(409).json({
          error: `Nomor HP ini masih memiliki kunjungan aktif (${activeVisit.visit_code}). Harap selesaikan check-out terlebih dahulu atau hubungi petugas.`,
        });
        return;
      }
      visitorId = existingVisitor.id;
      db.prepare(
        `UPDATE visitors
         SET full_name = ?, identity_number = COALESCE(?, identity_number), address = ?, gender = COALESCE(?, gender),
             default_category = ?, photo_filename = COALESCE(?, photo_filename),
             consent_privacy = 1, consent_biometric = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        fullName,
        identityNumber,
        address,
        gender,
        category,
        savedPhoto,
        consentBiometric ? 1 : 0,
        visitorId
      );
    } else {
      const info = db
        .prepare(
          `INSERT INTO visitors (full_name, identity_number, phone, address, gender, default_category, photo_filename, consent_privacy, consent_biometric)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .run(
          fullName,
          identityNumber,
          phone,
          address,
          gender,
          category,
          savedPhoto,
          consentBiometric ? 1 : 0
        );
      visitorId = Number(info.lastInsertRowid);
    }

    // Store encrypted biometric embedding ONLY if explicit consent was given
    if (consentBiometric && faceDescriptor.length >= 16) {
      const retentionDays = Number(getSetting('biometric_retention_days', '90'));
      const retentionUntil = addDaysToDate(retentionDays);
      const { encrypted, iv, tag } = encryptEmbedding(faceDescriptor);
      db.prepare(
        `INSERT INTO face_data (visitor_id, embedding_encrypted, embedding_iv, embedding_tag, consent_given, retention_until)
         VALUES (?, ?, ?, ?, 1, ?)
         ON CONFLICT(visitor_id) DO UPDATE SET
           embedding_encrypted = excluded.embedding_encrypted,
           embedding_iv = excluded.embedding_iv,
           embedding_tag = excluded.embedding_tag,
           consent_given = 1,
           retention_until = excluded.retention_until`
      ).run(visitorId, encrypted, iv, tag, retentionUntil);
    }

    const { date, datetime } = nowParts();
    const visitCode = generateVisitCode();
    const visitInfo = db
      .prepare(
        `INSERT INTO visits (visit_code, visitor_id, patient_id, category, institution_name, relationship_to_patient, purpose, visit_date, check_in_time, status, verified_by_method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'menunggu_verifikasi', 'manual')`
      )
      .run(
        visitCode,
        visitorId,
        patientId,
        category,
        institutionName,
        relationship,
        purpose,
        date,
        datetime
      );

    logActivity({
      actorName: fullName,
      actorRole: 'pengunjung',
      action: 'REGISTRASI_MANDIRI',
      targetType: 'visit',
      targetId: Number(visitInfo.lastInsertRowid),
      details: `Pengunjung ${fullName} mendaftar mandiri (${category}) dengan kode ${visitCode}.`,
    });

    const qrDataUrl = await QRCode.toDataURL(visitCode, {
      width: 240,
      margin: 2,
      color: { dark: '#064e3b', light: '#ffffff' },
    });

    res.status(201).json({
      visit_id: Number(visitInfo.lastInsertRowid),
      visit_code: visitCode,
      qr_data_url: qrDataUrl,
      status: 'menunggu_verifikasi',
      check_in_time: datetime,
      companion_warning: companionWarning,
    });
  });

  // --- PROTECTED PHOTO ACCESS (NEVER PUBLIC) ---
  app.get('/api/photos/:filename', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req, res) => {
    const rawName = path.basename(String(req.params.filename ?? ''));
    if (!rawName || !/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    const resolvedPath = path.resolve(PHOTO_DIR, rawName);
    if (!resolvedPath.startsWith(PHOTO_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Foto tidak ditemukan.' });
      return;
    }
    res.sendFile(resolvedPath);
  });

  // --- DASHBOARD ---
  app.get('/api/dashboard', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (_req, res) => {
    const { date: today } = nowParts();

    const totalToday = (
      db.prepare('SELECT COUNT(*) as c FROM visits WHERE visit_date = ?').get(today) as { c: number }
    ).c;
    const penungguAktif = (
      db
        .prepare("SELECT COUNT(*) as c FROM visits WHERE category = 'penunggu_pasien' AND status = 'sedang_di_klinik'")
        .get() as { c: number }
    ).c;
    const pengunjungPasienToday = (
      db
        .prepare("SELECT COUNT(*) as c FROM visits WHERE visit_date = ? AND category = 'pengunjung_pasien'")
        .get(today) as { c: number }
    ).c;
    const tamuUmumToday = (
      db
        .prepare("SELECT COUNT(*) as c FROM visits WHERE visit_date = ? AND category IN ('tamu_umum', 'tamu_instansi', 'lainnya')")
        .get(today) as { c: number }
    ).c;
    const sedangDiKlinik = (
      db.prepare("SELECT COUNT(*) as c FROM visits WHERE status = 'sedang_di_klinik'").get() as { c: number }
    ).c;
    const sudahKeluarToday = (
      db
        .prepare("SELECT COUNT(*) as c FROM visits WHERE visit_date = ? AND status = 'sudah_keluar'")
        .get(today) as { c: number }
    ).c;
    const menungguVerifikasi = (
      db.prepare("SELECT COUNT(*) as c FROM visits WHERE status = 'menunggu_verifikasi'").get() as { c: number }
    ).c;

    // 7-day series
    const dailySeries: Array<{ date: string; label: string; total: number; penunggu: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' });
      const row = db
        .prepare(
          `SELECT
             COUNT(*) as total,
             SUM(CASE WHEN category = 'penunggu_pasien' THEN 1 ELSE 0 END) as penunggu
           FROM visits WHERE visit_date = ?`
        )
        .get(iso) as { total: number; penunggu: number | null };
      dailySeries.push({
        date: iso,
        label,
        total: row.total ?? 0,
        penunggu: row.penunggu ?? 0,
      });
    }

    const categoryBreakdown = db
      .prepare('SELECT category, COUNT(*) as count FROM visits GROUP BY category ORDER BY count DESC')
      .all();

    const recentVisits = mapVisitQuery('LIMIT 8');

    const activeRooms = db
      .prepare(
        `SELECT p.*,
                (SELECT COUNT(*) FROM visits v WHERE v.patient_id = p.id AND v.category = 'penunggu_pasien' AND v.status = 'sedang_di_klinik') AS active_companions,
                (SELECT COUNT(*) FROM visits v WHERE v.patient_id = p.id AND v.category = 'pengunjung_pasien' AND v.status = 'sedang_di_klinik') AS active_visitors
         FROM patients p
         WHERE p.status = 'dirawat'
         ORDER BY p.room_number ASC`
      )
      .all();

    res.json({
      kpis: {
        total_today: totalToday,
        penunggu_aktif: penungguAktif,
        pengunjung_pasien_today: pengunjungPasienToday,
        tamu_umum_instansi_today: tamuUmumToday,
        sedang_di_klinik: sedangDiKlinik,
        sudah_keluar_today: sudahKeluarToday,
        menunggu_verifikasi: menungguVerifikasi,
      },
      daily_series: dailySeries,
      category_breakdown: categoryBreakdown,
      recent_visits: recentVisits,
      active_rooms: activeRooms,
    });
  });

  // --- VISITS / CHECK-IN / CHECK-OUT ---
  app.get('/api/visits', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req, res) => {
    const status = String(req.query.status ?? '').trim();
    const category = String(req.query.category ?? '').trim();
    const search = String(req.query.search ?? '').trim();

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (status && status !== 'all') {
      conditions.push('v.status = ?');
      params.push(status);
    }
    if (category && category !== 'all') {
      conditions.push('v.category = ?');
      params.push(category);
    }
    if (search) {
      conditions.push('(vis.full_name LIKE ? OR vis.phone LIKE ? OR v.visit_code LIKE ? OR COALESCE(p.patient_name, \'\') LIKE ? OR COALESCE(p.room_number, \'\') LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = mapVisitQuery(whereClause, params);
    res.json({ visits: rows });
  });

  app.get('/api/visits/:id/qr', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), async (req, res) => {
    const id = Number(req.params.id);
    const visit = db.prepare('SELECT visit_code FROM visits WHERE id = ?').get(id) as
      | { visit_code: string }
      | undefined;
    if (!visit) {
      res.status(404).json({ error: 'Data kunjungan tidak ditemukan.' });
      return;
    }
    const qrDataUrl = await QRCode.toDataURL(visit.visit_code, {
      width: 240,
      margin: 2,
      color: { dark: '#064e3b', light: '#ffffff' },
    });
    res.json({ visit_code: visit.visit_code, qr_data_url: qrDataUrl });
  });

  app.post('/api/visits/checkin', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), async (req: AuthedRequest, res) => {
    const body = req.body ?? {};
    const officer = req.authUser!;
    const fullName = String(body.full_name ?? '').trim();
    const identityNumber = String(body.identity_number ?? '').trim() || null;
    const phone = String(body.phone ?? '').trim();
    const address = String(body.address ?? '').trim();
    const gender = String(body.gender ?? '').trim() || null;
    const category = String(body.category ?? '') as VisitorCategory;
    const patientId = body.patient_id ? Number(body.patient_id) : null;
    const institutionName = String(body.institution_name ?? '').trim() || null;
    const relationship = String(body.relationship_to_patient ?? '').trim() || null;
    const purpose = String(body.purpose ?? '').trim();
    const consentBiometric = Boolean(body.consent_biometric);
    const photoBase64 = typeof body.photo_base64 === 'string' ? body.photo_base64 : null;
    const faceDescriptor = Array.isArray(body.face_descriptor)
      ? body.face_descriptor.map(Number).filter((n: number) => Number.isFinite(n))
      : [];
    const verifiedByMethod =
      body.verified_by_method === 'face_recognition' || body.verified_by_method === 'qr_code'
        ? body.verified_by_method
        : 'manual';

    if (!fullName || !phone || !address || !VALID_CATEGORIES.includes(category) || !purpose) {
      res.status(400).json({ error: 'Data wajib pengunjung (nama, HP, alamat, kategori, keperluan) belum lengkap.' });
      return;
    }
    if ((category === 'penunggu_pasien' || category === 'pengunjung_pasien') && !patientId) {
      res.status(400).json({ error: 'Pilih pasien rawat inap yang dikunjungi.' });
      return;
    }

    const existingVisitor = db
      .prepare('SELECT id FROM visitors WHERE phone = ? LIMIT 1')
      .get(phone) as { id: number } | undefined;

    let visitorId: number;
    const savedPhoto = saveBase64Photo(photoBase64);

    if (existingVisitor) {
      const active = db
        .prepare("SELECT id, visit_code FROM visits WHERE visitor_id = ? AND status IN ('menunggu_verifikasi', 'sedang_di_klinik') LIMIT 1")
        .get(existingVisitor.id) as { id: number; visit_code: string } | undefined;
      if (active) {
        res.status(409).json({
          error: `Check-in ganda dicegah: Pengunjung ini masih aktif dengan kode ${active.visit_code}.`,
        });
        return;
      }
      visitorId = existingVisitor.id;
      db.prepare(
        `UPDATE visitors
         SET full_name = ?, identity_number = COALESCE(?, identity_number), address = ?, gender = COALESCE(?, gender),
             default_category = ?, photo_filename = COALESCE(?, photo_filename),
             consent_privacy = 1, consent_biometric = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(fullName, identityNumber, address, gender, category, savedPhoto, consentBiometric ? 1 : 0, visitorId);
    } else {
      const info = db
        .prepare(
          `INSERT INTO visitors (full_name, identity_number, phone, address, gender, default_category, photo_filename, consent_privacy, consent_biometric)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .run(fullName, identityNumber, phone, address, gender, category, savedPhoto, consentBiometric ? 1 : 0);
      visitorId = Number(info.lastInsertRowid);
    }

    if (consentBiometric && faceDescriptor.length >= 16) {
      const retentionUntil = addDaysToDate(Number(getSetting('biometric_retention_days', '90')));
      const { encrypted, iv, tag } = encryptEmbedding(faceDescriptor);
      db.prepare(
        `INSERT INTO face_data (visitor_id, embedding_encrypted, embedding_iv, embedding_tag, consent_given, retention_until)
         VALUES (?, ?, ?, ?, 1, ?)
         ON CONFLICT(visitor_id) DO UPDATE SET
           embedding_encrypted = excluded.embedding_encrypted,
           embedding_iv = excluded.embedding_iv,
           embedding_tag = excluded.embedding_tag,
           consent_given = 1,
           retention_until = excluded.retention_until`
      ).run(visitorId, encrypted, iv, tag, retentionUntil);
    }

    const { date, datetime } = nowParts();
    const visitCode = generateVisitCode();
    const visitInfo = db
      .prepare(
        `INSERT INTO visits (visit_code, visitor_id, patient_id, category, institution_name, relationship_to_patient, purpose, visit_date, check_in_time, status, verified_by_method, checkin_officer_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'sedang_di_klinik', ?, ?)`
      )
      .run(
        visitCode,
        visitorId,
        patientId,
        category,
        institutionName,
        relationship,
        purpose,
        date,
        datetime,
        verifiedByMethod,
        officer.id
      );

    logActivity({
      userId: officer.id,
      actorName: officer.name,
      actorRole: officer.role,
      action: 'CHECK_IN_LANGSUNG',
      targetType: 'visit',
      targetId: Number(visitInfo.lastInsertRowid),
      details: `Check-in pengunjung ${fullName} (${visitCode}) oleh ${officer.name}.`,
    });

    const qrDataUrl = await QRCode.toDataURL(visitCode, {
      width: 220,
      margin: 2,
      color: { dark: '#064e3b', light: '#ffffff' },
    });

    res.status(201).json({
      visit_id: Number(visitInfo.lastInsertRowid),
      visit_code: visitCode,
      qr_data_url: qrDataUrl,
    });
  });

  app.post('/api/visits/:id/verify', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const officer = req.authUser!;
    const method = req.body?.method === 'face_recognition' || req.body?.method === 'qr_code' ? req.body.method : 'manual';

    const visit = db.prepare('SELECT id, visitor_id, visit_code, status FROM visits WHERE id = ?').get(id) as
      | { id: number; visitor_id: number; visit_code: string; status: VisitStatus }
      | undefined;
    if (!visit) {
      res.status(404).json({ error: 'Kunjungan tidak ditemukan.' });
      return;
    }
    if (visit.status === 'sedang_di_klinik') {
      res.status(409).json({ error: 'Pengunjung ini sudah berstatus sedang berada di klinik.' });
      return;
    }
    if (visit.status === 'sudah_keluar' || visit.status === 'dibatalkan') {
      res.status(400).json({ error: 'Kunjungan yang sudah keluar atau dibatalkan tidak dapat diverifikasi ulang.' });
      return;
    }

    const { datetime } = nowParts();
    db.prepare(
      `UPDATE visits
       SET status = 'sedang_di_klinik', check_in_time = ?, verified_by_method = ?, checkin_officer_id = ?
       WHERE id = ?`
    ).run(datetime, method, officer.id, id);

    logActivity({
      userId: officer.id,
      actorName: officer.name,
      actorRole: officer.role,
      action: 'VERIFIKASI_CHECK_IN',
      targetType: 'visit',
      targetId: id,
      details: `Memverifikasi check-in kunjungan ${visit.visit_code} (${method}).`,
    });

    res.json({ ok: true });
  });

  app.post('/api/visits/:id/checkout', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const officer = req.authUser!;
    const visit = db.prepare('SELECT id, visit_code, status FROM visits WHERE id = ?').get(id) as
      | { id: number; visit_code: string; status: VisitStatus }
      | undefined;
    if (!visit) {
      res.status(404).json({ error: 'Kunjungan tidak ditemukan.' });
      return;
    }
    if (visit.status !== 'sedang_di_klinik') {
      res.status(400).json({ error: 'Hanya pengunjung yang sedang berada di klinik yang dapat di-check-out.' });
      return;
    }
    const { datetime } = nowParts();
    db.prepare(
      `UPDATE visits
       SET status = 'sudah_keluar', check_out_time = ?, checkout_officer_id = ?
       WHERE id = ?`
    ).run(datetime, officer.id, id);

    logActivity({
      userId: officer.id,
      actorName: officer.name,
      actorRole: officer.role,
      action: 'CHECK_OUT',
      targetType: 'visit',
      targetId: id,
      details: `Check-out kunjungan ${visit.visit_code} pada ${datetime}.`,
    });

    res.json({ ok: true, check_out_time: datetime });
  });

  app.post('/api/visits/:id/cancel', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const officer = req.authUser!;
    const visit = db.prepare('SELECT id, visit_code, status FROM visits WHERE id = ?').get(id) as
      | { id: number; visit_code: string; status: VisitStatus }
      | undefined;
    if (!visit) {
      res.status(404).json({ error: 'Kunjungan tidak ditemukan.' });
      return;
    }
    if (visit.status === 'sudah_keluar') {
      res.status(400).json({ error: 'Kunjungan yang sudah keluar tidak dapat dibatalkan.' });
      return;
    }
    db.prepare("UPDATE visits SET status = 'dibatalkan', notes = COALESCE(?, notes) WHERE id = ?").run(
      String(req.body?.reason ?? 'Dibatalkan oleh petugas').trim(),
      id
    );

    logActivity({
      userId: officer.id,
      actorName: officer.name,
      actorRole: officer.role,
      action: 'BATALKAN_KUNJUNGAN',
      targetType: 'visit',
      targetId: id,
      details: `Membatalkan kunjungan ${visit.visit_code}.`,
    });

    res.json({ ok: true });
  });

  app.post('/api/visits/checkout-by-code', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req: AuthedRequest, res) => {
    const code = String(req.body?.visit_code ?? '').trim().toUpperCase();
    const officer = req.authUser!;
    if (!code) {
      res.status(400).json({ error: 'Masukkan kode kunjungan / QR Code.' });
      return;
    }
    const visit = db
      .prepare(
        `SELECT v.id, v.visit_code, v.status, vis.full_name
         FROM visits v JOIN visitors vis ON vis.id = v.visitor_id
         WHERE upper(v.visit_code) = ? LIMIT 1`
      )
      .get(code) as { id: number; visit_code: string; status: VisitStatus; full_name: string } | undefined;
    if (!visit) {
      res.status(404).json({ error: `Kode kunjungan ${code} tidak ditemukan.` });
      return;
    }
    if (visit.status === 'menunggu_verifikasi') {
      const { datetime } = nowParts();
      db.prepare(
        "UPDATE visits SET status = 'sedang_di_klinik', check_in_time = ?, verified_by_method = 'qr_code', checkin_officer_id = ? WHERE id = ?"
      ).run(datetime, officer.id, visit.id);
      logActivity({
        userId: officer.id,
        actorName: officer.name,
        actorRole: officer.role,
        action: 'QR_CHECK_IN',
        targetType: 'visit',
        targetId: visit.id,
        details: `Verifikasi Check-in via QR ${visit.visit_code} (${visit.full_name}).`,
      });
      res.json({
        action: 'checkin',
        message: `Check-in berhasil diverifikasi untuk ${visit.full_name} (${visit.visit_code}).`,
      });
      return;
    }
    if (visit.status === 'sedang_di_klinik') {
      const { datetime } = nowParts();
      db.prepare(
        "UPDATE visits SET status = 'sudah_keluar', check_out_time = ?, checkout_officer_id = ? WHERE id = ?"
      ).run(datetime, officer.id, visit.id);
      logActivity({
        userId: officer.id,
        actorName: officer.name,
        actorRole: officer.role,
        action: 'QR_CHECK_OUT',
        targetType: 'visit',
        targetId: visit.id,
        details: `Check-out via QR ${visit.visit_code} (${visit.full_name}).`,
      });
      res.json({
        action: 'checkout',
        message: `Check-out berhasil dicatat untuk ${visit.full_name} (${visit.visit_code}).`,
      });
      return;
    }
    res.status(400).json({ error: `Kunjungan ${visit.visit_code} sudah berstatus "${visit.status}".` });
  });

  // --- VISITORS & BIOMETRIC MANAGEMENT ---
  app.get('/api/visitors', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (_req, res) => {
    const visitors = db
      .prepare(
        `SELECT vis.*,
                CASE WHEN fd.id IS NOT NULL THEN 1 ELSE 0 END AS has_biometric,
                fd.retention_until,
                (SELECT COUNT(*) FROM visits v WHERE v.visitor_id = vis.id) AS total_visits,
                (SELECT MAX(v.visit_date) FROM visits v WHERE v.visitor_id = vis.id) AS last_visit_date
         FROM visitors vis
         LEFT JOIN face_data fd ON fd.visitor_id = vis.id
         ORDER BY vis.id DESC`
      )
      .all();
    res.json({ visitors });
  });

  app.delete('/api/visitors/:id/biometric', requireAuth('admin', 'petugas_administrasi'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const officer = req.authUser!;
    const vis = db.prepare('SELECT id, full_name, photo_filename FROM visitors WHERE id = ?').get(id) as
      | { id: number; full_name: string; photo_filename: string | null }
      | undefined;
    if (!vis) {
      res.status(404).json({ error: 'Pengunjung tidak ditemukan.' });
      return;
    }
    db.prepare('DELETE FROM face_data WHERE visitor_id = ?').run(id);
    db.prepare('UPDATE visitors SET consent_biometric = 0, photo_filename = NULL WHERE id = ?').run(id);

    if (vis.photo_filename) {
      const target = path.resolve(PHOTO_DIR, path.basename(vis.photo_filename));
      if (target.startsWith(PHOTO_DIR + path.sep) && fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }

    logActivity({
      userId: officer.id,
      actorName: officer.name,
      actorRole: officer.role,
      action: 'HAPUS_BIOMETRIK',
      targetType: 'visitor',
      targetId: id,
      details: `Menghapus data foto dan biometrik milik ${vis.full_name} sesuai permintaan/kebijakan privasi.`,
    });

    res.json({ ok: true });
  });

  // --- FACE RECOGNITION MATCHING & CONFIRMATION ---
  app.post('/api/face/match', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req, res) => {
    const descriptor = Array.isArray(req.body?.face_descriptor)
      ? req.body.face_descriptor.map(Number).filter((n: number) => Number.isFinite(n))
      : [];
    if (descriptor.length < 16) {
      res.status(400).json({ error: 'Ekstraksi fitur wajah tidak valid atau tidak terdeteksi.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT fd.visitor_id, fd.embedding_encrypted, fd.embedding_iv, fd.embedding_tag,
                vis.full_name, vis.phone, vis.default_category, vis.photo_filename
         FROM face_data fd
         JOIN visitors vis ON vis.id = fd.visitor_id
         WHERE fd.consent_given = 1`
      )
      .all() as Array<{
      visitor_id: number;
      embedding_encrypted: string;
      embedding_iv: string;
      embedding_tag: string;
      full_name: string;
      phone: string;
      default_category: VisitorCategory;
      photo_filename: string | null;
    }>;

    const candidates = rows
      .map((r) => {
        const stored = decryptEmbedding(r.embedding_encrypted, r.embedding_iv, r.embedding_tag);
        if (!stored) return null;
        const sim = cosineSimilarity(descriptor, stored);
        const confidence = Number((sim * 100).toFixed(1));
        const active = db
          .prepare(
            "SELECT id, status, visit_code FROM visits WHERE visitor_id = ? AND status IN ('menunggu_verifikasi', 'sedang_di_klinik') ORDER BY id DESC LIMIT 1"
          )
          .get(r.visitor_id) as { id: number; status: VisitStatus; visit_code: string } | undefined;
        return {
          visitor_id: r.visitor_id,
          full_name: r.full_name,
          phone: r.phone,
          default_category: r.default_category,
          photo_filename: r.photo_filename,
          confidence,
          active_visit_id: active?.id ?? null,
          active_visit_status: active?.status ?? null,
          active_visit_code: active?.visit_code ?? null,
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null && c.confidence >= 60)
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 3);

    res.json({ candidates, total_enrolled: rows.length });
  });

  app.post('/api/face/confirm', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req: AuthedRequest, res) => {
    const officer = req.authUser!;
    const visitorId = Number(req.body?.visitor_id);
    const confidenceScore = Number(req.body?.confidence_score ?? 0);
    const confirmed = Boolean(req.body?.confirmed);
    const actionType = String(req.body?.action_type ?? 'verify'); // 'verify' | 'checkout' | 'reject'

    const visitor = db.prepare('SELECT id, full_name FROM visitors WHERE id = ?').get(visitorId) as
      | { id: number; full_name: string }
      | undefined;
    if (!visitor) {
      res.status(404).json({ error: 'Data pengunjung tidak ditemukan.' });
      return;
    }

    let visitId: number | null = null;
    const active = db
      .prepare(
        "SELECT id, visit_code, status FROM visits WHERE visitor_id = ? AND status IN ('menunggu_verifikasi', 'sedang_di_klinik') ORDER BY id DESC LIMIT 1"
      )
      .get(visitorId) as { id: number; visit_code: string; status: VisitStatus } | undefined;

    if (confirmed && active) {
      visitId = active.id;
      const { datetime } = nowParts();
      if (actionType === 'checkout' && active.status === 'sedang_di_klinik') {
        db.prepare("UPDATE visits SET status = 'sudah_keluar', check_out_time = ?, checkout_officer_id = ? WHERE id = ?").run(
          datetime,
          officer.id,
          active.id
        );
      } else if (active.status === 'menunggu_verifikasi') {
        db.prepare(
          "UPDATE visits SET status = 'sedang_di_klinik', check_in_time = ?, verified_by_method = 'face_recognition', checkin_officer_id = ? WHERE id = ?"
        ).run(datetime, officer.id, active.id);
      }
      db.prepare("UPDATE face_data SET last_matched_at = datetime('now', 'localtime') WHERE visitor_id = ?").run(visitorId);
    }

    db.prepare(
      `INSERT INTO face_recognition_logs (visitor_id, visit_id, confidence_score, officer_confirmed, officer_id, method)
       VALUES (?, ?, ?, ?, ?, 'face_recognition')`
    ).run(visitorId, visitId, confidenceScore, confirmed ? 1 : 0, officer.id);

    logActivity({
      userId: officer.id,
      actorName: officer.name,
      actorRole: officer.role,
      action: confirmed ? 'KONFIRMASI_WAJAH' : 'TOLAK_COCOK_WAJAH',
      targetType: 'visitor',
      targetId: visitorId,
      details: `${confirmed ? 'Mengonfirmasi' : 'Menolak'} kecocokan wajah ${visitor.full_name} (keyakinan ${confidenceScore}%).`,
    });

    res.json({ ok: true, visit_id: visitId });
  });

  app.get('/api/face/logs', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (_req, res) => {
    const logs = db
      .prepare(
        `SELECT frl.*, vis.full_name AS visitor_name, v.visit_code, u.name AS officer_name
         FROM face_recognition_logs frl
         LEFT JOIN visitors vis ON vis.id = frl.visitor_id
         LEFT JOIN visits v ON v.id = frl.visit_id
         LEFT JOIN users u ON u.id = frl.officer_id
         ORDER BY frl.id DESC LIMIT 100`
      )
      .all();
    res.json({ logs });
  });

  app.post('/api/face/purge-expired', requireAuth('admin'), (req: AuthedRequest, res) => {
    const { date: today } = nowParts();
    const expired = db
      .prepare('SELECT visitor_id FROM face_data WHERE retention_until < ?')
      .all(today) as Array<{ visitor_id: number }>;
    for (const row of expired) {
      db.prepare('DELETE FROM face_data WHERE visitor_id = ?').run(row.visitor_id);
      db.prepare('UPDATE visitors SET consent_biometric = 0 WHERE id = ?').run(row.visitor_id);
    }
    logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.name,
      actorRole: req.authUser!.role,
      action: 'PEMBERSIHAN_RETENSI_BIOMETRIK',
      targetType: 'system',
      details: `Membersihkan ${expired.length} data biometrik yang melewati batas masa retensi.`,
    });
    res.json({ purged_count: expired.length });
  });

  // --- PATIENTS ---
  app.get('/api/patients', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (_req, res) => {
    const patients = db
      .prepare(
        `SELECT p.*,
                (SELECT COUNT(*) FROM visits v WHERE v.patient_id = p.id AND v.category = 'penunggu_pasien' AND v.status = 'sedang_di_klinik') AS active_companions,
                (SELECT COUNT(*) FROM visits v WHERE v.patient_id = p.id AND v.category = 'pengunjung_pasien' AND v.status = 'sedang_di_klinik') AS active_visitors
         FROM patients p
         ORDER BY CASE WHEN p.status = 'dirawat' THEN 0 ELSE 1 END, p.room_number ASC`
      )
      .all();
    res.json({ patients });
  });

  app.post('/api/patients', requireAuth('admin', 'petugas_administrasi'), (req: AuthedRequest, res) => {
    const body = req.body ?? {};
    const patientName = String(body.patient_name ?? '').trim();
    const rm = String(body.medical_record_no ?? '').trim();
    const room = String(body.room_number ?? '').trim();
    const ward = String(body.ward_name ?? '').trim();
    const maxComp = Math.max(1, Math.min(5, Number(body.max_companions ?? 2)));
    const { date: today } = nowParts();

    if (!patientName || !rm || !room || !ward) {
      res.status(400).json({ error: 'Nama pasien, nomor RM, nomor kamar, dan nama bangsal wajib diisi.' });
      return;
    }
    try {
      const info = db
        .prepare(
          `INSERT INTO patients (patient_name, medical_record_no, room_number, ward_name, admission_date, max_companions, status)
           VALUES (?, ?, ?, ?, ?, ?, 'dirawat')`
        )
        .run(patientName, rm, room, ward, String(body.admission_date ?? today), maxComp);

      logActivity({
        userId: req.authUser!.id,
        actorName: req.authUser!.name,
        actorRole: req.authUser!.role,
        action: 'TAMBAH_PASIEN',
        targetType: 'patient',
        targetId: Number(info.lastInsertRowid),
        details: `Menambahkan pasien rawat inap ${patientName} (${room}).`,
      });
      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(400).json({ error: 'Nomor Rekam Medis sudah terdaftar.' });
    }
  });

  app.patch('/api/patients/:id', requireAuth('admin', 'petugas_administrasi'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const status = req.body?.status === 'pulang' ? 'pulang' : 'dirawat';
    const room = req.body?.room_number ? String(req.body.room_number).trim() : null;
    const maxComp = req.body?.max_companions ? Math.max(1, Math.min(5, Number(req.body.max_companions))) : null;

    db.prepare(
      `UPDATE patients
       SET status = ?, room_number = COALESCE(?, room_number), max_companions = COALESCE(?, max_companions)
       WHERE id = ?`
    ).run(status, room, maxComp, id);

    logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.name,
      actorRole: req.authUser!.role,
      action: 'PERBARUI_PASIEN',
      targetType: 'patient',
      targetId: id,
      details: `Memperbarui status pasien ID #${id} menjadi ${status}.`,
    });
    res.json({ ok: true });
  });

  // --- REPORTS ---
  app.get('/api/reports', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (req, res) => {
    const startDate = String(req.query.start_date ?? '').trim();
    const endDate = String(req.query.end_date ?? '').trim();
    const category = String(req.query.category ?? '').trim();
    const patientId = req.query.patient_id ? Number(req.query.patient_id) : null;

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (startDate) {
      conditions.push('v.visit_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('v.visit_date <= ?');
      params.push(endDate);
    }
    if (category && category !== 'all') {
      conditions.push('v.category = ?');
      params.push(category);
    }
    if (patientId) {
      conditions.push('v.patient_id = ?');
      params.push(patientId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = mapVisitQuery(whereClause, params);
    res.json({ visits: rows });
  });

  app.get('/api/reports/export-csv', requireAuth('admin', 'petugas_administrasi'), (req, res) => {
    const startDate = String(req.query.start_date ?? '').trim();
    const endDate = String(req.query.end_date ?? '').trim();
    const category = String(req.query.category ?? '').trim();
    const patientId = req.query.patient_id ? Number(req.query.patient_id) : null;

    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (startDate) {
      conditions.push('v.visit_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('v.visit_date <= ?');
      params.push(endDate);
    }
    if (category && category !== 'all') {
      conditions.push('v.category = ?');
      params.push(category);
    }
    if (patientId) {
      conditions.push('v.patient_id = ?');
      params.push(patientId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = mapVisitQuery(whereClause, params) as Array<Record<string, unknown>>;

    const headers = [
      'Kode Kunjungan',
      'Tanggal',
      'Nama Pengunjung',
      'No HP',
      'Kategori',
      'Pasien Dikunjungi',
      'Nomor Kamar',
      'Instansi',
      'Keperluan',
      'Jam Masuk',
      'Jam Keluar',
      'Status',
      'Petugas Check-In',
      'Petugas Check-Out',
    ];
    const lines = [headers.map(safeCsvCell).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.visit_code,
          r.visit_date,
          r.visitor_name,
          r.visitor_phone,
          r.category,
          r.patient_name ?? '-',
          r.room_number ?? '-',
          r.institution_name ?? '-',
          r.purpose,
          r.check_in_time,
          r.check_out_time ?? '-',
          r.status,
          r.checkin_officer_name ?? '-',
          r.checkout_officer_name ?? '-',
        ]
          .map(safeCsvCell)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="laporan_buku_tamu_klinik_muhammadiyah_ende.csv"');
    res.send('\uFEFF' + lines.join('\n'));
  });

  // --- USERS & RBAC (ADMIN ONLY) ---
  app.get('/api/users', requireAuth('admin'), (_req, res) => {
    const users = db
      .prepare('SELECT id, name, username, email, role, is_active, created_at FROM users ORDER BY id ASC')
      .all();
    res.json({ users });
  });

  app.post('/api/users', requireAuth('admin'), (req: AuthedRequest, res) => {
    const body = req.body ?? {};
    const name = String(body.name ?? '').trim();
    const username = String(body.username ?? '').trim().toLowerCase();
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const role = String(body.role ?? '') as UserRole;

    if (!name || username.length < 3 || !email.includes('@') || password.length < 6 || !VALID_ROLES.includes(role)) {
      res.status(400).json({ error: 'Lengkapi seluruh data akun petugas dengan password minimal 6 karakter.' });
      return;
    }

    try {
      const info = db
        .prepare(
          `INSERT INTO users (name, username, email, password_hash, role, is_active)
           VALUES (?, ?, ?, ?, ?, 1)`
        )
        .run(name, username, email, hashPassword(password), role);

      logActivity({
        userId: req.authUser!.id,
        actorName: req.authUser!.name,
        actorRole: req.authUser!.role,
        action: 'TAMBAH_PENGGUNA',
        targetType: 'user',
        targetId: Number(info.lastInsertRowid),
        details: `Menambahkan akun ${name} (@${username}) dengan peran ${role}.`,
      });

      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(400).json({ error: 'Username atau email sudah terdaftar.' });
    }
  });

  app.patch('/api/users/:id', requireAuth('admin'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    if (id === req.authUser!.id && req.body?.is_active === 0) {
      res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
      return;
    }
    const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : null;
    const role = req.body?.role && VALID_ROLES.includes(req.body.role) ? req.body.role : null;
    db.prepare('UPDATE users SET is_active = COALESCE(?, is_active), role = COALESCE(?, role) WHERE id = ?').run(
      isActive,
      role,
      id
    );
    logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.name,
      actorRole: req.authUser!.role,
      action: 'PERBARUI_PENGGUNA',
      targetType: 'user',
      targetId: id,
      details: `Memperbarui akun pengguna ID #${id}.`,
    });
    res.json({ ok: true });
  });

  // --- SYSTEM SETTINGS & ACTIVITY LOGS ---
  app.get('/api/settings', requireAuth('admin', 'petugas_administrasi', 'petugas_keamanan'), (_req, res) => {
    const rows = db.prepare('SELECT key, value FROM system_settings').all() as Array<{ key: string; value: string }>;
    const settings: Record<string, string> = {};
    for (const r of rows) settings[r.key] = r.value;
    res.json({ settings });
  });

  app.put('/api/settings', requireAuth('admin'), (req: AuthedRequest, res) => {
    const allowedKeys = [
      'clinic_name',
      'clinic_address',
      'visiting_hours_start',
      'visiting_hours_end',
      'default_max_companions',
      'biometric_retention_days',
      'require_officer_confirmation',
    ];
    const upsert = db.prepare(
      `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, datetime('now', 'localtime'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now', 'localtime')`
    );
    for (const key of allowedKeys) {
      if (req.body?.[key] !== undefined) {
        upsert.run(key, String(req.body[key]).trim());
      }
    }
    logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.name,
      actorRole: req.authUser!.role,
      action: 'PERBARUI_PENGATURAN',
      targetType: 'system_settings',
      details: 'Memperbarui konfigurasi jam besuk, retensi biometrik, dan pengaturan klinik.',
    });
    res.json({ ok: true });
  });

  app.get('/api/activity-logs', requireAuth('admin', 'petugas_administrasi'), (_req, res) => {
    const logs = db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 120').all();
    res.json({ logs });
  });

  // --- VITE / STATIC SERVING ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server Klinik Muhammadiyah Ende berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
