// Draws one frame of a match: sky and stands, boards, the pitch, then players, ball and goal
// frames sorted far-to-near so nearer things cover farther ones, and finally the HUD.
import { Stadium } from './render-stadium.js';
import { drawPitch, goalPieces } from './render-pitch.js';
import { drawPlayer, drawBall, drawAim, drawReceiver } from './render-players.js';
import { drawScoreboard, drawRadar, drawCommentary, drawPower, drawGoalBanner, drawHalfTime } from './hud.js';

export class MatchRenderer {
  constructor(ctx, match) {
    this.ctx = ctx;
    this.stadium = new Stadium(match.teams[0].club, match.teams[1].club);
  }

  draw(match, cam, time, { hud = true, aim = true } = {}) {
    const ctx = this.ctx;
    const cheer = match.phase === 'goal' && match.goalInfo ? match.goalInfo.side : -1;
    this.stadium.drawSky(ctx, cam, time);
    this.stadium.drawStands(ctx, cam, time, match.excitement, cheer);
    this.stadium.drawFlares(ctx, cam, cheer, match.teams.map((t) => t.club));
    this.stadium.drawBoards(ctx, cam, time);
    drawPitch(ctx, cam);

    const items = [];
    for (const team of match.teams) {
      for (const p of team.players) items.push({ depth: p.pos.y, draw: () => drawPlayer(ctx, cam, p, time, team.human && team.controlled === p && match.phase !== 'goal') });
    }
    items.push({ depth: match.ball.pos.y - 0.05, draw: () => drawBall(ctx, cam, match.ball) });
    for (const side of [0, 1]) for (const piece of goalPieces(side, match.ball)) items.push({ depth: piece.depth, draw: () => piece.draw(ctx, cam) });
    items.sort((a, b) => b.depth - a.depth);

    const human = match.teams.find((t) => t.human);
    if (aim && human && match.phase === 'play' && match.aim) {
      const holder = match.ball.owner === human.controlled ? human.controlled : null;
      drawAim(ctx, cam, holder, match.aim, match.charge, time);
      if (holder && match.charge?.kind !== 'shot') drawReceiver(ctx, cam, match.previewMate, time);
    }
    for (const it of items) it.draw();

    if (!hud) return;
    drawScoreboard(ctx, match);
    drawCommentary(ctx, match);
    drawRadar(ctx, match, cam);
    if (human) drawPower(ctx, match);
    drawGoalBanner(ctx, match, time);
    drawHalfTime(ctx, match);
  }
}
