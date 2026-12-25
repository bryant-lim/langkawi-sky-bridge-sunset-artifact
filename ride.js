// The cable car ride: from the base station to the top of Gunung Mat Chinchang, seen and heard from inside a cabin.
const Ride = (env) => {
  const { World, st, eye, calm, life, $, say, audio, note, go, wrap, sky, fresh } = env, { clamp, ss, mix } = World, C = World.cable, L = C.L, rad = Math.PI / 180;
  const M1 = C.len[0], M2 = M1 + C.len[1], MID = M2 + C.len[2], [S0, S1, S2, S3, S4] = World.STOPS, END = 7;

  // ---- motion ----
  // up runs from END to L - END; down carries on along the other rope from L + END to 2L - END
  const r = { on: false, u: END, v: 0, down: false, real: false, glass: false, guide: true, paused: false, done: false, wait: 0, rate: .1, q: new THREE.Quaternion(), prev: new THREE.Matrix4(), cab: new THREE.Matrix4(), step: new THREE.Matrix4() };
  const along = u => u <= L ? u : 2 * L - u; // metres of rope from the base, whichever way you travel
  const limit = (u, real) => { // cabins come off the fast rope to creep through the stations
    const a = along(u), k = real ? 1 : 3, top = 3 * k, near = Math.min(a, L - a) - END + .4, m = Math.max(0, Math.abs(a - MID) - 15), t = Math.max(0, Math.min(Math.abs(a - M1), Math.abs(a - M2)) - 6); return clamp(Math.min(.25 + near * .17, .8 * Math.sqrt(k) + m * .16, 3.6 + t * .2), .25, top); };
  const left = [0, 0]; let table = [[], []];
  for (const j of [0, 1]) { const t = new Float32Array(Math.ceil(L / 4) + 2); for (let i = t.length - 2; i >= 0; i--) { const u = i * 4; t[i] = t[i + 1] + (u > END && u < L - END ? 4 / limit(u, j) : 0); } table[j] = t; }
  const remain = () => { const a = r.down ? r.u - L : r.u, i = clamp(a / 4, 0, table[0].length - 1.01), t = table[r.real ? 1 : 0]; return mix(t[i | 0], t[(i | 0) + 1], i % 1); };
  const P = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), tmp = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1); let yaw = 0, roll = 0, rollV = 0, tilt = 0, tiltV = 0, clock = 0, spin = 0, wasV = 0, bump = 0;
  // the rope bends round the wheels rather than at a point, so the path is averaged over a few metres
  const bends = [M1, M2, MID].flatMap(m => [m, 2 * L - m]);
  function pose(u) {
    const lo = r.down ? L + .01 : 0, hi = r.down ? 2 * L - .01 : L - .01; let x = 0, y = 0, z = 0; for (let i = -3; i <= 3; i++) { const { p } = C.at(clamp(u + i * 1.6, lo, hi)); x += p[0] / 7; y += p[1] / 7; z += p[2] / 7; } P.set(x, y, z);
    for (const m of bends) if (Math.abs(u - m) < 13) { const a = C.at(m - 14).yaw, d = C.at(m + 14).yaw - a; return a + Math.atan2(Math.sin(d), Math.cos(d)) * ss(-13, 13, u - m); } return C.at(clamp(u, lo, hi)).yaw;
  }
  const windAt = () => (.35 + .65 * ss(20, 700, P.y)) * (sky().wind || 3) / 3.2;
  function swing(dt) { // a cabin hangs like a 3.6 m pendulum, damped by its grip
    if (calm) { roll = tilt = bump = 0; return; }
    const w = windAt(), g = Math.sin(clock * .31 + 1) * .5 + Math.sin(clock * .83) * .3 + Math.sin(clock * 1.71 + 2) * .35, acc = (r.v - wasV) / Math.max(dt, .001) / 9.81; wasV = r.v; const a = along(r.u), onT = [M1, M2].some(m => Math.abs(a - m) < 4) ? 1 : 0, n = Math.max(1, Math.ceil(dt / .02)), h = dt / n;
    for (let i = 0; i < n; i++) { rollV += (-2.72 * (roll - .012 * g * w) - .42 * rollV) * h; roll += rollV * h; tiltV += (-2.72 * (tilt - clamp(acc, -.05, .05) * .6 - .006 * g) - .55 * tiltV) * h; tilt += tiltV * h; }
    if (onT) { tiltV += (Math.sin(spin * 5.07) * .5) * dt * Math.min(1, r.v / 3); bump = Math.sin(spin * 10.13) * .006 * Math.min(1, r.v / 3); } else bump *= Math.exp(-dt * 6);
  }

  // ---- what the guide points out: [from, to, where to look (null = ahead), words], in metres of rope from the base ----
  const TALK = [[0, 60, null, 'gBase'], [60, 175, [1130, 9, 1735], 'gVillage'], [175, M1 + 25, [S1[0], S1[1] - 2, S1[2]], 'gT1'], [M1 + 60, 640, [1182, 118, 520], 'gFalls'], [640, M2 + 20, [S2[0], S2[1] - 5, S2[2]], 'gT2'], [M2 + 70, 1230, [2060, 0, 2700], 'gHarbour'], [1230, 1420, [S3[0], S3[1], S3[2]], 'gSpan'], [1420, 1610, 'down', 'gForest'], [1610, MID + 12, [S3[0], S3[1], S3[2]], 'gMid'], [MID + 24, 2110, [6, 668, 0], 'gBridge'], [2110, 2180, [S4[0], S4[1] - 2, S4[2]], 'gTop'], [2180, L, [6, 668, 0], 'gTop']];
  let topic = null; function guide(dt) {
    const a = along(r.u), k = TALK.find(q => a >= q[0] && a < q[1]); if (!r.done && k && k[3] !== topic) { topic = k[3]; note(topic, 1e9); } if (!k && topic && !r.done) { topic = null; note(null); }
    if (!r.guide || calm) return; let ty = yaw / rad, tp = -5; const f = k && k[2];
    if (f === 'down') { ty = yaw / rad - 82; tp = r.glass ? -64 : -31; } else if (f) { const dx = f[0] - eye.x, dy = f[1] - eye.y, dz = f[2] - eye.z, h = Math.hypot(dx, dz); if (h > 22) { ty = Math.atan2(dx, -dz) / rad; tp = clamp(Math.atan2(dy, h) / rad, -30, 13); } }
    const dy = wrap(ty - st.yaw), dp = tp - st.pitch, m = 26 * dt, s = 1 - Math.exp(-dt * .8); st.yaw += clamp(dy * s, -m, m); st.pitch += clamp(dp * s, -m * .5, m * .5);
  }

  // ---- sound, all synthesised: rope, wheels, wind, motors, doors, forest ----
  let S = null; function sound() {
    if (S) return S; const A = audio(), G = v => { const g = A.createGain(); g.gain.value = v; return g; }, out = G(0), comp = A.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; out.connect(comp).connect(A.destination);
    const buf = A.createBuffer(2, A.sampleRate * 5, A.sampleRate); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let p = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; p = p * .97 + w * .03; d[i] = w * .35 + p * 2.6; } const n = 4000; for (let i = 0; i < n; i++) d[i] = mix(d[d.length - n + i], d[i], i / n); }
    const noise = (type, f, q, g) => { const s = A.createBufferSource(), b = A.createBiquadFilter(), k = G(g); s.buffer = buf; s.loop = true; s.loopStart = 4000 / A.sampleRate; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(k).connect(out); s.start(0, Math.random() * 4); return { f: b.frequency, g: k.gain }; };
    const tone = (type, f, g, cut) => { const o = A.createOscillator(), k = G(g), b = A.createBiquadFilter(); o.type = type; o.frequency.value = f; b.type = 'lowpass'; b.frequency.value = cut; o.connect(b).connect(k).connect(out); o.start(); return { f: o.frequency, g: k.gain }; };
    S = { A, out, body: noise('lowpass', 180, .3, 0), rush: noise('bandpass', 620, .5, 0), whistle: noise('bandpass', 1150, 14, 0), roll: noise('bandpass', 105, 1.1, 0), hiss: noise('highpass', 3800, .3, 0), hum: tone('sawtooth', 48, 0, 190), hum2: tone('triangle', 97, 0, 400), motor: tone('sawtooth', 50, 0, 260), motor2: tone('sine', 298, 0, 900), noiseBuf: buf };
    // cicadas: two reedy tones, fluttering
    S.bugs = G(0); S.bugs.connect(out); for (const [f, h, p] of [[4350, 24, -.5], [5200, 33, .5]]) { const o = A.createOscillator(), g = G(0), l = A.createOscillator(), k = G(.5), n = A.createStereoPanner(); o.frequency.value = f; l.type = 'triangle'; l.frequency.value = h; n.pan.value = p; l.connect(k).connect(g.gain); o.connect(g).connect(n).connect(S.bugs); o.start(); l.start(); }
    return S;
  }
  const set = (p, v, t = .25) => p.setTargetAtTime(v, S.A.currentTime, t);
  function hit(f, v, d, hz, pan = 0) { // a knock: a short burst of noise over a falling low note
    const A = S.A, t = A.currentTime + .005, s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(), n = A.createStereoPanner(); n.pan.value = pan; s.buffer = S.noiseBuf; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(.0004, t + d); s.connect(b).connect(g).connect(n).connect(S.out); s.start(t, Math.random() * 4, d + .02);
    if (hz) { const o = A.createOscillator(), k = A.createGain(); o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * .6, t + d); k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(v * .9, t + .006); k.gain.exponentialRampToValueAtTime(.0004, t + d * 1.3); o.connect(k).connect(n); o.start(t); o.stop(t + d * 1.4); }
  }
  function doors(open) { if (!S || !r.sound) return; const A = S.A, t = A.currentTime; S.hiss.g.cancelScheduledValues(t); S.hiss.g.setValueAtTime(0, t); S.hiss.g.linearRampToValueAtTime(.05, t + .08); S.hiss.g.linearRampToValueAtTime(.022, t + .8); S.hiss.g.linearRampToValueAtTime(0, t + 1.3); setTimeout(() => { hit(420, .16, .16, 95, .4); if (!open) setTimeout(() => hit(900, .08, .08, 0, .4), 130); }, open ? 1050 : 1250); }
  function kite() { const A = S.A, t = A.currentTime, o = A.createOscillator(), g = A.createGain(), v = A.createOscillator(), k = A.createGain(), n = A.createStereoPanner(); n.pan.value = Math.random() * 1.4 - .7; o.type = 'triangle'; o.frequency.setValueAtTime(2500, t); o.frequency.linearRampToValueAtTime(2850, t + .12); o.frequency.exponentialRampToValueAtTime(1750, t + 1.15); v.frequency.value = 23; k.gain.value = 70; v.connect(k).connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.011, t + .07); g.gain.linearRampToValueAtTime(.006, t + .7); g.gain.linearRampToValueAtTime(0, t + 1.2); o.connect(g).connect(n).connect(S.out); o.start(t); v.start(t); o.stop(t + 1.3); v.stop(t + 1.3); }
  let nextCall = 12, creakAt = 5, passed = 0;
  function hear(dt, u0) {
    if (!S) return; const a = along(r.u), v = r.v / (r.real ? 3 : 9), w = windAt(), gust = .7 + .3 * Math.sin(clock * .37) + .22 * Math.sin(clock * .91 + 1), station = Math.max(ss(42, 6, a), ss(42, 6, L - a), ss(40, 8, Math.abs(a - MID))), ground = P.y - World.height(P.x, P.z), leaf = ss(150, 12, ground) * (1 - station * .5), move = r.paused || r.wait > 0 ? 0 : clamp(v * 1.4, 0, 1);
    set(S.body.g, (.05 + .16 * w * gust) * (.6 + .4 * move)); set(S.body.f, 130 + 150 * w * gust); set(S.rush.g, .02 + .17 * w * gust * (.35 + .65 * move) * (1 - station * .6)); set(S.rush.f, 420 + 380 * w * gust); set(S.whistle.g, .16 * ss(.75, 1.35, w * gust) * (1 - station)); set(S.whistle.f, 900 + 500 * gust);
    set(S.hum.g, .020 * move); set(S.hum.f, 38 + 13 * move); set(S.hum2.g, .012 * move); set(S.hum2.f, 78 + 24 * move); set(S.motor.g, .030 * station); set(S.motor2.g, .0035 * station); const over = [M1, M2].some(m => Math.abs(a - m) < 4.6) || Math.abs(a - MID) < 14 ? 1 : 0; set(S.roll.g, over * .34 * clamp(v * 1.6, .15, 1), .06); set(S.roll.f, 80 + 60 * v, .1); set(S.bugs.gain, .016 * leaf * (sky().rain > .3 ? .3 : 1), .8);
    // twelve rollers on every tower, one knock each
    for (const [m, n] of [[M1, 12], [M2, 12], [MID, 12]]) for (let k = 0; k < n; k++) { const q = m + (k - (n - 1) / 2) * .62; if ((along(u0) - q) * (a - q) < 0) hit(260 + 90 * (k % 3), .20 + .08 * (k % 2), .11, 72 + 5 * (k % 4), (k % 2 ? .25 : -.25)); }
    // a cabin coming the other way
    const gap = 2 * L / env.cabins, near = Math.floor((2 * r.u) / gap); if (near !== passed) { passed = near; if (move && station < .3) { const t = S.A.currentTime, g = S.A.createGain(), s = S.A.createBufferSource(), b = S.A.createBiquadFilter(), n = S.A.createStereoPanner(), T = r.real ? 1.1 : .5; s.buffer = S.noiseBuf; b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(620, t); b.frequency.linearRampToValueAtTime(340, t + T * 2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.085, t + T); g.gain.linearRampToValueAtTime(0, t + T * 2); n.pan.setValueAtTime(-.2, t); n.pan.linearRampToValueAtTime(-.9, t + T); s.connect(b).connect(g).connect(n).connect(S.out); s.start(t, Math.random() * 3, T * 2 + .1); } }
    if ((creakAt -= dt) < 0) { creakAt = 5 + Math.random() * 11; if (!calm && r.v > .5) { const A = S.A, t = A.currentTime, o = A.createOscillator(), b = A.createBiquadFilter(), g = A.createGain(), f = 190 + Math.random() * 150; o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.16, t + .22); o.frequency.linearRampToValueAtTime(f * .94, t + .5); b.type = 'bandpass'; b.frequency.value = 900; b.Q.value = 5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.010, t + .1); g.gain.linearRampToValueAtTime(0, t + .52); o.connect(b).connect(g).connect(S.out); o.start(t); o.stop(t + .55); } }
    if ((nextCall -= dt) < 0) { nextCall = 14 + Math.random() * 22; if (P.y > 280 && env.day() && sky().rain < .4) kite(); }
  }

  // ---- in, along and out ----
  const setSound = on => { r.sound = on; $('r-sound').setAttribute('aria-pressed', on); try { if (on) { sound(); S.A.resume(); } } catch (e) { $('r-sound').hidden = true; } if (S) set(S.out.gain, on && r.on ? 1.25 : 0, .5); env.duck(on && r.on); };
  function board(down) { r.down = down; r.u = down ? L + END : END; r.v = 0; r.done = false; r.paused = false; r.wait = 3.4; r.guide = true; topic = null; passed = Math.floor(2 * r.u / (2 * L / env.cabins)); roll = rollV = tilt = tiltV = 0; wasV = 0; yaw = pose(r.u); st.yaw = yaw / rad; st.pitch = -3; st.fov = innerWidth < innerHeight ? 74 : 62; place(0); r.prev.copy(r.cab); hud(true); }
  function start(down = false) {
    if (r.on || r.boarding) return; r.boarding = true; document.body.classList.add('riding'); $('ridebar').hidden = false; $('ridego').hidden = true; $('rideinfo').hidden = false; env.veil(() => { r.boarding = false; r.on = true; st.spot = 'ride'; st.perch = false; env.life.ride(true); board(down); setSound(r.sound !== false); pace(); fresh(); setTimeout(() => doors(false), 900); });
  }
  function stop() { if (!r.on) return; r.on = r.done = false; document.body.classList.remove('riding'); $('ridebar').hidden = true; $('ridego').hidden = false; $('rideinfo').hidden = true; note(null); env.life.ride(false); if (S) set(S.out.gain, 0, .3); env.duck(false); fresh(); }
  // in Sunset and Sunrise the light is timed so the best of it meets you at the top
  function pace() { if (st.live) return; const T = Math.max(20, remain()), to = st.rise ? 20 : 3; if (r.u <= END + 1 || r.u >= L && r.u <= L + END + 1) st.off = st.rise ? -14 : -27; r.rate = Math.max(.01, (to - st.off) / T); }
  // lean aside when a window post stands in the way of the view
  let aside = 0; function side(y) { const a = ((y / Math.PI * 2) % 1 + 1) % 1 - .5, want = Math.abs(a) < .3 ? .26 * (1 - ss(.16, .3, Math.abs(a))) * (a >= 0 ? 1 : -1) : 0; return aside += (want - aside) * .06; }
  function place(dt) {
    yaw = pose(r.u); E.set(tilt, -yaw, -roll); Q.setFromEuler(E); r.prev.copy(r.cab); r.cab.compose(P, Q, ONE); r.step.copy(r.cab).invert().premultiply(r.prev); env.inside(P, yaw, roll, tilt, r.glass);
    const y = st.yaw * rad - yaw, lean = .30, posts = side(y); tmp.set(Math.sin(y) * lean + Math.cos(y) * posts, -3.60 + bump, -Math.cos(y) * lean + Math.sin(y) * posts).applyMatrix4(r.cab); eye.copy(tmp); E.set(st.pitch * rad, -y, 0); r.q.setFromEuler(E).premultiply(Q);
  }
  function move(dt) {
    clock += dt; const u0 = r.u, y0 = yaw; if (r.wait > 0) r.wait -= dt; const go1 = !r.paused && !r.done && r.wait <= 0, want = go1 ? limit(r.u, r.real) : 0; r.v += clamp(want - r.v, -(r.paused ? 2.4 : 5) * dt, 1.5 * dt); if (r.done) r.v = 0; r.u += r.v * dt; spin += r.v * dt;
    const last = r.down ? 2 * L - END : L - END; if (!r.done && r.u >= last) { r.u = last; r.v = 0; r.done = true; note(r.down ? 'gHome' : 'gArrive', 1e9); doors(true); hud(true); }
    swing(dt); place(dt); st.yaw += wrap((yaw - y0) / rad); guide(dt); hear(dt, u0); hud();
  }
  let last = ''; function hud(force) {
    const a = along(r.u), s = Math.round(remain()), t = r.done ? say(r.down ? 'rBase' : 'rTop') : s >= 60 ? say('rMin', { n: Math.ceil(s / 60) }) : say('rSec', { n: Math.max(5, Math.ceil(s / 5) * 5) }), txt = say('rHeight', { h: Math.round(P.y - 5) }) + '|' + t; $('ridepos').style.left = clamp(a / L, 0, 1) * 100 + '%'; if (txt === last && !force) return; last = txt; $('rideh').textContent = txt.split('|')[0]; $('ridet').textContent = t;
    $('r-pause').textContent = say(r.done ? (r.down ? 'rUp' : 'rDown') : r.paused ? 'rGo' : 'rPause'); $('r-off').textContent = say(r.done && !r.down ? 'rBridge' : 'rOff'); for (const [i, k] of [['r-real', 'real'], ['r-glass', 'glass'], ['r-guide', 'guide']]) $(i).setAttribute('aria-pressed', !!r[k]); $('r-real').hidden = $('r-guide').hidden = r.done;
  }
  $('ridego').onclick = () => start(false);
  $('r-pause').onclick = () => { if (r.done) { const d = !r.down; r.done = false; env.veil(() => { board(d); pace(); fresh(); setTimeout(() => doors(false), 900); }); } else { r.paused = !r.paused; hud(true); } };
  $('r-real').onclick = () => { r.real = !r.real; pace(); hud(true); }; $('r-glass').onclick = () => { r.glass = !r.glass; hud(true); fresh(); }; $('r-guide').onclick = () => { r.guide = !r.guide; hud(true); }; $('r-sound').onclick = () => setSound(!r.sound);
  $('r-off').onclick = () => { const top = r.done && !r.down; env.veil(() => { stop(); env.leave(top); }); };
  for (const [i, m] of [[1, M1], [2, M2], [3, MID]]) $('rs' + i).style.left = m / L * 100 + '%';
  return Object.assign(r, { start, stop, move, hud, pace, board, place, along, limit, remain, audible: () => !!S && r.sound !== false, sound, hear, TALK, L, MID, free() { if (r.guide) { r.guide = false; hud(true); } } });
};
