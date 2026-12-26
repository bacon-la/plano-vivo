import React, { useEffect, useState } from 'react';
import { Check, ExternalLink, Eye, EyeOff, KeyRound, Trash2, X } from 'lucide-react';
import {
  clearStoredApiKey,
  getStoredApiKey,
  saveStoredApiKey,
} from '../services/planScanner';

interface SettingsModalProps {
  onClose: () => void;
  onKeyChanged?: (hasKey: boolean) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose, onKeyChanged }) => {
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const hasExisting = getStoredApiKey().length > 0;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = apiKey.trim();
    saveStoredApiKey(cleaned);
    onKeyChanged?.(cleaned.length > 0);
    setSavedNotice(
      cleaned.length > 0 ? 'Clave guardada localmente en este dispositivo.' : 'Clave eliminada.'
    );
  };

  const handleClear = () => {
    clearStoredApiKey();
    setApiKey('');
    onKeyChanged?.(false);
    setSavedNotice('Clave eliminada de este navegador.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-xl sm:rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CAD Title-Block Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 sm:px-5 shrink-0">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0284c7] shrink-0" aria-hidden="true" />
            <h2
              id="settings-modal-title"
              className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f172a]"
            >
              Ajustes · Escáner IA (BYOK)
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#475569] hover:bg-[#e2e8f0] hover:text-[#0f172a] transition"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-4">
          <div className="space-y-1.5">
            <p className="text-sm text-[#334155] leading-relaxed">
              Para escanear tus propios planos PDF o capturas en{' '}
              <strong className="text-[#0f172a]">Subir Plano</strong>, pega tu propia clave API
              gratuita de Google AI Studio (Gemini).
            </p>
            <p className="text-xs text-[#64748b] leading-relaxed">
              Tu clave se guarda únicamente en{' '}
              <code className="font-mono-tech text-[#0f172a]">localStorage</code> de este navegador
              y solo se usa al escanear un plano nuevo. Una vez escaneado, el plano funciona 100%
              sin conexión desde IndexedDB.
            </p>
          </div>

          <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-3 text-xs text-[#334155] space-y-1.5">
            <p className="font-mono-tech font-bold text-[#0f172a]">
              ¿Cómo obtener una clave gratuita?
            </p>
            <p className="leading-relaxed">
              Abre Google AI Studio, inicia sesión con tu cuenta de Google y genera una API key
              gratuita en segundos:
            </p>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-mono-tech font-bold text-[#0284c7] hover:underline pt-0.5"
            >
              <span>aistudio.google.com/apikey</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="gemini-api-key-input"
                className="font-mono-tech text-xs font-bold text-[#0f172a]"
              >
                Gemini API Key
              </label>
              <span className="font-mono-tech text-[11px] text-[#64748b]">
                {hasExisting ? 'Configurada' : 'Sin clave'}
              </span>
            </div>

            <div className="relative flex items-center">
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setSavedNotice(null);
                }}
                placeholder="AIzaSy..."
                autoComplete="off"
                spellCheck={false}
                className="w-full min-h-[44px] rounded-md border border-[#cbd5e1] bg-white pl-3 pr-11 py-2 font-mono-tech text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#0284c7] focus:outline-none focus:ring-2 focus:ring-[#0284c7]/20"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Ocultar clave' : 'Mostrar clave'}
                className="absolute right-1 min-h-[38px] min-w-[38px] flex items-center justify-center rounded text-[#64748b] hover:text-[#0f172a] transition"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {savedNotice && (
            <p
              role="status"
              className="flex items-center gap-1.5 text-xs font-medium text-[#0284c7]"
            >
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{savedNotice}</span>
            </p>
          )}

          {/* Actions */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0]">
            <button
              type="button"
              onClick={handleClear}
              disabled={!apiKey && !hasExisting}
              className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#fecaca] bg-white text-[#dc2626] text-xs font-semibold hover:bg-[#fef2f2] disabled:opacity-40 disabled:hover:bg-white transition whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Borrar clave</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-md border border-[#cbd5e1] bg-white text-[#334155] text-xs font-semibold hover:bg-[#f8fafc] transition whitespace-nowrap"
              >
                Cerrar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-md bg-[#0f172a] text-white text-xs font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap"
              >
                Guardar clave
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
