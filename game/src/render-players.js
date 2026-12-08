// Footballers and the ball, drawn in depth order: kits, a running stride, arm swing, keeper dives,
// celebrations, floodlight shadows, the ring and stamina bar of the player you control, the ball's
// height shadow and its streak at speed, and the aim marker on the grass.
import { PITCH } from './pitch.js';

const SKINS = ['#f1c9a5', '#e0ac69', '#c68b59', '#8d5524', '#5c3a21', '#f5d7bf'];
const HAIR = ['#1b1209', '#3b2412', '#6b4423', '#c9a15d', '#0d0d0d', '#8a3b12'];
const BODY = 1.3; // players are drawn a little larger than life so they read at broadcast distance

function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function drawShadowsOf(ctx, cam, x, y, size, strength = 0.32) {
  // two floodlight shadows plus a contact shadow
  for (const [ox, oy, a] of [[0.55, 0.35, strength * 0.45], [-0.55, 0.35, strength * 0.45], [0, 0, strength]]) {
    const p = cam.project(x + ox * size, y + oy * size, 0);
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.scale * 0.42 * size, p.scale * 0.15 * size, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPlayer(ctx, cam, p, time, controlled) {
  const foot = cam.project(p.pos.x, p.pos.y, 0);
  const s = foot.scale * BODY;
  const club = p.team.club;
  const h = hash(p.name);
  const skin = SKINS[h % SKINS.length];
  const hair = HAIR[(h >> 4) % HAIR.length];
  const keeper = p.role === 'GK';
  const shirt = keeper ? club.keeper : club.shirt;
  const speed = Math.hypot(p.vel.x, p.vel.y);
  const stride = Math.min(1, speed / 4);
  const face = p.facing.x >= 0 ? 1 : -1;

  drawShadowsOf(ctx, cam, p.pos.x, p.pos.y, 1);
  if (controlled) drawControlRing(ctx, cam, p, time);
  if (!controlled && p.team.nextSwitch === p) {
    const f = cam.project(p.pos.x, p.pos.y, 0);
    ctx.strokeStyle = '#7fe7ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y, f.scale * 0.6, f.scale * 0.25, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(foot.x, foot.y);
  let lean = 0;
  if (p.dive) lean = (p.dive.dy > 0 ? -1 : 1) * 1.25 * Math.sign(cam.right.x);
  else if (keeper && p.stun > 0) lean = 1.5;
  else if (p.lunge > 0) lean = face * 0.5;
  else lean = face * Math.min(0.18, speed * 0.025);
  if (p.dive) ctx.translate(0, -s * 0.5);
  ctx.rotate(lean);
  ctx.scale(face, 1);

  const ph = p.anim;
  const hipY = -0.92 * s;
  const legSwing = Math.sin(ph) * 0.42 * stride;
  // legs: socks and boots
  ctx.lineCap = 'round';
  for (const k of [1, -1]) {
    const sw = legSwing * k;
    const fx = Math.sin(sw) * 0.9 * s;
    const fy = hipY + Math.cos(sw) * 0.9 * s;
    ctx.strokeStyle = skin;
    ctx.lineWidth = s * 0.15;
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(fx * 0.5, hipY + (fy - hipY) * 0.5);
    ctx.stroke();
    ctx.strokeStyle = club.socks;
    ctx.lineWidth = s * 0.15;
    ctx.beginPath();
    ctx.moveTo(fx * 0.5, hipY + (fy - hipY) * 0.5);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.fillRect(fx - s * 0.06, fy - s * 0.06, s * 0.2, s * 0.09);
  }
  // shorts
  ctx.fillStyle = keeper ? '#222' : club.shorts;
  ctx.fillRect(-0.23 * s, hipY - 0.16 * s, 0.46 * s, 0.28 * s);
  // shirt
  const top = hipY - 0.78 * s;
  ctx.fillStyle = shirt;
  roundRect(ctx, -0.26 * s, top, 0.52 * s, 0.66 * s, 0.1 * s);
  ctx.fill();
  ctx.fillStyle = club.trim;
  ctx.fillRect(-0.26 * s, top + 0.02 * s, 0.52 * s, 0.06 * s);
  // number (on the back, readable from the side)
  ctx.fillStyle = keeper ? '#111' : club.number;
  ctx.font = `bold ${Math.max(6, s * 0.3)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.scale(face, 1);
  ctx.fillText(String(p.number), 0, top + 0.36 * s);
  ctx.restore();
  // arms
  const armUp = p.celebrate > 0 || (keeper && (p.dive || p.team.match.ball.owner === p));
  for (const k of [1, -1]) {
    const sw = armUp ? -2.6 + k * 0.3 : -legSwing * k * 1.2;
    const ax = Math.sin(sw) * 0.62 * s;
    const ay = top + 0.12 * s + Math.cos(sw) * 0.62 * s;
    ctx.strokeStyle = shirt;
    ctx.lineWidth = s * 0.13;
    ctx.beginPath();
    ctx.moveTo(0, top + 0.12 * s);
    ctx.lineTo(ax * 0.45, top + 0.12 * s + (ay - top - 0.12 * s) * 0.45);
    ctx.stroke();
    ctx.strokeStyle = keeper ? '#f4f4f4' : skin;
    ctx.lineWidth = s * 0.11;
    ctx.beginPath();
    ctx.moveTo(ax * 0.45, top + 0.12 * s + (ay - top - 0.12 * s) * 0.45);
    ctx.lineTo(ax, ay);
    ctx.stroke();
  }
  // head and hair
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0.02 * s, top - 0.17 * s, 0.16 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(0, top - 0.21 * s, 0.16 * s, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.restore();

  if (controlled) drawMarker(ctx, foot, s, p);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawControlRing(ctx, cam, p, time) {
  const c = cam.project(p.pos.x, p.pos.y, 0);
  const pulse = 1 + Math.sin(time * 6) * 0.06;
  ctx.strokeStyle = '#ffe14a';
  ctx.lineWidth = Math.max(2, c.scale * 0.12);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, c.scale * 0.85 * pulse, c.scale * 0.34 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawMarker(ctx, foot, s, p) {
  const y = foot.y - 2.75 * s;
  ctx.fillStyle = '#ffe14a';
  ctx.beginPath();
  ctx.moveTo(foot.x - s * 0.22, y - s * 0.28);
  ctx.lineTo(foot.x + s * 0.22, y - s * 0.28);
  ctx.lineTo(foot.x, y);
  ctx.fill();
  ctx.font = `bold ${Math.max(10, s * 0.34)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  const label = `${p.number} ${p.name}`;
  ctx.strokeText(label, foot.x, y - s * 0.34);
  ctx.fillStyle = '#fff';
  ctx.fillText(label, foot.x, y - s * 0.34);
  // stamina bar under the label
  const w = s * 1.3;
  const bx = foot.x - w / 2;
  const by = y - s * 0.3;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(bx - 1, by - 1, w + 2, s * 0.1 + 2);
  ctx.fillStyle = p.stamina > 0.5 ? '#5be37d' : p.stamina > 0.25 ? '#ffd23f' : '#ff5a4a';
  ctx.fillRect(bx, by, w * p.stamina, s * 0.1);
}

export function drawBall(ctx, cam, ball) {
  const { x, y, z } = ball.pos;
  // trail: where the ball has just been, fading
  if (ball.trail.length > 2) {
    for (let i = 1; i < ball.trail.length; i++) {
      const a = cam.project(ball.trail[i - 1].x, ball.trail[i - 1].y, ball.trail[i - 1].z + 0.2);
      const b = cam.project(ball.trail[i].x, ball.trail[i].y, ball.trail[i].z + 0.2);
      ctx.strokeStyle = `rgba(255,255,255,${(i / ball.trail.length) * 0.5})`;
      ctx.lineWidth = Math.max(1, b.scale * 0.18 * (i / ball.trail.length));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  const sh = cam.project(x, y, 0);
  const spread = 1 + z * 0.25;
  ctx.fillStyle = `rgba(0,0,0,${0.45 / spread})`;
  ctx.beginPath();
  ctx.ellipse(sh.x, sh.y, sh.scale * 0.3 * spread, sh.scale * 0.12 * spread, 0, 0, Math.PI * 2);
  ctx.fill();
  const p = cam.project(x, y, z + PITCH.ballRadius * 2);
  const r = Math.max(3, p.scale * 0.24);
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#c9ccd3');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1d24';
  for (let i = 0; i < 3; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 3;
    const px = p.x + Math.cos(a) * r * 0.5;
    const py = p.y + Math.sin(a) * r * 0.5 * 0.8;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const b = a + (k * Math.PI * 2) / 5;
      const qx = px + Math.cos(b) * r * 0.24;
      const qy = py + Math.sin(b) * r * 0.24;
      if (k === 0) ctx.moveTo(qx, qy);
      else ctx.lineTo(qx, qy);
    }
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** The team-mate a pass would find right now: a dashed ring at their feet. */
export function drawReceiver(ctx, cam, mate, time) {
  if (!mate) return;
  const c = cam.project(mate.pos.x, mate.pos.y, 0);
  ctx.save();
  ctx.strokeStyle = '#7fe7ff';
  ctx.lineWidth = Math.max(2, c.scale * 0.1);
  ctx.setLineDash([5, 4]);
  ctx.lineDashOffset = -time * 20;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, c.scale * 1.0, c.scale * 0.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The aim marker on the grass, and a dashed line showing the pass or shot being charged. */
export function drawAim(ctx, cam, from, aim, charge, time) {
  if (!aim) return;
  const c = cam.project(aim.x, aim.y, 0);
  ctx.strokeStyle = charge?.kind === 'shot' ? '#ff6b4a' : '#7fe7ff';
  ctx.lineWidth = ctx.minLine ? Math.max(2, ctx.minLine) : 2;
  const r = 1 + Math.sin(time * 5) * 0.08;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, c.scale * 1.1 * r, c.scale * 0.42 * r, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, c.scale * 0.35, c.scale * 0.14, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (from) {
    const a = cam.project(from.pos.x, from.pos.y, 0.05);
    ctx.setLineDash(ctx.retro ? [12, 12] : [6, 6]);
    ctx.lineDashOffset = -time * 30;
    ctx.globalAlpha = charge ? 0.95 : 0.45;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(c.x, c.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
}
