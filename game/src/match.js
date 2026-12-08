// The match: two teams, the ball, the officials, the clock and its phases (kick-off, play, the
// referee's stoppages, restarts, goals, half time, full time), the stats sheet and the commentary.
// The human's controls (human-control.js), the set pieces (set-pieces.js) and the goal sequence
// (goal-flow.js) are mixed in from their own files; everyone the human does not control is team-ai.js.
import { PITCH, MID_Y, goalLineX, attackDir, inPenaltyBox } from './pitch.js';
import { SLOT_NUMBERS, BENCH_NUMBERS } from './clubs.js';
import { makeRng } from './rng.js';
import { Ball } from './ball.js';
import { Player } from './player.js';
import { updateTeamAI, formationPoint, TACTICS } from './team-ai.js';
import { shoot } from './kicks.js';
import { Commentary } from './commentary.js';
import { ballConditions } from './weather.js';
import { makeOfficials, updateOfficials, updateStoppage, callOffside } from './referee.js';
import { notePass, checkOffside } from './offside.js';
import { applyFormation } from './positions.js';
import { DEFAULT_ORDERS } from './team-ai.js';
import { recordFrame, updateReplay } from './replay.js';
import { HumanControl } from './human-control.js';
import { SetPieces } from './set-pieces.js';
import { GoalFlow } from './goal-flow.js';

const HALF_MATCH_SECONDS = 45 * 60;

function makeStats() {
  return { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, tacklesWon: 0, saves: 0, possession: 0, corners: 0, fouls: 0, offsides: 0 };
}

export class Match {
  constructor({ home, away, halfSeconds = 150, difficulty = 1, seed = 7, humanSide = 0, day = {}, coach = false }) {
    this.rng = makeRng(seed);
    this.ball = new Ball();
    this.day = day; // ground, season and weather (pitches.js, weather.js)
    this.ball.conditions = ballConditions(day.weather);
    this.coach = coach; // coach mode: the human manages the team and the computer plays it
    this.halfSeconds = halfSeconds;
    this.difficulty = difficulty;
    this.clock = 0;
    this.half = 1;
    this.score = [0, 0];
    this.scorers = [];
    this.stats = [makeStats(), makeStats()];
    this.sounds = [];
    this.excitement = 0.2;
    this.commentary = new Commentary(this.rng);
    this.receiver = null;
    this.passFrom = null;
    this.charge = null;
    this.goalInfo = null;
    this.restart = null;
    this.frozen = false;
    this.teams = [home, away].map((club, side) => this.makeTeam(club, side, side === humanSide && !coach));
    if (coach && humanSide != null) this.teams[humanSide].coached = true;
    this.cards = [];
    this.cardShown = null;
    this.stoppage = null;
    this.offside = null;
    this.officials = makeOfficials(this);
    this.firstKick = 0;
    this.kickoff(0);
    this.commentary.say(`Floodlights on at ${home.city}: ${home.name} against ${away.name}.`, 4);
  }

  makeTeam(club, side, human) {
    const team = { side, club, human, match: this, players: [], controlled: null, pressCall: false, tactic: 'balanced' };
    for (let slot = 0; slot < 11; slot++) {
      const r = this.rng;
      const stats = slot === 0
        ? { pace: 5.2, burst: 1.6, skill: 0.72 + r() * 0.12 }
        : { pace: 5.6 + r() * 0.8, burst: 1.8 + r() * 0.9, skill: 0.55 + r() * 0.3 };
      // a career squad's ratings shape its players: a higher rating passes and shoots straighter and runs quicker
      const rating = club.ratings?.[slot];
      if (rating) {
        stats.skill = Math.min(0.95, 0.3 + rating / 160 + (slot === 0 ? 0.1 : 0));
        if (slot) stats.pace = 5.2 + (rating - 55) / 30;
      }
      team.players.push(new Player(team, slot, club.players[slot], SLOT_NUMBERS[slot], stats));
    }
    applyFormation(team, '4-4-2');
    team.orders = { ...DEFAULT_ORDERS };
    team.bench = club.players.slice(11, 16).map((name, i) => ({ name, number: BENCH_NUMBERS[i] }));
    team.subsUsed = 0;
    return team;
  }

  /** The player in a formation slot, or the most advanced outfield player left if he was sent off. */
  bySlot(team, slot) {
    return team.players.find((p) => p.slot === slot) ?? team.players[team.players.length - 1];
  }

  opponentsOf(team) {
    return this.teams[1 - team.side];
  }

  minute() {
    return Math.floor(this.clock / 60) + 1;
  }

  /** Lines both teams up in their halves and gives the ball to the side kicking off. */
  kickoff(side) {
    this.phase = 'kickoff';
    this.phaseTime = 0;
    this.ball.place(PITCH.length / 2, MID_Y);
    this.receiver = null;
    this.passFrom = null;
    this.kickingSide = side;
    this.setKickoffSpots(side);
    for (const team of this.teams) {
      for (const p of team.players) {
        p.stun = 0;
        p.dive = null;
        p.celebrate = 0;
      }
      team.controlled = team.human ? this.bySlot(team, side === team.side ? 9 : 10) : null;
    }
  }

  /** Each player's kick-off spot (`home`) for a kick-off taken by `side`. */
  setKickoffSpots(side) {
    const centre = { pos: { x: PITCH.length / 2, y: MID_Y } };
    for (const team of this.teams) {
      for (const p of team.players) {
        const spot = formationPoint(team, p, centre, false);
        const half = team.side === 0 ? Math.min(spot.x, PITCH.length / 2 - 1.2) : Math.max(spot.x, PITCH.length / 2 + 1.2);
        p.home = { x: half, y: spot.y };
        // the side not kicking off waits outside the centre circle
        if (team.side !== side) {
          const dx = p.home.x - PITCH.length / 2;
          const dy = p.home.y - MID_Y;
          const d = Math.hypot(dx, dy);
          const clear = PITCH.circleRadius + 0.8;
          if (d < clear) {
            const ux = d > 0.01 ? dx / d : -attackDir(team.side);
            const uy = d > 0.01 ? dy / d : 0;
            p.home = { x: PITCH.length / 2 + ux * clear, y: MID_Y + uy * clear };
            if ((p.home.x - PITCH.length / 2) * attackDir(team.side) > -1.2) p.home.x = PITCH.length / 2 - attackDir(team.side) * 1.2;
          }
        }
        if (team.side === side && p.slot === 9) p.home = { x: PITCH.length / 2 - attackDir(side) * 0.6, y: MID_Y + 0.3 };
        if (team.side === side && p.slot === 10) p.home = { x: PITCH.length / 2 - attackDir(side) * 1.5, y: MID_Y - 6 };
      }
    }
  }

  /** Puts every player on their kick-off spot at once (staged scenes and the start of each half). */
  snapToKickoff() {
    for (const team of this.teams) for (const p of team.players) { p.pos = { ...p.home }; p.vel = { x: 0, y: 0 }; }
  }

  update(dt, input, camera) {
    if (this.frozen) return;
    if (this.replay) {
      updateReplay(this, dt);
      return;
    }
    if (this.phase === 'play' || this.phase === 'stoppage') recordFrame(this);
    this.sounds.length = 0;
    this.phaseTime += dt;
    this.excitement += (this.calmLevel() - this.excitement) * (1 - Math.exp(-dt * 0.8));
    this.commentary.update(dt);
    if (this.cardShown && (this.cardShown.t += dt) > 3.2) this.cardShown = null;
    if (this.subShown && (this.subShown.t += dt) > 3.2) this.subShown = null;
    switch (this.phase) {
      case 'stoppage': return updateStoppage(this, dt);
      case 'kickoff': return this.updateKickoff(dt);
      case 'play': return this.updatePlay(dt, input, camera);
      case 'restart': return this.updateRestart(dt);
      case 'goal': return this.updateGoal(dt);
      case 'halftime':
        if (this.phaseTime > 4) {
          this.half = 2;
          this.clock = HALF_MATCH_SECONDS;
          this.kickoff(1 - this.firstKick);
          this.snapToKickoff();
          this.whistle(1);
        }
        return;
      default:
    }
  }

  calmLevel() {
    const bx = this.ball.pos.x;
    const nearGoal = Math.min(bx, PITCH.length - bx);
    return 0.18 + Math.max(0, (28 - nearGoal) / 28) * 0.45;
  }

  /**
   * Everyone walks back to their kick-off spot; the referee whistles only once all 22 are in
   * place (after 7 seconds a straggler is put on their spot so the game never stalls).
   */
  updateKickoff(dt) {
    let ready = true;
    for (const team of this.teams) {
      for (const p of team.players) {
        p.runTo(p.home, dt, true);
        p.faceToward(this.ball.pos);
        if (Math.hypot(p.pos.x - p.home.x, p.pos.y - p.home.y) > 0.6) ready = false;
      }
    }
    if (!ready && this.phaseTime > 30) {
      this.snapToKickoff();
      ready = true;
    }
    if (ready && this.phaseTime > 1.2) {
      const team = this.teams[this.kickingSide];
      const taker = this.bySlot(team, 9);
      taker.pos = { x: PITCH.length / 2 - attackDir(team.side) * 0.5, y: MID_Y };
      this.ball.owner = taker;
      this.ball.lastTouch = taker;
      if (team.human) team.controlled = taker;
      else taker.decide = 0.5;
      this.phase = 'play';
      this.phaseTime = 0;
      this.whistle(1);
    }
  }

  updatePlay(dt, input, camera) {
    const prevClock = this.clock;
    this.clock += dt * (HALF_MATCH_SECONDS / this.halfSeconds);
    for (const team of this.teams) {
      if (team.human && input) this.humanControl(team, dt, input, camera);
      else if (!team.human && !team.coached) this.computerTactic(team);
      updateTeamAI(this, team, dt);
    }
    this.separatePlayers();
    updateOfficials(this, dt);
    this.ball.update(dt);
    for (const e of this.ball.events) this.sounds.push({ type: e });
    if (this.ball.events.includes('post')) this.commentary.say('Off the woodwork! The whole ground gasps.', 2.5, true), this.excitement = 1;
    this.takeControl();
    const owner = this.ball.owner;
    const holder = owner ?? this.ball.lastTouch;
    if (holder) this.stats[holder.team.side].possession += dt;
    this.checkLaws();
    const halfEnd = this.half === 1 ? HALF_MATCH_SECONDS : 2 * HALF_MATCH_SECONDS;
    if (this.phase === 'play' && prevClock < halfEnd && this.clock >= halfEnd) {
      this.clock = halfEnd;
      if (this.half === 1) {
        this.phase = 'halftime';
        this.phaseTime = 0;
        this.whistle(2);
        this.commentary.say(`Half time: ${this.teams[0].club.short} ${this.score[0]} - ${this.score[1]} ${this.teams[1].club.short}.`, 4);
      } else {
        this.phase = 'fulltime';
        this.phaseTime = 0;
        this.whistle(3);
        this.commentary.say('Full time! The referee blows for the end of the match.', 6);
      }
    }
  }

  /** The computer manager: chases the game when behind late on, sits deep to protect a late lead. */
  computerTactic(team) {
    const diff = this.score[team.side] - this.score[1 - team.side];
    const minute = this.minute();
    let tactic = 'balanced';
    if (diff < 0 && minute >= 60) tactic = 'press';
    else if (diff > 0 && minute >= 75) tactic = 'deep';
    if (tactic !== team.tactic) {
      team.tactic = tactic;
      if (this.phase === 'play') this.commentary.say(`${team.club.name} switch to ${TACTICS[tactic].label.toLowerCase()}.`, 2.5);
    }
  }

  nearestOutfield(team, pos) {
    let best = null;
    let bd = 1e9;
    for (const p of team.players) {
      if (p.role === 'GK') continue;
      const d = Math.hypot(p.pos.x - pos.x, p.pos.y - pos.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  separatePlayers() {
    const all = this.teams[0].players.concat(this.teams[1].players);
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.75 && d > 1e-4) {
          const push = (0.75 - d) / 2;
          a.pos.x -= (dx / d) * push; a.pos.y -= (dy / d) * push;
          b.pos.x += (dx / d) * push; b.pos.y += (dy / d) * push;
        }
      }
    }
  }

  /** A loose ball within reach is controlled, headed, caught or parried by the nearest player. */
  takeControl() {
    const ball = this.ball;
    if (ball.owner) return;
    let best = null;
    let bd = 1e9;
    for (const team of this.teams) {
      for (const p of team.players) {
        if (p.kickCooldown > 0 || (p.stun > 0 && !p.dive)) continue;
        const d = Math.hypot(p.pos.x - ball.pos.x, p.pos.y - ball.pos.y);
        const keeperHands = p.role === 'GK' && inPenaltyBox(team.side, p.pos.x, p.pos.y);
        const reach = keeperHands ? (p.dive ? 1.9 : 1.3) : 0.95;
        const height = keeperHands ? 2.7 : 2.1;
        if (d < reach && ball.pos.z < height && d < bd) { bd = d; best = p; }
      }
    }
    if (!best) return;
    const p = best;
    const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    const keeper = p.role === 'GK' && inPenaltyBox(p.team.side, p.pos.x, p.pos.y);
    const shotAtMe = ball.lastKick === 'shot' && ball.lastTouch && ball.lastTouch.team !== p.team;
    if (keeper && shotAtMe) {
      this.stats[p.team.side].saves++;
      const hold = 0.82 - speed * 0.016 + p.skill * 0.15;
      if (this.rng() < hold) {
        this.gainBall(p);
        this.commentary.say(`Saved! ${p.name} gathers it safely.`, 2.5, true);
      } else {
        const out = attackDir(p.team.side);
        ball.vel = { x: out * (4 + this.rng() * 5), y: (this.rng() - 0.5) * 12, z: 2 + this.rng() * 3 };
        ball.lastTouch = p;
        ball.lastKick = 'parry';
        p.kickCooldown = 0.5;
        this.commentary.say(`What a stop! ${p.name} beats it away at full stretch.`, 2.5, true);
        this.sounds.push({ type: 'save' });
      }
      this.excitement = 1;
      return;
    }
    if (ball.pos.z > 1.15 && !keeper) {
      this.header(p);
      return;
    }
    if (speed > 23 && !keeper && this.rng() < 0.6) {
      ball.vel.x *= -0.25 + this.rng() * 0.4;
      ball.vel.y = ball.vel.y * 0.3 + (this.rng() - 0.5) * 6;
      ball.vel.z = Math.abs(ball.vel.z) * 0.3 + 1.5;
      ball.lastTouch = p;
      ball.lastKick = 'deflect';
      p.kickCooldown = 0.4;
      this.sounds.push({ type: 'kick', power: 0.4 });
      return;
    }
    this.gainBall(p);
  }

  gainBall(p) {
    if (checkOffside(this, p)) return callOffside(this, p);
    const ball = this.ball;
    const from = this.passFrom;
    if (from && from !== p) {
      if (from.team === p.team) this.stats[p.team.side].passesDone++;
      else if (this.rng() < 0.35) this.commentary.say(`${p.name} reads it and steps in to intercept.`, 2);
    }
    ball.owner = p;
    ball.lastTouch = p;
    ball.lastKick = null;
    ball.vel.z = 0;
    ball.pos.z = 0;
    this.receiver = null;
    this.passFrom = null;
    p.decide = 0.15 + this.rng() * 0.2;
    this.sounds.push({ type: 'touch' });
  }

  header(p) {
    if (checkOffside(this, p)) return callOffside(this, p);
    const ball = this.ball;
    const side = p.team.side;
    const gx = goalLineX(1 - side);
    const dg = Math.hypot(gx - p.pos.x, MID_Y - p.pos.y);
    ball.lastTouch = p;
    p.kickCooldown = 0.35;
    if (dg < 16) {
      this.passFrom = null;
      const aimY = MID_Y + (this.rng() - 0.5) * PITCH.goalWidth * 0.9;
      shoot(this, p, aimY, 0.35 + this.rng() * 0.2);
      ball.vel.z = -1.5 - this.rng() * 2;
      this.commentary.say(`${p.name} rises and heads it goalward!`, 2.5, true);
    } else {
      const dir = attackDir(side);
      ball.vel = { x: dir * (6 + this.rng() * 5) + p.facing.x * 2, y: p.facing.y * 6, z: 3 + this.rng() * 2 };
      ball.lastKick = 'header';
      this.sounds.push({ type: 'kick', power: 0.5 });
    }
  }

  /** What the camera should follow: the ball in a replay, the scorer during a celebration, else the ball. */
  focus() {
    if (this.replay) {
      const r = this.replay;
      const f = r.frames[Math.min(r.frames.length - 1, Math.floor(r.i))].ball;
      return { pos: { x: f[0], y: f[1], z: f[2] }, vel: { x: 0, y: 0 } };
    }
    if (this.phase === 'goal' && this.celebrator) {
      const c = this.celebrator;
      return { pos: { x: c.pos.x, y: c.pos.y, z: 0 }, vel: c.vel };
    }
    return this.ball;
  }

  expectPass(from, mate) {
    this.passFrom = from;
    this.receiver = mate;
    this.stats[from.team.side].passes++;
    if (from.team.human && mate.role !== 'GK') from.team.controlled = mate;
  }

  onKick(player, kind, speed) {
    if (kind === 'shot') this.offside = null;
    else notePass(this, player);
    if (kind !== 'pass' && kind !== 'lob') {
      this.passFrom = null;
      this.receiver = null;
    } else if (!this.passFrom) {
      this.passFrom = player;
      this.stats[player.team.side].passes++;
    }
    this.sounds.push({ type: 'kick', power: Math.min(1, speed / 28) });
    if (kind === 'shot') {
      this.commentary.say(this.commentary.shotLine(player), 2.5, true);
      this.excitement = Math.max(this.excitement, 0.85);
    } else if (kind === 'lob' && this.rng() < 0.5) {
      this.commentary.say(`${player.name} lifts it long...`, 2);
    }
  }

  onTackle(tackler, carrier, won) {
    this.offside = null;
    if (won) {
      this.stats[tackler.team.side].tacklesWon++;
      if (this.rng() < 0.6) this.commentary.say(`${tackler.name} times the tackle and wins it clean.`, 2);
      this.sounds.push({ type: 'tackle' });
    } else if (this.rng() < 0.3) {
      this.commentary.say(`${carrier.name} rides the challenge and skips away.`, 2);
    }
  }

  whistle(count) {
    this.sounds.push({ type: 'whistle', count });
  }
}

// the human's controls, the set pieces and the goal sequence live in their own files
Object.assign(Match.prototype, HumanControl, SetPieces, GoalFlow);
