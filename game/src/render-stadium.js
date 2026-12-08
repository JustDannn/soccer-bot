// The stadium around the pitch: night sky, floodlight towers, the far stand and both end stands
// packed with a crowd that sways with the game and erupts on a goal, and the advertising boards.
import { PITCH } from './pitch.js';
import { makeRng } from './rng.js';
import { pixelText } from './pixel-font.js';

const BOARD_TEXT = ['FIZZWELL COLA', 'ORBIT TYRES', 'MEADOWLINE', 'NIGHTJAR BANK', 'KITE AIR', 'FLOODLIGHT LEAGUE'];

export class Stadium {
  constructor(homeClub, awayClub) {
    const rng = makeRng(99);
    this.fans = [];
    const neutral = ['#d9d2c5', '#8f8577', '#5c6370', '#c9b48a', '#3a3f4b'];
    // Far stand: rows rising behind the far touchline.
    for (let row = 0; row < 14; row++) {
      const y = PITCH.width + 6 + row * 1.05;
      const z = 1.2 + row * 0.82;
      for (let x = -14; x <= PITCH.length + 14; x += 0.62) {
        const r = rng();
        const homeEnd = x < PITCH.length * 0.55;
        const club = r < 0.6 ? (homeEnd ? homeClub : awayClub) : r < 0.75 ? (homeEnd ? awayClub : homeClub) : null;
        const colour = club ? club.crowd[Math.floor(rng() * club.crowd.length)] : neutral[Math.floor(rng() * neutral.length)];
        this.fans.push({ x: x + rng() * 0.3, y, z, colour, side: club === homeClub ? 0 : club === awayClub ? 1 : -1, phase: rng() * 6.28, flag: rng() < 0.03, skin: ['#f1c9a5', '#c68b59', '#8d5524', '#e0ac69'][Math.floor(rng() * 4)] });
      }
    }
    // End stands behind each goal, each packed with the fans of the team attacking that end, so a
    // goal is scored right in front of the people it belongs to.
    for (const end of [0, 1]) {
      for (let row = 0; row < 10; row++) {
        const x = end === 0 ? -7 - row * 1.05 : PITCH.length + 7 + row * 1.05;
        const z = 1.2 + row * 0.82;
        for (let y = -6; y <= PITCH.width + 5; y += 0.62) {
          const club = end === 0 ? awayClub : homeClub;
          const colour = rng() < 0.75 ? club.crowd[Math.floor(rng() * club.crowd.length)] : neutral[Math.floor(rng() * neutral.length)];
          this.fans.push({ x, y: y + rng() * 0.3, z, colour, side: 1 - end, phase: rng() * 6.28, flag: rng() < 0.03, skin: '#e0ac69' });
        }
      }
    }
    this.flashes = [];
  }

  drawSky(ctx, cam, time, theme) {
    const sky = theme?.sky ?? ['#060a17', '#1b2742'];
    const g = ctx.createLinearGradient(0, 0, 0, cam.height * 0.5);
    g.addColorStop(0, sky[0]);
    g.addColorStop(1, sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cam.width, cam.height);
    if (theme && !theme.lights) return;
    // floodlight towers on the far corners
    for (const x of [-18, PITCH.length + 18]) {
      const base = cam.project(x, PITCH.width + 24, 0);
      const top = cam.project(x, PITCH.width + 24, 42);
      ctx.strokeStyle = '#2c3346';
      ctx.lineWidth = Math.max(2, top.scale * 0.9);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
      const w = top.scale * 7;
      const glow = ctx.createRadialGradient(top.x, top.y, 0, top.x, top.y, w * 3);
      glow.addColorStop(0, 'rgba(255,250,225,0.95)');
      glow.addColorStop(0.15, 'rgba(255,245,200,0.45)');
      glow.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(top.x - w * 3, top.y - w * 3, w * 6, w * 6);
      ctx.fillStyle = '#fffbe8';
      ctx.fillRect(top.x - w / 2, top.y - w * 0.3, w, w * 0.6);
    }
  }

  /** Stand structures and the crowd. `excitement` 0..1 drives the sway; `cheer` = side celebrating or -1. */
  drawStands(ctx, cam, time, excitement, cheer, snow = false) {
    this.standShape(ctx, cam, snow);
    const minX = cam.groundAt(0, cam.height * 0.5);
    for (const f of this.fans) {
      const p = cam.project(f.x, f.y, f.z);
      if (p.x < -20 || p.x > cam.width + 20 || p.y < -20 || p.y > cam.height + 20) continue;
      const s = p.scale;
      const celebrating = cheer >= 0 && f.side === cheer;
      const bounce = celebrating
        ? Math.abs(Math.sin(time * 9 + f.phase)) * 0.5
        : Math.max(0, Math.sin(time * (2 + excitement * 6) + f.phase)) * excitement * 0.22;
      const by = p.y - bounce * s;
      ctx.fillStyle = f.colour;
      ctx.fillRect(p.x - s * 0.22, by - s * 0.55, s * 0.44, s * 0.55);
      ctx.fillStyle = f.skin;
      ctx.fillRect(p.x - s * 0.13, by - s * 0.82, s * 0.26, s * 0.26);
      if (celebrating || (excitement > 0.75 && f.flag)) {
        ctx.fillStyle = f.colour;
        ctx.fillRect(p.x - s * 0.32, by - s * 1.15, s * 0.12, s * 0.45);
        ctx.fillRect(p.x + s * 0.2, by - s * 1.15, s * 0.12, s * 0.45);
      }
      if (f.flag) {
        const wave = Math.sin(time * 6 + f.phase) * s * 0.3;
        ctx.strokeStyle = '#ddd';
        ctx.lineWidth = Math.max(1, s * 0.06);
        ctx.beginPath();
        ctx.moveTo(p.x, by - s * 0.8);
        ctx.lineTo(p.x, by - s * 2.2);
        ctx.stroke();
        ctx.fillStyle = f.colour;
        ctx.beginPath();
        ctx.moveTo(p.x, by - s * 2.2);
        ctx.lineTo(p.x + s * 1.1, by - s * 2.0 + wave);
        ctx.lineTo(p.x, by - s * 1.6);
        ctx.fill();
      }
    }
    void minX;
    // camera flashes in the crowd when it is loud
    if (excitement > 0.8 && Math.random() < excitement * 0.5) {
      const f = this.fans[Math.floor(Math.random() * this.fans.length)];
      this.flashes.push({ f, life: 0.12 });
    }
    for (const fl of this.flashes) {
      const p = cam.project(fl.f.x, fl.f.y, fl.f.z + 0.5);
      ctx.fillStyle = `rgba(255,255,255,${fl.life * 7})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.scale * 0.6, 0, Math.PI * 2);
      ctx.fill();
      fl.life -= 1 / 60;
    }
    this.flashes = this.flashes.filter((fl) => fl.life > 0);
  }

  standShape(ctx, cam, snow = false) {
    const quad = (pts, colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const p = cam.project(pt[0], pt[1], pt[2]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fill();
    };
    const L = PITCH.length;
    const W = PITCH.width;
    // far stand terrace and roof edge
    quad([[-16, W + 5.5, 0], [L + 16, W + 5.5, 0], [L + 16, W + 21, 13], [-16, W + 21, 13]], snow ? '#9aa2ad' : '#232838');
    quad([[-16, W + 21, 13], [L + 16, W + 21, 13], [L + 16, W + 23, 17], [-16, W + 23, 17]], snow ? '#e8eef2' : '#3b4258');
    // end stands (snow lies on the empty steps in winter)
    quad([[-6.5, -8, 0], [-6.5, W + 6, 0], [-18, W + 6, 9.5], [-18, -8, 9.5]], snow ? '#c9ccd3' : '#20242f');
    quad([[L + 6.5, -8, 0], [L + 6.5, W + 6, 0], [L + 18, W + 6, 9.5], [L + 18, -8, 9.5]], snow ? '#c9ccd3' : '#20242f');
  }

  /**
   * Coloured smoke flares and confetti from the celebrating fans' end of the ground while a goal
   * is celebrated; the smoke drifts and thins out once play restarts.
   */
  drawFlares(ctx, cam, cheer, clubs) {
    this.smoke ??= [];
    this.confetti ??= [];
    if (cheer >= 0) {
      const club = clubs[cheer];
      // the celebrating fans the camera can see light the flares and throw the confetti
      const seen = this.fans.filter((f) => {
        const end = f.x < 0 || f.x > PITCH.length;
        if (f.side !== cheer || (!end && f.y <= PITCH.width)) return false;
        const p = cam.project(f.x, f.y, f.z);
        return p.x > 80 && p.x < cam.width - 80 && p.y > 30 && p.y < cam.height * (end ? 0.7 : 0.4);
      });
      if (seen.length) {
        this.flareFans ??= Array.from({ length: 7 }, () => seen[Math.floor(Math.random() * seen.length)]);
        for (const f of this.flareFans) {
          if (Math.random() < 0.6) this.smoke.push({ x: f.x + (Math.random() - 0.5) * 1.5, y: f.y, z: f.z + 1, r: 0.8, life: 1, colour: Math.random() < 0.75 ? '#ff5f52' : '#ffb3a8' });
        }
        for (let i = 0; i < 8; i++) {
          const f = seen[Math.floor(Math.random() * seen.length)];
          this.confetti.push({ x: f.x, y: f.y - 2, z: f.z + 6 + Math.random() * 4, vz: -1.5 - Math.random(), spin: Math.random() * 6, colour: Math.random() < 0.5 ? club.shirt : club.trim, life: 1 });
        }
      }
    } else {
      this.flareFans = null;
    }
    for (const s of this.smoke) {
      s.z += 1.6 / 60;
      s.x += 0.6 / 60;
      s.r += 0.7 / 60;
      s.life -= 0.3 / 60;
    }
    for (const c of this.confetti) {
      c.z += c.vz / 60;
      c.spin += 0.2;
      c.life -= 0.1 / 60;
    }
    this.smoke = this.smoke.filter((s) => s.life > 0).slice(-260);
    this.confetti = this.confetti.filter((c) => c.z > 0 && c.life > 0).slice(-500);
    for (const s of this.smoke) {
      const p = cam.project(s.x, s.y, s.z);
      const r = s.r * p.scale;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, hexAlpha(s.colour, 0.55 * s.life));
      g.addColorStop(1, hexAlpha(s.colour, 0));
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    // the burning flares themselves
    for (const f of this.flareFans ?? []) {
      const p = cam.project(f.x, f.y, f.z + 0.9);
      const r = p.scale * (1.2 + Math.random() * 0.4);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.5);
      g.addColorStop(0, 'rgba(255,255,220,1)');
      g.addColorStop(0.2, 'rgba(255,90,60,0.9)');
      g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r * 2.5, p.y - r * 2.5, r * 5, r * 5);
    }
    for (const c of this.confetti) {
      const p = cam.project(c.x, c.y, c.z);
      ctx.fillStyle = c.colour;
      ctx.fillRect(p.x, p.y, p.scale * 0.35 * Math.abs(Math.cos(c.spin)) + 1, p.scale * 0.22);
    }
  }

  /** Advertising boards along the far touchline and behind each goal. */
  drawBoards(ctx, cam, time) {
    const W = PITCH.width;
    const segment = 12;
    for (let i = 0; i * segment < PITCH.length + 20; i++) {
      const x0 = -10 + i * segment;
      const x1 = x0 + segment - 0.3;
      const a = cam.project(x0, W + 4, 0);
      const b = cam.project(x1, W + 4, 0);
      const c = cam.project(x1, W + 4, ctx.retro ? 1.6 : 1);
      const d = cam.project(x0, W + 4, ctx.retro ? 1.6 : 1);
      const lit = (i + Math.floor(time / 4)) % 2 === 0;
      ctx.fillStyle = lit ? '#0f1a3a' : '#2a0f2f';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
      ctx.fill();
      const text = BOARD_TEXT[(i + Math.floor(time / 4)) % BOARD_TEXT.length];
      ctx.fillStyle = lit ? '#7fd4ff' : '#ffcf5a';
      if (ctx.retro) {
        // blocky letters: one retro pixel per font pixel, centred on the board
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const cx = Math.round((a.x + b.x) / 8);
        const cy = Math.round((a.y + d.y) / 8);
        const short = text.split(' ')[0];
        if (Math.abs(b.x - a.x) / 4 > short.length * 6) pixelText(ctx, short, cx, cy - 3, { unit: 1, colour: lit ? '#7fd4ff' : '#ffcf5a', align: 'center' });
        ctx.restore();
        continue;
      }
      ctx.font = `bold ${Math.max(6, (a.y - d.y) * 0.75)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, (a.x + b.x) / 2, (a.y + d.y) / 2 + 1, Math.abs(b.x - a.x) * 0.9);
    }
  }
}

function hexAlpha(hex, a) {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, a).toFixed(3)})`;
}
