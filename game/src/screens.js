// The menus around a match: the title screen with club and match setup (drawn over a live
// computer-vs-computer match), the pause card, and the full-time report with the stats sheet.
import { CLUBS } from './clubs.js';
import { formatClock } from './hud.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
export const LENGTHS = [{ label: '2 min halves', seconds: 120 }, { label: '4 min halves', seconds: 240 }, { label: '6 min halves', seconds: 360 }];
export const LEVELS = [{ label: 'Amateur', value: 0.6 }, { label: 'Pro', value: 1 }, { label: 'Legend', value: 1.5 }];

function inside(m, r) {
  return m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h;
}

function card(ctx, x, y, w, h, fill = 'rgba(8,12,24,0.86)') {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

/** A big shirt in a club's colours, for the club cards. */
export function drawKit(ctx, club, cx, cy, size) {
  const s = size;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = club.shirt;
  ctx.beginPath();
  ctx.moveTo(-0.5 * s, -0.42 * s);
  ctx.lineTo(-0.18 * s, -0.55 * s);
  ctx.quadraticCurveTo(0, -0.42 * s, 0.18 * s, -0.55 * s);
  ctx.lineTo(0.5 * s, -0.42 * s);
  ctx.lineTo(0.72 * s, -0.1 * s);
  ctx.lineTo(0.48 * s, 0.02 * s);
  ctx.lineTo(0.4 * s, -0.12 * s);
  ctx.lineTo(0.4 * s, 0.5 * s);
  ctx.lineTo(-0.4 * s, 0.5 * s);
  ctx.lineTo(-0.4 * s, -0.12 * s);
  ctx.lineTo(-0.48 * s, 0.02 * s);
  ctx.lineTo(-0.72 * s, -0.1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = club.trim;
  ctx.lineWidth = s * 0.05;
  ctx.stroke();
  ctx.fillStyle = club.number;
  ctx.font = `bold ${s * 0.42}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('10', 0, 0.1 * s);
  ctx.restore();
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
    ctx.fillStyle = 'rgba(4,8,18,0.55)';
    ctx.fillRect(0, 0, W, H);
    // logo
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 italic 74px ${FONT}`;
    ctx.fillStyle = '#ffe14a';
    ctx.fillText('FLOODLIGHT', W / 2, 92);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('DERBY', W / 2, 160);
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillStyle = '#9fd3ff';
    ctx.fillText('ELEVEN-A-SIDE  ·  NIGHT FOOTBALL  ·  THE FLOODLIGHT LEAGUE', W / 2, 208);
    this.buttons = [];
    const clubCard = (club, x, label, idMinus, idPlus) => {
      card(ctx, x, 236, 300, 250);
      ctx.fillStyle = '#9aa6c0';
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(label, x + 150, 262);
      drawKit(ctx, club, x + 150, 340, 110 + Math.sin(time * 2) * 3);
      ctx.fillStyle = '#fff';
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText(club.name, x + 150, 432);
      ctx.fillStyle = '#9aa6c0';
      ctx.font = `14px ${FONT}`;
      ctx.fillText(club.city, x + 150, 458);
      for (const [id, bx, glyph] of [[idMinus, x + 14, '‹'], [idPlus, x + 252, '›']]) {
        this.buttons.push({ id, x: bx, y: 315, w: 34, h: 50 });
        card(ctx, bx, 315, 34, 50, 'rgba(255,255,255,0.12)');
        ctx.fillStyle = '#fff';
        ctx.font = `bold 34px ${FONT}`;
        ctx.fillText(glyph, bx + 17, 338);
      }
    };
    clubCard(CLUBS[this.home], W / 2 - 330, 'YOUR CLUB  (A / D)', 'home-', 'home+');
    clubCard(CLUBS[this.away], W / 2 + 30, 'OPPONENT  (W / S)', 'away-', 'away+');
    ctx.fillStyle = '#ffe14a';
    ctx.font = `900 italic 34px ${FONT}`;
    ctx.fillText('VS', W / 2, 365);
    const option = (id, x, text) => {
      this.buttons.push({ id, x, y: 510, w: 200, h: 40 });
      card(ctx, x, 510, 200, 40, 'rgba(255,255,255,0.12)');
      ctx.fillStyle = '#fff';
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText(text, x + 100, 530);
    };
    option('length', W / 2 - 330, LENGTHS[this.length].label);
    option('level', W / 2 - 100, `Level: ${LEVELS[this.level].label}`);
    this.buttons.push({ id: 'start', x: W / 2 + 130, y: 510, w: 200, h: 40 });
    card(ctx, W / 2 + 130, 510, 200, 40, `rgba(255,225,74,${0.8 + Math.sin(time * 4) * 0.2})`);
    ctx.fillStyle = '#10131c';
    ctx.font = `900 18px ${FONT}`;
    ctx.fillText('KICK OFF  ⏎', W / 2 + 230, 530);
    drawControls(ctx, W / 2 - 330, 566, 660);
  }
}

export function drawControls(ctx, x, y, w) {
  card(ctx, x, y, w, 140, 'rgba(8,12,24,0.8)');
  const rows = [
    ['WASD / Arrows', 'run', 'Shift', 'sprint (uses stamina)'],
    ['Mouse', 'aim on the grass', 'Left click', 'pass (hold to drive it)'],
    ['Right click', 'lofted ball to the cursor', 'Space', 'shoot (hold: power + height)'],
    ['E', 'through ball into space', 'Left click, no ball', 'tackle  ·  Q switch player'],
    ['Hold Space, no ball', 'team press', '1 · 2 · 3', 'high press · balanced · deep block'],
  ];
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  rows.forEach((r, i) => {
    const yy = y + 18 + i * 26;
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillStyle = '#ffe14a';
    ctx.fillText(r[0], x + 18, yy);
    ctx.fillText(r[2], x + w / 2 + 6, yy);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = '#e6ebf5';
    ctx.fillText(r[1], x + 168, yy);
    ctx.fillText(r[3], x + w / 2 + 164, yy);
  });
}

export function drawPause(ctx) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = 'rgba(4,8,18,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = `900 48px ${FONT}`;
  ctx.fillText('PAUSED', W / 2, 200);
  ctx.font = `16px ${FONT}`;
  ctx.fillText('P or Esc to play on  ·  M for the main menu', W / 2, 240);
  drawControls(ctx, W / 2 - 330, 290, 660);
}

/** The full-time report: result, scorers, the stats sheet and the player of the match. */
export function drawFullTime(ctx, match, time) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const [home, away] = match.teams.map((t) => t.club);
  ctx.fillStyle = 'rgba(4,8,18,0.62)';
  ctx.fillRect(0, 0, W, H);
  card(ctx, W / 2 - 360, 70, 720, 590);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe14a';
  ctx.font = `900 italic 40px ${FONT}`;
  ctx.fillText('FULL TIME', W / 2, 112);
  drawKit(ctx, home, W / 2 - 250, 190, 74);
  drawKit(ctx, away, W / 2 + 250, 190, 74);
  ctx.fillStyle = '#fff';
  ctx.font = `900 64px ${FONT}`;
  ctx.fillText(`${match.score[0]} - ${match.score[1]}`, W / 2, 190);
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText(home.name, W / 2 - 250, 252);
  ctx.fillText(away.name, W / 2 + 250, 252);
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = '#c9d2e6';
  for (const side of [0, 1]) {
    const goals = match.scorers.filter((g) => g.side === side).map((g) => `⚽ ${g.name} ${g.minute}'`);
    goals.slice(0, 4).forEach((t, i) => ctx.fillText(t, W / 2 + (side === 0 ? -250 : 250), 278 + i * 20));
  }
  const s = match.stats;
  const poss = s[0].possession + s[1].possession || 1;
  const rows = [
    ['Possession', `${Math.round((s[0].possession / poss) * 100)}%`, `${Math.round((s[1].possession / poss) * 100)}%`, s[0].possession / poss],
    ['Shots', s[0].shots, s[1].shots],
    ['On target', s[0].onTarget, s[1].onTarget],
    ['Passes completed', `${s[0].passesDone}/${s[0].passes}`, `${s[1].passesDone}/${s[1].passes}`, (s[0].passesDone + 1) / (s[0].passesDone + s[1].passesDone + 2)],
    ['Tackles won', s[0].tacklesWon, s[1].tacklesWon],
    ['Saves', s[0].saves, s[1].saves],
    ['Corners', s[0].corners, s[1].corners],
  ];
  rows.forEach((r, i) => {
    const y = 372 + i * 32;
    const a = Number.parseFloat(r[1]);
    const b = Number.parseFloat(r[2]);
    const share = r[3] ?? (a + b > 0 ? a / (a + b) : 0.5);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(W / 2 - 300, y - 12, 600, 24);
    ctx.fillStyle = home.shirt;
    ctx.fillRect(W / 2 - 300, y + 9, 600 * share, 3);
    ctx.fillStyle = away.shirt;
    ctx.fillRect(W / 2 - 300 + 600 * share, y + 9, 600 * (1 - share), 3);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(String(r[1]), W / 2 - 290, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(r[2]), W / 2 + 290, y);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9aa6c0';
    ctx.fillText(r[0], W / 2, y);
  });
  const motm = playerOfTheMatch(match);
  ctx.fillStyle = '#ffe14a';
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(`Player of the match: ${motm}`, W / 2, 610);
  ctx.fillStyle = `rgba(255,255,255,${0.6 + Math.sin(time * 4) * 0.3})`;
  ctx.font = `14px ${FONT}`;
  ctx.fillText(`R rematch  ·  Enter main menu  ·  final whistle at ${formatClock(match.clock)}`, W / 2, 640);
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
