// The retro look: the world is drawn into a small 320x180 canvas, every colour is snapped to a
// fixed palette (no blends, no anti-aliasing), and the result is blown up 4x with hard edges.
const PALETTE = [
  // night sky, stands and shadows
  '#060a17', '#0f1626', '#1b2742', '#20242f', '#232838', '#2c3346', '#3b4258', '#3a3f4b', '#000000', '#111111', '#10131c',
  // grass: surround, two mown stripes, shade under players
  '#1d5a2c', '#2f8a3e', '#287a36', '#1f5e2a', '#174a22', '#3a9a4a',
  // lines, nets, ball
  '#f8faf0', '#ffffff', '#dfe5ea', '#c9ccd3', '#9aa2ad',
  // crowd neutrals and skin and hair
  '#d9d2c5', '#8f8577', '#5c6370', '#c9b48a', '#f1c9a5', '#e0ac69', '#c68b59', '#8d5524', '#5c3a21', '#1b1209', '#3b2412', '#6b4423', '#8a3b12',
  // club colours
  '#f3efe4', '#1d2b53', '#3fb27f', '#9fb8e8', '#e8622c', '#1b1b1b', '#fff4e6', '#d8d23a', '#ffb47a',
  '#2f7d4a', '#f2e9c9', '#c0392b', '#7cc495', '#6b4fc0', '#f2d24b', '#ff8fb1', '#b8a8ec',
  // interface, boards, flares, floodlights
  '#3a7bd5', '#ff8a1f', '#9fd8ff', '#b03070',
  // other pitches: day grass and sky, worn turf, snow, rain
  '#45a852', '#52b85e', '#e8eef2', '#8f7a55', '#6b5a3a', '#246b31', '#1e5a29', '#5a7fa8', '#b9d8f0',
  '#ffe14a', '#7fe7ff', '#ff6b4a', '#ff5f52', '#ffb3a8', '#c8202f', '#5be37d', '#ffd23f', '#0f1a3a', '#2a0f2f', '#7fd4ff', '#ffcf5a', '#fffbe8', '#fff1b0',
];

export class PixelScreen {
  constructor(width = 320, height = 180) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.rgb = PALETTE.map((h) => { const n = Number.parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; });
    this.lut = new Int16Array(32768).fill(-1);
  }

  /** The palette entry nearest a colour (weighted for the eye), cached per 15-bit colour. */
  nearest(r, g, b) {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let i = this.lut[key];
    if (i >= 0) return i;
    let best = 0;
    let bd = Infinity;
    for (let k = 0; k < this.rgb.length; k++) {
      const [pr, pg, pb] = this.rgb[k];
      const d = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    this.lut[key] = best;
    return best;
  }

  /** Snaps every pixel to the palette and draws the small canvas onto `target`, scaled up. */
  present(target) {
    const { width, height } = this.canvas;
    const img = this.ctx.getImageData(0, 0, width, height);
    const d = img.data;
    for (let p = 0; p < d.length; p += 4) {
      const c = this.rgb[this.nearest(d[p], d[p + 1], d[p + 2])];
      d[p] = c[0];
      d[p + 1] = c[1];
      d[p + 2] = c[2];
      d[p + 3] = 255;
    }
    this.ctx.putImageData(img, 0, 0);
    target.imageSmoothingEnabled = false;
    target.drawImage(this.canvas, 0, 0, target.canvas.width, target.canvas.height);
  }
}
