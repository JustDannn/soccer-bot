// Players as a career sees them (position, age, rating, value), the club budget, and the transfer
// market: bid for players at other clubs (they accept when the offer is close enough to what they
// think the player is worth) or sell your own. Every profile comes from the player's name, so the
// same player always has the same age and rating.
import { CLUBS } from './clubs.js';
import { FORMATIONS } from './positions.js';
import { makeRng } from './rng.js';
import { panel } from './hud.js';
import { pixelText, fitText } from './pixel-font.js';
import { button, inside } from './screens.js';

const BENCH_POSITIONS = ['GK', 'CB', 'CM', 'LW', 'ST'];
export const OFFERS = [0.9, 1, 1.1, 1.25];

function hashOf(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Position, age, rating and value (in millions) of a club's player. */
export function profile(club, name, slot) {
  const rng = makeRng(hashOf(club.id + name));
  const pos = slot < 11 ? FORMATIONS['4-4-2'][slot][2] : BENCH_POSITIONS[(slot - 11) % 5];
  const age = 18 + Math.floor(rng() * 17);
  const rating = Math.max(50, Math.min(94, Math.round(club.rating + (rng() - 0.5) * 14 - (slot >= 11 ? 4 : 0))));
  const youth = age < 24 ? 1.3 : age > 30 ? 0.6 : 1;
  const value = Math.max(0.2, Math.round((((rating - 48) ** 2) / 200) * youth * 10) / 10);
  return { name, pos, age, rating, value, from: club.id };
}

/** A club's whole squad as profiles. */
export function squadOf(club) {
  return club.players.map((name, i) => profile(club, name, i));
}

/** The starting budget, in millions: bigger clubs have more. */
export function startingBudget(club) {
  return Math.round(club.rating * 2.5) / 10;
}

/** Twelve players other clubs will listen to offers for this window. */
export function marketList(career) {
  const rng = makeRng(career.seed + career.day * 101);
  const owned = new Set(career.squad.map((p) => p.name));
  const pool = CLUBS.filter((c) => c.id !== career.club).flatMap((c) => squadOf(c).map((p) => ({ ...p, club: c.short })));
  return pool.filter((p) => !owned.has(p.name) && !career.sold?.includes(p.name)).sort(() => rng() - 0.5).slice(0, 12).sort((a, b) => b.rating - a.rating);
}

/** A bid: accepted when the offer beats what the selling club thinks the player is worth today. */
export function bid(career, player, level) {
  const offer = Math.round(player.value * OFFERS[level] * 10) / 10;
  if (offer > career.budget) return { ok: false, text: `NOT ENOUGH BUDGET FOR ${offer}M` };
  if (career.squad.length >= 22) return { ok: false, text: 'SQUAD IS FULL (22)' };
  if (career.squad.some((p) => p.name === player.name)) return { ok: false, text: `${player.name.toUpperCase()} IS ALREADY YOURS` };
  const rng = makeRng(hashOf(player.name) + career.day * 7 + level);
  const wants = player.value * (0.9 + rng() * 0.25);
  if (offer < wants) return { ok: false, text: `${player.club} TURN DOWN ${offer}M FOR ${player.name.toUpperCase()}` };
  career.budget = Math.round((career.budget - offer) * 10) / 10;
  career.squad.push({ name: player.name, pos: player.pos, age: player.age, rating: player.rating, value: player.value });
  return { ok: true, text: `${player.name.toUpperCase()} SIGNS FOR ${offer}M` };
}

/** Selling: a club somewhere pays a little under or at the player's value. */
export function sell(career, player) {
  if (career.squad.length <= 14) return { ok: false, text: 'KEEP AT LEAST 14 PLAYERS' };
  if (player.pos === 'GK' && career.squad.filter((p) => p.pos === 'GK').length <= 1) return { ok: false, text: 'YOU NEED A KEEPER' };
  const rng = makeRng(hashOf(player.name) + career.day);
  const fee = Math.round(player.value * (0.75 + rng() * 0.3) * 10) / 10;
  career.squad = career.squad.filter((p) => p !== player);
  career.sold = [...(career.sold ?? []), player.name];
  career.budget = Math.round((career.budget + fee) * 10) / 10;
  return { ok: true, text: `${player.name.toUpperCase()} SOLD FOR ${fee}M` };
}

/** The transfer market screen: the list on the left, your squad on the right, the budget on top. */
export class TransferScreen {
  constructor(career, onChange) {
    this.career = career;
    this.onChange = onChange;
    this.level = 1;
    this.message = 'CLICK A PLAYER TO BID · CLICK YOUR OWN TO SELL';
    this.buttons = [];
  }

  /** Returns 'back' to go back to the club hub. */
  handle(input) {
    const clicked = input.hit('Mouse0') ? this.buttons.find((b) => inside(input.mouse, b)) : null;
    if (input.hit('Escape') || clicked?.id === 'back') return 'back';
    if (input.hit('KeyO') || clicked?.id === 'offer') this.level = (this.level + 1) % OFFERS.length;
    if (clicked?.id === 'buy') { this.message = bid(this.career, clicked.player, this.level).text; this.onChange(); }
    if (clicked?.id === 'sell') { this.message = sell(this.career, clicked.player).text; this.onChange(); }
    return null;
  }

  draw(ctx, time) {
    const c = this.career;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    this.buttons = [];
    ctx.fillStyle = 'rgba(4,8,18,0.9)';
    ctx.fillRect(0, 0, W, H);
    pixelText(ctx, 'TRANSFER MARKET', 40, 20, { unit: 5, colour: '#ffe14a', shadow: '#c8202f' });
    pixelText(ctx, `BUDGET ${c.budget.toFixed(1)}M`, W - 40, 24, { unit: 4, align: 'right', colour: '#5be37d', shadow: '#000' });
    const offer = { id: 'offer', x: W - 360, y: 72, w: 320, h: 40 };
    this.buttons.push(offer);
    button(ctx, offer, `OFFER ${Math.round(OFFERS[this.level] * 100)}% OF VALUE (O)`, '#2c3346');
    pixelText(ctx, fitText(this.message, 2, 760), 40, 84, { unit: 2, colour: '#7fe7ff' });
    const table = (x, w, title, rows, id) => {
      panel(ctx, x, 124, w, 512);
      pixelText(ctx, title, x + 16, 138, { unit: 2, colour: '#ffe14a' });
      pixelText(ctx, 'POS AGE RAT', x + w - 300, 138, { unit: 2, colour: '#9aa6c0' });
      pixelText(ctx, 'VALUE', x + w - 16, 138, { unit: 2, align: 'right', colour: '#9aa6c0' });
      rows.forEach((p, i) => {
        const y = 164 + i * 22;
        if (y > 610) return;
        const b = { id, player: p, x: x + 8, y: y - 3, w: w - 16, h: 20 };
        this.buttons.push(b);
        if (inside(this.mouse ?? { x: -1, y: -1 }, b)) { ctx.fillStyle = '#1d2b53'; ctx.fillRect(b.x, b.y, b.w, b.h); }
        pixelText(ctx, fitText(`${p.name}${p.club ? ` · ${p.club}` : ''}`.toUpperCase(), 2, w - 330), x + 16, y, { unit: 2 });
        pixelText(ctx, p.pos.padEnd(4, ' '), x + w - 300, y, { unit: 2, colour: '#7fe7ff' });
        pixelText(ctx, String(p.age), x + w - 236, y, { unit: 2 });
        pixelText(ctx, String(p.rating), x + w - 188, y, { unit: 2, colour: p.rating >= 80 ? '#5be37d' : '#ffffff' });
        pixelText(ctx, `${p.value.toFixed(1)}M`, x + w - 16, y, { unit: 2, align: 'right', colour: '#ffcf5a' });
      });
    };
    table(40, 600, 'ON THE MARKET', marketList(c), 'buy');
    table(656, 584, `YOUR SQUAD (${c.squad.length})`, [...c.squad].sort((a, b) => b.rating - a.rating), 'sell');
    const back = { id: 'back', x: 40, y: 652, w: 220, h: 48 };
    this.buttons.push(back);
    button(ctx, back, '< CLUB (ESC)', '#2c3346');
    pixelText(ctx, 'EVERY PLAYER AND CLUB IS MADE UP', W - 40, 668, { unit: 2, align: 'right', colour: '#5c6370' });
    void time;
  }
}
