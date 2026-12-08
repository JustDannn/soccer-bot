// Staged scenes for the screenshots (?shot=<name>): each sets up a real match state, runs the
// game's own simulation forward for a moment, and freezes it. Nothing is painted in by hand.
import { Match } from './match.js';
import { CLUBS } from './clubs.js';
import { PITCH, MID_Y } from './pitch.js';
import { formationPoint } from './team-ai.js';
import { shoot, passToMate } from './kicks.js';
import { callFoul, callOffside } from './referee.js';
import { newCup, recordCupResult, CupScreen } from './cup.js';
import { newCareer, recordCareerResult, CareerScreen } from './career.js';
import { TransferScreen, marketList, bid } from './transfers.js';
import { makeRng } from './rng.js';
import { applyFormation } from './positions.js';

const STEP = 1 / 60;

function run(match, seconds, camera, zoom = 46) {
  for (let t = 0; t < seconds; t += STEP) {
    match.update(STEP, null, camera);
    camera.follow(match.focus(), STEP, zoom);
  }
}

function lineUp(match, ballX, ballY, possessionSide) {
  match.ball.place(ballX, ballY);
  for (const team of match.teams) {
    for (const p of team.players) {
      const spot = formationPoint(team, p, match.ball, team.side === possessionSide);
      p.pos = { x: spot.x, y: spot.y };
      p.vel = { x: 0, y: 0 };
      p.faceToward(match.ball.pos);
    }
  }
}

function place(p, x, y, vx = 0, vy = 0) {
  p.pos = { x, y };
  p.vel = { x: vx, y: vy };
  if (vx || vy) p.facing = { x: vx / Math.hypot(vx, vy), y: vy / Math.hypot(vx, vy) };
}

/** Plays a whole computer-vs-computer match at speed, for the full-time report. */
function simulateMatch(seed, camera) {
  const match = new Match({ home: CLUBS[0], away: CLUBS[1], halfSeconds: 150, difficulty: 1, seed, humanSide: null });
  match.snapToKickoff();
  let guard = 0;
  while (match.phase !== 'fulltime' && guard++ < 60 * 400) match.update(STEP, null, camera);
  return match;
}

export function stageScene(name, seed, camera, title) {
  const home = CLUBS[0];
  const away = CLUBS[1];
  if (name === 'cup' || name === 'career' || name === 'transfers') {
    // a cup run and a season played forward with the game's own result simulation, on a fixed seed
    const random = Math.random;
    Math.random = makeRng(seed * 7 + 3);
    const match = new Match({ home, away, halfSeconds: 600, seed, humanSide: null });
    match.snapToKickoff();
    run(match, 6, camera, 60);
    const settings = { halfSeconds: 240, difficulty: 1, day: {} };
    let screen;
    if (name === 'cup') {
      const cup = newCup(home, settings);
      recordCupResult(cup, cup.rounds[0].find((t) => t.a === home.id) ? [2, 1] : [1, 2]);
      const semi = cup.rounds[1].find((t) => t.a === home.id || t.b === home.id);
      if (semi) recordCupResult(cup, semi.a === home.id ? [2, 1] : [1, 2]);
      screen = new CupScreen(cup);
    } else {
      const career = newCareer(home, settings);
      for (const score of [[2, 0], [1, 1], [3, 2], [0, 1], [2, 2], [1, 0]]) recordCareerResult(career, score);
      if (name === 'transfers') {
        const list = marketList(career);
        bid(career, list[list.length - 1], 2);
        screen = new TransferScreen(career, () => {});
        screen.message = `${list[list.length - 1].name.toUpperCase()} SIGNS · BID FOR ${list[1].name.toUpperCase()}?`;
      } else screen = new CareerScreen(career);
    }
    Math.random = random;
    return { match, mode: name, screen };
  }
  if (name === 'title' || name === 'setup') {
    const match = new Match({ home, away, halfSeconds: 600, seed, humanSide: null });
    match.snapToKickoff();
    run(match, 6, camera, 60);
    if (name === 'setup') {
      Object.assign(title, { screen: 'setup', purpose: 'match', group: 0, home: 0, away: 1, ground: 0, season: 3, weather: 3 });
    }
    return { match, mode: 'title' };
  }
  if (name === 'fulltime') {
    let match = simulateMatch(seed, camera);
    match.occasion = 'FLOODLIGHT CUP · SEMI-FINAL';
    match.competition = 'cup';
    camera.wide();
    camera.target.x = PITCH.length / 2;
    camera.distance = 70;
    camera.update();
    return { match, mode: 'fulltime' };
  }

  const match = new Match({ home, away, halfSeconds: 240, seed, humanSide: 0 });
  const [gulls, foxes] = match.teams;
  match.half = 2;
  match.phase = 'play';
  match.stats[0].possession = 1630; match.stats[1].possession = 1410;

  if (name === 'action') {
    // 78th minute, 1-1: Marlow arrives at the edge of the box and strikes for the far top corner.
    match.clock = 78 * 60 + 9;
    match.score = [1, 1];
    match.scorers = [{ side: 1, name: 'Abara', minute: 31 }, { side: 0, name: 'Zuberi', minute: 64 }];
    lineUp(match, 86, 27, 0);
    const shooter = gulls.players[9];
    place(shooter, 86.4, 27.2, 3, 0.8);
    match.ball.place(87.1, 27.4);
    match.ball.owner = shooter;
    gulls.controlled = shooter;
    place(gulls.players[10], 93, 40, 4, -1);
    place(gulls.players[8], 88, 18, 3, 2);
    place(foxes.players[2], 90.6, 30.5, -3, -1.2);
    place(foxes.players[3], 95.5, 36.5, -2, -1);
    place(foxes.players[1], 96, 23, -2, 1);
    place(foxes.players[6], 84, 31, 3, -1);
    place(foxes.players[0], 103.2, 33.2);
    match.aim = { x: 104.8, y: 36.9 };
    match.officials.ref.pos = { x: 80.5, y: 40.5 };
    match.officials.ref.faceToward({ x: 100, y: 34 });
    gulls.tactic = 'press';
    match.stats[0].shots = 7; match.stats[0].onTarget = 3; match.stats[1].shots = 5; match.stats[1].onTarget = 2;
    camera.target.x = 84;
    camera.distance = 35;
    shoot(match, shooter, MID_Y + 3.0, 0.84, 0.25);
    run(match, 0.36, camera, 35);
    match.commentary.say('Marlow lets fly from the edge of the box!', 3, true);
    match.excitement = 0.95;
    match.frozen = true;
    return { match, mode: 'match', time: 7 };
  }

  if (name === 'var') {
    // 88th minute, 1-1: Pike is played in on the last defender's shoulder and scores; VAR checks it.
    match.clock = 87 * 60 + 40;
    match.score = [1, 1];
    match.scorers = [{ side: 1, name: 'Abara', minute: 31 }, { side: 0, name: 'Zuberi', minute: 64 }];
    lineUp(match, 84, 30, 0);
    const scorer = gulls.players[10];
    place(scorer, 92, 31, 6, 0.6);
    match.ball.place(92.6, 31.1);
    match.ball.owner = scorer;
    gulls.controlled = scorer;
    place(foxes.players[0], 103.4, 33.2);
    place(foxes.players[2], 91.6, 36, -2, 0);
    place(foxes.players[3], 93.5, 25, -2, 0);
    camera.target.x = 86;
    camera.distance = 38;
    shoot(match, scorer, MID_Y - 2.6, 0.8, -0.2);
    for (let t = 0; t < 3 && match.phase !== 'goal'; t += STEP) run(match, STEP, camera, 38);
    if (match.phase !== 'goal') match.scoreGoal(0, scorer);
    match.var = { reason: 'POSSIBLE OFFSIDE', overturn: false, lineX: 92.2, margin: -0.2, t: 0, frames: match.goalClip, spot: { x: 92, y: 31 } };
    run(match, 3.6, camera, 38);
    match.frozen = true;
    return { match, mode: 'match', time: 7 };
  }
  if (name === 'goal') {
    match.clock = 81 * 60 + 40;
    match.score = [1, 1];
    match.scorers = [{ side: 1, name: 'Abara', minute: 31 }, { side: 0, name: 'Zuberi', minute: 64 }];
    lineUp(match, 98, 30, 0);
    const scorer = gulls.players[10];
    place(scorer, 96.5, 31, 5, 1);
    place(foxes.players[0], 103.6, 34.8);
    place(foxes.players[2], 99, 33, -1, 0);
    match.ball.place(105.9, 35.9);
    match.ball.pos.z = 1.1;
    match.ball.vel = { x: 3, y: 0.5, z: -1 };
    match.ball.lastTouch = scorer;
    camera.target.x = 88;
    camera.distance = 44;
    match.scoreGoal(0, scorer);
    run(match, 1.6, camera, 44);
    match.frozen = true;
    return { match, mode: 'match', time: 9 };
  }

  if (name === 'build') {
    // 34th minute, 0-0: Hollis carries it through midfield as the Foxes press, a pass charging.
    match.half = 1;
    match.clock = 33 * 60 + 52;
    match.score = [0, 0];
    match.scorers = [];
    lineUp(match, 47, 24, 0);
    const carrier = gulls.players[7];
    place(carrier, 46.5, 23.5, 4.5, 1.2);
    match.ball.place(47.1, 23.7);
    match.ball.owner = carrier;
    gulls.controlled = carrier;
    carrier.stamina = 0.58;
    place(foxes.players[7], 50.5, 26, -5, -1.5);
    place(foxes.players[6], 49.8, 19.6, -4, 2.4);
    place(gulls.players[9], 66, 37, 5.5, 0.5);
    place(gulls.players[10], 63, 20, 5, 1);
    place(gulls.players[8], 52, 50, 4, 0);
    for (const p of foxes.players) if (p.slot >= 1 && p.slot <= 4) p.pos.x -= 3;
    camera.target.x = 52;
    run(match, 0.25, camera, 46);
    match.charge = { kind: 'pass', t: 0.42 };
    match.aim = { x: gulls.players[9].pos.x + 2, y: gulls.players[9].pos.y };
    match.previewMate = gulls.players[9];
    match.commentary.say('Hollis looks up... the Foxes close in, two of them.', 3);
    match.stats[0].passes = 142; match.stats[0].passesDone = 121; match.stats[1].passes = 118; match.stats[1].passesDone = 97;
    match.excitement = 0.45;
    match.frozen = true;
    return { match, mode: 'match', time: 5 };
  }
  if (name === 'card') {
    // 58th minute, 1-1: Castellan slides in late from behind on Marlow; the referee runs in with a yellow.
    match.clock = 58 * 60 + 21;
    match.score = [1, 1];
    match.scorers = [{ side: 1, name: 'Abara', minute: 31 }, { side: 0, name: 'Zuberi', minute: 52 }];
    lineUp(match, 70, 30, 0);
    const victim = gulls.players[9];
    const fouler = foxes.players[3];
    place(victim, 70, 30, 4, 0);
    place(fouler, 68.2, 30.6, 6, -0.3);
    match.ball.place(70.6, 30);
    match.officials.ref.pos = { x: 60, y: 41 };
    camera.target.x = 68;
    camera.distance = 34;
    fouler.slide = 0.5;
    const roll = match.rng;
    match.rng = () => 0.3; // the referee's mind is made up: a booking
    callFoul(match, fouler, victim, { slide: true, late: true });
    match.rng = roll;
    fouler.slide = 0;
    fouler.down = 0;
    run(match, 1.9, camera, 34);
    match.frozen = true;
    return { match, mode: 'match', time: 6 };
  }
  if (name === 'offside') {
    match.half = 1;
    match.clock = 23 * 60 + 5;
    match.score = [0, 0];
    match.scorers = [];
    lineUp(match, 70, 40, 0);
    const runner = gulls.players[10];
    place(runner, 86, 38, 2, 0);
    camera.target.x = 74;
    camera.distance = 40;
    callOffside(match, runner);
    run(match, 1.2, camera, 40);
    match.frozen = true;
    return { match, mode: 'match', time: 6 };
  }
  if (name === 'defend') {
    // the Foxes break; you have just switched to Hollis (Q), and Q would pick Ardent next
    match.half = 1;
    match.clock = 41 * 60 + 2;
    match.score = [0, 1];
    match.scorers = [{ side: 1, name: 'Abara', minute: 31 }];
    lineUp(match, 55, 30, 1);
    const carrier = foxes.players[7];
    place(carrier, 55, 30, -5, 0.5);
    match.ball.place(54.4, 30);
    match.ball.owner = carrier;
    camera.target.x = 52;
    run(match, 0.4, camera, 46);
    const order = match.switchOrder(gulls);
    gulls.controlled = order[1];
    gulls.nextSwitch = order[0];
    gulls.switchFlash = 0.5;
    match.frozen = true;
    return { match, mode: 'match', time: 4 };
  }
  if (name === 'tactics') {
    // 67th minute, 1-1: the Gulls manager pauses to send the team into a high press. The match is
    // played forward at speed first, so every player's stamina is what the running left them.
    match.half = 1;
    match.clock = 0;
    match.kickoff(0);
    match.snapToKickoff();
    foxes.tactic = 'press';
    run(match, 50, camera, 46);
    match.phase = 'play';
    match.goalInfo = null;
    match.half = 2;
    match.clock = 67 * 60 + 12;
    match.score = [1, 1];
    match.scorers = [{ side: 1, name: 'Abara', minute: 31 }, { side: 0, name: 'Zuberi', minute: 64 }];
    gulls.tactic = 'press';
    gulls.coached = true;
    gulls.human = false;
    match.coach = true;
    gulls.orders.line = 1;
    applyFormation(gulls, '4-3-3');
    // legs after 67 minutes: the full-backs and midfield runners have done the most running
    const legs = [0.96, 0.41, 0.63, 0.72, 0.38, 0.55, 0.47, 0.22, 0.6, 0.69, 0.51];
    gulls.players.forEach((p, i) => { p.stamina = legs[i]; });
    match.frozen = true;
    return { match, mode: 'paused', time: 4 };
  }
  // default: the live kick-off
  match.snapToKickoff();
  run(match, 3, camera);
  return { match, mode: 'match' };
}

void passToMate;
