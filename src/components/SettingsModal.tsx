import React, { useEffect, useState } from 'react';
import {
  BookText,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  KeyRound,
  Languages,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  REGION_META,
  type BilingualQuizStyle,
  type DefinitionLang,
  type LearningDirection,
  type ProficiencyLevel,
  type RegionCode,
} from '../data/blueprints';
import {
  clearStoredApiKey,
  getStoredApiKey,
  saveStoredApiKey,
} from '../services/planScanner';
import { getUiCopy } from '../utils/i18n';

interface SettingsModalProps {
  direction: LearningDirection;
  proficiency: ProficiencyLevel;
  bilingualQuizStyle: BilingualQuizStyle;
  region: RegionCode;
  definitionLang: DefinitionLang;
  autoReadDefinitions: boolean;
  onChangeDirection: (direction: LearningDirection) => void;
  onChangeProficiency: (level: ProficiencyLevel) => void;
  onChangeBilingualQuizStyle: (style: BilingualQuizStyle) => void;
  onChangeRegion: (region: RegionCode) => void;
  onChangeDefinitionLang: (lang: DefinitionLang) => void;
  onChangeAutoReadDefinitions: (enabled: boolean) => void;
  onClose: () => void;
  onKeyChanged?: (hasKey: boolean) => void;
}

interface ProficiencyOptionMeta {
  id: ProficiencyLevel;
  labelEn: string;
  labelEs: string;
  descEn: string;
  descEs: string;
}

const PROFICIENCY_OPTIONS_EN_ES: ProficiencyOptionMeta[] = [
  {
    id: 'beginner',
    labelEn: 'Beginner',
    labelEs: 'Principiante',
    descEn: 'English menus, buttons, feedback & definitions — only quizzed terms in Spanish.',
    descEs: 'Menús, botones y definiciones en inglés — solo los términos del plano en español.',
  },
  {
    id: 'intermediate',
    labelEn: 'Intermediate',
    labelEs: 'Intermedio',
    descEn: 'Spanish prompts & definitions (with 1-tap English peek); English menus & settings.',
    descEs: 'Indicaciones y definiciones en español (con vista rápida en inglés); menús en inglés.',
  },
  {
    id: 'advanced',
    labelEn: 'Advanced',
    labelEs: 'Avanzado',
    descEn: 'Full Spanish immersion across the UI, prompts, and definitions.',
    descEs: 'Inmersión total en español en interfaz, indicaciones y definiciones.',
  },
];

const PROFICIENCY_OPTIONS_ES_EN: ProficiencyOptionMeta[] = [
  {
    id: 'beginner',
    labelEn: 'Beginner',
    labelEs: 'Principiante',
    descEn: 'Spanish menus, buttons, feedback & definitions — only quizzed terms in English.',
    descEs: 'Menús, botones, comentarios y definiciones en español — solo los términos del plano en inglés.',
  },
  {
    id: 'intermediate',
    labelEn: 'Intermediate',
    labelEs: 'Intermedio',
    descEn: 'English prompts & definitions (with 1-tap Spanish peek); Spanish menus & settings.',
    descEs: 'Indicaciones y definiciones en inglés (con vista rápida en español); menús y ajustes en español.',
  },
  {
    id: 'advanced',
    labelEn: 'Advanced',
    labelEs: 'Avanzado',
    descEn: 'Full English immersion across the UI, prompts, and definitions.',
    descEs: 'Inmersión total en inglés en interfaz, indicaciones y definiciones.',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  direction,
  proficiency,
  bilingualQuizStyle,
  region,
  definitionLang,
  autoReadDefinitions,
  onChangeDirection,
  onChangeProficiency,
  onChangeBilingualQuizStyle,
  onChangeRegion,
  onChangeDefinitionLang,
  onChangeAutoReadDefinitions,
  onClose,
  onKeyChanged,
}) => {
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  // API key instructions automatically match the user's native language (EN for EN->ES, ES for ES->EN)
  const [apiHelpLang, setApiHelpLang] = useState<'en' | 'es'>(() =>
    direction === 'es-en' ? 'es' : 'en'
  );

  useEffect(() => {
    setApiHelpLang(direction === 'es-en' ? 'es' : 'en');
  }, [direction]);

  const isEsMenu = getUiCopy(proficiency, direction).menuIsEs;
  const proficiencyOptions =
    direction === 'es-en' ? PROFICIENCY_OPTIONS_ES_EN : PROFICIENCY_OPTIONS_EN_ES;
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

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = apiKey.trim();
    saveStoredApiKey(cleaned);
    onKeyChanged?.(cleaned.length > 0);
    setSavedNotice(
      cleaned.length > 0
        ? apiHelpLang === 'en'
          ? 'API key saved locally in this browser.'
          : 'Clave guardada localmente en este navegador.'
        : apiHelpLang === 'en'
          ? 'API key removed.'
          : 'Clave eliminada.'
    );
  };

  const handleClearKey = () => {
    clearStoredApiKey();
    setApiKey('');
    onKeyChanged?.(false);
    setSavedNotice(
      apiHelpLang === 'en'
        ? 'API key cleared from this browser.'
        : 'Clave eliminada de este navegador.'
    );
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
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-xl sm:rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CAD Title-Block Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 sm:px-5 shrink-0">
          <h2
            id="settings-modal-title"
            className="font-mono-tech text-xs sm:text-sm font-bold uppercase tracking-wider text-[#0f172a]"
          >
            {isEsMenu ? 'Ajustes · PlanoVivo' : 'Settings · PlanoVivo'}
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEsMenu ? 'Cerrar ajustes' : 'Close settings'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#475569] hover:bg-[#e2e8f0] hover:text-[#0f172a] transition"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Consolidated Settings Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-5 space-y-5">
          {/* 0. LEARNING DIRECTION SEGMENTED TOGGLE (TOP) */}
          <section className="space-y-2">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
              <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f172a]">
                {isEsMenu ? 'Dirección de Aprendizaje' : 'Learning Direction'}
              </h3>
            </div>
            <div
              role="radiogroup"
              aria-label={isEsMenu ? 'Dirección de Aprendizaje' : 'Learning Direction'}
              className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={direction === 'en-es'}
                onClick={() => onChangeDirection('en-es')}
                className={`min-h-[54px] rounded-md px-3 py-2 text-left transition ${
                  direction === 'en-es'
                    ? 'bg-[#0d9488] text-white shadow-xs'
                    : 'bg-white text-[#334155] border border-transparent hover:border-[#cbd5e1]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono-tech text-xs font-bold tracking-tight">EN → ES</span>
                  {direction === 'en-es' && (
                    <Check className="w-3.5 h-3.5 text-white shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p
                  className={`mt-0.5 text-[11px] font-semibold leading-tight ${
                    direction === 'en-es' ? 'text-white/95' : 'text-[#0f172a]'
                  }`}
                >
                  Learn Spanish
                </p>
                <p
                  className={`text-[10px] leading-tight ${
                    direction === 'en-es' ? 'text-white/80' : 'text-[#64748b]'
                  }`}
                >
                  For English speakers
                </p>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={direction === 'es-en'}
                onClick={() => onChangeDirection('es-en')}
                className={`min-h-[54px] rounded-md px-3 py-2 text-left transition ${
                  direction === 'es-en'
                    ? 'bg-[#0d9488] text-white shadow-xs'
                    : 'bg-white text-[#334155] border border-transparent hover:border-[#cbd5e1]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono-tech text-xs font-bold tracking-tight">ES → EN</span>
                  {direction === 'es-en' && (
                    <Check className="w-3.5 h-3.5 text-white shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p
                  className={`mt-0.5 text-[11px] font-semibold leading-tight ${
                    direction === 'es-en' ? 'text-white/95' : 'text-[#0f172a]'
                  }`}
                >
                  Aprender Inglés
                </p>
                <p
                  className={`text-[10px] leading-tight ${
                    direction === 'es-en' ? 'text-white/80' : 'text-[#64748b]'
                  }`}
                >
                  Para hispanohablantes
                </p>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={direction === 'bilingual'}
                onClick={() => onChangeDirection('bilingual')}
                className={`col-span-2 min-h-[54px] rounded-md px-3 py-2 text-left transition ${
                  direction === 'bilingual'
                    ? 'bg-[#0d9488] text-white shadow-xs'
                    : 'bg-white text-[#334155] border border-transparent hover:border-[#cbd5e1]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-tech text-xs font-bold tracking-tight">
                      BILINGUAL
                    </span>
                    <span
                      className={`text-xs font-semibold truncate ${
                        direction === 'bilingual' ? 'text-white' : 'text-[#0f172a]'
                      }`}
                    >
                      Bilingual Apprentice
                    </span>
                  </div>
                  {direction === 'bilingual' && (
                    <Check className="w-3.5 h-3.5 text-white shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p
                  className={`mt-0.5 text-[11px] leading-tight ${
                    direction === 'bilingual' ? 'text-white/85' : 'text-[#64748b]'
                  }`}
                >
                  Learn trade terms in both EN &amp; ES
                </p>
              </button>
            </div>
          </section>

          {/* 1. BILINGUAL QUIZ STYLE (IN BILINGUAL) OR PROFICIENCY LEVEL (IN EN->ES / ES->EN) */}
          {direction === 'bilingual' ? (
            <section className="space-y-2 pt-3 border-t border-[#e2e8f0]">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f172a]">
                  Bilingual Apprentice Quiz Style
                </h3>
              </div>
              <div
                className="grid grid-cols-1 gap-1.5"
                role="radiogroup"
                aria-label="Bilingual Apprentice Quiz Style"
              >
                {(
                  [
                    {
                      id: 'learn',
                      label: 'Learn Mode (Default)',
                      desc: 'Shows both EN / ES trade names + plain-language function clue so you connect both terms to the drawing.',
                    },
                    {
                      id: 'function-test',
                      label: 'Test Mode (By Function)',
                      desc: 'Hides technical names and shows only the plain-language description until you confirm the part, then reveals both EN & ES terms.',
                    },
                  ] as const
                ).map((opt) => {
                  const active = bilingualQuizStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onChangeBilingualQuizStyle(opt.id)}
                      className={`w-full text-left rounded-md border px-3 py-2.5 transition ${
                        active
                          ? 'border-[#0d9488] bg-[#f0fdfa] ring-1 ring-[#0d9488]/30'
                          : 'border-[#cbd5e1] bg-white hover:border-[#94a3b8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-xs font-bold text-[#0f172a]">
                          {opt.label}
                        </span>
                        {active && (
                          <Check className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#475569] leading-snug">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className="space-y-2 pt-3 border-t border-[#e2e8f0]">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f172a]">
                  {direction === 'es-en'
                    ? isEsMenu
                      ? 'Nivel de Inglés'
                      : 'English Proficiency'
                    : isEsMenu
                      ? 'Nivel de Español'
                      : 'Spanish Proficiency'}
                </h3>
              </div>
              <div
                className="grid grid-cols-1 gap-1.5"
                role="radiogroup"
                aria-label={direction === 'es-en' ? 'English Proficiency' : 'Spanish Proficiency'}
              >
                {proficiencyOptions.map((opt) => {
                  const active = proficiency === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onChangeProficiency(opt.id)}
                      className={`w-full text-left rounded-md border px-3 py-2.5 transition ${
                        active
                          ? 'border-[#0d9488] bg-[#f0fdfa] ring-1 ring-[#0d9488]/30'
                          : 'border-[#cbd5e1] bg-white hover:border-[#94a3b8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-xs font-bold text-[#0f172a]">
                          {isEsMenu ? opt.labelEs : opt.labelEn}
                        </span>
                        {active && (
                          <Check className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#475569] leading-snug">
                        {isEsMenu ? opt.descEs : opt.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. REGIONAL VARIANT + DEFINITION LANGUAGE */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#e2e8f0]">
            {/* Regional Variant */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f172a]">
                  {isEsMenu ? 'Variante Regional (ES)' : 'Regional Variant (ES)'}
                </h3>
              </div>
              <div
                role="radiogroup"
                aria-label="Regional Variant"
                className="flex flex-col gap-1"
              >
                {(['obra', 'formal', 'espana'] as RegionCode[]).map((code) => {
                  const active = region === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onChangeRegion(code)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-md border text-left text-xs font-medium flex items-center justify-between gap-2 transition ${
                        active
                          ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f172a] font-semibold'
                          : 'border-[#cbd5e1] bg-white text-[#475569] hover:border-[#94a3b8] hover:text-[#0f172a]'
                      }`}
                    >
                      <span>{REGION_META[code].label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#0d9488]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Definition Language */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <BookText className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f172a]">
                  {isEsMenu ? 'Idioma de Definición' : 'Definition Language'}
                </h3>
              </div>
              <div
                role="radiogroup"
                aria-label="Definition Language"
                className="flex flex-col gap-1"
              >
                {(
                  [
                    { id: 'es', label: isEsMenu ? 'Español (ES)' : 'Spanish (ES)' },
                    { id: 'en', label: isEsMenu ? 'Inglés (EN)' : 'English (EN)' },
                  ] as const
                ).map((opt) => {
                  const active = definitionLang === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onChangeDefinitionLang(opt.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-md border text-left text-xs font-medium flex items-center justify-between gap-2 transition ${
                        active
                          ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f172a] font-semibold'
                          : 'border-[#cbd5e1] bg-white text-[#475569] hover:border-[#94a3b8] hover:text-[#0f172a]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#0d9488]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#64748b] leading-snug">
                {direction === 'bilingual'
                  ? 'Chooses the language for the plain-language function clue (toggle anytime in the quiz bar).'
                  : isEsMenu
                    ? 'Se ajusta automáticamente al cambiar tu nivel, o puedes elegirlo aquí.'
                    : 'Auto-adjusts with your proficiency level, or override anytime here.'}
              </p>
            </div>
          </section>

          {/* 2B. AUTO-READ DEFINITIONS TOGGLE */}
          <section className="pt-3 border-t border-[#e2e8f0]">
            <div className="flex items-center justify-between gap-3 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Volume2 className="w-4 h-4 text-[#0d9488] mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-mono-tech text-xs font-bold text-[#0f172a]">
                    {isEsMenu ? 'Leer definiciones automáticamente' : 'Auto-read definitions'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#475569] leading-snug">
                    {direction === 'bilingual'
                      ? 'Automatically speaks EN then ES trade terms (or the active function clue) without overlap.'
                      : isEsMenu
                        ? direction === 'es-en'
                          ? 'Lee en voz alta (en-US) cuando la definición está en inglés.'
                          : 'Lee en voz alta (es-MX) cuando la definición está en español.'
                        : direction === 'es-en'
                          ? 'Automatically reads definitions aloud (en-US) when shown in English.'
                          : 'Automatically reads definitions aloud (es-MX) when shown in Spanish.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={autoReadDefinitions}
                aria-label={isEsMenu ? 'Leer definiciones automáticamente' : 'Auto-read definitions'}
                onClick={() => onChangeAutoReadDefinitions(!autoReadDefinitions)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0d9488]/30 ${
                  autoReadDefinitions ? 'bg-[#0d9488]' : 'bg-[#cbd5e1]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    autoReadDefinitions ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* 3. GEMINI API KEY SETUP (MATCHES NATIVE LANGUAGE + MANUAL EN/ES TOGGLE) */}
          <form onSubmit={handleSaveKey} className="space-y-3 pt-3 border-t border-[#e2e8f0]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#0284c7] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0f172a]">
                  {apiHelpLang === 'en' ? 'Gemini API Key (Subir Plano)' : 'Clave API Gemini (Subir Plano)'}
                </h3>
              </div>

              {/* Dedicated EN / ES Toggle for API Setup Instructions */}
              <div
                role="group"
                aria-label="API instructions language"
                className="flex items-center rounded border border-[#cbd5e1] bg-[#f8fafc] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setApiHelpLang('en')}
                  className={`min-h-[26px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
                    apiHelpLang === 'en'
                      ? 'bg-[#0f172a] text-white'
                      : 'text-[#64748b] hover:text-[#0f172a]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setApiHelpLang('es')}
                  className={`min-h-[26px] px-2 rounded text-[11px] font-mono-tech font-bold transition ${
                    apiHelpLang === 'es'
                      ? 'bg-[#0f172a] text-white'
                      : 'text-[#64748b] hover:text-[#0f172a]'
                  }`}
                >
                  ES
                </button>
              </div>
            </div>

            <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-3 text-xs text-[#334155] space-y-1.5">
              {apiHelpLang === 'en' ? (
                <>
                  <p className="font-semibold text-[#0f172a]">
                    How to get a free Gemini API key:
                  </p>
                  <p className="leading-relaxed">
                    Open Google AI Studio, sign in with your Google account, and click{' '}
                    <strong className="text-[#0f172a]">Create API key</strong>. Paste it below to
                    scan your own PDF plans or detail screenshots. Your key stays strictly in this
                    browser&apos;s <code className="font-mono-tech text-[#0f172a]">localStorage</code>,
                    and scanned plans replay 100% offline.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-[#0f172a]">
                    Cómo obtener una clave gratuita de Gemini:
                  </p>
                  <p className="leading-relaxed">
                    Abre Google AI Studio, inicia sesión con tu cuenta de Google y pulsa{' '}
                    <strong className="text-[#0f172a]">Create API key</strong>. Pégala abajo para
                    escanear tus propios planos PDF o capturas. Tu clave se guarda solo en el{' '}
                    <code className="font-mono-tech text-[#0f172a]">localStorage</code> de este
                    navegador y los planos escaneados funcionan 100% sin conexión.
                  </p>
                </>
              )}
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
                  {hasExisting
                    ? apiHelpLang === 'en'
                      ? 'Saved'
                      : 'Configurada'
                    : apiHelpLang === 'en'
                      ? 'Not set'
                      : 'Sin clave'}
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
                  className="w-full min-h-[42px] rounded-md border border-[#cbd5e1] bg-white pl-3 pr-11 py-2 font-mono-tech text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#0d9488] focus:outline-none focus:ring-2 focus:ring-[#0d9488]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Hide key' : 'Show key'}
                  className="absolute right-1 min-h-[36px] min-w-[36px] flex items-center justify-center rounded text-[#64748b] hover:text-[#0f172a] transition"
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
                className="flex items-center gap-1.5 text-xs font-medium text-[#16a34a]"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{savedNotice}</span>
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleClearKey}
                disabled={!apiKey && !hasExisting}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-md border border-[#fecaca] bg-white text-[#dc2626] text-xs font-semibold hover:bg-[#fef2f2] disabled:opacity-40 disabled:hover:bg-white transition whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{apiHelpLang === 'en' ? 'Clear Key' : 'Borrar clave'}</span>
              </button>

              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-md bg-[#0d9488] text-white text-xs font-semibold hover:bg-[#0f766e] active:scale-[0.98] transition whitespace-nowrap"
              >
                {apiHelpLang === 'en' ? 'Save Key' : 'Guardar clave'}
              </button>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 sm:px-5 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-md bg-[#0f172a] text-white text-sm font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap"
          >
            {isEsMenu ? 'Listo' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
