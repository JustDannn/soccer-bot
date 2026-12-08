// The officials and the stoppages they run. The referee shadows play from a diagonal; two assistants
// run the near touchline level with the offside line. A foul is a short scene: the whistle, the
// fouled player down, the referee running in, a yellow or red card held up, then the free kick (or
// the penalty, inside the box). Offside: the assistant's flag goes up, then the free kick.
import { PITCH, MID_Y, attackDir, inPenaltyBox, goalLineX } from './pitch.js';
import { Player } from './player.js';
import { offsideLineU } from './offside.js';

const KIT = { name: 'Referee', short: 'REF', shirt: '#1b1b1b', trim: '#ffe14a', shorts: '#1b1b1b', socks: '#1b1b1b', number: '#ffe14a', keeper: '#1b1b1b', crowd: [] };
const ASSIST_KIT = { ...KIT, shirt: '#ffe14a', trim: '#1b1b1b' };

/** The referee and the two assistants, as figures on the pitch that the renderer draws like players. */
export function makeOfficials(match) {
  const crew = (club) => ({ side: 0, club, match, players: [], human: false });
  const ref = new Player(crew(KIT), 5, 'Referee', '', { pace: 6.2, burst: 1.4, skill: 1 });
  ref.role = 'REF';
  ref.pos = { x: PITCH.length / 2 - 8, y: MID_Y + 10 };
  const assistants = [0, 1].map((half) => {
    const a = new Player(crew(ASSIST_KIT), 5, 'Assistant', '', { pace: 6.5, burst: 1.2, skill: 1 });
    a.role = 'REF';
    a.half = half;
    a.flag = 0; // seconds the flag stays raised
    a.pos = { x: half === 0 ? 30 : PITCH.length - 30, y: -1.6 };
    return a;
  });
  return { ref, assistants };
}

/** Moves the officials: the referee keeps a diagonal off the ball, the assistants track the last defender. */
export function updateOfficials(match, dt) {
  const { ref, assistants } = match.officials;
  const s = match.stoppage;
  if (s && s.kind === 'foul') {
    const target = { x: s.fouler.pos.x - 1.4, y: s.fouler.pos.y - 1.2 };
    ref.runTo(target, dt, true);
    ref.faceToward(s.fouler.pos);
  } else {
    const ball = match.ball.pos;
    const target = { x: Math.max(4, Math.min(PITCH.length - 4, ball.x - 9)), y: Math.max(3, Math.min(PITCH.width - 3, ball.y + (ball.y < MID_Y ? 11 : -11))) };
    if (Math.hypot(target.x - ref.pos.x, target.y - ref.pos.y) > 3) ref.runTo(target, dt, Math.hypot(target.x - ref.pos.x, target.y - ref.pos.y) > 14);
    else ref.steer({ x: 0, y: 0 }, dt);
    ref.faceToward(ball);
  }
  ref.celebrate = s && s.card && s.t > s.cardAt ? 1 : 0; // arm up with the card
  ref.holding = s?.card === 'red' ? '#c8202f' : '#ffe14a';
  for (const a of assistants) {
    // each assistant runs level with the second-last defender of the team defending their half
    const defenders = match.teams[a.half];
    const attackers = match.teams[1 - a.half];
    const lineU = offsideLineU(match, attackers);
    const lineX = attackers.side === 0 ? lineU * PITCH.length : PITCH.length - lineU * PITCH.length;
    const lo = a.half === defenders.side ? 0 : PITCH.length / 2;
    const x = defenders.side === 0 ? Math.min(PITCH.length / 2, lineX) : Math.max(PITCH.length / 2, lineX);
    a.runTo({ x: Math.max(lo === 0 ? 1 : PITCH.length / 2, Math.min(lo === 0 ? PITCH.length / 2 : PITCH.length - 1, x)), y: -1.6 }, dt, true);
    a.faceToward({ x: a.pos.x, y: MID_Y });
    a.flag = Math.max(0, a.flag - dt);
    a.celebrate = a.flag > 0 ? 1 : 0;
    a.holding = '#ff5f52';
  }
}

/** Starts the foul scene; `slide` and `late` make a card more likely. */
export function callFoul(match, fouler, victim, { slide = false, late = false } = {}) {
  const rng = match.rng;
  const side = victim.team.side;
  const inBox = inPenaltyBox(1 - side, victim.pos.x, victim.pos.y);
  let card = null;
  const roll = rng();
  if (late && slide && roll < 0.06) card = 'red';
  else if (roll < (late && slide ? 0.4 : slide ? 0.18 : late ? 0.12 : 0.04)) card = fouler.yellow ? 'red' : 'yellow';
  match.stats[fouler.team.side].fouls = (match.stats[fouler.team.side].fouls ?? 0) + 1;
  victim.down = 2.6;
  victim.vel = { x: 0, y: 0 };
  match.ball.owner = null;
  match.ball.vel = { x: match.ball.vel.x * 0.2, y: match.ball.vel.y * 0.2, z: 0 };
  const restart = inBox
    ? { type: 'penalty', side, x: goalLineX(1 - side) - attackDir(side) * PITCH.spotDistance, y: MID_Y }
    : { type: 'freekick', side, x: victim.pos.x, y: victim.pos.y };
  beginStoppage(match, { kind: 'foul', fouler, victim, card, cardAt: card ? 1.3 : 99, length: card ? 3.4 : 1.6, restart });
  const words = inBox ? `Penalty! ${fouler.name} brings down ${victim.name}.` : slide ? `${fouler.name} slides in late on ${victim.name}. Free kick.` : `Foul by ${fouler.name} on ${victim.name}.`;
  match.commentary.say(words, 2.5, inBox);
  if (inBox) match.excitement = 1;
}

/** Starts the offside scene: the near assistant's flag goes up. */
export function callOffside(match, player) {
  const side = 1 - player.team.side;
  const a = match.officials.assistants.reduce((best, x) => (Math.abs(x.pos.x - player.pos.x) < Math.abs(best.pos.x - player.pos.x) ? x : best));
  a.flag = 2.4;
  match.ball.owner = null;
  match.ball.vel = { x: 0, y: 0, z: 0 };
  beginStoppage(match, { kind: 'offside', player, length: 2.0, restart: { type: 'freekick', side, x: player.pos.x, y: player.pos.y } });
  match.commentary.say(`Flag's up! ${player.name} is offside.`, 2.5);
}

function beginStoppage(match, s) {
  match.phase = 'stoppage';
  match.phaseTime = 0;
  match.stoppage = { ...s, t: 0 };
  match.receiver = null;
  match.passFrom = null;
  match.charge = null;
  match.offside = null;
  match.whistle(1);
}

/** Runs a stoppage: everyone pulls up, the referee does his job, then the restart. */
export function updateStoppage(match, dt) {
  const s = match.stoppage;
  s.t += dt;
  for (const t of match.teams) for (const p of t.players) {
    if (p.down > 0) { p.down -= dt; p.vel = { x: 0, y: 0 }; continue; }
    p.steer({ x: 0, y: 0 }, dt);
  }
  match.ball.update(dt);
  updateOfficials(match, dt);
  if (s.card && !s.booked && s.t > s.cardAt) {
    s.booked = true;
    book(match, s.fouler, s.card);
  }
  if (s.t >= s.length) {
    match.stoppage = null;
    match.startRestart(s.restart.type, s.restart.side, s.restart.x, s.restart.y);
  }
}

/** Writes a card in the book; a red (or a second yellow) sends the player off. */
function book(match, p, colour) {
  const team = p.team;
  const minute = match.minute();
  if (colour === 'yellow') p.yellow = (p.yellow ?? 0) + 1;
  match.cards.push({ side: team.side, name: p.name, colour, minute, number: p.number });
  match.cardShown = { name: p.name, number: p.number, club: team.club, colour, second: colour === 'red' && p.yellow > 0, t: 0 };
  match.sounds.push({ type: 'ooh' });
  if (colour === 'red') {
    match.commentary.say(`Red card! ${p.name} is sent off. ${team.club.name} are down to ${team.players.length - 1}.`, 3, true);
    const i = team.players.indexOf(p);
    if (i >= 0) team.players.splice(i, 1);
    team.sentOff = [...(team.sentOff ?? []), p];
    if (team.controlled === p) team.controlled = null;
  } else {
    match.commentary.say(`Yellow card for ${p.name}.`, 2.5, true);
  }
}

/** True when the tackle was a foul: late from behind, a reckless slide, or just mistimed. */
export function judgeTackle(match, tackler, carrier, { won, frontal, slide }) {
  const late = !frontal;
  const chance = (won ? 0.02 : 0.07) + (late ? 0.09 : 0) + (slide ? 0.08 : 0) + (slide && late ? 0.16 : 0);
  if (match.rng() >= chance) return false;
  callFoul(match, tackler, carrier, { slide, late });
  return true;
}

