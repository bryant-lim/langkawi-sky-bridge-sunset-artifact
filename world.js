// Terrain, trees and bridge geometry. x east, y up, z south; metres from 6.38655 N, 99.66198 E.
const World = (() => {
  const LAT = 6.38655, LON = 99.66198, DECK = 660;
  const toXZ = (lat, lon) => [(lon - LON) * 110631, -(lat - LAT) * 110574];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const mix = (a, b, t) => a + (b - a) * t;
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // ---- elevation ----
  const D = {};
  async function unpack(k) {
    const g = DEM[k], bin = Uint8Array.from(atob(g.data), c => c.charCodeAt(0));
    const raw = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const n = g.n, h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) { let v = 0; for (let i = 0; i < n; i++) { const q = j * n + i; v = ((v + (raw[q] | raw[q + n * n] << 8)) << 16) >> 16; h[q] = v / g.q; } }
    D[k] = { n, half: g.half, step: 2 * g.half / (n - 1), h };
  }
  function bil(g, x, z) {
    const u = clamp((x + g.half) / g.step, 0, g.n - 1.001), v = clamp((z + g.half) / g.step, 0, g.n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, n = g.n, h = g.h;
    return (h[j * n + i] * (1 - a) + h[j * n + i + 1] * a) * (1 - b) + (h[j * n + n + i] * (1 - a) + h[j * n + n + i + 1] * a) * b;
  }
  const dem = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < D.near.half - 30 ? bil(D.near, x, z) : bil(D.far, x, z);
  // value noise for the rock
  const hs = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = ss(0, 1, x - i), b = ss(0, 1, z - j); return mix(mix(hs(i, j), hs(i + 1, j), a), mix(hs(i, j + 1), hs(i + 1, j + 1), a), b); };

  // ---- deck centre line (OpenStreetMap way 112477895), south to north ----
  const line = [[6.386069, 99.6622], [6.38613, 99.662162], [6.386242, 99.662076], [6.386341, 99.662026], [6.386437, 99.661993], [6.386527, 99.661978], [6.386595, 99.661971], [6.386687, 99.661973], [6.386768, 99.661998], [6.38693, 99.662099], [6.387046, 99.662189]].map(p => toXZ(...p));
  const path = (() => {
    // least-squares circle keeps the curve as clean as the steel
    let c = [60, 0], R = 60;
    for (let k = 0; k < 400; k++) { let gx = 0, gz = 0, r = 0; for (const p of line) r += Math.hypot(p[0] - c[0], p[1] - c[1]); R = r / line.length; for (const p of line) { const d = Math.hypot(p[0] - c[0], p[1] - c[1]), e = d - R; gx += e * (p[0] - c[0]) / d; gz += e * (p[1] - c[1]) / d; } c[0] += gx / line.length * 1.6; c[1] += gz / line.length * 1.6; }
    const ang = p => Math.atan2(p[1] - c[1], -(p[0] - c[0])), a0 = ang(line[0]), a1 = ang(line[line.length - 1]), L = Math.abs(a1 - a0) * R;
    return { c, R, L, at(s) { const a = a0 + (a1 - a0) * s / L, n = [Math.cos(a), -Math.sin(a)]; return { x: c[0] - R * Math.cos(a), z: c[1] + R * Math.sin(a), nx: n[0], nz: n[1], tx: -Math.sin(a) * 1, tz: -Math.cos(a), y: DECK + .35 * Math.sin(Math.PI * s / L) }; } };
  })(); // n points to the inner (east) side of the curve
  const S = path.at(0), N = path.at(path.L);
  const ptsS = [[36.3, 61.1], [23.3, 67.4]], ptsN = [[34.5, -59.9], [24.3, -67.1]];
  const deckDist = (x, z) => { let m = 1e9; for (let s = 0; s <= path.L; s += 4) { const p = path.at(s); m = Math.min(m, Math.hypot(p.x - x, p.z - z)); } for (const p of [...ptsS, ...ptsN, [29, 62], [28, -62]]) m = Math.min(m, Math.hypot(p[0] - x, p[1] - z) - 2); return m; };

  // Satellite elevation smooths the notch under the bridge away; this puts the gap and the two rock heads back.
  const HP = { half: 330, n: 265 }; HP.step = 2 * HP.half / (HP.n - 1);
  function sculpt(x, z) {
    let h = dem(x, z); const az = Math.abs(z), e = Math.max(Math.abs(x), az), edge = ss(HP.half, HP.half - 90, e);
    const q1 = ((x - 2) / 34) ** 2 + ((z + 106) / 32) ** 2, q2 = ((x + 38) / 33) ** 2 + ((z - 78) / 27) ** 2; h += 40 * Math.exp(-(q1 ** 1.6)) + 17 * Math.exp(-(q2 ** 1.7));
    const v = 603 + 55 * Math.pow(Math.min(az / 58, 1.5), 2.3) - Math.max(0, 6 - x) * .75 - Math.max(0, x - 34) * .22;
    const w = ss(66, 48, az) * ss(-170, -70, x) * ss(150, 60, x); h = mix(h, Math.min(h, v), w);
    const sl = ss(0, 40, Math.abs(dem(x + 12, z) - dem(x - 12, z)) + Math.abs(dem(x, z + 12) - dem(x, z - 12)) + w * 30);
    const r = 1 - Math.abs(vn(x / 19, z / 19) * 2 - 1), r2 = 1 - Math.abs(vn(x / 7 + 40, z / 7) * 2 - 1); h += edge * ((r - .5) * 9 + (r2 - .5) * 4) * (.35 + sl * .65);
    const d = deckDist(x, z); if (d < 26) h = Math.min(h, 654.5 + Math.max(0, d - 5) * 1.5); return h;
  }
  function height(x, z) { if (Math.max(Math.abs(x), Math.abs(z)) < HP.half - HP.step) return bil(HP, x, z); return dem(x, z); }

  function gridGeo(g, sub, keep) {
    const n = Math.floor((g.n - 1) / sub) + 1, P = new Float32Array(n * n * 3), Q = new Float32Array(n * n * 3), at = (i, j) => g.h[clamp(j, 0, g.n - 1) * g.n + clamp(i, 0, g.n - 1)];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i * sub, b = j * sub, k = (j * n + i) * 3; P[k] = -g.half + a * g.step; P[k + 1] = at(a, b); P[k + 2] = -g.half + b * g.step;
      const nx = at(a - 1, b) - at(a + 1, b), nz = at(a, b - 1) - at(a, b + 1), ny = 2 * g.step, l = Math.hypot(nx, ny, nz); Q[k] = nx / l; Q[k + 1] = ny / l; Q[k + 2] = nz / l; }
    const I = []; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (!keep(P, a, b, c, d)) continue; I.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); geo.setIndex(I); return geo;
  }

  async function terrain() {
    await Promise.all([unpack('near'), unpack('far')]);
    HP.h = new Float32Array(HP.n * HP.n); for (let j = 0; j < HP.n; j++) for (let i = 0; i < HP.n; i++) HP.h[j * HP.n + i] = sculpt(-HP.half + i * HP.step, -HP.half + j * HP.step);
    const land = (P, ...v) => v.some(q => P[q * 3 + 1] > .6), inside = (P, q, r) => Math.max(Math.abs(P[q * 3]), Math.abs(P[q * 3 + 2])) < r;
    return {
      hero: gridGeo(HP, 1, () => true),
      near: gridGeo(D.near, 1, (P, ...v) => land(P, ...v) && !v.every(q => inside(P, q, 300))),
      far: gridGeo(D.far, 1, (P, ...v) => land(P, ...v) && !v.every(q => inside(P, q, 4800)))
    };
  }

  // ---- trees ----
  function trees(budget) {
    const near = [], hero = [], far = []; const put = (a, x, y, z, s) => a.push([x, y, z, s, rnd(), .72 + rnd() * .4, rnd(), rnd()]);
    const slope = (x, z, e) => Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
    const st = 5.2 / Math.sqrt(budget);
    for (let z = -318; z < 318; z += st) for (let x = -318; x < 318; x += st) { const X = x + rnd() * st, Z = z + rnd() * st, sl = slope(X, Z, 3); if (sl > 2.2 + rnd() * 1.7) continue; let r = 2.4 + rnd() * rnd() * 4.4; const h = height(X, Z), d = deckDist(X, Z), top = d < 14 ? 657.5 : d < 40 ? 659 + (d - 14) * .55 : 1e4; if (h + r * 1.5 > top) r = (top - h) / 1.5; if (r < .9) continue; if (Math.hypot(X - 23, Z - 1) < 5) continue;
      if (Math.hypot(X + 103, Z - 151) < 13 || Math.hypot(X + 87, Z - 91) < 12) continue; const tall = d > 45 && sl < .9 && r > 3 && rnd() < .03; if (tall) r = Math.min(r, 4.4); put(d < 75 ? near : hero, X, h + r * (tall ? 1.75 : .42), Z, r); const A = d < 75 ? near : hero, q = A[A.length - 1]; q.kind = tall ? 3 : rnd() * 3 | 0; }
    const s2 = 11 / Math.sqrt(budget); for (let z = -1150; z < 1150; z += s2) for (let x = -1150; x < 1150; x += s2) { const X = x + rnd() * s2, Z = z + rnd() * s2, m = Math.max(Math.abs(X), Math.abs(Z)); if (m < 316 || Math.hypot(X, Z) > 1150) continue; if (slope(X, Z, 10) > 1.9 + rnd()) continue; const r = 3.8 + rnd() * rnd() * 5; const h = height(X, Z); if (h < 3) continue; put(far, X, h + r * .25, Z, r); }
    return { near, hero, far };
  }
  function lump(detail, k) { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), f = 1 + k * (vn(v.x * 2.3 + 9, v.y * 2.3 + v.z * 3.1) - .5) + k * .5 * (vn(v.x * 5 + v.z * 4, v.y * 5) - .5); v.multiplyScalar(f); if (v.y < -.35) v.y = -.35 + (v.y + .35) * .3; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); const q = g.attributes.normal; for (let i = 0; i < p.count; i++) { const n = new THREE.Vector3().fromBufferAttribute(p, i).normalize().multiplyScalar(2.2).add(new THREE.Vector3().fromBufferAttribute(q, i)).normalize(); q.setXYZ(i, n.x, n.y, n.z); } return g; }
  // ---- crowns: limbs fork out to lobes of foliage, each lobe clothed in leaf sprays ----
  // Four kinds: 0 broad umbrella, 1 tall dome, 2 loose and layered, 3 emergent on a bare pale trunk
  const KINDS = [[9, .50, .30, .42, 0], [8, .40, .62, .40, 0], [7, .60, .46, .34, 0], [9, .46, .50, .37, 1]];
  function lobes(kind) { const [n, spread, rise, size] = KINDS[kind], L = [[0, rise * .75, 0, size * 1.25]]; for (let i = 1; i < n; i++) { const a = i * 2.399 + rnd() * .5, t = i / n, r = spread * (.55 + .5 * Math.sqrt(t)) * (.85 + rnd() * .3); L.push([Math.cos(a) * r, rise * (1 - t) * (.6 + rnd() * .5) - .08 + rnd() * .12, Math.sin(a) * r, size * (.72 + rnd() * .45)]); } return L; }
  function crown(kind, sprays, detail, limbs = 5) { // returns [inner mass, leaf sprays]
    const L = lobes(kind), tall = KINDS[kind][4], P = [], Q = [], I = [], S = [], N = [], U = [], K = [], J = [], v = new THREE.Vector3(), V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const [x, y, z, r] of L.slice(0, limbs < 4 ? 5 : 99)) { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = r * .86 * (1 + .55 * (vn(v.x * 2.3 + x * 9, v.y * 2.3 + v.z * 3.1 + z * 7) - .5)), q = [x + v.x * f, y + v.y * f * .82, z + v.z * f], n = V(v.x * 1.1 + x * .9, v.y * 1.1 + y * .9 + .12, v.z * 1.1 + z * .9).normalize(); P.push(...q); Q.push(n.x, n.y, n.z); I.push(I.length); } }
    const stem = (a, b, r0, r1) => { const d = b.clone().sub(a).normalize(), s = d.clone().cross(Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), t = s.clone().cross(d), b0 = S.length / 3; for (let i = 0; i <= limbs; i++) { const q = i / limbs * 6.28318, n = s.clone().multiplyScalar(Math.cos(q)).addScaledVector(t, Math.sin(q)); for (const [c, r] of [[a, r0], [b, r1]]) { S.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r); N.push(n.x, n.y, n.z); U.push(.01, .01); K.push(1); } } for (let i = 0; i < limbs; i++) { const e = b0 + i * 2; J.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); } };
    const fork = V(0, tall ? -.42 : -.5, 0); if (tall) stem(V(.05, -2.6, .03), fork, .085, .06); if (limbs > 3) for (const [x, y, z, r] of L) stem(fork, V(x, y - r * .25, z), .045, .014);
    const W = L.map(l => l[3] * l[3]), sum = W.reduce((a, b) => a + b); L.forEach(([x, y, z, r], li) => { const n = Math.max(3, Math.round(sprays * W[li] / sum)); for (let i = 0; i < n; i++) {
      const up = 1 - 1.55 * (i + .5) / n, a = i * 2.399 + li, h = Math.sqrt(Math.max(0, 1 - up * up)), d = V(Math.cos(a) * h, up, Math.sin(a) * h), c = V(x, y, z).addScaledVector(d, r * (.78 + rnd() * .34)); c.y = y + (c.y - y) * .86;
      // sprays lie along the surface, tips drooping outward
      const nn = V(d.x + x * .7, d.y + .25 + y * .5, d.z + z * .7).normalize(), t = V(rnd() - .5, rnd() - .5, rnd() - .5).cross(nn).normalize(), b = nn.clone().cross(t).addScaledVector(nn, (rnd() - .5) * 1.1).normalize(), s = r * (.46 + rnd() * .3) * Math.min(1.5, Math.sqrt(11 / n) + .3), k = S.length / 3, qx = rnd() < .5 ? 0 : .5, qy = rnd() < .5 ? 0 : .5;
      for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(t, u * s).addScaledVector(b, w * s).addScaledVector(nn, -.12 * s * (u * u + w * w)); S.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); U.push(qx + (u + 1) * .25, qy + (w + 1) * .25); K.push(0); } J.push(k, k + 1, k + 2, k, k + 2, k + 3); } });
    const geo = (p, n, ix, u, k) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); if (u) { g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); } g.setIndex(ix); return g; };
    return [geo(P, Q, I), geo(S, N, J, U, K)];
  }
  // red: leaf shape, green: shade across the blade with its midrib, blue: a tone for each leaf
  function leafTex() { const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.fillStyle = 'rgb(0,120,120)'; x.fillRect(0, 0, 1024, 1024); const cell = 512;
    for (let q = 0; q < 4; q++) { x.save(); x.beginPath(); x.rect((q & 1) * cell + 6, (q >> 1) * cell + 6, cell - 12, cell - 12); x.clip(); x.translate((q & 1) * cell + cell / 2, (q >> 1) * cell + cell / 2);
      for (let tw = 0; tw < 7; tw++) { const A = tw / 7 * 6.283 + rnd() * .6, R = 205 + rnd() * 30; x.strokeStyle = 'rgb(255,70,40)'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(Math.cos(A + .25) * R * .5, Math.sin(A + .25) * R * .5, Math.cos(A) * R, Math.sin(A) * R); x.stroke();
        for (let i = 0; i < 13; i++) { const t = .16 + .84 * i / 12, side = i % 2 ? 1 : -1, l = (54 + rnd() * 26) * (1.12 - .45 * t), w = l * (.17 + rnd() * .07), tone = 60 + rnd() * 190 | 0, sh = 130 + rnd() * 70 | 0; x.save(); x.translate(Math.cos(A + .25 * (1 - t)) * R * t, Math.sin(A + .25 * (1 - t)) * R * t); x.rotate(A + (i === 12 ? 0 : side * (.75 + rnd() * .35)));
          for (const [k, g] of [[1, sh], [-1, sh * .72]]) { x.fillStyle = `rgb(255,${g | 0},${tone})`; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(l * .25, k * w * 1.5, l * .7, k * w * 1.2, l, 0); x.closePath(); x.fill(); } x.strokeStyle = `rgb(255,235,${tone})`; x.lineWidth = 1.8; x.beginPath(); x.moveTo(0, 0); x.lineTo(l * .95, 0); x.stroke(); x.restore(); } } x.restore(); }
    const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; }

  // ---- steelwork ----
  function bridge() {
    const P = [], Q = [], M = [], I = []; const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const vert = (p, n, m, a = 0, b = 0) => { P.push(p.x, p.y, p.z); Q.push(n.x, n.y, n.z); M.push(m, a, b); return P.length / 3 - 1; };
    const quad = (a, b, c, d, m, uv) => { const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(), u = uv || [0, 0, 1, 0, 1, 1, 0, 1], k = [a, b, c, d].map((p, i) => vert(p, n, m, u[i * 2], u[i * 2 + 1])); I.push(k[0], k[1], k[2], k[0], k[2], k[3]); };
    // da, db: directions of the run at each end, so neighbouring lengths share one smooth surface
    const tube = (a, b, r, m, k = 6, r2 = r, da, db) => { const d = b.clone().sub(a).normalize(), u = Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), ring = e => { const s = e.clone().cross(u).normalize(); return [s, s.clone().cross(e)]; }, A = ring(da || d), B = ring(db || d), base = P.length / 3, nor = ([s, t], q) => s.clone().multiplyScalar(Math.cos(q)).addScaledVector(t, Math.sin(q)); for (let i = 0; i <= k; i++) { const q = i / k * 6.28318, n = nor(A, q), n2 = nor(B, q); vert(a.clone().addScaledVector(n, r), n, m, 0, -r); vert(b.clone().addScaledVector(n2, r2), n2, m, 1, -r2); } for (let i = 0; i < k; i++) { const e = base + i * 2; I.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); } };
    const flat = (a, b, w, h, side, m) => { const d = b.clone().sub(a).normalize(), s = side.clone().normalize().multiplyScalar(w / 2), t = d.clone().cross(side).normalize().multiplyScalar(h / 2), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => s.clone().multiplyScalar(i).addScaledVector(t, j)); for (let i = 0; i < 4; i++) { const e = c[i], f = c[(i + 1) % 4]; quad(a.clone().add(e), a.clone().add(f), b.clone().add(f), b.clone().add(e), m); } };
    const L = path.L, W = .9, on = (s, o, y) => { const p = path.at(s); return V(p.x + p.nx * o, p.y + y, p.z + p.nz * o); };
    const rail = (a, b, o, len, u0) => { // one bay; a,b deck-edge points, o outward unit
      const at = (p, k, y) => p.clone().addScaledVector(o[p === a ? 0 : 1], k).add(V(0, y, 0)); const lean = y => .05 + y * .20, run = b.clone().sub(a).normalize(), [da, db] = o.map(w => { const t = V(-w.z, 0, w.x).normalize(); return t.dot(run) < 0 ? t.negate() : t; });
      tube(at(a, lean(1.22), 1.22), at(b, lean(1.22), 1.22), .043, 1, 20, .043, da, db); tube(at(a, lean(1.02), 1.04), at(b, lean(1.02), 1.04), .019, 1, 10, .019, da, db);
      for (const y of [.10, .19, .28]) tube(at(a, lean(y) + .05, y), at(b, lean(y) + .05, y), .014, 1, 8, .014, da, db);
      quad(at(a, lean(.37), .37), at(b, lean(.37), .37), at(b, lean(1.0), 1.0), at(a, lean(1.0), 1.0), 4, [u0, 0, u0 + len, 0, u0 + len, .64, u0, .64]);
      const f = b.clone().sub(a).normalize(); for (const y of [.37, 1.0]) tube(at(a, lean(y), y), at(b, lean(y), y), .013, 1, 8, .013, da, db);
      flat(at(a, -.02, -.22), at(a, lean(1.2), 1.2), .014, .075, f, 1); };
    const n = 64, ds = L / n;
    for (let i = 0; i < n; i++) { const s = i * ds, e = s + ds;
      quad(on(s, -W, 0), on(s, W, 0), on(e, W, 0), on(e, -W, 0), 0, [s, -W, s, W, e, W, e, -W]); quad(on(s, W, -.10), on(s, -W, -.10), on(e, -W, -.10), on(e, W, -.10), 2);
      for (const o of [-1, 1]) { const a = on(s, W * o, 0), b = on(e, W * o, 0), pa = path.at(s), pb = path.at(e); if (o > 0) quad(on(s, W, 0), on(s, W, -.10), on(e, W, -.10), on(e, W, 0), 1); else quad(on(s, -W, -.10), on(s, -W, 0), on(e, -W, 0), on(e, -W, -.10), 1);
        tube(on(s, W * o * .93, -.22), on(e, W * o * .93, -.22), .095, 2, 7); rail(a, b, [V(pa.nx * o, 0, pa.nz * o), V(pb.nx * o, 0, pb.nz * o)], ds, s);
        const mid = on(s + ds / 2, 0, -1.9); tube(on(s, W * o * .93, -.22), mid, .048, 2, 6); tube(mid, on(e, W * o * .93, -.22), .048, 2, 6); }
      tube(on(s, -W * .93, -.22), on(s, W * .93, -.22), .05, 2, 5); if (i < n - 1) tube(on(s + ds / 2, 0, -1.9), on(e + ds / 2, 0, -1.9), .11, 2, 8); }
    tube(on(ds / 2, 0, -1.9), on(0, 0, -.3), .09, 2); tube(on(L - ds / 2, 0, -1.9), on(L, 0, -.3), .09, 2);
    // triangular platforms
    const plat = (s0, pts) => { const y = path.at(s0).y, a = on(s0, W, 0), b = on(s0, -W, 0), A = V(pts[0][0], y, pts[0][1]), B = V(pts[1][0], y, pts[1][1]), up = s0 > 1;
      const uvw = p => [p.x, p.z]; const Z = up ? [b, a, A, B] : [a, b, B, A]; quad(...Z, 0, Z.flatMap(uvw)); const dn = Z.map(p => p.clone().add(V(0, -.12, 0))).reverse(); quad(...dn, 2); const cen = a.clone().add(b).add(A).add(B).multiplyScalar(.25);
      for (const [p, q, gap] of [[a, A, 0], [A, B, 1], [B, b, 0]]) { const len = p.distanceTo(q), k = Math.max(2, Math.round(len / 1.95)), o = V(q.z - p.z, 0, p.x - q.x).normalize(); if (o.dot(p.clone().sub(cen)) < 0) o.negate(); flat(p.clone().add(V(0, -.14, 0)), q.clone().add(V(0, -.14, 0)), .10, .26, o, 2);
        for (let i = 0; i < k; i++) { if (gap && i > k * .55 && i < k * .85) continue; rail(p.clone().lerp(q, i / k), p.clone().lerp(q, (i + 1) / k), [o, o], len / k, i * len / k); } }
      const g = V(cen.x, 0, cen.z); g.y = height(cen.x, cen.z) - 3; for (const p of [A, B, a.clone().lerp(b, .5)]) { const t = p.clone().lerp(cen, .18); t.y -= .3; const f = V(t.x, height(t.x, t.z) - 2, t.z); tube(f, t, .22, 7, 10); tube(f.clone().lerp(t, .45), cen.clone().add(V(0, -.3, 0)), .11, 2, 7); } };
    plat(0, ptsS); plat(L, ptsN);
    // pylon: 81.5 m lattice spindle, leaning over the inside of the curve
    const base = V(24, 604.5, 2), top = V(24 - 81.5 * Math.sin(.209), 604.5 + 81.5 * Math.cos(.209), .5), ax = top.clone().sub(base).normalize(), px = V(0, 0, 1).cross(ax).normalize(), pz = ax.clone().cross(px).normalize();
    const wid = t => .32 + 1.02 * Math.pow(Math.sin(Math.PI * clamp(t * .94 + .03, 0, 1)), .75), node = (t, i) => base.clone().lerp(top, t).addScaledVector(px, wid(t) * [1, 1, -1, -1][i]).addScaledVector(pz, wid(t) * [1, -1, -1, 1][i]);
    const K = 38; for (let k = 0; k < K; k++) for (let i = 0; i < 4; i++) { const a = k / K, b = (k + 1) / K, j = (i + 1) % 4; tube(node(a, i), node(b, i), .105, 3, 8); tube(node(a, i), node(a, j), .036, 3, 5); tube(node(a, k & 1 ? i : j), node(b, k & 1 ? j : i), .040, 3, 5); }
    tube(top.clone().addScaledVector(ax, -.5), top.clone().addScaledVector(ax, 1.3), .62, 3, 12, .34); tube(base.clone().add(V(0, -5, 0)), base.clone().add(V(0, .4, 0)), 1.7, 7, 14, 1.3);
    // eight paired deck stays and two backstays
    const cable = (a, b, r, sag) => { const N = 20, at = t => { const q = a.clone().lerp(b, t); q.y -= sag * 4 * t * (1 - t); return q; }, dir = t => at(t + .01).sub(at(t - .01)).normalize(); for (let i = 0; i < N; i++) tube(at(i / N), at((i + 1) / N), r, 6, 12, r, dir(i / N), dir((i + 1) / N)); };
    const stays = [.075, .20, .325, .44, .56, .675, .80, .925]; for (const f of stays) { const s = f * L, e = on(s, W + .16, -.12), t = path.at(s); for (const k of [-.11, .11]) cable(top.clone().add(V(0, .3, k)), e.clone().add(V(t.tx * k * 1.6, 0, t.tz * k * 1.6)), .031, .16); tube(e, e.clone().lerp(top, .035), .06, 1, 8); flat(on(s, W * .6, -.2), on(s, W + .24, -.16), .12, .10, V(t.tx, 0, t.tz), 2); }
    for (const [x, z] of [[78, 44], [80, -40]]) { const g = V(x, height(x, z) + .3, z); for (const k of [-.2, .2]) cable(top.clone().add(V(0, .4, k)), g.clone().add(V(0, 0, k * 2)), .046, .5); tube(g.clone().add(V(0, -3, 0)), g.clone().add(V(0, 1, 0)), 1.2, 7, 10, .8); }
    // white tensile canopies
    const skin = (f, nu, nv) => { const at = (i, j) => f(i / nu * 2 - 1, j / nv * 2 - 1), g = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i, j), a = at(i + .01, j).sub(p), b = at(i, j + .01).sub(p); g.push(vert(p, b.cross(a).normalize(), 5)); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = g[j * (nu + 1) + i], b = g[j * (nu + 1) + i + 1], c = g[(j + 1) * (nu + 1) + i], d = g[(j + 1) * (nu + 1) + i + 1]; I.push(a, c, b, b, c, d); } };
    const wing = (cx, cz, y, rot, a, b, lift, dip) => { const c = Math.cos(rot), s = Math.sin(rot); skin((u, v) => { const n = 1 - .22 * (1 - u * u) * Math.abs(v), m = 1 - .30 * (1 - v * v) * Math.abs(u) * .7, X = u * a * m, Z = v * b * n * (1 - .35 * u * u) * (lift > 2 ? 1 - .72 * Math.pow(Math.abs(u), 2.2) : 1); return V(cx + X * c - Z * s, y + lift * u * u - dip * v * v * (1 - .4 * u * u), cz + X * s + Z * c); }, 22, 12); for (const u of [-.55, 0, .55]) { const x = u * a, g = V(cx + x * c, 0, cz + x * s); const t = g.clone(); t.y = y + lift * u * u - .1; g.y = Math.min(height(g.x, g.z), DECK - .2) - 1; tube(g, t, .11, 1, 8); } };
    wing(28, -65.5, 663.4, .42, 10.5, 5.2, 3.6, 1.0); wing(17, 76, 663.2, -.65, 10, 6.5, 1.0, 2.4);
    // summit station: two ring lookouts, a canopy and the mast
    const ring = (x, z, y, R) => { const g = height(x, z), k = 36; for (let i = 0; i < k; i++) { const a = i / k * 6.28318, b = (i + 1) / k * 6.28318, p = (q, r, h) => V(x + Math.cos(q) * r, h, z + Math.sin(q) * r); quad(p(a, 0, y), p(b, 0.001, y), p(b, R, y), p(a, R, y), 7); quad(p(a, R, y - .7), p(a, R, y + .05), p(b, R, y + .05), p(b, R, y - .7), 7); quad(p(b, 0.001, y - .7), p(a, 0, y - .7), p(a, R, y - .7), p(b, R, y - .7), 7); tube(p(a, R + .15, y + 1.2), p(b, R + .15, y + 1.2), .045, 1, 5); tube(p(a, R + .1, y + .7), p(b, R + .1, y + .7), .025, 1, 4); if (i % 2 == 0) tube(p(a, R, y), p(a, R + .15, y + 1.2), .04, 1, 4); if (i % 6 == 0) tube(p(a, R * .62, g - 2), p(a, R * .78, y - .6), .28, 7, 8); } tube(V(x, g - 3, z), V(x, y - .6, z), 2.4, 7, 16); };
    const h1 = height(-103, 151), h2 = height(-87, 91); ring(-103, 151, h1 + 9, 9.4); ring(-87, 91, h2 + 8, 9.2); wing(-72, 122, height(-72, 122) + 11, 1.2, 19, 9, 4, 2);
    { const x = -125, z = 153, g = height(x, z), k = 12, H = 30, c = (t, i) => V(x + (1.5 - t * 1.1) * [1, 1, -1, -1][i], g + t * H, z + (1.5 - t * 1.1) * [1, -1, -1, 1][i]); for (let q = 0; q < k; q++) for (let i = 0; i < 4; i++) { tube(c(q / k, i), c((q + 1) / k, i), .07, 6, 4); tube(c(q / k, i), c((q + 1) / k, (i + 1) % 4), .035, 6, 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 3)); g.setIndex(I); return g;
  }
  return { LAT, LON, DECK, D, HP, path, toXZ, height, terrain, trees, lump, crown, leafTex, bridge, clamp, ss, mix, rnd };
})();
