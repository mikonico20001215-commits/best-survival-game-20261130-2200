// World state + rules for Emberwild. Original survival game:
// gather wood/stone/berries/sticks, craft campfire/walls/torches/meals,
// survive the night against wolves. Time is 0..1 (0 = dawn, 0.25 noon,
// 0.5 dusk, 0.75 midnight); a full day lasts DAY_LENGTH seconds.
import { createRandom } from './random.js';

export const STEP = 1 / 60;
export const WORLD_W = 2600;
export const WORLD_H = 1900;
export const DAY_LENGTH = 150;
export const BEST_KEY = 'emberwild-best';

export const RECIPES = [
  { id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, desc: 'Light, warmth, cooks meals, scares wolves' },
  { id: 'wall', name: 'Wooden Wall', cost: { wood: 4 }, desc: 'Blocks wolves' },
  { id: 'torch', name: 'Torch', cost: { wood: 1, stick: 2 }, desc: '+light radius at night' },
  { id: 'meal', name: 'Cooked Meal', cost: { berry: 3 }, needsFire: true, desc: 'Restores 45 hunger (needs a campfire nearby)' },
];
export const EVENT_OVER = 1;
export const EVENT_HURT = 2;
export const EVENT_DAY = 4;

let nextId = 1;

export function createWorld(rng) {
  const state = {
    time: 0.08, day: 1, score: 0,
    player: { x: 0, y: 0, vx: 0, vy: 0, hp: 100, hunger: 85, facing: 1, walkPhase: 0, moving: false, swing: 0, hurtT: 0 },
    inv: { wood: 0, stone: 0, berry: 0, stick: 0, meal: 0, torch: 0, campfire: 0, wall: 0 },
    selected: 0, // inventory slot index
    entities: [], // trees, rocks, bushes, sticks, flowers, walls, campfires
    wolves: [],
    particles: [],
    floaters: [], // {x,y,text,t}
    pond: null,
    stats: { gathered: 0, crafted: 0, wolvesSlain: 0, built: 0 },
    craftOpen: false,
    message: '',
    messageT: 0,
    nightSpawned: false,
    wasNight: false,
    over: false,
    muted: false,
  };

  function scatter(kind, count, minDist, avoidPond) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard += 1;
      const x = 120 + rng.range(0, WORLD_W - 240);
      const y = 120 + rng.range(0, WORLD_H - 240);
      if (avoidPond && state.pond && Math.hypot(x - state.pond.x, y - state.pond.y) < state.pond.r + 90) continue;
      if (Math.hypot(x - state.player.x, y - state.player.y) < 160) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < minDist)) continue;
      placed.push({ x, y });
    }
    return placed;
  }

  function reset() {
    nextId = 1;
    state.time = 0.08; state.day = 1; state.score = 0;
    state.player = { x: WORLD_W / 2, y: WORLD_H / 2, vx: 0, vy: 0, hp: 100, hunger: 85, facing: 1, walkPhase: 0, moving: false, swing: 0, hurtT: 0 };
    state.inv = { wood: 0, stone: 0, berry: 0, stick: 0, meal: 0, torch: 0, campfire: 0, wall: 0 };
    state.selected = 0;
    state.entities = []; state.wolves = []; state.particles = []; state.floaters = [];
    state.stats = { gathered: 0, crafted: 0, wolvesSlain: 0, built: 0 };
    state.craftOpen = false; state.message = ''; state.messageT = 0;
    state.nightSpawned = false; state.wasNight = false; state.over = false;
    state.pond = { x: WORLD_W * 0.24, y: WORLD_H * 0.72, r: 170 };
    const R = createRandom(7);
    for (const p of scatter('tree', 46, 90, true)) state.entities.push({ id: nextId++, kind: 'tree', variant: R.next() < 0.5 ? 'oak' : 'pine', x: p.x, y: p.y, hp: 3, maxHp: 3 });
    for (const p of scatter('rock', 22, 110, true)) state.entities.push({ id: nextId++, kind: 'rock', x: p.x, y: p.y, hp: 3, maxHp: 3 });
    for (const p of scatter('bush', 20, 90, true)) state.entities.push({ id: nextId++, kind: 'bush', x: p.x, y: p.y, hp: 2, maxHp: 2 });
    for (const p of scatter('stick', 26, 70, true)) state.entities.push({ id: nextId++, kind: 'stick', x: p.x, y: p.y, hp: 1, maxHp: 1 });
    for (const p of scatter('flower', 40, 50, true)) state.entities.push({ id: nextId++, kind: 'flower', x: p.x, y: p.y, hp: 1, maxHp: 1 });
  }

  function isNight() { const t = state.time % 1; return t > 0.52 && t < 0.98; }
  function isDusk() { const t = state.time % 1; return t > 0.42 && t <= 0.52; }

  function addFloater(x, y, text, col = '#fff') {
    state.floaters.push({ x, y, text, col, t: 1.2 });
  }
  function burst(x, y, col, n = 10) {
    for (let i = 0; i < n; i += 1) {
      const a = rng.range(0, Math.PI * 2), sp = rng.range(30, 120);
      state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rng.range(0.3, 0.7), col });
    }
  }
  function say(msg) { state.message = msg; state.messageT = 3; }

  function nearestResource(maxDist) {
    const p = state.player;
    let best = null, bd = maxDist;
    for (const e of state.entities) {
      if (e.kind === 'flower' || e.kind === 'wall' || e.kind === 'campfire') continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function nearestWolf(maxDist) {
    const p = state.player;
    let best = null, bd = maxDist;
    for (const w of state.wolves) {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < bd) { bd = d; best = w; }
    }
    return best;
  }

  // Use the tool: chop/mine/pick the nearest resource, or swing at a wolf.
  function useTool() {
    const p = state.player;
    if (p.swing > 0) return null;
    p.swing = 0.28;
    const wolf = nearestWolf(78);
    if (wolf) {
      wolf.hp -= 1;
      burst(wolf.x, wolf.y, '#c0392b', 8);
      if (wolf.hp <= 0) {
        state.wolves = state.wolves.filter((w) => w !== wolf);
        state.stats.wolvesSlain += 1;
        state.score += 50;
        addFloater(wolf.x, wolf.y - 20, '+50  Wolf driven off!', '#ffd23c');
        return 'wolfDie';
      }
      return 'hit';
    }
    const e = nearestResource(86);
    if (!e) return null;
    e.hp -= 1;
    const yields = { tree: 'wood', rock: 'stone', bush: 'berry', stick: 'stick' };
    const item = yields[e.kind];
    if (e.hp <= 0) {
      state.entities = state.entities.filter((en) => en !== e);
      const n = e.kind === 'bush' ? 3 : e.kind === 'tree' ? 2 : 1;
      state.inv[item] += n;
      state.stats.gathered += n;
      state.score += 5;
      addFloater(e.x, e.y - 20, `+${n} ${item}`, '#ffe066');
      burst(e.x, e.y, e.kind === 'tree' ? '#8a6a42' : e.kind === 'rock' ? '#9aa0a8' : '#ff7d8a', 12);
      return e.kind === 'rock' ? 'mine' : 'chop';
    }
    burst(e.x, e.y, '#ffffff', 5);
    return e.kind === 'rock' ? 'mine' : 'chop';
  }

  function nearCampfire(maxDist = 130) {
    const p = state.player;
    return state.entities.some((e) => e.kind === 'campfire' && Math.hypot(e.x - p.x, e.y - p.y) < maxDist);
  }

  function craft(id) {
    const r = RECIPES.find((x) => x.id === id);
    if (!r) return null;
    for (const [k, v] of Object.entries(r.cost)) if ((state.inv[k] ?? 0) < v) { say(`Need ${v} ${k} — have ${state.inv[k] ?? 0}.`); return 'fail'; }
    if (r.needsFire && !nearCampfire(160)) { say('Cook at a campfire! Build one first.'); return 'fail'; }
    for (const [k, v] of Object.entries(r.cost)) state.inv[k] -= v;
    const p = state.player;
    if (id === 'campfire' || id === 'wall') {
      // campfire goes in front of the player, wall on the other side — never stacked
      const px = id === 'campfire' ? p.x + p.facing * 80 : p.x - p.facing * 80;
      const py = p.y + 30;
      state.entities.push({ id: nextId++, kind: id, x: px, y: py, hp: 99, maxHp: 99 });
      state.stats.built += 1;
      state.score += 20;
      addFloater(px, py - 30, id === 'campfire' ? 'Campfire built!' : 'Wall raised!', '#ffe066');
      say(id === 'campfire' ? 'Campfire crackling — wolves keep their distance.' : 'Wall raised. It blocks wolves.');
      return 'fire';
    }
    state.inv[id] += 1;
    state.stats.crafted += 1;
    state.score += 10;
    say(id === 'meal' ? 'Cooked meal ready. Press E to eat.' : 'Torch crafted — it lights the night.');
    return 'craft';
  }

  function eat() {
    const p = state.player;
    if (state.inv.meal > 0) {
      state.inv.meal -= 1; p.hunger = Math.min(100, p.hunger + 45);
      addFloater(p.x, p.y - 34, '+45 hunger', '#7be07b'); return 'eat';
    }
    if (state.inv.berry > 0) {
      state.inv.berry -= 1; p.hunger = Math.min(100, p.hunger + 12);
      addFloater(p.x, p.y - 34, '+12 hunger', '#7be07b'); return 'eat';
    }
    say('Nothing to eat — pick berries from bushes!');
    return null;
  }

  function spawnWolves() {
    const p = state.player;
    const n = Math.min(2 + state.day, 5);
    for (let i = 0; i < n; i += 1) {
      const a = rng.range(0, Math.PI * 2);
      state.wolves.push({ x: p.x + Math.cos(a) * rng.range(420, 560), y: p.y + Math.sin(a) * rng.range(420, 560), hp: 3, speed: rng.range(95, 125), phase: rng.range(0, 6), growlT: rng.range(0, 3), atkT: 0 });
    }
  }

  function collides(x, y) {
    if (x < 40 || y < 40 || x > WORLD_W - 40 || y > WORLD_H - 40) return true;
    if (state.pond && Math.hypot(x - state.pond.x, y - state.pond.y) < state.pond.r - 10) return true;
    for (const e of state.entities) {
      if (e.kind === 'tree' || e.kind === 'rock' || e.kind === 'wall') {
        if (Math.hypot(x - e.x, y - e.y) < (e.kind === 'wall' ? 34 : 30)) return true;
      }
    }
    return false;
  }

  function step(dt, input, attract = false) {
    const p = state.player;
    let events = 0;
    if (state.over) return events;
    // --- time ---
    const prevTime = state.time;
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) { state.time -= 1; state.day += 1; events |= EVENT_DAY; state.nightSpawned = false; }
    const night = isNight();
    if (night && !state.wasNight) { state.wasNight = true; }
    if (!night) state.wasNight = false;
    if (night && !state.nightSpawned) {
      state.nightSpawned = true;
      spawnWolves();
      say('Night falls — wolves are coming!');
    }
    if (Math.floor(prevTime * 4) !== Math.floor(state.time * 4)) {
      // phase chime at dawn/dusk boundaries handled by renderer via time
    }
    // --- hunger / health ---
    p.hunger -= dt * (night ? 0.55 : 0.35);
    if (p.hunger <= 0) { p.hunger = 0; p.hp -= dt * 2.5; }
    else if (p.hunger > 70 && p.hp < 100) p.hp = Math.min(100, p.hp + dt * 1.2);
    if (p.hp <= 0) { p.hp = 0; state.over = true; return events | EVENT_OVER; }
    // --- movement ---
    const speed = 175;
    const nx = p.x + input.x * speed * dt;
    const ny = p.y + input.y * speed * dt;
    p.moving = input.x !== 0 || input.y !== 0;
    if (!collides(nx, p.y)) p.x = nx;
    if (!collides(p.x, ny)) p.y = ny;
    if (input.x !== 0) p.facing = input.x > 0 ? 1 : -1;
    if (p.moving) p.walkPhase += dt * 10;
    if (p.swing > 0) p.swing -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (state.messageT > 0) state.messageT -= dt;
    // --- actions ---
    let sound = null;
    if (input.use) sound = useTool();
    if (input.eat) sound = eat() || sound;
    if (input.craftId) sound = craft(input.craftId) || sound;
    if (sound === 'wolfDie' || sound === 'hit') { /* surfaced via return */ }
    state.lastSound = sound;
    // --- wolves ---
    const fires = state.entities.filter((e) => e.kind === 'campfire');
    for (const w of [...state.wolves]) {
      const dFire = fires.length ? Math.min(...fires.map((f) => Math.hypot(w.x - f.x, w.y - f.y))) : Infinity;
      const dPlayer = Math.hypot(p.x - w.x, p.y - w.y);
      w.phase += dt * 8;
      w.growlT -= dt;
      if (w.growlT <= 0) { w.growlT = rng.range(4, 8); w.growled = true; }
      let tx, ty, sp = w.speed;
      if (dFire < 150) { // fire scares wolves off
        tx = w.x + (w.x - fires[0].x); ty = w.y + (w.y - fires[0].y); sp = w.speed * 1.1;
      } else { tx = p.x; ty = p.y; }
      const d = Math.hypot(tx - w.x, ty - w.y) || 1;
      // walls block: simple push-out
      let mx = ((tx - w.x) / d) * sp * dt;
      let my = ((ty - w.y) / d) * sp * dt;
      const wx2 = w.x + mx, wy2 = w.y + my;
      let blocked = false;
      for (const e of state.entities) {
        if (e.kind === 'wall' && Math.hypot(wx2 - e.x, wy2 - e.y) < 34) { blocked = true; break; }
      }
      if (!blocked) { w.x = wx2; w.y = wy2; }
      w.atkT -= dt;
      if (dPlayer < 44 && w.atkT <= 0) {
        w.atkT = 1.1;
        p.hp -= 9;
        p.hurtT = 0.5;
        burst(p.x, p.y, '#c0392b', 8);
        events |= EVENT_HURT;
        if (p.hp <= 0) { p.hp = 0; state.over = true; return events | EVENT_OVER; }
      }
      // wolf wanders off at dawn
      if (!night && state.time > 0.02 && state.time < 0.4) {
        w.x += (w.x - p.x) * dt * 0.5; w.y += (w.y - p.y) * dt * 0.5;
        if (Math.hypot(w.x - p.x, w.y - p.y) > 900) state.wolves = state.wolves.filter((x) => x !== w);
      }
    }
    // --- particles / floaters ---
    for (const pt of state.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.t -= dt; }
    state.particles = state.particles.filter((pt) => pt.t > 0);
    for (const f of state.floaters) { f.y -= dt * 24; f.t -= dt; }
    state.floaters = state.floaters.filter((f) => f.t > 0);
    // score trickle for surviving
    state.score += dt * 0.5;
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    useTool,
    craft,
    eat,
    isNight,
    isDusk,
    nearCampfire,
    nearestResource,
    RECIPES,
  };
}
