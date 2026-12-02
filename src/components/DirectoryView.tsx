import React, { useMemo, useState } from 'react';
import { BedDouble, Plus, Search, Trash2 } from 'lucide-react';
import {
  AuthUser,
  CATEGORY_LABELS,
  Patient,
  STATUS_LABELS,
  VisitRecord,
  Visitor,
} from '../types/clinic.ts';
import { ProtectedPhoto } from './ProtectedPhoto.tsx';

interface DirectoryViewProps {
  mode: 'pengunjung' | 'penunggu' | 'pembesuk' | 'tamu_umum' | 'pasien';
  token: string;
  currentUser: AuthUser;
  visitors: Visitor[];
  visits: VisitRecord[];
  patients: Patient[];
  onRefresh: () => void;
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  mode,
  token,
  currentUser,
  visitors,
  visits,
  patients,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [rmNo, setRmNo] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [wardName, setWardName] = useState('Ruang Rawat Inap Melati');
  const [maxComp, setMaxComp] = useState('2');
  const [message, setMessage] = useState<string | null>(null);

  const canManagePatients = currentUser.role === 'admin' || currentUser.role === 'petugas_administrasi';

  const filteredVisitors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visitors.filter((v) => {
      if (!q) return true;
      return `${v.full_name} ${v.phone} ${v.address} ${v.identity_number ?? ''}`.toLowerCase().includes(q);
    });
  }, [visitors, search]);

  const filteredCategoryVisits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits.filter((v) => {
      if (mode === 'penunggu' && v.category !== 'penunggu_pasien') return false;
      if (mode === 'pembesuk' && v.category !== 'pengunjung_pasien') return false;
      if (
        mode === 'tamu_umum' &&
        v.category !== 'tamu_umum' &&
        v.category !== 'tamu_instansi' &&
        v.category !== 'lainnya'
      ) {
        return false;
      }
      if (!q) return true;
      return `${v.visitor_name} ${v.patient_name ?? ''} ${v.room_number ?? ''} ${v.institution_name ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [visits, mode, search]);

  const handleDeleteBiometric = async (visitor: Visitor) => {
    const res = await fetch(`/api/visitors/${visitor.id}/biometric`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setMessage(`Data foto & biometrik milik ${visitor.full_name} telah dihapus permanen.`);
      onRefresh();
    }
  };

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/patients', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        patient_name: patientName,
        medical_record_no: rmNo,
        room_number: roomNumber,
        ward_name: wardName,
        max_companions: Number(maxComp),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || 'Gagal menambah pasien.');
      return;
    }
    setMessage(`Pasien ${patientName} (Kamar ${roomNumber}) berhasil ditambahkan.`);
    setPatientName('');
    setRmNo('');
    setRoomNumber('');
    setShowAddPatient(false);
    onRefresh();
  };

  const handleTogglePatientStatus = async (p: Patient) => {
    const nextStatus = p.status === 'dirawat' ? 'pulang' : 'dirawat';
    await fetch(`/api/patients/${p.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });
    onRefresh();
  };

  const titles: Record<DirectoryViewProps['mode'], { title: string; subtitle: string }> = {
    pengunjung: {
      title: 'Data Seluruh Pengunjung',
      subtitle: 'Direktori profil pengunjung terdaftar beserta status persetujuan privasi & biometrik.',
    },
    penunggu: {
      title: 'Data Penunggu Pasien Rawat Inap',
      subtitle: 'Pemantauan keluarga yang mendampingi pasien di ruang rawat inap.',
    },
    pembesuk: {
      title: 'Data Pengunjung / Keluarga Pasien',
      subtitle: 'Daftar tamu yang membesuk pasien rawat inap Klinik Muhammadiyah Ende.',
    },
    tamu_umum: {
      title: 'Data Tamu Umum & Tamu Instansi',
      subtitle: 'Catatan kunjungan tamu dinas, mitra kerja, kurir, dan keperluan umum.',
    },
    pasien: {
      title: 'Data Pasien Rawat Inap & Kamar',
      subtitle: 'Kelola kamar rawat inap yang menjadi tujuan kunjungan dan kuota penunggu.',
    },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{titles[mode].title}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{titles[mode].subtitle}</p>
        </div>

        {mode === 'pasien' && canManagePatients && (
          <button
            type="button"
            onClick={() => setShowAddPatient((s) => !s)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {showAddPatient ? 'Tutup Form' : 'Tambah Pasien Rawat Inap'}
          </button>
        )}
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {message}
        </div>
      )}

      {mode === 'pasien' && showAddPatient && (
        <form
          onSubmit={handleCreatePatient}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Pasien *</label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">No. Rekam Medis *</label>
            <input
              type="text"
              required
              value={rmNo}
              onChange={(e) => setRmNo(e.target.value)}
              placeholder="RM-2026-..."
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Kamar *</label>
            <input
              type="text"
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="Melati 05"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bangsal / Ruang *</label>
            <input
              type="text"
              required
              value={wardName}
              onChange={(e) => setWardName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex gap-2">
            <div className="w-20">
              <label className="block text-xs font-medium text-slate-700 mb-1">Maks.</label>
              <input
                type="number"
                min={1}
                max={5}
                value={maxComp}
                onChange={(e) => setMaxComp(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="flex-1 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Simpan
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {mode !== 'pasien' && (
          <div className="p-4 border-b border-slate-200">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, nomor HP, kamar, atau instansi..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        )}

        {mode === 'pengunjung' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Nama & Foto</th>
                  <th className="py-2.5 px-3 font-medium">No. HP / NIK</th>
                  <th className="py-2.5 px-3 font-medium">Alamat</th>
                  <th className="py-2.5 px-3 font-medium">Kategori Terakhir</th>
                  <th className="py-2.5 px-3 font-medium">Kunjungan</th>
                  <th className="py-2.5 px-3 font-medium">Biometrik</th>
                  <th className="py-2.5 px-4 font-medium text-right">Privasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVisitors.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <ProtectedPhoto
                          filename={v.photo_filename}
                          alt={v.full_name}
                          token={token}
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200"
                        />
                        <div>
                          <div className="font-semibold text-slate-900">{v.full_name}</div>
                          <div className="text-slate-500">{v.gender || '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700">
                      <div>{v.phone}</div>
                      <div className="text-slate-400">{v.identity_number || 'Tanpa NIK'}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 max-w-xs">{v.address}</td>
                    <td className="py-3 px-3 text-slate-700">{CATEGORY_LABELS[v.default_category]}</td>
                    <td className="py-3 px-3 font-mono text-slate-700 tabular-nums">
                      {v.total_visits ?? 0}x
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {v.has_biometric ? (
                        <span className="text-emerald-700 font-medium">
                          Aktif s.d. <span className="font-mono">{v.retention_until}</span>
                        </span>
                      ) : (
                        'Tidak terdaftar'
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canManagePatients && (v.has_biometric || v.photo_filename) ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteBiometric(v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 border border-red-200 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Foto/Biometrik
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : mode === 'pasien' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Kamar & Bangsal</th>
                  <th className="py-2.5 px-3 font-medium">Nama Pasien</th>
                  <th className="py-2.5 px-3 font-medium">No. RM</th>
                  <th className="py-2.5 px-3 font-medium">Tanggal Masuk</th>
                  <th className="py-2.5 px-3 font-medium">Penunggu / Pembesuk Aktif</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <BedDouble className="w-4 h-4 text-emerald-700" />
                        <div>
                          <div className="font-semibold text-slate-900">{p.room_number}</div>
                          <div className="text-slate-500">{p.ward_name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{p.patient_name}</td>
                    <td className="py-3 px-3 font-mono text-slate-700">{p.medical_record_no}</td>
                    <td className="py-3 px-3 font-mono text-slate-600">{p.admission_date}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                      {p.active_companions ?? 0}/{p.max_companions} penunggu · {p.active_visitors ?? 0}{' '}
                      pembesuk
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          p.status === 'dirawat'
                            ? 'text-emerald-700 font-semibold'
                            : 'text-slate-500'
                        }
                      >
                        {p.status === 'dirawat' ? 'Sedang Dirawat' : 'Sudah Pulang'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canManagePatients && (
                        <button
                          type="button"
                          onClick={() => handleTogglePatientStatus(p)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md"
                        >
                          {p.status === 'dirawat' ? 'Tandai Pulang' : 'Aktifkan Dirawat'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Kode</th>
                  <th className="py-2.5 px-3 font-medium">Pengunjung</th>
                  <th className="py-2.5 px-3 font-medium">
                    {mode === 'tamu_umum' ? 'Instansi / Keperluan' : 'Pasien & Kamar'}
                  </th>
                  <th className="py-2.5 px-3 font-medium">Hubungan / Detail</th>
                  <th className="py-2.5 px-3 font-medium">Waktu Masuk</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCategoryVisits.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Belum ada data untuk kategori ini.
                    </td>
                  </tr>
                ) : (
                  filteredCategoryVisits.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-700">{v.visit_code}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{v.visitor_name}</div>
                        <div className="font-mono text-slate-500">{v.visitor_phone}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {mode === 'tamu_umum'
                          ? v.institution_name || CATEGORY_LABELS[v.category]
                          : `${v.patient_name ?? '-'} (${v.room_number ?? '-'})`}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {mode === 'tamu_umum' ? v.purpose : v.relationship_to_patient || v.purpose}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">{v.check_in_time}</td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        {STATUS_LABELS[v.status]}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
