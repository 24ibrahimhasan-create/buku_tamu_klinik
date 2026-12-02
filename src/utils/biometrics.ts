/**
 * Client-side Face Feature Descriptor Extractor
 * Extracts a normalized 64-dimensional spatial luminance & gradient descriptor
 * from the central facial crop of a captured canvas image.
 * Used only when the visitor gives explicit biometric consent.
 */
export async function extractFaceDescriptor(canvas: HTMLCanvasElement): Promise<number[]> {
  const sampleSize = 32;
  const offscreen = document.createElement('canvas');
  offscreen.width = sampleSize;
  offscreen.height = sampleSize;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return [];

  // Default centered portrait crop
  let sx = Math.floor(canvas.width * 0.22);
  let sy = Math.floor(canvas.height * 0.12);
  let sw = Math.floor(canvas.width * 0.56);
  let sh = Math.floor(canvas.height * 0.72);

  // Use native Chromium FaceDetector if available for tighter face bounding box
  try {
    const WinFaceDetector = (window as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
        detect: (img: HTMLCanvasElement) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
      };
    }).FaceDetector;
    if (WinFaceDetector) {
      const detector = new WinFaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      const faces = await detector.detect(canvas);
      if (faces.length > 0) {
        const b = faces[0].boundingBox;
        if (b.width > 20 && b.height > 20) {
          sx = Math.max(0, Math.floor(b.x));
          sy = Math.max(0, Math.floor(b.y));
          sw = Math.min(canvas.width - sx, Math.floor(b.width));
          sh = Math.min(canvas.height - sy, Math.floor(b.height));
        }
      }
    }
  } catch {
    // Fallback cleanly to centered portrait crop
  }

  ctx.drawImage(canvas, sx, sy, Math.max(1, sw), Math.max(1, sh), 0, 0, sampleSize, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  // Convert to grayscale luminance grid (32x32)
  const gray = new Float32Array(sampleSize * sampleSize);
  for (let i = 0; i < sampleSize * sampleSize; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  // Compute 4x4 block averages (16 dims) + horizontal/vertical gradients (32 dims) + 4x4 variance (16 dims) = 64 dims
  const features: number[] = [];
  const blockSize = 8; // 32 / 4 = 8
  for (let by = 0; by < 4; by++) {
    for (let bx = 0; bx < 4; bx++) {
      let sum = 0;
      let gxSum = 0;
      let gySum = 0;
      const count = blockSize * blockSize;
      for (let y = by * blockSize; y < (by + 1) * blockSize; y++) {
        for (let x = bx * blockSize; x < (bx + 1) * blockSize; x++) {
          const val = gray[y * sampleSize + x];
          sum += val;
          const right = gray[y * sampleSize + Math.min(sampleSize - 1, x + 1)];
          const down = gray[Math.min(sampleSize - 1, y + 1) * sampleSize + x];
          gxSum += right - val;
          gySum += down - val;
        }
      }
      const mean = sum / count;
      let varSum = 0;
      for (let y = by * blockSize; y < (by + 1) * blockSize; y++) {
        for (let x = bx * blockSize; x < (bx + 1) * blockSize; x++) {
          const diff = gray[y * sampleSize + x] - mean;
          varSum += diff * diff;
        }
      }
      features.push(mean / 255);
      features.push(gxSum / count / 128);
      features.push(gySum / count / 128);
      features.push(Math.sqrt(varSum / count) / 128);
    }
  }

  // L2-normalize descriptor vector
  const norm = Math.sqrt(features.reduce((acc, v) => acc + v * v, 0)) || 1;
  return features.map((v) => Number((v / norm).toFixed(6)));
}
