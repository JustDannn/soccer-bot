// The broadcast camera: a pinhole camera high on the near-side stand that pans along the pitch
// with the ball. project() turns pitch metres into screen pixels; groundAt() turns a screen pixel
// back into the point on the grass under it (where the mouse aims).
import { PITCH } from './pitch.js';

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

export class BroadcastCamera {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.target = { x: PITCH.length / 2, y: 30, z: 0 };
    this.distance = 46;
    this.tilt = 0.62; // radians above the horizon the camera looks down at
    this.focal = height * 1.18;
    this.shake = 0;
    this.update(0);
  }

  /** Frames the whole pitch, as a wide establishing shot does. */
  wide() {
    this.target = { x: PITCH.length / 2, y: 31, z: 0 };
    this.distance = 92;
    this.tilt = 0.7;
    this.update(0);
  }

  /** Eases the camera toward the ball (and a little ahead of where it is heading). */
  follow(ball, dt, zoomDistance = 46) {
    const lead = Math.max(-8, Math.min(8, ball.vel.x * 0.35));
    const margin = Math.min(24, zoomDistance * 0.4);
    const tx = Math.max(margin, Math.min(PITCH.length - margin, ball.pos.x + lead));
    const ty = 22 + ball.pos.y * 0.22;
    const k = 1 - Math.exp(-dt * 2.4);
    this.target.x += (tx - this.target.x) * k;
    this.target.y += (ty - this.target.y) * k;
    this.distance += (zoomDistance - this.distance) * (1 - Math.exp(-dt * 1.5));
    this.shake = Math.max(0, this.shake - dt * 2);
    this.update(dt);
  }

  update() {
    const t = this.target;
    this.pos = {
      x: t.x,
      y: t.y - this.distance * Math.cos(this.tilt),
      z: this.distance * Math.sin(this.tilt),
    };
    if (this.shake > 0) {
      const a = performance.now() * 0.05;
      this.pos.x += Math.sin(a * 1.7) * this.shake * 0.4;
      this.pos.z += Math.cos(a * 2.3) * this.shake * 0.3;
    }
    this.fwd = norm(sub(t, this.pos));
    this.right = norm(cross(this.fwd, { x: 0, y: 0, z: 1 }));
    this.up = cross(this.right, this.fwd);
  }

  /** Screen position of a pitch point, with `scale` = pixels per metre at that depth. */
  project(x, y, z = 0) {
    const d = sub({ x, y, z }, this.pos);
    const zc = Math.max(0.5, dot(d, this.fwd));
    const f = this.focal / zc;
    return {
      x: this.width / 2 + dot(d, this.right) * f,
      y: this.height / 2 - dot(d, this.up) * f,
      scale: f,
      depth: zc,
    };
  }

  /** The point on the grass under screen pixel (sx, sy), or null above the horizon. */
  groundAt(sx, sy) {
    const u = (sx - this.width / 2) / this.focal;
    const v = -(sy - this.height / 2) / this.focal;
    const dir = {
      x: this.fwd.x + this.right.x * u + this.up.x * v,
      y: this.fwd.y + this.right.y * u + this.up.y * v,
      z: this.fwd.z + this.right.z * u + this.up.z * v,
    };
    if (dir.z >= -1e-4) return null;
    const t = -this.pos.z / dir.z;
    return { x: this.pos.x + dir.x * t, y: this.pos.y + dir.y * t };
  }
}
