// Keyboard + mouse input. WASD/arrows move, Space or click uses the tool,
// C crafting, E eat, M mute, P/Esc pause, 1-5 select inventory slot.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CRAFT = 4;
export const ACTION_EAT = 8;
export const ACTION_MUTE = 16;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null; // {x, y} in canvas css pixels, consumed once
  let clickHeld = false;

  const down = (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') actions |= ACTION_CONFIRM;
    if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
    if (e.code === 'KeyC') actions |= ACTION_CRAFT;
    if (e.code === 'KeyE') actions |= ACTION_EAT;
    if (e.code === 'KeyM') actions |= ACTION_MUTE;
  };
  const up = (e) => keys.delete(e.code);
  const onMouse = (e) => {
    const r = canvas.getBoundingClientRect();
    click = { x: e.clientX - r.left, y: e.clientY - r.top };
    clickHeld = true;
  };
  const onMouseUp = () => { clickHeld = false; };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousedown', onMouse);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    direction() {
      let x = 0, y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    useTool() { return keys.has('Space') || clickHeld; },
    takeClick() { const c = click; click = null; return c; },
    takeActions() { const a = actions; actions = 0; return a; },
    slotKey() {
      for (let i = 1; i <= 5; i += 1) if (keys.has(`Digit${i}`)) return i;
      return 0;
    },
  };
}
