// Keyboard and mouse: arrows or WASD to drive, Space to start, P to pause,
// M to mute, R to restart. Clicking the canvas also confirms (start /
// restart), and the same keys work on the title and results screens.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;

  function keyName(event) {
    return KEYS[event.code] ?? null;
  }

  function onKeyDown(event) {
    const name = keyName(event);
    if (name) {
      held[name] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    }
  }

  function onKeyUp(event) {
    const name = keyName(event);
    if (name) held[name] = false;
  }

  function onPointerDown() {
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** The driving input this frame: steer -1..1, throttle 0..1, brake 0..1. */
    drive() {
      return {
        steer: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        throttle: held.up ? 1 : 0,
        brake: held.down ? 1 : 0,
      };
    },
    /** One-shot actions since the last call, as a bit mask. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
