// Instant replays. Every frame of play is recorded into a rolling buffer of the last six seconds
// (each player's spot, stride and pose, the ball and its trail, the officials). After a goal the
// last four seconds play back at half speed under a REPLAY tag; any key or click skips it.
const KEEP = 6 * 60;

function snapPlayer(p) {
  return [p, p.pos.x, p.pos.y, p.vel.x, p.vel.y, p.facing.x, p.facing.y, p.anim, p.slide, p.down, p.dive ? { ...p.dive } : null, p.celebrate, p.stun];
}

function applyPlayer(s) {
  const p = s[0];
  p.pos = { x: s[1], y: s[2] };
  p.vel = { x: s[3], y: s[4] };
  p.facing = { x: s[5], y: s[6] };
  p.anim = s[7];
  p.slide = s[8];
  p.down = s[9];
  p.dive = s[10];
  p.celebrate = s[11];
  p.stun = s[12];
}

/** Records this frame into the match's rolling buffer. */
export function recordFrame(match) {
  const b = match.ball;
  const { ref, assistants } = match.officials;
  const people = [...match.teams[0].players, ...match.teams[1].players, ref, ...assistants];
  const frame = { people: people.map(snapPlayer), ball: [b.pos.x, b.pos.y, b.pos.z, b.spin, b.trail.map((t) => ({ ...t }))] };
  match.tape ??= [];
  match.tape.push(frame);
  if (match.tape.length > KEEP) match.tape.shift();
}

/** The last `seconds` of the tape, kept aside (the tape keeps rolling). */
export function clip(match, seconds) {
  return (match.tape ?? []).slice(-Math.round(seconds * 60));
}

/** Starts playing back `frames` at `speed`; `label` is shown on screen. */
export function startReplay(match, frames, { speed = 0.5, label = 'REPLAY' } = {}) {
  if (!frames.length) return;
  match.replay = { frames, i: 0, speed, label };
}

/** Advances a running replay; true while it is still running. */
export function updateReplay(match, dt) {
  const r = match.replay;
  if (!r) return false;
  r.i += r.speed * 60 * dt;
  if (r.i >= r.frames.length - 1) match.replay = null;
  return Boolean(match.replay);
}

export function skipReplay(match) {
  match.replay = null;
}

/** Draws with the replay's frame applied to everyone, then puts the live state back. */
export function withReplayFrame(match, draw) {
  const r = match.replay;
  if (!r) return draw();
  const frame = r.frames[Math.min(r.frames.length - 1, Math.floor(r.i))];
  const { ref, assistants } = match.officials;
  const live = [...match.teams[0].players, ...match.teams[1].players, ref, ...assistants].map(snapPlayer);
  const b = match.ball;
  const liveBall = [b.pos, b.spin, b.trail];
  frame.people.forEach(applyPlayer);
  b.pos = { x: frame.ball[0], y: frame.ball[1], z: frame.ball[2] };
  b.spin = frame.ball[3];
  b.trail = frame.ball[4];
  try {
    draw();
  } finally {
    live.forEach(applyPlayer);
    [b.pos, b.spin, b.trail] = liveBall;
  }
}
