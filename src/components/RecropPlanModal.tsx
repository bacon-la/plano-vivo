import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crop,
  KeyRound,
  Loader2,
  Maximize,
  Sparkles,
  X,
} from 'lucide-react';
import type { InterfaceLang } from '../data/blueprints';
import { hasStoredApiKey, scanPlanImage } from '../services/planScanner';
import { saveCustomPlan, type CustomPlanDeck } from '../utils/customPlansDb';
import {
  cropImageDataUrl,
  isFullPageCrop,
  MAX_OUTPUT_EDGE,
  MIN_CROP_FRAC,
  remapCalloutsForCrop,
  type CropRect,
} from '../utils/cropUtils';
import { ZoomableCropper } from './ZoomableCropper';

interface RecropPlanModalProps {
  plan: CustomPlanDeck;
  hasApiKey: boolean;
  interfaceLang: InterfaceLang;
  onOpenSettings: () => void;
  onPlanUpdated: (updated: CustomPlanDeck) => void;
  onClose: () => void;
}

export const RecropPlanModal: React.FC<RecropPlanModalProps> = ({
  plan,
  hasApiKey,
  interfaceLang,
  onOpenSettings,
  onPlanUpdated,
  onClose,
}) => {
  const isEs = interfaceLang === 'es';
  const [crop, setCrop] = useState<CropRect>({ x: 0.06, y: 0.06, w: 0.88, h: 0.88 });
  const [busyMode, setBusyMode] = useState<'save' | 'rescan' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const busy = busyMode !== null;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [busy, onClose]);

  const remapPreview = useMemo(
    () => remapCalloutsForCrop(plan.callouts, crop),
    [plan.callouts, crop]
  );

  const isFullPage = isFullPageCrop(crop);
  const keyReady = hasApiKey || hasStoredApiKey();

  const handleSaveCropOnly = async () => {
    setErrorMsg(null);
    if (remapPreview.keptCount === 0 && plan.callouts.length > 0) {
      setErrorMsg(
        isEs
          ? 'Ninguna etiqueta existente queda dentro del recorte. Ajusta el marco o usa "Recortar y re-escanear con IA".'
          : 'No existing callouts fall inside this crop. Adjust the frame or use "Crop & Re-Scan with AI".'
      );
      return;
    }

    setBusyMode('save');
    try {
      const cropped = await cropImageDataUrl(plan.imageDataUrl, crop, MAX_OUTPUT_EDGE);
      const { remapped } = remapCalloutsForCrop(plan.callouts, crop);
      const updated: CustomPlanDeck = {
        ...plan,
        imageDataUrl: cropped.dataUrl,
        imageWidth: cropped.width,
        imageHeight: cropped.height,
        callouts: remapped,
      };
      await saveCustomPlan(updated);
      onPlanUpdated(updated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEs
            ? 'No se pudo guardar el recorte.'
            : 'Could not save the cropped plan.'
      );
    } finally {
      setBusyMode(null);
    }
  };

  const handleCropAndRescan = async () => {
    setErrorMsg(null);
    if (!keyReady) {
      setErrorMsg(
        isEs
          ? 'Configura tu clave API de Gemini en Ajustes (⚙️) para re-escanear con IA.'
          : 'Add your Gemini API key in Settings (⚙️) to re-scan with AI.'
      );
      return;
    }

    setBusyMode('rescan');
    try {
      const cropped = await cropImageDataUrl(plan.imageDataUrl, crop, MAX_OUTPUT_EDGE);
      const freshCallouts = await scanPlanImage(cropped.dataUrl, plan.trade);
      const updated: CustomPlanDeck = {
        ...plan,
        imageDataUrl: cropped.dataUrl,
        imageWidth: cropped.width,
        imageHeight: cropped.height,
        callouts: freshCallouts,
      };
      await saveCustomPlan(updated);
      onPlanUpdated(updated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message === 'NO_API_KEY'
            ? isEs
              ? 'Configura tu clave API de Gemini en Ajustes (⚙️) antes de re-escanear.'
              : 'Configure your Gemini API key in Settings (⚙️) before re-scanning.'
            : err.message
          : isEs
            ? 'Error al re-escanear el detalle.'
            : 'Failed to re-scan the cropped detail.'
      );
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recrop-plan-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[94dvh] flex flex-col rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Crop className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="recrop-plan-title"
                className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a] truncate"
              >
                {isEs ? 'Recortar plano guardado' : 'Re-Crop Saved Plan'}
              </h2>
              <p className="text-xs sm:text-sm text-[#334155] truncate">
                {plan.sheetCode} · {plan.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={isEs ? 'Cerrar' : 'Close'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#334155] hover:bg-[#e2e8f0] hover:text-[#0f172a] disabled:opacity-40 transition shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 sm:px-4 space-y-2.5">
          {/* Quick Frame Controls + Live Callout Keep Counter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono-tech text-xs sm:text-sm font-bold ${
                remapPreview.keptCount === 0 && plan.callouts.length > 0
                  ? 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]'
                  : 'border-[#bbf7d0] bg-[#ecfdf5] text-[#065f46]'
              }`}
            >
              {remapPreview.keptCount === 0 && plan.callouts.length > 0 ? (
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isEs
                  ? `${remapPreview.keptCount} de ${plan.callouts.length} etiquetas se conservan`
                  : `${remapPreview.keptCount} of ${plan.callouts.length} callouts kept`}
                {remapPreview.droppedCount > 0 &&
                  (isEs
                    ? ` (${remapPreview.droppedCount} fuera)`
                    : ` (${remapPreview.droppedCount} outside)`)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setCrop({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 })}
                className={`min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-md border text-sm font-medium transition ${
                  !isFullPage
                    ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f766e]'
                    : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8]'
                }`}
              >
                <Crop className="w-4 h-4" aria-hidden="true" />
                <span>{isEs ? 'Detalle' : 'Detail'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setCrop({ x: 0, y: 0, w: 1, h: 1 })}
                className={`min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-md border text-sm font-medium transition ${
                  isFullPage
                    ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f766e]'
                    : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8]'
                }`}
              >
                <Maximize className="w-4 h-4" aria-hidden="true" />
                <span>{isEs ? 'Completo' : 'Full'}</span>
              </button>
            </div>
          </div>

          {/* Zoomable Teal-Corner Cropper with Existing Callout Outlines */}
          <ZoomableCropper
            imageUrl={plan.imageDataUrl}
            crop={crop}
            onChangeCrop={setCrop}
            minCropFrac={MIN_CROP_FRAC}
            disabled={busy}
            interfaceLang={interfaceLang}
            previewCallouts={plan.callouts}
          />

          <p className="text-xs sm:text-sm text-[#334155] leading-snug">
            {isEs
              ? 'Las etiquetas en verde se reajustan automáticamente al nuevo recorte sin gastar llamadas API. Las rojas fuera del marco se omitirán.'
              : 'Green callouts remap automatically to the new crop with zero API calls. Red callouts outside the frame will be dropped.'}
          </p>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm font-medium text-[#b91c1c] flex flex-wrap items-center justify-between gap-2 leading-snug"
            >
              <span>{errorMsg}</span>
              {!keyReady && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0f172a] px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#1e293b]"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isEs ? 'Ajustes' : 'Settings'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions: Zero-API Save Crop + Optional Re-Scan with AI */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[42px] px-3.5 rounded-md border border-[#cbd5e1] bg-white text-sm sm:text-base font-semibold text-[#334155] hover:bg-[#f1f5f9] disabled:opacity-40 transition whitespace-nowrap"
          >
            {isEs ? 'Cancelar' : 'Cancel'}
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCropAndRescan()}
              className="min-h-[42px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#0284c7] bg-[#f0f9ff] text-[#0369a1] text-sm sm:text-base font-semibold hover:bg-[#e0f2fe] disabled:opacity-45 active:scale-[0.98] transition whitespace-nowrap"
            >
              {busyMode === 'rescan' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{isEs ? 'Re-escaneando...' : 'Re-scanning...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>{isEs ? 'Recortar y re-escanear IA' : 'Crop & Re-Scan with AI'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={busy || (remapPreview.keptCount === 0 && plan.callouts.length > 0)}
              onClick={() => void handleSaveCropOnly()}
              className="min-h-[42px] px-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0d9488] text-white text-sm sm:text-base font-bold hover:bg-[#0f766e] disabled:opacity-45 active:scale-[0.98] transition whitespace-nowrap shadow-xs"
            >
              {busyMode === 'save' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{isEs ? 'Guardando...' : 'Saving...'}</span>
                </>
              ) : (
                <>
                  <Crop className="w-4 h-4" aria-hidden="true" />
                  <span>{isEs ? 'Guardar recorte' : 'Save Crop'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
