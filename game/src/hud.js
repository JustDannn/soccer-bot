// Everything drawn over the pitch: the broadcast scoreboard and clock, possession bar, the radar
// map of the whole pitch, the power meter while a kick charges, the commentary line, and the
// goal and half-time banners.
import { PITCH } from './pitch.js';
import { TACTICS } from './team-ai.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function panel(ctx, x, y, w, h, fill = 'rgba(8,12,24,0.82)') {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function drawScoreboard(ctx, match) {
  const [home, away] = match.teams.map((t) => t.club);
  const x = 24;
  const y = 20;
  panel(ctx, x, y, 372, 46);
  // club colour chips
  for (const [i, club] of [[0, home], [1, away]]) {
    const cx = x + (i === 0 ? 10 : 214);
    ctx.fillStyle = club.shirt;
    ctx.fillRect(cx, y + 9, 10, 28);
    ctx.fillStyle = club.trim;
    ctx.fillRect(cx, y + 31, 10, 6);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(club.short, cx + 18, y + 24);
  }
  ctx.fillStyle = '#f5f1e6';
  ctx.fillRect(x + 92, y + 6, 110, 34);
  ctx.fillStyle = '#10131c';
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${match.score[0]}  -  ${match.score[1]}`, x + 147, y + 24);
  // clock
  panel(ctx, x + 300, y, 72, 46, '#c8202f');
  ctx.fillStyle = '#fff';
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillText(formatClock(match.clock), x + 336, y + 18);
  ctx.font = `bold 11px ${FONT}`;
  const tag = match.phase === 'fulltime' ? 'FULL TIME' : match.phase === 'halftime' ? 'HALF TIME' : match.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillText(tag, x + 336, y + 37);
  // possession bar
  const total = match.stats[0].possession + match.stats[1].possession || 1;
  const share = match.stats[0].possession / total;
  panel(ctx, x, y + 52, 372, 22);
  ctx.fillStyle = home.shirt;
  ctx.fillRect(x + 92, y + 59, 186 * share, 8);
  ctx.fillStyle = away.shirt;
  ctx.fillRect(x + 92 + 186 * share, y + 59, 186 * (1 - share), 8);
  ctx.fillStyle = '#cfd6e6';
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`POSS ${Math.round(share * 100)}%`, x + 10, y + 63);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round((1 - share) * 100)}%`, x + 362, y + 63);
}

/** A radar of the whole pitch, both goals and all 22 players. */
export function drawRadar(ctx, match, cam) {
  const w = 210;
  const h = (w * PITCH.width) / PITCH.length;
  const x = ctx.canvas.width / 2 - w / 2;
  const y = ctx.canvas.height - h - 18;
  panel(ctx, x - 6, y - 6, w + 12, h + 12, 'rgba(8,12,24,0.7)');
  ctx.fillStyle = 'rgba(40,120,60,0.85)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  const sx = (px) => x + (px / PITCH.length) * w;
  const sy = (py) => y + h - (py / PITCH.width) * h;
  for (const gx of [0, PITCH.length]) {
    ctx.strokeRect(sx(gx === 0 ? 0 : PITCH.length - PITCH.boxDepth), sy(PITCH.width / 2 + PITCH.boxWidth / 2), (PITCH.boxDepth / PITCH.length) * w, (PITCH.boxWidth / PITCH.width) * h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(gx === 0 ? x - 3 : x + w, sy(PITCH.width / 2 + 3.66), 3, (7.32 / PITCH.width) * h);
  }
  // the part of the pitch the camera sees
  const l = cam.groundAt(0, cam.height * 0.75);
  const r = cam.groundAt(cam.width, cam.height * 0.75);
  if (l && r) {
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.strokeRect(sx(Math.max(0, l.x)), y, sx(Math.min(PITCH.length, r.x)) - sx(Math.max(0, l.x)), h);
  }
  for (const team of match.teams) {
    for (const p of team.players) {
      ctx.fillStyle = p.role === 'GK' ? team.club.keeper : team.club.shirt;
      ctx.strokeStyle = team.club.trim;
      ctx.beginPath();
      ctx.arc(sx(p.pos.x), sy(p.pos.y), team.controlled === p ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(sx(match.ball.pos.x), sy(match.ball.pos.y), 2.6, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCommentary(ctx, match) {
  const c = match.commentary;
  if (!c.text || c.time <= 0) return;
  const W = ctx.canvas.width;
  ctx.font = `italic bold 17px ${FONT}`;
  const tw = ctx.measureText(c.text).width + 40;
  const alpha = Math.min(1, c.time * 3);
  ctx.globalAlpha = alpha;
  panel(ctx, W - tw - 24, 20, tw, 34, c.big ? 'rgba(200,32,47,0.9)' : 'rgba(8,12,24,0.8)');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(c.text, W - tw - 4, 37);
  ctx.globalAlpha = 1;
}

/** The power meter beside the controlled player while a pass, lob or shot is charging. */
export function drawPower(ctx, match) {
  const team = match.teams.find((t) => t.human);
  if (!team) return;
  const me = team.controlled;
  const x = 24;
  const y = ctx.canvas.height - 92;
  panel(ctx, x, y, 270, 72);
  ctx.fillStyle = '#fff';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(me ? `${me.number}  ${me.name}` : '', x + 12, y + 16);
  ctx.font = `bold 10px ${FONT}`;
  ctx.fillStyle = '#9aa6c0';
  ctx.fillText('STAMINA', x + 12, y + 37);
  ctx.fillText(match.charge ? match.charge.kind.toUpperCase() + ' POWER' : team.pressCall ? 'TEAM PRESS ON' : 'POWER', x + 12, y + 57);
  const bar = (by, v, colour) => {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 100, by - 5, 156, 10);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 100, by - 5, 156 * Math.max(0, Math.min(1, v)), 10);
  };
  if (me) bar(y + 37, me.stamina, me.stamina > 0.5 ? '#5be37d' : me.stamina > 0.25 ? '#ffd23f' : '#ff5a4a');
  const tactic = TACTICS[team.tactic ?? 'balanced'];
  ctx.font = `bold 11px ${FONT}`;
  const label = `TACTIC  ${tactic.label}  (1 · 2 · 3)`;
  const tw = ctx.measureText(label).width + 16;
  panel(ctx, x + 270 - tw, y - 26, tw, 20, team.tactic === 'press' ? 'rgba(200,32,47,0.9)' : team.tactic === 'deep' ? 'rgba(40,90,190,0.9)' : 'rgba(8,12,24,0.82)');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 278 - tw, y - 16);
  const ch = match.charge;
  const power = ch ? Math.min(1, ch.t / (ch.kind === 'shot' ? 0.9 : 0.7)) : 0;
  bar(y + 57, team.pressCall ? 1 : power, team.pressCall ? '#7fe7ff' : power > 0.93 ? '#ff3b3b' : '#ff9d3b');
}

export function drawGoalBanner(ctx, match, time) {
  const g = match.goalInfo;
  if (!g) return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const t = match.phaseTime;
  const slide = Math.min(1, t * 3);
  const y = 140;
  ctx.save();
  ctx.translate((1 - slide) * -W, 0);
  ctx.fillStyle = g.club.shirt;
  ctx.globalAlpha = 0.93;
  ctx.fillRect(W * 0.18, y - 40, W * 0.64, 80);
  ctx.globalAlpha = 1;
  ctx.fillStyle = g.club.trim;
  ctx.fillRect(W * 0.18, y - 40, W * 0.64, 5);
  ctx.fillRect(W * 0.18, y + 35, W * 0.64, 5);
  ctx.fillStyle = g.club.trim;
  ctx.font = `900 italic 64px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const wobble = Math.sin(time * 14) * 2;
  ctx.fillText('GOAL!', W / 2 - 30, y + wobble);
  ctx.textAlign = 'left';
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText(`${g.name}  ${g.minute}'`, W / 2 - 10, y - 13);
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`${match.teams[0].club.short} ${match.score[0]} - ${match.score[1]} ${match.teams[1].club.short}`, W / 2 - 10, y + 17);
  ctx.restore();
}

export function drawHalfTime(ctx, match) {
  if (match.phase !== 'halftime') return;
  const W = ctx.canvas.width;
  panel(ctx, W / 2 - 200, 140, 400, 90);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText('HALF TIME', W / 2, 172);
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`${match.teams[0].club.name} ${match.score[0]} - ${match.score[1]} ${match.teams[1].club.name}`, W / 2, 206);
}
