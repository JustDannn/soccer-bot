// The front end, over a live computer-vs-computer match: the main menu (play a match, coach mode,
// the cup, a career, the controls) and the setup screen where you pick a league or the nations,
// both teams, the ground, the season, the weather, the match length and the level.
import { LEAGUES, NATIONS } from './clubs.js';
import { GROUNDS, matchDay, drawPitchPreview } from './pitches.js';
import { SEASONS, WEATHER } from './weather.js';
import { panel } from './hud.js';
import { pixelText, fitText } from './pixel-font.js';
import { drawKit, button, inside, drawControls } from './screens.js';
import { loadCareer } from './career.js';
import { loadCup } from './cup.js';

export const LENGTHS = [{ label: '2 MIN HALVES', seconds: 120 }, { label: '4 MIN HALVES', seconds: 240 }, { label: '6 MIN HALVES', seconds: 360 }];
export const LEVELS = [{ label: 'AMATEUR', value: 0.6 }, { label: 'PRO', value: 1 }, { label: 'LEGEND', value: 1.5 }];
const GROUPS = [...LEAGUES.map((l) => ({ name: l.name.toUpperCase(), teams: l.clubs })), { name: 'NATIONS', teams: NATIONS }];
const ITEMS = [
  { id: 'match', label: 'PLAY MATCH', note: 'YOU PLAY: PASS, SHOOT, TACKLE' },
  { id: 'coach', label: 'COACH MODE', note: 'YOU MANAGE: XI, SHAPE, ORDERS, SUBS' },
  { id: 'cup', label: 'CUP', note: '8 TEAMS, KNOCKOUT, PENALTIES' },
  { id: 'career', label: 'CAREER', note: 'A SEASON, TABLE, TRANSFERS, BUDGET' },
  { id: 'controls', label: 'CONTROLS', note: 'KEYBOARD AND MOUSE' },
];
const TITLES = { match: 'MATCH SETUP', coach: 'COACH MODE: SETUP', cup: 'CUP: PICK YOUR TEAM', career: 'CAREER: PICK YOUR CLUB' };

const step = (v, d, n) => (v + d + n) % n;

export class Menu {
  constructor() {
    this.screen = 'main';
    this.cursor = 0;
    this.purpose = 'match';
    this.group = 0;
    this.home = 0;
    this.away = 1;
    this.ground = 0;
    this.season = 2;
    this.weather = 0;
    this.length = 0;
    this.level = 1;
    this.buttons = [];
  }

  /** The settings the setup screen shows, as a match, a cup or a career starts from them. */
  settings() {
    const teams = GROUPS[this.group].teams;
    return {
      purpose: this.purpose,
      home: teams[this.home % teams.length],
      away: teams[this.away % teams.length],
      group: GROUPS[this.group].name,
      teams,
      halfSeconds: LENGTHS[this.length].seconds,
      difficulty: LEVELS[this.level].value,
      day: { ground: GROUNDS[this.ground].id, season: SEASONS[this.season].id, weather: WEATHER[this.weather].id },
    };
  }

  /** Keys and clicks; returns the settings once a match, cup or career should start. */
  handle(input) {
    const clicked = input.hit('Mouse0') ? this.buttons.find((b) => inside(input.mouse, b)) : null;
    if (this.screen === 'main') {
      if (input.hit('ArrowUp') || input.hit('KeyW')) this.cursor = step(this.cursor, -1, ITEMS.length);
      if (input.hit('ArrowDown') || input.hit('KeyS')) this.cursor = step(this.cursor, 1, ITEMS.length);
      let pick = input.hit('Enter') ? ITEMS[this.cursor].id : null;
      if (clicked) pick = clicked.id;
      if (pick === 'controls') this.screen = 'controls';
      else if (pick === 'career' && loadCareer()) return { purpose: 'career-continue' };
      else if (pick === 'cup' && loadCup() && !loadCup().champion) return { purpose: 'cup-continue' };
      else if (pick) {
        this.purpose = pick;
        this.screen = 'setup';
        if (pick === 'career' && this.group === GROUPS.length - 1) this.group = 0;
      }
      return null;
    }
    if (input.hit('Escape') || clicked?.id === 'back') {
      this.screen = 'main';
      return null;
    }
    if (this.screen !== 'setup') return null;
    const n = GROUPS[this.group].teams.length;
    const groups = this.purpose === 'career' ? GROUPS.length - 1 : GROUPS.length;
    const act = (id) => {
      if (id === 'group') { this.group = step(this.group, 1, groups); this.home = 0; this.away = 1; }
      if (id?.startsWith('tab')) { this.group = Number(id.slice(3)); this.home = 0; this.away = 1; }
      if (id === 'home-') this.home = step(this.home, -1, n);
      if (id === 'home+') this.home = step(this.home, 1, n);
      if (id === 'away-') this.away = step(this.away, -1, n);
      if (id === 'away+') this.away = step(this.away, 1, n);
      if (id === 'ground') this.ground = step(this.ground, 1, GROUNDS.length);
      if (id?.startsWith('ground')) { const g = Number(id.slice(6)); if (!Number.isNaN(g)) this.ground = g; }
      if (id === 'season') this.season = step(this.season, 1, SEASONS.length);
      if (id?.startsWith('season') && id.length > 6) this.season = Number(id.slice(6));
      if (id === 'weather') this.weather = step(this.weather, 1, WEATHER.length);
      if (id?.startsWith('weather') && id.length > 7) this.weather = Number(id.slice(7));
      if (id === 'length') this.length = step(this.length, 1, LENGTHS.length);
      if (id === 'level') this.level = step(this.level, 1, LEVELS.length);
    };
    if (input.hit('Tab')) act('group');
    if (input.hit('KeyA') || input.hit('ArrowLeft')) act('home-');
    if (input.hit('KeyD') || input.hit('ArrowRight')) act('home+');
    if (input.hit('KeyW') || input.hit('ArrowUp')) act('away+');
    if (input.hit('KeyS') || input.hit('ArrowDown')) act('away-');
    if (input.hit('KeyZ')) act('ground');
    if (input.hit('KeyX')) act('season');
    if (input.hit('KeyC')) act('weather');
    if (clicked) act(clicked.id);
    if (this.home % n === this.away % n) this.away = step(this.away, 1, n);
    if (input.hit('Enter') || clicked?.id === 'start') return this.settings();
    return null;
  }

  draw(ctx, time) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    this.buttons = [];
    ctx.fillStyle = this.screen === 'main' ? 'rgba(4,8,18,0.45)' : 'rgba(4,8,18,0.82)';
    ctx.fillRect(0, 0, W, H);
    if (this.screen === 'main') return this.drawMain(ctx, time);
    if (this.screen === 'controls') {
      pixelText(ctx, 'CONTROLS', W / 2, 120, { unit: 7, align: 'center', colour: '#ffe14a', shadow: '#c8202f' });
      drawControls(ctx, W / 2 - 352, 240, 704);
      const back = { id: 'back', x: W / 2 - 104, y: 488, w: 208, h: 44 };
      this.buttons.push(back);
      button(ctx, back, '< BACK (ESC)', '#2c3346');
      return;
    }
    this.drawSetup(ctx, time);
  }

  drawMain(ctx, time) {
    const W = ctx.canvas.width;
    pixelText(ctx, 'FLOODLIGHT', W / 2, 40, { unit: 10, colour: '#ffe14a', align: 'center', shadow: '#c8202f' });
    pixelText(ctx, 'DERBY', W / 2, 124, { unit: 8, colour: '#ffffff', align: 'center', shadow: '#1d2b53' });
    ITEMS.forEach((item, i) => {
      const b = { id: item.id, x: W / 2 - 240, y: 220 + i * 76, w: 480, h: 64 };
      this.buttons.push(b);
      const on = i === this.cursor;
      panel(ctx, b.x, b.y, b.w, b.h, on ? '#c8202f' : '#10131c', on ? '#ffe14a' : '#3b4258');
      pixelText(ctx, item.label, b.x + 24, b.y + 12, { unit: 3, shadow: '#000' });
      pixelText(ctx, item.note, b.x + 24, b.y + 40, { unit: 2, colour: on ? '#ffe14a' : '#9aa6c0' });
      if (on) pixelText(ctx, '>', b.x - 32 + (Math.floor(time * 3) % 2) * 4, b.y + 16, { unit: 4, colour: '#ffe14a' });
    });
    pixelText(ctx, '3 LEAGUES · 18 CLUBS · 8 NATIONS · 5 GROUNDS OF WEATHER', W / 2, 616, { unit: 2, align: 'center', colour: '#7fe7ff' });
    pixelText(ctx, 'W/S + ENTER OR CLICK  ·  EVERY CLUB, NATION AND PLAYER IS MADE UP', W / 2, 648, { unit: 2, align: 'center', colour: '#9aa6c0' });
  }

  drawSetup(ctx, time) {
    const W = ctx.canvas.width;
    const s = this.settings();
    const solo = this.purpose === 'cup' || this.purpose === 'career';
    pixelText(ctx, TITLES[this.purpose], 40, 20, { unit: 5, colour: '#ffe14a', shadow: '#c8202f' });
    pixelText(ctx, 'ESC: BACK', W - 40, 32, { unit: 2, align: 'right', colour: '#9aa6c0' });
    const groups = this.purpose === 'career' ? GROUPS.length - 1 : GROUPS.length;
    for (let i = 0; i < groups; i++) {
      const b = { id: `tab${i}`, x: 40 + i * 304, y: 72, w: 296, h: 40 };
      this.buttons.push(b);
      const on = i === this.group;
      panel(ctx, b.x, b.y, b.w, b.h, on ? '#1d2b53' : '#10131c', on ? '#ffe14a' : '#3b4258');
      pixelText(ctx, fitText(GROUPS[i].name, 2, 270), b.x + b.w / 2, b.y + 13, { unit: 2, align: 'center', colour: on ? '#ffffff' : '#9aa6c0' });
    }
    const card = (club, x, label, minus, plus) => {
      panel(ctx, x, 128, 380, 224);
      pixelText(ctx, label, x + 190, 142, { unit: 2, colour: '#9aa6c0', align: 'center' });
      drawKit(ctx, club, x + 190, 214 + (Math.floor(time * 2) % 2) * 4, 6);
      pixelText(ctx, fitText(club.name.toUpperCase(), 3, 350), x + 190, 278, { unit: 3, align: 'center', shadow: '#000' });
      pixelText(ctx, `RATING ${club.rating}  ·  ${club.short}`, x + 190, 314, { unit: 2, colour: '#9aa6c0', align: 'center' });
      for (const [id, bx, glyph] of [[minus, x + 16, '<'], [plus, x + 328, '>']]) {
        const b = { id, x: bx, y: 188, w: 36, h: 52 };
        this.buttons.push(b);
        panel(ctx, b.x, b.y, b.w, b.h, '#2c3346');
        pixelText(ctx, glyph, b.x + 18, b.y + 12, { unit: 4, align: 'center' });
      }
    };
    card(s.home, 40, solo ? 'YOUR TEAM (A/D)' : 'YOU (A/D)', 'home-', 'home+');
    if (!solo) card(s.away, 860, 'OPPONENT (W/S)', 'away-', 'away+');
    else {
      panel(ctx, 860, 128, 380, 224);
      pixelText(ctx, this.purpose === 'cup' ? 'THE CUP' : 'THE SEASON', 1050, 150, { unit: 3, align: 'center', colour: '#ffe14a' });
      const lines = this.purpose === 'cup'
        ? ['8 TEAMS, DRAWN AT RANDOM', 'QUARTERS, SEMIS, FINAL', 'LEVEL AFTER 90: PENALTIES', 'LOSE ONCE AND YOU ARE OUT']
        : ['6 CLUBS, HOME AND AWAY', '10 MATCHDAYS', '3 POINTS A WIN, 1 A DRAW', 'SAVED AS YOU GO'];
      lines.forEach((t, i) => pixelText(ctx, t, 1050, 200 + i * 32, { unit: 2, align: 'center' }));
    }
    const length = { id: 'length', x: 448, y: 136, w: 384, h: 44 };
    const level = { id: 'level', x: 448, y: 192, w: 384, h: 44 };
    const start = { id: 'start', x: 448, y: 268, w: 384, h: 76 };
    this.buttons.push(length, level, start);
    button(ctx, length, LENGTHS[this.length].label, '#2c3346');
    button(ctx, level, `LEVEL: ${LEVELS[this.level].label}`, '#2c3346');
    panel(ctx, start.x, start.y, start.w, start.h, Math.floor(time * 3) % 2 ? '#ffe14a' : '#ffcf5a');
    pixelText(ctx, this.purpose === 'match' || this.purpose === 'coach' ? 'KICK OFF >' : 'START >', start.x + start.w / 2, start.y + 24, { unit: 4, align: 'center', colour: '#10131c' });

    // the ground, the season and the weather, each shown as a picture of the match day
    pixelText(ctx, 'GROUND (Z)', 40, 372, { unit: 2, colour: '#ffe14a' });
    GROUNDS.forEach((g, i) => {
      const b = { id: `ground${i}`, x: 40 + i * 212, y: 396, w: 200, h: 112 };
      this.buttons.push(b);
      const on = i === this.ground;
      panel(ctx, b.x - 4, b.y - 4, b.w + 8, b.h + 36, on ? '#c8202f' : '#10131c', on ? '#ffe14a' : '#3b4258');
      drawPitchPreview(ctx, matchDay({ ground: g.id, season: s.day.season, weather: s.day.weather }), b.x + 4, b.y + 4, b.w - 8, b.h - 8, time);
      pixelText(ctx, fitText(g.name, 2, 190), b.x + b.w / 2, b.y + b.h + 6, { unit: 2, align: 'center' });
    });
    pixelText(ctx, 'SEASON (X)', 692, 372, { unit: 2, colour: '#ffe14a' });
    SEASONS.forEach((se, i) => {
      const b = { id: `season${i}`, x: 692 + i * 140, y: 396, w: 132, h: 44 };
      this.buttons.push(b);
      button(ctx, b, se.name, i === this.season ? '#c8202f' : '#2c3346');
    });
    pixelText(ctx, 'WEATHER (C)', 692, 456, { unit: 2, colour: '#ffe14a' });
    WEATHER.forEach((w, i) => {
      const b = { id: `weather${i}`, x: 692 + (i % 3) * 184, y: 480 + Math.floor(i / 3) * 52, w: 176, h: 44 };
      this.buttons.push(b);
      button(ctx, b, w.name, i === this.weather ? '#c8202f' : '#2c3346');
    });
    const effect = { rain: 'RAIN: THE BALL SKIDS ON', snow: 'SNOW: THE BALL HOLDS UP', wind: 'WIND: LONG BALLS DRIFT', fog: 'FOG: HARD TO SEE THE FAR SIDE' }[s.day.weather];
    pixelText(ctx, effect ?? 'TAB: LEAGUE  ·  A/D W/S: TEAMS  ·  ENTER: START', 40, 560, { unit: 2, colour: '#7fe7ff' });
    pixelText(ctx, 'EVERY LEAGUE, CLUB, NATION AND PLAYER IN THIS GAME IS MADE UP', 40, 600, { unit: 2, colour: '#9aa6c0' });
  }
}
