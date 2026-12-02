import React from 'react';
import {
  BedDouble,
  CheckCircle2,
  Clock,
  LogOut,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DashboardData,
  STATUS_LABELS,
  VisitStatus,
} from '../types/clinic.ts';

interface DashboardViewProps {
  data: DashboardData | null;
  mode: 'admin' | 'petugas';
  onVerifyVisit: (visitId: number) => void;
  onCheckoutVisit: (visitId: number) => void;
  onNavigate: (page: string) => void;
}

function statusTextClass(status: VisitStatus): string {
  switch (status) {
    case 'sedang_di_klinik':
      return 'text-emerald-700 font-medium';
    case 'menunggu_verifikasi':
      return 'text-amber-700 font-medium';
    case 'sudah_keluar':
      return 'text-slate-600';
    case 'dibatalkan':
      return 'text-red-700';
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  mode,
  onVerifyVisit,
  onCheckoutVisit,
  onNavigate,
}) => {
  if (!data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { kpis, daily_series, category_breakdown, recent_visits, active_rooms } = data;
  const maxSeries = Math.max(1, ...daily_series.map((d) => d.total));
  const totalCategoryCount = Math.max(
    1,
    category_breakdown.reduce((acc, item) => acc + item.count, 0)
  );

  const waitingVisits = recent_visits.filter((v) => v.status === 'menunggu_verifikasi');
  const insideVisits = recent_visits.filter((v) => v.status === 'sedang_di_klinik');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {mode === 'admin' ? 'Dashboard Administrator' : 'Dashboard Operasional Petugas'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {mode === 'admin'
              ? 'Ringkasan kunjungan harian, okupansi penunggu kamar, dan aktivitas terbaru klinik.'
              : 'Pantau antrean verifikasi masuk, pengunjung di dalam klinik, dan kapasitas kamar.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('scan_kamera')}
            className="px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Scan Kamera / QR
          </button>
          <button
            type="button"
            onClick={() => onNavigate('checkin')}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Check-in Baru
          </button>
        </div>
      </div>

      {/* 6 KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Pengunjung Hari Ini</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.total_today}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {kpis.menunggu_verifikasi} menunggu verifikasi petugas
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Sedang Berada di Klinik</span>
            <UserCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {kpis.sedang_di_klinik}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Aktif di area rawat inap & lobi
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Sudah Check-out Hari Ini</span>
            <LogOut className="w-4 h-4 text-slate-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.sudah_keluar_today}
          </div>
          <div className="mt-1 text-xs text-slate-500">Tercatat waktu keluar otomatis</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Penunggu Pasien Aktif</span>
            <BedDouble className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.penunggu_aktif}
          </div>
          <div className="mt-1 text-xs text-slate-500">Mendampingi pasien rawat inap</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pengunjung / Keluarga Pasien</span>
            <Clock className="w-4 h-4 text-slate-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.pengunjung_pasien_today}
          </div>
          <div className="mt-1 text-xs text-slate-500">Kunjungan besuk hari ini</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tamu Umum & Instansi</span>
            <CheckCircle2 className="w-4 h-4 text-slate-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.tamu_umum_instansi_today}
          </div>
          <div className="mt-1 text-xs text-slate-500">Tamu non-pasien hari ini</div>
        </div>
      </div>

      {mode === 'admin' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 7-Day SVG Bar Chart */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Statistik Kunjungan 7 Hari Terakhir</h2>
                <p className="text-xs text-slate-500">Perbandingan total kunjungan dan penunggu pasien</p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-700 inline-block" />
                  Total Kunjungan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-300 inline-block" />
                  Penunggu Pasien
                </span>
              </div>
            </div>

            <div className="h-56 flex items-end gap-3 pt-4 border-b border-slate-100 pb-2">
              {daily_series.map((day) => {
                const totalHeight = Math.max(4, Math.round((day.total / maxSeries) * 165));
                const penungguHeight = day.penunggu > 0 ? Math.max(4, Math.round((day.penunggu / maxSeries) * 165)) : 0;
                return (
                  <div key={day.date} className="flex-1 flex flex-col items-center justify-end gap-1.5">
                    <span className="text-xs font-mono text-slate-700 tabular-nums">{day.total}</span>
                    <div className="w-full max-w-[44px] flex items-end justify-center gap-1 h-[170px]">
                      <div
                        style={{ height: `${totalHeight}px` }}
                        className="w-4 sm:w-5 bg-emerald-700 rounded-t transition-all"
                        title={`${day.label}: ${day.total} total`}
                      />
                      <div
                        style={{ height: `${penungguHeight}px` }}
                        className="w-3 sm:w-4 bg-emerald-300 rounded-t transition-all"
                        title={`${day.label}: ${day.penunggu} penunggu`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-3 pt-2">
              {daily_series.map((day) => (
                <div key={day.date} className="flex-1 text-center text-[11px] text-slate-500 truncate">
                  {day.label}
                </div>
              ))}
            </div>
          </div>

          {/* Category Distribution */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900">Komposisi Kategori Pengunjung</h2>
            <p className="text-xs text-slate-500 mb-4">Distribusi seluruh kunjungan tercatat</p>
            <div className="space-y-3.5">
              {category_breakdown.map((item) => {
                const pct = Math.round((item.count / totalCategoryCount) * 100);
                return (
                  <div key={item.category}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">
                        {CATEGORY_LABELS[item.category] ?? item.category}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-700 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Petugas Operational Queue */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">Antrean Menunggu Verifikasi</h2>
              <button
                type="button"
                onClick={() => onNavigate('checkin')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Lihat Semua
              </button>
            </div>
            {waitingVisits.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Tidak ada pengunjung yang menunggu verifikasi saat ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {waitingVisits.map((v) => (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{v.visitor_name}</div>
                      <div className="text-xs text-slate-500">
                        {CATEGORY_LABELS[v.category]} · <span className="font-mono">{v.visit_code}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onVerifyVisit(v.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0"
                    >
                      Verifikasi Masuk
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">Pengunjung Aktif di Klinik</h2>
              <button
                type="button"
                onClick={() => onNavigate('checkout')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Kelola Check-out
              </button>
            </div>
            {insideVisits.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Belum ada pengunjung yang tercatat berada di dalam klinik.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {insideVisits.map((v) => (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{v.visitor_name}</div>
                      <div className="text-xs text-slate-500">
                        {v.room_number ? `Kamar ${v.room_number}` : CATEGORY_LABELS[v.category]} · Masuk{' '}
                        <span className="font-mono">{v.check_in_time.slice(11, 16)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCheckoutVisit(v.id)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                    >
                      Check-out
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Room Occupancy & Recent Visits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Pemantauan Kamar & Kuota Penunggu</h2>
          <p className="text-xs text-slate-500 mb-3">Status penunggu pasien rawat inap saat ini</p>
          <div className="divide-y divide-slate-100">
            {active_rooms.map((room) => {
              const overQuota = (room.active_companions ?? 0) >= room.max_companions;
              return (
                <div key={room.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      Kamar {room.room_number} — {room.patient_name}
                    </div>
                    <div className="text-slate-500">{room.ward_name}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className={overQuota ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                      {room.active_companions ?? 0}/{room.max_companions} Penunggu
                    </div>
                    <div className="text-slate-500">{room.active_visitors ?? 0} Pembesuk</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Aktivitas Kunjungan Terbaru</h2>
              <p className="text-xs text-slate-500">Daftar kedatangan dan kepulangan terkini</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('riwayat')}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Riwayat Lengkap
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Kode</th>
                  <th className="py-2 pr-3 font-medium">Pengunjung</th>
                  <th className="py-2 pr-3 font-medium">Kategori / Tujuan</th>
                  <th className="py-2 pr-3 font-medium">Masuk</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recent_visits.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">{v.visit_code}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{v.visitor_name}</td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {CATEGORY_LABELS[v.category]}
                      {v.room_number ? ` · ${v.room_number}` : ''}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">
                      {v.check_in_time.slice(11, 16)}
                    </td>
                    <td className={`py-2.5 whitespace-nowrap ${statusTextClass(v.status)}`}>
                      {STATUS_LABELS[v.status]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
