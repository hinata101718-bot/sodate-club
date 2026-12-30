/* 人物の3Dモデル。素材は使わず、すべてここで形を組み立てる。
   骨（体・頭・腕・足）ごとに1つの形へまとめ、色は頂点に塗る。正面は +Z、右手は -X */
import * as THREE from "three";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (c) => new THREE.Color(c);
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- 形を作る道具 ---------- */
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.i = []; }
  /* color は色ひとつ、または [下の色, 上の色]。shine は光るつや（金属・髪） */
  add(g, color, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], shine = 0 } = {}) {
    const m = new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...scale));
    g = g.clone(); g.applyMatrix4(m);
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3;
    g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;
    const two = Array.isArray(color), a = C(two ? color[0] : color), b = C(two ? color[1] : color), t = new THREE.Color();
    for (let k = 0; k < P.count; k++) {
      this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k));
      t.copy(a); if (two) t.lerp(b, (P.getY(k) - y0) / Math.max(1e-6, y1 - y0));
      this.c.push(t.r, t.g, t.b); this.s.push(shine);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(g.index.getX(k) + base);
    else for (let k = 0; k < P.count; k++) this.i.push(k + base);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute("aShine", new THREE.Float32BufferAttribute(this.s, 1));
    g.setIndex(this.i); return g;
  }
}
const grid = (rows, cols, fn, closed = true) => {
  const p = [], ix = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) p.push(...fn(r / (rows - 1), closed ? c / cols : c / (cols - 1)));
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < (closed ? cols : cols - 1); c++) {
    const a = r * cols + c, b = r * cols + (c + 1) % cols, d = a + cols, e = b + cols; ix.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
};
/* 回転体。prof は下から [半径, 高さ]。z でつぶし、rip でひだをつける */
const lathe = (prof, { z = 1, seg = 36, rip = 0, n = 12, rows = 0, smooth = true } = {}) => {
  let pts = prof;
  if (smooth) { const cv = new THREE.CatmullRomCurve3(prof.map(([r, y]) => V(r, y, 0)), false, "catmullrom", 0.4); pts = cv.getPoints(rows || prof.length * 4).map((v) => [Math.max(0, v.x), v.y]); }
  const y0 = pts[0][1], y1 = pts[pts.length - 1][1];
  return grid(pts.length, seg, (v, u) => {
    const [r, y] = pts[Math.round(v * (pts.length - 1))], a = -u * Math.PI * 2, low = 1 - (y - y0) / (y1 - y0);
    const k = r * (1 + rip * low * Math.cos(a * n)); return [Math.sin(a) * k, y, Math.cos(a) * k * z];
  });
};
/* 毛束・布・管。pts を通る先細りの帯。center から外向きを表面とする */
const strand = (pts, w, { flat = 0.4, seg = 14, round = 8, center = null, out = [0, 0, 1], tip = 0.05, taper = null } = {}) => {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), ce = center && V(...center), o = V(...out);
  const T = taper || ((t) => lerp(1, tip, t ** 2.2) * Math.min(1, 0.55 + t * 3));
  const N = V(), S = V();
  return grid(seg + 1, round, (v, u) => {
    const p = cv.getPoint(v), t = cv.getTangent(v);
    N.copy(ce ? p.clone().sub(ce) : o); N.addScaledVector(t, -N.dot(t)).normalize(); S.crossVectors(t, N);
    const a = u * Math.PI * 2, k = w * T(v); p.addScaledVector(S, Math.cos(a) * k).addScaledVector(N, -Math.sin(a) * k * flat); return [p.x, p.y, p.z];
  });
};
const sph = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
const cyl = (r1, r2, h, s = 14) => new THREE.CylinderGeometry(r1, r2, h, s);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cone = (r, h, s = 10) => new THREE.ConeGeometry(r, h, s);
const tor = (r, t, arc = Math.PI * 2, a = 8, b = 28) => new THREE.TorusGeometry(r, t, a, b, arc);
const plate = (pts, depth, bevel = 0.004) => {
  const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }); g.translate(0, 0, -depth / 2); return g;
};
const curvePts = (pts, n = 24) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0))).getPoints(n).map((v) => [v.x, v.y]);

/* ---------- 塗り ---------- */
const ramp = (() => { const t = new THREE.DataTexture(new Uint8Array([118, 118, 150, 205, 232, 255, 255, 255].flatMap((v) => [v, v, v, 255])), 8, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const RIM = `
  float rimv = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.2);
  outgoingLight += diffuseColor.rgb * rimv * 0.75 + vec3(1.0, .86, .68) * rimv * 0.10;
  float shv = max(dot(normal, normalize(vec3(-.25, .62, .72))), 0.0);
  outgoingLight += (diffuseColor.rgb * .8 + .2) * vShine * (smoothstep(.93, .985, shv) * .85 + smoothstep(.6, .95, shv) * .18);
  #include <opaque_fragment>`;
function toonMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aShine; varying float vShine; varying vec3 vObj;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvShine = aShine; vObj = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying float vShine; varying vec3 vObj;
      float hsh(vec3 p){ return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.54); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      float weave = mix(sin(vObj.x * 900.) * sin(vObj.y * 900.) * .05, 0., step(.2, vShine));
      diffuseColor.rgb *= .80 + weave + .12 * hsh(vObj * 60.) * step(vShine, .2) + .1 * hsh(vObj * 140.);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, .30, vShine);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = smoothstep(.5, 1., vShine) * .85;");
  };
  m.customProgramCacheKey = () => "srpg-real"; return m;
}
const lineMat = new THREE.MeshBasicMaterial({ color: "#1a0f14", side: THREE.BackSide });
lineMat.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvec4 mvO = modelViewMatrix * vec4(position, 1.0); transformed += normalize(normal) * clamp(-mvO.z * 0.0009, 0.0011, 0.009);");
};
/* MeshBasicMaterial は色だけなら法線を読まないので、必ず属性を宣言しておく（three が attribute normal を常に用意する） */

/* ---------- 顔 ---------- */
const HW = 0.128, HH = 0.158, HD = 0.132;
function headGeo(male) {
  const g = new THREE.SphereGeometry(1, 48, 40), P = g.attributes.position, uv = g.attributes.uv;
  for (let k = 0; k < P.count; k++) {
    let x = P.getX(k), y = P.getY(k), z = P.getZ(k); const t = Math.max(0, -y);
    const jaw = male ? 0.34 : 0.42; x *= (male ? 0.97 : 0.95) * (1 - jaw * t ** (male ? 2.0 : 2.3)); if (z > 0) z *= 0.95 - 0.06 * t; else z *= 1 - 0.35 * t;
    let px = x * HW, py = y * HH, pz = z * HD;
    if (z > 0) {
      const nx = x / 0.13, ny = (y + 0.36) / 0.13; pz += 0.011 * Math.exp(-(nx * nx + ny * ny));
      if (y < -0.75) pz += 0.012 * Math.exp(-((x / 0.3) ** 2)) * ((-y - 0.75) / 0.25);
    }
    P.setXYZ(k, px, py, pz); uv.setXY(k, 0.5 + px / (HW * 2.1), 0.5 + py / (HH * 2.1));
  }
  g.computeVertexNormals(); const N = g.attributes.normal, n = V();
  for (let k = 0; k < N.count; k++) { n.set(N.getX(k), N.getY(k) * 0.5, N.getZ(k)); if (P.getZ(k) > 0) n.lerp(V(0, 0.25, 1), 0.55); n.normalize(); N.setXYZ(k, n.x, n.y, n.z); }
  return g;
}
const headCache = {};
/* 顔は絵として描く。mood: open / closed / fierce / hurt */
function faceTex(f, mood) {
  const S = 1024, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d");
  const X = (v) => S / 2 + (v / 2.1) * S, Y = (v) => S / 2 - (v / 2.1) * S, L = (v) => (v / 2.1) * S;
  x.fillStyle = f.skin; x.fillRect(0, 0, S, S);
  /* 髪の影・首もとの影・ほお */
  let g = x.createLinearGradient(0, Y(0.62), 0, Y(0.16)); g.addColorStop(0, f.shade); g.addColorStop(1, f.shade + "00"); x.fillStyle = g; x.globalAlpha = 0.8; x.fillRect(0, 0, S, Y(0.1)); x.globalAlpha = 1;
  if (f.blush) for (const s of [-1, 1]) { g = x.createRadialGradient(X(s * 0.5), Y(-0.42), 0, X(s * 0.5), Y(-0.42), L(0.24)); g.addColorStop(0, f.blush); g.addColorStop(1, f.blush + "00"); x.globalAlpha = 0.42; x.fillStyle = g; x.fillRect(X(s * 0.5) - 200, Y(-0.42) - 200, 400, 400); x.globalAlpha = 1; }
  const m = f.male, ew = m ? 0.195 : 0.232, eh = m ? 0.112 : 0.2, ey = m ? -0.12 : -0.16, ex = m ? 0.36 : 0.375;
  x.lineCap = x.lineJoin = "round";
  for (const s of [-1, 1]) {
    x.save(); x.translate(X(s * ex), Y(ey)); x.scale(s, 1); /* 以下、外側が + */
    const w = L(ew), h = L(eh), tilt = -L(f.tilt ?? 0.03);
    const narrow = mood === "fierce" ? 0.78 : mood === "hurt" ? 0.45 : 1;
    if (mood === "closed") {
      x.strokeStyle = f.lash; x.lineWidth = L(0.028); x.beginPath(); x.moveTo(-w, -h * 0.05); x.quadraticCurveTo(0, h * 0.62, w * 1.05, tilt - h * 0.02); x.stroke();
      x.lineWidth = L(0.016); for (const q of [0.55, 0.85]) { x.beginPath(); x.moveTo(w * q, h * 0.3 * (1.2 - q) + tilt * q); x.lineTo(w * (q + 0.22), h * 0.42 * (1.3 - q) + tilt * q + h * 0.12); x.stroke(); }
      if (f.shadow) { x.strokeStyle = f.shadow; x.globalAlpha = 0.45; x.lineWidth = L(0.05); x.beginPath(); x.moveTo(-w * 0.6, -h * 0.05); x.quadraticCurveTo(w * 0.3, h * 0.2, w * 1.1, tilt - h * 0.2); x.stroke(); x.globalAlpha = 1; }
    } else {
      const top = -h * narrow, eye = () => { x.beginPath(); x.moveTo(-w, h * 0.28); x.bezierCurveTo(-w * 0.75, top * 0.95, w * 0.35, top * 1.35, w, tilt); x.bezierCurveTo(w * 0.8, h * 0.62, -w * 0.3, h * 0.98, -w, h * 0.28); x.closePath(); };
      if (f.shadow) { x.strokeStyle = f.shadow; x.globalAlpha = 0.5; x.lineWidth = L(0.07); x.beginPath(); x.moveTo(-w * 0.3, top * 0.95); x.quadraticCurveTo(w * 0.6, top * 1.15, w * 1.2, tilt * 1.4); x.stroke(); x.globalAlpha = 1; }
      x.save(); eye(); x.fillStyle = f.glow ? "#2a0508" : "#fffaf6"; x.fill(); x.clip();
      const iw = L(m ? 0.105 : 0.142), ih = L(m ? 0.128 : 0.19);
      g = x.createLinearGradient(0, -ih, 0, ih); g.addColorStop(0, f.eye[0]); g.addColorStop(0.55, f.eye[1]); g.addColorStop(1, f.eye[2]);
      x.fillStyle = g; x.beginPath(); x.ellipse(-w * 0.03, h * 0.02, iw, ih, 0, 0, 7); x.fill(); x.strokeStyle = f.eye[0]; x.lineWidth = L(0.012); x.stroke();
      x.fillStyle = f.glow ? "#fff2c0" : "#1a0a10"; x.beginPath(); x.ellipse(-w * 0.03, 0, iw * 0.42, ih * 0.46, 0, 0, 7); x.fill();
      x.fillStyle = "rgba(40,20,40,.32)"; x.fillRect(-w, top * 1.4, w * 2.2, h * 0.52 * narrow + h * 0.25);
      x.fillStyle = "#fff"; x.beginPath(); x.ellipse(-s * iw * 0.42 - w * 0.03, -ih * 0.36, iw * 0.3, ih * 0.24, 0, 0, 7); x.fill();
      x.globalAlpha = 0.75; x.beginPath(); x.ellipse(s * iw * 0.4, ih * 0.45, iw * 0.17, ih * 0.13, 0, 0, 7); x.fill(); x.globalAlpha = 1; x.restore();
      /* 上まつげ：太い三日月、目じりをはねる */
      x.fillStyle = f.lash; x.beginPath(); x.moveTo(-w * 1.04, h * 0.32); x.bezierCurveTo(-w * 0.78, top * 1.02, w * 0.35, top * 1.42, w * (m ? 1.06 : 1.28), tilt - h * (m ? 0.05 : 0.32));
      x.bezierCurveTo(w * 0.72, top * 0.62, w * 0.1, top * (m ? 0.9 : 0.86), -w * 1.04, h * 0.32); x.fill();
      x.strokeStyle = f.lash; x.globalAlpha = 0.55; x.lineWidth = L(0.009); x.beginPath(); x.moveTo(w * 0.95, tilt + h * 0.1); x.quadraticCurveTo(w * 0.4, h * 0.82, -w * 0.4, h * 0.78); x.stroke();
      x.globalAlpha = 0.6; x.strokeStyle = f.line; x.lineWidth = L(0.01); x.beginPath(); x.moveTo(-w * 0.7, top * 1.05); x.quadraticCurveTo(w * 0.2, top * 1.75, w * 1.0, tilt * 1.6 - h * 0.35); x.stroke(); x.globalAlpha = 1;
    }
    /* まゆ */
    const bd = mood === "fierce" ? 0.07 : mood === "hurt" ? -0.03 : 0, by = -L(m ? 0.225 : 0.35), bw = L(m ? 0.052 : 0.02);
    x.fillStyle = f.brow; x.beginPath(); x.moveTo(-w * 1.0, by + L(bd + 0.03)); x.quadraticCurveTo(w * 0.2, by - L(0.07), w * 1.3, by - L(m ? 0.03 : 0.0) + tilt); x.quadraticCurveTo(w * 0.2, by - L(0.07) + bw * 1.5, -w * 1.0, by + L(bd + 0.03) + bw * 1.7); x.fill();
    x.restore();
  }
  /* 鼻・口 */
  x.strokeStyle = f.line; x.globalAlpha = 0.65; x.lineWidth = L(m ? 0.016 : 0.012); x.beginPath(); x.moveTo(X(0.035), Y(-0.4)); x.quadraticCurveTo(X(0.0), Y(-0.45), X(-0.04), Y(-0.415)); x.stroke(); x.globalAlpha = 1;
  const my = -0.64, mw = m ? 0.14 : 0.085;
  if (f.lip) {
    x.fillStyle = f.lip; x.beginPath(); x.moveTo(X(-mw), Y(my + 0.01)); x.quadraticCurveTo(X(-0.04), Y(my + 0.058), X(0), Y(my + 0.034)); x.quadraticCurveTo(X(0.04), Y(my + 0.058), X(mw), Y(my + 0.01)); x.quadraticCurveTo(X(0), Y(my - 0.075), X(-mw), Y(my + 0.01)); x.fill();
    x.fillStyle = "rgba(255,255,255,.4)"; x.beginPath(); x.ellipse(X(0), Y(my - 0.022), L(0.032), L(0.009), 0, 0, 7); x.fill();
  }
  x.strokeStyle = f.lip ? "#8a2a35" : f.line; x.lineWidth = L(0.013); x.beginPath(); const cv = mood === "fierce" || mood === "hurt" || m ? -0.004 : 0.02;
  x.moveTo(X(-mw * 1.02), Y(my + cv)); x.quadraticCurveTo(X(0), Y(my - cv), X(mw * 1.02), Y(my + cv)); x.stroke();
  if (f.mark) { /* 額の花の印 */
    x.fillStyle = f.mark; for (const [dx, dy, a, l] of [[0, 0.065, 0, 0.05], [-0.032, 0.02, -0.55, 0.036], [0.032, 0.02, 0.55, 0.036]]) { x.save(); x.translate(X(dx), Y(0.33 + dy)); x.rotate(a); x.beginPath(); x.ellipse(0, 0, L(0.014), L(l), 0, 0, 7); x.fill(); x.restore(); }
    x.beginPath(); x.arc(X(0), Y(0.285), L(0.013), 0, 7); x.fill();
  }
  if (f.scar) { x.strokeStyle = "#8c4a3c"; x.lineWidth = L(0.022); x.beginPath(); x.moveTo(X(0.5), Y(0.12)); x.lineTo(X(0.34), Y(-0.42)); x.stroke(); }
  if (f.mask) { /* 口もとの布 */ x.fillStyle = f.mask; x.beginPath(); x.moveTo(0, Y(-0.3)); x.quadraticCurveTo(X(0), Y(-0.24), S, Y(-0.3)); x.lineTo(S, S); x.lineTo(0, S); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ---------- 衣装と見た目 ---------- */
const FAIR = { skin: "#ffe6d8", shade: "#dc9f93", line: "#a5594f", lash: "#2b141b", blush: "#ff9d94" };
const TAN = { male: true, skin: "#eebf9c", shade: "#b47a5c", line: "#7a4030", lash: "#20130f", brow: "#20130f", tilt: 0.05 };
const LOOK = {
  kouran: { face: { ...FAIR, eye: ["#5c1414", "#c0392f", "#ffb27a"], brow: "#3d1f22", lip: "#d2424a", mark: "#d8343c", shadow: "#e0604f", tilt: 0.05 }, hair: ["#160b12", "#3a1e28"], style: "dance",
    robe: ["#7c1220", "#d23a34"], under: "#fff0e4", sash: "#f0b64a", trim: "#f3c766", sleeve: ["#e8504a", "#c22a32"], sleeveW: 0.2, scarf: "#ff9f8e", flower: "#ff7f9c", gold: "#f6c95c", weapon: "fan" },
  hakurei: { face: { ...FAIR, eye: ["#22265f", "#5a6fd0", "#bfe2ff"], brow: "#33283c", lip: "#cf5a68", mark: "#7a5fd0", shadow: "#9c86d8", tilt: 0.03 }, hair: ["#17131f", "#3a3150"], style: "noble",
    robe: ["#4b3a86", "#8f7ccc"], under: "#f6f1ff", sash: "#8a2f58", trim: "#e9d9a0", sleeve: ["#f3e6f8", "#b9a3e2"], sleeveW: 0.23, scarf: "#cfe3ff", flower: null, gold: "#f2d27a", weapon: "staff" },
  suiu: { face: { ...FAIR, eye: ["#124a35", "#2fa06b", "#c6f5b0"], brow: "#4a3022", lip: "#d8685c", shadow: "#c8875c", tilt: 0.045 }, hair: ["#3a2014", "#7a4a2c"], style: "tail",
    robe: ["#1f5a44", "#3f9a70"], under: "#f4f1dc", sash: "#7a4a24", trim: "#e2c878", sleeve: ["#f4f1dc", "#dfe6c4"], sleeveW: 0.075, scarf: null, flower: null, gold: "#dcb860", weapon: "bow", short: true },
  sougetsu: { face: { ...FAIR, male: true, skin: "#fbdcc8", blush: null, eye: ["#142a4d", "#3f78b8", "#a8dcff"], brow: "#141823", tilt: 0.06 }, hair: ["#0c0f18", "#2a3550"], style: "swords",
    robe: ["#16264a", "#2f5490"], under: "#e8eef8", sash: "#101a30", trim: "#a8c4e8", sleeve: ["#2f5490", "#1b305c"], sleeveW: 0.085, gold: "#c9d6e6", weapon: "sword", coat: true },
  gakurai: { face: { ...TAN, eye: ["#2a1a08", "#7a5220", "#d8a850"], scar: true }, hair: ["#17110e", "#3b2c24"], style: "warrior", beard: "#1d1512",
    armor: ["#23503a", "#2f6a4a"], cloth: "#7a5a26", trim: "#e2b650", metal: "#b98f3c", gold: "#e8bd55", weapon: "glaive", bulk: 1.16 },

  heisotsu: { face: { ...TAN, eye: ["#20140c", "#5a3c20", "#a07848"] }, hair: ["#15100e", "#2c221e"], style: "helmet", armor: ["#5e4a34", "#77603f"], cloth: "#6a2a24", trim: "#a88a58", metal: "#8c8f98", gold: "#a88a58", weapon: "spear", bulk: 0.98 },
  yumihei: { face: { ...TAN, eye: ["#20140c", "#5a3c20", "#a07848"], mask: "#4a3a34" }, hair: ["#15100e", "#2c221e"], style: "hood", hood: ["#4a3426", "#7a5a3c"],
    robe: ["#4a3426", "#7d5c3c"], under: "#cbb998", sash: "#2c1f18", trim: "#a88a58", sleeve: ["#7d5c3c", "#5a4230"], sleeveW: 0.07, gold: "#a88a58", weapon: "bow", coat: true },
  juuhei: { face: { ...TAN, eye: ["#20140c", "#5a3c20", "#a07848"] }, hair: ["#15100e", "#2c221e"], style: "helmet", beard: "#15100e", armor: ["#2a2e38", "#3b414e"], cloth: "#5a1f22", trim: "#8f7b52", metal: "#aab0bc", gold: "#a08a58", weapon: "glaive", bulk: 1.2 },
  youjutsu: { face: { ...TAN, skin: "#d8cfc8", shade: "#8c7a90", eye: ["#4a0a52", "#b03ac8", "#ffb8ff"], mask: "#241a34" }, hair: ["#b9b4c4", "#eeeaf4"], style: "hood", hood: ["#1f1530", "#46306a"],
    robe: ["#1c132c", "#46306a"], under: "#8a3a6a", sash: "#c08a3a", trim: "#c08a3a", sleeve: ["#46306a", "#2a1c44"], sleeveW: 0.19, gold: "#c08a3a", weapon: "darkstaff" },
  kurogane: { face: { ...TAN, skin: "#d9a27e", eye: ["#8c0a0a", "#ff3a20", "#ffd060"], glow: true, scar: true }, hair: ["#0c0a0c", "#2a2228"], style: "horned", beard: "#0f0c0e", armor: ["#17141b", "#2a2530"], cloth: "#7a0f1a", trim: "#d09a3a", metal: "#5a5564", gold: "#e0a83c", weapon: "greatglaive", bulk: 1.34, cape: "#7a0f1a" },
};

/* ---------- 武器（右手の中が原点） ---------- */
function weaponGeo(type, L) {
  const g = new Geo();
  if (type === "sword") {
    g.add(cyl(0.013, 0.013, 0.16), "#1a1f30", { pos: [0, -0.02, 0] }).add(plate([[-0.05, 0], [0.05, 0], [0.035, 0.022], [-0.035, 0.022]], 0.02), "#d9c48a", { pos: [0, 0.06, 0], shine: 1 });
    g.add(plate([[-0.019, 0], [0.019, 0], [0.016, 0.66], [0, 0.74], [-0.016, 0.66]], 0.005, 0.003), ["#9fb6d8", "#f2f8ff"], { pos: [0, 0.08, 0], shine: 1 });
    g.add(strand([[0, -0.1, 0], [0.01, -0.18, 0.01], [0, -0.27, 0]], 0.012, { flat: 0.6 }), "#5a8ad0");
  } else if (type === "spear") {
    g.add(cyl(0.013, 0.013, 1.75), "#6a4426", { pos: [0, 0.2, 0] }).add(plate([[-0.035, 0.03], [0, 0], [0.035, 0.03], [0, 0.24]], 0.006), "#c8ced8", { pos: [0, 1.07, 0], shine: 1 });
    g.add(cone(0.05, 0.12), ["#c23a30", "#7a1a18"], { pos: [0, 1.04, 0] });
  } else if (type === "glaive" || type === "greatglaive") {
    const big = type === "greatglaive", k = big ? 1.3 : 1.05;
    g.add(cyl(0.017 * k, 0.017 * k, 1.6 * k), big ? "#1c1518" : "#4a2a1c", { pos: [0, 0.12, 0] });
    const blade = [...curvePts([[-0.02, 0], [-0.075, 0.12], [-0.085, 0.3], [-0.01, 0.5]]), ...curvePts([[0.0, 0.42], [0.012, 0.28], [0.03, 0.2], [0.02, 0.1], [0.03, 0]])];
    g.add(plate(blade, 0.008), big ? ["#5a4a5a", "#ffb0a0"] : ["#8f9cae", "#f0f4fa"], { pos: [0, 0.92 * k, 0], scale: [k * 1.15, k, 1], shine: 1 });
    g.add(cyl(0.03 * k, 0.024 * k, 0.09), L.gold, { pos: [0, 0.9 * k, 0], shine: 1 }).add(sph(0.03 * k), L.gold, { pos: [0, 0.12 - 0.8 * k, 0], shine: 1 });
    for (const s of [0, 1, 2]) g.add(strand([[0.01, 0.88 * k, 0], [0.05 + s * 0.012, 0.8 * k, 0.01 * s], [0.045, 0.7 * k, 0]], 0.014), "#c23a30");
  } else if (type === "staff" || type === "darkstaff") {
    const d = type === "darkstaff";
    g.add(cyl(0.012, 0.015, 1.35), d ? "#2a1c20" : "#e8dcc0", { pos: [0, 0.1, 0] }).add(tor(0.075, 0.011, Math.PI * 1.6), L.gold, { pos: [0, 0.87, 0], rot: [0, 0, -Math.PI * 0.3], shine: 1 });
    g.add(sph(0.046), d ? ["#5a1080", "#ff9aff"] : ["#4a86ff", "#e8fbff"], { pos: [0, 0.87, 0], shine: 1 });
    for (const s of [-1, 1]) g.add(strand([[s * 0.07, 0.85, 0], [s * 0.085, 0.75, 0.01], [s * 0.075, 0.62, 0]], 0.01), d ? "#8a2a9a" : "#9ab8ff");
  } else if (type === "bow") {
    const p = [[0, -0.52, 0.08], [0, -0.36, -0.03], [0, -0.14, -0.045], [0, 0, 0], [0, 0.14, -0.045], [0, 0.36, -0.03], [0, 0.52, 0.08]].map(([x, y, z]) => [x, y, -z]);
    g.add(strand(p, 0.018, { flat: 0.8, seg: 30, taper: (t) => 1 - Math.abs(t - 0.5) * 1.1, out: [1, 0, 0] }), L === LOOK.suiu ? "#c98f3e" : "#5a3a22", { shine: 0.4 });
    g.add(cyl(0.0025, 0.0025, 1.04, 5), "#f4ecd8", { pos: [0, 0, -0.08] }).add(cyl(0.022, 0.022, 0.1), "#7a2a20");
  }
  return g;
}
/* 扇：骨と紙を扇形に並べる。開き具合は fold で変える */
function fanMesh(mat) {
  const grp = new THREE.Group(), n = 13;
  for (let k = 0; k < n; k++) {
    const g = new Geo(), edge = k === 0 || k === n - 1;
    g.add(plate([[-0.004, 0], [0.004, 0], [0.011, 0.31], [-0.011, 0.31]], 0.002, 0.001), edge ? "#7a1a20" : "#d9b06a", { shine: 0.3 });
    if (!edge || true) g.add(plate([[-0.021, 0.12], [0.021, 0.12], [0.046, 0.32], [-0.046, 0.32]], 0.0015, 0.0008), k % 3 === 1 ? ["#ffd9d2", "#f27a7a"] : ["#fff3e4", "#ffb9a8"], { pos: [0, 0, k % 2 ? 0.004 : 0] });
    g.add(box(0.09, 0.01, 0.004), "#e8b84c", { pos: [0, 0.322, k % 2 ? 0.004 : 0], shine: 1 });
    const m = new THREE.Mesh(g.build(), mat); m.castShadow = true; grp.add(m);
  }
  grp.fold = (o) => grp.children.forEach((m, k) => { m.rotation.z = (0.5 - k / (n - 1)) * lerp(0.12, 2.5, o); }); grp.fold(1); return grp;
}

/* ---------- 頭 ---------- */
function hairGeo(L) {
  const g = new Geo(), back = new Geo(), H = L.hair, sh = 0.55, ce = [0, 0, -0.01];
  /* 頭の丸みに沿う点。a＝正面からの角度、e＝高さ(-1..1) */
  const on = (a, e, k = 1.06) => { const c = Math.sqrt(Math.max(0, 1 - e * e)); return [Math.sin(a) * c * HW * k, e * HH * k, Math.cos(a) * c * HD * k]; };
  const cap = (k, front, col = H, shine = sh) => {
    const s = new THREE.SphereGeometry(1, 40, 30), P = s.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x, z), line = front + 0.0 - Math.max(0, Math.abs(a) - 0.75) * 0.9;
      const inn = y < line && Math.abs(a) < 1.75 ? 0.8 : 1; const low = y < -0.45 ? 0.86 : 1;
      P.setXYZ(i, x * HW * k * inn * low, y * HH * k * inn, (z * HD * k - 0.006) * inn * low);
    }
    s.computeVertexNormals(); g.add(s, col, { shine });
  };
  const bang = (a0, a1, e1, w, e0 = 0.84, k = 1.1) => g.add(strand([on(a0, e0, 1.05), on(lerp(a0, a1, 0.35), lerp(e0, e1, 0.42), k + 0.03), on(lerp(a0, a1, 0.8), lerp(e0, e1, 0.8), k), on(a1, e1, k - 0.02)], w, { center: ce, flat: 0.3, tip: 0.02 }), H, { shine: sh });
  const lock = (a, len, w, s = 1, k = 1.07) => { const p = on(a, 0.35, k), q = on(a, -0.35, k + 0.02); g.add(strand([p, q, [q[0] * 1.02, q[1] - len * 0.5, q[2] + 0.012], [q[0] * 0.96, q[1] - len, q[2] + 0.02 * s]], w, { center: ce, flat: 0.45, seg: 18 }), H, { shine: sh }); };
  const long = (n, len, spread, w) => { for (let k = 0; k < n; k++) { const a = Math.PI + (k / (n - 1) - 0.5) * 2.1, p = on(a, 0.25, 1.02), d = len * (0.86 + 0.14 * Math.cos((k / (n - 1) - 0.5) * 5 + k)); const q = Math.sin(a);
    back.add(strand([p, [p[0] * 1.15, -0.13, p[2] - 0.02], [q * spread * 0.8, -0.13 - d * 0.45, -0.17], [q * spread, -0.13 - d * 0.8, -0.16 - (k % 2) * 0.012], [q * spread * 0.8, -0.13 - d, -0.13]], w, { center: [0, -0.3, 0.1], flat: 0.38, seg: 22, taper: (t) => (t < 0.7 ? 0.75 + t * 0.4 : (1 - t) * 3.45 + 0.02) }), H, { shine: sh }); } };
  const flower = (p, r, col, cc = "#ffe08a") => { const o = V(...p).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), o), e = new THREE.Euler().setFromQuaternion(q);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, v = V(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0.003).applyQuaternion(q); g.add(sph(1, 10, 8), [col, "#ffd6de"], { pos: [p[0] + v.x, p[1] + v.y, p[2] + v.z], rot: [e.x, e.y, e.z], scale: [r * 0.52, r * 0.52, r * 0.24] }); }
    g.add(sph(r * 0.26), cc, { pos: [p[0] + o.x * r * 0.2, p[1] + o.y * r * 0.2, p[2] + o.z * r * 0.2], shine: 1 }); };
  const dangle = (p, n) => { g.add(sph(0.011), L.gold, { pos: p, shine: 1 }); for (let k = 1; k <= n; k++) g.add(sph(k === n ? 0.0105 : 0.0052, 8, 6), k === n ? "#fff2da" : L.gold, { pos: [p[0], p[1] - k * 0.018, p[2]], shine: 1 }); };
  const S = L.style;
  if (S === "dance") {
    cap(1.09, 0.42); for (const s of [-1, 1]) { bang(s * 0.05, s * 0.62, 0.26, 0.04); bang(s * 0.2, s * 0.95, 0.02, 0.036); bang(s * 0.45, s * 1.12, -0.3, 0.036); bang(s * 0.6, s * 1.25, -0.62, 0.03); lock(s * 1.2, 0.26, 0.022); }
    long(9, 0.62, 0.15, 0.042);
    g.add(sph(0.066), H, { pos: [0, 0.198, -0.035], scale: [1.25, 0.85, 1], shine: sh }).add(tor(0.05, 0.02), H, { pos: [0, 0.235, -0.04], rot: [0.25, 0, 0], shine: sh });
    for (const s of [-1, 1]) { flower([s * 0.1, 0.128, 0.048], 0.034, L.flower); flower([s * 0.128, 0.078, 0.022], 0.025, "#ffb0a0"); dangle([s * 0.142, 0.035, 0.024], 6); g.add(strand([[s * 0.02, 0.22, 0], [s * 0.1, 0.25, -0.01], [s * 0.175, 0.225, -0.01]], 0.008, { flat: 0.7 }), L.gold, { shine: 1 }); }
    flower([0.03, 0.172, 0.055], 0.027, "#ff96a6");
  } else if (S === "noble") {
    cap(1.09, 0.5); for (const s of [-1, 1]) { bang(s * 0.02, s * 0.85, 0.2, 0.045); bang(s * 0.15, s * 1.08, -0.18, 0.04); bang(s * 0.5, s * 1.2, -0.66, 0.032); lock(s * 1.18, 0.36, 0.024); g.add(tor(0.052, 0.021), H, { pos: [s * 0.062, 0.2, -0.02], rot: [0.1, s * 0.5, 0], shine: sh }); }
    long(9, 0.7, 0.13, 0.04); g.add(sph(0.05), H, { pos: [0, 0.19, -0.03], shine: sh });
    const crown = curvePts([[-0.075, 0], [-0.085, 0.035], [-0.045, 0.03], [-0.025, 0.07], [0, 0.095], [0.025, 0.07], [0.045, 0.03], [0.085, 0.035], [0.075, 0]], 40);
    g.add(plate(crown, 0.006, 0.003), L.gold, { pos: [0, 0.138, 0.055], rot: [-0.25, 0, 0], shine: 1 }).add(sph(0.012), "#8a5ae0", { pos: [0, 0.17, 0.056], shine: 1 });
    for (const s of [-1, 1]) dangle([s * 0.128, 0.115, 0.035], 8);
  } else if (S === "tail") {
    cap(1.09, 0.4); bang(-0.1, 0.55, 0.2, 0.042); bang(0.0, -0.5, 0.18, 0.04); bang(0.25, 1.0, -0.02, 0.036); bang(-0.3, -1.05, -0.02, 0.036); bang(0.12, 0.05, 0.06, 0.03); for (const s of [-1, 1]) { bang(s * 0.5, s * 1.16, -0.7, 0.032); lock(s * 1.2, 0.1, 0.022); }
    g.add(tor(0.034, 0.012), "#e8c25a", { pos: [0, 0.125, -0.115], rot: [0.9, 0, 0], shine: 1 });
    for (let k = 0; k < 6; k++) { const s = (k - 2.5) / 2.5; back.add(strand([[s * 0.015, 0.11, -0.11], [s * 0.05, 0.13, -0.19], [s * 0.075, -0.06, -0.24], [s * 0.06, -0.3, -0.2 - 0.02 * (k % 2)], [s * 0.03, -0.44, -0.16]], 0.036, { center: [0, 0, 0], flat: 0.6, seg: 20 }), H, { shine: sh }); }
    g.add(strand([[0.1, 0.1, 0.03], [0.15, 0.17, 0.0], [0.17, 0.26, -0.05]], 0.018, { flat: 0.15 }), ["#3f9a70", "#d8ffd8"]);
  } else if (S === "swords") {
    cap(1.1, 0.42); bang(0.05, 0.65, 0.02, 0.04); bang(-0.05, -0.42, -0.02, 0.036); bang(0.3, 1.05, -0.12, 0.038); bang(-0.3, -1.0, -0.14, 0.038); bang(0.02, 0.1, -0.08, 0.03); for (const s of [-1, 1]) { bang(s * 0.5, s * 1.18, -0.66, 0.032); lock(s * 1.25, 0.16, 0.024); }
    g.add(sph(0.045), H, { pos: [0, 0.17, -0.06], shine: sh }).add(cyl(0.03, 0.036, 0.035), "#c9d6e6", { pos: [0, 0.165, -0.06], shine: 1 }).add(cyl(0.004, 0.004, 0.16), "#c9d6e6", { pos: [0, 0.17, -0.06], rot: [0, 0, 1.57], shine: 1 });
    for (let k = 0; k < 6; k++) { const s = (k - 2.5) / 2.5; back.add(strand([[s * 0.01, 0.18, -0.07], [s * 0.05, 0.16, -0.16], [s * 0.085, -0.08, -0.2], [s * 0.08, -0.4 - 0.05 * (k % 2), -0.17]], 0.036, { center: [0, 0, 0.1], flat: 0.5, seg: 20 }), H, { shine: sh }); }
  } else if (S === "warrior") {
    cap(1.08, 0.5); for (const s of [-1, 1]) { bang(s * 0.1, s * 1.1, 0.34, 0.036, 0.8, 1.07); lock(s * 1.4, 0.04, 0.026); }
    g.add(sph(0.05), H, { pos: [0, 0.175, -0.03], shine: sh }).add(cyl(0.034, 0.04, 0.04), L.gold, { pos: [0, 0.165, -0.03], shine: 1 });
    const s = lathe([[1.1, -0.022], [1.09, 0.026]], { smooth: false, z: HD / HW, seg: 40 }); g.add(s, "#a8322a", { pos: [0, 0.074, -0.005], scale: [HW, 1, HW] });
    for (const q of [-1, 1]) back.add(strand([[0, 0.06, -0.15], [q * 0.04, 0.0, -0.2], [q * 0.05, -0.16, -0.19], [q * 0.07, -0.28, -0.2]], 0.02, { flat: 0.2 }), "#a8322a");
  } else if (S === "helmet" || S === "horned") {
    const M = L.metal, hz = HD / HW;
    g.add(lathe([[HW * 1.2, 0.025], [HW * 1.17, 0.075], [HW * 1.0, 0.14], [HW * 0.55, 0.19], [0.012, 0.215]], { z: hz, seg: 40 }), [M, "#eef0f4"].slice(0, S === "horned" ? 1 : 2).concat(S === "horned" ? [L.trim] : []), { pos: [0, 0, -0.005], shine: 1 });
    g.add(lathe([[HW * 1.3, 0.018], [HW * 1.3, 0.044]], { z: hz, seg: 40, smooth: false }), L.trim, { pos: [0, 0.012, -0.004], shine: 1 });
    /* 首まわりの垂れ（正面は開ける） */
    for (let r = 0; r < 3; r++) g.add(grid(2, 26, (v, u) => { const a = 0.95 + u * (Math.PI * 2 - 1.9), k = HW * (1.16 + r * 0.09 + v * 0.05); return [Math.sin(a) * k, 0.03 - (r + v) * 0.062, Math.cos(a) * k * hz]; }, false), r % 2 ? L.armor[1] : L.armor[0], { shine: 0.5 });
    g.add(cyl(0.006, 0.012, 0.07), L.trim, { pos: [0, 0.235, -0.005], shine: 1 });
    if (S === "horned") for (const s of [-1, 1]) { g.add(strand([[s * 0.09, 0.1, 0.075], [s * 0.18, 0.17, 0.085], [s * 0.2, 0.29, 0.06], [s * 0.15, 0.4, 0.03]], 0.022, { flat: 0.6, seg: 20 }), L.gold, { shine: 1 }); }
    g.add(plate(curvePts([[-0.045, 0], [-0.05, 0.05], [-0.02, 0.055], [0, 0.1], [0.02, 0.055], [0.05, 0.05], [0.045, 0]], 24), 0.008), L.gold, { pos: [0, 0.045, HD * 1.22], rot: [-0.2, 0, 0], shine: 1 });
    for (let k = 0; k < 4; k++) back.add(strand([[0, 0.26, -0.01], [(k - 1.5) * 0.02, 0.31, -0.07], [(k - 1.5) * 0.035, 0.22, -0.18], [(k - 1.5) * 0.04, 0.05, -0.23]], 0.024, { flat: 0.6 }), S === "horned" ? "#b01a22" : ["#1a1416", "#4a3a3c"]);
  } else if (S === "hood") {
    bang(0.1, 0.7, 0.12, 0.034); bang(-0.1, -0.7, 0.12, 0.034);
    const hd = grid(20, 30, (v, u) => { const a = 0.62 + u * (Math.PI * 2 - 1.24), e = lerp(-1.02, 0.98, v), c = Math.sqrt(1 - Math.min(0.999, e * e * 0.96)), k = 1.24 + (e < -0.5 ? (-e - 0.5) * 0.7 : 0); return [Math.sin(a * lerp(1, 1, v)) * Math.max(c, e < 0 ? 0.62 : 0.05) * HW * k, e * HH * 1.24, Math.cos(a) * Math.max(c, e < 0 ? 0.62 : 0.05) * HD * k]; }, false);
    g.add(hd, L.hood); g.add(sph(1), L.hood[1], { pos: [0, 0.09, -0.012], scale: [HW * 1.13, HH * 0.76, HD * 1.13] });
    if (L.weapon === "darkstaff") for (const s of [-1, 1]) lock(s * 0.95, 0.25, 0.022, 1, 1.05);
  }
  if (L.beard) {
    for (let k = -5; k <= 5; k++) { const a = k * 0.2, q = Math.abs(k), p = [Math.sin(a) * HW * 0.74, -0.112 + q * 0.0125, Math.cos(a) * HD * 0.88]; g.add(strand([p, [p[0] * 0.98, p[1] - 0.035, p[2] + 0.012], [p[0] * 0.62, p[1] - (0.13 - q * 0.013), p[2] + 0.002]], 0.017, { center: [0, -0.04, 0], flat: 0.5 }), L.beard, { shine: 0.25 }); }
    for (const s of [-1, 1]) g.add(strand([[s * 0.006, -0.078, HD * 0.985], [s * 0.035, -0.082, HD * 0.96], [s * 0.056, -0.125, HD * 0.86]], 0.0105, { center: [0, -0.05, 0] }), L.beard);
  }
  return [g, back];
}

/* ---------- 体を組み立てる ---------- */
const protoCache = {};
function parts(keyName) {
  if (protoCache[keyName]) return protoCache[keyName];
  const L = LOOK[keyName], heavy = !!L.armor, male = !!L.face.male, B = L.bulk || 1, skin = L.face.skin;
  const torso = new Geo(), skirt = new Geo(), up = [new Geo(), new Geo()], fore = [new Geo(), new Geo()], leg = [new Geo(), new Geo()], cape = new Geo();
  const sw = (male ? 0.165 : 0.125) * B; /* 肩幅の半分 */
  torso.add(cyl(male ? 0.05 : 0.033, male ? 0.062 : 0.042, 0.15), skin, { pos: [0, 0.42, 0] });
  if (heavy) {
    torso.add(lathe([[0.125 * B, 0], [0.135 * B, 0.1], [0.155 * B, 0.23], [0.13 * B, 0.33], [0.07, 0.385]], { z: 0.78 }), L.cloth);
    /* 小札：段ごとに重ねる */
    for (let r = 0; r < 5; r++) { const y = 0.03 + r * 0.062, R = (0.142 + 0.026 * Math.sin((r + 0.6) / 4.6 * 2.6)) * B; torso.add(lathe([[R * 1.05, y - 0.012], [R, y + 0.056]], { z: 0.8, smooth: false, rip: 0.035, n: 26, seg: 156 }), r % 2 ? L.armor[1] : L.armor[0], { shine: 0.55 }); torso.add(lathe([[R * 1.058, y - 0.016], [R * 1.056, y - 0.008]], { z: 0.8, smooth: false }), L.trim, { shine: 0.6 }); }
    torso.add(lathe([[0.162 * B, 0.325], [0.135 * B, 0.375], [0.085, 0.405]], { z: 0.8 }), L.trim, { shine: 0.8 });
    for (const s of [-1, 1]) { torso.add(sph(0.05 * B), L.metal, { pos: [s * 0.073 * B, 0.245, 0.108 * B], scale: [1, 1, 0.42], shine: 1 }).add(tor(0.05 * B, 0.007), L.trim, { pos: [s * 0.073 * B, 0.245, 0.116 * B], shine: 1 }); }
    torso.add(lathe([[0.143 * B, -0.03], [0.15 * B, 0.03]], { z: 0.82, smooth: false }), "#2a1712").add(sph(0.045 * B), L.gold, { pos: [0, 0.0, 0.122 * B], scale: [1.1, 1, 0.4], shine: 1 });
    skirt.add(lathe([[0.215 * B, -0.42], [0.18 * B, -0.2], [0.13 * B, 0]], { z: 0.86, rip: 0.07, n: 10, seg: 60 }), L.cloth);
    for (const a of [0.62, -0.62, 1.65, -1.65, 2.7, -2.7]) for (let r = 0; r < 4; r++) { const k = (0.163 + r * 0.02) * B; skirt.add(box(0.135 * B, 0.082, 0.014), r % 2 ? L.armor[0] : L.armor[1], { pos: [Math.sin(a) * k, -0.05 - r * 0.072, Math.cos(a) * k * 0.88], rot: [-0.16 * Math.cos(a), a, 0.1 * Math.sin(a)], shine: 0.5 }); }
    skirt.add(plate([[-0.06, 0], [0.06, 0], [0.075, -0.46], [0, -0.52], [-0.075, -0.46]].reverse(), 0.008), [L.cloth, L.trim], { pos: [0, 0, 0.148 * B], rot: [-0.13, 0, 0] });
    if (L.cape) cape.add(grid(18, 22, (v, u) => { const a = (u - 0.5) * 2, k = 0.18 + v * 0.26; return [a * k * B, 0.36 - v * 1.12, -0.13 * B - v * 0.16 - 0.028 * Math.cos(a * 12) * v]; }, false), ["#3a070e", L.cape]);
  } else {
    const wz = 0.76, w = male ? 1.17 : 1;
    torso.add(lathe([[0.088 * w, 0], [0.1 * w, 0.09], [0.122 * w, 0.19], [0.12 * w, 0.27], [0.085, 0.345], [0.05, 0.385]], { z: wz }), [L.robe[1], L.robe[1]]);
    /* 前合わせ：左右の襟を重ねる */
    for (const s of [1, -1]) { const zf = s === -1 ? 0.006 : 0; torso.add(strand([[s * 0.05, 0.405, -0.035], [s * 0.06, 0.375, 0.035], [s * 0.028, 0.27, 0.098 * w + zf], [-s * 0.035, 0.15, 0.099 * w + zf], [-s * 0.07, 0.06, 0.066 * w + zf]], 0.027, { center: [0, 0.2, 0], flat: 0.22, seg: 24, taper: () => 1 }), L.under); torso.add(strand([[s * 0.071, 0.4, -0.03], [s * 0.083, 0.36, 0.035], [s * 0.055, 0.26, 0.095 * w + zf], [-s * 0.008, 0.13, 0.101 * w + zf], [-s * 0.045, 0.05, 0.08 * w + zf]], 0.012, { center: [0, 0.2, 0], flat: 0.5, seg: 24, taper: () => 1 }), L.trim, { shine: 0.5 }); }
    torso.add(lathe([[0.098 * w, -0.035], [0.101 * w, 0.02], [0.103 * w, 0.085]], { z: wz + 0.05 }), L.sash).add(lathe([[0.106 * w, 0.012], [0.107 * w, 0.036]], { z: wz + 0.05, smooth: false }), L.gold, { shine: 1 }).add(sph(0.024), L.gold, { pos: [0, 0.025, 0.087 * w], scale: [1, 1, 0.5], shine: 1 });
    const len = L.short ? -0.44 : L.coat ? -0.72 : -0.965, R = L.short ? 0.2 : L.coat ? 0.225 : 0.3;
    if (!L.coat && !L.short) skirt.add(lathe([[R * 0.97, len], [R * 0.8, len * 0.8], [0.15, len * 0.45], [0.1, len * 0.15], [0.08, 0]], { z: 0.92, rip: 0.1, n: 11, seg: 88 }), L.under);
    skirt.add(grid(20, 64, (v, u) => { /* 前が割れた上着 */ const op = L.coat ? 0.3 : L.short ? 0.22 : 0.42, a = op * v + u * (Math.PI * 2 - 2 * op * v), y = v * len, r = (lerp(0.094, R, v ** 0.85) + 0.012 * v) * (1 + 0.075 * v * Math.cos(a * 9)); return [Math.sin(a) * r * w, y, Math.cos(a) * r * 0.92]; }, false), L.robe);
    skirt.add(grid(2, 64, (v, u) => { const op = L.coat ? 0.3 : L.short ? 0.22 : 0.42, a = op + u * (Math.PI * 2 - 2 * op), r = (R + 0.016 + v * 0.002) * (1 + 0.075 * Math.cos(a * 9)); return [Math.sin(a) * r * w, len + 0.035 - v * 0.037, Math.cos(a) * r * 0.92]; }, false), L.trim, { shine: 0.5 });
    /* 帯の垂れ */
    for (const s of [-1, 1]) skirt.add(strand([[s * 0.012, 0.0, 0.09], [s * 0.02, -0.15, 0.135], [s * 0.028, -0.32, 0.165], [s * 0.03, -0.5, 0.205]].map(([x, y, z]) => (L.short ? [x, y * 0.8, z] : [x, y, z])), 0.02, { flat: 0.18, taper: () => 1 }), [L.gold, L.sash]);
  }
  for (const i of [0, 1]) {
    const s = i ? 1 : -1; /* 0＝右(-X) 1＝左(+X) */
    if (heavy) {
      up[i].add(cyl(0.05 * B, 0.044 * B, 0.24), L.cloth, { pos: [0, -0.12, 0] });
      for (let r = 0; r < 4; r++) up[i].add(new THREE.SphereGeometry(0.098 * B, 20, 10, 0, Math.PI * 2, 0, 1.25), r % 2 ? L.armor[1] : L.armor[0], { pos: [s * (0.008 + r * 0.013), 0.012 - r * 0.043, 0], rot: [0, 0, -s * 0.5], scale: [0.95, 0.8, 1.06], shine: 0.7 });
      up[i].add(new THREE.SphereGeometry(0.05 * B, 14, 8), L.gold, { pos: [s * 0.045, 0.06 * B, 0], scale: [1, 0.55, 1], shine: 1 });
      fore[i].add(cyl(0.043 * B, 0.036 * B, 0.2), L.armor[0], { pos: [0, -0.1, 0], shine: 0.5 }).add(cyl(0.049 * B, 0.041 * B, 0.13), L.metal, { pos: [0, -0.1, 0], shine: 1 }).add(cyl(0.052 * B, 0.052 * B, 0.014), L.trim, { pos: [0, -0.035, 0], shine: 1 }).add(cyl(0.044 * B, 0.044 * B, 0.014), L.trim, { pos: [0, -0.165, 0], shine: 1 });
    } else {
      up[i].add(lathe([[0.043, -0.24], [0.045, -0.12], [0.052, -0.01], [0.03, 0.045]], { z: 1 }), L.robe[1]).add(sph(0.05), L.robe[1], { pos: [0, 0, 0] });
      const W = L.sleeveW; /* 広い袖：手首へ向けてたれる */
      fore[i].add(grid(16, 34, (v, u) => { const a = u * Math.PI * 2, r = lerp(0.043, W, v ** 1.35), drop = Math.max(0, -Math.cos(a)); return [Math.sin(a) * lerp(0.043, W * 0.42, v), -v * 0.19 - drop * v * W * 0.35, Math.cos(a) * r * (W > 0.1 ? 0.55 : 0.8) - drop * v * W * 0.75]; }), L.sleeve);
      fore[i].add(grid(2, 34, (v, u) => { const a = u * Math.PI * 2, d = Math.max(0, -Math.cos(a)), k = 1.03; return [Math.sin(a) * W * 0.42 * k, -0.178 - v * 0.02 - d * W * 0.35, (Math.cos(a) * W * (W > 0.1 ? 0.55 : 0.8) - d * W * 0.75) * k]; }), L.trim, { shine: 0.4 });
      fore[i].add(cyl(0.026, 0.021, 0.2), L.under, { pos: [0, -0.11, 0] });
    }
    const hs = male ? 1.2 * Math.min(B, 1.15) : 1;
    fore[i].add(sph(0.031 * hs), skin, { pos: [0, -0.232, 0.002], scale: [0.72, 1.05, 1] });
    for (let k = 0; k < 4; k++) fore[i].add(strand([[0.004, -0.245 * 1.0, (k - 1.5) * 0.0125], [-s * -0.004, -0.27 - (k === 1 || k === 2 ? 0.006 : 0), (k - 1.5) * 0.0125], [-s * 0.02, -0.27, (k - 1.5) * 0.012], [-s * 0.024, -0.25, (k - 1.5) * 0.012]].map(([a, b, c]) => [a * hs, -0.232 + (b + 0.232) * hs, c * hs]), 0.0078 * hs, { flat: 0.9, seg: 8, round: 6, tip: 0.7, out: [1, 0, 0.1] }), skin);
    const lk = heavy ? 1.25 : 1; const pant = heavy ? L.cloth : L.under;
    leg[i].add(cyl((heavy ? 0.066 : 0.04) * lk, 0.05 * lk, 0.5), L.short ? "#e8e0c4" : pant, { pos: [0, -0.24, 0] }).add(cyl(0.052 * lk, 0.042 * lk, 0.4), heavy ? "#33241c" : L.short ? "#5a3820" : "#1c1a24", { pos: [0, -0.7, 0], shine: 0.3 }).add(sph(0.052 * lk), heavy ? "#33241c" : L.short ? "#5a3820" : "#1c1a24", { pos: [0, -0.915, 0.035], scale: [0.95, 0.75, 1.75] });
    if (heavy) leg[i].add(sph(0.06 * B), L.metal, { pos: [0, -0.48, 0.035], scale: [1, 1.1, 0.7], shine: 1 });
  }
  const scarf = new Geo();
  if (L.scarf) for (const s of [-1, 1]) {
    scarf.add(strand([[s * 0.0, 0.2, -0.16], [s * 0.13, 0.25, -0.13], [s * 0.21, 0.16, -0.05], [s * 0.26, -0.08, -0.03], [s * 0.3, -0.36, -0.1], [s * 0.27, -0.62, -0.16], [s * 0.33, -0.84, -0.22]], 0.05, { center: [0, 0.1, 0], flat: 0.08, seg: 34, taper: (t) => 0.75 + 0.35 * Math.sin(t * 9) }), [L.scarf, "#fff1ea"]);
  }
  const [hair, back] = hairGeo(L);
  for (const s of [-1, 1]) if (S_ear(L.style)) hair.add(sph(0.024), skin, { pos: [s * HW * 0.99, -0.02, -0.005], scale: [0.45, 1.2, 0.85] });
  const w = L.weapon === "fan" ? null : weaponGeo(L.weapon, L);
  const b = (g) => (g.i.length ? g.build() : null);
  return (protoCache[keyName] = { L, sw, B, male, heavy, torso: b(torso), skirt: b(skirt), up: up.map(b), fore: fore.map(b), leg: leg.map(b), cape: b(cape), scarf: b(scarf), hair: b(hair), back: b(back), weapon: w && b(w),
    faces: { open: null, closed: null, fierce: null, hurt: null } });
}
const S_ear = (s) => s !== "hood" && s !== "helmet" && s !== "horned";
const HIP = 0.965;

/* ポーズ：[x,y,z] の回転。腕は x が負で前、右手は z が負で外 */
const Z = [0, 0, 0];
const base = { hip: 0, lean: Z, turn: 0, head: Z, uR: [0.05, 0, -0.16], fR: [-0.35, 0, 0], uL: [0.05, 0, 0.16], fL: [-0.35, 0, 0], w: [1.35, 0, 0], lR: [0, 0, -0.05], lL: [0, 0, 0.05], fan: 1 };
const P = (o) => ({ ...base, ...o });
export const POSES = {
  fan: { idle: P({ uR: [-0.55, 0, -0.35], fR: [-1.1, 0, 0.35], w: [1.5, 0.3, -0.2], uL: [0.1, 0, 0.3], fL: [-0.9, 0, -0.3], fan: 1 }), pray: P({ uR: [-0.7, 0, 0.1], fR: [-1.75, 0, 0.35], w: [1.7, 0, 0.2], uL: [-0.6, 0, 0], fL: [-1.6, 0, -0.5], head: [0.12, 0, 0], fan: 0 }),
    cast: P({ turn: 0.35, lean: [0, 0, 0.08], uR: [-1.45, 0, -0.75], fR: [-0.55, 0, 0], w: [1.7, 0, 0.3], uL: [-0.5, 0, 1.25], fL: [-0.4, 0, 0], head: [-0.05, -0.3, -0.08], fan: 1 }), strike: P({ turn: -0.5, lean: [0.18, 0, -0.06], uR: [-1.5, 0, 0.35], fR: [-0.15, 0, 0], w: [1.2, 0, 0], uL: [0.3, 0, 0.9], fL: [-0.5, 0, 0], fan: 1 }) },
  staff: { idle: P({ uR: [-0.5, 0, -0.25], fR: [-0.95, 0, 0.1], w: [1.45, 0, 0], uL: [-0.25, 0, 0.12], fL: [-1.35, 0, -0.55] }), pray: P({ uR: [-0.75, 0, 0], fR: [-1.2, 0, 0.35], w: [1.95, 0, 0], uL: [-0.75, 0, 0], fL: [-1.2, 0, -0.35], head: [0.14, 0, 0] }),
    cast: P({ lean: [-0.08, 0, 0], uR: [-2.1, 0, -0.5], fR: [-0.4, 0, 0], w: [2.3, 0, 0], uL: [-1.3, 0, 0.6], fL: [-0.35, 0, 0], head: [-0.08, 0, 0] }), strike: P({ lean: [0.2, 0, 0], uR: [-1.35, 0, 0.05], fR: [-0.2, 0, 0], w: [2.1, 0, 0], uL: [-1.4, 0, 0.1], fL: [-0.2, 0, 0] }) },
  sword: { idle: P({ uR: [0.1, 0, -0.32], fR: [-0.5, 0, 0], w: [2.6, 0, 0.2], uL: [0.15, 0, 0.2], fL: [-0.6, 0, -0.2], lR: [-0.12, 0, -0.08], lL: [0.12, 0, 0.08] }), pray: P({ uR: [-0.8, 0, 0.15], fR: [-1.5, 0, 0.3], w: [2.25, 0, 0], uL: [-0.7, 0, -0.1], fL: [-1.5, 0, -0.4], head: [0.1, 0, 0] }),
    cast: P({ turn: -0.8, hip: -0.12, lean: [0.15, 0, 0], uR: [0.5, 0, -1.0], fR: [-0.4, 0, 0], w: [1.5, 0, 0.4], uL: [-1.3, 0, 0.1], fL: [-0.4, 0, 0], head: [0, 0.6, 0], lR: [0.5, 0, -0.2], lL: [-0.65, 0, 0.2] }), strike: P({ turn: 0.65, hip: -0.14, lean: [0.28, 0, 0], uR: [-1.6, 0, -0.25], fR: [-0.05, 0, 0], w: [2.9, 0, 0], uL: [0.7, 0, 0.6], fL: [-0.4, 0, 0], head: [0, -0.45, 0], lR: [-0.7, 0, 0], lL: [0.65, 0, 0.1] }) },
  pole: { idle: P({ uR: [-0.15, 0, -0.42], fR: [-0.85, 0, 0.1], w: [1.05, 0, 0.12], uL: [0.05, 0, 0.35], fL: [-0.5, 0, -0.2], lR: [-0.06, 0, -0.16], lL: [0.06, 0, 0.16] }), pray: P({ uR: [-0.7, 0, 0.0], fR: [-1.1, 0, 0.3], w: [1.8, 0, 0.75], uL: [-0.75, 0, 0.1], fL: [-1.25, 0, -0.55], lR: [0, 0, -0.16], lL: [0, 0, 0.16] }),
    cast: P({ turn: -0.6, hip: -0.06, lean: [-0.1, 0, 0], uR: [-2.5, 0, -0.45], fR: [-0.7, 0, 0], w: [2.9, 0, 0.2], uL: [-2.1, 0, 0.1], fL: [-1.0, 0, -0.2], head: [0, 0.4, 0], lR: [0.35, 0, -0.18], lL: [-0.4, 0, 0.18] }), strike: P({ turn: 0.45, hip: -0.16, lean: [0.4, 0, 0], uR: [-1.15, 0, 0.15], fR: [-0.2, 0, 0], w: [2.5, 0, 0], uL: [-1.25, 0, -0.3], fL: [-0.35, 0, 0], head: [-0.25, -0.2, 0], lR: [-0.75, 0, -0.05], lL: [0.6, 0, 0.15] }) },
  bow: { idle: P({ uR: [0.1, 0, -0.2], fR: [-0.7, 0, 0.2], uL: [-0.1, 0, 0.3], fL: [-0.7, 0, 0], w: [0.9, 0, 0] }), pray: P({ uR: [-0.5, 0, 0], fR: [-1.7, 0, 0.4], uL: [-0.7, 0, 0.1], fL: [-1.0, 0, 0], w: [1.7, 0, 0], head: [0.12, 0, 0] }),
    cast: P({ turn: -1.15, uL: [-0.15, 0, 1.5], fL: [-0.05, 0, 0], w: [1.57, 1.57, 0], uR: [-1.1, 0, -1.1], fR: [-2.2, 0, 0.5], head: [0, 1.05, 0], lR: [0, 0, -0.2], lL: [0, 0, 0.2] }), strike: P({ turn: -1.15, uL: [-0.15, 0, 1.55], fL: [-0.05, 0, 0], w: [1.57, 1.57, 0], uR: [0.2, 0, -1.3], fR: [-0.7, 0, 0], head: [0, 1.05, 0], lR: [0, 0, -0.2], lL: [0, 0, 0.2] }) },
};
const HURT = { lean: [-0.35, 0, 0.12], head: [-0.3, 0.2, 0.1], hip: -0.06, lR: [-0.35, 0, -0.1], lL: [0.25, 0, 0.1] };
const POSESET = { fan: "fan", staff: "staff", darkstaff: "staff", sword: "sword", spear: "pole", glaive: "pole", greatglaive: "pole", bow: "bow" };

export function makeFigure(keyName, { outline = false } = {}) {
  const D = parts(keyName), L = D.L, mat = toonMat(), root = new THREE.Group(), all = [];
  const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const M = (geo, parent) => { if (!geo) return null; const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.frustumCulled = false; parent.add(m); all.push(m); if (outline) { const o = new THREE.Mesh(geo, lineMat); o.frustumCulled = false; parent.add(o); } return m; };
  const body = G(root), hips = G(body, 0, HIP), torso = G(hips), head = G(torso, 0, D.male ? 0.585 : 0.562, 0.014), tail = G(head), skirt = G(hips);
  M(D.torso, torso); M(D.skirt, skirt); M(D.hair, head); M(D.back, tail);
  const cape = G(torso); M(D.cape, cape); const scarf = G(torso); M(D.scarf, scarf);
  const faceMat = new THREE.MeshStandardMaterial({ roughness: 0.62, envMapIntensity: 0.7 }); faceMat.emissive.set("#ffffff"); faceMat.emissiveIntensity = 0.12;
  const hg = (headCache[D.male] ||= headGeo(D.male)); const fm = new THREE.Mesh(hg, faceMat); fm.frustumCulled = false; head.add(fm);
  if (outline) { const o = new THREE.Mesh(hg, lineMat); o.frustumCulled = false; head.add(o); }
  if (D.male) head.scale.set(1.02, 1.02, 1.02);
  const setFace = (m) => { const t = (D.faces[m] ||= faceTex(L.face, m)); if (faceMat.map !== t) { faceMat.map = t; faceMat.emissiveMap = t; faceMat.needsUpdate = true; } };
  const uR = G(torso, -D.sw, 0.31, 0), uL = G(torso, D.sw, 0.31, 0), fR = G(uR, 0, -0.235, 0), fL = G(uL, 0, -0.235, 0);
  M(D.up[0], uR); M(D.up[1], uL); M(D.fore[0], fR); M(D.fore[1], fL);
  const lx = D.heavy ? 0.075 * D.B : 0.05, lR = G(hips, -lx, 0, 0), lL = G(hips, lx, 0, 0); M(D.leg[0], lR); M(D.leg[1], lL);
  const isBow = L.weapon === "bow", hold = G(isBow ? fL : fR, 0, -0.25, 0.0); let fan = null;
  if (L.weapon === "fan") { fan = fanMesh(mat); hold.add(fan); fan.children.forEach((m) => { m.frustumCulled = false; all.push(m); }); } else M(D.weapon, hold);
  root.scale.setScalar(D.male ? 1.03 * (D.B > 1.3 ? 1.1 : 1) : 0.97);
  const set = POSES[POSESET[L.weapon]];
  const cur = JSON.parse(JSON.stringify(set.idle)); let from = cur, to = set.idle, t = 1, dur = 1, clock = Math.random() * 9;
  const names = ["lean", "head", "uR", "fR", "uL", "fL", "w", "lR", "lL"]; const J = { lean: torso, head, uR, fR, uL, fL, w: hold, lR, lL };
  const fig = {
    root, body, hips, torso, headBone: head, hold, look: L, mat, faceMat, height: 1.75 * root.scale.y, face: setFace, fan,
    pose(name, d = 0.25) { const p = name === "hurt" ? { ...set.idle, ...HURT } : name === "walk" ? set.idle : set[name]; fig.walking = name === "walk"; from = JSON.parse(JSON.stringify(cur)); to = p; t = d ? 0 : 1; dur = d || 1; if (!d) from = p; fig.update(0); },
    flash(c, k = 1) { mat.emissive.set(c); mat.emissiveIntensity = k; faceMat.emissive.set(k ? c : "#ffffff"); faceMat.emissiveIntensity = k ? Math.max(0.12, k) : 0.12; },
    dim(on) { mat.color.set(on ? "#8b8fa3" : "#ffffff"); faceMat.color.set(on ? "#8b8fa3" : "#ffffff"); faceMat.emissiveIntensity = on ? 0 : 0.12; },
    update(dt) {
      clock += dt; t = Math.min(1, t + dt / dur); const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      for (const n of names) { for (let k = 0; k < 3; k++) cur[n][k] = lerp(from[n][k], to[n][k], e); J[n].rotation.set(...cur[n]); }
      for (const n of ["hip", "turn", "fan"]) cur[n] = lerp(from[n], to[n], e);
      const br = Math.sin(clock * 1.9); hips.position.y = HIP + cur.hip + br * 0.003; body.rotation.y = cur.turn; torso.scale.set(1 + br * 0.004, 1, 1 + br * 0.008);
      if (fan) fan.fold(cur.fan);
      uR.rotation.x += br * 0.015; uL.rotation.x += br * 0.015; head.rotation.x += br * 0.01;
      const wv = Math.sin(clock * 1.5), w2 = Math.sin(clock * 2.3 + 1); tail.rotation.set(wv * 0.02 - cur.head[0] * 0.5, 0, w2 * 0.018); cape.rotation.x = 0.04 + wv * 0.03 + cur.lean[0] * 0.3; scarf.rotation.set(w2 * 0.03, wv * 0.03, 0); skirt.rotation.set(cur.lean[0] * 0.12, 0, wv * 0.008);
      if (fig.walking) { const s = Math.sin(clock * 13); lR.rotation.x = s * 0.55; lL.rotation.x = -s * 0.55; uL.rotation.x += s * 0.3; hips.position.y += Math.abs(s) * 0.02; torso.rotation.x += 0.1; }
    },
    dispose() { mat.dispose(); faceMat.dispose(); },
  };
  setFace("open"); fig.update(0); return fig;
}

/* 顔ぐらと上半身の絵をあらかじめ撮っておく（盤の札・会話・左上の札で使う） */
export async function shootPortraits(keys) {
  const W = 400, H = 480, r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); setup(r); const env = envFor(r);
  const out = {};
  for (const k of keys) {
    const sc = new THREE.Scene(); light(sc, false); sc.environment = env; const f = makeFigure(k), b = parts(k).B; f.update(0); sc.add(f.root);
    const y = (HIP + 0.575) * f.root.scale.y; const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 20);
    const shot = (yy, d, x = 0.25) => { cam.position.set(x, yy + 0.04, d); cam.lookAt(0, yy, 0); r.render(sc, cam); return r.domElement.toDataURL("image/png"); };
    f.root.rotation.y = 0.1; const bust = shot(y - 0.2 * b, 2.25 * b); const icon = shot(y + 0.03, 1.12); out[k] = { bust, icon }; f.dispose();
    await new Promise((q) => setTimeout(q));
  }
  r.dispose(); r.forceContextLoss(); return out;
}
export function envFor(renderer) { /* 金属の映りこみ用の、空と地面だけの小さな景色 */
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#5a6d92"); g.addColorStop(0.45, "#e9c9a0"); g.addColorStop(0.52, "#6a4c38"); g.addColorStop(1, "#1a1310"); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  x.fillStyle = "#fff6e0"; x.beginPath(); x.ellipse(70, 34, 16, 10, 0, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  const p = new THREE.PMREMGenerator(renderer), e = p.fromEquirectangular(t).texture; p.dispose(); t.dispose(); return e;
}
export function setup(renderer) { renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; }
export function light(sc, shadow = true, warm = "#ffd9a8", power = 3.4) {
  sc.add(new THREE.HemisphereLight("#a9bfe6", "#4a3226", 0.9));
  const d = new THREE.DirectionalLight(warm, power); d.position.set(-6, 9, 4.5); sc.add(d, d.target);
  const b = new THREE.DirectionalLight("#7fa4e8", 1.0); b.position.set(5, 4, -7); sc.add(b);
  if (shadow) { d.castShadow = true; d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -0.0006; d.shadow.normalBias = 0.03; d.shadow.radius = 5; }
  return d;
}
export { Geo, strand, lathe, grid, plate, curvePts, sph, cyl, box, cone, tor, toonMat, ramp };
