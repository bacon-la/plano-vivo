export type RegionCode = 'obra' | 'formal' | 'espana';
export type DefinitionLang = 'es' | 'en';
export type InterfaceLang = 'en' | 'es';
export type ProficiencyLevel = 'beginner' | 'intermediate' | 'advanced';
export type LearningDirection = 'en-es' | 'es-en' | 'bilingual' | 'plan-reading';
export type BilingualQuizStyle = 'learn' | 'function-test';
export type GameMode = 'identificar' | 'rapido' | 'estudio';
export type LevelId =
  | 'estructura-techo'
  | 'plomeria'
  | 'electricidad'
  | 'cuarto-mecanico';

export type TradeTag = 'Framing' | 'Plumbing' | 'Electrical' | 'MEP' | 'Finishes';

export const TRADE_TAGS: TradeTag[] = [
  'Framing',
  'Plumbing',
  'Electrical',
  'MEP',
  'Finishes',
];

export interface TermVariant {
  article: string;
  term: string;
  spoken: string;
  altSlang?: string;
}

export interface BlueprintHotspot {
  id: string;
  code: string;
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
  /** Short, clear 1-sentence jobsite definition in Spanish */
  definitionEs: string;
  /** Same short, clear 1-sentence jobsite definition in English */
  definitionEn: string;
  /** Plain-language breakdown of drafting abbreviations/specs (empty if simple noun) */
  specDecodedEs?: string;
  specDecodedEn?: string;
  /** Concise 1-sentence field consequence / code reason explaining why it's required */
  whyItMattersEs?: string;
  whyItMattersEn?: string;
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
  basePaths: BlueprintSvgPath[];
  detailPaths: BlueprintSvgPath[];
  dimensions: BlueprintDimension[];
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

export function formatCallout(
  item: { variants: Record<RegionCode, TermVariant> },
  region: RegionCode
): string {
  const v = item.variants[region];
  return v.article ? `${v.article} ${v.term}` : v.term;
}

export function getDefinition(
  item: { definitionEs: string; definitionEn: string },
  lang: DefinitionLang
): string {
  return lang === 'en' ? item.definitionEn : item.definitionEs;
}

export function getTargetTerm(
  item: { variants: Record<RegionCode, TermVariant>; english: string },
  direction: LearningDirection,
  region: RegionCode
): string {
  if (direction === 'bilingual' || direction === 'plan-reading') {
    return `${item.english} / ${formatCallout(item, region)}`;
  }
  return direction === 'es-en' ? item.english : formatCallout(item, region);
}

export function getReferenceTerm(
  item: { variants: Record<RegionCode, TermVariant>; english: string },
  direction: LearningDirection,
  region: RegionCode
): string {
  if (direction === 'bilingual' || direction === 'plan-reading') {
    return `${item.english} / ${formatCallout(item, region)}`;
  }
  return direction === 'es-en' ? formatCallout(item, region) : item.english;
}

export function getDefaultDefinitionLang(
  direction: LearningDirection,
  proficiency: ProficiencyLevel
): DefinitionLang {
  if (direction === 'bilingual' || direction === 'plan-reading') {
    return 'en';
  }
  if (direction === 'es-en') {
    return proficiency === 'beginner' ? 'es' : 'en';
  }
  return proficiency === 'beginner' ? 'en' : 'es';
}

interface LiteracyNote {
  specDecodedEn: string;
  specDecodedEs: string;
  whyItMattersEn: string;
  whyItMattersEs: string;
}

const BUILT_IN_LITERACY_NOTES: Record<string, LiteracyNote> = {
  caballete: {
    specDecodedEn: '',
    specDecodedEs: '',
    whyItMattersEn: 'Aligns opposing rafters at the peak and keeps the roof plane straight under wind and gravity loads.',
    whyItMattersEs: 'Alinea los cabios opuestos en la cumbre y mantiene recto el techo bajo cargas de viento y peso.',
  },
  limatesa: {
    specDecodedEn: '',
    specDecodedEs: '',
    whyItMattersEn: 'Carries jack rafters along the outer corner so intersecting roof slopes resist sagging and wind uplift.',
    whyItMattersEs: 'Soporta los cabios cortos en la esquina exterior para que el techo no se cuelgue ni se levante con el viento.',
  },
  vigas: {
    specDecodedEn: 'Typically called out on plans with size & spacing (e.g., 2x8 @ 16" O.C. = 16 inches center-to-center).',
    specDecodedEs: 'En planos suele indicarse con medida y separación (ej. 2x8 @ 16" O.C. = 16 pulgadas de centro a centro).',
    whyItMattersEn: 'Transfers roof dead weight and snow or wind loads safely down into the load-bearing exterior walls.',
    whyItMattersEs: 'Transfiere el peso del techo y las cargas de viento o nieve de forma segura hacia las paredes de carga.',
  },
  revestimiento: {
    specDecodedEn: 'OSB = Oriented Strand Board structural wood panels nailed across rafters (usually 1/2" or 5/8" CDX/OSB).',
    specDecodedEs: 'OSB = tablero estructural de virutas orientadas clavado sobre las vigas (normalmente de 1/2" o 5/8").',
    whyItMattersEn: 'Creates a rigid structural diaphragm that ties rafters together and gives roofing nails solid holding power.',
    whyItMattersEs: 'Forma un diafragma rígido que amarra las vigas y da agarre firme a los clavos de la teja.',
  },
  valle: {
    specDecodedEn: '',
    specDecodedEs: '',
    whyItMattersEn: 'Concentrates heavy roof runoff into one channel—improper flashing here is the #1 source of roof leaks.',
    whyItMattersEs: 'Concentra gran volumen de agua lluvia en un solo canal; un mal botaguas aquí es la causa #1 de goteras.',
  },
  tejas: {
    specDecodedEn: '',
    specDecodedEs: '',
    whyItMattersEn: 'Forms the primary exterior weather shield that sheds rain and UV rays before water can rot the decking.',
    whyItMattersEs: 'Forma la barrera exterior principal contra lluvia y sol para evitar que la humedad pudra la madera del techo.',
  },
  aleros: {
    specDecodedEn: '',
    specDecodedEs: '',
    whyItMattersEn: 'Throws rainwater clear of exterior siding and foundations while sheltering attic soffit intake vents.',
    whyItMattersEs: 'Aleja el agua lluvia de las paredes y cimientos mientras protege las rejillas de ventilación del ático.',
  },
  paredes: {
    specDecodedEn: 'Often noted as 2x4 or 2x6 @ 16" O.C. (studs spaced 16 inches center-to-center) with double top plates.',
    specDecodedEs: 'Suele anotarse como 2x4 o 2x6 @ 16" O.C. (postes cada 16 pulgadas al centro) con doble solera superior.',
    whyItMattersEn: 'Transfers vertical roof and floor loads to the foundation and resists lateral wind or seismic shear.',
    whyItMattersEs: 'Transfiere las cargas verticales del techo al cimiento y resiste fuerzas laterales de viento o sismo.',
  },
  dintel: {
    specDecodedEn: 'Lintel / Header (e.g., (2) 2x10 HDR) = doubled solid lumber or LVL beam spanning over a rough opening.',
    specDecodedEs: 'Dintel / Header (ej. (2) 2x10 HDR) = viga doble de madera o LVL que cruza arriba de puertas o ventanas.',
    whyItMattersEn: 'Prevents roof and upper-wall weight from crushing window frames or jamming doors out of square.',
    whyItMattersEs: 'Evita que el peso del techo aplaste el marco de la ventana o trabe las puertas fuera de escuadra.',
  },
  jamba: {
    specDecodedEn: 'King & Jack (Trimmer) studs = full-height side stud paired with a shorter stud carrying the header.',
    specDecodedEs: 'Poste rey y poste cargador (jack stud) = postes laterales que sostienen los extremos del dintel.',
    whyItMattersEn: 'Carries concentrated header loads straight down to the floor plate so openings stay plumb and pass framing inspection.',
    whyItMattersEs: 'Baja el peso concentrado del dintel hasta el piso para que el vano quede a plomo y pase inspección.',
  },
  piso: {
    specDecodedEn: 'Subfloor (e.g., 3/4" T&G) = 3/4-inch tongue-and-groove structural panels glued and nailed over floor joists.',
    specDecodedEs: 'Subpiso (ej. 3/4" T&G) = tableros machihembrados de 3/4" pegados y clavados sobre las vigas del piso.',
    whyItMattersEn: 'Distributes foot traffic and furniture loads evenly across joists and prevents floor squeaks or bouncy finishes.',
    whyItMattersEs: 'Reparte el peso de personas y muebles sobre las vigas y evita pisos flojos o rechinidos.',
  },
  cimientos: {
    specDecodedEn: 'Footing / Stem Wall (often noted with #4 rebar @ 16" O.C. and anchor bolts @ 6\'-0" O.C. max).',
    specDecodedEs: 'Zapata y muro de cimentación (normalmente con varilla #4 y pernos de anclaje mínimo cada 6 pies).',
    whyItMattersEn: 'Spreads the entire building load onto stable soil below frost depth to stop differential settling and wall cracks.',
    whyItMattersEs: 'Reparte todo el peso del edificio sobre suelo firme para evitar hundimientos y grietas estructurales.',
  },
  inodoro: {
    specDecodedEn: 'WC (Water Closet) on plumbing plans = toilet fixture rough-in, standard 12" from finished wall to flange center.',
    specDecodedEs: 'WC (Water Closet) en planos de plomería = inodoro, normalmente con centro del drenaje a 12" de la pared terminada.',
    whyItMattersEn: 'Must sit on a level closet flange with a tight wax ring so sewage and sewer gas never leak into the subfloor.',
    whyItMattersEs: 'Debe quedar nivelado sobre su brida con sello hermético para evitar fugas de aguas negras y malos olores.',
  },
  'valvula-principal': {
    specDecodedEn: 'Main Shutoff / Ball Valve = full-port quarter-turn isolation valve on the incoming domestic cold water main.',
    specDecodedEs: 'Válvula principal / de bola = llave de paso de cuarto de vuelta en la entrada principal de agua potable.',
    whyItMattersEn: 'Lets crews or owners cut water to the entire building in seconds during a burst pipe emergency or repair.',
    whyItMattersEs: 'Permite cortar el agua de todo el edificio en segundos ante una ruptura de tubería o reparación.',
  },
  'tubo-ventilacion': {
    specDecodedEn: 'VTR (Vent Thru Roof) = vertical vent pipe extending through the roof to equalize drain-line air pressure.',
    specDecodedEs: 'VTR (Vent Thru Roof) = tubería vertical de ventilación que sale por el techo para igualar la presión del drenaje.',
    whyItMattersEn: 'Prevents negative suction from pulling water out of P-traps, keeping toxic sewer gas out of occupied rooms.',
    whyItMattersEs: 'Evita que la succión vacíe el sello de agua de los sifones, impidiendo que entren gases de drenaje.',
  },
  lavabo: {
    specDecodedEn: 'LAV = Lavatory (bathroom sink); plans specify hot/cold stub-out height and drain rough-in above finished floor.',
    specDecodedEs: 'LAV = Lavabo de baño; los planos indican la altura de salidas de agua y desagüe sobre el piso terminado.',
    whyItMattersEn: 'Accurate rough-in height keeps the drain and supply lines hidden inside the vanity without awkward fittings.',
    whyItMattersEs: 'Una altura exacta en obra negra mantiene las conexiones ocultas dentro del mueble sin adaptaciones forzadas.',
  },
  sifon: {
    specDecodedEn: 'P-Trap = U-shaped bend (usually 1-1/4" or 1-1/2" tubular) holding a 2"–4" standing water seal.',
    specDecodedEs: 'Sifón en P (P-Trap) = codo en forma de U (1-1/4" o 1-1/2") que retiene un sello permanente de agua.',
    whyItMattersEn: 'Blocks foul sewer odors and flammable methane gas from rising back through the sink drain—strictly required by code.',
    whyItMattersEs: 'Bloquea malos olores y gases del drenaje para que no suban por el lavabo; es obligatorio por código.',
  },
  'llave-de-paso': {
    specDecodedEn: '1/2" x 3/8" Angle Stop = quarter-turn shutoff stepping down from 1/2" wall stub-out to 3/8" compression supply.',
    specDecodedEs: 'Llave angular 1/2" x 3/8" = válvula de cuarto de vuelta que reduce de salida de 1/2" a manguera de 3/8".',
    whyItMattersEn: 'Isolates a single sink or toilet for faucet replacement without shutting down water to the rest of the building.',
    whyItMattersEs: 'Permite reparar un solo lavabo o inodoro sin cortar el agua al resto de la casa o edificio.',
  },
  'manguera-suministro': {
    specDecodedEn: '3/8" Comp x 1/2" FIP = braided stainless flex connector linking the angle stop to the faucet tailpiece.',
    specDecodedEs: '3/8" Comp x 1/2" FIP = manguera trenzada de acero que conecta la llave angular con la rosca del grifo.',
    whyItMattersEn: 'Withstands continuous water pressure while preventing kinked lines and sudden under-sink flooding.',
    whyItMattersEs: 'Soporta presión constante de agua evitando dobleces y fugas repentinas debajo del lavabo.',
  },
  'tuberia-desague': {
    specDecodedEn: 'DWV (Drain-Waste-Vent) = Schedule 40 PVC or ABS pipe pitched at 1/4" per foot (2% minimum gravity slope).',
    specDecodedEs: 'DWV (Drenaje-Residuos-Ventilación) = tubería PVC cédula 40 o ABS con pendiente mínima de 1/4" por pie (2%).',
    whyItMattersEn: 'Maintains proper gravity slope so solids and wastewater clear cleanly without clogging or failing rough-in inspection.',
    whyItMattersEs: 'Mantiene la pendiente correcta por gravedad para evitar taponamientos y aprobar la inspección de plomería.',
  },
  'tablero-electrico-res': {
    specDecodedEn: '200A Main Service Panel = primary load center housing the main disconnect, branch breakers, neutral, and ground bars.',
    specDecodedEs: 'Tablero principal (ej. 200A) = centro de carga con interruptor general, pastillas derivadas y barras de neutro y tierra.',
    whyItMattersEn: 'Organizes and protects every branch circuit while requiring 36" clear working space in front to pass NEC inspection.',
    whyItMattersEs: 'Protege y distribuye todos los circuitos y exige espacio libre frontal (36") para pasar inspección eléctrica.',
  },
  'interruptor-automatico': {
    specDecodedEn: '15A / 20A Breaker (CB) = overcurrent device sized to match wire gauge (14 AWG = 15A, 12 AWG = 20A).',
    specDecodedEs: 'Pastilla / Breaker 15A o 20A = protección calibrada al calibre del cable (calibre 14 = 15A, calibre 12 = 20A).',
    whyItMattersEn: 'Trips power automatically during an overload or short circuit before conductors overheat and ignite wall framing.',
    whyItMattersEs: 'Corta la corriente ante sobrecarga o cortocircuito antes de que el cable se recaliente y cause un incendio.',
  },
  'cable-a-tierra': {
    specDecodedEn: 'EGC (Equipment Grounding Conductor) = bare copper or green insulated wire bonded to metal boxes and panel ground bar.',
    specDecodedEs: 'EGC (Conductor de puesta a tierra) = cable de cobre desnudo o verde unido a cajas metálicas y barra de tierra.',
    whyItMattersEn: 'Provides a low-resistance fault path that trips the breaker instantly instead of leaving metal fixtures energized.',
    whyItMattersEs: 'Da una ruta segura a la corriente de falla para disparar la pastilla y evitar descargas eléctricas mortales.',
  },
  'conducto-elec': {
    specDecodedEn: 'EMT (Electrical Metallic Tubing) = thin-wall galvanized steel conduit sized by trade diameter (1/2", 3/4", 1").',
    specDecodedEs: 'EMT (Tubería metálica eléctrica) = tubo delgado de acero galvanizado por diámetro comercial (1/2", 3/4", 1").',
    whyItMattersEn: 'Shields exposed wiring from mechanical impact and allows crews to pull replacement conductors safely later.',
    whyItMattersEs: 'Protege el cableado expuesto contra golpes físicos y permite recablear fácilmente sin abrir paredes.',
  },
  'caja-registro-elec': {
    specDecodedEn: 'J-Box (Junction Box) = metal or PVC enclosure sized by wire-fill count and kept permanently accessible.',
    specDecodedEs: 'J-Box (Caja de registro) = caja metálica o PVC dimensionada por cantidad de cables y siempre accesible.',
    whyItMattersEn: 'NEC code forbids buried wire splices—containing every splice inside an accessible box prevents hidden arc fires.',
    whyItMattersEs: 'El código prohíbe empalmes ocultos; encerrarlos en una caja accesible evita incendios por arcos eléctricos.',
  },
  cableado: {
    specDecodedEn: 'NM-B (Romex) = Non-Metallic sheathed cable; 12/2 yellow jacket = 20A circuits, 14/2 white jacket = 15A circuits.',
    specDecodedEs: 'NM-B (Romex) = cable forrado no metálico; forro amarillo 12/2 para 20A y blanco 14/2 para 15A.',
    whyItMattersEn: 'Matching wire gauge to breaker amperage prevents voltage drop, melted insulation, and failed rough-in inspections.',
    whyItMattersEs: 'Usar el calibre correcto según la pastilla evita sobrecalentamiento del aislamiento y rechazos de inspección.',
  },
  apagador: {
    specDecodedEn: 'Mounted ~48" A.F.F. (Above Finished Floor) on the latch side of doorways for code/ADA reach compliance.',
    specDecodedEs: 'Montado aprox. a 48" A.F.F. (sobre piso terminado) del lado de la chapa de la puerta por norma y accesibilidad.',
    whyItMattersEn: 'Correct mounting side and height ensure safe room entry lighting and compliance with accessibility standards.',
    whyItMattersEs: 'Colocarlo a la altura y lado correctos da acceso seguro a la luz al entrar y cumple normas de accesibilidad.',
  },
  tomacorriente: {
    specDecodedEn: '120V Duplex Receptacle (often noted GFCI near water or TR = Tamper-Resistant in dwellings), ~18" A.F.F.',
    specDecodedEs: 'Contacto dúplex 120V (GFCI cerca de agua o TR a prueba de niños en viviendas), normalmente a 18" sobre piso.',
    whyItMattersEn: 'Correct hot/neutral/ground polarity and GFCI protection in wet areas prevent shock hazards and pass final inspection.',
    whyItMattersEs: 'Conectar bien fase, neutro y tierra (y GFCI en zonas húmedas) evita descargas y aprueba la inspección final.',
  },
  'conductos-aire': {
    specDecodedEn: 'HVAC Supply/Return Trunk (e.g., 24x12 SA / RA) = rectangular sheet-metal duct dimensions in inches.',
    specDecodedEs: 'Ducto principal HVAC (ej. 24x12 SA / RA) = medidas en pulgadas del ducto metálico de suministro o retorno.',
    whyItMattersEn: 'Proper sizing, sealing, and hangers prevent air leaks, noisy vibration, and uneven heating or cooling across suites.',
    whyItMattersEs: 'Un buen sellado y soporte evita fugas de aire, ruidos y zonas mal climatizadas en el edificio.',
  },
  'charola-portacables': {
    specDecodedEn: 'LV Cable Tray = overhead ladder rack routing low-voltage data, fire alarm, and BMS control cabling.',
    specDecodedEs: 'Charola LV = bandeja elevada tipo escalera para cables de datos, alarma contra incendio y control.',
    whyItMattersEn: 'Keeps low-voltage cabling separated from high-voltage power to prevent signal interference and simplify maintenance.',
    whyItMattersEs: 'Separa los cables de bajo voltaje de la alta tensión para evitar interferencias y facilitar el mantenimiento.',
  },
  'difusor-aire': {
    specDecodedEn: 'SAD (Supply Air Diffuser, e.g., 24x24 lay-in, 250 CFM) = ceiling air outlet rated by airflow in cubic feet/min.',
    specDecodedEs: 'SAD (Difusor de suministro, ej. 24x24, 250 CFM) = salida en plafón calibrada por flujo de aire.',
    whyItMattersEn: 'Balances airflow evenly across occupied rooms without drafts so the mechanical system passes TAB balancing.',
    whyItMattersEs: 'Distribuye el aire parejo sin corrientes molestas y permite aprobar el balanceo mecánico.',
  },
  rociador: {
    specDecodedEn: 'NFPA 13 Fire Sprinkler Head = heat-sensitive fusible/glass-bulb head spaced strictly by hazard coverage area.',
    specDecodedEs: 'Rociador NFPA 13 = cabeza contra incendio activada por calor con separación estricta por área de cobertura.',
    whyItMattersEn: 'Controls fire spread automatically in seconds; any obstruction or wrong ceiling clearance fails fire marshal inspection.',
    whyItMattersEs: 'Controla un incendio automáticamente en segundos; cualquier obstrucción reprueba la inspección de bomberos.',
  },
  'reticula-plafon': {
    specDecodedEn: 'ACT (Acoustic Ceiling Tile) 2x2 or 2x4 T-Bar Grid = suspended metal framing hung with seismic splay wires.',
    specDecodedEs: 'ACT (Plafón acústico) en retícula T de 2x2 o 2x4 = estructura suspendida con alambres antisísmicos.',
    whyItMattersEn: 'Conceals overhead MEP runs while staying removable for service—and seismic bracing prevents collapse in earthquakes.',
    whyItMattersEs: 'Oculta ductos y tuberías dejando acceso para servicio; los tirantes sísmicos evitan que colapse en un sismo.',
  },
  'tablero-electrico': {
    specDecodedEn: 'Panelboard (e.g., 277/480V or 120/208V 3-Phase) = commercial breaker panel fed from building switchgear.',
    specDecodedEs: 'Tablero comercial (ej. 277/480V o 120/208V trifásico) = panel de circuitos alimentado desde la subestación.',
    whyItMattersEn: 'Requires accurate circuit directory labeling and strict working clearance to prevent arc-flash injuries during service.',
    whyItMattersEs: 'Exige directorio de circuitos exacto y espacio libre reglamentario para evitar lesiones por arco eléctrico.',
  },
  'valvula-cierre': {
    specDecodedEn: 'ISO / OS&Y Isolation Valve = mechanical riser or branch shutoff valve (often tamper-monitored on fire risers).',
    specDecodedEs: 'Válvula de aislamiento (ISO / OS&Y) = llave mecánica en montante o ramal para aislar tramos del sistema.',
    whyItMattersEn: 'Allows maintenance teams to isolate one floor or mechanical zone without draining the entire building riser.',
    whyItMattersEs: 'Permite aislar un piso o zona mecánica para mantenimiento sin vaciar toda la tubería del edificio.',
  },
  'acristalamiento-cortafuego': {
    specDecodedEn: 'UL Fire-Rated Glazing (e.g., 60-MIN or 90-MIN rated glass & steel frame assembly tested per UL 263/UL 9).',
    specDecodedEs: 'Vidrio cortafuego certificado UL (ej. 60 o 90 min) = cristal especial en marco de acero probado contra fuego.',
    whyItMattersEn: 'Contains flames, smoke, and radiant heat along exit corridors so occupants can evacuate safely during a fire.',
    whyItMattersEs: 'Contiene llamas, humo y calor en pasillos de salida para que las personas evacúen con seguridad en un incendio.',
  },
};

export function getSpecDecoded(
  item: { id?: string; specDecodedEn?: string; specDecodedEs?: string },
  lang: InterfaceLang
): string {
  const direct = lang === 'en' ? item.specDecodedEn : item.specDecodedEs;
  if (typeof direct === 'string') {
    return direct.trim();
  }
  const builtIn = item.id ? BUILT_IN_LITERACY_NOTES[item.id] : undefined;
  if (builtIn) {
    return (lang === 'en' ? builtIn.specDecodedEn : builtIn.specDecodedEs).trim();
  }
  return '';
}

export function getWhyItMatters(
  item: { id?: string; whyItMattersEn?: string; whyItMattersEs?: string; fieldNote?: string },
  lang: InterfaceLang
): string {
  const direct = lang === 'en' ? item.whyItMattersEn : item.whyItMattersEs;
  if (typeof direct === 'string' && direct.trim()) {
    return direct.trim();
  }
  const builtIn = item.id ? BUILT_IN_LITERACY_NOTES[item.id] : undefined;
  if (builtIn) {
    return (lang === 'en' ? builtIn.whyItMattersEn : builtIn.whyItMattersEs).trim();
  }
  return (item.fieldNote ?? '').trim();
}

export const BLUEPRINT_LEVELS: BlueprintLevel[] = [
  // =========================================================================
  // LEVEL 1: ESTRUCTURA Y TECHO (FRAMING & ROOF) — SHEET S-1
  // =========================================================================
  {
    id: 'estructura-techo',
    sheetNumber: 'S-1',
    title: 'Framing',
    subtitle: 'Rafters, Headers & Jambs',
    scaleLabel: 'ESC 1:50',
    viewBoxWidth: 1000,
    viewBoxHeight: 660,
    basePaths: [
      { d: 'M 48 564 H 952', stroke: '#94a3b8', strokeWidth: 1.8, strokeDasharray: '10 6' },
      {
        d: 'M 155 524 H 845 V 576 H 872 V 604 H 128 V 576 H 155 Z',
        fill: '#e2e8f0',
        fillOpacity: 0.9,
        stroke: '#0f172a',
        strokeWidth: 2.5,
        strokeLinejoin: 'round',
      },
      { d: 'M 155 576 H 845', stroke: '#64748b', strokeWidth: 1.4 },
      {
        d: 'M 168 496 H 834 V 524 H 168 Z',
        fill: '#f1f5f9',
        fillOpacity: 0.95,
        stroke: '#0f172a',
        strokeWidth: 2.2,
      },
      {
        d: 'M 176 296 H 826 V 496 H 176 Z',
        fill: '#ffffff',
        fillOpacity: 0.95,
        stroke: '#0f172a',
        strokeWidth: 2.4,
      },
      { d: 'M 176 306 H 826', stroke: '#334155', strokeWidth: 1.6 },
      {
        d: 'M 412 364 H 566 V 496 H 412 Z',
        fill: '#f8fafc',
        fillOpacity: 1,
        stroke: '#334155',
        strokeWidth: 2,
      },
      {
        d: 'M 398 340 H 580 V 364 H 398 Z',
        fill: '#e2e8f0',
        fillOpacity: 1,
        stroke: '#0f172a',
        strokeWidth: 2.4,
      },
      {
        d: 'M 398 364 H 414 V 496 H 398 Z',
        fill: '#f1f5f9',
        stroke: '#0f172a',
        strokeWidth: 1.8,
      },
      {
        d: 'M 564 364 H 580 V 496 H 564 Z',
        fill: '#f1f5f9',
        stroke: '#0f172a',
        strokeWidth: 1.8,
      },
      {
        d: 'M 108 296 L 336 118 L 610 118 L 560 296 Z',
        fill: '#ffffff',
        fillOpacity: 0.9,
        stroke: '#0f172a',
        strokeWidth: 2.6,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 610 118 L 748 164 L 892 296 L 560 296 Z',
        fill: '#f1f5f9',
        fillOpacity: 0.95,
        stroke: '#0f172a',
        strokeWidth: 2.6,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 748 164 L 892 296 L 870 306 L 748 190 L 634 296 L 560 296',
        stroke: '#334155',
        strokeWidth: 1.8,
        fill: 'none',
      },
      {
        d: 'M 108 296 L 176 296 L 176 312 L 116 312 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 2,
      },
      {
        d: 'M 826 296 H 892 V 310 H 826 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 1.8,
      },
      {
        d: 'M 468 118 H 610 L 560 296 H 434 Z',
        fill: '#e0f2fe',
        fillOpacity: 0.55,
        stroke: '#334155',
        strokeWidth: 2,
      },
      {
        d: 'M 336 112 H 612 V 124 H 336 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 2.3,
      },
    ],
    detailPaths: [
      { d: 'M 336 124 L 182 296', stroke: '#334155', strokeWidth: 2.4 },
      { d: 'M 370 124 L 244 296', stroke: '#334155', strokeWidth: 2.4 },
      { d: 'M 404 124 L 306 296', stroke: '#334155', strokeWidth: 2.4 },
      { d: 'M 438 124 L 368 296', stroke: '#334155', strokeWidth: 2.4 },
      { d: 'M 468 124 L 434 296', stroke: '#475569', strokeWidth: 2 },
      { d: 'M 294 152 L 145 296', stroke: '#64748b', strokeWidth: 1.5 },
      { d: 'M 252 184 L 210 296', stroke: '#64748b', strokeWidth: 1.5 },
      { d: 'M 208 218 L 176 296', stroke: '#64748b', strokeWidth: 1.5 },
      { d: 'M 336 118 L 108 296', stroke: '#0f172a', strokeWidth: 3 },
      { d: 'M 610 118 L 560 296', stroke: '#0f172a', strokeWidth: 3 },
      { d: 'M 616 126 L 568 296', stroke: '#64748b', strokeWidth: 1.4, strokeDasharray: '5 4' },
      { d: 'M 455 178 H 592', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 444 236 H 576', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 526 118 L 512 178', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 548 178 L 534 236', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 602 150 H 732', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 594 176 H 760', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 586 202 H 788', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 578 228 H 818', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 570 254 H 846', stroke: '#64748b', strokeWidth: 1.3 },
      { d: 'M 563 276 H 870', stroke: '#64748b', strokeWidth: 1.3 },
      {
        d: 'M 636 150 V 176 M 678 150 V 176 M 718 150 V 176 M 618 176 V 202 M 662 176 V 202 M 706 176 V 202 M 748 176 V 202 M 640 202 V 228 M 684 202 V 228 M 728 202 V 228 M 772 202 V 228 M 614 228 V 254 M 658 228 V 254 M 702 228 V 254 M 746 228 V 254 M 790 228 V 254 M 636 254 V 276 M 680 254 V 276 M 724 254 V 276 M 768 254 V 276 M 812 254 V 276',
        stroke: '#94a3b8',
        strokeWidth: 1.1,
      },
      {
        d: 'M 206 306 V 496 M 238 306 V 496 M 270 306 V 496 M 302 306 V 496 M 334 306 V 496 M 366 306 V 496',
        stroke: '#64748b',
        strokeWidth: 1.8,
      },
      { d: 'M 176 490 L 334 308', stroke: '#94a3b8', strokeWidth: 1.4, strokeDasharray: '6 4' },
      { d: 'M 442 306 V 340 M 488 306 V 340 M 534 306 V 340', stroke: '#64748b', strokeWidth: 1.7 },
      {
        d: 'M 612 306 V 496 M 646 306 V 496 M 680 306 V 496 M 714 306 V 496 M 748 306 V 496 M 782 306 V 496',
        stroke: '#64748b',
        strokeWidth: 1.7,
      },
      {
        d: 'M 206 496 V 524 M 256 496 V 524 M 306 496 V 524 M 356 496 V 524 M 406 496 V 524 M 456 496 V 524 M 506 496 V 524 M 556 496 V 524 M 606 496 V 524 M 656 496 V 524 M 706 496 V 524 M 756 496 V 524 M 806 496 V 524',
        stroke: '#64748b',
        strokeWidth: 1.3,
      },
      { d: 'M 656 496 L 706 524 M 706 496 L 656 524 M 756 496 L 806 524 M 806 496 L 756 524', stroke: '#94a3b8', strokeWidth: 1.1 },
      {
        d: 'M 176 576 L 204 524 M 236 576 L 264 524 M 296 576 L 324 524 M 356 576 L 384 524 M 416 576 L 444 524 M 476 576 L 504 524 M 536 576 L 564 524 M 596 576 L 624 524 M 656 576 L 684 524 M 716 576 L 744 524 M 776 576 L 804 524',
        stroke: '#94a3b8',
        strokeWidth: 1.2,
      },
      { d: 'M 222 524 V 554 M 588 524 V 554 M 788 524 V 554', stroke: '#334155', strokeWidth: 1.6 },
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
        definitionEs: 'Viga horizontal en la parte más alta del techo donde se unen las dos aguas.',
        definitionEn: 'Horizontal beam along the very peak of the roof where opposing rafters meet.',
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
        definitionEs: 'Arista exterior inclinada que baja desde la cumbrera hasta la esquina del techo.',
        definitionEn: 'Outward-sloping exterior ridge where two angled roof planes meet at a corner.',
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
        definitionEs: 'Maderos inclinados que sostienen la cubierta y llevan el peso del techo a las paredes.',
        definitionEn: 'Sloped framing beams that form the roof pitch and carry roof loads down to the walls.',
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
        definitionEs: 'Hojas de triplay u OSB clavadas sobre las vigas para formar la base rígida del techo.',
        definitionEn: 'Plywood or OSB structural panels nailed over the rafters to create the solid roof deck.',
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
        definitionEs: 'Ángulo interior en forma de V donde se juntan dos techos y corre el agua de lluvia.',
        definitionEn: 'Internal V-shaped crease where two intersecting roof slopes meet and channel rainwater.',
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
        definitionEs: 'Piezas traslapadas que cubren el exterior del techo para protegerlo de la lluvia y el sol.',
        definitionEn: 'Overlapping exterior roof pieces laid in rows to waterproof the roof against rain and sun.',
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
        definitionEs: 'Borde inferior del techo que sobresale de la pared exterior para alejar el agua.',
        definitionEn: 'Lower edge of the roof that overhangs past the exterior wall to shed rainwater away.',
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
        definitionEs: 'Estructuras verticales armadas con barrotes que cierran la casa y cargan el techo.',
        definitionEn: 'Vertical framed stud assemblies that enclose the building and support the roof load.',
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
        definitionEs: 'Viga horizontal reforzada que cruza por arriba de una puerta o ventana para cargar el peso.',
        definitionEn: 'Reinforced horizontal structural beam spanning across the top of a door or window opening.',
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
        definitionEs: 'Poste vertical a los lados de una puerta o ventana que sostiene los extremos del cabezal.',
        definitionEn: 'Vertical framing post along either side of an opening that supports the header above.',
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
        definitionEs: 'Plataforma de vigas y madera apoyada sobre la cimentación que forma la base del suelo.',
        definitionEn: 'Joist and subfloor platform resting on the foundation that forms the structural floor base.',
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
        definitionEs: 'Base de concreto armado enterrada en el terreno que ancla y sostiene toda la casa.',
        definitionEn: 'Reinforced concrete footings and stem walls below grade that anchor the entire house.',
        fieldNote: 'Reinforced concrete footings and stem walls anchoring the structure.',
      },
    ],
  },

  // =========================================================================
  // LEVEL 2: PLOMERÍA (BATHROOM / UNDER-SINK WALL CUTAWAY) — SHEET P-201
  // =========================================================================
  {
    id: 'plomeria',
    sheetNumber: 'P-201',
    title: 'Plomería',
    subtitle: 'Bathroom & Under-Sink Cutaway',
    scaleLabel: 'ESC 1:20',
    viewBoxWidth: 1000,
    viewBoxHeight: 660,
    basePaths: [
      {
        d: 'M 48 64 H 952 V 92 H 48 Z',
        fill: '#e2e8f0',
        stroke: '#334155',
        strokeWidth: 2,
      },
      {
        d: 'M 64 92 H 936 V 548 H 64 Z',
        fill: '#ffffff',
        fillOpacity: 0.96,
        stroke: '#94a3b8',
        strokeWidth: 1.6,
      },
      {
        d: 'M 48 548 H 952 V 574 H 48 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 2.2,
      },
      // Vent stack rising through roof
      {
        d: 'M 426 24 H 450 V 352 H 426 Z',
        fill: '#cbd5e1',
        stroke: '#0f172a',
        strokeWidth: 2.2,
      },
      {
        d: 'M 404 64 L 424 44 H 452 L 472 64 Z',
        fill: '#e2e8f0',
        stroke: '#334155',
        strokeWidth: 1.8,
      },
      // Sloped drain stack & main drain (charcoal DWV)
      {
        d: 'M 422 352 H 454 V 508 L 578 552 V 576 H 316 V 544 L 422 508 Z',
        fill: '#cbd5e1',
        stroke: '#0f172a',
        strokeWidth: 2.4,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 198 548 H 228 V 574 L 428 594 V 618 L 198 594 Z',
        fill: '#cbd5e1',
        stroke: '#334155',
        strokeWidth: 2.2,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 420 536 L 636 584 L 630 612 L 414 564 Z',
        fill: '#94a3b8',
        fillOpacity: 0.55,
        stroke: '#0f172a',
        strokeWidth: 2.4,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 454 416 H 668 V 438 H 454 Z',
        fill: '#cbd5e1',
        stroke: '#334155',
        strokeWidth: 2,
      },
      // Cold water main & branches (CAD Blue #0284c7)
      {
        d: 'M 94 612 V 454 H 316 V 466 H 106 V 612 Z',
        fill: '#bae6fd',
        stroke: '#0284c7',
        strokeWidth: 2.2,
      },
      {
        d: 'M 316 454 H 866 V 466 H 316 Z',
        fill: '#bae6fd',
        stroke: '#0284c7',
        strokeWidth: 2,
      },
      // Hot water line (CAD Redline #dc2626)
      {
        d: 'M 526 612 V 490 H 816 V 502 H 538 V 612 Z',
        fill: '#fecaca',
        stroke: '#dc2626',
        strokeWidth: 2,
      },
      // Main shutoff valve on incoming line
      {
        d: 'M 84 494 H 116 V 534 H 84 Z',
        fill: '#fef3c7',
        stroke: '#d97706',
        strokeWidth: 2.4,
      },
      {
        d: 'M 116 514 H 140 M 140 492 V 536',
        stroke: '#dc2626',
        strokeWidth: 4,
        strokeLinecap: 'round',
      },
      // Toilet (porcelain crisp black-on-white silhouette)
      {
        d: 'M 150 326 H 222 V 430 H 150 Z',
        fill: '#f8fafc',
        stroke: '#0f172a',
        strokeWidth: 2.5,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 144 316 H 228 V 326 H 144 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 2.2,
      },
      {
        d: 'M 156 430 H 302 C 302 478, 274 494, 240 496 H 168 Z',
        fill: '#ffffff',
        stroke: '#0f172a',
        strokeWidth: 2.5,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 168 496 H 242 L 254 548 H 158 Z',
        fill: '#f1f5f9',
        stroke: '#0f172a',
        strokeWidth: 2.3,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 314 454 H 326 V 470 H 314 Z',
        fill: '#e0f2fe',
        stroke: '#0284c7',
        strokeWidth: 1.6,
      },
      {
        d: 'M 320 454 C 320 412, 232 454, 206 430',
        stroke: '#475569',
        strokeWidth: 2,
        strokeDasharray: '4 2',
        fill: 'none',
      },
      // Vanity cabinet dashed outline
      {
        d: 'M 596 312 H 896 V 548 H 596 Z',
        fill: '#f8fafc',
        fillOpacity: 0.45,
        stroke: '#94a3b8',
        strokeWidth: 1.6,
        strokeDasharray: '7 5',
      },
      // Vanity Sink countertop + basin + gooseneck faucet
      {
        d: 'M 584 294 H 908 V 314 H 584 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 2.4,
      },
      {
        d: 'M 638 314 H 832 C 826 356, 796 368, 735 368 C 674 368, 644 356, 638 314 Z',
        fill: '#ffffff',
        stroke: '#0f172a',
        strokeWidth: 2.5,
      },
      {
        d: 'M 726 294 V 250 C 726 226, 766 226, 766 254 V 264',
        fill: 'none',
        stroke: '#0f172a',
        strokeWidth: 4.5,
        strokeLinecap: 'round',
      },
      {
        d: 'M 706 284 H 748 V 294 H 706 Z',
        fill: '#cbd5e1',
        stroke: '#0f172a',
        strokeWidth: 2,
      },
      // P-trap under sink
      {
        d: 'M 725 368 V 434 C 725 478, 658 478, 658 434 V 416 H 680 V 434 C 680 456, 703 456, 703 434 V 368 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 2.4,
        strokeLinejoin: 'round',
      },
      // Angle stop sticking out of wall under sink
      {
        d: 'M 848 446 H 860 V 486 H 848 Z',
        fill: '#cbd5e1',
        stroke: '#334155',
        strokeWidth: 2,
      },
      {
        d: 'M 860 456 H 886 V 476 H 860 Z',
        fill: '#fef3c7',
        stroke: '#d97706',
        strokeWidth: 2.2,
      },
      {
        d: 'M 886 466 H 896 M 892 452 C 908 452, 908 480, 892 480 C 884 480, 884 452, 892 452 Z',
        fill: '#e0f2fe',
        stroke: '#0284c7',
        strokeWidth: 2.4,
      },
      {
        d: 'M 800 486 H 824 V 504 H 800 Z',
        fill: '#fee2e2',
        stroke: '#dc2626',
        strokeWidth: 2,
      },
      // Braided flexible supply lines
      {
        d: 'M 870 456 C 870 398, 792 396, 760 314',
        fill: 'none',
        stroke: '#0284c7',
        strokeWidth: 5,
        strokeLinecap: 'round',
      },
      {
        d: 'M 812 486 C 812 428, 766 410, 742 314',
        fill: 'none',
        stroke: '#dc2626',
        strokeWidth: 3.5,
        strokeLinecap: 'round',
        strokeDasharray: '6 3',
        opacity: 0.78,
      },
    ],
    detailPaths: [
      {
        d: 'M 140 92 V 548 M 342 92 V 548 M 556 92 V 548 M 778 92 V 548',
        stroke: '#e2e8f0',
        strokeWidth: 10,
        opacity: 0.85,
      },
      { d: 'M 204 344 H 232', stroke: '#334155', strokeWidth: 3, strokeLinecap: 'round' },
      { d: 'M 164 436 H 294', stroke: '#64748b', strokeWidth: 1.6 },
      { d: 'M 712 280 V 286 M 742 280 V 286', stroke: '#475569', strokeWidth: 2.2 },
      {
        d: 'M 870 456 C 870 398, 792 396, 760 314',
        stroke: '#ffffff',
        strokeWidth: 2,
        strokeDasharray: '3 4',
        fill: 'none',
      },
      { d: 'M 720 392 H 708 M 652 430 H 686 M 664 410 V 444', stroke: '#334155', strokeWidth: 2.6 },
      { d: 'M 418 408 H 458 M 418 446 H 458 M 420 350 H 456', stroke: '#334155', strokeWidth: 2.4 },
      { d: 'M 438 220 V 140 M 431 154 L 438 140 L 445 154', stroke: '#475569', strokeWidth: 1.6 },
      { d: 'M 476 558 L 560 578 M 548 567 L 560 578 L 545 582', stroke: '#0f172a', strokeWidth: 1.6 },
      { d: 'M 100 590 V 556 M 95 566 L 100 556 L 105 566', stroke: '#0284c7', strokeWidth: 1.6 },
    ],
    dimensions: [
      { x1: 54, y1: 92, x2: 54, y2: 548, label: '2.44m' },
      { x1: 936, y1: 304, x2: 936, y2: 548, label: '0.84m' },
    ],
    annotations: [
      { x: 462, y: 40, text: 'VENT Ø50mm', anchor: 'start' },
      { x: 100, y: 636, text: 'AGUA FRÍA', anchor: 'start' },
      { x: 644, y: 604, text: 'PEND. 2%', anchor: 'start' },
    ],
    hotspots: [
      {
        id: 'inodoro',
        code: '01',
        xPct: 22.5,
        yPct: 68,
        hitRadiusPct: 6.2,
        highlightPaths: [
          'M 144 316 H 228 V 326 H 222 V 430 H 302 C 302 478, 274 494, 240 496 H 242 L 254 548 H 158 L 168 496 L 156 430 H 150 V 326 H 144 Z',
        ],
        highlightFillPaths: [
          'M 150 326 H 222 V 430 H 302 C 302 478, 274 494, 240 496 L 254 548 H 158 L 168 496 H 156 Z',
        ],
        variants: {
          formal: { article: 'el', term: 'inodoro', spoken: 'el inodoro' },
          obra: { article: 'la', term: 'taza', spoken: 'la taza', altSlang: 'el toilet / el excusado' },
          espana: { article: 'el', term: 'inodoro', spoken: 'el inodoro', altSlang: 'el váter' },
        },
        english: 'Toilet',
        definitionEs: 'Mueble sanitario de porcelana con tanque y taza conectado al agua fría y al drenaje del piso.',
        definitionEn: 'Porcelain bathroom fixture with tank and bowl connected to the cold water supply and floor drain.',
        fieldNote: 'Floor-mounted vitreous china fixture anchored to the closet flange over the drain line.',
      },
      {
        id: 'valvula-principal',
        code: '02',
        xPct: 10.5,
        yPct: 77,
        hitRadiusPct: 5.8,
        highlightPaths: [
          'M 84 494 H 116 V 534 H 84 Z',
          'M 116 514 H 140 M 140 492 V 536',
        ],
        highlightFillPaths: ['M 84 494 H 116 V 534 H 84 Z'],
        variants: {
          formal: { article: 'la', term: 'válvula principal', spoken: 'la válvula principal' },
          obra: { article: 'la', term: 'llave general', spoken: 'la llave general', altSlang: 'el main shutoff' },
          espana: { article: 'la', term: 'llave de paso general', spoken: 'la llave de paso general' },
        },
        english: 'Main Shutoff Valve',
        definitionEs: 'Válvula de compuerta o bola en la entrada principal que corta el agua de toda la casa.',
        definitionEn: 'Gate or ball valve on the main incoming water line that shuts off water to the entire building.',
        fieldNote: 'Primary isolation valve installed where the main water service enters the structure.',
      },
      {
        id: 'tubo-ventilacion',
        code: '03',
        xPct: 43.8,
        yPct: 26,
        hitRadiusPct: 5.8,
        highlightPaths: ['M 426 24 H 450 V 352 H 426 Z'],
        highlightFillPaths: ['M 426 24 H 450 V 352 H 426 Z'],
        variants: {
          formal: { article: 'el', term: 'tubo de ventilación', spoken: 'el tubo de ventilación' },
          obra: { article: 'el', term: 'vent', spoken: 'el vent', altSlang: 'el respiradero / el tubo de aire' },
          espana: { article: 'la', term: 'tubería de ventilación', spoken: 'la tubería de ventilación' },
        },
        english: 'Vent Stack',
        definitionEs: 'Tubo vertical que sube hasta salir por el techo para igualar la presión y sacar gases del drenaje.',
        definitionEn: 'Vertical pipe extending up through the roof to equalize drain pressure and vent sewer gases.',
        fieldNote: 'Protects P-trap water seals from siphoning dry when fixtures drain.',
      },
      {
        id: 'lavabo',
        code: '04',
        xPct: 73.5,
        yPct: 47,
        hitRadiusPct: 6.2,
        highlightPaths: [
          'M 584 294 H 908 V 314 H 584 Z',
          'M 638 314 H 832 C 826 356, 796 368, 735 368 C 674 368, 644 356, 638 314 Z',
          'M 726 294 V 250 C 726 226, 766 226, 766 254 V 264',
        ],
        highlightFillPaths: [
          'M 638 314 H 832 C 826 356, 796 368, 735 368 C 674 368, 644 356, 638 314 Z',
        ],
        variants: {
          formal: { article: 'el', term: 'lavabo', spoken: 'el lavabo' },
          obra: { article: 'el', term: 'sink', spoken: 'el sink', altSlang: 'el lavamanos' },
          espana: { article: 'el', term: 'lavabo', spoken: 'el lavabo' },
        },
        english: 'Bathroom Sink (Lavatory)',
        definitionEs: 'Taza con llave mezcladora montada sobre el mueble del baño para lavarse las manos.',
        definitionEn: 'Basin and faucet assembly mounted on the bathroom vanity countertop for washing.',
        fieldNote: 'Fed by hot and cold supply lines and drained through a 1-1/4" tailpiece into the P-trap.',
      },
      {
        id: 'sifon',
        code: '05',
        xPct: 69.5,
        yPct: 68,
        hitRadiusPct: 5.5,
        highlightPaths: [
          'M 725 368 V 434 C 725 478, 658 478, 658 434 V 416 H 680 V 434 C 680 456, 703 456, 703 434 V 368 Z',
        ],
        highlightFillPaths: [
          'M 725 368 V 434 C 725 478, 658 478, 658 434 V 416 H 680 V 434 C 680 456, 703 456, 703 434 V 368 Z',
        ],
        variants: {
          formal: { article: 'el', term: 'sifón', spoken: 'el sifón' },
          obra: { article: 'la', term: 'trampa P', spoken: 'la trampa P', altSlang: 'el céspol / el P-trap' },
          espana: { article: 'el', term: 'sifón', spoken: 'el sifón' },
        },
        english: 'P-Trap',
        definitionEs: 'Curva en forma de U debajo del lavabo que retiene agua para bloquear malos olores del drenaje.',
        definitionEn: 'U-shaped pipe bend under the sink drain that holds a water seal to block sewer odors.',
        fieldNote: 'Connected with hand-tightened slip-joint nuts so clogs or dropped items can be cleared easily.',
      },
      {
        id: 'llave-de-paso',
        code: '06',
        xPct: 87.5,
        yPct: 71,
        hitRadiusPct: 5.5,
        highlightPaths: [
          'M 848 446 H 860 V 486 H 848 Z',
          'M 860 456 H 886 V 476 H 860 Z',
          'M 886 466 H 896 M 892 452 C 908 452, 908 480, 892 480 C 884 480, 884 452, 892 452 Z',
        ],
        highlightFillPaths: ['M 860 456 H 886 V 476 H 860 Z'],
        variants: {
          formal: { article: 'la', term: 'llave de paso', spoken: 'la llave de paso' },
          obra: { article: 'el', term: 'angle stop', spoken: 'el angle stop', altSlang: 'la llave angular' },
          espana: { article: 'la', term: 'llave de escuadra', spoken: 'la llave de escuadra' },
        },
        english: 'Angle Stop Valve',
        definitionEs: 'Válvula pequeña en la pared que corta el agua directamente al lavabo o al inodoro.',
        definitionEn: 'Compact wall shutoff valve mounted under a sink or toilet to isolate water to that fixture.',
        fieldNote: 'Quarter-turn compression or sweat valve installed on each stub-out behind fixtures.',
      },
      {
        id: 'manguera-suministro',
        code: '07',
        xPct: 81.5,
        yPct: 58,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 870 456 C 870 398, 792 396, 760 314'],
        variants: {
          formal: { article: 'la', term: 'manguera de suministro', spoken: 'la manguera de suministro' },
          obra: { article: 'la', term: 'línea de agua', spoken: 'la línea de agua', altSlang: 'el supply line / la manguera trenzada' },
          espana: { article: 'el', term: 'latiguillo flexible', spoken: 'el latiguillo flexible' },
        },
        english: 'Braided Supply Line',
        definitionEs: 'Manguera flexible trenzada que conecta la llave de paso de la pared con la llave del lavabo.',
        definitionEn: 'Flexible braided stainless-steel hose connecting the wall angle stop valve to the faucet or toilet.',
        fieldNote: 'Typically 3/8" compression at the angle stop to 1/2" FIP at the faucet shank.',
      },
      {
        id: 'tuberia-desague',
        code: '08',
        xPct: 49,
        yPct: 83,
        hitRadiusPct: 6,
        highlightPaths: [
          'M 422 352 H 454 V 508 L 578 552 V 576 H 316 V 544 L 422 508 Z',
          'M 420 536 L 636 584 L 630 612 L 414 564 Z',
        ],
        highlightFillPaths: ['M 420 536 L 636 584 L 630 612 L 414 564 Z'],
        variants: {
          formal: { article: 'la', term: 'tubería de desagüe', spoken: 'la tubería de desagüe' },
          obra: { article: 'el', term: 'drenaje', spoken: 'el drenaje', altSlang: 'el tubo de desagüe / el PVC' },
          espana: { article: 'la', term: 'tubería de evacuación', spoken: 'la tubería de evacuación', altSlang: 'el bajante' },
        },
        english: 'Drain Pipe (DWV)',
        definitionEs: 'Tubo grueso con pendiente dentro de la pared y el piso que lleva las aguas negras hacia la salida.',
        definitionEn: 'Larger dark pipe sloped downward inside the wall and floor carrying wastewater away from fixtures.',
        fieldNote: 'ABS or Schedule 40 PVC pipe pitched at least 1/4" per foot (2% slope) for gravity drainage.',
      },
    ],
  },

  // =========================================================================
  // LEVEL 3: ELECTRICIDAD (ELECTRICAL WALL & PANEL CUTAWAY) — SHEET E-201
  // =========================================================================
  {
    id: 'electricidad',
    sheetNumber: 'E-201',
    title: 'Electricidad',
    subtitle: 'Panel, Conduit & Branch Circuit',
    scaleLabel: 'ESC 1:20',
    viewBoxWidth: 1000,
    viewBoxHeight: 660,
    basePaths: [
      {
        d: 'M 64 62 H 936 V 92 H 64 Z',
        fill: '#e2e8f0',
        stroke: '#334155',
        strokeWidth: 2,
      },
      {
        d: 'M 64 560 H 936 V 590 H 64 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 2.2,
      },
      {
        d: 'M 48 590 H 952 V 618 H 48 Z',
        fill: '#f1f5f9',
        stroke: '#64748b',
        strokeWidth: 1.8,
      },
      {
        d: 'M 64 92 H 936 V 560 H 64 Z',
        fill: '#ffffff',
        fillOpacity: 0.96,
        stroke: '#94a3b8',
        strokeWidth: 1.6,
      },
      // Timber framing studs
      { d: 'M 64 92 H 86 V 560 H 64 Z', fill: '#f1f5f9', stroke: '#64748b', strokeWidth: 1.6 },
      { d: 'M 332 92 H 358 V 560 H 332 Z', fill: '#f1f5f9', stroke: '#64748b', strokeWidth: 1.8 },
      { d: 'M 520 92 H 546 V 560 H 520 Z', fill: '#f1f5f9', stroke: '#64748b', strokeWidth: 1.8 },
      { d: 'M 716 92 H 742 V 560 H 716 Z', fill: '#f1f5f9', stroke: '#64748b', strokeWidth: 1.8 },
      { d: 'M 910 92 H 936 V 560 H 910 Z', fill: '#f1f5f9', stroke: '#64748b', strokeWidth: 1.6 },

      // Electrical Panel
      {
        d: 'M 98 136 H 286 V 454 H 98 Z',
        fill: '#f1f5f9',
        stroke: '#0f172a',
        strokeWidth: 2.8,
      },
      {
        d: 'M 114 152 H 270 V 438 H 114 Z',
        fill: '#ffffff',
        stroke: '#475569',
        strokeWidth: 1.8,
      },
      {
        d: 'M 164 166 H 220 V 196 H 164 Z',
        fill: '#cbd5e1',
        stroke: '#0f172a',
        strokeWidth: 1.8,
      },
      // Left breaker column
      { d: 'M 128 214 H 184 V 236 H 128 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      { d: 'M 128 242 H 184 V 264 H 128 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      { d: 'M 128 270 H 184 V 292 H 128 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      { d: 'M 128 298 H 184 V 320 H 128 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      { d: 'M 128 326 H 184 V 348 H 128 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      { d: 'M 128 354 H 184 V 376 H 128 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      // Right breaker column
      { d: 'M 200 214 H 256 V 236 H 200 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      { d: 'M 200 242 H 256 V 264 H 200 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      { d: 'M 200 270 H 256 V 292 H 200 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },
      { d: 'M 200 354 H 256 V 376 H 200 Z', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 },

      // Featured 20A Circuit Breaker
      {
        d: 'M 198 298 H 260 V 346 H 198 Z',
        fill: '#fef3c7',
        stroke: '#d97706',
        strokeWidth: 2.6,
      },
      {
        d: 'M 208 310 H 224 V 334 H 208 Z',
        fill: '#f59e0b',
        stroke: '#0f172a',
        strokeWidth: 1.5,
      },

      // Ground bar & ground wire
      {
        d: 'M 126 404 H 206 V 422 H 126 Z',
        fill: '#fef3c7',
        stroke: '#b45309',
        strokeWidth: 2,
      },
      {
        d: 'M 154 422 V 604',
        fill: 'none',
        stroke: '#15803d',
        strokeWidth: 5,
        strokeLinecap: 'round',
      },
      {
        d: 'M 132 604 H 176 M 140 612 H 168 M 148 620 H 160',
        stroke: '#15803d',
        strokeWidth: 2.6,
        strokeLinecap: 'round',
      },

      // Rigid metallic EMT conduit
      {
        d: 'M 236 136 V 126 C 236 112, 248 108, 266 108 H 450 C 468 108, 476 116, 476 134 V 214',
        fill: 'none',
        stroke: '#0f172a',
        strokeWidth: 14,
        strokeLinecap: 'butt',
      },
      {
        d: 'M 236 136 V 126 C 236 112, 248 108, 266 108 H 450 C 468 108, 476 116, 476 134 V 214',
        fill: 'none',
        stroke: '#e2e8f0',
        strokeWidth: 9,
        strokeLinecap: 'butt',
      },

      // Junction box (blue PVC / steel)
      {
        d: 'M 436 214 H 520 V 302 H 436 Z',
        fill: '#e0f2fe',
        fillOpacity: 0.95,
        stroke: '#0284c7',
        strokeWidth: 2.6,
      },
      {
        d: 'M 448 226 H 508 V 290 H 448 Z',
        fill: '#ffffff',
        stroke: '#0284c7',
        strokeWidth: 1.4,
      },

      // Romex NM-B yellow wiring through studs
      {
        d: 'M 520 264 H 742',
        fill: 'none',
        stroke: '#d97706',
        strokeWidth: 7.5,
        strokeLinecap: 'round',
      },
      {
        d: 'M 520 264 H 742',
        fill: 'none',
        stroke: '#facc15',
        strokeWidth: 4,
        strokeLinecap: 'round',
      },
      {
        d: 'M 742 264 H 760',
        fill: 'none',
        stroke: '#d97706',
        strokeWidth: 6.5,
      },
      {
        d: 'M 742 264 C 752 264, 756 274, 756 292 V 454 H 762',
        fill: 'none',
        stroke: '#d97706',
        strokeWidth: 6.5,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 742 264 C 752 264, 756 274, 756 292 V 454 H 762',
        fill: 'none',
        stroke: '#facc15',
        strokeWidth: 3.5,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 804 206 V 126 H 910',
        fill: 'none',
        stroke: '#64748b',
        strokeWidth: 4,
        strokeDasharray: '8 4',
        opacity: 0.75,
      },

      // Light switch plate
      {
        d: 'M 760 206 H 848 V 336 H 760 Z',
        fill: '#f8fafc',
        stroke: '#0f172a',
        strokeWidth: 2.6,
      },
      {
        d: 'M 792 246 H 816 V 296 H 792 Z',
        fill: '#e2e8f0',
        stroke: '#334155',
        strokeWidth: 1.8,
      },
      {
        d: 'M 796 254 H 812 V 274 H 796 Z',
        fill: '#f59e0b',
        stroke: '#0f172a',
        strokeWidth: 1.6,
      },

      // Duplex outlet plate
      {
        d: 'M 760 404 H 848 V 536 H 760 Z',
        fill: '#f8fafc',
        stroke: '#0f172a',
        strokeWidth: 2.6,
      },
      {
        d: 'M 782 422 H 826 L 832 432 V 452 L 826 462 H 782 L 776 452 V 432 Z',
        fill: '#ffffff',
        stroke: '#0f172a',
        strokeWidth: 2,
      },
      {
        d: 'M 782 478 H 826 L 832 488 V 508 L 826 518 H 782 L 776 508 V 488 Z',
        fill: '#ffffff',
        stroke: '#0f172a',
        strokeWidth: 2,
      },
    ],
    detailPaths: [
      { d: 'M 225 134 H 247 M 310 98 V 118 M 404 98 V 118 M 465 170 H 487 M 465 212 H 487', stroke: '#0f172a', strokeWidth: 3 },
      { d: 'M 192 204 V 382', stroke: '#64748b', strokeWidth: 2 },
      { d: 'M 170 220 V 230 M 170 248 V 258 M 170 276 V 286 M 170 304 V 314 M 170 332 V 342 M 170 360 V 370 M 212 220 V 230 M 212 248 V 258 M 212 276 V 286 M 212 360 V 370', stroke: '#0f172a', strokeWidth: 2.5 },
      { d: 'M 138 408 V 418 M 154 408 V 418 M 170 408 V 418 M 186 408 V 418 M 198 408 V 418', stroke: '#b45309', strokeWidth: 2 },
      { d: 'M 154 422 V 604', stroke: '#b45309', strokeWidth: 1.6, strokeDasharray: '6 5' },
      { d: 'M 464 236 C 464 256, 488 256, 492 238', stroke: '#d97706', strokeWidth: 2.4, fill: 'none' },
      { d: 'M 460 274 C 466 254, 494 254, 502 274', stroke: '#0f172a', strokeWidth: 2.2, fill: 'none' },
      { d: 'M 472 248 L 484 248 L 481 260 L 475 260 Z', fill: '#dc2626', stroke: '#7f1d1d', strokeWidth: 1.2 },
      { d: 'M 524 250 H 542 V 278 H 524 Z M 720 250 H 738 V 278 H 720 Z', fill: '#cbd5e1', stroke: '#334155', strokeWidth: 1.4 },
      { d: 'M 800 224 H 808 M 800 318 H 808', stroke: '#475569', strokeWidth: 2.2, strokeLinecap: 'round' },
      { d: 'M 792 430 V 446 M 816 432 V 444', stroke: '#0f172a', strokeWidth: 3, strokeLinecap: 'round' },
      { d: 'M 800 454 C 800 448, 808 448, 808 454 Z', fill: '#15803d', stroke: '#15803d', strokeWidth: 1.5 },
      { d: 'M 792 486 V 502 M 816 488 V 500', stroke: '#0f172a', strokeWidth: 3, strokeLinecap: 'round' },
      { d: 'M 800 510 C 800 504, 808 504, 808 510 Z', fill: '#15803d', stroke: '#15803d', strokeWidth: 1.5 },
      { d: 'M 800 470 H 808', stroke: '#475569', strokeWidth: 2.2, strokeLinecap: 'round' },
    ],
    dimensions: [
      { x1: 345, y1: 42, x2: 533, y2: 42, label: '406mm O.C.' },
      { x1: 882, y1: 470, x2: 882, y2: 560, label: '0.40m' },
      { x1: 882, y1: 270, x2: 882, y2: 560, label: '1.20m' },
    ],
    annotations: [
      { x: 192, y: 128, text: '200A · 120/240V', anchor: 'middle' },
      { x: 242, y: 326, text: '20A', anchor: 'middle' },
      { x: 632, y: 248, text: '12/2 NM-B', anchor: 'middle' },
    ],
    hotspots: [
      {
        id: 'tablero-electrico-res',
        code: '01',
        xPct: 18.5,
        yPct: 26,
        hitRadiusPct: 6,
        highlightPaths: ['M 98 136 H 286 V 454 H 98 Z'],
        highlightFillPaths: ['M 98 136 H 286 V 454 H 98 Z'],
        variants: {
          formal: { article: 'el', term: 'tablero eléctrico', spoken: 'el tablero eléctrico' },
          obra: { article: 'el', term: 'panel', spoken: 'el panel', altSlang: 'la caja de breakers' },
          espana: { article: 'el', term: 'cuadro eléctrico', spoken: 'el cuadro eléctrico' },
        },
        english: 'Electrical Panel',
        definitionEs: 'Caja metálica principal con dos columnas de interruptores que reparte la luz a cada circuito.',
        definitionEn: 'Metal load-center enclosure housing columns of circuit breakers that distribute power to branch circuits.',
        fieldNote: 'Main service distribution enclosure containing main disconnect, breakers, neutral, and ground bars.',
      },
      {
        id: 'interruptor-automatico',
        code: '02',
        xPct: 23,
        yPct: 49,
        hitRadiusPct: 5.5,
        highlightPaths: ['M 198 298 H 260 V 346 H 198 Z'],
        highlightFillPaths: ['M 198 298 H 260 V 346 H 198 Z'],
        variants: {
          formal: { article: 'el', term: 'interruptor automático', spoken: 'el interruptor automático' },
          obra: { article: 'el', term: 'breaker / la pastilla', spoken: 'el breaker, o la pastilla', altSlang: 'el bréiker' },
          espana: { article: 'el', term: 'magnetotérmico', spoken: 'el magnetotérmico', altSlang: 'el automático' },
        },
        english: 'Circuit Breaker',
        definitionEs: 'Interruptor individual dentro del panel que se bota solo si hay sobrecarga o cortocircuito.',
        definitionEn: 'Individual switch inside the panel that automatically trips off during an overload or short circuit.',
        fieldNote: 'Rated by amperage (typically 15A for lighting, 20A for outlets) to protect wire gauge from overheating.',
      },
      {
        id: 'cable-a-tierra',
        code: '03',
        xPct: 15.5,
        yPct: 76,
        hitRadiusPct: 5.8,
        highlightPaths: [
          'M 126 404 H 206 V 422 H 126 Z',
          'M 154 422 V 604',
          'M 132 604 H 176 M 140 612 H 168 M 148 620 H 160',
        ],
        highlightFillPaths: ['M 126 404 H 206 V 422 H 126 Z'],
        variants: {
          formal: { article: 'el', term: 'cable a tierra', spoken: 'el cable a tierra' },
          obra: { article: 'la', term: 'tierra', spoken: 'la tierra', altSlang: 'el ground / cobre pelón' },
          espana: { article: 'la', term: 'toma de tierra', spoken: 'la toma de tierra' },
        },
        english: 'Ground Wire',
        definitionEs: 'Cable verde o de cobre desnudo conectado a la barra de tierra para desviar fallas eléctricas de forma segura.',
        definitionEn: 'Bare copper or green wire bonded to the ground bar that safely routes fault current into the earth.',
        fieldNote: 'Bonds all metallic boxes and panel enclosures to the grounding electrode system to prevent shock.',
      },
      {
        id: 'conducto-elec',
        code: '04',
        xPct: 37,
        yPct: 17,
        hitRadiusPct: 5.8,
        highlightPaths: [
          'M 236 136 V 126 C 236 112, 248 108, 266 108 H 450 C 468 108, 476 116, 476 134 V 214',
        ],
        variants: {
          formal: { article: 'el', term: 'conducto', spoken: 'el conducto' },
          obra: { article: 'el', term: 'tubo conduit', spoken: 'el tubo conduit', altSlang: 'el EMT / la tubería' },
          espana: { article: 'el', term: 'tubo protector', spoken: 'el tubo protector', altSlang: 'tubo rígido' },
        },
        english: 'Conduit (EMT)',
        definitionEs: 'Tubo metálico rígido con codos y coples que protege los cables eléctricos desde el panel.',
        definitionEn: 'Rigid metallic pipe with bends and couplings that shields electrical conductors from damage.',
        fieldNote: 'EMT thin-wall steel tubing bent with a hand bender and anchored with straps and set-screw couplings.',
      },
      {
        id: 'caja-registro-elec',
        code: '05',
        xPct: 47.8,
        yPct: 39,
        hitRadiusPct: 5.8,
        highlightPaths: ['M 436 214 H 520 V 302 H 436 Z'],
        highlightFillPaths: ['M 436 214 H 520 V 302 H 436 Z'],
        variants: {
          formal: { article: 'la', term: 'caja de registro', spoken: 'la caja de registro' },
          obra: { article: 'la', term: 'chalupa / la caja', spoken: 'la chalupa, o la caja', altSlang: 'el j-box' },
          espana: { article: 'la', term: 'caja de derivación', spoken: 'la caja de derivación', altSlang: 'caja de empalmes' },
        },
        english: 'Junction Box',
        definitionEs: 'Caja metálica o azul clavada al barrote donde se hacen y protegen los amarres de cables.',
        definitionEn: 'Metal or blue PVC enclosure fastened to a stud that safely houses wire splices and connections.',
        fieldNote: 'All wire splices must remain enclosed inside an accessible junction box per electrical code.',
      },
      {
        id: 'cableado',
        code: '06',
        xPct: 63,
        yPct: 40,
        hitRadiusPct: 5.8,
        highlightPaths: [
          'M 520 264 H 742',
          'M 742 264 C 752 264, 756 274, 756 292 V 454 H 762',
        ],
        variants: {
          formal: { article: 'el', term: 'cableado', spoken: 'el cableado' },
          obra: { article: 'el', term: 'cable / el Romex', spoken: 'el cable, o el Romex', altSlang: 'el 12-2' },
          espana: { article: 'el', term: 'cableado eléctrico', spoken: 'el cableado eléctrico', altSlang: 'la manguera' },
        },
        english: 'Wiring (Romex NM-B)',
        definitionEs: 'Cables con forro amarillo o blanco que cruzan por perforaciones en los barrotes hacia apagadores y contactos.',
        definitionEn: 'Yellow or white sheathed NM-B cables routed through drilled stud holes to feed switches and outlets.',
        fieldNote: 'Yellow jacket denotes 12 AWG (20A circuits); white jacket denotes 14 AWG (15A lighting circuits).',
      },
      {
        id: 'apagador',
        code: '07',
        xPct: 80.5,
        yPct: 41,
        hitRadiusPct: 5.8,
        highlightPaths: ['M 760 206 H 848 V 336 H 760 Z'],
        highlightFillPaths: ['M 760 206 H 848 V 336 H 760 Z'],
        variants: {
          formal: { article: 'el', term: 'apagador', spoken: 'el apagador' },
          obra: { article: 'el', term: 'switch', spoken: 'el switch', altSlang: 'el apagador de pared' },
          espana: { article: 'el', term: 'interruptor de luz', spoken: 'el interruptor de luz' },
        },
        english: 'Light Switch',
        definitionEs: 'Placa con palanca en la pared que abre o cierra el paso de corriente para prender y apagar luces.',
        definitionEn: 'Wall-mounted toggle switch plate that opens or closes the circuit to turn lighting on and off.',
        fieldNote: 'Mounted roughly 48" (1.20m) above finished floor on the latch side of doorways.',
      },
      {
        id: 'tomacorriente',
        code: '08',
        xPct: 80.5,
        yPct: 71.5,
        hitRadiusPct: 5.8,
        highlightPaths: ['M 760 404 H 848 V 536 H 760 Z'],
        highlightFillPaths: ['M 760 404 H 848 V 536 H 760 Z'],
        variants: {
          formal: { article: 'el', term: 'tomacorriente', spoken: 'el tomacorriente' },
          obra: { article: 'el', term: 'contacto / el outlet', spoken: 'el contacto, o el outlet', altSlang: 'el plug' },
          espana: { article: 'el', term: 'enchufe', spoken: 'el enchufe', altSlang: 'base de enchufe' },
        },
        english: 'Duplex Outlet',
        definitionEs: 'Placa doble en la parte baja de la pared con dos entradas para enchufar aparatos eléctricos.',
        definitionEn: 'Two-socket wall receptacle mounted near the floor for plugging in corded appliances and tools.',
        fieldNote: 'Standard 120V grounded duplex receptacle wired with hot (brass), neutral (silver), and ground (green).',
      },
    ],
  },

  // =========================================================================
  // LEVEL 4: CUARTO MECÁNICO / TI (COMMERCIAL MEP) — SHEET M-401
  // =========================================================================
  {
    id: 'cuarto-mecanico',
    sheetNumber: 'M-401',
    title: 'Cuarto Mecánico / TI',
    subtitle: 'Commercial MEP & Plenum',
    scaleLabel: 'ESC 1:25',
    viewBoxWidth: 1000,
    viewBoxHeight: 660,
    basePaths: [
      {
        d: 'M 72 48 H 928 V 74 H 72 Z',
        fill: '#e2e8f0',
        stroke: '#334155',
        strokeWidth: 2,
      },
      {
        d: 'M 72 578 H 928 V 608 H 72 Z',
        fill: '#e2e8f0',
        stroke: '#0f172a',
        strokeWidth: 2.2,
      },
      {
        d: 'M 92 74 H 908 V 578 H 92 Z',
        fill: '#ffffff',
        fillOpacity: 0.96,
        stroke: '#64748b',
        strokeWidth: 1.8,
      },
      {
        d: 'M 96 96 H 596 V 176 H 96 Z',
        fill: '#f1f5f9',
        stroke: '#0f172a',
        strokeWidth: 2.5,
      },
      {
        d: 'M 278 176 H 326 V 256 H 278 Z',
        fill: '#e2e8f0',
        stroke: '#334155',
        strokeWidth: 2,
      },
      {
        d: 'M 642 122 H 904 V 156 H 642 Z',
        fill: '#f1f5f9',
        stroke: '#0f172a',
        strokeWidth: 2.2,
      },
      {
        d: 'M 92 254 H 908 L 872 294 H 128 Z',
        fill: '#f8fafc',
        fillOpacity: 0.95,
        stroke: '#334155',
        strokeWidth: 2.2,
        strokeLinejoin: 'round',
      },
      {
        d: 'M 244 256 H 360 L 348 292 H 256 Z',
        fill: '#ffffff',
        stroke: '#0f172a',
        strokeWidth: 2.2,
      },
      {
        d: 'M 476 206 H 614 V 218 H 476 Z',
        fill: '#fee2e2',
        stroke: '#dc2626',
        strokeWidth: 1.8,
      },
      {
        d: 'M 516 218 H 528 V 298 H 516 Z',
        fill: '#fee2e2',
        stroke: '#dc2626',
        strokeWidth: 2,
      },
      {
        d: 'M 508 298 H 536 L 529 318 H 515 Z',
        fill: '#fecaca',
        stroke: '#991b1b',
        strokeWidth: 2,
      },
      {
        d: 'M 126 350 H 264 V 540 H 126 Z',
        fill: '#f1f5f9',
        stroke: '#0f172a',
        strokeWidth: 2.6,
      },
      {
        d: 'M 152 294 V 350 M 174 294 V 350 M 196 294 V 350 M 218 294 V 350',
        stroke: '#475569',
        strokeWidth: 3,
      },
      {
        d: 'M 402 294 H 422 V 578 H 402 Z',
        fill: '#bae6fd',
        stroke: '#0284c7',
        strokeWidth: 2,
      },
      {
        d: 'M 388 466 H 436 V 508 H 388 Z',
        fill: '#fef3c7',
        stroke: '#d97706',
        strokeWidth: 2.2,
      },
      {
        d: 'M 362 478 H 388 M 362 456 V 518',
        stroke: '#dc2626',
        strokeWidth: 3.4,
        strokeLinecap: 'round',
      },
      {
        d: 'M 562 332 H 880 V 578 H 562 Z',
        fill: '#f1f5f9',
        stroke: '#0f172a',
        strokeWidth: 2.6,
      },
      {
        d: 'M 580 350 H 712 V 560 H 580 Z',
        fill: '#f0f9ff',
        stroke: '#334155',
        strokeWidth: 1.8,
      },
      {
        d: 'M 730 350 H 862 V 560 H 730 Z',
        fill: '#f0f9ff',
        stroke: '#334155',
        strokeWidth: 1.8,
      },
    ],
    detailPaths: [
      { d: 'M 180 74 V 96 M 420 74 V 96 M 560 74 V 96 M 700 74 V 122 M 850 74 V 122', stroke: '#64748b', strokeWidth: 1.5 },
      { d: 'M 220 96 V 176 M 360 96 V 176 M 500 96 V 176', stroke: '#334155', strokeWidth: 2 },
      {
        d: 'M 96 96 L 220 176 M 220 96 L 96 176 M 220 96 L 360 176 M 360 96 L 220 176 M 360 96 L 500 176 M 500 96 L 360 176',
        stroke: '#94a3b8',
        strokeWidth: 1.2,
      },
      {
        d: 'M 672 122 V 156 M 706 122 V 156 M 740 122 V 156 M 774 122 V 156 M 808 122 V 156 M 842 122 V 156 M 876 122 V 156',
        stroke: '#64748b',
        strokeWidth: 1.6,
      },
      { d: 'M 642 134 H 904 M 642 144 H 904', stroke: '#475569', strokeWidth: 1.4 },
      {
        d: 'M 190 254 L 210 294 M 390 254 L 398 294 M 486 254 L 490 294 M 586 254 L 580 294 M 686 254 L 672 294 M 786 254 L 764 294',
        stroke: '#94a3b8',
        strokeWidth: 1.5,
      },
      { d: 'M 110 274 H 890', stroke: '#94a3b8', strokeWidth: 1.4 },
      { d: 'M 264 266 H 340 M 272 276 H 332 M 280 284 H 324', stroke: '#475569', strokeWidth: 1.4 },
      { d: 'M 502 326 Q 522 336 542 326', stroke: '#dc2626', strokeWidth: 1.5, strokeDasharray: '4 3', fill: 'none' },
      { d: 'M 142 368 H 248 V 522 H 142 Z', stroke: '#64748b', strokeWidth: 1.5 },
      { d: 'M 195 384 V 508', stroke: '#64748b', strokeWidth: 1.4 },
      {
        d: 'M 156 392 H 184 M 156 408 H 184 M 156 424 H 184 M 156 440 H 184 M 156 456 H 184 M 156 472 H 184 M 156 488 H 184 M 206 392 H 234 M 206 408 H 234 M 206 424 H 234 M 206 440 H 234 M 206 456 H 234 M 206 472 H 234 M 206 488 H 234',
        stroke: '#334155',
        strokeWidth: 2,
      },
      {
        d: 'M 580 410 L 640 350 M 580 470 L 700 350 M 580 530 L 712 398 M 610 560 L 712 458 M 670 560 L 712 518 M 730 410 L 790 350 M 730 470 L 850 350 M 730 530 L 862 398 M 760 560 L 862 458 M 820 560 L 862 518',
        stroke: '#cbd5e1',
        strokeWidth: 1.2,
      },
      {
        d: 'M 580 458 L 682 560 M 580 398 L 712 530 M 610 350 L 712 452 M 730 458 L 832 560 M 730 398 L 862 530 M 760 350 L 862 452',
        stroke: '#cbd5e1',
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
        definitionEs: 'Ductos rectangulares de lámina colgados en el plafón que llevan aire acondicionado a cada oficina.',
        definitionEn: 'Rectangular galvanized sheet-metal air trunks suspended in the plenum to deliver conditioned air.',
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
        definitionEs: 'Escalerilla metálica suspendida arriba del plafón que ordena y sostiene los cables de red y datos.',
        definitionEn: 'Overhead metal ladder tray suspended in the plenum to route and support data and control cabling.',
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
        definitionEs: 'Rejilla cuadrada montada en el plafón que reparte de manera pareja el aire del ducto.',
        definitionEn: 'Louvered square terminal mounted flush in the ceiling grid that spreads conditioned air evenly.',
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
        definitionEs: 'Cabeza rociadora que baja por el techo y se activa con el calor para apagar incendios con agua.',
        definitionEn: 'Heat-activated fire suppression head dropping through the ceiling to spray water during a fire.',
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
        definitionEs: 'Armazón colgante de perfiles en T que sostiene las placas acústicas y oculta los ductos arriba.',
        definitionEn: 'Suspended T-bar grid holding removable acoustic ceiling tiles below the mechanical plenum.',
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
        definitionEs: 'Gabinete eléctrico comercial montado en la pared que distribuye energía a todo el piso.',
        definitionEn: 'Commercial circuit breaker enclosure mounted on the wall distributing power across the floor.',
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
        definitionEs: 'Válvula con volante rojo en la tubería vertical para cortar el agua del cuarto mecánico.',
        definitionEn: 'Manual red-wheel isolation valve on the vertical riser pipe to shut off water service.',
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
        definitionEs: 'Vidrio especial certificado en marco de acero que frena el paso del fuego y humo por 60 minutos.',
        definitionEn: 'Certified fire-resistant glass assembly in steel mullions engineered to contain fire and smoke for 60 minutes.',
        fieldNote: 'Tested fire-resistant glass assembly in steel mullions preserving corridor egress.',
      },
    ],
  },
];

export function getLevelById(id: LevelId): BlueprintLevel {
  return BLUEPRINT_LEVELS.find((l) => l.id === id) ?? BLUEPRINT_LEVELS[0];
}
