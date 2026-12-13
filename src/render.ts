// Dibujo del mapa del aeropuerto y de los aviones en canvas 2D
import {
  RUNWAYS, NODES, EDGES, GATES, GATE_Y, LANE_Y, APRONS, PIERS, TERMINAL, TOWER, TYPES, AIRLINE_BY, CAT_N, UPGRADES, has,
  type Runway, type P,
} from './data';
import { type Game, type Ac, runwayBusy, needsAction, onGround, rwOf, modeOf } from './sim';

export interface View { cx: number; cy: number; s: number; w: number; h: number; fit: number }
export interface World { x0: number; x1: number; y0: number; y1: number }

export function worldOf(g: Game | null): World {
  const b = g?.built || {};
  const east = b.gate_k58 || g?.obras.some(o => o.id === 'gate_k58') ? 1125 : 975;
  const south = b.rwy2 || g?.obras.some(o => o.id === 'rwy2') ? 800 : 545;
  return { x0: -150, x1: east, y0: 68, y1: south };
}
export function fitView(v: View, g: Game | null) {
  const W = worldOf(g);
  const s = Math.min(v.w / (W.x1 - W.x0), v.h / (W.y1 - W.y0));
  v.fit = s; v.s = s; v.cx = (W.x0 + W.x1) / 2; v.cy = (W.y0 + W.y1) / 2;
}
export const toScreen = (v: View, x: number, y: number) => ({ x: (x - v.cx) * v.s + v.w / 2, y: (y - v.cy) * v.s + v.h / 2 });
export const toWorld = (v: View, x: number, y: number) => ({ x: (x - v.w / 2) / v.s + v.cx, y: (y - v.h / 2) / v.s + v.cy });

const C = {
  grass: '#1d2b24', grass2: '#22332a', asphalt: '#30353b', asphaltEdge: '#454c54', apron: '#3d434a',
  line: '#e9edf1', yellow: '#f2c230', hold: '#f2c230', term: '#cfd5dc', roof: '#a9b3bd', roofWave: '#e0b25c',
  label: 'rgba(233,237,241,.55)', cyan: '#4fd1ff', amber: '#ffb020', red: '#ff4d4d', green: '#55e08a',
};
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

export interface RenderOpts { selected: number | null; pickGate: { fits: Set<string>; best: string | null } | null; now: number }

export function render(ctx: CanvasRenderingContext2D, v: View, g: Game, o: RenderOpts) {
  const { w, h } = v;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(devicePixelRatio, devicePixelRatio);
  ctx.fillStyle = C.grass; ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2); ctx.scale(v.s, v.s); ctx.translate(-v.cx, -v.cy);
  drawGround(ctx, v, g);
  drawAirport(ctx, v, g, o);
  drawObras(ctx, v, g, o);
  const sel = g.acs.find(a => a.id === o.selected);
  if (sel && sel.pi < sel.path.length) {
    ctx.strokeStyle = C.cyan; ctx.lineWidth = 2.2 / v.s; ctx.setLineDash([6 / v.s, 5 / v.s]);
    ctx.beginPath(); ctx.moveTo(sel.x, sel.y);
    for (let i = sel.pi; i < sel.path.length; i++) ctx.lineTo(sel.path[i].x, sel.path[i].y);
    ctx.stroke(); ctx.setLineDash([]);
  }
  const vis = g.acs.filter(a => a.st !== 'CIRCLE').sort((a, b) => a.alt - b.alt);
  for (const a of vis) drawShadow(ctx, v, a);
  for (const a of vis) drawPlane(ctx, v, a);
  ctx.restore();

  const placed: number[][] = [];
  const prio = (a: Ac) => (a.id === o.selected ? 0 : a.conflict > 0 ? 1 : needsAction(a, g) ? 2 : 3);
  for (const a of [...vis].sort((p, q) => prio(p) - prio(q))) drawLabel(ctx, v, g, a, o, placed, prio(a) < 3);
  ctx.textAlign = 'center';
  for (const p of g.pops) {
    const k = (g.t - p.t) / 2.2; const s = toScreen(v, p.x, p.y);
    ctx.globalAlpha = 1 - k; ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = p.good ? C.green : C.red; ctx.fillText(p.text, s.x, s.y - 18 - k * 26);
  }
  ctx.globalAlpha = 1;
  if (g.crashAt) {
    const s = toScreen(v, g.crashAt.x, g.crashAt.y), r = 16 + 8 * Math.sin(o.now / 120);
    ctx.strokeStyle = C.red; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.stroke();
  }
  drawOffscreen(ctx, v, g, o);
}

function drawGround(ctx: CanvasRenderingContext2D, v: View, g: Game) {
  ctx.fillStyle = C.grass2;
  for (let x = -1200; x < 2200; x += 160) ctx.fillRect(x, -400, 80, 1500);
  for (const r of RUNWAYS) {
    if (!has(g.built, r.req)) continue;
    ctx.strokeStyle = 'rgba(233,237,241,.28)'; ctx.lineWidth = 1.4 / v.s; ctx.setLineDash([10 / v.s, 10 / v.s]);
    ctx.beginPath(); ctx.moveTo(r.approachStart - 200, r.y); ctx.lineTo(r.x0 - 10, r.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,214,120,.8)';
    for (let x = r.x0 - 14; x > r.x0 - 120; x -= 12) {
      ctx.fillRect(x - 1, r.y - 1, 2, 2);
      if ((r.x0 - x) % 36 < 12) { ctx.fillRect(x - 1, r.y - 9, 2, 2); ctx.fillRect(x - 1, r.y + 7, 2, 2); }
    }
    ctx.fillStyle = 'rgba(255,176,32,.7)'; ctx.font = `600 ${11 / v.s}px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillRect(r.decision - 1, r.y - 14, 2, 28);
    ctx.fillText('DECISIÓN', r.decision, r.y - 18);
    for (let nm = 2; nm <= 8; nm += 2) {
      ctx.fillStyle = 'rgba(233,237,241,.35)'; ctx.fillText(`${nm} NM`, r.touchdown - nm * 95, r.y + 22);
    }
  }
}

function drawRunway(ctx: CanvasRenderingContext2D, v: View, g: Game, r: Runway) {
  const { x0, x1, y, w } = r;
  ctx.fillStyle = '#26292e'; ctx.fillRect(x0 - 4, y - w / 2 - 3, x1 - x0 + 8, w + 6);
  ctx.fillStyle = C.asphalt; ctx.fillRect(x0, y - w / 2, x1 - x0, w);
  if (runwayBusy(g, r.id)) { ctx.fillStyle = 'rgba(255,77,77,.13)'; ctx.fillRect(x0, y - w / 2, x1 - x0, w); }
  ctx.fillStyle = C.line;
  ctx.fillRect(x0, y - w / 2, x1 - x0, 0.8); ctx.fillRect(x0, y + w / 2 - 0.8, x1 - x0, 0.8);
  for (let x = x0 + 40; x < x1 - 40; x += 22) ctx.fillRect(x, y - 0.5, 11, 1);
  for (const [tx, dir] of [[x0, 1], [x1, -1]] as const) {
    for (let i = -3; i <= 3; i++) if (i) ctx.fillRect(dir > 0 ? tx + 2 : tx - 14, y + i * 2 - 0.6, 12, 1.2);
    ctx.fillRect(dir > 0 ? tx + 50 : tx - 62, y - 5, 12, 2.4); ctx.fillRect(dir > 0 ? tx + 50 : tx - 62, y + 2.6, 12, 2.4);
  }
  ctx.save(); ctx.font = `700 9px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.translate(x0 + 24, y); ctx.rotate(Math.PI / 2); ctx.fillText(r.name, 0, 0); ctx.restore();
  ctx.save(); ctx.font = `700 9px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.translate(x1 - 24, y); ctx.rotate(-Math.PI / 2); ctx.fillText(r.other, 0, 0); ctx.restore();
  // uso de la pista cuando hay más de una
  if (RUNWAYS.filter(q => has(g.built, q.req)).length > 1) {
    const m = modeOf(g, r), t = m === 'ARR' ? 'LLEGADAS' : m === 'DEP' ? 'SALIDAS' : 'MIXTA';
    ctx.font = `800 ${Math.max(8, 11 / v.s)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(`${r.name} · ${t}`).width + 10 / v.s;
    ctx.fillStyle = m === 'ARR' ? 'rgba(79,209,255,.85)' : m === 'DEP' ? 'rgba(85,224,138,.85)' : 'rgba(255,176,32,.85)';
    ctx.fillRect(500 - tw / 2, y - w / 2 - 14 / v.s - 3, tw, 14 / v.s);
    ctx.fillStyle = '#0d1217'; ctx.fillText(`${r.name} · ${t}`, 500, y - w / 2 - 7 / v.s - 3);
  }
}

function drawAirport(ctx: CanvasRenderingContext2D, v: View, g: Game, o: RenderOpts) {
  const px = 1 / v.s, B = g.built;
  ctx.fillStyle = C.apron;
  for (const a of APRONS) if (has(B, a.req)) { roundRect(ctx, a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0, 8); ctx.fill(); }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const seg = (a: P, b: P) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
  const runways = RUNWAYS.filter(r => has(B, r.req));
  const edges = EDGES.filter(e => has(B, e[2]));
  const exitSegs: [P, P, string][] = [];
  for (const r of runways) {
    for (const e of r.exits) if (has(B, e.req)) exitSegs.push([{ x: e.rx, y: r.y }, NODES[e.node], e.node]);
    exitSegs.push([{ ...r.hpEntry }, NODES[r.hp], r.hp]);
  }
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? C.asphalt : C.asphaltEdge; ctx.lineWidth = pass ? 11 : 13;
    for (const [a, b] of edges) seg(NODES[a], NODES[b]);
    for (const [a, b] of exitSegs) seg(a, b);
  }
  for (const r of runways) drawRunway(ctx, v, g, r);
  ctx.strokeStyle = C.yellow; ctx.lineWidth = Math.max(0.8, 1.2 * px);
  for (const [a, b] of edges) seg(NODES[a], NODES[b]);
  for (const [a, b] of exitSegs) seg(a, b);
  ctx.fillStyle = 'rgba(242,194,48,.55)';
  for (const [a, b] of edges) {
    const p = NODES[a], q = NODES[b], L = Math.hypot(q.x - p.x, q.y - p.y);
    if (L < 40) continue;
    const ang = Math.atan2(q.y - p.y, q.x - p.x);
    ctx.save(); ctx.translate((p.x + q.x) / 2, (p.y + q.y) / 2); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(3.5, 0); ctx.lineTo(-2.5, -3); ctx.lineTo(-2.5, 3); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // barras de punto de espera
  for (const [from, p] of exitSegs) {
    const ang = Math.atan2(p.y - from.y, p.x - from.x);
    const hx = from.x + Math.cos(ang) * 16, hy = from.y + Math.sin(ang) * 16;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
    ctx.fillStyle = C.hold; ctx.fillRect(-0.6, -7, 1.2, 14); ctx.fillRect(1.8, -7, 1.2, 14);
    ctx.fillStyle = '#e0262f'; ctx.fillRect(4.5, -6.5, 1.6, 13);
    ctx.restore();
  }
  ctx.font = `700 ${Math.max(8, 11 * px)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tag = (t: string, x: number, yy: number) => {
    const s = Math.max(7, 10 * px);
    ctx.fillStyle = '#111'; ctx.fillRect(x - s * .7, yy - s * .7, s * 1.4, s * 1.4);
    ctx.fillStyle = C.yellow; ctx.fillText(t, x, yy + 0.5);
  };
  tag('A', 170, NODES.A1.y + 14); tag('A', 700, NODES.A1.y + 14); tag('B', 272, LANE_Y + 14);
  if (B.twy_z) tag('Z', 352, 243);
  if (B.rwy2) { tag('C', 330, NODES.C1.y - 14); tag('C', 780, NODES.C1.y - 14); }

  for (const gt of GATES) {
    if (!has(B, gt.req)) continue;
    const occ = g.gateOcc[gt.id];
    const ac = occ != null ? g.acs.find(a => a.id === occ) : null;
    const parked = ac && ['GATE', 'READY_PUSH', 'PUSH'].includes(ac.st);
    ctx.strokeStyle = C.yellow; ctx.lineWidth = Math.max(0.7, 1 * px);
    seg({ x: gt.x, y: LANE_Y }, { x: gt.x, y: GATE_Y + 6 });
    const half = gt.cat === 'C' ? 12 : gt.cat === 'E' ? 16 : 18;
    ctx.strokeStyle = 'rgba(233,237,241,.35)'; ctx.lineWidth = Math.max(0.6, 0.8 * px);
    ctx.strokeRect(gt.x - half, GATE_Y - 16, half * 2, 30);
    let col = 'rgba(233,237,241,.6)';
    if (ac) col = parked ? C.cyan : C.amber;
    if (o.pickGate) {
      if (o.pickGate.fits.has(gt.id)) {
        col = C.green;
        ctx.fillStyle = gt.id === o.pickGate.best ? 'rgba(85,224,138,.32)' : 'rgba(85,224,138,.14)';
        ctx.fillRect(gt.x - half, GATE_Y - 16, half * 2, 30);
      } else col = 'rgba(233,237,241,.25)';
    }
    ctx.fillStyle = col; ctx.font = `700 ${Math.max(8, 10.5 * px)}px ${FONT}`;
    ctx.fillText(gt.id, gt.x, gt.remote ? GATE_Y + 22 : TERMINAL.y0 - 5);
  }
  const T = TERMINAL;
  const roof = (r: { x0: number; y0: number; x1: number; y1: number }) => {
    ctx.fillStyle = C.term; roundRect(ctx, r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, 5); ctx.fill();
    ctx.save(); roundRect(ctx, r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, 5); ctx.clip();
    ctx.strokeStyle = C.roofWave; ctx.lineWidth = 2.2;
    for (let yy = r.y0 + 8; yy < r.y1; yy += 9) {
      ctx.beginPath(); for (let x = r.x0; x <= r.x1; x += 6) ctx.lineTo(x, yy + Math.sin(x / 26) * 2.2); ctx.stroke();
    }
    ctx.restore();
  };
  roof(T);
  for (const p of PIERS) if (has(B, p.req)) roof(p);
  ctx.fillStyle = '#8e98a3';
  for (const gt of GATES) if (!gt.remote && has(B, gt.req)) ctx.fillRect(gt.x + 3, GATE_Y + 4, 3, (gt.x > T.x1 ? 466 : T.y0) - GATE_Y - 4);
  ctx.fillStyle = '#1b2026'; ctx.font = `800 ${14}px ${FONT}`;
  ctx.fillText('T4 · MADRID-BARAJAS', (T.x0 + T.x1) / 2, (T.y0 + T.y1) / 2 + 1);
  ctx.fillStyle = C.label; ctx.font = `700 ${Math.max(8, 10 * px)}px ${FONT}`; ctx.fillText('REMOTOS', 881, GATE_Y + 40);
  ctx.fillStyle = '#9aa6b2'; ctx.beginPath(); ctx.arc(TOWER.x, TOWER.y, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#5fd0ff'; ctx.beginPath(); ctx.arc(TOWER.x, TOWER.y, 5.5, 0, 7); ctx.fill();
  ctx.fillStyle = C.label; ctx.fillText('TWR', TOWER.x, TOWER.y + 18);
  ctx.fillStyle = 'rgba(233,237,241,.32)'; ctx.font = `800 ${18}px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('LEMD', 40, 430); ctx.font = `600 ${10}px ${FONT}`; ctx.fillText('ELEV 2000 FT', 40, 446);
  ctx.textAlign = 'center';
}

function drawObras(ctx: CanvasRenderingContext2D, v: View, g: Game, o: RenderOpts) {
  const now = Date.now();
  for (const ob of g.obras) {
    const u = UPGRADES.find(x => x.id === ob.id); if (!u?.area) continue;
    const a = u.area, w = a.x1 - a.x0, h = a.y1 - a.y0;
    ctx.save();
    ctx.beginPath(); ctx.rect(a.x0, a.y0, w, h); ctx.clip();
    ctx.fillStyle = 'rgba(255,176,32,.10)'; ctx.fillRect(a.x0, a.y0, w, h);
    ctx.strokeStyle = 'rgba(255,176,32,.35)'; ctx.lineWidth = 5;
    for (let d = -h; d < w; d += 16) { ctx.beginPath(); ctx.moveTo(a.x0 + d, a.y1); ctx.lineTo(a.x0 + d + h, a.y0); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = C.amber; ctx.lineWidth = 1.5 / v.s; ctx.setLineDash([8 / v.s, 5 / v.s]);
    ctx.strokeRect(a.x0, a.y0, w, h); ctx.setLineDash([]);
    const left = Math.max(0, Math.ceil((ob.endAt - now) / 1000));
    const t = `OBRAS · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    ctx.font = `800 ${13 / v.s}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(t).width + 12 / v.s;
    const cx = (a.x0 + a.x1) / 2, cy = (a.y0 + a.y1) / 2;
    ctx.fillStyle = 'rgba(13,18,23,.9)'; ctx.fillRect(cx - tw / 2, cy - 10 / v.s, tw, 20 / v.s);
    ctx.fillStyle = C.amber; ctx.fillText(t, cx, cy + 0.5 / v.s);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function sizeK(v: View, a: Ac) {
  const t = TYPES[a.type];
  return Math.max(1, 15 / (t.len * v.s)) * (1 + a.alt * 0.55);
}

function drawShadow(ctx: CanvasRenderingContext2D, v: View, a: Ac) {
  const t = TYPES[a.type], k = sizeK(v, a), off = a.alt * 22 / v.s;
  ctx.save(); ctx.translate(a.x + off, a.y + off); ctx.rotate(a.hdg); ctx.scale(k * (1 - a.alt * .3), k * (1 - a.alt * .3));
  ctx.fillStyle = `rgba(0,0,0,${0.32 - a.alt * 0.15})`;
  planePath(ctx, t.len, t.span); ctx.fill();
  ctx.restore();
}

function planePath(ctx: CanvasRenderingContext2D, L: number, S: number) {
  const fw = L * 0.065;
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.quadraticCurveTo(L * 0.47, -fw, L * 0.38, -fw);
  ctx.lineTo(L * 0.1, -fw); ctx.lineTo(-L * 0.12, -S / 2); ctx.lineTo(-L * 0.2, -S / 2); ctx.lineTo(-L * 0.04, -fw);
  ctx.lineTo(-L * 0.36, -fw * 0.8); ctx.lineTo(-L * 0.47, -S * 0.19); ctx.lineTo(-L * 0.52, -S * 0.19); ctx.lineTo(-L * 0.47, 0);
  ctx.lineTo(-L * 0.52, S * 0.19); ctx.lineTo(-L * 0.47, S * 0.19); ctx.lineTo(-L * 0.36, fw * 0.8);
  ctx.lineTo(-L * 0.04, fw); ctx.lineTo(-L * 0.2, S / 2); ctx.lineTo(-L * 0.12, S / 2); ctx.lineTo(L * 0.1, fw);
  ctx.lineTo(L * 0.38, fw); ctx.quadraticCurveTo(L * 0.47, fw, L * 0.5, 0);
  ctx.closePath();
}

function drawPlane(ctx: CanvasRenderingContext2D, v: View, a: Ac) {
  const t = TYPES[a.type], al = AIRLINE_BY[a.al], k = sizeK(v, a);
  const L = t.len, S = t.span;
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.hdg); ctx.scale(k, k);
  // alas
  ctx.fillStyle = '#c9d0d8'; planePath(ctx, L, S); ctx.fill();
  ctx.strokeStyle = 'rgba(10,14,18,.55)'; ctx.lineWidth = 0.35; ctx.stroke();
  // motores
  ctx.fillStyle = al.c1;
  const eng = t.code === 'A388' ? [0.2, 0.36] : [0.22];
  for (const f of eng) for (const sgn of [-1, 1]) {
    const ex = L * (0.04 - f * 0.25), ey = sgn * S / 2 * f;
    ctx.fillRect(ex - L * 0.03, ey - L * 0.018, L * 0.09, L * 0.036);
  }
  // fuselaje
  const fw = L * 0.065;
  ctx.fillStyle = '#f4f6f8';
  ctx.beginPath(); ctx.ellipse(0, 0, L * 0.5, fw, 0, 0, 7); ctx.fill();
  // deriva con color de la aerolínea
  ctx.fillStyle = al.c1; ctx.beginPath(); ctx.ellipse(-L * 0.42, 0, L * 0.09, fw * 0.55, 0, 0, 7); ctx.fill();
  ctx.fillStyle = al.c2; ctx.fillRect(-L * 0.46, -fw * 0.18, L * 0.06, fw * 0.36);
  // cabina
  ctx.fillStyle = '#26323f'; ctx.beginPath(); ctx.ellipse(L * 0.43, 0, L * 0.035, fw * 0.6, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function drawLabel(ctx: CanvasRenderingContext2D, v: View, g: Game, a: Ac, o: RenderOpts, placed: number[][], important: boolean) {
  const s = toScreen(v, a.x, a.y);
  if (s.x < -60 || s.y < -30 || s.x > v.w + 60 || s.y > v.h + 30) return;
  const need = needsAction(a, g), sel = a.id === o.selected;
  const k = sizeK(v, a) * TYPES[a.type].len * v.s;
  const pulse = 0.5 + 0.5 * Math.sin(o.now / 180);
  if (sel) { ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, k * 0.62 + 4, 0, 7); ctx.stroke(); }
  else if (need) { ctx.strokeStyle = `rgba(255,176,32,${0.45 + pulse * 0.5})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, k * 0.6 + 2 + pulse * 3, 0, 7); ctx.stroke(); }
  if (a.conflict > 0) { ctx.strokeStyle = C.red; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(s.x, s.y, k * 0.7 + 6, 0, 7); ctx.stroke(); }
  const txt = a.cs;
  ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(txt).width + (a.held || a.blocked ? 12 : 0);
  const off = k * 0.38 + 4;
  const cands = [[s.x + off, s.y - off - 8], [s.x + off, s.y + off + 8], [s.x - off - tw - 3, s.y - off - 8], [s.x - off - tw - 3, s.y + off + 8]];
  let lx = 0, ly = 0, ok = false;
  for (const [cx, cy] of cands) {
    const r = [cx - 3, cy - 8, cx + tw + 3, cy + 8];
    if (!placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) { lx = cx; ly = cy; ok = true; placed.push(r); break; }
  }
  if (!ok) { if (!important) return; lx = cands[0][0]; ly = cands[0][1]; }
  ctx.fillStyle = sel ? 'rgba(10,40,55,.9)' : 'rgba(12,16,20,.76)';
  ctx.fillRect(lx - 3, ly - 8, tw + 6, 16);
  ctx.fillStyle = a.conflict > 0 ? C.red : sel ? C.cyan : need ? C.amber : '#e9edf1';
  ctx.fillText(txt, lx, ly + 0.5);
  if (a.held || a.blocked) {
    ctx.fillStyle = a.held ? C.red : '#9aa6b2';
    ctx.beginPath(); ctx.arc(lx + tw - 5, ly, 3.5, 0, 7); ctx.fill();
  }
}

function drawOffscreen(ctx: CanvasRenderingContext2D, v: View, g: Game, o: RenderOpts) {
  for (const a of g.acs) {
    if (a.st === 'CIRCLE') continue;
    const s = toScreen(v, a.x, a.y);
    if (s.x >= 0 && s.y >= 0 && s.x <= v.w && s.y <= v.h) continue;
    const cx = Math.min(v.w - 16, Math.max(16, s.x)), cy = Math.min(v.h - 16, Math.max(16, s.y));
    const ang = Math.atan2(s.y - cy, s.x - cx);
    const need = needsAction(a, g), sel = a.id === o.selected;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    ctx.fillStyle = sel ? C.cyan : need ? C.amber : '#e9edf1';
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
    let txt = a.cs;
    if (a.st === 'APP') txt += ` · ${rwOf(a).name} · ${Math.max(0, (rwOf(a).touchdown - a.x) / 95).toFixed(1)} NM`;
    ctx.font = `700 12px ${FONT}`; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(txt).width;
    const lx = cx < v.w / 2 ? cx + 14 : cx - 14 - tw;
    ctx.fillStyle = 'rgba(12,16,20,.8)'; ctx.fillRect(lx - 3, cy - 8, tw + 6, 16);
    ctx.fillStyle = sel ? C.cyan : need ? C.amber : '#e9edf1'; ctx.textAlign = 'left'; ctx.fillText(txt, lx, cy + 0.5);
  }
}

/** avión más cercano a un punto de pantalla (incluye indicadores fuera de pantalla) */
export function hitTest(v: View, g: Game, sx: number, sy: number): Ac | null {
  let best: Ac | null = null, bd = 34;
  for (const a of g.acs) {
    if (a.st === 'CIRCLE') continue;
    const s = toScreen(v, a.x, a.y);
    const cx = Math.min(v.w - 16, Math.max(16, s.x)), cy = Math.min(v.h - 16, Math.max(16, s.y));
    const d = Math.hypot(cx - sx, cy - sy);
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

export function gateHit(v: View, built: Record<string, boolean>, sx: number, sy: number): string | null {
  const w = toWorld(v, sx, sy);
  for (const gt of GATES) {
    if (!has(built, gt.req)) continue;
    const half = gt.cat === 'C' ? 14 : 19;
    if (Math.abs(w.x - gt.x) < half && w.y > GATE_Y - 30 && w.y < (gt.remote ? GATE_Y + 36 : TERMINAL.y0)) return gt.id;
  }
  return null;
}
export { CAT_N, onGround };
