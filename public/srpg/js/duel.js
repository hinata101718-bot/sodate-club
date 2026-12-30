/* 交戦の演出。戦技に動画があれば動画を流し、なければ3Dで見せる */
import * as THREE from "three";
import { makeFigure, light } from "./models.js";
import { makeArena } from "./scenery.js";
import { MOVIES } from "./data.js";
import { sfx } from "./sound.js";

const FX = { fire: ["#ff4a2a", "#ffb060"], ice: ["#4aa8ff", "#e0f6ff"], wind: ["#38e0a0", "#dcffe8"], thunder: ["#ffb52a", "#fff2b0"], dark: ["#9a2aff", "#ff4a6a"], hit: ["#ffd9a0", "#ffffff"] };
const NOISE = "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}";
const fxMat = (frag) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() } }, vertexShader: "varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 u; uniform float t,k; uniform vec3 a,b;" + NOISE + frag });
const glow = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "#fff"); g.addColorStop(0.25, "rgba(255,255,255,.7)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

class Sparks {
  constructor(sc) { this.n = 500; this.p = new Float32Array(1500).fill(-99); this.v = new Float32Array(1500); this.l = new Float32Array(500); this.c = new Float32Array(1500); this.o = new Float32Array(1500); this.i = 0; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.c, 3)); this.m = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.085, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); this.m.frustumCulled = false; sc.add(this.m); }
  emit(n, at, spread, vel, vs, cols, life = 0.9) { const c = new THREE.Color(); while (n--) { const i = (this.i = (this.i + 1) % this.n), R = () => Math.random() * 2 - 1; for (let q = 0; q < 3; q++) { this.p[i * 3 + q] = at[q] + R() * spread; this.v[i * 3 + q] = vel[q] + R() * vs; } this.l[i] = life * (0.5 + Math.random() * 0.7); c.set(cols[Math.random() < 0.5 ? 0 : 1]); this.o.set([c.r, c.g, c.b], i * 3); } }
  update(dt) { for (let i = 0; i < this.n; i++) { if (this.l[i] <= 0) { this.p[i * 3 + 1] = -99; continue; } this.l[i] -= dt; const k = Math.min(1, this.l[i] * 2.2); for (let q = 0; q < 3; q++) { this.p[i * 3 + q] += this.v[i * 3 + q] * dt; this.v[i * 3 + q] *= 1 - dt * 1.4; this.c[i * 3 + q] = this.o[i * 3 + q] * k; } } this.m.geometry.attributes.position.needsUpdate = this.m.geometry.attributes.color.needsUpdate = true; }
}

export class Duel {
  constructor(env, theme, el) {
    this.el = el; this.scene = new THREE.Scene(); this.scene.environment = env; this.cam = new THREE.PerspectiveCamera(34, 1, 0.05, 90); this.tw = []; this.shake = 0; this.at = new THREE.Vector3();
    const d = light(this.scene, true, theme === "stone" ? "#ff9f66" : "#ffd8a6", 3.6); Object.assign(d.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); this.arena = makeArena(theme); this.scene.add(this.arena); this.fog = new THREE.Fog(theme === "stone" ? "#5a3434" : "#a9a89c", 14, 48); this.scene.fog = this.fog; this.black = new THREE.Color("#0a0508"); this.sparks = new Sparks(this.scene);
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), fxMat("void main(){vec2 p=u-.5;float r=length(p*vec2(1.,.8));float w=n(vec2(atan(p.y,p.x)*3.,r*7.-t*1.6))*n(p*9.+vec2(0,-t*2.));gl_FragColor=vec4(mix(a,b,w)*(smoothstep(.5,.05,r)*.35+w*smoothstep(.5,.15,r)*1.1)*k,1.);}")); this.back.visible = false; this.scene.add(this.back);
    this.ribs = [0, 1, 2].map((i) => { const g = new THREE.BufferGeometry(), N = 60, p = [], uv = [], ix = []; for (let q = 0; q <= N; q++) { const v = q / N, a = i * 2.1 + v * 5.2, r = 0.55 + v * 0.5, y = 0.35 + v * 1.55 + i * 0.12, w = Math.sin(v * Math.PI) * 0.2 + 0.02; p.push(Math.cos(a) * r, y - w, Math.sin(a) * r, Math.cos(a) * r * 1.12, y + w, Math.sin(a) * r * 1.12); uv.push(v, 0, v, 1); if (q < N) { const o = q * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const m = new THREE.Mesh(g, fxMat("void main(){float w=n(vec2(u.x*9.-t*5.,u.y*3.));float e=smoothstep(0.,.35,u.y)*smoothstep(1.,.45,u.y+w*.35);gl_FragColor=vec4(mix(a,b,pow(w,1.5)+.2)*e*step(u.x,k*1.2)*smoothstep(0.,.2,u.x)*1.7,1.);}")); m.visible = false; this.scene.add(m); return m; });
    this.wave = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1, 1, 1), fxMat("void main(){float x=abs(u.x-.5)*2.;float w=n(vec2(u.x*22.,u.y*5.+t*9.));float s=smoothstep(1.,.0,x)*step(u.y,k)*smoothstep(k-.55,k,u.y);gl_FragColor=vec4(mix(a,b,w*.9)*s*(w*w*2.6+.35),1.);}")); this.wave.rotation.x = -Math.PI / 2; this.wave.visible = false; this.scene.add(this.wave);
    this.arc = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.35, 60, 1, 0, 3.6), fxMat("void main(){gl_FragColor=vec4(0.);}")); const am = this.arc.material; am.vertexShader = "varying vec2 q; void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"; am.fragmentShader = "varying vec2 q; uniform float t,k; uniform vec3 a,b; void main(){float r=(length(q)-.75)/.6,g=atan(q.y,q.x);g=g<-.01?g+6.2832:g;float f=g/3.6,h=k*1.7;float s=smoothstep(h-.75,h,f)*step(f,h);gl_FragColor=vec4(mix(a,b,r)*pow(r,1.6)*smoothstep(1.,.9,r)*s*2.6,1.);}"; this.arc.visible = false; this.scene.add(this.arc);
  }
  resize(w, h) { this.cam.aspect = w / h; this.tall = w < h; this.cam.fov = this.tall ? 46 : 32; this.cam.updateProjectionMatrix(); }
  tween(s, fn = () => {}, ease = (k) => k) { return new Promise((r) => this.tw.push({ t: 0, s, fn, ease, r })); }
  view(p, a) { this.cp = new THREE.Vector3(...p); this.at.set(...a); }
  move(s, p0, a0, p1, a1) { const A = new THREE.Vector3(...p0), B = new THREE.Vector3(...p1), C = new THREE.Vector3(...a0), D = new THREE.Vector3(...a1); this.view(p0, a0); return this.tween(s, (k) => { this.cp.lerpVectors(A, B, k); this.at.lerpVectors(C, D, k); }, (k) => 1 - (1 - k) ** 2.2); }
  col(fx) { this.fx = FX[fx]; for (const m of [this.back, ...this.ribs, this.wave, this.arc]) { m.material.uniforms.a.value.set(this.fx[0]); m.material.uniforms.b.value.set(this.fx[1]); } }
  dark(on) { this.arena.visible = !on; this.scene.fog = on ? null : this.fog; this.scene.background = on ? this.black : null; }
  hit(side, dmg, left, max) { this.el.hp(side, left, max); this.el.pop(dmg); this.el.flash(); this.shake = 0.16; sfx("hit"); }
  update(dt) {
    dt *= this.skip ? 14 : 1; const T = performance.now() / 1000; this.A?.update(dt); this.B?.update(dt); this.sparks.update(dt); for (const m of [this.back, ...this.ribs, this.wave]) m.material.uniforms.t.value = T;
    for (const t of [...this.tw]) { t.t += dt; const k = Math.min(1, t.t / t.s); t.fn(t.ease(k)); if (k >= 1) { this.tw.splice(this.tw.indexOf(t), 1); t.r(); } }
    if (this.cp) { this.shake = Math.max(0, this.shake - dt * 0.4); const s = this.shake, R = () => (Math.random() - 0.5) * s; this.cam.position.copy(this.cp).add(new THREE.Vector3(R(), R(), R())); this.cam.lookAt(this.at); }
  }
  /* d: { a, b（人の情報）, skill, hits:[傷…], dead, counter } */
  async play(d) {
    this.skip = false; this.el.open(d); const movie = d.skill && MOVIES[d.a.key];
    if (movie) await this.movie(d, movie);
    else {
      const A = (this.A = makeFigure(d.a.key)), B = (this.B = makeFigure(d.b.key)); this.scene.add(A.root, B.root); A.root.position.set(0, 0, -2.6); B.root.position.set(0, 0, 2.6); B.root.rotation.y = Math.PI;
      if (d.skill) await this.skillShow(d, A, B); else { await this.blow(d.a, d.b, A, B, d.hits[0], d.dead, d.b.max, d.b.hp - d.hits[0], "b"); if (d.counter) { A.root.position.set(0, 0, -2.6); A.pose("idle", 0); await this.blow(d.b, d.a, B, A, d.counter, d.a.hp - d.counter <= 0, d.a.max, d.a.hp - d.counter, "a"); } }
      await this.tween(0.35); this.scene.remove(A.root, B.root); A.dispose(); B.dispose(); this.A = this.B = null;
    }
    this.tw = []; this.el.close();
  }
  async movie(d, m) {
    const v = await this.el.movie(m.src); let left = d.b.hp, i = 0; if (!v) { return this.fallbackHits(d); }
    await new Promise((r) => { const tick = () => { while (i < d.hits.length && v.currentTime >= (m.hits?.[i] ?? v.duration * (0.55 + i * 0.12))) { left -= d.hits[i]; this.hit("b", d.hits[i++], left, d.b.max); } if (this.skip || v.ended || v.error) { while (i < d.hits.length) { left -= d.hits[i++]; this.el.hp("b", left, d.b.max); } r(); } else setTimeout(tick, 30); }; tick(); }); this.el.movieEnd();
  }
  async fallbackHits(d) { let left = d.b.hp; for (const h of d.hits) { left -= h; this.hit("b", h, left, d.b.max); await this.tween(0.3); } }
  async fall(F, dir) { F.face("hurt"); await this.tween(0.55, (k) => { F.root.rotation.x = -1.5 * k * k; F.root.position.y = 0.12 * k; F.root.position.z += dir * 0.012; }); this.sparks.emit(40, [F.root.position.x, 0.1, F.root.position.z], 0.6, [0, 0.5, 0], 0.6, ["#a89070", "#6a5a48"], 0.8); }
  /* ふつうの攻撃。a が b をなぐる（向きは座標から決める） */
  async blow(a, b, A, B, dmg, dead, max, left, side) {
    const za = A.root.position.z, zb = B.root.position.z, s = Math.sign(zb - za), far = a.range[1] > 1, k = this.tall ? 1.25 : 1; this.col(a.kind === "magic" ? (a.skill?.fx || "dark") : "hit"); this.dark(false); A.face("fierce"); A.pose("cast", 0.28); sfx("ready");
    await this.move(0.55, [1.5 * s * k, 1.55, za - s * 1.5 * k], [0, 1.25, zb], [1.15 * s * k, 1.4, za - s * 1.15 * k], [0, 1.2, zb]);
    if (far) { A.pose("strike", 0.12); sfx(a.kind === "magic" ? "magic" : "bow"); await this.tween(0.32, (q) => this.sparks.emit(9, [0, 1.25 - q * 0.05, za + (zb - za) * q], 0.05, [0, 0, 0], 0.25, this.fx, 0.35)); this.view([1.3 * s * k, 1.35, zb - s * 2.5 * k], [0, 1.15, zb]); }
    else { sfx("dash"); await this.tween(0.2, (q) => { A.root.position.z = za + (zb - s * 1.05 - za) * q; }, (q) => q * q); this.view([(this.tall ? 4.9 : 3) * s, 1.4, zb - s * (this.tall ? 0.75 : 1.2)], [0, 1.0, zb - s * 0.5]); A.pose("strike", 0.12); sfx("slash"); this.arc.visible = true; this.arc.position.set(0, 1.15, zb - s * 0.95); this.arc.rotation.set(-1.15, s > 0 ? 0 : Math.PI, 0.3); this.tween(0.32, (q) => (this.arc.material.uniforms.k.value = q)).then(() => (this.arc.visible = false)); await this.tween(0.12); }
    B.pose("hurt", 0.07); B.face("hurt"); this.hit(side, dmg, left, max); this.sparks.emit(60, [0, 1.2, zb - s * 0.2], 0.15, [0, 0.8, s * 1.5], 2, this.fx, 0.7); this.tween(0.3, (q) => B.flash("#ff6a40", (1 - q) * 0.8)); await this.tween(0.42, (q) => { B.root.position.z = zb + s * 0.22 * Math.sin(q * 1.57); });
    if (dead) await this.fall(B, s); else { B.pose("idle", 0.25); B.face("open"); await this.tween(0.3); }
  }
  async skillShow(d, A, B) {
    const k = this.tall ? 1.3 : 1, H = A.height * 0.9; this.col(d.skill.fx); this.dark(true); B.root.visible = false; A.pose("pray", 0); A.face("closed"); sfx("charge"); this.back.visible = true; this.back.position.set(0, 1.4, -4.4); this.back.material.uniforms.k.value = 0.25;
    const up = () => this.sparks.emit(3, [0, 0.7, -2.6], 1.1, [0, 1.1, 0], 0.4, this.fx, 1.3); this.el.say(d.skill.name, d.skill.say);
    await Promise.all([this.move(1.0, [0.3, H, -2.6 + 1.5 * k], [0, H - 0.08, -2.6], [0.12, H, -2.6 + 1.15 * k], [0, H - 0.05, -2.6]), this.tween(0.95, (q) => { up(); if (q > 0.6) A.face("fierce"); })]);
    A.pose("cast", 0.35); sfx("magic"); this.ribs.forEach((r) => { r.visible = true; r.position.set(0, 0, -2.6); }); this.el.flash();
    await Promise.all([this.move(1.05, [-1.3 * k, 1.0, -2.6 + 2.0 * k], [0, 1.2, -2.6], [0.9 * k, 1.45, -2.6 + 2.2 * k], [0, 1.15, -2.6]), this.tween(1.05, (q) => { up(); this.back.material.uniforms.k.value = 0.25 + q; this.ribs.forEach((r, i) => { r.material.uniforms.k.value = Math.min(1, q * 1.7); r.rotation.y += 0.05 + i * 0.012; }); })]);
    this.back.visible = false; this.ribs.forEach((r) => (r.visible = false)); this.dark(false); B.root.visible = true; this.el.flash(); A.pose("strike", 0.12); sfx("dash"); this.wave.visible = true; this.wave.position.set(0, 0.05, 0.1); this.wave.scale.set(1, 5.4, 1); this.wave.rotation.z = Math.PI;
    await Promise.all([this.move(0.6, [0.9, 0.75, -3.6], [0, 0.9, 2.6], [0.5, 0.95, -0.6], [0, 1.05, 2.6]), this.tween(0.6, (q) => { this.wave.material.uniforms.k.value = q * 1.15; this.sparks.emit(7, [0, 0.2, -2.4 + q * 5], 0.4, [0, 1, 1], 0.9, this.fx, 0.6); })]); this.wave.visible = false;
    let left = d.b.hp; B.face("hurt"); for (let i = 0; i < d.hits.length; i++) { left -= d.hits[i]; const x = i % 2 ? 0.7 : -0.7; this.view([x * k, 1.35, 2.6 - 1.85 * k], [0, 1.25, 2.6]); B.pose(i % 2 ? "idle" : "hurt", 0.06); this.hit("b", d.hits[i], left, d.b.max); sfx("slash"); this.sparks.emit(70, [0, 1.25, 2.4], 0.2, [0, 1, 1], 2.4, this.fx, 0.8); this.arc.visible = true; this.arc.position.set(0, 1.25, 2.25); this.arc.rotation.set(0.1, Math.PI, i * 2.2); await this.tween(0.34, (q) => { this.arc.material.uniforms.k.value = q * 1.2; B.flash(this.fx[0], (1 - q) * 0.9); }); } this.arc.visible = false;
    if (d.dead) { this.view([0.8 * k, 1.5, -2.6 - 1.6 * k], [0, 0.9, 2.6]); A.root.position.z = -1.2; A.pose("idle", 0.3); this.tween(0.9, () => this.sparks.emit(2, [0, 1.6, 0.5], 1.8, [0.3, -0.3, 0], 0.3, this.fx, 1.4)); await this.fall(B, 1); await this.tween(0.35); } else { B.pose("idle", 0.3); await this.tween(0.45); }
  }
}
