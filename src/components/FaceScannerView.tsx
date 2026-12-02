import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  QrCode,
  ScanFace,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { CATEGORY_LABELS, FaceMatchCandidate, STATUS_LABELS } from '../types/clinic.ts';
import { CameraCapture } from './CameraCapture.tsx';
import { ProtectedPhoto } from './ProtectedPhoto.tsx';

interface FaceScannerViewProps {
  token: string;
  onRefreshData: () => void;
  onFallbackManual: () => void;
}

export const FaceScannerView: React.FC<FaceScannerViewProps> = ({
  token,
  onRefreshData,
  onFallbackManual,
}) => {
  const [candidates, setCandidates] = useState<FaceMatchCandidate[]>([]);
  const [totalEnrolled, setTotalEnrolled] = useState<number | null>(null);
  const [scanning, setScanning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  // QR / Visit Code Scanner input
  const [qrCodeInput, setQrCodeInput] = useState('');
  const [qrProcessing, setQrProcessing] = useState(false);

  const handleFaceCaptured = async (
    result: { photoBase64: string; descriptor: number[] } | null
  ) => {
    setCandidates([]);
    setFeedback(null);
    if (!result) return;

    setScanning(true);
    try {
      const res = await fetch('/api/face/match', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ face_descriptor: result.descriptor }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Gagal mencocokkan wajah.' });
        return;
      }
      setCandidates(data.candidates ?? []);
      setTotalEnrolled(data.total_enrolled ?? 0);
      if ((data.candidates ?? []).length === 0) {
        setFeedback({
          type: 'info',
          text: 'Wajah belum dikenali atau belum terdaftar biometrik. Silakan gunakan verifikasi manual atau pendaftaran baru.',
        });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Koneksi ke server terputus saat mencocokkan wajah.' });
    } finally {
      setScanning(false);
    }
  };

  const handleConfirmMatch = async (
    candidate: FaceMatchCandidate,
    confirmed: boolean,
    actionType: 'verify' | 'checkout' | 'reject'
  ) => {
    setFeedback(null);
    const res = await fetch('/api/face/confirm', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        visitor_id: candidate.visitor_id,
        confidence_score: candidate.confidence,
        confirmed,
        action_type: actionType,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || 'Gagal mencatat konfirmasi.' });
      return;
    }

    if (confirmed) {
      setFeedback({
        type: 'success',
        text: `Identitas ${candidate.full_name} dikonfirmasi oleh petugas (keyakinan ${candidate.confidence}%).`,
      });
    } else {
      setFeedback({
        type: 'info',
        text: `Kecocokan untuk ${candidate.full_name} ditolak. Silakan gunakan metode verifikasi manual.`,
      });
    }
    setCandidates([]);
    onRefreshData();
  };

  const handleQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrCodeInput.trim()) return;
    setQrProcessing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/visits/checkout-by-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ visit_code: qrCodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Kode kunjungan tidak valid.' });
        return;
      }
      setFeedback({ type: 'success', text: data.message });
      setQrCodeInput('');
      onRefreshData();
    } finally {
      setQrProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Scan Kamera & Verifikasi Identitas</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Pencocokan wajah berbasis persetujuan biometrik atau pemrosesan cepat kode QR kunjungan.
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-4">
          <CameraCapture
            onCapture={handleFaceCaptured}
            title="Pemindaian Wajah (Face Recognition)"
            subtitle="Ambil wajah pengunjung untuk dicocokkan dengan data biometrik terenkripsi yang telah disetujui."
          />

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-start gap-2.5 text-xs text-slate-600">
              <ShieldAlert className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-900">Aturan Keselamatan Biometrik</div>
                <p className="mt-0.5">
                  Hasil pengenalan wajah hanya berfungsi sebagai alat bantu. Petugas wajib memeriksa foto
                  dan menekan tombol konfirmasi sebelum akses check-in atau check-out diproses.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-5">
          {/* QR Quick Verification / Check-out */}
          <form onSubmit={handleQrSubmit} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-1">
              <QrCode className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Verifikasi Cepat via Kode QR / Kode Kunjungan
              </h2>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Masukkan kode kunjungan (contoh: <span className="font-mono">KME-T105</span>) untuk
              verifikasi check-in atau mencatat check-out secara otomatis.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={qrCodeInput}
                onChange={(e) => setQrCodeInput(e.target.value.toUpperCase())}
                placeholder="Ketik / Scan Kode KME-..."
                className="flex-1 px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                disabled={qrProcessing}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {qrProcessing ? 'Memproses...' : 'Proses Kode'}
              </button>
            </div>
          </form>

          {/* Face Match Candidates */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ScanFace className="w-4 h-4 text-emerald-700" />
                <h2 className="text-sm font-semibold text-slate-900">Hasil Pencocokan Wajah</h2>
              </div>
              {totalEnrolled !== null && (
                <span className="text-xs text-slate-500 font-mono">
                  {totalEnrolled} profil biometrik terdaftar
                </span>
              )}
            </div>

            {scanning ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Membandingkan representasi wajah dengan basis data terenkripsi...
              </div>
            ) : candidates.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-xs text-slate-500">
                  Ambil foto wajah di panel kiri untuk melihat kandidat kecocokan beserta tingkat keyakinan.
                </p>
                <button
                  type="button"
                  onClick={onFallbackManual}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Gunakan Verifikasi Manual Alternatif
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {candidates.map((cand) => (
                  <div
                    key={cand.visitor_id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <ProtectedPhoto
                          filename={cand.photo_filename}
                          alt={cand.full_name}
                          token={token}
                          className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                        />
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{cand.full_name}</div>
                          <div className="text-xs text-slate-500 font-mono">{cand.phone}</div>
                          <div className="text-xs text-slate-500">
                            {CATEGORY_LABELS[cand.default_category]}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs text-slate-500">Tingkat Keyakinan</div>
                        <div className="text-lg font-bold font-mono text-emerald-700 tabular-nums">
                          {cand.confidence}%
                        </div>
                      </div>
                    </div>

                    {cand.active_visit_code && cand.active_visit_status && (
                      <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2">
                        Kunjungan Aktif: <span className="font-mono font-semibold">{cand.active_visit_code}</span>{' '}
                        · Status: <span className="font-medium">{STATUS_LABELS[cand.active_visit_status]}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleConfirmMatch(
                            cand,
                            true,
                            cand.active_visit_status === 'sedang_di_klinik' ? 'checkout' : 'verify'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {cand.active_visit_status === 'sedang_di_klinik'
                          ? 'Konfirmasi & Check-out'
                          : 'Konfirmasi Cocok & Verifikasi'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleConfirmMatch(cand, false, 'reject')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Bukan Orang Ini
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
