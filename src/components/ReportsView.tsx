import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import {
  AuthUser,
  CATEGORY_LABELS,
  Patient,
  STATUS_LABELS,
  VisitRecord,
} from '../types/clinic.ts';

interface ReportsViewProps {
  token: string;
  currentUser: AuthUser;
  patients: Patient[];
}

function isoOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ token, currentUser, patients }) => {
  const [period, setPeriod] = useState<'harian' | 'mingguan' | 'bulanan' | 'custom'>('mingguan');
  const [startDate, setStartDate] = useState(isoOffset(-6));
  const [endDate, setEndDate] = useState(isoOffset(0));
  const [category, setCategory] = useState('all');
  const [patientId, setPatientId] = useState('');
  const [rows, setRows] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const handlePeriodChange = (next: 'harian' | 'mingguan' | 'bulanan' | 'custom') => {
    setPeriod(next);
    if (next === 'harian') {
      setStartDate(isoOffset(0));
      setEndDate(isoOffset(0));
    } else if (next === 'mingguan') {
      setStartDate(isoOffset(-6));
      setEndDate(isoOffset(0));
    } else if (next === 'bulanan') {
      setStartDate(isoOffset(-29));
      setEndDate(isoOffset(0));
    }
  };

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
    if (category !== 'all') params.set('category', category);
    if (patientId) params.set('patient_id', patientId);

    fetch(`/api/reports?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => setRows(data.visits ?? []))
      .finally(() => setLoading(false));
  }, [token, startDate, endDate, category, patientId]);

  const handleExportCsv = async () => {
    const params = new URLSearchParams();
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
    if (category !== 'all') params.set('category', category);
    if (patientId) params.set('patient_id', patientId);

    const res = await fetch(`/api/reports/export-csv?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan_kunjungan_${startDate}_sd_${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canExportCsv = currentUser.role === 'admin' || currentUser.role === 'petugas_administrasi';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Laporan & Rekapitulasi Kunjungan</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Filter laporan harian, mingguan, bulanan, kategori, atau pasien untuk dicetak / diekspor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExportCsv && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export Excel (CSV)
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak / Simpan PDF
          </button>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {(['harian', 'mingguan', 'bulanan', 'custom'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => handlePeriodChange(p)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                period === p
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {p === 'harian'
                ? 'Harian (Hari Ini)'
                : p === 'mingguan'
                ? 'Mingguan (7 Hari)'
                : p === 'bulanan'
                ? 'Bulanan (30 Hari)'
                : 'Rentang Tanggal Tertentu'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPeriod('custom');
                setStartDate(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Sampai Tanggal</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPeriod('custom');
                setEndDate(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kategori Pengunjung</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">Semua Kategori</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Pasien yang Dikunjungi</label>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">Semua Pasien</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.room_number} — {p.patient_name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Printable Institutional Report */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="border-b-2 border-emerald-800 pb-4 mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              KLINIK UTAMA RAWAT INAP MUHAMMADIYAH ENDE
            </h2>
            <p className="text-xs text-slate-600">
              Laporan Rekapitulasi Buku Tamu Digital · Periode {startDate} s/d {endDate}
            </p>
          </div>
          <div className="text-right text-xs text-slate-600 font-mono tabular-nums">
            <div>Total: {rows.length} Kunjungan</div>
            <div>Dicetak oleh: {currentUser.name}</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-slate-600">
                <th className="py-2 px-2.5 font-semibold">Kode</th>
                <th className="py-2 px-2.5 font-semibold">Tanggal</th>
                <th className="py-2 px-2.5 font-semibold">Pengunjung</th>
                <th className="py-2 px-2.5 font-semibold">Kategori</th>
                <th className="py-2 px-2.5 font-semibold">Pasien / Instansi</th>
                <th className="py-2 px-2.5 font-semibold">Masuk</th>
                <th className="py-2 px-2.5 font-semibold">Keluar</th>
                <th className="py-2 px-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Memuat data laporan...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Tidak ada data kunjungan pada rentang filter ini.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-2.5 font-mono text-slate-700">{r.visit_code}</td>
                    <td className="py-2 px-2.5 font-mono text-slate-600">{r.visit_date}</td>
                    <td className="py-2 px-2.5 font-medium text-slate-900">{r.visitor_name}</td>
                    <td className="py-2 px-2.5 text-slate-700">{CATEGORY_LABELS[r.category]}</td>
                    <td className="py-2 px-2.5 text-slate-600">
                      {r.patient_name ? `${r.patient_name} (${r.room_number})` : r.institution_name || '-'}
                    </td>
                    <td className="py-2 px-2.5 font-mono text-slate-600">{r.check_in_time.slice(11, 16)}</td>
                    <td className="py-2 px-2.5 font-mono text-slate-600">
                      {r.check_out_time ? r.check_out_time.slice(11, 16) : '-'}
                    </td>
                    <td className="py-2 px-2.5 text-slate-700">{STATUS_LABELS[r.status]}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
