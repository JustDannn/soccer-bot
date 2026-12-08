// The team-talk board shown while a match is paused (and the coach's desk in coach mode): a top-down
// chalkboard with your eleven in the chosen formation, each labelled with their position, the press
// the tactic sends at the ball, the formation and tactic pickers, the team instructions, and the
// squad with every player's stamina and the bench for substitutions.
import { PITCH } from './pitch.js';
import { TACTICS, formationPoint } from './team-ai.js';
import { FORMATIONS, applyFormation } from './positions.js';
import { makeSub, mostTired, freshLegs, MAX_SUBS } from './substitutions.js';
import { panel, blocks } from './hud.js';
import { pixelText, fitText } from './pixel-font.js';

const TACTIC_ORDER = ['press', 'balanced', 'deep'];
const SHAPES = Object.keys(FORMATIONS);
export const ORDERS = [
  { id: 'line', label: 'LINE', values: ['DEEP', 'MID', 'HIGH'] },
  { id: 'width', label: 'WIDTH', values: ['NARROW', 'NORMAL', 'WIDE'] },
  { id: 'tempo', label: 'TEMPO', values: ['PATIENT', 'NORMAL', 'QUICK'] },
  { id: 'passing', label: 'PASSING', values: ['SHORT', 'MIXED', 'DIRECT'] },
];
const BOARD = { x: 40, y: 128, w: 704, h: 456 };
const COL = 776;

/** The team the human runs: the one they play as, or the one they coach. */
export function managedTeam(match) {
  return match.teams.find((t) => t.human || t.coached) ?? match.teams[0];
}

let areas = []; // every clickable area of the board, rebuilt each frame by drawTacticsBoard
let picked = null; // a squad player chosen to come off

/** Keys and clicks on the board: F formation, 1/2/3 tactic, S quick change, clicks on everything. */
export function handleBoard(match, input) {
  const team = managedTeam(match);
  if (input.hit('KeyF')) setFormation(match, team, SHAPES[(SHAPES.indexOf(team.formation) + 1) % SHAPES.length]);
  ['Digit1', 'Digit2', 'Digit3'].forEach((code, i) => { if (input.hit(code)) setTactic(match, team, TACTIC_ORDER[i]); });
  if (input.hit('KeyS')) {
    const tired = mostTired(team);
    const i = freshLegs(team);
    if (tired && i >= 0) makeSub(match, team, tired, i);
  }
  if (!input.hit('Mouse0')) return;
  const m = input.mouse;
  const a = areas.find((r) => m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h);
  if (!a) return;
  if (a.kind === 'shape') setFormation(match, team, a.id);
  if (a.kind === 'tactic') setTactic(match, team, a.id);
  if (a.kind === 'order') team.orders[a.id] = team.orders[a.id] >= 1 ? -1 : team.orders[a.id] + 1;
  if (a.kind === 'player') picked = a.player;
  if (a.kind === 'bench' && picked) { makeSub(match, team, picked, a.index); picked = null; }
}

export function setFormation(match, team, id) {
  if (team.formation === id) return;
  applyFormation(team, id);
  match.commentary.say(`${team.club.name} switch to a ${id}.`, 2);
}

export function setTactic(match, team, id) {
  if (team.tactic === id) return;
  team.tactic = id;
  match.commentary.say(`${team.club.name} go to a ${TACTICS[id].label.toLowerCase()}.`, 2);
}

function snap(v) {
  return Math.round(v / 4) * 4;
}

/** An arrow of 4 px blocks from a to b with a square head, for runs and presses on the board. */
function arrow(ctx, a, b, colour) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.floor(len / 12);
  ctx.fillStyle = colour;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    ctx.fillRect(snap(a.x + (b.x - a.x) * t) - 2, snap(a.y + (b.y - a.y) * t) - 2, 6, 6);
  }
  ctx.fillRect(snap(b.x) - 6, snap(b.y) - 6, 12, 12);
}

function drawChalkPitch(ctx, toScreen) {
  const { x, y, w, h } = BOARD;
  panel(ctx, x, y, w, h, '#1d5a2c');
  const px = x + 16;
  const py = y + 16;
  const pw = w - 32;
  const ph = h - 32;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#287a36' : '#2f8a3e';
    ctx.fillRect(px + (i * pw) / 12, py, pw / 12, ph);
  }
  ctx.strokeStyle = '#f8faf0';
  ctx.lineWidth = 4;
  ctx.strokeRect(px, py, pw, ph);
  ctx.fillStyle = '#f8faf0';
  ctx.fillRect(px + pw / 2 - 2, py, 4, ph);
  const c = toScreen(PITCH.length / 2, PITCH.width / 2);
  ctx.beginPath();
  ctx.arc(c.x, c.y, (PITCH.circleRadius / PITCH.length) * pw, 0, Math.PI * 2);
  ctx.stroke();
  for (const right of [false, true]) {
    const bw = (PITCH.boxDepth / PITCH.length) * pw;
    const bh = (PITCH.boxWidth / PITCH.width) * ph;
    const sw = (PITCH.sixDepth / PITCH.length) * pw;
    const sh = (PITCH.sixWidth / PITCH.width) * ph;
    ctx.strokeRect(right ? px + pw - bw : px, py + (ph - bh) / 2, bw, bh);
    ctx.strokeRect(right ? px + pw - sw : px, py + (ph - sh) / 2, sw, sh);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(right ? px + pw : px - 12, py + ph / 2 - 20, 12, 40);
  }
}

/** A player token: a square in shirt colours with the shirt number on it, the position under it. */
function token(ctx, at, club, keeper, number, size, label) {
  const x = snap(at.x - size / 2);
  const y = snap(at.y - size / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x + 4, y + 4, size, size);
  ctx.fillStyle = club.trim;
  ctx.fillRect(x - 4, y - 4, size + 8, size + 8);
  ctx.fillStyle = keeper ? club.keeper : club.shirt;
  ctx.fillRect(x, y, size, size);
  if (number != null) pixelText(ctx, String(number), x + size / 2 + 2, y + size / 2 - 6, { unit: 2, colour: club.number, align: 'center' });
  if (label) pixelText(ctx, label, x + size / 2, y + size + 8, { unit: 2, align: 'center', shadow: '#000' });
}

function chip(ctx, area, text, on) {
  areas.push(area);
  panel(ctx, area.x, area.y, area.w, area.h, on ? '#c8202f' : '#10131c', on ? '#ffe14a' : '#3b4258');
  pixelText(ctx, fitText(text, 2, area.w - 16), area.x + area.w / 2, area.y + area.h / 2 - 7, { unit: 2, align: 'center', colour: on ? '#ffffff' : '#c9d2e6' });
}

export function drawTacticsBoard(ctx, match, time) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const team = managedTeam(match);
  const rival = match.teams.find((t) => t !== team);
  const tactic = team.tactic ?? 'balanced';
  areas = [];
  ctx.fillStyle = 'rgba(4,8,18,0.8)';
  ctx.fillRect(0, 0, W, H);

  pixelText(ctx, match.coach ? 'COACH DESK' : 'TEAM TALK', 40, 28, { unit: 7, colour: '#ffe14a', shadow: '#c8202f' });
  pixelText(ctx, `${match.minute()}'  ${match.teams[0].club.short} ${match.score[0]}-${match.score[1]} ${match.teams[1].club.short}   SUBS ${team.subsUsed}/${MAX_SUBS}`, 40, 92, { unit: 3, shadow: '#000' });
  pixelText(ctx, 'F: SHAPE  1/2/3: TACTIC  S: FRESH LEGS', W - 40, 40, { unit: 2, align: 'right', colour: '#9aa6c0' });
  pixelText(ctx, 'CLICK A PLAYER, THEN THE BENCH  ·  P: PLAY ON', W - 40, 68, { unit: 2, align: 'right', colour: '#9aa6c0' });

  // the board: the rivals have the ball in their half, our shape is the chosen formation and tactic
  const px = BOARD.x + 16;
  const py = BOARD.y + 16;
  const pw = BOARD.w - 32;
  const ph = BOARD.h - 32;
  const flip = team.side === 1;
  const toScreen = (x, y) => ({ x: px + ((flip ? PITCH.length - x : x) / PITCH.length) * pw, y: py + ph - (y / PITCH.width) * ph });
  drawChalkPitch(ctx, toScreen);
  const attackX = team.side === 0 ? 1 : -1;
  const ball = { pos: { x: PITCH.length / 2 + attackX * 24, y: PITCH.width * 0.62 } };
  const ours = team.players.map((p) => ({ p, at: formationPoint({ ...team, tactic }, p, ball, false) }));
  const theirs = rival.players.map((p) => ({ p, at: formationPoint(rival, p, ball, true) }));
  const us = ours.filter((o) => o.p.role !== 'GK').map((o) => toScreen(o.at.x, o.at.y).x);
  const lo = Math.min(...us) - 12;
  const hi = Math.max(...us) + 12;
  ctx.fillStyle = tactic === 'press' ? 'rgba(200,32,47,0.30)' : tactic === 'deep' ? 'rgba(29,43,83,0.45)' : 'rgba(255,255,255,0.12)';
  ctx.fillRect(snap(lo), py, snap(hi - lo), ph);
  for (const o of theirs) token(ctx, toScreen(o.at.x, o.at.y), rival.club, o.p.role === 'GK', null, 16);
  const b = toScreen(ball.pos.x, ball.pos.y);
  const near = ours.filter((o) => o.p.role !== 'GK')
    .map((o) => ({ ...o, d: Math.hypot(o.at.x - ball.pos.x, o.at.y - ball.pos.y) }))
    .sort((a, c) => a.d - c.d)
    .slice(0, tactic === 'press' ? 4 : tactic === 'balanced' ? 1 : 0);
  for (const o of near) arrow(ctx, toScreen(o.at.x, o.at.y), { x: b.x + (o.at.x < ball.pos.x ? -16 : 16) * (flip ? -1 : 1), y: b.y + (o.at.y > ball.pos.y ? -12 : 12) }, '#ff5f52');
  if (tactic === 'deep') for (const o of ours.filter((q) => q.p.role === 'FW')) arrow(ctx, toScreen(o.at.x, o.at.y), toScreen(o.at.x + attackX * 22, o.at.y), '#7fe7ff');
  for (const o of ours) token(ctx, toScreen(o.at.x, o.at.y), team.club, o.p.role === 'GK', o.p.number, 24, o.p.position);
  ctx.fillStyle = '#10131c';
  ctx.fillRect(snap(b.x) - 12, snap(b.y) - 8, 24, 16);
  ctx.fillRect(snap(b.x) - 8, snap(b.y) - 12, 16, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(snap(b.x) - 8, snap(b.y) - 8, 16, 16);
  pixelText(ctx, `${team.formation}  ·  ${TACTICS[tactic].label}`, px + 12, py + 10, { unit: 3, shadow: '#000' });

  // formation, tactic and the four instructions
  SHAPES.forEach((id, i) => chip(ctx, { kind: 'shape', id, x: COL + i * 116, y: 128, w: 108, h: 40 }, id, team.formation === id));
  TACTIC_ORDER.forEach((id, i) => chip(ctx, { kind: 'tactic', id, x: COL + i * 155, y: 176, w: 147, h: 40 }, `${i + 1} ${{ press: 'PRESS', balanced: 'BALANCED', deep: 'DEEP' }[id]}`, tactic === id));
  ORDERS.forEach((o, i) => chip(ctx, { kind: 'order', id: o.id, x: COL + (i % 2) * 232, y: 224 + Math.floor(i / 2) * 44, w: 224, h: 40 }, `${o.label}: ${o.values[team.orders[o.id] + 1]}`, team.orders[o.id] !== 0));

  // the squad with their legs, and the bench
  const sy = 320;
  panel(ctx, COL, sy, 464, BOARD.y + BOARD.h - sy);
  pixelText(ctx, 'ON THE PITCH', COL + 16, sy + 12, { unit: 2, colour: '#ffe14a' });
  pixelText(ctx, 'BENCH', COL + 316, sy + 12, { unit: 2, colour: '#ffe14a' });
  team.players.forEach((p, i) => {
    const y = sy + 34 + i * 20;
    const area = { kind: 'player', player: p, x: COL + 8, y: y - 2, w: 296, h: 18 };
    areas.push(area);
    if (picked === p) { ctx.fillStyle = '#c8202f'; ctx.fillRect(area.x, area.y, area.w, area.h); }
    pixelText(ctx, p.position, COL + 16, y, { unit: 2, colour: '#7fe7ff' });
    pixelText(ctx, fitText(p.name.toUpperCase(), 2, 130), COL + 64, y, { unit: 2 });
    blocks(ctx, COL + 200, y, 8, p.stamina, p.stamina > 0.5 ? '#5be37d' : p.stamina > 0.25 ? '#ffd23f' : '#ff5f52', 8);
    if (p.yellow) { ctx.fillStyle = '#ffe14a'; ctx.fillRect(COL + 290, y, 8, 12); }
  });
  team.bench.slice(0, 11).forEach((bn, i) => {
    const y = sy + 34 + i * 20;
    areas.push({ kind: 'bench', index: i, x: COL + 308, y: y - 2, w: 148, h: 18 });
    const colour = bn.off ? '#5c6370' : bn.on ? '#5be37d' : '#ffffff';
    pixelText(ctx, fitText(`${bn.number} ${bn.name}`.toUpperCase(), 2, 140), COL + 316, y, { unit: 2, colour });
  });

  // the controls, keyboard and mouse
  panel(ctx, 40, 600, W - 80, 100);
  const keys = match.coach
    ? [['1/2/3', 'TACTIC'], ['F', 'FORMATION'], ['SPACE', 'SHOUT: PRESS'], ['S', 'FRESH LEGS'], ['CLICK', 'ORDERS / SUBS'], ['P', 'COACH DESK'], ['N', 'SOUND'], ['G', 'RETRO/SMOOTH']]
    : [['WASD', 'RUN'], ['SHIFT', 'SPRINT'], ['MOUSE', 'AIM'], ['CLICK', 'PASS / SLIDE'], ['R-CLICK', 'LOFTED BALL'], ['E', 'THROUGH BALL'], ['SPACE', 'SHOOT / PRESS'], ['Q / TAB', 'SWITCH PLAYER']];
  keys.forEach(([k, a], i) => {
    const x = 60 + (i % 4) * 296;
    const y = 620 + Math.floor(i / 4) * 36;
    pixelText(ctx, k, x, y, { unit: 2, colour: '#ffe14a' });
    pixelText(ctx, a, x + 112, y, { unit: 2 });
  });
  void time;
}
