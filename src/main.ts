// Interfaz táctil: HUD, mapa, fichas de vuelo, barra de órdenes y pantallas
import { AIRLINE_BY, AIRLINES, TYPES, GATE_Y, UPGRADES, RUNWAYS, BASE_AIRLINES, CONTRACT_REQ } from './data';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  type Game, type Ac, type Cmd, newGame, update, command, available, suggested, gateOptions, needsAction, freq,
  lateness, clock, fmtClock, xpNeed, wakeWait, serialize, restore, MAX_STRIKES, schedLate, clockAt, APPROACH_T, MGMT_REASONS, runwayBusy,
  rwOf, buy, usePass, setMode, upgradeState, activeRunways, modeOf, tickObras, type Mode,
  acceptOffer, rejectOffer, cancelContract, contractPunct, offerBlock,
} from './sim';
import { type View, render, fitView, hitTest, gateHit, toWorld, worldOf } from './render';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const SAVE = 'lemd.game.v1';
const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* */ } },
};

// registro de errores (para diagnosticar cierres o fallos en el móvil)
const ERR = 'lemd.errors.v1';
function logError(text: string) {
  try {
    const list = JSON.parse(store.get(ERR) || '[]');
    list.push({ t: new Date().toLocaleString('es-ES'), text: String(text).slice(0, 300) });
    store.set(ERR, JSON.stringify(list.slice(-20)));
  } catch { /* */ }
}
window.addEventListener('error', e => logError(`${e.message} @ ${e.filename?.split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', e => logError(`Promesa: ${(e as PromiseRejectionEvent).reason}`));

let g: Game = newGame();
let running = false, paused = false, speed = 1;
let selected: number | null = null;
let picking: number | null = null;   // avión para el que se elige puerta
const canvas = $<HTMLCanvasElement>('#map');
const ctx = canvas.getContext('2d')!;
const view: View = { cx: 0, cy: 0, s: 1, w: 300, h: 200, fit: 1 };
let viewInit = false;

// ------------------------------------------------------------------ iconos
const ICON: Record<string, string> = {
  LAND: '<path d="M12 3v11"/><path d="M7 9.5l5 5 5-5"/><path d="M4 20h16"/>',
  GA: '<path d="M5 19c7 0 7-6 7-14"/><path d="M8 8.5l4-4 4 4"/><path d="M15 19h5"/>',
  GATE: '<path d="M6 21V4h12v17"/><path d="M3 21h18"/><path d="M14.5 12.5h.01"/>',
  PUSH: '<path d="M20 12H7"/><path d="M11 7.5L6.5 12l4.5 4.5"/><path d="M4 5v14"/>',
  TAXI: '<path d="M4 19c4 0 3-13 8-13s4 13 8 13"/>',
  LINEUP: '<path d="M3 12h18"/><path d="M15 8l4 4-4 4"/><path d="M3 6h3M9 6h3M15 6h3M3 18h3M9 18h3M15 18h3"/>',
  TKOF: '<path d="M3 20h18"/><path d="M5 16L19 7"/><path d="M14 6.5h5.5V12"/>',
  HOLD: '<rect x="6.5" y="5" width="3.5" height="14" rx="1"/><rect x="14" y="5" width="3.5" height="14" rx="1"/>',
  PLAY: '<path d="M8 5l11 7-11 7z"/>',
  COIN: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10h4a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3h4"/>',
  PLANE: '<path d="M21 15.5v-2l-8-4.5V4a1.5 1.5 0 00-3 0v5L2 13.5v2l8-2.5v5l-2.5 2V21l4-1 4 1v-1l-2.5-2v-5z"/>',
  STAR: '<path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  TOWER: '<path d="M8 21l1.5-11h5L16 21"/><path d="M6 10h12l-1.5-5h-9z"/><path d="M4 21h16"/>',
  PAUSE: '<rect x="6.5" y="5" width="3.5" height="14" rx="1"/><rect x="14" y="5" width="3.5" height="14" rx="1"/>',
};
const svg = (k: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

const CMDS: { c: Cmd; label: string }[] = [
  { c: 'LAND', label: 'Aterrizar' }, { c: 'GA', label: 'Al aire' }, { c: 'GATE', label: 'Puerta' },
  { c: 'PUSH', label: 'Pushback' }, { c: 'TAXI', label: 'Rodar' }, { c: 'LINEUP', label: 'Alinear' },
  { c: 'TKOF', label: 'Despegar' }, { c: 'HOLD', label: 'Esperar' },
];
$('#cmds').innerHTML = CMDS.map(x => `<button class="cmd" data-c="${x.c}" disabled>${svg(x.c)}<span>${x.label}</span></button>`).join('');
$('#bPause').innerHTML = svg('PAUSE');
$('#icoOps').innerHTML = svg('PLANE');
$('#icoCoin').innerHTML = svg('COIN');
$('#icoRep').innerHTML = svg('STAR');
$('#icoAp').innerHTML = svg('TOWER');

// ------------------------------------------------------------------ fichas
const FREQ = [
  { k: 'TWR', name: 'Torre', f: '118.15' }, { k: 'GND', name: 'Rodadura', f: '121.70' },
  { k: 'CLR', name: 'Autorizaciones', f: '121.85' }, { k: 'GTE', name: 'Puertas', f: '' },
] as const;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function status(a: Ac): string {
  const R = rwOf(a).name;
  switch (a.st) {
    case 'APP': return a.cleared ? (runwayBusy(g, a.rwy, a) ? `¡Pista ${R} ocupada!` : `Autorizado a aterrizar ${R}`) : `Final ${R} · pide aterrizaje`;
    case 'GA': return 'Motor y al aire';
    case 'CIRCLE': return `En circuito · vuelve en ${Math.ceil(a.circleT)} s`;
    case 'LAND': return `Aterrizando ${R}`;
    case 'EXIT_HOLD': return 'Libre de pista · pide puerta';
    case 'TAXI_IN': return `Rodando a puerta ${a.gate}`;
    case 'GATE': return `Embarque ${Math.round((1 - a.service / a.serviceTotal) * 100)} %`;
    case 'READY_PUSH': return 'Listo · pide pushback';
    case 'PUSH': return a.blocked && a.y >= GATE_Y - 1 ? 'Pushback · esperando tráfico' : `Pushback desde ${a.gate}`;
    case 'READY_TAXI': return 'Pide rodaje';
    case 'TAXI_OUT': return `Rodando a ${R}`;
    case 'HOLD_SHORT': return `Punto de espera ${R}`;
    case 'LINEUP': return a.goAfter ? 'Entrando para despegar' : 'Entrando en pista';
    case 'LINED': return a.goAfter ? (runwayBusy(g, a.rwy, a) ? 'Autorizado · espera pista libre' : `Autorizado · estela ${Math.ceil(wakeWait(g, a.rwy))} s`) : `Alineado ${R} · pide despegue`;
    case 'TKOF': return 'Despegando';
    default: return '';
  }
}

function stripHtml(a: Ac): string {
  const al = AIRLINE_BY[a.al], late = Math.round(lateness(a, g));
  const route = ['APP', 'GA', 'CIRCLE', 'LAND', 'EXIT_HOLD', 'TAXI_IN'].includes(a.st) ? `${a.from} › MAD` : `MAD › ${a.to}`;
  const chip = late <= 0 ? '<i class="ok">En hora</i>' : late <= 15 ? `<i class="lt">+${late}′</i>` : `<i class="bd">+${late}′</i>`;
  const flags = (a.st === 'APP' && a.cleared && runwayBusy(g, a.rwy, a) ? '<i class="bd">Pista ocupada</i>' : '') + (a.held ? '<i class="bd">Espera</i>' : '') + (a.blocked ? '<i class="mu">Cola</i>' : '') + (a.conflict > 0 ? '<i class="bd">Conflicto</i>' : '');
  const prog = a.st === 'GATE' ? `<b class="pg" style="width:${(1 - a.service / a.serviceTotal) * 100}%"></b>` : '';
  return `<span class="bdg" style="background:${al.c1};color:${al.c2}">${a.al}</span>
<span class="mid"><b>${esc(a.cs)}</b> <small>${a.type}${a.gate ? ' · ' + a.gate : ''}</small><span class="st">${esc(status(a))}</span></span>
<span class="rt"><small>${route}</small>${flags || chip}</span>${prog}`;
}

const SIZE = { C: 'Estrecho', E: 'Ancho', F: 'A380' } as const;
const nextBox = document.createElement('div'); nextBox.id = 'next';
function nextHtml(): string {
  const rows = g.queue.slice(0, 3).map(h => {
    const f = h.f, al = AIRLINE_BY[f.al], late = schedLate(h);
    const alert = late > 0 && MGMT_REASONS.includes(h.reason);
    const secs = Math.max(0, Math.ceil((h.at - g.t) / speed));
    const cd = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    const st = alert ? `Retenido · ${h.reason.toLowerCase()}` : `Final en ${cd}`;
    const chip = alert ? `<i class="bd">+${late}′</i>` : late > 0 ? `<i class="lt">+${late}′</i>` : '<i class="ok">En hora</i>';
    return `<div class="nr${alert ? ' al' : ''}"><span class="bdg" style="background:${al.c1};color:${al.c2}">${f.al}</span>
<span class="mid"><b>${esc(f.cs)}</b> <small>${f.type} · ${SIZE[TYPES[f.type].cat]} · ${f.from}</small><span class="st">${st}</span></span>
<span class="rt"><b class="eta">${fmtClock(clockAt(h.at + APPROACH_T))}</b>${chip}</span></div>`;
  }).join('');
  return `<div class="fh"><span>Próximas llegadas</span><small>ETA</small></div>${rows}`;
}

const stripEls = new Map<number, HTMLElement>();
const stripCache = new Map<number, string>();
const heads: Record<string, HTMLElement> = {};
const stripsBox = $('#strips');
for (const f of FREQ) {
  const h = document.createElement('div'); h.className = 'fh'; h.dataset.k = f.k;
  stripsBox.appendChild(h); heads[f.k] = h;
}

function updateStrips() {
  const groups: Record<string, Ac[]> = { TWR: [], GND: [], CLR: [], GTE: [] };
  for (const a of g.acs) groups[freq(a)].push(a);
  const nh = nextHtml(); if (nextBox.innerHTML !== nh) nextBox.innerHTML = nh;
  const order: Node[] = [nextBox];
  for (const f of FREQ) {
    const list = groups[f.k].sort((p, q) => (+needsAction(q, g) - +needsAction(p, g)) || p.reqSince - q.reqSince || p.id - q.id);
    const hh = `<span>${f.name}</span><small>${f.f}</small><em>${list.length}</em>`;
    if (heads[f.k].innerHTML !== hh) heads[f.k].innerHTML = hh;
    order.push(heads[f.k]);
    for (const a of list) {
      let el = stripEls.get(a.id);
      if (!el) { el = document.createElement('button'); el.className = 'strip'; el.dataset.id = String(a.id); stripEls.set(a.id, el); }
      const html = stripHtml(a);
      if (stripCache.get(a.id) !== html) { el.innerHTML = html; stripCache.set(a.id, html); }
      el.classList.toggle('need', needsAction(a, g));
      el.classList.toggle('sel', a.id === selected);
      el.classList.toggle('bad', a.conflict > 0 || (a.st === 'APP' && a.cleared && !!runwayBusy(g, a.rwy, a)));
      order.push(el);
    }
  }
  for (const [id, el] of stripEls) if (!g.acs.some(a => a.id === id)) { el.remove(); stripEls.delete(id); stripCache.delete(id); }
  // reordenar solo si cambia
  const cur = Array.from(stripsBox.children);
  if (cur.length !== order.length || cur.some((n, i) => n !== order[i])) order.forEach(n => stripsBox.appendChild(n));
}

stripsBox.addEventListener('click', e => {
  const el = (e.target as HTMLElement).closest('.strip') as HTMLElement | null;
  if (!el) return;
  select(Number(el.dataset.id));
  focusOn(g.acs.find(a => a.id === selected));
});

function focusOn(a?: Ac) {
  if (!a || ['APP', 'GA', 'CIRCLE', 'TKOF'].includes(a.st)) return;
  // desplaza lo justo para que el avión quede dentro de la vista
  const sx = (a.x - view.cx) * view.s + view.w / 2, sy = (a.y - view.cy) * view.s + view.h / 2;
  const cx = Math.max(60, Math.min(view.w - 60, sx)), cy = Math.max(40, Math.min(view.h - 40, sy));
  view.cx += (sx - cx) / view.s; view.cy += (sy - cy) / view.s; clampView();
}

// ------------------------------------------------------------------ órdenes
function select(id: number | null) {
  selected = id; closeSheet(); refreshCmds(); updateStrips();
}

function refreshCmds() {
  const a = g.acs.find(x => x.id === selected) ?? null;
  if (selected != null && !a) selected = null;
  const av = available(g, a), sug = suggested(a);
  document.querySelectorAll<HTMLButtonElement>('.cmd').forEach(b => {
    const c = b.dataset.c as Cmd;
    b.disabled = !av[c];
    b.classList.toggle('sug', c === sug && av[c]);
    if (c === 'HOLD') {
      const on = !!a?.held;
      b.classList.toggle('on', on);
      b.querySelector('span')!.textContent = on ? 'Continuar' : 'Esperar';
      b.querySelector('svg')!.innerHTML = ICON[on ? 'PLAY' : 'HOLD'];
    }
  });
  const sel = $('#selinfo');
  sel.textContent = a ? `${a.cs} · ${TYPES[a.type].name}` : '';
  sel.hidden = !a;
}

$('#cmds').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('.cmd') as HTMLButtonElement | null;
  if (!b || b.disabled) return;
  const a = g.acs.find(x => x.id === selected); if (!a) return;
  const c = b.dataset.c as Cmd;
  if (c === 'GATE') { openSheet(a); return; }
  const err = command(g, a, c);
  if (err) toast(err, 'bad');
  refreshCmds(); updateStrips();
});

// hoja de selección de puerta
function openSheet(a: Ac) {
  picking = a.id;
  const { list, best } = gateOptions(g, a);
  $('#sheetT').textContent = `Puerta para ${a.cs} · ${a.type}`;
  $('#gates').innerHTML = list.map(o => {
    const ok = o.fits && o.free;
    const sub = !o.fits ? 'No cabe' : o.occ ? esc(o.occ.cs) : o.gate.remote ? 'Remoto · bus' : 'Libre';
    return `<button class="gt${o.gate.id === best ? ' best' : ''}" data-g="${o.gate.id}" ${ok ? '' : 'disabled'}><b>${o.gate.id}<em>${o.gate.cat === 'C' ? 'Estrecho' : o.gate.cat === 'E' ? 'Ancho' : 'A380'}</em></b><small>${o.gate.id === best && ok ? 'Recomendada' : sub}</small></button>`;
  }).join('');
  $('#sheet').hidden = false;
}
function closeSheet() { picking = null; $('#sheet').hidden = true; }
$('#sheetX').addEventListener('click', closeSheet);
$('#gates').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('.gt') as HTMLButtonElement | null;
  if (b && !b.disabled) chooseGate(b.dataset.g!);
});
function chooseGate(id: string) {
  const a = g.acs.find(x => x.id === picking); if (!a) { closeSheet(); return; }
  const err = command(g, a, 'GATE', id);
  if (err) { toast(err, 'bad'); return; }
  closeSheet(); refreshCmds(); updateStrips();
}

// ------------------------------------------------------------------ mensajes
let toastT = 0;
function toast(t: string, kind = 'info') {
  const el = $('#radio'); el.textContent = t; el.className = 'show ' + kind; toastT = performance.now();
}
let lastMsg = 0;
function radioTick(now: number) {
  if (g.msgs.length && g.msgs[g.msgs.length - 1] !== (radioTick as any).last) {
    const m = g.msgs[g.msgs.length - 1]; (radioTick as any).last = m;
    toast(m.text, m.kind);
    if (m.kind === 'bad') try { navigator.vibrate?.(120); } catch { /* */ }
    lastMsg = now;
  }
  if (now - toastT > 4200) $('#radio').classList.remove('show');
}

// ------------------------------------------------------------------ HUD
let hudCache = '';
function updateHud() {
  const need = xpNeed(g.level);
  const ob = g.obras.length ? Math.max(0, Math.ceil((Math.min(...g.obras.map(o => o.endAt)) - Date.now()) / 1000)) : -1;
  const s = `${fmtClock(clock(g))}|${g.ops}|${g.coins}|${g.level}|${g.xp}|${g.strikes}|${speed}|${Math.round(g.rep)}|${ob}|${g.offerSeq - g.seenOffer}`;
  if (s === hudCache) return; hudCache = s;
  $('#clock').textContent = fmtClock(clock(g));
  $('#ops').textContent = String(g.ops);
  $('#coins').textContent = g.coins.toLocaleString('es-ES');
  $('#lvl').textContent = `Nv ${g.level}`;
  $<HTMLElement>('#xpb').style.width = `${Math.min(100, g.xp / need * 100)}%`;
  $('#strikes').innerHTML = Array.from({ length: MAX_STRIKES }, (_, i) => `<i class="${i < g.strikes ? 'on' : ''}"></i>`).join('');
  $('#bSpeed').textContent = `x${speed}`;
  $('#rep').textContent = String(Math.round(g.rep));
  $('#apDot').hidden = g.offerSeq <= g.seenOffer;
  $('#offDot').hidden = g.offerSeq <= g.seenOffer;
  const chip = $('#obraChip');
  chip.hidden = ob < 0; if (ob >= 0) chip.textContent = `${Math.floor(ob / 60)}:${String(ob % 60).padStart(2, '0')}`;
}
$('#bSpeed').addEventListener('click', () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; updateHud(); });
$('#bPause').addEventListener('click', () => setPaused(true));
$('#resume').addEventListener('click', () => setPaused(false));
$('#toMenu').addEventListener('click', () => { save(); setPaused(false); running = false; showStart(); });

function setPaused(p: boolean) {
  paused = p; $('#pause').hidden = !p;
  if (p) { save(); renderErrors(); }
}
function renderErrors() {
  let list: { t: string; text: string }[] = [];
  try { list = JSON.parse(store.get(ERR) || '[]'); } catch { /* */ }
  $('#errBox').hidden = !list.length;
  $('#errList').innerHTML = list.slice().reverse().map(e => `<li>${esc(e.t)} · ${esc(e.text)}</li>`).join('');
}
$('#errClear').addEventListener('click', () => { store.del(ERR); renderErrors(); });

// app Android: el gesto atrás pausa en vez de cerrar; "Salir del juego" guarda y cierra
const NATIVE = Capacitor.isNativePlatform();
$('#exitGame').hidden = !NATIVE;
$('#exitGame').addEventListener('click', () => { save(); App.exitApp().catch(() => {}); });
if (NATIVE) {
  App.addListener('backButton', () => {
    if (!$('#over').hidden) return;
    if (airportOpen) { closeAirport(); return; }
    if (picking != null) { closeSheet(); return; }
    if (running && !paused) setPaused(true);
  }).catch(e => logError(`backButton: ${e}`));
  App.addListener('pause', () => { save(); if (running && !airportOpen) setPaused(true); }).catch(() => {});
}

// ------------------------------------------------------------------ pantallas
let newArmed = 0;
function showStart() {
  const saved = store.get(SAVE); const sg = saved ? restore(saved) : null;
  $('#cont').hidden = !sg;
  $('#new').textContent = sg ? 'Nueva carrera' : 'Empezar';
  $('#new').classList.toggle('pri', !sg);
  $('#best').textContent = sg ? `Tu carrera: nivel ${sg.level} · ${sg.ops} operaciones · ${sg.coins.toLocaleString('es-ES')} monedas` : '';
  $('#start').hidden = false; $('#over').hidden = true; $('#airport').hidden = true;
}
function startGame(gg: Game) {
  g = gg; running = true; paused = false; selected = null; closeSheet();
  stripEls.forEach(el => el.remove()); stripEls.clear(); stripCache.clear();
  (radioTick as any).last = g.msgs[g.msgs.length - 1];
  $('#start').hidden = true; $('#over').hidden = true; $('#pause').hidden = true; $('#airport').hidden = true;
  tickObras(g); worldKey = ''; refitIfGrown();
  refreshCmds(); updateStrips(); updateHud();
  tryFullscreen();
}
$('#new').addEventListener('click', () => {
  if (store.get(SAVE) && performance.now() - newArmed > 3000) {
    newArmed = performance.now(); $('#new').textContent = 'Toca otra vez: se borra tu carrera';
    setTimeout(() => { if (!$('#start').hidden) showStart(); }, 3000); return;
  }
  store.del(SAVE); startGame(newGame());
});
$('#cont').addEventListener('click', () => { const sg = restore(store.get(SAVE) || ''); startGame(sg ?? newGame()); });

function tryFullscreen() {
  const el = document.documentElement as any;
  try {
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as any)?.lock?.('landscape').catch(() => {})).catch(() => {});
    }
  } catch { /* el visor puede no permitirlo */ }
}

// incidente grave: la carrera sigue
function showIncident() {
  const inc = g.incident!; selected = null; closeSheet();
  $('#overR').textContent = inc.reason;
  $('#overS').innerHTML = [
    ['Multa', `-${inc.penalty.toLocaleString('es-ES')}`], ['Reputación', `${Math.round(g.rep)}`],
    ['Retirados', inc.who.length ? inc.who.join(', ') : '—'],
  ].map(([k, v]) => `<div><small>${k}</small><b>${esc(String(v))}</b></div>`).join('');
  $('#overLog').innerHTML = g.msgs.slice(-7, -1).map(m => `<li class="${m.kind}">${fmtClock(clockAt(m.t))} · ${esc(m.text)}</li>`).join('');
  $('#over').hidden = false; save();
}
$('#again').addEventListener('click', () => { g.incident = null; g.crashAt = null; $('#over').hidden = true; save(); });

// ---------------------------------------------------------------- Mi aeropuerto
let tab = 'up', airportOpen = false;
const fmtN = (n: number) => n.toLocaleString('es-ES');
const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function openAirport() { airportOpen = true; $('#airport').hidden = false; renderAirport(); }
function closeAirport() { airportOpen = false; $('#airport').hidden = true; save(); }
$('#bAirport').addEventListener('click', openAirport);
$('#apClose').addEventListener('click', closeAirport);
$('#apTabs').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('[data-tab]') as HTMLElement | null;
  if (b) { tab = b.dataset.tab!; renderAirport(); }
});

function renderAirport() {
  const tot = g.onTime + g.late;
  $('#apStats').innerHTML = [
    ['Monedas', fmtN(g.coins)], ['Nivel', `${g.level}`], ['Reputación', `${Math.round(g.rep)}`], ['Pases rápidos', `${g.passes}`],
  ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
  document.querySelectorAll<HTMLElement>('#apTabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const body = $('#apBody');
  if (tab === 'up') {
    body.innerHTML = UPGRADES.map(u => {
      const st = upgradeState(g, u.id);
      let foot = '';
      if (st.st === 'built') foot = '<span class="ok2">Construida</span>';
      else if (st.st === 'obra') foot = `<span class="ob"><b data-left="${u.id}">${mmss(st.left!)}</b><i class="bar"><i data-bar="${u.id}" style="width:${100 - st.left! / 3000}%"></i></i></span><button class="btn sm" data-pass="${u.id}" ${g.passes ? '' : 'disabled'}>Usar pase (${g.passes})</button>`;
      else if (st.st === 'locked') foot = `<span class="lk">Bloqueada · ${esc(st.why!)}</span>`;
      else foot = g.coins >= u.cost ? `<button class="btn sm pri" data-buy="${u.id}">Construir · ${fmtN(u.cost)}</button>` : `<span class="lk">${fmtN(u.cost)} · faltan ${fmtN(u.cost - g.coins)}</span>`;
      return `<article class="up ${st.st}"><header><b>${esc(u.name)}</b><small>${u.kind === 'obra' ? 'Obra' : 'Mejora'} · ${fmtN(u.cost)}</small></header><p>${esc(u.desc)}</p><footer>${foot}</footer></article>`;
    }).join('') + `<article class="up locked t2"><header><b>Expansión T1 · T2 · T3</b><small>Próximamente</small></header><p>Cuando la T4 esté al máximo podrás comprar la zona de la T2 y construir sus pistas 18/36.</p><footer><span class="lk">Completa todas las ampliaciones de la T4</span></footer></article>`;
  } else if (tab === 'al') {
    g.seenOffer = g.offerSeq;
    const bdg = (icao: string) => { const a = AIRLINE_BY[icao]; return `<span class="alb" style="background:${a.c1};color:${a.c2}">${icao}</span>`; };
    const left = (exp: number) => Math.max(1, Math.round((exp - g.t) / 60));
    const offers = g.offers.map(o => {
      const a = AIRLINE_BY[o.icao], r = CONTRACT_REQ[o.icao], why = offerBlock(g, o.icao);
      const fleet = [...a.narrow, ...a.wide].join(', ');
      return `<article class="up ${why ? 'locked' : 'ok'}"><header><b class="al">${bdg(o.icao)}${esc(a.name)}</b><small>Caduca en ~${left(o.expires)} min</small></header>
<p>Quiere operar en Barajas con ${esc(fleet)}. Paga <b>+${Math.round(o.bonus * 100)} %</b> por vuelo. Si su puntualidad baja del 70 % en sus últimos 10 vuelos, rompe el contrato.</p>
<footer>${why ? `<span class="lk">Requiere ${why}</span>` : `<button class="btn sm pri" data-accept="${o.id}">Firmar contrato</button>`}<button class="btn sm" data-reject="${o.id}">Rechazar</button></footer></article>`;
    }).join('');
    const contracts = g.contracts.map(c => {
      const a = AIRLINE_BY[c.icao], p = Math.round(contractPunct(c) * 100);
      const state = c.hist.length < 6 ? 'Evaluando' : p >= 80 ? 'Contenta' : 'Molesta';
      return `<article class="up ${p < 80 && c.hist.length >= 6 ? 'obra' : 'built'}"><header><b class="al">${bdg(c.icao)}${esc(a.name)}</b><small>+${Math.round(c.bonus * 100)} % · ${c.flights} vuelos</small></header>
<p>Puntualidad en sus últimos ${c.hist.length || 0} vuelos: <b>${c.hist.length ? p + ' %' : '—'}</b> · ${state}.</p>
<footer><span class="lk">Mínimo exigido: 70 %</span><button class="btn sm" data-cancel="${c.icao}">Cancelar</button></footer></article>`;
    }).join('');
    const base = BASE_AIRLINES.map(i => `<span>${bdg(i)}${esc(AIRLINE_BY[i].name)}</span>`).join('');
    const pending = AIRLINES.filter(x => !BASE_AIRLINES.includes(x.icao) && !g.contracts.some(c => c.icao === x.icao)).length;
    body.innerHTML = `<h3 class="sec">Ofertas</h3>${offers || '<p class="note">No hay ofertas ahora mismo. Llegan cada pocos minutos mientras juegas; una buena reputación atrae a las grandes.</p>'}
<h3 class="sec">Contratos</h3>${contracts || '<p class="note">Aún no tienes contratos.</p>'}
<h3 class="sec">Aerolíneas de casa</h3><div class="chips">${base}</div><p class="note">${pending} aerolíneas más pueden llegar con contrato.</p>`;
  } else if (tab === 'goal') {
    const fmtP = (q: { kind: string; prog: number; target: number }) => q.kind === 'fees' ? `${fmtN(q.prog)} / ${fmtN(q.target)}` : `${q.prog} / ${q.target}`;
    body.innerHTML = g.goals.map(q => `<article class="up ok"><header><b>${esc(q.text)}</b><small>${fmtP(q)}</small></header>
<i class="gbar"><i style="width:${Math.min(100, q.prog / q.target * 100)}%"></i></i>
<footer><span class="rw">+${fmtN(q.reward)} monedas</span><span class="lk">${q.kind === 'arrStreak' || q.kind === 'noGA' ? 'Se reinicia si fallas' : ''}</span></footer></article>`).join('')
      + `<p class="note">Objetivos cumplidos: ${g.goalsDone}. Al cumplir uno, entra otro nuevo y ganas +1 de reputación.</p>`;
  } else if (tab === 'rwy') {
    const act = activeRunways(g);
    body.innerHTML = act.length < 2
      ? `<article class="up"><header><b>Pista 14L/32R</b><small>Uso mixto</small></header><p>Con una sola pista se alternan llegadas y salidas. Construye la segunda pista para dedicar cada una a llegadas, salidas o uso mixto.</p></article>`
      : act.map(r => {
        const m = modeOf(g, r);
        const seg = (k: Mode, t: string) => `<button class="sg${m === k ? ' on' : ''}" data-rwy="${r.id}" data-mode="${k}">${t}</button>`;
        return `<article class="up"><header><b>Pista ${r.name}/${r.other}</b><small>${r.id === 'R1' ? 'Norte' : 'Sur'}</small></header><div class="seg">${seg('ARR', 'Llegadas')}${seg('DEP', 'Salidas')}${seg('MIX', 'Mixta')}</div></article>`;
      }).join('') + '<p class="note">Lo habitual en Barajas: una pista para llegadas y la otra para salidas. Los aviones ya en final o rodando mantienen su pista.</p>';
  } else {
    body.innerHTML = `<div class="sts">${[
      ['Operaciones', fmtN(g.ops)], ['Llegadas', fmtN(g.arrivals)], ['Salidas', fmtN(g.departures)],
      ['Puntualidad', tot ? Math.round(g.onTime / tot * 100) + ' %' : '—'], ['Motor y al aire', fmtN(g.goArounds)], ['Incidentes graves', fmtN(g.incidents)],
      ['Puertas', String(Object.keys(g.gateOcc).length)], ['Pistas', String(activeRunways(g).length)], ['Próximo pase', `Nivel ${Math.ceil((g.level + 1) / 10) * 10}`],
    ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
  }
}
$('#apBody').addEventListener('click', e => {
  const t = e.target as HTMLElement;
  const acc = t.closest('[data-accept]') as HTMLElement | null, rej = t.closest('[data-reject]') as HTMLElement | null, can = t.closest('[data-cancel]') as HTMLElement | null;
  if (acc || rej || can) {
    let er: string | null = null;
    if (acc) er = acceptOffer(g, Number(acc.dataset.accept));
    else if (rej) rejectOffer(g, Number(rej.dataset.reject));
    else if (can) {
      if (can.dataset.armed !== '1') { can.dataset.armed = '1'; can.textContent = '¿Seguro?'; return; }
      cancelContract(g, can.dataset.cancel!);
    }
    if (er) toast(er, 'bad');
    renderAirport(); updateHud(); save(); return;
  }
  const b = t.closest('[data-buy]') as HTMLElement | null, p = t.closest('[data-pass]') as HTMLElement | null, m = t.closest('[data-mode]') as HTMLElement | null;
  let err: string | null = null;
  if (b) err = buy(g, b.dataset.buy!);
  else if (p) { err = usePass(g, p.dataset.pass!); tickObras(g); }
  else if (m) err = setMode(g, m.dataset.rwy!, m.dataset.mode as Mode);
  else return;
  if (err) toast(err, 'bad');
  refitIfGrown(); renderAirport(); updateHud(); save();
});
function tickAirport() {
  if (!airportOpen) return;
  const now = Date.now();
  for (const o of g.obras) {
    const l = document.querySelector(`[data-left="${o.id}"]`), br = document.querySelector<HTMLElement>(`[data-bar="${o.id}"]`);
    if (l) l.textContent = mmss(o.endAt - now);
    if (br) br.style.width = `${100 - Math.max(0, o.endAt - now) / 3000}%`;
  }
}

let worldKey = '';
function refitIfGrown() {
  const W = worldOf(g), k = `${W.x1},${W.y1}`;
  if (k !== worldKey) { worldKey = k; fitView(view, g); }
}

function save() { if (running) store.set(SAVE, serialize(g)); }
setInterval(save, 4000);
document.addEventListener('visibilitychange', () => { if (document.hidden && running) { save(); if (!airportOpen) setPaused(true); } });
window.addEventListener('pagehide', save);

// ------------------------------------------------------------------ gestos en el mapa
const ptrs = new Map<number, { x: number; y: number }>();
let gest: { moved: boolean; t: number; x: number; y: number; d0?: number; s0?: number; wx?: number; wy?: number } | null = null;
let lastTap = { t: 0, x: 0, y: 0 };

function clampView() {
  const minS = view.fit * 0.8, maxS = view.fit * 5;
  view.s = Math.max(minS, Math.min(maxS, view.s));
  const W = worldOf(g);
  view.cx = Math.max(W.x0 - 520, Math.min(W.x1 + 200, view.cx));
  view.cy = Math.max(W.y0 - 80, Math.min(W.y1 + 80, view.cy));
}
const local = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  const p = local(e); ptrs.set(e.pointerId, p);
  if (ptrs.size === 1) gest = { moved: false, t: performance.now(), x: p.x, y: p.y };
  else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, w = toWorld(view, mid.x, mid.y);
    gest = { moved: true, t: 0, x: mid.x, y: mid.y, d0: Math.hypot(a.x - b.x, a.y - b.y), s0: view.s, wx: w.x, wy: w.y };
  }
});
canvas.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId) || !gest) return;
  const prev = ptrs.get(e.pointerId)!, p = local(e); ptrs.set(e.pointerId, p);
  if (ptrs.size === 1) {
    if (!gest.moved && Math.hypot(p.x - gest.x, p.y - gest.y) > 9) gest.moved = true;
    if (gest.moved) { view.cx -= (p.x - prev.x) / view.s; view.cy -= (p.y - prev.y) / view.s; clampView(); }
  } else if (ptrs.size === 2 && gest.d0) {
    const [a, b] = [...ptrs.values()];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    view.s = gest.s0! * Math.hypot(a.x - b.x, a.y - b.y) / gest.d0; clampView();
    view.cx = gest.wx! - (mid.x - view.w / 2) / view.s; view.cy = gest.wy! - (mid.y - view.h / 2) / view.s; clampView();
  }
});
const up = (e: PointerEvent) => {
  if (!ptrs.has(e.pointerId)) return;
  const p = local(e); ptrs.delete(e.pointerId);
  if (ptrs.size === 0 && gest && !gest.moved && performance.now() - gest.t < 450) onTap(p.x, p.y);
  if (ptrs.size === 0) gest = null;
  else if (ptrs.size === 1) { const q = [...ptrs.values()][0]; gest = { moved: true, t: 0, x: q.x, y: q.y }; }
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => {
  e.preventDefault(); const p = { x: e.offsetX, y: e.offsetY }, w = toWorld(view, p.x, p.y);
  view.s *= e.deltaY < 0 ? 1.12 : 1 / 1.12; clampView();
  view.cx = w.x - (p.x - view.w / 2) / view.s; view.cy = w.y - (p.y - view.h / 2) / view.s; clampView();
}, { passive: false });

function onTap(x: number, y: number) {
  const now = performance.now();
  if (picking != null) {
    const gid = gateHit(view, g.built, x, y);
    if (gid) { chooseGate(gid); return; }
  }
  const a = hitTest(view, g, x, y);
  if (a) { select(a.id); lastTap = { t: 0, x, y }; return; }
  if (now - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) { fitView(view, g); lastTap.t = 0; return; }
  lastTap = { t: now, x, y };
  if (picking == null) select(null);
}

// ------------------------------------------------------------------ tamaño y bucle
const wrap = $('#mapwrap');
new ResizeObserver(() => {
  const r = wrap.getBoundingClientRect();
  const ow = view.w, os = view.s / (view.fit || 1);
  view.w = r.width; view.h = r.height;
  canvas.width = Math.round(r.width * devicePixelRatio); canvas.height = Math.round(r.height * devicePixelRatio);
  const keep = viewInit ? { cx: view.cx, cy: view.cy } : null;
  fitView(view, g);
  if (keep && ow) { view.s = view.fit * os; view.cx = keep.cx; view.cy = keep.cy; clampView(); }
  viewInit = true;
}).observe(wrap);

let last = performance.now(), uiT = 0;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (running && !paused && !g.incident && !airportOpen) {
    let rem = dt * speed;
    while (rem > 1e-6 && !g.incident) { const st = Math.min(rem, 1 / 60); update(g, st); rem -= st; }
    if (g.incident) { updateStrips(); setTimeout(() => { if (g.incident && $('#over').hidden) showIncident(); }, 1200); }
  }
  const sel = g.acs.find(a => a.id === selected);
  let pick = null;
  if (picking != null) {
    const pa = g.acs.find(a => a.id === picking);
    if (pa && pa.st === 'EXIT_HOLD') { const o = gateOptions(g, pa); pick = { fits: new Set(o.list.filter(x => x.fits && x.free).map(x => x.gate.id)), best: o.best }; }
    else closeSheet();
  }
  render(ctx, view, g, { selected: sel ? sel.id : null, pickGate: pick, now });
  if (now - uiT > 140) { uiT = now; if (running) { tickObras(g); refitIfGrown(); updateStrips(); refreshCmds(); updateHud(); tickAirport(); } radioTick(now); }
  requestAnimationFrame(frame);
}
showStart();
requestAnimationFrame(frame);

// para pruebas automatizadas
(window as any).__atc = { get g() { return g; }, command, select, openAirport, closeAirport, buy, usePass, get selected() { return selected; }, update: (dt: number) => update(g, dt), view, chooseGate };
