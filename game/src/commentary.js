// The commentary line under the scoreboard: one sentence at a time, held for a few seconds,
// with big moments (shots, saves, goals) allowed to cut in over small ones.
export class Commentary {
  constructor(rng) {
    this.rng = rng;
    this.text = '';
    this.time = 0;
    this.big = false;
  }

  say(text, seconds = 2.5, big = false) {
    if (this.time > 0 && this.big && !big) return;
    this.text = text;
    this.time = seconds;
    this.big = big;
  }

  update(dt) {
    this.time = Math.max(0, this.time - dt);
    if (this.time === 0) this.big = false;
  }

  shotLine(p) {
    const lines = [
      `${p.name} lets fly!`,
      `${p.name} shoots from range!`,
      `${p.name} hits it on the half-volley!`,
      `${p.name} pulls the trigger!`,
    ];
    return lines[Math.floor(this.rng() * lines.length)];
  }
}
