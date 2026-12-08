// Team play for every player the human does not control: the formation's shape slides with the ball,
// one presser and one cover man out of possession, support angles and forward runs in possession,
// and the carrier's choice between a shot, a pass (ground or lofted) and a dribble.
import { PITCH, MID_Y, POST_HALF, goalLineX, attackDir, teamToPitch, pitchToTeamU } from './pitch.js';
import { passToMate, lobToPoint, shoot, pressureOn } from './kicks.js';
import { updateKeeper } from './keeper.js';
import { slotSpot, ZONES } from './positions.js';
import { isOffside, offsideLineU } from './offside.js';
import { judgeTackle } from './referee.js';

/** Where a player should stand when not involved, given the ball and who has it. */
export const TACTICS = {
  press: { label: 'HIGH PRESS', push: 0.07, gap: 2.5, pressAll: true },
  balanced: { label: 'BALANCED', push: 0, gap: 7, pressAll: false },
  deep: { label: 'DEEP BLOCK', push: -0.08, gap: 5, pressAll: false },
};

/** The manager's team instructions, each -1, 0 or +1: defensive line, width, tempo, passing (short to direct). */
export const DEFAULT_ORDERS = { line: 0, width: 0, tempo: 0, passing: 0 };
const LINE_STEP = 0.08;
const BLOCK = 0.22;

/** Where a player should stand when not involved: their formation spot, bent by their position's zone, the ball, the tactic and the orders. */
export function formationPoint(team, player, ball, inPossession) {
  const [u0, v0w, position] = slotSpot(team, player.slot);
  const zone = ZONES[position] ?? ZONES.CM;
  const orders = team.orders ?? DEFAULT_ORDERS;
  const v0 = 0.5 + (v0w - 0.5) * (1 + 0.18 * orders.width * (inPossession ? 1 : 0.5));
  const side = team.side;
  const tactic = TACTICS[team.tactic ?? 'balanced'];
  const ballU = pitchToTeamU(side, ball.pos.x);
  const ballV = ball.pos.y / PITCH.width;
  let u = inPossession ? u0 + (ballU - 0.35) * 0.6 + 0.1 + tactic.push * 0.5 + zone.push : u0 + (ballU - 0.5) * 0.5 - 0.04 + tactic.push - zone.drop;
  if (player.role !== 'GK' && player.role !== 'FW') u += orders.line * 0.05;
  // without the ball the back line holds a real line (not camped on the six-yard box), so forwards can be caught offside
  if (!inPossession && ballU > 0.3) u += player.role === 'DF' ? LINE_STEP : player.role === 'MF' ? LINE_STEP / 2 : 0;
  // a compact block: the back line never sits more than BLOCK behind the ball, so runners can be caught offside
  if (!inPossession && player.role === 'DF') u = Math.max(u, ballU - BLOCK);
  if (player.slot === 0) u = u0;
  u = Math.max(0.05, Math.min(0.9, u));
  const v = v0 + (ballV - v0) * (inPossession ? (zone.wide ? 0.15 : 0.18) : 0.3);
  return teamToPitch(side, u, v);
}

function nearestTo(players, x, y, skip = null) {
  let best = null;
  let bd = 1e9;
  for (const p of players) {
    if (p === skip || p.role === 'GK') continue;
    const d = Math.hypot(p.pos.x - x, p.pos.y - y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** The point on the ball's path nearest a player: where a receiver meets a pass. */
function meetPoint(ball, p) {
  const rest = ball.restPoint();
  const ax = ball.pos.x;
  const ay = ball.pos.y;
  const dx = rest.x - ax;
  const dy = rest.y - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 0.01) return rest;
  let t = ((p.pos.x - ax) * dx + (p.pos.y - ay) * dy) / len2;
  t = Math.max(0.15, Math.min(1, t));
  return { x: ax + dx * t, y: ay + dy * t };
}

export function updateTeamAI(match, team, dt) {
  const ball = match.ball;
  const owner = ball.owner;
  const inPossession = owner && owner.team === team;
  const look = owner ? { x: owner.pos.x + owner.vel.x * 0.3, y: owner.pos.y + owner.vel.y * 0.3 } : ball.restPoint();
  const chaseFrom = owner ? look : { x: ball.pos.x + ball.vel.x * 0.35, y: ball.pos.y + ball.vel.y * 0.35 };
  const human = team.controlled;
  const chaser = nearestTo(team.players, chaseFrom.x, chaseFrom.y, human);
  const humanIsNearest = human && chaser && Math.hypot(human.pos.x - chaseFrom.x, human.pos.y - chaseFrom.y) < Math.hypot(chaser.pos.x - chaseFrom.x, chaser.pos.y - chaseFrom.y);
  const cover = nearestTo(team.players, chaseFrom.x, chaseFrom.y, chaser);
  const tactic = TACTICS[team.tactic ?? 'balanced'];
  const ballInOurHalf = pitchToTeamU(team.side, ball.pos.x) < 0.5;
  const press = team.pressCall || tactic.pressAll;
  const pressing = (press || !human || !humanIsNearest) && (team.tactic !== 'deep' || ballInOurHalf || !human);

  for (const p of team.players) {
    if (p === human) continue;
    if (p.role === 'GK') {
      updateKeeper(match, p, dt);
      continue;
    }
    if (owner === p) {
      carrierDecision(match, p, dt);
      continue;
    }
    if (match.receiver === p && !owner) {
      p.runTo(meetPoint(ball, p), dt, true);
      p.faceToward(ball.pos);
      continue;
    }
    if (!inPossession) {
      if (p === chaser && pressing) {
        if (p.slide > 0 || (owner && p.stun <= 0 && slideChance(match, p, owner, dt))) {
          slideIn(match, p, owner, dt);
          continue;
        }
        const sprint = p.stamina > 0.22 && Math.hypot(look.x - p.pos.x, look.y - p.pos.y) < 16;
        p.runTo(owner ? look : chaseFrom, dt, sprint);
        if (owner) tryTackle(match, p, owner, dt);
        continue;
      }
      if (p === cover) {
        const g = { x: goalLineX(team.side), y: MID_Y };
        const dx = g.x - look.x;
        const dy = g.y - look.y;
        const d = Math.hypot(dx, dy) || 1;
        const gap = team.pressCall ? 2.5 : tactic.gap;
        p.runTo({ x: look.x + (dx / d) * gap, y: look.y + (dy / d) * gap }, dt, press && p.stamina > 0.3);
        if (owner && press) tryTackle(match, p, owner, dt);
        continue;
      }
    }
    const spot = formationPoint(team, p, ball, inPossession);
    if (inPossession && owner) supportRun(team, p, owner, spot);
    p.runTo(spot, dt, false);
    if (Math.hypot(p.vel.x, p.vel.y) < 0.5) p.faceToward(ball.pos);
  }
}

/** A chaser within two strides of the carrier sometimes goes to ground: more often when beaten. */
function slideChance(match, p, carrier, dt) {
  const d = Math.hypot(carrier.pos.x - p.pos.x, carrier.pos.y - p.pos.y);
  if (d > 2.6 || d < 1.2) return false;
  const behind = (p.pos.x - carrier.pos.x) * carrier.facing.x + (p.pos.y - carrier.pos.y) * carrier.facing.y < 0;
  return match.rng() < (behind ? 0.9 : 0.35) * dt;
}

/** The slide: the tackler skids along the grass toward the ball, and tackles if he reaches it. */
function slideIn(match, p, carrier, dt) {
  if (p.slide <= 0) {
    p.slide = 0.55;
    p.slideDone = false;
    const tx = match.ball.pos.x - p.pos.x;
    const ty = match.ball.pos.y - p.pos.y;
    const tl = Math.hypot(tx, ty) || 1;
    p.vel = { x: (tx / tl) * 8, y: (ty / tl) * 8 };
    p.facing = { x: tx / tl, y: ty / tl };
  }
  p.slide -= dt;
  p.vel.x *= Math.exp(-dt * 2.2);
  p.vel.y *= Math.exp(-dt * 2.2);
  p.pos.x += p.vel.x * dt;
  p.pos.y += p.vel.y * dt;
  if (p.slide <= 0) p.stun = 0.4;
  if (carrier && carrier === match.ball.owner && !p.slideDone && Math.hypot(carrier.pos.x - p.pos.x, carrier.pos.y - p.pos.y) < 1.35) {
    p.slideDone = true;
    tryTackle(match, p, carrier, dt, true, true);
  }
}

/** Off-ball movement in possession: forwards and wide midfielders run beyond, the nearest offer an angle. */
function supportRun(team, p, owner, spot) {
  const dir = attackDir(team.side);
  const d = Math.hypot(p.pos.x - owner.pos.x, p.pos.y - owner.pos.y);
  if (p.role === 'FW') {
    // strikers play on the last defender's shoulder, timing (and sometimes mistiming) the run
    const lineU = offsideLineU(team.match, team) + 0.004 + 0.03 * Math.sin(team.match.clock * 0.02 + p.slot * 2.1);
    const lineX = teamToPitch(team.side, Math.min(0.97, lineU), 0).x;
    spot.x = dir > 0 ? Math.max(spot.x, lineX) : Math.min(spot.x, lineX);
  } else if (['LM', 'RM', 'LWB', 'RWB', 'CAM', 'LW', 'RW'].includes(p.position)) {
    const ahead = (owner.pos.x - p.pos.x) * dir;
    if (ahead > -6) spot.x += dir * 7;
  }
  if (d < 6) {
    spot.x += (p.pos.x - owner.pos.x) * 0.6;
    spot.y += (p.pos.y - owner.pos.y) * 0.6;
  }
  spot.x = Math.max(1, Math.min(PITCH.length - 1, spot.x));
  spot.y = Math.max(1.5, Math.min(PITCH.width - 1.5, spot.y));
}

/** A defender close to the carrier tries to win the ball: timing beats lunging. */
export function tryTackle(match, p, carrier, dt, forced = false, slide = false) {
  const d = Math.hypot(carrier.pos.x - p.pos.x, carrier.pos.y - p.pos.y);
  if (d > 1.35 || p.stun > 0 || carrier.team === p.team) return false;
  const rate = forced ? 1e9 : (1.1 + match.difficulty * 0.9) * (p.team.controlled ? 1 : 1);
  if (!forced && match.rng() > rate * dt) return false;
  const frontal = (p.pos.x - carrier.pos.x) * carrier.facing.x + (p.pos.y - carrier.pos.y) * carrier.facing.y > 0;
  const chance = 0.34 + 0.22 * p.stamina - 0.2 * carrier.skill + (frontal ? 0.12 : -0.05) + (forced ? 0.15 : 0);
  match.stats[p.team.side].tackles++;
  const won = match.rng() < chance;
  if (judgeTackle(match, p, carrier, { won, frontal, slide })) {
    p.stun = 0.6;
    return false;
  }
  if (won) {
    const ball = match.ball;
    ball.owner = null;
    const ax = carrier.pos.x - p.pos.x;
    const ay = carrier.pos.y - p.pos.y;
    const al = Math.hypot(ax, ay) || 1;
    ball.vel = { x: (ax / al) * 3 + carrier.vel.x * 0.3 + (match.rng() - 0.5) * 3, y: (ay / al) * 3 + carrier.vel.y * 0.3 + (match.rng() - 0.5) * 3, z: 0.6 };
    ball.lastTouch = p;
    carrier.stun = 0.45;
    carrier.kickCooldown = 0.5;
    match.onTackle(p, carrier, true);
    return true;
  }
  p.stun = 0.6;
  match.onTackle(p, carrier, false);
  return false;
}

/** The carrier's choice: shoot when in range, pass when a better-placed mate is open, else dribble. */
function carrierDecision(match, p, dt) {
  const side = p.team.side;
  const dir = attackDir(side);
  const gx = goalLineX(1 - side);
  const dg = Math.hypot(gx - p.pos.x, MID_Y - p.pos.y);
  const pressure = pressureOn(match, p);
  p.decide = (p.decide ?? 0) - dt;

  if (p.decide <= 0 && p.kickCooldown <= 0) {
    const orders = p.team.orders ?? DEFAULT_ORDERS;
    p.decide = (0.2 + match.rng() * 0.18) * (1 - 0.3 * orders.tempo);
    const angleOk = Math.abs(MID_Y - p.pos.y) < dg * 0.8;
    if (angleOk && (dg < 17 || (dg < 30 && match.rng() < 0.1 + (30 - dg) * 0.03))) {
      const keeper = match.opponentsOf(p.team).players[0];
      const far = keeper.pos.y > MID_Y ? -1 : 1;
      const aimY = MID_Y + far * (POST_HALF - 0.55 - match.rng() * 0.8);
      shoot(match, p, aimY, 0.6 + match.rng() * 0.3, far * (match.rng() * 0.25));
      return;
    }
    const best = bestPass(match, p);
    const space = spaceAhead(match, p);
    const dribbleScore = Math.min(space, 9) * 0.22 + 0.35 - pressure * 0.9;
    if (best && (best.score > dribbleScore + 0.2 - 0.25 * orders.tempo || (pressure > 0.55 && best.score > -0.3))) {
      if (best.dist > 30 || best.lob) lobToPoint(match, p, { x: best.mate.pos.x + best.mate.vel.x * 0.8, y: best.mate.pos.y + best.mate.vel.y * 0.8 }, best.mate);
      else passToMate(match, p, best.mate, best.dist > 20 ? 0.4 : 0.1);
      return;
    }
  }

  // Dribble: toward goal, bending toward the middle late on, away from the nearest opponent.
  let mx = dir;
  let my = (MID_Y - p.pos.y) * (dg < 35 ? 0.05 : 0.012);
  for (const o of match.opponentsOf(p.team).players) {
    const ox = p.pos.x - o.pos.x;
    const oy = p.pos.y - o.pos.y;
    const od = Math.hypot(ox, oy);
    if (od < 4.5 && od > 0.01) {
      mx += (ox / od) * (4.5 - od) * 0.35;
      my += (oy / od) * (4.5 - od) * 0.55;
    }
  }
  if (p.pos.y < 3) my += 0.6;
  if (p.pos.y > PITCH.width - 3) my -= 0.6;
  const ml = Math.hypot(mx, my) || 1;
  p.steer({ x: mx / ml, y: my / ml }, dt, spaceAhead(match, p) > 6 && p.stamina > 0.35);
}

function spaceAhead(match, p) {
  const dir = attackDir(p.team.side);
  let nearest = 12;
  for (const o of match.opponentsOf(p.team).players) {
    const ahead = (o.pos.x - p.pos.x) * dir;
    if (ahead < -0.5) continue;
    const lateral = Math.abs(o.pos.y - p.pos.y);
    if (lateral < 4 + ahead * 0.3) nearest = Math.min(nearest, Math.hypot(o.pos.x - p.pos.x, o.pos.y - p.pos.y));
  }
  return nearest;
}

/** Scores every pass: metres gained, how safe the lane is and how free the receiver is. */
export function bestPass(match, p) {
  const side = p.team.side;
  const opponents = match.opponentsOf(p.team).players;
  const direct = (p.team.orders ?? DEFAULT_ORDERS).passing;
  let best = null;
  for (const m of p.team.players) {
    if (m === p || m.role === 'GK') continue;
    if (isOffside(match, p, m) > 0.3 && match.rng() < 0.2) continue; // now and then the passer sees the flag coming
    const lx = m.pos.x + m.vel.x * 0.5;
    const ly = m.pos.y + m.vel.y * 0.5;
    const dx = lx - p.pos.x;
    const dy = ly - p.pos.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 5 || dist > 42) continue;
    let safety = 9;
    let open = 12;
    for (const o of opponents) {
      let t = ((o.pos.x - p.pos.x) * dx + (o.pos.y - p.pos.y) * dy) / (dist * dist);
      t = Math.max(0, Math.min(1, t));
      const px = p.pos.x + dx * t;
      const py = p.pos.y + dy * t;
      const laneGap = Math.hypot(o.pos.x - px, o.pos.y - py) - t * dist * 0.08;
      safety = Math.min(safety, laneGap);
      open = Math.min(open, Math.hypot(o.pos.x - lx, o.pos.y - ly));
    }
    const progress = (pitchToTeamU(side, lx) - pitchToTeamU(side, p.pos.x)) * PITCH.length;
    const lob = safety < 1.2 && dist > 14 && open > 4;
    const finalThird = pitchToTeamU(side, lx) > 0.68 ? 0.6 : 0;
    const backward = progress < -2 ? 0.5 : 0;
    const score = progress * (0.11 + 0.04 * direct) - (direct < 0 && dist > 22 ? 0.8 : 0) + finalThird - backward + Math.min(lob ? 2.5 : safety, 4) * 0.35 + Math.min(open, 8) * 0.1 - (dist > 32 ? 0.6 : 0) - (safety < 0.8 && !lob ? 2 : 0);
    if (!best || score > best.score) best = { mate: m, score, dist, lob };
  }
  return best;
}
