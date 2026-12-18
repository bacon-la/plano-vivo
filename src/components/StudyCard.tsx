import React from 'react';
import { ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import {
  formatCallout,
  type BlueprintHotspot,
  type RegionCode,
} from '../data/blueprints';

interface StudyCardProps {
  hotspot: BlueprintHotspot | null;
  region: RegionCode;
  index: number;
  total: number;
  missedCount: number;
  onSpeak: (text: string, targetRegion?: RegionCode) => void;
  onPrev: () => void;
  onNext: () => void;
}

export const StudyCard: React.FC<StudyCardProps> = ({
  hotspot,
  region,
  index,
  total,
  missedCount,
  onSpeak,
  onPrev,
  onNext,
}) => {
  if (!hotspot) {
    return (
      <div className="w-full border-t border-slate-800 bg-[#1e293b]/95 px-4 py-3.5 sm:px-6">
        <div className="mx-auto max-w-6xl flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-100">
              Toca cualquier punto del plano para estudiar su vocabulario
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              Escucha la pronunciación y compara Obra (MX/SW), Formal (LatAm), España e Inglés.
            </p>
          </div>
          <button
            type="button"
            onClick={onNext}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition whitespace-nowrap shrink-0"
          >
            Empezar 01/{total}
          </button>
        </div>
      </div>
    );
  }

  const primaryCallout = formatCallout(hotspot, region);
  const formalText = formatCallout(hotspot, 'formal');
  const obraText = formatCallout(hotspot, 'obra');
  const espanaText = formatCallout(hotspot, 'espana');

  return (
    <section
      aria-label="Ficha de vocabulario arquitectónico"
      className="w-full border-t border-slate-700/80 bg-[#1e293b]/95 px-3 py-2.5 sm:px-6 sm:py-3.5"
    >
      <div className="mx-auto max-w-6xl space-y-2.5">
        {/* Top row: Primary term + Audio button + Step controls */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onSpeak(hotspot.variants[region].spoken, region)}
              aria-label={`Pronunciar ${primaryCallout}`}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-teal-400/15 border border-teal-400/40 text-teal-300 hover:bg-teal-400/25 active:scale-[0.97] transition shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <Volume2 className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <h2 className="font-mono-tech text-base sm:text-lg font-bold text-slate-50 truncate">
                  {primaryCallout}
                </h2>
                <span className="text-xs sm:text-sm font-medium text-teal-300 truncate">
                  {hotspot.english}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-mono-tech">
                  Punto {hotspot.code} ({index + 1}/{total})
                </span>
                {missedCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-400 font-medium">
                      Repaso pendiente ({missedCount})
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Elemento anterior"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900/60 text-slate-200 hover:border-slate-500 hover:text-white transition"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Siguiente elemento"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900/60 text-slate-200 hover:border-slate-500 hover:text-white transition"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 3-Region Vocabulary Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 pt-1 border-t border-slate-700/60 text-xs">
          <button
            type="button"
            onClick={() => onSpeak(hotspot.variants.obra.spoken, 'obra')}
            className="text-left rounded-md px-2 py-1.5 hover:bg-slate-800/70 transition flex sm:block items-baseline justify-between gap-2"
          >
            <span className="text-slate-400 font-medium sm:block">Obra (MX/SW)</span>
            <span className="font-mono-tech text-slate-100 font-semibold sm:mt-0.5 sm:block">
              {obraText}
              {hotspot.variants.obra.altSlang && (
                <span className="text-amber-400/90 font-normal"> · {hotspot.variants.obra.altSlang}</span>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSpeak(hotspot.variants.formal.spoken, 'formal')}
            className="text-left rounded-md px-2 py-1.5 hover:bg-slate-800/70 transition flex sm:block items-baseline justify-between gap-2"
          >
            <span className="text-slate-400 font-medium sm:block">Formal (LatAm)</span>
            <span className="font-mono-tech text-slate-100 font-semibold sm:mt-0.5 sm:block">
              {formalText}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSpeak(hotspot.variants.espana.spoken, 'espana')}
            className="text-left rounded-md px-2 py-1.5 hover:bg-slate-800/70 transition flex sm:block items-baseline justify-between gap-2"
          >
            <span className="text-slate-400 font-medium sm:block">España</span>
            <span className="font-mono-tech text-slate-100 font-semibold sm:mt-0.5 sm:block">
              {espanaText}
              {hotspot.variants.espana.altSlang && (
                <span className="text-slate-400 font-normal"> · {hotspot.variants.espana.altSlang}</span>
              )}
            </span>
          </button>
        </div>

        {/* Concise Field Note (hidden on ultra-small heights if needed, visible cleanly on sm+) */}
        <p className="hidden sm:block text-xs text-slate-400 leading-relaxed">
          {hotspot.fieldNote}
        </p>
      </div>
    </section>
  );
};
