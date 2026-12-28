import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  BookOpen,
  BookText,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crop,
  FileText,
  FolderCog,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Play,
  Plus,
  RefreshCw,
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
  getSpecDecoded,
  getTargetTerm,
  REGION_META,
  type BilingualQuizStyle,
  type BlueprintHotspot,
  type DefinitionLang,
  type GameMode,
  type InterfaceLang,
  type LearningDirection,
  type LevelId,
  type RegionCode,
  type TradeTag,
} from './data/blueprints';
import { BlueprintCanvas, type CanvasFeedback } from './components/BlueprintCanvas';
import { CustomPlanCanvas } from './components/CustomPlanCanvas';
import { DefinitionModal } from './components/DefinitionModal';
import { DirectionOnboardingModal } from './components/DirectionOnboardingModal';
import { FlashcardModal } from './components/FlashcardModal';
import { ManageProjectsModal } from './components/ManageProjectsModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { RecropPlanModal } from './components/RecropPlanModal';
import { RoundSummaryModal } from './components/RoundSummaryModal';
import { SettingsModal } from './components/SettingsModal';
import { UploadPlanModal } from './components/UploadPlanModal';
import { hasStoredApiKey } from './services/planScanner';
import {
  createProject,
  deleteCalloutFromPlan,
  deleteCustomPlan,
  deleteProjectAndPlans,
  loadProjectsAndPlans,
  PRACTICE_PROJECT_ID,
  renameProject,
  requestPersistentStorage,
  saveCustomPlan,
  type CustomPlanCallout,
  type CustomPlanDeck,
  type UserProject,
} from './utils/customPlansDb';
import { getUiCopy } from './utils/i18n';
import { playCompleteSound, playCorrectSound, playTapSound, playWrongSound } from './utils/sound';
import { speakBilingualPair, speakEnglish, speakSpanish, stopSpeaking } from './utils/speech';
import {
  buildPrioritizedQueue,
  deleteSheetMastery,
  hasStoredLearningDirection,
  loadActiveProjectId,
  loadIncludeEspana,
  loadLearningDirection,
  loadProgress,
  loadSheetMastery,
  loadShowZoomControls,
  pickWeightedNextHotspot,
  recordHit,
  recordMiss,
  recordSheetMastery,
  saveActiveProjectId,
  saveIncludeEspana,
  saveLearningDirection,
  saveProgress,
  saveShowZoomControls,
  type PersistedProgress,
  type SheetMasteryMap,
  type SheetMasteryRecord,
} from './utils/storage';

const RAPIDO_DURATION_SEC = 60;

type ActiveSource =
  | { kind: 'builtin'; levelId: LevelId }
  | { kind: 'custom'; planId: string };

type ActiveVocabItem = BlueprintHotspot | CustomPlanCallout;

function renderMasteryStars(
  record: SheetMasteryRecord | undefined,
  variant: 'dark-tab' | 'light-tab' | 'card'
) {
  if (!record || record.completions <= 0 || record.stars <= 0) return null;
  const filled = '★'.repeat(record.stars);
  const empty = '☆'.repeat(Math.max(0, 5 - record.stars));
  const emptyColor = variant === 'dark-tab' ? 'text-[#64748b]' : 'text-[#cbd5e1]';
  const pctColor =
    variant === 'dark-tab'
      ? record.stars === 5
        ? 'text-[#5eead4]'
        : 'text-[#e2e8f0]'
      : record.stars === 5
        ? 'text-[#15803d]'
        : 'text-[#475569]';

  return (
    <span
      aria-label={`${record.stars} of 5 stars, ${record.bestAccuracy}% best`}
      className={`inline-flex items-center gap-1 font-mono-tech tabular-nums leading-none shrink-0 ${
        variant === 'card' ? 'text-xs' : 'text-[11px]'
      }`}
    >
      <span className="tracking-[-0.06em]" aria-hidden="true">
        <span className="text-[#f59e0b]">{filled}</span>
        <span className={emptyColor}>{empty}</span>
      </span>
      <span className={`font-bold ${pctColor}`}>{record.bestAccuracy}%</span>
    </span>
  );
}

export default function App() {
  const [direction, setDirection] = useState<LearningDirection>(() => loadLearningDirection());
  const [showDirectionOnboarding, setShowDirectionOnboarding] = useState<boolean>(
    () => !hasStoredLearningDirection()
  );
  const [progress, setProgress] = useState<PersistedProgress>(() => loadProgress());
  const [includeEspana, setIncludeEspana] = useState<boolean>(() => loadIncludeEspana());
  const [showZoomControls, setShowZoomControls] = useState<boolean>(() => loadShowZoomControls());
  const [sheetMastery, setSheetMastery] = useState<SheetMasteryMap>(() => loadSheetMastery());
  const [activeSource, setActiveSource] = useState<ActiveSource>({
    kind: 'builtin',
    levelId: 'estructura-techo',
  });
  const [mode, setMode] = useState<GameMode>('identificar');

  // Projects & custom user-uploaded plans loaded from IndexedDB
  const [projects, setProjects] = useState<UserProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>(
    () => loadActiveProjectId() ?? PRACTICE_PROJECT_ID
  );
  const [customPlans, setCustomPlans] = useState<CustomPlanDeck[]>([]);
  const [showProjectMenu, setShowProjectMenu] = useState(false);
  const [creatingProjectInMenu, setCreatingProjectInMenu] = useState(false);
  const [newProjectNameInMenu, setNewProjectNameInMenu] = useState('');
  const [creatingProjectBusy, setCreatingProjectBusy] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showManageProjectsModal, setShowManageProjectsModal] = useState(false);
  const [recropPlanId, setRecropPlanId] = useState<string | null>(null);
  const [pendingSharedFile, setPendingSharedFile] = useState<File | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [hasApiKey, setHasApiKey] = useState<boolean>(() => hasStoredApiKey());
  const [batchSummaryToast, setBatchSummaryToast] = useState<{
    title: string;
    subtext?: string;
  } | null>(null);
  const projectDropdownRef = useRef<HTMLDivElement | null>(null);
  const emptyPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const emptyPdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!batchSummaryToast) return;
    const timer = window.setTimeout(() => {
      setBatchSummaryToast(null);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [batchSummaryToast]);

  const region = progress.region;
  const interfaceLang = progress.interfaceLang;
  const definitionLang = progress.definitionLang;
  const proficiency = progress.proficiency;
  const bilingualQuizStyle = progress.bilingualQuizStyle;
  const audioEnabled = progress.voiceEnabled;
  const isBilingual = direction === 'bilingual';
  const isPlanReading = direction === 'plan-reading';
  const isBilingualFunctionTest = isBilingual && bilingualQuizStyle === 'function-test';
  const copy = useMemo(
    () => getUiCopy(proficiency, direction, interfaceLang),
    [proficiency, direction, interfaceLang]
  );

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

  // Close Project Switcher dropdown on outside click or Escape
  useEffect(() => {
    if (!showProjectMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        projectDropdownRef.current &&
        !projectDropdownRef.current.contains(e.target as Node)
      ) {
        setShowProjectMenu(false);
        setCreatingProjectInMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProjectMenu(false);
        setCreatingProjectInMenu(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showProjectMenu]);

  const isPracticeProject = activeProjectId === PRACTICE_PROJECT_ID;

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const activeProjectName = isPracticeProject
    ? copy.nav.practiceProject
    : activeProject?.name ?? copy.nav.practiceProject;

  const activeProjectPlans = useMemo(
    () =>
      isPracticeProject
        ? []
        : customPlans.filter((p) => p.projectId === activeProjectId),
    [isPracticeProject, customPlans, activeProjectId]
  );

  const projectPlanCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const plan of customPlans) {
      map[plan.projectId] = (map[plan.projectId] ?? 0) + 1;
    }
    return map;
  }, [customPlans]);

  const isEmptyCustomProject = !isPracticeProject && activeProjectPlans.length === 0;

  const activeCustomPlan = useMemo(
    () =>
      !isPracticeProject && activeSource.kind === 'custom'
        ? activeProjectPlans.find((p) => p.id === activeSource.planId) ??
          activeProjectPlans[0] ??
          null
        : null,
    [isPracticeProject, activeSource, activeProjectPlans]
  );

  const recropPlan = useMemo(
    () => (recropPlanId ? customPlans.find((p) => p.id === recropPlanId) ?? null : null),
    [recropPlanId, customPlans]
  );

  const builtInLevel = useMemo(
    () =>
      getLevelById(
        activeSource.kind === 'builtin' ? activeSource.levelId : 'estructura-techo'
      ),
    [activeSource]
  );

  const isCustomActive = !isPracticeProject && activeCustomPlan !== null;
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

  const [streak, setStreak] = useState(0);
  const [foundIds, setFoundIds] = useState<Set<string>>(() => new Set());
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [missedIdsInRound, setMissedIdsInRound] = useState<Set<string>>(() => new Set());
  const [isMissedDrill, setIsMissedDrill] = useState(false);

  const [roundEnded, setRoundEnded] = useState(false);
  const [finalAccuracy, setFinalAccuracy] = useState(100);
  const [finalFirstTryCount, setFinalFirstTryCount] = useState(0);
  const [finalTotalCount, setFinalTotalCount] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);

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
  const sheetMasteryRef = useRef(sheetMastery);
  sheetMasteryRef.current = sheetMastery;
  const directionRef = useRef(direction);
  directionRef.current = direction;
  const includeEspanaRef = useRef(includeEspana);
  includeEspanaRef.current = includeEspana;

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
      if (directionRef.current === 'plan-reading') {
        if (preferFunctionClue) {
          if (progressRef.current.interfaceLang === 'es') {
            speakSpanish(item.definitionEs, reg);
          } else {
            speakEnglish(item.definitionEn);
          }
        } else {
          speakBilingualPair(item.english, item.variants[reg].spoken, reg);
        }
      } else if (directionRef.current === 'bilingual') {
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
      if (directionRef.current === 'bilingual' || directionRef.current === 'plan-reading') {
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
    (
      items: ActiveVocabItem[],
      nextMode: GameMode,
      autoSpeak = false,
      asMissedDrill = false
    ) => {
      clearFeedbackTimers();
      stopSpeaking();
      const currentMissed = progressRef.current.missedTerms;

      setStreak(0);
      setFoundIds(new Set());
      setCorrectCount(0);
      setTotalAttempts(0);
      setMissedIdsInRound(new Set());
      setIsMissedDrill(asMissedDrill);
      setRoundEnded(false);
      setFinalAccuracy(100);
      setFinalFirstTryCount(0);
      setFinalTotalCount(items.length);
      setIsNewBest(false);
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

  // Load projects & custom plans from IndexedDB (auto-recovering orphaned plans)
  // and silently request persistent storage so mobile browsers avoid auto-eviction
  useEffect(() => {
    let active = true;
    requestPersistentStorage();
    const defaultProjName = progressRef.current.interfaceLang === 'es' ? 'Mis Planos' : 'My Plans';
    loadProjectsAndPlans(defaultProjName).then(({ projects: loadedProjects, plans: loadedPlans }) => {
      if (!active) return;
      setProjects(loadedProjects);
      setCustomPlans(loadedPlans);

      const storedProjId = loadActiveProjectId();
      if (
        storedProjId &&
        storedProjId !== PRACTICE_PROJECT_ID &&
        loadedProjects.some((p) => p.id === storedProjId)
      ) {
        setActiveProjectId(storedProjId);
        const projPlans = loadedPlans.filter((p) => p.projectId === storedProjId);
        if (projPlans.length > 0) {
          setActiveSource({ kind: 'custom', planId: projPlans[0].id });
          resetRoundWithItems(projPlans[0].callouts, 'identificar', false);
        } else {
          setActiveSource({ kind: 'custom', planId: '' });
          resetRoundWithItems([], 'identificar', false);
        }
      } else {
        setActiveProjectId(PRACTICE_PROJECT_ID);
        saveActiveProjectId(PRACTICE_PROJECT_ID);
      }
    });
    return () => {
      active = false;
    };
  }, [resetRoundWithItems]);

  useEffect(() => {
    return () => {
      clearFeedbackTimers();
      stopSpeaking();
    };
  }, [clearFeedbackTimers]);

  // Finish round helper: calculates Sheet Mastery stars and persists to localStorage (planovivo_mastery)
  const finishRound = useCallback(
    (
      accuracyPct: number,
      firstTryCount: number,
      totalCount: number,
      missedIds: string[],
      partialDrill: boolean
    ) => {
      setRapidoRunning(false);
      setAimedId(null);
      setDefinitionItemId(null);
      setFinalAccuracy(accuracyPct);
      setFinalFirstTryCount(firstTryCount);
      setFinalTotalCount(totalCount);

      if (totalCount > 0) {
        const result = recordSheetMastery(
          sheetMasteryRef.current,
          activeSheetId,
          accuracyPct,
          missedIds,
          partialDrill
        );
        setSheetMastery(result.mastery);
        setIsNewBest(result.isNewBest);
      } else {
        setIsNewBest(false);
      }

      setRoundEnded(true);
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
      const rapidoAcc =
        totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 0;
      finishRound(rapidoAcc, correctCount, totalAttempts, Array.from(missedIdsInRound), false);
    }
  }, [
    isCustomActive,
    mode,
    rapidoRunning,
    timeLeft,
    roundEnded,
    correctCount,
    totalAttempts,
    missedIdsInRound,
    finishRound,
  ]);

  const handleCreateProject = useCallback(async (name: string): Promise<UserProject> => {
    const created = await createProject(name);
    setProjects((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
    return created;
  }, []);

  const handleSelectProject = (nextProjectId: string) => {
    setShowProjectMenu(false);
    setCreatingProjectInMenu(false);
    if (nextProjectId === activeProjectId) return;

    setActiveProjectId(nextProjectId);
    saveActiveProjectId(nextProjectId);

    if (nextProjectId === PRACTICE_PROJECT_ID) {
      const first = BLUEPRINT_LEVELS[0];
      setActiveSource({ kind: 'builtin', levelId: first.id });
      resetRoundWithItems(first.hotspots, mode, mode === 'identificar');
      return;
    }

    const projPlans = customPlans.filter((p) => p.projectId === nextProjectId);
    const nextMode: GameMode = mode === 'rapido' ? 'identificar' : mode;
    setMode(nextMode);
    if (projPlans.length > 0) {
      setActiveSource({ kind: 'custom', planId: projPlans[0].id });
      resetRoundWithItems(projPlans[0].callouts, nextMode, nextMode === 'identificar');
    } else {
      setActiveSource({ kind: 'custom', planId: '' });
      resetRoundWithItems([], nextMode, false);
    }
  };

  const handleCreateAndSwitchProject = async () => {
    const trimmed = newProjectNameInMenu.trim();
    if (!trimmed || creatingProjectBusy) return;
    setCreatingProjectBusy(true);
    try {
      const created = await handleCreateProject(trimmed);
      setActiveProjectId(created.id);
      saveActiveProjectId(created.id);
      setMode('identificar');
      setActiveSource({ kind: 'custom', planId: '' });
      resetRoundWithItems([], 'identificar', false);
      setNewProjectNameInMenu('');
      setCreatingProjectInMenu(false);
      setShowProjectMenu(false);
    } finally {
      setCreatingProjectBusy(false);
    }
  };

  const handleRenameProject = async (projectId: string, newName: string) => {
    const updated = await renameProject(projectId, newName);
    if (!updated) return;
    setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
  };

  const handleDeleteProject = async (projectId: string) => {
    const deletedPlanIds = await deleteProjectAndPlans(projectId);
    const remainingProjects = projects.filter((p) => p.id !== projectId);
    const remainingPlans = customPlans.filter((p) => p.projectId !== projectId);

    setProjects(remainingProjects);
    setCustomPlans(remainingPlans);
    if (deletedPlanIds.length > 0) {
      setSheetMastery((prev) => {
        let next = prev;
        for (const id of deletedPlanIds) {
          next = deleteSheetMastery(next, id);
        }
        return next;
      });
    }
    if (activeProjectId === projectId) {
      if (remainingProjects.length > 0) {
        const nextProject = remainingProjects[0];
        const nextProjPlans = remainingPlans.filter((p) => p.projectId === nextProject.id);
        const nextMode: GameMode = mode === 'rapido' ? 'identificar' : mode;
        setActiveProjectId(nextProject.id);
        saveActiveProjectId(nextProject.id);
        setMode(nextMode);
        if (nextProjPlans.length > 0) {
          setActiveSource({ kind: 'custom', planId: nextProjPlans[0].id });
          resetRoundWithItems(nextProjPlans[0].callouts, nextMode, nextMode === 'identificar');
        } else {
          setActiveSource({ kind: 'custom', planId: '' });
          resetRoundWithItems([], nextMode, false);
        }
      } else {
        setActiveProjectId(PRACTICE_PROJECT_ID);
        saveActiveProjectId(PRACTICE_PROJECT_ID);
        const first = BLUEPRINT_LEVELS[0];
        setActiveSource({ kind: 'builtin', levelId: first.id });
        resetRoundWithItems(first.hotspots, mode, mode === 'identificar');
      }
    }
  };

  const handleUpdatePlanMeta = async (
    planId: string,
    updates: { title: string; trade: TradeTag }
  ) => {
    const existing = customPlans.find((p) => p.id === planId);
    if (!existing) return;
    const trimmedTitle = updates.title.trim().slice(0, 60) || existing.title;
    const codeMatch = trimmedTitle.match(/\b([A-Z]{1,2}-\d{1,3}[A-Z]?)\b/i);
    const genericPrefixMap: Record<TradeTag, string> = {
      Framing: 'S-USR',
      Plumbing: 'P-USR',
      Electrical: 'E-USR',
      MEP: 'M-USR',
      Finishes: 'A-USR',
    };
    const isGenericCode = Object.values(genericPrefixMap).includes(existing.sheetCode);
    const nextSheetCode = codeMatch
      ? codeMatch[1].toUpperCase()
      : isGenericCode
        ? genericPrefixMap[updates.trade]
        : existing.sheetCode;

    const updated: CustomPlanDeck = {
      ...existing,
      title: trimmedTitle,
      trade: updates.trade,
      sheetCode: nextSheetCode,
    };
    await saveCustomPlan(updated);
    setCustomPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
  };

  const handleMovePlan = async (planId: string, targetProjectId: string) => {
    const existing = customPlans.find((p) => p.id === planId);
    if (!existing || existing.projectId === targetProjectId) return;

    const updated: CustomPlanDeck = {
      ...existing,
      projectId: targetProjectId,
    };
    await saveCustomPlan(updated);
    const nextPlans = customPlans.map((p) => (p.id === planId ? updated : p));
    setCustomPlans(nextPlans);

    if (activeSource.kind === 'custom' && activeSource.planId === planId) {
      const remainingInCurrentProject = nextPlans.filter((p) => p.projectId === activeProjectId);
      if (remainingInCurrentProject.length > 0) {
        const nextPlan = remainingInCurrentProject[0];
        const nextMode: GameMode = mode === 'rapido' ? 'identificar' : mode;
        setActiveSource({ kind: 'custom', planId: nextPlan.id });
        resetRoundWithItems(nextPlan.callouts, nextMode, nextMode === 'identificar');
      } else {
        setActiveSource({ kind: 'custom', planId: '' });
        resetRoundWithItems([], 'identificar', false);
      }
    }
  };

  const handlePlanRecropped = (updated: CustomPlanDeck) => {
    setCustomPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setRecropPlanId(null);

    if (activeSource.kind === 'custom' && activeSource.planId === updated.id) {
      setFlashcardItemId(null);
      setDefinitionItemId(null);
      const nextMode: GameMode = mode === 'rapido' ? 'identificar' : mode;
      resetRoundWithItems(updated.callouts, nextMode, nextMode === 'identificar');
    }
  };

  const handleSelectBuiltInLevel = (nextId: LevelId) => {
    setShowProjectMenu(false);
    if (
      activeProjectId === PRACTICE_PROJECT_ID &&
      activeSource.kind === 'builtin' &&
      activeSource.levelId === nextId
    ) {
      return;
    }
    if (activeProjectId !== PRACTICE_PROJECT_ID) {
      setActiveProjectId(PRACTICE_PROJECT_ID);
      saveActiveProjectId(PRACTICE_PROJECT_ID);
    }
    setActiveSource({ kind: 'builtin', levelId: nextId });
    const lvl = getLevelById(nextId);
    resetRoundWithItems(lvl.hotspots, mode, mode === 'identificar');
  };

  const handleSelectCustomPlan = (plan: CustomPlanDeck, forcedMode?: 'identificar' | 'estudio') => {
    setShowProjectMenu(false);
    if (activeProjectId !== plan.projectId) {
      setActiveProjectId(plan.projectId);
      saveActiveProjectId(plan.projectId);
    }
    const nextMode: GameMode =
      forcedMode ?? (mode === 'rapido' ? 'identificar' : mode);
    setActiveSource({ kind: 'custom', planId: plan.id });
    setMode(nextMode);
    resetRoundWithItems(plan.callouts, nextMode, nextMode === 'identificar');
  };

  const handlePlanCreated = (plan: CustomPlanDeck, ensuredProject?: UserProject) => {
    if (ensuredProject) {
      setProjects((prev) => [ensuredProject, ...prev.filter((p) => p.id !== ensuredProject.id)]);
    }
    setCustomPlans((prev) => [plan, ...prev.filter((p) => p.id !== plan.id)]);
    setActiveProjectId(plan.projectId);
    saveActiveProjectId(plan.projectId);
    setPendingSharedFile(null);
    setShowUploadModal(false);
    handleSelectCustomPlan(plan, 'identificar');
  };

  const handleBatchPlanSaved = useCallback(
    (plan: CustomPlanDeck, ensuredProject?: UserProject) => {
      if (ensuredProject) {
        setProjects((prev) => [ensuredProject, ...prev.filter((p) => p.id !== ensuredProject.id)]);
      }
      setCustomPlans((prev) => [plan, ...prev.filter((p) => p.id !== plan.id)]);
    },
    []
  );

  const handleBatchComplete = (
    plans: CustomPlanDeck[],
    projectName: string,
    failedCount: number,
    canceled: boolean,
    ensuredProject?: UserProject
  ) => {
    if (ensuredProject) {
      setProjects((prev) => [ensuredProject, ...prev.filter((p) => p.id !== ensuredProject.id)]);
    }
    if (plans.length > 0) {
      const ids = new Set(plans.map((p) => p.id));
      setCustomPlans((prev) => [...plans, ...prev.filter((p) => !ids.has(p.id))]);
      const firstPlan = plans[0];
      setActiveProjectId(firstPlan.projectId);
      saveActiveProjectId(firstPlan.projectId);
      setPendingSharedFile(null);
      setShowUploadModal(false);
      handleSelectCustomPlan(firstPlan, 'identificar');

      const isEs = interfaceLang === 'es';
      const title = isEs
        ? plans.length === 1
          ? `1 plano creado en ${projectName}`
          : `${plans.length} planos creados en ${projectName}`
        : plans.length === 1
          ? `1 sheet created in ${projectName}`
          : `${plans.length} sheets created in ${projectName}`;

      const parts: string[] = [];
      if (failedCount > 0) {
        parts.push(
          isEs
            ? failedCount === 1
              ? '1 detalle omitido'
              : `${failedCount} detalles omitidos`
            : failedCount === 1
              ? '1 detail skipped'
              : `${failedCount} details skipped`
        );
      }
      if (canceled) {
        parts.push(isEs ? 'lote detenido por el usuario' : 'batch stopped early');
      }

      setBatchSummaryToast({
        title,
        subtext: parts.length > 0 ? parts.join(' · ') : undefined,
      });
    }
  };

  const handleEmptyProjectQuickFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPendingSharedFile(file);
    setShowUploadModal(true);
  };

  const handleBackupRestored = useCallback(
    (restored: {
      projects: UserProject[];
      plans: CustomPlanDeck[];
      mastery: SheetMasteryMap;
    }) => {
      setProjects(restored.projects);
      setCustomPlans(restored.plans);
      setSheetMastery(restored.mastery);

      // If user is currently viewing an empty custom project that now has restored plans,
      // select its first restored sheet immediately.
      if (
        activeProjectId !== PRACTICE_PROJECT_ID &&
        activeSource.kind === 'custom' &&
        !activeSource.planId
      ) {
        const projPlans = restored.plans.filter((p) => p.projectId === activeProjectId);
        if (projPlans.length > 0) {
          setActiveSource({ kind: 'custom', planId: projPlans[0].id });
          resetRoundWithItems(projPlans[0].callouts, 'identificar', false);
        }
      }
    },
    [activeProjectId, activeSource, resetRoundWithItems]
  );

  const handleDeleteCustomPlan = async (planId: string) => {
    await deleteCustomPlan(planId);
    const remainingInProject = customPlans.filter(
      (p) => p.projectId === activeProjectId && p.id !== planId
    );
    setCustomPlans((prev) => prev.filter((p) => p.id !== planId));
    setSheetMastery((prev) => deleteSheetMastery(prev, planId));
    if (activeSource.kind === 'custom' && activeSource.planId === planId) {
      if (remainingInProject.length > 0) {
        const nextPlan = remainingInProject[0];
        const nextMode: GameMode = mode === 'rapido' ? 'identificar' : mode;
        setActiveSource({ kind: 'custom', planId: nextPlan.id });
        resetRoundWithItems(nextPlan.callouts, nextMode, nextMode === 'identificar');
      } else {
        setActiveSource({ kind: 'custom', planId: '' });
        resetRoundWithItems([], 'identificar', false);
      }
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

  const handleChangeIncludeEspana = useCallback((enabled: boolean) => {
    saveIncludeEspana(enabled);
    includeEspanaRef.current = enabled;
    setIncludeEspana(enabled);

    if (!enabled && progressRef.current.region === 'espana') {
      stopSpeaking();
      setProgress((prev) => {
        if (prev.region !== 'espana') return prev;
        const updated: PersistedProgress = { ...prev, region: 'obra' };
        saveProgress(updated);
        return updated;
      });
    }
  }, []);

  const handleChangeShowZoomControls = useCallback((show: boolean) => {
    saveShowZoomControls(show);
    setShowZoomControls(show);
  }, []);

  const handleCycleRegion = useCallback(() => {
    const cycleOrder: RegionCode[] = includeEspanaRef.current
      ? ['obra', 'formal', 'espana']
      : ['obra', 'formal'];
    const currentIdx = cycleOrder.indexOf(progressRef.current.region);
    const nextRegion =
      currentIdx < 0 ? 'obra' : cycleOrder[(currentIdx + 1) % cycleOrder.length];

    setProgress((prev) => {
      const updated: PersistedProgress = { ...prev, region: nextRegion };
      saveProgress(updated);
      return updated;
    });

    if (!progressRef.current.voiceEnabled) return;
    stopSpeaking();

    if (mode === 'estudio') {
      if (aimedItem && directionRef.current !== 'es-en') {
        speakSpanish(aimedItem.variants[nextRegion].spoken, nextRegion);
      }
      return;
    }

    if (
      activeTarget &&
      (directionRef.current === 'en-es' ||
        (directionRef.current === 'bilingual' &&
          progressRef.current.bilingualQuizStyle !== 'function-test'))
    ) {
      speakSpanish(activeTarget.variants[nextRegion].spoken, nextRegion);
    }
  }, [mode, aimedItem, activeTarget]);

  const handleChangeDefinitionLang = useCallback((nextLang: DefinitionLang) => {
    setProgress((prev) => {
      if (prev.definitionLang === nextLang) return prev;
      const updated: PersistedProgress = { ...prev, definitionLang: nextLang };
      saveProgress(updated);
      return updated;
    });
  }, []);

  const handleChangeInterfaceLang = useCallback((nextLang: InterfaceLang) => {
    stopSpeaking();
    setProgress((prev) => {
      if (prev.interfaceLang === nextLang && prev.definitionLang === nextLang) return prev;
      const updated: PersistedProgress = {
        ...prev,
        interfaceLang: nextLang,
        definitionLang: nextLang,
      };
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
      const nextDefLang =
        nextDirection === 'plan-reading' || nextDirection === 'bilingual'
          ? prev.interfaceLang
          : getDefaultDefinitionLang(nextDirection, prev.proficiency);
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
    (nextDirection: LearningDirection, nextInterfaceLang: InterfaceLang) => {
      stopSpeaking();
      saveLearningDirection(nextDirection);
      directionRef.current = nextDirection;
      setDirection(nextDirection);
      setBannerStatus(null);
      setProgress((prev) => {
        const nextDefLang =
          nextDirection === 'plan-reading' || nextDirection === 'bilingual'
            ? nextInterfaceLang
            : getDefaultDefinitionLang(nextDirection, prev.proficiency);
        const updated: PersistedProgress = {
          ...prev,
          interfaceLang: nextInterfaceLang,
          definitionLang: nextDefLang,
        };
        saveProgress(updated);
        return updated;
      });
      setShowDirectionOnboarding(false);
    },
    []
  );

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
            directionRef.current === 'plan-reading' ||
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
        setStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        setProgress((prev) => recordHit(prev, activeTarget.id));

        setWrongTapId(null);
        setFlashTargetId(null);
        setLastCorrectId(item.id);
        setCanvasFeedback({
          type: 'correct',
          tappedId: item.id,
          targetId: activeTarget.id,
          nonce: Date.now(),
        });
        setBannerStatus({
          kind: 'correct',
          text:
            direction === 'plan-reading'
              ? `${copy.prompt.correctPrefix} · ${activeTarget.english} / ${formatCallout(
                  activeTarget,
                  'obra'
                )}`
              : `${copy.prompt.correctPrefix} · ${getReferenceTerm(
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
            const totalOnSheet = queue.length;
            const firstTryCount = Array.from(nextFound).filter(
              (id) => !missedIdsInRound.has(id)
            ).length;
            const sheetAccuracy =
              totalOnSheet > 0 ? Math.round((firstTryCount / totalOnSheet) * 100) : 100;
            const missedList = Array.from(missedIdsInRound);
            const drillFlag = isMissedDrill;

            scheduleTimeout(() => {
              setLastCorrectId(null);
              finishRound(sheetAccuracy, firstTryCount, totalOnSheet, missedList, drillFlag);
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
        // Confirmed wrong answer: flash red briefly, mark missed on 1st try, NEVER end the round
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
          direction === 'plan-reading' ||
          (direction === 'bilingual' && progressRef.current.bilingualQuizStyle === 'function-test')
            ? copy.prompt.planReadingTargetFallback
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
          scheduleTimeout(() => {
            setWrongTapId(null);
            setFlashTargetId(null);
            setCanvasFeedback(null);
          }, 1050);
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
          scheduleTimeout(() => {
            setWrongTapId(null);
            setFlashTargetId(null);
            setCanvasFeedback(null);
          }, 1150);
        }
      }
    },
    [
      mode,
      roundEnded,
      rapidoRunning,
      activeTarget,
      streak,
      foundIds,
      missedIdsInRound,
      isMissedDrill,
      queueIndex,
      queue,
      activeItems,
      direction,
      region,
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
          directionRef.current === 'plan-reading' ||
          progressRef.current.definitionLang === targetDefLang);
      if (!willAutoReadDef) {
        speakTargetIfEnabled(nextItem);
      }
    },
    [activeItems, studyIndex, speakTargetIfEnabled]
  );

  const activeSheetMastery = sheetMastery[activeSheetId];

  // Live first-try accuracy metrics for Top HUD
  const liveEvaluatedCount = useMemo(() => {
    if (mode === 'identificar') {
      const evaluated = new Set<string>();
      foundIds.forEach((id) => evaluated.add(id));
      missedIdsInRound.forEach((id) => evaluated.add(id));
      return evaluated.size;
    }
    return totalAttempts;
  }, [mode, foundIds, missedIdsInRound, totalAttempts]);

  const liveFirstTryCorrectCount = useMemo(() => {
    if (mode === 'identificar') {
      let count = 0;
      foundIds.forEach((id) => {
        if (!missedIdsInRound.has(id)) count += 1;
      });
      return count;
    }
    return correctCount;
  }, [mode, foundIds, missedIdsInRound, correctCount]);

  const liveAccuracyPct =
    liveEvaluatedCount > 0
      ? Math.round((liveFirstTryCorrectCount / liveEvaluatedCount) * 100)
      : 100;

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

  const handlePracticeMissed = useCallback(() => {
    if (missedInRoundList.length === 0) return;
    setMode('identificar');
    resetRoundWithItems(missedInRoundList, 'identificar', true, true);
  }, [missedInRoundList, resetRoundWithItems]);

  const currentBuiltInIdx =
    isPracticeProject && activeSource.kind === 'builtin'
      ? BLUEPRINT_LEVELS.findIndex((l) => l.id === activeSource.levelId)
      : -1;
  const playableProjectPlans = useMemo(
    () => activeProjectPlans.filter((p) => p.callouts.length > 0),
    [activeProjectPlans]
  );
  const currentCustomIdx =
    isCustomActive && activeCustomPlan
      ? playableProjectPlans.findIndex((p) => p.id === activeCustomPlan.id)
      : -1;

  const isLastSheet = isPracticeProject
    ? currentBuiltInIdx >= BLUEPRINT_LEVELS.length - 1
    : currentCustomIdx < 0 || currentCustomIdx >= playableProjectPlans.length - 1;

  const handleAdvanceToNextSheet = () => {
    if (isPracticeProject) {
      if (currentBuiltInIdx >= 0 && currentBuiltInIdx < BLUEPRINT_LEVELS.length - 1) {
        const next = BLUEPRINT_LEVELS[currentBuiltInIdx + 1].id;
        setActiveSource({ kind: 'builtin', levelId: next });
        resetRoundWithItems(getLevelById(next).hotspots, mode, mode === 'identificar');
        return;
      }
      const first = BLUEPRINT_LEVELS[0];
      setActiveSource({ kind: 'builtin', levelId: first.id });
      resetRoundWithItems(first.hotspots, mode, mode === 'identificar');
      return;
    }

    if (playableProjectPlans.length > 0) {
      const nextIdx =
        currentCustomIdx >= 0 && currentCustomIdx < playableProjectPlans.length - 1
          ? currentCustomIdx + 1
          : 0;
      handleSelectCustomPlan(playableProjectPlans[nextIdx], 'identificar');
    }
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
      {/* PART 1: CLEAN CAD TITLE-BLOCK HEADER + PROJECT SWITCHER           */}
      {/* ================================================================= */}
      <header className="w-full border-b border-[#cbd5e1] bg-white shrink-0 z-30">
        <div className="mx-auto max-w-7xl px-2 sm:px-4 h-11 sm:h-12 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
            {/* Wordmark */}
            <div className="flex items-baseline gap-1 shrink-0">
              <span className="font-mono-tech text-base sm:text-lg font-bold tracking-tight text-[#0f172a] whitespace-nowrap">
                Plano<span className="text-[#0d9488]">Vivo</span>
              </span>
            </div>

            <span className="text-[#cbd5e1] font-mono-tech text-sm shrink-0" aria-hidden="true">
              /
            </span>

            {/* Top-Left Project Selector Dropdown */}
            <div ref={projectDropdownRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => {
                  setShowProjectMenu((prev) => !prev);
                  setCreatingProjectInMenu(false);
                }}
                aria-expanded={showProjectMenu}
                aria-haspopup="listbox"
                className={`min-h-[36px] max-w-[195px] sm:max-w-[270px] px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[13px] sm:text-sm font-semibold transition ${
                  isPracticeProject
                    ? 'border-[#cbd5e1] bg-[#f8fafc] text-[#0f172a] hover:border-[#0d9488]'
                    : 'border-[#0d9488] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1]'
                }`}
              >
                {isPracticeProject ? (
                  <Layers className="w-3.5 h-3.5 text-[#475569] shrink-0" aria-hidden="true" />
                ) : (
                  <FolderOpen className="w-3.5 h-3.5 text-[#0d9488] shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{activeProjectName}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform ${
                    showProjectMenu ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {showProjectMenu && (
                <div className="fixed left-2 right-2 top-[48px] max-w-md mx-auto sm:mx-0 sm:max-w-none sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-1 sm:w-80 rounded-md border border-[#cbd5e1] bg-white shadow-xl z-40 overflow-hidden">
                  {/* Top Bar: Your Projects + Start New Project */}
                  <div className="px-2.5 py-2 border-b border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between gap-2 min-w-0">
                    <span className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#334155] truncate">
                      {copy.nav.yourProjects}
                    </span>
                    {!creatingProjectInMenu && (
                      <button
                        type="button"
                        onClick={() => {
                          setCreatingProjectInMenu(true);
                          setNewProjectNameInMenu('');
                        }}
                        className="inline-flex items-center gap-1 font-mono-tech text-xs font-bold text-[#0d9488] hover:text-[#0f766e] hover:underline whitespace-nowrap shrink-0"
                      >
                        <FolderPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>+ {copy.nav.startNewProject}</span>
                      </button>
                    )}
                  </div>

                  {/* Inline New Project Creator (iframe-safe, no window.prompt) */}
                  {creatingProjectInMenu && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleCreateAndSwitchProject();
                      }}
                      className="p-2.5 border-b border-[#e2e8f0] bg-[#f0fdfa] space-y-2"
                    >
                      <input
                        type="text"
                        value={newProjectNameInMenu}
                        onChange={(e) => setNewProjectNameInMenu(e.target.value)}
                        placeholder={copy.nav.newProjectPlaceholder}
                        autoFocus
                        maxLength={60}
                        className="w-full min-h-[40px] rounded border border-[#0d9488] bg-white px-2.5 text-sm font-medium text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCreatingProjectInMenu(false);
                            setNewProjectNameInMenu('');
                          }}
                          className="min-h-[36px] px-3 rounded border border-[#cbd5e1] bg-white text-sm font-semibold text-[#334155] hover:text-[#0f172a]"
                        >
                          {copy.nav.cancel}
                        </button>
                        <button
                          type="submit"
                          disabled={!newProjectNameInMenu.trim() || creatingProjectBusy}
                          className="min-h-[36px] px-3.5 rounded bg-[#0d9488] text-white text-sm font-bold hover:bg-[#0f766e] disabled:opacity-50"
                        >
                          {copy.nav.createProject}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* User Custom Projects List */}
                  {projects.length === 0 ? (
                    <div className="px-2.5 py-2.5 text-sm text-[#475569] space-y-2">
                      <p>{copy.nav.noCustomPlansLine1}</p>
                      {!creatingProjectInMenu && (
                        <button
                          type="button"
                          onClick={() => {
                            setCreatingProjectInMenu(true);
                            setNewProjectNameInMenu('');
                          }}
                          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded border border-dashed border-[#0d9488] bg-[#f0fdfa] text-[#0f766e] text-sm font-semibold hover:bg-[#ccfbf1] transition"
                        >
                          <FolderPlus className="w-4 h-4" aria-hidden="true" />
                          <span>+ {copy.nav.startNewProject}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <ul className="max-h-60 overflow-y-auto divide-y divide-[#f1f5f9]">
                      {projects.map((proj) => {
                        const selected = activeProjectId === proj.id;
                        const count = projectPlanCounts[proj.id] ?? 0;
                        return (
                          <li
                            key={proj.id}
                            className={`flex items-center justify-between gap-1 px-2 py-1 ${
                              selected ? 'bg-[#f0fdfa]' : 'hover:bg-[#f8fafc]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectProject(proj.id)}
                              className="flex-1 min-w-0 flex items-center gap-2 px-1.5 py-1.5 text-left"
                            >
                              <FolderOpen
                                className={`w-4 h-4 shrink-0 ${
                                  selected ? 'text-[#0d9488]' : 'text-[#475569]'
                                }`}
                                aria-hidden="true"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-[#0f172a] truncate leading-snug">
                                  {proj.name}
                                </p>
                                <p className="font-mono-tech text-xs text-[#475569]">
                                  {count}{' '}
                                  {count === 1
                                    ? copy.nav.sheetUnitSingular
                                    : copy.nav.sheetUnitPlural}
                                </p>
                              </div>
                              {selected && (
                                <Check
                                  className="w-4 h-4 text-[#0d9488] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteProject(proj.id);
                              }}
                              aria-label={`${copy.nav.deleteProject}: ${proj.name}`}
                              title={copy.nav.deleteProject}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded text-[#64748b] hover:bg-[#fef2f2] hover:text-[#dc2626] transition shrink-0"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {/* Pinned Built-In Practice Project + Manage Projects & Plans Footer */}
                  <div className="border-t border-[#cbd5e1] bg-[#f8fafc] p-1.5 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectProject(PRACTICE_PROJECT_ID)}
                      className={`w-full flex items-center gap-2 rounded px-2 py-2 text-left transition ${
                        isPracticeProject
                          ? 'bg-[#0f172a] text-white'
                          : 'text-[#0f172a] hover:bg-white'
                      }`}
                    >
                      <Layers
                        className={`w-4 h-4 shrink-0 ${
                          isPracticeProject ? 'text-[#5eead4]' : 'text-[#475569]'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold truncate leading-snug">
                          {copy.nav.practiceProject}
                        </p>
                        <p
                          className={`text-xs truncate ${
                            isPracticeProject ? 'text-[#cbd5e1]' : 'text-[#475569]'
                          }`}
                        >
                          {copy.nav.practiceProjectSubtitle}
                        </p>
                      </div>
                      {isPracticeProject && (
                        <Check className="w-4 h-4 text-[#5eead4] shrink-0" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowProjectMenu(false);
                        setCreatingProjectInMenu(false);
                        setShowManageProjectsModal(true);
                      }}
                      className="w-full min-h-[40px] flex items-center justify-center gap-1.5 rounded border border-[#cbd5e1] bg-white px-2.5 py-1.5 font-mono-tech text-[13px] font-bold text-[#334155] hover:border-[#0d9488] hover:bg-[#f0fdfa] hover:text-[#0f766e] transition"
                    >
                      <FolderCog className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {interfaceLang === 'es'
                          ? 'Gestionar proyectos y planos'
                          : 'Manage Projects & Plans'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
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
              className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#334155] text-sm font-medium hover:border-[#0d9488] hover:text-[#0f172a] transition shrink-0"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.nav.settingsLabel}</span>
            </button>

            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* PART 2: ACTIVE PROJECT SHEET STRIP + MODE / MASTERY HUD           */}
      {/* ================================================================= */}
      <div className="w-full border-b border-[#e2e8f0] bg-[#f8fafc] shrink-0 z-20">
        <div className="mx-auto max-w-7xl px-2 sm:px-4 py-1 sm:py-1.5 space-y-1">
          {/* Active Project Sheet Strip (only sheets in the active project + Upload Plan) */}
          <nav
            aria-label="Active project sheets"
            className="flex items-center gap-1.5 overflow-x-auto"
          >
            {isPracticeProject
              ? BLUEPRINT_LEVELS.map((lvl) => {
                  const active =
                    activeSource.kind === 'builtin' && activeSource.levelId === lvl.id;
                  const mastery = sheetMastery[lvl.id];
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => handleSelectBuiltInLevel(lvl.id)}
                      title={`${lvl.sheetNumber} · ${lvl.title} — ${lvl.subtitle}`}
                      className={`min-h-[32px] px-2.5 inline-flex items-center gap-1.5 rounded border text-[13px] sm:text-sm font-medium transition whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-[#0f172a] bg-[#0f172a] text-white font-semibold'
                          : 'border-[#cbd5e1] bg-white text-[#334155] hover:text-[#0f172a] hover:border-[#94a3b8]'
                      }`}
                    >
                      <span>
                        <span className="font-mono-tech mr-1 opacity-85">{lvl.sheetNumber}</span>
                        {copy.levelTabLabels[lvl.id]}
                      </span>
                      {renderMasteryStars(mastery, active ? 'dark-tab' : 'light-tab')}
                    </button>
                  );
                })
              : activeProjectPlans.map((plan) => {
                  const active =
                    isCustomActive && activeCustomPlan?.id === plan.id;
                  const mastery = sheetMastery[plan.id];
                  return (
                    <div
                      key={plan.id}
                      className={`min-h-[32px] inline-flex items-center rounded border transition shrink-0 ${
                        active
                          ? 'border-[#0f172a] bg-[#0f172a] text-white'
                          : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectCustomPlan(plan)}
                        title={`${plan.sheetCode} · ${plan.title}`}
                        className="min-h-[30px] pl-2.5 pr-2 inline-flex items-center gap-1.5 text-[13px] sm:text-sm font-medium whitespace-nowrap"
                      >
                        <span className="max-w-[165px] sm:max-w-[220px] truncate">
                          <span className="font-mono-tech mr-1 opacity-85">{plan.sheetCode}</span>
                          {plan.title}
                        </span>
                        {renderMasteryStars(mastery, active ? 'dark-tab' : 'light-tab')}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteCustomPlan(plan.id);
                        }}
                        aria-label={`${copy.nav.deleteSheet}: ${plan.title}`}
                        title={copy.nav.deleteSheet}
                        className={`min-h-[30px] px-1.5 inline-flex items-center justify-center rounded-r border-l transition ${
                          active
                            ? 'border-white/15 text-[#94a3b8] hover:text-[#fca5a5]'
                            : 'border-[#e2e8f0] text-[#94a3b8] hover:text-[#dc2626]'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}

            {/* Always-Visible + Upload Plan Button */}
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded border border-[#0d9488] bg-[#f0fdfa] text-[#0f766e] text-[13px] sm:text-sm font-semibold hover:bg-[#ccfbf1] transition whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
              <span>{copy.nav.uploadPlan}</span>
            </button>
          </nav>

          {/* Mode Selector + Live Mastery HUD (hidden when viewing an empty custom project) */}
          {!isEmptyCustomProject && (
            <div className="flex flex-wrap items-center justify-between gap-1.5">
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
                      className={`min-h-[30px] px-2.5 sm:px-3 rounded text-[13px] sm:text-sm font-medium transition whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#0d9488] text-white font-semibold'
                          : 'text-[#334155] hover:text-[#0f172a]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {/* Clean Unboxed CAD Tabular HUD: Live Progress & Live Accuracy % */}
              <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 font-mono-tech text-[13px] sm:text-sm text-[#334155] tabular-nums">
                {mode === 'estudio' ? (
                  <div className="flex items-center gap-1.5 text-[#334155] min-w-0">
                    <span className="font-bold text-[#0f172a] truncate max-w-[145px] sm:max-w-xs">
                      {activeSheetNumber} · {activeSheetTitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">
                      {activeItems.length}{' '}
                      {isCustomActive ? copy.nav.labelUnitPlural : copy.nav.partUnitPlural}
                    </span>
                    {isCustomActive && activeCustomPlan && (
                      <button
                        type="button"
                        onClick={() => setRecropPlanId(activeCustomPlan.id)}
                        title={
                          interfaceLang === 'es'
                            ? 'Recortar plano guardado'
                            : 'Re-crop saved plan'
                        }
                        className="min-h-[30px] px-2 inline-flex items-center gap-1 rounded border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] text-xs font-bold hover:bg-[#ccfbf1] active:scale-[0.97] transition whitespace-nowrap shrink-0"
                      >
                        <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{interfaceLang === 'es' ? 'Recortar' : 'Crop'}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
                      {isMissedDrill && mode === 'identificar' && (
                        <span className="rounded border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[#b45309]">
                          {copy.hud.missedDrillBadge}
                        </span>
                      )}

                      {/* Progress Counter (e.g., 4 / 12) or Timed Sprint Counter */}
                      {mode === 'identificar' ? (
                        <span
                          aria-label={copy.hud.progressAria(foundIds.size, queue.length)}
                          className="font-bold text-[#0f172a] whitespace-nowrap"
                        >
                          <span className="text-[#0d9488]">{foundIds.size}</span>
                          <span className="text-[#94a3b8] mx-0.5">/</span>
                          <span>{queue.length}</span>
                        </span>
                      ) : (
                        <>
                          <span
                            className={`font-bold whitespace-nowrap ${
                              timeLeft <= 10 && rapidoRunning
                                ? 'text-[#dc2626]'
                                : 'text-[#0d9488]'
                            }`}
                          >
                            {formattedTime}
                          </span>
                          <span className="text-[#cbd5e1]" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-bold text-[#0f172a] whitespace-nowrap">
                            {correctCount}
                          </span>
                        </>
                      )}

                      <span className="text-[#cbd5e1]" aria-hidden="true">
                        ·
                      </span>

                      {/* Live Accuracy % (Space Mono + tabular-nums) */}
                      <span
                        aria-label={
                          liveEvaluatedCount > 0 ? copy.hud.accuracyAria(liveAccuracyPct) : undefined
                        }
                        className="inline-flex items-baseline gap-1 whitespace-nowrap"
                      >
                        <span className="text-xs text-[#475569] uppercase tracking-wider">
                          {copy.hud.accuracyLabel}
                        </span>
                        <strong
                          className={
                            liveEvaluatedCount === 0
                              ? 'text-[#475569]'
                              : liveAccuracyPct >= 100
                                ? 'text-[#16a34a]'
                                : liveAccuracyPct >= 70
                                  ? 'text-[#0d9488]'
                                  : 'text-[#d97706]'
                          }
                        >
                          {liveEvaluatedCount > 0 ? `${liveAccuracyPct}%` : '—%'}
                        </strong>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        resetRoundWithItems(activeItems, mode, mode === 'identificar', false)
                      }
                      aria-label={copy.nav.restartRound}
                      title={copy.nav.restartRound}
                      className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded text-[#475569] hover:text-[#0f172a] hover:bg-[#e2e8f0] transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* INTERACTIVE CAD CANVAS (EMPTY PROJECT / CUSTOM PLAN / BUILT-IN)   */}
      {/* ================================================================= */}
      {isEmptyCustomProject ? (
        <main className="flex-1 min-h-0 cad-paper-bg overflow-y-auto flex items-center justify-center p-2.5 sm:p-6">
          <input
            ref={emptyPhotoInputRef}
            type="file"
            accept="image/*"
            onChange={handleEmptyProjectQuickFile}
            className="hidden"
          />
          <input
            ref={emptyPdfInputRef}
            type="file"
            accept="application/pdf"
            onChange={handleEmptyProjectQuickFile}
            className="hidden"
          />

          <div className="w-full max-w-lg rounded-lg border border-[#cbd5e1] bg-white p-3.5 sm:p-5 shadow-sm space-y-3.5">
            <div className="space-y-1 text-center">
              <div className="inline-flex items-center gap-1.5 rounded border border-[#99f6e4] bg-[#f0fdfa] px-2.5 py-1 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f766e]">
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="truncate max-w-[240px]">{activeProjectName}</span>
              </div>
              <h1 className="font-mono-tech text-lg sm:text-xl font-bold text-[#0f172a] pt-1 leading-snug">
                {copy.nav.emptyProjectTitle(activeProjectName)}
              </h1>
              <p className="text-sm sm:text-base text-[#334155] leading-snug">
                {copy.nav.emptyProjectSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => emptyPhotoInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-md border-2 border-dashed border-[#0d9488] bg-[#f0fdfa] p-3 text-center hover:bg-[#ccfbf1] active:scale-[0.99] transition"
              >
                <span className="w-10 h-10 rounded-md bg-white border border-[#99f6e4] flex items-center justify-center text-[#0f766e]">
                  <ImageIcon className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm sm:text-base font-bold text-[#0f172a]">
                    {copy.nav.fromPhotos}
                  </p>
                  <p className="text-xs sm:text-sm text-[#334155] mt-0.5 leading-snug">
                    {copy.nav.fromPhotosSub}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => emptyPdfInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-md border-2 border-dashed border-[#94a3b8] bg-[#f8fafc] p-3 text-center hover:border-[#0f172a] hover:bg-white active:scale-[0.99] transition"
              >
                <span className="w-10 h-10 rounded-md bg-white border border-[#cbd5e1] flex items-center justify-center text-[#334155]">
                  <FileText className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm sm:text-base font-bold text-[#0f172a]">
                    {copy.nav.fromPdf}
                  </p>
                  <p className="text-xs sm:text-sm text-[#334155] mt-0.5 leading-snug">
                    {copy.nav.fromPdfSub}
                  </p>
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-[#0d9488] px-4 text-base font-bold text-white hover:bg-[#0f766e] active:scale-[0.99] transition"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
              <span>{copy.nav.uploadPlan}</span>
            </button>
          </div>
        </main>
      ) : isCustomActive && activeCustomPlan ? (
        activeCustomPlan.callouts.length > 0 ? (
          <CustomPlanCanvas
            plan={activeCustomPlan}
            mode={customModeSafe}
            direction={direction}
            interfaceLang={interfaceLang}
            region={region}
            foundIds={foundIds}
            aimedId={aimedId}
            flashTargetId={flashTargetId}
            wrongTapId={wrongTapId}
            lastCorrectId={lastCorrectId}
            feedback={canvasFeedback}
            missedCounts={missedCountsMap}
            disabled={roundEnded}
            showZoomControls={showZoomControls}
            labelWord={copy.prompt.labelWord}
            wrongLabel={copy.prompt.wrongBadge}
            onPreviewCallout={handlePreviewItem}
            onConfirmCallout={handleConfirmItem}
            onInspectRevealed={(callout) => {
              if (progressRef.current.sfxEnabled) playTapSound();
              setFlashcardItemId(callout.id);
            }}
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
          showZoomControls={showZoomControls}
          pointWord={copy.prompt.pointWord}
          wrongLabel={copy.prompt.wrongBadge}
          onPreviewHotspot={handlePreviewItem}
          onConfirmHotspot={handleConfirmItem}
          onInspectRevealed={(hotspot) => {
            if (progressRef.current.sfxEnabled) playTapSound();
            setFlashcardItemId(hotspot.id);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* BOTTOM BAR: CALLOUT BANNER + CONFIRM + DEFINICIÓN + AUDIO         */}
      {/* ================================================================= */}
      {isEmptyCustomProject ? null : mode === 'estudio' ? (
        <section
          aria-label="Study preview bar"
          className="w-full border-t border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 sm:px-5 sm:py-2.5 shrink-0"
        >
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
            {aimedItem ? (
              <>
                <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                  {isBilingual || isPlanReading ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakEnglish(aimedItem.english)}
                        aria-label={`Listen EN: ${aimedItem.english}`}
                        className="min-h-[40px] px-2.5 inline-flex items-center justify-center gap-1 rounded-md bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span className="font-mono-tech text-xs font-bold">EN</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => speakSpanish(aimedItem.variants[region].spoken, region)}
                        aria-label={`Listen ES: ${formatCallout(aimedItem, region)}`}
                        className="min-h-[40px] px-2.5 inline-flex items-center justify-center gap-1 rounded-md bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span className="font-mono-tech text-xs font-bold">ES</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => speakTargetManual(aimedItem)}
                      aria-label={`${copy.prompt.listen} ${getTargetTerm(aimedItem, direction, region)}`}
                      className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-md bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                    >
                      <Volume2 className="w-5 h-5" aria-hidden="true" />
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <p className="font-mono-tech text-lg sm:text-xl font-bold text-[#0f172a] whitespace-normal break-words leading-snug">
                        {getTargetTerm(aimedItem, direction, region)}
                      </p>
                      {!isBilingual && !isPlanReading && (
                        <span className="hidden md:inline text-sm font-medium text-[#0d9488] whitespace-normal break-words leading-snug">
                          {getReferenceTerm(aimedItem, direction, region)}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[13px] sm:text-sm text-[#475569] whitespace-normal break-words leading-snug">
                      <span>
                        {isCustomActive ? copy.prompt.labelWord : copy.prompt.pointWord}{' '}
                        {aimedItem.code} ({studyIndex + 1}/{activeItems.length})
                      </span>
                      {direction !== 'es-en' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={handleCycleRegion}
                            aria-label={
                              interfaceLang === 'es'
                                ? `Variante regional: ${REGION_META[region].shortLabel}. Toca para cambiar.`
                                : `Regional variant: ${REGION_META[region].shortLabel}. Tap to cycle.`
                            }
                            title={
                              includeEspana
                                ? interfaceLang === 'es'
                                  ? 'Cambiar variante: Obra → Formal → España'
                                  : 'Cycle variant: Obra → Formal → España'
                                : interfaceLang === 'es'
                                  ? 'Cambiar variante: Obra ↔ Formal'
                                  : 'Cycle variant: Obra ↔ Formal'
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 font-mono-tech text-[13px] font-semibold text-[#0f172a] hover:border-[#0d9488] hover:bg-[#f0fdfa] hover:text-[#0f766e] active:scale-[0.96] active:bg-[#ccfbf1] transition whitespace-nowrap"
                          >
                            <span>{REGION_META[region].shortLabel}</span>
                            <RefreshCw className="w-3 h-3 text-[#0d9488] shrink-0" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepStudy(-1, false)}
                    aria-label={copy.prompt.prev}
                    className="hidden md:flex min-h-[42px] min-w-[42px] items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] transition"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepStudy(1, false)}
                    aria-label={copy.prompt.next}
                    className="hidden md:flex min-h-[42px] min-w-[42px] items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a] hover:text-[#0f172a] transition"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDefinitionItemId(aimedItem.id)}
                    className="min-h-[42px] px-3 py-2 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#0f172a] text-sm sm:text-base font-semibold hover:border-[#0d9488] hover:text-[#0f766e] active:scale-[0.98] transition whitespace-nowrap shrink-0"
                  >
                    <BookText className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
                    <span>{copy.prompt.definition}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFlashcardItemId(aimedItem.id)}
                    className="min-h-[42px] px-3 py-2 inline-flex items-center gap-1.5 rounded-md bg-[#0f172a] text-white text-sm sm:text-base font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    <span>{copy.prompt.viewCard}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-2.5">
                <p className="text-sm sm:text-base text-[#334155] leading-snug">
                  {copy.prompt.studyEmptyHint(isCustomActive)}
                </p>
                {activeItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => stepStudy(1, true)}
                    className="min-h-[42px] px-3.5 py-2 rounded-md bg-[#0f172a] text-white text-sm sm:text-base font-semibold hover:bg-[#1e293b] transition whitespace-nowrap shrink-0"
                  >
                    {copy.prompt.openCard01}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      ) : mode === 'rapido' && !rapidoRunning && !roundEnded && !isCustomActive ? (
        <section className="w-full border-t border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5 sm:px-5 shrink-0">
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <p className="font-mono-tech text-base sm:text-lg font-bold text-[#0f172a]">
                {copy.prompt.timedTitle}
              </p>
              <p className="mt-0.5 text-sm text-[#334155] leading-snug">{copy.prompt.timedSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={handleStartRapido}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-[#0d9488] px-4 py-2 text-base font-semibold text-white hover:bg-[#0f766e] active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{copy.prompt.startSprint}</span>
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-live="polite"
          className="w-full border-t border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 sm:px-5 sm:py-2.5 shrink-0"
        >
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3">
            <div className="min-w-0 flex-1">
              {isPlanReading ? (
                <>
                  {/* Plan Reading / Onboarding Header + Inline Interface Language Switch */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#334155]">
                    <span className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f766e]">
                      {copy.prompt.planReadingLabel}
                    </span>

                    <div
                      role="group"
                      aria-label="Interface language"
                      className="inline-flex items-center rounded border border-[#cbd5e1] bg-white p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleChangeInterfaceLang('es')}
                        className={`min-h-[26px] px-2 rounded text-xs font-mono-tech font-bold transition ${
                          interfaceLang === 'es'
                            ? 'bg-[#0d9488] text-white'
                            : 'text-[#475569] hover:text-[#0f172a]'
                        }`}
                      >
                        ES
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeInterfaceLang('en')}
                        className={`min-h-[26px] px-2 rounded text-xs font-mono-tech font-bold transition ${
                          interfaceLang === 'en'
                            ? 'bg-[#0f172a] text-white'
                            : 'text-[#475569] hover:text-[#0f172a]'
                        }`}
                      >
                        EN
                      </button>
                    </div>

                    {isPrioritizedReview && (
                      <span className="font-mono-tech text-xs text-[#d97706] font-bold">
                        · {copy.prompt.reviewBadge}
                      </span>
                    )}
                  </div>

                  {/* Plan Reading Prompt: Plain-Language Function + Decoded Spec (never names raw part) */}
                  {activeTarget && (
                    <div className="mt-1 space-y-0.5">
                      <p className="text-base sm:text-lg font-semibold text-[#0f172a] whitespace-normal break-words leading-snug">
                        {getDefinition(activeTarget, interfaceLang)}
                      </p>
                      {getSpecDecoded(activeTarget, interfaceLang) && (
                        <p className="text-sm text-[#0f766e] whitespace-normal break-words leading-snug">
                          <span className="font-mono-tech font-bold uppercase tracking-wider mr-1">
                            {interfaceLang === 'es' ? 'Nota:' : 'Spec:'}
                          </span>
                          <span>{getSpecDecoded(activeTarget, interfaceLang)}</span>
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : isBilingual ? (
                <>
                  {/* Bilingual Apprentice Meta + Quick Learn / By Function & Clue Lang Toggles */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#334155]">
                    <span className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f766e]">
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
                        className={`min-h-[26px] px-2 rounded text-xs font-mono-tech font-bold transition whitespace-nowrap ${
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
                        className={`min-h-[26px] px-2 rounded text-xs font-mono-tech font-bold transition whitespace-nowrap ${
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
                        className={`min-h-[26px] px-2 rounded text-xs font-mono-tech font-bold transition ${
                          definitionLang === 'en'
                            ? 'bg-[#0f172a] text-white'
                            : 'text-[#475569] hover:text-[#0f172a]'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeDefinitionLang('es')}
                        className={`min-h-[26px] px-2 rounded text-xs font-mono-tech font-bold transition ${
                          definitionLang === 'es'
                            ? 'bg-[#0d9488] text-white'
                            : 'text-[#475569] hover:text-[#0f172a]'
                        }`}
                      >
                        ES
                      </button>
                    </div>

                    {/* Quick Regional Variant Cycle Pill (Obra → Formal → España) */}
                    <button
                      type="button"
                      onClick={handleCycleRegion}
                      aria-label={
                        interfaceLang === 'es'
                          ? `Variante regional: ${REGION_META[region].shortLabel}. Toca para cambiar.`
                          : `Regional variant: ${REGION_META[region].shortLabel}. Tap to cycle.`
                      }
                      title={
                        includeEspana
                          ? interfaceLang === 'es'
                            ? 'Cambiar variante: Obra → Formal → España'
                            : 'Cycle variant: Obra → Formal → España'
                          : interfaceLang === 'es'
                            ? 'Cambiar variante: Obra ↔ Formal'
                            : 'Cycle variant: Obra ↔ Formal'
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 font-mono-tech text-[13px] font-semibold text-[#0f172a] hover:border-[#0d9488] hover:bg-[#f0fdfa] hover:text-[#0f766e] active:scale-[0.96] active:bg-[#ccfbf1] transition whitespace-nowrap"
                    >
                      <span>{REGION_META[region].shortLabel}</span>
                      <RefreshCw className="w-3 h-3 text-[#0d9488] shrink-0" aria-hidden="true" />
                    </button>

                    {isPrioritizedReview && (
                      <span className="font-mono-tech text-xs text-[#d97706] font-bold">
                        · {copy.prompt.reviewBadge}
                      </span>
                    )}
                  </div>

                  {/* Bilingual Prompt Content: Learn (Dual EN/ES + Function Clue) vs Test (Function Clue Only) */}
                  {activeTarget && (
                    isBilingualFunctionTest ? (
                      <p className="mt-1 text-base sm:text-lg font-semibold text-[#0f172a] whitespace-normal break-words leading-snug">
                        {getDefinition(activeTarget, definitionLang)}
                      </p>
                    ) : (
                      <div className="mt-0.5 space-y-0.5">
                        <p className="font-mono-tech text-lg sm:text-xl font-bold text-[#0f172a] tracking-tight whitespace-normal break-words leading-snug">
                          <span>{activeTarget.english}</span>
                          <span className="text-[#0d9488] mx-1.5">/</span>
                          <span>{formatCallout(activeTarget, region)}</span>
                        </p>
                        <p className="text-sm sm:text-base text-[#334155] whitespace-normal break-words leading-snug">
                          {getDefinition(activeTarget, definitionLang)}
                        </p>
                      </div>
                    )
                  )}
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px] sm:text-sm text-[#475569]">
                    <span>{isCustomActive ? copy.prompt.findCustom : copy.prompt.findOnPlan}</span>
                    <span aria-hidden="true">·</span>
                    {direction === 'es-en' ? (
                      <span className="font-semibold text-[#0f172a]">EN (US)</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCycleRegion}
                        aria-label={
                          interfaceLang === 'es'
                            ? `Variante regional: ${REGION_META[region].shortLabel}. Toca para cambiar.`
                            : `Regional variant: ${REGION_META[region].shortLabel}. Tap to cycle.`
                        }
                        title={
                          includeEspana
                            ? interfaceLang === 'es'
                              ? 'Cambiar variante: Obra → Formal → España'
                              : 'Cycle variant: Obra → Formal → España'
                            : interfaceLang === 'es'
                              ? 'Cambiar variante: Obra ↔ Formal'
                              : 'Cycle variant: Obra ↔ Formal'
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 font-mono-tech text-[13px] font-semibold text-[#0f172a] hover:border-[#0d9488] hover:bg-[#f0fdfa] hover:text-[#0f766e] active:scale-[0.96] active:bg-[#ccfbf1] transition whitespace-nowrap"
                      >
                        <span>{REGION_META[region].shortLabel}</span>
                        <RefreshCw className="w-3 h-3 text-[#0d9488] shrink-0" aria-hidden="true" />
                      </button>
                    )}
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
                    <p className="mt-0.5 font-mono-tech text-lg sm:text-2xl font-bold text-[#0f172a] tracking-tight whitespace-normal break-words leading-snug">
                      {getTargetTerm(activeTarget, direction, region)}
                    </p>
                  )}
                </>
              )}

              {/* Contextual Line: Teal aiming hint OR Green correct / Red wrong status */}
              {aimedItem ? (
                <p className="mt-0.5 text-sm font-semibold text-[#0d9488] whitespace-normal break-words leading-snug">
                  {copy.prompt.aimingLine(
                    isCustomActive ? copy.prompt.labelWord : copy.prompt.pointWord,
                    aimedItem.code
                  )}
                </p>
              ) : bannerStatus ? (
                <div className="mt-0.5 flex flex-wrap items-start gap-x-2 gap-y-0.5 min-w-0">
                  <p
                    className={`flex items-start gap-1.5 text-sm font-semibold whitespace-normal break-words leading-snug ${
                      bannerStatus.kind === 'correct' ? 'text-[#16a34a]' : 'text-[#dc2626]'
                    }`}
                  >
                    {bannerStatus.kind === 'correct' ? (
                      <Check className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <X className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="whitespace-normal break-words leading-snug">
                      {bannerStatus.text}
                    </span>
                  </p>
                  {lastAnsweredItem && (
                    <button
                      type="button"
                      onClick={() => setFlashcardItemId(lastAnsweredItem.id)}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[#0d9488] underline decoration-[#0d9488]/50 underline-offset-2 hover:text-[#0f766e] whitespace-nowrap shrink-0 py-0.5 px-1"
                    >
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isPlanReading ? copy.prompt.seeWhyItMatters : copy.prompt.viewCard}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-0.5 text-[13px] sm:text-sm text-[#475569] whitespace-normal break-words leading-snug">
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
                  className="min-h-[42px] px-3 sm:px-4 py-2 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0d9488] text-white text-sm sm:text-base font-bold hover:bg-[#0f766e] active:scale-[0.97] transition whitespace-nowrap shrink-0 shadow-sm"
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
                    isBilingualFunctionTest || isPlanReading
                      ? copy.prompt.definition
                      : `${copy.prompt.definition}: ${getTargetTerm(activeTarget, direction, region)}`
                  }
                  className="min-h-[42px] px-3 py-2 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[#0f172a] text-sm sm:text-base font-semibold hover:border-[#0d9488] hover:text-[#0f766e] active:scale-[0.97] transition whitespace-nowrap shrink-0"
                >
                  <BookText className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
                  <span>{copy.prompt.definition}</span>
                </button>
              )}

              {activeTarget && (
                isPlanReading ? (
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      if (interfaceLang === 'es') {
                        speakSpanish(activeTarget.definitionEs, region);
                      } else {
                        speakEnglish(activeTarget.definitionEn);
                      }
                    }}
                    aria-label={copy.prompt.listen}
                    className="min-h-[42px] min-w-[42px] px-2.5 sm:px-3 py-2 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                  >
                    <Volume2 className="w-5 h-5" aria-hidden="true" />
                    <span className="hidden lg:inline text-sm font-semibold whitespace-nowrap">
                      {copy.prompt.listen}
                    </span>
                  </button>
                ) : isBilingual ? (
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
                      className="min-h-[42px] px-2.5 sm:px-3 py-2 inline-flex items-center justify-center gap-1 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span className="font-mono-tech text-sm font-bold">EN</span>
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
                      className="min-h-[42px] px-2.5 sm:px-3 py-2 inline-flex items-center justify-center gap-1 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span className="font-mono-tech text-sm font-bold">ES</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => speakTargetManual(activeTarget)}
                    aria-label={`${copy.prompt.listen}: ${getTargetTerm(activeTarget, direction, region)}`}
                    className="min-h-[42px] min-w-[42px] px-2.5 sm:px-3 py-2 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] active:scale-[0.97] transition shrink-0"
                  >
                    <Volume2 className="w-5 h-5" aria-hidden="true" />
                    <span className="hidden lg:inline text-sm font-semibold whitespace-nowrap">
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
          interfaceLang={interfaceLang}
          region={region}
          definitionLang={definitionLang}
          proficiency={proficiency}
          autoReadEnabled={progress.voiceEnabled && progress.autoReadDefinitions}
          showTranslationTitle={mode === 'estudio'}
          hideTerms={(isBilingualFunctionTest || isPlanReading) && mode !== 'estudio'}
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
          interfaceLang={interfaceLang}
          region={region}
          includeEspana={includeEspana}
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
          interfaceLang={interfaceLang}
          region={region}
          proficiency={proficiency}
          accuracyPct={finalAccuracy}
          firstTryCount={finalFirstTryCount}
          totalItemsCount={finalTotalCount}
          bestAccuracy={activeSheetMastery?.bestAccuracy ?? finalAccuracy}
          completions={activeSheetMastery?.completions ?? 1}
          isNewBest={isNewBest}
          isMissedDrill={isMissedDrill}
          missedInRound={missedInRoundList}
          isLastSheet={isLastSheet}
          onInspectItem={(item) => setFlashcardItemId(item.id)}
          onSpeakItem={(item) => speakTargetManual(item)}
          onPracticeMissed={handlePracticeMissed}
          onRestart={() =>
            mode === 'rapido' && !isCustomActive
              ? handleStartRapido()
              : resetRoundWithItems(activeItems, mode, true, false)
          }
          onNextLevel={handleAdvanceToNextSheet}
        />
      )}

      {batchSummaryToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.5rem)] w-max rounded-md border border-[#0d9488] bg-white/95 backdrop-blur-xs shadow-lg px-3.5 py-2 flex items-center gap-2.5"
        >
          <span className="w-5 h-5 rounded-full bg-[#0d9488] text-white flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-mono-tech text-xs font-bold text-[#0f172a] truncate">
              {batchSummaryToast.title}
            </p>
            {batchSummaryToast.subtext && (
              <p className="font-mono-tech text-[10px] text-[#475569] truncate">
                {batchSummaryToast.subtext}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setBatchSummaryToast(null)}
            aria-label={interfaceLang === 'es' ? 'Cerrar aviso' : 'Dismiss notice'}
            className="w-6 h-6 rounded flex items-center justify-center text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a] transition shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {showUploadModal && (
        <UploadPlanModal
          hasApiKey={hasApiKey}
          initialFile={pendingSharedFile}
          projects={projects}
          defaultProjectId={!isPracticeProject ? activeProjectId : projects[0]?.id ?? null}
          interfaceLang={interfaceLang}
          onCreateProject={handleCreateProject}
          onOpenSettings={() => setShowSettingsModal(true)}
          onPlanCreated={handlePlanCreated}
          onBatchPlanSaved={handleBatchPlanSaved}
          onBatchComplete={handleBatchComplete}
          onClose={() => {
            setPendingSharedFile(null);
            setShowUploadModal(false);
          }}
        />
      )}

      {showManageProjectsModal && (
        <ManageProjectsModal
          projects={projects}
          customPlans={customPlans}
          sheetMastery={sheetMastery}
          activeProjectId={activeProjectId}
          interfaceLang={interfaceLang}
          onCreateProject={handleCreateProject}
          onRenameProject={handleRenameProject}
          onDeleteProject={handleDeleteProject}
          onUpdatePlanMeta={handleUpdatePlanMeta}
          onMovePlan={handleMovePlan}
          onDeletePlan={handleDeleteCustomPlan}
          onOpenRecrop={(plan) => setRecropPlanId(plan.id)}
          onSelectPlan={(plan) => handleSelectCustomPlan(plan)}
          onClose={() => setShowManageProjectsModal(false)}
        />
      )}

      {recropPlan && (
        <RecropPlanModal
          plan={recropPlan}
          hasApiKey={hasApiKey}
          interfaceLang={interfaceLang}
          onOpenSettings={() => setShowSettingsModal(true)}
          onPlanUpdated={handlePlanRecropped}
          onClose={() => setRecropPlanId(null)}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          direction={direction}
          interfaceLang={interfaceLang}
          bilingualQuizStyle={bilingualQuizStyle}
          region={region}
          includeEspana={includeEspana}
          definitionLang={definitionLang}
          autoReadDefinitions={progress.autoReadDefinitions}
          showZoomControls={showZoomControls}
          onChangeDirection={handleChangeDirection}
          onChangeInterfaceLang={handleChangeInterfaceLang}
          onChangeBilingualQuizStyle={handleChangeBilingualQuizStyle}
          onChangeRegion={handleSelectRegion}
          onChangeIncludeEspana={handleChangeIncludeEspana}
          onChangeDefinitionLang={handleChangeDefinitionLang}
          onChangeAutoReadDefinitions={handleChangeAutoReadDefinitions}
          onChangeShowZoomControls={handleChangeShowZoomControls}
          onBackupRestored={handleBackupRestored}
          onKeyChanged={(ready) => setHasApiKey(ready)}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showDirectionOnboarding && (
        <DirectionOnboardingModal
          initialInterfaceLang={interfaceLang}
          onSelect={handleSelectOnboardingDirection}
        />
      )}
    </div>
  );
}
