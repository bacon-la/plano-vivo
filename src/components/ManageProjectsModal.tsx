import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Crop,
  FolderCog,
  FolderOpen,
  FolderPlus,
  Layers,
  Lock,
  Pencil,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { TRADE_TAGS, type InterfaceLang, type TradeTag } from '../data/blueprints';
import type { CustomPlanDeck, UserProject } from '../utils/customPlansDb';
import type { SheetMasteryMap } from '../utils/storage';

interface ManageProjectsModalProps {
  projects: UserProject[];
  customPlans: CustomPlanDeck[];
  sheetMastery: SheetMasteryMap;
  activeProjectId: string;
  interfaceLang: InterfaceLang;
  onCreateProject: (name: string) => Promise<UserProject>;
  onRenameProject: (projectId: string, newName: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onUpdatePlanMeta: (
    planId: string,
    updates: { title: string; trade: TradeTag }
  ) => Promise<void>;
  onMovePlan: (planId: string, targetProjectId: string) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
  onOpenRecrop: (plan: CustomPlanDeck) => void;
  onSelectPlan: (plan: CustomPlanDeck) => void;
  onClose: () => void;
}

export const ManageProjectsModal: React.FC<ManageProjectsModalProps> = ({
  projects,
  customPlans,
  sheetMastery,
  activeProjectId,
  interfaceLang,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onUpdatePlanMeta,
  onMovePlan,
  onDeletePlan,
  onOpenRecrop,
  onSelectPlan,
  onClose,
}) => {
  const isEs = interfaceLang === 'es';

  // Quick create project inside manager
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  // Inline project rename state
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectNameDraft, setProjectNameDraft] = useState('');

  // Inline project delete confirmation state
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);

  // Inline plan rename + trade edit state
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planTitleDraft, setPlanTitleDraft] = useState('');
  const [planTradeDraft, setPlanTradeDraft] = useState<TradeTag>('Framing');

  // Inline plan delete confirmation state
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (editingProjectId) {
          setEditingProjectId(null);
          return;
        }
        if (editingPlanId) {
          setEditingPlanId(null);
          return;
        }
        if (confirmDeleteProjectId || confirmDeletePlanId) {
          setConfirmDeleteProjectId(null);
          setConfirmDeletePlanId(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingProjectId, editingPlanId, confirmDeleteProjectId, confirmDeletePlanId, onClose]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjectName.trim();
    if (!trimmed || busyId) return;
    setBusyId('create-proj');
    try {
      await onCreateProject(trimmed);
      setNewProjectName('');
      setCreatingProject(false);
    } finally {
      setBusyId(null);
    }
  };

  const handleStartRenameProject = (proj: UserProject) => {
    setConfirmDeleteProjectId(null);
    setEditingProjectId(proj.id);
    setProjectNameDraft(proj.name);
  };

  const handleSaveRenameProject = async (projectId: string) => {
    const trimmed = projectNameDraft.trim();
    if (!trimmed || busyId) return;
    setBusyId(projectId);
    try {
      await onRenameProject(projectId, trimmed);
      setEditingProjectId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteProject = async (projectId: string) => {
    if (busyId) return;
    setBusyId(projectId);
    try {
      await onDeleteProject(projectId);
      setConfirmDeleteProjectId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleStartEditPlan = (plan: CustomPlanDeck) => {
    setConfirmDeletePlanId(null);
    setEditingPlanId(plan.id);
    setPlanTitleDraft(plan.title);
    setPlanTradeDraft(plan.trade);
  };

  const handleSaveEditPlan = async (planId: string) => {
    const trimmed = planTitleDraft.trim();
    if (!trimmed || busyId) return;
    setBusyId(planId);
    try {
      await onUpdatePlanMeta(planId, { title: trimmed, trade: planTradeDraft });
      setEditingPlanId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleMovePlanChange = async (planId: string, nextProjectId: string) => {
    if (!nextProjectId || busyId) return;
    setBusyId(planId);
    try {
      await onMovePlan(planId, nextProjectId);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeletePlan = async (planId: string) => {
    if (busyId) return;
    setBusyId(planId);
    try {
      await onDeletePlan(planId);
      setConfirmDeletePlanId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-projects-title"
      onClick={onClose}
    >
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[92dvh] flex flex-col rounded-lg border border-[#cbd5e1] bg-white text-[#0f172a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FolderCog className="w-4 h-4 text-[#0d9488] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="manage-projects-title"
                className="font-mono-tech text-sm font-bold uppercase tracking-wider text-[#0f172a] truncate"
              >
                {isEs ? 'Gestionar proyectos y planos' : 'Manage Projects & Plans'}
              </h2>
              <p className="text-xs sm:text-sm text-[#334155] truncate">
                {isEs
                  ? 'Renombra, mueve, recorta o limpia proyectos y planos duplicados'
                  : 'Rename, move, re-crop, or clean up duplicate projects and sheets'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEs ? 'Cerrar' : 'Close'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#334155] hover:bg-[#e2e8f0] hover:text-[#0f172a] transition shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 sm:px-4 space-y-3">
          {/* Top Action Bar: Project Summary + New Project */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono-tech text-xs sm:text-sm font-bold uppercase tracking-wider text-[#334155]">
              {isEs
                ? `${projects.length} ${projects.length === 1 ? 'proyecto' : 'proyectos'} · ${customPlans.length} ${customPlans.length === 1 ? 'plano' : 'planos'}`
                : `${projects.length} ${projects.length === 1 ? 'project' : 'projects'} · ${customPlans.length} ${customPlans.length === 1 ? 'sheet' : 'sheets'}`}
            </p>

            {!creatingProject && (
              <button
                type="button"
                onClick={() => {
                  setCreatingProject(true);
                  setNewProjectName('');
                }}
                className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-md border border-[#0d9488] bg-[#f0fdfa] text-[#0f766e] font-mono-tech text-xs sm:text-sm font-bold hover:bg-[#ccfbf1] transition"
              >
                <FolderPlus className="w-4 h-4" aria-hidden="true" />
                <span>{isEs ? '+ Nuevo Proyecto' : '+ New Project'}</span>
              </button>
            )}
          </div>

          {/* Inline New Project Form */}
          {creatingProject && (
            <form
              onSubmit={(e) => void handleCreateSubmit(e)}
              className="rounded-md border border-[#0d9488] bg-[#f0fdfa] p-2.5 flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder={isEs ? 'Ej. Remodelación McDougall' : 'e.g. McDougall Remodel'}
                autoFocus
                maxLength={60}
                className="flex-1 min-w-[180px] min-h-[40px] rounded border border-[#0d9488] bg-white px-2.5 text-sm sm:text-base font-medium text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCreatingProject(false);
                    setNewProjectName('');
                  }}
                  className="min-h-[40px] px-3 rounded border border-[#cbd5e1] bg-white text-sm font-semibold text-[#334155] hover:text-[#0f172a]"
                >
                  {isEs ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={!newProjectName.trim() || busyId === 'create-proj'}
                  className="min-h-[40px] px-3.5 rounded bg-[#0d9488] text-white text-sm font-bold hover:bg-[#0f766e] disabled:opacity-45"
                >
                  {isEs ? 'Crear' : 'Create'}
                </button>
              </div>
            </form>
          )}

          {/* Custom Projects List */}
          {projects.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-4 text-center space-y-1.5">
              <p className="font-mono-tech text-sm sm:text-base font-bold text-[#0f172a]">
                {isEs ? 'Aún no tienes proyectos personalizados.' : 'No custom projects yet.'}
              </p>
              <p className="text-sm text-[#334155]">
                {isEs
                  ? 'Crea un proyecto arriba o sube un plano para comenzar.'
                  : 'Create a project above or upload a plan to get started.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {projects.map((proj) => {
                const projPlans = customPlans.filter((p) => p.projectId === proj.id);
                const isActiveProj = activeProjectId === proj.id;
                const isEditingProj = editingProjectId === proj.id;
                const isConfirmingDelProj = confirmDeleteProjectId === proj.id;

                return (
                  <section
                    key={proj.id}
                    className={`rounded-md border overflow-hidden ${
                      isActiveProj
                        ? 'border-[#0d9488] bg-white shadow-xs'
                        : 'border-[#cbd5e1] bg-white'
                    }`}
                  >
                    {/* Project Header Bar */}
                    <div
                      className={`px-2.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${
                        isActiveProj
                          ? 'bg-[#f0fdfa] border-[#99f6e4]'
                          : 'bg-[#f8fafc] border-[#e2e8f0]'
                      }`}
                    >
                      {isEditingProj ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveRenameProject(proj.id);
                          }}
                          className="flex-1 flex flex-wrap items-center gap-1.5 min-w-0"
                        >
                          <input
                            type="text"
                            value={projectNameDraft}
                            onChange={(e) => setProjectNameDraft(e.target.value)}
                            autoFocus
                            maxLength={60}
                            className="flex-1 min-w-[150px] min-h-[38px] rounded border border-[#0d9488] bg-white px-2.5 text-sm sm:text-base font-bold text-[#0f172a] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!projectNameDraft.trim() || busyId === proj.id}
                            className="min-h-[38px] px-3 inline-flex items-center gap-1 rounded bg-[#0d9488] text-white text-sm font-bold hover:bg-[#0f766e] disabled:opacity-45"
                          >
                            <Check className="w-4 h-4" aria-hidden="true" />
                            <span>{isEs ? 'Guardar' : 'Save'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProjectId(null)}
                            className="min-h-[38px] px-3 rounded border border-[#cbd5e1] bg-white text-sm font-semibold text-[#334155] hover:text-[#0f172a]"
                          >
                            {isEs ? 'Cancelar' : 'Cancel'}
                          </button>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <FolderOpen
                              className={`w-4 h-4 shrink-0 ${
                                isActiveProj ? 'text-[#0d9488]' : 'text-[#334155]'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h3 className="text-base font-bold text-[#0f172a] truncate">
                                  {proj.name}
                                </h3>
                                {isActiveProj && (
                                  <span className="rounded bg-[#0d9488] px-1.5 py-0.5 font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                                    {isEs ? 'Activo' : 'Active'}
                                  </span>
                                )}
                              </div>
                              <p className="font-mono-tech text-xs sm:text-sm text-[#334155]">
                                {projPlans.length}{' '}
                                {projPlans.length === 1
                                  ? isEs
                                    ? 'plano'
                                    : 'sheet'
                                  : isEs
                                    ? 'planos'
                                    : 'sheets'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartRenameProject(proj)}
                              className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded border border-[#cbd5e1] bg-white text-xs sm:text-sm font-semibold text-[#334155] hover:border-[#0d9488] hover:text-[#0f766e] transition"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{isEs ? 'Renombrar' : 'Rename'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProjectId(null);
                                setConfirmDeleteProjectId((prev) =>
                                  prev === proj.id ? null : proj.id
                                );
                              }}
                              aria-label={`${isEs ? 'Eliminar proyecto' : 'Delete project'}: ${proj.name}`}
                              className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded border border-[#fecaca] bg-white text-xs sm:text-sm font-semibold text-[#dc2626] hover:bg-[#fef2f2] transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="hidden sm:inline">{isEs ? 'Eliminar' : 'Delete'}</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Inline Project Delete Confirmation Dialog */}
                    {isConfirmingDelProj && (
                      <div
                        role="alert"
                        className="px-2.5 py-2 bg-[#fef2f2] border-b border-[#fecaca] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-start gap-2 text-sm text-[#991b1b] min-w-0 flex-1 leading-snug">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#dc2626]" aria-hidden="true" />
                          <span>
                            {isEs
                              ? `¿Eliminar "${proj.name}" junto con ${
                                  projPlans.length === 0
                                    ? '0 planos'
                                    : projPlans.length === 1
                                      ? '1 plano guardado'
                                      : `sus ${projPlans.length} planos guardados`
                                }? Esta acción no se puede deshacer.`
                              : `Delete "${proj.name}" and its ${projPlans.length} saved ${
                                  projPlans.length === 1 ? 'sheet' : 'sheets'
                                }? This cannot be undone.`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProjectId(null)}
                            className="min-h-[36px] px-2.5 rounded border border-[#cbd5e1] bg-white text-xs sm:text-sm font-semibold text-[#334155] hover:text-[#0f172a]"
                          >
                            {isEs ? 'Cancelar' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === proj.id}
                            onClick={() => void handleConfirmDeleteProject(proj.id)}
                            className="min-h-[36px] px-3 rounded bg-[#dc2626] text-white text-xs sm:text-sm font-bold hover:bg-[#b91c1c] disabled:opacity-50"
                          >
                            {isEs ? 'Sí, eliminar' : 'Delete Project'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Plans / Sheets Inside Project */}
                    {projPlans.length === 0 ? (
                      <div className="px-3 py-2.5 text-sm text-[#334155] italic">
                        {isEs
                          ? 'Sin planos en este proyecto. Puedes mover planos aquí o eliminar el proyecto vacío.'
                          : 'No sheets in this project. Move sheets here or delete this empty project.'}
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#e2e8f0]">
                        {projPlans.map((plan) => {
                          const isEditingPlan = editingPlanId === plan.id;
                          const isConfirmingDelPlan = confirmDeletePlanId === plan.id;
                          const mastery = sheetMastery[plan.id];

                          return (
                            <li key={plan.id} className="p-2.5 space-y-2 hover:bg-[#f8fafc]/70">
                              {isEditingPlan ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    void handleSaveEditPlan(plan.id);
                                  }}
                                  className="space-y-2"
                                >
                                  <div className="space-y-1">
                                    <label className="block font-mono-tech text-xs font-bold uppercase tracking-wider text-[#334155]">
                                      {isEs ? 'Título del plano' : 'Sheet Title'}
                                    </label>
                                    <input
                                      type="text"
                                      value={planTitleDraft}
                                      onChange={(e) => setPlanTitleDraft(e.target.value)}
                                      autoFocus
                                      maxLength={60}
                                      className="w-full min-h-[40px] rounded border border-[#0d9488] bg-white px-2.5 text-sm sm:text-base font-semibold text-[#0f172a] focus:outline-none"
                                    />
                                  </div>

                                  <div className="space-y-1">
                                    <span className="block font-mono-tech text-xs font-bold uppercase tracking-wider text-[#334155]">
                                      {isEs ? 'Especialidad (Trade)' : 'Trade Tag'}
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {TRADE_TAGS.map((tag) => {
                                        const active = planTradeDraft === tag;
                                        return (
                                          <button
                                            key={tag}
                                            type="button"
                                            onClick={() => setPlanTradeDraft(tag)}
                                            className={`min-h-[34px] px-2.5 rounded border font-mono-tech text-xs font-bold transition ${
                                              active
                                                ? 'border-[#0f172a] bg-[#0f172a] text-white'
                                                : 'border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0d9488]'
                                            }`}
                                          >
                                            {tag}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setEditingPlanId(null)}
                                      className="min-h-[36px] px-3 rounded border border-[#cbd5e1] bg-white text-sm font-semibold text-[#334155] hover:text-[#0f172a]"
                                    >
                                      {isEs ? 'Cancelar' : 'Cancel'}
                                    </button>
                                    <button
                                      type="submit"
                                      disabled={!planTitleDraft.trim() || busyId === plan.id}
                                      className="min-h-[36px] px-3.5 inline-flex items-center gap-1 rounded bg-[#0d9488] text-white text-sm font-bold hover:bg-[#0f766e] disabled:opacity-45"
                                    >
                                      <Check className="w-4 h-4" aria-hidden="true" />
                                      <span>{isEs ? 'Guardar' : 'Save'}</span>
                                    </button>
                                  </div>
                                </form>
                              ) : (
                                <>
                                  <div className="flex items-start gap-2.5">
                                    {/* Crisp CAD Mini Thumbnail */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSelectPlan(plan);
                                        onClose();
                                      }}
                                      title={isEs ? 'Abrir plano' : 'Open sheet'}
                                      className="w-14 h-11 rounded border border-[#cbd5e1] bg-[#f8fafc] overflow-hidden shrink-0 hover:border-[#0d9488] transition"
                                    >
                                      <img
                                        src={plan.imageDataUrl}
                                        alt={plan.title}
                                        className="w-full h-full object-cover"
                                      />
                                    </button>

                                    {/* Sheet Title + Metadata */}
                                    <div className="min-w-0 flex-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onSelectPlan(plan);
                                          onClose();
                                        }}
                                        className="text-left group block max-w-full"
                                      >
                                        <p className="text-sm sm:text-base font-bold text-[#0f172a] group-hover:text-[#0d9488] leading-snug break-words">
                                          <span className="font-mono-tech text-[#334155] mr-1.5">
                                            {plan.sheetCode}
                                          </span>
                                          {plan.title}
                                        </p>
                                      </button>

                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-mono-tech text-[#334155]">
                                        <span className="rounded border border-[#cbd5e1] bg-[#f8fafc] px-1.5 py-0.5 font-bold text-[#0f172a]">
                                          {plan.trade}
                                        </span>
                                        <span>
                                          {plan.callouts.length}{' '}
                                          {plan.callouts.length === 1
                                            ? isEs
                                              ? 'etiqueta'
                                              : 'callout'
                                            : isEs
                                              ? 'etiquetas'
                                              : 'callouts'}
                                        </span>
                                        {mastery && mastery.completions > 0 && (
                                          <span className="inline-flex items-center gap-0.5 text-[#d97706] font-bold">
                                            <Star className="w-3.5 h-3.5 fill-[#f59e0b] text-[#f59e0b]" aria-hidden="true" />
                                            <span>
                                              {mastery.stars}/5 ({mastery.bestAccuracy}%)
                                            </span>
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Action Row: Move to Project + Rename + Re-Crop + Delete */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                    {/* Move to Project Dropdown */}
                                    {projects.length > 1 ? (
                                      <label className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#334155] min-w-0">
                                        <ArrowRightLeft className="w-3.5 h-3.5 text-[#475569] shrink-0" aria-hidden="true" />
                                        <span className="sr-only">
                                          {isEs ? 'Mover a proyecto' : 'Move to project'}
                                        </span>
                                        <select
                                          value={plan.projectId}
                                          disabled={busyId === plan.id}
                                          onChange={(e) =>
                                            void handleMovePlanChange(plan.id, e.target.value)
                                          }
                                          aria-label={`${isEs ? 'Mover plano a otro proyecto' : 'Move sheet to project'}: ${plan.title}`}
                                          className="min-h-[38px] max-w-[205px] rounded border border-[#cbd5e1] bg-white px-2 py-1 text-sm font-medium text-[#0f172a] focus:border-[#0d9488] focus:outline-none"
                                        >
                                          {projects.map((targetProj) => (
                                            <option key={targetProj.id} value={targetProj.id}>
                                              {targetProj.id === proj.id
                                                ? `${isEs ? 'En:' : 'In:'} ${targetProj.name}`
                                                : `${isEs ? 'Mover →' : 'Move →'} ${targetProj.name}`}
                                            </option>
                                          ))}
                                        </select>
                                      </label>
                                    ) : (
                                      <span />
                                    )}

                                    {/* Edit / Re-Crop / Delete Buttons */}
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleStartEditPlan(plan)}
                                        className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded border border-[#cbd5e1] bg-white text-xs sm:text-sm font-semibold text-[#334155] hover:border-[#0d9488] hover:text-[#0f766e] transition"
                                      >
                                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>{isEs ? 'Editar' : 'Edit'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => onOpenRecrop(plan)}
                                        className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded border border-[#99f6e4] bg-[#f0fdfa] text-xs sm:text-sm font-semibold text-[#0f766e] hover:bg-[#ccfbf1] transition"
                                      >
                                        <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>{isEs ? 'Recortar' : 'Re-Crop'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingPlanId(null);
                                          setConfirmDeletePlanId((prev) =>
                                            prev === plan.id ? null : plan.id
                                          );
                                        }}
                                        aria-label={`${isEs ? 'Eliminar plano' : 'Delete sheet'}: ${plan.title}`}
                                        className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded border border-[#fecaca] bg-white text-xs sm:text-sm font-semibold text-[#dc2626] hover:bg-[#fef2f2] transition"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span className="hidden sm:inline">
                                          {isEs ? 'Eliminar' : 'Delete'}
                                        </span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Quick Inline Delete Confirmation for Sheet */}
                                  {isConfirmingDelPlan && (
                                    <div
                                      role="alert"
                                      className="rounded border border-[#fecaca] bg-[#fef2f2] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-sm text-[#991b1b]"
                                    >
                                      <span>
                                        {isEs
                                          ? `¿Eliminar "${plan.title}" y su progreso?`
                                          : `Delete "${plan.title}" and its mastery score?`}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeletePlanId(null)}
                                          className="min-h-[34px] px-2.5 rounded border border-[#cbd5e1] bg-white text-xs sm:text-sm font-semibold text-[#334155]"
                                        >
                                          {isEs ? 'Cancelar' : 'Cancel'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busyId === plan.id}
                                          onClick={() => void handleConfirmDeletePlan(plan.id)}
                                          className="min-h-[34px] px-3 rounded bg-[#dc2626] text-white text-xs sm:text-sm font-bold hover:bg-[#b91c1c] disabled:opacity-50"
                                        >
                                          {isEs ? 'Eliminar' : 'Delete'}
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          {/* Read-Only Locked Practice Project Card */}
          <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-2.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="w-4 h-4 text-[#334155] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-[#0f172a] truncate">
                  {isEs ? 'Proyecto de Práctica' : 'Practice Project'}
                </p>
                <p className="text-xs sm:text-sm text-[#334155] truncate">
                  {isEs
                    ? '4 planos integrados (solo lectura)'
                    : '4 built-in trade sheets (read-only)'}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded border border-[#cbd5e1] bg-white px-2 py-0.5 font-mono-tech text-xs font-bold text-[#334155] shrink-0">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEs ? 'Integrado' : 'Built-In'}</span>
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 sm:px-4 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-md bg-[#0f172a] text-white text-sm sm:text-base font-semibold hover:bg-[#1e293b] transition"
          >
            {isEs ? 'Listo' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
