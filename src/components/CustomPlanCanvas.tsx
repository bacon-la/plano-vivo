import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  formatCallout,
  getTargetTerm,
  type GameMode,
  type InterfaceLang,
  type LearningDirection,
  type RegionCode,
} from '../data/blueprints';
import type { CustomPlanCallout, CustomPlanDeck } from '../utils/customPlansDb';
import type { CanvasFeedback } from './BlueprintCanvas';

interface CustomPlanCanvasProps {
  plan: CustomPlanDeck;
  mode: Extract<GameMode, 'identificar' | 'estudio'>;
  direction: LearningDirection;
  interfaceLang: InterfaceLang;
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
  labelWord?: string;
  wrongLabel?: string;
  onPreviewCallout: (callout: CustomPlanCallout) => void;
  onConfirmCallout: (callout: CustomPlanCallout) => void;
  onInspectRevealed?: (callout: CustomPlanCallout) => void;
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

const CHAR_WIDTH_FACTOR = 0.56;
const REVEAL_LINE_HEIGHT = 1.14;

function wrapTextToLines(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const limit = Math.max(4, Math.floor(maxCharsPerLine));
  const lines: string[] = [];
  let current = '';

  const pushLongWord = (word: string) => {
    let rem = word;
    while (rem.length > limit) {
      lines.push(`${rem.slice(0, Math.max(1, limit - 1))}-`);
      rem = rem.slice(Math.max(1, limit - 1));
    }
    current = rem;
  };

  for (const word of words) {
    if (!current) {
      if (word.length <= limit) {
        current = word;
      } else {
        pushLongWord(word);
      }
    } else if (current.length + 1 + word.length <= limit) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (word.length <= limit) {
        current = word;
      } else {
        pushLongWord(word);
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface SingleRevealLayout {
  stacked: false;
  lines: string[];
  fontSize: number;
  lineHeightPx: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

interface StackedRevealLayout {
  stacked: true;
  enLines: string[];
  esLines: string[];
  fontSize: number;
  lineHeightPx: number;
  groupGap: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

type RevealLayout = SingleRevealLayout | StackedRevealLayout;

function computeRevealLayout(
  r: { x: number; y: number; w: number; h: number; cx: number; cy: number },
  vw: number,
  vh: number,
  isBilingual: boolean,
  primaryText: string,
  secondaryText: string
): RevealLayout {
  const padX = 4;
  const padY = 3;

  if (!isBilingual) {
    const cleanText = primaryText.trim();
    const maxFont = Math.min(34, Math.max(18, r.h * 0.72));
    const minFont = 13.5;

    // Step 1: Find the largest proportional font size that wraps cleanly inside the exact box
    for (let fs = maxFont; fs >= minFont; fs -= 0.5) {
      const availW = Math.max(24, r.w - padX * 2);
      const maxChars = availW / (fs * CHAR_WIDTH_FACTOR);
      const lines = wrapTextToLines(cleanText, maxChars);
      const maxLineLen = Math.max(1, ...lines.map((l) => l.length));
      const estW = maxLineLen * fs * CHAR_WIDTH_FACTOR;
      const estH = lines.length * fs * REVEAL_LINE_HEIGHT;

      if (estW <= availW + 1 && estH <= r.h - padY * 2 + 1) {
        return {
          stacked: false,
          lines,
          fontSize: fs,
          lineHeightPx: fs * REVEAL_LINE_HEIGHT,
          x: r.x,
          y: r.y,
          w: r.w,
          h: r.h,
          cx: r.cx,
          cy: r.cy,
        };
      }
    }

    // Step 2: If the raw scan box is unusually small/flat, expand modestly at minFont so nothing truncates
    const fs = minFont;
    const lineHeightPx = fs * REVEAL_LINE_HEIGHT;
    const idealW = Math.max(
      r.w,
      Math.min(vw * 0.36, Math.sqrt(Math.max(1, cleanText.length) * fs * CHAR_WIDTH_FACTOR * lineHeightPx * 2.2) + padX * 2)
    );
    const lines = wrapTextToLines(cleanText, Math.max(6, (idealW - padX * 2) / (fs * CHAR_WIDTH_FACTOR)));
    const maxLineLen = Math.max(1, ...lines.map((l) => l.length));
    const boxW = Math.min(vw - 8, Math.max(r.w, maxLineLen * fs * CHAR_WIDTH_FACTOR + padX * 2 + 4));
    const boxH = Math.min(vh - 8, Math.max(r.h, lines.length * lineHeightPx + padY * 2 + 2));
    const boxX = Math.min(vw - boxW - 4, Math.max(4, r.cx - boxW / 2));
    const boxY = Math.min(vh - boxH - 4, Math.max(4, r.cy - boxH / 2));

    return {
      stacked: false,
      lines,
      fontSize: fs,
      lineHeightPx,
      x: boxX,
      y: boxY,
      w: boxW,
      h: boxH,
      cx: boxX + boxW / 2,
      cy: boxY + boxH / 2,
    };
  }

  // Bilingual stacked EN + ES layout
  const cleanEn = primaryText.trim();
  const cleanEs = secondaryText.trim();
  const maxFont = Math.min(26, Math.max(15, r.h * 0.42));
  const minFont = 11.5;

  for (let fs = maxFont; fs >= minFont; fs -= 0.5) {
    const availW = Math.max(28, r.w - padX * 2);
    const maxChars = availW / (fs * CHAR_WIDTH_FACTOR);
    const enLines = wrapTextToLines(cleanEn, maxChars);
    const esLines = wrapTextToLines(cleanEs, maxChars);
    const maxLineLen = Math.max(
      1,
      ...enLines.map((l) => l.length),
      ...esLines.map((l) => l.length)
    );
    const lineHeightPx = fs * REVEAL_LINE_HEIGHT;
    const groupGap = fs * 0.28;
    const estW = maxLineLen * fs * CHAR_WIDTH_FACTOR;
    const estH = (enLines.length + esLines.length) * lineHeightPx + groupGap;

    if (estW <= availW + 1 && estH <= r.h - padY * 2 + 1) {
      return {
        stacked: true,
        enLines,
        esLines,
        fontSize: fs,
        lineHeightPx,
        groupGap,
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        cx: r.cx,
        cy: r.cy,
      };
    }
  }

  const fs = minFont;
  const lineHeightPx = fs * REVEAL_LINE_HEIGHT;
  const groupGap = fs * 0.28;
  const totalChars = Math.max(cleanEn.length, cleanEs.length);
  const idealW = Math.max(
    r.w,
    Math.min(vw * 0.4, Math.sqrt(Math.max(1, totalChars) * fs * CHAR_WIDTH_FACTOR * lineHeightPx * 2.5) + padX * 2)
  );
  const maxChars = Math.max(6, (idealW - padX * 2) / (fs * CHAR_WIDTH_FACTOR));
  const enLines = wrapTextToLines(cleanEn, maxChars);
  const esLines = wrapTextToLines(cleanEs, maxChars);
  const maxLineLen = Math.max(
    1,
    ...enLines.map((l) => l.length),
    ...esLines.map((l) => l.length)
  );
  const boxW = Math.min(vw - 8, Math.max(r.w, maxLineLen * fs * CHAR_WIDTH_FACTOR + padX * 2 + 4));
  const boxH = Math.min(
    vh - 8,
    Math.max(r.h, (enLines.length + esLines.length) * lineHeightPx + groupGap + padY * 2 + 2)
  );
  const boxX = Math.min(vw - boxW - 4, Math.max(4, r.cx - boxW / 2));
  const boxY = Math.min(vh - boxH - 4, Math.max(4, r.cy - boxH / 2));

  return {
    stacked: true,
    enLines,
    esLines,
    fontSize: fs,
    lineHeightPx,
    groupGap,
    x: boxX,
    y: boxY,
    w: boxW,
    h: boxH,
    cx: boxX + boxW / 2,
    cy: boxY + boxH / 2,
  };
}

export const CustomPlanCanvas: React.FC<CustomPlanCanvasProps> = ({
  plan,
  mode,
  direction,
  interfaceLang,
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
  labelWord = 'Etiqueta',
  wrongLabel = 'ERROR',
  onPreviewCallout,
  onConfirmCallout,
  onInspectRevealed,
}) => {
  const vw = 1000;
  const vh = Math.max(
    250,
    Math.round((plan.imageHeight / Math.max(1, plan.imageWidth)) * 1000)
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState<TransformState>({ scale: 1, tx: 0, ty: 0 });
  const transformRef = useRef<TransformState>(transform);
  transformRef.current = transform;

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
    callout: CustomPlanCallout;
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
    const maxTx = ((clampedScale - 1) * width) / 2 + 32;
    const maxTy = ((clampedScale - 1) * height) / 2 + 32;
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

  useEffect(() => {
    cancelHold();
    setTransform({ scale: 1, tx: 0, ty: 0 });
  }, [plan.id, cancelHold]);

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

  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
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
      const tappedCallout = hold.callout;
      cancelHold();
      if (wasQuickTapInStudy) {
        onConfirmCallout(tappedCallout);
      }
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
        moved: true,
      };
    } else if (pointersRef.current.size === 0) {
      panStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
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

  const handleCalloutPointerDown = (
    e: React.PointerEvent<SVGGElement>,
    callout: CustomPlanCallout
  ) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pointersRef.current.size >= 1) return;

    cancelHold();

    // Study mode: single tap opens Flashcard modal on clean pointerup (ignored if dragged > 8px)
    if (mode === 'estudio') {
      holdStateRef.current = {
        kind: 'study-tap',
        callout,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
        rafId: null,
        completed: false,
      };
      return;
    }

    // Quiz mode on already-revealed green box: ignore quick taps; require ~450ms long press to inspect
    if (mode === 'identificar' && foundIds.has(callout.id)) {
      if (!onInspectRevealed) return;
      const startTime = performance.now();
      const state = {
        kind: 'inspect' as const,
        callout,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime,
        rafId: null as number | null,
        completed: false,
      };
      holdStateRef.current = state;
      setHoldingId(callout.id);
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
          onInspectRevealed(callout);
          return;
        }
        current.rafId = window.requestAnimationFrame(tick);
      };
      state.rafId = window.requestAnimationFrame(tick);
      return;
    }

    onPreviewCallout(callout);

    const startTime = performance.now();
    const state = {
      kind: 'confirm' as const,
      callout,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime,
      rafId: null as number | null,
      completed: false,
    };
    holdStateRef.current = state;
    setHoldingId(callout.id);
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
        onConfirmCallout(callout);
        return;
      }
      current.rafId = window.requestAnimationFrame(tick);
    };
    state.rafId = window.requestAnimationFrame(tick);
  };

  const handleCalloutKeyDown = (e: React.KeyboardEvent, callout: CustomPlanCallout) => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (mode === 'estudio') {
        onConfirmCallout(callout);
        return;
      }
      if (mode === 'identificar' && foundIds.has(callout.id) && onInspectRevealed) {
        onInspectRevealed(callout);
        return;
      }
      if (aimedId === callout.id) {
        onConfirmCallout(callout);
      } else {
        onPreviewCallout(callout);
      }
    }
  };

  const uiScale = 1 / Math.pow(transform.scale, 0.45);
  const hitPad = 14 / Math.pow(transform.scale, 0.35);

  const getBoxRect = (callout: CustomPlanCallout) => {
    const [ymin, xmin, ymax, xmax] = callout.box;
    // Slight padding (+2 units) guarantees opaque white mask cleanly hides English text glyphs
    const x = Math.max(0, xmin - 2);
    const y = Math.max(0, (ymin / 1000) * vh - 2);
    const w = Math.min(vw - x, Math.max(24, xmax - xmin + 4));
    const h = Math.min(vh - y, Math.max(18, ((ymax - ymin) / 1000) * vh + 4));
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  };

  const feedbackCallout = feedback
    ? plan.callouts.find((c) => c.id === feedback.tappedId) ?? null
    : null;
  const feedbackRect = feedbackCallout ? getBoxRect(feedbackCallout) : null;

  const aimedCallout = aimedId
    ? plan.callouts.find((c) => c.id === aimedId) ?? null
    : null;
  const aimedRect = aimedCallout ? getBoxRect(aimedCallout) : null;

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
          aria-label={`${plan.title} — ${plan.trade}`}
          className="w-full h-full md:max-w-6xl select-none shadow-none md:drop-shadow-[0_1px_4px_rgba(15,23,42,0.08)]"
        >
          <defs>
            <filter id="custom-teal-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#14b8a6" floodOpacity="0.6" />
            </filter>
          </defs>

          {/* Crisp Drafting Sheet Base (Borderless on mobile, framed on md+) */}
          <rect
            x="0"
            y="0"
            width={vw}
            height={vh}
            fill="#ffffff"
          />
          <rect
            x="0"
            y="0"
            width={vw}
            height={vh}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="2"
            className="hidden md:block"
          />

          {/* Uploaded Cropped Construction Plan Image */}
          <image
            href={plan.imageDataUrl}
            x="0"
            y="0"
            width={vw}
            height={vh}
            preserveAspectRatio="none"
          />

          {/* Auto-Masked Callout Overlays (render solved green boxes on top so multi-line text is never occluded) */}
          <g>
            {[
              ...plan.callouts.filter((c) => !(mode === 'identificar' && foundIds.has(c.id))),
              ...plan.callouts.filter((c) => mode === 'identificar' && foundIds.has(c.id)),
            ].map((callout) => {
              const r = getBoxRect(callout);
              const isAimed = aimedId === callout.id;
              const isConfirmHolding = holdingId === callout.id && holdingKind === 'confirm';
              const isInspectHolding = holdingId === callout.id && holdingKind === 'inspect';
              const isFound = mode === 'identificar' && foundIds.has(callout.id);
              const isCorrectFlash = lastCorrectId === callout.id;
              const isAmberFlash = flashTargetId === callout.id;
              const isWrong = wrongTapId === callout.id;
              const hasMissHistory = (missedCounts[callout.id] ?? 0) > 0 && mode === 'estudio';

              // Mask fill: 100% opaque white while hidden; 100% opaque light-green (#ecfdf5) when solved
              // so the original English scan text underneath is completely hidden
              const maskFill = isFound
                ? isInspectHolding
                  ? '#d1fae5'
                  : '#ecfdf5'
                : isAmberFlash
                  ? '#fef3c7'
                  : isWrong
                    ? '#fee2e2'
                    : isAimed
                      ? '#f0fdfa'
                      : '#ffffff';

              const strokeColor = isAmberFlash
                ? '#f59e0b'
                : isWrong
                  ? '#dc2626'
                  : isFound
                    ? isInspectHolding
                      ? '#059669'
                      : '#16a34a'
                    : isAimed
                      ? '#0d9488'
                      : '#64748b';

              const strokeWidth =
                (isInspectHolding
                  ? 2.8
                  : isAimed || isAmberFlash || isWrong || isFound
                    ? 2.2
                    : 1.4) * uiScale;
              const isDashed = !isFound && !isAimed && !isAmberFlash && !isWrong;

              const ringR = 24 * uiScale;
              const ringCirc = 2 * Math.PI * ringR;
              const ringOffset = ringCirc * (1 - holdProgress);

              const badgeW = 24 * uiScale;
              const badgeH = 16 * uiScale;

              // Compute full target-language revealed translation (never truncated)
              const spanishTerm = formatCallout(callout, region);
              const isBilingualReveal = direction === 'bilingual';
              const singleRevealText =
                direction === 'es-en' || (direction === 'plan-reading' && interfaceLang === 'en')
                  ? callout.english
                  : spanishTerm;

              const revealLayout = isFound
                ? computeRevealLayout(
                    r,
                    vw,
                    vh,
                    isBilingualReveal,
                    isBilingualReveal ? callout.english : singleRevealText,
                    spanishTerm
                  )
                : null;

              const inspectScaleTransform =
                isInspectHolding && revealLayout
                  ? `translate(${revealLayout.cx} ${revealLayout.cy}) scale(1.025) translate(${-revealLayout.cx} ${-revealLayout.cy})`
                  : undefined;

              return (
                <g
                  key={callout.id}
                  role="button"
                  tabIndex={disabled ? -1 : 0}
                  aria-label={
                    mode === 'estudio' || isFound
                      ? direction === 'bilingual' || direction === 'plan-reading'
                        ? getTargetTerm(callout, direction, region)
                        : `${getTargetTerm(callout, direction, region)} (${
                            direction === 'es-en' ? formatCallout(callout, region) : callout.english
                          })`
                      : `${labelWord} ${callout.code}`
                  }
                  onPointerDown={(e) => handleCalloutPointerDown(e, callout)}
                  onKeyDown={(e) => handleCalloutKeyDown(e, callout)}
                  onContextMenu={(e) => e.preventDefault()}
                  transform={inspectScaleTransform}
                  className={`${disabled ? 'cursor-default' : 'cursor-pointer'} outline-none group`}
                >
                  {/* Generous invisible hit pad around unrevealed callouts; tight box on revealed ones so neighbors stay easy to tap */}
                  <rect
                    x={(revealLayout ? revealLayout.x : r.x) - (isFound ? 0 : hitPad)}
                    y={(revealLayout ? revealLayout.y : r.y) - (isFound ? 0 : hitPad)}
                    width={(revealLayout ? revealLayout.w : r.w) + (isFound ? 0 : hitPad * 2)}
                    height={(revealLayout ? revealLayout.h : r.h) + (isFound ? 0 : hitPad * 2)}
                    fill="transparent"
                  />

                  {/* Subtle emerald outer highlight ring while long-pressing a revealed green box */}
                  {isInspectHolding && revealLayout && (
                    <rect
                      x={revealLayout.x - 3.5 * uiScale}
                      y={revealLayout.y - 3.5 * uiScale}
                      width={revealLayout.w + 7 * uiScale}
                      height={revealLayout.h + 7 * uiScale}
                      rx={5.5 * uiScale}
                      fill="none"
                      stroke="#10b981"
                      strokeOpacity={0.75}
                      strokeWidth={2.2 * uiScale}
                      className="pointer-events-none"
                    />
                  )}

                  {/* 100% opaque white mask while hidden, or 100% opaque light-green translation box when solved */}
                  <rect
                    x={revealLayout ? revealLayout.x : r.x}
                    y={revealLayout ? revealLayout.y : r.y}
                    width={revealLayout ? revealLayout.w : r.w}
                    height={revealLayout ? revealLayout.h : r.h}
                    rx={3.5 * uiScale}
                    fill={maskFill}
                    fillOpacity={1}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeDasharray={isDashed ? `${4 * uiScale} ${3 * uiScale}` : undefined}
                    filter={isAimed && !isWrong && !isFound ? 'url(#custom-teal-glow)' : undefined}
                    className={
                      isAmberFlash
                        ? 'animate-amber-flash'
                        : isWrong
                          ? 'animate-subtle-shake'
                          : isCorrectFlash
                            ? 'animate-cad-pop'
                            : 'transition-colors duration-150'
                    }
                  />

                  {/* Subtle 450ms hold progress bar along bottom edge of revealed green box */}
                  {isInspectHolding && revealLayout && (
                    <rect
                      x={revealLayout.x + 1.5 * uiScale}
                      y={revealLayout.y + revealLayout.h - 4.2 * uiScale}
                      width={Math.max(0, (revealLayout.w - 3 * uiScale) * holdProgress)}
                      height={3 * uiScale}
                      rx={1.5 * uiScale}
                      fill="#059669"
                      className="pointer-events-none"
                    />
                  )}

                  {/* Pulsing Teal selection frame when aimed */}
                  {isAimed && !isConfirmHolding && !isFound && (
                    <rect
                      x={r.x - 4 * uiScale}
                      y={r.y - 4 * uiScale}
                      width={r.w + 8 * uiScale}
                      height={r.h + 8 * uiScale}
                      rx={5 * uiScale}
                      fill="none"
                      stroke="#14b8a6"
                      strokeWidth={2.2 * uiScale}
                      className="animate-aim-pulse pointer-events-none"
                    />
                  )}

                  {/* Centered code tag on unrevealed white mask */}
                  {!isFound && (
                    <g className="pointer-events-none">
                      <rect
                        x={r.cx - badgeW / 2}
                        y={r.cy - badgeH / 2}
                        width={badgeW}
                        height={badgeH}
                        rx={3 * uiScale}
                        fill={
                          isAmberFlash
                            ? '#f59e0b'
                            : isWrong
                              ? '#dc2626'
                              : isAimed
                                ? '#0d9488'
                                : '#f1f5f9'
                        }
                        stroke={isAimed || isAmberFlash || isWrong ? 'none' : '#cbd5e1'}
                        strokeWidth={1 * uiScale}
                      />
                      <text
                        x={r.cx}
                        y={r.cy + 3.8 * uiScale}
                        textAnchor="middle"
                        className="font-mono-tech font-bold"
                        fontSize={10 * uiScale}
                        fill={isAimed || isAmberFlash || isWrong ? '#ffffff' : '#334155'}
                      >
                        {callout.code}
                      </text>
                    </g>
                  )}

                  {/* Revealed Multi-Line Auto-Scaled Target-Language Translation inside solid opaque green box */}
                  {isFound && revealLayout && (
                    <g className="pointer-events-none">
                      {revealLayout.stacked ? (
                        (() => {
                          const totalH =
                            (revealLayout.enLines.length + revealLayout.esLines.length) *
                              revealLayout.lineHeightPx +
                            revealLayout.groupGap;
                          const startTop = revealLayout.cy - totalH / 2;
                          const baselineOffset = revealLayout.fontSize * 0.84;

                          return (
                            <>
                              <text
                                x={revealLayout.cx}
                                textAnchor="middle"
                                className="font-bold"
                                fontSize={revealLayout.fontSize}
                                fill="#0f172a"
                              >
                                {revealLayout.enLines.map((line, idx) => (
                                  <tspan
                                    key={`en-${idx}`}
                                    x={revealLayout.cx}
                                    y={startTop + idx * revealLayout.lineHeightPx + baselineOffset}
                                  >
                                    {line}
                                  </tspan>
                                ))}
                              </text>
                              <text
                                x={revealLayout.cx}
                                textAnchor="middle"
                                className="font-bold"
                                fontSize={revealLayout.fontSize}
                                fill="#065f46"
                              >
                                {revealLayout.esLines.map((line, idx) => (
                                  <tspan
                                    key={`es-${idx}`}
                                    x={revealLayout.cx}
                                    y={
                                      startTop +
                                      revealLayout.enLines.length * revealLayout.lineHeightPx +
                                      revealLayout.groupGap +
                                      idx * revealLayout.lineHeightPx +
                                      baselineOffset
                                    }
                                  >
                                    {line}
                                  </tspan>
                                ))}
                              </text>
                            </>
                          );
                        })()
                      ) : (
                        (() => {
                          const totalH = revealLayout.lines.length * revealLayout.lineHeightPx;
                          const startTop = revealLayout.cy - totalH / 2;
                          const baselineOffset = revealLayout.fontSize * 0.84;

                          return (
                            <text
                              x={revealLayout.cx}
                              textAnchor="middle"
                              className="font-bold"
                              fontSize={revealLayout.fontSize}
                              fill="#064e3b"
                            >
                              {revealLayout.lines.map((line, idx) => (
                                <tspan
                                  key={`ln-${idx}`}
                                  x={revealLayout.cx}
                                  y={startTop + idx * revealLayout.lineHeightPx + baselineOffset}
                                >
                                  {line}
                                </tspan>
                              ))}
                            </text>
                          );
                        })()
                      )}
                    </g>
                  )}

                  {/* Missed-history marker in Estudio */}
                  {hasMissHistory && !isAimed && (
                    <circle
                      cx={r.x + r.w - 4 * uiScale}
                      cy={r.y + 4 * uiScale}
                      r={4 * uiScale}
                      fill="#f59e0b"
                      stroke="#ffffff"
                      strokeWidth={1.5 * uiScale}
                      className="pointer-events-none"
                    />
                  )}

                  {/* 600ms Press-and-Hold Radial Progress Ring (Teal) */}
                  {isConfirmHolding && (
                    <g aria-hidden="true" className="pointer-events-none">
                      <circle
                        cx={r.cx}
                        cy={r.cy}
                        r={ringR}
                        fill="#ffffff"
                        fillOpacity="0.9"
                        stroke="#cbd5e1"
                        strokeWidth={4 * uiScale}
                      />
                      <circle
                        cx={r.cx}
                        cy={r.cy}
                        r={ringR}
                        fill="none"
                        stroke="#0d9488"
                        strokeWidth={4 * uiScale}
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                        transform={`rotate(-90 ${r.cx} ${r.cy})`}
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* Floating Aim / Preview Tag (Teal) */}
          {aimedCallout && aimedRect && !feedback && (
            (() => {
              const label =
                mode === 'estudio'
                  ? getTargetTerm(aimedCallout, direction, region)
                  : `${labelWord} ${aimedCallout.code}`;
              const trimmed = label.length > 34 ? `${label.slice(0, 33)}…` : label;
              const estWidth = Math.max(92, trimmed.length * 7.4 + 22) * uiScale;
              const tagH = 24 * uiScale;
              const placeBelow = aimedRect.y < 52 * uiScale;
              const ty = placeBelow
                ? Math.min(vh - tagH / 2 - 6, aimedRect.y + aimedRect.h + 18 * uiScale)
                : Math.max(tagH / 2 + 6, aimedRect.y - 18 * uiScale);
              const clampedX = Math.min(
                vw - estWidth / 2 - 10,
                Math.max(estWidth / 2 + 10, aimedRect.cx)
              );

              return (
                <g className="pointer-events-none" transform={`translate(${clampedX}, ${ty})`}>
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
                    fontSize={11 * uiScale}
                    fill="#ffffff"
                  >
                    {trimmed}
                  </text>
                </g>
              );
            })()
          )}

          {/* Floating Feedback Callout (Green correct, Red wrong) */}
          {feedback && feedbackRect && (
            <g
              key={feedback.nonce}
              className="pointer-events-none animate-cad-pop"
              transform={`translate(${Math.min(vw - 50, Math.max(50, feedbackRect.cx))}, ${Math.max(
                26,
                feedbackRect.y - 16 * uiScale
              )})`}
            >
              <rect
                x={-40 * uiScale}
                y={-13 * uiScale}
                width={80 * uiScale}
                height={24 * uiScale}
                rx={4 * uiScale}
                fill={feedback.type === 'correct' ? '#16a34a' : '#dc2626'}
              />
              <text
                x="0"
                y={3.5 * uiScale}
                textAnchor="middle"
                className="font-mono-tech font-bold"
                fontSize={11.5 * uiScale}
                fill="#ffffff"
              >
                {feedback.type === 'correct'
                  ? feedback.pointsDelta !== undefined
                    ? `+${feedback.pointsDelta}`
                    : '✓'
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
