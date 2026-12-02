import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload, Video, VideoOff } from 'lucide-react';
import { extractFaceDescriptor } from '../utils/biometrics.ts';

interface CameraCaptureProps {
  onCapture: (result: { photoBase64: string; descriptor: number[] } | null) => void;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export const CameraCapture: React.FC<CameraCaptureProps> = ({
  onCapture,
  title = 'Pengambilan Foto Wajah (Face Capture)',
  subtitle = 'Posisikan wajah di tengah bingkai dengan pencahayaan cukup.',
  compact = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Browser tidak mendukung akses kamera langsung. Gunakan unggah foto di bawah.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        'Kamera tidak terdeteksi atau izin kamera belum diberikan. Anda tetap dapat mengunggah foto wajah secara manual.'
      );
      setCameraActive(false);
    }
  };

  const handleSnap = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    setProcessing(true);
    try {
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();

      const photoBase64 = canvas.toDataURL('image/jpeg', 0.85);
      const descriptor = await extractFaceDescriptor(canvas);

      setCapturedUrl(photoBase64);
      stopCamera();
      onCapture({ photoBase64, descriptor });
    } finally {
      setProcessing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const canvas = canvasRef.current;
        if (!canvas) {
          setProcessing(false);
          return;
        }
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setProcessing(false);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const photoBase64 = canvas.toDataURL('image/jpeg', 0.85);
        const descriptor = await extractFaceDescriptor(canvas);
        setCapturedUrl(photoBase64);
        stopCamera();
        onCapture({ photoBase64, descriptor });
        setProcessing(false);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedUrl(null);
    onCapture(null);
    startCamera();
  };

  return (
    <div className="border border-slate-200 rounded-xl bg-white p-4">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        {capturedUrl && (
          <button
            type="button"
            onClick={handleRetake}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Ambil Ulang
          </button>
        )}
      </div>

      <div
        className={`relative w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-950 flex items-center justify-center ${
          compact ? 'h-56' : 'h-72'
        }`}
      >
        {capturedUrl ? (
          <img
            src={capturedUrl}
            alt="Hasil Foto Wajah"
            className="w-full h-full object-cover"
          />
        ) : cameraActive ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover -scale-x-100"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-40 h-52 rounded-full border-2 border-dashed border-emerald-400/80 bg-transparent" />
            </div>
          </>
        ) : (
          <div className="text-center px-6 py-8">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300 mb-3">
              {cameraError ? <VideoOff className="w-6 h-6" /> : <Camera className="w-6 h-6" />}
            </div>
            <p className="text-sm font-medium text-slate-200">
              {cameraError ? 'Kamera Tidak Tersedia' : 'Pratinjau Kamera Nonaktif'}
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
              {cameraError || 'Klik tombol di bawah untuk mengaktifkan kamera perangkat.'}
            </p>
          </div>
        )}
      </div>

      <canvas ref={canvasRef} className="hidden" />

      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        {!capturedUrl && !cameraActive && (
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Video className="w-4 h-4" />
            Aktifkan Kamera
          </button>
        )}

        {cameraActive && !capturedUrl && (
          <>
            <button
              type="button"
              disabled={processing}
              onClick={handleSnap}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Camera className="w-4 h-4" />
              {processing ? 'Memproses...' : 'Ambil Foto Wajah'}
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Matikan Kamera
            </button>
          </>
        )}

        {!capturedUrl && (
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Unggah Foto
            <input
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        )}
      </div>
    </div>
  );
};
