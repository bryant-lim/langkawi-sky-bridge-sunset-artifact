{
  const say = Lang.t, $ = id => document.getElementById(id), { clamp, ss, mix, DECK, path } = World, rad = Math.PI / 180;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fail = m => { $('load').classList.add('bad'); $('loadt').textContent = say(m); };
  const tick = () => new Promise(r => setTimeout(r, 16));
  const step = async m => { $('loadt').textContent = say(m); await tick(); };
  const DIP = -.766; // the sea horizon sits this many degrees below level, seen from the deck

  // ---- state ----
  // the clock on the wall in Langkawi: Malaysia keeps UTC+8 all year. The view faces east until the sun crosses over, then west
  const local = () => { const n = new Date(Date.now() + 288e5), min = n.getUTCHours() * 60 + n.getUTCMinutes() + n.getUTCSeconds() / 60; return { y: n.getUTCFullYear(), m: n.getUTCMonth() + 1, d: n.getUTCDate(), min, rise: min < 800 }; };
  const now = local(), live = !/^#sun(rise|set)$/.test(location.hash), st = { y: now.y, m: now.m, d: now.d, live, off: calm ? -7 : -13, play: live || !calm, fog: .5, spot: 'north', yaw: 0, pitch: 0, fov: 52, s: 0, o: -.3, rise: live ? now.rise : location.hash === '#sunrise', ui: true, names: false, walk: 0 };
  // `sunset` is the moment the sun meets the skyline: setting in the evening, rising in the morning
  let sunset = 0, seaSet = 0, RANGE = [-75, 50], START = -13;
  // apparent height of the western horizon at a bearing: open sea, or an island standing in the way
  // Morning: hills beside the bridge, Gunung Raya and the mainland, seen from one point on the deck
  const EAST = { north: .72, south: .28, mid: .5 }, memo = new Map();
  function eastline(az, spot) { if (!World.HP.h) return DIP; const key = spot + Math.round(az * 5); if (memo.has(key)) return memo.get(key); const p = path.at(EAST[spot] * path.L); let h = DIP; for (let t = 25; t < 61000; t *= 1.012) { const x = p.x + Math.sin(az * rad) * t, z = p.z - Math.cos(az * rad) * t; let y = World.height(x, z); if (y < 2) continue; if (t < 6000) y += 5; h = Math.max(h, Math.atan((y - t * t / 1.478e7 - DECK - 1.9) / t) / rad); } memo.set(key, h); return h; }
  const bestEast = az => { const a = az > 90 ? 'north' : 'south', b = a === 'north' ? 'south' : 'north'; return eastline(az, b) < eastline(az, a) - .3 ? b : a; };
  const skyline = az => { if (st.rise) return eastline(az, bestEast(az)); const g = World.D.far; let h = DIP; if (g) for (let t = 9000; t < 60000; t += 180) { const x = Math.sin(az * rad) * t, z = -Math.cos(az * rad) * t, y = World.height(x, z); if (y > 3) h = Math.max(h, Math.atan((y - t * t / 1.478e7 - 661.6) / t) / rad); } return h; };
  let behind = false;
  function newDate() {
    if (st.rise) { sunset = Sun.rise(st.y, st.m, st.d, DIP); for (let i = 0; i < 4; i++) sunset = Sun.rise(st.y, st.m, st.d, skyline(Sun.at(st.y, st.m, st.d, sunset).az)); seaSet = Sun.rise(st.y, st.m, st.d, 0); behind = false; return; }
    sunset = Sun.set(st.y, st.m, st.d, DIP); const open = sunset; for (let i = 0; i < 3; i++) sunset = Sun.set(st.y, st.m, st.d, skyline(Sun.at(st.y, st.m, st.d, sunset).az)); behind = open - sunset > .4; seaSet = Sun.set(st.y, st.m, st.d, 0); }
  newDate();
  const fmt = m => { m = Math.round(m); const h = Math.floor(m / 60); return `${(h + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')}`; };
  const dirOf = (az, el) => new THREE.Vector3(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad));
  const sunNow = () => Sun.at(st.y, st.m, st.d, sunset + st.off);

  // after the last twilight the moon takes over as the light, from where it really is; with no moon up, a faint light from overhead
  const lightNow = () => { const s = sunNow(); if (s.geo > -14) return s; const m = Sun.moon(st.y, st.m, st.d, sunset + st.off), up = m.el > 12, k = ss(-14, -17, s.geo); return up ? { el: m.el, az: m.az, night: k * (.045 + .075 * m.lit), stars: 1 - .65 * m.lit, disc: 1 } : { el: 65, az: azSet() + 180, night: k * .045, stars: 1, disc: 0 }; };

  // ---- view points ----
  const cam = new THREE.PerspectiveCamera(52, 1, .18, 130000); cam.rotation.order = 'YXZ';
  const eye = new THREE.Vector3(); let fly = null;
  const azSet = () => Sun.at(st.y, st.m, st.d, sunset).az;
  const wide = () => innerWidth / innerHeight;
  function spotDef(k) {
    const az = azSet(), a = wide(), p = a < .8;
    if (st.rise && k !== 'air') { const d = k === 'north' ? 1 : k === 'south' ? -1 : 0; return { s: path.L * EAST[k], o: .42, yaw: az + d * (p ? 8 : 24), pitch: p ? 0 : d ? -.5 : 1, fov: p ? 68 : 56 }; }
    if (k === 'north') return { s: path.L * .86, o: -.42, yaw: p ? az - 9 : az - 17, pitch: p ? -3 : -2.5, fov: p ? 66 : 54 };
    if (k === 'south') return { s: path.L * .13, o: -.42, yaw: p ? az + 9 : az + 19, pitch: p ? -3 : -2.5, fov: p ? 66 : 54 };
    if (k === 'mid') return { s: path.L * .5, o: -.5, yaw: az, pitch: -5, fov: p ? 66 : 56 };
    const d = dirOf(az, 0), r = p ? 185 : 140; return { free: new THREE.Vector3(6 - d.x * r, 673, 2 - d.z * r), yaw: az, pitch: .6, fov: p ? 56 : 46 };
  }
  const firstSpot = () => st.rise ? bestEast(azSet()) : azSet() > 270 ? 'south' : 'north';
  const spotPos = q => { if (q.free) return q.free.clone(); const p = path.at(q.s); return new THREE.Vector3(p.x + p.nx * q.o, p.y + 1.64, p.z + p.nz * q.o); };
  const wrap = d => ((d + 540) % 360) - 180;
  let ride = null, track = null, only = null; // the bird being followed; the names a chosen sight shows
  function go(k, dur = 5, over) {
    if (ride?.on) ride.stop();
    const q = { ...spotDef(k), ...over }, to = spotPos(q); track = null; if (!over) only = null; for (const b of document.querySelectorAll('[data-sight]')) b.setAttribute('aria-pressed', !!over && b.dataset.sight === over.sight); st.spot = k; st.perch = false; if (q.s != null) { st.s = q.s; st.o = q.o; }
    for (const b of document.querySelectorAll('[data-spot]')) b.setAttribute('aria-pressed', b.dataset.spot === k);
    if (calm || !dur) { eye.copy(to); st.yaw = q.yaw; st.pitch = q.pitch; st.fov = q.fov; fly = null; return; }
    const c = eye.clone().add(to).multiplyScalar(.5); if (eye.distanceTo(to) > 8) c.y = Math.max(eye.y, to.y) + (q.free || eye.distanceTo(to) > 90 ? 9 : 3.2);
    fly = { a: eye.clone(), b: to, c, y0: st.yaw, dy: wrap(q.yaw - st.yaw), p0: st.pitch, p1: q.pitch, f0: st.fov, f1: q.fov, t: 0, dur };
  }

  // ---- time ribbon ----
  const RAMP = [[-14, '#070b18'], [-9, '#141c3d'], [-6, '#2f2f66'], [-4, '#6b3f72'], [-2.2, '#b34f56'], [-.8, '#e66a35'], [1.5, '#f59a3e'], [5, '#f2bd6d'], [10, '#cfd0b4'], [18, '#8fb9cf']];
  function ribbon() { const s = []; for (let i = 0; i <= 20; i++) { const e = Sun.at(st.y, st.m, st.d, sunset + mix(RANGE[0], RANGE[1], i / 20)).el; let k = 0; while (k < RAMP.length - 2 && e > RAMP[k + 1][0]) k++; const [a, A] = RAMP[k], [b, B] = RAMP[k + 1], t = clamp((e - a) / (b - a), 0, 1), h = (c, j) => parseInt(c.substr(j, 2), 16); s.push(`rgb(${[1, 3, 5].map(j => Math.round(mix(h(A, j), h(B, j), t)))}) ${i * 5}%`); } $('time').style.setProperty('--sky', `linear-gradient(90deg,${s})`); $('mark').style.left = `calc(12px + (100% - 24px)*${-RANGE[0] / (RANGE[1] - RANGE[0])})`; }

  // ---- what moves on its own: the cable car and the birds ----
  // Kites and sea eagles circle on rising air, the way they do here; each keeps clear of the ground, the bridge and the ropes.
  // [centre x, z, radius, height, metres a second, phase, turn]
  const KITES = [[-41, 4, 27, 664.5, 7.6, 0, 1], [-112, -34, 36, 676, 8.2, 2.1, -1], [-150, 22, 44, 650, 8.4, 4.4, 1], [112, 6, 34, 668, 8, 1.2, -1], [178, 60, 42, 700, 8.6, 3.5, 1]];
  const EAGLES = [[-205, -30, 62, 706, 11.4, .6, 1], [170, -75, 70, 726, 11.8, 3.9, -1], [250, 250, 90, 742, 12, 5.2, 1]];
  const SWIFTS = 26, CABINS = 36;
  function Life(flock) {
    const kites = flock(World.bird(World.KITE), KITES.length, World.KITE.h), eagles = flock(World.bird(World.EAGLE), EAGLES.length, World.EAGLE.h), horn = flock(World.bird(World.HORNBILL), 2, World.HORNBILL.h), swifts = flock(World.bird(World.SWIFT), SWIFTS, World.SWIFT.h), cabins = flock(World.cabin(), CABINS, 1), rubber = flock(World.cabinIn(false), 1, 1), clear = flock(World.cabinIn(true), 1, 1), C = World.cable, soar = []; rubber.m.visible = clear.m.visible = false;
    let t = 40, run = 0, own = false;
    // from the first light after dawn to just after sunset; fewer in heavy rain
    const awake = (el, i, wet) => ss(-4.5 + i * .35, -3.6 + i * .35, el) * (wet > .45 && i % 2 ? 0 : 1);
    function circle(set, list, S, el, wet, base) { list.forEach(([cx, cz, R, y, v, ph, turn], i) => { const w = v / R, a = ph + turn * w * t + .35 * Math.sin(t * .05 + ph), r = R * (1 + .12 * Math.sin(t * .11 + ph * 2)), k = awake(el, i, wet), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, Y = y + 5 * Math.sin(t * .07 + ph * 3) + 1.2 * Math.sin(t * .31 + ph), yaw = Math.atan2(-Math.sin(a) * turn, -Math.cos(a) * turn);
      // long glides, broken by a few slow beats
      const beat = ss(.82, .93, Math.sin(t * .23 + ph * 5) * .6 + Math.sin(t * .41 + ph * 2) * .5), hz = base ? 2.5 : 3.3, flap = (base ? .22 : .07) + .025 * Math.sin(t * 1.3 + ph) + beat * .42 * Math.sin(t * hz * 6.2832 + ph);
      set.set(i, x, Y, z, yaw, -turn * Math.atan(v * v / (9.81 * r)) * .8, flap, .04 + .03 * Math.sin(t * .31 + ph), k); soar[base + i] = { x, y: Y, z, on: k > .5, big: !!base }; }); }
    function step(dt, el, wet, running) {
      t += dt; if (own) run = ride.u; else if (running) run += dt * 3; // three metres a second, the line's usual pace
      circle(kites, KITES, World.KITE, el, wet, 0); circle(eagles, EAGLES, World.EAGLE, el, wet, KITES.length);
      for (let i = 0; i < 2; i++) { const T = 95, L = 640, q = ((t - i * 2.2) % T + T) % T, d = q * 12.5 - 80, on = d < L ? awake(el, 0, wet) : 0, x = -250 + d * .93, z = -150 + d * .34 + i * 7, bout = Math.sin(t * 1.15 + i) > -.25 ? 1 : 0; horn.set(i, x, World.height(x, z) + 26 + (690 - Math.min(690, World.height(x, z))) * .55 + 1.4 * Math.sin(t * 1.15 + i), z, Math.atan2(.93, -.34), 0, .05 + bout * .5 * Math.sin(t * 27 + i), .03, on * ss(0, 40, d) * ss(L, L - 60, d)); }
      for (let i = 0; i < SWIFTS; i++) { const p = i * 2.399, s = .52 + (i % 5) * .05, X = u => 38 + 46 * Math.sin(u * s + p) + 19 * Math.sin(u * s * 2.3 + p * 1.7), Y = u => 640 + 13 * Math.sin(u * s * .8 + p * 1.3) + 5 * Math.sin(u * 1.9 + p), Z = u => 38 * Math.cos(u * s * .9 + p * 1.1) + 12 * Math.sin(u * s * 2.7 + p), dx = X(t + .05) - X(t - .05), dy = Y(t + .05) - Y(t - .05), dz = Z(t + .05) - Z(t - .05), h = Math.hypot(dx, dz) || 1, tw = Math.sin(t * 1.1 + p * 3); const sx = X(t), sz = Z(t); swifts.set(i, sx, Math.max(Y(t), World.height(sx, sz) + 15 + (i % 7)), sz, Math.atan2(dx, -dz), .7 * Math.sin(t * s * 2.3 + p), tw > -.2 ? .12 + .62 * Math.sin(t * 47 + p) : .08, Math.atan2(dy, h), awake(el - 1, 0, wet)); }
      for (let i = 0; i < CABINS; i++) { const { p, yaw } = C.at(run + i * 2 * C.L / CABINS), sw = .018 * Math.sin(t * .9 + i * 2.1); cabins.set(i, p[0], p[1], p[2], yaw, sw, 0, .4 * sw, own && !i ? 0 : 1); }
    }
    return { step, soar, ride(on) { own = on; for (const c of [rubber, clear]) c.m.visible = false; if (on) run = ride.u; }, inside(p, yaw, roll, tilt, glass) { rubber.m.visible = !glass; clear.m.visible = glass; (glass ? clear : rubber).set(0, p.x, p.y, p.z, yaw, roll, 0, tilt, 1); }, kites, eagles, horn, swifts, cabins };
  }

  // ---- sights: every one was checked by drawing the line of sight over the elevation map from where you are put ----
  // [name, where you stand, target x, y, z, field of view, clears low fog]
  const PERCH = { S: [29.4, 63.4], N: [29, -62.8] }; // at the railing of each end platform
  const SIGHTS = [['sCable', .12, 170, 668, 139, 40, 0], ['sEagle', 0, 0, 0, 0, 0, 0], ['sHarbour', 'S', 2080, 6, 2760, 13, 1], ['sAirport', 'S', 7380, 6, 6270, 12, 1], ['sRebak', 'S', 3900, 40, 9900, 12, 1], ['sIslands', 'S', 11200, 200, 20800, 16, 1], ['sRaya', 'N', 17350, 600, 1825, 14, 1], ['s701', 'N', 1041, 660, -1476, 26, 0], ['sAdang', .5, -39383, 300, -15683, 11, 0]];

  async function start() {
    if (!self.THREE) return fail('eLib');
    const cv = $('view'); let R; try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', alpha: false }); } catch (e) { return fail('eGL'); }
    if (!R.capabilities.isWebGL2 || !(R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float'))) return fail('eDev');
    R.autoClear = false; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.debug.checkShaderErrors = !!self.SKY_DEBUG;
    const small = Math.min(screen.width, screen.height) < 700 || /Mobi|Android/i.test(navigator.userAgent);
    const HF = THREE.HalfFloatType, RGBA = THREE.RGBAFormat;
    const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, format: RGBA, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });

    // full-screen passes
    const fsScene = new THREE.Scene(), fsCam = new THREE.Camera(), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const quad = new THREE.Mesh(tri); quad.frustumCulled = false; fsScene.add(quad);
    const U = { uSun: { value: new THREE.Vector3() }, uE: { value: 20 }, uT: { value: 0 }, uHaze: { value: 2.2 }, uFogAmt: { value: .6 }, uFogTop: { value: 560 }, uWind: { value: 3.2 }, uCover: { value: .5 }, uCam: { value: eye }, uInv: { value: new THREE.Matrix4() }, uSMat: { value: new THREE.Matrix4() }, uNear: { value: cam.near }, uFar: { value: cam.far }, uFrame: { value: 0 }, uNight: { value: 0 }, uNX: { value: 1 }, uDim: { value: 1 }, uDisc: { value: 1 }, uRain: { value: 0 }, uGl: { value: 1 }, uFov: { value: 1 }, uPix: { value: .001 }, uS: { value: new THREE.Vector3(26, 71, 170) }, uRes: { value: new THREE.Vector2(2, 2) },
      tTrans: { value: null }, tSky: { value: null }, tMulti: { value: null }, tN: { value: null }, tH: { value: null }, tHb: { value: null }, tShade: { value: null }, tSM: { value: null }, tCloud: { value: null }, tLeaf: { value: null }, tHf: { value: null }, uSeaN: { value: 18 }, tRefl: { value: null }, uScr: { value: new THREE.Vector2(1, 1) }, uClip: { value: -1e4 }, uWet: { value: .5 } };
    const mat = (fs, extra = {}, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GL.fsq, fragmentShader: fs, uniforms: { ...U, ...extra }, depthTest: false, depthWrite: false, ...o });
    const pass = (m, target) => { quad.material = m; R.setRenderTarget(target); R.render(fsScene, fsCam); };

    await step('s1');
    const rTrans = rt(256, 64), rMulti = rt(32, 32), rSky = rt(224, 192), mTrans = mat(GL.transmittance), mMulti = mat(GL.multi), mSky = mat(GL.skyview, { uSunEl: { value: 0 } });
    // what the sky is doing: a calm default, or the weather over the bridge right now
    const FAIR = { cover: .5, over: 0, rain: 0, haze: 1, wind: 3.2 }; let sky = FAIR;
    const air = () => { U.uHaze.value = (st.rise ? 1.6 : 2.2) * sky.haze; pass(mTrans, rTrans); pass(mMulti, rMulti); }; U.tTrans.value = rTrans.texture; U.tMulti.value = rMulti.texture; U.tSky.value = rSky.texture; air();
    const NN = 96, r3 = new THREE.WebGL3DRenderTarget(NN, NN, NN); Object.assign(r3.texture, { format: RGBA, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, generateMipmaps: false }); r3.depthBuffer = false;
    const mNoise = mat(GL.noise3d, { uZ: { value: 0 } }); quad.material = mNoise; for (let i = 0; i < NN; i++) { mNoise.uniforms.uZ.value = (i + .5) / NN; R.setRenderTarget(r3, i); R.render(fsScene, fsCam); } U.tN.value = r3.texture;

    await step('s2');
    const geo = await World.terrain(), nr = World.D.near; newDate();
    const hd = new Uint16Array(512 * 512); for (let i = 0; i < hd.length; i++) hd[i] = THREE.DataUtils.toHalfFloat(nr.h[i]);
    const tH = new THREE.DataTexture(hd, 512, 512, THREE.RedFormat, HF); tH.internalFormat = 'R16F'; tH.minFilter = THREE.LinearMipmapLinearFilter; tH.magFilter = THREE.LinearFilter; tH.generateMipmaps = true; tH.needsUpdate = true; U.tH.value = U.tHb.value = tH;
    const F0 = World.D.far, hf = new Uint16Array(F0.n * F0.n); for (let i = 0; i < hf.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(F0.h[i]); const tHf = new THREE.DataTexture(hf, F0.n, F0.n, THREE.RedFormat, HF); tHf.internalFormat = 'R16F'; tHf.minFilter = tHf.magFilter = THREE.LinearFilter; tHf.needsUpdate = true; U.tHf.value = tHf;
    const rShade = rt(256, 256), mShade = mat(GL.shade); U.tShade.value = rShade.texture;
    const scene = new THREE.Scene(); scene.matrixAutoUpdate = false;
    const tm = (kind, hole) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GL.terrainV, fragmentShader: GL.terrainF, uniforms: { ...U, uHole: { value: new THREE.Vector4(hole, 0, 0, 0) }, uKind: { value: kind } } });
    for (const [k, kind, hole] of [['hero', 0, 0], ['near', 1, 327], ['far', 2, 5095]]) { const m = new THREE.Mesh(geo[k], tm(kind, hole)); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); } // last, so ground hidden by trees costs nothing

    await step('s3');
    U.tLeaf.value = World.leafTex(); const T = World.trees(small ? .5 : 1);
    const groves = []; let seen = null;
    const inst = (g, list, cardsOn) => { if (!list.length) return { visible: true }; const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); const A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4); list.forEach((t, i) => { A.set(t.slice(0, 4), i * 4); B.set(t.slice(4), i * 4); }); q.setAttribute('aPos', new THREE.InstancedBufferAttribute(A, 4)); q.setAttribute('aVar', new THREE.InstancedBufferAttribute(B, 4)); q.instanceCount = list.length;
      const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GL.treeV, fragmentShader: GL.treeF, uniforms: { ...U, uCards: { value: cardsOn } }, side: cardsOn ? THREE.DoubleSide : THREE.FrontSide })); m.frustumCulled = false; scene.add(m); q.attributes.aPos.setUsage(THREE.DynamicDrawUsage); q.attributes.aVar.setUsage(THREE.DynamicDrawUsage); groves.push({ q, A: A.slice(), B: B.slice(), n: list.length }); return m; };
    const l0 = World.lump(small ? 0 : 1, .75), farSet = [], farCards = { set visible(v) { for (const m of farSet) m.visible = v; } }, dist = t => Math.hypot(t[0], t[2]), R1 = small ? 130 : 165;
    for (let k = 0; k < 4; k++) { const near = T.near.filter(t => t.kind === k), hero = T.hero.filter(t => t.kind === k), [massN, leafN] = World.crown(k, small ? 80 : 190, small ? 0 : 1, small ? 4 : 5), [massF, leafF] = World.crown(k, small ? 20 : 60, 0, 3);
      inst(massN, near, 0); inst(leafN, near, 1); inst(massF, hero, 0); inst(leafF, hero.filter(t => dist(t) < R1), 1); farSet.push(inst(leafF, hero.filter(t => dist(t) >= R1), 1)); }
    inst(l0, T.far, 0); // beside the rope, in three stretches: leafy crowns only where the cabin is, simple ones elsewhere
    const lines = [[1250, 1e4], [700, 1250], [-1e4, 700]].map(([a, b]) => { const all = T.line.filter(t => t[2] >= a && t[2] < b), near = []; for (let k = 0; k < 3; k++) { const own = all.filter(t => t.kind === k), [m, l] = World.crown(k, small ? 16 : 44, 0, 3); near.push(inst(m, own, 0), inst(l, own, 1)); } for (const m of near) m.visible = false; return { a, b, near, far: inst(l0, all, 0) }; });

    await step('s4');
    const bg = World.bridge(), bm = new THREE.Mesh(bg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GL.bridgeV, fragmentShader: GL.bridgeF, uniforms: U, side: THREE.DoubleSide })); bm.frustumCulled = false; const bScene = new THREE.Scene(); bScene.matrixAutoUpdate = false; bScene.add(bm);
    // Telaga Harbour and the runway sit out in the landscape; cabins and birds share the bridge's own layer
    const shore = new THREE.Mesh(World.shore(), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GL.shoreV, fragmentShader: GL.shoreF, uniforms: U, side: THREE.DoubleSide })); shore.frustumCulled = false; scene.add(shore);
    const flock = (geo, n, span) => { const P = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); P.setUsage(THREE.DynamicDrawUsage); A.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iPos', P); geo.setAttribute('iAct', A); geo.instanceCount = n; const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GL.moverV, fragmentShader: GL.moverF, uniforms: { ...U, uSpan: { value: span } }, side: THREE.DoubleSide })); m.frustumCulled = false; bScene.add(m); return { m, n, set(i, x, y, z, yaw, bank, flap, pitch, size) { P.setXYZW(i, x, y, z, yaw); A.setXYZW(i, bank, flap, pitch, size); P.needsUpdate = A.needsUpdate = true; } }; };
    const life = Life(flock);

    // the wet deck is a mirror: the bridge is drawn a second time from below the deck plane
    const mCam = new THREE.PerspectiveCamera(), flipY = new THREE.Matrix4(), dry = new THREE.DataTexture(new Uint8Array(4), 1, 1); dry.needsUpdate = true; mCam.matrixAutoUpdate = mCam.matrixWorldAutoUpdate = false; U.tRefl.value = dry; let rMir = null;
    function mirrorPass() { U.tRefl.value = dry; if (ride?.on) return; U.uWet.value = Math.max(clamp(.25 + st.fog * .75, 0, 1), Math.min(1, sky.rain * 4)); let D = 1e9, py = DECK; for (let s = 0; s <= path.L; s += 2) { const p = path.at(s), d = Math.hypot(p.x - eye.x, p.z - eye.z); if (d < D) { D = d; py = p.y; } }
      if (!Q.dt || D > 60 || eye.y < py + .3 || eye.y > py + 30) return; flipY.set(1, 0, 0, 0, 0, -1, 0, 2 * py, 0, 0, 1, 0, 0, 0, 0, 1); mCam.projectionMatrix.copy(cam.projectionMatrix); mCam.projectionMatrixInverse.copy(cam.projectionMatrixInverse); mCam.matrixWorld.multiplyMatrices(flipY, cam.matrixWorld); mCam.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, flipY);
      U.uClip.value = py + .03; R.setRenderTarget(rMir); R.setClearColor(0x000000, 0); R.clear(); R.render(bScene, mCam); U.uClip.value = -1e4; U.tRefl.value = rMir.texture; }
    const smN = small ? 1024 : 2048, rSM = rt(smN, smN, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.UnsignedByteType }); rSM.depthTexture = new THREE.DepthTexture(smN, smN, THREE.UnsignedIntType); U.tSM.value = rSM.depthTexture;
    const smScene = new THREE.Scene(), smCam = new THREE.OrthographicCamera(-72, 72, 42, -72, 1, 420), smMesh = new THREE.Mesh(bg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 aM; out vec3 vM; void main(){ vM=aM; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'in vec3 vM; out vec4 o; void main(){ if(vM.x>3.5&&vM.x<4.5&&fract(dot(floor(gl_FragCoord.xy),vec2(.5,.25)))>.3)discard; o=vec4(1.); }', side: THREE.DoubleSide })); smMesh.frustumCulled = false; smScene.add(smMesh);
    const rCloud = [0].map(() => rt(small ? 2048 : 4096, small ? 512 : 768, { wrapS: THREE.RepeatWrapping }))[0], mCloud = mat(GL.clouds, { uCN: { value: 84 } }, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor, blendAlpha: 1 }); U.tCloud.value = rCloud.texture;

    // frame targets
    let W = 0, H = 0, OW = 0, OH = 0, rScene, rBr, rTaa = [], rFog = [], rHist = [], rComp, bloom = [], rHz, made = '';
    // picture settings: rd is how many pixels are drawn per screen point, dt how rich the fog, clouds and leaves are
    const SP = Math.min(devicePixelRatio || 1, 3), PRE = { smooth: [.9, 0], balanced: [1.35, 1], sharp: [1.9, 2], max: [3, 2] }, LOW = small ? .8 : .6, frac = d => clamp(d / SP, .2, 1);
    const Q = { mode: 'auto', rd: Math.min(SP, small ? 1.25 : 1.3), dt: small ? 1 : 2, cap: 9, slow: false }; if (SP < 1.5) { PRE.smooth[0] = .65; PRE.balanced[0] = .85; }
    try { const s = JSON.parse(localStorage.getItem('skybridge-picture') || 'null'); if (s && (PRE[s.mode] || s.mode === 'custom') && s.rd > .1 && s.rd <= 3 && [0, 1, 2].includes(s.dt)) { Q.mode = s.mode; Q.rd = Math.min(SP, s.rd); Q.dt = s.dt; } } catch (e) { }
    const mrt = (w, h) => { const t = new THREE.WebGLMultipleRenderTargets(w, h, 4, { depthBuffer: false }); for (const x of t.texture) { x.type = HF; x.format = RGBA; x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; } return t; };
    const mFog = mat(GL.fog, { tDepth: { value: null }, uSteps: { value: 30 } });
    const mTA = mat(GL.fogTA, { c0: { value: null }, c1: { value: null }, c2: { value: null }, c3: { value: null }, h0: { value: null }, h1: { value: null }, h2: { value: null }, h3: { value: null }, uPrev: { value: new THREE.Matrix4() }, uBlend: { value: .1 } });
    // boats: bearing, km, phase, green squid lamps
    const boats = [[238, 14, 1, 0], [247, 22, .8, 1], [252, 9, .7, 0], [263, 27, 1, 1], [276, 17, .8, 0], [287, 24, 1, 1], [301, 12, .7, 0]].map(([b, k, a, g]) => new THREE.Vector4(Math.sin(b * rad) * k * 1000, -Math.cos(b * rad) * k * 1000, a, g));
    const mComp = mat(GL.comp, { tHz: { value: null }, tColor: { value: null }, tDepth: { value: null }, tBr: { value: null }, tBz: { value: null }, f0: { value: null }, f1: { value: null }, f2: { value: null }, f3: { value: null }, uPx: { value: new THREE.Vector2() }, uBoats: { value: boats } });
    const mHz = mat(GL.halfZ, { tDepth: { value: null } });
    const mDown = mat(GL.down, { tA: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }), mUp = mat(GL.up, { tA: { value: null }, tB: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: .5 } }), mFinal = mat(GL.final, { tA: { value: null }, tB: { value: null }, uExp: { value: 1 } });
    function size() {
      const D0 = devicePixelRatio || 1, cw = cv.clientWidth, ch = cv.clientHeight, od = Math.min(D0, Q.mode === 'auto' ? 2 : clamp(Q.rd * 1.5, 2, 3), Math.sqrt(4.2e6 / (cw * ch))), ow = Math.max(2, Math.round(cw * od)), oh = Math.max(2, Math.round(ch * od));
      if (ow !== OW || oh !== OH) { OW = ow; OH = oh; R.setSize(ow, oh, false); for (const t of [...rTaa, ...bloom]) t.dispose(); rTaa = [rt(ow, oh), rt(ow, oh)]; bloom = []; let a = ow, b = oh; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bloom.push(rt(a, b), rt(a, b)); } reset = 1; }
      const dpr = Math.min(Q.rd, od), v = clamp(Math.round(dpr / [.36, .48, .8][Q.dt]), 2, 4), w = Math.max(8, Math.round(cw * dpr / v) * v), h = Math.max(8, Math.round(ch * dpr / v) * v), key = [w, h, v, Q.dt] + ''; if (key === made) return; made = key; W = w; H = h;
      mFog.uniforms.uSteps.value = [22, 32, 46][Q.dt]; mCloud.uniforms.uCN.value = [44, 60, 84][Q.dt]; farCards.visible = Q.dt > 0; const sm = Q.dt ? 4 : 2;
      for (const t of [rScene, rBr, rMir, rComp, ...rFog, ...rHist, rHz]) t && t.dispose();
      rMir = rt(Math.ceil(w / (small ? 3 : 2)), Math.ceil(h / (small ? 3 : 2)), { depthBuffer: true, samples: 2 }); U.uScr.value.set(w, h); U.uSeaN.value = (small ? [0, 10, 18] : [0, 14, 24])[Q.dt]; rHz = rt(w / v, h / v, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      [rScene, rBr] = [small ? 2 : sm, 4].map(s => { const t = rt(w, h, { depthBuffer: true, samples: s }); t.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); return t; }); rComp = rt(w, h); rFog = [mrt(w / v, h / v)]; rHist = [mrt(w / v, h / v), mrt(w / v, h / v)];
      U.uRes.value.set(v, v); mComp.uniforms.uPx.value.set(1 / w, 1 / h); fresh = 1;
    }
    let fresh = 2, reset = 1, frame = 0, smKey = '', skyKey = '', strip = 0, pan = 0; const prev = new THREE.Matrix4(), vp = new THREE.Matrix4(), vpj = new THREE.Matrix4(), halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = i / b | 0; } return r; };
    const flip = [0], mTaa = mat(GL.taa, { tC: { value: null }, tBz: { value: null }, uX: { value: 1 }, tDepth: { value: null }, tH: { value: null }, uInvN: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uReset: { value: 1 }, uJ: { value: new THREE.Vector2() }, uCab: { value: new THREE.Matrix4() }, uIn: { value: 0 } }); mTA.uniforms.uInv = mTaa.uniforms.uInvN;
    const NS = small ? 128 : 96, clouds = n => { const w = rCloud.width, k = Math.ceil(w / NS); for (let i = 0; i < n; i++) { rCloud.scissorTest = true; rCloud.scissor.set(strip * k, 0, k, rCloud.height); pass(mCloud, rCloud); strip = (strip + 1) % NS; } };

    function light() {
      const s = lightNow(), d = dirOf(s.az, s.el); U.uSun.value.copy(d); const key = s.el.toFixed(3) + s.az.toFixed(2);
      if (key !== skyKey) { skyKey = key; mSky.uniforms.uSunEl.value = s.el * rad; pass(mSky, rSky); pass(mShade, rShade); }
      const k2 = Math.round(s.az * 2) + '|' + Math.round(s.el * 4); if (k2 !== smKey) { smKey = k2; const dd = dirOf(s.az, Math.max(s.el, -1)); smCam.position.set(8 + dd.x * 200, 650 + dd.y * 200, dd.z * 200); smCam.lookAt(8, 650, 0); smCam.updateMatrixWorld(); smCam.updateProjectionMatrix(); U.uSMat.value.multiplyMatrices(smCam.projectionMatrix, smCam.matrixWorldInverse); R.setRenderTarget(rSM); R.setClearColor(0xffffff, 1); R.clear(); R.render(smScene, smCam); }
      const e = s.el, stops = [[-14, 330], [-10, 190], [-7, 72], [-5, 20], [-3, 5.6], [-1.2, 1.5], [0, .76], [3, .40], [8, .27], [20, .20]]; let i = 0; while (i < stops.length - 2 && e > stops[i + 1][0]) i++; const [a, A] = stops[i], [b, B] = stops[i + 1]; mFinal.uniforms.uExp.value = Math.exp(mix(Math.log(A), Math.log(B), clamp((e - a) / (b - a), 0, 1))) * EXPO * (1 + .7 * sky.over) * (ride?.on ? mix(2, 1, ss(200, 660, eye.y)) * (1 + .8 * ss(-14, -50, st.pitch)) : 1); U.uNight.value = ss(-1.5, -10, e); U.uDisc.value = s.disc ?? 1; U.uNX.value = 1; U.uDim.value = 1 - .9 * sky.over;
      if (s.night != null) { const x = mFinal.uniforms.uExp.value *= s.night; U.uNight.value = 1; U.uNX.value = 260 / Math.max(x, .001) * s.stars * ss(0, .04, s.night); } const sk = skyline(s.az); U.uGl.value = ss(sk - .27, sk + .27, e); return s;
    }
    const newClouds = () => { const a = mCloud.blendAlpha; mCloud.blendAlpha = 1; clouds(NS); mCloud.blendAlpha = a; }; // redraw the whole cloud map at once
    let EXPO = 1.0;
    // only send trees the camera can see, with a margin so small movements need no new pass
    function cull() {
      const f = st.fov, asp = cam.aspect; if (seen && Math.abs(wrap(st.yaw - seen[0])) < 2 && Math.abs(st.pitch - seen[1]) < 2 && Math.abs(f - seen[2]) < 1 && Math.abs(asp - seen[3]) < .01 && eye.distanceToSquared(seen[4]) < 4) return; seen = [st.yaw, st.pitch, f, asp, eye.clone()];
      const e = cam.matrixWorld.elements, tv = Math.tan(Math.min(80, f / 2 + 3) * rad), th = Math.tan(Math.min(80, Math.atan(Math.tan(f / 2 * rad) * asp) / rad + 3) * rad), kv = Math.hypot(1, tv), kh = Math.hypot(1, th), { x, y, z } = eye;
      for (const { q, A, B, n } of groves) { const P = q.attributes.aPos, V = q.attributes.aVar, a = P.array, b = V.array; let k = 0; for (let i = 0; i < n * 4; i += 4) { const X = A[i] - x, Y = A[i + 1] - y, Z = A[i + 2] - z, r = A[i + 3] * 2.8 + 3, d = -(X * e[8] + Y * e[9] + Z * e[10]); if (d < -r) continue; if (Math.abs(X * e[0] + Y * e[1] + Z * e[2]) > d * th + r * kh || Math.abs(X * e[4] + Y * e[5] + Z * e[6]) > d * tv + r * kv) continue; for (let c = 0; c < 4; c++) { a[k + c] = A[i + c]; b[k + c] = B[i + c]; } k += 4; }
        q.instanceCount = k / 4; P.needsUpdate = V.needsUpdate = true; for (const t of [P, V]) { t.clearUpdateRanges(); t.addUpdateRange(0, Math.max(4, k)); } }
    }
    function draw() {
      size(); cam.position.copy(eye); cam.rotation.set(st.pitch * rad, -st.yaw * rad, 0); if (ride?.on) cam.quaternion.copy(ride.q); mTaa.uniforms.uIn.value = ride?.on ? 1 : 0; if (ride?.on) mTaa.uniforms.uCab.value.copy(ride.step); cam.fov = st.fov; cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cull();
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); mTaa.uniforms.uInvN.value.copy(vp).invert(); const J = mTaa.uniforms.uJ.value.set(halton(frame % 32 + 1, 2) - .5, halton(frame % 32 + 1, 3) - .5), pe = cam.projectionMatrix.elements; pe[8] -= 2 * J.x / W; pe[9] -= 2 * J.y / H; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); vpj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uInv.value.copy(vpj).invert(); U.uFov.value = st.fov * rad; U.uPix.value = 2 * Math.tan(st.fov * rad / 2) / H; U.uFrame.value = frame;
      U.uFogAmt.value = st.fog; U.uFogTop.value = mix(330, 640, Math.pow(st.fog, 1.1)); light();
      R.setRenderTarget(rScene); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, cam); mirrorPass(); R.setRenderTarget(rBr); R.setClearColor(0x000000, 0); R.clear(); R.render(bScene, cam); const far = Math.max(170, Math.hypot(eye.x - 8, eye.y - 660, eye.z) + 80); U.uS.value.set(far * .153, far * .418, far);
      mFog.uniforms.tDepth.value = rScene.depthTexture; pass(mFog, rFog[0]);
      const a = rHist[flip[0]], b = rHist[flip[0] ^= 1], u = mTA.uniforms; for (let i = 0; i < 4; i++) { u['c' + i].value = rFog[0].texture[i]; u['h' + i].value = a.texture[i]; } u.uPrev.value.copy(prev); u.uBlend.value = fresh > 0 ? 1 : .075; fresh--; pass(mTA, b);
      mHz.uniforms.tDepth.value = rScene.depthTexture; pass(mHz, rHz); const c = mComp.uniforms; c.tHz.value = rHz.texture; c.tColor.value = rScene.texture; c.tDepth.value = rScene.depthTexture; c.tBr.value = rBr.texture; c.tBz.value = rBr.depthTexture; for (let i = 0; i < 4; i++) c['f' + i].value = b.texture[i]; pass(mComp, rComp);
      const x = mTaa.uniforms, ta = rTaa[frame & 1], tb = rTaa[frame + 1 & 1]; x.tC.value = rComp.texture; x.tDepth.value = rScene.depthTexture; x.tBz.value = rBr.depthTexture; x.uX.value = mFinal.uniforms.uExp.value; x.tH.value = tb.texture; x.uPrev.value.copy(prev); x.uReset.value = reset; reset = 0; pass(mTaa, ta); prev.copy(vp);
      let src = ta; for (let i = 0; i < 6; i++) { const t = bloom[i * 2]; mDown.uniforms.tA.value = src.texture; mDown.uniforms.uPx.value.set(1 / src.width, 1 / src.height); mDown.uniforms.uFirst.value = i ? 0 : 1; pass(mDown, t); src = t; }
      for (let i = 4; i >= 0; i--) { const t = bloom[i * 2 + 1]; mUp.uniforms.tA.value = src.texture; mUp.uniforms.tB.value = bloom[i * 2].texture; mUp.uniforms.uPx.value.set(1 / src.width, 1 / src.height); mUp.uniforms.uK.value = .62; pass(mUp, t); src = t; }
      mFinal.uniforms.tA.value = ta.texture; mFinal.uniforms.tB.value = src.texture; pass(mFinal, null); frame++;
    }

    // ---- place names ----
    const ll = (lat, lon, y) => { const [x, z] = World.toXZ(lat, lon); return [x, y - (x * x + z * z) / (2 * 6371000 * 1.16), z]; };
    const names = [['pKuah', 6.326, 99.843, 10], ['pTarutao', 6.5748, 99.6669, 700], ['pAdang', 6.5279, 99.3062, 690], ['pRawi', 6.565, 99.2419, 490], ['pMat', 6.3853, 99.6610, 716], ['pTelaga', 6.3665, 99.6835, 8], ['pRaya', 6.370, 99.8186, 885], ['pRebak', 6.2937, 99.6901, 122], ['pCable', 6.3852, 99.6649, 668], ['pLight', 6.3638, 99.6833, 22], ['p701', 6.3999, 99.6714, 690], ['pKecil', 6.2938, 99.7096, 40], ['pTepor', 6.2665, 99.7175, 62], ['pSinga', 6.1943, 99.7329, 264], ['pDayang', 6.2025, 99.7965, 458], ['pAir', 6.3292, 99.7285, 12]].map(([t, la, lo, y]) => { const e = document.createElement('span'); e.dataset.t = t; e.textContent = say(t); $('names').append(e); return { e, t, p: ll(la, lo, y) }; });
    const v3 = new THREE.Vector3();
    function drawNames() { $('names').hidden = !st.names && !only; if (!st.names && !only) return; for (const n of names) { if (!st.names && !only.includes(n.t)) { n.e.hidden = true; continue; } v3.set(...n.p); const D = v3.distanceTo(eye); let ok = true; for (let i = 1; i < 70 && ok; i++) { const t = i * i / 5200, x = mix(eye.x, n.p[0], t), z = mix(eye.z, n.p[2], t), y = mix(eye.y, n.p[1], t); const g = World.height(x, z); if (D * t > 25 && g - (x * x + z * z) / 1.478e7 + (g > 3 && D * t > 200 && D * t < 12000 && t < .8 ? 5 : 0) > y + 4) ok = false; } v3.applyMatrix4(vp); ok = ok && v3.z < 1 && Math.abs(v3.x) < .92 && v3.y > -.62 && v3.y < .7; n.e.hidden = !ok; if (ok) n.e.style.transform = `translate(${((v3.x * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - v3.y * .5) * innerHeight).toFixed(1)}px)`; } }

    // ---- readout ----
    let last = ''; function read() {
      const s = sunNow(), o = st.off, m = sunset + o, key = fmt(m) + st.play; if (key !== last) { last = key; $('clock').textContent = fmt(m); $('time').setAttribute('aria-valuetext', Lang.time(m)); $('time').classList.toggle('away', o < RANGE[0] || o > RANGE[1]);
        const k = Math.round(Math.abs(o)), q = Math.abs(Math.round(m) - Math.round(seaSet)), t = say(q < 60 ? 'durM' : q % 60 ? 'dur' : 'durH', { h: q / 60 | 0, m: q % 60 }), far = st.rise ? (s.geo < -14 ? 'nightRise' : o > 75 ? 'dayRise' : '') : o < -75 ? 'daySet' : s.geo < -14 ? 'nightSet' : ''; $('phase').textContent = far ? say(far, { t }) : say(st.rise ? (k < 1 ? 'sunUp' : o > 0 ? 'pastRise' : s.geo < -6 ? 'blueRise' : 'firstLight') : o <= 0 ? (k < 1 ? 'sunLast' : 'toSet') : s.geo > -6 ? 'afterglow' : 'blueSet', { k }); }
      if (document.activeElement !== $('time') || st.play) $('time').value = o;
    }
    function modeText() {
      const r = st.rise; $('m-now').setAttribute('aria-pressed', st.live); $('m-set').setAttribute('aria-pressed', !r && !st.live); $('m-rise').setAttribute('aria-pressed', r && !st.live); $('markt').textContent = say(r ? 'sunrise' : 'sunset'); $('time').min = RANGE[0]; $('time').max = RANGE[1]; $('time').setAttribute('aria-label', say(r ? 'timeRise' : 'timeSet'));
      $('h-when').textContent = say(r ? 'morning' : 'evening'); $('t-set').textContent = say(r ? (firstSpot() === 'north' ? 'firstN' : 'firstS') : 'lastSun'); $('t-az').textContent = say(r ? 'azRise' : 'azSet'); cv.setAttribute('aria-label', say(r ? 'viewRise' : 'viewSet'));
    }
    function dateText() { modeText(); const dt = new Date(Date.UTC(st.y, st.m - 1, st.d)); $('date').value = `${st.y}-${String(st.m).padStart(2, '0')}-${String(st.d).padStart(2, '0')}`; const az = azSet(); $('dateline').textContent = dt.toLocaleDateString(Lang.tag, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); $('sunline').textContent = say('sunline', { a: Lang.time(Sun.rise(st.y, st.m, st.d, 0)), b: Lang.time(Sun.set(st.y, st.m, st.d, 0)) });
      $('f-set').textContent = Lang.time(sunset); $('f-sea').textContent = say('seaLevel', { t: Lang.time(seaSet) }); $('f-az').textContent = `${Math.round(az)}°`; $('f-where').textContent = say(st.rise ? (az < 86 ? 'riseN' : az < 104 ? 'riseE' : 'riseS') : behind ? 'setAdang' : az > 280 ? 'setN' : az > 260 ? 'setW' : 'setS'); ribbon(); last = ''; }

    // ---- live weather over the bridge, from Open-Meteo; without it the page keeps its own calm sky ----
    const WX = 'https://api.open-meteo.com/v1/forecast?latitude=6.3866&longitude=99.662&elevation=660&current=temperature_2m,relative_humidity_2m,rain,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_speed_10m&timezone=Asia%2FKuala_Lumpur';
    let wx = null, wxAt = 0, ownFog = false;
    const KIND = c => c >= 95 ? 'wThunder' : c >= 80 ? (c > 81 ? 'wHeavy' : 'wShowers') : c >= 61 ? (c === 65 || c === 67 ? 'wHeavy' : c === 61 || c === 66 ? 'wLight' : 'wRain') : c >= 51 ? 'wDrizzle' : c >= 45 ? 'wFog' : ['wClear', 'wMostly', 'wPartly', 'wOvercast'][clamp(c, 0, 3)], FALL = { wDrizzle: .25, wLight: .4, wShowers: .6, wRain: .7, wHeavy: 1, wThunder: 1 };
    function readWx(j) {
      const c = j?.current, n = k => { const v = c?.[k]; return typeof v === 'number' && isFinite(v) ? v : null; }, code = n('weather_code'), t = n('temperature_2m'), all = n('cloud_cover'); if (code == null || t == null || all == null) return null;
      const p = k => clamp((n(k) ?? all) / 100, 0, 1), low = p('cloud_cover_low'), mid = p('cloud_cover_mid'), high = p('cloud_cover_high'), kind = KIND(code), rain = FALL[kind] || 0, vis = (n('visibility') ?? 24000) / 1000, rh = n('relative_humidity_2m') ?? 85, kmh = n('wind_speed_10m') ?? 8;
      const c0 = Math.max(low, mid, high * .55), over = Math.max(ss(.6, 1, Math.max(low, mid * .9, high * .35)), rain ? .6 + .4 * rain : 0, kind === 'wFog' ? .7 : 0);
      return { kind, t, kmh, cover: c0 < .4 ? mix(-.7, .5, c0 / .4) : mix(.5, 1.9, (c0 - .4) / .6), over, rain, haze: clamp(24 / Math.max(vis, .5), .8, 4), wind: clamp(kmh / 3.6 * .8, 1, 9), fog: clamp(.2 + .34 * low + .22 * ss(82, 99, rh) + .5 * ss(10, 1.5, vis) + (kind === 'wFog' ? .3 : 0), .1, 1) };
    }
    function setSky(on) { const was = sky; st.wx = on && !!wx; sky = st.wx ? wx : FAIR; U.uCover.value = sky.cover; U.uRain.value = calm ? 0 : sky.rain; if (was.haze !== sky.haze) { air(); skyKey = ''; } if (!ownFog) { st.fog = st.wx ? wx.fog : .5; $('fog').value = st.fog; } wxText(); fresh = Math.max(fresh, 1); }
    const breeze = () => { U.uWind.value = sky.wind; }; // changing this moves the whole fog bank, so only while the view is hidden
    function wxText() { $('wx').hidden = !st.wx; if (st.wx) $('wx').textContent = say('wxLine', { t: Math.round(wx.t), k: say(wx.kind), w: Math.round(wx.kmh) }); }
    async function askWx() { wxAt = performance.now(); const stop = new AbortController(), id = setTimeout(() => stop.abort(), 6000); try { const r = await fetch(WX, { signal: stop.signal, referrerPolicy: 'no-referrer' }), w = r.ok && readWx(await r.json()); if (w) { wx = w; return true; } } catch (e) { } finally { clearTimeout(id); } return false; }
    const firstWx = st.live ? askWx() : null;

    // ---- sound: wind through the stays, insects in the canopy ----
    let ac = null; const audio = () => ac ||= new (self.AudioContext || self.webkitAudioContext)();
    let mus = null, musG = null; function music(on, keep = true) {
      const C = audio(); C.resume(); if (on && !mus) { const g = C.createGain(); g.gain.value = ride?.on ? .16 : .34; musG = g; g.connect(C.destination); mus = Music.make(C, g); } if (mus) { mus.on = on; on ? mus.play(st.rise ? 'sunrise' : 'sunset') : mus.stop(); }
      $('music').setAttribute('aria-pressed', on); if (keep) try { localStorage.setItem('skybridge-music', on ? 'on' : 'off'); } catch (e) { }
    }
    document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
    let snd = null; function sound(on) {
      if (on && !snd) { const C = audio(), out = C.createGain(); out.gain.value = 0; out.connect(C.destination); const len = C.sampleRate * 6, b = C.createBuffer(2, len, C.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let p = 0; for (let i = 0; i < len; i++) { p = .985 * p + .015 * (Math.random() * 2 - 1); d[i] = p * 6; } for (let i = 0; i < 4000; i++) d[len - 4000 + i] = mix(d[len - 4000 + i], d[i], i / 4000); }
        const w = C.createBufferSource(); w.buffer = b; w.loop = true; const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; const wg = C.createGain(); wg.gain.value = .5; w.connect(lp).connect(wg).connect(out); w.start(); const lf = (f, a, to) => { const o = C.createOscillator(), g = C.createGain(); o.frequency.value = f; g.gain.value = a; o.connect(g).connect(to); o.start(); }; lf(.07, .22, wg.gain); lf(.113, 180, lp.frequency);
        for (const [f, a] of [[196, .010], [294, .006], [441, .003]]) { const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 60; const g = C.createGain(); g.gain.value = a * 90; w.connect(bp).connect(g).connect(out); lf(.05 + f / 9000, a * 50, g.gain); }
        const bugs = C.createGain(); bugs.gain.value = .1; bugs.connect(out); for (const [f, r, p, a] of [[4300, 23, -.6, .05], [5150, 31, .5, .04], [3650, 11, .1, .03], [6100, 47, .8, .02]]) { const o = C.createOscillator(); o.frequency.value = f; const g = C.createGain(); g.gain.value = 0; const pn = C.createStereoPanner(); pn.pan.value = p; o.connect(g).connect(pn).connect(bugs); o.start(); const sq = C.createOscillator(); sq.type = 'triangle'; sq.frequency.value = r; const sg = C.createGain(); sg.gain.value = a; sq.connect(sg).connect(g.gain); sq.start(); lf(.09 + r / 400, a * .5, g.gain); } const rb = C.createBuffer(2, C.sampleRate * 4, C.sampleRate); for (let c = 0; c < 2; c++) { const d = rb.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * .5; } const rs = C.createBufferSource(), hp = C.createBiquadFilter(), rl = C.createBiquadFilter(), wet = C.createGain(); rs.buffer = rb; rs.loop = true; hp.type = 'highpass'; hp.frequency.value = 700; rl.type = 'lowpass'; rl.frequency.value = 5200; rl.Q.value = .2; wet.gain.value = 0; rs.connect(hp).connect(rl).connect(wet).connect(out); rs.start(); snd = { C, out, bugs, wg, wet }; }
      if (snd) { snd.C.resume(); snd.out.gain.setTargetAtTime(on ? .8 : 0, snd.C.currentTime, .6); } st.snd = on; $('sound').setAttribute('aria-pressed', on);
    }

    // dawn chorus: short whistled phrases scattered through the canopy
    function bird() { const C = snd.C, t0 = C.currentTime + .05, base = 1900 + Math.random() * 2400, n = 2 + (Math.random() * 5 | 0), up = Math.random() < .5 ? 1 : -1, gap = .09 + Math.random() * .16, pn = C.createStereoPanner(), g = C.createGain(), o = C.createOscillator(); pn.pan.value = Math.random() * 1.8 - .9; g.gain.value = 0; const vol = .012 + Math.random() * .035; o.connect(g).connect(pn).connect(snd.out);
      for (let i = 0; i < n; i++) { const t = t0 + i * gap, f = base * (1 + up * i * .05); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (1 + (Math.random() - .3) * .35), t + gap * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + gap * .2); g.gain.linearRampToValueAtTime(0, t + gap * .8); } o.start(t0); o.stop(t0 + n * gap + .1); }

    // ---- controls ----
    const replay = () => { if (st.live) { st.live = false; modeText(); } }, away = () => st.off < RANGE[0] || st.off >= RANGE[1] - .1;
    const playing = p => { st.play = p; $('play').setAttribute('aria-label', say(p ? 'pause' : 'play')); $('play').classList.toggle('on', p); last = ''; };
    $('play').onclick = () => { replay(); if (!st.play && away()) st.off = START; playing(!st.play); };
    $('time').oninput = e => { replay(); st.off = +e.target.value; playing(false); };
    $('fog').oninput = e => { ownFog = true; st.fog = +e.target.value; fresh = Math.max(fresh, 1); };
    for (const b of document.querySelectorAll('[data-spot]')) b.onclick = () => go(b.dataset.spot);
    $('date').onchange = e => { const [y, m, d] = e.target.value.split('-').map(Number); if (!y || y < 1950 || y > 2100) return; Object.assign(st, { y, m, d }); if (st.live) { st.live = false; st.off = START; playing(!calm); } setSky(false); newDate(); dateText(); if (ride?.on) { ride.pace(); return; } go(st.spot === 'air' || st.spot === 'mid' ? st.spot : firstSpot(), 3); };
    // evening <-> morning: fade, change the light, then glide in again from the air
    let turning = 0; function setMode(r, live = false) {
      if (r === st.rise && live === st.live) return; clearTimeout(turning); st.rise = r; st.live = live; if (live) { const { y, m, d } = local(); Object.assign(st, { y, m, d }); } try { history.replaceState(null, '', live ? '#now' : r ? '#sunrise' : '#sunset'); } catch (e) { } modeText(); cv.classList.add('turn'); if (mus?.on) mus.play(r ? 'sunrise' : 'sunset');
      turning = setTimeout(() => { const keep = st.spot === 'air'; range(); newDate(); const was = sky; setSky(live); breeze(); air(); skyKey = smKey = ''; reset = 1; if (was !== sky) newClouds(); st.off = live ? local().min - sunset : calm ? (r ? 4 : -7) : START; dateText(); fresh = 2; if (ride?.on) ride.pace(); else go('air', 0); if (!keep && !ride?.on) { if (calm) go(firstSpot(), 0); else { eye.y += 7; go(firstSpot(), 9); } } playing(live || !calm); requestAnimationFrame(() => cv.classList.remove('turn')); }, calm ? 0 : 480);
    }
    const range = () => { RANGE = st.rise ? [-50, 75] : [-75, 50]; START = st.rise ? -14 : -13; };
    // keep step with the clock in Langkawi, through midnight and across noon
    function follow() { const n = local(); if (n.rise !== st.rise) return void setMode(n.rise, true); if (n.d !== st.d || n.m !== st.m || n.y !== st.y) { Object.assign(st, { y: n.y, m: n.m, d: n.d }); newDate(); dateText(); } st.off = n.min - sunset; if (performance.now() - wxAt > 9e5 && !document.hidden) askWx().then(ok => { if (ok && st.live) setSky(true); }); }
    $('m-now').onclick = () => setMode(local().rise, true); $('m-set').onclick = () => setMode(false); $('m-rise').onclick = () => setMode(true); addEventListener('hashchange', () => { if (/^#sun(rise|set)$/.test(location.hash)) setMode(location.hash === '#sunrise'); else if (location.hash === '#now') setMode(local().rise, true); });
    $('sound').onclick = () => { try { sound(!st.snd); } catch (e) { $('sound').hidden = true; } };
    $('music').onclick = () => { try { if (mus?.on && ac.state !== 'running') ac.resume(); else music(!mus?.on); } catch (e) { $('music').hidden = true; } };
    // the score is on from the start; where the browser holds sound back, the first tap, click or key lets it through
    let quiet = false; try { quiet = localStorage.getItem('skybridge-music') === 'off'; } catch (e) { }
    function overture() {
      if (quiet) return; try { music(true, false); } catch (e) { return; }
      const on = ['pointerup', 'click', 'keydown'], open = e => { if (e.key === 'Escape' || e.key === 'Tab' || e.target.closest?.('#music')) return; ac.resume().then(done, () => { }); }, done = () => { if (ac.state === 'running') for (const n of on) removeEventListener(n, open, true); }; for (const n of on) addEventListener(n, open, true);
    }
    // ---- picture quality ----
    const keepQ = () => { try { localStorage.setItem('skybridge-picture', JSON.stringify({ mode: Q.mode, rd: Q.rd, dt: Q.dt })); } catch (e) { } };
    function showQ() { document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === Q.mode)); document.querySelectorAll('[data-d]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.d === Q.dt)); const f = Math.round(frac(Q.rd) * 100); if (document.activeElement !== $('res') || Q.mode === 'auto') $('res').value = f; $('resv').textContent = f + '%'; $('qnote').textContent = say(Q.mode === 'auto' ? 'qAuto' : 'qFixed'); }
    const restart = () => { win = []; skip = 10; last2 = null; };
    let win = [], skip = 60, last2 = null, calmT = 0, wait = 6e3;
    // ---- sights ----
    const NAMED = { sCable: ['pCable'], sHarbour: ['pLight', 'pTelaga'], sAirport: ['pAir'], sRebak: ['pRebak', 'pKecil'], sIslands: ['pSinga', 'pDayang', 'pTepor'], sRaya: ['pRaya'], s701: ['p701'], sAdang: ['pAdang'] };
    const COMP = ['cN', 'cNE', 'cE', 'cSE', 'cS', 'cSW', 'cW', 'cNW'], sightBtns = SIGHTS.map(q => { const b = document.createElement('button'); b.dataset.sight = q[0]; b.append(document.createElement('span'), document.createElement('small')); $('sightlist').append(b); b.onclick = () => see(q); return [b, q]; });
    const stand = q => { const h = PERCH[q[1]]; if (h) return new THREE.Vector3(h[0], path.at(0).y + 1.64, h[1]); const p = path.at(q[1] * path.L), o = (q[2] - p.x) * p.nx + (q[4] - p.z) * p.nz > 0 ? .42 : -.42; return spotPos({ s: q[1] * path.L, o }); };
    const from = q => { const p = stand(q), dx = q[2] - p.x, dz = q[4] - p.z; return { p, d: Math.hypot(dx, dz), az: (Math.atan2(dx, -dz) / rad + 360) % 360 }; }, roosting = () => sunNow().el < -2.6;
    function showSights() { for (const [b, q] of sightBtns) { const e = q[0] === 'sEagle', { d, az } = from(q); b.firstChild.textContent = say(q[0]); b.disabled = e && roosting(); b.lastChild.textContent = e ? say(roosting() ? 'roost' : 'circling') : `${d < 950 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(d < 9950 ? 1 : 0) + ' km'} · ${say(COMP[Math.round(az / 45) % 8])}`; } }
    const sights = on => { $('sightp').hidden = !on; $('sights').setAttribute('aria-expanded', on); document.body.classList.toggle('sighting', on); if (on) { panel(false); if (!$('quality').hidden) pic(false); showSights(); $('sclose').focus({ preventScroll: true }); } }; $('sights').onclick = () => sights($('sightp').hidden); $('sclose').onclick = () => { sights(false); $('sights').focus({ preventScroll: true }); };
    let noteT = 0; let noted = null; const note = (k, ms = 6500) => { noted = k || null; $('note').textContent = k ? say(k) : ''; $('note').hidden = !k; clearTimeout(noteT); if (k && ms < 1e6) noteT = setTimeout(() => note(), ms); };
    function clearFog() { if (st.fog < .005) return false; ownFog = true; const a = st.fog, t1 = performance.now(), f = () => { const k = Math.min(1, (performance.now() - t1) / 2600); st.fog = a * (1 - k * k * (3 - 2 * k)); $('fog').value = st.fog; fresh = Math.max(fresh, 1); if (k < 1 && !calm) requestAnimationFrame(f); else { st.fog = 0; $('fog').value = 0; } }; f(); return true; }
    function see(q) {
      const tall = wide() < .8 ? 1.5 : 1; if (tight.matches) sights(false);
      if (q[0] === 'sEagle') {
        const at = .5, p = path.at(at * path.L); let b = -1, m = 1e9; life.soar.forEach((s, i) => { const d = Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z); if (s.on && d < m) { m = d; b = i; } }); if (b < 0) return;
        const s = life.soar[b], o = (s.x - p.x) * p.nx + (s.z - p.z) * p.nz > 0 ? .42 : -.42, e = spotPos({ s: at * path.L, o }); go('mid', 3, { sight: q[0], s: at * path.L, o, yaw: Math.atan2(s.x - e.x, -(s.z - e.z)) / rad, pitch: Math.atan2(s.y - e.y, Math.hypot(s.x - e.x, s.z - e.z)) / rad, fov: 24 * tall }); track = { i: b, k: tall }; note(s.big ? 'nEagle' : 'nKite'); return; }
      const e = stand(q), dx = q[2] - e.x, dz = q[4] - e.z, d = Math.hypot(dx, dz), v = PERCH[q[1]], w = v ? (q[1] === 'S' ? 0 : 1) : q[1]; go(w < .3 ? 'south' : w > .7 ? 'north' : 'mid', 5, { sight: q[0], ...(v ? { free: e } : {}), yaw: Math.atan2(dx, -dz) / rad, pitch: Math.atan((q[3] - d * d / 1.478e7 - e.y) / d) / rad, fov: q[5] * tall, s: clamp(w, .03, .97) * path.L, o: .42 }); st.perch = !!v; only = NAMED[q[0]]; note(q[6] && clearFog() ? 'nFog' : null);
    }
    // keep a circling bird in view until you take over
    function follower(dt) { if (!track || fly) return; const s = life.soar[track.i]; if (!s.on) { track = null; return; } const y = Math.atan2(s.x - eye.x, -(s.z - eye.z)) / rad, p = Math.atan2(s.y - eye.y, Math.hypot(s.x - eye.x, s.z - eye.z)) / rad, k = 1 - Math.exp(-dt * 3.2), far = eye.distanceTo(v3.set(s.x, s.y, s.z)); st.yaw += wrap(y - st.yaw) * k; st.pitch += (clamp(p, -60, 60) - st.pitch) * k; st.fov += (clamp((s.big ? 2 : 1.16) / far / rad * 5.5 * track.k, 3.5, 40) - st.fov) * k * .4; }
    const pic = on => { $('quality').hidden = !on; $('pic').setAttribute('aria-expanded', on); document.body.classList.toggle('tuning', on); if (on) { panel(false); sights(false); showQ(); $('qclose').focus({ preventScroll: true }); } else $('pic').focus({ preventScroll: true }); }; $('pic').onclick = () => pic($('quality').hidden); $('qclose').onclick = () => pic(false);
    document.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const m = b.dataset.q; Q.mode = m; if (PRE[m]) { Q.rd = Math.min(SP, PRE[m][0]); Q.dt = PRE[m][1]; } else { Q.cap = 9; Q.slow = false; wait = 6e3; } restart(); showQ(); keepQ(); });
    document.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { Q.mode = 'custom'; Q.dt = +b.dataset.d; restart(); showQ(); keepQ(); });
    let resT = 0; $('res').oninput = e => { Q.mode = 'custom'; const v = +e.target.value; $('resv').textContent = v + '%'; clearTimeout(resT); resT = setTimeout(() => { Q.rd = v / 100 * SP; restart(); showQ(); keepQ(); }, 120); };
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); try { localStorage.removeItem('skybridge-picture'); } catch (x) { } fail('eLost'); });
    // Auto: judge the typical frame, not the odd hitch, and climb back up whenever there is room
    function tune(raw, now) {
      if (raw > 400 || document.hidden) { win = []; skip = 10; return; } if (skip-- > 0) return; win.push(raw); if (win.length < 40) return;
      const med = [...win].sort((a, b) => a - b)[20], fps = 1000 / (win.reduce((a, b) => a + b) / win.length); win = []; if (!$('quality').hidden) { $('fps').textContent = say('fps', { n: Math.round(fps), w: W, h: H }); }
      if (Q.mode !== 'auto') return; const lim = Q.slow ? 38 : 24, max = Math.min(SP, 2), was = Q.rd, set = v => { Q.rd = clamp(v, LOW, max); };
      if (med > lim) {
        if (last2 && med > last2.med * .92) { // fewer pixels did not help: the display itself is capped (Low Power Mode) or the cost is elsewhere
          if (!Q.slow && med < 38) { Q.slow = true; set(last2.rd); } else if (Q.dt) { Q.dt--; set(last2.rd); } last2 = null;
        } else if (Q.rd > LOW) { last2 = { med, rd: Q.rd }; Q.cap = Q.rd * .96; set(Q.rd * clamp(Math.sqrt(17 / med), .7, .92)); calmT = now; } else if (Q.dt) { Q.dt--; last2 = null; }
        skip = 10; showQ(); if (Q.rd !== was) wait = Math.min(wait * 2, 3e5);
      } else { last2 = null; if (now - calmT > wait) { Q.cap *= 1.2; calmT = now; } const next = Math.min(Q.rd * 1.12, Q.cap, max); if (med < (Q.slow ? 36 : 19) && next > Q.rd * 1.03) { set(next); skip = 10; showQ(); } }
    }
    $('label').onclick = e => { st.names = !st.names; $('label').setAttribute('aria-pressed', st.names); };
    const panel = on => { if (on) sights(false); $('about').hidden = !on; $('info').setAttribute('aria-expanded', on); if (on) $('close').focus(); }; $('info').onclick = () => panel($('about').hidden); $('close').onclick = () => { panel(false); $('info').focus(); };
    const ui = on => { st.ui = on; document.body.classList.toggle('bare', !on); }; $('hide').onclick = () => ui(false);
    $('full').onclick = () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); p?.catch?.(() => { }); }; if (!document.documentElement.requestFullscreen) $('full').hidden = true;
    self.claude?.use?.('downloads').then(dl => { if (!dl) return; $('photo').hidden = false; $('photo').onclick = () => { draw(); cv.toBlob(async b => { try { await dl.save({ filename: `langkawi-sky-bridge-${$('date').value}-${fmt(sunset + st.off).replace(':', '')}${st.rise ? 'am' : 'pm'}.jpg`, data: b }); } catch (e) { } }, 'image/jpeg', .94); }; }).catch(() => { });
    // the controls step aside after a few quiet seconds
    let idleT = 0; const wake = (ms = 7000) => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (st.play && $('about').hidden && $('quality').hidden && $('sightp').hidden && !document.body.classList.contains('menu') && !document.querySelector('.ui :focus-visible')) { document.body.style.setProperty('--drop', document.querySelector('.row').offsetHeight + 4 + 'px'); document.body.classList.add('idle'); } else wake(); }, ms); };
    for (const n of ['pointermove', 'pointerdown', 'keydown', 'focusin', 'wheel']) addEventListener(n, () => wake(), { passive: true, capture: true }); wake(14000);
    const pts = new Map(); let pd = 0, moved = 0;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pd = 0; $('about').hidden || panel(false); });
    cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 1) { const k = st.fov / innerHeight; if (moved > 4) { fly = null; track = null; only = null; } st.yaw -= dx * k; st.pitch = clamp(st.pitch + dy * k, -80, 75); if (ride?.on && moved > 4) ride.free(); } else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) st.fov = clamp(st.fov * pd / d, 6, 78); pd = d; } });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (pts.delete(e.pointerId) && n === 'pointerup' && moved < 5 && !st.ui) ui(true); pd = 0; });
    cv.addEventListener('wheel', e => { e.preventDefault(); st.fov = clamp(st.fov * Math.exp(e.deltaY * .0012), 6, 78); }, { passive: false });
    const keys = {}; addEventListener('keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName) && e.key !== 'Escape') return; if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); keys[k] = 1; if (k === ' ' && e.target === document.body) { e.preventDefault(); $('play').click(); } if (k === 'h') ui(!st.ui); if (k === 'escape') { if (!st.ui) ui(true); else { panel(false); if (!$('quality').hidden) pic(false); if (!$('sightp').hidden) sights(false); } } if (k.startsWith('arrow')) e.preventDefault(); }); addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
    for (const [id, d] of [['wf', 1], ['wb', -1]]) { const b = $(id); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); st.walk = d; }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => st.walk = 0; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); st.walk = d; } }; b.onkeyup = b.onblur = () => st.walk = 0; }
    function move(dt) {
      if (ride?.on) { const t = ((keys.arrowright || 0) - (keys.arrowleft || 0)) * 40 * dt, p = ((keys.arrowup || 0) - (keys.arrowdown || 0)) * 25 * dt; if (t || p) { ride.free(); st.yaw += t; st.pitch = clamp(st.pitch + p, -80, 75); } fly = null; ride.move(dt); return; }
      if (fly) { fly.t += dt / fly.dur; const t = clamp(fly.t, 0, 1), e = t * t * t * (t * (t * 6 - 15) + 10), i = 1 - e; eye.set(0, 0, 0).addScaledVector(fly.a, i * i).addScaledVector(fly.c, 2 * i * e).addScaledVector(fly.b, e * e); st.yaw = fly.y0 + fly.dy * e; st.pitch = mix(fly.p0, fly.p1, e); st.fov = mix(fly.f0, fly.f1, e); if (t >= 1) fly = null; return; }
      const tr = ((keys.arrowright || 0) - (keys.arrowleft || 0)) * 40 * dt, f = (keys.w || keys.arrowup || 0) - (keys.s || keys.arrowdown || 0) + st.walk, sd = (keys.d || 0) - (keys.a || 0); st.yaw += tr; if (tr || f || sd) { track = null; only = null; }
      if ((f || sd) && st.perch) return go(st.spot, 1.4, { yaw: st.yaw, pitch: st.pitch, fov: st.fov, s: st.s, o: 0 });
      if ((f || sd) && st.spot === 'air') { const d = dirOf(st.yaw, 0); eye.addScaledVector(d, f * 14 * dt); eye.x += -d.z * sd * 14 * dt; eye.z += d.x * sd * 14 * dt; const r = Math.hypot(eye.x, eye.z); if (r > 260) { eye.x *= 260 / r; eye.z *= 260 / r; } eye.y = Math.max(673, World.height(eye.x, eye.z) + 12); }
      else if (f || sd) { const p = path.at(st.s), d = dirOf(st.yaw, 0), al = d.x * p.tx + d.z * p.tz, ac = d.x * p.nx + d.z * p.nz, v = 2.1 * dt; const g = Math.abs(al) > .25 ? Math.sign(al) : 1; st.s = clamp(st.s + (f * g + sd * (-d.z * p.tx + d.x * p.tz) * .6) * v, 1.5, path.L - 1.5); st.o = clamp(st.o + (f * ac * .5 + sd * (-d.z * p.nx + d.x * p.nz) * .6) * v, -.5, .5); eye.copy(spotPos(st)); }
    }

    Lang.on(() => { dateText(); wxText(); playing(st.play); showQ(); showSights(); if (ride?.on) { $('note').textContent = noted ? say(noted) : ''; ride.hud(true); } else note(); });
    // phones and short screens: extras fold into one menu, and the date moves in with them
    const tight = matchMedia('(max-width:760px),(max-height:520px)'), menu = on => { document.body.classList.toggle('menu', on); $('more').setAttribute('aria-expanded', on); }, fold = () => { menu(false); tight.matches ? $('menu').append($('datel')) : document.querySelector('.row').append($('datel')); };
    tight.addEventListener('change', fold); fold(); $('more').onclick = () => { const on = !document.body.classList.contains('menu'); if (on) panel(false); menu(on); }; for (const k of ['sights', 'pic', 'hide', 'info', 'full', 'photo']) $(k).addEventListener('click', () => menu(false));
    cv.addEventListener('pointerdown', () => menu(false)); addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu')) { menu(false); $('more').focus(); } });

    // ---- go ----
    // the line runs in the daytime; in Now the cabins stand still outside its usual hours
    const stir = dt => { const m = st.live ? local().min : 720; for (const g of lines) { const on = !!ride?.on && eye.z > g.a - 380 && eye.z < g.b + 380; if (g.far.visible === on) { g.far.visible = !on; for (const q of g.near) q.visible = on; seen = null; } } life.step(dt, sunNow().el, sky.rain, m >= 9 * 60 && m < 19 * 60); };
    if (st.rise) { range(); newDate(); st.off = calm ? 4 : START; } if (st.live) st.off = local().min - sunset; $('fog').value = st.fog; dateText(); playing(st.play); const first = firstSpot();
    await step('s5'); if (st.live && await firstWx) { setSky(true); breeze(); air(); } go('air', 0); stir(0); draw(); for (let i = 1; i <= (self.CLOUDN || 8); i++) { mCloud.blendAlpha = 1 / i; frame++; clouds(NS); await tick(); } mCloud.blendAlpha = small ? .14 : .1; draw(); $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 1600);
    if (calm) go(first, 0); else { eye.y += 7; go(first, 10); }
    if (!self.SKY_DEBUG) overture();
    ride = Ride({ World, st, eye, calm, life, $, say, audio, note, go, wrap, sky: () => sky, cabins: CABINS, day: () => !roosting(), fresh: () => { fresh = 2; reset = 1; seen = null; }, inside: life.inside, duck: on => musG?.gain.setTargetAtTime(on ? .16 : .34, ac.currentTime, .8),
      veil: f => { fly = null; track = only = null; sights(false); $('sights').blur(); cv.classList.add('turn'); setTimeout(() => { f(); requestAnimationFrame(() => cv.classList.remove('turn')); }, calm ? 0 : 480); }, leave: top => { if (!top) go('air', 0); go(top ? 'south' : firstSpot(), top ? 0 : 8); } });
    if (!self.SKY_DEBUG && location.hash === '#ride') ride.start();
    let t0 = performance.now(), sway = 0, sightT = 0;
    function loop(t) {
      requestAnimationFrame(loop); const raw = t - t0, dt = Math.min(raw, 100) / 1000; t0 = t; if (!raw) return;
      if (!calm) U.uT.value += dt * (st.play ? 1.6 : 1); if (st.live) follow(); else if (st.play) { st.off += dt * (ride?.on ? (ride.paused || ride.done ? 0 : ride.rate) : .42); if (st.off >= RANGE[1]) { st.off = RANGE[1]; playing(false); } } if (mus) mus.bright = ss(-10, 5, sunNow().el); if (snd) { snd.wet.gain.setTargetAtTime(sky.rain * .16, snd.C.currentTime, 1.5); const e = sunNow().el; snd.bugs.gain.value = ss(6, -5, e) * .8 + .12; if (st.snd && st.rise && Math.random() < dt * (.25 + 1.3 * ss(-7, -1, e))) bird(); }
      move(dt); if (!calm || ride?.on) stir(dt); follower(dt); if (!$('sightp').hidden && t - sightT > 2000) { sightT = t; showSights(); } const y = eye.y; if (!calm && !fly && st.spot !== 'air' && st.spot !== 'ride') { sway += dt; eye.y += Math.sin(sway * 1.05) * .012 + Math.sin(sway * 2.3) * .004; } clouds(1); draw(); eye.y = y; read(); drawNames();
      tune(raw, t);
    }
    if (!self.SKY_DEBUG) requestAnimationFrame(loop); else self.sky = { Q, tune, showQ, dims: () => [W, H, OW, OH], st, eye, U, draw, clouds, go, read, life, stir, get ride() { return ride; }, see: k => see(SIGHTS.find(q => q[0] === k)), follower, get track() { return track; }, dateText, newDate, firstSpot, mode(r) { st.rise = r; range(); newDate(); air(); skyKey = smKey = ''; dateText(); }, drawNames, names, sun: sunNow, R, fresh: () => { fresh = 2; reset = 1; }, weather: j => { wx = readWx(j); setSky(!!wx); breeze(); air(); skyKey = smKey = ''; light(); newClouds(); return wx; }, expo: v => EXPO = v, move, azSet };
    self.ready = true;
  }
  start().catch(e => { console.error(e); fail('eLoad'); });
}
