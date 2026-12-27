import type {
  BilingualQuizStyle,
  DefinitionLang,
  GameMode,
  InterfaceLang,
  LearningDirection,
  ProficiencyLevel,
  RegionCode,
} from '../data/blueprints';

const STORAGE_KEY = 'planovivo_progress_v1';
const DIRECTION_STORAGE_KEY = 'planovivo_direction';
const MASTERY_STORAGE_KEY = 'planovivo_mastery';
const ACTIVE_PROJECT_STORAGE_KEY = 'planovivo_active_project';
const INCLUDE_ESPANA_STORAGE_KEY = 'planovivo_include_espana';
const SHOW_ZOOM_CONTROLS_STORAGE_KEY = 'planovivo_show_zoom_controls';

function normalizeDirection(raw: string | null): LearningDirection | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (
    lower === 'en-es' ||
    lower === 'es-en' ||
    lower === 'bilingual' ||
    lower === 'plan-reading'
  ) {
    return lower;
  }
  return null;
}

export function hasStoredLearningDirection(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return normalizeDirection(window.localStorage.getItem(DIRECTION_STORAGE_KEY)) !== null;
  } catch {
    return true;
  }
}

export function loadLearningDirection(): LearningDirection {
  if (typeof window === 'undefined') return 'en-es';
  try {
    return normalizeDirection(window.localStorage.getItem(DIRECTION_STORAGE_KEY)) ?? 'en-es';
  } catch {
    return 'en-es';
  }
}

export function saveLearningDirection(direction: LearningDirection): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DIRECTION_STORAGE_KEY, direction);
  } catch {
    // Ignore quota errors in private browsing modes
  }
}

export function loadActiveProjectId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveActiveProjectId(projectId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, projectId);
  } catch {
    // Ignore quota errors in private browsing modes
  }
}

export function loadIncludeEspana(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(INCLUDE_ESPANA_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveIncludeEspana(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INCLUDE_ESPANA_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore quota errors in private browsing modes
  }
}

export function loadShowZoomControls(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SHOW_ZOOM_CONTROLS_STORAGE_KEY);
    return raw === null ? true : raw !== 'false';
  } catch {
    return true;
  }
}

export function saveShowZoomControls(show: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHOW_ZOOM_CONTROLS_STORAGE_KEY, show ? 'true' : 'false');
  } catch {
    // Ignore quota errors in private browsing modes
  }
}

export interface MissedTermRecord {
  misses: number;
  lastMissedAt: number;
}

export interface PersistedProgress {
  highScores: Record<string, number>;
  missedTerms: Record<string, MissedTermRecord>;
  interfaceLang: InterfaceLang;
  region: RegionCode;
  definitionLang: DefinitionLang;
  proficiency: ProficiencyLevel;
  bilingualQuizStyle: BilingualQuizStyle;
  voiceEnabled: boolean;
  sfxEnabled: boolean;
  autoReadDefinitions: boolean;
}

const DEFAULT_PROGRESS: PersistedProgress = {
  highScores: {},
  missedTerms: {},
  interfaceLang: 'en',
  region: 'obra',
  definitionLang: 'es',
  proficiency: 'intermediate',
  bilingualQuizStyle: 'learn',
  voiceEnabled: true,
  sfxEnabled: true,
  autoReadDefinitions: true,
};

export function loadProgress(): PersistedProgress {
  if (typeof window === 'undefined') return { ...DEFAULT_PROGRESS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
    const proficiency: ProficiencyLevel =
      parsed.proficiency === 'beginner' ||
      parsed.proficiency === 'intermediate' ||
      parsed.proficiency === 'advanced'
        ? parsed.proficiency
        : 'intermediate';
    const bilingualQuizStyle: BilingualQuizStyle =
      parsed.bilingualQuizStyle === 'function-test' ? 'function-test' : 'learn';
    const storedDirection = loadLearningDirection();
    const inferredInterfaceLang: InterfaceLang =
      storedDirection === 'es-en'
        ? proficiency === 'advanced'
          ? 'en'
          : 'es'
        : storedDirection === 'en-es' && proficiency === 'advanced'
          ? 'es'
          : 'en';
    const interfaceLang: InterfaceLang =
      parsed.interfaceLang === 'en' || parsed.interfaceLang === 'es'
        ? parsed.interfaceLang
        : inferredInterfaceLang;
    return {
      highScores: parsed.highScores && typeof parsed.highScores === 'object' ? parsed.highScores : {},
      missedTerms: parsed.missedTerms && typeof parsed.missedTerms === 'object' ? parsed.missedTerms : {},
      interfaceLang,
      region:
        parsed.region === 'obra' ||
        parsed.region === 'formal' ||
        (parsed.region === 'espana' && loadIncludeEspana())
          ? parsed.region
          : 'obra',
      definitionLang:
        parsed.definitionLang === 'en' || parsed.definitionLang === 'es'
          ? parsed.definitionLang
          : proficiency === 'beginner'
            ? 'en'
            : 'es',
      proficiency,
      bilingualQuizStyle,
      voiceEnabled: typeof parsed.voiceEnabled === 'boolean' ? parsed.voiceEnabled : true,
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : true,
      autoReadDefinitions:
        typeof parsed.autoReadDefinitions === 'boolean' ? parsed.autoReadDefinitions : true,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: PersistedProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota errors in private browsing modes
  }
}

export function scoreKey(levelId: string, mode: Exclude<GameMode, 'estudio'>): string {
  return `${levelId}:${mode}`;
}

export function recordMiss(progress: PersistedProgress, hotspotId: string): PersistedProgress {
  const prev = progress.missedTerms[hotspotId];
  const next: PersistedProgress = {
    ...progress,
    missedTerms: {
      ...progress.missedTerms,
      [hotspotId]: {
        misses: (prev?.misses ?? 0) + 1,
        lastMissedAt: Date.now(),
      },
    },
  };
  saveProgress(next);
  return next;
}

export function recordHit(progress: PersistedProgress, hotspotId: string): PersistedProgress {
  const prev = progress.missedTerms[hotspotId];
  if (!prev) return progress;
  const nextMisses = prev.misses - 1;
  const nextMissedTerms = { ...progress.missedTerms };
  if (nextMisses <= 0) {
    delete nextMissedTerms[hotspotId];
  } else {
    nextMissedTerms[hotspotId] = { ...prev, misses: nextMisses };
  }
  const next: PersistedProgress = {
    ...progress,
    missedTerms: nextMissedTerms,
  };
  saveProgress(next);
  return next;
}

export function updateHighScore(
  progress: PersistedProgress,
  levelId: string,
  mode: Exclude<GameMode, 'estudio'>,
  score: number
): { progress: PersistedProgress; isNewHigh: boolean } {
  const key = scoreKey(levelId, mode);
  const current = progress.highScores[key] ?? 0;
  if (score <= current) {
    return { progress, isNewHigh: false };
  }
  const next: PersistedProgress = {
    ...progress,
    highScores: {
      ...progress.highScores,
      [key]: score,
    },
  };
  saveProgress(next);
  return { progress: next, isNewHigh: true };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Prioritizes previously missed terms at the front of the round deck
 * so players reinforce tricky construction vocabulary first.
 */
export function buildPrioritizedQueue<T extends { id: string }>(
  hotspots: T[],
  missedTerms: Record<string, MissedTermRecord>
): T[] {
  const missed = hotspots
    .filter((h) => (missedTerms[h.id]?.misses ?? 0) > 0)
    .sort((a, b) => (missedTerms[b.id]?.misses ?? 0) - (missedTerms[a.id]?.misses ?? 0));
  const unseen = shuffleArray(hotspots.filter((h) => !(missedTerms[h.id]?.misses > 0)));
  return [...missed, ...unseen];
}

/**
 * Picks next term for Rápido timed sprint with higher weight on missed terms,
 * never repeating the immediately preceding term.
 */
export function pickWeightedNextHotspot<T extends { id: string }>(
  hotspots: T[],
  missedTerms: Record<string, MissedTermRecord>,
  excludeId?: string
): T {
  const candidates = hotspots.filter((h) => h.id !== excludeId);
  const pool = candidates.length > 0 ? candidates : hotspots;

  const weights = pool.map((h) => 1 + Math.min(missedTerms[h.id]?.misses ?? 0, 4) * 1.5);
  const total = weights.reduce((sum, w) => sum + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

// ============================================================================
// PER-SHEET MASTERY & 5-STAR RATING PERSISTENCE (localStorage: planovivo_mastery)
// ============================================================================

export interface SheetMasteryRecord {
  bestAccuracy: number;
  lastAccuracy: number;
  stars: number;
  completions: number;
  missedIds: string[];
}

export type SheetMasteryMap = Record<string, SheetMasteryRecord>;

export function calculateMasteryStars(accuracyPct: number): number {
  const clamped = Math.max(0, Math.min(100, Math.round(accuracyPct)));
  if (clamped >= 100) return 5;
  if (clamped >= 85) return 4;
  if (clamped >= 70) return 3;
  if (clamped >= 50) return 2;
  return 1;
}

export function loadSheetMastery(): SheetMasteryMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MASTERY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<SheetMasteryRecord>>;
    if (!parsed || typeof parsed !== 'object') return {};

    const clean: SheetMasteryMap = {};
    for (const [sheetId, rec] of Object.entries(parsed)) {
      if (!rec || typeof rec !== 'object') continue;
      const bestAccuracy =
        typeof rec.bestAccuracy === 'number' && Number.isFinite(rec.bestAccuracy)
          ? Math.max(0, Math.min(100, Math.round(rec.bestAccuracy)))
          : 0;
      const lastAccuracy =
        typeof rec.lastAccuracy === 'number' && Number.isFinite(rec.lastAccuracy)
          ? Math.max(0, Math.min(100, Math.round(rec.lastAccuracy)))
          : bestAccuracy;
      const completions =
        typeof rec.completions === 'number' && Number.isFinite(rec.completions)
          ? Math.max(0, Math.floor(rec.completions))
          : 0;
      const stars =
        typeof rec.stars === 'number' && Number.isFinite(rec.stars)
          ? Math.max(0, Math.min(5, Math.floor(rec.stars)))
          : completions > 0
            ? calculateMasteryStars(bestAccuracy)
            : 0;
      const missedIds = Array.isArray(rec.missedIds)
        ? rec.missedIds.filter((id): id is string => typeof id === 'string')
        : [];
      clean[sheetId] = {
        bestAccuracy,
        lastAccuracy,
        stars,
        completions,
        missedIds,
      };
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveSheetMastery(mastery: SheetMasteryMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(mastery));
  } catch {
    // Ignore quota errors in private browsing modes
  }
}

export function recordSheetMastery(
  current: SheetMasteryMap,
  sheetId: string,
  accuracyPct: number,
  missedIds: string[],
  isPartialDrill = false
): {
  mastery: SheetMasteryMap;
  isNewBest: boolean;
  record: SheetMasteryRecord;
} {
  const roundedAcc = Math.max(0, Math.min(100, Math.round(accuracyPct)));
  const prev = current[sheetId];

  if (isPartialDrill && prev && prev.completions > 0) {
    // Keep full-sheet bestAccuracy/stars intact during a missed-only drill,
    // while updating the remaining missedIds list cleanly.
    const nextRecord: SheetMasteryRecord = {
      ...prev,
      missedIds: [...missedIds],
    };
    const nextMap: SheetMasteryMap = {
      ...current,
      [sheetId]: nextRecord,
    };
    saveSheetMastery(nextMap);
    return {
      mastery: nextMap,
      isNewBest: false,
      record: nextRecord,
    };
  }

  const prevBest = prev?.completions ? prev.bestAccuracy : -1;
  const isNewBest = roundedAcc > prevBest;
  const nextBest = Math.max(prev?.bestAccuracy ?? 0, roundedAcc);
  const nextRecord: SheetMasteryRecord = {
    bestAccuracy: nextBest,
    lastAccuracy: roundedAcc,
    stars: calculateMasteryStars(nextBest),
    completions: (prev?.completions ?? 0) + 1,
    missedIds: [...missedIds],
  };

  const nextMap: SheetMasteryMap = {
    ...current,
    [sheetId]: nextRecord,
  };
  saveSheetMastery(nextMap);

  return {
    mastery: nextMap,
    isNewBest,
    record: nextRecord,
  };
}

export function deleteSheetMastery(
  current: SheetMasteryMap,
  sheetId: string
): SheetMasteryMap {
  if (!(sheetId in current)) return current;
  const next = { ...current };
  delete next[sheetId];
  saveSheetMastery(next);
  return next;
}

/**
 * Merges incoming backup mastery records into local mastery scores,
 * always keeping whichever bestAccuracy / star rating is higher per sheet.
 */
export function mergeSheetMastery(
  current: SheetMasteryMap,
  incoming: SheetMasteryMap
): { mastery: SheetMasteryMap; updatedSheets: number } {
  const next: SheetMasteryMap = { ...current };
  let updatedSheets = 0;

  for (const [sheetId, inc] of Object.entries(incoming)) {
    if (!sheetId || !inc) continue;
    const prev = next[sheetId];
    if (!prev) {
      next[sheetId] = {
        bestAccuracy: inc.bestAccuracy,
        lastAccuracy: inc.lastAccuracy,
        stars: inc.completions > 0 ? calculateMasteryStars(inc.bestAccuracy) : inc.stars,
        completions: inc.completions,
        missedIds: [...inc.missedIds],
      };
      updatedSheets += 1;
      continue;
    }

    const bestAccuracy = Math.max(prev.bestAccuracy, inc.bestAccuracy);
    const completions = Math.max(prev.completions, inc.completions);
    const stars = completions > 0 ? calculateMasteryStars(bestAccuracy) : Math.max(prev.stars, inc.stars);
    const importedWon = inc.bestAccuracy > prev.bestAccuracy;

    if (
      bestAccuracy !== prev.bestAccuracy ||
      completions !== prev.completions ||
      stars !== prev.stars
    ) {
      next[sheetId] = {
        bestAccuracy,
        lastAccuracy: importedWon ? inc.lastAccuracy : prev.lastAccuracy,
        stars,
        completions,
        missedIds: importedWon ? [...inc.missedIds] : [...prev.missedIds],
      };
      updatedSheets += 1;
    }
  }

  saveSheetMastery(next);
  return { mastery: next, updatedSheets };
}
