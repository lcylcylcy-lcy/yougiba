import { EMPTY_INPUT, FrameInput } from './types';

export interface TouchInputState {
  moveX: -1 | 0 | 1;
  moveY: -1 | 0 | 1;
  jump: boolean;
  skill1: boolean;
  skill2: boolean;
  skill3: boolean;
  shield: boolean;
  dash: boolean;
  run: boolean;
  item: boolean;
}

const EMPTY_TOUCH: TouchInputState = {
  moveX: 0,
  moveY: 0,
  jump: false,
  skill1: false,
  skill2: false,
  skill3: false,
  shield: false,
  dash: false,
  run: false,
  item: false,
};

/**
 * Input collector supporting:
 *  - Mobile multi-touch virtual joystick & [1][2][3] buttons (merged cleanly into P1)
 *  - P1 Keyboard: WASD + J/K/L (or 1/2/3) + U/Shift Shield + I Dash + E Item
 *  - P2 Keyboard: Arrow Keys + Numpad 1-6 (or , . / ; ' [)
 *  - Gamepads 0-3
 */
export class InputManager {
  private keys = new Set<string>();
  private enabled = true;
  private touch: TouchInputState = { ...EMPTY_TOUCH };

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.isContentEditable)) {
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private handleBlur = () => {
    this.keys.clear();
    this.touch = { ...EMPTY_TOUCH };
  };

  attach(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.keys.clear();
    this.touch = { ...EMPTY_TOUCH };
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) {
      this.keys.clear();
      this.touch = { ...EMPTY_TOUCH };
    }
  }

  setTouchState(patch: Partial<TouchInputState>): void {
    Object.assign(this.touch, patch);
  }

  readPlayer(slot: 0 | 1 | 2 | 3): FrameInput {
    if (!this.enabled) return { ...EMPTY_INPUT };
    const k = this.keys;
    let moveX: -1 | 0 | 1 = 0;
    let moveY: -1 | 0 | 1 = 0;
    let jump = false;
    let skill1 = false;
    let skill2 = false;
    let skill3 = false;
    let shield = false;
    let dash = false;
    let run = false;
    let item = false;

    if (slot === 0) {
      const l = k.has('KeyA');
      const r = k.has('KeyD');
      if (l && !r) moveX = -1;
      else if (r && !l) moveX = 1;
      const u = k.has('KeyW');
      const d = k.has('KeyS');
      if (u && !d) moveY = 1;
      else if (d && !u) moveY = -1;
      jump = u || k.has('Space');
      skill1 = k.has('KeyJ') || k.has('Digit1');
      skill2 = k.has('KeyK') || k.has('Digit2');
      skill3 = k.has('KeyL') || k.has('Digit3');
      shield = k.has('KeyU') || k.has('ShiftLeft');
      dash = k.has('KeyI');
      item = k.has('KeyE');

      // Merge mobile multi-touch input cleanly
      if (this.touch.moveX !== 0) moveX = this.touch.moveX;
      if (this.touch.moveY !== 0) moveY = this.touch.moveY;
      if (this.touch.jump) jump = true;
      if (this.touch.skill1) skill1 = true;
      if (this.touch.skill2) skill2 = true;
      if (this.touch.skill3) skill3 = true;
      if (this.touch.shield) shield = true;
      if (this.touch.dash) dash = true;
      if (this.touch.run) run = true;
      if (moveX !== 0 && !this.touch.run && this.touch.moveX === 0) run = true; // keyboard = run
      if (this.touch.item) item = true;
    } else if (slot === 1) {
      const l = k.has('ArrowLeft');
      const r = k.has('ArrowRight');
      if (l && !r) moveX = -1;
      else if (r && !l) moveX = 1;
      const u = k.has('ArrowUp');
      const d = k.has('ArrowDown');
      if (u && !d) moveY = 1;
      else if (d && !u) moveY = -1;
      jump = u;
      skill1 = k.has('Numpad1') || k.has('Comma');
      skill2 = k.has('Numpad2') || k.has('Period');
      skill3 = k.has('Numpad3') || k.has('Slash');
      shield = k.has('Numpad4') || k.has('Semicolon');
      dash = k.has('Numpad5') || k.has('Quote');
      run = moveX !== 0;
      item = k.has('Numpad6') || k.has('BracketLeft');
    }

    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = pads[slot];
    if (pad && pad.connected) {
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (ax < -0.35 || pad.buttons[14]?.pressed) moveX = -1;
      else if (ax > 0.35 || pad.buttons[15]?.pressed) moveX = 1;
      if (ay < -0.45 || pad.buttons[12]?.pressed) moveY = 1;
      else if (ay > 0.45 || pad.buttons[13]?.pressed) moveY = -1;
      if (pad.buttons[0]?.pressed || pad.buttons[12]?.pressed) jump = true;
      if (pad.buttons[2]?.pressed) skill1 = true;
      if (pad.buttons[3]?.pressed) skill2 = true;
      if (pad.buttons[1]?.pressed) skill3 = true;
      if (pad.buttons[6]?.pressed || pad.buttons[7]?.pressed) shield = true;
      if (pad.buttons[4]?.pressed) dash = true;
      if (Math.abs(ax) > 0.82) run = true;
      if (pad.buttons[5]?.pressed) item = true;
    }

    return { moveX, moveY, jump, skill1, skill2, skill3, shield, dash, run, item };
  }
}
