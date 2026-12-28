import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crop,
  FileText,
  FileUp,
  FolderPlus,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Loader2,
  Maximize,
  RefreshCw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { TRADE_TAGS, type InterfaceLang, type TradeTag } from '../data/blueprints';
import {
  detectSheetDetails,
  getStoredApiKey,
  hasStoredApiKey,
  scanPlanImage,
  type DetectedSheetDetail,
} from '../services/planScanner';
import {
  ensureDefaultCustomProject,
  saveCustomPlan,
  type CustomPlanDeck,
  type UserProject,
} from '../utils/customPlansDb';
import {
  cropImageDataUrl,
  isFullPageCrop,
  MAX_OUTPUT_EDGE,
  MIN_CROP_FRAC,
  type CropRect,
} from '../utils/cropUtils';
import { ZoomableCropper } from './ZoomableCropper';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface BatchDetailItem extends DetectedSheetDetail {
  checked: boolean;
  status: 'idle' | 'scanning' | 'saved' | 'error';
  errorText?: string;
}

interface BatchProgressState {
  current: number;
  total: number;
  currentTitle: string;
  savedCount: number;
  failedCount: number;
}

interface UploadPlanModalProps {
  hasApiKey: boolean;
  projects: UserProject[];
  defaultProjectId: string | null;
  interfaceLang: InterfaceLang;
  initialFile?: File | null;
  onCreateProject: (name: string) => Promise<UserProject>;
  onOpenSettings: () => void;
  onPlanCreated: (plan: CustomPlanDeck, ensuredProject?: UserProject) => void;
  onBatchPlanSaved?: (plan: CustomPlanDeck, ensuredProject?: UserProject) => void;
  onBatchComplete?: (
    plans: CustomPlanDeck[],
    projectName: string,
    failedCount: number,
    canceled: boolean,
    ensuredProject?: UserProject
  ) => void;
  onClose: () => void;
}

// Safe mobile canvas memory caps for high-res PDF preview rendering
const MAX_PDF_PREVIEW_EDGE = 4096;
const MAX_PDF_PREVIEW_PIXELS = 12_000_000;

function deriveTitleFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

function deriveSheetCode(trade: TradeTag, title: string): string {
  const match = title.match(/\b([A-Z]{1,2}-\d{1,3}[A-Z]?)\b/i);
  if (match) return match[1].toUpperCase();
  const prefixMap: Record<TradeTag, string> = {
    Framing: 'S-USR',
    Plumbing: 'P-USR',
    Electrical: 'E-USR',
    MEP: 'M-USR',
    Finishes: 'A-USR',
  };
  return prefixMap[trade];
}

export const UploadPlanModal: React.FC<UploadPlanModalProps> = ({
  hasApiKey,
  projects,
  defaultProjectId,
  interfaceLang,
  initialFile = null,
  onCreateProject,
  onOpenSettings,
  onPlanCreated,
  onBatchPlanSaved,
  onBatchComplete,
  onClose,
}) => {
  const isEs = interfaceLang === 'es';
  const [sourceImageUrl, setSourceImageUrl] = useState<string | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [fileName, setFileName] = useState<string>('');

  // PDF multi-page state
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const pdfTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number>(0);
  const [pdfPageNum, setPdfPageNum] = useState<number>(1);
  const [renderingFile, setRenderingFile] = useState<boolean>(false);

  // Detail Cropper state (normalized 0..1)
  const [crop, setCrop] = useState<CropRect>({ x: 0.06, y: 0.06, w: 0.88, h: 0.88 });

  // Auto-Detect Multi-Detail Batch Mode state
  const [autoDetectMode, setAutoDetectMode] = useState<boolean>(false);
  const [detectingDetails, setDetectingDetails] = useState<boolean>(false);
  const [detectedDetails, setDetectedDetails] = useState<BatchDetailItem[]>([]);
  const [batchRunning, setBatchRunning] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgressState | null>(null);
  const batchCancelRef = useRef<boolean>(false);

  // Project assignment state
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    () =>
      (defaultProjectId && projects.some((p) => p.id === defaultProjectId)
        ? defaultProjectId
        : projects[0]?.id) ?? ''
  );
  const [creatingNewProject, setCreatingNewProject] = useState<boolean>(false);
  const [newProjectName, setNewProjectName] = useState<string>('');

  // Deck metadata
  const [deckTitle, setDeckTitle] = useState<string>('');
  const [trade, setTrade] = useState<TradeTag>('Framing');

  // Scanning state
  const [scanning, setScanning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isBusy = scanning || detectingDetails || batchRunning;

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(
        defaultProjectId && projects.some((p) => p.id === defaultProjectId)
          ? defaultProjectId
          : projects[0].id
      );
    }
  }, [projects, defaultProjectId, selectedProjectId]);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const loadedInitialFileRef = useRef<File | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isBusy]);

  // Clean up PDF.js document on unmount
  useEffect(() => {
    return () => {
      if (pdfTaskRef.current) {
        pdfTaskRef.current.destroy().catch(() => {});
        pdfTaskRef.current = null;
      }
      pdfDocRef.current = null;
    };
  }, []);

  const renderPdfPage = useCallback(async (doc: pdfjsLib.PDFDocumentProxy, pageNum: number) => {
    setRenderingFile(true);
    setErrorMsg(null);
    try {
      const page = await doc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const baseArea = Math.max(1, baseViewport.width * baseViewport.height);
      const longest = Math.max(1, baseViewport.width, baseViewport.height);

      // High-resolution scale (2.5x–3.0x with DPR) capped safely for mobile browser canvas memory
      const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
      const desiredScale = Math.min(3.0, Math.max(2.5, 1.5 * dpr));
      const maxScaleByEdge = MAX_PDF_PREVIEW_EDGE / longest;
      const maxScaleByArea = Math.sqrt(MAX_PDF_PREVIEW_PIXELS / baseArea);
      const safeScale = Math.max(1.2, Math.min(desiredScale, maxScaleByEdge, maxScaleByArea));

      const viewport = page.getViewport({ scale: safeScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No se pudo inicializar el lienzo para renderizar el PDF.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      setSourceImageUrl(dataUrl);
      setSourceDims({ w: canvas.width, h: canvas.height });
      setCrop({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
    } catch {
      setErrorMsg('No se pudo renderizar esta página del PDF. Intenta con otra página o una captura PNG/JPG.');
    } finally {
      setRenderingFile(false);
    }
  }, []);

  const resetAutoDetectState = useCallback(() => {
    setAutoDetectMode(false);
    setDetectingDetails(false);
    setDetectedDetails([]);
    setBatchProgress(null);
    batchCancelRef.current = false;
  }, []);

  const loadFile = useCallback(
    async (file: File) => {
      setErrorMsg(null);
      resetAutoDetectState();
      setFileName(file.name);
      setDeckTitle((prev) => (prev.trim() ? prev : deriveTitleFromFilename(file.name)));

      if (pdfTaskRef.current) {
        pdfTaskRef.current.destroy().catch(() => {});
        pdfTaskRef.current = null;
      }
      pdfDocRef.current = null;
      setPdfPageCount(0);
      setPdfPageNum(1);

      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        setRenderingFile(true);
        try {
          const buffer = await file.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({ data: buffer });
          pdfTaskRef.current = loadingTask;
          const doc = await loadingTask.promise;
          pdfDocRef.current = doc;
          setPdfPageCount(doc.numPages);
          setPdfPageNum(1);
          await renderPdfPage(doc, 1);
        } catch {
          setRenderingFile(false);
          setErrorMsg(
            'No se pudo leer el archivo PDF. Verifica que no esté protegido con contraseña.'
          );
        }
        return;
      }

      if (!file.type.startsWith('image/')) {
        setErrorMsg('Selecciona una imagen (foto/captura) o un archivo PDF.');
        return;
      }

      setRenderingFile(true);
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Error al leer la imagen.'));
          reader.readAsDataURL(file);
        });

        const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => reject(new Error('Imagen no válida.'));
          img.src = dataUrl;
        });

        setSourceImageUrl(dataUrl);
        setSourceDims(dims);
        setCrop({ x: 0.06, y: 0.06, w: 0.88, h: 0.88 });
      } catch {
        setErrorMsg('No se pudo abrir esta imagen. Prueba con PNG o JPG.');
      } finally {
        setRenderingFile(false);
      }
    },
    [renderPdfPage, resetAutoDetectState]
  );

  // Auto-load a file shared directly into PlanoVivo (e.g. from Google Photos Share Target)
  useEffect(() => {
    if (!initialFile || loadedInitialFileRef.current === initialFile) return;
    loadedInitialFileRef.current = initialFile;
    void loadFile(initialFile);
  }, [initialFile, loadFile]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await loadFile(file);
  };

  const handleChangePdfPage = async (nextPage: number) => {
    const doc = pdfDocRef.current;
    if (
      !doc ||
      !Number.isInteger(nextPage) ||
      nextPage < 1 ||
      nextPage > pdfPageCount ||
      nextPage === pdfPageNum ||
      renderingFile ||
      isBusy
    ) {
      return;
    }
    resetAutoDetectState();
    setPdfPageNum(nextPage);
    await renderPdfPage(doc, nextPage);
  };

  const handleUseFullPage = () => {
    if (isBusy) return;
    setAutoDetectMode(false);
    setErrorMsg(null);
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
  };

  const handleResetDetailCrop = () => {
    if (isBusy) return;
    setAutoDetectMode(false);
    setErrorMsg(null);
    setCrop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  };

  const isFullPage = isFullPageCrop(crop);

  const cropRegionFromSource = useCallback(
    async (
      rect: CropRect
    ): Promise<{
      dataUrl: string;
      width: number;
      height: number;
    }> => {
      if (!sourceImageUrl || !sourceDims) {
        throw new Error('Primero sube un plano PDF o imagen.');
      }

      // For PDF pages, re-render the exact cropped region directly from vector PDF geometry
      // so even small 5% detail crops stay crisp and legible for Gemini and gameplay.
      const doc = pdfDocRef.current;
      if (doc && pdfPageNum >= 1 && pdfPageNum <= doc.numPages) {
        try {
          const page = await doc.getPage(pdfPageNum);
          const baseViewport = page.getViewport({ scale: 1 });
          const cropWpt = Math.max(1, rect.w * baseViewport.width);
          const cropHpt = Math.max(1, rect.h * baseViewport.height);
          const longestCropPt = Math.max(cropWpt, cropHpt);

          const targetScale = Math.min(6.0, Math.max(2.5, MAX_OUTPUT_EDGE / longestCropPt));
          const outW = Math.max(16, Math.min(MAX_OUTPUT_EDGE, Math.round(cropWpt * targetScale)));
          const outH = Math.max(16, Math.min(MAX_OUTPUT_EDGE, Math.round(cropHpt * targetScale)));
          const effectiveScale = Math.min(outW / cropWpt, outH / cropHpt);
          const viewport = page.getViewport({ scale: effectiveScale });

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, outW, outH);
            ctx.save();
            ctx.translate(-rect.x * viewport.width, -rect.y * viewport.height);
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
            ctx.restore();
            return {
              dataUrl: canvas.toDataURL('image/jpeg', 0.92),
              width: outW,
              height: outH,
            };
          }
        } catch {
          // Fall through cleanly to bitmap crop below
        }
      }

      return cropImageDataUrl(sourceImageUrl, rect, MAX_OUTPUT_EDGE);
    },
    [sourceImageUrl, sourceDims, pdfPageNum]
  );

  const handleAutoDetectDetails = async (forceRescan = false) => {
    if (isBusy || renderingFile) return;
    setErrorMsg(null);

    if (!sourceImageUrl) {
      setErrorMsg(
        isEs
          ? 'Sube un archivo PDF o una captura de tu plano primero.'
          : 'Upload a PDF or plan photo first.'
      );
      return;
    }

    if (!hasStoredApiKey()) {
      setErrorMsg(
        isEs
          ? 'Configura tu clave API de Gemini en Ajustes (⚙️) para detectar detalles automáticamente.'
          : 'Add your Gemini API key in Settings (⚙️) to auto-detect details.'
      );
      return;
    }

    setAutoDetectMode(true);
    if (!forceRescan && detectedDetails.length > 0) {
      return;
    }

    setDetectingDetails(true);
    setDetectedDetails([]);
    try {
      const found = await detectSheetDetails(sourceImageUrl, getStoredApiKey());
      setDetectedDetails(
        found.map((item) => ({
          ...item,
          checked: true,
          status: 'idle',
        }))
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message === 'NO_API_KEY'
            ? isEs
              ? 'Configura tu clave API de Gemini en Ajustes (⚙️) antes de detectar detalles.'
              : 'Configure your Gemini API key in Settings (⚙️) before detecting details.'
            : err.message
          : isEs
            ? 'No se pudieron detectar detalles en esta hoja.'
            : 'Could not detect details on this sheet.';
      setErrorMsg(msg);
    } finally {
      setDetectingDetails(false);
    }
  };

  const handleToggleDetailChecked = (id: string) => {
    if (batchRunning) return;
    setDetectedDetails((prev) =>
      prev.map((d) => (d.id === id ? { ...d, checked: !d.checked } : d))
    );
  };

  const handleUpdateDetailTitle = (id: string, nextTitle: string) => {
    setDetectedDetails((prev) =>
      prev.map((d) => (d.id === id ? { ...d, title: nextTitle } : d))
    );
  };

  const handleUpdateDetailTrade = (id: string, nextTrade: TradeTag) => {
    setDetectedDetails((prev) =>
      prev.map((d) => (d.id === id ? { ...d, trade: nextTrade } : d))
    );
  };

  const handleToggleAllDetails = (checked: boolean) => {
    if (batchRunning) return;
    setDetectedDetails((prev) => prev.map((d) => ({ ...d, checked })));
  };

  const handleCancelBatch = () => {
    batchCancelRef.current = true;
  };

  const handleQuickCreateProject = async () => {
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    const created = await onCreateProject(trimmed);
    setSelectedProjectId(created.id);
    setNewProjectName('');
    setCreatingNewProject(false);
  };

  const resolveTargetProject = async (): Promise<{
    projectId: string;
    projectName: string;
    ensuredProject?: UserProject;
  }> => {
    if (creatingNewProject && newProjectName.trim()) {
      const created = await onCreateProject(newProjectName.trim());
      setSelectedProjectId(created.id);
      setNewProjectName('');
      setCreatingNewProject(false);
      return { projectId: created.id, projectName: created.name, ensuredProject: created };
    }
    if (selectedProjectId) {
      const found = projects.find((p) => p.id === selectedProjectId);
      if (found) {
        return { projectId: found.id, projectName: found.name };
      }
    }
    const ensured = await ensureDefaultCustomProject(isEs ? 'Mis Planos' : 'My Plans');
    return { projectId: ensured.id, projectName: ensured.name, ensuredProject: ensured };
  };

  const handleScanAndCreate = async () => {
    setErrorMsg(null);

    if (!sourceImageUrl) {
      setErrorMsg(
        isEs
          ? 'Sube un archivo PDF o una captura de tu plano primero.'
          : 'Upload a PDF or plan photo first.'
      );
      return;
    }

    if (!hasStoredApiKey()) {
      setErrorMsg(
        isEs
          ? 'Configura tu clave API de Gemini en Ajustes (⚙️) para escanear planos.'
          : 'Add your Gemini API key in Settings (⚙️) to scan plans.'
      );
      return;
    }

    const finalTitle = deckTitle.trim() || deriveTitleFromFilename(fileName) || `Plano ${trade}`;

    setScanning(true);
    try {
      const { projectId: targetProjectId, ensuredProject } = await resolveTargetProject();

      const cropped = await cropRegionFromSource(crop);
      const callouts = await scanPlanImage(cropped.dataUrl, trade);

      const deck: CustomPlanDeck = {
        id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        projectId: targetProjectId,
        title: finalTitle,
        sheetCode: deriveSheetCode(trade, finalTitle),
        trade,
        imageDataUrl: cropped.dataUrl,
        imageWidth: cropped.width,
        imageHeight: cropped.height,
        callouts,
        createdAt: Date.now(),
      };

      await saveCustomPlan(deck);
      onPlanCreated(deck, ensuredProject);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message === 'NO_API_KEY'
            ? isEs
              ? 'Configura tu clave API de Gemini en Ajustes (⚙️) antes de escanear.'
              : 'Configure your Gemini API key in Settings (⚙️) before scanning.'
            : err.message
          : isEs
            ? 'Ocurrió un error al escanear el plano.'
            : 'An error occurred while scanning the plan.';
      setErrorMsg(msg);
    } finally {
      setScanning(false);
    }
  };

  const handleStartBatchScan = async () => {
    setErrorMsg(null);

    if (!sourceImageUrl) {
      setErrorMsg(
        isEs
          ? 'Sube un archivo PDF o una captura de tu plano primero.'
          : 'Upload a PDF or plan photo first.'
      );
      return;
    }

    if (!hasStoredApiKey()) {
      setErrorMsg(
        isEs
          ? 'Configura tu clave API de Gemini en Ajustes (⚙️) para escanear planos.'
          : 'Add your Gemini API key in Settings (⚙️) to scan plans.'
      );
      return;
    }

    const selectedItems = detectedDetails.filter((d) => d.checked);
    if (selectedItems.length === 0) {
      setErrorMsg(
        isEs
          ? 'Selecciona al menos un detalle para escanear.'
          : 'Select at least one detail to scan.'
      );
      return;
    }

    batchCancelRef.current = false;
    setBatchRunning(true);
    setDetectedDetails((prev) =>
      prev.map((d) => (d.checked ? { ...d, status: 'idle', errorText: undefined } : d))
    );

    const waitCancelable = (ms: number): Promise<boolean> =>
      new Promise((resolve) => {
        const started = Date.now();
        const tick = () => {
          if (batchCancelRef.current) {
            resolve(false);
            return;
          }
          if (Date.now() - started >= ms) {
            resolve(true);
            return;
          }
          window.setTimeout(tick, 100);
        };
        tick();
      });

    let ensuredProject: UserProject | undefined;
    let targetProjectId = '';
    let targetProjectName = isEs ? 'Mis Planos' : 'My Plans';

    try {
      const resolved = await resolveTargetProject();
      targetProjectId = resolved.projectId;
      targetProjectName = resolved.projectName;
      ensuredProject = resolved.ensuredProject;
    } catch (err) {
      setBatchRunning(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEs
            ? 'No se pudo preparar el proyecto destino.'
            : 'Could not prepare the target project.'
      );
      return;
    }

    const createdDecks: CustomPlanDeck[] = [];
    let failedCount = 0;

    for (let i = 0; i < selectedItems.length; i++) {
      if (batchCancelRef.current) break;

      const item = selectedItems[i];
      const finalTitle =
        item.title.trim().slice(0, 60) || `Detail ${item.index} · ${item.trade}`;

      setBatchProgress({
        current: i + 1,
        total: selectedItems.length,
        currentTitle: finalTitle,
        savedCount: createdDecks.length,
        failedCount,
      });

      setDetectedDetails((prev) =>
        prev.map((d) => (d.id === item.id ? { ...d, status: 'scanning', errorText: undefined } : d))
      );

      try {
        const [ymin, xmin, ymax, xmax] = item.box;
        const x = Math.max(0, Math.min(0.95, xmin / 1000));
        const y = Math.max(0, Math.min(0.95, ymin / 1000));
        const w = Math.max(0.05, Math.min(1 - x, (xmax - xmin) / 1000));
        const h = Math.max(0.05, Math.min(1 - y, (ymax - ymin) / 1000));

        const cropped = await cropRegionFromSource({ x, y, w, h });
        const callouts = await scanPlanImage(cropped.dataUrl, item.trade);

        const deck: CustomPlanDeck = {
          id: `plan-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          projectId: targetProjectId,
          title: finalTitle,
          sheetCode: deriveSheetCode(item.trade, finalTitle),
          trade: item.trade,
          imageDataUrl: cropped.dataUrl,
          imageWidth: cropped.width,
          imageHeight: cropped.height,
          callouts,
          createdAt: Date.now() + i,
        };

        await saveCustomPlan(deck);
        createdDecks.push(deck);
        onBatchPlanSaved?.(deck, ensuredProject);

        setDetectedDetails((prev) =>
          prev.map((d) => (d.id === item.id ? { ...d, status: 'saved' } : d))
        );
      } catch (err) {
        failedCount += 1;
        const errMessage =
          err instanceof Error
            ? err.message
            : isEs
              ? 'No se pudo escanear este detalle.'
              : 'Could not scan this detail.';
        console.warn('[PlanoVivo Auto-Detect Batch] Skipped detail:', finalTitle, err);

        setDetectedDetails((prev) =>
          prev.map((d) =>
            d.id === item.id ? { ...d, status: 'error', errorText: errMessage } : d
          )
        );
      }

      // Throttle 1500ms between consecutive Gemini calls to stay within free-tier RPM limits
      if (i < selectedItems.length - 1 && !batchCancelRef.current) {
        const shouldContinue = await waitCancelable(1500);
        if (!shouldContinue) break;
      }
    }

    const wasCanceled = batchCancelRef.current;
    setBatchRunning(false);
    setBatchProgress(null);

    if (createdDecks.length > 0) {
      if (onBatchComplete) {
        onBatchComplete(
          createdDecks,
          targetProjectName,
          failedCount,
          wasCanceled,
          ensuredProject
        );
      } else {
        onPlanCreated(createdDecks[0], ensuredProject);
      }
    } else if (wasCanceled) {
      setErrorMsg(
        isEs
          ? 'Escaneo por lotes cancelado antes de guardar ningún detalle.'
          : 'Batch scan canceled before any details were saved.'
      );
    } else {
      setErrorMsg(
        isEs
          ? 'Ninguno de los detalles seleccionados devolvió notas legibles en inglés. Prueba recortando manualmente un detalle.'
          : 'None of the selected details produced readable English callouts. Try cropping a detail manually.'
      );
    }
  };

  const keyReady = hasApiKey || hasStoredApiKey();
  const checkedCount = detectedDetails.filter((d) => d.checked).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-plan-title"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[94dvh] flex flex-col rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileUp className="w-4 h-4 text-[#0284c7] shrink-0" aria-hidden="true" />
            <h2
              id="upload-plan-title"
              className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a] truncate"
            >
              Subir Plano · Escáner de Detalles
            </h2>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#334155] hover:bg-[#e2e8f0] hover:text-[#0f172a] disabled:opacity-40 transition"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 sm:px-4 space-y-3">
          {/* BYOK API Key Reminder if missing */}
          {!keyReady && (
            <div className="rounded-md border border-[#f59e0b] bg-[#fffbeb] p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-sm text-[#92400e] space-y-0.5 leading-snug">
                <p className="font-semibold text-[#0f172a]">
                  Se requiere tu clave API de Gemini (BYOK)
                </p>
                <p>
                  Agrégala una vez en Ajustes (se guarda solo en tu navegador). Los planos escaneados
                  luego juegan 100% sin conexión.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0f172a] text-white text-sm font-semibold hover:bg-[#1e293b] transition whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>Configurar clave</span>
              </button>
            </div>
          )}

          {/* Dedicated Hidden Inputs: Strictly image/* for native Photo Picker + application/pdf for PDFs */}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Step 1: Dedicated Photo & PDF Pickers / Loaded Sheet Stage */}
          {!sourceImageUrl ? (
            renderingFile ? (
              <div className="w-full min-h-[180px] cad-paper-bg rounded-md border-2 border-dashed border-[#94a3b8] p-5 flex flex-col items-center justify-center gap-2.5 text-center">
                <Loader2 className="w-7 h-7 text-[#0d9488] animate-spin" aria-hidden="true" />
                <p className="font-mono-tech text-sm font-bold text-[#0f172a]">
                  Renderizando plano...
                </p>
              </div>
            ) : (
              <div className="w-full cad-paper-bg rounded-md border border-[#cbd5e1] p-3 sm:p-4 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Button 1: Strictly image/* -> Android Native Photo Picker / Google Photos */}
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={renderingFile}
                    className="group min-h-[112px] rounded-md border-2 border-[#0d9488] bg-white hover:bg-[#f0fdfa] p-3 flex flex-col items-center justify-center gap-2 text-center active:scale-[0.99] transition shadow-xs"
                  >
                    <div className="w-10 h-10 rounded-md border border-[#99f6e4] bg-[#f0fdfa] flex items-center justify-center text-[#0d9488] group-hover:bg-[#ccfbf1] transition">
                      <ImageIcon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-mono-tech text-sm sm:text-base font-bold text-[#0f172a]">
                        From Photos / Gallery
                      </p>
                      <p className="text-xs sm:text-sm text-[#334155] leading-snug">
                        Screenshots, camera photos &amp; Google Photos
                      </p>
                    </div>
                  </button>

                  {/* Button 2: Strictly application/pdf -> Device File Browser for PDF Plan Sets */}
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    disabled={renderingFile}
                    className="group min-h-[112px] rounded-md border-2 border-[#cbd5e1] bg-white hover:border-[#0284c7] hover:bg-[#f0f9ff] p-3 flex flex-col items-center justify-center gap-2 text-center active:scale-[0.99] transition shadow-xs"
                  >
                    <div className="w-10 h-10 rounded-md border border-[#bae6fd] bg-[#f0f9ff] flex items-center justify-center text-[#0284c7] group-hover:bg-[#e0f2fe] transition">
                      <FileText className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-mono-tech text-sm sm:text-base font-bold text-[#0f172a]">
                        From PDF Plan Set
                      </p>
                      <p className="text-xs sm:text-sm text-[#334155] leading-snug">
                        Single or multi-page PDF construction sheets
                      </p>
                    </div>
                  </button>
                </div>

                <p className="text-center text-xs sm:text-sm text-[#334155]">
                  Crop a single detail after loading for the cleanest auto-masks.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-2">
              {/* Top Controls Bar above Cropper */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <button
                    type="button"
                    disabled={isBusy || renderingFile}
                    onClick={() => photoInputRef.current?.click()}
                    className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[13px] sm:text-sm font-medium text-[#334155] hover:border-[#0d9488] hover:text-[#0f172a] disabled:opacity-45 transition whitespace-nowrap"
                  >
                    <ImageIcon className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />
                    <span>Photo</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || renderingFile}
                    onClick={() => pdfInputRef.current?.click()}
                    className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-[13px] sm:text-sm font-medium text-[#334155] hover:border-[#0284c7] hover:text-[#0f172a] disabled:opacity-45 transition whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4 text-[#0284c7]" aria-hidden="true" />
                    <span>PDF</span>
                  </button>

                  {pdfPageCount > 1 && (
                    <div className="flex items-center gap-0.5 rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-0.5">
                      <button
                        type="button"
                        disabled={pdfPageNum <= 1 || renderingFile || isBusy}
                        onClick={() => void handleChangePdfPage(pdfPageNum - 1)}
                        aria-label={isEs ? 'Página anterior' : 'Previous page'}
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded text-[#334155] hover:bg-white hover:text-[#0f172a] disabled:opacity-35 transition"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <div className="relative flex items-center">
                        <select
                          value={pdfPageNum}
                          disabled={renderingFile || isBusy}
                          onChange={(e) => {
                            const selected = Number.parseInt(e.target.value, 10);
                            if (Number.isFinite(selected)) {
                              void handleChangePdfPage(selected);
                            }
                          }}
                          aria-label={isEs ? 'Ir a la página del PDF' : 'Jump to PDF page'}
                          className="appearance-none min-h-[32px] pl-2 pr-6 rounded bg-transparent hover:bg-white focus:bg-white font-mono-tech tabular-nums text-xs sm:text-[13px] font-bold text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#0d9488]/30 disabled:opacity-45 cursor-pointer transition"
                        >
                          {Array.from({ length: pdfPageCount }, (_, idx) => {
                            const pageNumber = idx + 1;
                            return (
                              <option key={pageNumber} value={pageNumber}>
                                {isEs
                                  ? `Pág ${pageNumber} / ${pdfPageCount}`
                                  : `Page ${pageNumber} / ${pdfPageCount}`}
                              </option>
                            );
                          })}
                        </select>
                        <ChevronDown
                          className="w-3.5 h-3.5 text-[#334155] pointer-events-none absolute right-1.5"
                          aria-hidden="true"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={pdfPageNum >= pdfPageCount || renderingFile || isBusy}
                        onClick={() => void handleChangePdfPage(pdfPageNum + 1)}
                        aria-label={isEs ? 'Página siguiente' : 'Next page'}
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded text-[#334155] hover:bg-white hover:text-[#0f172a] disabled:opacity-35 transition"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy || renderingFile}
                    onClick={handleResetDetailCrop}
                    className={`min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[13px] sm:text-sm font-medium disabled:opacity-45 transition whitespace-nowrap ${
                      !autoDetectMode && !isFullPage
                        ? 'border-[#0284c7] bg-[#e0f2fe] text-[#0369a1]'
                        : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8]'
                    }`}
                  >
                    <Crop className="w-4 h-4" aria-hidden="true" />
                    <span>{isEs ? 'Recortar detalle' : 'Crop detail'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || renderingFile}
                    onClick={handleUseFullPage}
                    className={`min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[13px] sm:text-sm font-medium disabled:opacity-45 transition whitespace-nowrap ${
                      !autoDetectMode && isFullPage
                        ? 'border-[#0284c7] bg-[#e0f2fe] text-[#0369a1]'
                        : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8]'
                    }`}
                  >
                    <Maximize className="w-4 h-4" aria-hidden="true" />
                    <span>{isEs ? 'Usar página completa' : 'Use full page'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || renderingFile}
                    onClick={() => void handleAutoDetectDetails(false)}
                    className={`min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[13px] sm:text-sm font-semibold disabled:opacity-45 transition whitespace-nowrap ${
                      autoDetectMode
                        ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f766e]'
                        : 'border-[#99f6e4] bg-white text-[#0f766e] hover:border-[#0d9488] hover:bg-[#f0fdfa]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                    <span>{isEs ? 'Auto-detectar detalles' : 'Auto-detect details'}</span>
                  </button>
                </div>
              </div>

              {/* Preview Stage: Either Manual ZoomableCropper OR Auto-Detect Overlay & Review */}
              {renderingFile ? (
                <div className="w-full h-[42vh] sm:h-[46vh] min-h-[240px] rounded-md border border-[#cbd5e1] bg-[#f1f5f9] flex flex-col items-center justify-center gap-2 text-[#334155]">
                  <Loader2 className="w-6 h-6 text-[#0284c7] animate-spin" aria-hidden="true" />
                  <span className="font-mono-tech text-sm">
                    {isEs ? `Cargando página ${pdfPageNum}...` : `Rendering page ${pdfPageNum}...`}
                  </span>
                </div>
              ) : autoDetectMode ? (
                <div className="space-y-2.5">
                  {detectingDetails ? (
                    <div className="w-full min-h-[220px] cad-paper-bg rounded-md border border-[#99f6e4] p-4 flex flex-col items-center justify-center gap-2 text-center">
                      <Loader2 className="w-7 h-7 text-[#0d9488] animate-spin" aria-hidden="true" />
                      <p className="font-mono-tech text-sm sm:text-base font-bold text-[#0f172a]">
                        {isEs ? 'Buscando detalles en la hoja...' : 'Detecting details on sheet...'}
                      </p>
                      <p className="text-sm text-[#334155] max-w-sm leading-snug">
                        {isEs
                          ? 'Identificando secciones, detalles y diagramas (ignorando cuadros de título y notas generales).'
                          : 'Locating sections, details, and diagrams while ignoring title blocks and general notes.'}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Sheet Preview with Numbered Teal Overlay Boxes */}
                      <div className="w-full rounded-md border border-[#cbd5e1] bg-[#f1f5f9] p-1.5 flex items-center justify-center overflow-hidden">
                        <div className="relative inline-block max-w-full leading-none">
                          <img
                            src={sourceImageUrl}
                            alt={fileName || 'Blueprint sheet preview'}
                            className="block max-w-full max-h-[38vh] w-auto h-auto select-none pointer-events-none"
                          />
                          {detectedDetails.map((detail) => {
                            const [ymin, xmin, ymax, xmax] = detail.box;
                            const topPct = ymin / 10;
                            const leftPct = xmin / 10;
                            const heightPct = Math.max(2, (ymax - ymin) / 10);
                            const widthPct = Math.max(2, (xmax - xmin) / 10);

                            const boxStyleClass =
                              detail.status === 'saved'
                                ? 'border-[#16a34a] bg-[#22c55e]/20'
                                : detail.status === 'scanning'
                                  ? 'border-[#0284c7] bg-[#0284c7]/20 animate-pulse'
                                  : detail.status === 'error'
                                    ? 'border-[#dc2626] bg-[#ef4444]/15'
                                    : detail.checked
                                      ? 'border-[#0d9488] bg-[#0d9488]/15 hover:bg-[#0d9488]/25'
                                      : 'border-dashed border-[#94a3b8] bg-[#94a3b8]/10 opacity-55 hover:opacity-80';

                            const badgeBgClass =
                              detail.status === 'saved'
                                ? 'bg-[#16a34a]'
                                : detail.status === 'scanning'
                                  ? 'bg-[#0284c7]'
                                  : detail.status === 'error'
                                    ? 'bg-[#dc2626]'
                                    : detail.checked
                                      ? 'bg-[#0d9488]'
                                      : 'bg-[#64748b]';

                            return (
                              <button
                                key={detail.id}
                                type="button"
                                disabled={batchRunning}
                                onClick={() => handleToggleDetailChecked(detail.id)}
                                title={detail.title}
                                aria-label={`${detail.index}. ${detail.title}`}
                                style={{
                                  top: `${topPct}%`,
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                  height: `${heightPct}%`,
                                }}
                                className={`absolute border-2 rounded-[2px] transition text-left focus:outline-none focus:ring-2 focus:ring-[#0d9488] ${boxStyleClass}`}
                              >
                                <span
                                  className={`absolute -top-0.5 -left-0.5 min-w-[20px] h-[20px] px-1 inline-flex items-center justify-center rounded-br-[3px] font-mono-tech text-[11px] font-bold text-white shadow-xs ${badgeBgClass}`}
                                >
                                  {detail.status === 'saved' ? '✓' : detail.index}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Live Batch Scanning Progress Banner */}
                      {batchRunning && batchProgress && (
                        <div className="rounded-md border border-[#99f6e4] bg-[#f0fdfa] p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Loader2
                                className="w-4 h-4 text-[#0d9488] animate-spin shrink-0"
                                aria-hidden="true"
                              />
                              <p className="font-mono-tech text-sm font-bold text-[#0f172a] truncate">
                                {isEs
                                  ? `Escaneando ${batchProgress.current} de ${batchProgress.total}: ${batchProgress.currentTitle}...`
                                  : `Scanning ${batchProgress.current} of ${batchProgress.total}: ${batchProgress.currentTitle}...`}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={handleCancelBatch}
                              className="min-h-[36px] px-2.5 rounded border border-[#f87171] bg-white text-xs sm:text-sm font-semibold text-[#b91c1c] hover:bg-[#fef2f2] transition whitespace-nowrap shrink-0"
                            >
                              {isEs ? 'Cancelar' : 'Cancel'}
                            </button>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#ccfbf1] overflow-hidden">
                            <div
                              className="h-full bg-[#0d9488] transition-all duration-300"
                              style={{
                                width: `${Math.max(
                                  6,
                                  Math.round((batchProgress.current / batchProgress.total) * 100)
                                )}%`,
                              }}
                            />
                          </div>
                          <p className="font-mono-tech text-xs text-[#0f766e]">
                            {isEs
                              ? `${batchProgress.savedCount} guardados · los planos ya guardados se conservan si cancelas`
                              : `${batchProgress.savedCount} saved · already-saved sheets are kept if you cancel`}
                          </p>
                        </div>
                      )}

                      {/* Detected Details Editable Checklist */}
                      {detectedDetails.length > 0 && (
                        <div className="rounded-md border border-[#cbd5e1] bg-white overflow-hidden">
                          <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-2">
                            <span className="font-mono-tech text-xs sm:text-sm font-bold uppercase tracking-wider text-[#334155]">
                              {isEs
                                ? `${checkedCount} de ${detectedDetails.length} seleccionados`
                                : `${checkedCount} of ${detectedDetails.length} selected`}
                            </span>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                disabled={batchRunning}
                                onClick={() =>
                                  handleToggleAllDetails(checkedCount < detectedDetails.length)
                                }
                                className="font-mono-tech text-xs sm:text-sm font-bold text-[#0d9488] hover:text-[#0f766e] disabled:opacity-40 transition"
                              >
                                {checkedCount < detectedDetails.length
                                  ? isEs
                                    ? 'Todos'
                                    : 'Select all'
                                  : isEs
                                    ? 'Ninguno'
                                    : 'Clear all'}
                              </button>
                              <button
                                type="button"
                                disabled={batchRunning}
                                onClick={() => void handleAutoDetectDetails(true)}
                                title={isEs ? 'Volver a detectar' : 'Re-detect details'}
                                className="inline-flex items-center gap-1 font-mono-tech text-xs sm:text-sm font-semibold text-[#334155] hover:text-[#0f172a] disabled:opacity-40 transition"
                              >
                                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">
                                  {isEs ? 'Re-detectar' : 'Re-detect'}
                                </span>
                              </button>
                            </div>
                          </div>

                          <div className="divide-y divide-[#e2e8f0] max-h-[240px] overflow-y-auto">
                            {detectedDetails.map((detail) => (
                              <div
                                key={detail.id}
                                className={`px-2 py-1.5 flex flex-col gap-1 transition ${
                                  detail.checked ? 'bg-white' : 'bg-[#f8fafc] opacity-65'
                                }`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={batchRunning}
                                    onClick={() => handleToggleDetailChecked(detail.id)}
                                    aria-label={
                                      detail.checked
                                        ? `Deselect ${detail.title}`
                                        : `Select ${detail.title}`
                                    }
                                    className={`w-7 h-7 rounded border flex items-center justify-center shrink-0 transition ${
                                      detail.checked
                                        ? 'border-[#0d9488] bg-[#0d9488] text-white'
                                        : 'border-[#cbd5e1] bg-white text-transparent'
                                    }`}
                                  >
                                    {detail.checked ? (
                                      <Check className="w-4 h-4" aria-hidden="true" />
                                    ) : (
                                      <Square className="w-4 h-4" aria-hidden="true" />
                                    )}
                                  </button>

                                  <span className="font-mono-tech text-xs font-bold text-white bg-[#0d9488] rounded px-1.5 py-0.5 shrink-0">
                                    #{detail.index}
                                  </span>

                                  <input
                                    type="text"
                                    value={detail.title}
                                    disabled={batchRunning}
                                    onChange={(e) =>
                                      handleUpdateDetailTitle(detail.id, e.target.value)
                                    }
                                    aria-label={`Detail ${detail.index} title`}
                                    className="flex-1 min-w-0 min-h-[38px] rounded border border-[#cbd5e1] bg-white px-2 py-1 text-sm sm:text-base font-medium text-[#0f172a] focus:border-[#0d9488] focus:outline-none disabled:bg-[#f8fafc]"
                                  />

                                  <select
                                    value={detail.trade}
                                    disabled={batchRunning}
                                    onChange={(e) =>
                                      handleUpdateDetailTrade(
                                        detail.id,
                                        e.target.value as TradeTag
                                      )
                                    }
                                    aria-label={`Detail ${detail.index} trade`}
                                    className="min-h-[38px] rounded border border-[#cbd5e1] bg-white px-1.5 py-1 font-mono-tech text-xs sm:text-sm font-bold text-[#0f172a] focus:border-[#0d9488] focus:outline-none disabled:bg-[#f8fafc] shrink-0"
                                  >
                                    {TRADE_TAGS.map((tag) => (
                                      <option key={tag} value={tag}>
                                        {tag}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                {detail.status !== 'idle' && (
                                  <div className="pl-8 flex items-center gap-1.5 font-mono-tech text-xs">
                                    {detail.status === 'scanning' && (
                                      <span className="inline-flex items-center gap-1 text-[#0284c7] font-semibold">
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                        {isEs ? 'Escaneando notas...' : 'Scanning callouts...'}
                                      </span>
                                    )}
                                    {detail.status === 'saved' && (
                                      <span className="inline-flex items-center gap-1 text-[#15803d] font-semibold">
                                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                        {isEs ? 'Guardado en el proyecto' : 'Saved to project'}
                                      </span>
                                    )}
                                    {detail.status === 'error' && (
                                      <span className="inline-flex items-center gap-1 text-[#b91c1c]">
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">
                                          {isEs ? 'Omitido: ' : 'Skipped: '}
                                          {detail.errorText}
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <>
                  <ZoomableCropper
                    imageUrl={sourceImageUrl}
                    crop={crop}
                    onChangeCrop={setCrop}
                    minCropFrac={MIN_CROP_FRAC}
                    disabled={isBusy}
                    interfaceLang={interfaceLang}
                  />
                  <p className="text-xs sm:text-sm text-[#334155] font-mono-tech leading-snug">
                    {isEs
                      ? 'Pellizca o usa + / − (hasta 5×) para acercar y arrastrar las esquinas turquesa sobre un solo detalle.'
                      : 'Pinch or use + / − (up to 5×) to zoom in and drag the teal corners onto a single detail.'}
                  </p>
                </>
              )}
            </div>
          )}

          {/* Step 2: Project Selector (defaults to active custom project or quick-create) */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="upload-project-select"
                className="font-mono-tech text-sm font-bold text-[#0f172a]"
              >
                {isEs ? 'Proyecto destino' : 'Project'}
              </label>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setCreatingNewProject((prev) => !prev)}
                className="inline-flex items-center gap-1 font-mono-tech text-xs sm:text-sm font-bold text-[#0d9488] hover:text-[#0f766e] disabled:opacity-40 transition"
              >
                <FolderPlus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {creatingNewProject
                    ? isEs
                      ? 'Usar existente'
                      : 'Pick existing'
                    : isEs
                      ? '+ Nuevo Proyecto'
                      : '+ New Project'}
                </span>
              </button>
            </div>

            {creatingNewProject ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleQuickCreateProject();
                    }
                  }}
                  placeholder={isEs ? 'Ej. Remodelación McDougall' : 'e.g. McDougall Remodel'}
                  disabled={isBusy}
                  className="flex-1 min-h-[42px] rounded-md border border-[#0d9488] bg-white px-3 py-2 text-sm sm:text-base text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#0d9488]/20"
                />
                <button
                  type="button"
                  disabled={isBusy || !newProjectName.trim()}
                  onClick={() => void handleQuickCreateProject()}
                  className="min-h-[42px] px-3.5 rounded-md bg-[#0d9488] text-white text-sm font-semibold hover:bg-[#0f766e] disabled:opacity-40 transition whitespace-nowrap"
                >
                  {isEs ? 'Crear' : 'Create'}
                </button>
              </div>
            ) : (
              <select
                id="upload-project-select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                disabled={isBusy}
                className="w-full min-h-[42px] rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm sm:text-base text-[#0f172a] focus:border-[#0d9488] focus:outline-none focus:ring-2 focus:ring-[#0d9488]/20"
              >
                {projects.length === 0 ? (
                  <option value="">
                    {isEs ? 'Mis Planos (se creará automáticamente)' : 'My Plans (auto-created)'}
                  </option>
                ) : (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))
                )}
              </select>
            )}
          </div>

          {/* Step 3: Single-Sheet Title + Trade Tag (hidden when Auto-Detect checklist is active) */}
          {!autoDetectMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="custom-deck-title"
                  className="font-mono-tech text-sm font-bold text-[#0f172a]"
                >
                  {isEs ? 'Título del plano' : 'Sheet Title'}
                </label>
                <input
                  id="custom-deck-title"
                  type="text"
                  value={deckTitle}
                  onChange={(e) => setDeckTitle(e.target.value)}
                  placeholder="Ej. McDougall S-1 Footing"
                  disabled={isBusy}
                  className="w-full min-h-[42px] rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm sm:text-base text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#0284c7] focus:outline-none focus:ring-2 focus:ring-[#0284c7]/20"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block font-mono-tech text-sm font-bold text-[#0f172a]">
                  Especialidad (Trade)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {TRADE_TAGS.map((tag) => {
                    const active = trade === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        disabled={isBusy}
                        onClick={() => setTrade(tag)}
                        className={`min-h-[38px] px-2.5 rounded-md border font-mono-tech text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                          active
                            ? 'border-[#0f172a] bg-[#0f172a] text-white'
                            : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0284c7] hover:text-[#0f172a]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm font-medium text-[#b91c1c] leading-snug"
            >
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 flex items-center justify-between gap-2 shrink-0">
          {batchRunning ? (
            <button
              type="button"
              onClick={handleCancelBatch}
              className="min-h-[44px] px-3.5 rounded-md border border-[#f87171] bg-[#fef2f2] text-sm sm:text-base font-semibold text-[#b91c1c] hover:bg-[#fee2e2] transition whitespace-nowrap"
            >
              {isEs ? 'Cancelar lote' : 'Cancel batch'}
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="min-h-[44px] px-3.5 rounded-md border border-[#cbd5e1] bg-white text-sm sm:text-base font-semibold text-[#334155] hover:bg-[#f1f5f9] disabled:opacity-40 transition whitespace-nowrap"
            >
              {isEs ? 'Cancelar' : 'Cancel'}
            </button>
          )}

          {autoDetectMode ? (
            <button
              type="button"
              disabled={
                batchRunning ||
                detectingDetails ||
                renderingFile ||
                !sourceImageUrl ||
                checkedCount === 0
              }
              onClick={() => void handleStartBatchScan()}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-md bg-[#0d9488] text-white text-sm sm:text-base font-semibold hover:bg-[#0f766e] disabled:opacity-45 active:scale-[0.98] transition whitespace-nowrap"
            >
              {batchRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>
                    {batchProgress
                      ? isEs
                        ? `Escaneando ${batchProgress.current}/${batchProgress.total}...`
                        : `Scanning ${batchProgress.current}/${batchProgress.total}...`
                      : isEs
                        ? 'Escaneando...'
                        : 'Scanning...'}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isEs
                      ? checkedCount === 1
                        ? 'Escanear 1 detalle'
                        : `Escanear ${checkedCount} detalles`
                      : checkedCount === 1
                        ? 'Scan 1 detail'
                        : `Scan ${checkedCount} details`}
                  </span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy || renderingFile || !sourceImageUrl}
              onClick={handleScanAndCreate}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-md bg-[#0284c7] text-white text-sm sm:text-base font-semibold hover:bg-[#0369a1] disabled:opacity-45 active:scale-[0.98] transition whitespace-nowrap"
            >
              {scanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{isEs ? 'Escaneando notas...' : 'Scanning callouts...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>{isEs ? 'Escanear y crear plano' : 'Scan & create sheet'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
