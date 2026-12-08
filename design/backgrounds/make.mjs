// Generates the two canvas backgrounds: one valley, drawn by day and by night.
// The sheet covers the middle of the screen, so the story lives in the gutters:
// a slope on the left, and on the right an outcrop where someone sits with a laptop.
//
//   node design/backgrounds/make.mjs        → day.svg, night.svg, grain.png next to this file
//
// Rasterise each SVG at 2880×1800 (any headless browser screenshot works), then
//   cwebp -q 80 day.png -o public/bg/day.webp   (same for night), and copy grain.png to public/bg/.
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";

const OUT = path.dirname(new URL(import.meta.url).pathname);
const W = 2880, H = 1800;

/* ---------- seeded randomness ---------- */
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function noise1(seed) {
  const r = rng(seed), v = Array.from({ length: 1024 }, r);
  return (x) => {
    const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
    const a = v[((i % 1024) + 1024) % 1024], b = v[(((i + 1) % 1024) + 1024) % 1024];
    return a + (b - a) * t;
  };
}
const f1 = (n) => n.toFixed(1);

/* ---------- geometry ---------- */
// A ridge line: base minus fractal noise, plus optional shaped bumps.
function ridge({ base, amp, freq, oct = 4, seed, bumps = [] }) {
  const n = noise1(seed), pts = [];
  for (let x = -40; x <= W + 40; x += 10) {
    let s = 0, a = 1, norm = 0;
    for (let o = 0; o < oct; o++) { s += n(x * freq * 2 ** o + o * 97) * a; norm += a; a /= 2; }
    let y = base - amp * (s / norm);
    for (const b of bumps) y -= b.h * Math.exp(-(((x - b.x) / b.w) ** 2));
    pts.push([x, y]);
  }
  return pts;
}
const area = (pts) => `M${pts.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}L${W + 40},${H + 40}L-40,${H + 40}Z`;
function yAt(pts, x) {
  for (let i = 1; i < pts.length; i++) if (pts[i][0] >= x) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
  }
  return pts.at(-1)[1];
}
// A hand-placed polyline, smoothed and roughened so it reads as ground, not geometry.
function shaped(points, seed, rough = 10) {
  const n = noise1(seed), out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[i + 1];
    const steps = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 10));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, e = t * t * (3 - 2 * t);
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * e;
      out.push([x, y + (n(x * 0.02) - 0.5) * rough + (n(x * 0.11 + 40) - 0.5) * rough * 0.4]);
    }
  }
  out.push(points.at(-1));
  return out;
}

// The same land in both scenes.
const far = ridge({ base: 1010, amp: 230, freq: 0.0016, seed: 11, bumps: [{ x: 1900, w: 260, h: 120 }, { x: 700, w: 300, h: 60 }] });
const mid = ridge({ base: 1110, amp: 150, freq: 0.0022, seed: 23, bumps: [{ x: 300, w: 420, h: 160 }] });
const valley = ridge({ base: 1190, amp: 55, freq: 0.003, oct: 3, seed: 37 });
const cliff = shaped([[2280, 1500], [2500, 1150], [2660, 760], [2780, 420], [2900, 300], [2900, 1500]], 41, 26); // steep wall far right
const outcrop = shaped([[1900, 1820], [2140, 1420], [2300, 1240], [2400, 1168], [2470, 1150], [2590, 1158], [2680, 1210], [2800, 1260], [2920, 1250], [2920, 1820]], 53, 14);
const slope = shaped([[-40, 640], [120, 760], [300, 960], [430, 1180], [520, 1450], [600, 1820]], 67, 22);
const SEAT = [2520, 1152]; // where the figure sits on the outcrop

const riverPath = "M1330,1176 C1180,1200 1040,1214 980,1246 C900,1290 1060,1316 960,1360 C820,1420 640,1440 560,1520 C500,1590 520,1700 470,1820 L700,1820 C720,1700 700,1610 760,1550 C860,1460 1060,1440 1110,1370 C1160,1300 1020,1280 1080,1240 C1140,1206 1250,1196 1370,1178 Z";

/* ---------- pieces ---------- */
function cloud({ cx, cy, w, h, n, seed, s = 1 }) {
  const r = rng(seed), circles = [];
  for (let i = 0; i < n; i++) {
    const u = (r() - 0.5) * 2, x = cx + (u * w) / 2;
    const top = h * (1 - u * u) ** 0.8;
    const y = cy - top * (0.25 + 0.75 * r());
    const rad = (40 + r() * 120) * s * (0.6 + 0.4 * (1 - Math.abs(u)));
    circles.push([x, y, rad]);
  }
  circles.sort((a, b) => b[1] - a[1]);
  const body = circles.map(([x, y, rad]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad)}"/>`).join("");
  const mid = circles.map(([x, y, rad]) => `<circle cx="${f1(x + rad * 0.12)}" cy="${f1(y - rad * 0.16)}" r="${f1(rad * 0.82)}"/>`).join("");
  const lit = circles.filter((_, i) => i % 2).map(([x, y, rad]) => `<circle cx="${f1(x + rad * 0.22)}" cy="${f1(y - rad * 0.3)}" r="${f1(rad * 0.55)}"/>`).join("");
  return `<g fill="#aeb0c4">${body}</g><g fill="#dcc8bd" opacity=".9">${mid}</g><g fill="#fbeccd" opacity=".85" filter="url(#bloom)">${lit}</g>`;
}
function grass(pts, from, to, count, seed, colors, hMax = 46) {
  const r = rng(seed); let out = "";
  for (let i = 0; i < count; i++) {
    const x = from + r() * (to - from), y = yAt(pts, x) + 4 + r() * 60 * r();
    const h = 10 + r() * hMax, lean = (r() - 0.35) * h * 0.7;
    out += `<path d="M${f1(x)},${f1(y)}q${f1(lean * 0.3)},${f1(-h * 0.6)} ${f1(lean)},${f1(-h)}" stroke="${colors[Math.floor(r() * colors.length)]}" stroke-width="${f1(1.6 + r() * 2.4)}" fill="none" stroke-linecap="round"/>`;
  }
  return out;
}
// Brush-like strokes that follow a rock face; clipped to it so they never spill.
function strata(pts, from, to, count, seed, colors, slopeDir) {
  const r = rng(seed), id = "clip" + seed;
  const poly = `M${pts.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}L${to + 40},${H + 40}L${from - 40},${H + 40}Z`;
  let s = "";
  for (let i = 0; i < count; i++) {
    const x = from + r() * (to - from), y = yAt(pts, x) + 20 + r() * 700, len = 60 + r() * 220;
    const dx = len / Math.hypot(1, slopeDir), dy = (slopeDir * len) / Math.hypot(1, slopeDir);
    s += `<path d="M${f1(x)},${f1(y)}q${f1(dx * 0.5)},${f1(dy * 0.5 + (r() - 0.5) * 30)} ${f1(dx)},${f1(dy)}" stroke="${colors[Math.floor(r() * colors.length)]}" stroke-width="${f1(6 + r() * 18)}" opacity="${(0.25 + r() * 0.4).toFixed(2)}" fill="none" stroke-linecap="round"/>`;
  }
  return `<clipPath id="${id}"><path d="${poly}"/></clipPath><g clip-path="url(#${id})" filter="url(#rock)">${s}</g>`;
}
// Lower folds of a range, each a little lighter: reads as depth without drawing every peak.
function folds(pts, n, colors, seed) {
  let out = "";
  for (let k = 1; k <= n; k++) {
    const nz = noise1(seed + k);
    const p = pts.map(([x, y]) => [x, y + k * 34 + (nz(x * 0.004) - 0.5) * 70]);
    out += `<path d="${area(p)}" fill="${colors[k - 1]}" opacity=".7"/>`;
  }
  return out;
}
// Soft clumps of trees scattered along the valley floor.
function trees(pts, seed) {
  const r = rng(seed); let out = "";
  for (let i = 0; i < 160; i++) {
    const x = r() * W, y = yAt(pts, x) + 8 + r() ** 1.6 * 520, s = 4 + (y - 1180) * 0.03 + r() * 6;
    out += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(s * 1.6)}" ry="${f1(s)}" fill="${["#4f6b3a", "#5d7a40", "#3f5a35"][i % 3]}" opacity=".75"/>`;
  }
  return `<g filter="url(#paint)">${out}</g>`;
}
// Seated, knees up, laptop on lap, facing left into the valley. Origin = seat.
function figure(fill, screen) {
  return `<g transform="translate(${SEAT[0]},${SEAT[1]}) scale(1.05)">
    <path d="M2,-4 L-36,-38 L-52,-3" stroke="${fill}" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M10,-88 C18,-70 20,-38 12,-4 L-14,-4 C-18,-34 -16,-64 -8,-86 Z" fill="${fill}"/>
    <circle cx="-2" cy="-100" r="12" fill="${fill}"/>
    <path d="M-1,-80 L-30,-50" stroke="${fill}" stroke-width="8" stroke-linecap="round"/>
    <path d="M-50,-40 L-22,-36" stroke="${fill}" stroke-width="4" stroke-linecap="round"/>
    <path d="M-48,-42 L-41,-70 L-37,-69 L-44,-41 Z" fill="${screen}"/>
  </g>`;
}

/* ---------- day ---------- */
function day() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2f5f9e"/><stop offset=".38" stop-color="#5f8fc4"/>
    <stop offset=".58" stop-color="#9dbad6"/><stop offset=".68" stop-color="#e6dcc6"/></linearGradient>
  <radialGradient id="puff" cx=".42" cy=".36" r=".62" fx=".62" fy=".24">
    <stop offset="0" stop-color="#fff4dc"/><stop offset=".42" stop-color="#f1d9b2"/>
    <stop offset=".78" stop-color="#c9b9bb"/><stop offset="1" stop-color="#a7a9bd"/></radialGradient>
  <linearGradient id="far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f8bb7"/><stop offset=".3" stop-color="#9fb2cc"/></linearGradient>
  <linearGradient id="mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#617f8f"/><stop offset=".22" stop-color="#7f9a7c"/></linearGradient>
  <linearGradient id="valley" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcc574"/><stop offset=".25" stop-color="#93ac52"/><stop offset=".6" stop-color="#6d8c45"/></linearGradient>
  <linearGradient id="cliff" x1="1" y1="0" x2="0" y2=".6"><stop offset="0" stop-color="#6e6347"/><stop offset=".5" stop-color="#556545"/><stop offset="1" stop-color="#4a5f4f"/></linearGradient>
  <linearGradient id="outcrop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d8a43"/><stop offset=".18" stop-color="#4f6a3b"/><stop offset=".6" stop-color="#34482f"/></linearGradient>
  <linearGradient id="slope" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b6f55"/><stop offset=".35" stop-color="#6f7c45"/><stop offset=".8" stop-color="#3f5634"/></linearGradient>
  <linearGradient id="river" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9eef0"/><stop offset="1" stop-color="#a9c0d6"/></linearGradient>
  <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#e7e4dd" stop-opacity="0"/><stop offset=".66" stop-color="#efe6d4" stop-opacity=".55"/><stop offset=".74" stop-color="#efe6d4" stop-opacity="0"/></linearGradient>
  <filter id="paint" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="4"/>
    <feDisplacementMap in="SourceGraphic" scale="46"/><feGaussianBlur stdDeviation="2.2"/></filter>
  <filter id="bloom" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
  <filter id="rock" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency=".02" numOctaves="2" seed="12"/><feDisplacementMap in="SourceGraphic" scale="18"/></filter>
  <filter id="soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="26"/></filter>
  <filter id="mottle" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".0035 .007" numOctaves="4" seed="9"/>
    <feColorMatrix type="matrix" values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  1.6 0 0 0 -.55"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<g filter="url(#soft)" fill="#fff" opacity=".22">
  ${Array.from({ length: 16 }, (_, i) => { const r = rng(300 + i); return `<ellipse cx="${f1(r() * W)}" cy="${f1(80 + r() * 520)}" rx="${f1(260 + r() * 420)}" ry="${f1(18 + r() * 30)}" transform="rotate(-24 ${f1(r() * W)} ${f1(300)})"/>`; }).join("")}
</g>
<g filter="url(#paint)">
  ${cloud({ cx: 2470, cy: 860, w: 980, h: 640, n: 110, seed: 5, s: 1.25 })}
  ${cloud({ cx: 1600, cy: 900, w: 700, h: 280, n: 50, seed: 6 })}
  ${cloud({ cx: 380, cy: 930, w: 820, h: 210, n: 50, seed: 7, s: 0.8 })}
  ${cloud({ cx: 640, cy: 420, w: 520, h: 120, n: 22, seed: 8, s: 0.55 })}
</g>
<path d="${area(far)}" fill="url(#far)"/>
${folds(far, 3, ["#8299c0", "#93a8c8", "#a7b8d2"], 91)}
<rect width="${W}" height="${H}" fill="url(#haze)"/>
<path d="${area(mid)}" fill="url(#mid)"/>
<path d="${area(valley)}" fill="url(#valley)"/>
${trees(valley, 93)}
<path d="${riverPath}" fill="url(#river)" filter="url(#paint)"/>
<path d="M${cliff.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}Z" fill="url(#cliff)"/>
${strata(cliff, 2260, 2900, 140, 81, ["#8a7357", "#7d6a4e", "#4f5f44", "#a08263", "#3f4f3c"], -1.9)}
<path d="M${cliff.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}" fill="none" stroke="#e6c79a" stroke-width="5" opacity=".45"/>
<path d="M${outcrop.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}Z" fill="url(#outcrop)"/>
${grass(outcrop, 2080, 2900, 520, 71, ["#c9d06a", "#a9bd55", "#7f9a45", "#e1d98a"])}
<path d="M${slope.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}L-40,1840Z" fill="url(#slope)"/>
${strata(slope, -40, 620, 120, 83, ["#a07a63", "#8d6c56", "#6b7a46", "#b58e70", "#4b5f3a"], 1.6)}
<path d="M${slope.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}" fill="none" stroke="#e8d09c" stroke-width="5" opacity=".4"/>
${grass(slope.map(([x, y]) => [x, y]), 0, 560, 220, 73, ["#b9c561", "#8fa94c", "#6d8a3f"], 38)}
${figure("#26302a", "#cfd8dd")}
<rect width="${W}" height="${H}" filter="url(#mottle)" style="mix-blend-mode:soft-light" opacity=".9"/>
</svg>`;
}

/* ---------- night ---------- */
function night() {
  const r = rng(909); let stars = "", bright = "";
  // Milky Way runs from the lower left to the upper right; stars crowd toward it.
  const band = (x, y) => Math.abs((y - (1300 - x * 0.42)) / 260);
  let placed = 0;
  while (placed < 3400) {
    const x = r() * W, y = r() * 1250;
    if (r() > 0.22 + 0.78 * Math.exp(-(band(x, y) ** 2))) continue;
    placed++;
    stars += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(0.6 + r() ** 3 * 1.8)}" fill="#fff" opacity="${(0.35 + r() * 0.65).toFixed(2)}"/>`;
  }
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = r() * 1150, s = 1.8 + r() * 1.6, tint = ["#fff", "#dfe8ff", "#ffeccc"][i % 3];
    bright += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(s * 5)}" fill="url(#glow)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(s)}" fill="${tint}"/>`;
  }
  const dust = Array.from({ length: 26 }, (_, i) => {
    const q = rng(500 + i), t = q(), x = t * W, y = 1300 - x * 0.42 + (q() - 0.5) * 220;
    const c = ["#5b4c5e", "#6d5a4a", "#3d3c5c", "#7a6650"][i % 4];
    return `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(160 + q() * 260)}" ry="${f1(60 + q() * 110)}" fill="${c}" opacity="${(0.18 + q() * 0.22).toFixed(2)}" transform="rotate(-23 ${f1(x)} ${f1(y)})"/>`;
  }).join("");
  const lanes = Array.from({ length: 10 }, (_, i) => {
    const q = rng(700 + i), x = q() * W, y = 1300 - x * 0.42 + (q() - 0.5) * 80;
    return `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(120 + q() * 200)}" ry="${f1(14 + q() * 26)}" fill="#05070d" opacity=".55" transform="rotate(-23 ${f1(x)} ${f1(y)})"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#03050b"/><stop offset=".45" stop-color="#0a1022"/><stop offset=".66" stop-color="#1b2138"/></linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="#cfe0ff" stop-opacity=".55"/><stop offset="1" stop-color="#cfe0ff" stop-opacity="0"/></radialGradient>
  <radialGradient id="screen"><stop offset="0" stop-color="#bcd4ff" stop-opacity=".55"/><stop offset=".4" stop-color="#8fb0ff" stop-opacity=".16"/><stop offset="1" stop-color="#8fb0ff" stop-opacity="0"/></radialGradient>
  <linearGradient id="far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#171d33"/><stop offset=".3" stop-color="#1b2238"/></linearGradient>
  <linearGradient id="river" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4566"/><stop offset="1" stop-color="#1a2134"/></linearGradient>
  <filter id="nebula" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="55"/></filter>
  <filter id="lane" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22"/></filter>
  <filter id="paint" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="34"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<g filter="url(#nebula)">${dust}</g>
<g filter="url(#lane)">${lanes}</g>
${stars}${bright}
<path d="${area(far)}" fill="url(#far)"/>
<path d="${area(mid)}" fill="#121828"/>
<path d="${area(valley)}" fill="#0d1220"/>
<path d="${riverPath}" fill="url(#river)" filter="url(#paint)" opacity=".75"/>
<path d="M${cliff.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}Z" fill="#0a0e18"/>
<path d="M${outcrop.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}Z" fill="#070a12"/>
${grass(outcrop, 2080, 2900, 520, 71, ["#0b101a", "#101624", "#070a12"])}
<path d="M${slope.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}L-40,1840Z" fill="#070a12"/>
${grass(slope, 0, 560, 220, 73, ["#0b101a", "#070a12"], 38)}
<path d="M${cliff.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}" fill="none" stroke="#2a3350" stroke-width="4" opacity=".7"/>
<path d="M${slope.map(([x, y]) => `${f1(x)},${f1(y)}`).join("L")}" fill="none" stroke="#252d48" stroke-width="4" opacity=".7"/>
<circle cx="${SEAT[0] - 40}" cy="${SEAT[1] - 58}" r="150" fill="url(#screen)"/>
${figure("#04060b", "#d9e6ff")}
</svg>`;
}

/* ---------- grain tile: a 160px PNG of faint speckle, tiled over either scene ---------- */
function grainPng(size = 160, seed = 2) {
  const r = rng(seed), raw = Buffer.alloc((size * 2 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 2 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const o = y * (size * 2 + 1) + 1 + x * 2, v = r();
      raw[o] = v > 0.5 ? 255 : 0; raw[o + 1] = Math.round(Math.abs(v - 0.5) * 2 * 26);
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 4; // grey + alpha
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

fs.writeFileSync(path.join(OUT, "day.svg"), day());
fs.writeFileSync(path.join(OUT, "night.svg"), night());
fs.writeFileSync(path.join(OUT, "grain.png"), grainPng());
console.log("wrote day.svg, night.svg, grain.png");
