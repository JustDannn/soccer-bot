// The team-talk board shown while a match is paused: a top-down chalkboard of the pitch with your
// eleven in the shape the chosen tactic asks for (and the press it sends at the ball), the three
// tactics to pick from (keys 1/2/3 or a click), every player's stamina, and the controls.
import { PITCH } from './pitch.js';
import { TACTICS, formationPoint } from './team-ai.js';
import { panel, blocks } from './hud.js';
import { pixelText, fitText } from './pixel-font.js';

const ORDER = ['press', 'balanced', 'deep'];
const EFFECT = {
  press: 'PUSH UP, ALL CLOSE DOWN. TIRES LEGS',
  balanced: 'HOLD SHAPE, ONE MAN PRESSES',
  deep: 'SIT DEEP, BREAK ON THE COUNTER',
};
const BOARD = { x: 40, y: 128, w: 704, h: 456 };
const CARD = { x: 776, y: 128, w: 464, h: 64, gap: 8 };

/** The click areas of the three tactic cards, for the pause screen's mouse handling. */
export function tacticCards() {
  return ORDER.map((id, i) => ({ id, x: CARD.x, y: CARD.y + i * (CARD.h + CARD.gap), w: CARD.w, h: CARD.h }));
}

/** Picks a tactic for the human team from keys 1/2/3 or a click on a card; true if it changed. */
export function chooseTactic(match, input) {
  const team = match.teams.find((t) => t.human);
  if (!team) return false;
  let pick = null;
  ['Digit1', 'Digit2', 'Digit3'].forEach((code, i) => { if (input.hit(code)) pick = ORDER[i]; });
  if (input.hit('Mouse0')) {
    for (const c of tacticCards()) {
      const m = input.mouse;
      if (m.x >= c.x && m.x <= c.x + c.w && m.y >= c.y && m.y <= c.y + c.h) pick = c.id;
    }
  }
  if (!pick || pick === team.tactic) return false;
  team.tactic = pick;
  match.commentary.say(`${team.club.name} go to a ${TACTICS[pick].label.toLowerCase()}.`, 2);
  return true;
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

/** A player token: a square in shirt colours with the shirt number on it. */
function token(ctx, at, club, keeper, number, size) {
  const x = snap(at.x - size / 2);
  const y = snap(at.y - size / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x + 4, y + 4, size, size);
  ctx.fillStyle = club.trim;
  ctx.fillRect(x - 4, y - 4, size + 8, size + 8);
  ctx.fillStyle = keeper ? club.keeper : club.shirt;
  ctx.fillRect(x, y, size, size);
  if (number != null) pixelText(ctx, String(number), x + size / 2 + 2, y + size / 2 - 6, { unit: 2, colour: club.number, align: 'center' });
}

export function drawTacticsBoard(ctx, match, time) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const team = match.teams.find((t) => t.human) ?? match.teams[0];
  const rival = match.teams.find((t) => t !== team);
  const tactic = team.tactic ?? 'balanced';
  ctx.fillStyle = 'rgba(4,8,18,0.78)';
  ctx.fillRect(0, 0, W, H);

  pixelText(ctx, 'TEAM TALK', 40, 28, { unit: 7, colour: '#ffe14a', shadow: '#c8202f' });
  pixelText(ctx, `PAUSED ${match.minute()}'  ${match.teams[0].club.short} ${match.score[0]}-${match.score[1]} ${match.teams[1].club.short}`, 40, 92, { unit: 3, shadow: '#000' });
  pixelText(ctx, '1/2/3 OR CLICK: TACTIC   P: PLAY ON', W - 40, 44, { unit: 2, align: 'right', colour: '#9aa6c0' });
  pixelText(ctx, 'M: MENU   G: RETRO/SMOOTH', W - 40, 72, { unit: 2, align: 'right', colour: '#9aa6c0' });

  // the board: the rivals have the ball in their half, our shape is the chosen tactic's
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
  // the line from our last defender to our first forward, shaded across the board
  const us = ours.filter((o) => o.p.role !== 'GK').map((o) => toScreen(o.at.x, o.at.y).x);
  const lo = Math.min(...us) - 12;
  const hi = Math.max(...us) + 12;
  ctx.fillStyle = tactic === 'press' ? 'rgba(200,32,47,0.30)' : tactic === 'deep' ? 'rgba(29,43,83,0.45)' : 'rgba(255,255,255,0.12)';
  ctx.fillRect(snap(lo), py, snap(hi - lo), ph);
  for (const o of theirs) token(ctx, toScreen(o.at.x, o.at.y), rival.club, o.p.role === 'GK', null, 16);
  const b = toScreen(ball.pos.x, ball.pos.y);
  // who goes to the ball: everyone near it under a high press, one man otherwise
  const near = ours.filter((o) => o.p.role !== 'GK')
    .map((o) => ({ ...o, d: Math.hypot(o.at.x - ball.pos.x, o.at.y - ball.pos.y) }))
    .sort((a, c) => a.d - c.d)
    .slice(0, tactic === 'press' ? 4 : tactic === 'balanced' ? 1 : 0);
  for (const o of near) arrow(ctx, toScreen(o.at.x, o.at.y), { x: b.x + (o.at.x < ball.pos.x ? -16 : 16) * (flip ? -1 : 1), y: b.y + (o.at.y > ball.pos.y ? -12 : 12) }, '#ff5f52');
  if (tactic === 'deep') for (const o of ours.filter((q) => q.p.role === 'FW')) arrow(ctx, toScreen(o.at.x, o.at.y), toScreen(o.at.x + attackX * 22, o.at.y), '#7fe7ff');
  for (const o of ours) token(ctx, toScreen(o.at.x, o.at.y), team.club, o.p.role === 'GK', o.p.number, 28);
  ctx.fillStyle = '#10131c';
  ctx.fillRect(snap(b.x) - 12, snap(b.y) - 8, 24, 16);
  ctx.fillRect(snap(b.x) - 8, snap(b.y) - 12, 16, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(snap(b.x) - 8, snap(b.y) - 8, 16, 16);
  pixelText(ctx, `${team.club.short} ATTACK >`, flip ? px + 12 : px + pw - 12, py + ph - 28, { unit: 2, align: flip ? 'left' : 'right', shadow: '#000' });

  // the three tactics
  for (const c of tacticCards()) {
    const on = c.id === tactic;
    panel(ctx, c.x, c.y, c.w, c.h, on ? '#c8202f' : '#10131c', on ? '#ffe14a' : '#3b4258');
    pixelText(ctx, `${ORDER.indexOf(c.id) + 1} ${TACTICS[c.id].label}`, c.x + 16, c.y + 12, { unit: 3, colour: on ? '#ffffff' : '#c9d2e6', shadow: '#000' });
    pixelText(ctx, fitText(EFFECT[c.id], 2, c.w - 32), c.x + 16, c.y + 40, { unit: 2, colour: on ? '#ffe14a' : '#9aa6c0' });
  }

  // every player's legs: the tired ones are the ones to rest from the press
  const sy = CARD.y + 3 * (CARD.h + CARD.gap) + 4;
  panel(ctx, CARD.x, sy, CARD.w, BOARD.y + BOARD.h - sy);
  pixelText(ctx, 'STAMINA', CARD.x + 16, sy + 12, { unit: 2, colour: '#ffe14a' });
  team.players.forEach((p, i) => {
    const y = sy + 36 + i * 18;
    pixelText(ctx, fitText(`${p.number} ${p.name}`.toUpperCase(), 2, 196), CARD.x + 16, y, { unit: 2 });
    blocks(ctx, CARD.x + 232, y, 10, p.stamina, p.stamina > 0.5 ? '#5be37d' : p.stamina > 0.25 ? '#ffd23f' : '#ff5f52', 16);
  });

  // the controls, keyboard and mouse
  panel(ctx, 40, 600, W - 80, 100);
  const keys = [
    ['WASD', 'RUN'], ['SHIFT', 'SPRINT'], ['MOUSE', 'AIM'], ['CLICK', 'PASS / TACKLE'],
    ['R-CLICK', 'LOFTED BALL'], ['E', 'THROUGH BALL'], ['SPACE', 'SHOOT / PRESS'], ['Q', 'SWITCH PLAYER'],
  ];
  keys.forEach(([k, a], i) => {
    const x = 60 + (i % 4) * 296;
    const y = 620 + Math.floor(i / 4) * 36;
    pixelText(ctx, k, x, y, { unit: 2, colour: '#ffe14a' });
    pixelText(ctx, a, x + 112, y, { unit: 2 });
  });
  void time;
}
