import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Focus, Maximize2, Minus, Plus } from 'lucide-react';
import type { InterfaceLang } from '../data/blueprints';
import type { CustomPlanCallout } from '../utils/customPlansDb';
import { MIN_CROP_FRAC, type CropRect } from '../utils/cropUtils';

interface ZoomableCropperProps {
  imageUrl: string;
  crop: CropRect;
  onChangeCrop: (next: CropRect) => void;
  minCropFrac?: number;
  disabled?: boolean;
  interfaceLang: InterfaceLang;
  previewCallouts?: CustomPlanCallout[];
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

interface PointerPoint {
  x: number;
  y: number;
}

interface TransformState {
  scale: number;
  tx: number;
  ty: number;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

export const ZoomableCropper: React.FC<ZoomableCropperProps> = ({
  imageUrl,
  crop,
  onChangeCrop,
  minCropFrac = MIN_CROP_FRAC,
  disabled = false,
  interfaceLang,
  previewCallouts,
}) => {
  const isEs = interfaceLang === 'es';
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [transform, setTransform] = useState<TransformState>({ scale: 1, tx: 0, ty: 0 });
  const transformRef = useRef<TransformState>(transform);
  transformRef.current = transform;

  const cropRef = useRef<CropRect>(crop);
  cropRef.current = crop;

  const pointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const panStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    scale: number;
    tx: number;
    ty: number;
  } | null>(null);
  const cropDragRef = useRef<{
    handle: DragHandle;
    pointerId: number;
    startX: number;
    startY: number;
    startCrop: CropRect;
    stageWidth: number;
    stageHeight: number;
  } | null>(null);

  // Reset zoom/pan when a brand new source image is loaded
  useEffect(() => {
    setTransform({ scale: 1, tx: 0, ty: 0 });
    pointersRef.current.clear();
    panStartRef.current = null;
    pinchStartRef.current = null;
    cropDragRef.current = null;
  }, [imageUrl]);

  const clampTransform = useCallback((scale: number, tx: number, ty: number): TransformState => {
    const clampedScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
    if (clampedScale <= 1.001) {
      return { scale: 1, tx: 0, ty: 0 };
    }
    const vp = viewportRef.current;
    const width = vp?.clientWidth ?? 400;
    const height = vp?.clientHeight ?? 300;
    const maxTx = ((clampedScale - 1) * width) / 2 + 64;
    const maxTy = ((clampedScale - 1) * height) / 2 + 64;
    return {
      scale: clampedScale,
      tx: Math.min(maxTx, Math.max(-maxTx, tx)),
      ty: Math.min(maxTy, Math.max(-maxTy, ty)),
    };
  }, []);

  const zoomBy = useCallback(
    (delta: number) => {
      const cur = transformRef.current;
      const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(cur.scale + delta).toFixed(2)));
      const ratio = nextScale / cur.scale;
      setTransform(clampTransform(nextScale, cur.tx * ratio, cur.ty * ratio));
    },
    [clampTransform]
  );

  const resetZoom = useCallback(() => {
    setTransform({ scale: 1, tx: 0, ty: 0 });
  }, []);

  /**
   * Snaps the teal crop box cleanly inside the currently visible zoomed viewport,
   * making it effortless to isolate a tiny detail after pinching to 3x-5x.
   */
  const frameVisibleArea = useCallback(() => {
    const vp = viewportRef.current;
    const st = stageRef.current;
    if (!vp || !st) return;

    const vpRect = vp.getBoundingClientRect();
    const stRect = st.getBoundingClientRect();
    if (stRect.width <= 0 || stRect.height <= 0) return;

    const visLeft = Math.max(0, (vpRect.left - stRect.left) / stRect.width);
    const visTop = Math.max(0, (vpRect.top - stRect.top) / stRect.height);
    const visRight = Math.min(1, (vpRect.right - stRect.left) / stRect.width);
    const visBottom = Math.min(1, (vpRect.bottom - stRect.top) / stRect.height);

    const visW = visRight - visLeft;
    const visH = visBottom - visTop;
    if (visW < minCropFrac || visH < minCropFrac) return;

    const padX = visW * 0.08;
    const padY = visH * 0.08;
    const w = Math.max(minCropFrac, visW - padX * 2);
    const h = Math.max(minCropFrac, visH - padY * 2);
    const x = Math.max(0, Math.min(1 - w, visLeft + padX));
    const y = Math.max(0, Math.min(1 - h, visTop + padY));
    onChangeCrop({ x, y, w, h });
  }, [minCropFrac, onChangeCrop]);

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      // Transition cleanly into two-finger pinch-to-zoom; cancel any active handle drag
      cropDragRef.current = null;
      panStartRef.current = null;
      if (pointersRef.current.size === 2) {
        const pts = Array.from(pointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        pinchStartRef.current = {
          dist,
          midX,
          midY,
          scale: transformRef.current.scale,
          tx: transformRef.current.tx,
          ty: transformRef.current.ty,
        };
      }
      return;
    }

    // Single pointer outside crop handles -> pan when zoomed in
    if (!cropDragRef.current) {
      pinchStartRef.current = null;
      panStartRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTx: transformRef.current.tx,
        startTy: transformRef.current.ty,
      };
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 1. Two-finger pinch-to-zoom + pan
    if (pointersRef.current.size >= 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const vp = viewportRef.current;
      const rect = vp?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width / 2 : 0;
      const centerY = rect ? rect.top + rect.height / 2 : 0;

      const start = pinchStartRef.current;
      const rawScale = start.scale * (dist / start.dist);
      const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rawScale));
      const ratio = nextScale / start.scale;

      const startRelX = start.midX - centerX;
      const startRelY = start.midY - centerY;
      const curRelX = midX - centerX;
      const curRelY = midY - centerY;

      const nextTx = curRelX - (startRelX - start.tx) * ratio;
      const nextTy = curRelY - (startRelY - start.ty) * ratio;
      setTransform(clampTransform(nextScale, nextTx, nextTy));
      return;
    }

    // 2. Active crop handle or crop box drag
    const drag = cropDragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      const dx = (e.clientX - drag.startX) / drag.stageWidth;
      const dy = (e.clientY - drag.startY) / drag.stageHeight;
      const sc = drag.startCrop;

      if (drag.handle === 'move') {
        const nx = Math.max(0, Math.min(1 - sc.w, sc.x + dx));
        const ny = Math.max(0, Math.min(1 - sc.h, sc.y + dy));
        onChangeCrop({ x: nx, y: ny, w: sc.w, h: sc.h });
        return;
      }

      let left = sc.x;
      let top = sc.y;
      let right = sc.x + sc.w;
      let bottom = sc.y + sc.h;

      if (drag.handle === 'nw' || drag.handle === 'sw') {
        left = Math.max(0, Math.min(right - minCropFrac, sc.x + dx));
      }
      if (drag.handle === 'ne' || drag.handle === 'se') {
        right = Math.min(1, Math.max(left + minCropFrac, sc.x + sc.w + dx));
      }
      if (drag.handle === 'nw' || drag.handle === 'ne') {
        top = Math.max(0, Math.min(bottom - minCropFrac, sc.y + dy));
      }
      if (drag.handle === 'sw' || drag.handle === 'se') {
        bottom = Math.min(1, Math.max(top + minCropFrac, sc.y + sc.h + dy));
      }

      onChangeCrop({
        x: left,
        y: top,
        w: right - left,
        h: bottom - top,
      });
      return;
    }

    // 3. One-finger pan when zoomed in
    const pan = panStartRef.current;
    if (pan && pan.pointerId === e.pointerId && transformRef.current.scale > 1.001) {
      const dx = e.clientX - pan.startX;
      const dy = e.clientY - pan.startY;
      setTransform(clampTransform(transformRef.current.scale, pan.startTx + dx, pan.startTy + dy));
    }
  };

  const handleViewportPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);

    if (cropDragRef.current && cropDragRef.current.pointerId === e.pointerId) {
      cropDragRef.current = null;
    }

    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    if (pointersRef.current.size === 1) {
      const [remainingId, pt] = Array.from(pointersRef.current.entries())[0];
      panStartRef.current = {
        pointerId: remainingId,
        startX: pt.x,
        startY: pt.y,
        startTx: transformRef.current.tx,
        startTy: transformRef.current.ty,
      };
    } else if (pointersRef.current.size === 0) {
      panStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled || e.deltaY === 0) return;
    e.preventDefault();
    const cur = transformRef.current;
    const zoomFactor = e.deltaY < 0 ? 1.18 : 0.85;
    const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cur.scale * zoomFactor));
    if (Math.abs(nextScale - cur.scale) < 0.001) return;

    const vp = viewportRef.current;
    const rect = vp?.getBoundingClientRect();
    const relX = rect ? e.clientX - (rect.left + rect.width / 2) : 0;
    const relY = rect ? e.clientY - (rect.top + rect.height / 2) : 0;
    const ratio = nextScale / cur.scale;
    const nextTx = relX - (relX - cur.tx) * ratio;
    const nextTy = relY - (relY - cur.ty) * ratio;

    setTransform(clampTransform(nextScale, nextTx, nextTy));
  };

  const startCropDrag = (e: React.PointerEvent, handle: DragHandle) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Allow 2nd finger to initiate pinch-to-zoom smoothly without locking on a handle
    if (pointersRef.current.size >= 1) return;

    // If zoomed in and crop covers almost the entire page, let dragging inside pan the sheet
    if (
      handle === 'move' &&
      transformRef.current.scale > 1.05 &&
      cropRef.current.w >= 0.96 &&
      cropRef.current.h >= 0.96
    ) {
      return;
    }

    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    // Do NOT stopPropagation so viewportRef tracks this pointerId for 2-finger pinch handoff
    cropDragRef.current = {
      handle,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...cropRef.current },
      stageWidth: rect.width,
      stageHeight: rect.height,
    };
  };

  const isZoomed = transform.scale > 1.02;
  // Counter-scale handle sizes so teal corners stay crisp and comfortable to grab up to 5.0x
  const invScale = 1 / transform.scale;

  return (
    <div
      ref={viewportRef}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUpOrCancel}
      onPointerCancel={handleViewportPointerUpOrCancel}
      onPointerLeave={handleViewportPointerUpOrCancel}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      className={`relative w-full h-[42vh] sm:h-[46vh] min-h-[250px] max-h-[460px] rounded-md border border-[#cbd5e1] bg-[#e2e8f0]/80 flex items-center justify-center overflow-hidden select-none [-webkit-touch-callout:none] ${
        isZoomed ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {/* Zoomed & Panned Image + Crop Box Stage */}
      <div
        className="flex items-center justify-center will-change-transform"
        style={{
          transform: `translate3d(${transform.tx}px, ${transform.ty}px, 0) scale(${transform.scale})`,
          transformOrigin: 'center center',
        }}
      >
        <div
          ref={stageRef}
          className="relative inline-block leading-none shadow-sm border border-[#cbd5e1] bg-white"
        >
          <img
            src={imageUrl}
            alt={isEs ? 'Vista previa del plano' : 'Blueprint crop preview'}
            draggable={false}
            className="block max-h-[40vh] sm:max-h-[44vh] max-w-[calc(100vw-3rem)] sm:max-w-[580px] w-auto h-auto pointer-events-none select-none"
          />

          {/* Optional faint preview of existing hotspots when re-cropping a saved scan */}
          {previewCallouts && previewCallouts.length > 0 && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              {previewCallouts.map((c) => {
                const [ymin, xmin, ymax, xmax] = c.box;
                const cx = (xmin + xmax) / 2 / 1000;
                const cy = (ymin + ymax) / 2 / 1000;
                const inside =
                  cx >= crop.x &&
                  cx <= crop.x + crop.w &&
                  cy >= crop.y &&
                  cy <= crop.y + crop.h;
                return (
                  <div
                    key={c.id}
                    className={`absolute border ${
                      inside
                        ? 'border-[#16a34a] bg-[#16a34a]/15'
                        : 'border-[#dc2626]/70 bg-[#dc2626]/10'
                    }`}
                    style={{
                      top: `${ymin / 10}%`,
                      left: `${xmin / 10}%`,
                      height: `${Math.max(0.6, (ymax - ymin) / 10)}%`,
                      width: `${Math.max(0.8, (xmax - xmin) / 10)}%`,
                      borderWidth: `${Math.max(0.5, 1.2 * invScale)}px`,
                    }}
                  />
                );
              })}
            </div>
          )}

          {/* Dimmed outside regions around the crop rectangle */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 bg-[#0f172a]/45"
            style={{ height: `${crop.y * 100}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 bottom-0 bg-[#0f172a]/45"
            style={{ height: `${Math.max(0, (1 - (crop.y + crop.h)) * 100)}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 bg-[#0f172a]/45"
            style={{
              top: `${crop.y * 100}%`,
              height: `${crop.h * 100}%`,
              width: `${crop.x * 100}%`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bg-[#0f172a]/45"
            style={{
              top: `${crop.y * 100}%`,
              height: `${crop.h * 100}%`,
              width: `${Math.max(0, (1 - (crop.x + crop.w)) * 100)}%`,
            }}
          />

          {/* Draggable & Resizable Teal Crop Rectangle */}
          <div
            onPointerDown={(e) => startCropDrag(e, 'move')}
            className="absolute cursor-move"
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.w * 100}%`,
              height: `${crop.h * 100}%`,
              boxShadow: `inset 0 0 0 ${Math.max(0.8, 2 * invScale)}px #0d9488, 0 0 0 ${Math.max(
                0.5,
                1 * invScale
              )}px rgba(255,255,255,0.9)`,
            }}
          >
            {/* Subtle architectural dashed inner guide */}
            <div
              className="pointer-events-none absolute inset-0 border-dashed border-white/75"
              style={{ borderWidth: `${Math.max(0.5, 1 * invScale)}px` }}
            />

            {/* Corner Resize Handles (counter-scaled so touch pads remain 32px on screen up to 5x zoom) */}
            {(
              [
                { key: 'nw', left: '0%', top: '0%', cursor: 'cursor-nwse-resize' },
                { key: 'ne', left: '100%', top: '0%', cursor: 'cursor-nesw-resize' },
                { key: 'sw', left: '0%', top: '100%', cursor: 'cursor-nesw-resize' },
                { key: 'se', left: '100%', top: '100%', cursor: 'cursor-nwse-resize' },
              ] as const
            ).map((h) => (
              <div
                key={h.key}
                onPointerDown={(e) => startCropDrag(e, h.key)}
                style={{
                  left: h.left,
                  top: h.top,
                  transform: `translate(-50%, -50%) scale(${invScale})`,
                }}
                className={`absolute w-8 h-8 flex items-center justify-center ${h.cursor}`}
              >
                <span className="w-3.5 h-3.5 rounded-[2px] bg-white border-2 border-[#0d9488] shadow-sm" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top-Left Contextual "Frame View" Helper when Zoomed In */}
      {isZoomed && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="absolute top-2 left-2 z-10"
        >
          <button
            type="button"
            disabled={disabled}
            onClick={frameVisibleArea}
            className="min-h-[32px] px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#0d9488] bg-white/95 text-[#0f766e] font-mono-tech text-[11px] font-bold shadow-sm hover:bg-[#f0fdfa] active:scale-[0.97] transition"
          >
            <Focus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isEs ? 'Enmarcar vista' : 'Crop to view'}</span>
          </button>
        </div>
      )}

      {/* Compact Floating CAD Zoom Controls (1.0x to 5.0x) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        aria-label={isEs ? 'Controles de zoom del recorte' : 'Cropper zoom controls'}
        className="absolute bottom-2 right-2 z-10 flex items-center gap-0.5 rounded-md border border-[#cbd5e1] bg-white/95 p-0.5 shadow-md backdrop-blur-xs"
      >
        <button
          type="button"
          disabled={disabled || transform.scale <= MIN_ZOOM + 0.01}
          onClick={() => zoomBy(-0.5)}
          aria-label={isEs ? 'Alejar vista previa' : 'Zoom out crop preview'}
          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded text-[#334155] hover:bg-[#f1f5f9] hover:text-[#0f172a] disabled:opacity-35 active:scale-[0.96] transition"
        >
          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <span className="font-mono-tech text-[11px] font-bold text-[#0f172a] px-1 min-w-[34px] text-center">
          {transform.scale.toFixed(1)}×
        </span>

        <button
          type="button"
          disabled={disabled || transform.scale >= MAX_ZOOM - 0.01}
          onClick={() => zoomBy(0.5)}
          aria-label={isEs ? 'Acercar vista previa' : 'Zoom in crop preview'}
          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded text-[#334155] hover:bg-[#f1f5f9] hover:text-[#0f172a] disabled:opacity-35 active:scale-[0.96] transition"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={disabled || !isZoomed}
          onClick={resetZoom}
          aria-label={isEs ? 'Restablecer zoom' : 'Reset zoom'}
          title={isEs ? 'Ajustar a pantalla' : 'Reset zoom'}
          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded border-l border-[#e2e8f0] text-[#0284c7] hover:bg-[#f1f5f9] disabled:text-[#cbd5e1] active:scale-[0.96] transition"
        >
          <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
