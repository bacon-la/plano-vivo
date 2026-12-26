import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-md bg-[#0f172a] text-white text-xs font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284c7]"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Instalar</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-md border border-[#cbd5e1] bg-white text-[#334155] text-xs font-medium hover:border-[#0284c7] hover:text-[#0f172a] transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284c7]"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Instalar</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h2 id="ios-install-title" className="text-base font-semibold text-[#0f172a]">
                  Instalar PlanoVivo en iOS
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar"
                  className="min-h-[40px] min-w-[40px] -mt-2 -mr-2 flex items-center justify-center rounded-md text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-sm text-[#334155]">
                <li className="flex items-start gap-2">
                  <span className="font-mono-tech text-[#0284c7] font-bold">1.</span>
                  <span>
                    Toca el botón{' '}
                    <strong className="text-[#0f172a] inline-flex items-center gap-1">
                      Compartir <Share className="w-3.5 h-3.5 inline" />
                    </strong>{' '}
                    en la barra de Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono-tech text-[#0284c7] font-bold">2.</span>
                  <span>
                    Desliza hacia abajo y selecciona{' '}
                    <strong className="text-[#0f172a]">Agregar a inicio</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-md bg-[#0f172a] text-white text-sm font-semibold hover:bg-[#1e293b] transition"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-md border border-[#f59e0b] bg-[#fffbeb] px-3 py-1.5 text-xs font-medium text-[#92400e] shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#d97706]" aria-hidden="true" />
      <span>Modo sin conexión — Planos guardados localmente</span>
    </div>
  );
};
