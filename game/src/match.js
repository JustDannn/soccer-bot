// The match: two teams, the ball, the referee's laws (kick-offs, throw-ins, corners, goal kicks,
// goals, half time and full time), the clock, the stats sheet and the commentary line. The human
// controls one player of their team at a time; everyone else is run by team-ai.js.
import { PITCH, MID_Y, POST_HALF, goalLineX, attackDir, teamToPitch, inPenaltyBox } from './pitch.js';
import { SLOT_NUMBERS, BENCH_NUMBERS } from './clubs.js';
import { makeRng } from './rng.js';
import { Ball } from './ball.js';
import { Player } from './player.js';
import { updateTeamAI, tryTackle, formationPoint, TACTICS } from './team-ai.js';
import { passToMate, passToPoint, lobToPoint, shoot } from './kicks.js';
import { Commentary } from './commentary.js';
import { ballConditions } from './weather.js';
import { makeOfficials, updateOfficials, updateStoppage, callOffside } from './referee.js';
import { notePass, checkOffside } from './offside.js';
import { applyFormation } from './positions.js';
import { DEFAULT_ORDERS } from './team-ai.js';
import { computerSubs } from './substitutions.js';
import { recordFrame, clip, startReplay, updateReplay } from './replay.js';
import { considerVar, updateVar } from './var.js';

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

  /** Keyboard and mouse drive the controlled player: run, sprint, pass, lob, shoot, tackle, press, switch. */
  humanControl(team, dt, input, camera) {
    const ball = this.ball;
    team.switchLock = Math.max(0, (team.switchLock ?? 0) - dt);
    team.switchFlash = Math.max(0, (team.switchFlash ?? 0) - dt);
    team.nextSwitch = null;
    if (ball.owner && ball.owner.team === team && ball.owner.role !== 'GK') {
      team.controlled = ball.owner;
      team.switchLock = 0;
    }
    let me = team.controlled;
    if (!ball.owner || ball.owner.team !== team) {
      const order = this.switchOrder(team);
      const nearest = order[0];
      // Q or Tab always changes player: the best-placed one first, then down the list on repeated presses
      const candidates = order.slice(0, 4);
      const at = candidates.indexOf(me);
      team.nextSwitch = at < 0 ? candidates[0] : candidates[(at + 1) % candidates.length];
      if ((input.hit('KeyQ') || input.hit('Tab')) && team.nextSwitch && team.nextSwitch !== me) {
        team.controlled = me = team.nextSwitch;
        team.switchLock = 2; // a manual choice holds for two seconds before auto-switching may take over again
        team.switchFlash = 0.6;
        team.nextSwitch = null;
      }
      const target = this.switchPoint();
      const far = me && Math.hypot(me.pos.x - target.x, me.pos.y - target.y);
      const near = nearest && Math.hypot(nearest.pos.x - target.x, nearest.pos.y - target.y);
      if (!me || (nearest && this.receiver !== me && far - near > 9 && team.switchLock <= 0)) {
        team.controlled = me = nearest;
        team.switchFlash = 0.4;
      }
    }
    if (!me) return;
    const move = input.moveVector();
    const aim = this.aimPoint(me, input, camera, move);
    this.aim = aim;
    const sprint = input.down('ShiftLeft') || input.down('ShiftRight');
    team.pressCall = false;
    for (const [code, tactic] of [['Digit1', 'press'], ['Digit2', 'balanced'], ['Digit3', 'deep']]) {
      if (input.hit(code) && team.tactic !== tactic) {
        team.tactic = tactic;
        this.commentary.say(`${team.club.name} go to a ${TACTICS[tactic].label.toLowerCase()}.`, 2);
      }
    }

    if (me.lunge > 0) {
      me.lunge -= dt;
      const tx = ball.pos.x - me.pos.x;
      const ty = ball.pos.y - me.pos.y;
      const tl = Math.hypot(tx, ty) || 1;
      me.vel = { x: (tx / tl) * 8.5, y: (ty / tl) * 8.5 };
      me.steer({ x: tx / tl, y: ty / tl }, dt, true, 1.3);
      me.slide = me.lunge;
      if (ball.owner && ball.owner.team !== team && !me.lungeDone && tl < 1.35) {
        me.lungeDone = true;
        tryTackle(this, me, ball.owner, dt, true, true);
      }
      return;
    }
    me.steer(move, dt, sprint);

    const withBall = ball.owner === me;
    const passKey = input.hit('Mouse0') || input.hit('KeyJ');
    const lobKey = input.hit('Mouse2') || input.hit('KeyL');
    const shotKey = input.hit('Space') || input.hit('KeyK');
    const throughKey = input.hit('KeyE');
    this.previewMate = withBall ? this.mateNearAim(me, aim) : null;
    if (withBall) {
      if (passKey) this.charge = { kind: 'pass', t: 0 };
      if (lobKey) this.charge = { kind: 'lob', t: 0 };
      if (shotKey) this.charge = { kind: 'shot', t: 0 };
      if (throughKey) this.charge = { kind: 'through', t: 0 };
      if (this.charge) {
        this.charge.t += dt;
        const k = this.charge.kind;
        const released = (k === 'pass' && (input.up('Mouse0') || input.up('KeyJ')))
          || (k === 'lob' && (input.up('Mouse2') || input.up('KeyL')))
          || (k === 'shot' && (input.up('Space') || input.up('KeyK')))
          || (k === 'through' && input.up('KeyE'))
          || this.charge.t > 1.1;
        if (released && me.kickCooldown <= 0) {
          const power = Math.min(1, this.charge.t / (k === 'shot' ? 0.9 : 0.7));
          this.charge = null;
          this.humanKick(me, k, power, aim);
        }
      }
    } else {
      this.charge = null;
      if (passKey && me.stun <= 0) {
        me.lunge = 0.32;
        me.lungeDone = false;
      }
      if (input.down('Space') || input.down('KeyK')) team.pressCall = true;
    }
  }

  aimPoint(me, input, camera, move) {
    if (input.mouseAiming() && camera) {
      const g = camera.groundAt(input.mouse.x, input.mouse.y);
      if (g) return g;
    }
    const d = Math.hypot(move.x, move.y) > 0 ? move : me.facing;
    return { x: me.pos.x + d.x * 16, y: me.pos.y + d.y * 16 };
  }

  humanKick(me, kind, power, aim) {
    const team = me.team;
    if (kind === 'shot') {
      const gx = goalLineX(1 - team.side);
      const towardGoal = Math.abs(aim.x - gx) < 22;
      const aimY = towardGoal ? Math.max(MID_Y - POST_HALF - 1, Math.min(MID_Y + POST_HALF + 1, aim.y)) : MID_Y + (me.pos.y - MID_Y) * -0.05;
      shoot(this, me, aimY, 0.35 + power * 0.65);
      return;
    }
    const mate = this.mateNearAim(me, aim);
    if (kind === 'through' && mate) {
      // into the space ahead of the runner, weighted so they meet it in stride
      const dir = attackDir(team.side);
      const ahead = 5 + power * 7;
      this.expectPass(me, mate);
      passToPoint(this, me, { x: mate.pos.x + dir * ahead + mate.vel.x * 0.6, y: mate.pos.y + mate.vel.y * 0.6 }, 0.25 + power * 0.4);
      this.commentary.say(`${me.name} slides it through for ${mate.name}!`, 2);
      return;
    }
    if (kind === 'lob') {
      if (mate && Math.hypot(mate.pos.x - aim.x, mate.pos.y - aim.y) < 7) lobToPoint(this, me, { x: mate.pos.x + mate.vel.x * 0.9, y: mate.pos.y + mate.vel.y * 0.9 }, mate);
      else lobToPoint(this, me, aim, null);
      return;
    }
    if (mate) passToMate(this, me, mate, power);
    else passToPoint(this, me, aim, power);
  }

  /** The team-mate the human most likely means: in the aimed direction, near the cursor. */
  mateNearAim(me, aim) {
    const ax = aim.x - me.pos.x;
    const ay = aim.y - me.pos.y;
    const al = Math.hypot(ax, ay) || 1;
    let best = null;
    let bestScore = -1e9;
    for (const m of me.team.players) {
      if (m === me) continue;
      const mx = m.pos.x - me.pos.x;
      const my = m.pos.y - me.pos.y;
      const ml = Math.hypot(mx, my) || 1;
      const cos = (mx * ax + my * ay) / (ml * al);
      if (cos < 0.82) continue;
      const score = cos * 10 - Math.hypot(m.pos.x - aim.x, m.pos.y - aim.y) * 0.25;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }

  /** Where the ball is going: the carrier's next stride, or where a loose ball will stop. */
  switchPoint() {
    const ball = this.ball;
    const o = ball.owner;
    return o ? { x: o.pos.x + o.vel.x * 0.3, y: o.pos.y + o.vel.y * 0.3 } : ball.restPoint();
  }

  /** Outfield players by how quickly they could get to the ball's path, for switching player. */
  switchOrder(team) {
    const ball = this.ball;
    const aim = this.switchPoint();
    const score = (p) => Math.min(Math.hypot(p.pos.x - ball.pos.x, p.pos.y - ball.pos.y), Math.hypot(p.pos.x - aim.x, p.pos.y - aim.y) + 2);
    return team.players.filter((p) => p.role !== 'GK').sort((a, b) => score(a) - score(b));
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
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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
