// Keyboard and mouse. Movement is WASD or the arrows; the mouse aims on the grass; the left button
// passes (hold to drive it), the right button lofts a ball to the cursor, Space shoots (hold for
// power). Keyboard-only players aim with their movement and use J (pass), K (shoot) and L (lob).
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.mouse = { x: canvas.width / 2, y: canvas.height / 2, inside: false, lastMove: -1e9 };
    this.buttons = new Set();

    window.addEventListener('keydown', (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.released.add(e.code);
    });
    canvas.addEventListener('mousemove', (e) => {
      const p = this.toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.inside = true;
      this.mouse.lastMove = performance.now();
    });
    canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('mousedown', (e) => {
      const code = e.button === 2 ? 'Mouse2' : 'Mouse0';
      this.buttons.add(code);
      this.pressed.add(code);
      const p = this.toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    });
    window.addEventListener('mouseup', (e) => {
      const code = e.button === 2 ? 'Mouse2' : 'Mouse0';
      this.buttons.delete(code);
      this.released.add(code);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toCanvas(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.canvas.width,
      y: ((e.clientY - r.top) / r.height) * this.canvas.height,
    };
  }

  down(code) { return this.keys.has(code) || this.buttons.has(code); }
  hit(code) { return this.pressed.has(code); }
  up(code) { return this.released.has(code); }

  /** The movement the player asks for, as a pitch direction: right is +x, up the screen is +y. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y += 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y -= 1;
    const l = Math.hypot(x, y);
    return l > 0 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
  }

  /** True when the mouse has moved in the last few seconds, so it, not the keys, is aiming. */
  mouseAiming() {
    return this.mouse.inside && performance.now() - this.mouse.lastMove < 4000;
  }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
  }
}
