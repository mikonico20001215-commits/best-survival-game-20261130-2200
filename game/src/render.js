// Renderer: paints the world, day/night lighting, HUD and screens.
// Camera follows the player; entities are drawn sorted by y so the player
// walks in front of / behind trees naturally.
import { WORLD_W, WORLD_H, RECIPES } from './world.js';
import { createTextures } from './textures.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const TILE = 64;

export function createRenderer(canvas, rng) {
  const ctx = canvas.getContext('2d');
  const T = createTextures(rng);
  const light = document.createElement('canvas');
  const lctx = light.getContext('2d');
  // deterministic grass pattern
  const grassPick = [];
  {
    let s = 1234567;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let i = 0; i < 4000; i += 1) grassPick.push(Math.floor(rnd() * 4));
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    light.width = canvas.width; light.height = canvas.height;
  }
  resize();
  window.addEventListener('resize', resize);

  function timeOfDay(state) {
    const t = state.time % 1;
    if (t < 0.04) return { label: 'Dawn', sky: 'rgba(255,170,110,0.16)' };
    if (t < 0.42) return { label: 'Day', sky: 'rgba(255,240,180,0.05)' };
    if (t < 0.52) return { label: 'Dusk', sky: 'rgba(255,120,60,0.22)' };
    if (t < 0.98) return { label: 'Night', sky: 'rgba(8,16,60,0.55)' };
    return { label: 'Dawn', sky: 'rgba(255,170,110,0.16)' };
  }

  function drawWorld(state, screen) {
    const W = canvas.width, H = canvas.height;
    const p = state.player;
    const camX = Math.max(0, Math.min(WORLD_W - W, p.x - W / 2));
    const camY = Math.max(0, Math.min(WORLD_H - H, p.y - H / 2));
    const sx = (x) => x - camX, sy = (y) => y - camY;
    const tod = timeOfDay(state);
    const night = tod.label === 'Night';

    // --- ground tiles ---
    const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(Math.ceil(WORLD_W / TILE), Math.ceil((camX + W) / TILE));
    const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(Math.ceil(WORLD_H / TILE), Math.ceil((camY + H) / TILE));
    for (let ty = y0; ty < y1; ty += 1) {
      for (let tx = x0; tx < x1; tx += 1) {
        const wx = tx * TILE, wy = ty * TILE;
        const dPond = state.pond ? Math.hypot(wx + 32 - state.pond.x, wy + 32 - state.pond.y) : 9999;
        let tile;
        if (dPond < state.pond.r) tile = T.water;
        else if (dPond < state.pond.r + 40) tile = T.sand;
        else if ((tx * 7 + ty * 13) % 37 === 0) tile = T.dirt;
        else tile = T.grass[grassPick[(tx * 131 + ty * 57) % grassPick.length]];
        ctx.drawImage(tile, sx(wx), sy(wy), TILE + 1, TILE + 1);
      }
    }
    // water shimmer
    if (state.pond) {
      const t = performance.now() / 1000;
      ctx.strokeStyle = 'rgba(220,240,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const yy = state.pond.y - 60 + i * 24 + Math.sin(t + i) * 4;
        ctx.beginPath();
        ctx.moveTo(sx(state.pond.x - 90 + i * 12), sy(yy));
        ctx.quadraticCurveTo(sx(state.pond.x - 40 + i * 10), sy(yy + 4), sx(state.pond.x + 20 + i * 8), sy(yy));
        ctx.stroke();
      }
    }

    // --- entities sorted by y ---
    const drawables = [];
    for (const e of state.entities) drawables.push({ y: e.y, e });
    for (const w of state.wolves) drawables.push({ y: w.y, w });
    drawables.push({ y: p.y, player: true });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) {
      if (d.player) drawPlayer(state);
      else if (d.w) drawWolf(d.w);
      else drawEntity(d.e);
    }
    function drawEntity(e) {
      const X = sx(e.x), Y = sy(e.y);
      if (X < -140 || Y < -160 || X > W + 140 || Y > H + 160) return;
      // soft shadow
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(X, Y + 4, e.kind === 'tree' ? 26 : 20, 7, 0, 0, Math.PI * 2); ctx.fill();
      if (e.kind === 'tree') ctx.drawImage(e.variant === 'pine' ? T.treePine : T.treeOak, X - 48, Y - 118, 96, 128);
      else if (e.kind === 'rock') ctx.drawImage(T.rock, X - 36, Y - 48, 72, 56);
      else if (e.kind === 'bush') ctx.drawImage(T.bush, X - 36, Y - 56, 72, 64);
      else if (e.kind === 'stick') ctx.drawImage(T.stick, X - 20, Y - 8, 40, 16);
      else if (e.kind === 'flower') ctx.drawImage(T.flower, X - 12, Y - 28, 24, 32);
      else if (e.kind === 'campfire') {
        const f = Math.floor(performance.now() / 180) % 3;
        ctx.drawImage(T.fire[f], X - 36, Y - 62, 72, 72);
      } else if (e.kind === 'wall') ctx.drawImage(T.wall, X - 32, Y - 58, 64, 64);
      // hp pips for harvestables
      if (e.maxHp > 1 && e.hp < e.maxHp && (e.kind === 'tree' || e.kind === 'rock' || e.kind === 'bush')) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(X - 16, Y - 66, 32, 5);
        ctx.fillStyle = '#ffd23c'; ctx.fillRect(X - 15, Y - 65, 30 * (e.hp / e.maxHp), 3);
      }
    }
    function drawWolf(w) {
      const X = sx(w.x), Y = sy(w.y);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(X, Y + 12, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
      const frame = Math.floor(w.phase) % 2;
      ctx.save();
      ctx.translate(X, Y);
      if (w.x < p.x) ctx.scale(-1, 1);
      ctx.drawImage(T.wolf[frame], -38, -34, 76, 52);
      ctx.restore();
      if (w.hp < 3) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 16, Y - 40, 32, 5);
        ctx.fillStyle = '#e74c3c'; ctx.fillRect(X - 15, Y - 39, 30 * (w.hp / 3), 3);
      }
    }
    function drawPlayer() {
      const X = sx(p.x), Y = sy(p.y);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(X, Y + 10, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
      const frame = p.moving ? (Math.floor(p.walkPhase) % 2) + 1 : 0;
      ctx.save();
      ctx.translate(X, Y - 58);
      if (p.facing < 0) { ctx.translate(48, 0); ctx.scale(-1, 1); }
      if (p.hurtT > 0 && Math.floor(performance.now() / 90) % 2 === 0) ctx.globalAlpha = 0.4;
      ctx.drawImage(T.player[frame], 0, 0, 48, 64);
      ctx.restore();
      // swing arc
      if (p.swing > 0.12) {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(X + p.facing * 20, Y - 30, 34, p.facing > 0 ? -1 : Math.PI - 1, p.facing > 0 ? 1 : Math.PI + 1); ctx.stroke();
      }
      // torch glow handled in lighting pass
    }

    // --- particles / floaters ---
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.t / 0.7);
      ctx.fillStyle = pt.col;
      ctx.fillRect(sx(pt.x) - 2, sy(pt.y) - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.min(1, f.t);
      ctx.fillStyle = f.col;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3;
      ctx.strokeText(f.text, sx(f.x), sy(f.y));
      ctx.fillText(f.text, sx(f.x), sy(f.y));
    }
    ctx.globalAlpha = 1;

    // --- day/night lighting ---
    lctx.clearRect(0, 0, W, H);
    if (tod.label === 'Night' || tod.label === 'Dusk') {
      const alpha = tod.label === 'Night' ? 0.62 : 0.28;
      lctx.fillStyle = `rgba(6,12,44,${alpha})`;
      lctx.fillRect(0, 0, W, H);
      lctx.globalCompositeOperation = 'destination-out';
      const holes = [{ x: sx(p.x), y: sy(p.y) - 20, r: state.inv.torch > 0 ? 260 : 190 }];
      for (const e of state.entities) if (e.kind === 'campfire') holes.push({ x: sx(e.x), y: sy(e.y) - 20, r: 230 });
      for (const h of holes) {
        const g = lctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g;
        lctx.beginPath(); lctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); lctx.fill();
      }
      lctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(light, 0, 0);
      // warm campfire tint
      for (const e of state.entities) {
        if (e.kind !== 'campfire') continue;
        const g = ctx.createRadialGradient(sx(e.x), sy(e.y) - 20, 8, sx(e.x), sy(e.y) - 20, 150);
        g.addColorStop(0, 'rgba(255,170,60,0.20)'); g.addColorStop(1, 'rgba(255,170,60,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx(e.x), sy(e.y) - 20, 150, 0, Math.PI * 2); ctx.fill();
      }
    } else if (tod.label === 'Dawn') {
      ctx.fillStyle = tod.sky; ctx.fillRect(0, 0, W, H);
    }

    // --- vignette ---
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    return { camX, camY, tod };
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 6); ctx.fill();
    ctx.fillStyle = '#3a2f28'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 4);
  }

  function drawHUD(state, best, tod) {
    const W = canvas.width, H = canvas.height;
    const p = state.player;
    // top-left status panel
    ctx.fillStyle = 'rgba(20,26,18,0.72)';
    ctx.beginPath(); ctx.roundRect(12, 12, 300, 86, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke();
    bar(24, 22, 200, 16, p.hp / 100, p.hp > 30 ? '#e74c3c' : '#ff5a3c', `♥ ${Math.ceil(p.hp)}`);
    bar(24, 44, 200, 16, p.hunger / 100, '#f39c12', `🍖 ${Math.ceil(p.hunger)}`);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`Day ${state.day}  •  ${tod.label}`, 24, 84);
    // time dial (top-right of panel)
    const cx = 268, cy = 40, r = 22;
    ctx.fillStyle = '#1c2a44'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 2; ctx.stroke();
    const ang = (state.time % 1) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = '#ffd23c'; ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * 13, cy + Math.sin(ang) * 13, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(state.wolves.length ? `🐺 ${state.wolves.length}` : '☀', cx, cy + r + 14);
    ctx.textAlign = 'left';
    // score
    ctx.fillStyle = 'rgba(20,26,18,0.72)';
    ctx.beginPath(); ctx.roundRect(W - 172, 12, 160, 34, 10); ctx.fill();
    ctx.fillStyle = '#ffe066'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`Score ${Math.floor(state.score)}`, W - 160, 34);
    // inventory bar (bottom centre)
    const slots = [
      { key: 'wood', icon: T.iconWood, label: 'Wood' },
      { key: 'stone', icon: T.iconStone, label: 'Stone' },
      { key: 'berry', icon: T.iconBerry, label: 'Berries' },
      { key: 'stick', icon: T.iconStick, label: 'Sticks' },
      { key: 'meal', icon: T.iconMeal, label: 'Meal' },
      { key: 'torch', icon: T.iconTorch, label: 'Torch' },
      { key: 'campfire', icon: T.iconFire, label: 'Fire' },
      { key: 'wall', icon: T.iconWall, label: 'Wall' },
    ];
    const bw = slots.length * 62 + 12, bx = (W - bw) / 2, by = H - 66;
    ctx.fillStyle = 'rgba(20,26,18,0.78)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 56, 10); ctx.fill();
    slots.forEach((s, i) => {
      const x = bx + 6 + i * 62;
      const sel = state.selected === i;
      ctx.fillStyle = sel ? 'rgba(255,210,60,0.35)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.roundRect(x, by + 6, 54, 44, 7); ctx.fill();
      if (sel) { ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.drawImage(s.icon, x + 11, by + 8, 32, 32);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(String(state.inv[s.key] ?? 0), x + 50, by + 46);
      ctx.textAlign = 'left';
    });
    // hints (top-right, under the score box — never over the inventory bar)
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.roundRect(W - 572, 52, 560, 24, 8); ctx.fill();
    ctx.fillStyle = '#e8e8e8'; ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('WASD move  •  Space / click gather & fight  •  C craft  •  E eat  •  1–8 select  •  M mute  •  P pause', W - 564, 68);
    // message toast
    if (state.messageT > 0) {
      ctx.fillStyle = 'rgba(20,26,18,0.85)';
      const mw = ctx.measureText(state.message).width + 28;
      ctx.beginPath(); ctx.roundRect((W - mw) / 2, 112, mw, 30, 8); ctx.fill();
      ctx.fillStyle = '#ffe066'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(state.message, W / 2, 132);
      ctx.textAlign = 'left';
    }
    // craft menu
    if (state.craftOpen) {
      const cw = 460, ch = 250, cx0 = (W - cw) / 2, cy0 = (H - ch) / 2;
      ctx.fillStyle = 'rgba(10,14,10,0.92)';
      ctx.beginPath(); ctx.roundRect(cx0, cy0, cw, ch, 12); ctx.fill();
      ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffe066'; ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Crafting  (C to close)', W / 2, cy0 + 30);
      ctx.textAlign = 'left';
      RECIPES.forEach((r, i) => {
        const y = cy0 + 52 + i * 46;
        const afford = Object.entries(r.cost).every(([k, v]) => (state.inv[k] ?? 0) >= v);
        ctx.fillStyle = afford ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.04)';
        ctx.beginPath(); ctx.roundRect(cx0 + 14, y, cw - 28, 40, 8); ctx.fill();
        ctx.fillStyle = afford ? '#fff' : '#999';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.fillText(`${i + 1}. ${r.name}`, cx0 + 26, y + 17);
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillStyle = '#cfd8c2';
        ctx.fillText(r.desc, cx0 + 26, y + 33);
        const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
        ctx.fillStyle = afford ? '#7be07b' : '#ff8a7a';
        ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'right';
        ctx.fillText(cost, cx0 + cw - 26, y + 17);
        ctx.textAlign = 'left';
      });
      ctx.fillStyle = '#cfd8c2'; ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('Click a recipe or press its number to craft.', cx0 + 26, cy0 + ch - 12);
    }
    // hurt flash
    if (state.player.hurtT > 0) {
      ctx.fillStyle = `rgba(200,30,30,${state.player.hurtT * 0.35})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function overlay(title, lines, best, accent = '#ffe066') {
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = 'rgba(8,12,8,0.72)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent; ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText(title, W / 2, H / 2 - 90);
    ctx.fillStyle = '#f0e8d0'; ctx.font = '17px system-ui, sans-serif';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, H / 2 - 40 + i * 28));
    ctx.fillStyle = '#ffd23c'; ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(best, W / 2, H / 2 - 40 + lines.length * 28 + 30);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best) {
    resize();
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const { tod } = drawWorld(state, screen);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHUD(state, best, tod);
    if (screen === SCREEN_TITLE) {
      overlay('🔥 Emberwild', [
        'Survive the wild. Gather by day, fear the night.',
        'Chop trees, mine stone, pick berries — build a campfire',
        'before the wolves come out.',
        '',
        'WASD move  •  Space / click gather & fight',
        'C craft  •  E eat  •  P pause',
      ], 'Press Space or click to begin');
    } else if (screen === SCREEN_PAUSED) {
      overlay('Paused', ['Take a breath. The wolves will wait.'], 'Press P to keep playing', '#9fd8ff');
    } else if (screen === SCREEN_OVER) {
      overlay('The wild claims you…', [
        `You survived ${state.day} day${state.day === 1 ? '' : 's'} — score ${Math.floor(state.score)}`,
        `Gathered ${state.stats.gathered} • Built ${state.stats.built} • Wolves driven off ${state.stats.wolvesSlain}`,
      ], 'Press Space to try again');
    }
  }

  return { draw, textures: T };
}
