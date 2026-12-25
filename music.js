// Original ambient score, synthesised live. Two pieces: a mellow one for sunset, a slowly opening one for sunrise.
const Music = (() => {
  const hz = m => 440 * 2 ** ((m - 69) / 12), pick = a => a[Math.random() * a.length | 0];
  const SETS = {
    sunset: { bpm: 66, scale: [67, 69, 72, 74, 76, 79, 81, 84], chords: [[41, 57, 60, 64, 67], [40, 55, 59, 62, 67], [38, 53, 57, 60, 64], [36, 55, 59, 62, 64], [41, 57, 60, 64, 69], [43, 55, 59, 62, 64], [45, 55, 60, 64, 71], [45, 57, 60, 64, 67]],
      phrases: [[[1, 4, 1], [2, 3, .5], [2.5, 2, 1.5], [5, 1, 1], [6, 2, 2]], [[.5, 5, .5], [1, 4, 1.5], [3, 3, 1], [4.5, 2, 2.5]], [[2, 2, 1], [3, 3, .5], [3.5, 4, 1.5], [6, 3, 2]], [[1, 6, 1], [2, 5, 1], [3, 4, 2], [6.5, 3, 1.5]]] },
    sunrise: { bpm: 58, scale: [69, 71, 74, 76, 78, 81, 83, 86], chords: [[38, 57, 62, 64, 66], [37, 57, 61, 64, 69], [35, 57, 62, 64, 66], [43, 59, 62, 66, 69], [40, 55, 59, 62, 66], [43, 59, 62, 66, 71], [42, 57, 62, 64, 69], [45, 57, 62, 64, 69]],
      phrases: [[[0, 2, 2], [2, 4, 1.5], [4, 5, 3]], [[1, 5, 1.5], [3, 4, 1], [4, 2, 3.5]], [[2, 6, 1.5], [4, 5, 1], [5, 4, 2.5]], [[0, 4, 1], [1, 3, 1], [2, 2, 4]]] }
  };
  function make(C, dest) {
    const G = v => { const g = C.createGain(); g.gain.value = v; return g; }, out = G(0), tone = C.createBiquadFilter(), comp = C.createDynamicsCompressor(); tone.type = 'lowpass'; tone.frequency.value = 6500; tone.Q.value = .2; comp.threshold.value = -20; comp.ratio.value = 2.5; comp.attack.value = .02; comp.release.value = .4; out.connect(tone).connect(comp).connect(dest);
    const len = C.sampleRate * 5 | 0, ir = C.createBuffer(2, len, C.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let p = 0; for (let i = 0; i < len; i++) { const t = i / len, k = .55 - .45 * t; p += k * ((Math.random() * 2 - 1) - p); d[i] = p * (1 - t) ** 2 * Math.exp(-3.6 * t) * Math.min(1, i / 900); } }
    const verb = C.createConvolver(); verb.buffer = ir; const wet = G(.62); verb.connect(wet).connect(out);
    const buses = {}; for (const k in SETS) { const b = G(0), dry = G(.8), send = G(.55), dl = C.createDelay(2), fb = G(.36), dg = G(.34), lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; dl.delayTime.value = 60 / SETS[k].bpm * .75; b.connect(dry).connect(out); b.connect(send).connect(verb); const echo = G(1); echo.connect(dl).connect(lp).connect(fb).connect(dl); lp.connect(dg).connect(b); buses[k] = { b, echo }; }
    const noise = C.createBuffer(1, C.sampleRate, C.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    let bright = .7;
    const osc = (type, f, t, e, to, det = 0) => { const o = C.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(e); return o; };
    const env = (t, a, v, end, to) => { const g = G(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, (end - a) / 4.5); g.connect(to); return g; };
    const pan = (p, to) => { const n = C.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
    function pad(B, m, t, d, v, p) { const f = C.createBiquadFilter(), g = G(0), e = t + d + 3; f.type = 'lowpass'; f.Q.value = .4; f.frequency.setValueAtTime(260 + 260 * bright, t); f.frequency.linearRampToValueAtTime(420 + 900 * bright, t + d * .6); f.frequency.linearRampToValueAtTime(280, e); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .45); g.gain.setValueAtTime(v, t + d * .8); g.gain.linearRampToValueAtTime(0, e); f.connect(g).connect(pan(p, B.b)); osc('sawtooth', hz(m), t, e, f, -6); osc('sawtooth', hz(m), t, e, f, 7); osc('triangle', hz(m), t, e, f); }
    function keys(B, m, t, d, v, p = 0) { const e = t + d + 1.6, g = env(t, .006, v, d + 1.2, pan(p, B.b)), f = hz(m), c = osc('sine', f, t, e, g), k = G(0); k.gain.setValueAtTime(f * (.9 + v * 5), t); k.gain.setTargetAtTime(f * .08, t, .28); k.connect(c.frequency); osc('sine', f, t, e, k); osc('sine', f * 4.002, t, t + .7, env(t, .003, v * .10, .35, g.context === C ? B.b : B.b)); }
    function pluck(B, m, t, v, p) { const n = pan(p, B.b); n.connect(B.echo); const f = hz(m); osc('sine', f, t, t + 2.2, env(t, .004, v, 1.5, n)); osc('sine', f * 3.01, t, t + .5, env(t, .002, v * .22, .22, n)); }
    function bass(B, m, t, d, v) { const g = env(t, .03, v, d, B.b); osc('sine', hz(m), t, t + d + .5, g); osc('triangle', hz(m), t, t + d + .5, (() => { const k = G(.18); k.connect(g); return k; })()); }
    function kick(B, t, v) { const g = env(t, .004, v, .3, B.b), o = osc('sine', 92, t, t + .45, g); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(43, t + .12); }
    function brush(B, t, v, f, d) { const s = C.createBufferSource(), q = C.createBiquadFilter(); s.buffer = noise; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = .7; s.connect(q).connect(env(t, d * .25, v, d, pan(.25, B.b))); s.start(t, Math.random() * .4, d + .3); }
    const drift = () => (Math.random() - .5) * .022;
    function bar(k, n, t) { // one bar of four beats
      const S = SETS[k], B = buses[k], q = 60 / S.bpm, ch = S.chords[n % 8], up = ch.slice(1), sect = Math.floor(n / 8) % 4;
      up.forEach((m, i) => pad(B, m, t, q * 4, .021, [-.6, -.2, .25, .6][i])); if (k === 'sunrise') pad(B, ch[0] + 12, t, q * 4, .018, 0);
      if (k === 'sunset') {
        up.forEach((m, i) => keys(B, m, t + .02 + i * .028 + drift() * .3, q * 3, .058 - i * .004, -.25 + i * .15)); if (n % 2) up.slice(1).forEach((m, i) => keys(B, m, t + q * 2.5 + i * .02, q * 1.3, .032, .1 + i * .1));
        const r = ch[0] < 38 ? ch[0] + 12 : ch[0]; bass(B, r - 0, t, q * 2.1, .15); bass(B, r, t + q * 2.5, q * 1.2, .09);
        if (n >= 4 && sect !== 3) { kick(B, t, .15); kick(B, t + q * 2.5, .09); for (const b of [1, 3]) brush(B, t + q * b + .012, .030, 1900, .16); for (let i = 0; i < 8; i++) brush(B, t + q * (i / 2 + (i & 1 ? .07 : 0)), i & 1 ? .010 : .005, 7200, .05); }
      } else {
        if (n >= 2) { const a = [0, 2, 1, 3, 2, 3, 1, 2]; for (let i = 0; i < 8; i++) if (i % 2 === 0 || n >= 8 || Math.random() < .5) pluck(B, up[a[(i + n) % 8]] + 12, t + q * i / 2 + drift(), .030 + .012 * Math.random(), Math.sin(i * 1.3 + n) * .55); }
        bass(B, ch[0], t, q * 3.8, .12); if (sect > 0) for (const b of [1, 3]) brush(B, t + q * b, .006, 5200, .35);
      }
      if (n % 2 === 0 && n >= 4 && Math.random() < .8) { const L = pick(S.phrases); for (const [b, i, d] of L) { const m = S.scale[Math.min(7, Math.max(0, i + (sect === 2 ? 1 : 0)))]; if (k === 'sunset') { keys(B, m, t + q * b + drift(), q * d, .062, .15); const e = pan(-.2, B.echo); osc('sine', hz(m), t + q * b, t + q * b + .8, env(t + q * b, .01, .03, .6, e)); } else { pluck(B, m, t + q * b + drift(), .058, .1); keys(B, m - 12, t + q * b + .01, q * d, .022, -.15); } } }
      return q * 4;
    }
    let cur = null, n = 0, next = 0, timer = 0;
    const pump = () => { while (cur && next < C.currentTime + 2.6) { next = Math.max(next, C.currentTime + .08); next += bar(cur, n++, next); } };
    return { bar, buses, out,
      play(k) { if (k !== cur) { const t = C.currentTime; for (const j in buses) buses[j].b.gain.setTargetAtTime(j === k ? 1 : 0, t, j === k ? .8 : 1.1); cur = k; n = 0; next = t + (cur ? .35 : .1); } out.gain.setTargetAtTime(1, C.currentTime, 1.2); clearInterval(timer); timer = setInterval(pump, 220); pump(); },
      stop() { out.gain.setTargetAtTime(0, C.currentTime, .5); clearInterval(timer); setTimeout(() => { if (!this.on) cur = null; }, 2600); }, set bright(v) { bright = v; }, on: false };
  }
  return { make, SETS };
})();
