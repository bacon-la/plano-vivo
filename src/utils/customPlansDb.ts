import type { RegionCode, TermVariant, TradeTag } from '../data/blueprints';

export const PRACTICE_PROJECT_ID = '__practice__';
export const DEFAULT_CUSTOM_PROJECT_ID = 'proj-my-plans';

export interface UserProject {
  id: string;
  name: string;
  createdAt: number;
}

export interface CustomPlanCallout {
  id: string;
  code: string;
  /** Normalized bounding box [ymin, xmin, ymax, xmax] on a 0-1000 scale */
  box: [number, number, number, number];
  variants: Record<RegionCode, TermVariant>;
  english: string;
  definitionEs: string;
  definitionEn: string;
  specDecodedEs?: string;
  specDecodedEn?: string;
  whyItMattersEs?: string;
  whyItMattersEn?: string;
  fieldNote: string;
}

export interface CustomPlanDeck {
  id: string;
  projectId: string;
  title: string;
  sheetCode: string;
  trade: TradeTag;
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  callouts: CustomPlanCallout[];
  createdAt: number;
}

const DB_NAME = 'planovivo_custom_plans_db';
const DB_VERSION = 2;
const PLANS_STORE = 'plans';
const PROJECTS_STORE = 'projects';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    // Database Stability Rule: NEVER delete or recreate existing object stores.
    // Only create stores/indexes when they do not already exist so future schema
    // updates preserve every user-uploaded plan and project.
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PLANS_STORE)) {
        const store = db.createObjectStore(PLANS_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('projectId', 'projectId', { unique: false });
      } else {
        const tx = request.transaction;
        const store = tx?.objectStore(PLANS_STORE);
        if (store && !store.indexNames.contains('createdAt')) {
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (store && !store.indexNames.contains('projectId')) {
          store.createIndex('projectId', 'projectId', { unique: false });
        }
      }

      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        const projStore = db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
        projStore.createIndex('createdAt', 'createdAt', { unique: false });
      } else {
        const tx = request.transaction;
        const projStore = tx?.objectStore(PROJECTS_STORE);
        if (projStore && !projStore.indexNames.contains('createdAt')) {
          projStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir el almacenamiento local de planos.'));
  });
}

/**
 * Silently asks the browser for persistent storage so mobile OSes avoid
 * auto-evicting IndexedDB plan scans under storage pressure.
 */
export function requestPersistentStorage(): void {
  if (typeof navigator === 'undefined') return;
  try {
    const persistFn = navigator.storage?.persist;
    if (typeof persistFn === 'function') {
      void Promise.resolve(persistFn.call(navigator.storage)).catch(() => undefined);
    }
  } catch {
    // Ignore unsupported browsers or restricted iframe origins
  }
}

function isOrphanedProjectId(
  projectId: string | undefined,
  projectMap: Map<string, UserProject>
): boolean {
  if (typeof projectId !== 'string') return true;
  const trimmed = projectId.trim();
  if (!trimmed || trimmed === PRACTICE_PROJECT_ID) return true;
  return !projectMap.has(trimmed);
}

export async function getAllProjects(): Promise<UserProject[]> {
  try {
    const db = await openDb();
    return await new Promise<UserProject[]>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, 'readonly');
      const req = tx.objectStore(PROJECTS_STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result as UserProject[]) ?? [];
        rows.sort((a, b) => b.createdAt - a.createdAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error ?? new Error('Error al leer proyectos.'));
    });
  } catch {
    return [];
  }
}

export async function saveProject(project: UserProject): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).put(project);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Error al guardar el proyecto.'));
  });
}

export async function createProject(name: string): Promise<UserProject> {
  const cleaned = name.trim().slice(0, 60) || 'New Project';
  const project: UserProject = {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleaned,
    createdAt: Date.now(),
  };
  await saveProject(project);
  return project;
}

export async function renameProject(
  projectId: string,
  newName: string
): Promise<UserProject | null> {
  const cleaned = newName.trim().slice(0, 60);
  if (!cleaned || projectId === PRACTICE_PROJECT_ID) return null;
  const db = await openDb();
  return new Promise<UserProject | null>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    const store = tx.objectStore(PROJECTS_STORE);
    const getReq = store.get(projectId);

    getReq.onsuccess = () => {
      const existing = getReq.result as UserProject | undefined;
      if (!existing) {
        resolve(null);
        return;
      }
      const updated: UserProject = {
        ...existing,
        name: cleaned,
      };
      store.put(updated);
      tx.oncomplete = () => resolve(updated);
    };

    getReq.onerror = () => reject(getReq.error ?? new Error('Error al renombrar el proyecto.'));
    tx.onerror = () => reject(tx.error ?? new Error('Error al guardar el nombre del proyecto.'));
  });
}

export async function ensureDefaultCustomProject(defaultName = 'My Plans'): Promise<UserProject> {
  const existing = await getAllProjects();
  const found = existing.find((p) => p.id === DEFAULT_CUSTOM_PROJECT_ID);
  if (found) return found;
  const project: UserProject = {
    id: DEFAULT_CUSTOM_PROJECT_ID,
    name: defaultName,
    createdAt: Date.now(),
  };
  await saveProject(project);
  return project;
}

/**
 * Loads all user projects and custom plans from IndexedDB.
 * Automatically recovers any orphaned plans (missing projectId or pointing to
 * a non-existent project) by assigning them to the default "My Plans" project
 * and persisting the fix so previously scanned sheets always reappear.
 */
export async function loadProjectsAndPlans(
  defaultProjectName = 'My Plans'
): Promise<{ projects: UserProject[]; plans: CustomPlanDeck[] }> {
  try {
    const db = await openDb();
    const [rawProjects, rawPlans] = await Promise.all([
      db.objectStoreNames.contains(PROJECTS_STORE)
        ? new Promise<UserProject[]>((resolve, reject) => {
            const tx = db.transaction(PROJECTS_STORE, 'readonly');
            const req = tx.objectStore(PROJECTS_STORE).getAll();
            req.onsuccess = () => resolve((req.result as UserProject[]) ?? []);
            req.onerror = () => reject(req.error ?? new Error('Error al leer proyectos.'));
          })
        : Promise.resolve<UserProject[]>([]),
      db.objectStoreNames.contains(PLANS_STORE)
        ? new Promise<Array<Omit<CustomPlanDeck, 'projectId'> & { projectId?: string }>>(
            (resolve, reject) => {
              const tx = db.transaction(PLANS_STORE, 'readonly');
              const req = tx.objectStore(PLANS_STORE).getAll();
              req.onsuccess = () =>
                resolve(
                  (req.result as Array<Omit<CustomPlanDeck, 'projectId'> & { projectId?: string }>) ??
                    []
                );
              req.onerror = () =>
                reject(req.error ?? new Error('Error al leer planos guardados.'));
            }
          )
        : Promise.resolve<Array<Omit<CustomPlanDeck, 'projectId'> & { projectId?: string }>>([]),
    ]);

    const projectMap = new Map<string, UserProject>(
      rawProjects
        .filter((p) => p && typeof p.id === 'string' && p.id.trim() && p.id !== PRACTICE_PROJECT_ID)
        .map((p) => [p.id, p])
    );

    const orphanedPlans = rawPlans.filter((p) => isOrphanedProjectId(p.projectId, projectMap));

    if (orphanedPlans.length > 0) {
      let fallbackProject = projectMap.get(DEFAULT_CUSTOM_PROJECT_ID);
      if (!fallbackProject) {
        const oldestTs = Math.min(...orphanedPlans.map((p) => p.createdAt || Date.now()));
        fallbackProject = {
          id: DEFAULT_CUSTOM_PROJECT_ID,
          name: defaultProjectName,
          createdAt: oldestTs,
        };
        projectMap.set(fallbackProject.id, fallbackProject);
      }

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([PROJECTS_STORE, PLANS_STORE], 'readwrite');
        tx.objectStore(PROJECTS_STORE).put(fallbackProject);
        const planStore = tx.objectStore(PLANS_STORE);
        for (const orphan of orphanedPlans) {
          const recovered: CustomPlanDeck = {
            ...orphan,
            projectId: fallbackProject.id,
          };
          planStore.put(recovered);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Error al recuperar planos guardados.'));
      });
    }

    const projects = Array.from(projectMap.values()).sort((a, b) => b.createdAt - a.createdAt);
    const plans: CustomPlanDeck[] = rawPlans
      .map((p) => ({
        ...p,
        projectId: isOrphanedProjectId(p.projectId, projectMap)
          ? DEFAULT_CUSTOM_PROJECT_ID
          : (p.projectId as string),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    return { projects, plans };
  } catch {
    return { projects: [], plans: [] };
  }
}

/**
 * Merges imported backup projects and plans into IndexedDB without duplicating
 * existing records (deduped by ID). Any imported plan referencing a missing
 * project is safely placed into the default "My Plans" project.
 */
export async function mergeProjectsAndPlans(
  incomingProjects: UserProject[],
  incomingPlans: CustomPlanDeck[],
  defaultProjectName = 'My Plans'
): Promise<{
  projectsAdded: number;
  plansAdded: number;
  projects: UserProject[];
  plans: CustomPlanDeck[];
}> {
  const existing = await loadProjectsAndPlans(defaultProjectName);
  const existingProjectIds = new Set(existing.projects.map((p) => p.id));
  const existingPlanIds = new Set(existing.plans.map((p) => p.id));

  const combinedProjectMap = new Map<string, UserProject>(
    existing.projects.map((p) => [p.id, p])
  );
  const projectsToInsert: UserProject[] = [];

  for (const proj of incomingProjects) {
    if (!proj.id || proj.id === PRACTICE_PROJECT_ID) continue;
    if (!combinedProjectMap.has(proj.id)) {
      combinedProjectMap.set(proj.id, proj);
      projectsToInsert.push(proj);
    }
  }

  const plansToInsert: CustomPlanDeck[] = [];
  let needsFallbackProject = false;

  for (const plan of incomingPlans) {
    if (!plan.id || existingPlanIds.has(plan.id)) continue;
    existingPlanIds.add(plan.id);
    const validProjId =
      plan.projectId &&
      plan.projectId !== PRACTICE_PROJECT_ID &&
      combinedProjectMap.has(plan.projectId)
        ? plan.projectId
        : DEFAULT_CUSTOM_PROJECT_ID;
    if (validProjId === DEFAULT_CUSTOM_PROJECT_ID && !combinedProjectMap.has(DEFAULT_CUSTOM_PROJECT_ID)) {
      needsFallbackProject = true;
    }
    plansToInsert.push({
      ...plan,
      projectId: validProjId,
    });
  }

  if (needsFallbackProject) {
    const fallbackProject: UserProject = {
      id: DEFAULT_CUSTOM_PROJECT_ID,
      name: defaultProjectName,
      createdAt: Date.now(),
    };
    combinedProjectMap.set(fallbackProject.id, fallbackProject);
    if (!existingProjectIds.has(fallbackProject.id)) {
      projectsToInsert.push(fallbackProject);
    }
  }

  if (projectsToInsert.length > 0 || plansToInsert.length > 0) {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([PROJECTS_STORE, PLANS_STORE], 'readwrite');
      const projStore = tx.objectStore(PROJECTS_STORE);
      const planStore = tx.objectStore(PLANS_STORE);
      for (const proj of projectsToInsert) {
        projStore.put(proj);
      }
      for (const plan of plansToInsert) {
        planStore.put(plan);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Error al restaurar el respaldo.'));
    });
  }

  const refreshed = await loadProjectsAndPlans(defaultProjectName);
  return {
    projectsAdded: projectsToInsert.length,
    plansAdded: plansToInsert.length,
    projects: refreshed.projects,
    plans: refreshed.plans,
  };
}

export async function getAllCustomPlans(): Promise<CustomPlanDeck[]> {
  const { plans } = await loadProjectsAndPlans();
  return plans;
}

export async function saveCustomPlan(plan: CustomPlanDeck): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PLANS_STORE, 'readwrite');
    tx.objectStore(PLANS_STORE).put(plan);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Error al guardar el plano localmente.'));
  });
}

export async function deleteCustomPlan(planId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PLANS_STORE, 'readwrite');
    tx.objectStore(PLANS_STORE).delete(planId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Error al eliminar el plano.'));
  });
}

/**
 * Deletes a user project and all sheets inside it.
 * Returns the IDs of the deleted sheets so caller can clean up mastery state.
 */
export async function deleteProjectAndPlans(projectId: string): Promise<string[]> {
  const db = await openDb();
  return new Promise<string[]>((resolve, reject) => {
    const tx = db.transaction([PROJECTS_STORE, PLANS_STORE], 'readwrite');
    const projStore = tx.objectStore(PROJECTS_STORE);
    const planStore = tx.objectStore(PLANS_STORE);
    const deletedIds: string[] = [];

    projStore.delete(projectId);
    const getAllReq = planStore.getAll();
    getAllReq.onsuccess = () => {
      const plans = (getAllReq.result as CustomPlanDeck[]) ?? [];
      for (const p of plans) {
        if (p.projectId === projectId) {
          planStore.delete(p.id);
          deletedIds.push(p.id);
        }
      }
    };

    tx.oncomplete = () => resolve(deletedIds);
    tx.onerror = () => reject(tx.error ?? new Error('Error al eliminar el proyecto.'));
  });
}

export async function deleteCalloutFromPlan(
  planId: string,
  calloutId: string
): Promise<CustomPlanDeck | null> {
  const db = await openDb();
  return new Promise<CustomPlanDeck | null>((resolve, reject) => {
    const tx = db.transaction(PLANS_STORE, 'readwrite');
    const store = tx.objectStore(PLANS_STORE);
    const getReq = store.get(planId);

    getReq.onsuccess = () => {
      const existing = getReq.result as CustomPlanDeck | undefined;
      if (!existing) {
        resolve(null);
        return;
      }
      const nextCallouts = existing.callouts
        .filter((c) => c.id !== calloutId)
        .map((c, idx) => ({
          ...c,
          code: String(idx + 1).padStart(2, '0'),
        }));

      const updated: CustomPlanDeck = {
        ...existing,
        callouts: nextCallouts,
      };
      store.put(updated);
      tx.oncomplete = () => resolve(updated);
    };

    getReq.onerror = () => reject(getReq.error ?? new Error('No se pudo actualizar el plano.'));
    tx.onerror = () => reject(tx.error ?? new Error('Error al guardar los cambios del plano.'));
  });
}
