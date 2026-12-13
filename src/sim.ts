// Simulación: estado de la carrera, ciclo de vuelo, pistas, obras y órdenes
import {
  TYPES, AIRLINES, AIRLINE_BY, BASE_AIRLINES, CONTRACT_REQ, RUNWAYS, NODES, EDGES, GATES, GATE_Y, CAT_N, UPGRADES, BUILD_MS, has,
  type Airline, type Wake, type P, type Gate, type Runway,
} from './data';

export type St =
  | 'APP' | 'GA' | 'CIRCLE' | 'LAND' | 'EXIT_HOLD' | 'TAXI_IN' | 'GATE' | 'READY_PUSH' | 'PUSH'
  | 'READY_TAXI' | 'TAXI_OUT' | 'HOLD_SHORT' | 'LINEUP' | 'LINED' | 'TKOF' | 'DEP';
export type Mode = 'ARR' | 'DEP' | 'MIX';

export interface Ac {
  id: number; cs: string; al: string; type: string; from: string; to: string; rwy: string;
  st: St; x: number; y: number; hdg: number; spd: number; alt: number;
  path: P[]; pi: number; reverse: boolean; finalHdg: number | null;
  held: boolean; blocked: boolean; cleared: boolean; goAfter: boolean;
  gate: string | null; exitNode: string | null; exitRx: number; decel: number;
  sta: number; std: number; inBlock: number | null; offBlock: number | null;
  arrLate: number | null; depLate: number | null;
  service: number; serviceTotal: number; circleT: number; conflict: number; warned: number;
  airborneClear: boolean; gone: boolean; reqSince: number;
}

type Flight = Omit<Ac, 'st' | 'x' | 'y' | 'hdg' | 'spd' | 'alt'>;
export interface Sched { f: Flight; at: number; eta0: number; reason: string; alerted: boolean }
export interface Msg { t: number; text: string; kind: 'info' | 'req' | 'warn' | 'bad' | 'good' }
export interface Pop { x: number; y: number; text: string; t: number; good: boolean }
export interface Obra { id: string; endAt: number }
export interface Contract { icao: string; bonus: number; hist: boolean[]; warned: boolean; since: number; flights: number }
export interface Offer { id: number; icao: string; bonus: number; expires: number }
export type GoalKind = 'ops' | 'arrStreak' | 'depOnTime' | 'noGA' | 'wide' | 'airline' | 'fees';
export interface Goal { id: number; kind: GoalKind; target: number; prog: number; reward: number; airline?: string; text: string }
export interface Incident { reason: string; at: P; t: number; who: string[]; penalty: number }

export interface Game {
  v: number; t: number; seq: number; acs: Ac[];
  coins: number; xp: number; level: number; rep: number; passes: number;
  ops: number; arrivals: number; departures: number; onTime: number; late: number;
  strikes: number; goArounds: number; incidents: number;
  lastArr: number; lastArrR: Record<string, number>; lastDep: Record<string, { t: number; wake: Wake }>;
  gateOcc: Record<string, number | null>;
  queue: Sched[]; spawned: number;
  built: Record<string, boolean>; obras: Obra[]; rwyMode: Record<string, Mode>;
  incident: Incident | null; crashAt: P | null;
  contracts: Contract[]; offers: Offer[]; nextOffer: number; offerSeq: number; seenOffer: number;
  goals: Goal[]; goalSeq: number; goalsDone: number;
  msgs: Msg[]; pops: Pop[];
}

export const GS = 20;            // segundos de juego por segundo simulado
export const START_MIN = 6 * 60; // 06:00
export const MAX_STRIKES = 3;
const TAXI_V = 25, PUSH_V = 7, LINE_V = 9, APP_V = 60;
export const APPROACH_T = (RUNWAYS[0].touchdown - RUNWAYS[0].approachStart) / APP_V;
export const MGMT_REASONS = ['Sin puertas libres', 'Demasiadas salidas en cola', 'Retraso en cadena'];

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function clock(g: Game) { return START_MIN + g.t * GS / 60; }
export const clockAt = (t: number) => START_MIN + t * GS / 60;
export function fmtClock(m: number) {
  const h = Math.floor(m / 60) % 24, mi = Math.floor(m % 60);
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}
export const xpNeed = (lv: number) => 150 + lv * 30;

// ---------------------------------------------------------------- piezas activas
export const activeGates = (g: Game) => GATES.filter(x => has(g.built, x.req));
export const activeRunways = (g: Game) => RUNWAYS.filter(r => has(g.built, r.req));
export const rwOf = (a: Ac): Runway => RUNWAYS.find(r => r.id === a.rwy) || RUNWAYS[0];
export const rwById = (id: string) => RUNWAYS.find(r => r.id === id)!;
export const modeOf = (g: Game, r: Runway): Mode => activeRunways(g).length < 2 ? 'MIX' : (g.rwyMode[r.id] || 'MIX');
export const arrRunways = (g: Game) => activeRunways(g).filter(r => modeOf(g, r) !== 'DEP');
export const depRunways = (g: Game) => activeRunways(g).filter(r => modeOf(g, r) !== 'ARR');

// ---------------------------------------------------------------- grafo de rodaje
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
let adjKey: string | null = null, ADJ: Record<string, string[]> = {};
function adj(g: Game) {
  const key = Object.keys(g.built).filter(k => g.built[k]).sort().join(',');
  if (key !== adjKey) {
    ADJ = {};
    for (const [a, b, req] of EDGES) if (has(g.built, req)) (ADJ[a] ||= []).push(b);
    adjKey = key;
  }
  return ADJ;
}

export function route(g: Game, from: string, to: string): { ids: string[]; len: number } {
  const A = adj(g);
  const d: Record<string, number> = { [from]: 0 }, prev: Record<string, string> = {};
  const open = new Set([from]); const done = new Set<string>();
  while (open.size) {
    let u = ''; let best = Infinity;
    for (const n of open) if (d[n] < best) { best = d[n]; u = n; }
    open.delete(u); done.add(u);
    if (u === to) break;
    for (const v of A[u] || []) {
      if (done.has(v)) continue;
      const nd = d[u] + dist(NODES[u], NODES[v]);
      if (nd < (d[v] ?? Infinity)) { d[v] = nd; prev[v] = u; open.add(v); }
    }
  }
  if (d[to] == null) return { ids: [from, to], len: Infinity };
  const out = [to]; let c = to;
  while (c !== from) { c = prev[c]; out.unshift(c); }
  return { ids: out, len: d[to] };
}
const pts = (ids: string[]) => ids.map(i => ({ ...NODES[i] }));

// ---------------------------------------------------------------- utilidades de estado
export const gateById = (id: string) => GATES.find(g => g.id === id)!;
export const airline = (a: Ac): Airline => AIRLINE_BY[a.al];
export const isArrival = (a: Ac) => ['APP', 'GA', 'CIRCLE', 'LAND', 'EXIT_HOLD', 'TAXI_IN'].includes(a.st);
export const onGround = (a: Ac) => a.alt < 0.04 && a.st !== 'CIRCLE' && !a.gone;

export function needsAction(a: Ac, g: Game): boolean {
  switch (a.st) {
    case 'APP': return !a.cleared;
    case 'EXIT_HOLD': case 'READY_PUSH': case 'READY_TAXI': case 'HOLD_SHORT': return true;
    case 'LINED': return !a.goAfter;
  }
  return false;
}

export function freq(a: Ac): 'TWR' | 'GND' | 'CLR' | 'GTE' {
  switch (a.st) {
    case 'EXIT_HOLD': case 'TAXI_IN': case 'READY_TAXI': case 'TAXI_OUT': return 'GND';
    case 'READY_PUSH': case 'PUSH': return 'CLR';
    case 'GATE': return 'GTE';
    default: return 'TWR';
  }
}

export function lateness(a: Ac, g: Game): number {
  const now = clock(g);
  if (a.offBlock != null) return a.depLate ?? 0;
  if (['GATE', 'READY_PUSH'].includes(a.st)) return Math.max(0, now - a.std);
  if (a.inBlock != null) return a.arrLate ?? 0;
  return Math.max(0, now - a.sta);
}

export function runwayBusy(g: Game, rid: string, except?: Ac): Ac | null {
  for (const a of g.acs) {
    if (a === except || a.gone || a.rwy !== rid) continue;
    if (a.st === 'LAND' || a.st === 'LINEUP' || a.st === 'LINED') return a;
    if (a.st === 'TKOF' && !a.airborneClear) return a;
  }
  return null;
}

export function wakeWait(g: Game, rid: string): number {
  const l = g.lastDep[rid]; if (!l) return 0;
  const need = { M: 8, H: 14, J: 18 }[l.wake];
  return Math.max(0, need - (g.t - l.t));
}

export function msg(g: Game, text: string, kind: Msg['kind'] = 'info') {
  g.msgs.push({ t: g.t, text, kind });
  if (g.msgs.length > 40) g.msgs.shift();
}
function pop(g: Game, x: number, y: number, text: string, good = true) { g.pops.push({ x, y, text, t: g.t, good }); }
function repAdd(g: Game, d: number) { g.rep = clamp(g.rep + d, 0, 100); }

// ---------------------------------------------------------------- creación de vuelos
export const contractOf = (g: Game, icao: string) => g.contracts.find(c => c.icao === icao) || null;
export const airlineActive = (g: Game, icao: string) => BASE_AIRLINES.includes(icao) || !!contractOf(g, icao);

function weighted(g: Game): Airline {
  const list = AIRLINES.filter(a => airlineActive(g, a.icao)).map(a => ({ a, w: a.weight * (contractOf(g, a.icao) ? 1.8 : 1) }));
  const tot = list.reduce((s, x) => s + x.w, 0);
  let r = Math.random() * tot;
  for (const x of list) { r -= x.w; if (r <= 0) return x.a; }
  return list[0].a;
}

function flight(g: Game): Flight {
  const al = weighted(g);
  const wide = al.wide.length && (!al.narrow.length || Math.random() < 0.28);
  const type = pick(wide ? al.wide : al.narrow);
  const port = pick(wide ? al.long : al.short);
  const ret = Math.random() < 0.8 ? port : pick(wide ? al.long : al.short);
  let num = wide ? Math.floor(rnd(6000, 6999)) : Math.floor(rnd(100, 3999));
  if (al.icao === 'RYR') num = Math.floor(rnd(1000, 9999));
  return {
    id: ++g.seq, cs: al.icao + num, al: al.icao, type, from: port, to: ret, rwy: 'R1',
    path: [], pi: 0, reverse: false, finalHdg: null, held: false, blocked: false, cleared: false, goAfter: false,
    gate: null, exitNode: null, exitRx: 0, decel: 0, sta: 0, std: 0, inBlock: null, offBlock: null,
    arrLate: null, depLate: null, service: 0, serviceTotal: 0, circleT: 0, conflict: 0, warned: 0,
    airborneClear: false, gone: false, reqSince: g.t,
  };
}

/** demanda: capacidad (pistas y puertas), reputación y algo de nivel */
export function arrInterval(g: Game, jitter = true) {
  const cap = (activeRunways(g).length > 1 ? 1.6 : 1) * Math.sqrt(activeGates(g).length / 10);
  const repF = 0.7 + g.rep / 166;
  const lvF = 1 + Math.min(g.level - 1, 15) * 0.025;
  const min = arrRunways(g).length > 1 ? 18 : 30;
  return Math.max(min, 65 / (cap * repF * lvF) * (jitter ? rnd(0.85, 1.2) : 1));
}

function fillQueue(g: Game) {
  while (g.queue.length < 4) {
    const last = g.queue[g.queue.length - 1];
    let at: number;
    if (last) at = last.at + arrInterval(g);
    else if (!g.spawned && g.t < 3) at = 3;
    else at = Math.max(g.t + 8, g.lastArr + arrInterval(g));
    g.queue.push({ f: flight(g), at, eta0: clockAt(at + APPROACH_T), reason: '', alerted: false });
  }
}

export const schedLate = (h: Sched) => Math.max(0, Math.round(clockAt(h.at + APPROACH_T) - h.eta0));

function pickArrRunway(g: Game): Runway | null {
  const list = arrRunways(g).filter(r => g.t - (g.lastArrR[r.id] ?? -99) >= 28);
  if (!list.length) return null;
  const load = (r: Runway) => g.acs.filter(a => a.rwy === r.id && ['APP', 'LAND', 'GA', 'CIRCLE'].includes(a.st)).length;
  return list.sort((p, q) => load(p) - load(q))[0];
}

function startApproach(a: Ac, r: Runway) {
  a.rwy = r.id; a.st = 'APP'; a.x = r.approachStart; a.y = r.y; a.alt = 1; a.spd = APP_V; a.hdg = 0; a.cleared = false;
}

function spawnArrival(g: Game, h: Sched, r: Runway) {
  const a = { ...h.f } as Ac;
  startApproach(a, r);
  a.sta = h.eta0 + 14; a.reqSince = g.t;
  g.acs.push(a); g.lastArr = g.t; g.lastArrR[r.id] = g.t; g.spawned++;
  msg(g, `${a.cs} · Torre, en final pista ${r.name}`, 'req');
}

function turnTime(g: Game, a: Ac) { return TYPES[a.type].turn * (g.built.handling ? 0.85 : 1); }

function spawnParked(g: Game, gateId: string, left: number) {
  const f = flight(g); const gt = gateById(gateId);
  if (CAT_N[TYPES[f.type].cat] > CAT_N[gt.cat]) { f.type = 'A320'; f.al = pick(['IBE', 'VLG', 'IBS']); f.cs = f.al + Math.floor(rnd(100, 3999)); }
  const a: Ac = { ...f, st: 'GATE', x: gt.x, y: GATE_Y, hdg: Math.PI / 2, spd: 0, alt: 0 };
  a.gate = gateId; a.inBlock = clock(g) - 20; a.arrLate = 0; a.sta = a.inBlock;
  a.serviceTotal = turnTime(g, a); a.service = left;
  a.std = clock(g) + left * GS / 60 + 15;
  g.gateOcc[gateId] = a.id; g.acs.push(a);
}

export function newGame(): Game {
  const g: Game = {
    v: 2, t: 0, seq: 0, acs: [], coins: 1500, xp: 0, level: 1, rep: 50, passes: 1,
    ops: 0, arrivals: 0, departures: 0, onTime: 0, late: 0, strikes: 0, goArounds: 0, incidents: 0,
    lastArr: -99, lastArrR: {}, lastDep: {},
    gateOcc: Object.fromEntries(GATES.map(x => [x.id, null])), queue: [], spawned: 0,
    built: {}, obras: [], rwyMode: { R1: 'MIX', R2: 'MIX' }, incident: null, crashAt: null,
    contracts: [], offers: [], nextOffer: 90, offerSeq: 0, seenOffer: 0, goals: [], goalSeq: 0, goalsDone: 0,
    msgs: [], pops: [],
  };
  spawnParked(g, 'J42', 6);
  spawnParked(g, 'K52', 34);
  spawnParked(g, 'J46', 58);
  msg(g, 'Torre Barajas abierta · pista 14L en uso', 'info');
  fillGoals(g);
  fillQueue(g);
  return g;
}

// ---------------------------------------------------------------- movimiento
function remaining(a: Ac): number {
  if (a.pi >= a.path.length) return 0;
  let d = Math.hypot(a.path[a.pi].x - a.x, a.path[a.pi].y - a.y);
  for (let i = a.pi + 1; i < a.path.length; i++) d += dist(a.path[i - 1], a.path[i]);
  return d;
}

function turnTo(a: Ac, want: number, dt: number, rate = 5) {
  let d = want - a.hdg;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const m = rate * dt;
  a.hdg += Math.abs(d) < m ? d : Math.sign(d) * m;
}

function moveAlong(a: Ac, dt: number, vmax: number, acc = 10, dec = 26): boolean {
  if (a.pi >= a.path.length) { a.spd = 0; return true; }
  let target = a.held || a.blocked ? 0 : vmax;
  target = Math.min(target, Math.sqrt(2 * 14 * remaining(a)) + 1.2);
  a.spd = a.spd < target ? Math.min(target, a.spd + acc * dt) : Math.max(target, a.spd - dec * dt);
  let d = a.spd * dt;
  while (d > 0 && a.pi < a.path.length) {
    const p = a.path[a.pi];
    const dx = p.x - a.x, dy = p.y - a.y, L = Math.hypot(dx, dy);
    if (L > 0.01) turnTo(a, Math.atan2(dy, dx) + (a.reverse ? Math.PI : 0), dt, a.reverse ? 2 : 5);
    if (L <= d) { a.x = p.x; a.y = p.y; d -= L; a.pi++; }
    else { a.x += dx / L * d; a.y += dy / L * d; d = 0; }
  }
  if (a.pi >= a.path.length) { a.spd = 0; return true; }
  return false;
}

// ---------------------------------------------------------------- incidentes
function goAround(g: Game, a: Ac, reason: string, penalty: number, strike: boolean) {
  a.st = 'GA'; a.cleared = false; a.spd = Math.max(a.spd, 52);
  g.goArounds++; g.coins -= penalty; goalEvent(g, 'ga', a, false, 0);
  repAdd(g, strike ? -3 : penalty >= 30 ? -1 : 0);
  if (penalty) pop(g, a.x, a.y, `-${penalty}`, false);
  msg(g, `${a.cs} · Motor y al aire (${reason})`, strike ? 'bad' : 'warn');
  if (strike) {
    g.strikes++;
    if (g.strikes >= MAX_STRIKES) incident(g, 'Tres incidentes de pista seguidos', { x: a.x, y: a.y }, []);
  }
}

/** incidente grave: penaliza y retira a los implicados, pero la carrera sigue */
function incident(g: Game, reason: string, at: P, who: Ac[]) {
  if (g.incident) return;
  const penalty = Math.max(500, Math.round(g.coins * 0.1));
  g.coins -= penalty; repAdd(g, who.length ? -15 : -10);
  g.strikes = 0; g.incidents++;
  for (const a of who) { a.gone = true; if (a.gate && g.gateOcc[a.gate] === a.id) g.gateOcc[a.gate] = null; }
  g.incident = { reason, at, t: g.t, who: who.map(a => a.cs), penalty };
  g.crashAt = at;
  msg(g, reason, 'bad');
}

function chooseExit(g: Game, a: Ac) {
  const r = rwOf(a), c = CAT_N[TYPES[a.type].cat];
  const all = r.exits.filter(e => has(g.built, e.req));
  const opts = all.filter(e => e.minCat <= c);
  let e = opts.find(x => x.minCat === c && (c > 0 || Math.random() < 0.75)) || opts.find(x => x.minCat === c) || opts[opts.length - 1];
  if (c === 0 && Math.random() < 0.2) e = opts.find(x => x.minCat === 1) || e;
  a.exitNode = e.node; a.exitRx = e.rx;
  a.path = [{ x: e.rx, y: r.y }, { ...NODES[e.node] }]; a.pi = 0;
  a.decel = (a.spd * a.spd - 14 * 14) / (2 * Math.max(60, e.rx - r.touchdown - 20));
}

function stepAc(g: Game, a: Ac, dt: number) {
  const tt = TYPES[a.type], r = rwOf(a);
  switch (a.st) {
    case 'APP': {
      a.x += a.spd * dt; a.hdg = 0; a.y = r.y;
      a.alt = clamp((r.touchdown - a.x) / (r.touchdown - r.approachStart), 0, 1);
      if (!a.cleared && a.x >= r.decision) { goAround(g, a, 'sin autorización', 30, false); break; }
      if (a.cleared && a.x >= r.minimum && runwayBusy(g, r.id, a)) { goAround(g, a, 'pista ocupada', 60, true); break; }
      if (a.x >= r.touchdown) {
        a.alt = 0; a.st = 'LAND'; chooseExit(g, a);
        msg(g, `${a.cs} · Toma en ${r.name}`, 'info');
      }
      break;
    }
    case 'GA': {
      a.spd = Math.min(72, a.spd + 6 * dt); a.x += a.spd * dt; a.hdg = 0;
      a.alt = Math.min(1, a.alt + 0.22 * dt);
      if (a.x > 1350) { a.st = 'CIRCLE'; a.circleT = 20; }
      break;
    }
    case 'CIRCLE': {
      a.circleT -= dt;
      if (a.circleT <= 0) {
        const nr = modeOf(g, r) === 'DEP' ? (arrRunways(g)[0] || r) : r;
        if (g.t - (g.lastArrR[nr.id] ?? -99) < 28) break;   // sigue en circuito hasta tener hueco
        startApproach(a, nr); a.reqSince = g.t; g.lastArrR[nr.id] = g.t;
        msg(g, `${a.cs} · De nuevo en final ${nr.name}`, 'req');
      }
      break;
    }
    case 'LAND': {
      if (a.pi === 0) {
        a.spd = Math.max(14, a.spd - a.decel * dt);
        const L = a.path[0].x - a.x;
        if (L <= a.spd * dt) { a.x = a.path[0].x; a.pi = 1; } else a.x += a.spd * dt;
        a.hdg = 0;
      } else if (moveAlong(a, dt, 12)) {
        a.st = 'EXIT_HOLD'; a.reqSince = g.t;
        msg(g, `${a.cs} · Libre de pista, solicita puerta`, 'req');
      }
      break;
    }
    case 'TAXI_IN': {
      if (moveAlong(a, dt, TAXI_V)) {
        a.st = 'GATE'; a.hdg = Math.PI / 2; a.inBlock = clock(g);
        a.arrLate = Math.max(0, Math.round(a.inBlock - a.sta));
        const gt = gateById(a.gate!);
        a.serviceTotal = turnTime(g, a) + (gt.remote ? 15 : 0); a.service = a.serviceTotal;
        a.std = a.inBlock + a.serviceTotal * GS / 60 + 12;
        const ok = a.arrLate <= 15;
        const fee = Math.round(tt.fee * (ok ? 1 : 0.7) * (1 + (contractOf(g, a.al)?.bonus || 0)));
        g.coins += fee; g.xp += 10; g.arrivals++; g.ops++;
        contractResult(g, a, ok); goalEvent(g, 'arr', a, ok, fee);
        if (ok) g.onTime++; else g.late++;
        repAdd(g, ok ? 0.5 : -1);
        pop(g, a.x, a.y, `+${fee}`);
        msg(g, `${a.cs} · En puerta ${a.gate}${ok ? '' : ` (+${a.arrLate} min)`}`, ok ? 'good' : 'warn');
        levelCheck(g);
      }
      break;
    }
    case 'GATE': {
      a.service -= dt;
      if (a.service <= 0) {
        a.service = 0; a.st = 'READY_PUSH'; a.reqSince = g.t; a.from = 'MAD';
        msg(g, `${a.cs} · Puerta ${a.gate}, listo, solicita pushback`, 'req');
      }
      break;
    }
    case 'PUSH': {
      if (moveAlong(a, dt, PUSH_V * (g.built.tugs ? 1.5 : 1), 4, 10)) {
        a.reverse = false;
        if (a.finalHdg != null) turnTo(a, a.finalHdg, dt, g.built.tugs ? 2.4 : 1.6);
        const diff = Math.abs(Math.atan2(Math.sin(a.finalHdg! - a.hdg), Math.cos(a.finalHdg! - a.hdg)));
        if (diff < 0.02) {
          a.hdg = a.finalHdg!; a.finalHdg = null;
          if (a.gate) g.gateOcc[a.gate] = null;
          a.st = 'READY_TAXI'; a.reqSince = g.t;
          msg(g, `${a.cs} · Solicita rodaje`, 'req');
        }
      }
      break;
    }
    case 'TAXI_OUT': {
      if (moveAlong(a, dt, TAXI_V)) {
        a.st = 'HOLD_SHORT'; a.reqSince = g.t;
        msg(g, `${a.cs} · Listo en punto de espera ${r.name}`, 'req');
      }
      break;
    }
    case 'LINEUP': {
      if (moveAlong(a, dt, LINE_V)) {
        turnTo(a, 0, dt, 3);
        if (Math.abs(a.hdg) < 0.03) {
          a.hdg = 0;
          if (a.goAfter && wakeWait(g, r.id) <= 0 && !runwayBusy(g, r.id, a)) startTakeoff(g, a);
          else { a.st = 'LINED'; a.reqSince = g.t; }
        }
      }
      break;
    }
    case 'LINED': {
      if (a.goAfter && wakeWait(g, r.id) <= 0 && !runwayBusy(g, r.id, a)) startTakeoff(g, a);
      break;
    }
    case 'TKOF': {
      a.spd = Math.min(82, a.spd + 8.5 * dt); a.x += a.spd * dt; a.hdg = 0;
      const vr = tt.wake === 'M' ? 46 : tt.wake === 'H' ? 52 : 55;
      if (a.spd >= vr) a.alt = Math.min(1, a.alt + 0.2 * dt);
      if (!a.airborneClear && (a.alt > 0.12 || a.x > r.x1)) a.airborneClear = true;
      if (a.x > 1350) finishDeparture(g, a);
      break;
    }
  }
}

function startTakeoff(g: Game, a: Ac) {
  a.st = 'TKOF'; a.goAfter = false; a.spd = Math.max(a.spd, 2); a.path = []; a.pi = 0;
  g.lastDep[a.rwy] = { t: g.t, wake: TYPES[a.type].wake };
  msg(g, `${a.cs} · Despegando ${rwOf(a).name}, destino ${a.to}`, 'info');
}

function finishDeparture(g: Game, a: Ac) {
  a.gone = true;
  const tt = TYPES[a.type], r = rwOf(a);
  const ok = (a.depLate ?? 0) <= 15;
  const fee = Math.round(tt.fee * (ok ? 1.1 : 0.7) * (1 + (contractOf(g, a.al)?.bonus || 0)));
  g.coins += fee; g.xp += ok ? 14 : 8; g.departures++; g.ops++;
  contractResult(g, a, ok); goalEvent(g, 'dep', a, ok, fee);
  if (ok) g.onTime++; else g.late++;
  repAdd(g, ok ? 0.5 : -1);
  pop(g, r.x1, r.y - 10, `+${fee}`);
  msg(g, `${a.cs} · Salida completada${ok ? '' : ` (+${a.depLate} min)`}`, ok ? 'good' : 'warn');
  levelCheck(g);
}

function levelCheck(g: Game) {
  while (g.xp >= xpNeed(g.level)) {
    g.xp -= xpNeed(g.level); g.level++;
    msg(g, `¡Nivel ${g.level}!`, 'good');
    if (g.level % 10 === 0) { g.passes++; msg(g, `Nivel ${g.level}: ganas un pase de construcción rápida`, 'good'); }
  }
}

// ---------------------------------------------------------------- separación en tierra
const TAXIING: St[] = ['TAXI_IN', 'TAXI_OUT', 'PUSH'];

function pathAhead(a: Ac, look: number): P[] {
  const out: P[] = []; let px = a.x, py = a.y, acc = 0;
  for (let i = a.pi; i < a.path.length && acc < look; i++) {
    const q = a.path[i], L = Math.hypot(q.x - px, q.y - py);
    for (let d = 4; d <= L && acc + d <= look; d += 4) out.push({ x: px + (q.x - px) * d / L, y: py + (q.y - py) * d / L });
    acc += L; px = q.x; py = q.y;
  }
  return out;
}

// cruces y uniones de rodaje: pasa primero quien llega antes
let mergeKey: string | null = null, MERGE: P[] = [];
function mergePoints(g: Game) {
  adj(g);
  if (mergeKey !== adjKey) {
    const indeg: Record<string, number> = {};
    for (const [a, b, req] of EDGES) if (has(g.built, req)) { indeg[b] = (indeg[b] || 0) + 1; void a; }
    MERGE = Object.keys(indeg).filter(k => indeg[k] >= 2).map(k => NODES[k]);
    mergeKey = adjKey;
  }
  return MERGE;
}

/** distancia por la ruta hasta cada punto de unión próximo (dentro de look) */
function upcoming(a: Ac, nodes: P[], look: number): { p: P; d: number }[] {
  const out: { p: P; d: number }[] = []; let px = a.x, py = a.y, acc = 0;
  for (let i = a.pi; i < a.path.length && acc < look; i++) {
    const q = a.path[i]; acc += Math.hypot(q.x - px, q.y - py); px = q.x; py = q.y;
    const n = nodes.find(m => Math.abs(m.x - q.x) < 0.5 && Math.abs(m.y - q.y) < 0.5);
    if (n && acc <= look) out.push({ p: n, d: acc });
  }
  return out;
}

function computeBlocking(g: Game) {
  const ground = g.acs.filter(onGround);
  const blockers = new Map<Ac, Ac>();
  const kind = new Map<Ac, 'path' | 'claim' | 'push'>();
  const movers = ground.filter(a => TAXIING.includes(a.st) && a.st !== 'PUSH' || (a.st === 'LAND' && a.pi >= 1));
  // reservas de uniones
  const merges = mergePoints(g);
  const claims = new Map<P, { a: Ac; eta: number }>();
  const ups = new Map<Ac, { p: P; d: number }[]>();
  for (const a of movers) {
    const la = TYPES[a.type].len;
    // no puede reservar uniones que estén más allá de un avión que tiene delante
    const samples = pathAhead(a, 90);
    let obst = Infinity;
    for (const b of ground) {
      if (b === a) continue;
      const r = (la + TYPES[b.type].len) * 0.45 + 4;
      const i = samples.findIndex(p => Math.hypot(b.x - p.x, b.y - p.y) < r);
      if (i >= 0) obst = Math.min(obst, (i + 1) * 4);
    }
    const list = upcoming(a, merges, 90).filter(u => u.d < obst); ups.set(a, list);
    for (const u of list) {
      const eta = u.d / Math.max(a.spd, 6);
      const c = claims.get(u.p);
      if (!c || eta < c.eta || (eta === c.eta && a.id < c.a.id)) claims.set(u.p, { a, eta });
    }
    // quien está encima o acaba de pasar la unión la ocupa
    for (const m of merges) if (Math.hypot(m.x - a.x, m.y - a.y) < la * 0.5 + 8) claims.set(m, { a, eta: -1 });
  }
  // reservas de pushback: el punto donde quedará el avión empujado
  const pushes = ground.filter(a => a.st === 'PUSH' && a.path.length && a.y < GATE_Y - 1);  // solo los ya en marcha

  for (const a of ground) {
    a.blocked = false;
    const onExit = a.st === 'LAND' && a.pi >= 1;
    if ((!TAXIING.includes(a.st) && !onExit) || a.held) continue;
    const la = TYPES[a.type].len;
    if (a.st === 'PUSH') {
      // el tractor no empieza hasta que la calle esté despejada; una vez en marcha, termina
      if (!a.gate || a.y < GATE_Y - 1) continue;
      const end = a.path[a.path.length - 1]; if (!end) continue;
      for (const b of ground) {
        if (b === a || b.st === 'GATE' || b.st === 'READY_PUSH') continue;
        const R = (la + TYPES[b.type].len) * 0.5 + 12;
        if (Math.hypot(b.x - end.x, b.y - end.y) < R || pathAhead(b, 90).some(p => Math.hypot(p.x - end.x, p.y - end.y) < R)) { blockers.set(a, b); break; }
      }
      continue;
    }
    const stop = a.spd * a.spd / (2 * 26);
    // 1) uniones reservadas por otro
    for (const u of ups.get(a) || []) {
      const c = claims.get(u.p);
      if (c && c.a !== a && u.d < la * 0.5 + TYPES[c.a.type].len * 0.5 + 10 + stop) { blockers.set(a, c.a); kind.set(a, 'claim'); break; }
    }
    if (blockers.has(a)) continue;
    // 2) zona donde termina un pushback
    for (const b of pushes) {
      const end = b.path[b.path.length - 1];
      const R = (la + TYPES[b.type].len) * 0.5 + 6;
      if (Math.hypot(a.x - end.x, a.y - end.y) < R) continue;           // ya está dentro: que salga
      if (pathAhead(a, la * 0.5 + 10 + stop).some(p => Math.hypot(p.x - end.x, p.y - end.y) < R)) { blockers.set(a, b); kind.set(a, 'push'); break; }
    }
    if (blockers.has(a)) continue;
    // 3) tráfico delante en su propia ruta
    const look = la * 0.5 + 12 + stop;
    const samples = pathAhead(a, look);
    outer: for (const b of ground) {
      if (b === a) continue;
      const r = (la + TYPES[b.type].len) * 0.45 + 4;
      if (Math.hypot(b.x - a.x, b.y - a.y) > look + r) continue;
      for (const p of samples) if (Math.hypot(b.x - p.x, b.y - p.y) < r) { blockers.set(a, b); kind.set(a, 'path'); break outer; }
    }
  }
  for (const [a, b] of blockers) {
    // bloqueo mutuo entre dos que convergen: pasa el más antiguo (nunca por encima de una reserva)
    if (blockers.get(b) === a && a.id < b.id && a.st !== 'PUSH' && kind.get(a) === 'path' && kind.get(b) === 'path') continue;
    a.blocked = true;
  }
}

function checkConflicts(g: Game) {
  const ground = g.acs.filter(onGround);
  for (let i = 0; i < ground.length; i++) for (let j = i + 1; j < ground.length; j++) {
    const a = ground[i], b = ground[j];
    if (a.spd < 0.3 && b.spd < 0.3) continue;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const la = TYPES[a.type].len, lb = TYPES[b.type].len;
    if (d < (la + lb) * 0.36) {
      incident(g, `Colisión en tierra: ${a.cs} y ${b.cs}`, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, [a, b]);
      return;
    }
    if (d < 110 && a.spd > 1 && b.spd > 1) {
      const ca = ((b.x - a.x) * Math.cos(a.hdg) + (b.y - a.y) * Math.sin(a.hdg)) / d;
      const cb = ((a.x - b.x) * Math.cos(b.hdg) + (a.y - b.y) * Math.sin(b.hdg)) / d;
      if (ca > 0.85 && cb > 0.85) {
        a.conflict = b.conflict = 1;
        if (g.t - a.warned > 6) { a.warned = b.warned = g.t; msg(g, `¡Conflicto! ${a.cs} y ${b.cs} de frente`, 'bad'); }
      }
    }
  }
}

// ---------------------------------------------------------------- obras
export type UpState = { st: 'built' | 'obra' | 'ok' | 'locked'; why?: string; left?: number };
export function upgradeState(g: Game, id: string, now = Date.now()): UpState {
  const u = UPGRADES.find(x => x.id === id)!;
  if (g.built[id]) return { st: 'built' };
  const o = g.obras.find(x => x.id === id);
  if (o) return { st: 'obra', left: Math.max(0, o.endAt - now) };
  const miss = (u.req || []).find(r => !g.built[r]);
  if (miss) return { st: 'locked', why: `Requiere: ${UPGRADES.find(x => x.id === miss)!.name}` };
  if (g.level < u.level) return { st: 'locked', why: `Nivel ${u.level}` };
  if (u.rep && g.rep < u.rep) return { st: 'locked', why: `Reputación ${u.rep}` };
  return { st: 'ok' };
}

export function buy(g: Game, id: string): string | null {
  const u = UPGRADES.find(x => x.id === id); if (!u) return 'No existe';
  const s = upgradeState(g, id);
  if (s.st !== 'ok') return s.why || 'No disponible';
  if (g.coins < u.cost) return 'Monedas insuficientes';
  g.coins -= u.cost; g.obras.push({ id, endAt: Date.now() + BUILD_MS });
  msg(g, `Obras iniciadas: ${u.name}`, 'info');
  return null;
}

export function usePass(g: Game, id: string): string | null {
  const o = g.obras.find(x => x.id === id);
  if (!o) return 'No hay obra';
  if (g.passes < 1) return 'No te quedan pases';
  g.passes--; o.endAt = Date.now();
  return null;
}

function finishObra(g: Game, id: string) {
  g.built[id] = true;
  for (const gt of GATES) if (has(g.built, gt.req) && !(gt.id in g.gateOcc)) g.gateOcc[gt.id] = null;
  if (id === 'rwy2') { g.rwyMode.R1 = 'ARR'; g.rwyMode.R2 = 'DEP'; }
  msg(g, `Obra terminada: ${UPGRADES.find(x => x.id === id)!.name}`, 'good');
}

export function tickObras(g: Game, now = Date.now()) {
  for (const o of [...g.obras]) if (now >= o.endAt) { g.obras = g.obras.filter(x => x !== o); finishObra(g, o.id); }
}

export function setMode(g: Game, rid: string, m: Mode): string | null {
  const next = { ...g.rwyMode, [rid]: m };
  const act = activeRunways(g);
  if (!act.some(r => next[r.id] !== 'DEP')) return 'Debe quedar al menos una pista para llegadas';
  if (!act.some(r => next[r.id] !== 'ARR')) return 'Debe quedar al menos una pista para salidas';
  g.rwyMode = next;
  msg(g, `Pista ${rwById(rid).name}: ${m === 'ARR' ? 'solo llegadas' : m === 'DEP' ? 'solo salidas' : 'uso mixto'}`, 'info');
  return null;
}

// ---------------------------------------------------------------- bucle
export function update(g: Game, dt: number) {
  if (g.incident) return;
  g.t += dt;
  tickObras(g);
  tickOffers(g);
  fillQueue(g);
  const h = g.queue[0];
  if (g.t >= h.at) {
    const freeGates = activeGates(g).filter(x => g.gateOcc[x.id] == null).length;
    const noGate = g.acs.filter(a => isArrival(a) && !a.gate).length;
    const outbound = g.acs.filter(a => ['READY_TAXI', 'TAXI_OUT', 'HOLD_SHORT', 'LINEUP', 'LINED'].includes(a.st)).length;
    const r = pickArrRunway(g);
    const reason = freeGates <= noGate ? 'Sin puertas libres' : outbound >= 5 * depRunways(g).length ? 'Demasiadas salidas en cola' : !r ? 'Separación' : '';
    if (!reason && r) { g.queue.shift(); spawnArrival(g, h, r); }
    else {
      h.at = g.t + 2; h.reason = reason;
      if (MGMT_REASONS.includes(reason) && !h.alerted) { h.alerted = true; msg(g, `${h.f.cs} retenido en espera: ${reason.toLowerCase()}`, 'bad'); }
      for (let i = 1; i < g.queue.length; i++) {
        const q = g.queue[i], p = g.queue[i - 1];
        if (q.at < p.at + 18) { q.at = p.at + 18; if (MGMT_REASONS.includes(p.reason)) q.reason = 'Retraso en cadena'; }
      }
    }
  }
  for (const a of g.acs) a.conflict = Math.max(0, a.conflict - dt);
  computeBlocking(g);
  for (const a of g.acs) if (!a.gone) stepAc(g, a, dt);
  checkConflicts(g);
  g.acs = g.acs.filter(a => !a.gone);
  g.pops = g.pops.filter(p => g.t - p.t < 2.2);
}

// ---------------------------------------------------------------- órdenes del controlador
export type Cmd = 'LAND' | 'GATE' | 'PUSH' | 'TAXI' | 'LINEUP' | 'TKOF' | 'HOLD' | 'GA';

export function available(g: Game, a: Ac | null): Record<Cmd, boolean> {
  const r = { LAND: false, GATE: false, PUSH: false, TAXI: false, LINEUP: false, TKOF: false, HOLD: false, GA: false };
  if (!a || g.incident) return r;
  r.LAND = a.st === 'APP' && !a.cleared;
  r.GA = a.st === 'APP';
  r.GATE = a.st === 'EXIT_HOLD';
  r.PUSH = a.st === 'READY_PUSH';
  r.TAXI = a.st === 'READY_TAXI';
  r.LINEUP = a.st === 'HOLD_SHORT';
  r.TKOF = (a.st === 'HOLD_SHORT' || a.st === 'LINED') && !a.goAfter;
  r.HOLD = TAXIING.includes(a.st);
  return r;
}

export function suggested(a: Ac | null): Cmd | null {
  if (!a) return null;
  return ({ APP: a.cleared ? null : 'LAND', EXIT_HOLD: 'GATE', READY_PUSH: 'PUSH', READY_TAXI: 'TAXI', HOLD_SHORT: 'LINEUP', LINED: 'TKOF' } as any)[a.st] ?? null;
}

export function gateOptions(g: Game, a: Ac) {
  const c = CAT_N[TYPES[a.type].cat];
  const list = activeGates(g).map(gt => {
    const occ = g.gateOcc[gt.id];
    const fits = CAT_N[gt.cat] >= c;
    return { gate: gt, occ: occ != null ? g.acs.find(x => x.id === occ) ?? null : null, fits, free: occ == null };
  });
  const best = list.filter(o => o.fits && o.free).sort((p, q) => (CAT_N[p.gate.cat] - CAT_N[q.gate.cat]) || (+!!p.gate.remote - +!!q.gate.remote))[0];
  return { list, best: best?.gate.id ?? null };
}

function pickDepRunway(g: Game, lane: string) {
  let best: { r: Runway; path: string[] } | null = null, bestScore = Infinity;
  for (const r of depRunways(g)) {
    const rt = route(g, lane, r.hp);
    const queue = g.acs.filter(a => a.rwy === r.id && ['TAXI_OUT', 'HOLD_SHORT', 'LINEUP', 'LINED'].includes(a.st)).length;
    const score = rt.len + queue * 140;
    if (score < bestScore) { bestScore = score; best = { r, path: rt.ids }; }
  }
  return best;
}

export function command(g: Game, a: Ac, c: Cmd, arg?: string): string | null {
  if (!available(g, a)[c]) return 'Orden no disponible';
  const r = rwOf(a);
  switch (c) {
    case 'LAND':
      a.cleared = true; msg(g, `Torre: ${a.cs}, autorizado a aterrizar ${r.name}`, 'info'); break;
    case 'GA':
      goAround(g, a, 'orden de torre', 10, false); break;
    case 'GATE': {
      const gt: Gate | undefined = activeGates(g).find(x => x.id === arg);
      if (!gt) return 'Elige una puerta';
      const o = gateOptions(g, a).list.find(x => x.gate.id === gt.id)!;
      if (!o.fits) return `${a.type} no cabe en ${gt.id}`;
      if (!o.free) return `${gt.id} está ocupada`;
      g.gateOcc[gt.id] = a.id; a.gate = gt.id;
      a.path = [...pts(route(g, a.exitNode!, gt.lane).ids).slice(1), { x: gt.x, y: GATE_Y }]; a.pi = 0;
      a.st = 'TAXI_IN';
      msg(g, `Rodadura: ${a.cs}, ruede a puerta ${gt.id}`, 'info'); break;
    }
    case 'PUSH': {
      const gt = gateById(a.gate!);
      a.path = [{ ...NODES[gt.lane] }]; a.pi = 0; a.reverse = true; a.finalHdg = 0;
      a.offBlock = clock(g); a.depLate = Math.max(0, Math.round(a.offBlock - a.std));
      a.st = 'PUSH';
      msg(g, `Autorizaciones: ${a.cs}, pushback aprobado`, 'info'); break;
    }
    case 'TAXI': {
      const gt = gateById(a.gate!);
      const best = pickDepRunway(g, gt.lane);
      if (!best) return 'No hay pista para salidas';
      a.rwy = best.r.id;
      a.path = pts(best.path).slice(1); a.pi = 0; a.st = 'TAXI_OUT'; a.gate = null;
      msg(g, `Rodadura: ${a.cs}, ruede a punto de espera ${best.r.name}`, 'info'); break;
    }
    case 'LINEUP':
      a.path = [{ ...r.hpEntry }, { ...r.lineup }]; a.pi = 0; a.st = 'LINEUP';
      msg(g, `Torre: ${a.cs}, entre y mantenga ${r.name}`, 'info'); break;
    case 'TKOF':
      if (a.st === 'HOLD_SHORT') { a.path = [{ ...r.hpEntry }, { ...r.lineup }]; a.pi = 0; a.st = 'LINEUP'; }
      a.goAfter = true;
      msg(g, `Torre: ${a.cs}, autorizado a despegar ${r.name}`, 'info'); break;
    case 'HOLD':
      a.held = !a.held;
      msg(g, a.held ? `${a.cs}, mantenga posición` : `${a.cs}, continúe`, 'info'); break;
  }
  return null;
}

// ---------------------------------------------------------------- contratos de aerolíneas
const OFFER_LIFE = 600;   // s de juego que dura una oferta
function tickOffers(g: Game) {
  const before = g.offers.length;
  g.offers = g.offers.filter(o => o.expires > g.t);
  if (g.offers.length < before) msg(g, 'Una oferta de aerolínea ha caducado', 'info');
  if (g.t < g.nextOffer) return;
  g.nextOffer = g.t + rnd(150, 260);
  if (g.offers.length >= 3) return;
  const cands = Object.keys(CONTRACT_REQ).filter(k => !airlineActive(g, k) && !g.offers.some(o => o.icao === k));
  if (!cands.length) return;
  // prioriza las que ya podrías aceptar (o casi)
  const near = cands.filter(k => CONTRACT_REQ[k].level <= g.level + 1);
  const icao = pick(near.length ? near : cands), r = CONTRACT_REQ[icao];
  const bonus = Math.round(rnd(r.bonus[0], r.bonus[1]) * 100) / 100;
  g.offers.push({ id: ++g.offerSeq, icao, bonus, expires: g.t + OFFER_LIFE });
  msg(g, `Nueva oferta: ${AIRLINE_BY[icao].name} quiere operar en Barajas`, 'good');
}

export function offerBlock(g: Game, icao: string): string | null {
  const r = CONTRACT_REQ[icao];
  if (g.level < r.level) return `Nivel ${r.level}`;
  if (g.rep < r.rep) return `Reputación ${r.rep}`;
  return null;
}

export function acceptOffer(g: Game, id: number): string | null {
  const o = g.offers.find(x => x.id === id); if (!o) return 'La oferta ya no existe';
  const why = offerBlock(g, o.icao); if (why) return `Requiere ${why}`;
  g.offers = g.offers.filter(x => x !== o);
  g.contracts.push({ icao: o.icao, bonus: o.bonus, hist: [], warned: false, since: g.t, flights: 0 });
  msg(g, `Contrato firmado con ${AIRLINE_BY[o.icao].name} (+${Math.round(o.bonus * 100)} % por vuelo)`, 'good');
  return null;
}

export function rejectOffer(g: Game, id: number) { g.offers = g.offers.filter(x => x.id !== id); }

export function cancelContract(g: Game, icao: string) {
  if (!contractOf(g, icao)) return;
  g.contracts = g.contracts.filter(c => c.icao !== icao); repAdd(g, -2);
  msg(g, `Contrato cancelado con ${AIRLINE_BY[icao].name}`, 'warn');
}

export const contractPunct = (c: Contract) => c.hist.length ? c.hist.filter(Boolean).length / c.hist.length : 1;

function contractResult(g: Game, a: Ac, ok: boolean) {
  const c = contractOf(g, a.al); if (!c) return;
  c.flights++; c.hist.push(ok); if (c.hist.length > 10) c.hist.shift();
  if (c.hist.length < 6) return;
  const p = contractPunct(c), name = AIRLINE_BY[c.icao].name;
  if (p < 0.7) {
    g.contracts = g.contracts.filter(x => x !== c); repAdd(g, -5);
    msg(g, `${name} rompe el contrato: puntualidad del ${Math.round(p * 100)} %`, 'bad');
  } else if (p < 0.8 && !c.warned) {
    c.warned = true; msg(g, `${name} se queja de los retrasos (${Math.round(p * 100)} % puntual)`, 'warn');
  } else if (p >= 0.9) c.warned = false;
}

// ---------------------------------------------------------------- objetivos
const GOAL_KINDS: GoalKind[] = ['ops', 'arrStreak', 'depOnTime', 'noGA', 'wide', 'airline', 'fees'];
function newGoal(g: Game): Goal {
  const used = new Set(g.goals.map(x => x.kind));
  const kind = pick(GOAL_KINDS.filter(k => !used.has(k)));
  const L = g.level, k = 1 + L * 0.15;
  const goal: Goal = { id: ++g.goalSeq, kind, target: 0, prog: 0, reward: 0, text: '' };
  switch (kind) {
    case 'ops': goal.target = 25 + L * 3; goal.reward = 500; goal.text = `Completa ${goal.target} operaciones`; break;
    case 'arrStreak': goal.target = 8 + Math.floor(L / 2); goal.reward = 650; goal.text = `${goal.target} llegadas seguidas en hora`; break;
    case 'depOnTime': goal.target = 12 + L; goal.reward = 550; goal.text = `${goal.target} salidas en hora`; break;
    case 'noGA': goal.target = 20 + L * 2; goal.reward = 700; goal.text = `${goal.target} operaciones seguidas sin motor y al aire`; break;
    case 'wide': goal.target = 5 + Math.floor(L / 3); goal.reward = 600; goal.text = `Atiende ${goal.target} aviones de fuselaje ancho`; break;
    case 'airline': {
      const act = AIRLINES.filter(x => airlineActive(g, x.icao));
      goal.airline = pick(act).icao; goal.target = 6 + Math.floor(L / 3); goal.reward = 450;
      goal.text = `${goal.target} vuelos de ${AIRLINE_BY[goal.airline].name}`; break;
    }
    case 'fees': goal.target = 3000 + L * 400; goal.reward = 400; goal.text = `Cobra ${goal.target.toLocaleString('es-ES')} monedas en tasas`; break;
  }
  goal.reward = Math.round(goal.reward * k / 10) * 10;
  return goal;
}
function fillGoals(g: Game) { while (g.goals.length < 3) g.goals.push(newGoal(g)); }

function goalEvent(g: Game, ev: 'arr' | 'dep' | 'ga', a: Ac, ok: boolean, fee: number) {
  for (const q of g.goals) {
    switch (q.kind) {
      case 'ops': if (ev !== 'ga') q.prog++; break;
      case 'arrStreak': if (ev === 'arr') q.prog = ok ? q.prog + 1 : 0; break;
      case 'depOnTime': if (ev === 'dep' && ok) q.prog++; break;
      case 'noGA': q.prog = ev === 'ga' ? 0 : q.prog + 1; break;
      case 'wide': if (ev === 'arr' && TYPES[a.type].cat !== 'C') q.prog++; break;
      case 'airline': if (ev !== 'ga' && a.al === q.airline) q.prog++; break;
      case 'fees': q.prog += fee; break;
    }
  }
  const done = g.goals.filter(q => q.prog >= q.target);
  if (!done.length) return;
  for (const q of done) {
    g.coins += q.reward; repAdd(g, 1); g.goalsDone++;
    msg(g, `Objetivo cumplido: ${q.text} (+${q.reward.toLocaleString('es-ES')})`, 'good');
  }
  g.goals = g.goals.filter(q => q.prog < q.target);
  fillGoals(g);
}

// ---------------------------------------------------------------- guardado
export function serialize(g: Game) { return JSON.stringify(g); }
export function restore(s: string): Game | null {
  try {
    const g = JSON.parse(s);
    if (!g || !Array.isArray(g.acs) || (g.v !== 1 && g.v !== 2)) return null;
    if (g.v === 1) {
      // partida de la fase 1: se convierte en carrera
      g.v = 2; g.rep = 50; g.passes = 1; g.built = {}; g.obras = []; g.rwyMode = { R1: 'MIX', R2: 'MIX' };
      g.incidents = 0; g.incident = null; g.lastArrR = {}; g.lastDep = {};
      g.queue ||= []; g.spawned ??= g.arrivals || 1;
      for (const a of g.acs) a.rwy = 'R1';
      // la curva de niveles cambia: se conserva el nivel alcanzado
      g.xp = 0;
      delete g.over; delete g.overReason; delete g.nextArr;
    }
    // campos añadidos con contratos y objetivos
    g.contracts ||= []; g.offers ||= []; g.nextOffer ??= g.t + 60; g.offerSeq ??= 0; g.seenOffer ??= 0;
    g.goals ||= []; g.goalSeq ??= 0; g.goalsDone ??= 0;
    fillGoals(g);
    return g;
  } catch { return null; }
}
