// Sun position for Langkawi (NOAA method). Times are Malaysia time, UTC+8.
const Sun = (() => {
  const r = Math.PI / 180, LAT = 6.38655 * r, LON = 99.66198;
  // y, m (1-12), d, minutes after local midnight -> {el, az} in degrees; el includes refraction
  function at(y, m, d, min) {
    const jd = Date.UTC(y, m - 1, d) / 864e5 + 2440587.5 + (min - 480) / 1440, T = (jd - 2451545) / 36525;
    const L0 = 280.46646 + T * (36000.76983 + T * .0003032), M = (357.52911 + T * (35999.05029 - .0001537 * T)) * r, e = .016708634 - T * .000042037;
    const C = Math.sin(M) * (1.914602 - T * .004817) + Math.sin(2 * M) * (.019993 - .000101 * T) + Math.sin(3 * M) * .000289;
    const om = (125.04 - 1934.136 * T) * r, lam = (L0 + C - .00569 - .00478 * Math.sin(om)) * r, ob = (23.439291 - .0130042 * T + .00256 * Math.cos(om)) * r;
    const dec = Math.asin(Math.sin(ob) * Math.sin(lam)), v = Math.tan(ob / 2) ** 2, l = L0 * r;
    const eq = 4 / r * (v * Math.sin(2 * l) - 2 * e * Math.sin(M) + 4 * e * v * Math.sin(M) * Math.cos(2 * l) - .5 * v * v * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * M));
    const H = ((min + eq + 4 * LON - 480) / 4 - 180) * r;
    const el = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H)) / r;
    const az = (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)) / r + 180 + 360) % 360;
    const q = Math.max(el, -1.9); return { el: el + 1.02 / Math.tan((q + 10.3 / (q + 5.11)) * r) / 60, az, geo: el };
  }
  // first minute after 17:00 when the upper limb is below `alt` degrees (apparent)
  function set(y, m, d, alt) { let a = 1020, b = 1260; for (let i = 0; i < 30; i++) { const c = (a + b) / 2; if (at(y, m, d, c).el + .267 > alt) a = c; else b = c; } return a; }
  // first minute of the morning when the upper limb stands above `alt`
  function rise(y, m, d, alt) { let a = 330, b = 520; for (let i = 0; i < 30; i++) { const c = (a + b) / 2; if (at(y, m, d, c).el + .267 < alt) a = c; else b = c; } return a; }
  // the moon, to a fraction of a degree (Schlyter's short series): {el, az} and lit, the share of the disc in sunlight
  function moon(y, m, d, min) {
    const n = Date.UTC(y, m - 1, d) / 864e5 - 10956 + (min - 480) / 1440, N = (125.1228 - .0529538083 * n) * r, w = 318.0634 + .1643573223 * n, M = 115.3654 + 13.0649929509 * n, i = 5.1454 * r, e = .0549, Mr = M * r;
    let E = Mr + e * Math.sin(Mr) * (1 + e * Math.cos(Mr)); for (let k = 0; k < 3; k++) E -= (E - e * Math.sin(E) - Mr) / (1 - e * Math.cos(E));
    const xv = Math.cos(E) - e, yv = Math.sqrt(1 - e * e) * Math.sin(E), u = Math.atan2(yv, xv) + w * r, ws = 282.9404 + 4.70935e-5 * n, Ms = (356.047 + .9856002585 * n) * r, Ls = ws * r + Ms, Lm = N + (w + M) * r, D = Lm - Ls, F = Lm - N;
    let lon = Math.atan2(Math.sin(N) * Math.cos(u) + Math.cos(N) * Math.sin(u) * Math.cos(i), Math.cos(N) * Math.cos(u) - Math.sin(N) * Math.sin(u) * Math.cos(i)), lat = Math.asin(Math.sin(u) * Math.sin(i)), R = 60.2666 * Math.hypot(xv, yv);
    lon += (-1.274 * Math.sin(Mr - 2 * D) + .658 * Math.sin(2 * D) - .186 * Math.sin(Ms) - .059 * Math.sin(2 * Mr - 2 * D) - .057 * Math.sin(Mr - 2 * D + Ms) + .053 * Math.sin(Mr + 2 * D) + .046 * Math.sin(2 * D - Ms) + .041 * Math.sin(Mr - Ms) - .035 * Math.sin(D) - .031 * Math.sin(Mr + Ms)) * r;
    lat += (-.173 * Math.sin(F - 2 * D) - .055 * Math.sin(Mr - F - 2 * D) - .046 * Math.sin(Mr + F - 2 * D) + .033 * Math.sin(F + 2 * D) + .017 * Math.sin(2 * Mr + F)) * r; R -= .58 * Math.cos(Mr - 2 * D) + .46 * Math.cos(2 * D);
    const ob = (23.4393 - 3.563e-7 * n) * r, x = Math.cos(lon) * Math.cos(lat), q = Math.sin(lon) * Math.cos(lat), z = Math.sin(lat), ra = Math.atan2(q * Math.cos(ob) - z * Math.sin(ob), x), dec = Math.asin(q * Math.sin(ob) + z * Math.cos(ob));
    const H = ((Ls / r + 180 + (((min - 480) / 1440) % 1) * 360 + LON) * r) - ra, el = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H)), az = (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)) / r + 540) % 360;
    const sunLon = Ls + 1.915 * r * Math.sin(Ms); return { el: (el - Math.asin(1 / R) * Math.cos(el)) / r, az, lit: (1 - Math.cos(lat) * Math.cos(lon - sunLon)) / 2 };
  }
  return { at, set, rise, moon };
})();
