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
  return { at, set, rise };
})();
