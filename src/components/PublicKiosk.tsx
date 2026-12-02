import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Printer,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { CATEGORY_LABELS, VisitorCategory } from '../types/clinic.ts';
import { CameraCapture } from './CameraCapture.tsx';

interface PublicRoom {
  id: number;
  room_number: string;
  ward_name: string;
  patient_name: string;
  max_companions: number;
  active_companions: number;
}

interface ClinicInfo {
  clinic_name: string;
  clinic_address: string;
  visiting_hours_start: string;
  visiting_hours_end: string;
  default_max_companions: number;
  biometric_retention_days: number;
  rooms: PublicRoom[];
}

interface RegistrationSuccess {
  visit_id: number;
  visit_code: string;
  qr_data_url: string;
  status: string;
  check_in_time: string;
  companion_warning: string | null;
  visitor_name: string;
  category: VisitorCategory;
}

const CATEGORIES: Array<{ id: VisitorCategory; title: string; hint: string }> = [
  { id: 'penunggu_pasien', title: 'Penunggu Pasien', hint: 'Keluarga yang mendampingi di ruang rawat' },
  { id: 'pengunjung_pasien', title: 'Pengunjung Pasien', hint: 'Keluarga atau kerabat yang membesuk' },
  { id: 'tamu_umum', title: 'Tamu Umum', hint: 'Kurir, pengantar dokumen, atau keperluan umum' },
  { id: 'tamu_instansi', title: 'Tamu Instansi', hint: 'Dinas, mitra kesehatan, atau organisasi' },
  { id: 'lainnya', title: 'Lainnya', hint: 'Keperluan kunjungan khusus di luar daftar' },
];

export const PublicKiosk: React.FC<{ onGoStaffPortal: () => void }> = ({ onGoStaffPortal }) => {
  const [clinicInfo, setClinicInfo] = useState<ClinicInfo | null>(null);
  const [category, setCategory] = useState<VisitorCategory>('pengunjung_pasien');
  const [fullName, setFullName] = useState('');
  const [identityNumber, setIdentityNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gender, setGender] = useState('');
  const [patientId, setPatientId] = useState<string>('');
  const [relationship, setRelationship] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [photoData, setPhotoData] = useState<{ photoBase64: string; descriptor: number[] } | null>(null);
  const [consentPrivacy, setConsentPrivacy] = useState(false);
  const [consentBiometric, setConsentBiometric] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<RegistrationSuccess | null>(null);

  useEffect(() => {
    fetch('/api/public/clinic-info')
      .then((r) => r.json())
      .then((data) => setClinicInfo(data))
      .catch(() => {});
  }, []);

  const needsPatient = category === 'penunggu_pasien' || category === 'pengunjung_pasien';
  const needsInstitution = category === 'tamu_instansi';

  const resetForm = () => {
    setFullName('');
    setIdentityNumber('');
    setPhone('');
    setAddress('');
    setGender('');
    setPatientId('');
    setRelationship('');
    setInstitutionName('');
    setPurpose('');
    setPhotoData(null);
    setConsentPrivacy(false);
    setConsentBiometric(false);
    setErrorMsg(null);
    setReceipt(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName,
          identity_number: identityNumber,
          phone,
          address,
          gender,
          category,
          patient_id: needsPatient && patientId ? Number(patientId) : null,
          relationship_to_patient: needsPatient ? relationship : null,
          institution_name: needsInstitution ? institutionName : null,
          purpose,
          consent_privacy: consentPrivacy,
          consent_biometric: consentBiometric && Boolean(photoData),
          photo_base64: photoData?.photoBase64 ?? null,
          face_descriptor: consentBiometric && photoData ? photoData.descriptor : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Pendaftaran gagal. Periksa kembali isian Anda.');
        return;
      }
      setReceipt({
        ...data,
        visitor_name: fullName,
        category,
      });
    } catch {
      setErrorMsg('Koneksi ke server klinik terganggu. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    return (
      <div className="max-w-2xl mx-auto py-8 px-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900">Pendaftaran Kunjungan Berhasil</h2>
          <p className="text-sm text-slate-600 mt-1.5">
            Tunjukkan kode QR berikut kepada Petugas Keamanan untuk verifikasi masuk dan saat check-out keluar klinik.
          </p>

          <div className="my-6 inline-block p-4 bg-white border border-slate-200 rounded-xl">
            <img
              src={receipt.qr_data_url}
              alt={`QR Kode ${receipt.visit_code}`}
              className="w-44 h-44 mx-auto"
            />
            <div className="mt-2 font-mono text-lg font-semibold tracking-wider text-emerald-800">
              {receipt.visit_code}
            </div>
          </div>

          <div className="text-left border-t border-slate-200 pt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Nama Pengunjung</span>
              <span className="font-semibold text-slate-900">{receipt.visitor_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Kategori</span>
              <span className="font-medium text-slate-900">{CATEGORY_LABELS[receipt.category]}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Waktu Daftar</span>
              <span className="font-mono text-slate-800">{receipt.check_in_time}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Status Saat Ini</span>
              <span className="font-medium text-amber-700">Menunggu Verifikasi Petugas</span>
            </div>
          </div>

          {receipt.companion_warning && (
            <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 text-left">
              {receipt.companion_warning}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
            >
              <Printer className="w-4 h-4" />
              Cetak Kartu Kunjungan
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
            >
              Daftar Pengunjung Berikutnya
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-6 px-4 sm:px-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <img
              src="/src/assets/images/clinic_emblem_logo_1796168803528.jpg"
              alt="Logo Klinik Muhammadiyah Ende"
              className="w-14 h-14 rounded-xl border border-slate-200 object-cover shrink-0"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">
                Buku Tamu Digital Pengunjung
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                {clinicInfo?.clinic_name ?? 'Klinik Utama Rawat Inap Muhammadiyah Ende'} ·{' '}
                {clinicInfo?.clinic_address ?? 'Kab. Ende, Nusa Tenggara Timur'}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-700" />
                  Jam Besuk: {clinicInfo?.visiting_hours_start ?? '09:00'} –{' '}
                  {clinicInfo?.visiting_hours_end ?? '20:00'} WITA
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  Data dilindungi kebijakan privasi klinik
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoStaffPortal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
          >
            <UserCheck className="w-4 h-4" />
            Portal Petugas & Admin
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">1. Pilih Kategori Pengunjung</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kolom formulir akan menyesuaikan kebutuhan kategori yang Anda pilih.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
              {CATEGORIES.map((item) => {
                const active = category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.id)}
                    className={`text-left p-3 rounded-xl border transition-colors ${
                      active
                        ? 'border-emerald-700 bg-emerald-50/70 text-slate-900'
                        : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    <div className="text-sm font-semibold">{item.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{item.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">2. Identitas Pengunjung</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Siti Rahmawati"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nomor HP / WhatsApp <span className="text-red-600">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nomor Identitas / NIK (Opsional)
                </label>
                <input
                  type="text"
                  value={identityNumber}
                  onChange={(e) => setIdentityNumber(e.target.value)}
                  placeholder="NIK KTP / SIM jika tersedia"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jenis Kelamin (Opsional)
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">-- Pilih --</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alamat Tempat Tinggal <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Contoh: Jl. Kelimutu, Kel. Mautapaga, Ende"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {needsPatient && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-emerald-50/50 border border-emerald-200">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Pasien & Nomor Kamar <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">-- Pilih Kamar / Pasien --</option>
                    {clinicInfo?.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        Kamar {r.room_number} — {r.patient_name} (Penunggu: {r.active_companions}/
                        {r.max_companions})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hubungan dengan Pasien <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    placeholder="Contoh: Istri / Anak / Saudara"
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}

            {needsInstitution && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Asal Instansi / Organisasi <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  placeholder="Contoh: Dinas Kesehatan Kab. Ende / PDM Ende"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Keperluan Kunjungan <span className="text-red-600">*</span>
              </label>
              <textarea
                required
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Jelaskan singkat keperluan Anda di klinik"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <CameraCapture
            onCapture={setPhotoData}
            title="3. Foto Wajah Pengunjung"
            subtitle="Opsional untuk registrasi mandiri, membantu petugas memverifikasi identitas Anda."
          />

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
            <h3 className="text-sm font-semibold text-slate-900">4. Persetujuan Privasi & Biometrik</h3>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={consentPrivacy}
                onChange={(e) => setConsentPrivacy(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>
                Saya menyetujui pencatatan data kunjungan ini oleh{' '}
                <strong>Klinik Utama Rawat Inap Muhammadiyah Ende</strong> sesuai ketentuan perlindungan
                data pribadi yang berlaku di Indonesia. <span className="text-red-600">*</span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={consentBiometric}
                onChange={(e) => setConsentBiometric(e.target.checked)}
                disabled={!photoData}
                className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 disabled:opacity-40"
              />
              <span>
                <span className="font-medium text-slate-900">Opsional (Face Recognition):</span> Saya
                mengizinkan sistem menyimpan representasi biometrik wajah terenkripsi selama{' '}
                {clinicInfo?.biometric_retention_days ?? 90} hari untuk mempercepat verifikasi kunjungan
                berikutnya. Anda tetap dapat mendaftar tanpa mengaktifkan fitur ini.
              </span>
            </label>

            {errorMsg && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors disabled:opacity-60"
            >
              {submitting ? 'Menyimpan Pendaftaran...' : 'Kirim Pendaftaran & Dapatkan Kode QR'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
