import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BedDouble,
  Building2,
  ClipboardCheck,
  Clock,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ScanFace,
  Settings,
  Shield,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { AdminSystemView } from './components/AdminSystemView.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { DirectoryView } from './components/DirectoryView.tsx';
import { FaceScannerView } from './components/FaceScannerView.tsx';
import { PublicKiosk } from './components/PublicKiosk.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { VisitsView } from './components/VisitsView.tsx';
import {
  AuthUser,
  DashboardData,
  Patient,
  ROLE_LABELS,
  VisitRecord,
  Visitor,
} from './types/clinic.ts';

type PortalMode = 'kiosk' | 'staff_login' | 'workspace';

type WorkspacePage =
  | 'dashboard_admin'
  | 'dashboard_petugas'
  | 'scan_kamera'
  | 'checkin'
  | 'checkout'
  | 'data_pengunjung'
  | 'data_penunggu'
  | 'data_pembesuk'
  | 'data_tamu_umum'
  | 'data_pasien'
  | 'riwayat'
  | 'riwayat_wajah'
  | 'laporan'
  | 'pengguna'
  | 'pengaturan';

export default function App() {
  const [portalMode, setPortalMode] = useState<PortalMode>('kiosk');
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [activePage, setActivePage] = useState<WorkspacePage>('dashboard_admin');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);

  const refreshWorkspace = useCallback(async () => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    const [dashRes, visRes, visitorRes, patRes] = await Promise.all([
      fetch('/api/dashboard', { headers }),
      fetch('/api/visits', { headers }),
      fetch('/api/visitors', { headers }),
      fetch('/api/patients', { headers }),
    ]);

    if (dashRes.status === 401) {
      setToken(null);
      setCurrentUser(null);
      setPortalMode('staff_login');
      return;
    }

    if (dashRes.ok) setDashboardData(await dashRes.json());
    if (visRes.ok) {
      const d = await visRes.json();
      setVisits(d.visits ?? []);
    }
    if (visitorRes.ok) {
      const d = await visitorRes.json();
      setVisitors(d.visitors ?? []);
    }
    if (patRes.ok) {
      const d = await patRes.json();
      setPatients(d.patients ?? []);
    }
  }, [token]);

  useEffect(() => {
    if (portalMode === 'workspace' && token) {
      refreshWorkspace();
    }
  }, [portalMode, token, refreshWorkspace]);

  const handleAuthSuccess = (newToken: string, user: AuthUser) => {
    setToken(newToken);
    setCurrentUser(user);
    setActivePage(user.role === 'admin' ? 'dashboard_admin' : 'dashboard_petugas');
    setPortalMode('workspace');
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentUser(null);
    setDashboardData(null);
    setPortalMode('kiosk');
  };

  const handleQuickVerify = async (visitId: number) => {
    if (!token) return;
    await fetch(`/api/visits/${visitId}/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ method: 'manual' }),
    });
    refreshWorkspace();
  };

  const handleQuickCheckout = async (visitId: number) => {
    if (!token) return;
    await fetch(`/api/visits/${visitId}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    refreshWorkspace();
  };

  const navGroups: Array<{
    group: string;
    items: Array<{ id: WorkspacePage; label: string; icon: React.ReactNode; adminOnly?: boolean }>;
  }> = [
    {
      group: 'Utama',
      items: [
        {
          id: 'dashboard_admin',
          label: 'Dashboard Admin',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        {
          id: 'dashboard_petugas',
          label: 'Dashboard Petugas',
          icon: <ClipboardCheck className="w-4 h-4" />,
        },
        {
          id: 'scan_kamera',
          label: 'Scan Kamera & QR',
          icon: <ScanFace className="w-4 h-4" />,
        },
      ],
    },
    {
      group: 'Operasional Kunjungan',
      items: [
        { id: 'checkin', label: 'Check-in Pengunjung', icon: <LogIn className="w-4 h-4" /> },
        { id: 'checkout', label: 'Check-out Pengunjung', icon: <LogOut className="w-4 h-4" /> },
        { id: 'riwayat', label: 'Riwayat Kunjungan', icon: <Clock className="w-4 h-4" /> },
      ],
    },
    {
      group: 'Direktori Data',
      items: [
        { id: 'data_pengunjung', label: 'Data Pengunjung', icon: <Users className="w-4 h-4" /> },
        { id: 'data_penunggu', label: 'Penunggu Pasien', icon: <UserCheck className="w-4 h-4" /> },
        { id: 'data_pembesuk', label: 'Pengunjung Pasien', icon: <Users className="w-4 h-4" /> },
        { id: 'data_tamu_umum', label: 'Tamu Umum & Instansi', icon: <Building2 className="w-4 h-4" /> },
        { id: 'data_pasien', label: 'Data Pasien Rawat Inap', icon: <BedDouble className="w-4 h-4" /> },
      ],
    },
    {
      group: 'Laporan & Keamanan',
      items: [
        { id: 'laporan', label: 'Laporan Kunjungan', icon: <BarChart3 className="w-4 h-4" /> },
        { id: 'riwayat_wajah', label: 'Riwayat Wajah', icon: <Shield className="w-4 h-4" /> },
        {
          id: 'pengguna',
          label: 'Manajemen Pengguna',
          icon: <UserCog className="w-4 h-4" />,
          adminOnly: true,
        },
        { id: 'pengaturan', label: 'Pengaturan & Log', icon: <Settings className="w-4 h-4" /> },
      ],
    },
  ];

  // PUBLIC KIOSK OR LOGIN VIEW
  if (portalMode === 'kiosk' || portalMode === 'staff_login' || !token || !currentUser) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8 no-print">
          <button
            type="button"
            onClick={() => setPortalMode('kiosk')}
            className="text-base font-bold tracking-tight text-emerald-800 whitespace-nowrap shrink-0"
          >
            Klinik Muhammadiyah Ende
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setPortalMode('kiosk')}
              className={`hover:text-emerald-800 whitespace-nowrap shrink-0 ${
                portalMode === 'kiosk' ? 'text-emerald-800 font-semibold' : ''
              }`}
            >
              Registrasi Pengunjung
            </button>
            <button
              type="button"
              onClick={() => setPortalMode('staff_login')}
              className={`hover:text-emerald-800 whitespace-nowrap shrink-0 ${
                portalMode === 'staff_login' ? 'text-emerald-800 font-semibold' : ''
              }`}
            >
              Login Petugas
            </button>
          </nav>

          <div className="shrink-0">
            {portalMode === 'kiosk' ? (
              <button
                type="button"
                onClick={() => setPortalMode('staff_login')}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Masuk Admin / Petugas
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPortalMode('kiosk')}
                className="px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Mode Pengunjung
              </button>
            )}
          </div>
        </header>

        {portalMode === 'staff_login' ? (
          <AuthGate
            onSuccess={handleAuthSuccess}
            onBackToKiosk={() => setPortalMode('kiosk')}
          />
        ) : (
          <PublicKiosk onGoStaffPortal={() => setPortalMode('staff_login')} />
        )}
      </div>
    );
  }

  // AUTHENTICATED STAFF / ADMIN WORKSPACE
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            aria-label="Menu Navigasi"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <span className="text-base font-bold tracking-tight text-emerald-800 whitespace-nowrap shrink-0">
            Klinik Muhammadiyah Ende
          </span>
        </div>

        <div className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActivePage('dashboard_admin')}
            className="hover:text-emerald-800 whitespace-nowrap shrink-0"
          >
            Ringkasan
          </button>
          <button
            type="button"
            onClick={() => setActivePage('scan_kamera')}
            className="hover:text-emerald-800 whitespace-nowrap shrink-0"
          >
            Kamera
          </button>
          <button
            type="button"
            onClick={() => setActivePage('checkin')}
            className="hover:text-emerald-800 whitespace-nowrap shrink-0"
          >
            Check-in
          </button>
          <button
            type="button"
            onClick={() => setActivePage('laporan')}
            className="hover:text-emerald-800 whitespace-nowrap shrink-0"
          >
            Laporan
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:block text-right">
            <div className="text-xs font-semibold text-slate-900">{currentUser.name}</div>
            <div className="text-[11px] text-slate-500">{ROLE_LABELS[currentUser.role]}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Keluar
          </button>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Sidebar Navigation */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 pt-16 block' : 'hidden'
          } lg:block w-64 bg-white border-r border-slate-200 shrink-0 no-print`}
        >
          <div className="p-4 space-y-5 h-[calc(100vh-3.75rem)] overflow-y-auto sticky top-[3.75rem]">
            {navGroups.map((group) => (
              <div key={group.group}>
                <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400">
                  {group.group}
                </div>
                <div className="space-y-0.5">
                  {group.items
                    .filter((item) => !item.adminOnly || currentUser.role === 'admin')
                    .map((item) => {
                      const active = activePage === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActivePage(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                            active
                              ? 'bg-emerald-700 text-white'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}

            <div className="pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPortalMode('kiosk')}
                className="w-full px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors text-left"
              >
                Buka Halaman Pengunjung (Kiosk)
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {activePage === 'dashboard_admin' && (
            <DashboardView
              data={dashboardData}
              mode="admin"
              onVerifyVisit={handleQuickVerify}
              onCheckoutVisit={handleQuickCheckout}
              onNavigate={(page) => setActivePage(page as WorkspacePage)}
            />
          )}

          {activePage === 'dashboard_petugas' && (
            <DashboardView
              data={dashboardData}
              mode="petugas"
              onVerifyVisit={handleQuickVerify}
              onCheckoutVisit={handleQuickCheckout}
              onNavigate={(page) => setActivePage(page as WorkspacePage)}
            />
          )}

          {activePage === 'scan_kamera' && (
            <FaceScannerView
              token={token}
              onRefreshData={refreshWorkspace}
              onFallbackManual={() => setActivePage('checkin')}
            />
          )}

          {activePage === 'checkin' && (
            <VisitsView
              mode="checkin"
              token={token}
              visits={visits}
              patients={patients}
              onRefresh={refreshWorkspace}
            />
          )}

          {activePage === 'checkout' && (
            <VisitsView
              mode="checkout"
              token={token}
              visits={visits}
              patients={patients}
              onRefresh={refreshWorkspace}
            />
          )}

          {activePage === 'riwayat' && (
            <VisitsView
              mode="riwayat"
              token={token}
              visits={visits}
              patients={patients}
              onRefresh={refreshWorkspace}
            />
          )}

          {activePage === 'data_pengunjung' && (
            <DirectoryView
              mode="pengunjung"
              token={token}
              currentUser={currentUser}
              visitors={visitors}
              visits={visits}
              patients={patients}
              onRefresh={refreshWorkspace}
            />
          )}

          {activePage === 'data_penunggu' && (
            <DirectoryView
              mode="penunggu"
              token={token}
              currentUser={currentUser}
              visitors={visitors}
              visits={visits}
              patients={patients}
              onRefresh={refreshWorkspace}
            />
          )}

          {activePage === 'data_pembesuk' && (
            <DirectoryView
              mode="pembesuk"
              token={token}
              currentUser={currentUser}
              visitors={visitors}
              visits={visits}
              patients={patients}
              onRefresh={refreshWorkspace}
            />
          )}

          {activePage === 'data_tamu_umum' && (
            <DirectoryView
              mode="tamu_umum"
              token={token}
              currentUser={currentUser}
              visitors={visitors}
              visits={visits}
              patients={patients}
              onRefresh={refreshWorkspace}
            />
          )}

          {activePage === 'data_pasien' && (
            <DirectoryView
              mode="pasien"
              token={token}
              currentUser={currentUser}
              visitors={visitors}
              visits={visits}
              patients={patients}
              onRefresh={refreshWorkspace}
            />
          )}

          {activePage === 'laporan' && (
            <ReportsView token={token} currentUser={currentUser} patients={patients} />
          )}

          {activePage === 'riwayat_wajah' && (
            <AdminSystemView mode="riwayat_wajah" token={token} currentUser={currentUser} />
          )}

          {activePage === 'pengguna' && (
            <AdminSystemView mode="pengguna" token={token} currentUser={currentUser} />
          )}

          {activePage === 'pengaturan' && (
            <AdminSystemView mode="pengaturan" token={token} currentUser={currentUser} />
          )}
        </main>
      </div>
    </div>
  );
}
