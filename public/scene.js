// 3D trucks, highway and the three stages of the Perfectly Dispatched site. Needs three.js r160 as window.THREE.
window.UP = (() => {
'use strict';
const T = THREE, PI = Math.PI, V = (x, y, z) => new T.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- geometry helpers ---------- */
// smooth normals across soft edges, keep hard edges hard
const crease = (g, a = .75) => {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, n = p.count, F = [], W = [], H = new Map(), cs = Math.cos(a), A = V(), B = V(), C = V();
  const key = i => Math.round(p.getX(i) * 2e3) + ',' + Math.round(p.getY(i) * 2e3) + ',' + Math.round(p.getZ(i) * 2e3);
  for (let i = 0; i < n; i += 3) {
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A);
    const f = B.clone().cross(C), l = f.length(); F.push(l ? f.divideScalar(l) : V(0, 1, 0)); W.push(l);
    for (let k = 0; k < 3; k++) { const q = key(i + k); H.has(q) ? H.get(q).push(i / 3) : H.set(q, [i / 3]); }
  }
  const N = new Float32Array(n * 3), s = V();
  for (let i = 0; i < n; i++) {
    const f = F[i / 3 | 0]; s.set(0, 0, 0);
    for (const j of H.get(key(i))) if (F[j].dot(f) > cs) s.addScaledVector(F[j], W[j] + 1e-6);
    s.normalize(); N[i * 3] = s.x; N[i * 3 + 1] = s.y; N[i * 3 + 2] = s.z;
  }
  g.setAttribute('normal', new T.BufferAttribute(N, 3)); return g;
};
// polygon with rounded corners
const rpoly = (pts, r) => {
  const s = new T.Shape(), n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], d = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]);
    const t = Math.min(r, d(a, p) / 2, d(b, p) / 2), q = (u) => { const l = d(u, p); return [p[0] + (u[0] - p[0]) * t / l, p[1] + (u[1] - p[1]) * t / l]; };
    const e = q(a), f = q(b); i ? s.lineTo(...e) : s.moveTo(...e); s.quadraticCurveTo(p[0], p[1], ...f);
  }); s.closePath(); return s;
};
const slab = (shape, depth, b = .05, seg = 3) => {
  const g = new T.ExtrudeGeometry(shape, { depth: Math.max(depth - 2 * b, .001), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: Math.min(seg, 2), curveSegments: 9 });
  g.translate(0, 0, -(Math.max(depth - 2 * b, .001)) / 2); return crease(g);
};
const rbox = (w, h, d, r = .05) => {
  const b = Math.min(r * .6, d / 2 - .002, w / 4, h / 4), x = w / 2 - b, y = h / 2 - b;
  const g = new T.ExtrudeGeometry(rpoly([[-x, -y], [x, -y], [x, y], [-x, y]], r), { depth: Math.max(d - 2 * b, .001), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: Math.max(w, h) > .5 ? 4 : 2 }); g.translate(0, 0, -Math.max(d - 2 * b, .001) / 2); return crease(g);
};
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const cyl = (r, h, s = 20) => new T.CylinderGeometry(r, r, h, s);
// collects parts and bakes one mesh per material
class Kit {
  constructor() { this.b = {}; }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.mx(mat, geo, new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(1, 1, 1))); }
  mx(mat, geo, m) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m); (this.b[mat] ??= []).push(g); return this; }
  geo(k) {
    const L = this.b[k], n = L.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
    for (const g of L) { P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); return g;
  }
  bake(mats) { const G = new T.Group(); for (const k in this.b) { const m = new T.Mesh(this.geo(k), mats[k]); m.castShadow = !/lamp|glass/.test(k); m.receiveShadow = true; G.add(m); } return G; }
}

/* ---------- textures ---------- */
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const paintSide = (c, w, h, text, L) => {
  c.fillStyle = '#f5f6f4'; c.fillRect(0, 0, w, h);
  // livery: a slanted red block at the nose end
  c.fillStyle = '#e2361d'; c.beginPath(); c.moveTo(w, 0); c.lineTo(w * .905, 0); c.lineTo(w * .855, h); c.lineTo(w, h); c.fill();
  c.fillStyle = '#0a2229'; c.beginPath(); c.moveTo(w * .893, 0); c.lineTo(w * .881, 0); c.lineTo(w * .831, h); c.lineTo(w * .843, h); c.fill();
  const n = Math.round(L / 1.05); for (let i = 1; i < n; i++) { c.fillStyle = 'rgba(10,34,41,.10)'; c.fillRect(i * w / n - 1.5, 0, 3, h); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(i * w / n + 1.5, 0, 2, h); }
  if (!text) return;
  let s = h * .62; const max = w * .74, F = () => { c.font = `800 ${s}px Archivo, Arial, sans-serif`; try { c.fontStretch = 'expanded'; } catch (e) { } };
  F(); const m = c.measureText(text).width; if (m > max) { s *= max / m; F(); }
  c.fillStyle = '#0a2229'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w * .42, h * .53);
};
let glowT; const glowTex = () => glowT ??= cv(128, 128, (c, w) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });

/* ---------- wheels ---------- */
const wheelKit = (r, w, deep) => {
  const k = new Kit(), L = (p, s = 26) => crease(new T.LatheGeometry(p.map(q => new T.Vector2(q[0], q[1])), s).rotateX(PI / 2), .6), o = w / 2;
  k.add('rubber', L([[r * .62, -o], [r * .9, -o], [r * .975, -o * .82], [r, -o * .6], [r, o * .6], [r * .975, o * .82], [r * .9, o], [r * .62, o - .02]].reverse()));
  
  const d = deep ? o - .2 : o - .05;
  k.add('chrome', L([[.001, d + .14], [r * .17, d + .14], [r * .2, d + .02], [r * .5, d], [r * .55, d + .03], [r * .6, o - .02], [r * .645, o + .008], [r * .645, o - .05], [r * .6, -o]].reverse()));
  for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; k.add('dark', cyl(r * .068, .02, 7), Math.cos(a) * r * .41, Math.sin(a) * r * .41, d + .012, PI / 2); k.add('chrome', cyl(r * .034, .05, 5), Math.cos(a + .31) * r * .29, Math.sin(a + .31) * r * .29, d + .03, PI / 2); }
  return k;
};

/* ---------- trucks ---------- */
const mats = () => ({
  paint: new T.MeshPhysicalMaterial({ color: 0xc9230c, metalness: .1, roughness: .34, clearcoat: 1, clearcoatRoughness: .07 }),
  white: new T.MeshStandardMaterial({ color: 0xf1f3f1, metalness: 0, roughness: .38 }),
  dark: new T.MeshStandardMaterial({ color: 0x15191b, metalness: .2, roughness: .62 }),
  rubber: new T.MeshStandardMaterial({ color: 0x101213, roughness: .93 }),
  chrome: new T.MeshStandardMaterial({ color: 0xe9eef0, metalness: 1, roughness: .15 }),
  alu: new T.MeshStandardMaterial({ color: 0xb4bdc1, metalness: .85, roughness: .4 }),
  glass: new T.MeshPhysicalMaterial({ color: 0x08161d, metalness: .1, roughness: .05, clearcoat: 1, clearcoatRoughness: .02 }),
  lampW: new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffeec4, emissiveIntensity: 1.2, roughness: .2 }),
  lampR: new T.MeshStandardMaterial({ color: 0x8a0f05, emissive: 0xff2410, emissiveIntensity: 1 }),
  lampA: new T.MeshStandardMaterial({ color: 0xa35408, emissive: 0xff9326, emissiveIntensity: 1 })
});
const path = f => { const s = new T.Shape(); f(s); s.closePath(); return s; };
// front end shared by both cabs: fx is the nose, wx the steer axle
const nose = (k, fx, wx, r, hw) => {
  const y = r + .03, R = r + .17, a = Math.asin(.23 / R), top = y + R + .2;
  const f = path(s => { s.moveTo(wx - 1.02, y + .2); s.bezierCurveTo(wx - .92, top - .12, wx - .5, top + .04, wx + .1, top); s.bezierCurveTo(fx - .42, top - .04, fx - .06, top - .22, fx - .03, y + .42); s.lineTo(fx - .03, y + .23); s.lineTo(wx + R * Math.cos(a), y + .23); s.absarc(wx, y, R, a, PI - a, false); });
  for (const z of [-1, 1]) {
    k.add('paint', slab(f, .56, .07), 0, 0, z * (hw - .3));
    k.add('chrome', rbox(.5, .3, .16, .06), fx - .08, y + .72, z * (hw - .36), 0, PI / 2);
    k.add('lampW', rbox(.4, .2, .18, .05), fx - .055, y + .72, z * (hw - .36), 0, PI / 2);
    k.add('lampA', rbox(.12, .1, .06, .02), wx + .1, top + .06, z * (hw - .05));
    k.add('lampW', rbox(.24, .1, .1, .03), fx + .17, .55, z * (hw - .4), 0, PI / 2);
  }
  k.add('chrome', rbox(1.28, .98, .16, .16), fx + .05, y + .78, 0, 0, PI / 2); k.add('dark', rbox(1.12, .82, .18, .1), fx + .06, y + .78, 0, 0, PI / 2);
  for (let i = 0; i < 7; i++) k.add('chrome', box(.03, .035, 1.08), fx + .15, y + .46 + i * .108, 0);
  k.add('paint', rbox(hw * 2 - .04, .46, .4, .12), fx + .02, .64, 0, 0, PI / 2); k.add('dark', rbox(1.1, .16, .1, .04), fx + .2, .58, 0, 0, PI / 2); k.add('dark', rbox(hw * 1.8, .12, .3, .04), fx - .02, .36, 0, 0, PI / 2);
};
const pane = (k, x0, y0, x1, y1, off, w) => { // glass laid on the windshield slope
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), n = V(-dy / l, dx / l, 0), m = new T.Matrix4().makeBasis(V(0, 0, -1), V(-dx / l, -dy / l, 0), n);
  m.setPosition((x0 + x1) / 2 + n.x * off, (y0 + y1) / 2 + n.y * off, 0); k.mx('glass', rbox(w, l * .86, .04, .09), m);
  for (const s of [-1, 1]) { const q = m.clone(); q.setPosition(x1 - dx * .22 + n.x * (off + .035), y1 - dy * .22 + n.y * (off + .035), s * w * .22); k.mx('dark', box(.02, .5, .02).rotateZ(s * .9), q); }
};
const sides = (k, w, win, seams, handle) => {
  for (const z of [-1, 1]) {
    win.forEach(p => { k.add('dark', slab(rpoly(p, .1), .03, .012), 0, 0, z * w); const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]); k.add('glass', slab(rpoly(p.map(q => [c[0] + (q[0] - c[0]) * .92, c[1] + (q[1] - c[1]) * .9]), .08), .04, .01), 0, 0, z * (w + .008)); });
    seams.forEach(s => k.add('dark', box(s[2], s[3], .012), s[0], s[1], z * (w + .001)));
    k.add('chrome', rbox(.26, .05, .05, .02), handle[0], handle[1], z * (w + .035));
  }
};
const mirrors = (k, x, y, w) => { for (const z of [-1, 1]) { k.add('dark', rbox(.12, .62, .28, .05), x, y, z * (w + .36)); k.add('chrome', box(.012, .52, .2), x - .066, y, z * (w + .36)); k.add('dark', box(.05, .04, .34), x, y + .2, z * (w + .14)); k.add('dark', box(.05, .04, .34), x, y - .2, z * (w + .14)); } };

function truck(kind, text = 'Dispatched!', long = 12.6, open = false) {
  const M = mats(), k = new Kit(), G = new T.Group(), body = new T.Group(), W = [], big = kind !== 'box';
  let x0, L, H, y0, r = big ? .52 : .48, front;
  if (big) {
    front = 6.2; x0 = kind === 'reefer' ? -1.18 : -.78; L = long; H = 2.92; y0 = 1.16;
    k.add('paint', slab(path(s => { s.moveTo(0, 1.1); s.lineTo(0, 3.68); s.quadraticCurveTo(0, 3.98, .34, 4); s.bezierCurveTo(1.3, 4.05, 2.1, 3.94, 2.68, 3.5); s.quadraticCurveTo(2.88, 3.36, 2.98, 3.2); s.lineTo(3.64, 2.28); s.lineTo(3.95, 2.14); s.lineTo(3.95, 1.1); }), 2.44, .1, 4));
    k.add('paint', slab(path(s => { s.moveTo(3.6, .98); s.lineTo(3.6, 2.2); s.bezierCurveTo(4.4, 2.2, 5.4, 2.08, 5.9, 1.84); s.quadraticCurveTo(6.08, 1.74, 6.1, 1.5); s.lineTo(6.12, .98); }), 1.7, .13, 4));
    nose(k, front, 4.95, r, 1.24); pane(k, 2.98, 3.2, 3.64, 2.28, .112, 2.16);
    k.add('dark', rbox(2.3, .1, .34, .04), 2.98, 3.42, 0, 0, PI / 2, 0);
    sides(k, 1.225, [[[2.06, 2.42], [2.06, 3.16], [2.78, 3.16], [3.34, 2.42]], [[.55, 2.8], [.55, 3.2], [1.2, 3.2], [1.2, 2.8]]], [[1.92, 2.2, .018, 2], [3.5, 1.78, .018, 1.1], [2.71, 1.2, 1.6, .018]], [2.2, 2.16]);
    mirrors(k, 3.3, 2.72, 1.22);
    for (let i = -2; i < 3; i++) k.add('lampA', rbox(.16, .06, .14, .03), 2.36, 3.83, i * .42);
    for (const z of [-1, 1]) {
      k.add('paint', rbox(2.5, .62, .12, .08), 1.5, .8, z * 1.18); k.add('dark', rbox(.8, .6, .1, .05), 3.22, .8, z * 1.14); k.add('chrome', rbox(.74, .05, .2, .02), 3.22, .62, z * 1.17); k.add('chrome', rbox(.74, .05, .2, .02), 3.22, .94, z * 1.17);
      k.add('chrome', cyl(.09, 2.9), -.2, 2.75, z * 1.02); k.add('alu', cyl(.14, 1.3), -.2, 1.95, z * 1.02); k.add('dark', cyl(.07, .06), -.2, 4.21, z * 1.02);
      k.add('dark', box(8.6, .24, .1), 1.4, .82, z * .44); k.add('dark', box(.04, .6, .62), -2.98, .56, z * .98);
      k.add('alu', box(.13, .92, .13), x0 - 3.3, .72, z * .78); k.add('alu', rbox(.34, .05, .3, .02), x0 - 3.3, .27, z * .78);
      k.add('white', slab(rpoly([[x0 - 4.4, 1.08], [x0 - 4.9, .4], [x0 - L + 3.4, .4], [x0 - L + 3.2, 1.08]], .06), .05, .015), 0, 0, z * 1.2);
      k.add('dark', box(.04, .62, .62), x0 - L + .78, .52, z * .94);
    }
    k.add('dark', rbox(1.1, .12, 1, .05), -1.6, 1.04, 0); k.add('alu', box(.1, .1, 1.56), x0 - 3.3, .9, 0);
    [[4.95, .32, 0], [-.98, .6, 1], [-2.24, .6, 1], [x0 - L + 1.42, .6, 1], [x0 - L + 2.7, .6, 1]].forEach(w => W.push(w));
    if (kind === 'reefer') {
      k.add('white', rbox(.62, 1.95, 2.16, .14), x0 + .3, 2.96, 0); k.add('dark', rbox(1.7, .9, .06, .08), x0 + .62, 3.2, 0, 0, PI / 2);
      for (const z of [-1, 1]) for (let i = 0; i < 6; i++) k.add('dark', box(.4, .035, .02), x0 + .3, 2.5 + i * .1, z * 1.085);
      for (const z of [-1, 1]) k.add('chrome', cyl(.27, 1.5, 28), x0 - 4.9, .78, z * .7, 0, 0, PI / 2);
    }
  } else {
    front = 4.1; x0 = -.24; L = 7.7; H = 2.6; y0 = 1.12;
    k.add('paint', slab(path(s => { s.moveTo(0, 1.02); s.lineTo(0, 2.86); s.quadraticCurveTo(0, 3.02, .18, 3.04); s.lineTo(1.1, 3.06); s.quadraticCurveTo(1.5, 3.06, 1.62, 2.9); s.lineTo(2.36, 2.02); s.lineTo(2.66, 1.9); s.lineTo(2.66, 1.02); }), 2.2, .1, 4));
    k.add('paint', slab(path(s => { s.moveTo(2.36, .92); s.lineTo(2.36, 1.98); s.bezierCurveTo(3, 1.98, 3.5, 1.88, 3.8, 1.66); s.quadraticCurveTo(3.98, 1.56, 4, 1.36); s.lineTo(4.02, .92); }), 1.52, .12, 4));
    nose(k, front, 2.92, r, 1.12); pane(k, 1.62, 2.9, 2.36, 2.02, .112, 1.94);
    sides(k, 1.105, [[[.4, 2.12], [.4, 2.84], [1.44, 2.84], [2.02, 2.12]]], [[.26, 1.98, .018, 1.8], [2.2, 1.62, .018, 1], [1.23, 1.1, 1.95, .018]], [.55, 1.92]);
    mirrors(k, 1.98, 2.42, 1.1); for (let i = -2; i < 3; i++) k.add('lampA', rbox(.16, .06, .12, .03), 1.24, 3.17, i * .36);
    for (const z of [-1, 1]) {
      k.add('dark', box(9.6, .24, .1), -2, .84, z * .44); k.add('chrome', cyl(.3, 1.4, 28), -1.4, .74, z * .82, 0, 0, PI / 2); k.add('dark', rbox(.9, .1, .3, .04), 1.2, .62, z * 1.02); k.add('chrome', rbox(.86, .03, .28, .01), 1.2, .69, z * 1.02);
      k.add('dark', box(.04, .5, .56), x0 - L + 1.3, .52, z * .9); k.add('alu', rbox(2.4, .08, .06, .02), -3.7, .8, z * 1.18); k.add('alu', box(.06, .34, .06), -2.9, .96, z * 1.16); k.add('alu', box(.06, .34, .06), -4.4, .96, z * 1.16);
    }
    k.add('alu', rbox(2.2, .9, .08, .04), x0 - L - .12, .98, 0, 0, PI / 2); W.push([2.92, .3, 0], [x0 - L + 2.1, .58, 1]);
  }
  // the box or trailer
  const cx = x0 - L / 2, bw = big ? 2.58 : 2.46, hw = bw / 2;
  if (!open) k.add('white', rbox(L, H, bw, .07), cx, y0 + H / 2, 0);
  else { k.add('white', box(L, .07, bw), cx, y0 + H - .035, 0); k.add('white', box(.07, H, bw), x0 - .035, y0 + H / 2, 0); k.add('white', box(.07, H, bw), x0 - L + .035, y0 + H / 2, 0); }
  k.add('alu', rbox(L + .02, .2, bw + .05, .04), cx, y0 + .02, 0); k.add('alu', rbox(L + .02, .1, bw + .03, .03), cx, y0 + H - .02, 0); k.add('dark', box(L - .4, .16, 1), cx, y0 - .14, 0);
  const bx = x0 - L; k.add('dark', box(.02, H - .4, .03), bx - .006, y0 + H / 2 + .06, 0);
  for (const z of [-.92, -.36, .36, .92]) { k.add('chrome', cyl(.022, H - .34, 8), bx - .035, y0 + H / 2 + .05, z); k.add('chrome', box(.03, .05, .3), bx - .05, y0 + .95, z - Math.sign(z) * .1); }
  for (const z of [-1, 1]) { for (let i = 0; i < 3; i++) k.add('lampR', rbox(.13, .1, .06, .03), bx - .03, y0 + .02, z * (hw - .18 - i * .2), 0, PI / 2); k.add('alu', box(.1, .56, .1), bx + .16, y0 - .4, z * .7); k.add('lampA', rbox(.12, .07, .05, .02), x0 - .3, y0 + .02, z * (hw + .03)); }
  for (let i = -1; i < 2; i++) k.add('lampR', rbox(.12, .06, .05, .02), bx - .02, y0 + H - .04, i * .2, 0, PI / 2); if (big) k.add('alu', rbox(2.3, .12, .1, .03), bx + .1, .54, 0, 0, PI / 2);
  body.add(k.bake(M));
  // lettering and reflective tape
  const tw = innerWidth < 700 ? 1024 : 1536, sh = H - .34, th = Math.round(tw * sh / (L - .1)), can = document.createElement('canvas'); can.width = tw; can.height = th; const ctx = can.getContext('2d'); let word = text;
  const map = new T.CanvasTexture(can); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 12;
  const draw = () => { paintSide(ctx, tw, th, word, L); map.needsUpdate = true; }; draw(); document.fonts?.load('800 100px Archivo').then(draw, () => { });
  const sideM = new T.MeshStandardMaterial({ map, roughness: .36, transparent: open });
  // the far side is drawn mirrored nose to tail so the red block still sits at the cab
  const far = document.createElement('canvas'); far.width = tw; far.height = th; const fmap = new T.CanvasTexture(far); fmap.colorSpace = T.SRGBColorSpace; const fc = far.getContext('2d');
  const drawFar = () => { fc.save(); fc.clearRect(0, 0, tw, th); fc.translate(tw, 0); fc.scale(-1, 1); paintSide(fc, tw, th, '', L); fc.restore(); fc.font = ctx.font; try { fc.fontStretch = 'expanded'; } catch (e) { } fc.fillStyle = '#0a2229'; fc.textAlign = 'center'; fc.textBaseline = 'middle'; fc.fillText(word, tw * .58, th * .53); fmap.needsUpdate = true; }; drawFar(); document.fonts?.load('800 100px Archivo').then(drawFar, () => { });
  const pg = new T.PlaneGeometry(L - .1, sh), s1 = new T.Mesh(pg, sideM), s2 = new T.Mesh(pg, new T.MeshStandardMaterial({ map: fmap, roughness: .36 }));
  s1.position.set(cx, y0 + H / 2 + .03, hw + .006); s2.position.set(cx, y0 + H / 2 + .03, -hw - .006); s2.rotation.y = PI; s1.receiveShadow = s2.receiveShadow = true; body.add(s1, s2);
  const tape = cv(64, 8, (c) => { c.fillStyle = '#d21f12'; c.fillRect(0, 0, 38, 8); c.fillStyle = '#fff'; c.fillRect(38, 0, 26, 8); }); tape.wrapS = T.RepeatWrapping; tape.repeat.x = L / .75;
  const tm = new T.MeshStandardMaterial({ map: tape, emissive: 0xffffff, emissiveMap: tape, emissiveIntensity: .18, roughness: .4 }); for (const z of [-1, 1]) { const p = new T.Mesh(new T.PlaneGeometry(L - .2, .075), tm); p.position.set(cx, y0 + .02, z * (hw + .03)); if (z < 0) p.rotation.y = PI; body.add(p); }
  const hold = open ? cargoHold(body, { L, H, bw, hw, x0, y0, cx, sideM, s1, tw, th }) : null;
  G.add(body);
  // wheels, one instanced mesh per part
  const inst = []; for (const deep of [0, 1]) { const ax = W.filter(w => w[2] === deep), kk = wheelKit(r, ax[0][1], deep); for (const m in kk.b) { const im = new T.InstancedMesh(kk.geo(m), M[m], ax.length * 2); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; G.add(im); inst.push([im, ax]); } }
  const mm = new T.Matrix4(), rz = new T.Matrix4(), ry = new T.Matrix4().makeRotationY(PI); let ang = 0;
  const roll = d => { ang -= d / r; inst.forEach(([im, ax]) => { ax.forEach((a, i) => { for (const s of [0, 1]) { rz.makeRotationZ(s ? -ang : ang); mm.identity(); if (s) mm.copy(ry); mm.multiply(rz); mm.setPosition(a[0], r + .01, (s ? -1 : 1) * (hw - .02 - a[1] / 2)); im.setMatrixAt(i * 2 + s, mm); } }); im.instanceMatrix.needsUpdate = true; }); }; roll(0);
  // soft shadow where it meets the road
  const ao = new T.Mesh(new T.PlaneGeometry(L + front + 3, 5), new T.MeshBasicMaterial({ map: cv(256, 64, (c, w, h) => { c.filter = 'blur(9px)'; c.fillStyle = 'rgba(0,0,0,.9)'; c.fillRect(22, 18, w - 44, h - 36); }), transparent: true, opacity: .7, depthWrite: false, color: 0 })); ao.rotation.x = -PI / 2; ao.position.set((front + bx) / 2, .025, 0); ao.renderOrder = 1; G.add(ao);
  // lamps
  const glows = [], glow = (x, y, z, c, s, t) => { const p = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: c, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); p.position.set(x, y, z); p.scale.setScalar(s); G.add(p); glows.push([p, t, s]); };
  const ly = r + .75, lz = big ? .88 : .76; for (const z of [-1, 1]) { glow(front + .12, ly, z * lz, 0xfff0cc, 2.6, 1); glow(bx - .1, y0 + .02, z * (hw - .38), 0xff2a12, 1.5, .8); }
  const beamM = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { o: { value: 0 } }, vertexShader: 'varying float a;void main(){a=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float a;uniform float o;void main(){gl_FragColor=vec4(1.,.93,.76,pow(a,2.2)*o*.13);}' });
  for (const z of [-1, 1]) { const c = new T.Mesh(new T.CylinderGeometry(.16, 2.3, 17, 28, 1, true), beamM); c.rotation.z = PI / 2; c.rotation.order = 'ZYX'; c.position.set(front + 8.55, ly - .32, z * (lz + .1)); c.scale.x = .55; G.add(c); }
  const lamps = (v, beam = v) => { M.lampW.emissiveIntensity = .5 + v * 5; M.lampR.emissiveIntensity = .5 + v * 2.4; M.lampA.emissiveIntensity = .5 + v * 2.6; tm.emissiveIntensity = .06 + v * .3; glows.forEach(([p, t]) => { p.material.opacity = v * t; }); beamM.uniforms.o.value = beam; };
  lamps(0);
  return { g: G, body, roll, lamps, front, back: bx, ly, hold, setName: t => { if (t === word) return; word = t; draw(); drawFar(); }, env: v => { for (const m of Object.values(M)) m.envMapIntensity = v; sideM.envMapIntensity = s2.material.envMapIntensity = v; } };
}

/* ---------- a trailer you can look into ---------- */
// The near wall fades to glass and shows a row of stacks. slots: [{ f: how full, g: how much is only offered, t: a word above it, on: today, tone }]
let cartonT; const cartonTex = () => cartonT ??= cv(160, 120, (c, w, h) => { c.fillStyle = '#d3a267'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(90,52,14,.10)'; for (let i = 0; i < 40; i++) c.fillRect(0, i * 3, w, 1); c.fillStyle = 'rgba(255,240,214,.5)'; c.fillRect(0, h * .42, w, h * .13); c.strokeStyle = 'rgba(82,46,12,.75)'; c.lineWidth = 7; c.strokeRect(0, 0, w, h); c.fillStyle = '#f6f3ea'; c.fillRect(w * .62, h * .66, w * .24, h * .2); c.fillStyle = 'rgba(10,34,41,.7)'; c.fillRect(w * .65, h * .71, w * .17, 3); c.fillRect(w * .65, h * .77, w * .11, 3); });
const cargoHold = (body, { L, H, bw, hw, x0, y0, cx, sideM, s1, tw, th }) => {
  const tiny = innerWidth < 700, band = tiny ? .86 : .62, wall = new T.Mesh(box(L - .1, H - .1, .04), new T.MeshStandardMaterial({ color: 0xdfe8e6, roughness: .85 })), floor = new T.Mesh(box(L - .1, .06, bw - .1), new T.MeshStandardMaterial({ color: 0x9b7a52, roughness: .9 }));
  wall.position.set(cx, y0 + H / 2, -hw + .05); floor.position.set(cx, y0 + .1, 0); body.add(wall, floor);
  const can = document.createElement('canvas'); can.width = tw; can.height = th; const c = can.getContext('2d'), map = new T.CanvasTexture(can); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 12;
  const pane = new T.Mesh(s1.geometry, new T.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); pane.position.copy(s1.position); pane.position.z += .008; pane.renderOrder = 6; pane.visible = false; body.add(pane); s1.renderOrder = 7;
  const mats = [0xffffff, 0xe3c39a].map(color => new T.MeshStandardMaterial({ map: cartonTex(), color, roughness: .82 })), ghost = new T.MeshStandardMaterial({ map: cartonTex(), color: 0xffffff, roughness: .8, transparent: true, opacity: .32, depthWrite: false }), wood = new T.MeshStandardMaterial({ color: 0x8a6237, roughness: .9 });
  let S = [], G = [], key = '', glass = 0, want = 0, wait = 0;
  const paint = () => {
    c.clearRect(0, 0, tw, th); const u = th / (H - .34), n = S.length || 1; c.fillStyle = 'rgba(196,226,232,.10)'; c.fillRect(0, 0, tw, th); c.fillStyle = 'rgba(240,246,245,.86)'; c.fillRect(0, 0, tw, band * u);
    for (const [a, w] of [[.12, .05], [.19, .02], [.62, .07]]) { c.fillStyle = 'rgba(255,255,255,.13)'; c.beginPath(); c.moveTo(tw * (a + .05), 0); c.lineTo(tw * (a + .05 + w), 0); c.lineTo(tw * (a + w), th); c.lineTo(tw * a, th); c.fill(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; const sz = (tiny ? .62 : .42) * u; c.font = `700 ${sz}px Archivo, Arial, sans-serif`;
    for (let i = 0; i < n; i++) { const x = tw * i / n, w = tw / n, q = S[i]; if (i) { c.fillStyle = 'rgba(10,34,41,.30)'; c.fillRect(x - tw / 900, 0, tw / 450, th); } if (!q?.t) continue; const t = tiny ? q.t[0] : q.t, y = band * u * .53; if (q.on) { c.fillStyle = '#0a2229'; c.beginPath(); c.roundRect(x + w / 2 - c.measureText(t).width / 2 - sz * .38, y - sz * .62, c.measureText(t).width + sz * .76, sz * 1.24, sz * .3); c.fill(); } c.fillStyle = q.on ? '#fff' : q.past ? '#4a6067' : '#0a2229'; c.fillText(t, x + w / 2, y + sz * .06); }
    map.needsUpdate = true;
  };
  const stack = (q, w) => { const g = new T.Group(), rows = q.rows || 3, top = H - .34 - band, rh = Math.min((top - .16) / rows, .72), full = q.f > 0 ? Math.max(1, Math.round(q.f * rows)) : 0, all = Math.max(full, q.g > 0 ? Math.max(full + 1, Math.round((q.f + q.g) * rows)) : 0), cw = w * .43, d = bw * .62; if (!all) return g;
    const p = new T.Mesh(box(w * .9, .1, d + .1), full ? wood : ghost); p.position.set(0, .05, 0); g.add(p); for (let y = 0; y < Math.min(rows, all); y++) for (const x of [-1, 1]) { const m = new T.Mesh(box(cw, rh - .02, d), y < full ? mats[(q.tone || 0) % 2] : ghost); m.position.set(x * cw * .505, .1 + rh * (y + .5), ((y * 7 + x * 3) % 3 - 1) * .03); g.add(m); } return g; };
  const settle = (g, e) => { const k = e < 1 ? 1 - Math.pow(1 - e, 3) * Math.cos(e * 5) : 1; g.visible = e > 0; g.scale.set(1, Math.max(.001, k), 1); g.position.y = y0 + .13 + (1 - Math.min(1, e * 1.4)) * .5; };
  return {
    set(list, again) { const k = JSON.stringify(list || []); if (again) { glass = 0; wait = 0; } if (k === key && !again) return; const old = S, was = G; key = k; S = list || []; want = S.length ? 1 : 0; const w = (L - .3) / (S.length || 1); G = S.map((q, i) => { const g = stack(q, w), same = !again && old.length === S.length && old[i] && old[i].f === q.f && old[i].g === q.g; g.position.x = x0 - L + .15 + (i + .5) * w; g.userData.e = same ? was[i].userData.e : 0; settle(g, g.userData.e); body.add(g); return g; }); for (const g of was) { body.remove(g); g.traverse(o => o.geometry?.dispose()); } paint(); document.fonts?.load('700 40px Archivo').then(paint, () => { }); },
    tick(dt, there) { if (there) wait += dt; const on = want && (wait > .35 || calm); glass = calm ? want : clamp(glass + (on ? dt / .8 : want ? 0 : -dt / .3)); const e = glass * glass * (3 - 2 * glass); sideM.opacity = 1 - e; s1.visible = e < 1; sideM.depthWrite = e === 0; pane.visible = e > 0; pane.material.opacity = e; let t = calm ? 9 : glass > .35 ? dt : 0; G.forEach((g, i) => { if (g.userData.e >= 1 || i && G[i - 1].userData.e < .16 && !calm) return; g.userData.e = Math.min(1, g.userData.e + t / .55); settle(g, g.userData.e); }); },
  };
};

/* ---------- light for reflections ---------- */
const makeEnv = (R, a, b, c, soft = 1) => {
  const s = new T.Scene(), g = new T.SphereGeometry(20, 32, 24), col = [], A = new T.Color(a), B = new T.Color(b), C = new T.Color(c), t = new T.Color(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 20; y > 0 ? t.lerpColors(B, A, ss(0, .7, y)) : t.lerpColors(B, C, ss(0, .16, -y)); col.push(t.r, t.g, t.b); }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); s.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  const P = (w, h, x, y, z, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  P(16, 3, 0, 12, 9, 5 * soft); P(12, 2, -8, 9, -11, 3 * soft); P(3, 9, 15, 4, 5, 3 * soft);
  const pm = new T.PMREMGenerator(R), e = pm.fromScene(s, .025).texture; pm.dispose(); return e;
};
const renderer = (canvas, alpha) => { const R = new T.WebGLRenderer({ canvas, alpha, antialias: true, powerPreference: 'high-performance' }); R.toneMapping = T.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = innerWidth < 700 ? T.PCFShadowMap : T.PCFSoftShadowMap; return R; };
// draws only while on screen. If a device can't keep up it tries a lower sharpness, and goes back if that
// made no difference (a screen held to 30 frames a second, as in low power mode)
const loop = (R, el, tick) => {
  let on = false, last = 0, top = Math.min(devicePixelRatio || 1, 1.75), dpr = top, cap = innerWidth < 700 ? .8e6 : 2e6, low = innerWidth < 700 ? 1.1 : .8, acc = 0, n = -40, w = 0, h = 0, probe = null, lock = false;
  const size = () => { const a = el.clientWidth, b = el.clientHeight; if (!a || !b) return false; if (a !== w || b !== h) dpr = Math.min(dpr, Math.max(.8, Math.sqrt(cap / (a * b)))); if (a !== w || b !== h || size.d !== dpr) { w = a; h = b; size.d = dpr; R.setPixelRatio(dpr); R.setSize(w, h, false); } return true; };
  const frame = t => { if (!on) return; requestAnimationFrame(frame); if (UP.hold) return; const raw = (t - last) / 1000 || .016, dt = clamp(raw, .001, .05); last = t; if (!size()) return; tick(dt, w, h); if (raw < .25 && ++n > 0) acc += raw; if (n === 30) { const avg = acc / n; if (probe) { if (avg > probe.avg * .88) { dpr = probe.dpr; lock = true; } probe = null; } else if (!lock && avg > .021 && dpr > low) { probe = { avg, dpr }; dpr = Math.max(low, dpr * .72); } acc = n = 0; } };
  return { run(v) { if (v && !on) { on = true; last = performance.now(); requestAnimationFrame(frame); } else if (!v) on = false; }, once(dt = .016) { if (size()) tick(dt, w, h); } };
};

/* ---------- the highway ---------- */
const TL = 240;
const pineGeo = () => { const k = new Kit(), g = new T.BufferGeometry(); [[1.62, 2.7, 2], [1.24, 2.4, 3.5], [.8, 2.2, 5]].forEach(c => k.add('a', new T.ConeGeometry(c[0], c[1], 7, 1), 0, c[2], 0, 0, rnd() * 2)); k.add('b', new T.CylinderGeometry(.16, .22, 1, 5), 0, .4, 0); const a = k.geo('a'), b = k.geo('b'), n = a.attributes.position.count, m = b.attributes.position.count, P = new Float32Array((n + m) * 3), N = new Float32Array((n + m) * 3), C = new Float32Array((n + m) * 3); P.set(a.attributes.position.array); P.set(b.attributes.position.array, n * 3); N.set(a.attributes.normal.array); N.set(b.attributes.normal.array, n * 3); for (let i = 0; i < n + m; i++) { const y = P[i * 3 + 1], q = i < n ? [.012 + y * .0032, .05 + y * .0092, .036 + y * .0056] : [.07, .042, .026]; C.set(q, i * 3); } g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); return g; };
const hgt = (x, z) => { const a = Math.abs(z + 1.5), k = 2 * PI / TL, u = z > 0 ? ss(46, 125, a) : ss(11, 90, a); return -.12 + u * (6 + 5 * Math.sin(k * 2 * x + z * .03) + 3.4 * Math.sin(k * 5 * x - z * .07 + 1) + 1.6 * Math.sin(k * 11 * x + z * .16)) + ss(80, 210, a) * 16; };
function world() {
  const G = new T.Group(), tiles = [];
  const tg = new T.PlaneGeometry(TL, 460, 22, 40).rotateX(-PI / 2), p = tg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hgt(p.getX(i), p.getZ(i)));
  const land = tg.toNonIndexed(), q = land.attributes.position, col = []; const c = new T.Color(); for (let i = 0; i < q.count; i += 3) { const z = q.getZ(i), y = q.getY(i), v = rnd(); c.setRGB(.052 + v * .02 + ss(4, 24, y) * .05, .088 + v * .022 + ss(4, 24, y) * .022, .05 + v * .012 + ss(4, 24, y) * .026); if (Math.abs(z + 1.5) < 15) c.lerp(new T.Color(.15, .128, .09), .6); for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b); }
  land.setAttribute('color', new T.Float32BufferAttribute(col, 3)); land.computeVertexNormals();
  const landM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), pg = pineGeo(), pm = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true });
  const trees = []; for (let i = 0; i < (innerWidth < 700 ? 46 : 64); i++) { const s = rnd() < .72 ? -1 : 1, d = s < 0 ? 17 + Math.pow(rnd(), 1.35) * 95 : 44 + Math.pow(rnd(), 1.3) * 80, x = (rnd() - .5) * TL, z = s * d - 1.5; trees.push([x, hgt(x, z) - .1, z, .75 + rnd() * 1.05, rnd() * 6]); }
  const postG = box(.09, .95, .09), postM = new T.MeshStandardMaterial({ color: 0xdfe5e3, roughness: .6 }), refM = new T.MeshStandardMaterial({ color: 0xffa630, emissive: 0xff8a1c, emissiveIntensity: .5 }), white = new T.MeshStandardMaterial({ color: 0xf2f2ec, roughness: .7, emissive: 0xffffff, emissiveIntensity: .05 }), railM = new T.MeshStandardMaterial({ color: 0xaab4b6, metalness: .7, roughness: .45 });
  for (let k = -1; k < 2; k++) {
    const t = new T.Group(), l = new T.Mesh(land, landM); l.receiveShadow = true; t.add(l);
    const im = new T.InstancedMesh(pg, pm, trees.length), m = new T.Matrix4(), Q = new T.Quaternion(); trees.forEach((a, i) => { Q.setFromAxisAngle(V(0, 1, 0), a[4]); m.compose(V(a[0], a[1], a[2]), Q, V(a[3], a[3] * (1 + .25 * Math.sin(i)), a[3])); im.setMatrixAt(i, m); }); im.frustumCulled = false; t.add(im);
    const d = new T.InstancedMesh(box(3.4, .012, .15), white, TL / 12); for (let i = 0; i < TL / 12; i++) d.setMatrixAt(i, m.makeTranslation(-TL / 2 + 6 + i * 12, .012, -1.85)); d.frustumCulled = false; d.receiveShadow = true; t.add(d);
    const n = TL / 48, a = new T.InstancedMesh(postG, postM, n), b = new T.InstancedMesh(box(.05, .16, .1), refM, n); for (let i = 0; i < n; i++) { const x = -TL / 2 + 8 + i * 48; a.setMatrixAt(i, m.makeTranslation(x, .4, 5.1)); b.setMatrixAt(i, m.makeTranslation(x - .05, .74, 5.1)); } a.frustumCulled = b.frustumCulled = false; t.add(a, b);
    const r = new T.InstancedMesh(box(.12, .8, .16), railM, TL / 12); for (let i = 0; i < TL / 12; i++) r.setMatrixAt(i, m.makeTranslation(-TL / 2 + 6 + i * 12, .34, -7.75)); r.frustumCulled = false; t.add(r);
    t.userData.k = k; G.add(t); tiles.push(t);
  }
  const asph = cv(1024, 256, (c, w, h) => { c.fillStyle = '#3a3f41'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16000; i++) { const v = 38 + rnd() * 46 | 0; c.fillStyle = `rgba(${v},${v + 3},${v + 5},.5)`; c.fillRect(rnd() * w, rnd() * h, 2.2, 1.4); } for (const y of [.3, .42, .64, .76]) { const g = c.createLinearGradient(0, (y - .05) * h, 0, (y + .05) * h); g.addColorStop(0, 'rgba(18,20,22,0)'); g.addColorStop(.5, 'rgba(18,20,22,.34)'); g.addColorStop(1, 'rgba(18,20,22,0)'); c.fillStyle = g; c.fillRect(0, (y - .05) * h, w, .1 * h); } });
  asph.wrapS = T.RepeatWrapping; asph.repeat.x = 30; const road = new T.Mesh(new T.PlaneGeometry(720, 12).rotateX(-PI / 2), new T.MeshStandardMaterial({ map: asph, roughness: .82, metalness: .05 })); road.position.set(0, 0, -1.3); road.receiveShadow = true; G.add(road);
  const line = (z, m) => { const l = new T.Mesh(box(720, .012, .14), m); l.position.set(0, .01, z); l.receiveShadow = true; G.add(l); }; line(2.05, white); line(-5.7, new T.MeshStandardMaterial({ color: 0xf0b429, roughness: .7, emissive: 0xf0b429, emissiveIntensity: .05 }));
  for (const y of [.5, .66]) { const l = new T.Mesh(box(720, .11, .06), railM); l.position.set(0, y, -7.62); G.add(l); }
  // mountains all the way round
  const ridge = (R, H, seg, rows, snow, base) => { const f = a => { let s = 0; [[3, 1], [7, .62], [13, .42], [29, .22], [53, .1]].forEach(([n, w], i) => s += w * Math.abs(Math.sin(n * a / 2 + i * 1.7 + R))); return s / 1.6; }, P = [], C = [], pt = (i, j) => { const a = i / seg * 2 * PI, t = j / rows, h = f(a) * H, jr = Math.sin(i * 12.9 + j * 78.2) * (j && j < rows ? 1 : .15); return V(Math.cos(a) * (R + (1 - t) * -70 + jr * 21), -6 + h * Math.pow(t, 1.25) + (j && j < rows ? jr * H * .05 : 0), Math.sin(a) * (R + (1 - t) * -70 + jr * 21)); }; const tri = (a, b, c) => { [a, b, c].forEach(v => P.push(v.x, v.y, v.z)); const y = (a.y + b.y + c.y) / 3, s = snow && y > snow + 16 * Math.sin(a.x * .045) + 9 * Math.sin(a.z * .11), v = .92 + .16 * rnd(); for (let i = 0; i < 3; i++) s ? C.push(.86 * v, .9 * v, .94 * v) : C.push(base[0] * v, base[1] * v, base[2] * v); }; for (let i = 0; i < seg; i++) for (let j = 0; j < rows; j++) { const a = pt(i, j), b = pt(i + 1, j), c = pt(i, j + 1), d = pt(i + 1, j + 1); tri(a, c, b); tri(b, c, d); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: T.DoubleSide })); };
  G.add(ridge(560, 158, 150, 7, 98, [.06, .092, .12]), ridge(330, 52, 90, 3, 0, [.035, .068, .066]));
  const envs = []; G.traverse(o => { if (o.isMesh && !envs.includes(o.material)) envs.push(o.material); });
  return { g: G, move(d) { const o = ((d % TL) + TL) % TL; tiles.forEach(t => { t.position.x = t.userData.k * TL - o + TL / 2; }); asph.offset.x = (d / 24) % 1; }, refl: (v, e) => { for (const m of envs) m.envMapIntensity = e; refM.emissiveIntensity = .3 + v * 2; white.emissiveIntensity = .02 + v * .1; } };
}

/* ---------- time of day, one per chapter ---------- */
const SKY = [
  { top: '#0f3a49', mid: '#3d7f86', hor: '#ffc594', fog: '#8d8684', key: '#ffe9d4', ki: 3, kd: [.55, .5, .8], rim: '#ffb184', ri: 1.3, hs: '#94cbd6', hg: '#33342f', hi: 1.6, star: .25, lamp: .75, env: .75, sun: '#ffe9c4', sd: [.34, .055, -.94], exp: 1.02 },
  { top: '#0b2c3a', mid: '#2b6572', hor: '#f3a67c', fog: '#5f6a70', key: '#ffe0c8', ki: 3, kd: [.5, .7, .6], rim: '#ff8a52', ri: 1.7, hs: '#86bfcd', hg: '#2d302d', hi: 1.9, star: .5, lamp: 1, env: .6, sun: '#ffd9ac', sd: [.5, .03, -.86], exp: 1.02 },
  { top: '#03080f', mid: '#081a28', hor: '#1c4256', fog: '#0d2430', key: '#a9cdf0', ki: .85, kd: [.4, .8, .5], rim: '#7fb4e0', ri: 1.1, hs: '#2a4a60', hg: '#0a0f12', hi: .55, star: 1, lamp: 1.35, env: .26, sun: '#dfeaf5', sd: [-.42, .4, -.82], exp: 1.1 },
  { top: '#03080f', mid: '#0a1f2f', hor: '#24506a', fog: '#102a38', key: '#b4d2ee', ki: 1.15, kd: [.7, .7, .6], rim: '#8fc0ea', ri: 1.4, hs: '#35586e', hg: '#0c1215', hi: .7, star: 1, lamp: 1.2, env: .36, sun: '#dfeaf5', sd: [-.42, .4, -.82], exp: 1.12 },
  { top: '#2f86bf', mid: '#86c3e0', hor: '#e2f0f0', fog: '#b4d3de', key: '#fff6e6', ki: 4.2, kd: [-.5, .8, .7], rim: '#dff0ff', ri: .8, hs: '#c4e2f0', hg: '#6d6a52', hi: 1.7, star: 0, lamp: .12, env: 1, sun: '#ffffff', sd: [.5, .72, -.5], exp: .92 },
  { top: '#4d9fca', mid: '#aed8e0', hor: '#ffdfba', fog: '#dcc9b8', key: '#ffe6bf', ki: 4.4, kd: [.62, .46, .75], rim: '#ffd0a0', ri: 1.2, hs: '#cfe6ea', hg: '#7a684c', hi: 1.6, star: 0, lamp: .05, env: .95, sun: '#fff3d6', sd: [.62, .2, -.74], exp: .94 },
  { top: '#081f2a', mid: '#1b4f5c', hor: '#f09a72', fog: '#4d5258', key: '#ffd3b6', ki: 2.1, kd: [-.6, .5, .7], rim: '#ff8450', ri: 2, hs: '#6ba6b4', hg: '#2a2c2a', hi: 1.4, star: .7, lamp: 1.1, env: .5, sun: '#ffd2a0', sd: [.93, .05, -.34], exp: 1.02 }
].map(o => { for (const k in o) if (typeof o[k] === 'string') o[k] = new T.Color(o[k]); else if (Array.isArray(o[k])) o[k] = V(...o[k]).normalize(); return o; });
// camera per chapter: position, look at, field of view, picture shift (right, down), road speed
const WIDE = [
  { p: [10, 1.9, 20.5], l: [-2.6, 2.5, 0], f: 36, s: [.03, .245], v: 1 },
  { p: [-19, 25, 27], l: [-3, 0, -1], f: 34, s: [.2, .02], v: 1 },
  { p: [19.5, 1.55, 7.6], l: [2, 2.1, 0], f: 30, s: [-.2, .1], v: 1 },
  { p: [17.4, 2.8, 10.2], l: [3, 2.3, 0], f: 31, s: [.27, .1], v: 1 },
  { p: [-31, 5.4, 13.5], l: [-3, 2.6, -1], f: 32, s: [-.2, .1], v: 1.25 },
  { p: [4.5, 2.7, 39], l: [-3.4, 3, 0], f: 31, s: [.21, .2], v: 0 },
  { p: [-35, 3.7, 14], l: [4, 2.6, -1], f: 38, s: [-.05, .24], v: 1 }
];
const TALL = [
  { p: [22.8, 3.4, 34.6], l: [-1.3, 2.2, 0], f: 44, s: [0, .2], v: 1 },
  { p: [-17, 42, 30], l: [-2, 0, -1], f: 44, s: [0, .23], v: 1 },
  { p: [27, 2, 12], l: [.4, 2, 0], f: 36, s: [0, .24], v: 1 },
  { p: [18, 2.9, 13.5], l: [2.6, 2.2, 0], f: 38, s: [0, .25], v: 1 },
  { p: [-36, 6.4, 17], l: [-3, 2.4, -1], f: 40, s: [0, .24], v: 1.25 },
  { p: [12, 3.2, 41], l: [-1.9, 2.4, 0], f: 44, s: [0, .24], v: 0 },
  { p: [-32, 4.2, 12], l: [2, 2.4, -1], f: 44, s: [0, .26], v: 1 }
];
function film(canvas, chapters, onP) {
  const R = renderer(canvas, false), S = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, .3, 1600); R.shadowMap.needsUpdate = true;
  S.fog = new T.FogExp2(0xffffff, .0017); S.environment = makeEnv(R, '#4f8fa6', '#ffd9b8', '#23282a');
  const sky = new T.Mesh(new T.SphereGeometry(1000, 40, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { top: { value: new T.Color() }, mid: { value: new T.Color() }, hor: { value: new T.Color() }, sun: { value: new T.Color() }, sd: { value: V(0, 1, 0) }, gl: { value: 1 } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 top,mid,hor,sun,sd;uniform float gl;void main(){vec3 n=normalize(d);float h=n.y;vec3 c=mix(hor,mid,smoothstep(.0,.2,h));c=mix(c,top,smoothstep(.12,.62,h));float k=max(dot(n,normalize(sd)),0.);c+=sun*gl*(pow(k,9.)*.16+pow(k,60.)*.22);c=mix(c,sun,smoothstep(.99915,.99945,k));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.0035;gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' })); sky.renderOrder = -10; sky.frustumCulled = false; S.add(sky);
  const sp = []; for (let i = 0; i < 900; i++) { const a = rnd() * 2 * PI, y = .08 + rnd() * .9, q = Math.sqrt(1 - Math.min(y * y, .99)); sp.push(Math.cos(a) * q * 950, y * 950, Math.sin(a) * q * 950); } const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); const stars = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })); stars.renderOrder = -9; stars.frustumCulled = false; S.add(stars);
  const W = world(); S.add(W.g); const tr = truck('dry', undefined, innerWidth < 700 ? 9.4 : 12.6); S.add(tr.g);
  const key = new T.DirectionalLight(0xffffff, 1), rim = new T.DirectionalLight(0xffffff, 1), hemi = new T.HemisphereLight(0xffffff, 0x444444, 1); key.castShadow = true; const ms = 1024; R.shadowMap.autoUpdate = false; let shq = -9; key.shadow.mapSize.set(ms, ms); Object.assign(key.shadow.camera, { left: -17, right: 17, top: 13, bottom: -11, near: 1, far: 90 }); key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.target.position.set(-3.5, 1, 0); rim.position.set(-14, 16, -30); S.add(key, key.target, rim, hemi);
  const spot = new T.SpotLight(0xffefcf, 0, 90, .6, 1, 1.1); spot.position.set(tr.front + .2, tr.ly + .1, 0); spot.target.position.set(tr.front + 22, -1, 0); S.add(spot, spot.target);
  let p = 0, pp = 0, dist = 60, time = 0, flash = 0, mx = 0, my = 0, tx = 0, ty = 0, intro = calm ? 1 : 0; const C = new T.Color(), a3 = V(), b3 = V();
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; } }, { passive: true });
  const target = () => { const mid = innerHeight / 2, c = chapters.map(e => { const r = e.getBoundingClientRect(); return r.top + Math.min(r.height, innerHeight * 1.6) / 2; }); if (c[0] >= mid) return 0; for (let i = 0; i < c.length - 1; i++) if (c[i + 1] > mid) { const f = clamp((mid - c[i]) / (c[i + 1] - c[i])); return i + (i === c.length - 2 ? ss(.35, .75, f) : ss(.12, .88, f)); } return c.length - 1; };
  const apply = (q, dt, w, h) => {
    const i = Math.min(Math.floor(q), SKY.length - 2), f = q - i, A = SKY[i], B = SKY[i + 1], K = w / h < .8 ? TALL : WIDE, a = K[i], b = K[i + 1], L = k => lerp(A[k], B[k], f), X = (t, k) => t.lerpColors(A[k], B[k], f), D = k => a3.lerpVectors(A[k], B[k], f), U = sky.material.uniforms;
    X(U.top.value, 'top'); X(U.mid.value, 'mid'); X(U.hor.value, 'hor'); X(U.sun.value, 'sun'); U.sd.value.copy(D('sd')); U.gl.value = 1 - L('star') * .9; X(S.fog.color, 'fog'); X(key.color, 'key'); X(rim.color, 'rim'); X(hemi.color, 'hs'); X(hemi.groundColor, 'hg');
    key.intensity = L('ki'); rim.intensity = L('ri'); hemi.intensity = L('hi'); key.position.copy(D('kd')).multiplyScalar(45).add(key.target.position); stars.material.opacity = L('star') * .9; R.toneMappingExposure = L('exp'); tr.env(L('env'));
    flash = Math.max(0, flash - dt); const fl = flash > 0 ? (Math.sin(flash * 17) > 0 ? 1.9 : .15) : 1, lamp = L('lamp') * fl; tr.lamps(Math.min(lamp, 2.2)); spot.intensity = 75 * lamp; W.refl(lamp, L('env') * .3);
    const v = lerp(a.v, b.v, f) * 23, d = calm ? 0 : v * dt + Math.abs(q - pp) * 26; dist += d; W.move(dist); intro = Math.min(1, intro + dt / 2.1); const e = 1 - Math.pow(1 - intro, 3); tr.g.position.x = lerp(-46, 0, e); tr.roll(d + (e < 1 ? 46 * (dt / 2.1) * 3 * Math.pow(1 - intro, 2) : 0)); spot.position.x = tr.front + .2 + tr.g.position.x;
    const sh = Math.min(1, v / 23); tr.body.position.y = sh * (Math.sin(time * 9.1) * .008 + Math.sin(time * 5.3) * .009); tr.body.rotation.z = sh * Math.sin(time * 3.7) * .0011;
    mx = lerp(mx, tx, 1 - Math.exp(-dt * 3)); my = lerp(my, ty, 1 - Math.exp(-dt * 3)); a3.set(...a.p); b3.set(...b.p); cam.position.lerpVectors(a3, b3, f); cam.position.x += mx * 2.4 + (calm ? 0 : Math.sin(time * .23) * .35); cam.position.y = Math.max(.7, cam.position.y - my * 1.1 + (calm ? 0 : Math.sin(time * .31) * .12));
    a3.set(...a.l); b3.set(...b.l); a3.lerp(b3, f); cam.fov = lerp(a.f, b.f, f); cam.aspect = w / h; const wide = w / h >= .8 ? clamp(1.62 / (w / h), 1, 1.5) : clamp(.47 / (w / h), tr.back < -12 ? 1.04 : .8, 1.25) * (tr.back < -12 && w < 700 ? 1.2 : 1); if (wide !== 1) cam.position.sub(a3).multiplyScalar(wide).add(a3); cam.lookAt(a3); const sx = lerp(a.s[0], b.s[0], f) * (w < 900 && w / h >= .8 ? .6 : 1) + (h < 480 ? .17 * (1 - Math.min(q, 1)) : 0), sy = lerp(a.s[1], b.s[1], f) + (w / h < .8 && h < 720 ? .1 * (1 - Math.min(q, 1)) : 0); cam.setViewOffset(w, h, -sx * w, -sy * h, w, h); cam.updateProjectionMatrix(); if (Math.abs(q - shq) > .012 || e < 1) { shq = q; R.shadowMap.needsUpdate = true; } sky.position.copy(cam.position); stars.position.copy(cam.position);
  };
  const L = loop(R, canvas, (dt, w, h) => { time += dt; pp = p; p += (target() - p) * (calm ? 1 : 1 - Math.exp(-dt * 8)); if (Math.abs(p - pp) < 1e-5) p = pp; p = clamp(p, 0, SKY.length - 1); apply(p, dt, w, h); R.render(S, cam); onP(p); });
  return { run: L.run, flash() { flash = 1.1; }, still(q) { p = pp = q; intro = 1; time = 1; const s = R.domElement; R.setPixelRatio(1); R.setSize(s.clientWidth, s.clientHeight, false); apply(q, .016, s.clientWidth, s.clientHeight); R.render(S, cam); onP(q); }, jump() { p = target(); } };
}

/* ---------- the showroom ---------- */
function showroom(canvas, first) {
  const R = renderer(canvas, true), S = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, .5, 200); R.toneMappingExposure = 1; S.environment = makeEnv(R, '#7fa9b6', '#dfe9ea', '#1a2326', 1.2);
  const key = new T.DirectionalLight(0xfff4e4, 2.8); key.position.set(9, 18, 14); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 1, far: 60 }); key.shadow.bias = -.0006; key.shadow.normalBias = .03; const rim = new T.DirectionalLight(0xff8a5c, 2.4); rim.position.set(-12, 8, -14); S.add(key, rim, new T.HemisphereLight(0xcfe6ee, 0x20292c, .9));
  const fl = new T.Mesh(new T.PlaneGeometry(80, 80).rotateX(-PI / 2), new T.ShadowMaterial({ opacity: .42 })); fl.receiveShadow = true; S.add(fl);
  const piv = new T.Group(); S.add(piv); const all = {}, get = k => all[k] ??= (() => { const t = truck(k); t.mid = -(t.front + t.back) / 2; t.g.position.x = t.mid; t.lamps(.35, 0); const h = new T.Group(); h.add(t.g); h.visible = false; piv.add(h); t.h = h; return t; })();
  let cur = get(first), old = null, tw = 1, ang = -.5, va = 0, drag = null, idle = 9, ta = -.5; cur.h.visible = true;
  canvas.addEventListener('pointerdown', e => { drag = e.clientX; idle = 0; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', e => { if (drag === null) return; va = (e.clientX - drag) * .006; ang += va; drag = e.clientX; idle = 0; }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
  const tick = (dt, w, h) => {
    idle += dt; if (drag === null) { ang += va; va *= Math.exp(-dt * 3); if (idle > 1.4 && !calm) ang += dt * .2; } if (tw < 1) { ang = lerp(ang, Math.round(ang / (2 * PI)) * 2 * PI - .5, 1 - Math.exp(-dt * 8)); }
    piv.rotation.y = ang; const pt = tw; tw = Math.min(1, tw + dt / 1.05); const e = 1 - Math.pow(1 - tw, 3); if (old) { old.h.position.x = tw * tw * 46; old.roll((tw * tw - pt * pt) * 46); if (tw >= 1) { old.h.visible = false; old = null; } } cur.h.position.x = tw < 1 ? -(1 - e) * 44 : 0; if (tw < 1) cur.roll((e - (1 - Math.pow(1 - pt, 3))) * 44);
    cam.aspect = w / h; const d = clamp((w < 700 ? 1.6 : 1.8) / cam.aspect, .76, 2.2); cam.position.set(0, 1.9 + 3.6 * d, 35 * d); cam.lookAt(0, 1.8, 0); cam.setViewOffset(w, h, 0, -h * .19, w, h); cam.updateProjectionMatrix(); R.render(S, cam);
  };
  const L = loop(R, canvas, tick);
  return { run: L.run, warm(k) { const t = get(k), v = t.h.visible; t.h.visible = true; R.compile(S, cam); t.h.visible = v; }, show(k) { const n = get(k); if (n === cur) return; if (old) old.h.visible = false; old = cur; cur = n; cur.h.visible = true; tw = calm ? .999 : 0; va = 0; idle = 0; }, still(k, a) { if (k && all[k] !== cur) { cur.h.visible = false; cur = get(k); cur.h.visible = true; } old = null; tw = 1; ang = a ?? ang; L.once(); } };
}

/* ---------- the sign up strip ---------- */
function strip(canvas) {
  const R = renderer(canvas, true), S = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, .1, 200); S.environment = makeEnv(R, '#6f9fae', '#ffe1c6', '#1d2527'); const key = new T.DirectionalLight(0xffecd6, 3); key.position.set(8, 16, 14); S.add(key, new T.HemisphereLight(0xcfe6ee, 0x2a2f30, 1.1));
  const all = {}, get = k => all[k] ??= (() => { const t = truck(k, name, innerWidth < 700 ? 9.4 : 12.6, true); t.lamps(.8, .4); t.g.visible = false; S.add(t.g); return t; })(); let name = 'Your name here', cur = get('dry'), x = 0, to = 0, pad = 0, anew = false; cur.g.visible = true;
  const L = loop(R, canvas, (dt, w, h) => { const H = w < 700 ? 6.8 : 5.5, cy = H / 2 - .7, W = H * w / h, yaw = .3, c = Math.cos(yaw); cam.left = -W / 2; cam.right = W / 2; const px = x; x += (to - x) * (calm ? 1 : 1 - Math.exp(-dt * 6)); const half = (W / 2 - pad * W / w) / c, a = -half - cur.back + .7, b = half - cur.front - 1.6, q = lerp(a, Math.max(a, b), x); cur.roll((x - px) * (b - a)); cur.hold.tick(dt, Math.abs(to - x) < .03); cur.g.position.x = q; const dy = -q * Math.sin(Math.atan(7 / 60)) * Math.sin(yaw); cam.top = H / 2 + dy; cam.bottom = -H / 2 + dy; cam.position.set(Math.sin(yaw) * 60, cy + 7, Math.cos(yaw) * 60); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); R.render(S, cam); });
  return { run: L.run, once: L.once, go: (v, px = 0) => { to = clamp(v); pad = px; if (anew) x = calm ? to : Math.max(-.15, to - .7); anew = false; }, cargo: (list, again) => cur.hold.set(list, again), set(k, n) { if (n !== name) { anew = true; name = n; for (const t of Object.values(all)) t.setName(n); } const t = get(k); if (t !== cur) { cur.g.visible = false; cur = t; cur.g.visible = true; } } };
}
const ok = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } };
return { film, showroom, strip, truck, renderer, makeEnv, ok, hold: false };
})();
