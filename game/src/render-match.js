// Draws one frame of a match: sky and stands, boards, the pitch, then players, ball and goal
// frames sorted far-to-near so nearer things cover farther ones, and finally the HUD. In retro
// mode (the default) the world goes through the 320x180 palette screen and the players are
// 8-bit sprites; in smooth mode it is drawn straight at full resolution.
import { Stadium } from './render-stadium.js';
import { drawPitch, goalPieces } from './render-pitch.js';
import { drawPlayer, drawBall, drawAim, drawReceiver } from './render-players.js';
import { drawPixelPlayer, drawPixelBall, drawPixelReceiver } from './render-pixel.js';
import { PixelScreen } from './pixel-screen.js';
import { drawCoachPanel } from './coach.js';
import { withReplayFrame } from './replay.js';
import { drawVarLine, drawVarOverlay } from './var.js';
import { matchDay } from './pitches.js';
import { drawWeather } from './weather.js';
import { drawScoreboard, drawRadar, drawCommentary, drawPower, drawGoalBanner, drawHalfTime, drawNameTag, drawCallBanner, drawReplayTag, drawSwitchTag } from './hud.js';

export class MatchRenderer {
  constructor(ctx, match, retro = true) {
    this.ctx = ctx;
    this.retro = retro;
    this.pixels = new PixelScreen(ctx.canvas.width / 4, ctx.canvas.height / 4);
    this.stadium = new Stadium(match.teams[0].club, match.teams[1].club);
    this.theme = matchDay(match.day);
  }

  draw(match, cam, time, opts = {}) {
    withReplayFrame(match, () => this.drawFrame(match, cam, time, opts));
  }

  drawFrame(match, cam, time, { hud = true, aim = true } = {}) {
    const retro = this.retro;
    const ctx = retro ? this.pixels.ctx : this.ctx;
    ctx.setTransform(retro ? 0.25 : 1, 0, 0, retro ? 0.25 : 1, 0, 0);
    ctx.retro = retro;
    ctx.minLine = retro ? 4 : 1.2;
    const cheer = match.phase === 'goal' && match.goalInfo ? match.goalInfo.side : -1;
    this.stadium.drawSky(ctx, cam, time, this.theme);
    this.stadium.drawStands(ctx, cam, time, match.excitement, cheer, this.theme.standSnow);
    this.stadium.drawFlares(ctx, cam, cheer, match.teams.map((t) => t.club));
    this.stadium.drawBoards(ctx, cam, time);
    drawPitch(ctx, cam, this.theme);
    drawVarLine(ctx, cam, match);

    // sprites are placed on whole pixels of the small canvas, outside the 1/4 scale
    const sprite = (fn) => () => {
      if (!retro) return fn();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      fn();
      ctx.restore();
    };
    const items = [];
    const human = match.teams.find((t) => t.human);
    for (const team of match.teams) {
      for (const p of team.players) {
        const mine = team.human && team.controlled === p && match.phase !== 'goal';
        items.push({ depth: p.pos.y, draw: sprite(() => (retro ? drawPixelPlayer : drawPlayer)(ctx, cam, p, time, mine)) });
      }
    }
    const { ref, assistants } = match.officials;
    for (const o of [ref, ...assistants]) items.push({ depth: o.pos.y, draw: sprite(() => (retro ? drawPixelPlayer : drawPlayer)(ctx, cam, o, time, false)) });
    items.push({ depth: match.ball.pos.y - 0.05, draw: sprite(() => (retro ? drawPixelBall : drawBall)(ctx, cam, match.ball, this.theme.ball)) });
    for (const side of [0, 1]) for (const piece of goalPieces(side, match.ball)) items.push({ depth: piece.depth, draw: () => piece.draw(ctx, cam) });
    items.sort((a, b) => b.depth - a.depth);

    if (aim && human && match.phase === 'play' && match.aim && !match.replay) {
      const holder = match.ball.owner === human.controlled ? human.controlled : null;
      drawAim(ctx, cam, holder, match.aim, match.charge, time);
      if (holder && match.charge?.kind !== 'shot') sprite(() => (retro ? drawPixelReceiver(ctx, cam, match.previewMate) : drawReceiver(ctx, cam, match.previewMate, time)))();
    }
    for (const it of items) it.draw();
    drawWeather(ctx, this.theme, time);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    if (retro) {
      this.pixels.present(this.ctx);
      if (human && human.controlled && match.phase !== 'goal' && hud && !match.replay) drawNameTag(this.ctx, cam, human.controlled);
      if (human && human.nextSwitch && hud && !match.replay) drawSwitchTag(this.ctx, cam, human.nextSwitch);
      scanlines(this.ctx);
    }
    if (!hud) return;
    const out = this.ctx;
    drawScoreboard(out, match);
    drawCommentary(out, match);
    drawRadar(out, match, cam);
    if (human) drawPower(out, match);
    else drawCoachPanel(out, match);
    if (!match.replay && !match.var?.started) drawGoalBanner(out, match, time);
    if (!match.replay) drawCallBanner(out, match, time);
    drawVarOverlay(out, match, time);
    drawReplayTag(out, match, time);
    drawHalfTime(out, match);
  }
}

/** Faint scanlines every other 4-pixel row, like an old television. */
function scanlines(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (let y = 0; y < ctx.canvas.height; y += 8) ctx.fillRect(0, y + 4, ctx.canvas.width, 2);
}
