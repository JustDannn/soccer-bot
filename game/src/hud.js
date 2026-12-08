// Everything drawn over the pitch, in the blocky 8-bit style: the scoreboard and clock,
// possession bar, the radar of the whole pitch, the stamina and power meters, the tactic chip,
// the commentary line, and the goal and half-time banners. All sizes sit on a 4-pixel grid.
import { PITCH } from './pitch.js';
import { TACTICS } from './team-ai.js';
import { pixelText, textWidth, fitText } from './pixel-font.js';

const INK = '#10131c';
const EDGE = '#3b4258';

/** A flat panel with a hard 4 px drop shadow and a 4 px rim. */
export function panel(ctx, x, y, w, h, fill = INK, rim = EDGE) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x + 4, y + 4, w, h);
  ctx.fillStyle = rim;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
}

/** A meter made of separate blocks, like an old arcade energy bar. */
export function blocks(ctx, x, y, n, value, colour, size = 12) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i < Math.round(value * n) ? colour : 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + i * (size + 4), y, size, 12);
  }
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function drawScoreboard(ctx, match) {
  const [home, away] = match.teams.map((t) => t.club);
  const x = 20;
  const y = 16;
  panel(ctx, x, y, 456, 60);
  for (const [i, club] of [[0, home], [1, away]]) {
    const cx = i === 0 ? x + 12 : x + 236;
    ctx.fillStyle = club.shirt;
    ctx.fillRect(cx, y + 12, 12, 36);
    ctx.fillStyle = club.trim;
    ctx.fillRect(cx, y + 40, 12, 8);
    pixelText(ctx, club.short, cx + 20, y + 16, { unit: 4, shadow: '#000' });
  }
  ctx.fillStyle = '#f5f1e6';
  ctx.fillRect(x + 116, y + 8, 108, 44);
  pixelText(ctx, `${match.score[0]}-${match.score[1]}`, x + 170, y + 16, { unit: 4, colour: INK, align: 'center' });
  ctx.fillStyle = '#c8202f';
  ctx.fillRect(x + 336, y + 4, 116, 52);
  pixelText(ctx, formatClock(match.clock), x + 394, y + 10, { unit: 3, align: 'center', shadow: '#5a0b12' });
  const tag = match.phase === 'fulltime' ? 'FULL TIME' : match.phase === 'halftime' ? 'HALF TIME' : match.half === 1 ? '1ST HALF' : '2ND HALF';
  pixelText(ctx, tag, x + 394, y + 38, { unit: 2, align: 'center' });
  // possession bar
  const total = match.stats[0].possession + match.stats[1].possession || 1;
  const share = match.stats[0].possession / total;
  panel(ctx, x, y + 64, 456, 32);
  pixelText(ctx, `${Math.round(share * 100)}%`, x + 12, y + 74, { unit: 2 });
  pixelText(ctx, `${Math.round((1 - share) * 100)}%`, x + 444, y + 74, { unit: 2, align: 'right' });
  const bx = x + 72;
  const bw = 312;
  const split = Math.round((bw * share) / 4) * 4;
  ctx.fillStyle = home.shirt;
  ctx.fillRect(bx, y + 76, split, 8);
  ctx.fillStyle = away.shirt;
  ctx.fillRect(bx + split, y + 76, bw - split, 8);
}

/** Player preferences for the HUD: H hides the radar (main.js keeps it between visits). */
export const HUD_PREFS = { radar: true };

/**
 * A small radar of the whole pitch, both goals and all 22 players, tucked in the bottom-right
 * corner; it fades to a ghost whenever the ball or your player runs underneath it.
 */
export function drawRadar(ctx, match, cam) {
  if (!HUD_PREFS.radar) return;
  const w = 160;
  const h = 104;
  const x = ctx.canvas.width - w - 32;
  const y = ctx.canvas.height - h - 28;
  const human = match.teams.find((t) => t.human)?.controlled;
  const under = [match.ball.pos, human?.pos].some((q) => {
    if (!q) return false;
    const p = cam.project(q.x, q.y, 0);
    return p.x > x - 60 && p.x < x + w + 40 && p.y > y - 80 && p.y < y + h + 40;
  });
  ctx.save();
  ctx.globalAlpha = under ? 0.25 : 0.9;
  panel(ctx, x - 8, y - 8, w + 16, h + 16, '#1d5a2c');
  ctx.fillStyle = '#287a36';
  for (let i = 0; i < 8; i += 2) ctx.fillRect(x + (i * w) / 8, y, w / 8, h);
  ctx.fillStyle = '#f8faf0';
  ctx.fillRect(x + w / 2 - 2, y, 4, h);
  const sx = (px) => x + Math.round(((px / PITCH.length) * w) / 4) * 4;
  const sy = (py) => y + h - Math.round(((py / PITCH.width) * h) / 4) * 4;
  for (const right of [false, true]) {
    const bx = right ? x + w - 28 : x;
    ctx.strokeStyle = '#f8faf0';
    ctx.lineWidth = 4;
    ctx.strokeRect(bx + 2, y + 22, 26, h - 44);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(right ? x + w : x - 8, y + h / 2 - 8, 8, 16);
  }
  const l = cam.groundAt(0, cam.height * 0.75);
  const r = cam.groundAt(cam.width, cam.height * 0.75);
  if (l && r) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(sx(Math.max(0, l.x)), y + 2, sx(Math.min(PITCH.length, r.x)) - sx(Math.max(0, l.x)), h - 4);
  }
  for (const team of match.teams) {
    for (const p of team.players) {
      const big = team.controlled === p;
      const s = big ? 8 : 4;
      ctx.fillStyle = team.club.trim;
      ctx.fillRect(sx(p.pos.x) - s / 2 - 2, sy(p.pos.y) - s / 2 - 2, s + 4, s + 4);
      ctx.fillStyle = p.role === 'GK' ? team.club.keeper : team.club.shirt;
      ctx.fillRect(sx(p.pos.x) - s / 2, sy(p.pos.y) - s / 2, s, s);
    }
  }
  ctx.fillStyle = '#ffe14a';
  ctx.fillRect(sx(match.ball.pos.x) - 4, sy(match.ball.pos.y) - 4, 8, 8);
  ctx.restore();
}

export function drawCommentary(ctx, match) {
  const c = match.commentary;
  if (!c.text || c.time <= 0) return;
  const W = ctx.canvas.width;
  const text = fitText(c.text.toUpperCase(), 2, 700);
  const tw = textWidth(text, 2) + 32;
  const x = Math.round((W - tw - 20) / 4) * 4;
  panel(ctx, x, 16, tw, 40, c.big ? '#c8202f' : INK, c.big ? '#ff6b4a' : EDGE);
  pixelText(ctx, text, x + 16, 30, { unit: 2, shadow: '#000' });
}

/** The controlled player's card: name, stamina blocks, kick power or team press, tactic. */
export function drawPower(ctx, match) {
  const team = match.teams.find((t) => t.human);
  if (!team) return;
  const me = team.controlled;
  const x = 20;
  const y = ctx.canvas.height - 108;
  panel(ctx, x, y, 300, 88);
  if (me) {
    pixelText(ctx, fitText(`${me.number} ${me.name}`.toUpperCase(), 3, 220), x + 16, y + 14, { unit: 3, shadow: '#000' });
    pixelText(ctx, me.position, x + 284, y + 18, { unit: 2, align: 'right', colour: '#7fe7ff' });
  }
  pixelText(ctx, 'STAMINA', x + 16, y + 44, { unit: 2, colour: '#9aa6c0' });
  const ch = match.charge;
  const power = ch ? Math.min(1, ch.t / (ch.kind === 'shot' ? 0.9 : 0.7)) : 0;
  pixelText(ctx, ch ? ch.kind.toUpperCase() : team.pressCall ? 'PRESS!' : 'POWER', x + 16, y + 64, { unit: 2, colour: '#9aa6c0' });
  if (me) blocks(ctx, x + 124, y + 44, 10, me.stamina, me.stamina > 0.5 ? '#5be37d' : me.stamina > 0.25 ? '#ffd23f' : '#ff5f52');
  blocks(ctx, x + 124, y + 64, 10, team.pressCall ? 1 : power, team.pressCall ? '#7fe7ff' : power > 0.93 ? '#ff5f52' : '#ffcf5a');
  const tactic = TACTICS[team.tactic ?? 'balanced'];
  const label = `TACTIC: ${tactic.label}`;
  const fill = team.tactic === 'press' ? '#c8202f' : team.tactic === 'deep' ? '#1d2b53' : INK;
  const chipW = textWidth(label, 2) + 32;
  panel(ctx, x, y - 40, chipW, 36, fill);
  pixelText(ctx, label, x + 16, y - 28, { unit: 2, shadow: '#000' });
  // defending: remind the player how to change man
  const holder = match.ball.owner ?? match.ball.lastTouch;
  if (holder && holder.team !== team) {
    panel(ctx, x + chipW + 8, y - 40, 176, 36, team.switchFlash > 0 ? '#7fe7ff' : INK);
    pixelText(ctx, 'Q/TAB SWITCH', x + chipW + 24, y - 28, { unit: 2, colour: team.switchFlash > 0 ? '#10131c' : '#7fe7ff' });
  }
}

export function drawGoalBanner(ctx, match, time) {
  const g = match.goalInfo;
  if (!g) return;
  const W = ctx.canvas.width;
  const slide = Math.min(1, match.phaseTime * 3);
  const y = 112;
  const w = 768;
  const x = Math.round(((W - w) / 2 - (1 - slide) * W) / 4) * 4;
  panel(ctx, x, y, w, 96, g.club.shirt, g.club.trim);
  const blink = Math.floor(time * 4) % 2 === 0;
  pixelText(ctx, 'GOAL!', x + 28, y + 16, { unit: 9, colour: blink ? g.club.trim : '#c8202f', shadow: 'rgba(0,0,0,0.35)' });
  pixelText(ctx, fitText(`${g.name} ${g.minute}'`.toUpperCase(), 4, 380), x + 372, y + 18, { unit: 4, colour: g.club.trim });
  pixelText(ctx, `${match.teams[0].club.short} ${match.score[0]}-${match.score[1]} ${match.teams[1].club.short}`, x + 372, y + 58, { unit: 3, colour: g.club.trim });
}

export function drawHalfTime(ctx, match) {
  if (match.phase !== 'halftime') return;
  const W = ctx.canvas.width;
  panel(ctx, W / 2 - 280, 140, 560, 112);
  pixelText(ctx, 'HALF TIME', W / 2, 160, { unit: 5, align: 'center', colour: '#ffe14a', shadow: '#000' });
  pixelText(ctx, `${match.teams[0].club.short} ${match.score[0]} - ${match.score[1]} ${match.teams[1].club.short}`, W / 2, 210, { unit: 3, align: 'center' });
}

/** The controlled player's name over their head, for the retro view. */
export function drawNameTag(ctx, cam, p) {
  const c = cam.project(p.pos.x, p.pos.y, 0);
  const x = Math.round(c.x / 4) * 4;
  const y = Math.round(c.y / 4) * 4 - 96;
  pixelText(ctx, `${p.number} ${p.name}`.toUpperCase(), x, y, { unit: 2, align: 'center', shadow: '#000' });
}

/** The referee's calls: a big card for a booking, the flag for offside, the spot for a penalty. */
export function drawCallBanner(ctx, match, time) {
  const W = ctx.canvas.width;
  const c = match.cardShown;
  const s = match.stoppage;
  const r = match.phase === 'restart' && match.restart?.type === 'penalty';
  if (!c && !(s && s.kind === 'offside') && !r) {
    const sub = match.subShown;
    if (!sub) return;
    const sx = W / 2 - 260;
    panel(ctx, sx, 112, 520, 88);
    pixelText(ctx, `SUBSTITUTION · ${sub.club.short}`, sx + 20, 124, { unit: 2, colour: '#9aa6c0' });
    ctx.fillStyle = '#5be37d';
    ctx.fillRect(sx + 20, 152, 12, 12);
    pixelText(ctx, fitText(`${sub.on.number} ${sub.on.name}`.toUpperCase(), 3, 200), sx + 40, 148, { unit: 3 });
    ctx.fillStyle = '#ff5f52';
    ctx.fillRect(sx + 268, 152, 12, 12);
    pixelText(ctx, fitText(`${sub.off.number} ${sub.off.name}`.toUpperCase(), 3, 200), sx + 288, 148, { unit: 3, colour: '#9aa6c0' });
    return;
  }
  const x = W / 2 - 300;
  const y = 112;
  if (c) {
    panel(ctx, x, y, 600, 112);
    const colour = c.colour === 'red' ? '#c8202f' : '#ffe14a';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x + 32, y + 20, 56, 80);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 24, y + 12, 56, 80);
    if (c.second) { ctx.fillStyle = '#ffe14a'; ctx.fillRect(x + 12, y + 20, 40, 64); ctx.fillStyle = colour; ctx.fillRect(x + 24, y + 12, 56, 80); }
    pixelText(ctx, c.colour === 'red' ? (c.second ? 'SECOND YELLOW' : 'RED CARD') : 'YELLOW CARD', x + 112, y + 18, { unit: 5, colour, shadow: '#000' });
    pixelText(ctx, fitText(`${c.number} ${c.name} · ${c.club.short}`.toUpperCase(), 3, 470), x + 112, y + 70, { unit: 3 });
    return;
  }
  if (r) {
    panel(ctx, x, y, 600, 88, '#c8202f', '#ffe14a');
    pixelText(ctx, 'PENALTY!', W / 2, y + 22, { unit: 7, align: 'center', colour: '#ffffff', shadow: '#5a0b12' });
    return;
  }
  panel(ctx, x, y, 600, 88);
  // the assistant's flag
  ctx.fillStyle = '#c9ccd3';
  ctx.fillRect(x + 36, y + 16, 6, 60);
  ctx.fillStyle = '#ff5f52';
  ctx.fillRect(x + 42, y + 16, 40, 28);
  ctx.fillStyle = '#ffe14a';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) ctx.fillRect(x + 42 + i * 10, y + 16 + j * 9, 10, 9);
  pixelText(ctx, 'OFFSIDE', x + 110, y + 14, { unit: 6, colour: '#ffe14a', shadow: '#000' });
  pixelText(ctx, fitText(`${s.player.number} ${s.player.name}`.toUpperCase(), 2, 300), x + 110, y + 64, { unit: 2, colour: '#c9d2e6' });
  void time;
}

/** The replay tag: a blinking red dot, the label, and the way to skip it. */
export function drawReplayTag(ctx, match, time) {
  const r = match.replay;
  if (!r) return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, H - 40, W, 40);
  panel(ctx, W - 300, 76, 280, 48, '#10131c', '#ff5f52');
  if (Math.floor(time * 2) % 2 === 0) { ctx.fillStyle = '#ff5f52'; ctx.fillRect(W - 280, 92, 16, 16); }
  pixelText(ctx, r.label, W - 252, 90, { unit: 3 });
  pixelText(ctx, `${Math.round(r.speed * 100)}% SPEED  ·  SPACE, ENTER OR CLICK: SKIP`, W / 2, H - 27, { unit: 2, align: 'center', colour: '#c9d2e6' });
}

/** A small "Q" over the player that Q / Tab would switch to. */
export function drawSwitchTag(ctx, cam, p) {
  const c = cam.project(p.pos.x, p.pos.y, 0);
  const x = Math.round(c.x / 4) * 4 + 36;
  const y = Math.round(c.y / 4) * 4 - 12;
  ctx.fillStyle = '#10131c';
  ctx.fillRect(x - 10, y - 4, 20, 22);
  pixelText(ctx, 'Q', x + 1, y, { unit: 2, align: 'center', colour: '#7fe7ff' });
}
