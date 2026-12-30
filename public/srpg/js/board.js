/* 盤面：3Dの戦場に、マスの色・人物・道すじを出す */
import * as THREE from "three";
import { makeFigure, light } from "./models.js";
import { makeField } from "./scenery.js";


const COL = { move: "#4f8dff", from: "#b45cff", target: "#ff2f3c", foe: "#ff9430", ally: "#2fd6b4", danger: "#ff4a45", area: "#ff3b4a" };
const tileTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 20, 64, 64, 92); g.addColorStop(0, "rgba(255,255,255,.38)"); g.addColorStop(1, "rgba(255,255,255,.72)"); x.fillStyle = g; x.fillRect(3, 3, 122, 122); x.strokeStyle = "#fff"; x.lineWidth = 3; x.strokeRect(3.5, 3.5, 121, 121); return new THREE.CanvasTexture(c); })();
const mats = Object.fromEntries(Object.entries(COL).map(([k, c]) => [k, new THREE.MeshBasicMaterial({ color: c, map: tileTex, transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 })]));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Board {
  constructor(b, env, icons) {
    this.b = b; this.icons = icons; this.scene = new THREE.Scene(); this.scene.environment = env; this.figs = new Map(); this.tweens = [];
    const dark = { wood: "#120d10", grass: "#141a18", stone: "#1a1116" }[b.stage.theme]; this.scene.background = new THREE.Color(dark); this.scene.fog = new THREE.Fog(dark, 17, 36);
    const d = light(this.scene, true, b.stage.theme === "stone" ? "#ffb27a" : "#ffdcb0"), c = this.center = new THREE.Vector3((b.w - 1) / 2, 0, (b.h - 1) / 2);
    d.position.add(c); d.target.position.copy(c); Object.assign(d.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
    this.scene.add(makeField(b)); this.cam = new THREE.PerspectiveCamera(30, 1, 0.5, 80); this.pan = { x: 0, z: 0, k: 1 };
    const tg = new THREE.PlaneGeometry(0.98, 0.98); tg.rotateX(-Math.PI / 2); this.tiles = [];
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const m = new THREE.Mesh(tg, mats.move); m.position.set(x, 0.015, y); m.visible = false; m.renderOrder = 1; this.scene.add(m); this.tiles.push(m); }
    /* 選んでいるマスの四すみの印 */
    this.cur = new THREE.Group(); const cm = new THREE.MeshBasicMaterial({ color: "#ffe27a", toneMapped: false }), cg = new THREE.PlaneGeometry(0.2, 0.05); cg.rotateX(-Math.PI / 2);
    for (const a of [-1, 1]) for (const e of [-1, 1]) for (const v of [0, 1]) { const m = new THREE.Mesh(cg, cm); m.rotation.y = v * Math.PI / 2; m.position.set(a * (v ? 0.4 : 0.32), 0, e * (v ? 0.32 : 0.4)); this.cur.add(m); } this.cur.visible = false; this.cur.position.y = 0.04; this.scene.add(this.cur);
    this.pathMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }); this.path = null;
    b.units.forEach((u) => this.addUnit(u));
  }
  addUnit(u) {
    const f = makeFigure(u.key), g = new THREE.Group(); f.root.scale.multiplyScalar(0.9); g.add(f.root); g.position.set(u.x, 0, u.y); f.root.rotation.y = u.side === "me" ? Math.PI : 0;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.41, 40, 1, 0, Math.PI * 1.45), new THREE.MeshBasicMaterial({ color: u.side === "me" ? "#45f0dc" : "#ff4a40", transparent: true, opacity: 0.9, side: 2, toneMapped: false, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    const c = document.createElement("canvas"); c.width = 128; c.height = 150; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, toneMapped: false, depthTest: false })); s.scale.set(0.5, 0.586, 1); s.position.y = f.height * 0.9 + 0.34; s.renderOrder = 5; g.add(s);
    const o = { f, g, ring, c, t, s, u, shown: u.hp }; this.figs.set(u.uid, o); this.scene.add(g); const im = new Image(); im.onload = () => { o.im = im; this.badge(u); }; im.src = this.icons[u.key].icon; this.badge(u);
  }
  badge(u) {
    const o = this.figs.get(u.uid), x = o.c.getContext("2d"), me = u.side === "me"; x.clearRect(0, 0, 128, 150); x.fillStyle = "#0c1a1c"; x.fillRect(14, 4, 100, 100); if (o.im) x.drawImage(o.im, 60, 140, 280, 280, 17, 7, 94, 94);
    x.strokeStyle = u.boss ? "#e8b23c" : me ? "#6fd9cc" : "#c0453c"; x.lineWidth = 6; x.strokeRect(14, 4, 100, 100); x.fillStyle = "#0a0a0c"; x.fillRect(6, 112, 116, 26); x.fillStyle = me ? "#3fd3ee" : "#ff5548"; x.fillRect(10, 116, 108 * Math.max(0, u.hp) / u.max, 18);
    x.font = "900 24px sans-serif"; x.textAlign = "center"; x.lineWidth = 5; x.strokeStyle = "#000"; x.strokeText(u.hp, 64, 134); x.fillStyle = "#fff"; x.fillText(u.hp, 64, 134); o.t.needsUpdate = true;
  }
  /* cells: Map("x,y" → 色の名前) */
  paint(cells) { this.tiles.forEach((m, i) => { const k = cells?.get((i % this.b.w) + "," + Math.floor(i / this.b.w)); m.visible = !!k; if (k) m.material = mats[k]; }); }
  cursor(p) { this.cur.visible = !!p; if (p) { this.cur.position.x = p.x; this.cur.position.z = p.y; } }
  drawPath(ps) {
    if (this.path) { this.path.traverse((m) => m.geometry?.dispose()); this.scene.remove(this.path); this.path = null; } if (!ps || ps.length < 2) return; const g = (this.path = new THREE.Group());
    for (let i = 1; i < ps.length; i++) { const a = ps[i - 1], e = ps[i], l = i === ps.length - 1 ? 0.8 : 1.05, m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(e.x - a.x) * l || 0.05, 0.01, Math.abs(e.y - a.y) * l || 0.05), this.pathMat); m.position.set(a.x + (e.x - a.x) * l / 2, 0.05, a.y + (e.y - a.y) * l / 2); g.add(m); }
    const a = ps[ps.length - 2], e = ps[ps.length - 1], c = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 3), this.pathMat), h = new THREE.Group(); c.rotation.x = Math.PI / 2; c.scale.z = 0.12; h.add(c); h.rotation.y = Math.atan2(e.x - a.x, e.y - a.y); h.position.set(e.x - (e.x - a.x) * 0.14, 0.05, e.y - (e.y - a.y) * 0.14); g.add(h); this.scene.add(g);
  }
  tween(ms, fn) { return new Promise((r) => this.tweens.push({ t: 0, ms, fn, r })); }
  face(u, p) { const o = this.figs.get(u.uid); if (p.x !== u.x || p.y !== u.y) o.f.root.rotation.y = Math.atan2(p.x - u.x, p.y - u.y); }
  async walk(u, ps) { const o = this.figs.get(u.uid); if (ps.length > 1) o.f.pose("walk", 0.1); for (let i = 1; i < ps.length; i++) { const a = ps[i - 1], e = ps[i]; o.f.root.rotation.y = Math.atan2(e.x - a.x, e.y - a.y); await this.tween(150, (k) => o.g.position.set(a.x + (e.x - a.x) * k, 0, a.y + (e.y - a.y) * k)); } o.f.pose("idle", 0.15); }
  async lunge(u, t, sk) { const o = this.figs.get(u.uid); this.face(u, t); o.f.pose("cast", 0.18); await this.tween(sk ? 420 : 200, () => {}); o.f.pose("strike", 0.12); await this.tween(160, () => {}); setTimeout(() => o.f.pose("idle", 0.3), 260); }
  async hurt(u) { const o = this.figs.get(u.uid); this.badge(u); o.f.pose("hurt", 0.08); await this.tween(300, (k) => { o.f.flash("#ff3020", (1 - k) * 0.9); o.g.position.x = u.x + Math.sin(k * 30) * 0.05 * (1 - k); }); if (u.hp <= 0) { o.s.visible = o.ring.visible = false; await this.tween(520, (k) => { o.f.root.rotation.x = -k * 1.45; o.f.root.position.y = -0.5 * Math.max(0, k - 0.6); }); o.g.visible = false; } else o.f.pose("idle", 0.25); }
  sync() { this.b.units.forEach((u) => { const o = this.figs.get(u.uid); if (u.hp > 0) { o.f.dim(u.acted && this.b.side === u.side); this.badge(u); } }); }
  fit(w, h, top, bottom) {
    this.size = [w, h, top, bottom]; const c = this.cam, b = this.b; c.aspect = w / h; c.fov = w < h ? 40 : 30; c.clearViewOffset(); c.updateProjectionMatrix(); const el = 0.9, dir = new THREE.Vector3(0, Math.sin(el), Math.cos(el)), v = new THREE.Vector3(); const safe = (h - top - bottom) / h * 2;
    let lo = 5, hi = 60; const box = (d) => { c.position.copy(this.center).addScaledVector(dir, d); c.lookAt(this.center); c.updateMatrixWorld(); let X = 0, y0 = 9, y1 = -9; for (const x of [-0.55, b.w - 0.45]) for (const z of [-0.5, b.h - 0.45]) for (const y of [0, z < 0 ? 1.5 : 0]) { v.set(x, y, z).project(c); X = Math.max(X, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } return [X, y0, y1]; };
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, [X, a, e] = box(m); X > 0.985 || e - a > safe ? (lo = m) : (hi = m); } const [, a, e] = box(hi); this.dist = hi; this.dir = dir; this.scene.fog.near = hi + 5; this.scene.fog.far = hi + 26; const mid = 1 - top / h * 2 - safe / 2; this.off = ((a + e) / 2 - mid) / 2 * h; this.place();
  }
  place() { const [w, h] = this.size, p = this.pan; p.k = Math.min(1.1, Math.max(0.4, p.k)); const m = (1.12 - p.k) * 9; p.x = Math.min(m, Math.max(-m, p.x)); p.z = Math.min(m, Math.max(-m, p.z)); const c = this.center.clone().add(new THREE.Vector3(p.x, 0, p.z)); this.cam.position.copy(c).addScaledVector(this.dir, this.dist * p.k); this.cam.lookAt(c); this.cam.setViewOffset(w, h, 0, -this.off, w, h); this.cam.updateMatrixWorld(); }
  screen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return [(v.x + 1) / 2 * this.size[0], (1 - v.y) / 2 * this.size[1]]; }
  /* 押した場所のマスと、人物の体を押したときの人 */
  pick(px, py) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(px / this.size[0] * 2 - 1, 1 - py / this.size[1] * 2), this.cam); const q = new THREE.Vector3(), hit = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), q); const x = Math.round(q.x), y = Math.round(q.z), cell = hit && x >= 0 && y >= 0 && x < this.b.w && y < this.b.h ? { x, y } : null;
    let body = null; for (const o of this.figs.values()) { if (o.u.hp <= 0) continue; const [a, b] = this.screen(o.u.x, 0, o.u.y), [, t] = this.screen(o.u.x, o.f.height * 0.9 + 0.55, o.u.y), w = (b - t) * 0.24; if (px > a - w && px < a + w && py > t && py < b + 6 && (!body || o.u.y > body.y)) body = o.u; } return { cell, body };
  }
  update(dt) { this.figs.forEach((o) => { if (o.g.visible) { o.f.update(dt); o.ring.rotation.z += dt * 0.6; } }); const s = 1 + Math.sin(performance.now() / 180) * 0.05; this.cur.scale.set(s, 1, s); for (const t of [...this.tweens]) { t.t += dt * 1000; const k = Math.min(1, t.t / t.ms); t.fn(k); if (k >= 1) { this.tweens.splice(this.tweens.indexOf(t), 1); t.r(); } } }
  dispose() { this.figs.forEach((o) => o.f.dispose()); this.scene.traverse((m) => { if (m.isMesh && m.material?.map && m.material.map !== tileTex) m.material.map.dispose(); }); }
}
