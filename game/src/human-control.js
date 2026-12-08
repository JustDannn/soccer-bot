// The human's player: WASD or the arrows to run, the mouse (or the run direction) to aim, a held
// click, Space, E or right click to pass, shoot, play it through or loft it, a click without the
// ball for a slide tackle, Q or Tab to switch player, Space to call the press, 1/2/3 for a tactic.
// These are methods of Match (mixed in by match.js), so `this` is the match.
import { MID_Y, POST_HALF, goalLineX, attackDir } from './pitch.js';
import { tryTackle, TACTICS } from './team-ai.js';
import { passToMate, passToPoint, lobToPoint, shoot } from './kicks.js';

export const HumanControl = {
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
        me.slide = 0.32;
        me.lungeDone = false;
      }
      if (input.down('Space') || input.down('KeyK')) team.pressCall = true;
    }
  },

  aimPoint(me, input, camera, move) {
    if (input.mouseAiming() && camera) {
      const g = camera.groundAt(input.mouse.x, input.mouse.y);
      if (g) return g;
    }
    const d = Math.hypot(move.x, move.y) > 0 ? move : me.facing;
    return { x: me.pos.x + d.x * 16, y: me.pos.y + d.y * 16 };
  },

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
  },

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
  },

  /** Where the ball is going: the carrier's next stride, or where a loose ball will stop. */
  switchPoint() {
    const ball = this.ball;
    const o = ball.owner;
    return o ? { x: o.pos.x + o.vel.x * 0.3, y: o.pos.y + o.vel.y * 0.3 } : ball.restPoint();
  },

  /** Outfield players by how quickly they could get to the ball's path, for switching player. */
  switchOrder(team) {
    const ball = this.ball;
    const aim = this.switchPoint();
    const score = (p) => Math.min(Math.hypot(p.pos.x - ball.pos.x, p.pos.y - ball.pos.y), Math.hypot(p.pos.x - aim.x, p.pos.y - aim.y) + 2);
    return team.players.filter((p) => p.role !== 'GK').sort((a, b) => score(a) - score(b));
  },
};
