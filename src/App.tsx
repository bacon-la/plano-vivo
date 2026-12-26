import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  BookText,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Heart,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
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
  type DefinitionLang,
  type GameMode,
  type LevelId,
  type RegionCode,
} from './data/blueprints';
import { BlueprintCanvas, type CanvasFeedback } from './components/BlueprintCanvas';
import { CustomPlanCanvas } from './components/CustomPlanCanvas';
import { DefinitionModal } from './components/DefinitionModal';
import { FlashcardModal } from './components/FlashcardModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { RoundSummaryModal } from './components/RoundSummaryModal';
import { SettingsModal } from './components/SettingsModal';
import { UploadPlanModal } from './components/UploadPlanModal';
import { hasStoredApiKey } from './services/planScanner';
import {
  deleteCalloutFromPlan,
  deleteCustomPlan,
  getAllCustomPlans,
  type CustomPlanCallout,
  type CustomPlanDeck,
} from './utils/customPlansDb';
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

type ActiveSource =
  | { kind: 'builtin'; levelId: LevelId }
  | { kind: 'custom'; planId: string };

type ActiveVocabItem = BlueprintHotspot | CustomPlanCallout;

const LEVEL_TAB_LABELS: Record<LevelId, string> = {
  'estructura-techo': 'Techo',
  plomeria: 'Plomería',
  electricidad: 'Eléctrico',
  'cuarto-mecanico': 'MEP',
};

function streakMultiplier(streak: number): number {
  if (streak >= 8) return 3;
  if (streak >= 5) return 2;
  if (streak >= 3) return 1.5;
  return 1;
}

export default function App() {
  const [progress, setProgress] = useState<PersistedProgress>(() => loadProgress());
  const [activeSource, setActiveSource] = useState<ActiveSource>({
    kind: 'builtin',
    levelId: 'estructura-techo',
  });
  const [mode, setMode] = useState<GameMode>('identificar');

  // Custom user-uploaded plans loaded from IndexedDB
  const [customPlans, setCustomPlans] = useState<CustomPlanDeck[]>([]);
  const [showMyPlansMenu, setShowMyPlansMenu] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [hasApiKey, setHasApiKey] = useState<boolean>(() => hasStoredApiKey());
  const myPlansDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    getAllCustomPlans().then((plans) => {
      if (active) setCustomPlans(plans);
    });
    return () => {
      active = false;
    };
  }, []);

  // Close Mis Planos dropdown when clicking outside
  useEffect(() => {
    if (!showMyPlansMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        myPlansDropdownRef.current &&
        !myPlansDropdownRef.current.contains(e.target as Node)
      ) {
        setShowMyPlansMenu(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [showMyPlansMenu]);

  const activeCustomPlan = useMemo(
    () =>
      activeSource.kind === 'custom'
        ? customPlans.find((p) => p.id === activeSource.planId) ?? null
        : null,
    [activeSource, customPlans]
  );

  const builtInLevel = useMemo(
    () =>
      getLevelById(
        activeSource.kind === 'builtin' ? activeSource.levelId : 'estructura-techo'
      ),
    [activeSource]
  );

  const isCustomActive = activeSource.kind === 'custom' && activeCustomPlan !== null;
  const activeSheetId = isCustomActive ? activeCustomPlan.id : builtInLevel.id;
  const activeSheetNumber = isCustomActive
    ? activeCustomPlan.sheetCode
    : builtInLevel.sheetNumber;
  const activeSheetTitle = isCustomActive ? activeCustomPlan.title : builtInLevel.title;

  const activeItems: ActiveVocabItem[] = useMemo(
    () => (isCustomActive ? activeCustomPlan.callouts : builtInLevel.hotspots),
    [isCustomActive, activeCustomPlan, builtInLevel]
  );

  const region = progress.region;
  const definitionLang = progress.definitionLang;
  const audioEnabled = progress.voiceEnabled;

  // Game round state
  const [queue, setQueue] = useState<ActiveVocabItem[]>(() =>
    buildPrioritizedQueue(getLevelById('estructura-techo').hotspots, loadProgress().missedTerms)
  );
  const [queueIndex, setQueueIndex] = useState(0);
  const [rapidoTarget, setRapidoTarget] = useState<ActiveVocabItem | null>(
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

  // Two-step preview / aim state
  const [aimedId, setAimedId] = useState<string | null>(null);

  // Modal states: Full Flashcard Modal + Dedicated Definition Card Modal
  const [flashcardItemId, setFlashcardItemId] = useState<string | null>(null);
  const [definitionItemId, setDefinitionItemId] = useState<string | null>(null);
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

  const speakIfEnabled = useCallback((text: string, overrideRegion?: RegionCode) => {
    if (!progressRef.current.voiceEnabled) return;
    speakSpanish(text, overrideRegion ?? progressRef.current.region);
  }, []);

  const activeTarget: ActiveVocabItem | null =
    mode === 'identificar'
      ? queue[queueIndex] ?? null
      : mode === 'rapido'
        ? rapidoTarget
        : null;

  const aimedItem = useMemo(
    () => (aimedId ? activeItems.find((h) => h.id === aimedId) ?? null : null),
    [activeItems, aimedId]
  );

  const flashcardItem = useMemo(
    () => (flashcardItemId ? activeItems.find((h) => h.id === flashcardItemId) ?? null : null),
    [activeItems, flashcardItemId]
  );

  const definitionItem = useMemo(
    () => (definitionItemId ? activeItems.find((h) => h.id === definitionItemId) ?? null : null),
    [activeItems, definitionItemId]
  );

  const lastAnsweredItem = useMemo(
    () => (lastAnsweredId ? activeItems.find((h) => h.id === lastAnsweredId) ?? null : null),
    [activeItems, lastAnsweredId]
  );

  const resetRoundWithItems = useCallback(
    (items: ActiveVocabItem[], nextMode: GameMode, autoSpeak = false) => {
      clearFeedbackTimers();
      stopSpeaking();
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
      setFlashcardItemId(null);
      setDefinitionItemId(null);
      setLastAnsweredId(null);
      setTimeLeft(RAPIDO_DURATION_SEC);
      setRapidoRunning(false);

      if (items.length === 0) {
        setQueue([]);
        setQueueIndex(0);
        setRapidoTarget(null);
        setAimedId(null);
        return;
      }

      if (nextMode === 'identificar') {
        const nextQueue = buildPrioritizedQueue(items, currentMissed);
        setQueue(nextQueue);
        setQueueIndex(0);
        setAimedId(null);
        if (autoSpeak && nextQueue[0]) {
          speakIfEnabled(nextQueue[0].variants[progressRef.current.region].spoken);
        }
      } else if (nextMode === 'rapido') {
        const first = pickWeightedNextHotspot(items, currentMissed);
        setRapidoTarget(first);
        setAimedId(null);
      } else {
        setAimedId(items[0]?.id ?? null);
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

  // Rápido 60-second countdown timer (built-in levels only; pauses cleanly on modals)
  useEffect(() => {
    if (
      isCustomActive ||
      mode !== 'rapido' ||
      !rapidoRunning ||
      roundEnded ||
      flashcardItemId !== null ||
      definitionItemId !== null ||
      showUploadModal ||
      showSettingsModal
    ) {
      return;
    }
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
  }, [
    isCustomActive,
    mode,
    rapidoRunning,
    roundEnded,
    flashcardItemId,
    definitionItemId,
    showUploadModal,
    showSettingsModal,
  ]);

  // Finish Rápido sprint when timer reaches 0
  useEffect(() => {
    if (!isCustomActive && mode === 'rapido' && rapidoRunning && timeLeft <= 0 && !roundEnded) {
      setRapidoRunning(false);
      setAimedId(null);
      setDefinitionItemId(null);
      setRoundEnded(true);
      const result = updateHighScore(progressRef.current, activeSheetId, 'rapido', score);
      setProgress(result.progress);
      setIsNewHigh(result.isNewHigh);
      if (progressRef.current.sfxEnabled) playCompleteSound();
    }
  }, [isCustomActive, mode, rapidoRunning, timeLeft, roundEnded, activeSheetId, score]);

  const handleSelectBuiltInLevel = (nextId: LevelId) => {
    setShowMyPlansMenu(false);
    if (activeSource.kind === 'builtin' && activeSource.levelId === nextId) return;
    setActiveSource({ kind: 'builtin', levelId: nextId });
    const lvl = getLevelById(nextId);
    resetRoundWithItems(lvl.hotspots, mode, mode === 'identificar');
  };

  const handleSelectCustomPlan = (plan: CustomPlanDeck, forcedMode?: 'identificar' | 'estudio') => {
    setShowMyPlansMenu(false);
    const nextMode: GameMode =
      forcedMode ?? (mode === 'rapido' ? 'identificar' : mode);
    setActiveSource({ kind: 'custom', planId: plan.id });
    setMode(nextMode);
    resetRoundWithItems(plan.callouts, nextMode, nextMode === 'identificar');
  };

  const handlePlanCreated = (plan: CustomPlanDeck) => {
    setCustomPlans((prev) => [plan, ...prev.filter((p) => p.id !== plan.id)]);
    setShowUploadModal(false);
    handleSelectCustomPlan(plan, 'identificar');
  };

  const handleDeleteCustomPlan = async (planId: string) => {
    await deleteCustomPlan(planId);
    setCustomPlans((prev) => prev.filter((p) => p.id !== planId));
    if (activeSource.kind === 'custom' && activeSource.planId === planId) {
      const fallback = getLevelById('estructura-techo');
      setActiveSource({ kind: 'builtin', levelId: fallback.id });
      resetRoundWithItems(fallback.hotspots, mode, mode === 'identificar');
    }
  };

  const handleDeleteCustomCallout = async (calloutId: string) => {
    if (!activeCustomPlan) return;
    const updated = await deleteCalloutFromPlan(activeCustomPlan.id, calloutId);
    if (!updated) return;

    setCustomPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setFlashcardItemId(null);
    setDefinitionItemId(null);

    if (updated.callouts.length === 0) {
      setAimedId(null);
      setQueue([]);
      return;
    }

    if (mode === 'estudio') {
      setAimedId(updated.callouts[0].id);
    } else {
      resetRoundWithItems(updated.callouts, 'identificar', false);
    }
  };

  const handleSelectMode = (nextMode: GameMode) => {
    if (nextMode === mode) return;
    if (isCustomActive && nextMode === 'rapido') return;
    setMode(nextMode);
    resetRoundWithItems(activeItems, nextMode, nextMode === 'identificar');
  };

  const handleSelectRegion = (nextRegion: RegionCode) => {
    const updated: PersistedProgress = { ...progress, region: nextRegion };
    setProgress(updated);
    saveProgress(updated);

    if (flashcardItem) {
      if (updated.voiceEnabled) speakSpanish(flashcardItem.variants[nextRegion].spoken, nextRegion);
    } else if (definitionItem) {
      if (updated.voiceEnabled) speakSpanish(definitionItem.variants[nextRegion].spoken, nextRegion);
    } else if (mode === 'estudio' && aimedItem) {
      if (updated.voiceEnabled) speakSpanish(aimedItem.variants[nextRegion].spoken, nextRegion);
    } else if (activeTarget && !roundEnded && (mode === 'identificar' || rapidoRunning)) {
      if (updated.voiceEnabled) speakSpanish(activeTarget.variants[nextRegion].spoken, nextRegion);
    }
  };

  const handleChangeDefinitionLang = useCallback((nextLang: DefinitionLang) => {
    setProgress((prev) => {
      if (prev.definitionLang === nextLang) return prev;
      const updated: PersistedProgress = { ...prev, definitionLang: nextLang };
      saveProgress(updated);
      return updated;
    });
  }, []);

  const handleToggleDefinitionLang = () => {
    handleChangeDefinitionLang(definitionLang === 'es' ? 'en' : 'es');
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
    if (isCustomActive) return;
    resetRoundWithItems(builtInLevel.hotspots, 'rapido', false);
    const first = pickWeightedNextHotspot(builtInLevel.hotspots, progressRef.current.missedTerms);
    setRapidoTarget(first);
    setRapidoRunning(true);
    speakIfEnabled(first.variants[region].spoken);
  };

  const finishIdentificarRound = useCallback(
    (finalScore: number) => {
      setAimedId(null);
      setDefinitionItemId(null);
      setRoundEnded(true);
      const result = updateHighScore(progressRef.current, activeSheetId, 'identificar', finalScore);
      setProgress(result.progress);
      setIsNewHigh(result.isNewHigh);
      if (progressRef.current.sfxEnabled) playCompleteSound();
    },
    [activeSheetId]
  );

  // STEP 1 (Preview / Aim): Highlight cleanly without submitting
  const handlePreviewItem = useCallback(
    (item: ActiveVocabItem) => {
      if (mode === 'estudio') {
        setAimedId(item.id);
        if (progressRef.current.sfxEnabled) playTapSound();
        speakIfEnabled(item.variants[progressRef.current.region].spoken);
        return;
      }

      if (roundEnded) return;
      if (mode === 'rapido' && !rapidoRunning) return;

      setAimedId(item.id);
      if (progressRef.current.sfxEnabled) playTapSound();
    },
    [mode, roundEnded, rapidoRunning, speakIfEnabled]
  );

  // STEP 2 (Confirm / Lock In): Triggered by 600ms hold OR tapping "Confirmar" / "Ver ficha"
  const handleConfirmItem = useCallback(
    (item: ActiveVocabItem) => {
      if (mode === 'estudio') {
        setAimedId(item.id);
        setFlashcardItemId(item.id);
        if (progressRef.current.sfxEnabled) playTapSound();
        speakIfEnabled(item.variants[progressRef.current.region].spoken);
        return;
      }

      if (roundEnded) return;
      if (mode === 'rapido' && !rapidoRunning) return;
      if (!activeTarget) return;

      setAimedId(null);
      setLastAnsweredId(activeTarget.id);
      setTotalAttempts((n) => n + 1);
      const isMatch = item.id === activeTarget.id;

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
        setLastCorrectId(item.id);
        setCanvasFeedback({
          type: 'correct',
          tappedId: item.id,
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
            activeItems,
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
        setStreak(0);
        setProgress((prev) => recordMiss(prev, activeTarget.id));
        setMissedIdsInRound((prev) => {
          const next = new Set(prev);
          next.add(activeTarget.id);
          return next;
        });

        setWrongTapId(item.id);
        setFlashTargetId(activeTarget.id);
        if (progressRef.current.sfxEnabled) playWrongSound();

        const tappedLabel = formatCallout(item, region);
        const targetLabel = formatCallout(activeTarget, region);

        if (mode === 'rapido') {
          setTimeLeft((t) => Math.max(0, t - 2));
          setCanvasFeedback({
            type: 'wrong',
            tappedId: item.id,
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
            tappedId: item.id,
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
      activeItems,
      region,
      lives,
      scheduleTimeout,
      finishIdentificarRound,
      speakIfEnabled,
    ]
  );

  // Study / Flashcard deck stepping
  const studyIndex = useMemo(() => {
    const activeId = flashcardItemId ?? aimedId;
    if (!activeId) return -1;
    return activeItems.findIndex((h) => h.id === activeId);
  }, [activeItems, flashcardItemId, aimedId]);

  const stepStudy = useCallback(
    (delta: number, keepModalOpen = false) => {
      const len = activeItems.length;
      if (len === 0) return;
      const nextIdx = studyIndex < 0 ? 0 : (studyIndex + delta + len) % len;
      const nextItem = activeItems[nextIdx];
      setAimedId(nextItem.id);
      if (keepModalOpen) {
        setFlashcardItemId(nextItem.id);
      }
      if (progressRef.current.sfxEnabled) playTapSound();
      speakIfEnabled(nextItem.variants[progressRef.current.region].spoken);
    },
    [activeItems, studyIndex, speakIfEnabled]
  );

  const currentHighScore =
    mode === 'estudio' ? 0 : progress.highScores[scoreKey(activeSheetId, mode)] ?? 0;

  const missedCountsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [id, rec] of Object.entries(progress.missedTerms)) {
      map[id] = rec.misses;
    }
    return map;
  }, [progress.missedTerms]);

  const missedInRoundList = useMemo(
    () => activeItems.filter((h) => missedIdsInRound.has(h.id)),
    [activeItems, missedIdsInRound]
  );

  const currentBuiltInIdx =
    activeSource.kind === 'builtin'
      ? BLUEPRINT_LEVELS.findIndex((l) => l.id === activeSource.levelId)
      : -1;
  const hasNextLevel =
    !isCustomActive &&
    currentBuiltInIdx >= 0 &&
    currentBuiltInIdx < BLUEPRINT_LEVELS.length - 1;

  const isPrioritizedReview =
    activeTarget !== null && (progress.missedTerms[activeTarget.id]?.misses ?? 0) > 0;

  const formattedTime = `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`;

  const availableModes: Array<{ id: GameMode; label: string }> = isCustomActive
    ? [
        { id: 'identificar', label: 'Señala el detalle' },
        { id: 'estudio', label: 'Estudio' },
      ]
    : [
        { id: 'identificar', label: 'Identificar' },
        { id: 'rapido', label: 'Rápido' },
        { id: 'estudio', label: 'Estudio' },
      ];

  const customModeSafe: 'identificar' | 'estudio' =
    mode === 'estudio' ? 'estudio' : 'identificar';

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-white text-[#0f172a] overflow-hidden">
      <OfflineIndicator />

      {/* ================================================================= */}
      {/* ARCHITECTURAL TITLE-BLOCK HEADER (BLACK-ON-WHITE CAD)             */}
      {/* ================================================================= */}
      <header className="w-full border-b border-[#cbd5e1] bg-white shrink-0 z-30">
        <div className="mx-auto max-w-7xl px-2.5 sm:px-5 h-12 sm:h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 lg:gap-4 min-w-0">
            {/* Wordmark */}
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className="font-mono-tech text-base sm:text-lg font-bold tracking-tight text-[#0f172a] whitespace-nowrap">
                Plano<span className="text-[#dc2626]">Vivo</span>
              </span>
            </div>

            {/* Desktop Architectural Sheet Tabs */}
            <nav
              aria-label="Hojas de plano"
              className="hidden lg:flex items-center gap-1 rounded-md bg-[#f8fafc] p-0.5 border border-[#cbd5e1]"
            >
              {BLUEPRINT_LEVELS.map((lvl) => {
                const active =
                  activeSource.kind === 'builtin' && activeSource.levelId === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => handleSelectBuiltInLevel(lvl.id)}
                    className={`min-h-[32px] px-2.5 rounded text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0f172a] text-white font-semibold'
                        : 'text-[#475569] hover:text-[#0f172a] hover:bg-white'
                    }`}
                  >
                    <span className="font-mono-tech mr-1 opacity-80">{lvl.sheetNumber}</span>
                    {LEVEL_TAB_LABELS[lvl.id]}
                  </button>
                );
              })}

              {/* Mis Planos Dropdown Trigger (Desktop) */}
              <div ref={myPlansDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowMyPlansMenu((prev) => !prev)}
                  aria-expanded={showMyPlansMenu}
                  className={`min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded text-xs font-medium transition whitespace-nowrap shrink-0 ${
                    isCustomActive
                      ? 'bg-[#0284c7] text-white font-semibold'
                      : 'text-[#334155] hover:text-[#0f172a] hover:bg-white'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mis Planos</span>
                  {customPlans.length > 0 && (
                    <span className="font-mono-tech text-[11px] opacity-85">
                      ({customPlans.length})
                    </span>
                  )}
                  <ChevronDown className="w-3 h-3 opacity-75" aria-hidden="true" />
                </button>

                {showMyPlansMenu && (
                  <div className="absolute left-0 top-full mt-1.5 w-80 rounded-md border border-[#cbd5e1] bg-white shadow-xl z-40 overflow-hidden">
                    <div className="px-3 py-2 border-b border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between">
                      <span className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#334155]">
                        Planos guardados offline
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMyPlansMenu(false);
                          setShowUploadModal(true);
                        }}
                        className="font-mono-tech text-[11px] font-bold text-[#0284c7] hover:underline"
                      >
                        + Subir nuevo
                      </button>
                    </div>
                    {customPlans.length === 0 ? (
                      <div className="p-4 text-xs text-[#64748b] space-y-2">
                        <p>Aún no has subido planos propios.</p>
                        <p>
                          Usa <strong className="text-[#0f172a]">+ Subir Plano</strong> para
                          convertir cualquier PDF o detalle en un nivel interactivo offline.
                        </p>
                      </div>
                    ) : (
                      <ul className="max-h-72 overflow-y-auto divide-y divide-[#e2e8f0]">
                        {customPlans.map((plan) => {
                          const selected =
                            activeSource.kind === 'custom' && activeSource.planId === plan.id;
                          return (
                            <li
                              key={plan.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 ${
                                selected ? 'bg-[#f0f9ff]' : 'hover:bg-[#f8fafc]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSelectCustomPlan(plan)}
                                className="flex-1 min-w-0 text-left py-0.5"
                              >
                                <p className="font-mono-tech text-xs font-bold text-[#0f172a] truncate">
                                  {plan.sheetCode} · {plan.title}
                                </p>
                                <p className="text-[11px] text-[#64748b] truncate">
                                  {plan.trade} · {plan.callouts.length}{' '}
                                  {plan.callouts.length === 1 ? 'etiqueta' : 'etiquetas'}
                                </p>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomPlan(plan.id)}
                                aria-label={`Eliminar plano ${plan.title}`}
                                title="Eliminar plano"
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[#64748b] hover:bg-[#fef2f2] hover:text-[#dc2626] transition shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* + Subir Plano Tab (Desktop) */}
              <button
                type="button"
                onClick={() => {
                  setShowMyPlansMenu(false);
                  setShowUploadModal(true);
                }}
                className="min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded border border-[#0284c7] bg-[#e0f2fe] text-[#0369a1] text-xs font-semibold hover:bg-[#bae6fd] transition whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                <span>Subir Plano</span>
              </button>
            </nav>
          </div>

          {/* Right Controls: Def ES/EN + Regional Toggle + Audio + Settings + PWA */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Easy Mode Definition Language Toggle */}
            <button
              type="button"
              onClick={handleToggleDefinitionLang}
              aria-pressed={definitionLang === 'en'}
              title={
                definitionLang === 'es'
                  ? 'Definiciones en Español — Toca para activar Modo Fácil (EN)'
                  : 'Modo Fácil activo: Definiciones en Inglés — Toca para volver a ES'
              }
              className={`min-h-[34px] px-2 rounded-md border font-mono-tech text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                definitionLang === 'en'
                  ? 'border-[#f59e0b] bg-[#fef3c7] text-[#92400e]'
                  : 'border-[#cbd5e1] bg-[#f8fafc] text-[#0369a1] hover:border-[#0284c7]'
              }`}
            >
              Def: {definitionLang.toUpperCase()}
            </button>

            {/* Regional Dialect Toggle */}
            <div
              role="group"
              aria-label="Variante regional de español"
              className="flex items-center rounded-md bg-[#f8fafc] p-0.5 border border-[#cbd5e1]"
            >
              {(['obra', 'formal', 'espana'] as RegionCode[]).map((code) => {
                const active = region === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectRegion(code)}
                    title={REGION_META[code].description}
                    className={`min-h-[30px] px-1.5 sm:px-2 rounded text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0f172a] text-white font-semibold'
                        : 'text-[#475569] hover:text-[#0f172a]'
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
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] transition shrink-0"
            >
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-[#0284c7]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#94a3b8]" aria-hidden="true" />
              )}
            </button>

            {/* BYOK API Settings Gear Button */}
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              aria-label="Ajustes de clave API de Gemini"
              title="Ajustes (Clave API de Gemini)"
              className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md border transition shrink-0 ${
                hasApiKey
                  ? 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a]'
                  : 'border-[#cbd5e1] bg-[#f8fafc] text-[#475569] hover:border-[#0284c7] hover:text-[#0284c7]'
              }`}
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>

            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* TITLE-BLOCK SUB-BAR: Mobile Sheet Tabs + Mode Switcher + Metrics  */}
      {/* ================================================================= */}
      <div className="w-full border-b border-[#e2e8f0] bg-[#f8fafc] shrink-0 z-20">
        <div className="mx-auto max-w-7xl px-2.5 sm:px-5 py-1.5 sm:py-2 space-y-1.5 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
          {/* Mobile / Tablet Sheet Tabs Row */}
          <div
            aria-label="Selector de planos móvil"
            className="flex lg:hidden items-center gap-1 overflow-x-auto pb-0.5"
          >
            {BLUEPRINT_LEVELS.map((lvl) => {
              const active =
                activeSource.kind === 'builtin' && activeSource.levelId === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => handleSelectBuiltInLevel(lvl.id)}
                  className={`min-h-[32px] px-2.5 rounded border text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#0f172a] bg-[#0f172a] text-white font-semibold'
                      : 'border-[#cbd5e1] bg-white text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  <span className="font-mono-tech mr-1">{lvl.sheetNumber}</span>
                  {LEVEL_TAB_LABELS[lvl.id]}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowMyPlansMenu((prev) => !prev)}
              className={`min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded border text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
                isCustomActive
                  ? 'border-[#0284c7] bg-[#0284c7] text-white font-semibold'
                  : 'border-[#cbd5e1] bg-white text-[#334155]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mis Planos{customPlans.length > 0 ? ` (${customPlans.length})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded border border-[#0284c7] bg-[#e0f2fe] text-[#0369a1] text-[11px] font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
              <span>Subir Plano</span>
            </button>
          </div>

          {/* Mobile Mis Planos Drawer (inline collapsible list when toggled on <lg) */}
          {showMyPlansMenu && (
            <div className="lg:hidden rounded-md border border-[#cbd5e1] bg-white shadow-sm overflow-hidden">
              <div className="px-3 py-1.5 border-b border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between">
                <span className="font-mono-tech text-[11px] font-bold text-[#334155]">
                  MIS PLANOS OFFLINE ({customPlans.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowMyPlansMenu(false)}
                  aria-label="Cerrar lista de planos"
                  className="p-1 text-[#64748b] hover:text-[#0f172a]"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              {customPlans.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[#64748b]">
                  Sube un plano PDF o imagen con{' '}
                  <strong className="text-[#0f172a]">+ Subir Plano</strong> para jugar sin conexión.
                </div>
              ) : (
                <ul className="max-h-48 overflow-y-auto divide-y divide-[#e2e8f0]">
                  {customPlans.map((plan) => {
                    const selected =
                      activeSource.kind === 'custom' && activeSource.planId === plan.id;
                    return (
                      <li
                        key={plan.id}
                        className={`flex items-center justify-between gap-2 px-3 py-1.5 ${
                          selected ? 'bg-[#f0f9ff]' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectCustomPlan(plan)}
                          className="flex-1 min-w-0 text-left py-1"
                        >
                          <p className="font-mono-tech text-xs font-bold text-[#0f172a] truncate">
                            {plan.sheetCode} · {plan.title}
                          </p>
                          <p className="text-[11px] text-[#64748b]">
                            {plan.trade} · {plan.callouts.length} etiquetas
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomPlan(plan.id)}
                          aria-label={`Eliminar ${plan.title}`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[#64748b] hover:text-[#dc2626]"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-1">
            {/* Mode Selector */}
            <div
              role="tablist"
              aria-label="Modo de juego"
              className="flex items-center gap-0.5 rounded-md bg-white p-0.5 border border-[#cbd5e1]"
            >
              {availableModes.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => handleSelectMode(m.id)}
                    className={`min-h-[30px] px-2.5 sm:px-3 rounded text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0284c7] text-white font-semibold'
                        : 'text-[#475569] hover:text-[#0f172a]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* Clean Unboxed CAD Tabular HUD Metrics */}
            <div className="flex items-center justify-end gap-2 sm:gap-3 font-mono-tech text-xs text-[#334155]">
              {mode === 'estudio' ? (
                <div className="flex items-center gap-2 text-[#475569] min-w-0">
                  <span className="font-bold text-[#0f172a] truncate max-w-[160px] sm:max-w-xs">
                    {activeSheetNumber} · {activeSheetTitle}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">
                    {activeItems.length} {isCustomActive ? 'etiquetas' : 'piezas'}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 sm:gap-3">
                    <span>
                      <span className="text-[#64748b] mr-1">PTS</span>
                      <strong className="text-[#0f172a]">{score}</strong>
                    </span>
                    <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                    <span>
                      <span className="text-[#64748b] mr-1">RACHA</span>
                      <strong className={streak >= 3 ? 'text-[#d97706]' : 'text-[#0f172a]'}>
                        {streak}
                      </strong>
                      {streakMultiplier(streak) > 1 && (
                        <span className="text-[#d97706] ml-1">×{streakMultiplier(streak)}</span>
                      )}
                    </span>

                    {mode === 'identificar' ? (
                      <>
                        <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                        <span className="text-[#0284c7] font-bold">
                          {foundIds.size}/{queue.length}
                        </span>
                        <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                        <span
                          className="inline-flex items-center gap-0.5 sm:gap-1"
                          aria-label={`${lives} vidas restantes`}
                        >
                          {Array.from({ length: IDENTIFICAR_MAX_LIVES }).map((_, idx) => (
                            <Heart
                              key={idx}
                              className={`w-3.5 h-3.5 ${
                                idx < lives
                                  ? 'fill-[#dc2626] text-[#dc2626]'
                                  : 'text-[#cbd5e1]'
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                        <span
                          className={`font-bold ${
                            timeLeft <= 10 && rapidoRunning
                              ? 'text-[#dc2626]'
                              : 'text-[#0284c7]'
                          }`}
                        >
                          {formattedTime}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {currentHighScore > 0 && (
                      <span className="hidden xl:inline text-[#64748b]">
                        RÉCORD {currentHighScore}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        resetRoundWithItems(activeItems, mode, mode === 'identificar')
                      }
                      aria-label="Reiniciar ronda"
                      title="Reiniciar ronda"
                      className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded text-[#475569] hover:text-[#0f172a] hover:bg-[#e2e8f0] transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* INTERACTIVE CAD CANVAS (BUILT-IN SVG OR CUSTOM AUTO-MASKED PLAN)  */}
      {/* ================================================================= */}
      {isCustomActive && activeCustomPlan ? (
        activeCustomPlan.callouts.length > 0 ? (
          <CustomPlanCanvas
            plan={activeCustomPlan}
            mode={customModeSafe}
            region={region}
            foundIds={foundIds}
            aimedId={aimedId}
            flashTargetId={flashTargetId}
            wrongTapId={wrongTapId}
            lastCorrectId={lastCorrectId}
            feedback={canvasFeedback}
            missedCounts={missedCountsMap}
            disabled={roundEnded}
            onPreviewCallout={handlePreviewItem}
            onConfirmCallout={handleConfirmItem}
          />
        ) : (
          <div className="flex-1 min-h-0 cad-paper-bg flex flex-col items-center justify-center p-6 text-center gap-3">
            <p className="font-mono-tech text-sm font-bold text-[#0f172a]">
              Este plano ya no tiene etiquetas activas.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUploadModal(true)}
                className="min-h-[42px] px-4 rounded-md bg-[#0284c7] text-white text-xs font-semibold hover:bg-[#0369a1] transition"
              >
                Subir otro plano
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCustomPlan(activeCustomPlan.id)}
                className="min-h-[42px] px-4 rounded-md border border-[#fecaca] bg-white text-[#dc2626] text-xs font-semibold hover:bg-[#fef2f2] transition"
              >
                Eliminar plano vacío
              </button>
            </div>
          </div>
        )
      ) : (
        <BlueprintCanvas
          level={builtInLevel}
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
          onPreviewHotspot={handlePreviewItem}
          onConfirmHotspot={handleConfirmItem}
        />
      )}

      {/* ================================================================= */}
      {/* BOTTOM BAR: CALLOUT BANNER + CONFIRM + DEFINICIÓN + AUDIO         */}
      {/* ================================================================= */}
      {mode === 'estudio' ? (
        <section
          aria-label="Barra de vista previa de estudio"
          className="w-full border-t border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5 sm:px-6 sm:py-3 shrink-0"
        >
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-2 sm:gap-4">
            {aimedItem ? (
              <>
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => speakSpanish(aimedItem.variants[region].spoken, region)}
                    aria-label={`Pronunciar ${formatCallout(aimedItem, region)}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1] hover:bg-[#bae6fd] active:scale-[0.97] transition shrink-0"
                  >
                    <Volume2 className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <p className="font-mono-tech text-sm sm:text-lg font-bold text-[#0f172a] truncate">
                        {formatCallout(aimedItem, region)}
                      </p>
                      <span className="hidden md:inline text-xs font-medium text-[#0284c7] truncate">
                        {aimedItem.english}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-[#64748b] truncate">
                      {isCustomActive ? 'Etiqueta' : 'Punto'} {aimedItem.code} ({studyIndex + 1}/
                      {activeItems.length})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepStudy(-1, false)}
                    aria-label="Elemento anterior"
                    className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] transition"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepStudy(1, false)}
                    aria-label="Siguiente elemento"
                    className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] transition"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  {/* Dedicated Definición Button */}
                  <button
                    type="button"
                    onClick={() => setDefinitionItemId(aimedItem.id)}
                    className="min-h-[44px] px-3 sm:px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#0f172a] text-xs font-semibold hover:border-[#0284c7] hover:text-[#0284c7] active:scale-[0.98] transition whitespace-nowrap shrink-0"
                  >
                    <BookText className="w-4 h-4 text-[#0284c7]" aria-hidden="true" />
                    <span>Definición</span>
                  </button>

                  {/* Open Full Cropped Flashcard */}
                  <button
                    type="button"
                    onClick={() => setFlashcardItemId(aimedItem.id)}
                    className="min-h-[44px] px-3 sm:px-4 inline-flex items-center gap-1.5 rounded-md bg-[#0f172a] text-white text-xs sm:text-sm font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    <span>Ver ficha</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[#475569]">
                  Toca cualquier {isCustomActive ? 'etiqueta enmascarada' : 'pieza del plano'} para
                  resaltarla o mantén 0.6s para abrir su ficha completa.
                </p>
                {activeItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => stepStudy(1, true)}
                    className="min-h-[44px] px-4 rounded-md bg-[#0f172a] text-white text-xs sm:text-sm font-semibold hover:bg-[#1e293b] transition whitespace-nowrap shrink-0"
                  >
                    Abrir ficha 01
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      ) : mode === 'rapido' && !rapidoRunning && !roundEnded && !isCustomActive ? (
        <section className="w-full border-t border-[#cbd5e1] bg-[#f8fafc] px-4 py-3.5 sm:px-6 shrink-0">
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-mono-tech text-sm sm:text-base font-bold text-[#0f172a]">
                Modo Rápido · Sprint de 60 segundos
              </p>
              <p className="mt-0.5 text-xs text-[#475569]">
                Toca para apuntar y mantén 0.6s o pulsa Confirmar · Error resta 2s y destella el
                objetivo en ámbar.
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartRapido}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-[#dc2626] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#b91c1c] active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Iniciar Sprint (60s)</span>
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-live="polite"
          className="w-full border-t border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5 sm:px-6 sm:py-3.5 shrink-0"
        >
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-2 sm:gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-[#64748b]">
                <span>{isCustomActive ? 'Señala el detalle' : 'Encuentra en el plano'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#334155]">{REGION_META[region].shortLabel}</span>
                {isPrioritizedReview && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tech text-[#d97706] font-bold">Repaso</span>
                  </>
                )}
              </div>

              {activeTarget && (
                <p className="mt-0.5 font-mono-tech text-base sm:text-2xl font-bold text-[#0f172a] tracking-tight truncate">
                  {formatCallout(activeTarget, region)}
                </p>
              )}

              {/* Contextual Line */}
              {aimedItem ? (
                <p className="mt-0.5 text-xs font-semibold text-[#dc2626] truncate">
                  Apuntando a {isCustomActive ? 'Etiqueta' : 'Punto'} {aimedItem.code} · Mantén 0.6s
                  o pulsa Confirmar
                </p>
              ) : bannerStatus ? (
                <div className="mt-0.5 flex items-center gap-2 min-w-0">
                  <p
                    className={`flex items-center gap-1.5 text-xs font-semibold truncate ${
                      bannerStatus.kind === 'correct' ? 'text-[#059669]' : 'text-[#dc2626]'
                    }`}
                  >
                    {bannerStatus.kind === 'correct' ? (
                      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{bannerStatus.text}</span>
                  </p>
                  {lastAnsweredItem && (
                    <button
                      type="button"
                      onClick={() => setFlashcardItemId(lastAnsweredItem.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284c7] underline decoration-[#0284c7]/50 underline-offset-2 hover:text-[#0369a1] whitespace-nowrap shrink-0 py-1 px-1"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ver ficha</span>
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-0.5 text-xs text-[#64748b] truncate">
                  Toca una {isCustomActive ? 'etiqueta' : 'pieza'} para resaltar · Mantén 0.6s o
                  pulsa Confirmar
                </p>
              )}
            </div>

            {/* Right Thumb Action Group */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {aimedItem && (
                <button
                  type="button"
                  onClick={() => handleConfirmItem(aimedItem)}
                  className="min-h-[46px] px-3 sm:px-5 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#dc2626] text-white text-xs sm:text-sm font-bold hover:bg-[#b91c1c] active:scale-[0.97] transition whitespace-nowrap shrink-0 shadow-sm"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                  <span>Confirmar</span>
                </button>
              )}

              {activeTarget && (
                <button
                  type="button"
                  onClick={() => setDefinitionItemId(activeTarget.id)}
                  aria-label={`Ver definición de ${formatCallout(activeTarget, region)}`}
                  className="min-h-[46px] px-2.5 sm:px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#0f172a] text-xs font-semibold hover:border-[#0284c7] hover:text-[#0284c7] active:scale-[0.97] transition whitespace-nowrap shrink-0"
                >
                  <BookText className="w-4 h-4 text-[#0284c7]" aria-hidden="true" />
                  <span>Definición</span>
                </button>
              )}

              {activeTarget && (
                <button
                  type="button"
                  onClick={() => speakSpanish(activeTarget.variants[region].spoken, region)}
                  aria-label={`Escuchar pronunciación de ${formatCallout(activeTarget, region)}`}
                  className="min-h-[46px] min-w-[46px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#7dd3fc] bg-[#e0f2fe] text-[#0369a1] hover:bg-[#bae6fd] active:scale-[0.97] transition shrink-0"
                >
                  <Volume2 className="w-5 h-5" aria-hidden="true" />
                  <span className="hidden lg:inline text-xs font-semibold whitespace-nowrap">
                    Escuchar
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* MODALS                                                            */}
      {/* ================================================================= */}
      {definitionItem && (
        <DefinitionModal
          hotspot={definitionItem}
          region={region}
          definitionLang={definitionLang}
          showEnglishTitle={mode === 'estudio'}
          onChangeDefinitionLang={handleChangeDefinitionLang}
          onSpeak={(text, r) => speakSpanish(text, r ?? region)}
          onClose={() => setDefinitionItemId(null)}
        />
      )}

      {flashcardItem && (
        <FlashcardModal
          level={isCustomActive ? undefined : builtInLevel}
          hotspot={isCustomActive ? undefined : (flashcardItem as BlueprintHotspot)}
          customPlan={isCustomActive && activeCustomPlan ? activeCustomPlan : undefined}
          customCallout={isCustomActive ? (flashcardItem as CustomPlanCallout) : undefined}
          region={region}
          definitionLang={definitionLang}
          missedCount={missedCountsMap[flashcardItem.id] ?? 0}
          allowDeckNavigation={mode === 'estudio'}
          onChangeDefinitionLang={handleChangeDefinitionLang}
          onSpeak={(text, r) => speakSpanish(text, r ?? region)}
          onDeleteCallout={
            isCustomActive && mode === 'estudio' ? handleDeleteCustomCallout : undefined
          }
          onPrev={mode === 'estudio' ? () => stepStudy(-1, true) : undefined}
          onNext={mode === 'estudio' ? () => stepStudy(1, true) : undefined}
          onClose={() => setFlashcardItemId(null)}
        />
      )}

      {roundEnded && mode !== 'estudio' && (
        <RoundSummaryModal
          sheetNumber={activeSheetNumber}
          sheetTitle={activeSheetTitle}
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
            mode === 'rapido' && !isCustomActive
              ? handleStartRapido()
              : resetRoundWithItems(activeItems, mode, true)
          }
          onNextLevel={() => {
            if (!hasNextLevel) return;
            const next = BLUEPRINT_LEVELS[currentBuiltInIdx + 1].id;
            setActiveSource({ kind: 'builtin', levelId: next });
            resetRoundWithItems(getLevelById(next).hotspots, mode, mode === 'identificar');
          }}
          onSwitchToStudy={() => {
            setMode('estudio');
            resetRoundWithItems(activeItems, 'estudio', false);
          }}
        />
      )}

      {showUploadModal && (
        <UploadPlanModal
          hasApiKey={hasApiKey}
          onOpenSettings={() => setShowSettingsModal(true)}
          onPlanCreated={handlePlanCreated}
          onClose={() => setShowUploadModal(false)}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          onKeyChanged={(ready) => setHasApiKey(ready)}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
    </div>
  );
}
