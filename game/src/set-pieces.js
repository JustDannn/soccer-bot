// The laws when the ball goes out or play is stopped: throw-ins, corners, goal kicks, free kicks
// with a wall 9.15 m away, and penalties with everyone else outside the box. Methods of Match
// (mixed in by match.js), so `this` is the match.
import { PITCH, MID_Y, POST_HALF, goalLineX, attackDir } from './pitch.js';
import { formationPoint } from './team-ai.js';
import { lobToPoint, shoot } from './kicks.js';
import { computerSubs } from './substitutions.js';

export const SetPieces = {
  /** Touchlines, goal lines and the goal itself. */
  checkLaws() {
    if (this.phase !== 'play') return;
    const ball = this.ball;
    const { x, y, z } = ball.pos;
    const last = ball.lastTouch ?? this.teams[0].players[0];
    if (y < -0.12 || y > PITCH.width + 0.12) {
      const side = 1 - last.team.side;
      this.startRestart('throw', side, Math.max(1, Math.min(PITCH.length - 1, x)), y < 0 ? 0 : PITCH.width);
      return;
    }
    if (x < -0.12 || x > PITCH.length + 0.12) {
      const defending = x < 0 ? 0 : 1;
      if (Math.abs(y - MID_Y) < POST_HALF && z < PITCH.goalHeight) {
        this.scoreGoal(1 - defending, last);
        return;
      }
      const wasShot = ball.lastKick === 'shot' && Math.abs(y - MID_Y) < POST_HALF + 4;
      if (wasShot) { this.commentary.say('Agonisingly wide! The crowd was already on its feet.', 2.5, true); this.sounds.push({ type: 'ooh' }); this.excitement = 0.95; }
      if (last.team.side === defending) {
        this.stats[1 - defending].corners++;
        this.startRestart('corner', 1 - defending, defending === 0 ? 0 : PITCH.length, y < MID_Y ? 0 : PITCH.width);
      } else {
        this.startRestart('goalkick', defending, defending === 0 ? 5.5 : PITCH.length - 5.5, MID_Y + (y < MID_Y ? -6 : 6));
      }
    }
  },

  startRestart(type, side, x, y) {
    for (const t of this.teams) computerSubs(this, t);
    this.phase = 'restart';
    this.phaseTime = 0;
    this.restart = { type, side, x, y };
    this.receiver = null;
    this.passFrom = null;
    this.charge = null;
    this.whistle(type === 'corner' ? 1 : 0);
    const club = this.teams[side].club;
    const words = { throw: `Throw-in, ${club.name}.`, corner: `Corner to ${club.name}!`, goalkick: `Goal kick for ${club.name}.`, freekick: `Free kick to ${club.name}.`, penalty: `${club.name} step up for the penalty...` };
    if (type !== 'freekick' && type !== 'penalty') this.commentary.say(words[type], 2);
    else if (!this.commentary.text || this.commentary.time < 0.5) this.commentary.say(words[type], 2);
  },

  updateRestart(dt) {
    const r = this.restart;
    const team = this.teams[r.side];
    r.taker ??= r.type === 'goalkick' ? team.players[0] : r.type === 'penalty' ? this.bySlot(team, 9) : this.nearestOutfield(team, r);
    const taker = r.taker;
    const wall = r.type === 'freekick' ? this.freeKickWall(r) : null;
    for (const t of this.teams) {
      for (const p of t.players) {
        if (p.down > 0) { p.down -= dt; continue; }
        if (p === taker) p.runTo(r, dt, true);
        else if (p.role === 'GK') p.runTo({ x: goalLineX(t.side) + attackDir(t.side) * (r.type === 'penalty' ? 0.2 : 1), y: MID_Y }, dt);
        else if (wall?.has(p)) p.runTo(wall.get(p), dt, true);
        else if (r.type === 'penalty' || r.type === 'freekick') {
          // everyone else outside the box for a penalty, and 9.15 m from the ball for a free kick
          const spot = formationPoint(t, p, { pos: { x: r.x, y: r.y } }, t.side === r.side);
          if (r.type === 'penalty') {
            const gx = goalLineX(1 - r.side);
            const edge = gx - attackDir(r.side) * (PITCH.boxDepth + 1.5 + (p.slot % 3));
            spot.x = attackDir(r.side) > 0 ? Math.min(spot.x, edge) : Math.max(spot.x, edge);
          } else if (t.side !== r.side) {
            const d = Math.hypot(spot.x - r.x, spot.y - r.y);
            if (d < 9.15) { spot.x = r.x + ((spot.x - r.x) / (d || 1)) * 9.15; spot.y = r.y + ((spot.y - r.y) / (d || 1)) * 9.15; }
          }
          p.runTo(spot, dt);
        } else {
          const spot = formationPoint(t, p, { pos: { x: r.x, y: r.y } }, t.side === r.side);
          if (r.type === 'corner' && (p.role === 'FW' || p.role === 'DF' || p.slot === 6) ) {
            const gx = goalLineX(1 - r.side);
            const attacking = t.side === r.side;
            spot.x = gx - attackDir(r.side) * (attacking ? 7 + (p.slot % 4) * 2 : 4 + (p.slot % 3) * 2.5);
            spot.y = MID_Y + ((p.slot * 37) % 15 - 7);
          }
          p.runTo(spot, dt);
        }
        p.faceToward(r);
      }
    }
    if (this.phaseTime < (r.type === 'penalty' ? 2 : 1.3)) return;
    // The taker stands just inside the field facing infield, so the ball at their feet is in play.
    const bx = Math.max(0.6, Math.min(PITCH.length - 0.6, r.x));
    const by = Math.max(0.6, Math.min(PITCH.width - 0.6, r.y));
    taker.pos = { x: bx, y: by };
    taker.vel = { x: 0, y: 0 };
    taker.faceToward(r.type === 'penalty' || r.type === 'freekick' ? { x: goalLineX(1 - r.side), y: MID_Y } : { x: PITCH.length / 2, y: MID_Y });
    if (r.type === 'penalty') taker.pos = { x: bx - taker.facing.x * 0.5, y: by - taker.facing.y * 0.5 };
    this.ball.place(taker.pos.x + taker.facing.x * 0.5, taker.pos.y + taker.facing.y * 0.5);
    this.ball.owner = taker;
    this.ball.lastTouch = taker;
    this.phase = 'play';
    this.phaseTime = 0;
    if (team.human && taker.role !== 'GK') team.controlled = taker;
    else if (r.type === 'penalty') {
      const far = this.rng() < 0.5 ? -1 : 1;
      shoot(this, taker, MID_Y + far * (POST_HALF - 0.5 - this.rng() * 1.2), 0.7 + this.rng() * 0.2);
    } else if (r.type === 'freekick') {
      taker.decide = 0.35;
    } else if (r.type === 'corner') {
      const gx = goalLineX(1 - r.side);
      const target = { x: gx - attackDir(r.side) * (6 + this.rng() * 6), y: MID_Y + (this.rng() - 0.5) * 12 };
      lobToPoint(this, taker, target, this.nearestOutfield(team, target));
    } else if (r.type === 'throw') {
      taker.decide = 0.4;
    }
  },

  /** The defenders who form a wall for a free kick within shooting range, and where each stands. */
  freeKickWall(r) {
    const defending = this.teams[1 - r.side];
    const gx = goalLineX(defending.side);
    const dx = gx - r.x;
    const dy = MID_Y - r.y;
    const d = Math.hypot(dx, dy);
    if (d > 32) return null;
    const ux = dx / d;
    const uy = dy / d;
    const men = defending.players.filter((p) => p.role !== 'GK').sort((a, b) => Math.hypot(a.pos.x - r.x, a.pos.y - r.y) - Math.hypot(b.pos.x - r.x, b.pos.y - r.y)).slice(0, d < 22 ? 4 : 3);
    return new Map(men.map((p, i) => [p, { x: r.x + ux * 9.15 - uy * (i - (men.length - 1) / 2) * 0.75, y: r.y + uy * 9.15 + ux * (i - (men.length - 1) / 2) * 0.75 }]));
  },
};
