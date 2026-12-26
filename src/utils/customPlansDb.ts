import type { RegionCode, TermVariant, TradeTag } from '../data/blueprints';

export interface CustomPlanCallout {
  id: string;
  code: string;
  /** Normalized bounding box [ymin, xmin, ymax, xmax] on a 0-1000 scale */
  box: [number, number, number, number];
  variants: Record<RegionCode, TermVariant>;
  english: string;
  definitionEs: string;
  definitionEn: string;
  fieldNote: string;
}

export interface CustomPlanDeck {
  id: string;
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
const DB_VERSION = 1;
const STORE_NAME = 'plans';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir el almacenamiento local de planos.'));
  });
}

export async function getAllCustomPlans(): Promise<CustomPlanDeck[]> {
  try {
    const db = await openDb();
    return await new Promise<CustomPlanDeck[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as CustomPlanDeck[]) ?? [];
        rows.sort((a, b) => b.createdAt - a.createdAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error ?? new Error('Error al leer planos guardados.'));
    });
  } catch {
    return [];
  }
}

export async function saveCustomPlan(plan: CustomPlanDeck): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(plan);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Error al guardar el plano localmente.'));
  });
}

export async function deleteCustomPlan(planId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(planId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Error al eliminar el plano.'));
  });
}

export async function deleteCalloutFromPlan(
  planId: string,
  calloutId: string
): Promise<CustomPlanDeck | null> {
  const db = await openDb();
  return new Promise<CustomPlanDeck | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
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
