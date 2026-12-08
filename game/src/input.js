// Keyboard and pointer input. Held keys give a steering vector and a sprint flag;
// one-shot presses (confirm, pause, pass, mute, shoot release) are queued as bit
// flags and taken once by the loop, so a press between two frames is never lost
// and never counted twice. A click also records its position, so the game can
// shoot toward the point the player clicked.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_MUTE = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PASS = new Set(['KeyX', 'KeyC']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  let shootReleased = false;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
    } else if (SPRINT.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (event.code === 'Space' && !event.repeat) shootHeld = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (event.code === 'Space') {
      if (shootHeld) shootReleased = true;
      shootHeld = false;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    shootHeld = false;
  });
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    click = { clientX: event.clientX, clientY: event.clientY };
  });

  return {
    /** A -1..1 steering vector from the held movement keys. */
    move() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        if (LEFT.has(code)) x -= 1;
        else if (RIGHT.has(code)) x += 1;
        else if (UP.has(code)) y -= 1;
        else if (DOWN.has(code)) y += 1;
      }
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    sprint() {
      for (const code of held) if (SPRINT.has(code)) return true;
      return false;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    shootHeld() {
      return shootHeld;
    },
    /** True once when Space is released after being held. */
    takeShootRelease() {
      const taken = shootReleased;
      shootReleased = false;
      return taken;
    },
    /** The last click's viewport position, if any, then forgotten. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    /** Drop a held shot (used when a new match starts). */
    clearShoot() {
      shootHeld = false;
      shootReleased = false;
    },
  };
}
