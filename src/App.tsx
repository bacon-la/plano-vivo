import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LEVELS,
  formatCallout,
  getLevelById,
  REGION_META,
  type BlueprintHotspot,
  type GameMode,
  type LevelId,
  type RegionCode,
} from './data/blueprints';
import { BlueprintCanvas, type CanvasFeedback } from './components/BlueprintCanvas';
import { FlashcardModal } from './components/FlashcardModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { RoundSummaryModal } from './components/RoundSummaryModal';
import { playCompleteSound, playCorrectSound, playTapSound, playWrongSound } from './utils/sound';
import { speakSpanish, stopSpeaking } from './utils/speech';
import {
  buildPrioritizedQueue,
  loadProgress,
  pickWeightedNextHotspot,
  recordHit,
  recordMiss,
  saveProgress,
  scoreKey,
  updateHighScore,
  type PersistedProgress,
} from './utils/storage';

const RAPIDO_DURATION_SEC = 60;
const IDENTIFICAR_MAX_LIVES = 3;

const LEVEL_SHORT_LABELS: Record<LevelId, string> = {
  'estructura-techo': '1. Techo',
  'aberturas-acabados': '2. Muro',
  'cuarto-mecanico': '3. MEP',
};

const MODE_LABELS: Record<GameMode, string> = {
  identificar: 'Identificar',
  rapido: 'Rápido',
  estudio: 'Estudio',
};

function streakMultiplier(streak: number): number {
  if (streak >= 8) return 3;
  if (streak >= 5) return 2;
  if (streak >= 3) return 1.5;
  return 1;
}

export default function App() {
  const [progress, setProgress] = useState<PersistedProgress>(() => loadProgress());
  const [levelId, setLevelId] = useState<LevelId>('estructura-techo');
  const [mode, setMode] = useState<GameMode>('identificar');

  const level = useMemo(() => getLevelById(levelId), [levelId]);
  const region = progress.region;
  const audioEnabled = progress.voiceEnabled;

  // Game round state
  const [queue, setQueue] = useState<BlueprintHotspot[]>(() =>
    buildPrioritizedQueue(getLevelById('estructura-techo').hotspots, loadProgress().missedTerms)
  );
  const [queueIndex, setQueueIndex] = useState(0);
  const [rapidoTarget, setRapidoTarget] = useState<BlueprintHotspot>(
    () => getLevelById('estructura-techo').hotspots[0]
  );
  const [rapidoRunning, setRapidoRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(RAPIDO_DURATION_SEC);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [lives, setLives] = useState(IDENTIFICAR_MAX_LIVES);
  const [foundIds, setFoundIds] = useState<Set<string>>(() => new Set());
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [missedIdsInRound, setMissedIdsInRound] = useState<Set<string>>(() => new Set());

  const [roundEnded, setRoundEnded] = useState(false);
  const [isNewHigh, setIsNewHigh] = useState(false);

  // Two-step preview / aim state (used across Quiz, Timed, and Study modes)
  const [aimedId, setAimedId] = useState<string | null>(null);

  // Full-screen Flashcard Modal state + last answered hotspot for "Ver ficha" in Quiz mode
  const [flashcardHotspotId, setFlashcardHotspotId] = useState<string | null>(null);
  const [lastAnsweredId, setLastAnsweredId] = useState<string | null>(null);

  // Transient visual feedback state
  const [flashTargetId, setFlashTargetId] = useState<string | null>(null);
  const [wrongTapId, setWrongTapId] = useState<string | null>(null);
  const [lastCorrectId, setLastCorrectId] = useState<string | null>(null);
  const [canvasFeedback, setCanvasFeedback] = useState<CanvasFeedback | null>(null);
  const [bannerStatus, setBannerStatus] = useState<{
    kind: 'correct' | 'wrong';
    text: string;
  } | null>(null);

  const timersRef = useRef<number[]>([]);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const clearFeedbackTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const speakIfEnabled = useCallback(
    (text: string, overrideRegion?: RegionCode) => {
      if (!progressRef.current.voiceEnabled) return;
      speakSpanish(text, overrideRegion ?? progressRef.current.region);
    },
    []
  );

  const activeTarget: BlueprintHotspot | null =
    mode === 'identificar'
      ? queue[queueIndex] ?? null
      : mode === 'rapido'
        ? rapidoTarget
        : null;

  const aimedHotspot = useMemo(
    () => (aimedId ? level.hotspots.find((h) => h.id === aimedId) ?? null : null),
    [level.hotspots, aimedId]
  );

  const flashcardHotspot = useMemo(
    () => (flashcardHotspotId ? level.hotspots.find((h) => h.id === flashcardHotspotId) ?? null : null),
    [level.hotspots, flashcardHotspotId]
  );

  const lastAnsweredHotspot = useMemo(
    () => (lastAnsweredId ? level.hotspots.find((h) => h.id === lastAnsweredId) ?? null : null),
    [level.hotspots, lastAnsweredId]
  );

  const resetRound = useCallback(
    (nextLevelId: LevelId, nextMode: GameMode, autoSpeak = false) => {
      clearFeedbackTimers();
      stopSpeaking();
      const targetLevel = getLevelById(nextLevelId);
      const currentMissed = progressRef.current.missedTerms;

      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setLives(IDENTIFICAR_MAX_LIVES);
      setFoundIds(new Set());
      setCorrectCount(0);
      setTotalAttempts(0);
      setMissedIdsInRound(new Set());
      setRoundEnded(false);
      setIsNewHigh(false);
      setFlashTargetId(null);
      setWrongTapId(null);
      setLastCorrectId(null);
      setCanvasFeedback(null);
      setBannerStatus(null);
      setFlashcardHotspotId(null);
      setLastAnsweredId(null);
      setTimeLeft(RAPIDO_DURATION_SEC);
      setRapidoRunning(false);

      if (nextMode === 'identificar') {
        const nextQueue = buildPrioritizedQueue(targetLevel.hotspots, currentMissed);
        setQueue(nextQueue);
        setQueueIndex(0);
        setAimedId(null);
        if (autoSpeak && nextQueue[0]) {
          speakIfEnabled(nextQueue[0].variants[progressRef.current.region].spoken);
        }
      } else if (nextMode === 'rapido') {
        const first = pickWeightedNextHotspot(targetLevel.hotspots, currentMissed);
        setRapidoTarget(first);
        setAimedId(null);
      } else {
        setAimedId(targetLevel.hotspots[0]?.id ?? null);
      }
    },
    [clearFeedbackTimers, speakIfEnabled]
  );

  useEffect(() => {
    return () => {
      clearFeedbackTimers();
      stopSpeaking();
    };
  }, [clearFeedbackTimers]);

  // Rápido 60-second countdown timer (pauses cleanly while inspecting a flashcard)
  useEffect(() => {
    if (mode !== 'rapido' || !rapidoRunning || roundEnded || flashcardHotspotId !== null) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [mode, rapidoRunning, roundEnded, flashcardHotspotId]);

  // Finish Rápido sprint when timer reaches 0
  useEffect(() => {
    if (mode === 'rapido' && rapidoRunning && timeLeft <= 0 && !roundEnded) {
      setRapidoRunning(false);
      setAimedId(null);
      setRoundEnded(true);
      const result = updateHighScore(progressRef.current, levelId, 'rapido', score);
      setProgress(result.progress);
      setIsNewHigh(result.isNewHigh);
      if (progressRef.current.sfxEnabled) playCompleteSound();
    }
  }, [mode, rapidoRunning, timeLeft, roundEnded, levelId, score]);

  const handleSelectLevel = (nextId: LevelId) => {
    if (nextId === levelId) return;
    setLevelId(nextId);
    resetRound(nextId, mode, mode === 'identificar');
  };

  const handleSelectMode = (nextMode: GameMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    resetRound(levelId, nextMode, nextMode === 'identificar');
  };

  const handleSelectRegion = (nextRegion: RegionCode) => {
    const updated: PersistedProgress = { ...progress, region: nextRegion };
    setProgress(updated);
    saveProgress(updated);

    if (flashcardHotspot) {
      if (updated.voiceEnabled) speakSpanish(flashcardHotspot.variants[nextRegion].spoken, nextRegion);
    } else if (mode === 'estudio' && aimedHotspot) {
      if (updated.voiceEnabled) speakSpanish(aimedHotspot.variants[nextRegion].spoken, nextRegion);
    } else if (activeTarget && !roundEnded && (mode === 'identificar' || rapidoRunning)) {
      if (updated.voiceEnabled) speakSpanish(activeTarget.variants[nextRegion].spoken, nextRegion);
    }
  };

  const handleToggleAudio = () => {
    const nextEnabled = !progress.voiceEnabled;
    if (!nextEnabled) stopSpeaking();
    const updated: PersistedProgress = {
      ...progress,
      voiceEnabled: nextEnabled,
      sfxEnabled: nextEnabled,
    };
    setProgress(updated);
    saveProgress(updated);
  };

  const handleStartRapido = () => {
    resetRound(levelId, 'rapido', false);
    const first = pickWeightedNextHotspot(level.hotspots, progressRef.current.missedTerms);
    setRapidoTarget(first);
    setRapidoRunning(true);
    speakIfEnabled(first.variants[region].spoken);
  };

  const finishIdentificarRound = useCallback(
    (finalScore: number) => {
      setAimedId(null);
      setRoundEnded(true);
      const result = updateHighScore(progressRef.current, levelId, 'identificar', finalScore);
      setProgress(result.progress);
      setIsNewHigh(result.isNewHigh);
      if (progressRef.current.sfxEnabled) playCompleteSound();
    },
    [levelId]
  );

  // STEP 1 (Preview / Aim): Highlight part cleanly without submitting
  const handlePreviewHotspot = useCallback(
    (hotspot: BlueprintHotspot) => {
      if (mode === 'estudio') {
        setAimedId(hotspot.id);
        if (progressRef.current.sfxEnabled) playTapSound();
        speakIfEnabled(hotspot.variants[progressRef.current.region].spoken);
        return;
      }

      if (roundEnded) return;
      if (mode === 'rapido' && !rapidoRunning) return;

      setAimedId(hotspot.id);
      if (progressRef.current.sfxEnabled) playTapSound();
    },
    [mode, roundEnded, rapidoRunning, speakIfEnabled]
  );

  // STEP 2 (Confirm / Lock In): Triggered by 600ms hold OR tapping "Confirmar" / "Ver ficha"
  const handleConfirmHotspot = useCallback(
    (hotspot: BlueprintHotspot) => {
      // In Estudio mode, confirming opens the full-screen scrollable Flashcard Modal
      if (mode === 'estudio') {
        setAimedId(hotspot.id);
        setFlashcardHotspotId(hotspot.id);
        if (progressRef.current.sfxEnabled) playTapSound();
        speakIfEnabled(hotspot.variants[progressRef.current.region].spoken);
        return;
      }

      if (roundEnded) return;
      if (mode === 'rapido' && !rapidoRunning) {
        return;
      }
      if (!activeTarget) return;

      // Clear preview highlight before evaluating
      setAimedId(null);
      setLastAnsweredId(activeTarget.id);
      setTotalAttempts((n) => n + 1);
      const isMatch = hotspot.id === activeTarget.id;

      if (isMatch) {
        const nextStreak = streak + 1;
        const mult = streakMultiplier(nextStreak);
        const pts = Math.round(100 * mult);
        const nextScore = score + pts;

        setScore(nextScore);
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));
        setCorrectCount((c) => c + 1);
        setProgress((prev) => recordHit(prev, activeTarget.id));

        setWrongTapId(null);
        setFlashTargetId(null);
        setLastCorrectId(hotspot.id);
        setCanvasFeedback({
          type: 'correct',
          tappedId: hotspot.id,
          targetId: activeTarget.id,
          pointsDelta: pts,
          nonce: Date.now(),
        });
        setBannerStatus({
          kind: 'correct',
          text: `Correcto · +${pts} pts · ${activeTarget.english}`,
        });

        if (progressRef.current.sfxEnabled) playCorrectSound(nextStreak);

        if (mode === 'identificar') {
          const nextFound = new Set(foundIds);
          nextFound.add(activeTarget.id);
          setFoundIds(nextFound);

          const nextIdx = queueIndex + 1;
          if (nextIdx >= queue.length) {
            scheduleTimeout(() => {
              setLastCorrectId(null);
              finishIdentificarRound(nextScore);
            }, 520);
          } else {
            const nextTerm = queue[nextIdx];
            scheduleTimeout(() => {
              setLastCorrectId(null);
              setCanvasFeedback(null);
              setQueueIndex(nextIdx);
              speakIfEnabled(nextTerm.variants[progressRef.current.region].spoken);
            }, 620);
          }
        } else if (mode === 'rapido') {
          const nextTerm = pickWeightedNextHotspot(
            level.hotspots,
            progressRef.current.missedTerms,
            activeTarget.id
          );
          scheduleTimeout(() => {
            setLastCorrectId(null);
            setCanvasFeedback(null);
            setRapidoTarget(nextTerm);
            speakIfEnabled(nextTerm.variants[progressRef.current.region].spoken);
          }, 420);
        }
      } else {
        // Wrong answer
        setStreak(0);
        setProgress((prev) => recordMiss(prev, activeTarget.id));
        setMissedIdsInRound((prev) => {
          const next = new Set(prev);
          next.add(activeTarget.id);
          return next;
        });

        setWrongTapId(hotspot.id);
        setFlashTargetId(activeTarget.id);
        if (progressRef.current.sfxEnabled) playWrongSound();

        const tappedLabel = formatCallout(hotspot, region);
        const targetLabel = formatCallout(activeTarget, region);

        if (mode === 'rapido') {
          setTimeLeft((t) => Math.max(0, t - 2));
          setCanvasFeedback({
            type: 'wrong',
            tappedId: hotspot.id,
            targetId: activeTarget.id,
            timeDelta: -2,
            nonce: Date.now(),
          });
          setBannerStatus({
            kind: 'wrong',
            text: `−2s · Eso es ${tappedLabel} — Mira ${targetLabel} en ámbar`,
          });

          scheduleTimeout(() => {
            setWrongTapId(null);
            setFlashTargetId(null);
            setCanvasFeedback(null);
          }, 1050);
        } else {
          const nextLives = lives - 1;
          setLives(nextLives);
          setCanvasFeedback({
            type: 'wrong',
            tappedId: hotspot.id,
            targetId: activeTarget.id,
            nonce: Date.now(),
          });
          setBannerStatus({
            kind: 'wrong',
            text: `Eso es ${tappedLabel} — ${targetLabel} destella en ámbar`,
          });

          if (nextLives <= 0) {
            scheduleTimeout(() => {
              finishIdentificarRound(score);
            }, 950);
          } else {
            scheduleTimeout(() => {
              setWrongTapId(null);
              setFlashTargetId(null);
              setCanvasFeedback(null);
            }, 1150);
          }
        }
      }
    },
    [
      mode,
      roundEnded,
      rapidoRunning,
      activeTarget,
      streak,
      score,
      foundIds,
      queueIndex,
      queue,
      level.hotspots,
      region,
      lives,
      scheduleTimeout,
      finishIdentificarRound,
      speakIfEnabled,
    ]
  );

  // Study / Flashcard deck stepping
  const studyIndex = useMemo(() => {
    const activeId = flashcardHotspotId ?? aimedId;
    if (!activeId) return -1;
    return level.hotspots.findIndex((h) => h.id === activeId);
  }, [level.hotspots, flashcardHotspotId, aimedId]);

  const stepStudy = useCallback(
    (delta: number, keepModalOpen = false) => {
      const len = level.hotspots.length;
      if (len === 0) return;
      const nextIdx = studyIndex < 0 ? 0 : (studyIndex + delta + len) % len;
      const nextHotspot = level.hotspots[nextIdx];
      setAimedId(nextHotspot.id);
      if (keepModalOpen) {
        setFlashcardHotspotId(nextHotspot.id);
      }
      if (progressRef.current.sfxEnabled) playTapSound();
      speakIfEnabled(nextHotspot.variants[progressRef.current.region].spoken);
    },
    [level.hotspots, studyIndex, speakIfEnabled]
  );

  // Derived HUD metrics
  const currentHighScore =
    mode === 'estudio'
      ? 0
      : progress.highScores[scoreKey(levelId, mode)] ?? 0;

  const missedCountsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [id, rec] of Object.entries(progress.missedTerms)) {
      map[id] = rec.misses;
    }
    return map;
  }, [progress.missedTerms]);

  const missedInRoundList = useMemo(
    () => level.hotspots.filter((h) => missedIdsInRound.has(h.id)),
    [level.hotspots, missedIdsInRound]
  );

  const currentLevelIdx = BLUEPRINT_LEVELS.findIndex((l) => l.id === levelId);
  const hasNextLevel = currentLevelIdx < BLUEPRINT_LEVELS.length - 1;

  const isPrioritizedReview =
    activeTarget !== null && (progress.missedTerms[activeTarget.id]?.misses ?? 0) > 0;

  const formattedTime = `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#0f172a] text-slate-100 overflow-hidden">
      <OfflineIndicator />

      {/* ================================================================= */}
      {/* TOP BAR: Brand Wordmark + Layer Selector + Regional Toggle + PWA  */}
      {/* ================================================================= */}
      <header className="w-full border-b border-slate-800 bg-[#0f172a]/95 backdrop-blur-xs shrink-0 z-20">
        <div className="mx-auto max-w-7xl px-3 sm:px-5 h-12 sm:h-14 flex items-center justify-between gap-2 sm:gap-6">
          <div className="flex items-center gap-4 min-w-0 shrink-0">
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
              Plano<span className="text-amber-400">Vivo</span>
            </span>

            {/* Layer Selector (Desktop inline) */}
            <nav
              aria-label="Selector de planos"
              className="hidden md:flex items-center gap-1 rounded-lg bg-slate-900/90 p-1 border border-slate-800"
            >
              {BLUEPRINT_LEVELS.map((lvl) => {
                const active = lvl.id === levelId;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => handleSelectLevel(lvl.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-800 text-amber-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="font-mono-tech mr-1.5 opacity-75">{lvl.sheetNumber}</span>
                    {lvl.title}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Regional Toggle */}
            <div
              role="group"
              aria-label="Variante regional de español"
              className="flex items-center rounded-lg bg-slate-900 p-0.5 border border-slate-800"
            >
              {(['obra', 'formal', 'espana'] as RegionCode[]).map((code) => {
                const active = region === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectRegion(code)}
                    title={REGION_META[code].description}
                    className={`min-h-[32px] px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {REGION_META[code].shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Audio Toggle */}
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-label={audioEnabled ? 'Silenciar voz y sonidos' : 'Activar voz y sonidos'}
              title={audioEnabled ? 'Voz y sonidos activos' : 'Silenciado'}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white transition shrink-0"
            >
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-teal-300" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
              )}
            </button>

            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* COMPACT HUD: Mode Switcher + Mobile Layers + Unboxed Metrics      */}
      {/* ================================================================= */}
      <div className="w-full border-b border-slate-800/90 bg-[#1e293b]/70 shrink-0">
        <div className="mx-auto max-w-7xl px-3 sm:px-5 py-1.5 sm:py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
            <div
              role="tablist"
              aria-label="Modo de juego"
              className="flex items-center gap-1 rounded-lg bg-[#0f172a] p-0.5 border border-slate-800"
            >
              {(['identificar', 'rapido', 'estudio'] as GameMode[]).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => handleSelectMode(m)}
                    className={`min-h-[32px] px-2.5 sm:px-3 rounded-md text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-800 text-teal-300 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {MODE_LABELS[m]}
                  </button>
                );
              })}
            </div>

            {/* Mobile-only compact Layer Selector */}
            <div
              aria-label="Capas de plano"
              className="flex md:hidden items-center gap-1 rounded-lg bg-[#0f172a] p-0.5 border border-slate-800"
            >
              {BLUEPRINT_LEVELS.map((lvl) => {
                const active = lvl.id === levelId;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => handleSelectLevel(lvl.id)}
                    className={`min-h-[32px] px-2 rounded-md text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-800 text-amber-400 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {LEVEL_SHORT_LABELS[lvl.id]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Clean Unboxed Tabular HUD Metrics */}
          <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto font-mono-tech text-xs text-slate-300">
            {mode === 'estudio' ? (
              <div className="flex items-center gap-2 text-slate-400">
                <span className="text-slate-200 font-medium">{level.title}</span>
                <span aria-hidden="true">·</span>
                <span>{level.hotspots.length} elementos</span>
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <span className="hidden sm:inline text-teal-300">Pellizca para zoom</span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2.5 sm:gap-3.5">
                  <span>
                    <span className="text-slate-400 mr-1">PTS</span>
                    <strong className="text-slate-50">{score}</strong>
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-400 mr-1">RACHA</span>
                    <strong className={streak >= 3 ? 'text-amber-400' : 'text-slate-100'}>
                      {streak}
                    </strong>
                    {streakMultiplier(streak) > 1 && (
                      <span className="text-amber-400 ml-1">×{streakMultiplier(streak)}</span>
                    )}
                  </span>

                  {mode === 'identificar' ? (
                    <>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-teal-300">
                        {foundIds.size}/{queue.length}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span
                        className="inline-flex items-center gap-1"
                        aria-label={`${lives} vidas restantes`}
                      >
                        {Array.from({ length: IDENTIFICAR_MAX_LIVES }).map((_, idx) => (
                          <Heart
                            key={idx}
                            className={`w-3.5 h-3.5 ${
                              idx < lives
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-700'
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span
                        className={`font-bold ${
                          timeLeft <= 10 && rapidoRunning
                            ? 'text-amber-400'
                            : 'text-teal-300'
                        }`}
                      >
                        {formattedTime}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {currentHighScore > 0 && (
                    <span className="hidden lg:inline text-slate-400">
                      RÉCORD {currentHighScore}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => resetRound(levelId, mode, mode === 'identificar')}
                    aria-label="Reiniciar ronda"
                    title="Reiniciar ronda"
                    className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* ZOOMABLE / PANNABLE ARCHITECTURAL SVG BLUEPRINT CANVAS (~65%+)    */}
      {/* ================================================================= */}
      <BlueprintCanvas
        level={level}
        mode={mode}
        region={region}
        foundIds={foundIds}
        aimedId={aimedId}
        flashTargetId={flashTargetId}
        wrongTapId={wrongTapId}
        lastCorrectId={lastCorrectId}
        feedback={canvasFeedback}
        missedCounts={missedCountsMap}
        disabled={roundEnded || (mode === 'rapido' && !rapidoRunning)}
        onPreviewHotspot={handlePreviewHotspot}
        onConfirmHotspot={handleConfirmHotspot}
      />

      {/* ================================================================= */}
      {/* BOTTOM BAR: COMPACT PREVIEW (ESTUDIO) OR TWO-STEP CALLOUT (QUIZ)  */}
      {/* ================================================================= */}
      {mode === 'estudio' ? (
        <section
          aria-label="Barra de vista previa de estudio"
          className="w-full border-t border-slate-700/80 bg-[#1e293b]/95 px-3 py-2.5 sm:px-6 sm:py-3 shrink-0"
        >
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-2.5 sm:gap-4">
            {aimedHotspot ? (
              <>
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => speakSpanish(aimedHotspot.variants[region].spoken, region)}
                    aria-label={`Pronunciar ${formatCallout(aimedHotspot, region)}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-teal-400/15 border border-teal-400/40 text-teal-300 hover:bg-teal-400/25 active:scale-[0.97] transition shrink-0"
                  >
                    <Volume2 className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <p className="font-mono-tech text-base sm:text-lg font-bold text-slate-50 truncate">
                        {formatCallout(aimedHotspot, region)}
                      </p>
                      <span className="hidden sm:inline text-xs font-medium text-teal-300 truncate">
                        {aimedHotspot.english}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      Punto {aimedHotspot.code} ({studyIndex + 1}/{level.hotspots.length}) · Mantén 0.6s o abre la ficha
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepStudy(-1, false)}
                    aria-label="Elemento anterior"
                    className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900/60 text-slate-200 hover:border-slate-500 hover:text-white transition"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepStudy(1, false)}
                    aria-label="Siguiente elemento"
                    className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900/60 text-slate-200 hover:border-slate-500 hover:text-white transition"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlashcardHotspotId(aimedHotspot.id)}
                    className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-lg bg-teal-400 text-slate-950 text-xs sm:text-sm font-semibold hover:bg-teal-300 active:scale-[0.98] transition whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    <span>Ver ficha</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-slate-300">
                  Toca cualquier punto del plano para resaltarlo, o mantén presionado para abrir su ficha completa.
                </p>
                <button
                  type="button"
                  onClick={() => stepStudy(1, true)}
                  className="min-h-[44px] px-4 rounded-lg bg-teal-400 text-slate-950 text-xs sm:text-sm font-semibold hover:bg-teal-300 transition whitespace-nowrap shrink-0"
                >
                  Abrir ficha 01
                </button>
              </div>
            )}
          </div>
        </section>
      ) : mode === 'rapido' && !rapidoRunning && !roundEnded ? (
        <section className="w-full border-t border-slate-700/80 bg-[#1e293b]/95 px-4 py-3.5 sm:px-6 shrink-0">
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-mono-tech text-sm sm:text-base font-bold text-slate-50">
                Modo Rápido · Sprint de 60 segundos
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                Toca para apuntar y mantén 0.6s o pulsa Confirmar · Error resta 2s y destella el objetivo en ámbar.
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartRapido}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Iniciar Sprint (60s)</span>
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-live="polite"
          className="w-full border-t border-slate-700/80 bg-[#1e293b]/95 px-3 py-2.5 sm:px-6 sm:py-3.5 shrink-0"
        >
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-2.5 sm:gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Encuentra en el plano</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-300">{REGION_META[region].shortLabel}</span>
                {isPrioritizedReview && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tech text-amber-400 font-bold">Repaso</span>
                  </>
                )}
              </div>

              {activeTarget && (
                <p className="mt-0.5 font-mono-tech text-lg sm:text-2xl font-bold text-slate-50 tracking-tight truncate">
                  {formatCallout(activeTarget, region)}
                </p>
              )}

              {/* Contextual Line: Aim Preview OR Post-Answer Feedback + "Ver ficha" */}
              {aimedHotspot ? (
                <p className="mt-0.5 text-xs font-medium text-amber-300 truncate">
                  Apuntando a Punto {aimedHotspot.code} · Mantén presionado o pulsa Confirmar
                </p>
              ) : bannerStatus ? (
                <div className="mt-0.5 flex items-center gap-2 min-w-0">
                  <p
                    className={`flex items-center gap-1.5 text-xs font-medium truncate ${
                      bannerStatus.kind === 'correct' ? 'text-teal-300' : 'text-amber-300'
                    }`}
                  >
                    {bannerStatus.kind === 'correct' ? (
                      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{bannerStatus.text}</span>
                  </p>
                  {lastAnsweredHotspot && (
                    <button
                      type="button"
                      onClick={() => setFlashcardHotspotId(lastAnsweredHotspot.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-300 underline decoration-teal-400/50 underline-offset-2 hover:text-teal-200 whitespace-nowrap shrink-0 py-1 px-1"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ver ficha</span>
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-0.5 text-xs text-slate-400 truncate">
                  Toca una pieza para resaltar · Mantén 0.6s o pulsa Confirmar
                </p>
              )}
            </div>

            {/* Right Thumb Action Group: Confirmar (when aiming) + Listen Button */}
            <div className="flex items-center gap-2 shrink-0">
              {aimedHotspot && (
                <button
                  type="button"
                  onClick={() => handleConfirmHotspot(aimedHotspot)}
                  className="min-h-[48px] px-4 sm:px-5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs sm:text-sm font-bold hover:bg-amber-400 active:scale-[0.97] transition whitespace-nowrap shrink-0 shadow-md shadow-amber-500/20"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                  <span>Confirmar</span>
                </button>
              )}

              {activeTarget && (
                <button
                  type="button"
                  onClick={() => speakSpanish(activeTarget.variants[region].spoken, region)}
                  aria-label={`Escuchar pronunciación de ${formatCallout(activeTarget, region)}`}
                  className="min-h-[48px] min-w-[48px] sm:px-3.5 inline-flex items-center justify-center gap-2 rounded-lg border border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 active:scale-[0.97] transition shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                >
                  <Volume2 className="w-5 h-5" aria-hidden="true" />
                  <span className="hidden md:inline text-xs font-semibold whitespace-nowrap">
                    Escuchar
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* FULL-SCREEN SCROLLABLE DEFINITION FLASHCARD MODAL                 */}
      {/* ================================================================= */}
      {flashcardHotspot && (
        <FlashcardModal
          level={level}
          hotspot={flashcardHotspot}
          region={region}
          missedCount={missedCountsMap[flashcardHotspot.id] ?? 0}
          allowDeckNavigation={mode === 'estudio'}
          onSpeak={(text, r) => speakSpanish(text, r ?? region)}
          onPrev={mode === 'estudio' ? () => stepStudy(-1, true) : undefined}
          onNext={mode === 'estudio' ? () => stepStudy(1, true) : undefined}
          onClose={() => setFlashcardHotspotId(null)}
        />
      )}

      {/* ================================================================= */}
      {/* ROUND / SPRINT SUMMARY MODAL                                      */}
      {/* ================================================================= */}
      {roundEnded && mode !== 'estudio' && (
        <RoundSummaryModal
          level={level}
          mode={mode}
          region={region}
          score={score}
          highScore={Math.max(currentHighScore, score)}
          isNewHigh={isNewHigh}
          correctCount={correctCount}
          totalAttempts={totalAttempts}
          bestStreak={bestStreak}
          outOfLives={mode === 'identificar' && lives <= 0}
          missedInRound={missedInRoundList}
          hasNextLevel={hasNextLevel}
          onSpeak={(text) => speakSpanish(text, region)}
          onRestart={() =>
            mode === 'rapido'
              ? handleStartRapido()
              : resetRound(levelId, mode, true)
          }
          onNextLevel={() => {
            if (!hasNextLevel) return;
            const next = BLUEPRINT_LEVELS[currentLevelIdx + 1].id;
            setLevelId(next);
            resetRound(next, mode, mode === 'identificar');
          }}
          onSwitchToStudy={() => {
            setMode('estudio');
            resetRound(levelId, 'estudio', false);
          }}
        />
      )}
    </div>
  );
}
