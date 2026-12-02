import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Plus,
  ScanFace,
  Settings,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  ActivityLog,
  AuthUser,
  FaceRecognitionLog,
  ROLE_LABELS,
  SystemSettings,
  UserRole,
} from '../types/clinic.ts';

interface AdminSystemViewProps {
  mode: 'pengguna' | 'riwayat_wajah' | 'pengaturan';
  token: string;
  currentUser: AuthUser;
}

export const AdminSystemView: React.FC<AdminSystemViewProps> = ({
  mode,
  token,
  currentUser,
}) => {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [faceLogs, setFaceLogs] = useState<FaceRecognitionLog[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // New user form
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('petugas_keamanan');

  const loadUsers = () => {
    if (currentUser.role !== 'admin') return;
    fetch('/api/users', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => setUsers(d.users ?? []));
  };

  const loadFaceLogs = () => {
    fetch('/api/face/logs', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => setFaceLogs(d.logs ?? []));
  };

  const loadSettingsAndLogs = () => {
    fetch('/api/settings', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => setSettings(d.settings ?? null));

    if (currentUser.role === 'admin' || currentUser.role === 'petugas_administrasi') {
      fetch('/api/activity-logs', { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d) => setActivityLogs(d.logs ?? []));
    }
  };

  useEffect(() => {
    setFeedback(null);
    setErrorMsg(null);
    if (mode === 'pengguna') loadUsers();
    if (mode === 'riwayat_wajah') loadFaceLogs();
    if (mode === 'pengaturan') loadSettingsAndLogs();
  }, [mode, token]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name, username, email, password, role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || 'Gagal menambah pengguna.');
      return;
    }
    setFeedback(`Akun petugas ${name} (${ROLE_LABELS[role]}) berhasil dibuat.`);
    setName('');
    setUsername('');
    setEmail('');
    setPassword('');
    loadUsers();
  };

  const handleToggleUser = async (u: AuthUser) => {
    setErrorMsg(null);
    const res = await fetch(`/api/users/${u.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ is_active: u.is_active === 1 ? 0 : 1 }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || 'Gagal memperbarui status akun.');
      return;
    }
    loadUsers();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setFeedback(null);
    setErrorMsg(null);
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(settings),
    });
    if (!res.ok) {
      const data = await res.json();
      setErrorMsg(data.error || 'Gagal menyimpan pengaturan.');
      return;
    }
    setFeedback('Pengaturan sistem dan kebijakan privasi berhasil disimpan.');
    loadSettingsAndLogs();
  };

  const handlePurgeBiometric = async () => {
    const res = await fetch('/api/face/purge-expired', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback(`Pembersihan selesai: ${data.purged_count} data biometrik kedaluwarsa dihapus.`);
      loadSettingsAndLogs();
    }
  };

  if (mode === 'pengguna') {
    if (currentUser.role !== 'admin') {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
          Halaman Manajemen Pengguna hanya dapat diakses oleh Administrator.
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Pengguna & Hak Akses</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola akun Administrator, Petugas Administrasi, dan Petugas Keamanan klinik.
          </p>
        </div>

        {feedback && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            {feedback}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleCreateUser}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Plus className="w-4 h-4 text-emerald-700" />
            Tambah Akun Petugas Baru
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              required
              placeholder="Nama Lengkap"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password (min 6)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <div className="flex gap-2">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="flex-1 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="petugas_keamanan">Petugas Keamanan</option>
                <option value="petugas_administrasi">Petugas Administrasi</option>
                <option value="admin">Administrator</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
              >
                Buat Akun
              </button>
            </div>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-2.5 px-4 font-medium">Nama Petugas</th>
                <th className="py-2.5 px-3 font-medium">Username & Email</th>
                <th className="py-2.5 px-3 font-medium">Peran</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4 font-semibold text-slate-900">{u.name}</td>
                  <td className="py-3 px-3 text-slate-600">
                    <span className="font-mono">@{u.username}</span> · {u.email}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-800">{ROLE_LABELS[u.role]}</td>
                  <td className="py-3 px-3">
                    <span className={u.is_active ? 'text-emerald-700 font-semibold' : 'text-red-700'}>
                      {u.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {u.id !== currentUser.id ? (
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u)}
                        className="px-3 py-1.5 text-xs border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    ) : (
                      <span className="text-slate-400">Akun Anda</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'riwayat_wajah') {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Riwayat Pengenalan Wajah</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Audit seluruh proses pencocokan biometrik beserta skor keyakinan dan konfirmasi petugas.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-2.5 px-4 font-medium">Waktu</th>
                <th className="py-2.5 px-3 font-medium">Pengunjung</th>
                <th className="py-2.5 px-3 font-medium">Kode Kunjungan</th>
                <th className="py-2.5 px-3 font-medium">Tingkat Keyakinan</th>
                <th className="py-2.5 px-3 font-medium">Keputusan Petugas</th>
                <th className="py-2.5 px-4 font-medium">Petugas Pemeriksa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {faceLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Belum ada riwayat pemindaian pengenalan wajah.
                  </td>
                </tr>
              ) : (
                faceLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 font-mono text-slate-600">{l.created_at}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900">
                      {l.visitor_name ?? 'Pengunjung Dihapus'}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700">{l.visit_code ?? '-'}</td>
                    <td className="py-3 px-3 font-mono font-semibold text-emerald-700">
                      {l.confidence_score}%
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          l.officer_confirmed
                            ? 'text-emerald-700 font-semibold'
                            : 'text-red-700 font-medium'
                        }
                      >
                        {l.officer_confirmed ? 'Dikonfirmasi Cocok' : 'Ditolak / Verifikasi Manual'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{l.officer_name ?? '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Pengaturan Sistem, Privasi & Log Aktivitas</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Konfigurasi jam besuk klinik, retensi data biometrik, dan catatan audit petugas.
        </p>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
          {errorMsg}
        </div>
      )}

      {settings && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Settings className="w-4 h-4 text-emerald-700" />
              Konfigurasi Operasional & Privasi Klinik
            </div>
            {currentUser.role === 'admin' && (
              <button
                type="button"
                onClick={handlePurgeBiometric}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Bersihkan Biometrik Kedaluwarsa
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Klinik</label>
              <input
                type="text"
                disabled={currentUser.role !== 'admin'}
                value={settings.clinic_name}
                onChange={(e) => setSettings({ ...settings, clinic_name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Klinik</label>
              <input
                type="text"
                disabled={currentUser.role !== 'admin'}
                value={settings.clinic_address}
                onChange={(e) => setSettings({ ...settings, clinic_address: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jam Besuk Mulai</label>
              <input
                type="time"
                disabled={currentUser.role !== 'admin'}
                value={settings.visiting_hours_start}
                onChange={(e) => setSettings({ ...settings, visiting_hours_start: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jam Besuk Selesai</label>
              <input
                type="time"
                disabled={currentUser.role !== 'admin'}
                value={settings.visiting_hours_end}
                onChange={(e) => setSettings({ ...settings, visiting_hours_end: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Retensi Data Biometrik (Hari)
              </label>
              <input
                type="number"
                min={7}
                max={365}
                disabled={currentUser.role !== 'admin'}
                value={settings.biometric_retention_days}
                onChange={(e) =>
                  setSettings({ ...settings, biometric_retention_days: e.target.value })
                }
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Shield className="w-4 h-4 text-emerald-700" />
              <span>
                Enkripsi biometrik aktif (AES-256-GCM) · Foto pengunjung hanya dapat diakses petugas terautentikasi.
              </span>
            </div>
            {currentUser.role === 'admin' && (
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                Simpan Pengaturan
              </button>
            )}
          </div>
        </form>
      )}

      {/* Activity Logs */}
      {(currentUser.role === 'admin' || currentUser.role === 'petugas_administrasi') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-700" />
            <h2 className="text-sm font-semibold text-slate-900">Log Aktivitas Sistem & Petugas</h2>
          </div>
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2 px-4 font-medium">Waktu</th>
                  <th className="py-2 px-3 font-medium">Aktor</th>
                  <th className="py-2 px-3 font-medium">Aksi</th>
                  <th className="py-2 px-4 font-medium">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activityLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {log.created_at}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {log.actor_name} <span className="text-slate-400">({log.actor_role})</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-emerald-800 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
