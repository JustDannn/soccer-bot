// The grounds a match can be played at (floodlit night, an afternoon kick-off, a worn old ground)
// and the full look of a match day: ground + season + weather folded into one theme that the
// renderers read (sky, grass, lines, floodlights, bare turf, leaves, snow on the stands).
import { WEATHER, SEASONS } from './weather.js';

export const GROUNDS = [
  { id: 'floodlit', name: 'FLOODLIT NIGHT', sky: ['#060a17', '#1b2742'], lights: true, worn: false },
  { id: 'day', name: 'AFTERNOON SUN', sky: ['#5a7fa8', '#b9d8f0'], lights: false, worn: false },
  { id: 'worn', name: 'OLD QUARRY GROUND', sky: ['#0f1626', '#3b4258'], lights: true, worn: true },
];

export function groundById(id) {
  return GROUNDS.find((g) => g.id === id) ?? GROUNDS[0];
}

/** One theme from a ground, a season and the weather. */
export function matchDay({ ground = 'floodlit', season = 'autumn', weather = 'clear' } = {}) {
  const g = groundById(ground);
  const s = SEASONS.find((x) => x.id === season) ?? SEASONS[2];
  const w = WEATHER.find((x) => x.id === weather) ?? WEATHER[0];
  const snowy = w.id === 'snow';
  return {
    ground: g, season: s, weather: w,
    sky: w.sky ?? g.sky,
    lights: g.lights,
    worn: g.worn,
    grass: snowy ? ['#c9ccd3', '#e8eef2', '#9aa2ad'] : s.grass,
    lines: snowy ? '#3a7bd5' : null,
    ball: snowy ? '#ff8a1f' : '#ffffff',
    leaves: s.leaves,
    standSnow: s.id === 'winter' || snowy,
  };
}

/** A small picture of a match day for the setup screen: sky, a stand, striped grass, weather. */
export function drawPitchPreview(ctx, theme, x, y, w, h, time) {
  const sky = Math.round(h * 0.3 / 4) * 4;
  ctx.fillStyle = theme.sky[0];
  ctx.fillRect(x, y, w, sky / 2);
  ctx.fillStyle = theme.sky[1];
  ctx.fillRect(x, y + sky / 2, w, sky / 2);
  ctx.fillStyle = theme.standSnow ? '#e8eef2' : '#232838';
  ctx.fillRect(x, y + sky - 12, w, 12);
  for (let i = 0; i < w; i += 8) {
    ctx.fillStyle = ['#d9d2c5', '#c8202f', '#8f8577', '#1d2b53'][(i / 8) % 4];
    ctx.fillRect(x + i + 2, y + sky - 8, 4, 4);
  }
  ctx.fillStyle = theme.lights ? '#fffbe8' : '#ffe14a';
  if (theme.lights) {
    ctx.fillRect(x + 8, y + 8, 12, 8);
    ctx.fillRect(x + w - 20, y + 8, 12, 8);
  } else ctx.fillRect(x + w - 28, y + 6, 16, 16);
  const gy = y + sky;
  const gh = h - sky;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = theme.grass[i % 2];
    ctx.fillRect(x + (i * w) / 8, gy, w / 8, gh);
  }
  ctx.fillStyle = theme.lines ?? '#f8faf0';
  ctx.fillRect(x + w / 2 - 2, gy, 4, gh);
  ctx.fillRect(x, gy + 4, w, 4);
  if (theme.worn) {
    ctx.fillStyle = '#8f7a55';
    ctx.fillRect(x + w / 2 - 20, gy + gh / 2 - 8, 40, 16);
    ctx.fillRect(x + 4, gy + gh / 2 - 8, 20, 16);
    ctx.fillRect(x + w - 24, gy + gh / 2 - 8, 20, 16);
  }
  if (theme.leaves) {
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = theme.leaves[i % theme.leaves.length];
      ctx.fillRect(x + ((i * 53) % (w - 4)), gy + 8 + ((i * 29) % (gh - 12)), 4, 4);
    }
  }
  const kind = theme.weather.id;
  if (kind === 'rain' || kind === 'snow') {
    ctx.fillStyle = kind === 'rain' ? '#9aa2ad' : '#ffffff';
    for (let i = 0; i < 24; i++) ctx.fillRect(x + ((i * 37 + Math.floor(time * 20)) % (w - 4)), y + ((i * 23 + Math.floor(time * (kind === 'rain' ? 120 : 20))) % (h - 8)), 4, kind === 'rain' ? 8 : 4);
  }
  if (kind === 'fog') {
    ctx.fillStyle = 'rgba(201,204,211,0.55)';
    ctx.fillRect(x, y, w, h);
  }
  if (kind === 'cloudy' || kind === 'wind') {
    ctx.fillStyle = '#9aa2ad';
    ctx.fillRect(x + 20, y + 6, 40, 8);
    ctx.fillRect(x + 90, y + 10, 48, 8);
  }
}
