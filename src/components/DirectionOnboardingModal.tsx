import React, { useEffect, useState } from 'react';
import { ArrowRight, Languages, X } from 'lucide-react';
import type { InterfaceLang, LearningDirection } from '../data/blueprints';

interface DirectionOnboardingModalProps {
  initialInterfaceLang: InterfaceLang;
  onSelect: (direction: LearningDirection, interfaceLang: InterfaceLang) => void;
}

export const DirectionOnboardingModal: React.FC<DirectionOnboardingModalProps> = ({
  initialInterfaceLang,
  onSelect,
}) => {
  const [selectedLang, setSelectedLang] = useState<InterfaceLang>(initialInterfaceLang);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSelect('en-es', selectedLang);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSelect, selectedLang]);

  const isEs = selectedLang === 'es';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0f172a]/60 backdrop-blur-[2px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-direction-title"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] flex flex-col rounded-t-xl sm:rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden">
        {/* CAD Title-Block Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
            <span className="font-mono-tech text-sm font-bold tracking-tight text-[#0f172a]">
              Plano<span className="text-[#0d9488]">Vivo</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Independent Interface Language Switch */}
            <div
              role="group"
              aria-label="Interface language"
              className="flex items-center rounded border border-[#cbd5e1] bg-white p-0.5"
            >
              <button
                type="button"
                onClick={() => setSelectedLang('en')}
                className={`min-h-[28px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
                  selectedLang === 'en'
                    ? 'bg-[#0f172a] text-white'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setSelectedLang('es')}
                className={`min-h-[28px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
                  selectedLang === 'es'
                    ? 'bg-[#0d9488] text-white'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
              >
                ES
              </button>
            </div>

            <button
              type="button"
              onClick={() => onSelect('en-es', selectedLang)}
              aria-label="Close"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[#64748b] hover:bg-[#e2e8f0] hover:text-[#0f172a] transition"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5">
          <div className="space-y-1">
            <h2
              id="onboarding-direction-title"
              className="font-mono-tech text-base sm:text-lg font-bold text-[#0f172a]"
            >
              {isEs ? 'Elige tu enfoque de práctica' : 'Choose Your Quiz Focus'}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569]">
              {isEs
                ? 'Cambia idioma de interfaz o enfoque en cualquier momento en Ajustes (⚙️).'
                : 'Switch Interface Language or Quiz Focus anytime in Settings (⚙️).'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => onSelect('plan-reading', selectedLang)}
              className="group w-full text-left rounded-md border-2 border-[#0d9488] bg-[#f0fdfa] hover:bg-[#ccfbf1]/70 px-4 py-3 flex items-center justify-between gap-3 active:scale-[0.99] transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded bg-[#0d9488] text-white">
                    PLAN READING
                  </span>
                  <span className="text-sm font-bold text-[#0f172a]">
                    {isEs ? 'Lectura de Planos' : 'Plan Reading / Onboarding'}
                  </span>
                </div>
                <p className="text-xs text-[#334155]">
                  {isEs
                    ? 'Decodifica notas técnicas y aprende para qué sirve cada pieza en obra'
                    : 'Decode drafting specs & learn what the drawing instructs the crew to build'}
                </p>
              </div>
              <ArrowRight
                className="w-5 h-5 text-[#0d9488] shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => onSelect('en-es', selectedLang)}
              className="group w-full text-left rounded-md border-2 border-[#cbd5e1] bg-white hover:border-[#0d9488] hover:bg-[#f0fdfa]/60 px-4 py-3 flex items-center justify-between gap-3 active:scale-[0.99] transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded bg-[#0f172a] text-white">
                    EN → ES
                  </span>
                  <span className="text-sm font-bold text-[#0f172a]">
                    {isEs ? 'Vocabulario: EN → ES' : 'Vocabulary: EN → ES'}
                  </span>
                </div>
                <p className="text-xs text-[#475569]">
                  {isEs
                    ? 'Practica términos de construcción y planos en español'
                    : 'For English speakers learning jobsite & blueprint Spanish'}
                </p>
              </div>
              <ArrowRight
                className="w-5 h-5 text-[#475569] group-hover:text-[#0d9488] shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => onSelect('es-en', selectedLang)}
              className="group w-full text-left rounded-md border-2 border-[#cbd5e1] bg-white hover:border-[#0d9488] hover:bg-[#f0fdfa]/60 px-4 py-3 flex items-center justify-between gap-3 active:scale-[0.99] transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded bg-[#0f172a] text-white">
                    ES → EN
                  </span>
                  <span className="text-sm font-bold text-[#0f172a]">
                    {isEs ? 'Vocabulario: ES → EN' : 'Vocabulary: ES → EN'}
                  </span>
                </div>
                <p className="text-xs text-[#475569]">
                  {isEs
                    ? 'Para hispanohablantes practicando términos de construcción en inglés'
                    : 'Quizzes English permit-set & jobsite construction terms'}
                </p>
              </div>
              <ArrowRight
                className="w-5 h-5 text-[#475569] group-hover:text-[#0d9488] shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => onSelect('bilingual', selectedLang)}
              className="group w-full text-left rounded-md border-2 border-[#cbd5e1] bg-white hover:border-[#0d9488] hover:bg-[#f0fdfa]/60 px-4 py-3 flex items-center justify-between gap-3 active:scale-[0.99] transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded bg-[#0f766e] text-white">
                    BILINGUAL
                  </span>
                  <span className="text-sm font-bold text-[#0f172a]">
                    {isEs ? 'Aprendiz Bilingüe' : 'Bilingual Apprentice'}
                  </span>
                </div>
                <p className="text-xs text-[#475569]">
                  {isEs
                    ? 'Aprende términos técnicos en EN y ES a la vez con pista de función'
                    : 'Learn trade terms in both EN & ES alongside a function clue'}
                </p>
              </div>
              <ArrowRight
                className="w-5 h-5 text-[#475569] group-hover:text-[#0d9488] shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
