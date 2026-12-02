export type UserRole = 'admin' | 'petugas_administrasi' | 'petugas_keamanan';

export type VisitorCategory =
  | 'penunggu_pasien'
  | 'pengunjung_pasien'
  | 'tamu_umum'
  | 'tamu_instansi'
  | 'lainnya';

export type VisitStatus =
  | 'menunggu_verifikasi'
  | 'sedang_di_klinik'
  | 'sudah_keluar'
  | 'dibatalkan';

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

export interface Patient {
  id: number;
  patient_name: string;
  medical_record_no: string;
  room_number: string;
  ward_name: string;
  admission_date: string;
  max_companions: number;
  status: 'dirawat' | 'pulang';
  active_companions?: number;
  active_visitors?: number;
  created_at: string;
}

export interface Visitor {
  id: number;
  full_name: string;
  identity_number: string | null;
  phone: string;
  address: string;
  gender: 'Laki-laki' | 'Perempuan' | '' | null;
  default_category: VisitorCategory;
  photo_filename: string | null;
  consent_privacy: number;
  consent_biometric: number;
  has_biometric?: number;
  retention_until?: string | null;
  total_visits?: number;
  last_visit_date?: string | null;
  created_at: string;
}

export interface VisitRecord {
  id: number;
  visit_code: string;
  visitor_id: number;
  visitor_name: string;
  visitor_phone: string;
  visitor_identity: string | null;
  visitor_address: string;
  visitor_gender: string | null;
  visitor_photo: string | null;
  consent_biometric: number;
  patient_id: number | null;
  patient_name: string | null;
  room_number: string | null;
  ward_name: string | null;
  category: VisitorCategory;
  institution_name: string | null;
  relationship_to_patient: string | null;
  purpose: string;
  visit_date: string;
  check_in_time: string;
  check_out_time: string | null;
  status: VisitStatus;
  verified_by_method: 'manual' | 'face_recognition' | 'qr_code';
  checkin_officer_name: string | null;
  checkout_officer_name: string | null;
  notes: string | null;
  created_at: string;
}

export interface FaceMatchCandidate {
  visitor_id: number;
  full_name: string;
  phone: string;
  default_category: VisitorCategory;
  photo_filename: string | null;
  confidence: number;
  active_visit_id: number | null;
  active_visit_status: VisitStatus | null;
  active_visit_code: string | null;
}

export interface FaceRecognitionLog {
  id: number;
  visitor_id: number | null;
  visitor_name: string | null;
  visit_id: number | null;
  visit_code: string | null;
  confidence_score: number;
  officer_confirmed: number;
  officer_name: string | null;
  method: string;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  user_id: number | null;
  actor_name: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: string;
  created_at: string;
}

export interface SystemSettings {
  clinic_name: string;
  clinic_address: string;
  visiting_hours_start: string;
  visiting_hours_end: string;
  default_max_companions: string;
  biometric_retention_days: string;
  require_officer_confirmation: string;
}

export interface DashboardData {
  kpis: {
    total_today: number;
    penunggu_aktif: number;
    pengunjung_pasien_today: number;
    tamu_umum_instansi_today: number;
    sedang_di_klinik: number;
    sudah_keluar_today: number;
    menunggu_verifikasi: number;
  };
  daily_series: Array<{ date: string; label: string; total: number; penunggu: number }>;
  category_breakdown: Array<{ category: VisitorCategory; count: number }>;
  recent_visits: VisitRecord[];
  active_rooms: Patient[];
}

export const CATEGORY_LABELS: Record<VisitorCategory, string> = {
  penunggu_pasien: 'Penunggu Pasien Rawat Inap',
  pengunjung_pasien: 'Pengunjung / Keluarga Pasien',
  tamu_umum: 'Tamu Umum',
  tamu_instansi: 'Tamu Instansi / Organisasi',
  lainnya: 'Pengunjung Lainnya',
};

export const STATUS_LABELS: Record<VisitStatus, string> = {
  menunggu_verifikasi: 'Menunggu Verifikasi',
  sedang_di_klinik: 'Sedang Berada di Klinik',
  sudah_keluar: 'Sudah Keluar',
  dibatalkan: 'Dibatalkan',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  petugas_administrasi: 'Petugas Administrasi',
  petugas_keamanan: 'Petugas Keamanan',
};
