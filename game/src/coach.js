// Coach mode: you manage, the computer plays. From the touchline you change the tactic (1/2/3) and
// the formation (F), shout for a press (hold Space) and bring on fresh legs (S); P opens the coach
// desk with the full board. The panel in the corner shows your shape, orders and changes.
import { TACTICS } from './team-ai.js';
import { FORMATIONS } from './positions.js';
import { MAX_SUBS, makeSub, mostTired, freshLegs } from './substitutions.js';
import { setFormation, setTactic, ORDERS } from './tactics-board.js';
import { panel } from './hud.js';
import { pixelText } from './pixel-font.js';

const SHAPES = Object.keys(FORMATIONS);

/** The coach's calls during play. */
export function coachShouts(match, input) {
  const team = match.teams.find((t) => t.coached);
  if (!team) return;
  ['Digit1', 'Digit2', 'Digit3'].forEach((code, i) => { if (input.hit(code)) setTactic(match, team, ['press', 'balanced', 'deep'][i]); });
  if (input.hit('KeyF')) setFormation(match, team, SHAPES[(SHAPES.indexOf(team.formation) + 1) % SHAPES.length]);
  if (input.hit('KeyS')) {
    const tired = mostTired(team);
    const i = freshLegs(team);
    if (tired && i >= 0) makeSub(match, team, tired, i);
  }
  const shout = input.down('Space');
  if (shout && !team.pressCall) match.commentary.say('The coach is up off the bench: "Press them!"', 1.5);
  team.pressCall = shout;
}

/** The coach's corner panel: formation, tactic, orders, changes made. */
export function drawCoachPanel(ctx, match) {
  const team = match.teams.find((t) => t.coached);
  if (!team) return;
  const x = 20;
  const y = ctx.canvas.height - 128;
  panel(ctx, x, y, 360, 108);
  pixelText(ctx, `COACH · ${team.formation}`, x + 16, y + 14, { unit: 3, colour: '#ffe14a', shadow: '#000' });
  pixelText(ctx, `${TACTICS[team.tactic].label}${team.pressCall ? '  · PRESS!' : ''}`, x + 16, y + 46, { unit: 2, colour: team.pressCall ? '#ff5f52' : '#ffffff' });
  const orders = ORDERS.filter((o) => team.orders[o.id] !== 0).map((o) => `${o.label} ${o.values[team.orders[o.id] + 1]}`).join(' · ') || 'NO SPECIAL ORDERS';
  pixelText(ctx, orders.slice(0, 30), x + 16, y + 66, { unit: 2, colour: '#9aa6c0' });
  pixelText(ctx, `SUBS ${team.subsUsed}/${MAX_SUBS}   P: DESK`, x + 16, y + 86, { unit: 2, colour: '#9aa6c0' });
}
