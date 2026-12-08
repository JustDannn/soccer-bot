// The ball: full 3D flight with gravity, air drag, curl and bounce, rolling friction on the grass,
// and the woodwork and nets of both goals. A carried ball is steered to its owner's feet.
import { PITCH, MID_Y, POST_HALF } from './pitch.js';

const GRAVITY = 9.81;
const POST_RADIUS = 0.06;

export class Ball {
  constructor() {
    this.pos = { x: PITCH.length / 2, y: MID_Y, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.curl = 0; // sideways spin: bends the flight in radians per second
    this.owner = null;
    this.lastTouch = null;
    this.spin = 0; // visual roll angle
    this.trail = [];
    this.events = []; // 'post', 'net', 'bounce' for sound and crowd
    this.conditions = { roll: 1, drift: 0 }; // the weather's grip on the grass and crosswind (weather.js)
  }

  place(x, y) {
    this.pos = { x, y, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.curl = 0;
    this.owner = null;
    this.trail.length = 0;
  }

  speed() {
    return Math.hypot(this.vel.x, this.vel.y);
  }

  /** Where a rolling ball comes to rest, ignoring players (for receivers running onto a pass). */
  restPoint() {
    const v = this.speed();
    if (v < 0.1) return { x: this.pos.x, y: this.pos.y };
    const airTime = this.pos.z > 0.05 || this.vel.z > 0.5 ? (this.vel.z + Math.sqrt(this.vel.z ** 2 + 2 * GRAVITY * this.pos.z)) / GRAVITY : 0;
    const roll = (v * v) / (2 * 3.4 * this.conditions.roll);
    const d = v * airTime * 0.92 + roll;
    return { x: this.pos.x + (this.vel.x / v) * d, y: this.pos.y + (this.vel.y / v) * d };
  }

  update(dt) {
    this.events.length = 0;
    if (this.owner) {
      this.carry(dt);
    } else {
      this.fly(dt);
    }
    const v = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
    this.spin += v * dt * 3;
    if (v > 9 || this.pos.z > 0.6) this.trail.push({ x: this.pos.x, y: this.pos.y, z: this.pos.z });
    else if (this.trail.length) this.trail.shift();
    if (this.trail.length > 14) this.trail.shift();
  }

  carry(dt) {
    const p = this.owner;
    const reach = 0.55 + Math.min(0.35, Math.hypot(p.vel.x, p.vel.y) * 0.05);
    const tx = p.pos.x + p.facing.x * reach;
    const ty = p.pos.y + p.facing.y * reach;
    const k = 1 - Math.exp(-dt * 18);
    this.vel.x = p.vel.x;
    this.vel.y = p.vel.y;
    this.vel.z = 0;
    this.pos.x += (tx - this.pos.x) * k;
    this.pos.y += (ty - this.pos.y) * k;
    this.pos.z = 0;
  }

  fly(dt) {
    const steps = 3;
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const airborne = this.pos.z > 0.001 || this.vel.z > 0.001;
      if (airborne) {
        this.vel.z -= GRAVITY * h;
        this.vel.y += this.conditions.drift * h;
        const drag = Math.exp(-0.09 * h);
        this.vel.x *= drag;
        this.vel.y *= drag;
        if (this.curl) {
          const c = Math.cos(this.curl * h);
          const s = Math.sin(this.curl * h);
          const vx = this.vel.x * c - this.vel.y * s;
          this.vel.y = this.vel.x * s + this.vel.y * c;
          this.vel.x = vx;
          this.curl *= Math.exp(-0.6 * h);
        }
      } else {
        const v = this.speed();
        if (v > 0) {
          const nv = Math.max(0, v - (3.0 + 0.12 * v) * this.conditions.roll * h);
          this.vel.x *= nv / v;
          this.vel.y *= nv / v;
        }
        this.curl = 0;
      }
      const px = this.pos.x;
      this.pos.x += this.vel.x * h;
      this.pos.y += this.vel.y * h;
      this.pos.z += this.vel.z * h;
      if (this.pos.z < 0) {
        this.pos.z = 0;
        if (this.vel.z < -1.6) {
          this.vel.z = -this.vel.z * 0.52;
          this.vel.x *= 0.86;
          this.vel.y *= 0.86;
          this.events.push('bounce');
        } else {
          this.vel.z = 0;
        }
      }
      this.woodwork(px, 0);
      this.woodwork(px, PITCH.length);
    }
  }

  /** Posts, crossbar and net of the goal whose line is at x = lineX. */
  woodwork(prevX, lineX) {
    const inside = lineX === 0 ? this.pos.x < 0 : this.pos.x > PITCH.length;
    const back = lineX === 0 ? -PITCH.goalDepth : PITCH.length + PITCH.goalDepth;
    const dy = this.pos.y - MID_Y;
    // posts: vertical cylinders at the two ends of the goal mouth
    for (const sy of [-POST_HALF, POST_HALF]) {
      const ox = this.pos.x - lineX;
      const oy = dy - sy;
      const r = Math.hypot(ox, oy);
      if (r < POST_RADIUS + PITCH.ballRadius && this.pos.z < PITCH.goalHeight) {
        const nx = ox / (r || 1);
        const ny = oy / (r || 1);
        const vn = this.vel.x * nx + this.vel.y * ny;
        if (vn < 0) {
          this.vel.x -= 1.7 * vn * nx;
          this.vel.y -= 1.7 * vn * ny;
          this.pos.x = lineX + nx * (POST_RADIUS + PITCH.ballRadius + 0.01);
          this.pos.y = MID_Y + sy + ny * (POST_RADIUS + PITCH.ballRadius + 0.01);
          this.events.push('post');
        }
      }
    }
    // crossbar: a horizontal bar along y at the goal's height
    const crossed = (prevX - lineX) * (this.pos.x - lineX) <= 0;
    if (crossed && Math.abs(dy) < POST_HALF && Math.abs(this.pos.z - PITCH.goalHeight) < 0.17) {
      this.vel.x *= -0.6;
      this.vel.z = Math.abs(this.vel.z) * 0.5 * Math.sign(this.pos.z - PITCH.goalHeight || 1);
      this.pos.x = prevX;
      this.events.push('post');
    }
    // net: a ball inside the goal is caught by the netting at the back, sides and roof
    if (inside && Math.abs(dy) < POST_HALF + 0.3 && this.pos.z < PITCH.goalHeight + 0.2) {
      const behind = lineX === 0 ? this.pos.x < back : this.pos.x > back;
      if (behind) {
        this.pos.x = back + (lineX === 0 ? 0.05 : -0.05);
        this.vel.x *= -0.15;
        this.vel.y *= 0.4;
        this.vel.z *= 0.4;
        this.events.push('net');
      }
      if (Math.abs(dy) > POST_HALF - 0.1) {
        this.pos.y = MID_Y + Math.sign(dy) * (POST_HALF - 0.1);
        this.vel.y *= -0.2;
      }
      if (this.pos.z > PITCH.goalHeight - 0.1) {
        this.pos.z = PITCH.goalHeight - 0.1;
        this.vel.z = -Math.abs(this.vel.z) * 0.2;
      }
    }
  }
}
