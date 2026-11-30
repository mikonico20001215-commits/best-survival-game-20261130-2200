// Boot and the one loop for Emberwild: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there.
// Screens: title, play, paused, game over.
//
// ?seed=N fixes the world. ?shot=day|build|night|dawn (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, EVENT_DAY, EVENT_HURT, EVENT_OVER, STEP } from './world.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_CRAFT, ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed ^ 0x9e3779b9));
const audio = createAudio();

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage off */ }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastPhase = 0;
  let eatQueued = false;

  function announce(message) { status.textContent = message; }
  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Gather by day, survive the night.');
  }
  function endGame() {
    screen = SCREEN_OVER;
    const score = Math.floor(world.state.score);
    if (score > best) { best = score; saveBest(best); }
    announce(`Game over. You survived ${world.state.day} days. Score ${score}. Best ${best}.`);
  }
  function playSound(name) {
    if (!name) return;
    if (name === 'chop') audio.chop();
    else if (name === 'mine') audio.mine();
    else if (name === 'craft') audio.craft();
    else if (name === 'fire') audio.fire();
    else if (name === 'eat') audio.eat();
    else if (name === 'wolfDie') audio.wolfDie();
    else if (name === 'hit') audio.chop();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_EAT) eatQueued = true;
    if (actions & ACTION_MUTE) {
      const m = audio.toggleMute();
      world.state.muted = m;
      announce(m ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) { startGame(); return; }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) { screen = SCREEN_PAUSED; announce('Paused.'); return; }
      if (actions & ACTION_CRAFT) { world.state.craftOpen = !world.state.craftOpen; audio.click(); }
    } else if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      screen = SCREEN_PLAY; announce('Playing.');
    }
  }

  function handleClick() {
    const c = input.takeClick();
    if (!c || screen !== SCREEN_PLAY) return;
    audio.unlock();
    const W = canvas.clientWidth, H = canvas.clientHeight;
    const scaleX = canvas.width / W, scaleY = canvas.height / H;
    const cx = c.x * scaleX, cy = c.y * scaleY;
    // craft menu clicks
    if (world.state.craftOpen) {
      const cw = 460, ch = 250, cx0 = (W * scaleX - cw) / 2, cy0 = (H * scaleY - ch) / 2;
      const idx = Math.floor((cy - cy0 - 52) / 46);
      if (idx >= 0 && idx < 4 && cx > cx0 + 14 && cx < cx0 + cw - 14) {
        const id = ['campfire', 'wall', 'torch', 'meal'][idx];
        playSound(world.craft(id));
        world.state.craftOpen = false;
        return;
      }
      world.state.craftOpen = false;
      return;
    }
    // inventory bar clicks select a slot
    const bw = 8 * 62 + 12, bx = (W * scaleX - bw) / 2, by = H * scaleY - 66;
    if (cy > by && cy < by + 56 && cx > bx && cx < bx + bw) {
      const idx = Math.floor((cx - bx - 6) / 62);
      if (idx >= 0 && idx < 8) { world.state.selected = idx; audio.click(); }
      return;
    }
    // clicking the world uses the tool (held mouse also works via useTool)
  }

  function step() {
    if (screen === SCREEN_TITLE) { world.step(STEP, { x: 0, y: 0, use: false }, true); return; }
    const slot = input.slotKey();
    if (slot >= 1 && slot <= 4 && world.state.craftOpen) {
      const id = ['campfire', 'wall', 'torch', 'meal'][slot - 1];
      playSound(world.craft(id));
      world.state.craftOpen = false;
    } else if (slot >= 1 && slot <= 8) world.state.selected = slot - 1;
    const use = input.useTool();
    const eat = eatQueued;
    eatQueued = false;
    const events = world.step(STEP, {
      x: input.direction().x, y: input.direction().y, use, eat,
    });
    playSound(world.state.lastSound);
    if (events & EVENT_HURT) { audio.hurt(); announce(`A wolf bit you! Health ${Math.ceil(world.state.player.hp)}.`); }
    if (events & EVENT_DAY) { audio.chime(true); announce(`Day ${world.state.day} dawns. You survived the night!`); }
    const phase = Math.floor(world.state.time * 4);
    if (phase !== lastPhase) { lastPhase = phase; if (phase === 2) audio.chime(false); }
    if (world.state.wolves.some((w) => w.growled)) {
      for (const w of world.state.wolves) w.growled = false;
      audio.growl();
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else accumulator = 0;
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
  });

  announce('Emberwild. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
