// A footballer: position, run speed, stamina and the touches they make on the ball. Stamina drains
// while sprinting and pressing, recovers at a jog, and a tired player is slower and less accurate.
import { clampToPitch } from './pitch.js';

export const ROLES = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW'];

export class Player {
  constructor(team, slot, name, number, stats) {
    this.team = team;
    this.slot = slot;
    this.role = ROLES[slot];
    this.name = name;
    this.number = number;
    this.pos = { x: 0, y: 0 };
    this.vel = { x: 0, y: 0 };
    this.facing = { x: team.side === 0 ? 1 : -1, y: 0 };
    this.stamina = 1;
    this.legs = 1; // match fitness: the ceiling stamina recovers to, lower as the match wears on
    this.pace = stats.pace; // top jogging speed in m/s
    this.burst = stats.burst; // extra speed while sprinting
    this.skill = stats.skill; // 0..1 passing and shooting accuracy
    this.kickCooldown = 0;
    this.stun = 0; // seconds unable to act after a missed tackle or a foul
    this.lunge = 0; // seconds left in a tackle lunge
    this.slide = 0; // seconds left sliding along the grass in a slide tackle
    this.down = 0; // seconds lying on the grass after being fouled
    this.yellow = 0; // yellow cards this match
    this.position = ROLES[slot]; // football position from the formation (positions.js)
    this.dive = null; // keeper dive { dx, dy, t }
    this.anim = Math.random() * 10;
    this.celebrate = 0;
    this.target = null;
  }

  get hasBall() {
    return this.team.match.ball.owner === this;
  }

  /** Moves toward a desired direction with acceleration, sprinting if asked and able. */
  steer(dir, dt, sprint = false, intensity = 1) {
    this.slide = Math.max(0, this.slide - dt);
    if (this.stun > 0) {
      this.stun -= dt;
      dir = { x: 0, y: 0 };
    }
    const tiredness = 0.62 + 0.38 * this.stamina;
    const carrying = this.hasBall ? 0.9 : 1;
    const canSprint = sprint && this.stamina > 0.08;
    const top = (this.pace * intensity + (canSprint ? this.burst : 0)) * tiredness * carrying;
    const want = { x: dir.x * top, y: dir.y * top };
    const accel = (this.hasBall ? 14 : 20) * dt;
    const dx = want.x - this.vel.x;
    const dy = want.y - this.vel.y;
    const dl = Math.hypot(dx, dy);
    if (dl > accel) {
      this.vel.x += (dx / dl) * accel;
      this.vel.y += (dy / dl) * accel;
    } else {
      this.vel.x = want.x;
      this.vel.y = want.y;
    }
    const speed = Math.hypot(this.vel.x, this.vel.y);
    // match fitness wears down with every metre run; stamina recovers only up to it
    this.legs = Math.max(0.3, this.legs - dt * 0.0016 * (speed / this.pace));
    if (canSprint && speed > this.pace * 0.8) this.stamina = Math.max(0, this.stamina - dt * 0.075);
    else if (speed < this.pace * 0.55) this.stamina = Math.min(this.legs, this.stamina + dt * 0.045);
    else this.stamina = Math.min(this.legs, this.stamina + dt * 0.012);
    if (speed > 0.4) {
      const turn = 1 - Math.exp(-dt * (this.hasBall ? 9 : 12));
      this.facing.x += (this.vel.x / speed - this.facing.x) * turn;
      this.facing.y += (this.vel.y / speed - this.facing.y) * turn;
      const fl = Math.hypot(this.facing.x, this.facing.y) || 1;
      this.facing.x /= fl;
      this.facing.y /= fl;
    }
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    clampToPitch(this.pos, 3);
    this.anim += speed * dt * 1.6;
    this.kickCooldown = Math.max(0, this.kickCooldown - dt);
  }

  /** Steers toward a point, slowing down as it arrives. */
  runTo(point, dt, sprint = false) {
    const dx = point.x - this.pos.x;
    const dy = point.y - this.pos.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.25) {
      this.steer({ x: 0, y: 0 }, dt);
      return true;
    }
    const slow = Math.min(1, d / 2.5);
    this.steer({ x: (dx / d) * slow, y: (dy / d) * slow }, dt, sprint && d > 4);
    return false;
  }

  faceToward(point) {
    const dx = point.x - this.pos.x;
    const dy = point.y - this.pos.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.01) this.facing = { x: dx / d, y: dy / d };
  }

  /** How much a tired or harried player's aim wanders, in radians. */
  aimError(pressure) {
    return (1 - this.skill) * 0.12 + (1 - this.stamina) * 0.07 + pressure * 0.05;
  }
}
