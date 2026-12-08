// The bench and substitutions: five on the bench, up to five changes a match. A player taken off
// cannot come back. Computer managers bring on fresh legs for their most tired player at a
// stoppage after the hour; the human (or the coach) makes changes from the team-talk board.
import { Player } from './player.js';
import { PITCH } from './pitch.js';

export const MAX_SUBS = 5;

/** Swaps `out` for the bench player at `benchIndex`; false if that is not allowed. */
export function makeSub(match, team, out, benchIndex) {
  const bench = team.bench[benchIndex];
  if (!bench || bench.off || bench.on || team.subsUsed >= MAX_SUBS || !team.players.includes(out)) return false;
  const r = match.rng;
  const keeper = out.role === 'GK';
  const stats = keeper ? { pace: 5.2, burst: 1.6, skill: 0.72 + r() * 0.12 } : { pace: 5.6 + r() * 0.8, burst: 1.8 + r() * 0.9, skill: 0.55 + r() * 0.3 };
  const fresh = new Player(team, out.slot, bench.name, bench.number, stats);
  fresh.position = out.position;
  fresh.role = out.role;
  fresh.pos = { x: PITCH.length / 2, y: -0.5 };
  fresh.facing = { ...out.facing };
  team.players[team.players.indexOf(out)] = fresh;
  team.bench[benchIndex] = { ...bench, on: true };
  team.bench.push({ name: out.name, number: out.number, off: true, stamina: out.stamina });
  team.subsUsed++;
  if (team.controlled === out) team.controlled = fresh;
  if (match.ball.owner === out) match.ball.owner = fresh;
  match.subShown = { club: team.club, on: fresh, off: out, t: 0 };
  match.commentary.say(`Change for ${team.club.name}: ${bench.name} on, ${out.name} off.`, 2.5);
  return true;
}

/** The most tired outfield player on the pitch, for a quick change. */
export function mostTired(team) {
  return team.players.filter((p) => p.role !== 'GK').sort((a, b) => a.stamina - b.stamina)[0] ?? null;
}

/** The first bench player who can still come on. */
export function freshLegs(team) {
  return team.bench.findIndex((b) => !b.on && !b.off);
}

/** A computer manager's changes at a stoppage: fresh legs for a spent player after the hour. */
export function computerSubs(match, team) {
  if (team.human || team.coached || match.minute() < 55 || team.subsUsed >= MAX_SUBS) return;
  for (let k = 0; k < 2 && team.subsUsed < MAX_SUBS; k++) {
    const tired = mostTired(team);
    const i = freshLegs(team);
    if (!tired || i < 0 || tired.stamina > 0.5) return;
    makeSub(match, team, tired, i);
  }
}
