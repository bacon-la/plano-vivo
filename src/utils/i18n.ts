import type {
  InterfaceLang,
  LearningDirection,
  LevelId,
  ProficiencyLevel,
} from '../data/blueprints';

export interface UiCopy {
  /** True when menus, tabs, settings, and instructions are in Spanish */
  menuIsEs: boolean;
  /** True when active gameplay prompts, HUD labels, and feedback are in Spanish */
  promptIsEs: boolean;
  levelTabLabels: Record<LevelId, string>;
  modes: {
    identificar: string;
    rapido: string;
    estudio: string;
    customFind: string;
  };
  nav: {
    myPlans: string;
    uploadPlan: string;
    savedOfflineTitle: string;
    uploadNew: string;
    noCustomPlansLine1: string;
    noCustomPlansLine2: string;
    settingsLabel: string;
    audioMute: string;
    audioUnmute: string;
    restartRound: string;
    labelUnitSingular: string;
    labelUnitPlural: string;
    partUnitPlural: string;
    practiceProject: string;
    practiceProjectSubtitle: string;
    yourProjects: string;
    startNewProject: string;
    newProjectPlaceholder: string;
    createProject: string;
    cancel: string;
    sheetUnitSingular: string;
    sheetUnitPlural: string;
    emptyProjectTitle: (name: string) => string;
    emptyProjectSubtitle: string;
    fromPhotos: string;
    fromPhotosSub: string;
    fromPdf: string;
    fromPdfSub: string;
    deleteSheet: string;
    deleteProject: string;
  };
  hud: {
    progressAria: (done: number, total: number) => string;
    accuracyLabel: string;
    accuracyAria: (pct: number) => string;
    missedDrillBadge: string;
  };
  prompt: {
    findOnPlan: string;
    findCustom: string;
    reviewBadge: string;
    pointWord: string;
    labelWord: string;
    aimingLine: (unit: string, code: string) => string;
    idleHint: (isCustom: boolean) => string;
    studyEmptyHint: (isCustom: boolean) => string;
    openCard01: string;
    confirm: string;
    definition: string;
    listen: string;
    viewCard: string;
    seeWhyItMatters: string;
    planReadingLabel: string;
    planReadingTargetFallback: string;
    prev: string;
    next: string;
    correctPrefix: string;
    wrongTapBuiltIn: (tapped: string, target: string) => string;
    wrongTapTimed: (tapped: string, target: string) => string;
    wrongBadge: string;
    timedTitle: string;
    timedSubtitle: string;
    startSprint: string;
    emptyCustomPlan: string;
    uploadAnother: string;
    deleteEmptyPlan: string;
  };
  summary: {
    timeUp: string;
    planComplete: string;
    drillComplete: string;
    newBest: string;
    mastered: string;
    accuracy: string;
    firstTry: string;
    bestAccuracy: string;
    completionsLabel: (n: number) => string;
    missedHeader: string;
    missedTapHint: string;
    cleanRound: string;
    practiceMissed: (count: number) => string;
    repeatSheet: string;
    nextPlan: string;
    firstSheet: string;
  };
  definitionModal: {
    headerTitle: string;
    langEsLabel: string;
    langEnLabel: string;
    peekNative: string;
    backToTarget: string;
    listenDefinitionEs: string;
    listenDefinitionEn: string;
    close: string;
  };
  flashcardModal: {
    listen: string;
    listenEn: string;
    listenEs: string;
    definition: string;
    deleteBtn: string;
    priorityReview: (count: number) => string;
    spanishEquivalents: string;
    alsoOnSite: string;
    alternative: string;
    specDecodedTitle: string;
    whyItMattersTitle: string;
    techNote: string;
    prev: string;
    next: string;
    close: string;
  };
}

export function getUiCopy(
  proficiency: ProficiencyLevel,
  direction: LearningDirection = 'en-es',
  interfaceLang?: InterfaceLang
): UiCopy {
  // Decoupled Interface Language controls ALL menus, buttons, feedback, and explanation UI
  // regardless of the active Quiz Focus (Plan Reading, EN->ES, ES->EN, or Bilingual Apprentice).
  const menuIsEs =
    interfaceLang !== undefined
      ? interfaceLang === 'es'
      : direction === 'bilingual' || direction === 'plan-reading'
        ? false
        : direction === 'en-es'
          ? proficiency === 'advanced'
          : proficiency !== 'advanced';
  const promptIsEs =
    interfaceLang !== undefined
      ? interfaceLang === 'es'
      : direction === 'bilingual' || direction === 'plan-reading'
        ? false
        : direction === 'en-es'
          ? proficiency !== 'beginner'
          : proficiency === 'beginner';

  return {
    menuIsEs,
    promptIsEs,
    levelTabLabels: menuIsEs
      ? {
          'estructura-techo': 'Estructuración',
          plomeria: 'Plomería',
          electricidad: 'Eléctrico',
          'cuarto-mecanico': 'Mecánico',
        }
      : {
          'estructura-techo': 'Framing',
          plomeria: 'Plumbing',
          electricidad: 'Electrical',
          'cuarto-mecanico': 'Mech Room',
        },
    modes: menuIsEs
      ? {
          identificar: 'Identificar',
          rapido: 'Rápido',
          estudio: 'Estudio',
          customFind: 'Señala el detalle',
        }
      : {
          identificar: 'Quiz',
          rapido: 'Timed',
          estudio: 'Study',
          customFind: 'Find Detail',
        },
    nav: menuIsEs
      ? {
          myPlans: 'Mis Planos',
          uploadPlan: 'Subir Plano',
          savedOfflineTitle: 'Planos guardados offline',
          uploadNew: '+ Subir nuevo',
          noCustomPlansLine1: 'Aún no has subido planos propios.',
          noCustomPlansLine2:
            'Usa + Subir Plano para convertir cualquier PDF o detalle en un nivel interactivo offline.',
          settingsLabel: 'Ajustes',
          audioMute: 'Silenciar voz y sonidos',
          audioUnmute: 'Activar voz y sonidos',
          restartRound: 'Reiniciar ronda',
          labelUnitSingular: 'etiqueta',
          labelUnitPlural: 'etiquetas',
          partUnitPlural: 'piezas',
          practiceProject: 'Proyecto de Práctica',
          practiceProjectSubtitle: '4 planos genéricos integrados',
          yourProjects: 'Tus Proyectos',
          startNewProject: 'Nuevo Proyecto',
          newProjectPlaceholder: 'Ej. Remodelación McDougall',
          createProject: 'Crear',
          cancel: 'Cancelar',
          sheetUnitSingular: 'plano',
          sheetUnitPlural: 'planos',
          emptyProjectTitle: (name) => `Aún no hay planos en "${name}"`,
          emptyProjectSubtitle:
            'Sube una foto o página PDF de tu proyecto para escanear y practicar sus notas sin conexión.',
          fromPhotos: 'Desde Fotos / Galería',
          fromPhotosSub: 'Capturas, cámara y Google Photos',
          fromPdf: 'Desde Planos PDF',
          fromPdfSub: 'Hojas PDF de una o varias páginas',
          deleteSheet: 'Eliminar plano',
          deleteProject: 'Eliminar proyecto',
        }
      : {
          myPlans: 'My Plans',
          uploadPlan: 'Upload Plan',
          savedOfflineTitle: 'Saved offline plans',
          uploadNew: '+ Upload new',
          noCustomPlansLine1: 'No custom plans uploaded yet.',
          noCustomPlansLine2:
            'Use + Upload Plan to turn any PDF sheet or detail screenshot into an offline playable deck.',
          settingsLabel: 'Settings',
          audioMute: 'Mute voice and sounds',
          audioUnmute: 'Unmute voice and sounds',
          restartRound: 'Restart round',
          labelUnitSingular: 'callout',
          labelUnitPlural: 'callouts',
          partUnitPlural: 'parts',
          practiceProject: 'Practice Project',
          practiceProjectSubtitle: '4 built-in trade sheets',
          yourProjects: 'Your Projects',
          startNewProject: 'Start New Project',
          newProjectPlaceholder: 'e.g. McDougall Remodel',
          createProject: 'Create',
          cancel: 'Cancel',
          sheetUnitSingular: 'sheet',
          sheetUnitPlural: 'sheets',
          emptyProjectTitle: (name) => `No plans in "${name}" yet`,
          emptyProjectSubtitle:
            'Upload a photo or PDF sheet from this job to scan and drill its callouts offline.',
          fromPhotos: 'From Photos / Gallery',
          fromPhotosSub: 'Screenshots, camera & Google Photos',
          fromPdf: 'From PDF Plan Set',
          fromPdfSub: 'Single or multi-page PDF sheets',
          deleteSheet: 'Delete sheet',
          deleteProject: 'Delete project',
        },
    hud: promptIsEs
      ? {
          progressAria: (done, total) => `${done} de ${total} piezas completadas`,
          accuracyLabel: 'PREC',
          accuracyAria: (pct) => `Precisión en vivo: ${pct}%`,
          missedDrillBadge: 'Repaso',
        }
      : {
          progressAria: (done, total) => `${done} of ${total} callouts completed`,
          accuracyLabel: 'ACC',
          accuracyAria: (pct) => `Live accuracy: ${pct}%`,
          missedDrillBadge: 'Missed Drill',
        },
    prompt: promptIsEs
      ? {
          findOnPlan: direction === 'es-en' ? 'Encuentra' : 'Encuentra en el plano',
          findCustom: direction === 'es-en' ? 'Encuentra el detalle' : 'Señala el detalle',
          reviewBadge: 'Repaso',
          pointWord: 'Punto',
          labelWord: 'Etiqueta',
          aimingLine: (unit, code) =>
            `Apuntando a ${unit} ${code} · Mantén 0.6s o pulsa Confirmar`,
          idleHint: (isCustom) =>
            `Toca una ${isCustom ? 'etiqueta' : 'pieza'} para resaltar · Mantén 0.6s o pulsa Confirmar`,
          studyEmptyHint: (isCustom) =>
            `Toca cualquier ${isCustom ? 'etiqueta enmascarada' : 'pieza del plano'} para resaltarla o mantén 0.6s para abrir su ficha.`,
          openCard01: 'Abrir ficha 01',
          confirm: 'Confirmar',
          definition: 'Definición',
          listen: 'Escuchar',
          viewCard: 'Ver ficha',
          seeWhyItMatters: 'Ver por qué importa',
          planReadingLabel: 'Lectura de Planos',
          planReadingTargetFallback: 'la pieza correcta',
          prev: 'Anterior',
          next: 'Siguiente',
          correctPrefix: 'Correcto',
          wrongTapBuiltIn: (tapped, target) =>
            `Eso es ${tapped} — ${target} destella en ámbar`,
          wrongTapTimed: (tapped, target) =>
            `−2s · Eso es ${tapped} — Mira ${target} en ámbar`,
          wrongBadge: 'ERROR',
          timedTitle: menuIsEs
            ? 'Modo Rápido · Sprint de 60 segundos'
            : 'Timed Mode · 60-Second Sprint',
          timedSubtitle: menuIsEs
            ? 'Toca para apuntar y mantén 0.6s o pulsa Confirmar · Error resta 2s y afecta tu precisión.'
            : 'Tap to preview, hold 0.6s or tap Confirm · Wrong answer costs 2s and affects accuracy.',
          startSprint: menuIsEs ? 'Iniciar Sprint (60s)' : 'Start Sprint (60s)',
          emptyCustomPlan: menuIsEs
            ? 'Este plano ya no tiene etiquetas activas.'
            : 'This plan has no active callouts left.',
          uploadAnother: menuIsEs ? 'Subir otro plano' : 'Upload another plan',
          deleteEmptyPlan: menuIsEs ? 'Eliminar plano vacío' : 'Delete empty plan',
        }
      : {
          findOnPlan: 'Find on plan',
          findCustom: 'Find detail',
          reviewBadge: 'Review',
          pointWord: 'Point',
          labelWord: 'Callout',
          aimingLine: (unit, code) =>
            `Aiming at ${unit} ${code} · Hold 0.6s or tap Confirm`,
          idleHint: (isCustom) =>
            `Tap a ${isCustom ? 'masked callout' : 'part'} to preview · Hold 0.6s or tap Confirm`,
          studyEmptyHint: (isCustom) =>
            `Tap any ${isCustom ? 'masked callout' : 'part on the sheet'} to preview, or hold 0.6s to open its full card.`,
          openCard01: 'Open Card 01',
          confirm: 'Confirm',
          definition: 'Definition',
          listen: 'Listen',
          viewCard: 'View Card',
          seeWhyItMatters: 'See why it matters',
          planReadingLabel: 'Plan Reading',
          planReadingTargetFallback: 'the matching part',
          prev: 'Prev',
          next: 'Next',
          correctPrefix: 'Correct',
          wrongTapBuiltIn: (tapped, target) =>
            `That's ${tapped} — ${target} flashes amber`,
          wrongTapTimed: (tapped, target) =>
            `−2s · That's ${tapped} — Look for ${target} in amber`,
          wrongBadge: 'WRONG',
          timedTitle: menuIsEs
            ? 'Modo Rápido · Sprint de 60 segundos'
            : 'Timed Mode · 60-Second Sprint',
          timedSubtitle: menuIsEs
            ? 'Toca para apuntar y mantén 0.6s o pulsa Confirmar · Error resta 2s y afecta tu precisión.'
            : 'Tap to preview, hold 0.6s or tap Confirm · Wrong answer costs 2s and affects accuracy.',
          startSprint: menuIsEs ? 'Iniciar Sprint (60s)' : 'Start Sprint (60s)',
          emptyCustomPlan: menuIsEs
            ? 'Este plano ya no tiene etiquetas activas.'
            : 'This plan has no active callouts left.',
          uploadAnother: menuIsEs ? 'Subir otro plano' : 'Upload another plan',
          deleteEmptyPlan: menuIsEs ? 'Eliminar plano vacío' : 'Delete empty plan',
        },
    summary: menuIsEs
      ? {
          timeUp: 'Tiempo terminado',
          planComplete: 'Plano completado',
          drillComplete: 'Repaso completado',
          newBest: 'Nuevo récord personal',
          mastered: 'Dominado',
          accuracy: 'Precisión',
          firstTry: 'Al 1er intento',
          bestAccuracy: 'Mejor',
          completionsLabel: (n) => (n === 1 ? '1 vez completado' : `${n} veces completado`),
          missedHeader: 'Piezas falladas en el 1er intento:',
          missedTapHint: 'Toca cualquiera para abrir su ficha completa',
          cleanRound: '100% al primer intento. Plano dominado sin errores.',
          practiceMissed: (count) => `Practicar falladas (${count})`,
          repeatSheet: 'Repetir plano',
          nextPlan: 'Siguiente plano',
          firstSheet: 'Siguiente plano (S-1)',
        }
      : {
          timeUp: "Time's Up",
          planComplete: 'Sheet Complete',
          drillComplete: 'Missed Review Complete',
          newBest: 'New Personal Best',
          mastered: 'Mastered',
          accuracy: 'Accuracy',
          firstTry: '1st Try',
          bestAccuracy: 'Best',
          completionsLabel: (n) => (n === 1 ? '1 completion' : `${n} completions`),
          missedHeader: 'Missed on 1st try:',
          missedTapHint: 'Tap any callout to open its full study card',
          cleanRound: '100% first-try accuracy. Sheet mastered with zero errors.',
          practiceMissed: (count) => `Practice Missed (${count})`,
          repeatSheet: 'Repeat Sheet',
          nextPlan: 'Next Sheet',
          firstSheet: 'Next Sheet (S-1)',
        },
    definitionModal: promptIsEs
      ? {
          headerTitle: 'Definición',
          langEsLabel: 'Español',
          langEnLabel: 'Inglés',
          peekNative: direction === 'es-en' ? 'Ver en español' : 'Ver en inglés',
          backToTarget: direction === 'es-en' ? 'Volver a inglés' : 'Volver a español',
          listenDefinitionEs: 'Escuchar definición',
          listenDefinitionEn: 'Escuchar en inglés',
          close: menuIsEs ? 'Cerrar' : 'Close',
        }
      : {
          headerTitle: 'Definition',
          langEsLabel: 'Spanish',
          langEnLabel: 'English',
          peekNative:
            direction === 'es-en'
              ? menuIsEs
                ? 'Ver en español'
                : 'Peek Spanish'
              : 'Peek English',
          backToTarget:
            direction === 'es-en'
              ? menuIsEs
                ? 'Volver a inglés'
                : 'Show English'
              : 'Show Spanish',
          listenDefinitionEs: 'Listen (ES)',
          listenDefinitionEn: 'Listen to definition',
          close: menuIsEs ? 'Cerrar' : 'Close',
        },
    flashcardModal: promptIsEs
      ? {
          listen: 'Escuchar',
          listenEn: 'Escuchar EN',
          listenEs: 'Escuchar ES',
          definition: 'Definición',
          deleteBtn: menuIsEs ? 'Eliminar' : 'Delete',
          priorityReview: (c) =>
            `Repaso prioritario · ${c} ${c === 1 ? 'fallo previo' : 'fallos previos'}`,
          spanishEquivalents: menuIsEs ? 'Equivalentes en español' : 'Spanish Equivalents',
          alsoOnSite: 'En obra también:',
          alternative: 'Alternativa:',
          specDecodedTitle: 'Qué significa la nota',
          whyItMattersTitle: 'Por qué importa',
          techNote: menuIsEs ? 'Nota técnica' : 'Field Note',
          prev: menuIsEs ? 'Anterior' : 'Prev',
          next: menuIsEs ? 'Siguiente' : 'Next',
          close: menuIsEs ? 'Cerrar' : 'Close',
        }
      : {
          listen: 'Listen',
          listenEn: 'Listen EN',
          listenEs: 'Listen ES',
          definition: 'Definition',
          deleteBtn: menuIsEs ? 'Eliminar' : 'Delete',
          priorityReview: (c) =>
            `Priority review · ${c} previous ${c === 1 ? 'miss' : 'misses'}`,
          spanishEquivalents: menuIsEs ? 'Equivalentes en español' : 'Spanish Equivalents',
          alsoOnSite: menuIsEs ? 'En obra también:' : 'Also heard on site:',
          alternative: menuIsEs ? 'Alternativa:' : 'Alternative:',
          specDecodedTitle: 'Spec Decoded',
          whyItMattersTitle: 'Why It Matters',
          techNote: menuIsEs ? 'Nota técnica' : 'Field Note',
          prev: menuIsEs ? 'Anterior' : 'Prev',
          next: menuIsEs ? 'Siguiente' : 'Next',
          close: menuIsEs ? 'Cerrar' : 'Close',
        },
  };
}
