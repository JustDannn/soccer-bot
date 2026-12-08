// Formations and football positions. Each formation gives every one of the eleven slots a home
// spot (u: 0 at our goal line, 1 at theirs; v across the pitch) and a position: GK, CB, LB/RB,
// LWB/RWB, CDM, CM, CAM, LM/RM, LW/RW, ST/CF. The position decides the player's zone: full-backs
// overlap, the holding midfielder sits, wingers hold the width, the striker stays high.
export const FORMATIONS = {
  '4-4-2': [
    [0.02, 0.5, 'GK'], [0.2, 0.14, 'RB'], [0.17, 0.38, 'CB'], [0.17, 0.62, 'CB'], [0.2, 0.86, 'LB'],
    [0.42, 0.14, 'RM'], [0.39, 0.38, 'CM'], [0.39, 0.62, 'CM'], [0.42, 0.86, 'LM'], [0.6, 0.4, 'ST'], [0.62, 0.6, 'ST'],
  ],
  '4-3-3': [
    [0.02, 0.5, 'GK'], [0.2, 0.14, 'RB'], [0.17, 0.38, 'CB'], [0.17, 0.62, 'CB'], [0.2, 0.86, 'LB'],
    [0.42, 0.32, 'CM'], [0.33, 0.5, 'CDM'], [0.42, 0.68, 'CM'], [0.58, 0.14, 'RW'], [0.63, 0.5, 'CF'], [0.58, 0.86, 'LW'],
  ],
  '3-5-2': [
    [0.02, 0.5, 'GK'], [0.18, 0.3, 'CB'], [0.16, 0.5, 'CB'], [0.18, 0.7, 'CB'], [0.38, 0.1, 'RWB'],
    [0.42, 0.34, 'CM'], [0.33, 0.5, 'CDM'], [0.42, 0.66, 'CM'], [0.38, 0.9, 'LWB'], [0.62, 0.42, 'ST'], [0.6, 0.6, 'ST'],
  ],
  '4-2-3-1': [
    [0.02, 0.5, 'GK'], [0.2, 0.14, 'RB'], [0.17, 0.38, 'CB'], [0.17, 0.62, 'CB'], [0.2, 0.86, 'LB'],
    [0.33, 0.38, 'CDM'], [0.33, 0.62, 'CDM'], [0.52, 0.16, 'RW'], [0.52, 0.84, 'LW'], [0.64, 0.5, 'ST'], [0.52, 0.5, 'CAM'],
  ],
};

/** Old-style line of a position: GK, DF, MF or FW (used by the keeper, kick-offs and corners). */
export function lineOf(position) {
  if (position === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(position)) return 'DF';
  if (['LW', 'RW', 'ST', 'CF'].includes(position)) return 'FW';
  return 'MF';
}

/** How each position bends its spot: `push` up the pitch with the ball, `drop` back without it, `wide` holds the touchline. */
export const ZONES = {
  GK: { push: 0, drop: 0 },
  CB: { push: 0, drop: 0 },
  LB: { push: 0.03, drop: 0 }, RB: { push: 0.03, drop: 0 },
  LWB: { push: 0.05, drop: 0.02, wide: true }, RWB: { push: 0.05, drop: 0.02, wide: true },
  CDM: { push: -0.04, drop: 0.03 },
  CM: { push: 0, drop: 0 },
  CAM: { push: 0.03, drop: 0 },
  LM: { push: 0.01, drop: 0.01, wide: true }, RM: { push: 0.01, drop: 0.01, wide: true },
  LW: { push: 0.03, drop: 0, wide: true }, RW: { push: 0.03, drop: 0, wide: true },
  ST: { push: 0.04, drop: -0.02 }, CF: { push: 0.03, drop: -0.02 },
};

/** Puts a team into a formation: every player takes their slot's position and line. */
export function applyFormation(team, id) {
  const shape = FORMATIONS[id] ?? FORMATIONS['4-4-2'];
  team.formation = FORMATIONS[id] ? id : '4-4-2';
  for (const p of team.players) {
    p.position = shape[p.slot][2];
    p.role = lineOf(p.position);
  }
}

/** The slot's home spot in the team's formation. */
export function slotSpot(team, slot) {
  const shape = FORMATIONS[team.formation] ?? FORMATIONS['4-4-2'];
  return shape[slot];
}
