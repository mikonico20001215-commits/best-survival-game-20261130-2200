// WebAudio-synthesised sound effects only — no audio files, no network.
// Everything is oscillators / filtered noise, created lazily on first user gesture.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch { ctx = null; }
    return ctx;
  }
  function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol = 0.2, freq = 1200, delay = 0) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }
  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    chop() { noise(0.09, 0.5, 900); tone(140, 0.08, 'triangle', 0.25, 70); },
    mine() { tone(900, 0.06, 'square', 0.12, 500); noise(0.06, 0.35, 2400); },
    pickup() { tone(660, 0.07, 'sine', 0.2, 990); },
    craft() { tone(523, 0.1, 'triangle', 0.2); tone(659, 0.1, 'triangle', 0.2, null, 0.09); tone(784, 0.16, 'triangle', 0.22, null, 0.18); },
    hurt() { tone(220, 0.25, 'sawtooth', 0.25, 90); noise(0.15, 0.3, 400); },
    growl() { tone(85, 0.5, 'sawtooth', 0.22, 55); tone(60, 0.5, 'square', 0.1, 45, 0.05); },
    eat() { tone(300, 0.08, 'sine', 0.2, 500); tone(380, 0.08, 'sine', 0.18, 520, 0.1); },
    fire() { noise(0.4, 0.12, 500); tone(180, 0.3, 'sine', 0.06, 240); },
    chime(day) { tone(day ? 880 : 440, 0.4, 'sine', 0.15); tone(day ? 1174 : 554, 0.5, 'sine', 0.12, null, 0.15); },
    wolfDie() { tone(300, 0.4, 'sawtooth', 0.2, 60); },
    click() { tone(500, 0.05, 'square', 0.08); },
  };
}
