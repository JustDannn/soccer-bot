// Results of the matches you do not play, for the cup and the league: goals drawn from each side's
// rating (a stronger side scores more, home sides a little more), and penalty shoot-outs.
import { makeRng } from './rng.js';

/** A number of goals with the given average (Poisson). */
function goals(rng, mean) {
  let n = 0;
  let p = Math.exp(-mean);
  let s = p;
  const u = rng();
  while (u > s && n < 9) {
    n++;
    p *= mean / n;
    s += p;
  }
  return n;
}

/** A simulated score for home against away. */
export function simulateScore(home, away, rng) {
  const edge = (home.rating - away.rating) / 25;
  return [goals(rng, Math.max(0.3, 1.35 + edge * 0.6 + 0.15)), goals(rng, Math.max(0.3, 1.15 - edge * 0.6))];
}

/** A penalty shoot-out: five each, then sudden death. Returns [home, away] scored. */
export function shootout(home, away, rng) {
  const score = [0, 0];
  const kick = (t) => rng() < 0.72 + (t.rating - 75) / 200;
  for (let i = 0; i < 5; i++) {
    score[0] += kick(home) ? 1 : 0;
    score[1] += kick(away) ? 1 : 0;
  }
  let round = 0;
  while (score[0] === score[1] && round++ < 20) {
    score[0] += kick(home) ? 1 : 0;
    score[1] += kick(away) ? 1 : 0;
  }
  if (score[0] === score[1]) score[0]++;
  return score;
}

/** A fresh random stream for a competition, stepped on from its saved state. */
export function competitionRng(state) {
  state.seed = (state.seed ?? 1) + 7919;
  return makeRng(state.seed);
}

/** Saves a competition to localStorage, quietly (a private window may refuse). */
export function save(key, state) {
  try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* not saved */ }
}

export function load(key) {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}
