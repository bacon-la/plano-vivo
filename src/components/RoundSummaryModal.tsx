import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  RotateCcw,
  Star,
  Target,
  Volume2,
} from 'lucide-react';
import {
  formatCallout,
  getReferenceTerm,
  getTargetTerm,
  type GameMode,
  type InterfaceLang,
  type LearningDirection,
  type ProficiencyLevel,
  type RegionCode,
  type TermVariant,
} from '../data/blueprints';
import { getUiCopy } from '../utils/i18n';
import { calculateMasteryStars } from '../utils/storage';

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
  interfaceLang: InterfaceLang;
  region: RegionCode;
  proficiency: ProficiencyLevel;
  accuracyPct: number;
  firstTryCount: number;
  totalItemsCount: number;
  bestAccuracy: number;
  completions: number;
  isNewBest: boolean;
  isMissedDrill: boolean;
  missedInRound: SummaryVocabItem[];
  isLastSheet: boolean;
  onInspectItem: (item: SummaryVocabItem) => void;
  onSpeakItem: (item: SummaryVocabItem) => void;
  onPracticeMissed: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  sheetNumber,
  sheetTitle,
  mode,
  direction,
  interfaceLang,
  region,
  proficiency,
  accuracyPct,
  firstTryCount,
  totalItemsCount,
  bestAccuracy,
  completions,
  isNewBest,
  isMissedDrill,
  missedInRound,
  isLastSheet,
  onInspectItem,
  onSpeakItem,
  onPracticeMissed,
  onRestart,
  onNextLevel,
}) => {
  const copy = getUiCopy(proficiency, direction, interfaceLang);
  const clampedAccuracy = Math.max(0, Math.min(100, Math.round(accuracyPct)));
  const earnedStars = calculateMasteryStars(clampedAccuracy);
  const isMastered = earnedStars === 5;

  const headline = isMissedDrill
    ? copy.summary.drillComplete
    : mode === 'rapido'
      ? copy.summary.timeUp
      : copy.summary.planComplete;

  const primaryNextLabel = isLastSheet ? copy.summary.firstSheet : copy.summary.nextPlan;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="round-summary-title"
    >
      <div className="w-[calc(100vw-1rem)] max-w-lg rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] p-3.5 sm:p-4 shadow-2xl max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <p className="font-mono-tech text-xs sm:text-sm text-[#334155] truncate">
              {sheetNumber} · {sheetTitle}
            </p>
            <h2
              id="round-summary-title"
              className="mt-0.5 text-xl sm:text-2xl font-bold text-[#0f172a] leading-tight"
            >
              {headline}
            </h2>
          </div>

          {isNewBest && !isMissedDrill && (
            <span className="inline-flex items-center gap-1 rounded border border-[#99f6e4] bg-[#f0fdfa] px-2 py-0.5 font-mono-tech text-xs font-bold text-[#0f766e] shrink-0">
              <Award className="w-3.5 h-3.5 text-[#0d9488]" aria-hidden="true" />
              <span>{copy.summary.newBest}</span>
            </span>
          )}
        </div>

        {/* 5-Star Mastery Display */}
        <div className="mt-2.5 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2.5 flex flex-col items-center text-center gap-1.5">
          <div
            className="flex items-center gap-1.5"
            aria-label={`${earnedStars} / 5 stars`}
          >
            {Array.from({ length: 5 }).map((_, idx) => {
              const filled = idx < earnedStars;
              return (
                <Star
                  key={idx}
                  className={`w-7 h-7 transition-transform ${
                    filled
                      ? 'fill-[#f59e0b] text-[#f59e0b]'
                      : 'fill-none text-[#cbd5e1]'
                  }`}
                  aria-hidden="true"
                />
              );
            })}
          </div>

          <div className="flex items-baseline justify-center gap-2.5 flex-wrap">
            <span
              className={`font-mono-tech text-3xl font-bold tabular-nums leading-none ${
                isMastered
                  ? 'text-[#16a34a]'
                  : clampedAccuracy >= 70
                    ? 'text-[#0d9488]'
                    : 'text-[#0f172a]'
              }`}
            >
              {clampedAccuracy}%
            </span>
            {isMastered && (
              <span className="rounded border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-0.5 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#15803d]">
                {copy.summary.mastered}
              </span>
            )}
          </div>

          {/* Sub-metrics row */}
          <div className="w-full pt-1.5 mt-0.5 border-t border-[#e2e8f0] flex items-center justify-center gap-2.5 sm:gap-3.5 font-mono-tech text-xs sm:text-sm text-[#334155] tabular-nums flex-wrap">
            <span>
              <span className="text-[#475569] mr-1">{copy.summary.firstTry}:</span>
              <strong className="text-[#0f172a]">
                {firstTryCount}/{totalItemsCount}
              </strong>
            </span>
            <span className="text-[#cbd5e1]" aria-hidden="true">
              ·
            </span>
            <span>
              <span className="text-[#475569] mr-1">{copy.summary.bestAccuracy}:</span>
              <strong className="text-[#0d9488]">{bestAccuracy}%</strong>
            </span>
            {completions > 0 && (
              <>
                <span className="text-[#cbd5e1]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#475569]">{copy.summary.completionsLabel(completions)}</span>
              </>
            )}
          </div>
        </div>

        {/* Missed Callouts List (Tap any row to open full Flashcard / Onboarding modal) */}
        {missedInRound.length > 0 ? (
          <div className="mt-3 flex-1 min-h-0 flex flex-col">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-semibold text-[#dc2626]">{copy.summary.missedHeader}</p>
            </div>
            <p className="text-xs sm:text-sm text-[#334155] mt-0.5">{copy.summary.missedTapHint}</p>
            <ul className="mt-1.5 flex-1 min-h-0 overflow-y-auto divide-y divide-[#e2e8f0] border-y border-[#e2e8f0]">
              {missedInRound.map((item) => (
                <li key={item.id} className="flex items-center gap-1.5 py-1.5">
                  <button
                    type="button"
                    onClick={() => onInspectItem(item)}
                    className="flex-1 min-w-0 min-h-[44px] px-1.5 flex items-center justify-between gap-2 text-left rounded hover:bg-[#f8fafc] active:bg-[#f0fdfa] transition group"
                  >
                    <div className="min-w-0">
                      <p className="font-mono-tech text-base font-bold text-[#0f172a] group-hover:text-[#0f766e] truncate">
                        {getTargetTerm(item, direction, region)}
                      </p>
                      <p className="text-sm text-[#334155] truncate">
                        {direction === 'bilingual' || direction === 'plan-reading'
                          ? `Formal: ${formatCallout(item, 'formal')}`
                          : `${getReferenceTerm(item, direction, region)} · Formal: ${formatCallout(item, 'formal')}`}
                      </p>
                    </div>
                    <BookOpen
                      className="w-4 h-4 text-[#0d9488] opacity-80 group-hover:opacity-100 shrink-0"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onSpeakItem(item)}
                    aria-label={`${copy.prompt.listen}: ${getTargetTerm(item, direction, region)}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md border border-[#e2e8f0] bg-white text-[#0d9488] hover:border-[#0d9488] hover:bg-[#f0fdfa] active:scale-[0.96] transition shrink-0"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-3 text-base font-semibold text-[#16a34a] text-center">
            {copy.summary.cleanRound}
          </p>
        )}

        {/* Actions: Primary Teal "Next Sheet" + Secondary "Practice Missed" (if any) & "Repeat Sheet" */}
        <div className="mt-3.5 space-y-2">
          <div className="flex flex-col sm:flex-row-reverse gap-2">
            <button
              type="button"
              onClick={onNextLevel}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-[#0d9488] px-3.5 py-2 text-sm sm:text-base font-semibold text-white hover:bg-[#0f766e] active:scale-[0.98] transition whitespace-nowrap shadow-xs"
            >
              <span>{primaryNextLabel}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            {missedInRound.length > 0 && (
              <button
                type="button"
                onClick={onPracticeMissed}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-[#0d9488] bg-[#f0fdfa] px-3.5 py-2 text-sm sm:text-base font-semibold text-[#0f766e] hover:bg-[#ccfbf1]/60 active:scale-[0.98] transition whitespace-nowrap"
              >
                <Target className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.summary.practiceMissed(missedInRound.length)}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-md border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm sm:text-base font-medium text-[#334155] hover:bg-[#f8fafc] hover:border-[#94a3b8] hover:text-[#0f172a] active:scale-[0.98] transition whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>{copy.summary.repeatSheet}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
