/* 戦場と背景。床の模様も小物もここで作る。theme: wood 演武台 / grass 竹林 / stone 城門 */
import * as THREE from "three";
import { Geo, strand, lathe, grid, plate, sph, cyl, box, cone, tor, toonMat } from "./models.js";
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

/* 床の絵を描き、明るさから凹凸も作る */
function floorMaps(theme, W, H) {
  const S = theme === "wood" ? 2048 : 1024, c = document.createElement("canvas"); c.width = S; c.height = S; const x = c.getContext("2d"), r = rnd(theme.length * 77 + 5), k = S / W;
  if (theme === "wood") {
    const rows = 58; for (let i = 0; i < rows; i++) { let px = -r() * 300; const h = S / rows; while (px < S) { const w = 170 + r() * 260, l = 17 + r() * 15; x.fillStyle = `hsl(${15 + r() * 10} ${38 + r() * 12}% ${l}%)`; x.fillRect(px, i * h, w - 2, h - 2);
      for (let q = 0; q < 9; q++) { x.strokeStyle = `rgba(${r() < 0.5 ? "20,8,4" : "220,160,110"},${0.05 + r() * 0.13})`; x.lineWidth = 0.6 + r() * 1.6; const y = i * h + r() * h; x.beginPath(); x.moveTo(px, y); x.bezierCurveTo(px + w * 0.3, y + r() * 5 - 2, px + w * 0.6, y + r() * 5 - 2, px + w - 3, y); x.stroke(); }
      x.fillStyle = "#0c0605"; for (const e of [6, w - 10]) { x.beginPath(); x.arc(px + e, i * h + h / 2, 1.7, 0, 7); x.fill(); } px += w; } }
  } else if (theme === "grass") {
    x.fillStyle = "#33401f"; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 500; i++) { const a = r() * S, b = r() * S, q = 20 + r() * 80, g = x.createRadialGradient(a, b, 0, a, b, q), col = r() < 0.45 ? "96,74,44" : r() < 0.5 ? "70,92,40" : "28,38,18"; g.addColorStop(0, `rgba(${col},.32)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(a - q, b - q, q * 2, q * 2); }
    for (let i = 0; i < 15000; i++) { const a = r() * S, b = r() * S; x.strokeStyle = `hsla(${68 + r() * 30} ${25 + r() * 25}% ${14 + r() * 26}% / .6)`; x.lineWidth = 0.8; x.beginPath(); x.moveTo(a, b); x.lineTo(a + r() * 5 - 2.5, b - 3 - r() * 6); x.stroke(); }
    for (let i = 0; i < 700; i++) { x.fillStyle = `hsla(${35 + r() * 15} 35% ${30 + r() * 25}% / .7)`; x.save(); x.translate(r() * S, r() * S); x.rotate(r() * 6); x.fillRect(0, 0, 7, 1.5); x.restore(); }
  } else {
    x.fillStyle = "#1c1a1a"; x.fillRect(0, 0, S, S); const n = 14, h = S / n;
    for (let i = 0; i < n; i++) for (let j = -1; j < n; j++) { const o = i % 2 ? h * 0.5 : 0, l = 23 + r() * 13; x.fillStyle = `hsl(${25 + r() * 20} ${5 + r() * 6}% ${l}%)`; x.beginPath(); x.roundRect(j * h + o + 2, i * h + 2, h - 4, h - 4, 5); x.fill(); }
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,240,220"},${r() * 0.13})`; x.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3); }
    for (let i = 0; i < 40; i++) { let a = r() * S, b = r() * S; x.strokeStyle = "rgba(8,6,6,.65)"; x.lineWidth = 1 + r(); x.beginPath(); x.moveTo(a, b); for (let q = 0; q < 5; q++) x.lineTo(a += r() * 34 - 17, b += r() * 30 - 8); x.stroke(); }
  }
  const src = x.getImageData(0, 0, S, S).data, nc = document.createElement("canvas"); nc.width = nc.height = S; const nx = nc.getContext("2d"), im = nx.createImageData(S, S);
  const lum = (a, b) => src[(((b + S) % S) * S + ((a + S) % S)) * 4 + 1];
  for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) { const i = (b * S + a) * 4; im.data[i] = 128 + (lum(a - 1, b) - lum(a + 1, b)) * 0.9; im.data[i + 1] = 128 - (lum(a, b - 1) - lum(a, b + 1)) * 0.9; im.data[i + 2] = 255; im.data[i + 3] = 255; }
  nx.putImageData(im, 0, 0);
  /* こもれ日の影と、外側ほど暗く */
  if (theme !== "stone") for (let i = 0; i < 260; i++) { const a = r() < 0.5 ? r() * S * 0.36 : S - r() * S * 0.36, b = r() * S, q = (12 + r() * 42) * S / 1024, g = x.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, "rgba(8,6,12,.3)"); g.addColorStop(0.6, "rgba(8,6,12,.2)"); g.addColorStop(1, "rgba(8,6,12,0)"); x.fillStyle = g; x.fillRect(a - q, b - q, q * 2, q * 2); }
  const map = new THREE.CanvasTexture(c), nrm = new THREE.CanvasTexture(nc); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = nrm.anisotropy = 8; return { map, nrm };
}
export function roof(g, w, d, h, pos, col = ["#1d2226", "#4a5358"]) {
  const N = 72; g.add(grid(12, N, (v, u) => { const a = u * 4, s = Math.floor(a) % 4, f = a - Math.floor(a), P = [[-1, 1], [1, 1], [1, -1], [-1, -1]], A = P[s], B = P[(s + 1) % 4]; let x = A[0] + (B[0] - A[0]) * f, z = A[1] + (B[1] - A[1]) * f; const lift = (Math.abs(x) * Math.abs(z)) ** 6 * 0.24 * h * (1 - v) ** 3; const rip = 0.018 * h * (Math.round(u * N) % 2); return [x * w / 2 * (1 - v * 0.42), h * v ** 1.55 + lift + rip, z * d / 2 * (1 - v)]; }), col, { pos });
  g.add(box(w * 0.6, h * 0.1, h * 0.12), "#2a2e30", { pos: [pos[0], pos[1] + h, pos[2]] });
}
export function palace(g, x, y, z, k = 1) {
  const a = (X, Y, Z) => [x + X * k, y + Y * k, z + Z * k], b = (w, h, d, c, p) => g.add(box(w * k, h * k, d * k), c, { pos: a(...p) });
  b(15, 1.2, 8, "#8a8074", [0, 0.6, 0]); b(16, 0.5, 9, "#6d645a", [0, 0.25, 0]); for (let i = 0; i < 5; i++) b(4, 0.24, 0.5, "#a0968a", [0, 1.1 - i * 0.24, 4.2 + i * 0.45]);
  b(11.5, 3.4, 5, ["#4a1a14", "#6e2a1e"], [0, 2.9, 0]); for (let i = -3; i <= 3; i++) { g.add(cyl(0.22 * k, 0.24 * k, 3.4 * k), "#8a2a1c", { pos: a(i * 1.95, 2.9, 3.1) }); if (i < 3) b(1.4, 2.5, 0.1, i === -1 || i === 0 ? "#2a120c" : "#caa05a", [i * 1.95 + 0.97, 2.5, 2.55]); }
  b(13, 0.4, 6.6, "#2f5a4c", [0, 4.7, 0]); roof(g, 16.5 * k, 10 * k, 1.9 * k, a(0, 4.9, 0)); b(8, 1.4, 3.6, ["#5a2018", "#7a2e20"], [0, 7, 0]); roof(g, 11.5 * k, 6.6 * k, 2 * k, a(0, 7.7, 0));
}
const tree = (g, x, z, s, r) => { g.add(cyl(0.12 * s, 0.2 * s, 2 * s), "#3a281c", { pos: [x, s, z] }); for (let i = 0; i < 9; i++) g.add(new THREE.IcosahedronGeometry((0.6 + r() * 0.5) * s, 1), ["#1c2c16", ["#5a7434", "#4a6a30", "#74803a"][i % 3]], { pos: [x + (r() - 0.5) * 1.9 * s, (2.2 + r() * 1.4) * s, z + (r() - 0.5) * 1.9 * s], scale: [1, 0.75, 1] }); };
const bamboo = (g, x, z, h, r) => { const lx = (r() - 0.5) * 0.5; g.add(strand([[x, 0, z], [x + lx * 0.3, h * 0.5, z], [x + lx, h, z + 0.1]], 0.05, { flat: 1, round: 6, seg: 8, taper: (t) => 1 - t * 0.6 }), ["#4a6a2c", "#9ab254"]); for (let i = 0; i < 9; i++) { const y = h * (0.42 + r() * 0.58), a = r() * 7, l = 0.35 + r() * 0.4, p = [x + lx * (y / h) ** 2, y, z]; g.add(strand([p, [p[0] + Math.cos(a) * l * 0.6, y + 0.08, z + Math.sin(a) * l * 0.6], [p[0] + Math.cos(a) * l, y - 0.12, z + Math.sin(a) * l]], 0.05, { flat: 0.12, seg: 4, round: 5, out: [0, 1, 0] }), ["#34501e", "#86a044"]); } };
const rock = (g, x, z, s, r) => { for (let i = 0; i < 3; i++) g.add(new THREE.DodecahedronGeometry(s * (0.5 - i * 0.1), 0), ["#3a3834", "#8a857a"], { pos: [x + (r() - 0.5) * 0.5 * s * (i ? 1.4 : 0), s * 0.24, z + (r() - 0.5) * 0.4 * s * (i ? 1.4 : 0)], rot: [r() * 3, r() * 3, 0], scale: [1, 0.85, 1] }); };
const drum = (g, x, z, s) => { g.add(new THREE.CylinderGeometry(0.46 * s, 0.46 * s, 0.62 * s, 28), "#d9c7a4", { pos: [x, 0.78 * s, z], rot: [1.2, 0, 0.2] }).add(new THREE.CylinderGeometry(0.55 * s, 0.55 * s, 0.44 * s, 28), ["#5a120e", "#b02a1e"], { pos: [x, 0.78 * s, z], rot: [1.2, 0, 0.2] }); for (const q of [-1, 1]) g.add(tor(0.47 * s, 0.03 * s), "#c89a3a", { pos: [x - q * 0.055 * s, 0.78 * s + q * 0.1 * s, z + q * 0.27 * s], rot: [1.2 + 1.57, 0, 0.2], shine: 1 }); for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(box(0.08 * s, 0.6 * s, 0.08 * s), "#3a2014", { pos: [x + a * 0.36 * s, 0.28 * s, z + b * 0.28 * s] }); };
const lantern = (g, x, z, h = 2.2) => { g.add(cyl(0.05, 0.07, h), "#2a1810", { pos: [x, h / 2, z] }).add(box(0.5, 0.06, 0.06), "#2a1810", { pos: [x + 0.2, h, z] }); g.add(sph(0.2), ["#8a1a10", "#ff7a30"], { pos: [x + 0.4, h - 0.32, z], scale: [1, 1.15, 1] }); };
const banner = (g, x, z, c = "#8a1a1e", h = 3.4) => { g.add(cyl(0.035, 0.045, h), "#2a1810", { pos: [x, h / 2, z] }); g.add(grid(12, 5, (v, u) => [x + 0.06 + u * 0.7, h - 0.1 - v * 2, z + Math.sin(v * 5 + u * 2) * 0.08 * (u + 0.3)], false), ["#3a0a0c", c]); g.add(sph(0.06), "#d0a040", { pos: [x, h, z], shine: 1 }); };

/* 戦場。左上のマスの中心が (0,0,0)、x が右、z が手前 */
export function makeField(b) {
  const T = b.stage.theme, grp = new THREE.Group(), W = 26, cx = (b.w - 1) / 2, cz = (b.h - 1) / 2, r = rnd(41 + b.h), { map, nrm } = floorMaps(T, W); for (const t of [map, nrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(T === "wood" ? 1 : 1.5); }
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.7, 0.7), roughness: T === "wood" ? 0.55 : 0.9, envMapIntensity: 0.5 })); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, 0, cz); fl.receiveShadow = true; grp.add(fl);
  const g = new Geo(), L = -1.6, R = b.w + 0.6, B = -1.8;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const c = b.map[y][x];
    if (c === "f") for (let i = 0; i < 26; i++) { const a = x + (r() - 0.5) * 0.9, z = y + (r() - 0.5) * 0.9, h = 0.16 + r() * 0.26, q = r() * 7; g.add(strand([[a, 0, z], [a + Math.cos(q) * 0.05, h * 0.7, z], [a + Math.cos(q) * 0.14, h, z + Math.sin(q) * 0.1]], 0.028, { flat: 0.2, seg: 4, round: 5 }), ["#22341a", i % 4 ? "#6f8c3c" : "#a6a654"]); }
    if (c === "#") { if (T === "wood") drum(g, x, y, 0.95); else if (T === "grass") rock(g, x, y, 0.95, r); else if (y === 0) { g.add(box(1, 2.4, 0.8), ["#3a3634", "#6a645c"], { pos: [x, 1.2, y] }).add(box(1.02, 0.14, 0.95), "#2a2826", { pos: [x, 2.45, y] }); } else { g.add(box(0.7, 0.2, 0.7), "#4a4642", { pos: [x, 0.1, y] }).add(cyl(0.24, 0.27, 1.25), ["#4a1812", "#8a3222"], { pos: [x, 0.8, y] }).add(box(0.62, 0.14, 0.62), "#c0963e", { pos: [x, 1.45, y], shine: 0.7 }); } } }
  if (T === "wood") { for (let i = 0; i < 9; i++) { g.add(box(0.12, 0.85, 0.12), "#4a1c12", { pos: [-1.5 + i * 1.32, 0.42, B - 0.6] }); for (const s of [L - 0.5, R + 0.5]) g.add(box(0.12, 0.85, 0.12), "#4a1c12", { pos: [s, 0.42, B - 0.6 + i * 1.5] }); } for (const y of [0.4, 0.78]) { g.add(box(b.w + 4, 0.08, 0.08), "#6a2a1a", { pos: [cx, y, B - 0.6] }); for (const s of [L - 0.5, R + 0.5]) g.add(box(0.08, 0.08, b.h + 5), "#6a2a1a", { pos: [s, y, cz] }); }
    lantern(g, L, B, 2.3); lantern(g, R - 0.2, B, 2.3); banner(g, 1, B - 0.9); banner(g, 6, B - 0.9, "#1e3a5a"); drum(g, cx, B - 0.2, 1.25); palace(g, cx, 0, -14, 0.8); }
  if (T === "grass") { for (let i = 0; i < 74; i++) { const s = i % 3, x = s === 0 ? -1.1 - r() * 4 : s === 1 ? b.w + 0.1 + r() * 4 : r() * 14 - 3, z = s === 2 ? -1.5 - r() * 5 : r() * (b.h + 5) - 4; bamboo(g, x, z, 2.2 + r() * 2.6, r); } for (let i = 0; i < 6; i++) rock(g, i % 2 ? -1.2 : b.w + 0.3, i * 1.8, 0.6 + r() * 0.5, r); }
  if (T === "stone") { for (const s of [-1, 1]) { g.add(box(6, 3.2, 1.4), ["#2f2c2a", "#5c5650"], { pos: [cx + s * 6, 1.6, -0.7] }); for (let i = 0; i < 6; i++) g.add(box(0.5, 0.4, 1.4), "#4c4742", { pos: [cx + s * 6 - 2.6 + i, 3.4, -0.7] }); banner(g, cx + s * 4.3 - 0.4, 0.5, "#5a0f16", 3.8); lantern(g, s < 0 ? -1 : b.w - 0.2, 4, 1.9); lantern(g, s < 0 ? -1 : b.w - 0.2, 8, 1.9); }
    g.add(box(4.6, 0.7, 1.6), ["#4a1a14", "#6e2a1e"], { pos: [cx, 3.3, -0.7] }); roof(g, 7.5, 3.8, 1.3, [cx, 3.7, -0.7]); palace(g, cx, 0, -13, 0.9); }
  const m = new THREE.Mesh(g.build(), toonMat()); m.castShadow = m.receiveShadow = true; grp.add(m); return grp;
}
/* 交戦の背景：中庭と山 */
export function makeArena(theme) {
  const grp = new THREE.Group(), r = rnd(99), { map, nrm } = floorMaps(theme === "wood" ? "stone" : theme, 26); map.wrapS = map.wrapT = nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; map.repeat.set(2, 2); nrm.repeat.set(2, 2);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: 0.95, envMapIntensity: 0.4 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; grp.add(fl);
  const c = document.createElement("canvas"); c.width = 2048; c.height = 512; const x = c.getContext("2d"), sky = theme === "stone" ? ["#1a1828", "#7a3a30", "#d8804a"] : ["#33507e", "#a8b4c4", "#f0d2a4"]; let g = x.createLinearGradient(0, 0, 0, 400); sky.forEach((k, i) => g.addColorStop(i / 2, k)); x.fillStyle = g; x.fillRect(0, 0, 2048, 512);
  for (let i = 0; i < 90; i++) { const a = r() * 2048, b = 90 + r() * 210, q = 40 + r() * 110; g = x.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, theme === "stone" ? "rgba(60,30,40,.35)" : "rgba(255,244,228,.3)"); g.addColorStop(1, "rgba(255,240,220,0)"); x.save(); x.translate(0, b * 0.65); x.scale(1, 0.35); x.fillStyle = g; x.fillRect(a - q, b - q, q * 2, q * 2); x.restore(); }
  for (let l = 0; l < 4; l++) { x.fillStyle = theme === "stone" ? ["#6a3a3c", "#472a34", "#2c1c28", "#1a121a"][l] : ["#8f9fb0", "#6c8190", "#4a6266", "#2e4238"][l]; x.beginPath(); x.moveTo(0, 512); for (let a = 0; a <= 2048; a += 8) { const p = a / 2048 * Math.PI * 2; x.lineTo(a, 330 + l * 34 - (Math.abs(Math.sin(p * (3 + l) + l * 2)) ** 1.6 * 90 + Math.sin(p * (11 + l * 5)) * 13 + Math.sin(p * 41) * 4) * (1 - l * 0.17)); } x.lineTo(2048, 512); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const dome = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 34, 40, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, toneMapped: false, fog: false })); dome.position.y = 9; grp.add(dome);
  const q = new Geo(); if (theme === "grass") for (let i = 0; i < 90; i++) { const a = r() * 7, d = 9 + r() * 10; bamboo(q, Math.cos(a) * d, Math.sin(a) * d, 4 + r() * 4, r); } else { palace(q, 0, 0, 20, 1); palace(q, 0, 0, -20, 1); for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; tree(q, s * (18 + r() * 6), -16 + i * 2.5, 1.5 + r(), r); } for (const s of [-1, 1]) for (const z of [-9, -4, 4, 9]) banner(q, s * 7, z, "#8a1a1e", 4.4); }
  const m = new THREE.Mesh(q.build(), toonMat()); m.castShadow = m.receiveShadow = true; grp.add(m); return grp;
}
