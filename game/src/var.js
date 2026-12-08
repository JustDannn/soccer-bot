// The video assistant referee. When a goal comes from a pass to a player who was level-ish with
// the last defender (too tight for the assistant's eye), the goal is checked: the build-up replays
// under VAR CHECK with the offside line drawn across the pitch, then GOAL STANDS or NO GOAL. Now
// and then a goal is checked for a foul in the build-up too, and stands.
import { PITCH } from './pitch.js';
import { panel } from './hud.js';
import { pixelText } from './pixel-font.js';
import { clip, startReplay } from './replay.js';

/** Decides at the goal whether VAR looks at it, and what it will find. */
export function considerVar(match, scorer, side) {
  const a = match.lastAttack;
  if (a && scorer && a.player === scorer && a.side === side && a.margin > -1.2) {
    return { reason: 'POSSIBLE OFFSIDE', overturn: a.margin > 0, lineX: a.lineX, margin: a.margin, spot: { x: scorer.pos.x, y: scorer.pos.y }, t: 0 };
  }
  if (match.rng() < 0.15) return { reason: 'POSSIBLE FOUL', overturn: false, lineX: null, t: 0 };
  return null;
}

/**
 * Runs the check once the celebration has had its moment; returns 'wait' while it runs, then
 * 'stands' or 'overturned' once (the match acts on it).
 */
export function updateVar(match, dt) {
  const v = match.var;
  if (!v.started) {
    v.started = true;
    startReplay(match, v.frames ?? clip(match, 4), { speed: 0.5, label: 'VAR CHECK' });
    match.commentary.say(`VAR is checking the goal: ${v.reason.toLowerCase()}.`, 4);
  }
  if (match.replay) return 'wait';
  v.t += dt;
  if (v.t < 1.8) return 'wait';
  return v.overturn ? 'overturned' : 'stands';
}

/** The VAR panel while the check runs, then the decision. */
export function drawVarOverlay(ctx, match, time) {
  const v = match.var;
  if (!v || !v.started) return;
  const W = ctx.canvas.width;
  const x = W / 2 - 320;
  const y = 112;
  if (match.replay) {
    panel(ctx, x, y, 640, 76, '#10131c', '#7fe7ff');
    ctx.fillStyle = '#7fe7ff';
    ctx.fillRect(x + 20, y + 16, 104, 44);
    pixelText(ctx, 'VAR', x + 72, y + 22, { unit: 5, align: 'center', colour: '#10131c' });
    const dots = '.'.repeat(1 + (Math.floor(time * 3) % 3));
    pixelText(ctx, `CHECKING${dots}`, x + 148, y + 14, { unit: 3, colour: '#ffffff' });
    pixelText(ctx, v.reason, x + 148, y + 46, { unit: 2, colour: '#7fe7ff' });
    return;
  }
  const no = v.overturn;
  panel(ctx, x, y, 640, 96, no ? '#c8202f' : '#1d5a2c', '#ffffff');
  pixelText(ctx, no ? 'NO GOAL' : 'GOAL STANDS', W / 2, y + 16, { unit: 7, align: 'center', colour: '#ffffff', shadow: '#000' });
  pixelText(ctx, no ? `OFFSIDE BY ${Math.max(0.1, v.margin).toFixed(1)} M` : 'CHECK COMPLETE', W / 2, y + 70, { unit: 2, align: 'center', colour: '#ffe14a' });
}

/** The offside line across the pitch, drawn on the grass during the VAR replay. */
export function drawVarLine(ctx, cam, match) {
  const v = match.var;
  if (!v || v.lineX == null || !match.replay) return;
  ctx.strokeStyle = '#7fe7ff';
  ctx.lineWidth = ctx.minLine ?? 2;
  ctx.beginPath();
  const a = cam.project(v.lineX, -1, 0);
  const b = cam.project(v.lineX, PITCH.width + 1, 0);
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}
