import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookText, Eye, Volume2, X } from 'lucide-react';
import {
  formatCallout,
  getDefinition,
  REGION_META,
  type DefinitionLang,
  type InterfaceLang,
  type LearningDirection,
  type ProficiencyLevel,
  type RegionCode,
  type TermVariant,
} from '../data/blueprints';
import { getUiCopy } from '../utils/i18n';
import { stopSpeaking } from '../utils/speech';

export interface DefinitionVocabItem {
  variants: Record<RegionCode, TermVariant>;
  english: string;
  definitionEs: string;
  definitionEn: string;
}

interface DefinitionModalProps {
  hotspot: DefinitionVocabItem;
  direction: LearningDirection;
  interfaceLang: InterfaceLang;
  region: RegionCode;
  definitionLang: DefinitionLang;
  proficiency: ProficiencyLevel;
  autoReadEnabled: boolean;
  showTranslationTitle?: boolean;
  hideTerms?: boolean;
  onChangeDefinitionLang: (lang: DefinitionLang) => void;
  onSpeakSpanish: (text: string, targetRegion?: RegionCode) => void;
  onSpeakEnglish: (text: string) => void;
  onClose: () => void;
}

export const DefinitionModal: React.FC<DefinitionModalProps> = ({
  hotspot,
  direction,
  interfaceLang,
  region,
  definitionLang,
  proficiency,
  autoReadEnabled,
  showTranslationTitle = false,
  hideTerms = false,
  onChangeDefinitionLang,
  onSpeakSpanish,
  onSpeakEnglish,
  onClose,
}) => {
  // One-tap native language peek (English peek in EN->ES, Spanish peek in ES->EN)
  const [peekingNative, setPeekingNative] = useState(false);

  const onSpeakSpanishRef = useRef(onSpeakSpanish);
  onSpeakSpanishRef.current = onSpeakSpanish;
  const onSpeakEnglishRef = useRef(onSpeakEnglish);
  onSpeakEnglishRef.current = onSpeakEnglish;

  const handleClose = useCallback(() => {
    stopSpeaking();
    onClose();
  }, [onClose]);

  useEffect(() => {
    setPeekingNative(false);
  }, [hotspot, definitionLang, direction]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleClose]);

  // Cancel any active speech synthesis when the modal unmounts
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const copy = getUiCopy(proficiency, direction, interfaceLang);
  const isEsToEn = direction === 'es-en';
  const isDualMode = direction === 'bilingual' || direction === 'plan-reading';
  const targetLang: DefinitionLang = isEsToEn ? 'en' : 'es';
  const nativeLang: DefinitionLang = isEsToEn ? 'es' : 'en';

  const effectiveLang: DefinitionLang =
    isDualMode || !peekingNative ? definitionLang : nativeLang;
  const spanishCallout = formatCallout(hotspot, region);
  const primaryHeadline = isEsToEn ? hotspot.english : spanishCallout;
  const secondaryTranslation = isEsToEn ? spanishCallout : hotspot.english;
  const shouldShowSecondary = showTranslationTitle || effectiveLang === nativeLang;
  const definitionText = getDefinition(hotspot, effectiveLang);

  // Auto-read:
  // - In BILINGUAL / PLAN READING: speak the active definition cleanly in its language (en-US or es-MX/region)
  // - In EN->ES / ES->EN: speak only when displayed definition is in the target language being learned
  useEffect(() => {
    stopSpeaking();
    if (!autoReadEnabled) return;
    if (!isDualMode && effectiveLang !== targetLang) return;

    if (effectiveLang === 'en') {
      onSpeakEnglishRef.current(hotspot.definitionEn);
    } else {
      onSpeakSpanishRef.current(hotspot.definitionEs, region);
    }
  }, [
    hotspot.definitionEs,
    hotspot.definitionEn,
    effectiveLang,
    targetLang,
    isDualMode,
    region,
    autoReadEnabled,
  ]);

  const handleReplayDefinition = () => {
    stopSpeaking();
    if (effectiveLang === 'es') {
      onSpeakSpanish(hotspot.definitionEs, region);
    } else {
      onSpeakEnglish(hotspot.definitionEn);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="definition-card-title"
      onClick={handleClose}
    >
      <div
        className="w-[calc(100vw-1rem)] max-w-lg max-h-[88dvh] flex flex-col rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 shrink-0">
          <div className="flex items-center gap-2 text-[#0f172a] min-w-0">
            <BookText className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
            <span className="font-mono-tech text-sm font-bold truncate">
              {copy.definitionModal.headerTitle} ·{' '}
              {effectiveLang === 'es'
                ? copy.definitionModal.langEsLabel
                : copy.definitionModal.langEnLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Inline ES / EN Switch */}
            <div
              role="group"
              aria-label="Definition language"
              className="flex items-center rounded bg-white p-0.5 border border-[#cbd5e1]"
            >
              <button
                type="button"
                onClick={() => {
                  setPeekingNative(false);
                  onChangeDefinitionLang('es');
                }}
                className={`min-h-[32px] px-2.5 rounded text-xs font-mono-tech font-bold transition whitespace-nowrap ${
                  effectiveLang === 'es'
                    ? 'bg-[#0d9488] text-white'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                ES
              </button>
              <button
                type="button"
                onClick={() => {
                  setPeekingNative(false);
                  onChangeDefinitionLang('en');
                }}
                className={`min-h-[32px] px-2.5 rounded text-xs font-mono-tech font-bold transition whitespace-nowrap ${
                  effectiveLang === 'en'
                    ? 'bg-[#0f172a] text-white'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label={copy.definitionModal.close}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#475569] hover:bg-[#e2e8f0] hover:text-[#0f172a] transition"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Unclipped Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 sm:px-4 sm:py-3.5 space-y-3">
          {isDualMode ? (
            hideTerms ? (
              <div className="space-y-1">
                <p className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0d9488]">
                  {direction === 'plan-reading'
                    ? copy.prompt.planReadingLabel
                    : 'Test Mode · By Function'}
                </p>
                <h2
                  id="definition-card-title"
                  className="font-mono-tech text-xl sm:text-2xl font-bold text-[#0f172a] leading-tight"
                >
                  {interfaceLang === 'es' ? 'Para qué sirve' : 'What it does'}
                </h2>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2.5">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm text-[#334155]">
                    English (US) &amp; {REGION_META[region].label}
                  </p>
                  <h2
                    id="definition-card-title"
                    className="font-mono-tech text-xl sm:text-2xl font-bold text-[#0f172a] leading-tight"
                  >
                    <span>{hotspot.english}</span>
                    <span className="text-[#0d9488] mx-1.5">/</span>
                    <span>{spanishCallout}</span>
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSpeakEnglish(hotspot.english)}
                    aria-label={`Listen EN: ${hotspot.english}`}
                    className="min-h-[40px] px-2.5 inline-flex items-center gap-1 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    <span className="font-mono-tech text-xs font-bold">EN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpeakSpanish(hotspot.variants[region].spoken, region)}
                    aria-label={`Listen ES: ${spanishCallout}`}
                    className="min-h-[40px] px-2.5 inline-flex items-center gap-1 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    <span className="font-mono-tech text-xs font-bold">ES</span>
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="flex items-start justify-between gap-2.5">
              <div className="space-y-1">
                <p className="text-sm text-[#334155]">
                  {isEsToEn ? 'English (US)' : REGION_META[region].label}
                </p>
                <h2
                  id="definition-card-title"
                  className="font-mono-tech text-xl sm:text-2xl font-bold text-[#0f172a] leading-tight"
                >
                  {primaryHeadline}
                </h2>
                {shouldShowSecondary && (
                  <p className="text-base font-medium text-[#0d9488] leading-snug">
                    {secondaryTranslation}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  isEsToEn
                    ? onSpeakEnglish(hotspot.english)
                    : onSpeakSpanish(hotspot.variants[region].spoken, region)
                }
                aria-label={`${copy.prompt.listen} ${primaryHeadline}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
              >
                <Volume2 className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-3 space-y-2.5">
            <div className="flex items-start gap-2">
              <p className="flex-1 text-base sm:text-lg text-[#0f172a] leading-snug">
                {definitionText}
              </p>
              <button
                type="button"
                onClick={handleReplayDefinition}
                aria-label={
                  effectiveLang === 'es'
                    ? copy.definitionModal.listenDefinitionEs
                    : copy.definitionModal.listenDefinitionEn
                }
                title={
                  effectiveLang === 'es'
                    ? copy.definitionModal.listenDefinitionEs
                    : copy.definitionModal.listenDefinitionEn
                }
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#0d9488] hover:border-[#0d9488] hover:bg-[#f0fdfa] active:scale-[0.96] transition shrink-0"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* One-tap Native Language Peek when definition defaults to target language */}
            {!isDualMode && definitionLang === targetLang && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPeekingNative((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded border text-sm font-semibold transition ${
                    peekingNative
                      ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f766e]'
                      : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0d9488] hover:text-[#0f766e]'
                  }`}
                >
                  <Eye className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {peekingNative
                      ? copy.definitionModal.backToTarget
                      : copy.definitionModal.peekNative}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 flex justify-end shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[42px] px-5 rounded-md bg-[#0f172a] text-white text-sm sm:text-base font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap"
          >
            {copy.definitionModal.close}
          </button>
        </div>
      </div>
    </div>
  );
};

