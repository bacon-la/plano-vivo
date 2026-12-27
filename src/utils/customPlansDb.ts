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

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PLANS_STORE)) {
        const store = db.createObjectStore(PLANS_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('projectId', 'projectId', { unique: false });
      } else {
        const tx = request.transaction;
        const store = tx?.objectStore(PLANS_STORE);
        if (store && !store.indexNames.contains('projectId')) {
          store.createIndex('projectId', 'projectId', { unique: false });
        }
      }

      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        const projStore = db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
        projStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir el almacenamiento local de planos.'));
  });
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
 * Automatically migrates any legacy scanned sheets that predate Projects
 * into a default "My Plans" project so zero existing scans are ever lost.
 */
export async function loadProjectsAndPlans(
  defaultProjectName = 'My Plans'
): Promise<{ projects: UserProject[]; plans: CustomPlanDeck[] }> {
  try {
    const db = await openDb();
    const [rawProjects, rawPlans] = await Promise.all([
      new Promise<UserProject[]>((resolve, reject) => {
        const tx = db.transaction(PROJECTS_STORE, 'readonly');
        const req = tx.objectStore(PROJECTS_STORE).getAll();
        req.onsuccess = () => resolve((req.result as UserProject[]) ?? []);
        req.onerror = () => reject(req.error ?? new Error('Error al leer proyectos.'));
      }),
      new Promise<Array<Omit<CustomPlanDeck, 'projectId'> & { projectId?: string }>>(
        (resolve, reject) => {
          const tx = db.transaction(PLANS_STORE, 'readonly');
          const req = tx.objectStore(PLANS_STORE).getAll();
          req.onsuccess = () =>
            resolve(
              (req.result as Array<Omit<CustomPlanDeck, 'projectId'> & { projectId?: string }>) ??
                []
            );
          req.onerror = () => reject(req.error ?? new Error('Error al leer planos guardados.'));
        }
      ),
    ]);

    const projectMap = new Map<string, UserProject>(rawProjects.map((p) => [p.id, p]));
    const plansNeedingMigration = rawPlans.filter(
      (p) => !p.projectId || !projectMap.has(p.projectId)
    );

    if (plansNeedingMigration.length > 0) {
      let fallbackProject = projectMap.get(DEFAULT_CUSTOM_PROJECT_ID);
      if (!fallbackProject) {
        const oldestTs = Math.min(
          ...plansNeedingMigration.map((p) => p.createdAt || Date.now())
        );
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
        for (const legacy of plansNeedingMigration) {
          const migrated: CustomPlanDeck = {
            ...legacy,
            projectId: fallbackProject.id,
          };
          planStore.put(migrated);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Error al migrar planos.'));
      });
    }

    const projects = Array.from(projectMap.values()).sort((a, b) => b.createdAt - a.createdAt);
    const plans: CustomPlanDeck[] = rawPlans
      .map((p) => ({
        ...p,
        projectId:
          p.projectId && projectMap.has(p.projectId) ? p.projectId : DEFAULT_CUSTOM_PROJECT_ID,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    return { projects, plans };
  } catch {
    return { projects: [], plans: [] };
  }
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
