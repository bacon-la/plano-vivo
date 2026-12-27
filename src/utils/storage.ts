import type {
  BilingualQuizStyle,
  DefinitionLang,
  GameMode,
  LearningDirection,
  ProficiencyLevel,
  RegionCode,
} from '../data/blueprints';

const STORAGE_KEY = 'planovivo_progress_v1';
const DIRECTION_STORAGE_KEY = 'planovivo_direction';

function normalizeDirection(raw: string | null): LearningDirection | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === 'en-es' || lower === 'es-en' || lower === 'bilingual') {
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

export interface MissedTermRecord {
  misses: number;
  lastMissedAt: number;
}

export interface PersistedProgress {
  highScores: Record<string, number>;
  missedTerms: Record<string, MissedTermRecord>;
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
    return {
      highScores: parsed.highScores && typeof parsed.highScores === 'object' ? parsed.highScores : {},
      missedTerms: parsed.missedTerms && typeof parsed.missedTerms === 'object' ? parsed.missedTerms : {},
      region:
        parsed.region === 'obra' || parsed.region === 'formal' || parsed.region === 'espana'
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
