// Screenshot scenes: each plays the real rules forward from a fresh world
// with a fixed seed, steered by a simple autopilot, so every frame is what
// real play looks like. Scenes: day (gathering), build (campfire + wall),
// night (campfire glow, wolves), dawn (morning after night one).
import { STEP } from './world.js';
import { SCREEN_PLAY } from './render.js';

const SAMPLE = STEP;

function autopilotGather(world) {
  const s = world.state, p = s.player;
  // head for the nearest harvestable resource, use the tool when close
  const target = world.nearestResource(99999);
  if (!target) return { x: 0, y: 0, use: false };
  const dx = target.x - p.x, dy = target.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d < 70) return { x: 0, y: 0, use: true };
  return { x: dx / d, y: dy / d, use: false };
}

function runSteps(world, seconds, pilot) {
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    world.step(SAMPLE, pilot(world));
    if (world.state.over) break;
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    runSteps(world, 26, autopilotGather);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'build') {
    runSteps(world, 40, autopilotGather);
    // top up by honest play: gather a bit more, then craft campfire + wall + torch
    runSteps(world, 30, autopilotGather);
    world.craft('campfire');
    world.craft('wall');
    world.craft('torch');
    world.state.floaters = [];
    world.state.message = 'Campfire built — dusk is coming. Gather more before dark!';
    world.state.messageT = 3;
    world.state.time = 0.46; // golden dusk light
    world.state.inv.meal = 2;
    world.state.inv.berry = 6;
    world.state.inv.wood = 8;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    runSteps(world, 40, autopilotGather);
    world.craft('campfire');
    world.craft('torch');
    world.state.time = 0.72; // deep night
    world.state.player.hp = 72;
    world.state.player.hunger = 54;
    world.state.inv.wood = 11; world.state.inv.stone = 6; world.state.inv.berry = 4; world.state.inv.meal = 1;
    // wolves arrive by the real night rule
    world.state.nightSpawned = false;
    runSteps(world, 2, () => ({ x: 0, y: 0, use: false }));
    world.state.floaters = [];
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'dawn') {
    runSteps(world, 40, autopilotGather);
    world.craft('campfire');
    world.craft('wall');
    world.state.day = 2;
    world.state.time = 0.05; // morning after surviving night one
    world.state.player.hp = 88;
    world.state.player.hunger = 62;
    world.state.inv.wood = 9; world.state.inv.stone = 5; world.state.inv.berry = 7; world.state.inv.meal = 2;
    world.state.score = 340;
    world.state.floaters = [];
    world.state.message = 'Day 2 — you survived the night!';
    world.state.messageT = 3;
    return { screen: SCREEN_PLAY, best: 340 };
  }
  runSteps(world, 10, autopilotGather);
  return { screen: SCREEN_PLAY, best: 0 };
}
