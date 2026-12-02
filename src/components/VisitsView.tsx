import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LogIn,
  LogOut,
  Plus,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  Patient,
  STATUS_LABELS,
  VisitRecord,
  VisitStatus,
  VisitorCategory,
} from '../types/clinic.ts';
import { CameraCapture } from './CameraCapture.tsx';
import { ProtectedPhoto } from './ProtectedPhoto.tsx';

interface VisitsViewProps {
  mode: 'checkin' | 'checkout' | 'riwayat';
  token: string;
  visits: VisitRecord[];
  patients: Patient[];
  onRefresh: () => void;
}

function statusClass(status: VisitStatus): string {
  switch (status) {
    case 'sedang_di_klinik':
      return 'text-emerald-700 font-semibold';
    case 'menunggu_verifikasi':
      return 'text-amber-700 font-semibold';
    case 'sudah_keluar':
      return 'text-slate-600';
    case 'dibatalkan':
      return 'text-red-700';
  }
}

export const VisitsView: React.FC<VisitsViewProps> = ({
  mode,
  token,
  visits,
  patients,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(
    mode === 'checkout' ? 'sedang_di_klinik' : 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showNewCheckin, setShowNewCheckin] = useState(false);

  // New Direct Check-in Form
  const [fullName, setFullName] = useState('');
  const [identityNumber, setIdentityNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gender, setGender] = useState('');
  const [category, setCategory] = useState<VisitorCategory>('penunggu_pasien');
  const [patientId, setPatientId] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [purpose, setPurpose] = useState('');
  const [photoData, setPhotoData] = useState<{ photoBase64: string; descriptor: number[] } | null>(null);
  const [consentBiometric, setConsentBiometric] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Quick Checkout by Code
  const [quickCode, setQuickCode] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // QR Modal
  const [qrModal, setQrModal] = useState<{ code: string; dataUrl: string; name: string } | null>(null);

  const activePatients = patients.filter((p) => p.status === 'dirawat');

  const filteredVisits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits.filter((v) => {
      if (mode === 'checkin' && statusFilter === 'all') {
        // Show waiting + active first, or all if user picks
      }
      if (mode === 'checkout' && v.status !== 'sedang_di_klinik') return false;
      if (mode !== 'checkout' && statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && v.category !== categoryFilter) return false;
      if (q) {
        const hay = `${v.visit_code} ${v.visitor_name} ${v.visitor_phone} ${v.patient_name ?? ''} ${v.room_number ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visits, mode, search, statusFilter, categoryFilter]);

  const handleVerify = async (id: number) => {
    setBanner(null);
    const res = await fetch(`/api/visits/${id}/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ method: 'manual' }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', text: data.error || 'Gagal verifikasi.' });
      return;
    }
    setBanner({ type: 'success', text: 'Pengunjung berhasil diverifikasi masuk klinik.' });
    onRefresh();
  };

  const handleCheckout = async (id: number) => {
    setBanner(null);
    const res = await fetch(`/api/visits/${id}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', text: data.error || 'Gagal mencatat check-out.' });
      return;
    }
    setBanner({ type: 'success', text: `Check-out berhasil dicatat pada ${data.check_out_time}.` });
    onRefresh();
  };

  const handleCancel = async (id: number) => {
    setBanner(null);
    const res = await fetch(`/api/visits/${id}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reason: 'Dibatalkan oleh petugas jaga' }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', text: data.error || 'Gagal membatalkan kunjungan.' });
      return;
    }
    setBanner({ type: 'success', text: 'Status kunjungan diubah menjadi Dibatalkan.' });
    onRefresh();
  };

  const handleQuickCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCode.trim()) return;
    setBanner(null);
    const res = await fetch('/api/visits/checkout-by-code', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ visit_code: quickCode.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', text: data.error || 'Kode tidak ditemukan.' });
      return;
    }
    setBanner({ type: 'success', text: data.message });
    setQuickCode('');
    onRefresh();
  };

  const handleDirectCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setSubmitting(true);
    try {
      const needsPat = category === 'penunggu_pasien' || category === 'pengunjung_pasien';
      const res = await fetch('/api/visits/checkin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          full_name: fullName,
          identity_number: identityNumber,
          phone,
          address,
          gender,
          category,
          patient_id: needsPat && patientId ? Number(patientId) : null,
          institution_name: category === 'tamu_instansi' ? institutionName : null,
          relationship_to_patient: needsPat ? relationship : null,
          purpose,
          photo_base64: photoData?.photoBase64 ?? null,
          face_descriptor: consentBiometric && photoData ? photoData.descriptor : [],
          consent_biometric: consentBiometric && Boolean(photoData),
          verified_by_method: 'manual',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: 'error', text: data.error || 'Gagal melakukan check-in.' });
        return;
      }
      setBanner({
        type: 'success',
        text: `Check-in berhasil dicatat untuk ${fullName} dengan kode ${data.visit_code}.`,
      });
      setShowNewCheckin(false);
      setFullName('');
      setIdentityNumber('');
      setPhone('');
      setAddress('');
      setPatientId('');
      setInstitutionName('');
      setRelationship('');
      setPurpose('');
      setPhotoData(null);
      setConsentBiometric(false);
      onRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  const openQr = async (visit: VisitRecord) => {
    const res = await fetch(`/api/visits/${visit.id}/qr`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = await res.json();
    setQrModal({ code: data.visit_code, dataUrl: data.qr_data_url, name: visit.visitor_name });
  };

  const titleMap = {
    checkin: 'Check-in & Verifikasi Pengunjung',
    checkout: 'Check-out Pengunjung Aktif',
    riwayat: 'Riwayat Kunjungan Lengkap',
  };

  const descMap = {
    checkin: 'Verifikasi pengunjung yang mendaftar mandiri atau catat kedatangan baru langsung oleh petugas.',
    checkout: 'Daftar pengunjung yang masih berada di dalam area klinik untuk proses check-out.',
    riwayat: 'Arsip seluruh kunjungan masuk dan keluar beserta petugas yang memproses.',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{titleMap[mode]}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{descMap[mode]}</p>
        </div>

        {mode === 'checkin' && (
          <button
            type="button"
            onClick={() => setShowNewCheckin((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            {showNewCheckin ? 'Tutup Form Check-in' : 'Input Check-in Baru'}
          </button>
        )}
      </div>

      {banner && (
        <div
          className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Direct Check-in Form */}
      {mode === 'checkin' && showNewCheckin && (
        <form
          onSubmit={handleDirectCheckin}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-5"
        >
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Formulir Check-in oleh Petugas</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VisitorCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nomor HP *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">NIK / Identitas</label>
                <input
                  type="text"
                  value={identityNumber}
                  onChange={(e) => setIdentityNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Alamat *</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Kelamin</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">-- Pilih --</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
            </div>

            {(category === 'penunggu_pasien' || category === 'pengunjung_pasien') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pasien / Kamar *</label>
                  <select
                    required
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- Pilih Kamar --</option>
                    {activePatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.room_number} — {p.patient_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Hubungan *</label>
                  <input
                    type="text"
                    required
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    placeholder="Contoh: Suami / Anak"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              </div>
            )}

            {category === 'tamu_instansi' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Asal Instansi *</label>
                <input
                  type="text"
                  required
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Keperluan *</label>
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={consentBiometric}
                onChange={(e) => setConsentBiometric(e.target.checked)}
                disabled={!photoData}
              />
              <span>Daftarkan wajah untuk Face Recognition (dengan persetujuan pengunjung)</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Simpan & Check-in Sekarang'}
            </button>
          </div>

          <div className="lg:col-span-5">
            <CameraCapture onCapture={setPhotoData} compact title="Foto Wajah (Opsional)" />
          </div>
        </form>
      )}

      {/* Quick QR Checkout Bar */}
      {mode === 'checkout' && (
        <form
          onSubmit={handleQuickCode}
          className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <div className="text-xs text-slate-600 flex-1">
            <span className="font-semibold text-slate-900">Check-out Cepat via Kode QR:</span> Masukkan atau scan
            kode kunjungan pengunjung yang akan meninggalkan klinik.
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={quickCode}
              onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
              placeholder="Kode KME-..."
              className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg w-44"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              Check-out Kode
            </button>
          </div>
        </form>
      )}

      {/* Filters & Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, no HP, kode, atau kamar..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode !== 'checkout' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="all">Semua Status</option>
                {Object.entries(STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">Semua Kategori</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-2.5 px-4 font-medium">Pengunjung</th>
                <th className="py-2.5 px-3 font-medium">Kode</th>
                <th className="py-2.5 px-3 font-medium">Kategori & Tujuan</th>
                <th className="py-2.5 px-3 font-medium">Jam Masuk</th>
                <th className="py-2.5 px-3 font-medium">Jam Keluar</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVisits.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Tidak ada data kunjungan yang sesuai filter saat ini.
                  </td>
                </tr>
              ) : (
                filteredVisits.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <ProtectedPhoto
                          filename={v.visitor_photo}
                          alt={v.visitor_name}
                          token={token}
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200"
                        />
                        <div>
                          <div className="font-semibold text-slate-900">{v.visitor_name}</div>
                          <div className="font-mono text-slate-500">{v.visitor_phone}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {v.visit_code}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      <div className="font-medium text-slate-800">{CATEGORY_LABELS[v.category]}</div>
                      <div>
                        {v.patient_name
                          ? `${v.patient_name} (${v.room_number})`
                          : v.institution_name || v.purpose}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {v.check_in_time}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {v.check_out_time ?? '—'}
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap ${statusClass(v.status)}`}>
                      {STATUS_LABELS[v.status]}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openQr(v)}
                          title="Lihat QR Kunjungan"
                          className="p-1.5 text-slate-600 hover:text-emerald-700 border border-slate-200 rounded-md"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>

                        {v.status === 'menunggu_verifikasi' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleVerify(v.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md"
                            >
                              <LogIn className="w-3.5 h-3.5" />
                              Verifikasi
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancel(v.id)}
                              className="px-2 py-1.5 text-xs text-red-700 hover:bg-red-50 border border-red-200 rounded-md"
                            >
                              Batal
                            </button>
                          </>
                        )}

                        {v.status === 'sedang_di_klinik' && (
                          <button
                            type="button"
                            onClick={() => handleCheckout(v.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            Check-out
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* QR Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-xs w-full text-center relative">
            <button
              type="button"
              onClick={() => setQrModal(null)}
              className="absolute right-3 top-3 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-bold text-slate-900">{qrModal.name}</h3>
            <p className="text-xs text-slate-500 mt-0.5">Tiket QR Kunjungan Klinik</p>
            <img src={qrModal.dataUrl} alt={qrModal.code} className="w-44 h-44 mx-auto my-4" />
            <div className="font-mono text-base font-bold text-emerald-800">{qrModal.code}</div>
          </div>
        </div>
      )}
    </div>
  );
};
