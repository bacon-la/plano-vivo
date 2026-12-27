import type { LearningDirection, LevelId, ProficiencyLevel } from '../data/blueprints';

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
  };
  hud: {
    pts: string;
    streak: string;
    record: string;
    livesAria: (n: number) => string;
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
    gameOver: string;
    planComplete: string;
    newRecord: string;
    score: string;
    best: string;
    accuracy: string;
    taps: string;
    bestStreak: string;
    inARow: string;
    missedHeader: string;
    cleanRound: string;
    playAgain: string;
    repeatSheet: string;
    nextPlan: string;
    firstSheet: string;
    openStudy: string;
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
    techNote: string;
    prev: string;
    next: string;
    close: string;
  };
}

export function getUiCopy(
  proficiency: ProficiencyLevel,
  direction: LearningDirection = 'en-es'
): UiCopy {
  // EN -> ES:
  //   Beginner:     menus EN, prompts EN (only target term ES)
  //   Intermediate: menus EN, prompts ES
  //   Advanced:     menus ES, prompts ES
  // ES -> EN (exact mirror):
  //   Principiante: menus ES, prompts ES (only target term EN)
  //   Intermedio:   menus ES, prompts EN
  //   Avanzado:     menus EN, prompts EN
  // BILINGUAL (Bilingual Apprentice):
  //   Clean EN/bilingual UI chrome with both EN & ES terms shown side-by-side
  const menuIsEs =
    direction === 'bilingual'
      ? false
      : direction === 'en-es'
        ? proficiency === 'advanced'
        : proficiency !== 'advanced';
  const promptIsEs =
    direction === 'bilingual'
      ? false
      : direction === 'en-es'
        ? proficiency !== 'beginner'
        : proficiency === 'beginner';

  return {
    menuIsEs,
    promptIsEs,
    levelTabLabels: menuIsEs
      ? {
          'estructura-techo': 'MEP',
          plomeria: 'Plomería',
          electricidad: 'Eléctrico',
          'cuarto-mecanico': 'Mecánico',
        }
      : {
          'estructura-techo': 'MEP',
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
        }
      : {
          myPlans: 'My Plans',
          uploadPlan: 'Subir Plano',
          savedOfflineTitle: 'Saved offline plans',
          uploadNew: '+ Upload new',
          noCustomPlansLine1: 'No custom plans uploaded yet.',
          noCustomPlansLine2:
            'Use + Subir Plano to turn any PDF sheet or detail screenshot into an offline playable deck.',
          settingsLabel: 'Settings',
          audioMute: 'Mute voice and sounds',
          audioUnmute: 'Unmute voice and sounds',
          restartRound: 'Restart round',
          labelUnitSingular: 'callout',
          labelUnitPlural: 'callouts',
          partUnitPlural: 'parts',
        },
    hud: promptIsEs
      ? {
          pts: 'PTS',
          streak: 'RACHA',
          record: 'RÉCORD',
          livesAria: (n) => `${n} vidas restantes`,
        }
      : {
          pts: 'PTS',
          streak: 'STREAK',
          record: 'BEST',
          livesAria: (n) => `${n} hearts remaining`,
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
            ? '3 vidas · Toca para apuntar y mantén 0.6s o pulsa Confirmar · Error resta 1 vida y 2s.'
            : '3 hearts · Tap to preview, hold 0.6s or tap Confirm · Wrong answer costs 1 heart & 2s.',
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
            ? '3 vidas · Toca para apuntar y mantén 0.6s o pulsa Confirmar · Error resta 1 vida y 2s.'
            : '3 hearts · Tap to preview, hold 0.6s or tap Confirm · Wrong answer costs 1 heart & 2s.',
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
          gameOver: 'Fin del juego · Sin vidas',
          planComplete: 'Plano completado',
          newRecord: 'Nuevo récord',
          score: 'Puntos',
          best: 'Máx',
          accuracy: 'Precisión',
          taps: 'toques',
          bestStreak: 'Mejor racha',
          inARow: 'seguidos',
          missedHeader: 'Términos fallados (priorizados en tu próxima ronda):',
          cleanRound: 'Ronda limpia sin errores. Excelente dominio del plano.',
          playAgain: 'Jugar de nuevo',
          repeatSheet: 'Repetir plano',
          nextPlan: 'Siguiente plano',
          firstSheet: 'Siguiente plano (S-1)',
          openStudy: 'Abrir modo Estudio',
        }
      : {
          timeUp: "Time's Up",
          gameOver: 'Game Over · Out of Hearts',
          planComplete: 'Sheet Complete',
          newRecord: 'New High Score',
          score: 'Score',
          best: 'Best',
          accuracy: 'Accuracy',
          taps: 'taps',
          bestStreak: 'Best Streak',
          inARow: 'in a row',
          missedHeader: 'Terms missed (prioritized next round):',
          cleanRound: 'Clean sheet with zero errors. Great blueprint reading.',
          playAgain: 'Play Again',
          repeatSheet: 'Repeat Sheet',
          nextPlan: 'Next Sheet',
          firstSheet: 'Next Sheet (S-1)',
          openStudy: 'Open Study Mode',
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
          techNote: menuIsEs ? 'Nota técnica' : 'Field Note',
          prev: menuIsEs ? 'Anterior' : 'Prev',
          next: menuIsEs ? 'Siguiente' : 'Next',
          close: menuIsEs ? 'Cerrar' : 'Close',
        },
  };
}
