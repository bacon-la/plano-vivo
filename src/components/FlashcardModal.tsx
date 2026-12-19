import React, { useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Volume2, X } from 'lucide-react';
import {
  formatCallout,
  type BlueprintHotspot,
  type BlueprintLevel,
  type RegionCode,
} from '../data/blueprints';

interface FlashcardModalProps {
  level: BlueprintLevel;
  hotspot: BlueprintHotspot;
  region: RegionCode;
  missedCount: number;
  allowDeckNavigation?: boolean;
  onSpeak: (text: string, targetRegion?: RegionCode) => void;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}

/**
 * Computes a tightly cropped, context-preserving SVG viewBox centered around
 * the selected hotspot's geometry and anchor point so only that target part
 * fills the visual header cleanly.
 */
function computeCroppedViewBox(level: BlueprintLevel, hotspot: BlueprintHotspot): string {
  const { viewBoxWidth: vw, viewBoxHeight: vh } = level;
  const cx = (hotspot.xPct / 100) * vw;
  const cy = (hotspot.yPct / 100) * vh;

  let minX = cx - 95;
  let maxX = cx + 95;
  let minY = cy - 65;
  let maxY = cy + 65;

  // Inspect highlight paths to keep the full architectural member inside the crop
  const allPaths = [...hotspot.highlightPaths, ...(hotspot.highlightFillPaths ?? [])];
  for (const d of allPaths) {
    // Parse absolute M/L/H/V coordinates cleanly
    const tokens = d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g);
    if (!tokens) continue;
    let cmd = '';
    let i = 0;
    let curX = cx;
    let curY = cy;
    while (i < tokens.length) {
      const tok = tokens[i];
      if (/^[A-Za-z]$/.test(tok)) {
        cmd = tok;
        i += 1;
        continue;
      }
      if (cmd === 'M' || cmd === 'L') {
        const x = Number(tokens[i]);
        const y = Number(tokens[i + 1]);
        if (!Number.isNaN(x) && !Number.isNaN(y)) {
          curX = x;
          curY = y;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
        i += 2;
      } else if (cmd === 'H') {
        const x = Number(tokens[i]);
        if (!Number.isNaN(x)) {
          curX = x;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
        i += 1;
      } else if (cmd === 'V') {
        const y = Number(tokens[i]);
        if (!Number.isNaN(y)) {
          curY = y;
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
        i += 1;
      } else {
        // Keep current position for other commands (e.g. Z)
        minX = Math.min(minX, curX);
        maxX = Math.max(maxX, curX);
        minY = Math.min(minY, curY);
        maxY = Math.max(maxY, curY);
        i += 1;
      }
    }
  }

  // Add breathing margin around the member so surrounding context stays legible
  const padX = 76;
  const padY = 58;
  minX -= padX;
  maxX += padX;
  minY -= padY;
  maxY += padY;

  // Enforce a pleasing 16:9-ish crop aspect ratio (target ~ 1.95:1)
  const targetAspect = 1.95;
  let cropW = Math.max(maxX - minX, 360);
  let cropH = Math.max(maxY - minY, 185);

  if (cropW / cropH < targetAspect) {
    cropW = cropH * targetAspect;
  } else {
    cropH = cropW / targetAspect;
  }

  // Cap to full drawing bounds
  cropW = Math.min(cropW, vw);
  cropH = Math.min(cropH, vh);

  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  let x = midX - cropW / 2;
  let y = midY - cropH / 2;

  if (x < 0) x = 0;
  if (y < 0) y = 0;
  if (x + cropW > vw) x = vw - cropW;
  if (y + cropH > vh) y = vh - cropH;

  return `${x.toFixed(1)} ${y.toFixed(1)} ${cropW.toFixed(1)} ${cropH.toFixed(1)}`;
}

export const FlashcardModal: React.FC<FlashcardModalProps> = ({
  level,
  hotspot,
  region,
  missedCount,
  allowDeckNavigation = true,
  onSpeak,
  onPrev,
  onNext,
  onClose,
}) => {
  const index = level.hotspots.findIndex((h) => h.id === hotspot.id);
  const total = level.hotspots.length;

  const croppedViewBox = useMemo(
    () => computeCroppedViewBox(level, hotspot),
    [level, hotspot]
  );

  const cx = (hotspot.xPct / 100) * level.viewBoxWidth;
  const cy = (hotspot.yPct / 100) * level.viewBoxHeight;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (allowDeckNavigation && e.key === 'ArrowLeft' && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (allowDeckNavigation && e.key === 'ArrowRight' && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [allowDeckNavigation, onClose, onNext, onPrev]);

  const primaryCallout = formatCallout(hotspot, region);
  const obraText = formatCallout(hotspot, 'obra');
  const formalText = formatCallout(hotspot, 'formal');
  const espanaText = formatCallout(hotspot, 'espana');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/85 backdrop-blur-xs p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="flashcard-term-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-xl border border-slate-700 bg-[#1e293b] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Visual Header: Cropped / Zoomed-in Blueprint SVG Snapshot */}
        <div className="relative w-full h-44 sm:h-52 blueprint-grid-bg border-b border-slate-700/80 shrink-0 overflow-hidden">
          <svg
            viewBox={croppedViewBox}
            preserveAspectRatio="xMidYMid meet"
            aria-label={`Detalle arquitectónico: ${primaryCallout}`}
            className="w-full h-full select-none"
          >
            <defs>
              <filter id="fc-amber-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#f59e0b" floodOpacity="0.8" />
              </filter>
            </defs>

            {/* Dimmed surrounding blueprint context */}
            <g opacity="0.26" aria-hidden="true">
              {level.basePaths.map((p, idx) => (
                <path
                  key={`fc-base-${idx}`}
                  d={p.d}
                  fill={p.fill ?? 'none'}
                  fillOpacity={p.fillOpacity ?? 1}
                  stroke={p.stroke ?? '#94a3b8'}
                  strokeWidth={p.strokeWidth ?? 2}
                  strokeDasharray={p.strokeDasharray}
                  strokeLinecap={p.strokeLinecap ?? 'round'}
                  strokeLinejoin={p.strokeLinejoin ?? 'round'}
                />
              ))}
              {level.detailPaths.map((p, idx) => (
                <path
                  key={`fc-detail-${idx}`}
                  d={p.d}
                  fill={p.fill ?? 'none'}
                  fillOpacity={p.fillOpacity ?? 1}
                  stroke={p.stroke ?? '#64748b'}
                  strokeWidth={p.strokeWidth ?? 1.4}
                  strokeDasharray={p.strokeDasharray}
                  strokeLinecap={p.strokeLinecap ?? 'round'}
                  strokeLinejoin={p.strokeLinejoin ?? 'round'}
                />
              ))}
            </g>

            {/* Brightly illuminated target architectural member ONLY */}
            <g filter="url(#fc-amber-glow)" aria-hidden="true">
              {hotspot.highlightFillPaths?.map((d, i) => (
                <path key={`fc-hf-${i}`} d={d} fill="#2dd4bf" fillOpacity="0.28" stroke="none" />
              ))}
              {hotspot.highlightPaths.map((d, i) => (
                <path
                  key={`fc-hs-${i}`}
                  d={d}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </g>

            {/* Crisp Architectural Target Marker at Anchor Point */}
            <g aria-hidden="true">
              <circle
                cx={cx}
                cy={cy}
                r="22"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="2"
                strokeDasharray="5 3"
                opacity="0.9"
              />
              <circle cx={cx} cy={cy} r="11" fill="#0f172a" stroke="#f59e0b" strokeWidth="2.5" />
              <circle cx={cx} cy={cy} r="3.5" fill="#2dd4bf" />
            </g>
          </svg>

          {/* Top Bar Overlays inside Visual Header */}
          <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
            <span className="font-mono-tech text-xs text-slate-300 bg-[#0f172a]/85 px-2.5 py-1 rounded-md border border-slate-700/80">
              {level.sheetNumber} · Punto {hotspot.code}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ficha"
              className="pointer-events-auto min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-700 bg-[#0f172a]/90 text-slate-200 hover:border-amber-400/70 hover:text-white active:scale-[0.97] transition"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Full, Unclipped Flashcard Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-5">
          {/* Primary Term + English + Web Speech Audio Trigger */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2
                id="flashcard-term-title"
                className="font-mono-tech text-2xl sm:text-3xl font-bold text-slate-50 leading-tight"
              >
                {primaryCallout}
              </h2>
              <p className="text-base font-medium text-teal-300 leading-snug">
                {hotspot.english}
              </p>
              {missedCount > 0 && (
                <p className="text-xs font-mono-tech text-amber-400 pt-0.5">
                  Repaso prioritario · {missedCount} {missedCount === 1 ? 'fallo previo' : 'fallos previos'}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onSpeak(hotspot.variants[region].spoken, region)}
              aria-label={`Pronunciar ${primaryCallout}`}
              className="min-h-[48px] min-w-[48px] px-3.5 inline-flex items-center justify-center gap-2 rounded-lg bg-teal-400/15 border border-teal-400/45 text-teal-200 hover:bg-teal-400/25 active:scale-[0.97] transition shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <Volume2 className="w-5 h-5" aria-hidden="true" />
              <span className="text-xs font-semibold whitespace-nowrap">Escuchar</span>
            </button>
          </div>

          {/* Regional Comparison Breakdown (Every Variant Full & Clickable for Pronunciation) */}
          <div className="divide-y divide-slate-700/70 border-y border-slate-700/70">
            <button
              type="button"
              onClick={() => onSpeak(hotspot.variants.obra.spoken, 'obra')}
              className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-slate-800/50 transition rounded-md px-1"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-amber-400">Obra (MX / US Southwest)</p>
                <p className="font-mono-tech text-base font-bold text-slate-50 leading-snug">
                  {obraText}
                </p>
                {hotspot.variants.obra.altSlang && (
                  <p className="text-sm text-slate-300 leading-snug">
                    En obra también: <span className="font-mono-tech text-amber-300">{hotspot.variants.obra.altSlang}</span>
                  </p>
                )}
              </div>
              <Volume2 className="w-4 h-4 text-slate-400 mt-1 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onSpeak(hotspot.variants.formal.spoken, 'formal')}
              className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-slate-800/50 transition rounded-md px-1"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-slate-400">Formal (LatAm)</p>
                <p className="font-mono-tech text-base font-bold text-slate-100 leading-snug">
                  {formalText}
                </p>
              </div>
              <Volume2 className="w-4 h-4 text-slate-400 mt-1 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onSpeak(hotspot.variants.espana.spoken, 'espana')}
              className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-slate-800/50 transition rounded-md px-1"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-slate-400">España</p>
                <p className="font-mono-tech text-base font-bold text-slate-100 leading-snug">
                  {espanaText}
                </p>
                {hotspot.variants.espana.altSlang && (
                  <p className="text-sm text-slate-400 leading-snug">
                    Alternativa: <span className="font-mono-tech text-slate-300">{hotspot.variants.espana.altSlang}</span>
                  </p>
                )}
              </div>
              <Volume2 className="w-4 h-4 text-slate-400 mt-1 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Full Usage / Architectural Field Note */}
          <div className="space-y-1.5 pb-1">
            <p className="text-xs font-medium text-slate-400">Uso en obra y definición</p>
            <p className="text-sm sm:text-[15px] text-slate-200 leading-relaxed">
              {hotspot.fieldNote}
            </p>
          </div>
        </div>

        {/* Sticky Footer: Deck Flip Controls + Prominent Close Button */}
        <div className="border-t border-slate-700/80 bg-[#0f172a]/90 px-4 py-3 sm:px-6 flex items-center justify-between gap-2 shrink-0">
          {allowDeckNavigation && onPrev && onNext ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onPrev}
                className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 text-xs font-medium hover:border-slate-500 hover:text-white active:scale-[0.98] transition whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>Anterior</span>
              </button>
              <span className="font-mono-tech text-xs text-slate-400 px-1.5 whitespace-nowrap">
                {index >= 0 ? index + 1 : 1}/{total}
              </span>
              <button
                type="button"
                onClick={onNext}
                className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 text-xs font-medium hover:border-slate-500 hover:text-white active:scale-[0.98] transition whitespace-nowrap"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <span className="font-mono-tech text-xs text-slate-400">
              {level.title}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 active:scale-[0.98] transition whitespace-nowrap shrink-0"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
