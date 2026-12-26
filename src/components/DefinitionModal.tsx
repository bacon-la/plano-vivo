import React, { useEffect } from 'react';
import { BookText, Volume2, X } from 'lucide-react';
import {
  formatCallout,
  getDefinition,
  REGION_META,
  type DefinitionLang,
  type RegionCode,
  type TermVariant,
} from '../data/blueprints';

export interface DefinitionVocabItem {
  variants: Record<RegionCode, TermVariant>;
  english: string;
  definitionEs: string;
  definitionEn: string;
}

interface DefinitionModalProps {
  hotspot: DefinitionVocabItem;
  region: RegionCode;
  definitionLang: DefinitionLang;
  showEnglishTitle?: boolean;
  onChangeDefinitionLang: (lang: DefinitionLang) => void;
  onSpeak: (text: string, targetRegion?: RegionCode) => void;
  onClose: () => void;
}

export const DefinitionModal: React.FC<DefinitionModalProps> = ({
  hotspot,
  region,
  definitionLang,
  showEnglishTitle = false,
  onChangeDefinitionLang,
  onSpeak,
  onClose,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const callout = formatCallout(hotspot, region);
  const definitionText = getDefinition(hotspot, definitionLang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="definition-card-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-xl sm:rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 sm:px-5 shrink-0">
          <div className="flex items-center gap-2 text-[#0f172a]">
            <BookText className="w-4 h-4 text-[#0284c7] shrink-0" aria-hidden="true" />
            <span className="font-mono-tech text-xs font-bold">
              Definición · {definitionLang === 'es' ? 'Español' : 'English (Fácil)'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Inline ES / EN Easy Mode Switch */}
            <div
              role="group"
              aria-label="Idioma de definición"
              className="flex items-center rounded bg-white p-0.5 border border-[#cbd5e1]"
            >
              <button
                type="button"
                onClick={() => onChangeDefinitionLang('es')}
                className={`min-h-[30px] px-2.5 rounded text-xs font-mono-tech font-bold transition whitespace-nowrap ${
                  definitionLang === 'es'
                    ? 'bg-[#0284c7] text-white'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
              >
                ES
              </button>
              <button
                type="button"
                onClick={() => onChangeDefinitionLang('en')}
                className={`min-h-[30px] px-2.5 rounded text-xs font-mono-tech font-bold transition whitespace-nowrap ${
                  definitionLang === 'en'
                    ? 'bg-[#f59e0b] text-[#0f172a]'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar definición"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#64748b] hover:bg-[#e2e8f0] hover:text-[#0f172a] transition"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Unclipped Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs text-[#64748b]">{REGION_META[region].label}</p>
              <h2
                id="definition-card-title"
                className="font-mono-tech text-xl sm:text-2xl font-bold text-[#0f172a] leading-snug"
              >
                {callout}
              </h2>
              {(showEnglishTitle || definitionLang === 'en') && (
                <p className="text-sm font-medium text-[#0284c7] leading-snug">
                  {hotspot.english}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onSpeak(hotspot.variants[region].spoken, region)}
              aria-label={`Escuchar ${callout}`}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md border border-[#7dd3fc] bg-[#e0f2fe] text-[#0369a1] hover:bg-[#bae6fd] active:scale-[0.97] transition shrink-0"
            >
              <Volume2 className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-3">
            <p className="text-base sm:text-[17px] text-[#1e293b] leading-relaxed">
              {definitionText}
            </p>

            {definitionLang === 'es' && (
              <button
                type="button"
                onClick={() => onSpeak(hotspot.definitionEs, region)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded border border-[#cbd5e1] bg-white text-xs font-medium text-[#334155] hover:border-[#0284c7] hover:text-[#0284c7] transition"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#0284c7]" aria-hidden="true" />
                <span>Escuchar definición</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-5 py-3 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 rounded-md bg-[#0f172a] text-white text-sm font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
