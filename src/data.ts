// Datos del juego: tipos de avión, aerolíneas y trazado del aeropuerto (Barajas, fase inicial)

export type Cat = 'C' | 'E' | 'F'; // tamaño de puerta: C pasillo único, E fuselaje ancho, F A380
export type Wake = 'M' | 'H' | 'J';

export interface AcType {
  code: string; name: string; cat: Cat; wake: Wake;
  len: number;   // longitud en unidades de mapa (dibujo)
  span: number;  // envergadura
  turn: number;  // tiempo de escala (s reales a x1)
  fee: number;   // tasa base en monedas
}

export const TYPES: Record<string, AcType> = {
  A319: { code: 'A319', name: 'Airbus A319', cat: 'C', wake: 'M', len: 15, span: 15, turn: 60, fee: 100 },
  A320: { code: 'A320', name: 'Airbus A320', cat: 'C', wake: 'M', len: 16, span: 15.5, turn: 65, fee: 110 },
  A20N: { code: 'A20N', name: 'Airbus A320neo', cat: 'C', wake: 'M', len: 16, span: 15.5, turn: 65, fee: 115 },
  A321: { code: 'A321', name: 'Airbus A321', cat: 'C', wake: 'M', len: 18, span: 15.5, turn: 70, fee: 130 },
  B738: { code: 'B738', name: 'Boeing 737-800', cat: 'C', wake: 'M', len: 16.5, span: 15.5, turn: 55, fee: 110 },
  B38M: { code: 'B38M', name: 'Boeing 737 MAX 8', cat: 'C', wake: 'M', len: 16.5, span: 15.5, turn: 55, fee: 115 },
  A332: { code: 'A332', name: 'Airbus A330-200', cat: 'E', wake: 'H', len: 22, span: 23, turn: 95, fee: 240 },
  A333: { code: 'A333', name: 'Airbus A330-300', cat: 'E', wake: 'H', len: 24, span: 23, turn: 100, fee: 260 },
  A359: { code: 'A359', name: 'Airbus A350-900', cat: 'E', wake: 'H', len: 24, span: 24.5, turn: 100, fee: 280 },
  B788: { code: 'B788', name: 'Boeing 787-8', cat: 'E', wake: 'H', len: 22, span: 23, turn: 95, fee: 250 },
  B789: { code: 'B789', name: 'Boeing 787-9', cat: 'E', wake: 'H', len: 24, span: 23, turn: 100, fee: 270 },
  B77W: { code: 'B77W', name: 'Boeing 777-300ER', cat: 'E', wake: 'H', len: 27, span: 25.5, turn: 110, fee: 310 },
  A388: { code: 'A388', name: 'Airbus A380', cat: 'F', wake: 'J', len: 27, span: 29, turn: 125, fee: 420 },
};

export interface Airline {
  icao: string; name: string; c1: string; c2: string; weight: number;
  narrow: string[]; wide: string[]; short: string[]; long: string[];
}

export const AIRLINES: Airline[] = [
  { icao: 'IBE', name: 'Iberia', c1: '#d7192d', c2: '#ffc72c', weight: 9,
    narrow: ['A320', 'A20N', 'A321', 'A319'], wide: ['A332', 'A333', 'A359'],
    short: ['BCN', 'LHR', 'CDG', 'FCO', 'LIS', 'BRU', 'AMS', 'MXP', 'ZRH'], long: ['JFK', 'MEX', 'BOG', 'EZE', 'GRU', 'MIA', 'LIM', 'ORD', 'SCL'] },
  { icao: 'IBS', name: 'Iberia Express', c1: '#e30613', c2: '#ffffff', weight: 4,
    narrow: ['A320', 'A321', 'A20N'], wide: [], short: ['TFN', 'LPA', 'PMI', 'AGP', 'SVQ', 'VGO', 'OVD', 'SCQ', 'ACE'], long: [] },
  { icao: 'AEA', name: 'Air Europa', c1: '#0e2c5a', c2: '#00a1de', weight: 6,
    narrow: ['B738', 'B38M'], wide: ['B788', 'B789'],
    short: ['PMI', 'TFN', 'LPA', 'CDG', 'FCO', 'BCN', 'AMS'], long: ['MIA', 'EZE', 'HAV', 'PTY', 'LIM', 'SDQ', 'JFK'] },
  { icao: 'VLG', name: 'Vueling', c1: '#ffcc00', c2: '#4d4d4d', weight: 4,
    narrow: ['A320', 'A321'], wide: [], short: ['BCN', 'BIO', 'SCQ', 'PMI', 'ORY', 'FCO'], long: [] },
  { icao: 'RYR', name: 'Ryanair', c1: '#073590', c2: '#f1c933', weight: 5,
    narrow: ['B738', 'B38M'], wide: [], short: ['BGY', 'STN', 'DUB', 'CRL', 'BVA', 'NAP', 'MLA'], long: [] },
  { icao: 'UAE', name: 'Emirates', c1: '#d71921', c2: '#c8a24b', weight: 2,
    narrow: [], wide: ['B77W', 'A388'], short: [], long: ['DXB'] },
  { icao: 'QTR', name: 'Qatar Airways', c1: '#5c0632', c2: '#a7a8aa', weight: 1.5,
    narrow: [], wide: ['A359', 'B77W'], short: [], long: ['DOH'] },
  { icao: 'DLH', name: 'Lufthansa', c1: '#05164d', c2: '#f9ba00', weight: 2.5,
    narrow: ['A320', 'A321', 'A20N'], wide: [], short: ['FRA', 'MUC'], long: [] },
  { icao: 'AFR', name: 'Air France', c1: '#002157', c2: '#ed1c24', weight: 2,
    narrow: ['A320', 'A20N', 'A319'], wide: [], short: ['CDG'], long: [] },
  { icao: 'BAW', name: 'British Airways', c1: '#075aaa', c2: '#eb2226', weight: 2,
    narrow: ['A320', 'A321'], wide: [], short: ['LHR', 'LGW'], long: [] },
  { icao: 'THY', name: 'Turkish Airlines', c1: '#c70a0c', c2: '#ffffff', weight: 1.5,
    narrow: ['A321'], wide: ['A333'], short: ['IST'], long: ['IST'] },
  { icao: 'AAL', name: 'American Airlines', c1: '#0078d2', c2: '#c30019', weight: 1.5,
    narrow: [], wide: ['B788', 'B77W'], short: [], long: ['JFK', 'MIA', 'DFW'] },
  { icao: 'LAN', name: 'LATAM', c1: '#1b0088', c2: '#e8114b', weight: 1.2,
    narrow: [], wide: ['B789'], short: [], long: ['GRU', 'LIM'] },
  { icao: 'AVA', name: 'Avianca', c1: '#e20613', c2: '#ffffff', weight: 1.2,
    narrow: [], wide: ['B788'], short: [], long: ['BOG'] },
  { icao: 'ITY', name: 'ITA Airways', c1: '#0e4ca3', c2: '#00a34e', weight: 1.2,
    narrow: ['A320', 'A20N'], wide: [], short: ['FCO', 'LIN'], long: [] },
];

export const AIRLINE_BY: Record<string, Airline> = Object.fromEntries(AIRLINES.map(a => [a.icao, a]));

// Aerolíneas que operan desde el principio; el resto llega con contrato
export const BASE_AIRLINES = ['IBE', 'IBS', 'VLG', 'RYR', 'AEA'];
export interface ContractReq { level: number; rep: number; bonus: [number, number] }
export const CONTRACT_REQ: Record<string, ContractReq> = {
  DLH: { level: 2, rep: 45, bonus: [0.15, 0.25] },
  AFR: { level: 2, rep: 45, bonus: [0.15, 0.25] },
  ITY: { level: 2, rep: 45, bonus: [0.15, 0.22] },
  BAW: { level: 2, rep: 50, bonus: [0.15, 0.25] },
  THY: { level: 3, rep: 50, bonus: [0.2, 0.3] },
  AAL: { level: 3, rep: 55, bonus: [0.25, 0.35] },
  QTR: { level: 3, rep: 55, bonus: [0.3, 0.4] },
  LAN: { level: 4, rep: 55, bonus: [0.25, 0.35] },
  AVA: { level: 4, rep: 55, bonus: [0.25, 0.35] },
  UAE: { level: 4, rep: 60, bonus: [0.35, 0.5] },
};

// ---------------------------------------------------------------------------
// Trazado del aeropuerto (unidades de mapa, y hacia abajo). Cada pieza puede depender
// de una ampliación (req): solo existe cuando esa ampliación está construida.
// Pistas en uso hacia el este (14L al norte de la T4, 14R al sur).
// ---------------------------------------------------------------------------

export interface P { x: number; y: number }
export interface Exit { rx: number; node: string; minCat: number; req?: string }
export interface Runway {
  id: string; name: string; other: string; y: number; x0: number; x1: number; w: number;
  touchdown: number; decision: number; minimum: number; approachStart: number;
  lineup: P; hp: string; hpEntry: P; exits: Exit[]; req?: string;
}

const rw = (id: string, name: string, other: string, y: number, hp: string, exits: Exit[], req?: string): Runway => ({
  id, name, other, y, x0: 60, x1: 940, w: 16, touchdown: 110, decision: -110, minimum: 30, approachStart: -760,
  lineup: { x: 92, y }, hp, hpEntry: { x: 80, y }, exits, req,
});

export const RUNWAYS: Runway[] = [
  rw('R1', '14L', '32R', 120, 'HP1', [
    { rx: 300, node: 'X1b', minCat: 0, req: 'exit_r1' },
    { rx: 390, node: 'X2', minCat: 0 }, { rx: 590, node: 'X3', minCat: 1 }, { rx: 920, node: 'X4', minCat: 2 },
  ]),
  rw('R2', '14R', '32L', 690, 'HP2', [
    { rx: 390, node: 'X2s', minCat: 0 }, { rx: 590, node: 'X3s', minCat: 1 }, { rx: 920, node: 'X4s', minCat: 2 },
  ], 'rwy2'),
];
export const RWY = RUNWAYS[0];

export const LANE_Y = 322.5;
export const GATE_Y = 435;
const A = 202.5, C = 607.5;
export const NODES: Record<string, P> = {
  // rodadura A (norte)
  A1: { x: 80, y: A }, A2: { x: 260, y: A }, A25: { x: 340, y: A }, A3: { x: 430, y: A }, A35: { x: 480, y: A }, A4: { x: 530, y: A }, AZ: { x: 260, y: 255 },
  A5: { x: 630, y: A }, A6: { x: 790, y: A }, A7: { x: 920, y: A }, A8: { x: 1100, y: A },
  HP1: { x: 80, y: 160.5 }, X1b: { x: 322, y: 160.5 }, X2: { x: 412, y: 160.5 }, X3: { x: 612, y: 160.5 }, X4: { x: 920, y: 160.5 },
  // plataforma B
  B260: { x: 260, y: LANE_Y }, B300: { x: 300, y: LANE_Y }, B360: { x: 360, y: LANE_Y }, B420: { x: 420, y: LANE_Y },
  B480: { x: 480, y: LANE_Y }, B530: { x: 530, y: LANE_Y }, B555: { x: 555, y: LANE_Y }, B630: { x: 630, y: LANE_Y },
  B705: { x: 705, y: LANE_Y }, B780: { x: 780, y: LANE_Y }, B790: { x: 790, y: LANE_Y }, B850: { x: 850, y: LANE_Y },
  B912: { x: 912, y: LANE_Y }, B975: { x: 975, y: LANE_Y }, B1040: { x: 1040, y: LANE_Y }, B1100: { x: 1100, y: LANE_Y },
  // rodadura Z
  Z1: { x: 430, y: 255 },
  // rodadura C (sur) y conectores
  C1: { x: 80, y: C }, C2: { x: 225, y: C }, C3: { x: 430, y: C }, C5: { x: 630, y: C }, C7: { x: 920, y: C }, C8: { x: 1100, y: C },
  HP2: { x: 80, y: 648.5 }, X2s: { x: 412, y: 648.5 }, X3s: { x: 612, y: 648.5 }, X4s: { x: 920, y: 648.5 },
  W1: { x: 225, y: LANE_Y },
};

// Rodaje en sentido único: A y C hacia el oeste (hacia las cabeceras), plataforma B hacia el este
export const EDGES: [string, string, string?][] = [
  ['A7', 'A6'], ['A6', 'A5'], ['A5', 'A4'], ['A4', 'A35'], ['A35', 'A3'], ['A3', 'A25'], ['A25', 'A2'], ['A2', 'A1'], ['A1', 'HP1'],
  ['X2', 'A3'], ['X3', 'A5'], ['X4', 'A7'], ['X1b', 'A25', 'exit_r1'],
  ['A2', 'AZ'], ['AZ', 'B260'], ['A4', 'B530'],
  ['B480', 'A35'], ['B790', 'A6'], ['B912', 'A7'],
  ['B260', 'B300'], ['B300', 'B360'], ['B360', 'B420'], ['B420', 'B480'], ['B480', 'B530'], ['B530', 'B555'],
  ['B555', 'B630'], ['B630', 'B705'], ['B705', 'B780'], ['B780', 'B790'], ['B790', 'B850'], ['B850', 'B912'],
  ['B912', 'B975', 'gate_k58'], ['B975', 'B1040', 'gate_k58'], ['B1040', 'B1100', 'gate_k58'],
  ['B1100', 'A8', 'gate_k58'], ['A8', 'A7', 'gate_k58'],
  ['A3', 'Z1', 'twy_z'], ['Z1', 'AZ', 'twy_z'],
  ['B1100', 'C8', 'rwy2'], ['C8', 'C7', 'rwy2'], ['C7', 'C5', 'rwy2'], ['C5', 'C3', 'rwy2'], ['C3', 'C2', 'rwy2'],
  ['C2', 'C1', 'rwy2'], ['C1', 'HP2', 'rwy2'], ['X2s', 'C3', 'rwy2'], ['X3s', 'C5', 'rwy2'], ['X4s', 'C7', 'rwy2'],
  ['C2', 'W1', 'rwy2'], ['W1', 'B260', 'rwy2'],
];

export interface Gate { id: string; cat: Cat; x: number; lane: string; remote?: boolean; req?: string }
export const GATES: Gate[] = [
  { id: 'J40', cat: 'C', x: 300, lane: 'B300' },
  { id: 'J42', cat: 'C', x: 360, lane: 'B360' },
  { id: 'J44', cat: 'C', x: 420, lane: 'B420' },
  { id: 'J46', cat: 'C', x: 480, lane: 'B480' },
  { id: 'K50', cat: 'E', x: 555, lane: 'B555' },
  { id: 'K52', cat: 'E', x: 630, lane: 'B630' },
  { id: 'K54', cat: 'E', x: 705, lane: 'B705' },
  { id: 'K56', cat: 'F', x: 780, lane: 'B780' },
  { id: 'R1', cat: 'F', x: 850, lane: 'B850', remote: true },
  { id: 'R2', cat: 'F', x: 912, lane: 'B912', remote: true },
  { id: 'K58', cat: 'E', x: 975, lane: 'B975', req: 'gate_k58' },
  { id: 'R3', cat: 'F', x: 1040, lane: 'B1040', remote: true, req: 'gate_r3' },
];

export const CAT_N: Record<Cat, number> = { C: 0, E: 1, F: 2 };

export interface Rect { x0: number; y0: number; x1: number; y1: number; req?: string }
export const APRONS: Rect[] = [{ x0: 245, y0: 290, x1: 935, y1: 465 }, { x0: 935, y0: 290, x1: 1120, y1: 465, req: 'gate_k58' }];
export const TERMINAL = { x0: 268, x1: 812, y0: 466, y1: 530, name: 'T4' };
export const PIERS: Rect[] = [{ x0: 950, y0: 466, x1: 1000, y1: 498, req: 'gate_k58' }];
export const TOWER: P = { x: 170, y: 400 };

// ---------------------------------------------------------------------------
// Ampliaciones
// ---------------------------------------------------------------------------
export interface Upgrade {
  id: string; name: string; desc: string; cost: number; level: number; rep?: number; req?: string[];
  kind: 'obra' | 'mejora'; area?: Rect;
}
export const UPGRADES: Upgrade[] = [
  { id: 'tugs', name: 'Tractores nuevos', desc: 'Pushback un 50 % más rápido en todas las puertas.', cost: 2500, level: 2, kind: 'mejora' },
  { id: 'exit_r1', name: 'Salida rápida temprana en 14L', desc: 'Los aviones de pasillo único dejan la pista antes y la liberan para el siguiente.', cost: 3500, level: 2, kind: 'obra', area: { x0: 290, y0: 128, x1: 350, y1: 212 } },
  { id: 'handling', name: 'Más personal de handling', desc: 'Escalas un 15 % más cortas: los aviones quedan listos antes.', cost: 4000, level: 3, kind: 'mejora' },
  { id: 'gate_k58', name: 'Ampliación este · puerta K58', desc: 'Prolonga la plataforma hacia el este con una puerta de fuselaje ancho y una nueva salida a la rodadura A.', cost: 5500, level: 3, kind: 'obra', area: { x0: 935, y0: 195, x1: 1120, y1: 500 } },
  { id: 'gate_r3', name: 'Remoto R3 (A380)', desc: 'Un puesto remoto más al final de la plataforma este, apto para A380.', cost: 4500, level: 4, req: ['gate_k58'], kind: 'obra', area: { x0: 1015, y0: 400, x1: 1068, y1: 465 } },
  { id: 'twy_z', name: 'Rodadura Z', desc: 'Atajo de la salida rápida a la plataforma: las llegadas esquivan la cola de despegues de la rodadura A.', cost: 8000, level: 5, kind: 'obra', area: { x0: 250, y0: 210, x1: 440, y1: 290 } },
  { id: 'rwy2', name: 'Segunda pista 14R/32L', desc: 'Pista paralela al sur de la terminal con su rodadura C. Podrás dedicar cada pista a llegadas, salidas o uso mixto.', cost: 30000, level: 7, rep: 55, req: ['gate_k58'], kind: 'obra', area: { x0: 50, y0: 540, x1: 1120, y1: 705 } },
];
export const BUILD_MS = 5 * 60 * 1000;   // cada obra dura 5 minutos reales
export const has = (built: Record<string, boolean>, req?: string) => !req || !!built[req];
