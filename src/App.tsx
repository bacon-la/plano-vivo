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
  getDefaultDefinitionLang,
  getDefinition,
  getLevelById,
  getReferenceTerm,
  getTargetTerm,
  REGION_META,
  type BilingualQuizStyle,
  type BlueprintHotspot,
  type DefinitionLang,
  type GameMode,
  type LearningDirection,
  type LevelId,
  type ProficiencyLevel,
  type RegionCode,
} from './data/blueprints';
import { BlueprintCanvas, type CanvasFeedback } from './components/BlueprintCanvas';
import { CustomPlanCanvas } from './components/CustomPlanCanvas';
import { DefinitionModal } from './components/DefinitionModal';
import { DirectionOnboardingModal } from './components/DirectionOnboardingModal';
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
import { getUiCopy } from './utils/i18n';
import { playCompleteSound, playCorrectSound, playTapSound, playWrongSound } from './utils/sound';
import { speakBilingualPair, speakEnglish, speakSpanish, stopSpeaking } from './utils/speech';
import {
  buildPrioritizedQueue,
  hasStoredLearningDirection,
  loadLearningDirection,
  loadProgress,
  pickWeightedNextHotspot,
  recordHit,
  recordMiss,
  saveLearningDirection,
  saveProgress,
  scoreKey,
  updateHighScore,
  type PersistedProgress,
} from './utils/storage';

const RAPIDO_DURATION_SEC = 60;
const MAX_LIVES = 3;

type ActiveSource =
  | { kind: 'builtin'; levelId: LevelId }
  | { kind: 'custom'; planId: string };

type ActiveVocabItem = BlueprintHotspot | CustomPlanCallout;

function streakMultiplier(streak: number): number {
  if (streak >= 8) return 3;
  if (streak >= 5) return 2;
  if (streak >= 3) return 1.5;
  return 1;
}

export default function App() {
  const [direction, setDirection] = useState<LearningDirection>(() => loadLearningDirection());
  const [showDirectionOnboarding, setShowDirectionOnboarding] = useState<boolean>(
    () => !hasStoredLearningDirection()
  );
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
  const [pendingSharedFile, setPendingSharedFile] = useState<File | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [hasApiKey, setHasApiKey] = useState<boolean>(() => hasStoredApiKey());
  const myPlansDropdownRef = useRef<HTMLDivElement | null>(null);

  const region = progress.region;
  const definitionLang = progress.definitionLang;
  const proficiency = progress.proficiency;
  const bilingualQuizStyle = progress.bilingualQuizStyle;
  const audioEnabled = progress.voiceEnabled;
  const isBilingual = direction === 'bilingual';
  const isBilingualFunctionTest = isBilingual && bilingualQuizStyle === 'function-test';
  const copy = useMemo(() => getUiCopy(proficiency, direction), [proficiency, direction]);

  useEffect(() => {
    let active = true;
    getAllCustomPlans().then((plans) => {
      if (active) setCustomPlans(plans);
    });
    return () => {
      active = false;
    };
  }, []);

  // Auto-open shared images/PDFs sent via Android Web Share Target (?shared=1)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1') return;

    let active = true;

    const consumeSharedPlan = async () => {
      try {
        if ('caches' in window) {
          const cache = await window.caches.open('planovivo-shared-file');
          const cachedResponse = await cache.match('/plano-vivo/_shared-plan');
          if (cachedResponse) {
            const contentType =
              cachedResponse.headers.get('Content-Type') || 'image/jpeg';
            const rawFileName = cachedResponse.headers.get('X-File-Name');
            const rawTitle = cachedResponse.headers.get('X-Shared-Title');

            const blob = await cachedResponse.blob();
            await cache.delete('/plano-vivo/_shared-plan');

            const inferredExt =
              contentType === 'application/pdf'
                ? 'pdf'
                : contentType.includes('png')
                  ? 'png'
                  : contentType.includes('webp')
                    ? 'webp'
                    : 'jpg';

            let fileName = `shared-plan.${inferredExt}`;
            if (rawFileName) {
              try {
                fileName = decodeURIComponent(rawFileName);
              } catch {
                fileName = rawFileName;
              }
            } else if (rawTitle) {
              try {
                const cleaned = decodeURIComponent(rawTitle).trim();
                if (cleaned) fileName = `${cleaned}.${inferredExt}`;
              } catch {
                // Keep default filename
              }
            }

            const file = new File([blob], fileName, {
              type: blob.type || contentType,
            });

            if (active) {
              setPendingSharedFile(file);
              setShowUploadModal(true);
              setShowDirectionOnboarding(false);
            }
          }
        }
      } catch {
        // Ignore cache access errors
      } finally {
        params.delete('shared');
        const nextSearch = params.toString();
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState(null, '', cleanUrl);
      }
    };

    void consumeSharedPlan();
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
  const [lives, setLives] = useState(MAX_LIVES);
  const [foundIds, setFoundIds] = useState<Set<string>>(() => new Set());
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [missedIdsInRound, setMissedIdsInRound] = useState<Set<string>>(() => new Set());

  const [roundEnded, setRoundEnded] = useState(false);
  const [isNewHigh, setIsNewHigh] = useState(false);

  // Two-step preview / aim state
  const [aimedId, setAimedId] = useState<string | null>(null);

  // Modal states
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
  const directionRef = useRef(direction);
  directionRef.current = direction;

  const clearFeedbackTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const speakTargetIfEnabled = useCallback(
    (
      item: Pick<ActiveVocabItem, 'variants' | 'english' | 'definitionEn' | 'definitionEs'>,
      overrideRegion?: RegionCode,
      preferFunctionClue = false
    ) => {
      if (!progressRef.current.voiceEnabled) return;
      const reg = overrideRegion ?? progressRef.current.region;
      if (directionRef.current === 'bilingual') {
        if (preferFunctionClue && progressRef.current.bilingualQuizStyle === 'function-test') {
          if (progressRef.current.definitionLang === 'es') {
            speakSpanish(item.definitionEs, reg);
          } else {
            speakEnglish(item.definitionEn);
          }
        } else {
          speakBilingualPair(item.english, item.variants[reg].spoken, reg);
        }
      } else if (directionRef.current === 'es-en') {
        speakEnglish(item.english);
      } else {
        speakSpanish(item.variants[reg].spoken, reg);
      }
    },
    []
  );

  const speakTargetManual = useCallback(
    (item: Pick<ActiveVocabItem, 'variants' | 'english'>) => {
      const reg = progressRef.current.region;
      if (directionRef.current === 'bilingual') {
        speakBilingualPair(item.english, item.variants[reg].spoken, reg);
      } else if (directionRef.current === 'es-en') {
        speakEnglish(item.english);
      } else {
        speakSpanish(item.variants[reg].spoken, reg);
      }
    },
    []
  );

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
      setLives(MAX_LIVES);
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
          speakTargetIfEnabled(nextQueue[0], undefined, true);
        }
      } else if (nextMode === 'rapido') {
        const first = pickWeightedNextHotspot(items, currentMissed);
        setRapidoTarget(first);
        setAimedId(null);
      } else {
        setAimedId(items[0]?.id ?? null);
      }
    },
    [clearFeedbackTimers, speakTargetIfEnabled]
  );

  useEffect(() => {
    return () => {
      clearFeedbackTimers();
      stopSpeaking();
    };
  }, [clearFeedbackTimers]);

  // Finish round helper (used for Identificar completion, Timed 0s, or 0 hearts Game Over)
  const finishRound = useCallback(
    (roundMode: Exclude<GameMode, 'estudio'>, finalScore: number) => {
      setRapidoRunning(false);
      setAimedId(null);
      setDefinitionItemId(null);
      setRoundEnded(true);
      const result = updateHighScore(progressRef.current, activeSheetId, roundMode, finalScore);
      setProgress(result.progress);
      setIsNewHigh(result.isNewHigh);
      if (progressRef.current.sfxEnabled) playCompleteSound();
    },
    [activeSheetId]
  );

  // Rápido 60-second countdown timer
  useEffect(() => {
    if (
      isCustomActive ||
      mode !== 'rapido' ||
      !rapidoRunning ||
      roundEnded ||
      flashcardItemId !== null ||
      definitionItemId !== null ||
      showUploadModal ||
      showSettingsModal ||
      showDirectionOnboarding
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
    showDirectionOnboarding,
  ]);

  // Finish Rápido sprint when timer reaches 0
  useEffect(() => {
    if (!isCustomActive && mode === 'rapido' && rapidoRunning && timeLeft <= 0 && !roundEnded) {
      finishRound('rapido', score);
    }
  }, [isCustomActive, mode, rapidoRunning, timeLeft, roundEnded, score, finishRound]);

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
    setPendingSharedFile(null);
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

  const handleSelectRegion = useCallback((nextRegion: RegionCode) => {
    setProgress((prev) => {
      const updated: PersistedProgress = { ...prev, region: nextRegion };
      saveProgress(updated);
      return updated;
    });
  }, []);

  const handleChangeDefinitionLang = useCallback((nextLang: DefinitionLang) => {
    setProgress((prev) => {
      if (prev.definitionLang === nextLang) return prev;
      const updated: PersistedProgress = { ...prev, definitionLang: nextLang };
      saveProgress(updated);
      return updated;
    });
  }, []);

  const handleChangeDirection = useCallback((nextDirection: LearningDirection) => {
    stopSpeaking();
    saveLearningDirection(nextDirection);
    directionRef.current = nextDirection;
    setDirection(nextDirection);
    setBannerStatus(null);
    setProgress((prev) => {
      const nextDefLang = getDefaultDefinitionLang(nextDirection, prev.proficiency);
      if (prev.definitionLang === nextDefLang) return prev;
      const updated: PersistedProgress = {
        ...prev,
        definitionLang: nextDefLang,
      };
      saveProgress(updated);
      return updated;
    });
  }, []);

  const handleSelectOnboardingDirection = useCallback(
    (nextDirection: LearningDirection) => {
      handleChangeDirection(nextDirection);
      setShowDirectionOnboarding(false);
    },
    [handleChangeDirection]
  );

  const handleChangeProficiency = useCallback((nextProficiency: ProficiencyLevel) => {
    setProgress((prev) => {
      const nextDefLang = getDefaultDefinitionLang(directionRef.current, nextProficiency);
      const updated: PersistedProgress = {
        ...prev,
        proficiency: nextProficiency,
        definitionLang: nextDefLang,
      };
      saveProgress(updated);
      return updated;
    });
  }, []);

  const handleChangeAutoReadDefinitions = useCallback((enabled: boolean) => {
    if (!enabled) stopSpeaking();
    setProgress((prev) => {
      if (prev.autoReadDefinitions === enabled) return prev;
      const updated: PersistedProgress = {
        ...prev,
        autoReadDefinitions: enabled,
      };
      saveProgress(updated);
      return updated;
    });
  }, []);

  const handleChangeBilingualQuizStyle = useCallback((nextStyle: BilingualQuizStyle) => {
    stopSpeaking();
    setBannerStatus(null);
    setProgress((prev) => {
      if (prev.bilingualQuizStyle === nextStyle) return prev;
      const updated: PersistedProgress = {
        ...prev,
        bilingualQuizStyle: nextStyle,
      };
      saveProgress(updated);
      return updated;
    });
  }, []);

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
    speakTargetIfEnabled(first, undefined, true);
  };

  // STEP 1 (Preview / Aim): Highlight cleanly in Teal without submitting
  const handlePreviewItem = useCallback(
    (item: ActiveVocabItem) => {
      if (mode === 'estudio') {
        setAimedId(item.id);
        if (progressRef.current.sfxEnabled) playTapSound();
        speakTargetIfEnabled(item);
        return;
      }

      if (roundEnded) return;
      if (mode === 'rapido' && !rapidoRunning) return;

      setAimedId(item.id);
      if (progressRef.current.sfxEnabled) playTapSound();
    },
    [mode, roundEnded, rapidoRunning, speakTargetIfEnabled]
  );

  // STEP 2 (Confirm / Lock In): 600ms hold OR tapping Confirm
  const handleConfirmItem = useCallback(
    (item: ActiveVocabItem) => {
      if (mode === 'estudio') {
        setAimedId(item.id);
        setFlashcardItemId(item.id);
        if (progressRef.current.sfxEnabled) playTapSound();
        const targetDefLang: DefinitionLang = directionRef.current === 'es-en' ? 'en' : 'es';
        const willAutoReadDef =
          progressRef.current.voiceEnabled &&
          progressRef.current.autoReadDefinitions &&
          (directionRef.current === 'bilingual' ||
            progressRef.current.definitionLang === targetDefLang);
        if (!willAutoReadDef) {
          speakTargetIfEnabled(item);
        }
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
          text: `${copy.prompt.correctPrefix} · +${pts} pts · ${getReferenceTerm(
            activeTarget,
            direction,
            region
          )}`,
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
              finishRound('identificar', nextScore);
            }, 520);
          } else {
            const nextTerm = queue[nextIdx];
            scheduleTimeout(() => {
              setLastCorrectId(null);
              setCanvasFeedback(null);
              setQueueIndex(nextIdx);
              speakTargetIfEnabled(nextTerm, undefined, true);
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
            speakTargetIfEnabled(nextTerm, undefined, true);
          }, 420);
        }
      } else {
        // Confirmed wrong answer: deduct 1 heart in BOTH Quiz (Identificar) and Timed (Rápido)
        const nextLives = Math.max(0, lives - 1);
        setLives(nextLives);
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

        const tappedLabel = getTargetTerm(item, direction, region);
        const targetLabel =
          direction === 'bilingual' && progressRef.current.bilingualQuizStyle === 'function-test'
            ? 'the matching part'
            : getTargetTerm(activeTarget, direction, region);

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
            text: copy.prompt.wrongTapTimed(tappedLabel, targetLabel),
          });

          if (nextLives <= 0) {
            scheduleTimeout(() => {
              finishRound('rapido', score);
            }, 900);
          } else {
            scheduleTimeout(() => {
              setWrongTapId(null);
              setFlashTargetId(null);
              setCanvasFeedback(null);
            }, 1050);
          }
        } else {
          setCanvasFeedback({
            type: 'wrong',
            tappedId: item.id,
            targetId: activeTarget.id,
            nonce: Date.now(),
          });
          setBannerStatus({
            kind: 'wrong',
            text: copy.prompt.wrongTapBuiltIn(tappedLabel, targetLabel),
          });

          if (nextLives <= 0) {
            scheduleTimeout(() => {
              finishRound('identificar', score);
            }, 900);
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
      direction,
      region,
      lives,
      copy,
      scheduleTimeout,
      finishRound,
      speakTargetIfEnabled,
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
      const targetDefLang: DefinitionLang = directionRef.current === 'es-en' ? 'en' : 'es';
      const willAutoReadDef =
        keepModalOpen &&
        progressRef.current.voiceEnabled &&
        progressRef.current.autoReadDefinitions &&
        (directionRef.current === 'bilingual' ||
          progressRef.current.definitionLang === targetDefLang);
      if (!willAutoReadDef) {
        speakTargetIfEnabled(nextItem);
      }
    },
    [activeItems, studyIndex, speakTargetIfEnabled]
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
  const playableCustomPlans = useMemo(
    () => customPlans.filter((p) => p.callouts.length > 0),
    [customPlans]
  );
  const currentCustomIdx =
    activeSource.kind === 'custom'
      ? playableCustomPlans.findIndex((p) => p.id === activeSource.planId)
      : -1;

  const isLastSheet = isCustomActive
    ? currentCustomIdx < 0 || currentCustomIdx >= playableCustomPlans.length - 1
    : currentBuiltInIdx >= BLUEPRINT_LEVELS.length - 1 && playableCustomPlans.length === 0;

  const handleAdvanceToNextSheet = () => {
    if (!isCustomActive) {
      if (currentBuiltInIdx >= 0 && currentBuiltInIdx < BLUEPRINT_LEVELS.length - 1) {
        const next = BLUEPRINT_LEVELS[currentBuiltInIdx + 1].id;
        setActiveSource({ kind: 'builtin', levelId: next });
        resetRoundWithItems(getLevelById(next).hotspots, mode, mode === 'identificar');
        return;
      }
      if (playableCustomPlans.length > 0) {
        handleSelectCustomPlan(playableCustomPlans[0], 'identificar');
        return;
      }
    } else if (currentCustomIdx >= 0 && currentCustomIdx < playableCustomPlans.length - 1) {
      handleSelectCustomPlan(playableCustomPlans[currentCustomIdx + 1], 'identificar');
      return;
    }

    // Finished the last available sheet: cycle cleanly back to the first sheet (S-1)
    const first = BLUEPRINT_LEVELS[0];
    setActiveSource({ kind: 'builtin', levelId: first.id });
    resetRoundWithItems(first.hotspots, mode, mode === 'identificar');
  };

  const isPrioritizedReview =
    activeTarget !== null && (progress.missedTerms[activeTarget.id]?.misses ?? 0) > 0;

  const formattedTime = `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`;

  const availableModes: Array<{ id: GameMode; label: string }> = isCustomActive
    ? [
        { id: 'identificar', label: copy.modes.customFind },
        { id: 'estudio', label: copy.modes.estudio },
      ]
    : [
        { id: 'identificar', label: copy.modes.identificar },
        { id: 'rapido', label: copy.modes.rapido },
        { id: 'estudio', label: copy.modes.estudio },
      ];

  const customModeSafe: 'identificar' | 'estudio' =
    mode === 'estudio' ? 'estudio' : 'identificar';

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-white text-[#0f172a] overflow-hidden">
      <OfflineIndicator />

      {/* ================================================================= */}
      {/* DECLUTTERED ARCHITECTURAL TITLE-BLOCK HEADER                      */}
      {/* ================================================================= */}
      <header className="w-full border-b border-[#cbd5e1] bg-white shrink-0 z-30">
        <div className="mx-auto max-w-7xl px-2.5 sm:px-5 h-12 sm:h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 lg:gap-4 min-w-0">
            {/* Wordmark (Neutral Teal accent — no red in neutral chrome) */}
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className="font-mono-tech text-base sm:text-lg font-bold tracking-tight text-[#0f172a] whitespace-nowrap">
                Plano<span className="text-[#0d9488]">Vivo</span>
              </span>
            </div>

            {/* Desktop Architectural Sheet Tabs */}
            <nav
              aria-label="Blueprint sheets"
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
                    title={`${lvl.sheetNumber} · ${lvl.title} — ${lvl.subtitle}`}
                    className={`min-h-[32px] px-2.5 rounded text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0f172a] text-white font-semibold'
                        : 'text-[#475569] hover:text-[#0f172a] hover:bg-white'
                    }`}
                  >
                    <span className="font-mono-tech mr-1 opacity-80">{lvl.sheetNumber}</span>
                    {copy.levelTabLabels[lvl.id]}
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
                      ? 'bg-[#0d9488] text-white font-semibold'
                      : 'text-[#334155] hover:text-[#0f172a] hover:bg-white'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copy.nav.myPlans}</span>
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
                        {copy.nav.savedOfflineTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMyPlansMenu(false);
                          setShowUploadModal(true);
                        }}
                        className="font-mono-tech text-[11px] font-bold text-[#0d9488] hover:underline"
                      >
                        {copy.nav.uploadNew}
                      </button>
                    </div>
                    {customPlans.length === 0 ? (
                      <div className="p-4 text-xs text-[#64748b] space-y-2">
                        <p>{copy.nav.noCustomPlansLine1}</p>
                        <p>{copy.nav.noCustomPlansLine2}</p>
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
                                selected ? 'bg-[#f0fdfa]' : 'hover:bg-[#f8fafc]'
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
                                  {plan.callouts.length === 1
                                    ? copy.nav.labelUnitSingular
                                    : copy.nav.labelUnitPlural}
                                </p>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomPlan(plan.id)}
                                aria-label={`Delete ${plan.title}`}
                                title="Delete plan"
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
                className="min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded border border-[#0d9488] bg-[#f0fdfa] text-[#0f766e] text-xs font-semibold hover:bg-[#ccfbf1] transition whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                <span>{copy.nav.uploadPlan}</span>
              </button>
            </nav>
          </div>

          {/* Essential Right Controls ONLY: Audio + Settings (⚙️) + PWA Install */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-label={audioEnabled ? copy.nav.audioMute : copy.nav.audioUnmute}
              title={audioEnabled ? copy.nav.audioMute : copy.nav.audioUnmute}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] transition shrink-0"
            >
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#94a3b8]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              aria-label={copy.nav.settingsLabel}
              title={copy.nav.settingsLabel}
              className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#334155] text-xs font-medium hover:border-[#0d9488] hover:text-[#0f172a] transition shrink-0"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.nav.settingsLabel}</span>
            </button>

            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* HUD SUB-BAR: Mobile Sheet Tabs + Mode Switcher + 3-Heart Metrics  */}
      {/* ================================================================= */}
      <div className="w-full border-b border-[#e2e8f0] bg-[#f8fafc] shrink-0 z-20">
        <div className="mx-auto max-w-7xl px-2.5 sm:px-5 py-1.5 sm:py-2 space-y-1.5 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
          {/* Mobile / Tablet Sheet Tabs Row */}
          <div
            aria-label="Mobile sheet selector"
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
                  {copy.levelTabLabels[lvl.id]}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowMyPlansMenu((prev) => !prev)}
              className={`min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded border text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
                isCustomActive
                  ? 'border-[#0d9488] bg-[#0d9488] text-white font-semibold'
                  : 'border-[#cbd5e1] bg-white text-[#334155]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {copy.nav.myPlans}
                {customPlans.length > 0 ? ` (${customPlans.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded border border-[#0d9488] bg-[#f0fdfa] text-[#0f766e] text-[11px] font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
              <span>{copy.nav.uploadPlan}</span>
            </button>
          </div>

          {/* Mobile Mis Planos Drawer */}
          {showMyPlansMenu && (
            <div className="lg:hidden rounded-md border border-[#cbd5e1] bg-white shadow-sm overflow-hidden">
              <div className="px-3 py-1.5 border-b border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between">
                <span className="font-mono-tech text-[11px] font-bold uppercase text-[#334155]">
                  {copy.nav.myPlans} ({customPlans.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowMyPlansMenu(false)}
                  aria-label="Close plans list"
                  className="p-1 text-[#64748b] hover:text-[#0f172a]"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              {customPlans.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[#64748b]">
                  {copy.nav.noCustomPlansLine2}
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
                          selected ? 'bg-[#f0fdfa]' : ''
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
                            {plan.trade} · {plan.callouts.length}{' '}
                            {plan.callouts.length === 1
                              ? copy.nav.labelUnitSingular
                              : copy.nav.labelUnitPlural}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomPlan(plan.id)}
                          aria-label={`Delete ${plan.title}`}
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
              aria-label="Game mode"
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
                        ? 'bg-[#0d9488] text-white font-semibold'
                        : 'text-[#475569] hover:text-[#0f172a]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* Clean Unboxed CAD Tabular HUD Metrics (with 3-Heart Lives in Quiz & Timed) */}
            <div className="flex items-center justify-end gap-2 sm:gap-3 font-mono-tech text-xs text-[#334155]">
              {mode === 'estudio' ? (
                <div className="flex items-center gap-2 text-[#475569] min-w-0">
                  <span className="font-bold text-[#0f172a] truncate max-w-[160px] sm:max-w-xs">
                    {activeSheetNumber} · {activeSheetTitle}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">
                    {activeItems.length}{' '}
                    {isCustomActive ? copy.nav.labelUnitPlural : copy.nav.partUnitPlural}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end">
                    <span>
                      <span className="text-[#64748b] mr-1">{copy.hud.pts}</span>
                      <strong className="text-[#0f172a]">{score}</strong>
                    </span>
                    <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                    <span>
                      <span className="text-[#64748b] mr-1">{copy.hud.streak}</span>
                      <strong className={streak >= 3 ? 'text-[#16a34a]' : 'text-[#0f172a]'}>
                        {streak}
                      </strong>
                      {streakMultiplier(streak) > 1 && (
                        <span className="text-[#16a34a] ml-1">×{streakMultiplier(streak)}</span>
                      )}
                    </span>

                    {mode === 'identificar' ? (
                      <>
                        <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                        <span className="text-[#0d9488] font-bold">
                          {foundIds.size}/{queue.length}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                        <span
                          className={`font-bold ${
                            timeLeft <= 10 && rapidoRunning
                              ? 'text-[#dc2626]'
                              : 'text-[#0d9488]'
                          }`}
                        >
                          {formattedTime}
                        </span>
                      </>
                    )}

                    {/* 3-Heart Lives Display (Active in BOTH Quiz and Timed modes) */}
                    <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                    <span
                      className="inline-flex items-center gap-0.5"
                      aria-label={copy.hud.livesAria(lives)}
                    >
                      {Array.from({ length: MAX_LIVES }).map((_, idx) => (
                        <Heart
                          key={idx}
                          className={`w-3.5 h-3.5 transition-colors ${
                            idx < lives
                              ? 'fill-[#dc2626] text-[#dc2626]'
                              : 'fill-none text-[#cbd5e1]'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {currentHighScore > 0 && (
                      <span className="hidden xl:inline text-[#64748b]">
                        {copy.hud.record} {currentHighScore}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        resetRoundWithItems(activeItems, mode, mode === 'identificar')
                      }
                      aria-label={copy.nav.restartRound}
                      title={copy.nav.restartRound}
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
            direction={direction}
            region={region}
            foundIds={foundIds}
            aimedId={aimedId}
            flashTargetId={flashTargetId}
            wrongTapId={wrongTapId}
            lastCorrectId={lastCorrectId}
            feedback={canvasFeedback}
            missedCounts={missedCountsMap}
            disabled={roundEnded}
            labelWord={copy.prompt.labelWord}
            wrongLabel={copy.prompt.wrongBadge}
            onPreviewCallout={handlePreviewItem}
            onConfirmCallout={handleConfirmItem}
          />
        ) : (
          <div className="flex-1 min-h-0 cad-paper-bg flex flex-col items-center justify-center p-6 text-center gap-3">
            <p className="font-mono-tech text-sm font-bold text-[#0f172a]">
              {copy.prompt.emptyCustomPlan}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUploadModal(true)}
                className="min-h-[42px] px-4 rounded-md bg-[#0d9488] text-white text-xs font-semibold hover:bg-[#0f766e] transition"
              >
                {copy.prompt.uploadAnother}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCustomPlan(activeCustomPlan.id)}
                className="min-h-[42px] px-4 rounded-md border border-[#fecaca] bg-white text-[#dc2626] text-xs font-semibold hover:bg-[#fef2f2] transition"
              >
                {copy.prompt.deleteEmptyPlan}
              </button>
            </div>
          </div>
        )
      ) : (
        <BlueprintCanvas
          level={builtInLevel}
          mode={mode}
          direction={direction}
          region={region}
          foundIds={foundIds}
          aimedId={aimedId}
          flashTargetId={flashTargetId}
          wrongTapId={wrongTapId}
          lastCorrectId={lastCorrectId}
          feedback={canvasFeedback}
          missedCounts={missedCountsMap}
          disabled={roundEnded || (mode === 'rapido' && !rapidoRunning)}
          pointWord={copy.prompt.pointWord}
          wrongLabel={copy.prompt.wrongBadge}
          onPreviewHotspot={handlePreviewItem}
          onConfirmHotspot={handleConfirmItem}
        />
      )}

      {/* ================================================================= */}
      {/* BOTTOM BAR: CALLOUT BANNER + CONFIRM + DEFINICIÓN + AUDIO         */}
      {/* ================================================================= */}
      {mode === 'estudio' ? (
        <section
          aria-label="Study preview bar"
          className="w-full border-t border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5 sm:px-6 sm:py-3 shrink-0"
        >
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-2 sm:gap-4">
            {aimedItem ? (
              <>
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                  {isBilingual ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakEnglish(aimedItem.english)}
                        aria-label={`Listen EN: ${aimedItem.english}`}
                        className="min-h-[42px] px-2.5 inline-flex items-center justify-center gap-1 rounded-md bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span className="font-mono-tech text-[11px] font-bold">EN</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => speakSpanish(aimedItem.variants[region].spoken, region)}
                        aria-label={`Listen ES: ${formatCallout(aimedItem, region)}`}
                        className="min-h-[42px] px-2.5 inline-flex items-center justify-center gap-1 rounded-md bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span className="font-mono-tech text-[11px] font-bold">ES</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => speakTargetManual(aimedItem)}
                      aria-label={`${copy.prompt.listen} ${getTargetTerm(aimedItem, direction, region)}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                    >
                      <Volume2 className="w-5 h-5" aria-hidden="true" />
                    </button>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <p className="font-mono-tech text-sm sm:text-lg font-bold text-[#0f172a] truncate">
                        {getTargetTerm(aimedItem, direction, region)}
                      </p>
                      {!isBilingual && (
                        <span className="hidden md:inline text-xs font-medium text-[#0d9488] truncate">
                          {getReferenceTerm(aimedItem, direction, region)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs text-[#64748b] truncate">
                      {isCustomActive ? copy.prompt.labelWord : copy.prompt.pointWord}{' '}
                      {aimedItem.code} ({studyIndex + 1}/{activeItems.length})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepStudy(-1, false)}
                    aria-label={copy.prompt.prev}
                    className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] transition"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepStudy(1, false)}
                    aria-label={copy.prompt.next}
                    className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] transition"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDefinitionItemId(aimedItem.id)}
                    className="min-h-[44px] px-3 sm:px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#0f172a] text-xs font-semibold hover:border-[#0d9488] hover:text-[#0f766e] active:scale-[0.98] transition whitespace-nowrap shrink-0"
                  >
                    <BookText className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
                    <span>{copy.prompt.definition}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFlashcardItemId(aimedItem.id)}
                    className="min-h-[44px] px-3 sm:px-4 inline-flex items-center gap-1.5 rounded-md bg-[#0f172a] text-white text-xs sm:text-sm font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    <span>{copy.prompt.viewCard}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[#475569]">
                  {copy.prompt.studyEmptyHint(isCustomActive)}
                </p>
                {activeItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => stepStudy(1, true)}
                    className="min-h-[44px] px-4 rounded-md bg-[#0f172a] text-white text-xs sm:text-sm font-semibold hover:bg-[#1e293b] transition whitespace-nowrap shrink-0"
                  >
                    {copy.prompt.openCard01}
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
                {copy.prompt.timedTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#475569]">{copy.prompt.timedSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={handleStartRapido}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-[#0d9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0f766e] active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{copy.prompt.startSprint}</span>
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-live="polite"
          className="w-full border-t border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5 sm:px-6 sm:py-3 shrink-0"
        >
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
            <div className="min-w-0 flex-1">
              {isBilingual ? (
                <>
                  {/* Bilingual Apprentice Meta + Quick Learn / By Function & Clue Lang Toggles */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-[#64748b]">
                    <span className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#0f766e]">
                      {isBilingualFunctionTest ? 'Find by function' : 'Bilingual Apprentice'}
                    </span>

                    {/* Quick Learn / Test by Function toggle */}
                    <div
                      role="group"
                      aria-label="Bilingual quiz style"
                      className="inline-flex items-center rounded border border-[#cbd5e1] bg-white p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleChangeBilingualQuizStyle('learn')}
                        className={`min-h-[24px] px-2 rounded text-[11px] font-mono-tech font-bold transition whitespace-nowrap ${
                          !isBilingualFunctionTest
                            ? 'bg-[#0d9488] text-white'
                            : 'text-[#475569] hover:text-[#0f172a]'
                        }`}
                      >
                        Learn
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeBilingualQuizStyle('function-test')}
                        className={`min-h-[24px] px-2 rounded text-[11px] font-mono-tech font-bold transition whitespace-nowrap ${
                          isBilingualFunctionTest
                            ? 'bg-[#0f172a] text-white'
                            : 'text-[#475569] hover:text-[#0f172a]'
                        }`}
                      >
                        By Function
                      </button>
                    </div>

                    {/* Quick Clue Language EN / ES toggle */}
                    <div
                      role="group"
                      aria-label="Clue language"
                      className="inline-flex items-center rounded border border-[#cbd5e1] bg-white p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleChangeDefinitionLang('en')}
                        className={`min-h-[24px] px-1.5 rounded text-[10px] font-mono-tech font-bold transition ${
                          definitionLang === 'en'
                            ? 'bg-[#0f172a] text-white'
                            : 'text-[#64748b] hover:text-[#0f172a]'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeDefinitionLang('es')}
                        className={`min-h-[24px] px-1.5 rounded text-[10px] font-mono-tech font-bold transition ${
                          definitionLang === 'es'
                            ? 'bg-[#0d9488] text-white'
                            : 'text-[#64748b] hover:text-[#0f172a]'
                        }`}
                      >
                        ES
                      </button>
                    </div>

                    {isPrioritizedReview && (
                      <span className="font-mono-tech text-[11px] text-[#d97706] font-bold">
                        · {copy.prompt.reviewBadge}
                      </span>
                    )}
                  </div>

                  {/* Bilingual Prompt Content: Learn (Dual EN/ES + Function Clue) vs Test (Function Clue Only) */}
                  {activeTarget && (
                    isBilingualFunctionTest ? (
                      <p className="mt-1 text-sm sm:text-base font-semibold text-[#0f172a] leading-snug line-clamp-2">
                        {getDefinition(activeTarget, definitionLang)}
                      </p>
                    ) : (
                      <div className="mt-0.5 space-y-0.5">
                        <p className="font-mono-tech text-sm sm:text-xl font-bold text-[#0f172a] tracking-tight leading-snug">
                          <span>{activeTarget.english}</span>
                          <span className="text-[#0d9488] mx-1.5">/</span>
                          <span>{formatCallout(activeTarget, region)}</span>
                        </p>
                        <p className="text-xs sm:text-[13px] text-[#334155] leading-snug line-clamp-2">
                          {getDefinition(activeTarget, definitionLang)}
                        </p>
                      </div>
                    )
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs text-[#64748b]">
                    <span>{isCustomActive ? copy.prompt.findCustom : copy.prompt.findOnPlan}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#334155]">
                      {direction === 'es-en' ? 'EN (US)' : REGION_META[region].shortLabel}
                    </span>
                    {isPrioritizedReview && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tech text-[#d97706] font-bold">
                          {copy.prompt.reviewBadge}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Target Construction Term (Spanish in EN->ES, English in ES->EN) */}
                  {activeTarget && (
                    <p className="mt-0.5 font-mono-tech text-base sm:text-2xl font-bold text-[#0f172a] tracking-tight truncate">
                      {getTargetTerm(activeTarget, direction, region)}
                    </p>
                  )}
                </>
              )}

              {/* Contextual Line: Teal aiming hint OR Green correct / Red wrong status */}
              {aimedItem ? (
                <p className="mt-0.5 text-xs font-semibold text-[#0d9488] truncate">
                  {copy.prompt.aimingLine(
                    isCustomActive ? copy.prompt.labelWord : copy.prompt.pointWord,
                    aimedItem.code
                  )}
                </p>
              ) : bannerStatus ? (
                <div className="mt-0.5 flex items-center gap-2 min-w-0">
                  <p
                    className={`flex items-center gap-1.5 text-xs font-semibold truncate ${
                      bannerStatus.kind === 'correct' ? 'text-[#16a34a]' : 'text-[#dc2626]'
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
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0d9488] underline decoration-[#0d9488]/50 underline-offset-2 hover:text-[#0f766e] whitespace-nowrap shrink-0 py-1 px-1"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{copy.prompt.viewCard}</span>
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-0.5 text-xs text-[#64748b] truncate">
                  {copy.prompt.idleHint(isCustomActive)}
                </p>
              )}
            </div>

            {/* Right Thumb Action Group (Teal Confirm + Audio / Definition) */}
            <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
              {aimedItem && (
                <button
                  type="button"
                  onClick={() => handleConfirmItem(aimedItem)}
                  className="min-h-[44px] sm:min-h-[46px] px-3 sm:px-5 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0d9488] text-white text-xs sm:text-sm font-bold hover:bg-[#0f766e] active:scale-[0.97] transition whitespace-nowrap shrink-0 shadow-sm"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                  <span>{copy.prompt.confirm}</span>
                </button>
              )}

              {activeTarget && (
                <button
                  type="button"
                  onClick={() => setDefinitionItemId(activeTarget.id)}
                  aria-label={
                    isBilingualFunctionTest
                      ? 'Open function clue'
                      : `${copy.prompt.definition}: ${getTargetTerm(activeTarget, direction, region)}`
                  }
                  className="min-h-[44px] sm:min-h-[46px] px-2.5 sm:px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#0f172a] text-xs font-semibold hover:border-[#0d9488] hover:text-[#0f766e] active:scale-[0.97] transition whitespace-nowrap shrink-0"
                >
                  <BookText className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
                  <span>{copy.prompt.definition}</span>
                </button>
              )}

              {activeTarget && (
                isBilingual ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        isBilingualFunctionTest
                          ? speakEnglish(activeTarget.definitionEn)
                          : speakEnglish(activeTarget.english)
                      }
                      aria-label={
                        isBilingualFunctionTest
                          ? 'Listen to English function clue'
                          : `Listen EN: ${activeTarget.english}`
                      }
                      className="min-h-[44px] sm:min-h-[46px] px-2.5 sm:px-3 inline-flex items-center justify-center gap-1 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span className="font-mono-tech text-xs font-bold">EN</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        isBilingualFunctionTest
                          ? speakSpanish(activeTarget.definitionEs, region)
                          : speakSpanish(activeTarget.variants[region].spoken, region)
                      }
                      aria-label={
                        isBilingualFunctionTest
                          ? 'Escuchar pista de función en español'
                          : `Listen ES: ${formatCallout(activeTarget, region)}`
                      }
                      className="min-h-[44px] sm:min-h-[46px] px-2.5 sm:px-3 inline-flex items-center justify-center gap-1 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span className="font-mono-tech text-xs font-bold">ES</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => speakTargetManual(activeTarget)}
                    aria-label={`${copy.prompt.listen}: ${getTargetTerm(activeTarget, direction, region)}`}
                    className="min-h-[46px] min-w-[46px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                  >
                    <Volume2 className="w-5 h-5" aria-hidden="true" />
                    <span className="hidden lg:inline text-xs font-semibold whitespace-nowrap">
                      {copy.prompt.listen}
                    </span>
                  </button>
                )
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
          direction={direction}
          region={region}
          definitionLang={definitionLang}
          proficiency={proficiency}
          autoReadEnabled={progress.voiceEnabled && progress.autoReadDefinitions}
          showTranslationTitle={mode === 'estudio'}
          hideTerms={isBilingualFunctionTest && mode !== 'estudio'}
          onChangeDefinitionLang={handleChangeDefinitionLang}
          onSpeakSpanish={(text, r) => speakSpanish(text, r ?? region)}
          onSpeakEnglish={(text) => speakEnglish(text)}
          onClose={() => {
            stopSpeaking();
            setDefinitionItemId(null);
          }}
        />
      )}

      {flashcardItem && (
        <FlashcardModal
          level={isCustomActive ? undefined : builtInLevel}
          hotspot={isCustomActive ? undefined : (flashcardItem as BlueprintHotspot)}
          customPlan={isCustomActive && activeCustomPlan ? activeCustomPlan : undefined}
          customCallout={isCustomActive ? (flashcardItem as CustomPlanCallout) : undefined}
          direction={direction}
          region={region}
          definitionLang={definitionLang}
          proficiency={proficiency}
          autoReadEnabled={progress.voiceEnabled && progress.autoReadDefinitions}
          missedCount={missedCountsMap[flashcardItem.id] ?? 0}
          allowDeckNavigation={mode === 'estudio'}
          onChangeDefinitionLang={handleChangeDefinitionLang}
          onSpeakSpanish={(text, r) => speakSpanish(text, r ?? region)}
          onSpeakEnglish={(text) => speakEnglish(text)}
          onDeleteCallout={
            isCustomActive && mode === 'estudio' ? handleDeleteCustomCallout : undefined
          }
          onPrev={mode === 'estudio' ? () => stepStudy(-1, true) : undefined}
          onNext={mode === 'estudio' ? () => stepStudy(1, true) : undefined}
          onClose={() => {
            stopSpeaking();
            setFlashcardItemId(null);
          }}
        />
      )}

      {roundEnded && mode !== 'estudio' && (
        <RoundSummaryModal
          sheetNumber={activeSheetNumber}
          sheetTitle={activeSheetTitle}
          mode={mode}
          direction={direction}
          region={region}
          proficiency={proficiency}
          score={score}
          highScore={Math.max(currentHighScore, score)}
          isNewHigh={isNewHigh}
          correctCount={correctCount}
          totalAttempts={totalAttempts}
          bestStreak={bestStreak}
          outOfLives={lives <= 0}
          missedInRound={missedInRoundList}
          isLastSheet={isLastSheet}
          onSpeakItem={(item) => speakTargetManual(item)}
          onRestart={() =>
            mode === 'rapido' && !isCustomActive
              ? handleStartRapido()
              : resetRoundWithItems(activeItems, mode, true)
          }
          onNextLevel={handleAdvanceToNextSheet}
        />
      )}

      {showUploadModal && (
        <UploadPlanModal
          hasApiKey={hasApiKey}
          initialFile={pendingSharedFile}
          onOpenSettings={() => setShowSettingsModal(true)}
          onPlanCreated={handlePlanCreated}
          onClose={() => {
            setPendingSharedFile(null);
            setShowUploadModal(false);
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          direction={direction}
          proficiency={proficiency}
          bilingualQuizStyle={bilingualQuizStyle}
          region={region}
          definitionLang={definitionLang}
          autoReadDefinitions={progress.autoReadDefinitions}
          onChangeDirection={handleChangeDirection}
          onChangeProficiency={handleChangeProficiency}
          onChangeBilingualQuizStyle={handleChangeBilingualQuizStyle}
          onChangeRegion={handleSelectRegion}
          onChangeDefinitionLang={handleChangeDefinitionLang}
          onChangeAutoReadDefinitions={handleChangeAutoReadDefinitions}
          onKeyChanged={(ready) => setHasApiKey(ready)}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showDirectionOnboarding && (
        <DirectionOnboardingModal onSelect={handleSelectOnboardingDirection} />
      )}
    </div>
  );
}
