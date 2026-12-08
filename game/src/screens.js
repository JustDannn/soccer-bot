// The menus around a match, in 8-bit style: the title screen with club and match setup (over a
// live computer-vs-computer match), the pause card, and the full-time report with the stats sheet.
import { CLUBS } from './clubs.js';
import { formatClock, panel } from './hud.js';
import { pixelText, textWidth } from './pixel-font.js';

export const LENGTHS = [{ label: '2 MIN HALVES', seconds: 120 }, { label: '4 MIN HALVES', seconds: 240 }, { label: '6 MIN HALVES', seconds: 360 }];
export const LEVELS = [{ label: 'AMATEUR', value: 0.6 }, { label: 'PRO', value: 1 }, { label: 'LEGEND', value: 1.5 }];

// A 16x14 shirt: S shirt, T trim, N number area (shirt colour, the number is drawn on top).
const SHIRT = [
  '....TTT..TTT....',
  '..TTSSSTTSSSTT..',
  '.TSSSSSSSSSSSST.',
  'TSSSSSSSSSSSSSST',
  'TSSSSSSSSSSSSSST',
  'TTTSSSSSSSSSSTTT',
  '...TSSSSSSSSST..',
  '...TSSSSSSSSST..',
  '...TSSSSSSSSST..',
  '...TSSSSSSSSST..',
  '...TSSSSSSSSST..',
  '...TSSSSSSSSST..',
  '...TSSSSSSSSST..',
  '...TTTTTTTTTTT..',
];

function inside(m, r) {
  return m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h;
}

/** A pixel-art shirt in a club's colours, `unit` screen pixels per shirt pixel, centred on (cx, cy). */
export function drawKit(ctx, club, cx, cy, unit) {
  const x0 = Math.round((cx - 8 * unit) / 4) * 4;
  const y0 = Math.round((cy - 7 * unit) / 4) * 4;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  SHIRT.forEach((row, y) => { for (let x = 0; x < 16; x++) if (row[x] !== '.') ctx.fillRect(x0 + x * unit + unit, y0 + y * unit + unit, unit, unit); });
  SHIRT.forEach((row, y) => {
    for (let x = 0; x < 16; x++) {
      if (row[x] === '.') continue;
      ctx.fillStyle = row[x] === 'T' ? club.trim : club.shirt;
      ctx.fillRect(x0 + x * unit, y0 + y * unit, unit, unit);
    }
  });
  pixelText(ctx, '10', x0 + 8 * unit + unit / 2, y0 + 5 * unit, { unit: Math.max(2, Math.round(unit * 0.7)), colour: club.number, align: 'center' });
}

function button(ctx, b, text, fill, colour = '#ffffff') {
  panel(ctx, b.x, b.y, b.w, b.h, fill);
  pixelText(ctx, text, b.x + b.w / 2, b.y + b.h / 2 - 7, { unit: 2, colour, align: 'center' });
}

export class TitleScreen {
  constructor() {
    this.home = 0;
    this.away = 1;
    this.length = 0;
    this.level = 1;
    this.buttons = [];
  }

  /** Handles clicks and keys; returns the match settings once the player kicks off. */
  handle(input) {
    const step = (v, d, n) => (v + d + n) % n;
    if (input.hit('KeyA') || input.hit('ArrowLeft')) this.home = step(this.home, -1, CLUBS.length);
    if (input.hit('KeyD') || input.hit('ArrowRight')) this.home = step(this.home, 1, CLUBS.length);
    if (input.hit('ArrowUp') || input.hit('KeyW')) this.away = step(this.away, 1, CLUBS.length);
    if (input.hit('ArrowDown') || input.hit('KeyS')) this.away = step(this.away, -1, CLUBS.length);
    if (this.home === this.away) this.away = step(this.away, 1, CLUBS.length);
    let start = input.hit('Enter');
    if (input.hit('Mouse0')) {
      for (const b of this.buttons) {
        if (!inside(input.mouse, b)) continue;
        if (b.id === 'home-') this.home = step(this.home, -1, CLUBS.length);
        if (b.id === 'home+') this.home = step(this.home, 1, CLUBS.length);
        if (b.id === 'away-') this.away = step(this.away, -1, CLUBS.length);
        if (b.id === 'away+') this.away = step(this.away, 1, CLUBS.length);
        if (b.id === 'length') this.length = step(this.length, 1, LENGTHS.length);
        if (b.id === 'level') this.level = step(this.level, 1, LEVELS.length);
        if (b.id === 'start') start = true;
        if (this.home === this.away) this.away = step(this.away, 1, CLUBS.length);
      }
    }
    if (!start) return null;
    return { home: CLUBS[this.home], away: CLUBS[this.away], halfSeconds: LENGTHS[this.length].seconds, difficulty: LEVELS[this.level].value };
  }

  draw(ctx, time) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    ctx.fillStyle = 'rgba(4,8,18,0.5)';
    ctx.fillRect(0, 0, W, H);
    pixelText(ctx, 'FLOODLIGHT', W / 2, 36, { unit: 10, colour: '#ffe14a', align: 'center', shadow: '#c8202f' });
    pixelText(ctx, 'DERBY', W / 2, 120, { unit: 8, colour: '#ffffff', align: 'center', shadow: '#1d2b53' });
    pixelText(ctx, 'ELEVEN-A-SIDE · NIGHT FOOTBALL · THE FLOODLIGHT LEAGUE', W / 2, 192, { unit: 2, colour: '#7fe7ff', align: 'center' });
    this.buttons = [];
    const clubCard = (club, x, label, idMinus, idPlus) => {
      panel(ctx, x, 220, 304, 244);
      pixelText(ctx, label, x + 152, 236, { unit: 2, colour: '#9aa6c0', align: 'center' });
      drawKit(ctx, club, x + 152, 320 + (Math.floor(time * 2) % 2) * 4, 7);
      pixelText(ctx, club.name.toUpperCase(), x + 152, 400, { unit: 3, align: 'center', shadow: '#000' });
      pixelText(ctx, club.city.toUpperCase(), x + 152, 432, { unit: 2, colour: '#9aa6c0', align: 'center' });
      for (const [id, bx, glyph] of [[idMinus, x + 16, '<'], [idPlus, x + 252, '>']]) {
        const b = { id, x: bx, y: 292, w: 36, h: 52 };
        this.buttons.push(b);
        panel(ctx, b.x, b.y, b.w, b.h, '#2c3346');
        pixelText(ctx, glyph, b.x + 18, b.y + 12, { unit: 4, align: 'center' });
      }
    };
    clubCard(CLUBS[this.home], W / 2 - 336, 'YOUR CLUB (A/D)', 'home-', 'home+');
    clubCard(CLUBS[this.away], W / 2 + 32, 'OPPONENT (W/S)', 'away-', 'away+');
    pixelText(ctx, 'VS', W / 2, 320, { unit: 5, colour: '#ffe14a', align: 'center', shadow: '#c8202f' });
    const length = { id: 'length', x: W / 2 - 336, y: 480, w: 208, h: 44 };
    const level = { id: 'level', x: W / 2 - 108, y: 480, w: 208, h: 44 };
    const start = { id: 'start', x: W / 2 + 128, y: 480, w: 208, h: 44 };
    this.buttons.push(length, level, start);
    button(ctx, length, LENGTHS[this.length].label, '#2c3346');
    button(ctx, level, `LEVEL: ${LEVELS[this.level].label}`, '#2c3346');
    button(ctx, start, 'KICK OFF >', Math.floor(time * 3) % 2 ? '#ffe14a' : '#ffcf5a', '#10131c');
    drawControls(ctx, W / 2 - 352, 540, 704);
  }
}

export function drawControls(ctx, x, y, w) {
  panel(ctx, x, y, w, 164);
  const rows = [
    ['WASD/ARROWS', 'RUN', 'SHIFT', 'SPRINT'],
    ['MOUSE', 'AIM', 'LEFT CLICK', 'PASS (HOLD)'],
    ['RIGHT CLICK', 'LOFTED BALL', 'SPACE', 'SHOOT (HOLD)'],
    ['E', 'THROUGH BALL', 'CLICK NO BALL', 'TACKLE'],
    ['HOLD SPACE', 'TEAM PRESS', '1/2/3 · Q', 'TACTIC · SWITCH'],
  ];
  rows.forEach((r, i) => {
    const yy = y + 16 + i * 28;
    pixelText(ctx, r[0], x + 16, yy, { unit: 2, colour: '#ffe14a' });
    pixelText(ctx, r[1], x + 168, yy, { unit: 2 });
    pixelText(ctx, r[2], x + w / 2 + 8, yy, { unit: 2, colour: '#ffe14a' });
    pixelText(ctx, r[3], x + w / 2 + 176, yy, { unit: 2 });
  });
}

export function drawPause(ctx) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = 'rgba(4,8,18,0.6)';
  ctx.fillRect(0, 0, W, H);
  pixelText(ctx, 'PAUSED', W / 2, 150, { unit: 8, align: 'center', colour: '#ffe14a', shadow: '#c8202f' });
  pixelText(ctx, 'P OR ESC: PLAY ON  ·  M: MAIN MENU  ·  G: RETRO/SMOOTH', W / 2, 230, { unit: 2, align: 'center' });
  drawControls(ctx, W / 2 - 352, 280, 704);
}

/** The full-time report: result, scorers, the stats sheet and the player of the match. */
export function drawFullTime(ctx, match, time) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const [home, away] = match.teams.map((t) => t.club);
  ctx.fillStyle = 'rgba(4,8,18,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 368, 60, 736, 616);
  pixelText(ctx, 'FULL TIME', W / 2, 84, { unit: 6, align: 'center', colour: '#ffe14a', shadow: '#c8202f' });
  drawKit(ctx, home, W / 2 - 248, 192, 5);
  drawKit(ctx, away, W / 2 + 248, 192, 5);
  pixelText(ctx, `${match.score[0]}-${match.score[1]}`, W / 2, 160, { unit: 10, align: 'center', shadow: '#000' });
  pixelText(ctx, home.name.toUpperCase(), W / 2 - 248, 248, { unit: 2, align: 'center' });
  pixelText(ctx, away.name.toUpperCase(), W / 2 + 248, 248, { unit: 2, align: 'center' });
  for (const side of [0, 1]) {
    const goals = match.scorers.filter((g) => g.side === side).map((g) => `* ${g.name} ${g.minute}'`.toUpperCase());
    goals.slice(0, 4).forEach((t, i) => pixelText(ctx, t, W / 2 + (side === 0 ? -248 : 248), 272 + i * 20, { unit: 2, align: 'center', colour: '#c9d2e6' }));
  }
  const s = match.stats;
  const poss = s[0].possession + s[1].possession || 1;
  const rows = [
    ['POSSESSION', `${Math.round((s[0].possession / poss) * 100)}%`, `${Math.round((s[1].possession / poss) * 100)}%`, s[0].possession / poss],
    ['SHOTS', s[0].shots, s[1].shots],
    ['ON TARGET', s[0].onTarget, s[1].onTarget],
    ['PASSES', `${s[0].passesDone}/${s[0].passes}`, `${s[1].passesDone}/${s[1].passes}`, (s[0].passesDone + 1) / (s[0].passesDone + s[1].passesDone + 2)],
    ['TACKLES WON', s[0].tacklesWon, s[1].tacklesWon],
    ['SAVES', s[0].saves, s[1].saves],
    ['CORNERS', s[0].corners, s[1].corners],
  ];
  rows.forEach((r, i) => {
    const y = 368 + i * 32;
    const a = Number.parseFloat(r[1]);
    const b = Number.parseFloat(r[2]);
    const share = r[3] ?? (a + b > 0 ? a / (a + b) : 0.5);
    const split = Math.round((600 * share) / 4) * 4;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(W / 2 - 300, y - 4, 600, 24);
    ctx.fillStyle = home.shirt;
    ctx.fillRect(W / 2 - 300, y + 20, split, 4);
    ctx.fillStyle = away.shirt;
    ctx.fillRect(W / 2 - 300 + split, y + 20, 600 - split, 4);
    pixelText(ctx, String(r[1]), W / 2 - 288, y, { unit: 2 });
    pixelText(ctx, String(r[2]), W / 2 + 288, y, { unit: 2, align: 'right' });
    pixelText(ctx, r[0], W / 2, y, { unit: 2, align: 'center', colour: '#9aa6c0' });
  });
  pixelText(ctx, `PLAYER OF THE MATCH: ${playerOfTheMatch(match)}`.toUpperCase(), W / 2, 604, { unit: 2, align: 'center', colour: '#ffe14a' });
  if (Math.floor(time * 2) % 2 === 0) pixelText(ctx, `R: REMATCH  ·  ENTER: MENU  ·  WHISTLE AT ${formatClock(match.clock)}`, W / 2, 640, { unit: 2, align: 'center' });
}

function playerOfTheMatch(match) {
  const tally = new Map();
  for (const g of match.scorers) if (!g.name.includes('o.g.')) tally.set(g.name, (tally.get(g.name) ?? 0) + 1);
  let best = null;
  for (const [name, n] of tally) if (!best || n > best[1]) best = [name, n];
  if (best) return `${best[0]} (${best[1]} goal${best[1] > 1 ? 's' : ''})`;
  const side = match.stats[0].saves >= match.stats[1].saves ? 0 : 1;
  return `${match.teams[side].players[0].name} (${match.stats[side].saves} saves)`;
}

void textWidth;
