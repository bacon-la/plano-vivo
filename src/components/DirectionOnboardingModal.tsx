import React, { useEffect } from 'react';
import { ArrowRight, Languages, X } from 'lucide-react';
import type { LearningDirection } from '../data/blueprints';

interface DirectionOnboardingModalProps {
  onSelect: (direction: LearningDirection) => void;
}

export const DirectionOnboardingModal: React.FC<DirectionOnboardingModalProps> = ({ onSelect }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSelect('en-es');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSelect]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0f172a]/60 backdrop-blur-[2px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-direction-title"
    >
      <div className="w-full sm:max-w-md rounded-t-xl sm:rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden">
        {/* CAD Title-Block Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
            <span className="font-mono-tech text-sm font-bold tracking-tight text-[#0f172a]">
              Plano<span className="text-[#0d9488]">Vivo</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelect('en-es')}
            aria-label="Close and continue in Learn Spanish mode"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[#64748b] hover:bg-[#e2e8f0] hover:text-[#0f172a] transition"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-5 space-y-4">
          <div className="space-y-1">
            <h2
              id="onboarding-direction-title"
              className="font-mono-tech text-base sm:text-lg font-bold text-[#0f172a]"
            >
              Choose Learning Direction
            </h2>
            <p className="text-xs sm:text-sm text-[#475569]">
              Elige tu idioma de aprendizaje · You can switch anytime in Settings (⚙️).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={() => onSelect('en-es')}
              className="group w-full text-left rounded-md border-2 border-[#0d9488] bg-[#f0fdfa] hover:bg-[#ccfbf1]/70 px-4 py-3.5 flex items-center justify-between gap-3 active:scale-[0.99] transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-xs font-bold px-2 py-0.5 rounded bg-[#0d9488] text-white">
                    EN → ES
                  </span>
                  <span className="text-sm sm:text-base font-bold text-[#0f172a]">
                    Learn Spanish
                  </span>
                </div>
                <p className="text-xs text-[#334155]">
                  For English speakers learning jobsite &amp; blueprint Spanish
                </p>
              </div>
              <ArrowRight
                className="w-5 h-5 text-[#0d9488] shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => onSelect('es-en')}
              className="group w-full text-left rounded-md border-2 border-[#cbd5e1] bg-white hover:border-[#0d9488] hover:bg-[#f0fdfa]/60 px-4 py-3.5 flex items-center justify-between gap-3 active:scale-[0.99] transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-xs font-bold px-2 py-0.5 rounded bg-[#0f172a] text-white">
                    ES → EN
                  </span>
                  <span className="text-sm sm:text-base font-bold text-[#0f172a]">
                    Aprender Inglés
                  </span>
                </div>
                <p className="text-xs text-[#475569]">
                  Para hispanohablantes practicando términos de construcción en inglés
                </p>
              </div>
              <ArrowRight
                className="w-5 h-5 text-[#475569] group-hover:text-[#0d9488] shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => onSelect('bilingual')}
              className="group w-full text-left rounded-md border-2 border-[#cbd5e1] bg-white hover:border-[#0d9488] hover:bg-[#f0fdfa]/60 px-4 py-3.5 flex items-center justify-between gap-3 active:scale-[0.99] transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-xs font-bold px-2 py-0.5 rounded bg-[#0f766e] text-white">
                    BILINGUAL
                  </span>
                  <span className="text-sm sm:text-base font-bold text-[#0f172a]">
                    Bilingual Apprentice
                  </span>
                </div>
                <p className="text-xs text-[#475569]">
                  Learn trade terms in both EN &amp; ES — for bilingual apprentices learning technical names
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
