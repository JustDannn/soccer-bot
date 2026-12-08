// Pitch geometry in metres: x runs along the pitch (left goal at x = 0, right goal at x = LENGTH),
// y runs across it (the near touchline, closest to the camera, at y = 0), z is height.
export const PITCH = {
  length: 105,
  width: 68,
  goalWidth: 7.32,
  goalHeight: 2.44,
  goalDepth: 2.2,
  boxDepth: 16.5,
  boxWidth: 40.32,
  sixDepth: 5.5,
  sixWidth: 18.32,
  spotDistance: 11,
  circleRadius: 9.15,
  cornerRadius: 1,
  ballRadius: 0.11,
};

export const MID_Y = PITCH.width / 2;
export const POST_HALF = PITCH.goalWidth / 2;

/** The goal line x of a side: side 0 defends x = 0, side 1 defends x = LENGTH. */
export function goalLineX(side) {
  return side === 0 ? 0 : PITCH.length;
}

/** Unit direction (along x) a team attacks in, from the side it defends. */
export function attackDir(side) {
  return side === 0 ? 1 : -1;
}

/** Converts a team-relative point (u: 0 at own goal, 1 at the opponents'; v: 0..1 across) to pitch metres. */
export function teamToPitch(side, u, v) {
  const x = side === 0 ? u * PITCH.length : PITCH.length - u * PITCH.length;
  return { x, y: v * PITCH.width };
}

/** The reverse of teamToPitch: how far up the pitch (0..1) a point is for the team defending `side`. */
export function pitchToTeamU(side, x) {
  return side === 0 ? x / PITCH.length : 1 - x / PITCH.length;
}

export function inPenaltyBox(side, x, y) {
  const depth = side === 0 ? x : PITCH.length - x;
  return depth >= 0 && depth <= PITCH.boxDepth && Math.abs(y - MID_Y) <= PITCH.boxWidth / 2;
}

export function clampToPitch(p, margin = 0.5) {
  p.x = Math.max(-margin, Math.min(PITCH.length + margin, p.x));
  p.y = Math.max(-margin, Math.min(PITCH.width + margin, p.y));
  return p;
}

export const dist2 = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
