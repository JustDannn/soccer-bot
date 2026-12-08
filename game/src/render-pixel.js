// 8-bit sprites drawn pixel by pixel into the 320x180 retro canvas: footballers with a four-frame
// run cycle, arms up to celebrate, keepers diving full length, the ball with its height shadow,
// and the rings and markers of the player you control.
const SKINS = ['#f1c9a5', '#e0ac69', '#c68b59', '#8d5524', '#5c3a21'];
const HAIR = ['#1b1209', '#3b2412', '#6b4423', '#c9a15d', '#8a3b12'];
const BOOT = '#111111';
const STRIDE = [[-1, 1], [0, 0], [1, -1], [0, 0]]; // foot offsets per run frame

function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Screen pixel (in the 320x180 grid) of a pitch point. */
export function cell(cam, x, y, z = 0) {
  const p = cam.project(x, y, z);
  return { x: Math.round(p.x / 4), y: Math.round(p.y / 4), scale: p.scale / 4 };
}

function plotter(ctx) {
  return (x, y, colour, w = 1, h = 1) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
}

export function drawPixelPlayer(ctx, cam, p, time, controlled) {
  const c = cell(cam, p.pos.x, p.pos.y, 0);
  const club = p.team.club;
  const h = hash(p.name);
  const keeper = p.role === 'GK';
  const kit = {
    shirt: keeper ? club.keeper : club.shirt,
    trim: keeper ? '#111111' : club.trim,
    shorts: keeper ? '#111111' : club.shorts,
    socks: keeper ? club.keeper : club.socks,
    skin: SKINS[h % SKINS.length],
    hair: HAIR[(h >> 4) % HAIR.length],
    hands: keeper ? '#ffffff' : SKINS[h % SKINS.length],
  };
  const put = plotter(ctx);
  // shadow
  put(c.x - 3, c.y, 'rgba(0,0,0,0.45)', 7, 1);
  put(c.x - 2, c.y + 1, 'rgba(0,0,0,0.3)', 5, 1);
  if (controlled) pixelRing(ctx, c.x, c.y, 6, 2, '#ffe14a');
  // just switched to: a second, wider ring flashes round the new man
  if (controlled && p.team.switchFlash > 0 && Math.floor(time * 12) % 2 === 0) pixelRing(ctx, c.x, c.y, 10, 4, '#ffffff');
  // who Q / Tab would switch to next: a small cyan ring at his feet
  if (!controlled && p.team.nextSwitch === p) pixelRing(ctx, c.x, c.y, 5, 2, '#7fe7ff');

  const f = p.facing.x >= 0 ? 1 : -1;
  if (p.slide > 0) {
    // a slide tackle: flat out on the grass, studs first, a spray of turf behind
    const dir = Math.sign(cam.project(p.pos.x + p.facing.x, p.pos.y + p.facing.y).x - cam.project(p.pos.x, p.pos.y).x) || 1;
    drawLying(put, c.x, c.y - 1, -dir, kit);
    put(c.x - dir * 9, c.y, '#6b5a3a', 2, 1);
    put(c.x - dir * 12, c.y - 1, '#6b5a3a');
    return;
  }
  if (p.down > 0) {
    drawLying(put, c.x, c.y - 1, f, kit);
    return;
  }
  if (p.dive || (keeper && p.stun > 0)) {
    const dir = p.dive ? Math.sign(cam.project(p.pos.x + p.dive.dx, p.pos.y + p.dive.dy).x - cam.project(p.pos.x, p.pos.y).x) || 1 : f;
    drawLying(put, c.x, c.y - (p.dive ? 4 : 1), dir, kit);
    return;
  }
  const speed = Math.hypot(p.vel.x, p.vel.y);
  const frame = speed > 0.6 ? Math.floor(p.anim * 1.4) % 4 : 1;
  const [l, r] = STRIDE[frame];
  const x = c.x;
  const y = c.y;
  // legs: boots, socks, knees
  for (const [lx, off] of [[-1, l], [1, r]]) {
    const fx = x + lx + off;
    put(fx, y - 1, BOOT);
    put(fx + f, y - 1, BOOT);
    put(fx, y - 3, kit.socks, 1, 2);
    put(fx, y - 4, kit.skin);
  }
  // shorts and shirt
  put(x - 2, y - 6, kit.shorts, 5, 2);
  put(x - 2, y - 10, kit.shirt, 5, 4);
  put(x - 2, y - 10, kit.trim, 5, 1);
  put(x + -f * 1, y - 8, kit.trim, 1, 1);
  // arms: swinging, or up in celebration
  const up = p.celebrate > 0 || (keeper && p.team.match.ball.owner === p);
  for (const side of [-3, 3]) {
    if (up) {
      put(x + side, y - 13, kit.hands, 1, 3);
      put(x + side, y - 10, kit.shirt);
    } else {
      const swing = speed > 0.6 ? (frame === 0 ? side > 0 ? -1 : 1 : frame === 2 ? side > 0 ? 1 : -1 : 0) : 0;
      put(x + side, y - 10, kit.shirt);
      put(x + side, y - 9 + swing, kit.hands, 1, 2);
    }
  }
  // an official's card or flag, held up in the raised hand
  if (p.role === 'REF' && up && p.holding) put(x + 3, y - 17, p.holding, 2, 3);
  // head, hair, eye
  put(x - 1, y - 13, kit.skin, 3, 3);
  put(x - 1, y - 14, kit.hair, 3, 1);
  put(x - f, y - 13, kit.hair);
  put(x + f, y - 12, '#111111');
  if (controlled) drawControlMarker(put, x, y, p);
}

/** A keeper stretched out sideways in a dive (or picking themselves up). */
function drawLying(put, x, y, dir, kit) {
  const at = (dx, dy, colour, w = 1, h = 1) => {
    const px = dir > 0 ? x + dx : x - dx - (w - 1);
    put(px, y + dy, colour, w, h);
  };
  at(-7, 0, BOOT, 1, 2);
  at(-6, 0, kit.socks, 2, 2);
  at(-4, 0, kit.shorts, 2, 2);
  at(-2, -1, kit.shirt, 4, 3);
  at(2, -1, kit.skin, 2, 2);
  at(2, -2, kit.hair, 2, 1);
  at(4, -2, kit.hands, 3, 1);
  at(4, 1, kit.hands, 2, 1);
}

function drawControlMarker(put, x, y, p) {
  // a small yellow arrow over the head and a stamina bar under it
  put(x - 1, y - 18, '#ffe14a', 3, 1);
  put(x, y - 17, '#ffe14a');
  put(x - 4, y - 16, '#000000', 9, 1);
  const fill = Math.max(1, Math.round(9 * p.stamina));
  put(x - 4, y - 16, p.stamina > 0.5 ? '#5be37d' : p.stamina > 0.25 ? '#ffd23f' : '#ff5f52', fill, 1);
}

/** An ellipse outline made of whole pixels. */
export function pixelRing(ctx, cx, cy, rx, ry, colour) {
  ctx.fillStyle = colour;
  const seen = new Set();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    const k = x * 1000 + y;
    if (seen.has(k)) continue;
    seen.add(k);
    ctx.fillRect(x, y, 1, 1);
  }
}

export function drawPixelBall(ctx, cam, ball, colour = '#ffffff') {
  const put = plotter(ctx);
  // the flight streak: a solid line through the last points of the flight, hot near the ball
  const n = ball.trail.length;
  let prev = null;
  for (let i = 0; i < n; i++) {
    const t = ball.trail[i];
    const c = cell(cam, t.x, t.y, t.z + 0.22);
    if (prev) {
      const steps = Math.max(Math.abs(c.x - prev.x), Math.abs(c.y - prev.y), 1);
      const colour = i > n * 0.66 ? '#fffbe8' : i > n * 0.33 ? '#ffd23f' : '#ffb47a';
      for (let k = 0; k < steps; k++) put(Math.round(prev.x + ((c.x - prev.x) * k) / steps), Math.round(prev.y + ((c.y - prev.y) * k) / steps), colour, 1, i > n * 0.5 ? 2 : 1);
    }
    prev = c;
  }
  // its shadow on the grass, and while it is in the air a dotted drop line that shows the height
  const s = cell(cam, ball.pos.x, ball.pos.y, 0);
  put(s.x - 1, s.y, 'rgba(0,0,0,0.55)', 3, 1);
  const b = cell(cam, ball.pos.x, ball.pos.y, ball.pos.z + 0.22);
  if (b.y < s.y - 3) for (let y = s.y - 2; y > b.y + 2; y -= 2) put(s.x, y, 'rgba(0,0,0,0.35)');
  // the ball itself: white with a dark rim so it reads on grass, crowd and lines alike
  const size = ball.pos.z > 1.2 ? 4 : 3;
  const x0 = b.x - (size >> 1);
  const y0 = b.y - (size >> 1);
  put(x0 - 1, y0, '#10131c', size + 2, size);
  put(x0, y0 - 1, '#10131c', size, size + 2);
  put(x0, y0, colour, size, size);
  const spot = Math.floor(ball.spin) % 4;
  put(x0 + (spot & 1), y0 + (spot >> 1), '#2a2f3a');
}

export function drawPixelReceiver(ctx, cam, mate) {
  if (!mate) return;
  const c = cell(cam, mate.pos.x, mate.pos.y, 0);
  pixelRing(ctx, c.x, c.y, 6, 2, '#7fe7ff');
}
