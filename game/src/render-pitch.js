// The playing surface: mown stripes, floodlight pools, every line marking of a full-size pitch, and
// the two goals (posts, crossbar and a net that bulges when the ball hits it).
import { PITCH, MID_Y, POST_HALF } from './pitch.js';

const LINE = 'rgba(248,250,240,0.92)';

function poly(ctx, cam, pts) {
  ctx.beginPath();
  pts.forEach(([x, y, z = 0], i) => {
    const p = cam.project(x, y, z);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
}

function arc(cx, cy, r, a0, a1, n = 40) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

export function drawPitch(ctx, cam, theme) {
  const L = PITCH.length;
  const W = PITCH.width;
  const grass = theme?.grass ?? ['#287a36', '#2f8a3e', '#1d5a2c'];
  // surround: darker, unmown grass out to the boards
  ctx.fillStyle = grass[2];
  poly(ctx, cam, [[-6, -6], [L + 6, -6], [L + 6, W + 4], [-6, W + 4]]);
  ctx.fill();
  // mown stripes across the length
  const stripes = 18;
  for (let i = 0; i < stripes; i++) {
    const x0 = (L / stripes) * i;
    const x1 = (L / stripes) * (i + 1);
    ctx.fillStyle = i % 2 ? grass[1] : grass[0];
    poly(ctx, cam, [[x0, 0], [x1, 0], [x1, W], [x0, W]]);
    ctx.fill();
  }
  if (theme?.worn) drawWornPatches(ctx, cam);
  ctx.lineColour = theme?.lines ?? LINE;
  // floodlight pools: soft light from the four corners (the retro palette has no room for them)
  if (ctx.retro) {
    drawMarkings(ctx, cam);
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of [[8, 6], [L - 8, 6], [8, W - 6], [L - 8, W - 6], [L / 2, W / 2]]) {
    const c = cam.project(x, y, 0);
    const r = c.scale * 34;
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    g.addColorStop(0, 'rgba(255,255,220,0.07)');
    g.addColorStop(1, 'rgba(255,255,220,0)');
    ctx.fillStyle = g;
    ctx.fillRect(c.x - r, c.y - r, r * 2, r * 2);
  }
  ctx.restore();
  drawMarkings(ctx, cam);
}

/** Bare earth where the turf has gone: both goalmouths and the centre spot. */
function drawWornPatches(ctx, cam) {
  const L = PITCH.length;
  for (const [cx, rx, ry] of [[5, 6, 6], [L - 5, 6, 6], [L / 2, 7, 5]]) {
    for (const [k, colour] of [[1, '#6b5a3a'], [0.62, '#8f7a55']]) {
      ctx.fillStyle = colour;
      poly(ctx, cam, Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const wob = 1 + 0.18 * Math.sin(i * 2.7);
        return [cx + Math.cos(a) * rx * k * wob, MID_Y + Math.sin(a) * ry * k * wob];
      }));
      ctx.fill();
    }
  }
}

function drawMarkings(ctx, cam) {
  const LINE = ctx.lineColour ?? 'rgba(248,250,240,0.92)';
  const L = PITCH.length;
  const W = PITCH.width;
  const mid = cam.project(L / 2, W / 2, 0);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = Math.max(ctx.minLine ?? 1.2, mid.scale * 0.14);
  ctx.lineJoin = 'round';
  const stroke = (pts, close = false) => {
    poly(ctx, cam, pts);
    if (close) ctx.closePath();
    ctx.stroke();
  };
  stroke([[0, 0], [L, 0], [L, W], [0, W]], true);
  stroke([[L / 2, 0], [L / 2, W]]);
  stroke(arc(L / 2, W / 2, PITCH.circleRadius, 0, Math.PI * 2, 64), true);
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : L;
    const s = side === 0 ? 1 : -1;
    const bw = PITCH.boxWidth / 2;
    const sw = PITCH.sixWidth / 2;
    stroke([[gx, MID_Y - bw], [gx + s * PITCH.boxDepth, MID_Y - bw], [gx + s * PITCH.boxDepth, MID_Y + bw], [gx, MID_Y + bw]]);
    stroke([[gx, MID_Y - sw], [gx + s * PITCH.sixDepth, MID_Y - sw], [gx + s * PITCH.sixDepth, MID_Y + sw], [gx, MID_Y + sw]]);
    const spotX = gx + s * PITCH.spotDistance;
    // the penalty arc: the part of a 9.15 m circle round the spot that lies outside the box
    const reach = Math.acos((PITCH.boxDepth - PITCH.spotDistance) / PITCH.circleRadius);
    const a0 = side === 0 ? -reach : Math.PI - reach;
    stroke(arc(spotX, MID_Y, PITCH.circleRadius, a0, a0 + 2 * reach, 24));
    for (const [cx, cy] of [[spotX, MID_Y]]) {
      const p = cam.project(cx, cy, 0);
      ctx.fillStyle = LINE;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(ctx.retro ? 3 : 0, p.scale * 0.22), Math.max(ctx.retro ? 2 : 0, p.scale * 0.12), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const c = cam.project(L / 2, W / 2, 0);
  ctx.fillStyle = LINE;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, c.scale * 0.25, c.scale * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [cx, cy, a0] of [[0, 0, 0], [L, 0, Math.PI / 2], [L, W, Math.PI], [0, W, -Math.PI / 2]]) {
    stroke(arc(cx, cy, PITCH.cornerRadius, a0, a0 + Math.PI / 2, 8));
  }
}

/**
 * The goal at `side` as depth-sorted pieces: its net (drawn behind whatever stands in the goal
 * mouth) and its near post, which can stand in front of players.
 */
export function goalPieces(side, ball) {
  const gx = side === 0 ? 0 : PITCH.length;
  const s = side === 0 ? -1 : 1;
  const inNet = (side === 0 ? ball.pos.x < 0 : ball.pos.x > PITCH.length) && Math.abs(ball.pos.y - MID_Y) < POST_HALF;
  const bulge = inNet ? 0.5 : 0;
  return [
    { depth: MID_Y + POST_HALF + 0.01, draw: (ctx, cam) => drawNet(ctx, cam, gx, s, bulge, ball) },
    { depth: MID_Y - POST_HALF, draw: (ctx, cam) => drawFrame(ctx, cam, gx) },
  ];
}

function drawNet(ctx, cam, gx, s, bulge, ball) {
  const H = PITCH.goalHeight;
  const D = PITCH.goalDepth;
  const y0 = MID_Y - POST_HALF;
  const y1 = MID_Y + POST_HALF;
  const back = gx + s * (D + bulge);
  ctx.fillStyle = 'rgba(230,235,240,0.10)';
  poly(ctx, cam, [[back, y0, 0], [back, y1, 0], [back, y1, H * 0.85], [back, y0, H * 0.85]]);
  ctx.fill();
  const p = cam.project(gx, MID_Y, 0);
  ctx.strokeStyle = 'rgba(235,240,245,0.45)';
  ctx.lineWidth = Math.max(ctx.retro ? 3 : 0.6, p.scale * 0.03);
  // back net mesh
  for (let i = 0; i <= 14; i++) {
    const y = y0 + ((y1 - y0) * i) / 14;
    poly(ctx, cam, [[gx, y, H], [back, y, H * 0.85], [back, y, 0]]);
    ctx.stroke();
  }
  for (let j = 0; j <= 6; j++) {
    const z = (H * 0.85 * j) / 6;
    poly(ctx, cam, [[back, y0, z], [back, y1, z]]);
    ctx.stroke();
  }
  // side nets
  for (const y of [y0, y1]) {
    for (let i = 0; i <= 5; i++) {
      const x = gx + (back - gx) * (i / 5);
      const top = H + (H * 0.85 - H) * (i / 5);
      poly(ctx, cam, [[x, y, 0], [x, y, top]]);
      ctx.stroke();
    }
    for (let j = 0; j <= 5; j++) {
      const z = (H * j) / 5;
      poly(ctx, cam, [[gx, y, z], [back, y, Math.min(z, H * 0.85)]]);
      ctx.stroke();
    }
  }
  // far post (behind everything in the goal mouth)
  const a = cam.project(gx, y1, 0);
  const b = cam.project(gx, y1, H);
  ctx.strokeStyle = '#f7f7f2';
  ctx.lineWidth = Math.max(ctx.retro ? 4 : 2, a.scale * 0.13);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  void ball;
}

function drawFrame(ctx, cam, gx) {
  const H = PITCH.goalHeight;
  const y0 = MID_Y - POST_HALF;
  const y1 = MID_Y + POST_HALF;
  const a = cam.project(gx, y0, 0);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(ctx.retro ? 4 : 2, a.scale * 0.14);
  ctx.lineCap = 'round';
  poly(ctx, cam, [[gx, y0, 0], [gx, y0, H], [gx, y1, H]]);
  ctx.stroke();
  ctx.lineCap = 'butt';
}
