// Every way a player strikes the ball: a ground pass led into a team-mate's run, a lofted ball that
// drops on a spot, and a shot whose height grows with its power. Each kick wanders by the kicker's
// aim error, so a tired or harried player sprays it.
import { PITCH, MID_Y, goalLineX } from './pitch.js';

const G = 9.81;

function rotate(x, y, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: x * c - y * s, y: x * s + y * c };
}

function release(match, player, vx, vy, vz, curl, kind) {
  const ball = match.ball;
  ball.owner = null;
  ball.vel = { x: vx, y: vy, z: vz };
  ball.curl = curl;
  ball.lastTouch = player;
  ball.lastKick = kind;
  player.kickCooldown = 0.35;
  match.onKick(player, kind, Math.hypot(vx, vy, vz));
}

/** Pressure on a player: 0 alone, 1 with an opponent at their shoulder. */
export function pressureOn(match, player) {
  let nearest = 99;
  for (const o of match.opponentsOf(player.team).players) {
    nearest = Math.min(nearest, Math.hypot(o.pos.x - player.pos.x, o.pos.y - player.pos.y));
  }
  return Math.max(0, Math.min(1, 1 - (nearest - 1) / 5));
}

/** Ground pass to a point, weighted to arrive with a little pace left. `drive` 0..1 adds zip. */
export function passToPoint(match, player, point, drive = 0) {
  const ball = match.ball;
  const dx = point.x - ball.pos.x;
  const dy = point.y - ball.pos.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  let speed = Math.sqrt(2 * 3.6 * d) + 2.2 + drive * 7;
  speed = Math.max(6, Math.min(27, speed));
  const err = (match.rng() - 0.5) * 2 * player.aimError(pressureOn(match, player));
  const dir = rotate(dx / d, dy / d, err);
  release(match, player, dir.x * speed, dir.y * speed, drive > 0.6 ? 1.2 : 0, 0, 'pass');
}

/** Ground pass led into a team-mate's run. */
export function passToMate(match, player, mate, drive = 0) {
  const lead = 0.35 + Math.hypot(mate.pos.x - player.pos.x, mate.pos.y - player.pos.y) / 40;
  const point = { x: mate.pos.x + mate.vel.x * lead, y: mate.pos.y + mate.vel.y * lead };
  match.expectPass(player, mate);
  passToPoint(match, player, point, drive);
}

/** A lofted ball that drops near `point`: crosses, switches and keeper punts. */
export function lobToPoint(match, player, point, mate = null) {
  const ball = match.ball;
  const dx = point.x - ball.pos.x;
  const dy = point.y - ball.pos.y;
  const d = Math.max(2, Math.hypot(dx, dy));
  const vh = Math.max(9, Math.min(25, 7 + d * 0.38));
  const t = (d / vh) * 1.05;
  const vz = (G * t) / 2;
  const err = (match.rng() - 0.5) * 2 * player.aimError(pressureOn(match, player)) * 0.8;
  const dir = rotate(dx / d, dy / d, err);
  if (mate) match.expectPass(player, mate);
  release(match, player, dir.x * vh, dir.y * vh, vz, 0, 'lob');
}

/**
 * A shot at the goal the player attacks. `aimY` is where across the goal mouth it is aimed,
 * `power` 0..1: harder shots fly faster and rise higher, and past about 0.93 they can clear the bar.
 */
export function shoot(match, player, aimY, power, curl = 0) {
  const ball = match.ball;
  const side = player.team.side;
  const gx = goalLineX(1 - side);
  const dx = gx - ball.pos.x;
  const dy = aimY - ball.pos.y;
  const d = Math.max(2, Math.hypot(dx, dy));
  const speed = 15 + power * 17;
  const t = d / speed;
  const height = 0.25 + power * power * 2.3 + (power > 0.93 ? (power - 0.93) * 18 : 0);
  const vz = Math.max(0.5, (height + 0.5 * G * t * t) / t);
  const err = (match.rng() - 0.5) * 2 * (player.aimError(pressureOn(match, player)) * 0.9 + power * 0.03);
  const dir = rotate(dx / d, dy / d, err);
  match.stats[side].shots++;
  const onTarget = Math.abs(aimY + Math.tan(err) * d - MID_Y) < PITCH.goalWidth / 2 && height < PITCH.goalHeight;
  if (onTarget) match.stats[side].onTarget++;
  release(match, player, dir.x * speed, dir.y * speed, vz, curl, 'shot');
}
