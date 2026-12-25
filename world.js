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

  const within = (poly, x, z, pad = 0) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if (b > z !== e > z && x < (d - a) * (z - b) / (e - b) + a) c = !c; if (pad) { const t = clamp(((x - a) * (d - a) + (z - b) * (e - b)) / ((d - a) ** 2 + (e - b) ** 2 || 1), 0, 1); if (Math.hypot(x - mix(a, d, t), z - mix(b, e, t)) < pad) return false; } } return c; };
  // Telaga Harbour's shoreline (OpenStreetMap coastline, west to east): the elevation data blurs its spits and basin into sandbanks
  const COAST = [[318,2522],[315,2504],[344,2452],[400,2403],[568,2342],[612,2343],[843,2428],[899,2462],[974,2524],[1004,2578],[1013,2628],[1110,2664],[1160,2628],[1249,2527],[1222,2474],[1252,2411],[1321,2371],[1469,2325],[1498,2285],[1734,2201],[1851,2218],[1851,2256],[1873,2256],[1874,2223],[1902,2217],[2015,2229],[2274,2338],[2361,2411],[2374,2457],[2329,2492],[2325,2507],[2345,2525],[2372,2523],[2383,2471],[2481,2430],[2519,2339],[2506,2291],[2449,2278],[2434,2241],[2377,2226],[2352,2201],[2298,2203],[2283,2194],[2258,2132],[2214,2114],[2337,1931],[2361,1941],[2384,1983],[2408,1997],[2449,1994],[2502,2035],[2506,2028],[2545,2053],[2624,2148],[2621,2282],[2540,2464],[2471,2553],[2448,2603],[2451,2688],[2394,2817],[2385,2885],[2392,2948],[2410,2966],[2444,2970],[2442,3044],[2476,3073],[2532,3058],[2575,3021],[2611,3031],[2618,3051],[2609,3089],[2644,3104],[2653,3138],[2690,3171],[2752,3168],[2763,3182],[2796,3178],[2850,3155],[2895,3110]];
  function harbour(g) {
    const land = [...COAST, [2900, 1200], [318, 1200]], x0 = 1250, x1 = 2820, z0 = 1980, z1 = 3180;
    for (let j = 0; j < g.n; j++) { const z = -g.half + j * g.step; if (z < z0 || z > z1) continue; for (let i = 0; i < g.n; i++) { const x = -g.half + i * g.step; if (x < x0 || x > x1) continue;
      let d = 1e9; for (let k = 1; k < COAST.length; k++) { const [a, b] = COAST[k - 1], [c, e] = COAST[k], t = clamp(((x - a) * (c - a) + (z - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2), 0, 1); d = Math.min(d, Math.hypot(x - mix(a, c, t), z - mix(b, e, t))); }
      const q = j * g.n + i, h = g.h[q], w = Math.min(ss(x0, x0 + 90, x), ss(x1, x1 - 60, x), ss(z0, z0 + 60, z), ss(z1, z1 - 60, z)), to = within(land, x, z) ? Math.max(h, .6 + Math.min(d * .07, 7)) : Math.min(h, .2 - d * .06); g.h[q] = mix(h, to, w); } }
  }

  function gridGeo(g, sub, keep) {
    const n = Math.floor((g.n - 1) / sub) + 1, P = new Float32Array(n * n * 3), Q = new Float32Array(n * n * 3), at = (i, j) => g.h[clamp(j, 0, g.n - 1) * g.n + clamp(i, 0, g.n - 1)];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i * sub, b = j * sub, k = (j * n + i) * 3; P[k] = -g.half + a * g.step; P[k + 1] = at(a, b); P[k + 2] = -g.half + b * g.step;
      const nx = at(a - 1, b) - at(a + 1, b), nz = at(a, b - 1) - at(a, b + 1), ny = 2 * g.step, l = Math.hypot(nx, ny, nz); Q[k] = nx / l; Q[k + 1] = ny / l; Q[k + 2] = nz / l; }
    const I = []; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (!keep(P, a, b, c, d)) continue; I.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); geo.setIndex(I); return geo;
  }

  async function terrain() {
    await Promise.all([unpack('near'), unpack('far')]);
    harbour(D.near);
    HP.h = new Float32Array(HP.n * HP.n); for (let j = 0; j < HP.n; j++) for (let i = 0; i < HP.n; i++) HP.h[j * HP.n + i] = sculpt(-HP.half + i * HP.step, -HP.half + j * HP.step);
    const land = (P, ...v) => v.some(q => P[q * 3 + 1] > .6), inside = (P, q, r) => Math.max(Math.abs(P[q * 3]), Math.abs(P[q * 3 + 2])) < r;
    return {
      hero: gridGeo(HP, 1, () => true),
      near: gridGeo(D.near, 1, (P, ...v) => land(P, ...v) && !v.every(q => inside(P, q, 300))),
      far: gridGeo(D.far, 1, (P, ...v) => land(P, ...v) && !v.every(q => inside(P, q, 4800)))
    };
  }

  // ---- the cable car (OpenStreetMap way 112477902): base, two towers, middle station, top station ----
  const STOPS = [[1062.5, 20, 1691.8], [957.6, 70, 1471.8], [741.1, 258, 1018.1], [326.1, 658, 148.1], [-75.4, 698, 124.5]], SAG = [4, 8, 22, 8], GAUGE = 2.9;
  const line3 = (() => {
    const len = SAG.map((_, i) => Math.hypot(...STOPS[i].map((v, k) => STOPS[i + 1][k] - v))), L = len.reduce((a, b) => a + b);
    const dir = i => { const a = STOPS[i], b = STOPS[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };
    const span = (i, t, side) => { const a = STOPS[i], b = STOPS[i + 1], d = dir(i), e = dir(Math.max(0, i - 1)), g = dir(Math.min(3, i + 1)), n = t < .5 ? [mix(d[0], (d[0] + e[0]) / 2, 1 - 2 * t), mix(d[1], (d[1] + e[1]) / 2, 1 - 2 * t)] : [mix(d[0], (d[0] + g[0]) / 2, 2 * t - 1), mix(d[1], (d[1] + g[1]) / 2, 2 * t - 1)], k = GAUGE * side / Math.hypot(...n); return [mix(a[0], b[0], t) - n[1] * k, mix(a[1], b[1], t) - SAG[i] * 4 * t * (1 - t), mix(a[2], b[2], t) + n[0] * k]; };
    // u runs up one rope and down the other
    const at = u => { u = ((u % (2 * L)) + 2 * L) % (2 * L); const up = u < L; let v = up ? u : 2 * L - u, i = 0; while (i < 3 && v > len[i]) v -= len[i++]; const t = Math.min(1, v / len[i]), d = dir(i); return { p: span(i, t, up ? 1 : -1), yaw: Math.atan2(d[0], -d[1]) + (up ? 0 : Math.PI) }; };
    return { len, L, span, at, dir };
  })();
  // how high anything growing under the ropes may reach
  const ropeRoom = (x, z) => { for (const [i, r] of [[0, 19], [3, 21], [4, 0]]) if (Math.hypot(x - STOPS[i][0], z - STOPS[i][2]) < r) return -1; for (let i = 0; i < 4; i++) { const a = STOPS[i], b = STOPS[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], t = ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz); if (t < 0 || t > 1) continue; if (Math.abs((x - a[0]) * dz - (z - a[2]) * dx) / Math.hypot(dx, dz) < 9) return mix(a[1], b[1], t) - SAG[i] * 4 * t * (1 - t) - 8; } return 1e4; };

  // ---- trees ----
  function trees(budget) {
    const near = [], hero = [], far = []; const put = (a, x, y, z, s) => a.push([x, y, z, s, rnd(), .72 + rnd() * .4, rnd(), rnd()]);
    const slope = (x, z, e) => Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
    const st = 5.2 / Math.sqrt(budget);
    for (let z = -318; z < 318; z += st) for (let x = -318; x < 318; x += st) { const X = x + rnd() * st, Z = z + rnd() * st, sl = slope(X, Z, 3); if (sl > 2.2 + rnd() * 1.7) continue; let r = 2.4 + rnd() * rnd() * 4.4; const h = height(X, Z), d = deckDist(X, Z), top = d < 14 ? 657.5 : d < 40 ? 659 + (d - 14) * .55 : 1e4; if (h + r * 1.5 > top) r = (top - h) / 1.5; if (r < .9) continue; if (Math.hypot(X - 23, Z - 1) < 5) continue;
      if (Math.hypot(X + 103, Z - 151) < 13 || Math.hypot(X + 87, Z - 91) < 12) continue; if (h + r * 1.6 > ropeRoom(X, Z)) continue; const tall = d > 45 && sl < .9 && r > 3 && rnd() < .03; if (tall) r = Math.min(r, 4.4); put(d < 75 ? near : hero, X, h + r * (tall ? 1.75 : .42), Z, r); const A = d < 75 ? near : hero, q = A[A.length - 1]; q.kind = tall ? 3 : rnd() * 3 | 0; }
    const s2 = 11 / Math.sqrt(budget); for (let z = -1150; z < 1150; z += s2) for (let x = -1150; x < 1150; x += s2) { const X = x + rnd() * s2, Z = z + rnd() * s2, m = Math.max(Math.abs(X), Math.abs(Z)); if (m < 316 || Math.hypot(X, Z) > 1150) continue; if (slope(X, Z, 10) > 1.9 + rnd()) continue; const r = 3.8 + rnd() * rnd() * 5; const h = height(X, Z); if (h < 3 || h + r * 1.4 > ropeRoom(X, Z)) continue; put(far, X, h + r * .25, Z, r); }
    for (const isle of ISLES) { const xs = isle.map(p => p[0]), zs = isle.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); for (let k = 0; k < 420; k++) { const x = mix(x0, x1, rnd()), z = mix(z0, z1, rnd()); if (rnd() < .5 && within(isle, x, z, 7)) put(far, x, 3.4, z, 2.6 + rnd() * 2); } }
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
    // the cable car: ropes, lattice towers and white-roofed stations
    for (let i = 0; i < 4; i++) for (const e of [1, -1]) { const N = [8, 14, 30, 20][i], at = t => V(...line3.span(i, t, e)); for (let k = 0; k < N; k++) tube(at(k / N), at((k + 1) / N), .026, 6, 6); }
    for (const [i, h] of [[1, 38], [2, 70]]) { const [x, y, z] = STOPS[i], d = line3.dir(i), g = y - h - 2, k = Math.round(h / 5), n = (t, c) => { const w = mix(h * .055 + 1, .9, t), a = [1, 1, -1, -1][c] * w, b = [1, -1, -1, 1][c] * w; return V(x + d[0] * a - d[1] * b, mix(g, y - 1.2, t), z + d[1] * a + d[0] * b); };
      for (let q = 0; q < k; q++) for (let c = 0; c < 4; c++) { tube(n(q / k, c), n((q + 1) / k, c), .16, 1, 6); tube(n(q / k, c), n((q + 1) / k, (c + 1) % 4), .07, 1, 5); tube(n((q + 1) / k, c), n((q + 1) / k, (c + 1) % 4), .06, 1, 5); }
      const m = V(x, y - .8, z), s = V(-d[1], 0, d[0]), f = V(d[0], 0, d[1]); flat(m.clone().addScaledVector(s, -GAUGE - .8), m.clone().addScaledVector(s, GAUGE + .8), .9, .7, f, 1); for (const e of [1, -1]) { const c = V(x, y - .3, z).addScaledVector(s, GAUGE * e); flat(c.clone().addScaledVector(f, -3), c.clone().addScaledVector(f, 3), .3, .4, s, 6); } }
    const slab = (c, d, a, b, y0, y1, m) => { const s = V(-d[1], 0, d[0]), f = V(d[0], 0, d[1]), p = (i, j, y) => V(c[0], y, c[2]).addScaledVector(f, i * a).addScaledVector(s, j * b); quad(p(-1, -1, y1), p(1, -1, y1), p(1, 1, y1), p(-1, 1, y1), m); quad(p(-1, -1, y0), p(-1, 1, y0), p(1, 1, y0), p(1, -1, y0), m); for (const [i, j, u, v] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) quad(p(i, j, y0), p(u, v, y0), p(u, v, y1), p(i, j, y1), m); };
    const vault = (c, d, a, b, y, rise, over) => skin((u, v) => V(c[0] + d[0] * u * a - d[1] * v * b, y + rise * (1 - v * v) + over * u * u, c[2] + d[1] * u * a + d[0] * v * b), 12, 10);
    for (const [i, a, b, d] of [[0, 17, 9, line3.dir(0)], [3, 15, 8.5, [.96, .28]], [4, 11, 7.5, line3.dir(3)]]) { const c = STOPS[i], g = height(c[0], c[2]), y = c[1] - 5.6, s = [-d[1], d[0]]; slab(c, d, a, b, y - .7, y, 7); slab(c, d, a * .8, b * .7, Math.min(g, y) - 6, y - .7, 7);
      for (const u of [-.86, -.3, .3, .86]) for (const v of [-.9, .9]) { const p = V(c[0] + d[0] * a * u + s[0] * b * v, 0, c[2] + d[1] * a * u + s[1] * b * v); tube(V(p.x, Math.min(y - 1, height(p.x, p.z) - 2), p.z), V(p.x, y + 7.2, p.z), .2, 1, 8); }
      for (const v of [-1, 1]) { const q = (u, h) => V(c[0] + d[0] * a * u + s[0] * b * v, y + h, c[2] + d[1] * a * u + s[1] * b * v); tube(q(-1, 1.15), q(1, 1.15), .045, 1, 6); tube(q(-1, .6), q(1, .6), .03, 1, 5); }
      if (i !== 4) vault(c, d, a + 2.5, b + 2, y + 7, 3.4, .9); }
    ring(346, 128, 652, 8);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 3)); g.setIndex(I); return g;
  }

  // ---- seen from the deck: Telaga Harbour and the airport, laid out from their mapped outlines ----
  // the harbour's two made islands (OpenStreetMap ways 293270477 and 293270476)
  const ISLES = [[[1583, 2903], [1616, 2906], [1668, 2906], [1743, 2907], [1766, 2904], [1775, 2892], [1782, 2845], [1777, 2828], [1772, 2829], [1761, 2852], [1739, 2863], [1708, 2856], [1650, 2838], [1629, 2846], [1603, 2850], [1584, 2846], [1587, 2824], [1567, 2834], [1549, 2862], [1549, 2883], [1565, 2898]], [[1987, 2886], [1998, 2893], [2029, 2896], [2099, 2898], [2166, 2904], [2214, 2906], [2230, 2895], [2235, 2858], [2226, 2832], [2214, 2832], [2195, 2844], [2148, 2836], [2120, 2847], [2091, 2862], [2023, 2864], [1977, 2852], [1969, 2865], [1976, 2875]]];
  const RUNWAY = [[6302, 7846], [8444, 4708]];
  function shore() {
    const P = [], N = [], C = [], I = [], V = (x, y, z) => new THREE.Vector3(x, y, z), put = (p, n, c, e) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(...c, e); return P.length / 3 - 1; };
    const face = (ps, c, e = 0) => { const n = ps[1].clone().sub(ps[0]).cross(ps[2].clone().sub(ps[0])).normalize(), k = ps.map(p => put(p, n, c, e)); for (let i = 2; i < k.length; i++) I.push(k[0], k[i - 1], k[i]); };
    const SAND = [.46, .40, .30], STONE = [.24, .23, .21], GRASS = [.055, .085, .028], WHITE = [.74, .73, .70];
    for (const isle of ISLES) { const v = isle.map(p => new THREE.Vector2(p[0], p[1])), c = v.reduce((a, b) => a.add(b), new THREE.Vector2()).divideScalar(v.length); v.forEach((a, i) => { const b = v[(i + 1) % v.length], o = q => { const d = new THREE.Vector2(b.y - a.y, a.x - b.x).normalize().multiplyScalar(4), t = q.clone().add(d); return within(isle, t.x, t.y) ? q.clone().sub(d) : t; }, oa = o(a), ob = o(b); face([V(oa.x, -.6, oa.y), V(ob.x, -.6, ob.y), V(b.x, 2.6, b.y), V(a.x, 2.6, a.y)], SAND); });
      const up = V(0, 1, 0), base = v.map(q => put(V(q.x, 2.6, q.y), up, GRASS, 0)); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(v, [])) I.push(base[a], base[b], base[d]); }
    const turn = (x, z, rings, k = 20) => { for (let j = 0; j < rings.length - 1; j++) { const [r0, y0, c, e = 0] = rings[j], [r1, y1] = rings[j + 1], a = []; for (let i = 0; i <= k; i++) { const q = i / k * 6.28318, l = Math.hypot(y1 - y0, r1 - r0) || 1, n = V(Math.cos(q) * (y1 - y0) / l, (r0 - r1) / l, Math.sin(q) * (y1 - y0) / l); a.push(put(V(x + Math.cos(q) * r0, y0, z + Math.sin(q) * r0), n, c, e), put(V(x + Math.cos(q) * r1, y1, z + Math.sin(q) * r1), n, c, e)); } for (let i = 0; i < k; i++) I.push(a[i * 2], a[i * 2 + 1], a[i * 2 + 2], a[i * 2 + 2], a[i * 2 + 1], a[i * 2 + 3]); } };
    // the lighthouse on Perdana Quay; its height is not published, so this is judged from its footprint
    turn(2359, 2515, [[13, -1, STONE], [10, 2.6, STONE], [5.6, 2.7, WHITE], [5.6, 6.5, WHITE], [3.4, 7, WHITE], [2.5, 17, WHITE], [3.6, 17.3, WHITE], [3.6, 17.8, WHITE], [1.9, 17.9, [.9, .8, .6], 6], [1.9, 20.2, [.30, .05, .04]], [0, 22.4, WHITE]]);
    // jetties and berthed yachts inside the marina
    const box = (x, z, a, w, l, y0, y1, c, e = 0, taper = 1) => { const f = [Math.sin(a), -Math.cos(a)], s = [Math.cos(a), Math.sin(a)], p = (i, j, y, k = 1) => V(x + s[0] * i * w / 2 * k + f[0] * j * l / 2, y, z + s[1] * i * w / 2 * k + f[1] * j * l / 2), k = taper; face([p(-1, -1, y1), p(1, -1, y1), p(1, 1, y1, k), p(-1, 1, y1, k)].reverse(), c, e); for (const [q, t, m, n] of [[[-1, -1], [1, -1], 1, 1], [[1, -1], [1, 1], 1, k], [[1, 1], [-1, 1], k, k], [[-1, 1], [-1, -1], k, 1]]) face([p(...q, y0, m), p(...t, y0, n), p(...t, y1, n), p(...q, y1, m)], c, e); };
    for (const [x0, z0, x1, z1] of [[2436, 2066, 2540, 2069], [2540, 2069, 2601, 2142], [2476, 2141, 2606, 2144], [2527, 2201, 2607, 2203], [2611, 2150, 2607, 2268], [2602, 2322, 2598, 2298]]) box((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, -(z1 - z0)), 3, Math.hypot(x1 - x0, z1 - z0), .2, 1.1, [.42, .40, .37]);
    for (const [x0, z0, x1, z1, n] of [[2440, 2076, 2534, 2078, 9], [2440, 2058, 2534, 2060, 8], [2482, 2151, 2596, 2153, 10], [2482, 2132, 2590, 2134, 9], [2530, 2211, 2600, 2212, 6], [2530, 2193, 2600, 2194, 6]]) for (let i = 0; i < n; i++) { if (rnd() < .22) continue; const t = (i + .5) / n, x = mix(x0, x1, t), z = mix(z0, z1, t), l = 9 + rnd() * 7, w = l * .3; box(x, z, rnd() < .5 ? 0 : Math.PI, w, l, .1, 1.7, WHITE, 0, .35); box(x, z, 0, w * .6, l * .4, 1.7, 2.9, [.5, .5, .5]); box(x, z, 0, .3, .3, 2, l * 1.25, [.6, .6, .6]); }
    // runway 03/21, 3,810 m, with its edge lights
    { const [[ax, az], [bx, bz]] = RUNWAY, n = 64, l = Math.hypot(bx - ax, bz - az), d = [(bx - ax) / l, (bz - az) / l], y = t => { let h = 3; for (const e of [-90, 0, 90]) h = Math.max(h, height(mix(ax, bx, t) + e, mix(az, bz, t)), height(mix(ax, bx, t), mix(az, bz, t) + e)); return h + 1.5; }, p = (t, o) => V(mix(ax, bx, t) - d[1] * o, 0, mix(az, bz, t) + d[0] * o); const ys = Array.from({ length: n + 1 }, (_, i) => y(i / n)), top = Math.max(...ys);
      for (let i = 0; i < n; i++) for (const [o0, o1, c, k] of [[-75, 75, [.10, .13, .045], 0], [-22.5, 22.5, [.13, .13, .135], .6]]) face([[i, o0], [i, o1], [i + 1, o1], [i + 1, o0]].map(([j, o]) => { const q = p(j / n, o); q.y = top + k; return q; }).reverse(), c);
      for (let i = 0; i <= n; i++) for (const o of [-26, 26]) { const q = p(i / n, o); box(q.x, q.z, 0, 7, 7, top, top + 4, [.13, .13, .13], i === 0 || i === n ? 3 : 1.6); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); return g;
  }

  // ---- things that move: the cabins and the birds. aTop/aBot: colour above and below, aW: place along the wing and kind of surface ----
  function maker() { const P = [], N = [], T = [], B = [], W = [], I = []; return { v(p, n, t, b = t, w = 0, k = 0) { P.push(...p); N.push(...n); T.push(...t); B.push(...b); W.push(w, k); return P.length / 3 - 1; }, tri: (...i) => I.push(...i), done() { const g = new THREE.InstancedBufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['aTop', T, 3], ['aBot', B, 3], ['aW', W, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(I); return g; } }; }
  function cabin() { // six-seat cabin hung from a single arm; the origin is at the rope
    const m = maker(), shell = [.52, .54, .56], dark = [.05, .055, .06], glass = [.035, .045, .05];
    const ring = [[.62, -4.95, shell, 0], [.98, -4.7, shell, 0], [1.05, -4.1, glass, 1], [.98, -3.1, shell, 0], [.80, -2.86, shell, 0], [0, -2.78, shell, 0]], k = 24, sq = a => { const c = Math.cos(a), s = Math.sin(a), q = Math.pow(Math.abs(c) ** 5 + Math.abs(s) ** 5, -.2); return [c * q, s * q]; };
    for (let j = 0; j < ring.length - 1; j++) { const [r0, y0, c, g] = ring[j], [r1, y1] = ring[j + 1], b = []; for (let i = 0; i <= k; i++) { const a = i / k * 6.28318, q = sq(a), l = Math.hypot(y1 - y0, r1 - r0), n = [q[0] * (y1 - y0) / l, (r0 - r1) / l, q[1] * (y1 - y0) / l], h = Math.hypot(...n), nn = n.map(v => v / h); for (const [r, y] of [[r0, y0], [r1, y1]]) b.push(m.v([q[0] * r, y, q[1] * r * 1.08], nn, g && i % 6 === 3 ? shell : c, c, 0, g && i % 6 !== 3 ? 1 : 0)); } for (let i = 0; i < k; i++) m.tri(b[i * 2], b[i * 2 + 1], b[i * 2 + 2], b[i * 2 + 2], b[i * 2 + 1], b[i * 2 + 3]); }
    { const c = m.v([0, -4.97, 0], [0, -1, 0], dark), b = []; for (let i = 0; i <= k; i++) { const q = sq(i / k * 6.28318); b.push(m.v([q[0] * .62, -4.95, q[1] * .67], [0, -1, 0], dark)); } for (let i = 0; i < k; i++) m.tri(c, b[i], b[i + 1]); }
    const bar = (a, b, w) => { const A = V3(a), Bv = V3(b), d = Bv.clone().sub(A).normalize(), s = new THREE.Vector3(1, 0, 0).cross(d).normalize(), t = d.clone().cross(s), e = []; for (let i = 0; i <= 6; i++) { const q = i / 6 * 6.28318, n = s.clone().multiplyScalar(Math.cos(q)).addScaledVector(t, Math.sin(q)); for (const p of [A, Bv]) e.push(m.v(p.clone().addScaledVector(n, w).toArray(), n.toArray(), dark)); } for (let i = 0; i < 6; i++) m.tri(e[i * 2], e[i * 2 + 1], e[i * 2 + 2], e[i * 2 + 2], e[i * 2 + 1], e[i * 2 + 3]); }, V3 = a => new THREE.Vector3(...a);
    bar([0, -2.85, 0], [0, -1.5, .32], .06); bar([0, -1.5, .32], [0, -.05, .1], .06); bar([0, 0, -.45], [0, 0, .5], .085); return m.done();
  }
  // half-span, body length, chord at the root, colours, tail shape: proportions follow the living birds
  const KITE = { h: .58, len: .48, chord: .215, girth: .058, top: [.30, .105, .035], under: [.33, .135, .055], tip: [.035, .025, .02], far: [.24, .095, .04], head: [.78, .76, .72], breast: [.74, .70, .64], back: [.29, .10, .034], belly: [.27, .09, .03], tail: [.36, .15, .06], tailEnd: [.50, .30, .17], split: .74, fan: .30, bill: [.50, .50, .40] };
  const EAGLE = { h: 1.02, len: .78, chord: .43, girth: .105, top: [.17, .175, .185], under: [.76, .75, .72], tip: [.045, .045, .05], far: [.06, .06, .065], head: [.80, .79, .77], breast: [.80, .79, .77], back: [.19, .195, .205], belly: [.80, .79, .77], tail: [.13, .13, .135], tailEnd: [.80, .79, .77], split: .72, fan: .24, bill: [.20, .21, .23] };
  const HORNBILL = { h: .44, len: .68, chord: .21, girth: .062, top: [.018, .02, .022], under: [.02, .022, .024], tip: [.70, .69, .66], far: [.55, .54, .50], head: [.02, .022, .024], breast: [.02, .022, .024], back: [.018, .02, .022], belly: [.72, .71, .68], tail: [.02, .022, .024], tailEnd: [.66, .65, .62], split: .78, fan: .15, bill: [.75, .56, .22], big: 1 };
  const SWIFT = { h: .145, len: .115, chord: .034, girth: .013, top: [.03, .028, .027], under: [.045, .04, .037], tip: [.022, .02, .02], far: [.03, .028, .026], head: [.035, .03, .03], breast: [.06, .052, .048], back: [.03, .028, .027], belly: [.06, .052, .048], tail: [.03, .028, .027], tailEnd: [.03, .028, .027], split: 2, fan: .14, bill: [.02, .02, .02] };
  function bird(S) { // faces -z, wings along x
    const m = maker(), lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), n = 14, ln = S.len, nose = -ln * .46;
    const body = [[0, .10], [.05, .34], [.12, .60], [.20, .66], [.32, .95], [.45, 1], [.60, .82], [.75, .50], [.86, .28]]; const rows = body.map(([t, r]) => { const z = nose + ln * t, a = []; for (let i = 0; i <= n; i++) { const q = i / n * 6.28318, c = Math.cos(q), s = Math.sin(q), up = c > .1, col = t < .22 ? S.head : t < .40 ? (up && t > .30 ? S.back : S.breast) : up ? S.back : S.belly; a.push(m.v([s * r * S.girth, c * r * S.girth * .92, z], [s, c, (t - .4) * .5], col)); } return a; }); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) m.tri(rows[j][i], rows[j + 1][i], rows[j][i + 1], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
    { const k = S.big ? 1 : 0, L = S.girth * (k ? 2.1 : .55), g = S.girth * (k ? .42 : .2), tip = m.v([0, -g * (k ? 1.6 : 1.1), nose - L], [0, 0, -1], S.bill), b = [[0, g * (k ? 1.5 : .9)], [g, 0], [0, -g], [-g, 0]].map(([x, y]) => m.v([x, y, nose + S.girth * .25], [x / g, y / g, -.3], S.bill)); for (let i = 0; i < 4; i++) m.tri(tip, b[(i + 1) % 4], b[i]); }
    const up = [0, 1, 0], sheet = (g, flip) => { for (let j = 0; j < g.length - 1; j++) for (let i = 0; i < g[j].length - 1; i++) { const a = g[j][i], b = g[j][i + 1], c = g[j + 1][i], d = g[j + 1][i + 1]; flip ? m.tri(a, c, b, b, c, d) : m.tri(a, b, c, b, d, c); } };
    // tail: a fan with a rounded or wedged end
    { const g = [], z0 = nose + ln * .80, L = ln * .34; for (let j = 0; j <= 3; j++) { const t = j / 3, a = []; for (let i = 0; i <= 8; i++) { const u = i / 4 - 1, e = u * S.fan * 1.5, l = L * t * (1 - .22 * u * u); a.push(m.v([Math.sin(e) * l + u * S.girth * .45, .002, z0 + Math.cos(e) * l], up, lerp(S.tail, S.tailEnd, ss(.35, .75, t)))); } g.push(a); } sheet(g, true); }
    for (const e of [1, -1]) {
      const lead = t => -S.chord * (.46 + .30 * Math.sin(Math.min(1, t / .55) * 1.5708) - .62 * Math.max(0, t - .5) ** 1.25 * (S.split > 1 ? 2.6 : 1.25)), chord = t => S.chord * (S.split > 1 ? 1.05 * (1 - t) ** .75 + .06 : .98 + .10 * Math.sin(t * 3.1416) - .30 * ss(.35, 1, t)), cols = (t, c) => { const edge = ss(.42, .60, c), out = ss(.70, .84, t); return [lerp(lerp(S.top, S.far, edge * .75), S.tip, out), lerp(lerp(S.under, S.far, edge), S.tip, out)]; };
      const end = Math.min(1, S.split), g = []; for (let j = 0; j <= 12; j++) { const t = j / 12 * end, a = []; for (let i = 0; i <= 5; i++) { const c = i / 5, [A, B] = cols(t, c); a.push(m.v([e * t * S.h, S.chord * .07 * Math.sin(c * 2.6) * (1 - t * .6) + S.girth * .35, lead(t) + chord(t) * c - S.len * .06], [0, 1, (c - .35) * .35], A, B, e * t, 0)); } g.push(a); } sheet(g, e < 0);
      if (S.split < 1) { const F = 6, x0 = S.split, z0 = lead(x0) - S.len * .06, w = chord(x0); for (let f = 0; f < F; f++) { const q = f / (F - 1), ang = -.10 + q * .62, L = S.h * (1 - x0) * (1.0 + .10 * Math.sin(q * 3.14) - .30 * q), c0 = q * .84, a = []; for (let j = 0; j <= 4; j++) { const t = j / 4 - .06, wd = w / F * 1.25 * (t < .35 ? 1.12 : 1.05 - t * .55) / 2, cx = x0 * S.h + Math.cos(ang) * L * t, cz = z0 + w * (c0 + .08) + Math.sin(ang) * L * t, sx = -Math.sin(ang) * wd, sz = Math.cos(ang) * wd, y = S.girth * .35 + S.chord * (.10 * t * t + .012 * (F - f) * t), wv = e * Math.min(1, (cx) / S.h); const col = lerp(cols(x0, c0)[0], S.tip, ss(0, .3, t)), cb = lerp(cols(x0, c0)[1], S.tip, ss(0, .3, t)); a.push([m.v([e * (cx - sx), y, cz - sz], up, col, cb, wv, 0), m.v([e * (cx + sx), y, cz + sz], up, col, cb, wv, 0)]); } sheet(a, e < 0); } }
    }
    return m.done();
  }
  return { cable: line3, STOPS, shore, cabin, bird, KITE, EAGLE, HORNBILL, SWIFT, LAT, LON, DECK, D, HP, path, toXZ, height, terrain, trees, lump, crown, leafTex, bridge, clamp, ss, mix, rnd };
})();
