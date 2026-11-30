// Pre-rendered sprites: every texture is painted once onto an offscreen canvas
// with layered shading, highlights, outlines and texture strokes — nothing is a
// flat single-colour box. All art is original, drawn in code.
function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function shade(ctx, x, y, w, h, r, stops) {
  const g = ctx.createRadialGradient(x + w * 0.35, y + h * 0.3, 2, x + w / 2, y + h / 2, Math.max(w, h) * 0.7);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
}
function blob(ctx, x, y, r, stops) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

export function createTextures(rng) {
  const T = {};
  const R = rng.next.bind(rng);

  // ---- Ground tiles (64x64), 4 grass variants + dirt + sand ----
  T.grass = [];
  for (let v = 0; v < 4; v += 1) {
    const c = cv(64, 64); const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 64, 64);
    g.addColorStop(0, '#74a84a'); g.addColorStop(0.5, '#6da243'); g.addColorStop(1, '#679e40');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    // mottled patches
    for (let i = 0; i < 14; i += 1) {
      x.fillStyle = R() < 0.5 ? 'rgba(140,190,90,0.35)' : 'rgba(70,120,45,0.30)';
      x.beginPath(); x.ellipse(R() * 64, R() * 64, 4 + R() * 9, 3 + R() * 6, R() * 3, 0, Math.PI * 2); x.fill();
    }
    // individual blades
    for (let i = 0; i < 26; i += 1) {
      const bx = R() * 64, by = R() * 64, h = 4 + R() * 6;
      x.strokeStyle = R() < 0.5 ? '#8fbf5a' : '#4e7d31';
      x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx + 1.5, by - h * 0.6, bx + (R() - 0.5) * 5, by - h); x.stroke();
    }
    // tiny clover flowers
    for (let i = 0; i < (v === 2 ? 5 : 2); i += 1) {
      const fx = R() * 64, fy = R() * 64;
      x.fillStyle = '#f5e9a8';
      for (let p = 0; p < 5; p += 1) { x.beginPath(); x.arc(fx + Math.cos(p * 1.256) * 2.4, fy + Math.sin(p * 1.256) * 2.4, 1.6, 0, Math.PI * 2); x.fill(); }
      x.fillStyle = '#e8a13c'; x.beginPath(); x.arc(fx, fy, 1.3, 0, Math.PI * 2); x.fill();
    }
    T.grass.push(c);
  }
  // dirt patch: grass base with one soft irregular bare-earth patch, not a square
  const dirt = cv(64, 64); { const x = dirt.getContext('2d');
    const g = x.createLinearGradient(0, 0, 64, 64);
    g.addColorStop(0, '#74a84a'); g.addColorStop(1, '#679e40');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#8a6b45';
    x.beginPath();
    x.ellipse(32, 34, 26, 20, 0.3, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(20, 26, 12, 9, -0.4, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(44, 42, 11, 8, 0.5, 0, Math.PI * 2); x.fill();
    for (let i = 0; i < 26; i += 1) { x.fillStyle = R() < 0.5 ? '#7a5c38' : '#9c7c52'; x.beginPath(); x.arc(12 + R() * 40, 16 + R() * 36, 1 + R() * 2.5, 0, Math.PI * 2); x.fill(); }
    for (let i = 0; i < 10; i += 1) { x.strokeStyle = '#5d8f3a'; x.lineWidth = 1.2; const bx = R() * 64, by = R() * 64; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + (R() - 0.5) * 4, by - 5); x.stroke(); }
  } T.dirt = dirt;
  const sand = cv(64, 64); { const x = sand.getContext('2d');
    x.fillStyle = '#d9c48a'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 50; i += 1) { x.fillStyle = R() < 0.5 ? '#c9b478' : '#e8d49c'; x.beginPath(); x.arc(R() * 64, R() * 64, 1 + R() * 2, 0, Math.PI * 2); x.fill(); }
  } T.sand = sand;
  // water tile (animated shimmer drawn at render time over this base)
  const water = cv(64, 64); { const x = water.getContext('2d');
    const g = x.createLinearGradient(0, 0, 64, 64);
    g.addColorStop(0, '#4f9ecf'); g.addColorStop(0.5, '#3a86bd'); g.addColorStop(1, '#2f74a8');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 10; i += 1) { x.strokeStyle = 'rgba(190,230,255,0.35)'; x.lineWidth = 1.5; x.beginPath(); const wy = R() * 64; x.moveTo(R() * 30, wy); x.quadraticCurveTo(20 + R() * 20, wy + 3, 44 + R() * 20, wy); x.stroke(); }
  } T.water = water;

  // ---- Trees (96x128): layered shaded canopy, bark trunk, roots ----
  function makeTree(canopyCols, trunkCol) {
    const c = cv(96, 128); const x = c.getContext('2d');
    x.strokeStyle = 'rgba(0,0,0,0.18)'; x.lineWidth = 2;
    // roots
    x.fillStyle = '#5d4126';
    x.beginPath(); x.moveTo(44, 112); x.quadraticCurveTo(38, 122, 30, 124); x.quadraticCurveTo(42, 124, 46, 116); x.fill();
    x.beginPath(); x.moveTo(52, 112); x.quadraticCurveTo(58, 122, 66, 124); x.quadraticCurveTo(54, 124, 50, 116); x.fill();
    // trunk with bark strokes
    const tg = x.createLinearGradient(40, 0, 56, 0);
    tg.addColorStop(0, '#6b4a2c'); tg.addColorStop(0.5, trunkCol); tg.addColorStop(1, '#4a3018');
    x.fillStyle = tg; x.fillRect(42, 62, 13, 54);
    x.strokeStyle = 'rgba(40,22,8,0.5)'; x.lineWidth = 1;
    for (let i = 0; i < 7; i += 1) { const bx = 44 + R() * 9; x.beginPath(); x.moveTo(bx, 66 + R() * 20); x.lineTo(bx + (R() - 0.5) * 3, 96 + R() * 18); x.stroke(); }
    // canopy: layered blobs, dark back layer then lit front
    const layers = [[48, 52, 34, canopyCols[0]], [30, 62, 24, canopyCols[1]], [66, 62, 24, canopyCols[1]], [48, 34, 26, canopyCols[2]], [36, 46, 20, canopyCols[2]], [60, 46, 20, canopyCols[2]]];
    for (const [bx, by, br, col] of layers) blob(x, bx, by, br, [[0, col], [1, shadeCol(col)]]);
    // leaf speckle + highlight
    for (let i = 0; i < 60; i += 1) { x.fillStyle = R() < 0.5 ? 'rgba(255,255,200,0.18)' : 'rgba(20,60,20,0.25)'; x.beginPath(); x.arc(22 + R() * 52, 16 + R() * 58, 1 + R() * 2.2, 0, Math.PI * 2); x.fill(); }
    x.strokeStyle = 'rgba(30,60,20,0.35)'; x.lineWidth = 1.5;
    x.beginPath(); x.arc(48, 48, 40, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
    return c;
  }
  function shadeCol(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, ((n >> 16) & 255) - 45), g = Math.max(0, ((n >> 8) & 255) - 55), b = Math.max(0, (n & 255) - 40);
    return `rgb(${r},${g},${b})`;
  }
  T.treeOak = makeTree(['#3f7a2e', '#4f8f36', '#6fb04a'], '#7a5230');
  T.treePine = (() => {
    const c = cv(96, 128); const x = c.getContext('2d');
    x.fillStyle = '#5d4126'; x.fillRect(44, 92, 9, 26);
    const tiers = [[48, 96, 30], [48, 74, 25], [48, 52, 20], [48, 32, 14]];
    for (const [tx, ty, tw] of tiers) {
      const g = x.createLinearGradient(tx - tw, 0, tx + tw, 0);
      g.addColorStop(0, '#1e4d24'); g.addColorStop(0.5, '#2f6b33'); g.addColorStop(1, '#1a4420');
      x.fillStyle = g;
      x.beginPath(); x.moveTo(tx - tw, ty); x.lineTo(tx, ty - 30); x.lineTo(tx + tw, ty); x.closePath(); x.fill();
      x.strokeStyle = 'rgba(180,230,160,0.35)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(tx, ty - 28); x.lineTo(tx - tw * 0.55, ty - 6); x.stroke();
    }
    for (let i = 0; i < 30; i += 1) { x.fillStyle = 'rgba(200,255,190,0.2)'; x.beginPath(); x.arc(28 + R() * 40, 14 + R() * 84, 1.2, 0, Math.PI * 2); x.fill(); }
    return c;
  })();

  // ---- Rock (72x56): faceted grey stone with cracks + moss ----
  T.rock = (() => {
    const c = cv(72, 56); const x = c.getContext('2d');
    const pts = [[8, 48], [12, 22], [28, 8], [50, 10], [64, 26], [62, 48]];
    const g = x.createLinearGradient(0, 0, 72, 56);
    g.addColorStop(0, '#b9bcc2'); g.addColorStop(0.5, '#8f959e'); g.addColorStop(1, '#6d727b');
    x.fillStyle = g; x.beginPath(); x.moveTo(...pts[0]);
    for (const p of pts.slice(1)) x.lineTo(...p);
    x.closePath(); x.fill();
    x.strokeStyle = '#565b63'; x.lineWidth = 2; x.stroke();
    // facets
    x.fillStyle = 'rgba(255,255,255,0.28)'; x.beginPath(); x.moveTo(12, 22); x.lineTo(28, 8); x.lineTo(40, 20); x.lineTo(22, 34); x.closePath(); x.fill();
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.beginPath(); x.moveTo(40, 20); x.lineTo(50, 10); x.lineTo(64, 26); x.lineTo(48, 38); x.closePath(); x.fill();
    // cracks
    x.strokeStyle = '#4a4e55'; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(30, 14); x.lineTo(34, 28); x.lineTo(30, 40); x.stroke();
    x.beginPath(); x.moveTo(48, 30); x.lineTo(56, 40); x.stroke();
    // moss
    for (let i = 0; i < 8; i += 1) { x.fillStyle = 'rgba(90,140,60,0.55)'; x.beginPath(); x.arc(16 + R() * 40, 38 + R() * 10, 2 + R() * 3, 0, Math.PI * 2); x.fill(); }
    return c;
  })();

  // ---- Berry bush (72x64) ----
  T.bush = (() => {
    const c = cv(72, 64); const x = c.getContext('2d');
    const blobs = [[36, 38, 26], [20, 44, 16], [52, 44, 16], [36, 26, 18]];
    for (const [bx, by, br] of blobs) blob(x, bx, by, br, [[0, '#4d8a37'], [1, '#2c5a20']]);
    for (let i = 0; i < 40; i += 1) { x.fillStyle = R() < 0.5 ? 'rgba(200,255,170,0.25)' : 'rgba(15,45,15,0.3)'; x.beginPath(); x.arc(14 + R() * 44, 16 + R() * 36, 1 + R() * 2, 0, Math.PI * 2); x.fill(); }
    // berries with highlight
    for (let i = 0; i < 9; i += 1) {
      const bx = 18 + R() * 36, by = 22 + R() * 30;
      blob(x, bx, by, 4.5, [[0, '#ff7d8a'], [1, '#b81f38']]);
      x.fillStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); x.arc(bx - 1.4, by - 1.6, 1.2, 0, Math.PI * 2); x.fill();
    }
    return c;
  })();

  // ---- Flower (24x32) + stick (36x14) ----
  T.flower = (() => {
    const c = cv(24, 32); const x = c.getContext('2d');
    x.strokeStyle = '#3f7a2e'; x.lineWidth = 2; x.beginPath(); x.moveTo(12, 30); x.quadraticCurveTo(10, 20, 12, 12); x.stroke();
    x.fillStyle = '#4d8a37'; x.beginPath(); x.ellipse(8, 24, 4, 2, -0.6, 0, Math.PI * 2); x.fill();
    const cols = ['#ff8fb3', '#ffd94d', '#c9a7ff'];
    const col = cols[Math.floor(R() * 3)];
    for (let p = 0; p < 6; p += 1) { x.fillStyle = col; x.beginPath(); x.arc(12 + Math.cos(p * 1.047) * 5, 10 + Math.sin(p * 1.047) * 5, 3.4, 0, Math.PI * 2); x.fill(); }
    blob(x, 12, 10, 3, [[0, '#fff3b0'], [1, '#e8a13c']]);
    return c;
  })();
  T.stick = (() => {
    const c = cv(40, 16); const x = c.getContext('2d');
    x.strokeStyle = '#6b4a2c'; x.lineWidth = 5; x.lineCap = 'round';
    x.beginPath(); x.moveTo(4, 10); x.quadraticCurveTo(20, 4, 36, 8); x.stroke();
    x.strokeStyle = '#8a6a42'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(6, 9); x.quadraticCurveTo(20, 4, 34, 7); x.stroke();
    x.strokeStyle = '#4a3018'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(20, 6); x.lineTo(24, 1); x.stroke();
    return c;
  })();

  // ---- Player (48x64): tunic, face, hair, backpack, walk frames ----
  function makePlayer(legSwing, armSwing) {
    const c = cv(48, 64); const x = c.getContext('2d');
    const legL = legSwing, legR = -legSwing;
    // legs (dark trousers + boots)
    x.fillStyle = '#4a3b2e';
    x.save(); x.translate(20, 44); x.rotate(legL * 0.5); x.fillRect(-4, 0, 8, 14); x.restore();
    x.save(); x.translate(28, 44); x.rotate(legR * 0.5); x.fillRect(-4, 0, 8, 14); x.restore();
    x.fillStyle = '#2e2118';
    x.save(); x.translate(20, 56); x.rotate(legL * 0.5); x.fillRect(-4.5, 0, 9, 5); x.restore();
    x.save(); x.translate(28, 56); x.rotate(legR * 0.5); x.fillRect(-4.5, 0, 9, 5); x.restore();
    // backpack (behind body)
    shade(x, 12, 22, 12, 18, 4, [[0, '#a8763e'], [1, '#6b4a22']]);
    x.strokeStyle = '#4a3018'; x.lineWidth = 1.5; x.strokeRect(13.5, 24, 9, 5);
    // tunic body
    const bg = x.createLinearGradient(14, 18, 34, 18);
    bg.addColorStop(0, '#7fb069'); bg.addColorStop(0.5, '#5d9151'); bg.addColorStop(1, '#46703c');
    x.fillStyle = bg; x.beginPath(); x.roundRect(14, 18, 20, 28, 6); x.fill();
    x.strokeStyle = '#2f5230'; x.lineWidth = 1.5; x.stroke();
    // belt + pouch
    x.fillStyle = '#6b4a2c'; x.fillRect(14, 36, 20, 4);
    x.fillStyle = '#c9a227'; x.fillRect(22, 36, 4, 4);
    // arms (one holds an axe)
    x.strokeStyle = '#5d9151'; x.lineWidth = 6; x.lineCap = 'round';
    x.beginPath(); x.moveTo(16, 24); x.lineTo(11, 32 + armSwing * 4); x.stroke();
    x.beginPath(); x.moveTo(32, 24); x.lineTo(38, 32 - armSwing * 4); x.stroke();
    // axe in right hand
    x.strokeStyle = '#6b4a2c'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(38, 26); x.lineTo(42, 14); x.stroke();
    x.fillStyle = '#c8ccd2'; x.beginPath(); x.moveTo(42, 12); x.quadraticCurveTo(50, 14, 48, 22); x.quadraticCurveTo(44, 20, 42, 18); x.closePath(); x.fill();
    x.strokeStyle = '#7d838c'; x.lineWidth = 1; x.stroke();
    // head + face
    blob(x, 24, 12, 10, [[0, '#ffd9b3'], [1, '#e8b48c']]);
    x.fillStyle = '#2e2118';
    x.beginPath(); x.arc(24, 12, 2, 0, Math.PI * 2); x.fill(); // eye
    x.beginPath(); x.arc(29, 12, 2, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#b87a52'; x.lineWidth = 1.2; x.beginPath(); x.arc(26.5, 16.5, 2.5, 0.2, Math.PI - 0.2); x.stroke();
    // hair cap + fringe
    x.fillStyle = '#5a3a1e';
    x.beginPath(); x.arc(24, 10, 10, Math.PI, 0); x.fill();
    x.beginPath(); x.ellipse(15, 12, 3, 6, 0.3, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(33, 12, 3, 6, -0.3, 0, Math.PI * 2); x.fill();
    return c;
  }
  T.player = [makePlayer(0, 0), makePlayer(1, 0.7), makePlayer(-1, -0.7)];

  // ---- Wolf (72x48): fur shading, glowing eyes, 2 frames ----
  function makeWolf(legSwing) {
    const c = cv(76, 52); const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 76, 0);
    g.addColorStop(0, '#5d5a66'); g.addColorStop(0.5, '#7d7a88'); g.addColorStop(1, '#4a4753');
    // tail
    x.strokeStyle = '#4a4753'; x.lineWidth = 7; x.lineCap = 'round';
    x.beginPath(); x.moveTo(10, 26); x.quadraticCurveTo(2, 20, 4, 12); x.stroke();
    // legs
    x.strokeStyle = '#4a4753'; x.lineWidth = 5;
    const lp = legSwing * 4;
    for (const [lx, off] of [[24, lp], [34, -lp], [48, -lp], [58, lp]]) {
      x.beginPath(); x.moveTo(lx, 32); x.lineTo(lx + off, 46); x.stroke();
    }
    // body
    x.fillStyle = g; x.beginPath(); x.ellipse(38, 26, 26, 13, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#33303c'; x.lineWidth = 1.5; x.stroke();
    // back fur tufts
    x.fillStyle = '#6d6a78';
    for (const fx of [22, 32, 42, 52]) { x.beginPath(); x.moveTo(fx, 16); x.lineTo(fx + 3, 10); x.lineTo(fx + 6, 16); x.closePath(); x.fill(); }
    // head + snout
    blob(x, 62, 22, 11, [[0, '#8a8794'], [1, '#55525e']]);
    x.fillStyle = '#4a4753';
    x.beginPath(); x.moveTo(58, 12); x.lineTo(60, 4); x.lineTo(64, 12); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(66, 12); x.lineTo(69, 4); x.lineTo(71, 13); x.closePath(); x.fill();
    x.fillStyle = '#7d7a88'; x.beginPath(); x.ellipse(71, 26, 7, 4.5, 0.2, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1a1820'; x.beginPath(); x.arc(74, 25, 2.4, 0, Math.PI * 2); x.fill();
    // glowing eyes
    x.fillStyle = '#ffd23c'; x.beginPath(); x.arc(62, 19, 2.4, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ff5a3c'; x.beginPath(); x.arc(62, 19, 1.1, 0, Math.PI * 2); x.fill();
    return c;
  }
  T.wolf = [makeWolf(0), makeWolf(1)];

  // ---- Campfire frames (72x72): stone ring, logs, layered flames ----
  T.fire = [];
  for (let f = 0; f < 3; f += 1) {
    const c = cv(72, 72); const x = c.getContext('2d');
    // stone ring
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      blob(x, 36 + Math.cos(a) * 24, 52 + Math.sin(a) * 7, 6, [[0, '#b9bcc2'], [1, '#6d727b']]);
    }
    // logs
    x.strokeStyle = '#5d4126'; x.lineWidth = 6; x.lineCap = 'round';
    x.beginPath(); x.moveTo(20, 52); x.lineTo(52, 44); x.stroke();
    x.beginPath(); x.moveTo(52, 52); x.lineTo(20, 44); x.stroke();
    x.strokeStyle = '#8a6a42'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(22, 51); x.lineTo(50, 44); x.stroke();
    // flames: outer, mid, core with flicker
    const fl = [1, 0.85, 1.1][f];
    function flame(w, h, col1, col2) {
      const g = x.createLinearGradient(36, 48, 36, 48 - h);
      g.addColorStop(0, col1); g.addColorStop(1, col2);
      x.fillStyle = g;
      x.beginPath(); x.moveTo(36 - w / 2, 50);
      x.quadraticCurveTo(36 - w * 0.7, 50 - h * 0.55, 36 + (f - 1) * 3, 50 - h);
      x.quadraticCurveTo(36 + w * 0.7, 50 - h * 0.55, 36 + w / 2, 50);
      x.closePath(); x.fill();
    }
    flame(30 * fl, 34 * fl, '#ff7a1a', '#ffb13c');
    flame(20 * fl, 26 * fl, '#ffb13c', '#ffe066');
    flame(11 * fl, 17 * fl, '#fff3b0', '#ffffff');
    // embers
    for (let i = 0; i < 5; i += 1) { x.fillStyle = 'rgba(255,180,60,0.8)'; x.beginPath(); x.arc(26 + R() * 20, 20 + R() * 14 - f * 2, 1.4, 0, Math.PI * 2); x.fill(); }
    T.fire.push(c);
  }

  // ---- Wooden wall (64x64): planks, nails, shading ----
  T.wall = (() => {
    const c = cv(64, 64); const x = c.getContext('2d');
    for (let i = 0; i < 4; i += 1) {
      const g = x.createLinearGradient(0, i * 16, 0, i * 16 + 16);
      g.addColorStop(0, '#a8763e'); g.addColorStop(1, '#7a5230');
      x.fillStyle = g; x.fillRect(2, 2 + i * 15, 60, 14);
      x.strokeStyle = '#5d3d1e'; x.lineWidth = 1.5; x.strokeRect(2, 2 + i * 15, 60, 14);
      x.strokeStyle = 'rgba(90,58,30,0.5)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(4, 6 + i * 15); x.lineTo(60, 5 + i * 15); x.stroke();
    }
    x.fillStyle = '#4a3018';
    for (const [nx, ny] of [[8, 9], [56, 9], [8, 54], [56, 54]]) { x.beginPath(); x.arc(nx, ny, 2, 0, Math.PI * 2); x.fill(); }
    return c;
  })();

  // ---- Torch (24x48) ----
  T.torch = (() => {
    const c = cv(24, 48); const x = c.getContext('2d');
    x.strokeStyle = '#5d4126'; x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(12, 46); x.lineTo(12, 18); x.stroke();
    x.fillStyle = '#3a2a18'; x.beginPath(); x.arc(12, 16, 6, 0, Math.PI * 2); x.fill();
    const g = x.createLinearGradient(12, 16, 12, 0);
    g.addColorStop(0, '#ff7a1a'); g.addColorStop(1, '#ffe066');
    x.fillStyle = g;
    x.beginPath(); x.moveTo(6, 16); x.quadraticCurveTo(4, 6, 12, 1); x.quadraticCurveTo(20, 6, 18, 16); x.closePath(); x.fill();
    x.fillStyle = '#fff3b0'; x.beginPath(); x.ellipse(12, 11, 3, 5, 0, 0, Math.PI * 2); x.fill();
    return c;
  })();

  // ---- Item icons (32x32) ----
  function icon(draw) { const c = cv(32, 32); draw(c.getContext('2d')); return c; }
  T.iconWood = icon((x) => {
    x.save(); x.translate(16, 16); x.rotate(-0.6);
    const g = x.createLinearGradient(-10, 0, 10, 0); g.addColorStop(0, '#8a6a42'); g.addColorStop(1, '#6b4a2c');
    x.fillStyle = g; x.beginPath(); x.roundRect(-11, -5, 22, 10, 4); x.fill();
    x.strokeStyle = '#4a3018'; x.lineWidth = 1.5; x.stroke();
    x.fillStyle = '#d9b98a'; x.beginPath(); x.arc(11, 0, 4.5, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#a8763e'; x.beginPath(); x.arc(11, 0, 2.8, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.arc(11, 0, 1.2, 0, Math.PI * 2); x.stroke();
    x.restore();
  });
  T.iconStone = icon((x) => { x.drawImage(T.rock, 0, 2, 32, 25); });
  T.iconBerry = icon((x) => {
    for (const [bx, by] of [[12, 13], [20, 12], [16, 20]]) blob(x, bx, by, 6, [[0, '#ff7d8a'], [1, '#b81f38']]);
    x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.arc(10.5, 11, 1.4, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#2c5a20'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(16, 8); x.lineTo(18, 4); x.stroke();
  });
  T.iconStick = icon((x) => { x.drawImage(T.stick, 0, 8, 32, 13); });
  T.iconMeal = icon((x) => {
    x.fillStyle = '#e8e0d0'; x.beginPath(); x.ellipse(16, 19, 12, 7, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#9c8a6a'; x.lineWidth = 1.5; x.stroke();
    x.fillStyle = '#c96f3c'; x.beginPath(); x.ellipse(16, 17, 8, 4.5, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#7a4a22'; x.beginPath(); x.ellipse(13, 16, 2, 1.2, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(19, 17, 2, 1.2, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); x.moveTo(14, 10); x.quadraticCurveTo(15, 7, 14, 4); x.stroke();
    x.beginPath(); x.moveTo(18, 10); x.quadraticCurveTo(19, 7, 18, 4); x.stroke();
  });
  T.iconTorch = icon((x) => { x.drawImage(T.torch, 4, 0, 24, 48); });
  T.iconFire = icon((x) => { x.drawImage(T.fire[0], 0, 0, 32, 32); });
  T.iconWall = icon((x) => { x.drawImage(T.wall, 0, 0, 32, 32); });

  return T;
}
