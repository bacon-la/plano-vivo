export type RegionCode = 'obra' | 'formal' | 'espana';
export type GameMode = 'identificar' | 'rapido' | 'estudio';
export type LevelId = 'estructura-techo' | 'aberturas-acabados' | 'cuarto-mecanico';

export interface TermVariant {
  article: string;
  term: string;
  spoken: string;
  altSlang?: string;
}

export interface BlueprintHotspot {
  id: string;
  code: string; // Blueprint callout index e.g. A1, B3
  /** Normalized viewBox percentage coordinates (0-100) */
  xPct: number;
  yPct: number;
  /** Generous invisible hit radius in normalized width percentage */
  hitRadiusPct: number;
  /** SVG path strings in blueprint viewBox coordinates (0 0 1000 660) that highlight the element */
  highlightPaths: string[];
  /** Optional filled polygon/rect highlight in blueprint viewBox coordinates */
  highlightFillPaths?: string[];
  /** Vocabulary across all three regional registers + English */
  variants: Record<RegionCode, TermVariant>;
  english: string;
  fieldNote: string;
}

export interface BlueprintSvgPath {
  d: string;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  fillOpacity?: number;
  strokeDasharray?: string;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  opacity?: number;
}

export interface BlueprintDimension {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  offset?: number;
}

export interface BlueprintLevel {
  id: LevelId;
  sheetNumber: string;
  title: string;
  subtitle: string;
  scaleLabel: string;
  viewBoxWidth: number;
  viewBoxHeight: number;
  /** Background structural geometry rendered behind interactive hotspots */
  basePaths: BlueprintSvgPath[];
  /** Architectural hatching/detail lines rendered softly */
  detailPaths: BlueprintSvgPath[];
  /** Architectural dimension callout lines */
  dimensions: BlueprintDimension[];
  /** Static architectural title/note annotations inside the drawing */
  annotations: Array<{ x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end' }>;
  hotspots: BlueprintHotspot[];
}

export const REGION_META: Record<
  RegionCode,
  { label: string; shortLabel: string; description: string; speechLangs: string[] }
> = {
  obra: {
    label: 'Obra (MX/SW)',
    shortLabel: 'Obra',
    description: 'Mexican & US Southwest jobsite Spanish',
    speechLangs: ['es-MX', 'es-US', 'es-419', 'es-ES'],
  },
  formal: {
    label: 'Formal (LatAm)',
    shortLabel: 'Formal',
    description: 'Standard textbook & architectural LatAm Spanish',
    speechLangs: ['es-MX', 'es-US', 'es-419', 'es-CO', 'es-ES'],
  },
  espana: {
    label: 'España',
    shortLabel: 'España',
    description: 'Peninsular Spanish construction terminology',
    speechLangs: ['es-ES', 'es-419', 'es-MX'],
  },
};

export function formatCallout(hotspot: BlueprintHotspot, region: RegionCode): string {
  const v = hotspot.variants[region];
  return v.article ? `${v.article} ${v.term}` : v.term;
}

export const BLUEPRINT_LEVELS: BlueprintLevel[] = [
  // =========================================================================
  // LEVEL 1: ESTRUCTURA Y TECHO (FRAMING & ROOF)
  // =========================================================================
  {
    id: 'estructura-techo',
    sheetNumber: 'A-101',
    title: 'Estructura y Techo',
    subtitle: 'Framing & Roof Cutaway',
    scaleLabel: 'ESC 1:50',
    viewBoxWidth: 1000,
    viewBoxHeight: 660,
    basePaths: [
      // Ground / Grade datum line
      { d: 'M 48 564 H 952', stroke: '#334155', strokeWidth: 2, strokeDasharray: '10 6' },
      // Foundation stepped footing & stem wall (cimientos)
      {
        d: 'M 155 524 H 845 V 576 H 872 V 604 H 128 V 576 H 155 Z',
        fill: '#1e293b',
        fillOpacity: 0.9,
        stroke: '#94a3b8',
        strokeWidth: 2.5,
        strokeLinejoin: 'round',
      },
      // Foundation cutaway stem detail line
      { d: 'M 155 576 H 845', stroke: '#64748b', strokeWidth: 1.5 },
      // Floor deck / subfloor rim band (piso)
      {
        d: 'M 168 496 H 834 V 524 H 168 Z',
        fill: '#1e293b',
        fillOpacity: 0.75,
        stroke: '#cbd5e1',
        strokeWidth: 2.2,
      },
      // Main exterior framed walls outline
      {
        d: 'M 176 296 H 826 V 496 H 176 Z',
        fill: '#0f172a',
        fillOpacity: 0.55,
        stroke: '#cbd5e1',
        strokeWidth: 2.4,
      },
      // Double top plate
      { d: 'M 176 306 H 826', stroke: '#94a3b8', strokeWidth: 1.6 },
      // Window/Door rough opening cutout (center bay)
      {
        d: 'M 412 364 H 566 V 496 H 412 Z',
        fill: '#0b1222',
        fillOpacity: 0.95,
        stroke: '#94a3b8',
        strokeWidth: 2,
      },
      // Header beam above rough opening (dintel)
      {
        d: 'M 398 340 H 580 V 364 H 398 Z',
        fill: '#1e293b',
        fillOpacity: 0.95,
        stroke: '#e2e8f0',
        strokeWidth: 2.4,
      },
      // Left & Right Jambs (jamba)
      {
        d: 'M 398 364 H 414 V 496 H 398 Z',
        fill: '#1e293b',
        stroke: '#cbd5e1',
        strokeWidth: 1.8,
      },
      {
        d: 'M 564 364 H 580 V 496 H 564 Z',
        fill: '#1e293b',
        stroke: '#cbd5e1',
        strokeWidth: 1.8,
      },
      // Roof silhouette (Main Hip Roof on Left + Intersecting Gable Wing on Right)
      // Main hip roof left face
      {
        d: 'M 108 296 L 336 118 L 610 118 L 560 296 Z',
        fill: '#0f172a',
        fillOpacity: 0.6,
        stroke: '#e2e8f0',
        strokeWidth: 2.6,
        strokeLinejoin: 'round',
      },
      // Intersecting right gable roof wing (covered with shingles)
      {
        d: 'M 610 118 L 748 164 L 892 296 L 560 296 Z',
        fill: '#1e293b',
        fillOpacity: 0.8,
        stroke: '#e2e8f0',
        strokeWidth: 2.6,
        strokeLinejoin: 'round',
      },
      // Right gable fascia & soffit return
      {
        d: 'M 748 164 L 892 296 L 870 306 L 748 190 L 634 296 L 560 296',
        stroke: '#cbd5e1',
        strokeWidth: 2,
        fill: 'none',
      },
      // Left eave overhang & fascia (aleros)
      {
        d: 'M 108 296 L 176 296 L 176 312 L 116 312 Z',
        fill: '#1e293b',
        stroke: '#e2e8f0',
        strokeWidth: 2,
      },
      // Right eave fascia return
      {
        d: 'M 826 296 H 892 V 310 H 826 Z',
        fill: '#1e293b',
        stroke: '#cbd5e1',
        strokeWidth: 1.8,
      },
      // Roof sheathing cutaway zone (revestimiento) between exposed rafters and valley
      {
        d: 'M 468 118 H 610 L 560 296 H 434 Z',
        fill: '#1e3a5f',
        fillOpacity: 0.45,
        stroke: '#94a3b8',
        strokeWidth: 2,
      },
      // Ridge board beam (caballete)
      {
        d: 'M 336 112 H 612 V 124 H 336 Z',
        fill: '#1e293b',
        stroke: '#f8fafc',
        strokeWidth: 2.2,
      },
    ],
    detailPaths: [
      // Exposed left roof rafters (vigas) inside open framing zone
      { d: 'M 336 124 L 182 296', stroke: '#cbd5e1', strokeWidth: 2.4 },
      { d: 'M 370 124 L 244 296', stroke: '#cbd5e1', strokeWidth: 2.4 },
      { d: 'M 404 124 L 306 296', stroke: '#cbd5e1', strokeWidth: 2.4 },
      { d: 'M 438 124 L 368 296', stroke: '#cbd5e1', strokeWidth: 2.4 },
      { d: 'M 468 124 L 434 296', stroke: '#94a3b8', strokeWidth: 2 },
      // Jack rafters meeting hip beam (limatesa)
      { d: 'M 294 152 L 145 296', stroke: '#64748b', strokeWidth: 1.5 },
      { d: 'M 252 184 L 210 296', stroke: '#64748b', strokeWidth: 1.5 },
      { d: 'M 208 218 L 176 296', stroke: '#64748b', strokeWidth: 1.5 },
      // Hip line double thickness
      { d: 'M 336 118 L 108 296', stroke: '#f8fafc', strokeWidth: 3 },
      // Valley crease line (valle)
      { d: 'M 610 118 L 560 296', stroke: '#f8fafc', strokeWidth: 3 },
      { d: 'M 616 126 L 568 296', stroke: '#64748b', strokeWidth: 1.4, strokeDasharray: '5 4' },
      // Sheathing panel seam lines (OSB / plywood 4x8 sheet joints)
      { d: 'M 455 178 H 592', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 444 236 H 576', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 526 118 L 512 178', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 548 178 L 534 236', stroke: '#64748b', strokeWidth: 1.3 },
      // Shingle courses on right roof wing (tejas)
      { d: 'M 602 150 H 732', stroke: '#94a3b8', strokeWidth: 1.4 },
      { d: 'M 594 176 H 760', stroke: '#94a3b8', strokeWidth: 1.4 },
      { d: 'M 586 202 H 788', stroke: '#94a3b8', strokeWidth: 1.4 },
      { d: 'M 578 228 H 818', stroke: '#94a3b8', strokeWidth: 1.4 },
      { d: 'M 570 254 H 846', stroke: '#94a3b8', strokeWidth: 1.4 },
      { d: 'M 563 276 H 870', stroke: '#94a3b8', strokeWidth: 1.4 },
      // Vertical shingle tab notches
      {
        d: 'M 636 150 V 176 M 678 150 V 176 M 718 150 V 176 M 618 176 V 202 M 662 176 V 202 M 706 176 V 202 M 748 176 V 202 M 640 202 V 228 M 684 202 V 228 M 728 202 V 228 M 772 202 V 228 M 614 228 V 254 M 658 228 V 254 M 702 228 V 254 M 746 228 V 254 M 790 228 V 254 M 636 254 V 276 M 680 254 V 276 M 724 254 V 276 M 768 254 V 276 M 812 254 V 276',
        stroke: '#64748b',
        strokeWidth: 1.1,
      },
      // Wall framing studs (paredes) - Left bay
      {
        d: 'M 206 306 V 496 M 238 306 V 496 M 270 306 V 496 M 302 306 V 496 M 334 306 V 496 M 366 306 V 496',
        stroke: '#64748b',
        strokeWidth: 2,
      },
      // Wall diagonal let-in brace on left wall
      { d: 'M 176 490 L 334 308', stroke: '#475569', strokeWidth: 1.4, strokeDasharray: '6 4' },
      // Cripple studs above header
      { d: 'M 442 306 V 340 M 488 306 V 340 M 534 306 V 340', stroke: '#64748b', strokeWidth: 1.8 },
      // Right wall framing bay
      {
        d: 'M 612 306 V 496 M 646 306 V 496 M 680 306 V 496 M 714 306 V 496 M 748 306 V 496 M 782 306 V 496',
        stroke: '#64748b',
        strokeWidth: 1.8,
      },
      // Floor joist cutaway marks inside floor deck (piso)
      {
        d: 'M 206 496 V 524 M 256 496 V 524 M 306 496 V 524 M 356 496 V 524 M 406 496 V 524 M 456 496 V 524 M 506 496 V 524 M 556 496 V 524 M 606 496 V 524 M 656 496 V 524 M 706 496 V 524 M 756 496 V 524 M 806 496 V 524',
        stroke: '#64748b',
        strokeWidth: 1.4,
      },
      // Floor joist X-bridging hint on right floor bay
      { d: 'M 656 496 L 706 524 M 706 496 L 656 524 M 756 496 L 806 524 M 806 496 L 756 524', stroke: '#475569', strokeWidth: 1.1 },
      // Concrete diagonal hatch & aggregate ticks in foundation (cimientos)
      {
        d: 'M 176 576 L 204 524 M 236 576 L 264 524 M 296 576 L 324 524 M 356 576 L 384 524 M 416 576 L 444 524 M 476 576 L 504 524 M 536 576 L 564 524 M 596 576 L 624 524 M 656 576 L 684 524 M 716 576 L 744 524 M 776 576 L 804 524',
        stroke: '#334155',
        strokeWidth: 1.2,
      },
      // Anchor bolts in foundation
      { d: 'M 222 524 V 554 M 588 524 V 554 M 788 524 V 554', stroke: '#94a3b8', strokeWidth: 1.6 },
    ],
    dimensions: [
      { x1: 88, y1: 118, x2: 88, y2: 296, label: '2.40m' },
      { x1: 88, y1: 296, x2: 88, y2: 496, label: '2.75m' },
      { x1: 155, y1: 632, x2: 845, y2: 632, label: '11.40m' },
    ],
    annotations: [
      { x: 928, y: 554, text: 'N.P.T. ±0.00', anchor: 'end' },
      { x: 928, y: 112, text: 'PEND. 6:12', anchor: 'end' },
    ],
    hotspots: [
      {
        id: 'caballete',
        code: '01',
        xPct: 47,
        yPct: 18,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 336 112 H 612 V 124 H 336 Z'],
        highlightFillPaths: ['M 336 112 H 612 V 124 H 336 Z'],
        variants: {
          formal: { article: 'el', term: 'caballete', spoken: 'el caballete' },
          obra: { article: 'el', term: 'caballete', spoken: 'el caballete', altSlang: 'el ridge / la cumbrera' },
          espana: { article: 'la', term: 'cumbrera', spoken: 'la cumbrera' },
        },
        english: 'Ridge (Ridge Board)',
        fieldNote: 'Horizontal peak member where opposing roof rafters meet at the top.',
      },
      {
        id: 'limatesa',
        code: '02',
        xPct: 23,
        yPct: 30,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 336 118 L 108 296'],
        variants: {
          formal: { article: 'la', term: 'limatesa', spoken: 'la limatesa' },
          obra: { article: 'la', term: 'limatesa', spoken: 'la limatesa', altSlang: 'el hip / el lomo' },
          espana: { article: 'la', term: 'limatesa', spoken: 'la limatesa' },
        },
        english: 'Hip (Hip Rafter)',
        fieldNote: 'External inclined angle where two sloped roof planes meet outward.',
      },
      {
        id: 'vigas',
        code: '03',
        xPct: 36,
        yPct: 33,
        hitRadiusPct: 5.5,
        highlightPaths: [
          'M 336 124 L 182 296',
          'M 370 124 L 244 296',
          'M 404 124 L 306 296',
          'M 438 124 L 368 296',
        ],
        variants: {
          formal: { article: 'las', term: 'vigas', spoken: 'las vigas' },
          obra: { article: 'los', term: 'cabios / vigas', spoken: 'los cabios, o las vigas', altSlang: 'los rafters' },
          espana: { article: 'los', term: 'pares de cubierta', spoken: 'los pares de cubierta' },
        },
        english: 'Rafters / Roof Beams',
        fieldNote: 'Sloped structural framing members transferring roof load to the walls.',
      },
      {
        id: 'revestimiento',
        code: '04',
        xPct: 51.5,
        yPct: 31,
        hitRadiusPct: 5.2,
        highlightPaths: ['M 468 118 H 610 L 560 296 H 434 Z'],
        highlightFillPaths: ['M 468 118 H 610 L 560 296 H 434 Z'],
        variants: {
          formal: { article: 'el', term: 'revestimiento', spoken: 'el revestimiento' },
          obra: { article: 'el', term: 'triplay / plywood', spoken: 'el triplay', altSlang: 'la madera de cubierta' },
          espana: { article: 'el', term: 'tablero estructural', spoken: 'el tablero estructural' },
        },
        english: 'Roof Sheathing (Decking)',
        fieldNote: 'OSB or plywood structural sheets nailed over rafters before underlayment.',
      },
      {
        id: 'valle',
        code: '05',
        xPct: 59,
        yPct: 37,
        hitRadiusPct: 5.2,
        highlightPaths: ['M 610 118 L 560 296'],
        variants: {
          formal: { article: 'el', term: 'valle', spoken: 'el valle' },
          obra: { article: 'el', term: 'valle', spoken: 'el valle', altSlang: 'la limahoya / el canal' },
          espana: { article: 'la', term: 'limahoya', spoken: 'la limahoya' },
        },
        english: 'Roof Valley',
        fieldNote: 'Internal V-channel where two intersecting roof slopes direct rainwater.',
      },
      {
        id: 'tejas',
        code: '06',
        xPct: 75,
        yPct: 32,
        hitRadiusPct: 6,
        highlightPaths: ['M 610 118 L 748 164 L 892 296 L 560 296 Z'],
        highlightFillPaths: ['M 610 118 L 748 164 L 892 296 L 560 296 Z'],
        variants: {
          formal: { article: 'las', term: 'tejas', spoken: 'las tejas' },
          obra: { article: 'las', term: 'tejas', spoken: 'las tejas', altSlang: 'el shingo / shingle' },
          espana: { article: 'las', term: 'tejas', spoken: 'las tejas' },
        },
        english: 'Roof Shingles',
        fieldNote: 'Overlapping exterior weatherproofing courses laid from eave to ridge.',
      },
      {
        id: 'aleros',
        code: '07',
        xPct: 14,
        yPct: 46,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 108 296 L 176 296 L 176 312 L 116 312 Z'],
        highlightFillPaths: ['M 108 296 L 176 296 L 176 312 L 116 312 Z'],
        variants: {
          formal: { article: 'los', term: 'aleros', spoken: 'los aleros' },
          obra: { article: 'los', term: 'aleros', spoken: 'los aleros', altSlang: 'el volado / el overhang' },
          espana: { article: 'los', term: 'aleros', spoken: 'los aleros' },
        },
        english: 'Eaves (Overhang)',
        fieldNote: 'Lower roof edge projecting beyond the exterior wall to shed rain.',
      },
      {
        id: 'paredes',
        code: '08',
        xPct: 26,
        yPct: 61,
        hitRadiusPct: 6,
        highlightPaths: ['M 176 306 H 388 V 496 H 176 Z'],
        highlightFillPaths: ['M 176 306 H 388 V 496 H 176 Z'],
        variants: {
          formal: { article: 'las', term: 'paredes', spoken: 'las paredes' },
          obra: { article: 'las', term: 'paredes', spoken: 'las paredes', altSlang: 'el framing / los muros' },
          espana: { article: 'los', term: 'muros de carga', spoken: 'los muros de carga' },
        },
        english: 'Walls (Framed Walls)',
        fieldNote: 'Vertical structural stud assemblies enclosing the floor plan.',
      },
      {
        id: 'dintel',
        code: '09',
        xPct: 49,
        yPct: 53,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 398 340 H 580 V 364 H 398 Z'],
        highlightFillPaths: ['M 398 340 H 580 V 364 H 398 Z'],
        variants: {
          formal: { article: 'el', term: 'dintel', spoken: 'el dintel' },
          obra: { article: 'el', term: 'cabezal', spoken: 'el cabezal', altSlang: 'el dintel / el header' },
          espana: { article: 'el', term: 'cargadero', spoken: 'el cargadero', altSlang: 'el dintel' },
        },
        english: 'Header (Lintel)',
        fieldNote: 'Load-bearing horizontal beam spanning across a window or door opening.',
      },
      {
        id: 'jamba',
        code: '10',
        xPct: 57.5,
        yPct: 66,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 564 364 H 580 V 496 H 564 Z', 'M 398 364 H 414 V 496 H 398 Z'],
        highlightFillPaths: ['M 564 364 H 580 V 496 H 564 Z'],
        variants: {
          formal: { article: 'la', term: 'jamba', spoken: 'la jamba' },
          obra: { article: 'la', term: 'jamba', spoken: 'la jamba', altSlang: 'el poste / trimmer' },
          espana: { article: 'la', term: 'jamba', spoken: 'la jamba' },
        },
        english: 'Jamb (Side Post)',
        fieldNote: 'Vertical framing side members supporting the header at an opening.',
      },
      {
        id: 'piso',
        code: '11',
        xPct: 74,
        yPct: 77,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 168 496 H 834 V 524 H 168 Z'],
        highlightFillPaths: ['M 600 496 H 834 V 524 H 600 Z'],
        variants: {
          formal: { article: 'el', term: 'piso', spoken: 'el piso' },
          obra: { article: 'el', term: 'piso / entrepiso', spoken: 'el piso', altSlang: 'el subfloor' },
          espana: { article: 'el', term: 'forjado de suelo', spoken: 'el forjado de suelo' },
        },
        english: 'Floor Deck (Subfloor)',
        fieldNote: 'Joist and deck platform resting on the sill plate above the foundation.',
      },
      {
        id: 'cimientos',
        code: '12',
        xPct: 38,
        yPct: 86,
        hitRadiusPct: 6,
        highlightPaths: ['M 155 524 H 845 V 576 H 872 V 604 H 128 V 576 H 155 Z'],
        highlightFillPaths: ['M 155 524 H 845 V 576 H 872 V 604 H 128 V 576 H 155 Z'],
        variants: {
          formal: { article: 'los', term: 'cimientos', spoken: 'los cimientos' },
          obra: { article: 'la', term: 'cimentación', spoken: 'la cimentación', altSlang: 'los cimientos / el footing' },
          espana: { article: 'la', term: 'cimentación', spoken: 'la cimentación', altSlang: 'las zapatas' },
        },
        english: 'Foundation (Footings)',
        fieldNote: 'Reinforced concrete footings and stem walls anchoring the structure.',
      },
    ],
  },

  // =========================================================================
  // LEVEL 2: ABERTURAS Y ACABADOS (OPENINGS & ROUGH-IN)
  // =========================================================================
  {
    id: 'aberturas-acabados',
    sheetNumber: 'A-204',
    title: 'Aberturas y Acabados',
    subtitle: 'Wall Section & MEP Rough-In',
    scaleLabel: 'ESC 1:20',
    viewBoxWidth: 1000,
    viewBoxHeight: 660,
    basePaths: [
      // Ceiling / Top double plate
      {
        d: 'M 96 74 H 904 V 114 H 96 Z',
        fill: '#1e293b',
        stroke: '#cbd5e1',
        strokeWidth: 2.2,
      },
      { d: 'M 96 94 H 904', stroke: '#64748b', strokeWidth: 1.4 },
      // Subfloor base band
      {
        d: 'M 72 574 H 928 V 610 H 72 Z',
        fill: '#0f172a',
        stroke: '#64748b',
        strokeWidth: 2,
      },
      // Bottom Plate (placa inferior)
      {
        d: 'M 96 544 H 904 V 574 H 96 Z',
        fill: '#1e293b',
        stroke: '#e2e8f0',
        strokeWidth: 2.4,
      },
      // Main wall cavity background
      {
        d: 'M 96 114 H 904 V 544 H 96 Z',
        fill: '#0b1222',
        fillOpacity: 0.7,
        stroke: '#475569',
        strokeWidth: 1.8,
      },
      // Vertical framing studs (montantes)
      // Stud 1 (left edge)
      { d: 'M 96 114 H 124 V 544 H 96 Z', fill: '#1e293b', stroke: '#94a3b8', strokeWidth: 1.8 },
      // Stud 2 (featured exposed stud - montante)
      { d: 'M 244 114 H 274 V 544 H 244 Z', fill: '#1e293b', stroke: '#e2e8f0', strokeWidth: 2.2 },
      // Stud 3
      { d: 'M 382 114 H 412 V 544 H 382 Z', fill: '#1e293b', stroke: '#cbd5e1', strokeWidth: 2 },
      // Stud 4
      { d: 'M 512 114 H 542 V 544 H 512 Z', fill: '#1e293b', stroke: '#cbd5e1', strokeWidth: 2 },
      // Window king/jack studs
      { d: 'M 612 114 H 640 V 544 H 612 Z', fill: '#1e293b', stroke: '#cbd5e1', strokeWidth: 2 },
      { d: 'M 874 114 H 904 V 544 H 874 Z', fill: '#1e293b', stroke: '#cbd5e1', strokeWidth: 2 },
      // Cripple studs beneath window sill
      { d: 'M 694 452 V 544 M 756 452 V 544 M 818 452 V 544', stroke: '#64748b', strokeWidth: 2 },
      // Drywall cutaway sheet on far left (panel de yeso)
      {
        d: 'M 96 114 H 246 L 236 220 L 214 272 L 242 356 L 204 438 L 222 544 H 96 Z',
        fill: '#24344d',
        fillOpacity: 0.92,
        stroke: '#e2e8f0',
        strokeWidth: 2.4,
        strokeLinejoin: 'round',
      },
      // Electrical Conduit (conducto) entering top plate down to junction box
      {
        d: 'M 448 48 V 326 H 460 V 48 Z',
        fill: '#334155',
        stroke: '#e2e8f0',
        strokeWidth: 2,
      },
      // Junction Box (caja de registro)
      {
        d: 'M 420 326 H 488 V 394 H 420 Z',
        fill: '#1e293b',
        stroke: '#f8fafc',
        strokeWidth: 2.4,
      },
      // Plumbing Pipe (tubería) - vertical riser + horizontal rough-in branch
      {
        d: 'M 548 214 H 564 V 592 H 548 Z',
        fill: '#1e3a5f',
        stroke: '#e2e8f0',
        strokeWidth: 2.2,
      },
      {
        d: 'M 382 442 H 556 V 458 H 382 Z',
        fill: '#1e3a5f',
        stroke: '#e2e8f0',
        strokeWidth: 2.2,
      },
      // Window Frame outer casing (marco)
      {
        d: 'M 640 162 H 874 V 422 H 640 Z',
        fill: '#1e293b',
        stroke: '#f8fafc',
        strokeWidth: 2.6,
      },
      // Window glazing opening inside frame
      {
        d: 'M 664 186 H 850 V 408 H 664 Z',
        fill: '#0b1829',
        stroke: '#94a3b8',
        strokeWidth: 1.8,
      },
      // Window Sill & Stool (alféizar)
      {
        d: 'M 622 420 H 892 V 452 H 622 Z',
        fill: '#24344d',
        stroke: '#f8fafc',
        strokeWidth: 2.4,
      },
    ],
    detailPaths: [
      // Drywall gypsum screw dimples and tapered edge note lines
      { d: 'M 116 154 H 124 M 116 254 H 124 M 116 354 H 124 M 116 454 H 124', stroke: '#94a3b8', strokeWidth: 2 },
      { d: 'M 104 330 H 232', stroke: '#64748b', strokeWidth: 1.2, strokeDasharray: '6 4' },
      // Stud wood grain hatching on featured stud
      { d: 'M 254 140 V 260 M 264 210 V 390 M 254 360 V 510', stroke: '#475569', strokeWidth: 1.1 },
      // Fiberglass batt insulation classic architectural wave (aislamiento) in Bay 2
      {
        d: 'M 280 132 C 374 132, 374 166, 280 166 C 374 166, 374 200, 280 200 C 374 200, 374 234, 280 234 C 374 234, 374 268, 280 268 C 374 268, 374 302, 280 302 C 374 302, 374 336, 280 336 C 374 336, 374 370, 280 370 C 374 370, 374 404, 280 404 C 374 404, 374 438, 280 438 C 374 438, 374 472, 280 472 C 374 472, 374 506, 280 506 C 374 506, 374 536, 280 536',
        stroke: '#94a3b8',
        strokeWidth: 2,
        fill: 'none',
      },
      // Conduit couplings & mounting strap
      { d: 'M 443 164 H 465 M 443 248 H 465 M 443 318 H 465', stroke: '#f8fafc', strokeWidth: 2.2 },
      // Junction box internal knockouts & wire loops
      { d: 'M 432 338 H 476 V 382 H 432 Z', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 446 352 C 446 344, 464 344, 464 358 C 464 370, 444 372, 444 362', stroke: '#94a3b8', strokeWidth: 1.6, fill: 'none' },
      // Pipe elbow fitting collars & top cap
      { d: 'M 544 214 H 568 M 544 438 H 568 M 544 462 H 568 M 404 438 V 462', stroke: '#f8fafc', strokeWidth: 2 },
      // Window mullions & glass reflection lines
      { d: 'M 757 186 V 408 M 664 297 H 850', stroke: '#64748b', strokeWidth: 1.8 },
      { d: 'M 684 236 L 724 198 M 692 252 L 736 210 M 782 372 L 826 328', stroke: '#334155', strokeWidth: 1.5 },
      // Window sill apron molding line
      { d: 'M 632 436 H 882', stroke: '#94a3b8', strokeWidth: 1.4 },
      // Bottom plate nail plate & wood section marks
      { d: 'M 140 558 H 220 M 290 558 H 370 M 430 558 H 500', stroke: '#64748b', strokeWidth: 1.3 },
    ],
    dimensions: [
      { x1: 259, y1: 42, x2: 397, y2: 42, label: '406mm O.C.' },
      { x1: 640, y1: 136, x2: 874, y2: 136, label: '1.20m' },
      { x1: 944, y1: 162, x2: 944, y2: 452, label: '1.35m' },
    ],
    annotations: [
      { x: 164, y: 142, text: '13mm', anchor: 'middle' },
      { x: 328, y: 128, text: 'R-19', anchor: 'middle' },
      { x: 582, y: 230, text: 'Ø 19mm', anchor: 'start' },
    ],
    hotspots: [
      {
        id: 'panel-de-yeso',
        code: '01',
        xPct: 16.5,
        yPct: 44,
        hitRadiusPct: 6,
        highlightPaths: ['M 96 114 H 246 L 236 220 L 214 272 L 242 356 L 204 438 L 222 544 H 96 Z'],
        highlightFillPaths: ['M 96 114 H 246 L 236 220 L 214 272 L 242 356 L 204 438 L 222 544 H 96 Z'],
        variants: {
          formal: { article: 'el', term: 'panel de yeso', spoken: 'el panel de yeso' },
          obra: { article: 'la', term: 'tablaroca', spoken: 'la tablaroca', altSlang: 'el chirrok / drywall' },
          espana: { article: 'la', term: 'placa de pladur', spoken: 'la placa de pladur', altSlang: 'cartón-yeso' },
        },
        english: 'Drywall (Gypsum Board)',
        fieldNote: 'Interior gypsum board sheets fastened over framing after rough-in inspection.',
      },
      {
        id: 'montante',
        code: '02',
        xPct: 26,
        yPct: 29,
        hitRadiusPct: 5.2,
        highlightPaths: ['M 244 114 H 274 V 544 H 244 Z'],
        highlightFillPaths: ['M 244 114 H 274 V 544 H 244 Z'],
        variants: {
          formal: { article: 'el', term: 'montante', spoken: 'el montante' },
          obra: { article: 'el', term: 'barrote / poste', spoken: 'el barrote', altSlang: 'el stud / el 2x4' },
          espana: { article: 'el', term: 'montante', spoken: 'el montante', altSlang: 'pie derecho' },
        },
        english: 'Wall Stud',
        fieldNote: 'Vertical framing member spaced at 16" (406mm) on center.',
      },
      {
        id: 'aislamiento',
        code: '03',
        xPct: 33,
        yPct: 56,
        hitRadiusPct: 5.8,
        highlightPaths: ['M 274 120 H 382 V 540 H 274 Z'],
        highlightFillPaths: ['M 274 120 H 382 V 540 H 274 Z'],
        variants: {
          formal: { article: 'el', term: 'aislamiento', spoken: 'el aislamiento' },
          obra: { article: 'el', term: 'aislante', spoken: 'el aislante', altSlang: 'la insulación / la fibra' },
          espana: { article: 'el', term: 'aislamiento térmico', spoken: 'el aislamiento térmico', altSlang: 'lana mineral' },
        },
        english: 'Insulation (Batt)',
        fieldNote: 'Thermal and acoustic batt installed snugly inside stud cavities.',
      },
      {
        id: 'conducto',
        code: '04',
        xPct: 45.4,
        yPct: 27,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 448 48 V 326 H 460 V 48 Z'],
        highlightFillPaths: ['M 448 48 V 326 H 460 V 48 Z'],
        variants: {
          formal: { article: 'el', term: 'conducto', spoken: 'el conducto' },
          obra: { article: 'el', term: 'tubo conduit', spoken: 'el tubo conduit', altSlang: 'la tubería eléctrica' },
          espana: { article: 'el', term: 'tubo corrugado', spoken: 'el tubo corrugado', altSlang: 'canalización' },
        },
        english: 'Electrical Conduit',
        fieldNote: 'Protective EMT or PVC raceway routing electrical conductors through walls.',
      },
      {
        id: 'caja-de-registro',
        code: '05',
        xPct: 45.4,
        yPct: 54.5,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 420 326 H 488 V 394 H 420 Z'],
        highlightFillPaths: ['M 420 326 H 488 V 394 H 420 Z'],
        variants: {
          formal: { article: 'la', term: 'caja de registro', spoken: 'la caja de registro' },
          obra: { article: 'la', term: 'chalupa / caja', spoken: 'la chalupa', altSlang: 'el box / caja eléctrica' },
          espana: { article: 'la', term: 'caja de empalmes', spoken: 'la caja de empalmes', altSlang: 'caja de registro' },
        },
        english: 'Junction Box (J-Box)',
        fieldNote: 'Metal or PVC enclosure housing wire splices, switches, or receptacles.',
      },
      {
        id: 'tuberia',
        code: '06',
        xPct: 55.6,
        yPct: 68,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 548 214 H 564 V 592 H 548 Z', 'M 382 442 H 556 V 458 H 382 Z'],
        highlightFillPaths: ['M 548 214 H 564 V 592 H 548 Z', 'M 382 442 H 556 V 458 H 382 Z'],
        variants: {
          formal: { article: 'la', term: 'tubería', spoken: 'la tubería' },
          obra: { article: 'la', term: 'tubería', spoken: 'la tubería', altSlang: 'la plomería / la pipa' },
          espana: { article: 'la', term: 'tubería de fontanería', spoken: 'la tubería de fontanería' },
        },
        english: 'Plumbing Pipe',
        fieldNote: 'Copper, PEX, or PVC water supply and drain lines roughed through studs.',
      },
      {
        id: 'placa-inferior',
        code: '07',
        xPct: 33,
        yPct: 84.5,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 96 544 H 904 V 574 H 96 Z'],
        highlightFillPaths: ['M 210 544 H 520 V 574 H 210 Z'],
        variants: {
          formal: { article: 'la', term: 'placa inferior', spoken: 'la placa inferior' },
          obra: { article: 'la', term: 'solera inferior', spoken: 'la solera inferior', altSlang: 'el bottom plate / el canal' },
          espana: { article: 'el', term: 'canal inferior', spoken: 'el canal inferior', altSlang: 'solera de arranque' },
        },
        english: 'Bottom Plate (Sole Plate)',
        fieldNote: 'Horizontal base plate anchored to the deck that anchors all wall studs.',
      },
      {
        id: 'marco',
        code: '08',
        xPct: 76,
        yPct: 26,
        hitRadiusPct: 5.8,
        highlightPaths: ['M 640 162 H 874 V 422 H 640 Z', 'M 664 186 H 850 V 408 H 664 Z'],
        highlightFillPaths: ['M 640 162 H 874 V 186 H 640 Z'],
        variants: {
          formal: { article: 'el', term: 'marco', spoken: 'el marco' },
          obra: { article: 'el', term: 'marco', spoken: 'el marco', altSlang: 'el frame / el contramarco' },
          espana: { article: 'el', term: 'cerco / marco', spoken: 'el cerco', altSlang: 'premarco' },
        },
        english: 'Window Frame',
        fieldNote: 'Perimeter sash and casing assembly squaring the window unit in the opening.',
      },
      {
        id: 'alfeizar',
        code: '09',
        xPct: 76,
        yPct: 66,
        hitRadiusPct: 5.8,
        highlightPaths: ['M 622 420 H 892 V 452 H 622 Z'],
        highlightFillPaths: ['M 622 420 H 892 V 452 H 622 Z'],
        variants: {
          formal: { article: 'el', term: 'alféizar', spoken: 'el alféizar' },
          obra: { article: 'el', term: 'repisón / alféizar', spoken: 'el repisón', altSlang: 'el sill / el antepecho' },
          espana: { article: 'el', term: 'alféizar', spoken: 'el alféizar', altSlang: 'vierteaguas' },
        },
        english: 'Window Sill',
        fieldNote: 'Horizontal bottom ledge beneath the window frame that sheds water outward.',
      },
    ],
  },

  // =========================================================================
  // LEVEL 3: CUARTO MECÁNICO / TI (COMMERCIAL MEP)
  // =========================================================================
  {
    id: 'cuarto-mecanico',
    sheetNumber: 'M-301',
    title: 'Cuarto Mecánico / TI',
    subtitle: 'Commercial MEP & Plenum',
    scaleLabel: 'ESC 1:25',
    viewBoxWidth: 1000,
    viewBoxHeight: 660,
    basePaths: [
      // Structural concrete deck above plenum
      {
        d: 'M 72 48 H 928 V 74 H 72 Z',
        fill: '#1e293b',
        stroke: '#94a3b8',
        strokeWidth: 2,
      },
      // Room floor slab
      {
        d: 'M 72 578 H 928 V 608 H 72 Z',
        fill: '#1e293b',
        stroke: '#94a3b8',
        strokeWidth: 2.2,
      },
      // Room outer walls
      {
        d: 'M 92 74 H 908 V 578 H 92 Z',
        fill: '#0b1222',
        fillOpacity: 0.65,
        stroke: '#64748b',
        strokeWidth: 2,
      },
      // Rectangular HVAC Main Supply Ductwork (conductos de aire)
      {
        d: 'M 96 96 H 596 V 176 H 96 Z',
        fill: '#1e293b',
        stroke: '#f8fafc',
        strokeWidth: 2.5,
      },
      // Duct branch drop down to air diffuser
      {
        d: 'M 278 176 H 326 V 256 H 278 Z',
        fill: '#162336',
        stroke: '#cbd5e1',
        strokeWidth: 2,
      },
      // Cable Tray (charola portacables) in upper right plenum
      {
        d: 'M 642 122 H 904 V 156 H 642 Z',
        fill: '#1e293b',
        stroke: '#e2e8f0',
        strokeWidth: 2.2,
      },
      // Suspended Ceiling T-Bar Grid plane (retícula de plafón)
      {
        d: 'M 92 254 H 908 L 872 294 H 128 Z',
        fill: '#162336',
        fillOpacity: 0.85,
        stroke: '#cbd5e1',
        strokeWidth: 2.2,
        strokeLinejoin: 'round',
      },
      // Air Diffuser mounted flush in ceiling grid (difusor de aire)
      {
        d: 'M 244 256 H 360 L 348 292 H 256 Z',
        fill: '#0f172a',
        stroke: '#f8fafc',
        strokeWidth: 2.2,
      },
      // Fire Protection Main Pipe & Sprinkler Drop (rociador contra incendios)
      {
        d: 'M 476 206 H 614 V 218 H 476 Z',
        fill: '#331c24',
        stroke: '#e2e8f0',
        strokeWidth: 1.8,
      },
      {
        d: 'M 516 218 H 528 V 298 H 516 Z',
        fill: '#331c24',
        stroke: '#f8fafc',
        strokeWidth: 2,
      },
      // Sprinkler deflector assembly below ceiling
      {
        d: 'M 508 298 H 536 L 529 318 H 515 Z',
        fill: '#1e293b',
        stroke: '#f8fafc',
        strokeWidth: 2,
      },
      // Electrical Panel Cabinet on left wall (tablero eléctrico)
      {
        d: 'M 126 350 H 264 V 540 H 126 Z',
        fill: '#1e293b',
        stroke: '#f8fafc',
        strokeWidth: 2.6,
      },
      // Conduit risers feeding electrical panel from plenum
      {
        d: 'M 152 294 V 350 M 174 294 V 350 M 196 294 V 350 M 218 294 V 350',
        stroke: '#94a3b8',
        strokeWidth: 3,
      },
      // Mechanical Pipe Riser & Shutoff Valve (válvula de cierre)
      {
        d: 'M 402 294 H 422 V 578 H 402 Z',
        fill: '#1e3a5f',
        stroke: '#cbd5e1',
        strokeWidth: 2,
      },
      // Valve body & handwheel
      {
        d: 'M 388 466 H 436 V 508 H 388 Z',
        fill: '#1e293b',
        stroke: '#f8fafc',
        strokeWidth: 2.2,
      },
      {
        d: 'M 362 478 H 388 M 362 456 V 518',
        stroke: '#f8fafc',
        strokeWidth: 3.2,
        strokeLinecap: 'round',
      },
      // Fire-Rated Glazing commercial partition on right (acristalamiento cortafuego)
      {
        d: 'M 562 332 H 880 V 578 H 562 Z',
        fill: '#16253b',
        stroke: '#f8fafc',
        strokeWidth: 2.6,
      },
      // Inner glazing panes (two tall fire-rated vision lites)
      {
        d: 'M 580 350 H 712 V 560 H 580 Z',
        fill: '#0b1829',
        stroke: '#94a3b8',
        strokeWidth: 1.8,
      },
      {
        d: 'M 730 350 H 862 V 560 H 730 Z',
        fill: '#0b1829',
        stroke: '#94a3b8',
        strokeWidth: 1.8,
      },
    ],
    detailPaths: [
      // Hanger threaded rods from concrete deck to HVAC duct & cable tray
      { d: 'M 180 74 V 96 M 420 74 V 96 M 560 74 V 96 M 700 74 V 122 M 850 74 V 122', stroke: '#64748b', strokeWidth: 1.5 },
      // HVAC Duct sheet-metal cross-breaks (X creases) and flange seams
      {
        d: 'M 220 96 V 176 M 360 96 V 176 M 500 96 V 176',
        stroke: '#cbd5e1',
        strokeWidth: 2,
      },
      {
        d: 'M 96 96 L 220 176 M 220 96 L 96 176 M 220 96 L 360 176 M 360 96 L 220 176 M 360 96 L 500 176 M 500 96 L 360 176',
        stroke: '#475569',
        strokeWidth: 1.2,
      },
      // Cable tray ladder rungs & bundled cables
      {
        d: 'M 672 122 V 156 M 706 122 V 156 M 740 122 V 156 M 774 122 V 156 M 808 122 V 156 M 842 122 V 156 M 876 122 V 156',
        stroke: '#64748b',
        strokeWidth: 1.6,
      },
      { d: 'M 642 134 H 904 M 642 144 H 904', stroke: '#94a3b8', strokeWidth: 1.4 },
      // Ceiling grid T-bar perspective cross-tees
      {
        d: 'M 190 254 L 210 294 M 390 254 L 398 294 M 486 254 L 490 294 M 586 254 L 580 294 M 686 254 L 672 294 M 786 254 L 764 294',
        stroke: '#64748b',
        strokeWidth: 1.5,
      },
      { d: 'M 110 274 H 890', stroke: '#64748b', strokeWidth: 1.4 },
      // Air diffuser concentric louver blades
      { d: 'M 264 266 H 340 M 272 276 H 332 M 280 284 H 324', stroke: '#94a3b8', strokeWidth: 1.4 },
      // Sprinkler spray arc hint
      { d: 'M 502 326 Q 522 336 542 326', stroke: '#64748b', strokeWidth: 1.4, strokeDasharray: '4 3', fill: 'none' },
      // Electrical panel inner dead-front & dual breaker columns
      { d: 'M 142 368 H 248 V 522 H 142 Z', stroke: '#64748b', strokeWidth: 1.5 },
      { d: 'M 195 384 V 508', stroke: '#475569', strokeWidth: 1.4 },
      {
        d: 'M 156 392 H 184 M 156 408 H 184 M 156 424 H 184 M 156 440 H 184 M 156 456 H 184 M 156 472 H 184 M 156 488 H 184 M 206 392 H 234 M 206 408 H 234 M 206 424 H 234 M 206 440 H 234 M 206 456 H 234 M 206 472 H 234 M 206 488 H 234',
        stroke: '#94a3b8',
        strokeWidth: 2,
      },
      // Fire-rated wired glazing diamond mesh subtle hint
      {
        d: 'M 580 410 L 640 350 M 580 470 L 700 350 M 580 530 L 712 398 M 610 560 L 712 458 M 670 560 L 712 518 M 730 410 L 790 350 M 730 470 L 850 350 M 730 530 L 862 398 M 760 560 L 862 458 M 820 560 L 862 518',
        stroke: '#253952',
        strokeWidth: 1.2,
      },
      {
        d: 'M 580 458 L 682 560 M 580 398 L 712 530 M 610 350 L 712 452 M 730 458 L 832 560 M 730 398 L 862 530 M 760 350 L 862 452',
        stroke: '#253952',
        strokeWidth: 1.2,
      },
    ],
    dimensions: [
      { x1: 58, y1: 74, x2: 58, y2: 274, label: 'PLENUM 1.2m' },
      { x1: 58, y1: 274, x2: 58, y2: 578, label: '2.90m' },
      { x1: 562, y1: 628, x2: 880, y2: 628, label: 'UL 60-MIN' },
    ],
    annotations: [
      { x: 195, y: 342, text: '277/480V', anchor: 'middle' },
      { x: 721, y: 344, text: 'RF-60', anchor: 'middle' },
      { x: 604, y: 196, text: 'NFPA-13', anchor: 'end' },
    ],
    hotspots: [
      {
        id: 'conductos-aire',
        code: '01',
        xPct: 34,
        yPct: 20.5,
        hitRadiusPct: 6,
        highlightPaths: ['M 96 96 H 596 V 176 H 96 Z'],
        highlightFillPaths: ['M 96 96 H 596 V 176 H 96 Z'],
        variants: {
          formal: { article: 'los', term: 'conductos de aire', spoken: 'los conductos de aire' },
          obra: { article: 'la', term: 'ductería', spoken: 'la ductería', altSlang: 'los ductos de aire' },
          espana: { article: 'los', term: 'conductos de climatización', spoken: 'los conductos de climatización' },
        },
        english: 'HVAC Ductwork',
        fieldNote: 'Galvanized sheet-metal supply and return trunks suspended in the plenum.',
      },
      {
        id: 'charola-portacables',
        code: '02',
        xPct: 77.5,
        yPct: 21,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 642 122 H 904 V 156 H 642 Z'],
        highlightFillPaths: ['M 642 122 H 904 V 156 H 642 Z'],
        variants: {
          formal: { article: 'la', term: 'charola portacables', spoken: 'la charola portacables' },
          obra: { article: 'la', term: 'charola', spoken: 'la charola', altSlang: 'el cable tray' },
          espana: { article: 'la', term: 'bandeja portacables', spoken: 'la bandeja portacables' },
        },
        english: 'Cable Tray',
        fieldNote: 'Overhead ladder tray routing low-voltage data and control cabling.',
      },
      {
        id: 'difusor-aire',
        code: '03',
        xPct: 30,
        yPct: 41.5,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 244 256 H 360 L 348 292 H 256 Z'],
        highlightFillPaths: ['M 244 256 H 360 L 348 292 H 256 Z'],
        variants: {
          formal: { article: 'el', term: 'difusor de aire', spoken: 'el difusor de aire' },
          obra: { article: 'la', term: 'rejilla / difusor', spoken: 'la rejilla', altSlang: 'la ventila / el difusor' },
          espana: { article: 'el', term: 'difusor de impulsión', spoken: 'el difusor de impulsión' },
        },
        english: 'Supply Air Diffuser',
        fieldNote: 'Louvered ceiling terminal distributing conditioned air evenly across a TI suite.',
      },
      {
        id: 'rociador',
        code: '04',
        xPct: 52.2,
        yPct: 46,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 516 218 H 528 V 298 H 516 Z', 'M 508 298 H 536 L 529 318 H 515 Z'],
        highlightFillPaths: ['M 508 298 H 536 L 529 318 H 515 Z'],
        variants: {
          formal: { article: 'el', term: 'rociador contra incendios', spoken: 'el rociador contra incendios' },
          obra: { article: 'el', term: 'rociador / espríncler', spoken: 'el rociador', altSlang: 'la cabeza de espríncler' },
          espana: { article: 'el', term: 'rociador automático', spoken: 'el rociador automático' },
        },
        english: 'Fire Sprinkler Head',
        fieldNote: 'Heat-activated NFPA fire suppression head dropping through the ceiling plane.',
      },
      {
        id: 'reticula-plafon',
        code: '05',
        xPct: 76,
        yPct: 41.5,
        hitRadiusPct: 5.8,
        highlightPaths: ['M 92 254 H 908 L 872 294 H 128 Z'],
        highlightFillPaths: ['M 580 254 H 908 L 872 294 H 580 Z'],
        variants: {
          formal: { article: 'la', term: 'retícula de plafón', spoken: 'la retícula de plafón' },
          obra: { article: 'el', term: 'plafón reticular', spoken: 'el plafón reticular', altSlang: 'la tee / el ceiling grid' },
          espana: { article: 'el', term: 'falso techo registrable', spoken: 'el falso techo registrable' },
        },
        english: 'Suspended Ceiling Grid',
        fieldNote: 'Modular T-bar suspension grid holding removable acoustic tiles below the plenum.',
      },
      {
        id: 'tablero-electrico',
        code: '06',
        xPct: 19.5,
        yPct: 67.5,
        hitRadiusPct: 6,
        highlightPaths: ['M 126 350 H 264 V 540 H 126 Z'],
        highlightFillPaths: ['M 126 350 H 264 V 540 H 126 Z'],
        variants: {
          formal: { article: 'el', term: 'tablero eléctrico', spoken: 'el tablero eléctrico' },
          obra: { article: 'el', term: 'panel eléctrico', spoken: 'el panel eléctrico', altSlang: 'la caja de bréikers' },
          espana: { article: 'el', term: 'cuadro eléctrico', spoken: 'el cuadro eléctrico' },
        },
        english: 'Electrical Panel (Panelboard)',
        fieldNote: 'Commercial circuit breaker enclosure distributing branch power across the floor.',
      },
      {
        id: 'valvula-cierre',
        code: '07',
        xPct: 40.5,
        yPct: 74,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 388 466 H 436 V 508 H 388 Z', 'M 362 478 H 388 M 362 456 V 518'],
        highlightFillPaths: ['M 388 466 H 436 V 508 H 388 Z'],
        variants: {
          formal: { article: 'la', term: 'válvula de cierre', spoken: 'la válvula de cierre' },
          obra: { article: 'la', term: 'llave de paso', spoken: 'la llave de paso', altSlang: 'la válvula / el shutoff' },
          espana: { article: 'la', term: 'llave de corte', spoken: 'la llave de corte', altSlang: 'válvula de seccionamiento' },
        },
        english: 'Shutoff Valve (Isolation Valve)',
        fieldNote: 'Manual mechanical isolation valve used to shut down water or riser service.',
      },
      {
        id: 'acristalamiento-cortafuego',
        code: '08',
        xPct: 72,
        yPct: 69,
        hitRadiusPct: 6.2,
        highlightPaths: ['M 562 332 H 880 V 578 H 562 Z'],
        highlightFillPaths: ['M 580 350 H 712 V 560 H 580 Z', 'M 730 350 H 862 V 560 H 730 Z'],
        variants: {
          formal: { article: 'el', term: 'acristalamiento cortafuego', spoken: 'el acristalamiento cortafuego' },
          obra: { article: 'el', term: 'vidrio cortafuego', spoken: 'el vidrio cortafuego', altSlang: 'el fire glass' },
          espana: { article: 'el', term: 'vidrio cortafuegos', spoken: 'el vidrio cortafuegos', altSlang: 'acristalamiento EI-60' },
        },
        english: 'Fire-Rated Glazing',
        fieldNote: 'Tested fire-resistant glass assembly in steel mullions preserving corridor egress.',
      },
    ],
  },
];

export function getLevelById(id: LevelId): BlueprintLevel {
  return BLUEPRINT_LEVELS.find((l) => l.id === id) ?? BLUEPRINT_LEVELS[0];
}
