// Career: take one club through a season of its league, six clubs home and away over ten
// matchdays. You play (or coach) your match; the rest of the matchday is simulated. The club hub
// shows the table, the next fixture, the last results and the budget; transfers change the squad
// that takes the field. Everything is saved in the browser as you go.
import { LEAGUES, clubById, leagueOf } from './clubs.js';
import { simulateScore, competitionRng, save, load } from './fixtures.js';
import { squadOf, startingBudget } from './transfers.js';
import { lineOf } from './positions.js';
import { panel } from './hud.js';
import { pixelText, fitText } from './pixel-font.js';
import { drawKit, button, inside } from './screens.js';

const KEY = 'floodlight-career';

/** Ten matchdays for six clubs: each pair once at each ground (the circle method). */
function doubleRoundRobin(ids) {
  const n = ids.length;
  const rounds = [];
  const rot = [...ids];
  for (let r = 0; r < n - 1; r++) {
    const day = [];
    for (let i = 0; i < n / 2; i++) {
      const a = rot[i];
      const b = rot[n - 1 - i];
      day.push(r % 2 ? { home: b, away: a } : { home: a, away: b });
    }
    rounds.push(day);
    rot.splice(1, 0, rot.pop());
  }
  return [...rounds, ...rounds.map((d) => d.map((f) => ({ home: f.away, away: f.home })))];
}

export function newCareer(club, settings) {
  const league = leagueOf(club) ?? LEAGUES[0];
  const ids = league.clubs.map((c) => c.id);
  const state = {
    seed: Math.floor(Math.random() * 1e6), club: club.id, league: league.id, leagueName: league.name.toUpperCase(),
    settings: { halfSeconds: settings.halfSeconds, difficulty: settings.difficulty, day: settings.day },
    fixtures: doubleRoundRobin(ids), day: 0, results: [],
    table: Object.fromEntries(ids.map((id) => [id, { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }])),
    squad: squadOf(club).map(({ name, pos, age, rating, value }) => ({ name, pos, age, rating, value })),
    budget: startingBudget(club), sold: [],
  };
  save(KEY, state);
  return state;
}

export function loadCareer() {
  return load(KEY);
}

export function saveCareer(c) {
  save(KEY, c);
}

/** Your fixture this matchday, or null when the season is over. */
export function myFixture(c) {
  if (c.day >= c.fixtures.length) return null;
  return c.fixtures[c.day].find((f) => f.home === c.club || f.away === c.club);
}

function addResult(c, f, score) {
  const [h, a] = [c.table[f.home], c.table[f.away]];
  h.p++; a.p++;
  h.gf += score[0]; h.ga += score[1]; a.gf += score[1]; a.ga += score[0];
  if (score[0] > score[1]) { h.w++; a.l++; h.pts += 3; } else if (score[0] < score[1]) { a.w++; h.l++; a.pts += 3; } else { h.d++; a.d++; h.pts++; a.pts++; }
  c.results.unshift({ day: c.day + 1, home: f.home, away: f.away, score });
}

/** Records your score (home first, as played) and simulates the rest of the matchday. */
export function recordCareerResult(c, score) {
  const rng = competitionRng(c);
  for (const f of c.fixtures[c.day]) {
    const mine = f.home === c.club || f.away === c.club;
    addResult(c, f, mine ? score : simulateScore(clubById(f.home), clubById(f.away), rng));
  }
  c.results = c.results.slice(0, 12);
  c.day++;
  saveCareer(c);
}

export function standings(c) {
  return Object.entries(c.table).sort(([, a], [, b]) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
}

/**
 * Your club as it takes the field: the best keeper and the ten best outfield players by line
 * (four at the back, four in midfield, two up front), then the next five on the bench.
 */
export function careerClub(c) {
  const base = clubById(c.club);
  const by = (line) => c.squad.filter((p) => lineOf(p.pos) === line).sort((a, b) => b.rating - a.rating);
  const pick = [...by('GK').slice(0, 1), ...by('DF').slice(0, 4), ...by('MF').slice(0, 4), ...by('FW').slice(0, 2)];
  const rest = [...c.squad].sort((a, b) => b.rating - a.rating).filter((p) => !pick.includes(p));
  while (pick.length < 11 && rest.length) pick.push(rest.shift());
  const names = [...pick, ...rest].map((p) => p.name).slice(0, 16);
  return { ...base, players: names, ratings: [...pick, ...rest].map((p) => p.rating) };
}

/** The club hub: table, next fixture, recent results, budget, and what to do next. */
export class CareerScreen {
  constructor(career) {
    this.career = career;
    this.buttons = [];
  }

  /** Returns 'play', 'coach', 'transfers', 'new' or 'menu'. */
  handle(input) {
    const clicked = input.hit('Mouse0') ? this.buttons.find((b) => inside(input.mouse, b)) : null;
    if (input.hit('Escape')) return 'menu';
    if (input.hit('Enter')) return myFixture(this.career) ? 'play' : 'new';
    if (input.hit('KeyC') && myFixture(this.career)) return 'coach';
    if (input.hit('KeyT')) return 'transfers';
    return clicked?.id ?? null;
  }

  draw(ctx, time) {
    const c = this.career;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    this.buttons = [];
    ctx.fillStyle = 'rgba(4,8,18,0.88)';
    ctx.fillRect(0, 0, W, H);
    const me = clubById(c.club);
    pixelText(ctx, me.name.toUpperCase(), 40, 20, { unit: 5, colour: '#ffe14a', shadow: '#c8202f' });
    pixelText(ctx, `${c.leagueName} · MATCHDAY ${Math.min(c.day + 1, c.fixtures.length)}/${c.fixtures.length}`, 40, 72, { unit: 2, colour: '#9aa6c0' });
    pixelText(ctx, `BUDGET ${c.budget.toFixed(1)}M`, W - 40, 28, { unit: 3, align: 'right', colour: '#5be37d' });

    // the league table
    panel(ctx, 40, 104, 640, 300);
    const cols = [['P', 380], ['W', 424], ['D', 468], ['L', 512], ['GD', 568], ['PTS', 632]];
    pixelText(ctx, 'LEAGUE TABLE', 56, 118, { unit: 2, colour: '#ffe14a' });
    cols.forEach(([h, x]) => pixelText(ctx, h, x, 118, { unit: 2, align: 'right', colour: '#9aa6c0' }));
    standings(c).forEach(([id, r], i) => {
      const y = 152 + i * 40;
      const club = clubById(id);
      if (id === c.club) { ctx.fillStyle = '#1d2b53'; ctx.fillRect(48, y - 8, 624, 34); }
      pixelText(ctx, String(i + 1), 64, y, { unit: 3, colour: i === 0 ? '#ffe14a' : '#ffffff' });
      ctx.fillStyle = club.shirt;
      ctx.fillRect(96, y, 20, 20);
      ctx.fillStyle = club.trim;
      ctx.fillRect(96, y + 16, 20, 4);
      pixelText(ctx, fitText(club.name.toUpperCase(), 2, 220), 128, y + 4, { unit: 2 });
      const vals = [r.p, r.w, r.d, r.l, r.gf - r.ga, r.pts];
      cols.forEach(([, x], k) => pixelText(ctx, String(vals[k]), x, y + 4, { unit: 2, align: 'right', colour: k === 5 ? '#ffe14a' : '#ffffff' }));
    });

    // the next fixture
    const f = myFixture(c);
    panel(ctx, 712, 104, 528, 300);
    if (f) {
      pixelText(ctx, 'NEXT MATCH', 976, 118, { unit: 2, align: 'center', colour: '#ffe14a' });
      drawKit(ctx, clubById(f.home), 840, 220, 5);
      drawKit(ctx, clubById(f.away), 1112, 220, 5);
      pixelText(ctx, 'VS', 976, 204, { unit: 5, align: 'center', colour: '#ffe14a', shadow: '#c8202f' });
      pixelText(ctx, clubById(f.home).short, 840, 290, { unit: 3, align: 'center' });
      pixelText(ctx, clubById(f.away).short, 1112, 290, { unit: 3, align: 'center' });
      pixelText(ctx, f.home === c.club ? 'AT HOME' : 'AWAY', 976, 340, { unit: 2, align: 'center', colour: '#9aa6c0' });
    } else {
      const [top] = standings(c)[0];
      pixelText(ctx, 'SEASON OVER', 976, 150, { unit: 4, align: 'center', colour: '#ffe14a' });
      pixelText(ctx, `CHAMPIONS: ${clubById(top).name.toUpperCase()}`, 976, 220, { unit: 2, align: 'center' });
      const place = standings(c).findIndex(([id]) => id === c.club) + 1;
      pixelText(ctx, `YOU FINISHED ${place}${['ST', 'ND', 'RD'][place - 1] ?? 'TH'}`, 976, 260, { unit: 3, align: 'center', colour: place === 1 ? '#5be37d' : '#ffffff' });
    }

    // the last results
    panel(ctx, 40, 420, 1200, 136);
    pixelText(ctx, 'LATEST RESULTS', 56, 434, { unit: 2, colour: '#ffe14a' });
    c.results.slice(0, 6).forEach((r, i) => {
      const x = 56 + (i % 3) * 396;
      const y = 470 + Math.floor(i / 3) * 36;
      const mine = r.home === c.club || r.away === c.club;
      pixelText(ctx, `${clubById(r.home).short} ${r.score[0]}-${r.score[1]} ${clubById(r.away).short}`, x, y, { unit: 3, colour: mine ? '#ffe14a' : '#c9d2e6' });
    });
    if (!c.results.length) pixelText(ctx, 'NO MATCHES PLAYED YET', 56, 476, { unit: 2, colour: '#5c6370' });

    const row = f
      ? [['play', 'PLAY MATCH (ENTER)', 360], ['coach', 'COACH IT (C)', 240], ['transfers', 'TRANSFERS (T)', 260], ['menu', 'MENU (ESC)', 220]]
      : [['new', 'NEW SEASON (ENTER)', 360], ['transfers', 'TRANSFERS (T)', 260], ['menu', 'MENU (ESC)', 220]];
    let x = 40;
    for (const [id, label, w] of row) {
      const b = { id, x, y: 580, w, h: 56 };
      this.buttons.push(b);
      button(ctx, b, label, id === 'play' || id === 'new' ? (Math.floor(time * 3) % 2 ? '#ffe14a' : '#ffcf5a') : '#2c3346', id === 'play' || id === 'new' ? '#10131c' : '#ffffff');
      x += w + 16;
    }
    pixelText(ctx, 'SAVED IN THIS BROWSER AFTER EVERY MATCH', 40, 668, { unit: 2, colour: '#5c6370' });
  }
}

