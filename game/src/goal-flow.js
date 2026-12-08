// What happens after the ball crosses the line: the score and the scorer, the celebration run to
// the corner flag, the VAR check if there is one, the instant replay, then the kick-off. Methods
// of Match (mixed in by match.js), so `this` is the match.
import { PITCH, MID_Y, goalLineX, attackDir } from './pitch.js';
import { clip, startReplay } from './replay.js';
import { considerVar, updateVar } from './var.js';

export const GoalFlow = {
  scoreGoal(side, scorer) {
    const credited = scorer && scorer.team.side === side ? scorer : null;
    this.score[side]++;
    const minute = Math.min(this.minute(), this.half === 1 ? 45 : 90);
    const name = credited ? credited.name : `${scorer?.name ?? 'Unknown'} (o.g.)`;
    this.scorers.push({ side, name, minute });
    this.goalInfo = { side, name, minute, club: this.teams[side].club };
    this.phase = 'goal';
    this.phaseTime = 0;
    this.excitement = 1;
    this.sounds.push({ type: 'goal' });
    this.commentary.say(`GOAL! ${name} scores for ${this.teams[side].club.name} (${minute}').`, 5, true);
    for (const p of this.teams[side].players) p.celebrate = 4;
    this.goalClip = clip(this, 4);
    this.var = considerVar(this, credited, side);
    if (this.var) this.var.frames = this.goalClip;
    this.celebrator = credited ?? this.teams[side].players[9];
    this.setKickoffSpots(1 - side);
  },

  updateGoal(dt) {
    const side = this.goalInfo.side;
    const corner = { x: goalLineX(1 - side) - attackDir(side) * 3, y: this.ball.pos.y < MID_Y ? 2 : PITCH.width - 2 };
    for (const t of this.teams) {
      for (const p of t.players) {
        // the side that conceded trudges back at once; the scorers celebrate, then jog back too
        if (t.side !== side || p.role === 'GK' || this.phaseTime > 2.6) {
          p.celebrate = t.side === side ? Math.max(0, 2.6 - this.phaseTime) : 0;
          p.runTo(p.home, dt, false);
        } else if (t.side === side) {
          const target = p === this.celebrator ? corner : { x: corner.x - attackDir(side) * (2 + (p.slot % 4) * 1.5), y: corner.y + ((p.slot % 3) - 1) * 2.5 * (corner.y < MID_Y ? 1 : -1) };
          p.runTo(target, dt, true);
        }
      }
    }
    this.ball.update(dt);
    this.excitement = Math.max(this.excitement, 0.95 - this.phaseTime * 0.05);
    if (this.phaseTime < 3) return;
    if (this.var) {
      const call = updateVar(this, dt);
      if (call === 'wait') return;
      if (call === 'overturned') return this.disallowGoal();
      this.var = null;
      this.goalClip = null;
      this.commentary.say('The goal stands!', 2);
    }
    if (this.goalClip) {
      startReplay(this, this.goalClip, { speed: 0.5, label: 'REPLAY' });
      this.goalClip = null;
      return;
    }
    if (this.phaseTime > 4.5) {
      this.goalInfo = null;
      this.kickoff(1 - side);
    }
  },

  /** VAR rules the goal out for offside: the score comes off and the defenders take a free kick. */
  disallowGoal() {
    const side = this.goalInfo.side;
    const spot = this.var.spot ?? { x: PITCH.length / 2, y: MID_Y };
    this.score[side]--;
    this.scorers.pop();
    this.goalInfo = null;
    this.var = null;
    this.goalClip = null;
    for (const p of this.teams[side].players) p.celebrate = 0;
    this.commentary.say('No goal! VAR rules it out for offside.', 3, true);
    this.startRestart('freekick', 1 - side, spot.x, spot.y);
  },
};
