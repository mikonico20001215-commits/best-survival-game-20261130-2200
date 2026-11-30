# 🔥 Emberwild — Survive the Night

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/mikonico20001215-commits/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/mikonico20001215-commits/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

An original 2D survival game. You wake up in a hand-painted wild valley:
meadows, oak and pine forest, rocks, berry bushes, a shimmering pond.
Gather by day, build a campfire before dusk — because when night falls,
the wolves come out.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no libraries — plain static files
(`game/index.html` + ES modules). Desktop browser, keyboard + mouse.

## How to play

- **WASD / arrows** — move
- **Space or click / hold mouse** — chop trees, mine rocks, pick berries,
  grab sticks; swing your axe at wolves when they get close
- **C** — crafting menu (campfire, wooden wall, torch, cooked meal);
  click a recipe or press its number
- **E** — eat berries or a cooked meal (restores hunger)
- **1–8** — select an inventory slot
- **M** — mute, **P / Esc** — pause

Survive: health drops when wolves bite; hunger drains all day and faster
at night; eat to stay fed and your health slowly regenerates. A campfire
gives light, lets you cook meals, and scares weaker wolves away. Wooden
walls block them. Survive as many days as you can — your score grows
with every day, every resource, every wolf driven off.

## Features

- Procedurally generated world (seeded — `?seed=N` fixes it)
- Full day/night cycle with dynamic lighting: warm day, orange dusk,
  dark night lit by your campfire and torch
- Hand-drawn-style pre-rendered textures: shaded trees, faceted rocks,
  berry bushes, animated campfire flames, fur-shaded wolves with
  glowing eyes
- WebAudio-synthesised sound effects (chop, mine, craft, growl, hurt,
  day/night chimes) — no audio files
- Title screen, pause, game-over screen with days survived and score

## Screenshots

Staged from real play with a fixed seed (`?shot=day|build|night|dawn&seed=1`):
daytime gathering, dusk campfire + wall, night with wolves at the fire's
edge, and the dawn after surviving night one.

---

Built for the [make.fun](https://make.fun) best-survival-game bounty.
All code, art and sound are original, drawn and synthesised in code.
