import React from 'react';
import { ArrowRight, RotateCcw, Trophy, Volume2 } from 'lucide-react';
import {
  formatCallout,
  type GameMode,
  type RegionCode,
  type TermVariant,
} from '../data/blueprints';

export interface SummaryVocabItem {
  id: string;
  variants: Record<RegionCode, TermVariant>;
  english: string;
}

interface RoundSummaryModalProps {
  sheetNumber: string;
  sheetTitle: string;
  mode: Exclude<GameMode, 'estudio'>;
  region: RegionCode;
  score: number;
  highScore: number;
  isNewHigh: boolean;
  correctCount: number;
  totalAttempts: number;
  bestStreak: number;
  outOfLives: boolean;
  missedInRound: SummaryVocabItem[];
  hasNextLevel: boolean;
  onSpeak: (text: string) => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onSwitchToStudy: () => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  sheetNumber,
  sheetTitle,
  mode,
  region,
  score,
  highScore,
  isNewHigh,
  correctCount,
  totalAttempts,
  bestStreak,
  outOfLives,
  missedInRound,
  hasNextLevel,
  onSpeak,
  onRestart,
  onNextLevel,
  onSwitchToStudy,
}) => {
  const accuracy = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 0;

  const headline =
    mode === 'rapido'
      ? 'Tiempo terminado'
      : outOfLives
        ? 'Sin vidas restantes'
        : 'Plano completado';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="round-summary-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] p-5 sm:p-6 shadow-2xl max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono-tech text-xs text-[#64748b] truncate">
              {sheetNumber} · {sheetTitle}
            </p>
            <h2 id="round-summary-title" className="mt-1 text-xl font-bold text-[#0f172a]">
              {headline}
            </h2>
          </div>
          {isNewHigh && (
            <div className="flex items-center gap-1.5 text-[#d97706] text-xs font-mono-tech font-bold shrink-0">
              <Trophy className="w-4 h-4" aria-hidden="true" />
              <span>Nuevo récord</span>
            </div>
          )}
        </div>

        {/* Key Metrics */}
        <div className="mt-5 grid grid-cols-3 gap-3 py-3.5 border-y border-[#e2e8f0]">
          <div>
            <p className="text-xs text-[#64748b]">Puntos</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-[#0284c7]">{score}</p>
            <p className="font-mono-tech text-[11px] text-[#64748b]">Máx {highScore}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748b]">Precisión</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-[#0f172a]">{accuracy}%</p>
            <p className="font-mono-tech text-[11px] text-[#64748b]">
              {correctCount}/{totalAttempts} toques
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748b]">Mejor racha</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-[#d97706]">×{bestStreak}</p>
            <p className="font-mono-tech text-[11px] text-[#64748b]">seguidos</p>
          </div>
        </div>

        {/* Missed Terms Review */}
        {missedInRound.length > 0 ? (
          <div className="mt-4 flex-1 min-h-0 overflow-y-auto">
            <p className="text-xs font-semibold text-[#b45309]">
              Para repasar (priorizados en tu próxima ronda):
            </p>
            <ul className="mt-2 divide-y divide-[#e2e8f0] border-t border-[#e2e8f0]">
              {missedInRound.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => onSpeak(h.variants[region].spoken)}
                    className="w-full min-h-[44px] py-2 px-1 flex items-center justify-between gap-3 text-left hover:bg-[#f8fafc] transition rounded"
                  >
                    <div className="min-w-0">
                      <p className="font-mono-tech text-sm font-bold text-[#0f172a] truncate">
                        {formatCallout(h, region)}
                      </p>
                      <p className="text-xs text-[#64748b] truncate">
                        {h.english} · Formal: {formatCallout(h, 'formal')}
                      </p>
                    </div>
                    <Volume2 className="w-4 h-4 text-[#0284c7] shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-4 text-sm font-medium text-[#059669]">
            Ronda limpia sin errores. Excelente dominio del plano.
          </p>
        )}

        {/* Primary Actions */}
        <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-[#0f172a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Jugar de nuevo</span>
          </button>
          {hasNextLevel ? (
            <button
              type="button"
              onClick={onNextLevel}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#0f172a] hover:border-[#0284c7] hover:text-[#0284c7] active:scale-[0.98] transition whitespace-nowrap"
            >
              <span>Siguiente plano</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSwitchToStudy}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#0f172a] hover:border-[#0284c7] hover:text-[#0284c7] active:scale-[0.98] transition whitespace-nowrap"
            >
              <span>Abrir modo Estudio</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
