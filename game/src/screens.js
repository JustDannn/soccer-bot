// Shared 8-bit widgets for the screens around a match (a pixel shirt, buttons, the controls card)
// and the full-time report with the stats sheet.
import { formatClock, panel } from './hud.js';
import { pixelText, textWidth } from './pixel-font.js';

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

export function inside(m, r) {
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

export function button(ctx, b, text, fill, colour = '#ffffff') {
  panel(ctx, b.x, b.y, b.w, b.h, fill);
  pixelText(ctx, text, b.x + b.w / 2, b.y + b.h / 2 - 7, { unit: 2, colour, align: 'center' });
}

export function drawControls(ctx, x, y, w) {
  const rows = [
    ['WASD/ARROWS', 'RUN', 'SHIFT', 'SPRINT'],
    ['MOUSE', 'AIM', 'LEFT CLICK', 'PASS (HOLD)'],
    ['RIGHT CLICK', 'LOFTED BALL', 'SPACE', 'SHOOT (HOLD)'],
    ['E', 'THROUGH BALL', 'CLICK NO BALL', 'SLIDE TACKLE'],
    ['Q / TAB', 'SWITCH PLAYER', 'HOLD SPACE', 'TEAM PRESS'],
    ['1/2/3', 'TACTIC', 'P / ESC', 'TEAM TALK'],
    ['H', 'HIDE MAP', 'N · G', 'SOUND · LOOK'],
  ];
  panel(ctx, x, y, w, rows.length * 28 + 24);
  rows.forEach((r, i) => {
    const yy = y + 16 + i * 28;
    pixelText(ctx, r[0], x + 16, yy, { unit: 2, colour: '#ffe14a' });
    pixelText(ctx, r[1], x + 168, yy, { unit: 2 });
    pixelText(ctx, r[2], x + w / 2 + 8, yy, { unit: 2, colour: '#ffe14a' });
    pixelText(ctx, r[3], x + w / 2 + 176, yy, { unit: 2 });
  });
}

/** The full-time report: result, scorers, the stats sheet and the player of the match. */
export function drawFullTime(ctx, match, time) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const [home, away] = match.teams.map((t) => t.club);
  ctx.fillStyle = 'rgba(4,8,18,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 368, 40, 736, 656);
  pixelText(ctx, 'FULL TIME', W / 2, 60, { unit: 6, align: 'center', colour: '#ffe14a', shadow: '#c8202f' });
  if (match.occasion) pixelText(ctx, match.occasion, W / 2, 108, { unit: 2, align: 'center', colour: '#7fe7ff' });
  drawKit(ctx, home, W / 2 - 248, 176, 5);
  drawKit(ctx, away, W / 2 + 248, 176, 5);
  pixelText(ctx, `${match.score[0]}-${match.score[1]}`, W / 2, 140, { unit: 10, align: 'center', shadow: '#000' });
  pixelText(ctx, home.name.toUpperCase(), W / 2 - 248, 232, { unit: 2, align: 'center' });
  pixelText(ctx, away.name.toUpperCase(), W / 2 + 248, 232, { unit: 2, align: 'center' });
  for (const side of [0, 1]) {
    const goals = match.scorers.filter((g) => g.side === side).map((g) => `* ${g.name} ${g.minute}'`.toUpperCase());
    goals.slice(0, 3).forEach((t, i) => pixelText(ctx, t, W / 2 + (side === 0 ? -248 : 248), 256 + i * 20, { unit: 2, align: 'center', colour: '#c9d2e6' }));
  }
  const s = match.stats;
  const poss = s[0].possession + s[1].possession || 1;
  const rows = [
    ['POSSESSION', `${Math.round((s[0].possession / poss) * 100)}%`, `${Math.round((s[1].possession / poss) * 100)}%`, s[0].possession / poss],
    ['SHOTS', s[0].shots, s[1].shots],
    ['ON TARGET', s[0].onTarget, s[1].onTarget],
    ['PASSES', `${s[0].passesDone}/${s[0].passes}`, `${s[1].passesDone}/${s[1].passes}`, (s[0].passesDone + 1) / (s[0].passesDone + s[1].passesDone + 2)],
    ['TACKLES WON', s[0].tacklesWon, s[1].tacklesWon],
    ['FOULS', s[0].fouls ?? 0, s[1].fouls ?? 0],
    ['CARDS', cardsOf(match, 0), cardsOf(match, 1)],
    ['OFFSIDES', s[0].offsides ?? 0, s[1].offsides ?? 0],
    ['SAVES', s[0].saves, s[1].saves],
  ];
  rows.forEach((r, i) => {
    const y = 330 + i * 28;
    const a = Number.parseFloat(r[1]);
    const b = Number.parseFloat(r[2]);
    const share = r[3] ?? (a + b > 0 ? a / (a + b) : 0.5);
    const split = Math.round((600 * share) / 4) * 4;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(W / 2 - 300, y - 4, 600, 20);
    // a thick split bar in the two clubs' colours, so the sheet reads as a chart at a glance
    ctx.fillStyle = home.shirt;
    ctx.fillRect(W / 2 - 300, y + 16, split - 4, 6);
    ctx.fillStyle = away.shirt;
    ctx.fillRect(W / 2 - 300 + split, y + 16, 600 - split, 6);
    pixelText(ctx, String(r[1]), W / 2 - 288, y, { unit: 2 });
    pixelText(ctx, String(r[2]), W / 2 + 288, y, { unit: 2, align: 'right' });
    pixelText(ctx, r[0], W / 2, y, { unit: 2, align: 'center', colour: '#9aa6c0' });
  });
  pixelText(ctx, `PLAYER OF THE MATCH: ${playerOfTheMatch(match)}`.toUpperCase(), W / 2, 618, { unit: 2, align: 'center', colour: '#ffe14a' });
  const next = match.competition ? `ENTER: BACK TO THE ${match.competition === 'cup' ? 'CUP' : 'CLUB'}` : 'R: REMATCH  ·  ENTER: MENU';
  if (Math.floor(time * 2) % 2 === 0) pixelText(ctx, `${next}  ·  WHISTLE AT ${formatClock(match.clock)}`, W / 2, 652, { unit: 2, align: 'center' });
}

/** Cards shown to a side, as a number for the stats sheet (a red counts as two). */
function cardsOf(match, side) {
  return match.cards.filter((c) => c.side === side).reduce((n, c) => n + (c.colour === 'red' ? 2 : 1), 0);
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
