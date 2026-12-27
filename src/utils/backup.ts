import { TRADE_TAGS, type RegionCode, type TermVariant, type TradeTag } from '../data/blueprints';
import {
  DEFAULT_CUSTOM_PROJECT_ID,
  loadProjectsAndPlans,
  mergeProjectsAndPlans,
  PRACTICE_PROJECT_ID,
  type CustomPlanCallout,
  type CustomPlanDeck,
  type UserProject,
} from './customPlansDb';
import {
  calculateMasteryStars,
  loadSheetMastery,
  mergeSheetMastery,
  type SheetMasteryMap,
} from './storage';

export interface PlanoVivoBackupPayload {
  app: 'PlanoVivo';
  schemaVersion: 1;
  exportedAt: string;
  projects: UserProject[];
  plans: CustomPlanDeck[];
  mastery: SheetMasteryMap;
}

export interface ExportBackupResult {
  fileName: string;
  projectsCount: number;
  plansCount: number;
  masteryCount: number;
}

export interface ImportBackupResult {
  projectsAdded: number;
  plansAdded: number;
  totalBackupProjects: number;
  totalBackupPlans: number;
  masteryUpdated: number;
  projects: UserProject[];
  plans: CustomPlanDeck[];
  mastery: SheetMasteryMap;
}

const VALID_TRADES = new Set<TradeTag>(TRADE_TAGS);

function formatLocalDateStamp(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function sanitizeVariant(raw: unknown, fallbackTerm: string): TermVariant {
  if (!isRecord(raw)) {
    return { article: '', term: fallbackTerm, spoken: fallbackTerm };
  }
  const term =
    typeof raw.term === 'string' && raw.term.trim() ? raw.term.trim() : fallbackTerm;
  const spoken =
    typeof raw.spoken === 'string' && raw.spoken.trim() ? raw.spoken.trim() : term;
  const article = typeof raw.article === 'string' ? raw.article.trim() : '';
  const altSlang =
    typeof raw.altSlang === 'string' && raw.altSlang.trim() ? raw.altSlang.trim() : undefined;
  return altSlang ? { article, term, spoken, altSlang } : { article, term, spoken };
}

function sanitizeCallout(raw: unknown, index: number): CustomPlanCallout | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.box) || raw.box.length !== 4) return null;
  const coords = raw.box.map((n) => Number(n));
  if (coords.some((n) => !Number.isFinite(n))) return null;

  const english =
    typeof raw.english === 'string' && raw.english.trim()
      ? raw.english.trim()
      : `Callout ${index + 1}`;
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `callout-${index + 1}`;
  const code =
    typeof raw.code === 'string' && raw.code.trim()
      ? raw.code.trim()
      : String(index + 1).padStart(2, '0');

  const rawVariants = isRecord(raw.variants) ? raw.variants : {};
  const variants: Record<RegionCode, TermVariant> = {
    obra: sanitizeVariant(rawVariants.obra, english),
    formal: sanitizeVariant(rawVariants.formal, english),
    espana: sanitizeVariant(rawVariants.espana, english),
  };

  const definitionEs = typeof raw.definitionEs === 'string' ? raw.definitionEs : '';
  const definitionEn = typeof raw.definitionEn === 'string' ? raw.definitionEn : '';
  const fieldNote = typeof raw.fieldNote === 'string' ? raw.fieldNote : '';

  const callout: CustomPlanCallout = {
    id,
    code,
    box: [coords[0], coords[1], coords[2], coords[3]],
    variants,
    english,
    definitionEs,
    definitionEn,
    fieldNote,
  };

  if (typeof raw.specDecodedEs === 'string' && raw.specDecodedEs.trim()) {
    callout.specDecodedEs = raw.specDecodedEs.trim();
  }
  if (typeof raw.specDecodedEn === 'string' && raw.specDecodedEn.trim()) {
    callout.specDecodedEn = raw.specDecodedEn.trim();
  }
  if (typeof raw.whyItMattersEs === 'string' && raw.whyItMattersEs.trim()) {
    callout.whyItMattersEs = raw.whyItMattersEs.trim();
  }
  if (typeof raw.whyItMattersEn === 'string' && raw.whyItMattersEn.trim()) {
    callout.whyItMattersEn = raw.whyItMattersEn.trim();
  }

  return callout;
}

function sanitizeProject(raw: unknown): UserProject | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim() || raw.id === PRACTICE_PROJECT_ID) {
    return null;
  }
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : Date.now();
  return {
    id: raw.id.trim(),
    name: raw.name.trim().slice(0, 60),
    createdAt,
  };
}

function sanitizePlan(raw: unknown): CustomPlanDeck | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.imageDataUrl !== 'string' || !raw.imageDataUrl.startsWith('data:image/')) {
    return null;
  }
  if (!Array.isArray(raw.callouts)) return null;

  const callouts = raw.callouts
    .map((c, idx) => sanitizeCallout(c, idx))
    .filter((c): c is CustomPlanCallout => c !== null);

  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim()
      : 'Imported Plan';
  const sheetCode =
    typeof raw.sheetCode === 'string' && raw.sheetCode.trim()
      ? raw.sheetCode.trim()
      : 'C-1';
  const trade: TradeTag =
    typeof raw.trade === 'string' && VALID_TRADES.has(raw.trade as TradeTag)
      ? (raw.trade as TradeTag)
      : 'Framing';
  const imageWidth =
    typeof raw.imageWidth === 'number' && Number.isFinite(raw.imageWidth) && raw.imageWidth > 0
      ? raw.imageWidth
      : 1000;
  const imageHeight =
    typeof raw.imageHeight === 'number' && Number.isFinite(raw.imageHeight) && raw.imageHeight > 0
      ? raw.imageHeight
      : 1000;
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : Date.now();
  const projectId =
    typeof raw.projectId === 'string' &&
    raw.projectId.trim() &&
    raw.projectId !== PRACTICE_PROJECT_ID
      ? raw.projectId.trim()
      : DEFAULT_CUSTOM_PROJECT_ID;

  return {
    id: raw.id.trim(),
    projectId,
    title,
    sheetCode,
    trade,
    imageDataUrl: raw.imageDataUrl,
    imageWidth,
    imageHeight,
    callouts,
    createdAt,
  };
}

function sanitizeMasteryMap(raw: unknown): SheetMasteryMap {
  if (!isRecord(raw)) return {};
  const clean: SheetMasteryMap = {};
  for (const [sheetId, rec] of Object.entries(raw)) {
    if (!sheetId || !isRecord(rec)) continue;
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
}

/**
 * Exports all custom projects, scanned plans (including cropped image data URLs
 * and hotspot arrays), and per-sheet mastery scores to a single JSON download.
 * Intentionally excludes the user's Gemini API key for security.
 */
export async function exportBackupToFile(
  defaultProjectName = 'My Plans'
): Promise<ExportBackupResult> {
  const { projects, plans } = await loadProjectsAndPlans(defaultProjectName);
  const mastery = loadSheetMastery();

  const payload: PlanoVivoBackupPayload = {
    app: 'PlanoVivo',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    projects,
    plans,
    mastery,
  };

  const fileName = `planovivo-backup-${formatLocalDateStamp()}.json`;
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    fileName,
    projectsCount: projects.length,
    plansCount: plans.length,
    masteryCount: Object.keys(mastery).length,
  };
}

/**
 * Validates a PlanoVivo JSON backup file and merges its projects, plans, and
 * mastery scores into IndexedDB and localStorage without creating duplicates.
 */
export async function importBackupFromFile(
  file: File,
  defaultProjectName = 'My Plans'
): Promise<ImportBackupResult> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('INVALID_JSON');
  }

  if (!isRecord(parsed)) {
    throw new Error('INVALID_STRUCTURE');
  }

  const hasProjectsArr = Array.isArray(parsed.projects);
  const hasPlansArr = Array.isArray(parsed.plans);
  const hasMasteryObj = isRecord(parsed.mastery);

  if (!hasProjectsArr && !hasPlansArr && !hasMasteryObj) {
    throw new Error('INVALID_STRUCTURE');
  }

  // If app field is present, verify it belongs to PlanoVivo
  if (typeof parsed.app === 'string' && parsed.app !== 'PlanoVivo') {
    throw new Error('INVALID_STRUCTURE');
  }

  const incomingProjects = hasProjectsArr
    ? (parsed.projects as unknown[])
        .map(sanitizeProject)
        .filter((p): p is UserProject => p !== null)
    : [];

  const incomingPlans = hasPlansArr
    ? (parsed.plans as unknown[])
        .map(sanitizePlan)
        .filter((p): p is CustomPlanDeck => p !== null)
    : [];

  const incomingMastery = hasMasteryObj ? sanitizeMasteryMap(parsed.mastery) : {};

  const mergedDb = await mergeProjectsAndPlans(
    incomingProjects,
    incomingPlans,
    defaultProjectName
  );
  const mergedMastery = mergeSheetMastery(loadSheetMastery(), incomingMastery);

  return {
    projectsAdded: mergedDb.projectsAdded,
    plansAdded: mergedDb.plansAdded,
    totalBackupProjects: incomingProjects.length,
    totalBackupPlans: incomingPlans.length,
    masteryUpdated: mergedMastery.updatedSheets,
    projects: mergedDb.projects,
    plans: mergedDb.plans,
    mastery: mergedMastery.mastery,
  };
}
