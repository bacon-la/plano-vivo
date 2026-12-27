import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crop,
  FileText,
  FileUp,
  FolderPlus,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Maximize,
  Sparkles,
  X,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { TRADE_TAGS, type InterfaceLang, type TradeTag } from '../data/blueprints';
import { hasStoredApiKey, scanPlanImage } from '../services/planScanner';
import {
  ensureDefaultCustomProject,
  saveCustomPlan,
  type CustomPlanDeck,
  type UserProject,
} from '../utils/customPlansDb';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface UploadPlanModalProps {
  hasApiKey: boolean;
  projects: UserProject[];
  defaultProjectId: string | null;
  interfaceLang: InterfaceLang;
  initialFile?: File | null;
  onCreateProject: (name: string) => Promise<UserProject>;
  onOpenSettings: () => void;
  onPlanCreated: (plan: CustomPlanDeck, ensuredProject?: UserProject) => void;
  onClose: () => void;
}

interface CropRect {
  /** Normalized 0..1 coordinates relative to the full source page/image */
  x: number;
  y: number;
  w: number;
  h: number;
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

const MIN_CROP_FRAC = 0.08;
const MAX_OUTPUT_EDGE = 1600;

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
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    handle: DragHandle;
    pointerId: number;
    startX: number;
    startY: number;
    startCrop: CropRect;
    stageWidth: number;
    stageHeight: number;
  } | null>(null);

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
      if (e.key === 'Escape' && !scanning) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, scanning]);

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
      const longest = Math.max(baseViewport.width, baseViewport.height);
      const scale = Math.min(3.0, Math.max(1.2, 2000 / longest));
      const viewport = page.getViewport({ scale });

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

  const loadFile = useCallback(
    async (file: File) => {
      setErrorMsg(null);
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
    [renderPdfPage]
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
    if (!doc || nextPage < 1 || nextPage > pdfPageCount || renderingFile) return;
    setPdfPageNum(nextPage);
    await renderPdfPage(doc, nextPage);
  };

  // Interactive draggable & resizable cropper pointer logic
  const startCropDrag = (e: React.PointerEvent, handle: DragHandle) => {
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      stageWidth: rect.width,
      stageHeight: rect.height,
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = (e.clientX - drag.startX) / drag.stageWidth;
    const dy = (e.clientY - drag.startY) / drag.stageHeight;
    const sc = drag.startCrop;

    if (drag.handle === 'move') {
      const nx = Math.max(0, Math.min(1 - sc.w, sc.x + dx));
      const ny = Math.max(0, Math.min(1 - sc.h, sc.y + dy));
      setCrop({ x: nx, y: ny, w: sc.w, h: sc.h });
      return;
    }

    let left = sc.x;
    let top = sc.y;
    let right = sc.x + sc.w;
    let bottom = sc.y + sc.h;

    if (drag.handle === 'nw' || drag.handle === 'sw') {
      left = Math.max(0, Math.min(right - MIN_CROP_FRAC, sc.x + dx));
    }
    if (drag.handle === 'ne' || drag.handle === 'se') {
      right = Math.min(1, Math.max(left + MIN_CROP_FRAC, sc.x + sc.w + dx));
    }
    if (drag.handle === 'nw' || drag.handle === 'ne') {
      top = Math.max(0, Math.min(bottom - MIN_CROP_FRAC, sc.y + dy));
    }
    if (drag.handle === 'sw' || drag.handle === 'se') {
      bottom = Math.min(1, Math.max(top + MIN_CROP_FRAC, sc.y + sc.h + dy));
    }

    setCrop({
      x: left,
      y: top,
      w: right - left,
      h: bottom - top,
    });
  };

  const endCropDrag = (e: React.PointerEvent) => {
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleUseFullPage = () => {
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
  };

  const handleResetDetailCrop = () => {
    setCrop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  };

  const isFullPage = crop.x <= 0.005 && crop.y <= 0.005 && crop.w >= 0.99 && crop.h >= 0.99;

  const generateCroppedImage = useCallback(async (): Promise<{
    dataUrl: string;
    width: number;
    height: number;
  }> => {
    if (!sourceImageUrl || !sourceDims) {
      throw new Error('Primero sube un plano PDF o imagen.');
    }

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo procesar la imagen del plano.'));
      el.src = sourceImageUrl;
    });

    const sx = Math.round(crop.x * img.naturalWidth);
    const sy = Math.round(crop.y * img.naturalHeight);
    const sw = Math.max(16, Math.round(crop.w * img.naturalWidth));
    const sh = Math.max(16, Math.round(crop.h * img.naturalHeight));

    const longest = Math.max(sw, sh);
    const scale = longest > MAX_OUTPUT_EDGE ? MAX_OUTPUT_EDGE / longest : 1;
    const outW = Math.max(16, Math.round(sw * scale));
    const outH = Math.max(16, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo recortar el plano.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.9),
      width: outW,
      height: outH,
    };
  }, [sourceImageUrl, sourceDims, crop]);

  const handleQuickCreateProject = async () => {
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    const created = await onCreateProject(trimmed);
    setSelectedProjectId(created.id);
    setNewProjectName('');
    setCreatingNewProject(false);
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
      let targetProjectId = selectedProjectId;
      let ensuredProject: UserProject | undefined;

      if (creatingNewProject && newProjectName.trim()) {
        ensuredProject = await onCreateProject(newProjectName.trim());
        targetProjectId = ensuredProject.id;
      } else if (!targetProjectId) {
        ensuredProject = await ensureDefaultCustomProject(isEs ? 'Mis Planos' : 'My Plans');
        targetProjectId = ensuredProject.id;
      }

      const cropped = await generateCroppedImage();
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

  const keyReady = hasApiKey || hasStoredApiKey();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-plan-title"
      onClick={() => {
        if (!scanning) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[94dvh] flex flex-col rounded-t-xl sm:rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 sm:px-5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileUp className="w-4 h-4 text-[#0284c7] shrink-0" aria-hidden="true" />
            <h2
              id="upload-plan-title"
              className="font-mono-tech text-xs sm:text-sm font-bold uppercase tracking-wider text-[#0f172a] truncate"
            >
              Subir Plano · Escáner de Detalles
            </h2>
          </div>

          <button
            type="button"
            disabled={scanning}
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#475569] hover:bg-[#e2e8f0] hover:text-[#0f172a] disabled:opacity-40 transition"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
          {/* BYOK API Key Reminder if missing */}
          {!keyReady && (
            <div className="rounded-md border border-[#f59e0b] bg-[#fffbeb] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-[#92400e] space-y-0.5">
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
                className="min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0f172a] text-white text-xs font-semibold hover:bg-[#1e293b] transition whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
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
              <div className="w-full min-h-[190px] cad-paper-bg rounded-md border-2 border-dashed border-[#94a3b8] p-6 flex flex-col items-center justify-center gap-2.5 text-center">
                <Loader2 className="w-7 h-7 text-[#0d9488] animate-spin" aria-hidden="true" />
                <p className="font-mono-tech text-xs font-bold text-[#0f172a]">
                  Renderizando plano...
                </p>
              </div>
            ) : (
              <div className="w-full cad-paper-bg rounded-md border border-[#cbd5e1] p-4 sm:p-5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Button 1: Strictly image/* -> Android Native Photo Picker / Google Photos */}
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={renderingFile}
                    className="group min-h-[124px] rounded-md border-2 border-[#0d9488] bg-white hover:bg-[#f0fdfa] p-4 flex flex-col items-center justify-center gap-2 text-center active:scale-[0.99] transition shadow-xs"
                  >
                    <div className="w-11 h-11 rounded-md border border-[#99f6e4] bg-[#f0fdfa] flex items-center justify-center text-[#0d9488] group-hover:bg-[#ccfbf1] transition">
                      <ImageIcon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-mono-tech text-xs sm:text-sm font-bold text-[#0f172a]">
                        From Photos / Gallery
                      </p>
                      <p className="text-[11px] text-[#475569] leading-snug">
                        Screenshots, camera photos &amp; Google Photos
                      </p>
                    </div>
                  </button>

                  {/* Button 2: Strictly application/pdf -> Device File Browser for PDF Plan Sets */}
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    disabled={renderingFile}
                    className="group min-h-[124px] rounded-md border-2 border-[#cbd5e1] bg-white hover:border-[#0284c7] hover:bg-[#f0f9ff] p-4 flex flex-col items-center justify-center gap-2 text-center active:scale-[0.99] transition shadow-xs"
                  >
                    <div className="w-11 h-11 rounded-md border border-[#bae6fd] bg-[#f0f9ff] flex items-center justify-center text-[#0284c7] group-hover:bg-[#e0f2fe] transition">
                      <FileText className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-mono-tech text-xs sm:text-sm font-bold text-[#0f172a]">
                        From PDF Plan Set
                      </p>
                      <p className="text-[11px] text-[#475569] leading-snug">
                        Single or multi-page PDF construction sheets
                      </p>
                    </div>
                  </button>
                </div>

                <p className="text-center text-[11px] text-[#64748b]">
                  Crop a single detail after loading for the cleanest auto-masks.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-2.5">
              {/* Top Controls Bar above Cropper */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    disabled={scanning || renderingFile}
                    onClick={() => photoInputRef.current?.click()}
                    className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#334155] hover:border-[#0d9488] hover:text-[#0f172a] transition whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#0d9488]" aria-hidden="true" />
                    <span>Photo</span>
                  </button>
                  <button
                    type="button"
                    disabled={scanning || renderingFile}
                    onClick={() => pdfInputRef.current?.click()}
                    className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#334155] hover:border-[#0284c7] hover:text-[#0f172a] transition whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0284c7]" aria-hidden="true" />
                    <span>PDF</span>
                  </button>

                  {pdfPageCount > 1 && (
                    <div className="flex items-center gap-1 rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-0.5">
                      <button
                        type="button"
                        disabled={pdfPageNum <= 1 || renderingFile || scanning}
                        onClick={() => handleChangePdfPage(pdfPageNum - 1)}
                        aria-label="Página anterior"
                        className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded text-[#334155] hover:bg-white disabled:opacity-35 transition"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <span className="font-mono-tech text-[11px] font-bold text-[#0f172a] px-1.5 whitespace-nowrap">
                        Pág {pdfPageNum}/{pdfPageCount}
                      </span>
                      <button
                        type="button"
                        disabled={pdfPageNum >= pdfPageCount || renderingFile || scanning}
                        onClick={() => handleChangePdfPage(pdfPageNum + 1)}
                        aria-label="Página siguiente"
                        className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded text-[#334155] hover:bg-white disabled:opacity-35 transition"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={handleResetDetailCrop}
                    className={`min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-md border text-xs font-medium transition whitespace-nowrap ${
                      !isFullPage
                        ? 'border-[#0284c7] bg-[#e0f2fe] text-[#0369a1]'
                        : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8]'
                    }`}
                  >
                    <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Recortar detalle</span>
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={handleUseFullPage}
                    className={`min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-md border text-xs font-medium transition whitespace-nowrap ${
                      isFullPage
                        ? 'border-[#0284c7] bg-[#e0f2fe] text-[#0369a1]'
                        : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8]'
                    }`}
                  >
                    <Maximize className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Usar página completa</span>
                  </button>
                </div>
              </div>

              {/* Interactive Detail Cropper Surface */}
              <div className="w-full rounded-md border border-[#cbd5e1] bg-[#f1f5f9] p-2 sm:p-3 flex items-center justify-center overflow-hidden">
                {renderingFile ? (
                  <div className="h-56 flex flex-col items-center justify-center gap-2 text-[#334155]">
                    <Loader2 className="w-6 h-6 text-[#0284c7] animate-spin" aria-hidden="true" />
                    <span className="font-mono-tech text-xs">Cargando página {pdfPageNum}...</span>
                  </div>
                ) : (
                  <div
                    ref={stageRef}
                    onPointerMove={handleCropPointerMove}
                    onPointerUp={endCropDrag}
                    onPointerCancel={endCropDrag}
                    style={{ touchAction: 'none' }}
                    className="relative inline-block select-none leading-none shadow-sm border border-[#cbd5e1] bg-white"
                  >
                    <img
                      src={sourceImageUrl}
                      alt="Vista previa del plano subido"
                      draggable={false}
                      className="block max-h-[38vh] sm:max-h-[42vh] max-w-full w-auto h-auto pointer-events-none select-none"
                    />

                    {/* Dimmed outside regions around the crop rectangle */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 right-0 top-0 bg-[#0f172a]/45"
                      style={{ height: `${crop.y * 100}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 right-0 bottom-0 bg-[#0f172a]/45"
                      style={{ height: `${(1 - (crop.y + crop.h)) * 100}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 bg-[#0f172a]/45"
                      style={{
                        top: `${crop.y * 100}%`,
                        height: `${crop.h * 100}%`,
                        width: `${crop.x * 100}%`,
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute right-0 bg-[#0f172a]/45"
                      style={{
                        top: `${crop.y * 100}%`,
                        height: `${crop.h * 100}%`,
                        width: `${(1 - (crop.x + crop.w)) * 100}%`,
                      }}
                    />

                    {/* Draggable & Resizable Crop Box */}
                    <div
                      onPointerDown={(e) => startCropDrag(e, 'move')}
                      className="absolute border-2 border-[#0284c7] cursor-move shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
                      style={{
                        left: `${crop.x * 100}%`,
                        top: `${crop.y * 100}%`,
                        width: `${crop.w * 100}%`,
                        height: `${crop.h * 100}%`,
                      }}
                    >
                      {/* Subtle architectural rule-of-thirds guides */}
                      <div className="pointer-events-none absolute inset-0 border border-dashed border-white/70" />

                      {/* Corner Resize Handles (generous 32px touch pads) */}
                      {(
                        [
                          { key: 'nw', pos: '-top-3 -left-3 cursor-nwse-resize' },
                          { key: 'ne', pos: '-top-3 -right-3 cursor-nesw-resize' },
                          { key: 'sw', pos: '-bottom-3 -left-3 cursor-nesw-resize' },
                          { key: 'se', pos: '-bottom-3 -right-3 cursor-nwse-resize' },
                        ] as const
                      ).map((h) => (
                        <div
                          key={h.key}
                          onPointerDown={(e) => startCropDrag(e, h.key)}
                          className={`absolute ${h.pos} w-7 h-7 flex items-center justify-center`}
                        >
                          <span className="w-3.5 h-3.5 rounded-[2px] bg-white border-2 border-[#0d9488] shadow-xs" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-[#64748b] font-mono-tech">
                Drag the teal corners over a single detail for cleaner auto-masks.
              </p>
            </div>
          )}

          {/* Step 2: Project Selector (defaults to active custom project or quick-create) */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="upload-project-select"
                className="font-mono-tech text-xs font-bold text-[#0f172a]"
              >
                {isEs ? 'Proyecto destino' : 'Project'}
              </label>
              <button
                type="button"
                disabled={scanning}
                onClick={() => setCreatingNewProject((prev) => !prev)}
                className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-bold text-[#0d9488] hover:text-[#0f766e] disabled:opacity-40 transition"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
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
                  disabled={scanning}
                  className="flex-1 min-h-[42px] rounded-md border border-[#0d9488] bg-white px-3 py-2 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#0d9488]/20"
                />
                <button
                  type="button"
                  disabled={scanning || !newProjectName.trim()}
                  onClick={() => void handleQuickCreateProject()}
                  className="min-h-[42px] px-3.5 rounded-md bg-[#0d9488] text-white text-xs font-semibold hover:bg-[#0f766e] disabled:opacity-40 transition whitespace-nowrap"
                >
                  {isEs ? 'Crear' : 'Create'}
                </button>
              </div>
            ) : (
              <select
                id="upload-project-select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                disabled={scanning}
                className="w-full min-h-[42px] rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#0f172a] focus:border-[#0d9488] focus:outline-none focus:ring-2 focus:ring-[#0d9488]/20"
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

          {/* Step 3: Deck Title + Trade Tag */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="custom-deck-title"
                className="font-mono-tech text-xs font-bold text-[#0f172a]"
              >
                {isEs ? 'Título del plano' : 'Sheet Title'}
              </label>
              <input
                id="custom-deck-title"
                type="text"
                value={deckTitle}
                onChange={(e) => setDeckTitle(e.target.value)}
                placeholder="Ej. McDougall S-1 Footing"
                disabled={scanning}
                className="w-full min-h-[42px] rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#0284c7] focus:outline-none focus:ring-2 focus:ring-[#0284c7]/20"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block font-mono-tech text-xs font-bold text-[#0f172a]">
                Especialidad (Trade)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {TRADE_TAGS.map((tag) => {
                  const active = trade === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      disabled={scanning}
                      onClick={() => setTrade(tag)}
                      className={`min-h-[36px] px-2.5 rounded-md border font-mono-tech text-[11px] font-bold transition whitespace-nowrap ${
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

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]"
            >
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 sm:px-5 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={scanning}
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-md border border-[#cbd5e1] bg-white text-xs sm:text-sm font-semibold text-[#334155] hover:bg-[#f1f5f9] disabled:opacity-40 transition whitespace-nowrap"
          >
            Cancelar
          </button>

          <button
            type="button"
            disabled={scanning || renderingFile || !sourceImageUrl}
            onClick={handleScanAndCreate}
            className="min-h-[44px] px-5 inline-flex items-center justify-center gap-2 rounded-md bg-[#0284c7] text-white text-xs sm:text-sm font-semibold hover:bg-[#0369a1] disabled:opacity-45 active:scale-[0.98] transition whitespace-nowrap"
          >
            {scanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Escaneando notas...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Escanear y crear plano</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
