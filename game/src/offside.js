// The offside law. When a team-mate passes, every attacker beyond the second-last defender (and
// beyond the ball, in the opponents' half) is in an offside position; if one of them is the next
// to play the ball, the assistant raises the flag. The assistant only sees it when it is clear
// (more than half a metre): tighter ones play on, and VAR can still look at them if a goal follows.
import { PITCH } from './pitch.js';
import { pitchToTeamU } from './pitch.js';

export const ASSISTANT_SEES = 0.5; // metres beyond the line the assistant flags by eye

/** The offside line for attackers of `team`: team-relative u of the opponents' second-last player. */
export function offsideLineU(match, team) {
  const us = match.opponentsOf(team).players.map((o) => pitchToTeamU(team.side, o.pos.x)).sort((a, b) => b - a);
  return us[1] ?? 1;
}

/** How far (metres) `mate` stands beyond the offside line as `passer` plays it; 0 or less is onside. */
export function isOffside(match, passer, mate) {
  const side = passer.team.side;
  const u = pitchToTeamU(side, mate.pos.x);
  const line = Math.max(offsideLineU(match, passer.team), pitchToTeamU(side, match.ball.pos.x), 0.5);
  return (u - line) * PITCH.length;
}

/** Called on every pass: notes who was offside, and by how much, at the moment it was played. */
export function notePass(match, passer) {
  const margins = new Map();
  for (const m of passer.team.players) if (m !== passer && m.role !== 'GK') margins.set(m, isOffside(match, passer, m));
  const lineU = offsideLineU(match, passer.team);
  const lineX = passer.team.side === 0 ? lineU * PITCH.length : PITCH.length - lineU * PITCH.length;
  match.offside = { side: passer.team.side, passer, margins, lineX };
}

/**
 * Called when `p` plays the ball: true when the flag goes up (the caller stops play). An offside
 * too tight for the assistant is remembered in `match.lastAttack` for VAR.
 */
export function checkOffside(match, p) {
  const o = match.offside;
  match.offside = null;
  if (!o || p.team.side !== o.side || p === o.passer) return false;
  const margin = o.margins.get(p) ?? -9;
  match.lastAttack = { player: p, margin, side: o.side, lineX: o.lineX };
  if (margin > ASSISTANT_SEES) {
    match.stats[o.side].offsides = (match.stats[o.side].offsides ?? 0) + 1;
    return true;
  }
  return false;
}
