import type { CustomPlanCallout } from './customPlansDb';

export interface CropRect {
  /** Normalized 0..1 coordinates relative to the full source image */
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MIN_CROP_FRAC = 0.05;
export const MAX_OUTPUT_EDGE = 2000;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function isFullPageCrop(crop: CropRect): boolean {
  return crop.x <= 0.005 && crop.y <= 0.005 && crop.w >= 0.99 && crop.h >= 0.99;
}

/**
 * Crops an image data URL to the normalized CropRect and returns a crisp JPEG data URL.
 */
export async function cropImageDataUrl(
  sourceImageUrl: string,
  crop: CropRect,
  maxEdge = MAX_OUTPUT_EDGE
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('No se pudo procesar la imagen del plano.'));
    el.src = sourceImageUrl;
  });

  const sx = Math.max(0, Math.min(img.naturalWidth - 1, Math.round(crop.x * img.naturalWidth)));
  const sy = Math.max(0, Math.min(img.naturalHeight - 1, Math.round(crop.y * img.naturalHeight)));
  const sw = Math.max(
    16,
    Math.min(img.naturalWidth - sx, Math.round(crop.w * img.naturalWidth))
  );
  const sh = Math.max(
    16,
    Math.min(img.naturalHeight - sy, Math.round(crop.h * img.naturalHeight))
  );

  const longest = Math.max(sw, sh);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const outW = Math.max(16, Math.round(sw * scale));
  const outH = Math.max(16, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo recortar el plano.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    width: outW,
    height: outH,
  };
}

/**
 * Mathematically remaps existing 0..1000 callout bounding boxes into a newly
 * cropped coordinate space with zero AI API calls.
 * - Drops any hotspot whose center falls outside the new crop bounds.
 * - Clamps partially overlapping boxes cleanly within 0..1000.
 * - Re-indexes sequential callout codes ('01', '02', ...).
 */
export function remapCalloutsForCrop(
  callouts: CustomPlanCallout[],
  crop: CropRect
): {
  remapped: CustomPlanCallout[];
  keptCount: number;
  droppedCount: number;
} {
  const cropLeft = clamp(crop.x, 0, 1) * 1000;
  const cropTop = clamp(crop.y, 0, 1) * 1000;
  const cropW = Math.max(1, clamp(crop.w, 0.001, 1) * 1000);
  const cropH = Math.max(1, clamp(crop.h, 0.001, 1) * 1000);
  const cropRight = cropLeft + cropW;
  const cropBottom = cropTop + cropH;

  const remapped: CustomPlanCallout[] = [];
  let droppedCount = 0;

  for (const callout of callouts) {
    const [ymin, xmin, ymax, xmax] = callout.box;
    const cx = (xmin + xmax) / 2;
    const cy = (ymin + ymax) / 2;

    if (cx < cropLeft || cx > cropRight || cy < cropTop || cy > cropBottom) {
      droppedCount += 1;
      continue;
    }

    let nextYmin = clamp(Math.round(((ymin - cropTop) / cropH) * 1000), 0, 1000);
    let nextXmin = clamp(Math.round(((xmin - cropLeft) / cropW) * 1000), 0, 1000);
    let nextYmax = clamp(Math.round(((ymax - cropTop) / cropH) * 1000), 0, 1000);
    let nextXmax = clamp(Math.round(((xmax - cropLeft) / cropW) * 1000), 0, 1000);

    // Ensure non-degenerate bounds when clamped right on the crop edge
    if (nextYmax - nextYmin < 8) {
      const midY = clamp(Math.round(((cy - cropTop) / cropH) * 1000), 4, 996);
      nextYmin = clamp(midY - 4, 0, 992);
      nextYmax = clamp(nextYmin + 8, 8, 1000);
    }
    if (nextXmax - nextXmin < 10) {
      const midX = clamp(Math.round(((cx - cropLeft) / cropW) * 1000), 5, 995);
      nextXmin = clamp(midX - 5, 0, 990);
      nextXmax = clamp(nextXmin + 10, 10, 1000);
    }

    remapped.push({
      ...callout,
      code: String(remapped.length + 1).padStart(2, '0'),
      box: [nextYmin, nextXmin, nextYmax, nextXmax],
    });
  }

  return {
    remapped,
    keptCount: remapped.length,
    droppedCount,
  };
}
