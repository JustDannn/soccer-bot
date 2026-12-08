// The goalkeeper: shadows the ball along an arc in front of the goal, rushes out for loose balls in
// the box, reads a shot's line and dives across to it, and restarts play with a throw or a punt.
import { PITCH, MID_Y, POST_HALF, goalLineX, attackDir, inPenaltyBox } from './pitch.js';
import { passToMate, lobToPoint } from './kicks.js';

export function updateKeeper(match, gk, dt) {
  const ball = match.ball;
  const side = gk.team.side;
  const gx = goalLineX(side);
  const dir = attackDir(side);

  if (ball.owner === gk) {
    gk.holdTime = (gk.holdTime ?? 0) + dt;
    gk.steer({ x: 0, y: 0 }, dt);
    if (gk.holdTime > 1.3) distribute(match, gk);
    return;
  }
  gk.holdTime = 0;

  if (gk.dive) {
    gk.dive.t -= dt;
    gk.pos.x += gk.dive.dx * dt;
    gk.pos.y += gk.dive.dy * dt;
    if (gk.dive.t <= 0) {
      gk.dive = null;
      gk.stun = 0.45;
    }
    return;
  }

  // A shot heading for goal: where does it cross the line?
  if (!ball.owner && (ball.vel.x * -dir) > 6) {
    const t = (gx - ball.pos.x) / ball.vel.x;
    if (t > 0 && t < 1.6) {
      const yCross = ball.pos.y + ball.vel.y * t;
      if (Math.abs(yCross - MID_Y) < POST_HALF + 1.2) {
        const tx = gx + dir * 0.6;
        const dx = tx - gk.pos.x;
        const dy = yCross - gk.pos.y;
        const d = Math.hypot(dx, dy);
        const reach = 1.1 + gk.skill * 0.9;
        if (d > reach && t < 0.55 && gk.stun <= 0) {
          const diveSpeed = 6.5 + gk.skill * 2.5;
          gk.dive = { dx: (dx / d) * diveSpeed, dy: (dy / d) * diveSpeed, t: Math.min(0.45, d / diveSpeed) };
          gk.facing = { x: dir, y: 0 };
          return;
        }
        gk.runTo({ x: tx, y: yCross }, dt, true);
        return;
      }
    }
  }

  // A loose ball in our box that we reach first: come and claim it.
  const loose = !ball.owner && inPenaltyBox(side, ball.pos.x, ball.pos.y);
  if (loose) {
    const mine = Math.hypot(ball.pos.x - gk.pos.x, ball.pos.y - gk.pos.y);
    const theirs = Math.min(...match.opponentsOf(gk.team).players.map((o) => Math.hypot(ball.pos.x - o.pos.x, ball.pos.y - o.pos.y)));
    if (mine < theirs + 1.5) {
      gk.runTo(ball.restPoint(), dt, true);
      return;
    }
  }

  // Shadow the ball on an arc: further off the line when the ball is far away.
  const bx = ball.pos.x - gx;
  const by = ball.pos.y - MID_Y;
  const bd = Math.hypot(bx, by) || 1;
  const off = Math.max(0.8, Math.min(5, bd * 0.11));
  const target = { x: gx + (bx / bd) * off, y: MID_Y + (by / bd) * off };
  target.y = Math.max(MID_Y - POST_HALF - 0.5, Math.min(MID_Y + POST_HALF + 0.5, target.y));
  if (side === 0) target.x = Math.max(0.3, target.x);
  else target.x = Math.min(PITCH.length - 0.3, target.x);
  gk.runTo(target, dt, false);
  gk.faceToward(ball.pos);
}

function distribute(match, gk) {
  const mates = gk.team.players.filter((p) => p !== gk);
  const dir = attackDir(gk.team.side);
  let best = null;
  let bestScore = -1e9;
  for (const m of mates) {
    const near = Math.min(...match.opponentsOf(gk.team).players.map((o) => Math.hypot(o.pos.x - m.pos.x, o.pos.y - m.pos.y)));
    const d = Math.hypot(m.pos.x - gk.pos.x, m.pos.y - gk.pos.y);
    const score = Math.min(near, 10) - (d > 35 ? 4 : 0) + (m.role === 'DF' ? 1.5 : 0);
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (best && bestScore > 5) passToMate(match, gk, best, 0.2);
  else {
    const fw = mates.filter((m) => m.role === 'FW' || m.role === 'MF').sort((a, b) => dir * (b.pos.x - a.pos.x))[0];
    lobToPoint(match, gk, { x: fw.pos.x + dir * 4, y: fw.pos.y }, fw);
  }
}
