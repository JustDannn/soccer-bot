// Floodlight Derby: boots the canvas, runs the fixed-step game loop and switches between the
// title screen, the match, the team-talk board (paused) and the full-time report. ?shot=<scene> opens one of
// the staged scenes in staging.js instead (used to take the screenshots).
import { Match } from './match.js';
import { BroadcastCamera } from './camera.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { MatchRenderer } from './render-match.js';
import { drawFullTime } from './screens.js';
import { Menu } from './menu.js';
import { HUD_PREFS } from './hud.js';
import { drawTacticsBoard, handleBoard } from './tactics-board.js';
import { coachShouts } from './coach.js';
import { skipReplay } from './replay.js';
import { newCup, loadCup, myTie, recordCupResult, CupScreen } from './cup.js';
import { newCareer, loadCareer, saveCareer, myFixture, recordCareerResult, careerClub, CareerScreen } from './career.js';
import { TransferScreen } from './transfers.js';
import { clubById } from './clubs.js';
import { CLUBS } from './clubs.js';
import { stageScene } from './staging.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const sound = new Sound();
const camera = new BroadcastCamera(canvas.width, canvas.height);
const title = new Menu();
const STEP = 1 / 60;

let mode = 'title';
let match = null;
let renderer = null;
let lastSettings = null;
let time = 0;
let retro = localStorage.getItem('floodlight-smooth') !== '1';
HUD_PREFS.radar = localStorage.getItem('floodlight-radar') !== '0';

function attractMatch() {
  match = new Match({ home: CLUBS[0], away: CLUBS[1], halfSeconds: 600, difficulty: 1, seed: 11, humanSide: null });
  match.snapToKickoff();
  renderer = new MatchRenderer(ctx, match, retro);
}

let screen = null; // the cup bracket, the career hub or the transfer market
let competition = null; // { kind: 'cup' | 'career', state }

/** Opens a cup or a career from the menu's settings (or carries on a saved one). */
function openCompetition(settings) {
  if (settings.purpose === 'cup' || settings.purpose === 'cup-continue') {
    const state = settings.purpose === 'cup' ? newCup(settings.home, settings) : loadCup();
    competition = { kind: 'cup', state };
    screen = new CupScreen(state);
    mode = 'cup';
  } else {
    const state = settings.purpose === 'career' ? newCareer(settings.home, settings) : loadCareer();
    competition = { kind: 'career', state };
    screen = new CareerScreen(state);
    mode = 'career';
  }
}

/** Kicks off your cup tie or league match, as home or away, playing it or coaching it. */
function playCompetitionMatch(coach) {
  const c = competition.state;
  const fixture = competition.kind === 'cup' ? myTie(c) : myFixture(c);
  const [homeId, awayId] = competition.kind === 'cup' ? [fixture.a, fixture.b] : [fixture.home, fixture.away];
  const mineId = competition.kind === 'cup' ? c.mine : c.club;
  const team = (id) => (competition.kind === 'career' && id === mineId ? careerClub(c) : clubById(id));
  const occasion = competition.kind === 'cup' ? `${c.name} · ${['QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'][c.round]}` : `${c.leagueName} · MATCHDAY ${c.day + 1}`;
  startMatch({ ...c.settings, home: team(homeId), away: team(awayId), purpose: coach ? 'coach' : 'match', humanSide: homeId === mineId ? 0 : 1, competition: competition.kind, occasion });
}

function startMatch(settings) {
  lastSettings = settings;
  match = new Match({ ...settings, seed: Math.floor(Math.random() * 1e9), humanSide: settings.humanSide ?? 0, coach: settings.purpose === 'coach' });
  match.competition = settings.competition ?? null;
  match.occasion = settings.occasion ?? null;
  match.snapToKickoff();
  renderer = new MatchRenderer(ctx, match, retro);
  mode = 'match';
}

function step(dt) {
  time += dt;
  if (input.pressed.size) sound.start();
  if (input.hit('KeyN')) sound.toggleMute();
  if (input.hit('KeyH')) {
    HUD_PREFS.radar = !HUD_PREFS.radar;
    localStorage.setItem('floodlight-radar', HUD_PREFS.radar ? '1' : '0');
  }
  if (input.hit('KeyG')) {
    retro = !retro;
    renderer.retro = retro;
    localStorage.setItem('floodlight-smooth', retro ? '0' : '1');
  }
  if (mode === 'title') {
    match.update(dt, null, camera);
    if (match.phase === 'fulltime' || match.phase === 'goal' && match.phaseTime > 4) attractMatch();
    camera.follow(match.ball, dt, 60);
    const settings = title.handle(input);
    if (settings && (settings.purpose === 'match' || settings.purpose === 'coach')) startMatch(settings);
    else if (settings) openCompetition(settings);
  } else if (mode === 'cup' || mode === 'career' || mode === 'transfers') {
    match.update(dt, null, camera);
    if (match.phase === 'fulltime' || match.phase === 'goal' && match.phaseTime > 4 || match.teams.some((t) => t.human)) attractMatch();
    camera.follow(match.ball, dt, 60);
    const act = screen.handle(input);
    if (act === 'menu') { mode = 'title'; title.screen = 'main'; screen = null; }
    else if (act === 'play' || act === 'coach') playCompetitionMatch(act === 'coach');
    else if (act === 'transfers') { screen = new TransferScreen(competition.state, () => saveCareer(competition.state)); mode = 'transfers'; }
    else if (act === 'back') { screen = new CareerScreen(competition.state); mode = 'career'; }
    else if (act === 'new') { mode = 'title'; title.screen = 'setup'; title.purpose = 'career'; }
  } else if (mode === 'match') {
    if (input.hit('KeyP') || input.hit('Escape')) mode = 'paused';
    if (match.coach) coachShouts(match, input);
    if (match.replay && (input.hit('Space') || input.hit('Enter') || input.hit('Mouse0'))) {
      skipReplay(match);
      input.endFrame();
    }
    match.update(dt, input, camera);
    camera.follow(match.focus(), dt, match.phase === 'goal' ? 32 : 46);
    if (match.phase === 'goal' && match.phaseTime < 0.1) camera.shake = 1;
    if (match.phase === 'fulltime' && match.phaseTime > 2.5) mode = 'fulltime';
  } else if (mode === 'paused') {
    if (input.hit('KeyP') || input.hit('Escape')) mode = 'match';
    handleBoard(match, input);
    if (input.hit('KeyM') && !lastSettings?.competition) { mode = 'title'; attractMatch(); }
  } else if (mode === 'fulltime') {
    camera.follow(match.ball, dt, 70);
    if (lastSettings.competition) {
      if (input.hit('Enter')) {
        // the result goes into the cup or the league, then back to the bracket or the club
        if (competition.kind === 'cup') recordCupResult(competition.state, match.score);
        else recordCareerResult(competition.state, match.score);
        screen = competition.kind === 'cup' ? new CupScreen(competition.state) : new CareerScreen(competition.state);
        mode = competition.kind;
        attractMatch();
      }
    } else {
      if (input.hit('KeyR')) startMatch(lastSettings);
      if (input.hit('Enter')) { mode = 'title'; attractMatch(); }
    }
  }
  sound.play(match.sounds);
  sound.crowd(match.excitement);
  input.endFrame();
}

function draw() {
  renderer.draw(match, camera, time, { hud: mode === 'match' || mode === 'paused' || mode === 'fulltime', aim: mode === 'match' });
  if (mode === 'title') title.draw(ctx, time);
  if (mode === 'paused') drawTacticsBoard(ctx, match, time);
  if (mode === 'fulltime') drawFullTime(ctx, match, time);
  if (screen && (mode === 'cup' || mode === 'career' || mode === 'transfers')) screen.draw(ctx, time);
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  const scene = stageScene(shot, Number(params.get('seed') ?? 1), camera, title);
  match = scene.match;
  mode = scene.mode;
  screen = scene.screen ?? null;
  time = scene.time ?? 3;
  renderer = new MatchRenderer(ctx, match, retro);
  const frame = () => { draw(); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
} else {
  attractMatch();
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (acc >= STEP) {
      step(STEP);
      acc -= STEP;
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// A handle for play-testing from the console.
window.floodlight = { get match() { return match; }, get mode() { return mode; }, camera };
