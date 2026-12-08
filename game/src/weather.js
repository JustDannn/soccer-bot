// Seasons and weather. A season colours the grass (and scatters autumn leaves); the weather is drawn
// over the match (rain, snow, fog, cloud, wind) and changes how the ball moves: rain makes it skid
// on, snow holds it up, wind drifts anything in the air.
export const SEASONS = [
  { id: 'spring', name: 'SPRING', grass: ['#2f8a3e', '#3a9a4a', '#1f5e2a'], leaves: ['#ff8fb1', '#ffffff'] },
  { id: 'summer', name: 'SUMMER', grass: ['#45a852', '#52b85e', '#2f8a3e'], leaves: null },
  { id: 'autumn', name: 'AUTUMN', grass: ['#287a36', '#2f8a3e', '#1d5a2c'], leaves: ['#ff8a1f', '#ffcf5a', '#8a3b12'] },
  { id: 'winter', name: 'WINTER', grass: ['#246b31', '#287a36', '#174a22'], leaves: null },
];

export const WEATHER = [
  { id: 'clear', name: 'CLEAR', roll: 1, drift: 0 },
  { id: 'cloudy', name: 'CLOUDY', roll: 1, drift: 0, sky: ['#2c3346', '#5c6370'] },
  { id: 'rain', name: 'RAIN', roll: 0.7, drift: 0, sky: ['#10131c', '#2c3346'] },
  { id: 'snow', name: 'SNOW', roll: 1.5, drift: 0, sky: ['#1b2742', '#5a7fa8'] },
  { id: 'fog', name: 'FOG', roll: 1, drift: 0, sky: ['#5c6370', '#9aa2ad'] },
  { id: 'wind', name: 'WIND', roll: 1, drift: 2.2, sky: ['#1b2742', '#3b4258'] },
];

/**
 * How the weather moves the ball: `roll` scales the grass's grip on a rolling ball (rain under 1,
 * so it skids on; snow over 1, so it dies), `drift` is the crosswind in m/s² on a ball in the air.
 */
export function ballConditions(id) {
  const w = WEATHER.find((x) => x.id === id) ?? WEATHER[0];
  return { roll: w.roll, drift: w.drift };
}

/** Rain, snow, fog, wind-blown leaves over the whole view, in the canvas's own pixels. */
export function drawWeather(ctx, theme, time) {
  const kind = theme.weather.id;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const u = ctx.retro ? 1 : 4; // one retro pixel
  const cols = W / u;
  const rows = H / u;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (kind === 'rain') {
    ctx.fillStyle = '#9aa2ad';
    for (let i = 0; i < 150; i++) {
      const x = Math.floor((i * 97.3 + time * 30) % cols);
      const y = Math.floor((i * 53.1 + time * (150 + (i % 4) * 20)) % rows);
      for (let k = 0; k < 3; k++) ctx.fillRect((x - k) * u, (y - k * 2) * u, u, 2 * u);
    }
  } else if (kind === 'snow') {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 150; i++) {
      const x = Math.floor(((i * 71.7 + Math.sin(time * 0.8 + i) * 4 + time * 6) % cols + cols) % cols);
      const y = Math.floor((i * 37.9 + time * (12 + (i % 5) * 4)) % rows);
      const big = i % 4 === 0 ? 2 : 1;
      ctx.fillRect(x * u, y * u, big * u, big * u);
    }
  } else if (kind === 'fog') {
    // banks of mist, thicker towards the far side of the ground
    for (let y = 0; y < rows; y += 2) {
      const thick = Math.max(0, 0.55 - (y / rows) * 0.5);
      ctx.fillStyle = `rgba(201,204,211,${thick.toFixed(2)})`;
      ctx.fillRect(0, y * u, W, 2 * u);
    }
  } else if (kind === 'wind') {
    ctx.fillStyle = '#c9ccd3';
    for (let i = 0; i < 40; i++) {
      const x = Math.floor((i * 83.1 + time * 90) % (cols + 20)) - 10;
      const y = Math.floor((i * 41.3) % rows);
      ctx.fillRect(x * u, y * u, 6 * u, u);
    }
  }
  if (theme.leaves && kind !== 'snow') {
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = theme.leaves[i % theme.leaves.length];
      const x = Math.floor(((i * 61.3 + time * (kind === 'wind' ? 40 : 8) + Math.sin(time * 2 + i) * 3) % cols + cols) % cols);
      const y = Math.floor((i * 29.7 + time * 10) % rows);
      ctx.fillRect(x * u, y * u, u, u);
    }
  }
  ctx.restore();
}
