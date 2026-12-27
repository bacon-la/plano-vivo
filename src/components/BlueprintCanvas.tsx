import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  formatCallout,
  getTargetTerm,
  type BlueprintHotspot,
  type BlueprintLevel,
  type GameMode,
  type LearningDirection,
  type RegionCode,
} from '../data/blueprints';

export interface CanvasFeedback {
  type: 'correct' | 'wrong';
  tappedId: string;
  targetId: string;
  pointsDelta?: number;
  timeDelta?: number;
  nonce: number;
}

interface BlueprintCanvasProps {
  level: BlueprintLevel;
  mode: GameMode;
  direction: LearningDirection;
  region: RegionCode;
  foundIds: Set<string>;
  aimedId: string | null;
  flashTargetId: string | null;
  wrongTapId: string | null;
  lastCorrectId: string | null;
  feedback: CanvasFeedback | null;
  missedCounts: Record<string, number>;
  disabled?: boolean;
  showZoomControls?: boolean;
  pointWord?: string;
  wrongLabel?: string;
  onPreviewHotspot: (hotspot: BlueprintHotspot) => void;
  onConfirmHotspot: (hotspot: BlueprintHotspot) => void;
  onInspectRevealed?: (hotspot: BlueprintHotspot) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;
const HOLD_DURATION_MS = 600;
const INSPECT_HOLD_DURATION_MS = 450;
const DRAG_CANCEL_THRESHOLD_PX = 8;

interface PointerPoint {
  x: number;
  y: number;
}

interface TransformState {
  scale: number;
  tx: number;
  ty: number;
}

export const BlueprintCanvas: React.FC<BlueprintCanvasProps> = ({
  level,
  mode,
  direction,
  region,
  foundIds,
  aimedId,
  flashTargetId,
  wrongTapId,
  lastCorrectId,
  feedback,
  missedCounts,
  disabled = false,
  showZoomControls = true,
  pointWord = 'Punto',
  wrongLabel = 'ERROR',
  onPreviewHotspot,
  onConfirmHotspot,
  onInspectRevealed,
}) => {
  const { viewBoxWidth: vw, viewBoxHeight: vh } = level;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState<TransformState>({ scale: 1, tx: 0, ty: 0 });
  const transformRef = useRef<TransformState>(transform);
  transformRef.current = transform;

  // Press-and-hold radial progress state (0..1)
  const [holdingId, setHoldingId] = useState<string | null>(null);
  const [holdingKind, setHoldingKind] = useState<'confirm' | 'inspect' | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);

  const pointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const panStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
    moved: boolean;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    scale: number;
    tx: number;
    ty: number;
  } | null>(null);

  const holdStateRef = useRef<{
    kind: 'confirm' | 'inspect' | 'study-tap';
    hotspot: BlueprintHotspot;
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    rafId: number | null;
    completed: boolean;
  } | null>(null);

  const clampTransform = useCallback((scale: number, tx: number, ty: number): TransformState => {
    const clampedScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
    if (clampedScale <= 1.001) {
      return { scale: 1, tx: 0, ty: 0 };
    }
    const el = containerRef.current;
    const width = el?.clientWidth ?? 400;
    const height = el?.clientHeight ?? 300;
    const maxTx = ((clampedScale - 1) * width) / 2 + 24;
    const maxTy = ((clampedScale - 1) * height) / 2 + 24;
    return {
      scale: clampedScale,
      tx: Math.min(maxTx, Math.max(-maxTx, tx)),
      ty: Math.min(maxTy, Math.max(-maxTy, ty)),
    };
  }, []);

  const cancelHold = useCallback(() => {
    const active = holdStateRef.current;
    if (active?.rafId != null) {
      window.cancelAnimationFrame(active.rafId);
    }
    holdStateRef.current = null;
    setHoldingId(null);
    setHoldingKind(null);
    setHoldProgress(0);
  }, []);

  // Reset zoom/pan and any active hold when switching blueprints
  useEffect(() => {
    cancelHold();
    setTransform({ scale: 1, tx: 0, ty: 0 });
  }, [level.id, cancelHold]);

  useEffect(() => {
    return () => cancelHold();
  }, [cancelHold]);

  const zoomBy = useCallback(
    (delta: number) => {
      cancelHold();
      const cur = transformRef.current;
      const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(cur.scale + delta).toFixed(2)));
      const ratio = nextScale / cur.scale;
      setTransform(clampTransform(nextScale, cur.tx * ratio, cur.ty * ratio));
    },
    [cancelHold, clampTransform]
  );

  const resetZoom = useCallback(() => {
    cancelHold();
    setTransform({ scale: 1, tx: 0, ty: 0 });
  }, [cancelHold]);

  // Container-level pointer handlers for pinch-to-zoom and one-finger pan
  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore non-primary mouse buttons
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      // Transition cleanly into two-finger pinch zoom; cancel any hotspot hold without penalty
      cancelHold();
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
    } else if (pointersRef.current.size === 1) {
      pinchStartRef.current = null;
      panStartRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTx: transformRef.current.tx,
        startTy: transformRef.current.ty,
        moved: false,
      };
    }
  };

  const handleContainerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 1. Active two-finger pinch-to-zoom
    if (pointersRef.current.size >= 2 && pinchStartRef.current) {
      cancelHold();
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const el = containerRef.current;
      const rect = el?.getBoundingClientRect();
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

    // 2. Single pointer movement: cancel hold if dragged away, pan if zoomed in
    const hold = holdStateRef.current;
    if (hold && hold.pointerId === e.pointerId) {
      const distMoved = Math.hypot(e.clientX - hold.startX, e.clientY - hold.startY);
      if (distMoved > DRAG_CANCEL_THRESHOLD_PX) {
        cancelHold();
      }
    }

    const pan = panStartRef.current;
    if (pan && pan.pointerId === e.pointerId && pointersRef.current.size === 1) {
      const dx = e.clientX - pan.startX;
      const dy = e.clientY - pan.startY;
      if (Math.hypot(dx, dy) > DRAG_CANCEL_THRESHOLD_PX) {
        pan.moved = true;
      }
      if (transformRef.current.scale > 1.001 && pan.moved) {
        setTransform(clampTransform(transformRef.current.scale, pan.startTx + dx, pan.startTy + dy));
      }
    }
  };

  const handleContainerPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);

    const hold = holdStateRef.current;
    if (hold && hold.pointerId === e.pointerId) {
      const isCleanPointerUp = e.type === 'pointerup';
      const wasQuickTapInStudy =
        isCleanPointerUp &&
        hold.kind === 'study-tap' &&
        mode === 'estudio' &&
        !hold.completed &&
        Math.hypot(e.clientX - hold.startX, e.clientY - hold.startY) <= DRAG_CANCEL_THRESHOLD_PX;
      const tappedHotspot = hold.hotspot;
      cancelHold();
      if (wasQuickTapInStudy) {
        onConfirmHotspot(tappedHotspot);
      }
    }

    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    if (pointersRef.current.size === 1) {
      // Smooth handoff if one finger lifts after pinch
      const [remainingId, pt] = Array.from(pointersRef.current.entries())[0];
      panStartRef.current = {
        pointerId: remainingId,
        startX: pt.x,
        startY: pt.y,
        startTx: transformRef.current.tx,
        startTy: transformRef.current.ty,
        moved: true,
      };
    } else if (pointersRef.current.size === 0) {
      panStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // Allow smooth desktop trackpad / scroll-wheel zoom
    if (e.deltaY === 0) return;
    cancelHold();
    const cur = transformRef.current;
    const zoomFactor = e.deltaY < 0 ? 1.14 : 0.88;
    const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cur.scale * zoomFactor));
    if (Math.abs(nextScale - cur.scale) < 0.001) return;

    const el = containerRef.current;
    const rect = el?.getBoundingClientRect();
    const relX = rect ? e.clientX - (rect.left + rect.width / 2) : 0;
    const relY = rect ? e.clientY - (rect.top + rect.height / 2) : 0;
    const ratio = nextScale / cur.scale;
    const nextTx = relX - (relX - cur.tx) * ratio;
    const nextTy = relY - (relY - cur.ty) * ratio;

    setTransform(clampTransform(nextScale, nextTx, nextTy));
  };

  // Hotspot pointer down: Study single-tap, Quiz revealed 450ms long-press inspect, or Quiz 2-step preview + 600ms confirm
  const handleHotspotPointerDown = (
    e: React.PointerEvent<SVGGElement>,
    hotspot: BlueprintHotspot
  ) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // If already pinching with 2 fingers, ignore hotspot
    if (pointersRef.current.size >= 1) return;

    cancelHold();

    // Study mode: single tap opens Flashcard modal immediately on clean pointerup (ignored if dragged > 8px)
    if (mode === 'estudio') {
      holdStateRef.current = {
        kind: 'study-tap',
        hotspot,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
        rafId: null,
        completed: false,
      };
      return;
    }

    // Quiz mode on already-revealed green hotspot: ignore quick taps; require ~450ms long press to inspect
    if (mode === 'identificar' && foundIds.has(hotspot.id)) {
      if (!onInspectRevealed) return;
      const startTime = performance.now();
      const state = {
        kind: 'inspect' as const,
        hotspot,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime,
        rafId: null as number | null,
        completed: false,
      };
      holdStateRef.current = state;
      setHoldingId(hotspot.id);
      setHoldingKind('inspect');
      setHoldProgress(0);

      const tick = (now: number) => {
        const current = holdStateRef.current;
        if (!current || current !== state) return;
        const elapsed = now - current.startTime;
        const pct = Math.min(1, elapsed / INSPECT_HOLD_DURATION_MS);
        setHoldProgress(pct);
        if (pct >= 1) {
          current.completed = true;
          pointersRef.current.clear();
          panStartRef.current = null;
          pinchStartRef.current = null;
          cancelHold();
          onInspectRevealed(hotspot);
          return;
        }
        current.rafId = window.requestAnimationFrame(tick);
      };
      state.rafId = window.requestAnimationFrame(tick);
      return;
    }

    // Step 1: Immediately aim / highlight preview without submitting
    onPreviewHotspot(hotspot);

    // Step 2: Start 600ms press-and-hold radial confirmation ring
    const startTime = performance.now();
    const state = {
      kind: 'confirm' as const,
      hotspot,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime,
      rafId: null as number | null,
      completed: false,
    };
    holdStateRef.current = state;
    setHoldingId(hotspot.id);
    setHoldingKind('confirm');
    setHoldProgress(0);

    const tick = (now: number) => {
      const current = holdStateRef.current;
      if (!current || current !== state) return;
      const elapsed = now - current.startTime;
      const pct = Math.min(1, elapsed / HOLD_DURATION_MS);
      setHoldProgress(pct);
      if (pct >= 1) {
        current.completed = true;
        pointersRef.current.clear();
        panStartRef.current = null;
        pinchStartRef.current = null;
        cancelHold();
        onConfirmHotspot(hotspot);
        return;
      }
      current.rafId = window.requestAnimationFrame(tick);
    };
    state.rafId = window.requestAnimationFrame(tick);
  };

  const handleHotspotKeyDown = (e: React.KeyboardEvent, hotspot: BlueprintHotspot) => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (mode === 'estudio') {
        onConfirmHotspot(hotspot);
        return;
      }
      if (mode === 'identificar' && foundIds.has(hotspot.id) && onInspectRevealed) {
        onInspectRevealed(hotspot);
        return;
      }
      if (aimedId === hotspot.id) {
        onConfirmHotspot(hotspot);
      } else {
        onPreviewHotspot(hotspot);
      }
    }
  };

  const uiScale = 1 / Math.pow(transform.scale, 0.45);
  const hitScale = 1 / Math.pow(transform.scale, 0.35);

  const getCoords = (h: BlueprintHotspot) => ({
    cx: (h.xPct / 100) * vw,
    cy: (h.yPct / 100) * vh,
    hitR: Math.max((h.hitRadiusPct / 100) * vw, 62) * hitScale,
  });

  const feedbackHotspot = feedback
    ? level.hotspots.find((h) => h.id === feedback.tappedId) ?? null
    : null;
  const feedbackCoords = feedbackHotspot ? getCoords(feedbackHotspot) : null;

  const aimedHotspot = aimedId
    ? level.hotspots.find((h) => h.id === aimedId) ?? null
    : null;
  const aimedCoords = aimedHotspot ? getCoords(aimedHotspot) : null;

  const isZoomed = transform.scale > 1.02;

  return (
    <div
      ref={containerRef}
      onPointerDown={handleContainerPointerDown}
      onPointerMove={handleContainerPointerMove}
      onPointerUp={handleContainerPointerUpOrCancel}
      onPointerCancel={handleContainerPointerUpOrCancel}
      onPointerLeave={handleContainerPointerUpOrCancel}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      className={`relative flex-1 min-h-0 w-full bg-white md:cad-paper-bg overflow-hidden flex items-center justify-center px-0 py-0 mx-0 border-x-0 rounded-none md:p-3 lg:p-4 select-none [-webkit-touch-callout:none] ${
        isZoomed ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {/* Slim Top & Bottom Blueprint Grid Accent Strips (Mobile Full-Bleed Only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-2 cad-grid-strip border-b border-[#cbd5e1]/80 z-[1] md:hidden"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2 cad-grid-strip border-t border-[#cbd5e1]/80 z-[1] md:hidden"
      />

      {/* Zoomable & Pannable CAD Sheet Stage */}
      <div
        className="w-full h-full flex items-center justify-center will-change-transform"
        style={{
          transform: `translate3d(${transform.tx}px, ${transform.ty}px, 0) scale(${transform.scale})`,
          transformOrigin: 'center center',
        }}
      >
        <svg
          viewBox={`0 0 ${vw} ${vh}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${level.title} — ${level.subtitle}`}
          className="w-full h-full md:max-w-6xl select-none shadow-none md:drop-shadow-[0_1px_4px_rgba(15,23,42,0.06)]"
        >
          <defs>
            <pattern id={`cad-grid-${level.id}`} width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="0.8"
                strokeOpacity="0.9"
              />
            </pattern>
            <filter id="cad-teal-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#14b8a6" floodOpacity="0.6" />
            </filter>
            <filter id="cad-green-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#16a34a" floodOpacity="0.45" />
            </filter>
            <filter id="cad-amber-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="4.5" floodColor="#f59e0b" floodOpacity="0.65" />
            </filter>
          </defs>

          {/* Mobile Full-Bleed Pure White Drafting Surface (Zero Side Borders) */}
          <rect
            x="0"
            y="0"
            width={vw}
            height={vh}
            fill="#ffffff"
            className="md:hidden"
          />

          {/* Desktop Architectural Drawing Sheet Border & Corner Marks */}
          <g className="hidden md:block">
            <rect
              x="10"
              y="10"
              width={vw - 20}
              height={vh - 20}
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="2"
            />
            <rect
              x="16"
              y="16"
              width={vw - 32}
              height={vh - 32}
              fill={`url(#cad-grid-${level.id})`}
              stroke="#cbd5e1"
              strokeWidth="1"
            />
            <g stroke="#0f172a" strokeWidth="1.5" fill="none">
              <path d="M 24 38 V 24 H 38" />
              <path d={`M ${vw - 38} 24 H ${vw - 24} V 38`} />
              <path d={`M 24 ${vh - 38} V ${vh - 24} H 38`} />
              <path d={`M ${vw - 38} ${vh - 24} H ${vw - 24} V ${vh - 38}`} />
            </g>
          </g>

          {/* Sheet Title-Block Callout */}
          <g className="font-mono-tech" fill="#334155" fontSize="11.5" fontWeight="700">
            <text x="36" y="40">
              {level.sheetNumber} · {level.title.toUpperCase()} · {level.scaleLabel}
            </text>
          </g>

          {/* Base Structural CAD Linework */}
          <g aria-hidden="true">
            {level.basePaths.map((p, idx) => (
              <path
                key={`base-${idx}`}
                d={p.d}
                fill={p.fill ?? 'none'}
                fillOpacity={p.fillOpacity ?? 1}
                stroke={p.stroke ?? '#0f172a'}
                strokeWidth={p.strokeWidth ?? 2}
                strokeDasharray={p.strokeDasharray}
                strokeLinecap={p.strokeLinecap ?? 'round'}
                strokeLinejoin={p.strokeLinejoin ?? 'round'}
                opacity={p.opacity ?? 1}
              />
            ))}
          </g>

          {/* Architectural Hatching & Technical Details */}
          <g aria-hidden="true">
            {level.detailPaths.map((p, idx) => (
              <path
                key={`detail-${idx}`}
                d={p.d}
                fill={p.fill ?? 'none'}
                fillOpacity={p.fillOpacity ?? 1}
                stroke={p.stroke ?? '#475569'}
                strokeWidth={p.strokeWidth ?? 1.3}
                strokeDasharray={p.strokeDasharray}
                strokeLinecap={p.strokeLinecap ?? 'round'}
                strokeLinejoin={p.strokeLinejoin ?? 'round'}
                opacity={p.opacity ?? 0.95}
              />
            ))}
          </g>

          {/* Dimension Witness Lines */}
          <g aria-hidden="true" className="font-mono-tech" fontSize="11" fill="#475569">
            {level.dimensions.map((dim, idx) => {
              const isVertical = Math.abs(dim.x1 - dim.x2) < 2;
              const mx = (dim.x1 + dim.x2) / 2;
              const my = (dim.y1 + dim.y2) / 2;
              return (
                <g key={`dim-${idx}`}>
                  <line
                    x1={dim.x1}
                    y1={dim.y1}
                    x2={dim.x2}
                    y2={dim.y2}
                    stroke="#94a3b8"
                    strokeWidth="1.1"
                  />
                  {isVertical ? (
                    <>
                      <line x1={dim.x1 - 5} y1={dim.y1} x2={dim.x1 + 5} y2={dim.y1} stroke="#64748b" strokeWidth="1.2" />
                      <line x1={dim.x2 - 5} y1={dim.y2} x2={dim.x2 + 5} y2={dim.y2} stroke="#64748b" strokeWidth="1.2" />
                      <text
                        x={mx - 8}
                        y={my}
                        textAnchor="middle"
                        transform={`rotate(-90 ${mx - 8} ${my})`}
                      >
                        {dim.label}
                      </text>
                    </>
                  ) : (
                    <>
                      <line x1={dim.x1} y1={dim.y1 - 5} x2={dim.x1} y2={dim.y1 + 5} stroke="#64748b" strokeWidth="1.2" />
                      <line x1={dim.x2} y1={dim.y2 - 5} x2={dim.x2} y2={dim.y2 + 5} stroke="#64748b" strokeWidth="1.2" />
                      <text x={mx} y={my - 6} textAnchor="middle">
                        {dim.label}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </g>

          {/* Static Architectural Notes */}
          <g aria-hidden="true" className="font-mono-tech" fontSize="11" fill="#475569">
            {level.annotations.map((note, idx) => (
              <text key={`note-${idx}`} x={note.x} y={note.y} textAnchor={note.anchor ?? 'start'}>
                {note.text}
              </text>
            ))}
          </g>

          {/* Highlight Geometry Layer (Aimed Teal, Found/Correct Green, Target Amber Flash, Wrong Red) */}
          <g aria-hidden="true">
            {level.hotspots.map((hotspot) => {
              const isAimed = aimedId === hotspot.id;
              const isFound = mode === 'identificar' && foundIds.has(hotspot.id);
              const isCorrectFlash = lastCorrectId === hotspot.id;
              const isAmberFlash = flashTargetId === hotspot.id;
              const isWrong = wrongTapId === hotspot.id;

              if (!isAimed && !isFound && !isCorrectFlash && !isAmberFlash && !isWrong) return null;

              const strokeColor = isAmberFlash
                ? '#f59e0b'
                : isWrong
                  ? '#dc2626'
                  : isCorrectFlash || (isFound && !isAimed)
                    ? '#16a34a'
                    : '#0d9488';

              const fillColor = isAmberFlash
                ? '#f59e0b'
                : isWrong
                  ? '#dc2626'
                  : isCorrectFlash || (isFound && !isAimed)
                    ? '#16a34a'
                    : '#14b8a6';

              const fillAlpha =
                isAimed || isCorrectFlash || isAmberFlash
                  ? 0.24
                  : isFound
                    ? 0.14
                    : 0.2;

              return (
                <g
                  key={`hl-${hotspot.id}`}
                  className={isAmberFlash ? 'animate-amber-flash' : undefined}
                  filter={
                    isAmberFlash
                      ? 'url(#cad-amber-glow)'
                      : isCorrectFlash
                        ? 'url(#cad-green-glow)'
                        : isAimed
                          ? 'url(#cad-teal-glow)'
                          : undefined
                  }
                >
                  {hotspot.highlightFillPaths?.map((d, i) => (
                    <path key={`hf-${i}`} d={d} fill={fillColor} fillOpacity={fillAlpha} stroke="none" />
                  ))}
                  {hotspot.highlightPaths.map((d, i) => (
                    <path
                      key={`hs-${i}`}
                      d={d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isAmberFlash || isAimed || isCorrectFlash ? 4.4 : 2.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={isFound && !isCorrectFlash && !isAimed ? 0.78 : 1}
                    />
                  ))}
                </g>
              );
            })}
          </g>

          {/* Interactive Hotspot Targets */}
          <g>
            {level.hotspots.map((hotspot) => {
              const { cx, cy, hitR } = getCoords(hotspot);
              const isAimed = aimedId === hotspot.id;
              const isConfirmHolding = holdingId === hotspot.id && holdingKind === 'confirm';
              const isInspectHolding = holdingId === hotspot.id && holdingKind === 'inspect';
              const isFound = mode === 'identificar' && foundIds.has(hotspot.id);
              const isCorrectFlash = lastCorrectId === hotspot.id;
              const isAmberFlash = flashTargetId === hotspot.id;
              const isWrong = wrongTapId === hotspot.id;
              const hasMissHistory = (missedCounts[hotspot.id] ?? 0) > 0 && mode === 'estudio';

              const nodeStroke = isAmberFlash
                ? '#d97706'
                : isWrong
                  ? '#dc2626'
                  : isCorrectFlash
                    ? '#16a34a'
                    : isAimed
                      ? '#0d9488'
                      : isFound
                        ? isInspectHolding
                          ? '#059669'
                          : '#16a34a'
                        : '#0f172a';

              const nodeFill = isAmberFlash
                ? '#f59e0b'
                : isWrong
                  ? '#dc2626'
                  : isCorrectFlash
                    ? '#16a34a'
                    : isAimed
                      ? '#0d9488'
                      : isFound
                        ? isInspectHolding
                          ? '#bbf7d0'
                          : '#dcfce7'
                        : '#ffffff';

              const labelTextColor =
                isAmberFlash || isWrong || isCorrectFlash || isAimed
                  ? '#ffffff'
                  : isFound
                    ? '#15803d'
                    : '#0f172a';

              const ringR = 27 * uiScale;
              const ringCirc = 2 * Math.PI * ringR;
              const ringOffset = ringCirc * (1 - holdProgress);

              const inspectScaleTransform = isInspectHolding
                ? `translate(${cx} ${cy}) scale(1.07) translate(${-cx} ${-cy})`
                : undefined;

              return (
                <g
                  key={hotspot.id}
                  role="button"
                  tabIndex={disabled ? -1 : 0}
                  aria-label={
                    mode === 'estudio' || isFound
                      ? direction === 'bilingual' || direction === 'plan-reading'
                        ? getTargetTerm(hotspot, direction, region)
                        : `${getTargetTerm(hotspot, direction, region)} (${
                            direction === 'es-en' ? formatCallout(hotspot, region) : hotspot.english
                          })`
                      : `${pointWord} ${hotspot.code}`
                  }
                  onPointerDown={(e) => handleHotspotPointerDown(e, hotspot)}
                  onKeyDown={(e) => handleHotspotKeyDown(e, hotspot)}
                  onContextMenu={(e) => e.preventDefault()}
                  transform={inspectScaleTransform}
                  className={`${disabled ? 'cursor-default' : 'cursor-pointer'} outline-none group`}
                >
                  {/* Invisible generous hit region along the architectural member (unrevealed / study only) */}
                  {!isFound &&
                    hotspot.highlightPaths.map((d, i) => (
                      <path
                        key={`hit-path-${i}`}
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={34 * hitScale}
                        strokeLinecap="round"
                      />
                    ))}

                  {/* Generous thumb-friendly circular touch target (tighter on already-found nodes) */}
                  <circle cx={cx} cy={cy} r={isFound ? 28 * uiScale : hitR} fill="transparent" />

                  {/* Pulsing Preview / Aim Ring (Teal) */}
                  {isAimed && !isConfirmHolding && !isFound && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={27 * uiScale}
                      fill="none"
                      stroke="#14b8a6"
                      strokeWidth={2.4 * uiScale}
                      className="animate-aim-pulse"
                    />
                  )}

                  {/* 600ms Press-and-Hold Radial Progress Ring (Teal) or 450ms Inspect Ring (Emerald) */}
                  {(isConfirmHolding || isInspectHolding) && (
                    <g aria-hidden="true">
                      <circle
                        cx={cx}
                        cy={cy}
                        r={ringR}
                        fill="none"
                        stroke={isInspectHolding ? '#bbf7d0' : '#e2e8f0'}
                        strokeWidth={5 * uiScale}
                      />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={ringR}
                        fill="none"
                        stroke={isInspectHolding ? '#059669' : '#0d9488'}
                        strokeWidth={4 * uiScale}
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                        transform={`rotate(-90 ${cx} ${cy})`}
                      />
                    </g>
                  )}

                  {/* Outer CAD reticle ring */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={(isAmberFlash || isAimed || isCorrectFlash ? 22 : 19) * uiScale}
                    fill="none"
                    stroke={nodeStroke}
                    strokeWidth={(isAmberFlash || isAimed ? 2 : 1.2) * uiScale}
                    strokeDasharray={isAmberFlash || isAimed || isFound ? undefined : '4 3'}
                    opacity={
                      isAmberFlash || isAimed || isCorrectFlash
                        ? 0.95
                        : isFound
                          ? 0.78
                          : 0.55
                    }
                    className={
                      isAmberFlash
                        ? 'animate-amber-flash'
                        : isCorrectFlash
                          ? 'animate-cad-pop'
                          : 'transition-opacity duration-150 group-hover:opacity-100'
                    }
                  />

                  {/* Architectural crosshair ticks */}
                  <g
                    stroke={nodeStroke}
                    strokeWidth={1.3 * uiScale}
                    opacity={isAimed || isAmberFlash ? 0.95 : 0.6}
                  >
                    <line x1={cx - 24 * uiScale} y1={cy} x2={cx - 16 * uiScale} y2={cy} />
                    <line x1={cx + 16 * uiScale} y1={cy} x2={cx + 24 * uiScale} y2={cy} />
                    <line x1={cx} y1={cy - 24 * uiScale} x2={cx} y2={cy - 16 * uiScale} />
                    <line x1={cx} y1={cy + 16 * uiScale} x2={cx} y2={cy + 24 * uiScale} />
                  </g>

                  {/* Central Node Marker */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={13.5 * uiScale}
                    fill={nodeFill}
                    stroke={nodeStroke}
                    strokeWidth={2.2 * uiScale}
                    className={isWrong ? 'animate-subtle-shake' : undefined}
                  />

                  {/* Inner Symbol */}
                  {isFound && mode === 'identificar' && !isAimed ? (
                    <path
                      d={`M ${cx - 5 * uiScale} ${cy} L ${cx - 1.5 * uiScale} ${cy + 3.8 * uiScale} L ${cx + 5.5 * uiScale} ${cy - 4.2 * uiScale}`}
                      fill="none"
                      stroke={isCorrectFlash ? '#ffffff' : '#16a34a'}
                      strokeWidth={2.4 * uiScale}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : mode === 'estudio' || isAimed ? (
                    <text
                      x={cx}
                      y={cy + 3.8 * uiScale}
                      textAnchor="middle"
                      className="font-mono-tech font-bold"
                      fontSize={10.5 * uiScale}
                      fill={labelTextColor}
                    >
                      {hotspot.code}
                    </text>
                  ) : (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={3.8 * uiScale}
                      fill={
                        isAmberFlash || isCorrectFlash || isWrong
                          ? '#ffffff'
                          : '#0f172a'
                      }
                    />
                  )}

                  {/* Missed-history corner dot in Estudio mode */}
                  {hasMissHistory && !isAimed && (
                    <circle
                      cx={cx + 12 * uiScale}
                      cy={cy - 12 * uiScale}
                      r={4 * uiScale}
                      fill="#f59e0b"
                      stroke="#ffffff"
                      strokeWidth={1.5 * uiScale}
                    />
                  )}
                </g>
              );
            })}
          </g>

          {/* Floating Aim / Preview Pointer Tag (Teal) */}
          {aimedHotspot && aimedCoords && !feedback && (
            (() => {
              const label =
                mode === 'estudio'
                  ? getTargetTerm(aimedHotspot, direction, region)
                  : `${pointWord} ${aimedHotspot.code}`;
              const estWidth = Math.max(88, label.length * 7.8 + 24) * uiScale;
              const tagH = 26 * uiScale;
              const placeBelow = aimedCoords.cy < 95;
              const ty = placeBelow
                ? aimedCoords.cy + 38 * uiScale
                : aimedCoords.cy - 40 * uiScale;
              const clampedX = Math.min(
                vw - estWidth / 2 - 16,
                Math.max(estWidth / 2 + 16, aimedCoords.cx)
              );

              return (
                <g
                  className="pointer-events-none"
                  transform={`translate(${clampedX}, ${ty})`}
                >
                  <rect
                    x={-estWidth / 2}
                    y={-tagH / 2}
                    width={estWidth}
                    height={tagH}
                    rx={4 * uiScale}
                    fill="#0f172a"
                    stroke="#0d9488"
                    strokeWidth={1.8 * uiScale}
                  />
                  <text
                    x="0"
                    y={4 * uiScale}
                    textAnchor="middle"
                    className="font-mono-tech font-bold"
                    fontSize={11.5 * uiScale}
                    fill="#ffffff"
                  >
                    {label}
                  </text>
                </g>
              );
            })()
          )}

          {/* Floating Score / Time Delta Callout directly at confirmed point */}
          {feedback && feedbackCoords && (
            <g
              key={feedback.nonce}
              className="pointer-events-none animate-cad-pop"
              transform={`translate(${feedbackCoords.cx}, ${Math.max(48, feedbackCoords.cy - 36 * uiScale)})`}
            >
              <rect
                x={-40 * uiScale}
                y={-14 * uiScale}
                width={80 * uiScale}
                height={25 * uiScale}
                rx={4 * uiScale}
                fill={feedback.type === 'correct' ? '#16a34a' : '#dc2626'}
              />
              <text
                x="0"
                y={3 * uiScale}
                textAnchor="middle"
                className="font-mono-tech font-bold"
                fontSize={12 * uiScale}
                fill="#ffffff"
              >
                {feedback.type === 'correct'
                  ? feedback.pointsDelta !== undefined
                    ? `+${feedback.pointsDelta}`
                    : '✓'
                  : feedback.timeDelta
                    ? `${feedback.timeDelta}s`
                    : wrongLabel}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Slim Low-Profile Floating Zoom Pill (CAD Paper Style, optional) */}
      {showZoomControls && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          aria-label="Controles de zoom del plano"
          className="absolute bottom-2.5 right-2.5 md:bottom-3.5 md:right-3.5 z-10 inline-flex h-8 sm:h-9 items-center gap-0.5 rounded-full border border-[#cbd5e1]/90 bg-white/90 px-1.5 py-0.5 shadow-xs backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => zoomBy(-0.5)}
            disabled={transform.scale <= MIN_ZOOM + 0.01}
            aria-label="Alejar plano"
            title="Alejar"
            className="h-7 w-7 sm:h-7.5 sm:w-7.5 flex items-center justify-center rounded-full text-[#334155] hover:bg-[#f1f5f9] hover:text-[#0f172a] disabled:opacity-35 disabled:hover:bg-transparent active:scale-[0.95] transition"
          >
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <span
            aria-live="polite"
            className="font-mono-tech text-[10px] sm:text-[11px] font-bold text-[#0f172a] px-1 min-w-[30px] text-center select-none tabular-nums"
          >
            {transform.scale.toFixed(1)}×
          </span>

          <button
            type="button"
            onClick={() => zoomBy(0.5)}
            disabled={transform.scale >= MAX_ZOOM - 0.01}
            aria-label="Acercar plano"
            title="Acercar"
            className="h-7 w-7 sm:h-7.5 sm:w-7.5 flex items-center justify-center rounded-full text-[#334155] hover:bg-[#f1f5f9] hover:text-[#0f172a] disabled:opacity-35 disabled:hover:bg-transparent active:scale-[0.95] transition"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={resetZoom}
            disabled={!isZoomed}
            aria-label="Restablecer zoom y encuadre"
            title="Ajustar a pantalla"
            className="h-7 w-7 sm:h-7.5 sm:w-7.5 flex items-center justify-center rounded-full border-l border-[#e2e8f0] pl-0.5 text-[#0284c7] hover:bg-[#f1f5f9] disabled:text-[#cbd5e1] disabled:hover:bg-transparent active:scale-[0.95] transition"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
