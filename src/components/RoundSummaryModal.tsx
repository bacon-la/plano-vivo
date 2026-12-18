import React from 'react';
import { ArrowRight, RotateCcw, Trophy, Volume2 } from 'lucide-react';
import {
  formatCallout,
  type BlueprintHotspot,
  type BlueprintLevel,
  type GameMode,
  type RegionCode,
} from '../data/blueprints';

interface RoundSummaryModalProps {
  level: BlueprintLevel;
  mode: Exclude<GameMode, 'estudio'>;
  region: RegionCode;
  score: number;
  highScore: number;
  isNewHigh: boolean;
  correctCount: number;
  totalAttempts: number;
  bestStreak: number;
  outOfLives: boolean;
  missedInRound: BlueprintHotspot[];
  hasNextLevel: boolean;
  onSpeak: (text: string) => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onSwitchToStudy: () => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  level,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="round-summary-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#1e293b] p-5 sm:p-6 shadow-2xl max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono-tech text-xs text-slate-400">
              {level.sheetNumber} · {level.title}
            </p>
            <h2 id="round-summary-title" className="mt-1 text-xl font-bold text-slate-50">
              {headline}
            </h2>
          </div>
          {isNewHigh && (
            <div className="flex items-center gap-1.5 text-amber-400 text-xs font-mono-tech font-bold shrink-0">
              <Trophy className="w-4 h-4" aria-hidden="true" />
              <span>Nuevo récord</span>
            </div>
          )}
        </div>

        {/* Key Metrics (Clean unboxed tabular grid) */}
        <div className="mt-5 grid grid-cols-3 gap-3 py-3.5 border-y border-slate-700/80">
          <div>
            <p className="text-xs text-slate-400">Puntos</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-teal-300">{score}</p>
            <p className="font-mono-tech text-[11px] text-slate-400">Máx {highScore}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Precisión</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-slate-100">{accuracy}%</p>
            <p className="font-mono-tech text-[11px] text-slate-400">
              {correctCount}/{totalAttempts} toques
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Mejor racha</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-amber-400">×{bestStreak}</p>
            <p className="font-mono-tech text-[11px] text-slate-400">seguidos</p>
          </div>
        </div>

        {/* Missed Terms Review */}
        {missedInRound.length > 0 ? (
          <div className="mt-4 flex-1 min-h-0 overflow-y-auto">
            <p className="text-xs font-medium text-amber-300">
              Para repasar (priorizados en tu próxima ronda):
            </p>
            <ul className="mt-2 divide-y divide-slate-800 border-t border-slate-800">
              {missedInRound.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => onSpeak(h.variants[region].spoken)}
                    className="w-full min-h-[44px] py-2 px-1 flex items-center justify-between gap-3 text-left hover:bg-slate-800/60 transition rounded"
                  >
                    <div className="min-w-0">
                      <p className="font-mono-tech text-sm font-bold text-slate-100 truncate">
                        {formatCallout(h, region)}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {h.english} · Formal: {formatCallout(h, 'formal')}
                      </p>
                    </div>
                    <Volume2 className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-4 text-sm text-teal-300">
            Ronda limpia sin errores. Excelente dominio del plano.
          </p>
        )}

        {/* Primary Actions */}
        <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 active:scale-[0.98] transition whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Jugar de nuevo</span>
          </button>
          {hasNextLevel ? (
            <button
              type="button"
              onClick={onNextLevel}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-teal-400/60 hover:text-teal-200 active:scale-[0.98] transition whitespace-nowrap"
            >
              <span>Siguiente plano</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSwitchToStudy}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:border-teal-400/60 hover:text-teal-200 active:scale-[0.98] transition whitespace-nowrap"
            >
              <span>Abrir modo Estudio</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
