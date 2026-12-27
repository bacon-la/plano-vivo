import React from 'react';
import { ArrowRight, HeartCrack, RotateCcw, Trophy, Volume2 } from 'lucide-react';
import {
  formatCallout,
  getReferenceTerm,
  getTargetTerm,
  type GameMode,
  type LearningDirection,
  type ProficiencyLevel,
  type RegionCode,
  type TermVariant,
} from '../data/blueprints';
import { getUiCopy } from '../utils/i18n';

export interface SummaryVocabItem {
  id: string;
  variants: Record<RegionCode, TermVariant>;
  english: string;
}

interface RoundSummaryModalProps {
  sheetNumber: string;
  sheetTitle: string;
  mode: Exclude<GameMode, 'estudio'>;
  direction: LearningDirection;
  region: RegionCode;
  proficiency: ProficiencyLevel;
  score: number;
  highScore: number;
  isNewHigh: boolean;
  correctCount: number;
  totalAttempts: number;
  bestStreak: number;
  outOfLives: boolean;
  missedInRound: SummaryVocabItem[];
  isLastSheet: boolean;
  onSpeakItem: (item: SummaryVocabItem) => void;
  onRestart: () => void;
  onNextLevel: () => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  sheetNumber,
  sheetTitle,
  mode,
  direction,
  region,
  proficiency,
  score,
  highScore,
  isNewHigh,
  correctCount,
  totalAttempts,
  bestStreak,
  outOfLives,
  missedInRound,
  isLastSheet,
  onSpeakItem,
  onRestart,
  onNextLevel,
}) => {
  const copy = getUiCopy(proficiency, direction);
  const accuracy = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 0;

  const headline = outOfLives
    ? copy.summary.gameOver
    : mode === 'rapido'
      ? copy.summary.timeUp
      : copy.summary.planComplete;

  const primaryNextLabel = isLastSheet ? copy.summary.firstSheet : copy.summary.nextPlan;
  const secondaryRepeatLabel = outOfLives ? copy.summary.playAgain : copy.summary.repeatSheet;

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
            <h2
              id="round-summary-title"
              className="mt-1 flex items-center gap-2 text-xl font-bold text-[#0f172a]"
            >
              {outOfLives && <HeartCrack className="w-5 h-5 text-[#dc2626] shrink-0" aria-hidden="true" />}
              <span>{headline}</span>
            </h2>
          </div>
          {isNewHigh && (
            <div className="flex items-center gap-1.5 text-[#16a34a] text-xs font-mono-tech font-bold shrink-0">
              <Trophy className="w-4 h-4" aria-hidden="true" />
              <span>{copy.summary.newRecord}</span>
            </div>
          )}
        </div>

        {/* Key Metrics */}
        <div className="mt-5 grid grid-cols-3 gap-3 py-3.5 border-y border-[#e2e8f0]">
          <div>
            <p className="text-xs text-[#64748b]">{copy.summary.score}</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-[#16a34a]">{score}</p>
            <p className="font-mono-tech text-[11px] text-[#64748b]">
              {copy.summary.best} {highScore}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748b]">{copy.summary.accuracy}</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-[#0f172a]">{accuracy}%</p>
            <p className="font-mono-tech text-[11px] text-[#64748b]">
              {correctCount}/{totalAttempts} {copy.summary.taps}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748b]">{copy.summary.bestStreak}</p>
            <p className="mt-0.5 font-mono-tech text-xl font-bold text-[#0d9488]">×{bestStreak}</p>
            <p className="font-mono-tech text-[11px] text-[#64748b]">{copy.summary.inARow}</p>
          </div>
        </div>

        {/* Missed Terms Review */}
        {missedInRound.length > 0 ? (
          <div className="mt-4 flex-1 min-h-0 overflow-y-auto">
            <p className="text-xs font-semibold text-[#dc2626]">{copy.summary.missedHeader}</p>
            <ul className="mt-2 divide-y divide-[#e2e8f0] border-t border-[#e2e8f0]">
              {missedInRound.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => onSpeakItem(h)}
                    className="w-full min-h-[44px] py-2 px-1 flex items-center justify-between gap-3 text-left hover:bg-[#f8fafc] transition rounded"
                  >
                    <div className="min-w-0">
                      <p className="font-mono-tech text-sm font-bold text-[#0f172a] truncate">
                        {getTargetTerm(h, direction, region)}
                      </p>
                      <p className="text-xs text-[#64748b] truncate">
                        {direction === 'bilingual'
                          ? `Formal: ${formatCallout(h, 'formal')}`
                          : `${getReferenceTerm(h, direction, region)} · Formal: ${formatCallout(h, 'formal')}`}
                      </p>
                    </div>
                    <Volume2 className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-4 text-sm font-medium text-[#16a34a]">{copy.summary.cleanRound}</p>
        )}

        {/* Actions: Primary Teal "Next Sheet" (top on mobile, right on desktop) + Secondary neutral "Repeat Sheet" */}
        <div className="mt-5 flex flex-col sm:flex-row-reverse gap-2.5">
          <button
            type="button"
            onClick={onNextLevel}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-[#0d9488] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0f766e] active:scale-[0.98] transition whitespace-nowrap shadow-xs"
          >
            <span>{primaryNextLabel}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#f8fafc] hover:border-[#94a3b8] hover:text-[#0f172a] active:scale-[0.98] transition whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>{secondaryRepeatLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
