import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookText,
  Check,
  Compass,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  KeyRound,
  Languages,
  Trash2,
  Upload,
  Volume2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  REGION_META,
  type BilingualQuizStyle,
  type DefinitionLang,
  type InterfaceLang,
  type LearningDirection,
  type RegionCode,
} from '../data/blueprints';
import {
  clearStoredApiKey,
  getStoredApiKey,
  saveStoredApiKey,
} from '../services/planScanner';
import { exportBackupToFile, importBackupFromFile } from '../utils/backup';
import type { CustomPlanDeck, UserProject } from '../utils/customPlansDb';
import type { SheetMasteryMap } from '../utils/storage';

interface SettingsModalProps {
  interfaceLang: InterfaceLang;
  direction: LearningDirection;
  bilingualQuizStyle: BilingualQuizStyle;
  region: RegionCode;
  includeEspana: boolean;
  definitionLang: DefinitionLang;
  autoReadDefinitions: boolean;
  showZoomControls: boolean;
  onChangeInterfaceLang: (lang: InterfaceLang) => void;
  onChangeDirection: (direction: LearningDirection) => void;
  onChangeBilingualQuizStyle: (style: BilingualQuizStyle) => void;
  onChangeRegion: (region: RegionCode) => void;
  onChangeIncludeEspana: (enabled: boolean) => void;
  onChangeDefinitionLang: (lang: DefinitionLang) => void;
  onChangeAutoReadDefinitions: (enabled: boolean) => void;
  onChangeShowZoomControls: (show: boolean) => void;
  onBackupRestored?: (data: {
    projects: UserProject[];
    plans: CustomPlanDeck[];
    mastery: SheetMasteryMap;
  }) => void;
  onClose: () => void;
  onKeyChanged?: (hasKey: boolean) => void;
}

interface QuizFocusOption {
  id: LearningDirection;
  badge: string;
  titleEn: string;
  titleEs: string;
  descEn: string;
  descEs: string;
}

const QUIZ_FOCUS_OPTIONS: QuizFocusOption[] = [
  {
    id: 'plan-reading',
    badge: 'PLAN READING',
    titleEn: 'Plan Reading / Onboarding',
    titleEs: 'Lectura de Planos / Inducción',
    descEn: 'Decode drafting specs and identify parts by jobsite function & code purpose.',
    descEs: 'Decodifica notas técnicas e identifica piezas por su función y propósito en obra.',
  },
  {
    id: 'en-es',
    badge: 'EN → ES',
    titleEn: 'Vocabulary: EN → ES',
    titleEs: 'Vocabulario: EN → ES',
    descEn: 'Quizzes Spanish construction & jobsite trade terms.',
    descEs: 'Practica términos técnicos y de obra en español.',
  },
  {
    id: 'es-en',
    badge: 'ES → EN',
    titleEn: 'Vocabulary: ES → EN',
    titleEs: 'Vocabulario: ES → EN',
    descEn: 'Quizzes English permit-set & construction trade terms.',
    descEs: 'Practica términos técnicos de planos de construcción en inglés.',
  },
  {
    id: 'bilingual',
    badge: 'BILINGUAL',
    titleEn: 'Bilingual Apprentice',
    titleEs: 'Aprendiz Bilingüe',
    descEn: 'Shows both EN / ES trade terms alongside the plain-language function clue.',
    descEs: 'Muestra ambos términos EN / ES junto con la pista de función en lenguaje claro.',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  interfaceLang,
  direction,
  bilingualQuizStyle,
  region,
  includeEspana,
  definitionLang,
  autoReadDefinitions,
  showZoomControls,
  onChangeInterfaceLang,
  onChangeDirection,
  onChangeBilingualQuizStyle,
  onChangeRegion,
  onChangeIncludeEspana,
  onChangeDefinitionLang,
  onChangeAutoReadDefinitions,
  onChangeShowZoomControls,
  onBackupRestored,
  onClose,
  onKeyChanged,
}) => {
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [apiHelpLang, setApiHelpLang] = useState<'en' | 'es'>(() => interfaceLang);
  const [backupBusy, setBackupBusy] = useState<'export' | 'import' | null>(null);
  const [backupStatus, setBackupStatus] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setApiHelpLang(interfaceLang);
  }, [interfaceLang]);

  const isEsMenu = interfaceLang === 'es';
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

  const handleExportBackup = async () => {
    if (backupBusy) return;
    setBackupBusy('export');
    setBackupStatus(null);
    try {
      const result = await exportBackupToFile(isEsMenu ? 'Mis Planos' : 'My Plans');
      const projLabel = isEsMenu
        ? result.projectsCount === 1
          ? 'proyecto'
          : 'proyectos'
        : result.projectsCount === 1
          ? 'project'
          : 'projects';
      const planLabel = isEsMenu
        ? result.plansCount === 1
          ? 'plano'
          : 'planos'
        : result.plansCount === 1
          ? 'plan'
          : 'plans';
      setBackupStatus({
        kind: 'success',
        message: isEsMenu
          ? `Respaldo exportado (${result.projectsCount} ${projLabel} y ${result.plansCount} ${planLabel}): ${result.fileName}`
          : `Exported ${result.projectsCount} ${projLabel} and ${result.plansCount} ${planLabel} (${result.fileName}).`,
      });
    } catch {
      setBackupStatus({
        kind: 'error',
        message: isEsMenu
          ? 'No se pudo exportar el respaldo local.'
          : 'Could not export local backup.',
      });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || backupBusy) return;

    setBackupBusy('import');
    setBackupStatus(null);
    try {
      const result = await importBackupFromFile(file, isEsMenu ? 'Mis Planos' : 'My Plans');
      onBackupRestored?.({
        projects: result.projects,
        plans: result.plans,
        mastery: result.mastery,
      });

      const fmtProj = (n: number) =>
        isEsMenu ? (n === 1 ? 'proyecto' : 'proyectos') : n === 1 ? 'project' : 'projects';
      const fmtPlan = (n: number) =>
        isEsMenu ? (n === 1 ? 'plano' : 'planos') : n === 1 ? 'plan' : 'plans';

      if (result.projectsAdded > 0 || result.plansAdded > 0) {
        setBackupStatus({
          kind: 'success',
          message: isEsMenu
            ? `Se restauraron ${result.projectsAdded} ${fmtProj(result.projectsAdded)} y ${result.plansAdded} ${fmtPlan(result.plansAdded)}.`
            : `Restored ${result.projectsAdded} ${fmtProj(result.projectsAdded)} and ${result.plansAdded} ${fmtPlan(result.plansAdded)}.`,
        });
      } else {
        setBackupStatus({
          kind: 'success',
          message: isEsMenu
            ? `Respaldo sincronizado: los ${result.totalBackupProjects} ${fmtProj(result.totalBackupProjects)} y ${result.totalBackupPlans} ${fmtPlan(result.totalBackupPlans)} ya estaban guardados.`
            : `Backup synced — all ${result.totalBackupProjects} ${fmtProj(result.totalBackupProjects)} and ${result.totalBackupPlans} ${fmtPlan(result.totalBackupPlans)} were already saved.`,
        });
      }
    } catch {
      setBackupStatus({
        kind: 'error',
        message: isEsMenu
          ? 'Archivo de respaldo no válido. Selecciona un archivo .json exportado por PlanoVivo.'
          : 'Invalid backup file. Please choose a valid PlanoVivo .json backup.',
      });
    } finally {
      setBackupBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-[calc(100vw-1rem)] max-w-lg max-h-[92dvh] flex flex-col rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CAD Title-Block Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 shrink-0">
          <h2
            id="settings-modal-title"
            className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a]"
          >
            {isEsMenu ? 'Ajustes · PlanoVivo' : 'Settings · PlanoVivo'}
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEsMenu ? 'Cerrar ajustes' : 'Close settings'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#334155] hover:bg-[#e2e8f0] hover:text-[#0f172a] transition"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Consolidated Settings Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 sm:px-4 space-y-3.5">
          {/* 1. INTERFACE LANGUAGE (DECOUPLED FROM QUIZ FOCUS) */}
          <section className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
              <h3 className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a]">
                {isEsMenu ? 'Idioma de la Interfaz' : 'Interface Language'}
              </h3>
            </div>
            <p className="text-sm text-[#334155] leading-snug">
              {isEsMenu
                ? 'Controla menús, botones, comentarios y explicaciones (independiente del enfoque de práctica).'
                : 'Controls menus, buttons, feedback, and explanations independently from Quiz Focus.'}
            </p>
            <div
              role="radiogroup"
              aria-label={isEsMenu ? 'Idioma de la Interfaz' : 'Interface Language'}
              className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] p-1"
            >
              {(
                [
                  { id: 'es', label: 'Español', sub: 'Menús y explicaciones en ES' },
                  { id: 'en', label: 'English', sub: 'Menus & explanations in EN' },
                ] as const
              ).map((opt) => {
                const active = interfaceLang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeInterfaceLang(opt.id)}
                    className={`min-h-[48px] rounded-md px-2.5 py-2 text-left transition ${
                      active
                        ? 'bg-[#0d9488] text-white shadow-xs'
                        : 'bg-white text-[#0f172a] border border-transparent hover:border-[#cbd5e1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono-tech text-sm sm:text-base font-bold">{opt.label}</span>
                      {active && <Check className="w-4 h-4 text-white shrink-0" aria-hidden="true" />}
                    </div>
                    <p
                      className={`mt-0.5 text-xs leading-snug ${
                        active ? 'text-white/90' : 'text-[#334155]'
                      }`}
                    >
                      {opt.sub}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. QUIZ FOCUS (4 INDEPENDENT MODES) */}
          <section className="space-y-1.5 pt-2.5 border-t border-[#e2e8f0]">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
              <h3 className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a]">
                {isEsMenu ? 'Enfoque de Práctica' : 'Quiz Focus'}
              </h3>
            </div>
            <div
              role="radiogroup"
              aria-label={isEsMenu ? 'Enfoque de Práctica' : 'Quiz Focus'}
              className="grid grid-cols-1 gap-1.5"
            >
              {QUIZ_FOCUS_OPTIONS.map((opt) => {
                const active = direction === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeDirection(opt.id)}
                    className={`w-full text-left rounded-md border px-2.5 py-2 transition ${
                      active
                        ? 'border-[#0d9488] bg-[#f0fdfa] ring-1 ring-[#0d9488]/30'
                        : 'border-[#cbd5e1] bg-white hover:border-[#94a3b8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span
                          className={`font-mono-tech text-xs font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            active
                              ? 'bg-[#0d9488] text-white'
                              : 'bg-[#f1f5f9] text-[#334155]'
                          }`}
                        >
                          {opt.badge}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[#0f172a]">
                          {isEsMenu ? opt.titleEs : opt.titleEn}
                        </span>
                      </div>
                      {active && (
                        <Check className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <p className="mt-1 text-sm text-[#334155] leading-snug">
                      {isEsMenu ? opt.descEs : opt.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2B. BILINGUAL APPRENTICE SUB-STYLE (WHEN BILINGUAL IS ACTIVE) */}
          {direction === 'bilingual' && (
            <section className="space-y-1.5 pt-2.5 border-t border-[#e2e8f0]">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a]">
                  {isEsMenu ? 'Estilo Aprendiz Bilingüe' : 'Bilingual Apprentice Style'}
                </h3>
              </div>
              <div
                className="grid grid-cols-1 gap-1.5"
                role="radiogroup"
                aria-label="Bilingual Apprentice Style"
              >
                {(
                  [
                    {
                      id: 'learn',
                      label: isEsMenu ? 'Modo Aprender (Predeterminado)' : 'Learn Mode (Default)',
                      desc: isEsMenu
                        ? 'Muestra ambos términos EN / ES y la pista de función para conectar los nombres con el plano.'
                        : 'Shows both EN / ES trade names + plain-language function clue.',
                    },
                    {
                      id: 'function-test',
                      label: isEsMenu ? 'Modo Prueba (Por Función)' : 'Test Mode (By Function)',
                      desc: isEsMenu
                        ? 'Oculta los nombres técnicos y muestra solo la función hasta confirmar la pieza correcta.'
                        : 'Hides technical names until you confirm the part, then reveals both EN & ES terms.',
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
                      className={`w-full text-left rounded-md border px-2.5 py-2 transition ${
                        active
                          ? 'border-[#0d9488] bg-[#f0fdfa] ring-1 ring-[#0d9488]/30'
                          : 'border-[#cbd5e1] bg-white hover:border-[#94a3b8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-sm sm:text-base font-bold text-[#0f172a]">
                          {opt.label}
                        </span>
                        {active && (
                          <Check className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-0.5 text-sm text-[#334155] leading-snug">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. REGIONAL VARIANT + DEFINITION LANGUAGE */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-[#e2e8f0]">
            {/* Regional Variant */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a]">
                  {isEsMenu ? 'Variante Regional (ES)' : 'Regional Variant (ES)'}
                </h3>
              </div>
              <div
                role="radiogroup"
                aria-label="Regional Variant"
                className="flex flex-col gap-1.5"
              >
                {(
                  includeEspana ? (['obra', 'formal', 'espana'] as RegionCode[]) : (['obra', 'formal'] as RegionCode[])
                ).map((code) => {
                  const active = region === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onChangeRegion(code)}
                      className={`min-h-[40px] px-2.5 py-1.5 rounded-md border text-left text-sm font-medium flex items-center justify-between gap-2 transition ${
                        active
                          ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f172a] font-semibold'
                          : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8] hover:text-[#0f172a]'
                      }`}
                    >
                      <span>{REGION_META[code].label}</span>
                      {active && <Check className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              {/* Include España Variant Toggle (OFF by default) */}
              <div className="flex items-center justify-between gap-2 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-2">
                <span className="text-sm font-medium text-[#0f172a] leading-snug">
                  {isEsMenu ? 'Incluir variante de España' : 'Include España variant'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={includeEspana}
                  aria-label={isEsMenu ? 'Incluir variante de España' : 'Include España variant'}
                  onClick={() => onChangeIncludeEspana(!includeEspana)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0d9488]/30 ${
                    includeEspana ? 'bg-[#0d9488]' : 'bg-[#cbd5e1]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                      includeEspana ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Definition Language */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <BookText className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a]">
                  {isEsMenu ? 'Idioma de Definición' : 'Definition Language'}
                </h3>
              </div>
              <div
                role="radiogroup"
                aria-label="Definition Language"
                className="flex flex-col gap-1.5"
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
                      className={`min-h-[40px] px-2.5 py-1.5 rounded-md border text-left text-sm font-medium flex items-center justify-between gap-2 transition ${
                        active
                          ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f172a] font-semibold'
                          : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8] hover:text-[#0f172a]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="w-4 h-4 text-[#0d9488]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs sm:text-sm text-[#334155] leading-snug">
                {isEsMenu
                  ? 'Sigue el idioma de la interfaz por defecto, o cámbialo aquí en cualquier momento.'
                  : 'Follows Interface Language by default, or override anytime here.'}
              </p>
            </div>
          </section>

          {/* 4. AUTO-READ DEFINITIONS TOGGLE */}
          <section className="pt-2.5 border-t border-[#e2e8f0] space-y-2">
            <div className="flex items-center justify-between gap-2.5 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <Volume2 className="w-4 h-4 text-[#0d9488] mt-1 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-mono-tech text-sm sm:text-base font-bold text-[#0f172a] leading-snug">
                    {isEsMenu ? 'Leer definiciones automáticamente' : 'Auto-read definitions'}
                  </p>
                  <p className="mt-0.5 text-sm text-[#334155] leading-snug">
                    {direction === 'plan-reading'
                      ? isEsMenu
                        ? 'Lee en voz alta las pistas y explicaciones en el idioma activo sin solaparse.'
                        : 'Reads function clues and explanations aloud cleanly in the active language.'
                      : direction === 'bilingual'
                        ? isEsMenu
                          ? 'Pronuncia EN y luego ES (o la pista activa) sin solaparse.'
                          : 'Automatically speaks EN then ES trade terms (or the active clue) without overlap.'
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

            {/* Show Manual Zoom Buttons Toggle */}
            <div className="flex items-center justify-between gap-2.5 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <ZoomIn className="w-4 h-4 text-[#0d9488] mt-1 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-mono-tech text-sm sm:text-base font-bold text-[#0f172a] leading-snug">
                    {isEsMenu ? 'Mostrar botones de zoom' : 'Show manual zoom buttons'}
                  </p>
                  <p className="mt-0.5 text-sm text-[#334155] leading-snug">
                    {isEsMenu
                      ? 'Oculta la barra flotante − / + para dejar el plano despejado. Pellizcar para hacer zoom y mover siempre funcionan.'
                      : 'Hide the floating − / + zoom pill for an unobstructed blueprint. Pinch-to-zoom and pan always stay active.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={showZoomControls}
                aria-label={isEsMenu ? 'Mostrar botones de zoom' : 'Show manual zoom buttons'}
                onClick={() => onChangeShowZoomControls(!showZoomControls)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0d9488]/30 ${
                  showZoomControls ? 'bg-[#0d9488]' : 'bg-[#cbd5e1]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    showZoomControls ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* 5. GEMINI API KEY SETUP (WITH MANUAL EN / ES TOGGLE) */}
          <form onSubmit={handleSaveKey} className="space-y-2.5 pt-2.5 border-t border-[#e2e8f0]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#0284c7] shrink-0" aria-hidden="true" />
                <h3 className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a]">
                  {apiHelpLang === 'en' ? 'Gemini API Key (Subir Plano)' : 'Clave API Gemini (Subir Plano)'}
                </h3>
              </div>

              {/* Dedicated EN / ES Toggle for API Setup Instructions */}
              <div
                role="group"
                aria-label="API instructions language"
                className="flex items-center rounded border border-[#cbd5e1] bg-[#f8fafc] p-0.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setApiHelpLang('en')}
                  className={`min-h-[30px] px-2.5 rounded text-xs font-mono-tech font-bold transition ${
                    apiHelpLang === 'en'
                      ? 'bg-[#0f172a] text-white'
                      : 'text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setApiHelpLang('es')}
                  className={`min-h-[30px] px-2.5 rounded text-xs font-mono-tech font-bold transition ${
                    apiHelpLang === 'es'
                      ? 'bg-[#0f172a] text-white'
                      : 'text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  ES
                </button>
              </div>
            </div>

            <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] p-2.5 text-sm text-[#334155] space-y-1.5">
              {apiHelpLang === 'en' ? (
                <>
                  <p className="font-semibold text-[#0f172a]">
                    How to get a free Gemini API key:
                  </p>
                  <p className="leading-snug">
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
                  <p className="leading-snug">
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
                className="inline-flex items-center gap-1.5 font-mono-tech text-sm font-bold text-[#0284c7] hover:underline pt-0.5"
              >
                <span>aistudio.google.com/apikey</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="gemini-api-key-input"
                  className="font-mono-tech text-sm font-bold text-[#0f172a]"
                >
                  Gemini API Key
                </label>
                <span className="font-mono-tech text-xs sm:text-sm text-[#334155]">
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
                  className="w-full min-h-[42px] rounded-md border border-[#cbd5e1] bg-white pl-3 pr-11 py-2 font-mono-tech text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#0d9488] focus:outline-none focus:ring-2 focus:ring-[#0d9488]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Hide key' : 'Show key'}
                  className="absolute right-1 min-h-[38px] min-w-[38px] flex items-center justify-center rounded text-[#475569] hover:text-[#0f172a] transition"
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
                className="flex items-center gap-1.5 text-sm font-medium text-[#16a34a]"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{savedNotice}</span>
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleClearKey}
                disabled={!apiKey && !hasExisting}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-md border border-[#fecaca] bg-white text-[#dc2626] text-sm font-semibold hover:bg-[#fef2f2] disabled:opacity-40 disabled:hover:bg-white transition whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{apiHelpLang === 'en' ? 'Clear Key' : 'Borrar clave'}</span>
              </button>

              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-md bg-[#0d9488] text-white text-sm font-semibold hover:bg-[#0f766e] active:scale-[0.98] transition whitespace-nowrap"
              >
                {apiHelpLang === 'en' ? 'Save Key' : 'Guardar clave'}
              </button>
            </div>
          </form>

          {/* 6. DATA & BACKUPS (LOCAL EXPORT / IMPORT) */}
          <section className="space-y-2.5 pt-2.5 border-t border-[#e2e8f0]">
            <div className="flex items-center gap-1.5">
              <Database className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
              <h3 className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a]">
                {isEsMenu ? 'Datos y Respaldos' : 'Data & Backups'}
              </h3>
            </div>

            <p className="text-sm text-[#334155] leading-snug">
              {isEsMenu
                ? 'Exporta o restaura tus proyectos, planos escaneados (imágenes y etiquetas) y estrellas de dominio en un archivo .json. Tu clave API nunca se incluye en el respaldo.'
                : 'Export or restore all custom projects, scanned plans (images and hotspots), and 5-star mastery scores in a single .json file. Your Gemini API key is never included.'}
            </p>

            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFileChange}
              className="hidden"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleExportBackup()}
                disabled={backupBusy !== null}
                className="min-h-[42px] px-3 inline-flex items-center justify-center gap-2 rounded-md border border-[#cbd5e1] bg-[#f8fafc] text-[#0f172a] text-sm font-semibold hover:border-[#0d9488] hover:bg-[#f0fdfa] hover:text-[#0f766e] disabled:opacity-50 transition"
              >
                <Download className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
                <span>
                  {backupBusy === 'export'
                    ? isEsMenu
                      ? 'Exportando…'
                      : 'Exporting…'
                    : isEsMenu
                      ? 'Exportar Respaldo (.json)'
                      : 'Export Backup (.json)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                disabled={backupBusy !== null}
                className="min-h-[42px] px-3 inline-flex items-center justify-center gap-2 rounded-md border border-[#0d9488] bg-[#f0fdfa] text-[#0f766e] text-sm font-semibold hover:bg-[#ccfbf1] disabled:opacity-50 transition"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {backupBusy === 'import'
                    ? isEsMenu
                      ? 'Restaurando…'
                      : 'Restoring…'
                    : isEsMenu
                      ? 'Importar Respaldo (.json)'
                      : 'Import Backup (.json)'}
                </span>
              </button>
            </div>

            {backupStatus && (
              <p
                role="status"
                className={`flex items-start gap-1.5 rounded-md border px-2.5 py-2 text-sm font-medium leading-snug ${
                  backupStatus.kind === 'success'
                    ? 'border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]'
                    : 'border-[#fecaca] bg-[#fef2f2] text-[#dc2626]'
                }`}
              >
                {backupStatus.kind === 'success' ? (
                  <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{backupStatus.message}</span>
              </p>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-md bg-[#0f172a] text-white text-sm sm:text-base font-semibold hover:bg-[#1e293b] active:scale-[0.98] transition whitespace-nowrap"
          >
            {isEsMenu ? 'Listo' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
