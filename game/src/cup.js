// The Floodlight Cup: eight teams drawn into a knockout bracket of quarter-finals, semi-finals and a
// final. You play your ties; the others are simulated. A tie level after ninety minutes goes to
// penalties. The bracket screen shows every result, and the cup is saved as you go.
import { CLUBS, NATIONS, clubById } from './clubs.js';
import { simulateScore, shootout, competitionRng, save, load } from './fixtures.js';
import { panel } from './hud.js';
import { pixelText, fitText } from './pixel-font.js';
import { drawKit, button, inside } from './screens.js';

const KEY = 'floodlight-cup';
const ROUNDS = ['QUARTER-FINALS', 'SEMI-FINALS', 'FINAL'];

/** Draws a new cup around `mine`: seven more teams of the same kind (nations or clubs). */
export function newCup(mine, settings) {
  const pool = NATIONS.includes(mine) ? NATIONS : CLUBS;
  const state = { seed: Math.floor(Math.random() * 1e6), mine: mine.id, settings: { halfSeconds: settings.halfSeconds, difficulty: settings.difficulty, day: settings.day }, round: 0, champion: null, out: false };
  const rng = competitionRng(state);
  const others = pool.filter((t) => t !== mine).sort(() => rng() - 0.5).slice(0, 7);
  const field = [mine, ...others].sort(() => rng() - 0.5).map((t) => t.id);
  state.name = NATIONS.includes(mine) ? 'NATIONS CUP' : 'FLOODLIGHT CUP';
  state.rounds = [[0, 1, 2, 3].map((i) => ({ a: field[i * 2], b: field[i * 2 + 1], score: null, pens: null, winner: null }))];
  save(KEY, state);
  return state;
}

export function loadCup() {
  return load(KEY);
}

/** Your tie in the current round, or null once you are out or the cup is won. */
export function myTie(cup) {
  if (cup.out || cup.champion) return null;
  return cup.rounds[cup.round].find((t) => t.a === cup.mine || t.b === cup.mine) ?? null;
}

function settle(tie, score, rng) {
  tie.score = score;
  if (score[0] === score[1]) tie.pens = shootout(clubById(tie.a), clubById(tie.b), rng);
  const s = tie.pens ?? score;
  tie.winner = s[0] > s[1] ? tie.a : tie.b;
}

/** Records your result (as played: tie.a at home), plays the rest of the round, draws up the next. */
export function recordCupResult(cup, score) {
  const rng = competitionRng(cup);
  const tie = myTie(cup);
  if (tie) settle(tie, score, rng);
  playOutRound(cup, rng);
  save(KEY, cup);
}

function playOutRound(cup, rng) {
  for (const t of cup.rounds[cup.round]) if (!t.winner) settle(t, simulateScore(clubById(t.a), clubById(t.b), rng), rng);
  const winners = cup.rounds[cup.round].map((t) => t.winner);
  if (!winners.includes(cup.mine)) cup.out = true;
  if (winners.length === 1) {
    cup.champion = winners[0];
    return;
  }
  cup.round++;
  cup.rounds.push(Array.from({ length: winners.length / 2 }, (_, i) => ({ a: winners[i * 2], b: winners[i * 2 + 1], score: null, pens: null, winner: null })));
}

/** Once you are out, the rest of the cup is played to the end. */
export function finishCup(cup) {
  const rng = competitionRng(cup);
  while (!cup.champion) playOutRound(cup, rng);
  save(KEY, cup);
}

/** The bracket screen: three columns of ties, your team picked out, then the trophy. */
export class CupScreen {
  constructor(cup) {
    this.cup = cup;
    this.buttons = [];
  }

  /** Returns 'play' to kick off your tie, 'menu' to leave. */
  handle(input) {
    const clicked = input.hit('Mouse0') ? this.buttons.find((b) => inside(input.mouse, b)) : null;
    if (input.hit('Escape') || clicked?.id === 'menu') return 'menu';
    if (input.hit('Enter') || clicked?.id === 'go') {
      if (myTie(this.cup)) return 'play';
      if (!this.cup.champion) finishCup(this.cup);
      else return 'menu';
    }
    return null;
  }

  draw(ctx, time) {
    const cup = this.cup;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    this.buttons = [];
    ctx.fillStyle = 'rgba(4,8,18,0.86)';
    ctx.fillRect(0, 0, W, H);
    pixelText(ctx, cup.name, 40, 20, { unit: 6, colour: '#ffe14a', shadow: '#c8202f' });
    const status = cup.champion ? `WINNERS: ${clubById(cup.champion).name.toUpperCase()}` : cup.out ? 'KNOCKED OUT' : ROUNDS[cup.round];
    pixelText(ctx, status, W - 40, 36, { unit: 3, align: 'right', colour: cup.champion === cup.mine ? '#5be37d' : '#ffffff' });
    const colX = [40, 400, 760];
    const boxW = 320;
    ROUNDS.forEach((name, r) => {
      pixelText(ctx, name, colX[r] + boxW / 2, 88, { unit: 2, align: 'center', colour: '#9aa6c0' });
      const ties = cup.rounds[r] ?? Array.from({ length: 4 >> r }, () => null);
      const gap = 528 / ties.length;
      ties.forEach((t, i) => {
        const y = 116 + gap * i + gap / 2 - 52;
        this.drawTie(ctx, t, colX[r], y, boxW);
        if (r < 2) {
          ctx.fillStyle = '#3b4258';
          ctx.fillRect(colX[r] + boxW, y + 50, 40, 4);
        }
      });
    });
    // the trophy
    const tx = 1160;
    const ty = 300;
    const gold = cup.champion ? '#ffe14a' : '#5c6370';
    ctx.fillStyle = gold;
    ctx.fillRect(tx - 32, ty, 64, 48);
    ctx.fillRect(tx - 48, ty + 4, 16, 28);
    ctx.fillRect(tx + 32, ty + 4, 16, 28);
    ctx.fillRect(tx - 8, ty + 48, 16, 24);
    ctx.fillRect(tx - 28, ty + 72, 56, 16);
    if (cup.champion) {
      drawKit(ctx, clubById(cup.champion), tx, ty - 60, 3);
      pixelText(ctx, clubById(cup.champion).short, tx, ty + 100, { unit: 3, align: 'center', colour: '#ffe14a' });
    }
    const tie = myTie(cup);
    const label = tie ? `PLAY ${ROUNDS[cup.round].replace(/S$/, '').replace('-FINAL', ' FINAL')} >` : cup.champion ? 'BACK TO MENU' : 'PLAY OUT THE CUP >';
    const go = { id: 'go', x: W / 2 - 220, y: 652, w: 440, h: 52 };
    const menu = { id: 'menu', x: 40, y: 652, w: 200, h: 52 };
    this.buttons.push(go, menu);
    button(ctx, go, label, Math.floor(time * 3) % 2 ? '#ffe14a' : '#ffcf5a', '#10131c');
    button(ctx, menu, '< MENU', '#2c3346');
  }

  drawTie(ctx, t, x, y, w) {
    const cup = this.cup;
    panel(ctx, x, y, w, 104);
    if (!t) {
      pixelText(ctx, 'TO BE DECIDED', x + w / 2, y + 44, { unit: 2, align: 'center', colour: '#5c6370' });
      return;
    }
    [t.a, t.b].forEach((id, k) => {
      const club = clubById(id);
      const yy = y + 16 + k * 40;
      const mine = id === cup.mine;
      const lost = t.winner && t.winner !== id;
      if (mine) { ctx.fillStyle = '#1d2b53'; ctx.fillRect(x + 8, yy - 6, w - 16, 34); }
      ctx.fillStyle = club.shirt;
      ctx.fillRect(x + 16, yy, 20, 20);
      ctx.fillStyle = club.trim;
      ctx.fillRect(x + 16, yy + 16, 20, 4);
      pixelText(ctx, fitText(club.name.toUpperCase(), 2, t.pens ? 150 : 200), x + 48, yy + 4, { unit: 2, colour: lost ? '#5c6370' : mine ? '#ffe14a' : '#ffffff' });
      if (t.score) pixelText(ctx, `${t.score[k]}${t.pens ? ` (${t.pens[k]})` : ''}`, x + w - 16, yy, { unit: 3, align: 'right', colour: lost ? '#5c6370' : '#ffffff' });
    });
  }
}

