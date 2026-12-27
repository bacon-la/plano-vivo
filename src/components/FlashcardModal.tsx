import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookText,
  ChevronLeft,
  ChevronRight,
  FileCode2,
  ShieldAlert,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  formatCallout,
  getDefinition,
  getSpecDecoded,
  getWhyItMatters,
  type BlueprintHotspot,
  type BlueprintLevel,
  type DefinitionLang,
  type InterfaceLang,
  type LearningDirection,
  type ProficiencyLevel,
  type RegionCode,
} from '../data/blueprints';
import type { CustomPlanCallout, CustomPlanDeck } from '../utils/customPlansDb';
import { getUiCopy } from '../utils/i18n';
import { speakBilingualPair, stopSpeaking } from '../utils/speech';

interface FlashcardModalProps {
  /** Built-in SVG sheet mode */
  level?: BlueprintLevel;
  hotspot?: BlueprintHotspot;
  /** User-uploaded custom plan mode */
  customPlan?: CustomPlanDeck;
  customCallout?: CustomPlanCallout;
  direction: LearningDirection;
  interfaceLang: InterfaceLang;
  region: RegionCode;
  includeEspana?: boolean;
  definitionLang: DefinitionLang;
  proficiency: ProficiencyLevel;
  autoReadEnabled: boolean;
  missedCount: number;
  allowDeckNavigation?: boolean;
  onChangeDefinitionLang: (lang: DefinitionLang) => void;
  onSpeakSpanish: (text: string, targetRegion?: RegionCode) => void;
  onSpeakEnglish: (text: string) => void;
  onDeleteCallout?: (calloutId: string) => void;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}

function computeBuiltInCroppedViewBox(level: BlueprintLevel, hotspot: BlueprintHotspot): string {
  const { viewBoxWidth: vw, viewBoxHeight: vh } = level;
  const cx = (hotspot.xPct / 100) * vw;
  const cy = (hotspot.yPct / 100) * vh;

  let minX = cx - 95;
  let maxX = cx + 95;
  let minY = cy - 65;
  let maxY = cy + 65;

  const allPaths = [...hotspot.highlightPaths, ...(hotspot.highlightFillPaths ?? [])];
  for (const d of allPaths) {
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
      } else if (cmd === 'C') {
        const x1 = Number(tokens[i]);
        const y1 = Number(tokens[i + 1]);
        const x2 = Number(tokens[i + 2]);
        const y2 = Number(tokens[i + 3]);
        const x = Number(tokens[i + 4]);
        const y = Number(tokens[i + 5]);
        if (!Number.isNaN(x) && !Number.isNaN(y)) {
          curX = x;
          curY = y;
          minX = Math.min(minX, x1, x2, x);
          maxX = Math.max(maxX, x1, x2, x);
          minY = Math.min(minY, y1, y2, y);
          maxY = Math.max(maxY, y1, y2, y);
        }
        i += 6;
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
        minX = Math.min(minX, curX);
        maxX = Math.max(maxX, curX);
        minY = Math.min(minY, curY);
        maxY = Math.max(maxY, curY);
        i += 1;
      }
    }
  }

  const padX = 76;
  const padY = 58;
  minX -= padX;
  maxX += padX;
  minY -= padY;
  maxY += padY;

  const targetAspect = 1.95;
  let cropW = Math.max(maxX - minX, 360);
  let cropH = Math.max(maxY - minY, 185);

  if (cropW / cropH < targetAspect) {
    cropW = cropH * targetAspect;
  } else {
    cropH = cropW / targetAspect;
  }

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

function computeCustomCroppedViewBox(
  plan: CustomPlanDeck,
  callout: CustomPlanCallout
): { viewBox: string; svgH: number; rect: { x: number; y: number; w: number; h: number } } {
  const vw = 1000;
  const svgH = Math.max(250, Math.round((plan.imageHeight / Math.max(1, plan.imageWidth)) * 1000));
  const [ymin, xmin, ymax, xmax] = callout.box;

  const rx = xmin;
  const ry = (ymin / 1000) * svgH;
  const rw = Math.max(20, xmax - xmin);
  const rh = Math.max(16, ((ymax - ymin) / 1000) * svgH);

  const padX = Math.max(150, rw * 1.15);
  const padY = Math.max(95, rh * 1.45);

  const targetAspect = 2.05;
  let cropW = Math.max(rw + padX * 2, 340);
  let cropH = Math.max(rh + padY * 2, 170);

  if (cropW / cropH < targetAspect) {
    cropW = cropH * targetAspect;
  } else {
    cropH = cropW / targetAspect;
  }

  cropW = Math.min(cropW, vw);
  cropH = Math.min(cropH, svgH);

  const cx = rx + rw / 2;
  const cy = ry + rh / 2;

  let x = cx - cropW / 2;
  let y = cy - cropH / 2;

  if (x < 0) x = 0;
  if (y < 0) y = 0;
  if (x + cropW > vw) x = vw - cropW;
  if (y + cropH > svgH) y = svgH - cropH;

  return {
    viewBox: `${x.toFixed(1)} ${y.toFixed(1)} ${cropW.toFixed(1)} ${cropH.toFixed(1)}`,
    svgH,
    rect: { x: rx, y: ry, w: rw, h: rh },
  };
}

export const FlashcardModal: React.FC<FlashcardModalProps> = ({
  level,
  hotspot,
  customPlan,
  customCallout,
  direction,
  interfaceLang,
  region,
  includeEspana = false,
  definitionLang,
  proficiency,
  autoReadEnabled,
  missedCount,
  allowDeckNavigation = true,
  onChangeDefinitionLang,
  onSpeakSpanish,
  onSpeakEnglish,
  onDeleteCallout,
  onPrev,
  onNext,
  onClose,
}) => {
  const activeItem = customCallout ?? hotspot;
  const [definitionExpanded, setDefinitionExpanded] = useState(true);
  const [bilingualDefView, setBilingualDefView] = useState<'both' | 'en' | 'es'>('both');
  const [cardLang, setCardLang] = useState<InterfaceLang>(interfaceLang);
  const definitionSectionRef = useRef<HTMLDivElement | null>(null);
  const onSpeakSpanishRef = useRef(onSpeakSpanish);
  onSpeakSpanishRef.current = onSpeakSpanish;
  const onSpeakEnglishRef = useRef(onSpeakEnglish);
  onSpeakEnglishRef.current = onSpeakEnglish;

  useEffect(() => {
    setCardLang(interfaceLang);
  }, [interfaceLang]);

  const copy = getUiCopy(proficiency, direction, interfaceLang);
  const isEsToEn = direction === 'es-en';
  const isBilingual = direction === 'bilingual';
  const isPlanReading = direction === 'plan-reading';
  const showDualHeader = isBilingual || isPlanReading;
  const targetLang: DefinitionLang = isEsToEn ? 'en' : 'es';

  const handleClose = useCallback(() => {
    stopSpeaking();
    onClose();
  }, [onClose]);

  const builtInViewBox = useMemo(
    () => (level && hotspot ? computeBuiltInCroppedViewBox(level, hotspot) : ''),
    [level, hotspot]
  );

  const customCrop = useMemo(
    () => (customPlan && customCallout ? computeCustomCroppedViewBox(customPlan, customCallout) : null),
    [customPlan, customCallout]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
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
  }, [allowDeckNavigation, handleClose, onNext, onPrev]);

  // Cancel any active speech synthesis when the modal unmounts
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const activeItemId = activeItem?.id ?? null;
  const activeEnglish = activeItem?.english ?? '';
  const activeSpokenEs = activeItem?.variants[region]?.spoken ?? '';
  const activeDefEs = activeItem?.definitionEs ?? '';
  const activeDefEn = activeItem?.definitionEn ?? '';

  // Auto-read effect (cancels cleanly before every utterance to prevent overlap):
  // - BILINGUAL: speak English term, pause briefly, then speak Spanish term
  // - PLAN READING: speak the active explanation cleanly in cardLang
  // - EN->ES / ES->EN: speak displayed definition only when in the target language
  useEffect(() => {
    stopSpeaking();
    if (!activeItemId || !autoReadEnabled) return;

    if (direction === 'bilingual') {
      speakBilingualPair(activeEnglish, activeSpokenEs, region);
      return;
    }

    if (direction === 'plan-reading') {
      if (cardLang === 'es') {
        onSpeakSpanishRef.current(activeDefEs, region);
      } else {
        onSpeakEnglishRef.current(activeDefEn);
      }
      return;
    }

    if (!definitionExpanded) return;
    if (definitionLang !== targetLang) return;

    if (direction === 'es-en') {
      onSpeakEnglishRef.current(activeDefEn);
    } else {
      onSpeakSpanishRef.current(activeDefEs, region);
    }
  }, [
    activeItemId,
    activeEnglish,
    activeSpokenEs,
    activeDefEs,
    activeDefEn,
    cardLang,
    definitionExpanded,
    definitionLang,
    targetLang,
    direction,
    region,
    autoReadEnabled,
  ]);

  if (!activeItem) return null;

  const isCustom = Boolean(customPlan && customCallout);
  const index = isCustom
    ? customPlan!.callouts.findIndex((c) => c.id === customCallout!.id)
    : level
      ? level.hotspots.findIndex((h) => h.id === hotspot!.id)
      : 0;
  const total = isCustom ? customPlan!.callouts.length : level?.hotspots.length ?? 1;
  const sheetLabel = isCustom
    ? `${customPlan!.sheetCode} · ${copy.prompt.labelWord} ${customCallout!.code}`
    : `${level!.sheetNumber} · ${copy.prompt.pointWord} ${hotspot!.code}`;
  const sheetTitle = isCustom ? customPlan!.title : level!.title;

  const spanishCallout = formatCallout(activeItem, region);
  const obraText = formatCallout(activeItem, 'obra');
  const formalText = formatCallout(activeItem, 'formal');
  const espanaText = formatCallout(activeItem, 'espana');
  const activeDefinition = getDefinition(activeItem, definitionLang);
  const planReadingDefinition = getDefinition(activeItem, cardLang);
  const specDecoded = getSpecDecoded(activeItem, cardLang);
  const whyItMatters = getWhyItMatters(activeItem, cardLang);
  const specDecodedLabel = cardLang === 'es' ? 'Qué significa la nota' : 'Spec Decoded';
  const whyItMattersLabel = cardLang === 'es' ? 'Por qué importa' : 'Why It Matters';
  const showDistinctFieldNote =
    activeItem.fieldNote.trim().length > 0 &&
    activeItem.fieldNote.trim() !== whyItMatters.trim();

  const primaryHeadline = isEsToEn ? activeItem.english : spanishCallout;
  const secondarySubtitle = isEsToEn ? spanishCallout : activeItem.english;

  const handleToggleDefinition = () => {
    setDefinitionExpanded((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          definitionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 50);
      }
      return next;
    });
  };

  const handleReplayDefinition = () => {
    stopSpeaking();
    const lang = isPlanReading ? cardLang : definitionLang;
    if (lang === 'es') {
      onSpeakSpanish(activeItem.definitionEs, region);
    } else {
      onSpeakEnglish(activeItem.definitionEn);
    }
  };

  const handleSpeakCardText = (text: string) => {
    stopSpeaking();
    if (cardLang === 'es') {
      onSpeakSpanish(text, region);
    } else {
      onSpeakEnglish(text);
    }
  };

  const renderCardLangFlip = () => (
    <div
      role="group"
      aria-label="Card explanation language"
      className="flex items-center rounded bg-white p-0.5 border border-[#cbd5e1] shrink-0"
    >
      <button
        type="button"
        onClick={() => setCardLang('es')}
        className={`min-h-[26px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
          cardLang === 'es'
            ? 'bg-[#0d9488] text-white'
            : 'text-[#64748b] hover:text-[#0f172a]'
        }`}
      >
        ES
      </button>
      <button
        type="button"
        onClick={() => setCardLang('en')}
        className={`min-h-[26px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
          cardLang === 'en'
            ? 'bg-[#0f172a] text-white'
            : 'text-[#64748b] hover:text-[#0f172a]'
        }`}
      >
        EN
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="flashcard-term-title"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] sm:max-h-[85vh] flex flex-col rounded-t-xl sm:rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Visual Header: Cropped CAD SVG Snapshot OR Zoomed Custom Plan Detail (Teal Highlight) */}
        <div className="relative w-full h-44 sm:h-52 cad-paper-bg border-b border-[#e2e8f0] shrink-0 overflow-hidden">
          {isCustom && customPlan && customCallout && customCrop ? (
            <svg
              viewBox={customCrop.viewBox}
              preserveAspectRatio="xMidYMid meet"
              aria-label={`Plan detail: ${primaryHeadline}`}
              className="w-full h-full select-none"
            >
              <image
                href={customPlan.imageDataUrl}
                x="0"
                y="0"
                width="1000"
                height={customCrop.svgH}
                preserveAspectRatio="none"
              />
              {/* Highlighted translucent Teal frame around the exact English note */}
              <rect
                x={customCrop.rect.x - 3}
                y={customCrop.rect.y - 3}
                width={customCrop.rect.w + 6}
                height={customCrop.rect.h + 6}
                rx="3"
                fill="#14b8a6"
                fillOpacity="0.18"
                stroke="#0d9488"
                strokeWidth="2.8"
              />
            </svg>
          ) : level && hotspot ? (
            <svg
              viewBox={builtInViewBox}
              preserveAspectRatio="xMidYMid meet"
              aria-label={`Blueprint detail: ${primaryHeadline}`}
              className="w-full h-full select-none"
            >
              {/* Dimmed surrounding CAD geometry */}
              <g opacity="0.25" aria-hidden="true">
                {level.basePaths.map((p, idx) => (
                  <path
                    key={`fc-base-${idx}`}
                    d={p.d}
                    fill={p.fill ?? 'none'}
                    fillOpacity={p.fillOpacity ?? 1}
                    stroke={p.stroke ?? '#0f172a'}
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
                    stroke={p.stroke ?? '#475569'}
                    strokeWidth={p.strokeWidth ?? 1.4}
                    strokeDasharray={p.strokeDasharray}
                    strokeLinecap={p.strokeLinecap ?? 'round'}
                    strokeLinejoin={p.strokeLinejoin ?? 'round'}
                  />
                ))}
              </g>

              {/* Highlighted target architectural member ONLY (Teal) */}
              <g aria-hidden="true">
                {hotspot.highlightFillPaths?.map((d, i) => (
                  <path key={`fc-hf-${i}`} d={d} fill="#14b8a6" fillOpacity="0.26" stroke="none" />
                ))}
                {hotspot.highlightPaths.map((d, i) => (
                  <path
                    key={`fc-hs-${i}`}
                    d={d}
                    fill="none"
                    stroke="#0d9488"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>

              {/* Crisp CAD target reticle (Teal) */}
              <g aria-hidden="true">
                <circle
                  cx={(hotspot.xPct / 100) * level.viewBoxWidth}
                  cy={(hotspot.yPct / 100) * level.viewBoxHeight}
                  r="22"
                  fill="none"
                  stroke="#14b8a6"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                />
                <circle
                  cx={(hotspot.xPct / 100) * level.viewBoxWidth}
                  cy={(hotspot.yPct / 100) * level.viewBoxHeight}
                  r="10"
                  fill="#ffffff"
                  stroke="#0d9488"
                  strokeWidth="2.5"
                />
                <circle
                  cx={(hotspot.xPct / 100) * level.viewBoxWidth}
                  cy={(hotspot.yPct / 100) * level.viewBoxHeight}
                  r="3.5"
                  fill="#0d9488"
                />
              </g>
            </svg>
          ) : null}

          {/* Top Bar Overlays inside Visual Header */}
          <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
            <span className="font-mono-tech text-xs font-bold text-[#0f172a] bg-white/95 px-2.5 py-1 rounded border border-[#cbd5e1] shadow-xs">
              {sheetLabel}
            </span>
            <button
              type="button"
              onClick={handleClose}
              aria-label={copy.flashcardModal.close}
              className="pointer-events-auto min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white/95 text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] active:scale-[0.97] transition shadow-xs"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Unclipped Flashcard Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-4">
          {showDualHeader ? (
            <>
              {/* PLAN READING & BILINGUAL APPRENTICE: Equal-Weight Side-by-Side EN & ES (Obra + Formal) */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* English Card */}
                  <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-3.5 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <p className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                        {isPlanReading ? 'Plan Callout (EN)' : 'English (US)'}
                      </p>
                      <h2
                        id="flashcard-term-title"
                        className="font-mono-tech text-lg sm:text-xl font-bold text-[#0f172a] leading-snug"
                      >
                        {activeItem.english}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSpeakEnglish(activeItem.english)}
                      aria-label={`Listen EN: ${activeItem.english}`}
                      className="self-start min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-md bg-white border border-[#99f6e4] text-[#0f766e] hover:bg-[#f0fdfa] active:scale-[0.97] transition"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="font-mono-tech text-xs font-bold">EN</span>
                    </button>
                  </div>

                  {/* Spanish Card (Obra MX/US + Formal) */}
                  <div className="rounded-md border border-[#99f6e4] bg-[#f0fdfa]/60 p-3.5 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <p className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#0f766e]">
                        Español · Obra (MX/US)
                      </p>
                      <p className="font-mono-tech text-lg sm:text-xl font-bold text-[#0f172a] leading-snug">
                        {obraText}
                      </p>
                      <p className="text-xs text-[#475569] leading-snug">
                        <span className="font-semibold text-[#334155]">Formal:</span>{' '}
                        <span className="font-mono-tech">{formalText}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSpeakSpanish(activeItem.variants.obra.spoken, 'obra')}
                      aria-label={`Listen ES: ${obraText}`}
                      className="self-start min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-md bg-white border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1]/60 active:scale-[0.97] transition"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="font-mono-tech text-xs font-bold">ES</span>
                    </button>
                  </div>
                </div>

                {missedCount > 0 && (
                  <p className="text-xs font-mono-tech font-bold text-[#d97706]">
                    {copy.flashcardModal.priorityReview(missedCount)}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      speakBilingualPair(
                        activeItem.english,
                        activeItem.variants[region].spoken,
                        region
                      )
                    }
                    className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#334155] text-xs font-semibold hover:border-[#0d9488] hover:text-[#0f766e] active:scale-[0.97] transition"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0d9488]" aria-hidden="true" />
                    <span>EN → ES</span>
                  </button>

                  {/* Manual Delete Bad Bounding Box Button (Custom Plans in Study Mode) */}
                  {isCustom && onDeleteCallout && customCallout && (
                    <button
                      type="button"
                      onClick={() => onDeleteCallout(customCallout.id)}
                      aria-label="Delete this callout"
                      title="Delete bad mask"
                      className="min-h-[38px] px-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#fecaca] bg-white text-[#dc2626] hover:bg-[#fef2f2] active:scale-[0.97] transition shrink-0 ml-auto"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span className="text-xs font-semibold whitespace-nowrap">
                        {copy.flashcardModal.deleteBtn}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {isPlanReading ? (
                /* PLAN READING: Single Clean Function Definition Card with quick ES / EN flip */
                <div
                  ref={definitionSectionRef}
                  className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs font-bold text-[#0f172a]">
                      {cardLang === 'es' ? 'Para qué sirve' : 'What it does'}
                    </span>
                    {renderCardLangFlip()}
                  </div>
                  <div className="flex items-start gap-2.5">
                    <p className="flex-1 text-sm sm:text-base text-[#1e293b] leading-relaxed">
                      {planReadingDefinition}
                    </p>
                    <button
                      type="button"
                      onClick={handleReplayDefinition}
                      aria-label={
                        cardLang === 'es'
                          ? copy.definitionModal.listenDefinitionEs
                          : copy.definitionModal.listenDefinitionEn
                      }
                      className="min-h-[36px] min-w-[36px] mt-0.5 flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#0d9488] hover:border-[#0d9488] hover:bg-[#f0fdfa] active:scale-[0.96] transition shrink-0"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : (
                /* BILINGUAL APPRENTICE: Plain-Language "What it does / Para qué sirve" Box */
                <div
                  ref={definitionSectionRef}
                  className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono-tech text-xs font-bold text-[#0f172a]">
                      What it does · Para qué sirve
                    </span>
                    <div
                      role="group"
                      aria-label="Explanation language"
                      className="flex items-center rounded bg-white p-0.5 border border-[#cbd5e1]"
                    >
                      {(
                        [
                          { id: 'both', label: 'EN+ES' },
                          { id: 'en', label: 'EN' },
                          { id: 'es', label: 'ES' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBilingualDefView(opt.id)}
                          className={`min-h-[28px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
                            bilingualDefView === opt.id
                              ? 'bg-[#0d9488] text-white'
                              : 'text-[#64748b] hover:text-[#0f172a]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {(bilingualDefView === 'both' || bilingualDefView === 'en') && (
                      <div className="flex items-start gap-2.5">
                        <span className="mt-1 font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0f172a] text-white shrink-0">
                          EN
                        </span>
                        <p className="flex-1 text-sm sm:text-[15px] text-[#1e293b] leading-relaxed">
                          {activeItem.definitionEn}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            stopSpeaking();
                            onSpeakEnglish(activeItem.definitionEn);
                          }}
                          aria-label="Listen to English explanation"
                          title="Listen EN"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#0d9488] hover:border-[#0d9488] hover:bg-[#f0fdfa] active:scale-[0.96] transition shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {(bilingualDefView === 'both' || bilingualDefView === 'es') && (
                      <div
                        className={`flex items-start gap-2.5 ${
                          bilingualDefView === 'both' ? 'pt-2.5 border-t border-[#e2e8f0]' : ''
                        }`}
                      >
                        <span className="mt-1 font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0d9488] text-white shrink-0">
                          ES
                        </span>
                        <p className="flex-1 text-sm sm:text-[15px] text-[#1e293b] leading-relaxed">
                          {activeItem.definitionEs}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            stopSpeaking();
                            onSpeakSpanish(activeItem.definitionEs, region);
                          }}
                          aria-label="Escuchar explicación en español"
                          title="Listen ES"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#0d9488] hover:border-[#0d9488] hover:bg-[#f0fdfa] active:scale-[0.96] transition shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Primary Term (Leads with English in ES->EN, Spanish in EN->ES) + Dual Audio Controls */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <h2
                    id="flashcard-term-title"
                    className="font-mono-tech text-2xl sm:text-3xl font-bold text-[#0f172a] leading-tight"
                  >
                    {primaryHeadline}
                  </h2>
                  <p className="text-base font-medium text-[#0d9488] leading-snug">
                    {secondarySubtitle}
                  </p>
                  {missedCount > 0 && (
                    <p className="text-xs font-mono-tech font-bold text-[#d97706] pt-0.5">
                      {copy.flashcardModal.priorityReview(missedCount)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isEsToEn ? (
                    <>
                      {/* Primary EN (en-US) audio button */}
                      <button
                        type="button"
                        onClick={() => onSpeakEnglish(activeItem.english)}
                        aria-label={`${copy.flashcardModal.listenEn}: ${activeItem.english}`}
                        className="min-h-[42px] px-3.5 inline-flex items-center justify-center gap-2 rounded-md bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span className="text-xs font-semibold whitespace-nowrap">
                          {copy.flashcardModal.listenEn}
                        </span>
                      </button>

                      {/* Secondary ES (es-MX / region) audio button */}
                      <button
                        type="button"
                        onClick={() => onSpeakSpanish(activeItem.variants[region].spoken, region)}
                        aria-label={`${copy.flashcardModal.listenEs}: ${spanishCallout}`}
                        className="min-h-[42px] px-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#cbd5e1] bg-[#f8fafc] text-[#334155] hover:border-[#0d9488] hover:text-[#0f172a] active:scale-[0.97] transition shrink-0"
                      >
                        <Volume2 className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
                        <span className="text-xs font-semibold whitespace-nowrap">
                          {copy.flashcardModal.listenEs}
                        </span>
                      </button>
                    </>
                  ) : (
                    <>
                      {/* Primary ES audio button */}
                      <button
                        type="button"
                        onClick={() => onSpeakSpanish(activeItem.variants[region].spoken, region)}
                        aria-label={`${copy.flashcardModal.listenEs}: ${spanishCallout}`}
                        className="min-h-[42px] px-3.5 inline-flex items-center justify-center gap-2 rounded-md bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span className="text-xs font-semibold whitespace-nowrap">
                          {copy.flashcardModal.listenEs}
                        </span>
                      </button>

                      {/* Secondary EN audio button */}
                      <button
                        type="button"
                        onClick={() => onSpeakEnglish(activeItem.english)}
                        aria-label={`${copy.flashcardModal.listenEn}: ${activeItem.english}`}
                        className="min-h-[42px] px-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#cbd5e1] bg-[#f8fafc] text-[#334155] hover:border-[#0d9488] hover:text-[#0f172a] active:scale-[0.97] transition shrink-0"
                      >
                        <Volume2 className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
                        <span className="text-xs font-semibold whitespace-nowrap">
                          {copy.flashcardModal.listenEn}
                        </span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleDefinition}
                    aria-expanded={definitionExpanded}
                    className={`min-h-[42px] px-3.5 inline-flex items-center justify-center gap-2 rounded-md border text-xs font-semibold transition shrink-0 ${
                      definitionExpanded
                        ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f766e]'
                        : 'border-[#cbd5e1] bg-[#f8fafc] text-[#334155] hover:border-[#0d9488] hover:text-[#0f172a]'
                    }`}
                  >
                    <BookText className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {copy.flashcardModal.definition} ({definitionLang.toUpperCase()})
                    </span>
                  </button>

                  {/* Manual Delete Bad Bounding Box Button (Custom Plans in Study Mode) */}
                  {isCustom && onDeleteCallout && customCallout && (
                    <button
                      type="button"
                      onClick={() => onDeleteCallout(customCallout.id)}
                      aria-label="Delete this callout"
                      title="Delete bad mask"
                      className="min-h-[42px] px-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#fecaca] bg-white text-[#dc2626] hover:bg-[#fef2f2] active:scale-[0.97] transition shrink-0 ml-auto"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span className="text-xs font-semibold whitespace-nowrap">
                        {copy.flashcardModal.deleteBtn}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Dedicated Unclipped Definition Card */}
              {definitionExpanded && (
                <div
                  ref={definitionSectionRef}
                  className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs font-bold text-[#0f172a]">
                      {copy.definitionModal.headerTitle} ·{' '}
                      {definitionLang === 'es'
                        ? copy.definitionModal.langEsLabel
                        : copy.definitionModal.langEnLabel}
                    </span>
                    <div
                      role="group"
                      aria-label="Definition language"
                      className="flex items-center rounded bg-white p-0.5 border border-[#cbd5e1]"
                    >
                      <button
                        type="button"
                        onClick={() => onChangeDefinitionLang('es')}
                        className={`min-h-[28px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
                          definitionLang === 'es'
                            ? 'bg-[#0d9488] text-white'
                            : 'text-[#64748b] hover:text-[#0f172a]'
                        }`}
                      >
                        ES
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeDefinitionLang('en')}
                        className={`min-h-[28px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
                          definitionLang === 'en'
                            ? 'bg-[#0f172a] text-white'
                            : 'text-[#64748b] hover:text-[#0f172a]'
                        }`}
                      >
                        EN
                      </button>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <p className="flex-1 text-sm sm:text-base text-[#1e293b] leading-relaxed">
                      {activeDefinition}
                    </p>
                    <button
                      type="button"
                      onClick={handleReplayDefinition}
                      aria-label={
                        definitionLang === 'es'
                          ? copy.definitionModal.listenDefinitionEs
                          : copy.definitionModal.listenDefinitionEn
                      }
                      title={
                        definitionLang === 'es'
                          ? copy.definitionModal.listenDefinitionEs
                          : copy.definitionModal.listenDefinitionEn
                      }
                      className="min-h-[36px] min-w-[36px] mt-0.5 flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#0d9488] hover:border-[#0d9488] hover:bg-[#f0fdfa] active:scale-[0.96] transition shrink-0"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Blueprint Literacy Callouts: Spec Decoded (only when non-empty) + Why It Matters */}
          {(specDecoded || whyItMatters) && (
            <div className="space-y-2.5">
              {specDecoded && (
                <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#334155]">
                      <FileCode2 className="w-3.5 h-3.5 text-[#0d9488] shrink-0" aria-hidden="true" />
                      <span>{specDecodedLabel}</span>
                    </span>
                    {!isPlanReading && renderCardLangFlip()}
                  </div>
                  <div className="flex items-start gap-2.5">
                    <p className="flex-1 text-sm text-[#1e293b] leading-relaxed">{specDecoded}</p>
                    <button
                      type="button"
                      onClick={() => handleSpeakCardText(specDecoded)}
                      aria-label={specDecodedLabel}
                      className="min-h-[32px] min-w-[32px] mt-0.5 flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#0d9488] hover:border-[#0d9488] hover:bg-[#f0fdfa] active:scale-[0.96] transition shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {whyItMatters && (
                <div className="rounded-md border border-[#99f6e4] bg-[#f0fdfa]/80 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#0f766e]">
                      <ShieldAlert className="w-3.5 h-3.5 text-[#0d9488] shrink-0" aria-hidden="true" />
                      <span>{whyItMattersLabel}</span>
                    </span>
                    {!isPlanReading && !specDecoded && renderCardLangFlip()}
                  </div>
                  <div className="flex items-start gap-2.5">
                    <p className="flex-1 text-sm text-[#0f172a] leading-relaxed">{whyItMatters}</p>
                    <button
                      type="button"
                      onClick={() => handleSpeakCardText(whyItMatters)}
                      aria-label={whyItMattersLabel}
                      className="min-h-[32px] min-w-[32px] mt-0.5 flex items-center justify-center rounded-md border border-[#99f6e4] bg-white text-[#0d9488] hover:border-[#0d9488] hover:bg-[#ccfbf1]/40 active:scale-[0.96] transition shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Spanish Regional Equivalents Breakdown */}
          <div className="space-y-1.5">
            {isEsToEn && (
              <p className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                {copy.flashcardModal.spanishEquivalents}
              </p>
            )}
            <div className="divide-y divide-[#e2e8f0] border-y border-[#e2e8f0]">
              <button
                type="button"
                onClick={() => onSpeakSpanish(activeItem.variants.obra.spoken, 'obra')}
                className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-[#f8fafc] transition rounded px-1"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[#0d9488]">Obra (MX / US Southwest)</p>
                  <p className="font-mono-tech text-base font-bold text-[#0f172a] leading-snug">
                    {obraText}
                  </p>
                  {activeItem.variants.obra.altSlang && (
                    <p className="text-sm text-[#475569] leading-snug">
                      {copy.flashcardModal.alsoOnSite}{' '}
                      <span className="font-mono-tech font-semibold text-[#0f766e]">
                        {activeItem.variants.obra.altSlang}
                      </span>
                    </p>
                  )}
                </div>
                <Volume2 className="w-4 h-4 text-[#64748b] mt-1 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onSpeakSpanish(activeItem.variants.formal.spoken, 'formal')}
                className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-[#f8fafc] transition rounded px-1"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-[#64748b]">Formal (LatAm)</p>
                  <p className="font-mono-tech text-base font-bold text-[#0f172a] leading-snug">
                    {formalText}
                  </p>
                </div>
                <Volume2 className="w-4 h-4 text-[#64748b] mt-1 shrink-0" aria-hidden="true" />
              </button>

              {includeEspana && (
                <button
                  type="button"
                  onClick={() => onSpeakSpanish(activeItem.variants.espana.spoken, 'espana')}
                  className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-[#f8fafc] transition rounded px-1"
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-[#64748b]">España</p>
                    <p className="font-mono-tech text-base font-bold text-[#0f172a] leading-snug">
                      {espanaText}
                    </p>
                    {activeItem.variants.espana.altSlang && (
                      <p className="text-sm text-[#475569] leading-snug">
                        {copy.flashcardModal.alternative}{' '}
                        <span className="font-mono-tech text-[#334155]">
                          {activeItem.variants.espana.altSlang}
                        </span>
                      </p>
                    )}
                  </div>
                  <Volume2 className="w-4 h-4 text-[#64748b] mt-1 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Technical Context Note (rendered when distinct from Why It Matters) */}
          {showDistinctFieldNote && (
            <div className="space-y-1.5 pb-1">
              <p className="text-xs font-medium text-[#64748b]">{copy.flashcardModal.techNote}</p>
              <p className="text-sm text-[#334155] leading-relaxed">{activeItem.fieldNote}</p>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 sm:px-6 flex items-center justify-between gap-2 shrink-0">
          {allowDeckNavigation && onPrev && onNext && total > 1 ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onPrev}
                className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-md border border-[#cbd5e1] bg-white text-[#334155] text-xs font-semibold hover:border-[#0f172a] hover:text-[#0f172a] active:scale-[0.98] transition whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>{copy.flashcardModal.prev}</span>
              </button>
              <span className="font-mono-tech text-xs font-bold text-[#475569] px-1.5 whitespace-nowrap">
                {index >= 0 ? index + 1 : 1}/{total}
              </span>
              <button
                type="button"
                onClick={onNext}
                className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-md border border-[#cbd5e1] bg-white text-[#334155] text-xs font-semibold hover:border-[#0f172a] hover:text-[#0f172a] active:scale-[0.98] transition whitespace-nowrap"
              >
                <span>{copy.flashcardModal.next}</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <span className="font-mono-tech text-xs text-[#64748b] truncate">{sheetTitle}</span>
          )}

          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] px-5 rounded-md bg-[#0f172a] text-white text-sm font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap shrink-0"
          >
            {copy.flashcardModal.close}
          </button>
        </div>
      </div>
    </div>
  );
};
