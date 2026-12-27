import type { RegionCode, TermVariant, TradeTag } from '../data/blueprints';
import type { CustomPlanCallout } from '../utils/customPlansDb';

/**
 * Isolated AI Plan Scanner Service
 * ---------------------------------------------------------------------------
 * Currently runs client-side with a user-supplied Gemini API key stored only
 * in browser localStorage (`planovivo_gemini_key`) so PlanoVivo works as a
 * static GitHub Pages PWA. To migrate to a backend proxy later, swap the
 * `requestGeminiVision` function below to POST to `/api/scan-plan`.
 */

export const GEMINI_KEY_STORAGE_KEY = 'planovivo_gemini_key';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export function getStoredApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(GEMINI_KEY_STORAGE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveStoredApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = key.trim();
    if (!cleaned) {
      window.localStorage.removeItem(GEMINI_KEY_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GEMINI_KEY_STORAGE_KEY, cleaned);
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

export function clearStoredApiKey(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GEMINI_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasStoredApiKey(): boolean {
  return getStoredApiKey().length > 0;
}

interface RawGeminiCallout {
  box_2d?: unknown;
  english?: unknown;
  obra?: unknown;
  formal?: unknown;
  espana?: unknown;
  definitionEs?: unknown;
  definitionEn?: unknown;
  specDecodedEs?: unknown;
  specDecodedEn?: unknown;
  whyItMattersEs?: unknown;
  whyItMattersEn?: unknown;
  fieldNote?: unknown;
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Formato de imagen no válido para escanear.');
  }
  return { mimeType: match[1], base64: match[2] };
}

function toTermVariant(raw: string, fallback: string): TermVariant {
  const cleaned = raw.trim() || fallback.trim();
  return {
    article: '',
    term: cleaned,
    spoken: cleaned,
  };
}

function clampCoord(val: unknown): number | null {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(1000, Math.round(n)));
}

function buildScannerPrompt(trade: TradeTag): string {
  return [
    `You are an expert bilingual architectural & construction plan reader specializing in ${trade} drawings and trade onboarding.`,
    'Inspect this construction blueprint detail image and extract ALL readable English construction callout labels, component names, and material notes.',
    '',
    'CRITICAL RULES:',
    '1. IGNORE pure dimension numbers or measurements standing alone (e.g., 2\'-0", 16" O.C., 8", 36" MIN, 12\'-6"), grid bubbles (A, B, 1, 2), elevation markers, scale bars, sheet numbers, and title-block metadata (architect firm, date, revision table).',
    '2. For each construction callout label, return `box_2d` as `[ymin, xmin, ymax, xmax]` on a 0 to 1000 normalized scale tightly enclosing ONLY the English text label itself (do NOT include leader lines, arrows, or the underlying CAD drawing geometry so an opaque white mask covers the English text cleanly while keeping arrows visible).',
    '3. Keep multi-line callouts that belong to the same single note/leader arrow grouped into ONE bounding box.',
    '4. Provide authentic, accurate Spanish construction translations across 3 regional registers:',
    '   - `obra`: Mexican & US Southwest jobsite Spanish (include natural article like "el/la" when appropriate).',
    '   - `formal`: Standard architectural & engineering LatAm Spanish.',
    '   - `espana`: Peninsular Spain (España) construction terminology.',
    '5. Provide `definitionEs` (one clear, concise practical jobsite sentence in Spanish explaining what it is or does) and `definitionEn` (same concise 1-sentence definition in English).',
    '6. Provide `specDecodedEs` and `specDecodedEn`: unpack any drafting abbreviations, material specs, or code shorthand in the callout (e.g., `16" O.C.`, `5/8" Type X`, `A.F.F.`, `T&P relief`, `3/4" CLT`, `UL` assembly numbers, `Simpson A34`, `#4 @ 12"`) into plain, practical language grounded in real residential/commercial construction practice. Keep it concise and easy to read on a phone. If the callout is just a simple noun with no drafting shorthand or material spec, return an empty string `""`.',
    '7. Provide `whyItMattersEs` and `whyItMattersEn`: a concise, direct 1-sentence field consequence or code reason explaining WHY this component or spec is required on the jobsite (e.g., moisture drainage, fire rating, structural load transfer, safety, or passing inspection). Ground it in real residential/commercial construction practice.',
    '8. Provide `fieldNote` (a brief 1-sentence practical jobsite or code tip in Spanish).',
    '9. Limit to the most useful distinct callout labels (up to 20 max) with no overlapping duplicate boxes.',
  ].join('\n');
}

const RESPONSE_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      box_2d: {
        type: 'ARRAY',
        items: { type: 'INTEGER' },
        description: 'Bounding box [ymin, xmin, ymax, xmax] normalized 0-1000 around the English text label only.',
      },
      english: {
        type: 'STRING',
        description: 'Exact readable English construction callout label from the plan.',
      },
      obra: {
        type: 'STRING',
        description: 'Mexican / US Southwest jobsite Spanish translation.',
      },
      formal: {
        type: 'STRING',
        description: 'Formal LatAm architectural Spanish translation.',
      },
      espana: {
        type: 'STRING',
        description: 'Peninsular Spain construction Spanish translation.',
      },
      definitionEs: {
        type: 'STRING',
        description: 'Clear 1-sentence jobsite definition in Spanish.',
      },
      definitionEn: {
        type: 'STRING',
        description: 'Clear 1-sentence jobsite definition in English.',
      },
      specDecodedEs: {
        type: 'STRING',
        description: 'Plain-language Spanish breakdown of any drafting shorthand, material spec, or code callout; empty string "" if simple noun.',
      },
      specDecodedEn: {
        type: 'STRING',
        description: 'Plain-language English breakdown of any drafting shorthand, material spec, or code callout; empty string "" if simple noun.',
      },
      whyItMattersEs: {
        type: 'STRING',
        description: 'Concise 1-sentence Spanish field consequence or code reason explaining why this spec/component is required on site.',
      },
      whyItMattersEn: {
        type: 'STRING',
        description: 'Concise 1-sentence English field consequence or code reason explaining why this spec/component is required on site.',
      },
      fieldNote: {
        type: 'STRING',
        description: 'Brief 1-sentence practical jobsite note in Spanish.',
      },
    },
    required: [
      'box_2d',
      'english',
      'obra',
      'formal',
      'espana',
      'definitionEs',
      'definitionEn',
      'specDecodedEs',
      'specDecodedEn',
      'whyItMattersEs',
      'whyItMattersEn',
    ],
  },
};

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export async function scanPlanImage(
  imageDataUrl: string,
  trade: TradeTag
): Promise<CustomPlanCallout[]> {
  const apiKey = getStoredApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const { mimeType, base64 } = parseDataUrl(imageDataUrl);
  const endpoint = `${GEMINI_API_BASE}/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: buildScannerPrompt(trade) },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });
  } catch {
    throw new Error(
      'No se pudo conectar con Gemini. Verifica tu conexión a internet e intenta de nuevo.'
    );
  }

  let data: GeminiApiResponse;
  try {
    data = (await response.json()) as GeminiApiResponse;
  } catch {
    throw new Error('Respuesta inesperada del servicio de escaneo.');
  }

  if (!response.ok) {
    const status = response.status;
    if (status === 400 || status === 401 || status === 403) {
      throw new Error(
        'Tu clave API de Gemini fue rechazada o no es válida. Revísala en Ajustes (⚙️).'
      );
    }
    if (status === 429) {
      throw new Error(
        'Límite temporal de solicitudes alcanzado en tu clave API. Espera unos segundos e intenta de nuevo.'
      );
    }
    throw new Error(data.error?.message ?? `Error al escanear el plano (HTTP ${status}).`);
  }

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini no devolvió etiquetas legibles. Prueba recortando más cerca del detalle.');
  }

  let parsed: unknown;
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('No se pudo interpretar el JSON devuelto por el escáner. Intenta de nuevo.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('El escáner no encontró notas constructivas en esta selección.');
  }

  const normalized: CustomPlanCallout[] = [];
  const baseStamp = Date.now();

  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i] as RawGeminiCallout;
    if (!Array.isArray(item.box_2d) || item.box_2d.length !== 4) continue;

    const ymin = clampCoord(item.box_2d[0]);
    const xmin = clampCoord(item.box_2d[1]);
    const ymax = clampCoord(item.box_2d[2]);
    const xmax = clampCoord(item.box_2d[3]);
    if (ymin === null || xmin === null || ymax === null || xmax === null) continue;

    const top = Math.min(ymin, ymax);
    const bottom = Math.max(ymin, ymax);
    const left = Math.min(xmin, xmax);
    const right = Math.max(xmin, xmax);

    // Filter out degenerate boxes
    if (bottom - top < 6 || right - left < 8) continue;

    const english = typeof item.english === 'string' ? item.english.trim() : '';
    if (!english) continue;

    const obraStr = typeof item.obra === 'string' ? item.obra.trim() : '';
    const formalStr = typeof item.formal === 'string' ? item.formal.trim() : '';
    const espanaStr = typeof item.espana === 'string' ? item.espana.trim() : '';
    const defEs =
      typeof item.definitionEs === 'string' && item.definitionEs.trim()
        ? item.definitionEs.trim()
        : `Elemento o especificación constructiva indicada en el plano (${english}).`;
    const defEn =
      typeof item.definitionEn === 'string' && item.definitionEn.trim()
        ? item.definitionEn.trim()
        : `Construction detail or specification called out on the sheet (${english}).`;
    const specDecodedEs =
      typeof item.specDecodedEs === 'string' ? item.specDecodedEs.trim() : '';
    const specDecodedEn =
      typeof item.specDecodedEn === 'string' ? item.specDecodedEn.trim() : '';
    const whyItMattersEs =
      typeof item.whyItMattersEs === 'string' ? item.whyItMattersEs.trim() : '';
    const whyItMattersEn =
      typeof item.whyItMattersEn === 'string' ? item.whyItMattersEn.trim() : '';
    const fieldNote =
      typeof item.fieldNote === 'string' && item.fieldNote.trim()
        ? item.fieldNote.trim()
        : whyItMattersEs || `Nota extraída del plano (${trade}): "${english}".`;

    const variants: Record<RegionCode, TermVariant> = {
      obra: toTermVariant(obraStr, formalStr || english),
      formal: toTermVariant(formalStr, obraStr || english),
      espana: toTermVariant(espanaStr, formalStr || obraStr || english),
    };

    normalized.push({
      id: `custom-${baseStamp}-${normalized.length + 1}`,
      code: String(normalized.length + 1).padStart(2, '0'),
      box: [top, left, bottom, right],
      variants,
      english,
      definitionEs: defEs,
      definitionEn: defEn,
      specDecodedEs,
      specDecodedEn,
      whyItMattersEs,
      whyItMattersEn,
      fieldNote,
    });
  }

  if (normalized.length === 0) {
    throw new Error(
      'No se detectaron notas de construcción en inglés legibles. Recorta más cerca de un detalle con texto.'
    );
  }

  return normalized;
}
