import type { PhotoAnnotation } from '../types/cleaning';

export function drawAnnotationsOnContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  annotations: PhotoAnnotation[]
): void {
  const baseScale = Math.max(1, Math.min(width, height) / 600);
  let pinIndex = 0;

  for (const item of annotations) {
    ctx.save();
    if (item.type === 'pen') {
      if (item.points.length < 2) {
        ctx.restore();
        continue;
      }
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.strokeWidth * baseScale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(item.points[0].x * width, item.points[0].y * height);
      for (let i = 1; i < item.points.length; i += 1) {
        ctx.lineTo(item.points[i].x * width, item.points[i].y * height);
      }
      ctx.stroke();
    } else if (item.type === 'circle') {
      const sx = item.start.x * width;
      const sy = item.start.y * height;
      const ex = item.end.x * width;
      const ey = item.end.y * height;
      const cx = (sx + ex) / 2;
      const cy = (sy + ey) / 2;
      const rx = Math.max(8, Math.abs(ex - sx) / 2);
      const ry = Math.max(8, Math.abs(ey - sy) / 2);

      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.strokeWidth * baseScale;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (item.type === 'arrow') {
      const sx = item.start.x * width;
      const sy = item.start.y * height;
      const ex = item.end.x * width;
      const ey = item.end.y * height;
      const angle = Math.atan2(ey - sy, ex - sx);
      const headLength = 16 * baseScale;

      ctx.strokeStyle = item.color;
      ctx.fillStyle = item.color;
      ctx.lineWidth = item.strokeWidth * baseScale;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(
        ex - headLength * Math.cos(angle - Math.PI / 6),
        ey - headLength * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        ex - headLength * Math.cos(angle + Math.PI / 6),
        ey - headLength * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    } else if (item.type === 'pin') {
      pinIndex += 1;
      const px = item.position.x * width;
      const py = item.position.y * height;
      const radius = 13 * baseScale;

      ctx.fillStyle = item.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5 * baseScale;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(12 * baseScale)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(pinIndex), px, py + 0.5);

      const labelText = item.label.trim();
      if (labelText) {
        const fontSize = Math.round(12 * baseScale);
        ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
        const metrics = ctx.measureText(labelText);
        const padX = 9 * baseScale;
        const boxH = 24 * baseScale;
        const boxW = metrics.width + padX * 2;
        const boxX = Math.min(
          Math.max(8, px + radius + 6 * baseScale),
          Math.max(8, width - boxW - 8)
        );
        const boxY = Math.min(
          Math.max(8, py - boxH / 2),
          Math.max(8, height - boxH - 8)
        );

        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 6 * baseScale);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, boxX + padX, boxY + boxH / 2);
      }
    }
    ctx.restore();
  }
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load photo image for rendering.'));
    img.src = src;
  });
}

export async function renderAnnotatedDataUrl(
  originalSrc: string,
  annotations: PhotoAnnotation[],
  stampText?: string
): Promise<string> {
  const img = await loadImageElement(originalSrc);
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1200, img.naturalHeight || 900));
  const width = Math.max(1, Math.round((img.naturalWidth || 1200) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || 900) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.drawImage(img, 0, 0, width, height);
  drawAnnotationsOnContext(ctx, width, height, annotations);

  if (stampText && stampText.trim()) {
    const padX = 12;
    const fontSize = Math.max(13, Math.round(Math.min(width, height) * 0.022));
    ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
    const textWidth = ctx.measureText(stampText).width;
    const boxW = textWidth + padX * 2;
    const boxH = fontSize + 14;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(14, height - boxH - 14, boxW, boxH, 8);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(stampText, 14 + padX, height - 14 - boxH / 2);
  }

  return canvas.toDataURL('image/jpeg', 0.88);
}

export async function fileToResizedDataUrl(file: File, maxDimension = 1600): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not process uploaded image.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Resizes an uploaded company logo image while preserving transparency when
 * possible and keeping the resulting data URL compact for Firestore storage.
 */
export async function fileToLogoDataUrl(
  file: File,
  maxWidth = 640,
  maxHeight = 260,
  maxChars = 180000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or SVG).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const natW = img.naturalWidth || maxWidth;
    const natH = img.naturalHeight || maxHeight;
    const scale = Math.min(1, maxWidth / natW, maxHeight / natH);
    const width = Math.max(1, Math.round(natW * scale));
    const height = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not process logo image.');
    }
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= maxChars) return pngUrl;

    const webpHigh = canvas.toDataURL('image/webp', 0.86);
    if (webpHigh.length <= maxChars) return webpHigh;

    const webpMed = canvas.toDataURL('image/webp', 0.72);
    if (webpMed.length <= maxChars) return webpMed;

    const jpgCanvas = document.createElement('canvas');
    jpgCanvas.width = width;
    jpgCanvas.height = height;
    const jpgCtx = jpgCanvas.getContext('2d');
    if (jpgCtx) {
      jpgCtx.fillStyle = '#ffffff';
      jpgCtx.fillRect(0, 0, width, height);
      jpgCtx.drawImage(img, 0, 0, width, height);
      const jpgUrl = jpgCanvas.toDataURL('image/jpeg', 0.82);
      if (jpgUrl.length <= maxChars) return jpgUrl;
    }

    throw new Error('Logo image is too large. Please try a simpler or smaller image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function sourceToBlob(src: string): Promise<Blob> {
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error(`Failed to read image data (${response.status}).`);
  }
  return response.blob();
}

export async function compressImageForSync(
  src: string,
  maxChars = 235000
): Promise<string> {
  if (src.startsWith('/') || src.startsWith('https://')) {
    return src;
  }
  if (src.length <= maxChars) {
    return src;
  }

  const img = await loadImageElement(src);
  const attempts = [
    { maxDim: 760, quality: 0.68 },
    { maxDim: 640, quality: 0.58 },
    { maxDim: 520, quality: 0.5 },
    { maxDim: 420, quality: 0.44 },
  ];

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(
      1,
      maxDim / Math.max(img.naturalWidth || maxDim, img.naturalHeight || maxDim)
    );
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= maxChars) {
      return dataUrl;
    }
  }

  return src.slice(0, maxChars);
}

/**
 * Loads an image source (data URL, blob URL, or relative/remote URL) and
 * returns a compact JPEG base64 payload (without data: prefix) for inline
 * MIME CID email embedding.
 */
export async function sourceToCompressedBase64Jpeg(
  src: string,
  maxDim = 960,
  quality = 0.78
): Promise<{ contentType: string; base64Data: string }> {
  const img = await loadImageElement(src);
  const scale = Math.min(
    1,
    maxDim / Math.max(img.naturalWidth || maxDim, img.naturalHeight || maxDim)
  );
  const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = dataUrl.indexOf(',');
  return {
    contentType: 'image/jpeg',
    base64Data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
  };
}
