/* サッカーゲーム：ピッチの図（問65）。
   22人を並び方とボールの位置に合わせて置き、そのタップのボールの動きを線で描く。
   図の向き：自分のチーム（H）は上へ攻める。y は上のゴールラインが 2、下が 102。 */
import * as D from "./data.js";

const NS = "http://www.w3.org/2000/svg";
const LANE = [12, 30, 50, 70, 88];
/* チームから見た深さ（0＝自分のゴール、100＝相手のゴール） */
const BASE = { GK: 3, CB: 15, SB: 19, DM: 33, AM: 47, WG: 51, FW: 59 };
const ZD = [12, 30, 50, 70, 86];
const SHOT_D = { long: 74, box: 86, close: 92, oneone: 88, head: 93, fk: 76, pk: 89, rebound: 94 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const roleOf = (p) => (p.slot ? p.slot.split(":")[0] : p.pos);
const laneOf = (p) => (p && p.slot ? LANE[Number(p.slot.split(":")[1])] : 50);

/* チームから見た位置（深さ・横）を、図の座標にする */
function toScreen(side, d, x) { return side === "H" ? [x, 102 - d] : [100 - x, 2 + d]; }
function fromScreen(side, sx, sy) { return side === "H" ? { d: 102 - sy, x: sx } : { d: sy - 2, x: 100 - sx }; }

function svg(tag, at) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; }

export function createPitch(m, colors) {
  const root = svg("svg", { viewBox: "0 0 100 104", class: "pitch", role: "img", "aria-label": "ピッチの図" });
  for (let i = 0; i < 8; i++) root.append(svg("rect", { x: 0, y: i * 13, width: 100, height: 13, fill: i % 2 ? "#2a7244" : "#2f7d4c" }));
  const L = { fill: "none", stroke: "rgba(255,255,255,.7)", "stroke-width": 0.5 };
  root.append(svg("rect", { x: 2, y: 2, width: 96, height: 100, ...L }), svg("line", { x1: 2, y1: 52, x2: 98, y2: 52, ...L }), svg("circle", { cx: 50, cy: 52, r: 9, ...L }),
    svg("rect", { x: 22, y: 2, width: 56, height: 16, ...L }), svg("rect", { x: 22, y: 86, width: 56, height: 16, ...L }),
    svg("rect", { x: 37, y: 2, width: 26, height: 6, ...L }), svg("rect", { x: 37, y: 96, width: 26, height: 6, ...L }),
    svg("rect", { x: 43, y: 0.4, width: 14, height: 1.6, fill: "#fff" }), svg("rect", { x: 43, y: 102, width: 14, height: 1.6, fill: "#fff" }));
  const pathOld = svg("polyline", { points: "", fill: "none", stroke: "rgba(255,255,255,.35)", "stroke-width": 0.7, "stroke-dasharray": "1.6 1.2", "stroke-linecap": "round" });
  const defs = svg("defs", {});
  const mk = svg("marker", { id: "arrow", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 4, markerHeight: 4, orient: "auto-start-reverse" });
  mk.append(svg("path", { d: "M0,0 L10,5 L0,10 z", fill: "#ffe26a" }));
  defs.append(mk);
  root.append(defs);
  const pathNow = svg("polyline", { points: "", fill: "none", stroke: "#ffe26a", "stroke-width": 1.2, "stroke-linecap": "round", "stroke-linejoin": "round", "marker-end": "url(#arrow)" });
  pathOld.setAttribute("display", "none"); // 前のタップの線は出さない
  root.append(pathOld, pathNow);
  const dots = {};
  const layer = svg("g", {});
  root.append(layer);
  for (const s of ["H", "A"]) {
    const col = D.colorOf(colors[s]);
    for (const p of m.t[s].players) {
      const g = svg("g", { opacity: 0 });
      const c = svg("circle", { r: 2.5, fill: col.main, stroke: col.key === "white" || col.key === "yellow" ? "#222" : "#fff", "stroke-width": 0.5 });
      const n = svg("text", { y: 0.9, "text-anchor": "middle", "font-size": 2.4, "font-weight": 700, fill: col.ink, "font-family": "Dela Gothic One, sans-serif" });
      n.textContent = p.num;
      const lab = svg("text", { y: -3.4, "text-anchor": "middle", "font-size": 3.4, "font-weight": 700, fill: "#fff", stroke: "rgba(0,0,0,.55)", "stroke-width": 0.6, "paint-order": "stroke", "font-family": "Zen Kaku Gothic New, sans-serif" });
      lab.textContent = p.sei;
      lab.setAttribute("opacity", 0);
      g.append(c, n, lab);
      layer.append(g);
      dots[s + p.id] = { g, lab, x: 50, y: 52, p };
    }
  }
  const ball = svg("circle", { r: 1.5, fill: "#fff", stroke: "#111", "stroke-width": 0.4, cx: 50, cy: 52 });
  root.append(ball);
  const st = { m, root, dots, ball, pathNow, ballAt: [50, 52], T: {}, anim: 0 };
  st.T = kickoffShape(st, "H");
  animate(st, [[50, 52]], [], true);
  return st;
}

/* ===================== 本物のサッカーの形 =====================
   守る側：最終ラインをそろえ、ボールの位置に合わせて上げ下げする。3つのラインは縦にコンパクト（約30）、
           チーム全体がボールのある側へ寄る。ボールにいちばん近い選手が寄せる。
   攻める側：サイドバックとウイングは幅を取り、フォワードは相手の最終ラインの上（オフサイドにならない位置）に立つ。
   座標はチームから見た「深さ d（0＝自分のゴール、100＝相手のゴール）」と「横 x（0＝攻める向きの左）」 */
const LANES = [10, 30, 50, 70, 90];
const laneX = (p) => (p.slot ? LANES[Number(p.slot.split(":")[1])] : 50);
const onP = (t) => t.players.filter((p) => p.onPitch);
const other = (s) => (s === "H" ? "A" : "H");

/* 守る側の最終ラインの深さ（守る側から見た d） */
function defLine(t, bd) {
  if (t.tactic === "guard") return clamp(bd - 26, 6, 30);
  if (t.tactic === "fast") return clamp(bd - 15, 10, 50);
  return clamp(bd - 21, 7, 42);
}
/* 守る形。bd・bx は守る側から見たボールの位置 */
function defendShape(t, bd, bx) {
  const DL = defLine(t, bd);
  const OFF = { CB: 0, SB: 1, DM: 11, WG: 14, AM: 19, FW: t.tactic === "guard" ? 23 : 29 };
  const c = 50 + (bx - 50) * 0.45;
  const out = {};
  for (const p of onP(t)) {
    const r = roleOf(p);
    if (r === "GK") { out[p.id] = [clamp(2 + (DL - 7) * 0.22, 2, 10), 50 + (bx - 50) * 0.12]; continue; }
    let x = c + (laneX(p) - 50) * 0.62;
    out[p.id] = [DL + OFF[r], clamp(x, 6, 94)];
  }
  return { pos: out, DL };
}
/* 攻める形。bd・bx は攻める側から見たボールの位置、oppLine は相手の最終ライン（攻める側から見た d） */
function attackShape(t, bd, bx, oppLine) {
  const out = {};
  const cb = clamp(bd - 32, 8, 50);
  for (const p of onP(t)) {
    const r = roleOf(p), lx = laneX(p);
    const wide = lx <= 10 || lx >= 90;
    let d, x;
    switch (r) {
      case "GK": d = bd > 55 ? 11 : 4; x = 50; break;
      case "CB": d = cb; x = 50 + (lx - 50) * 1.15; break;
      case "SB": d = clamp(bd - 12, 14, oppLine - 6); x = lx < 50 ? (bd > 35 ? 5 : 12) : (bd > 35 ? 95 : 88); break;
      case "DM": d = clamp(bd - 14, cb + 9, oppLine - 12); x = 50 + (lx - 50) * 0.7; break;
      case "AM": d = clamp(bd + 3, cb + 18, oppLine - 3); x = 50 + (lx - 50) * 0.8; break;
      case "WG": d = clamp(bd + 9, 30, oppLine - 1); x = lx < 50 ? 6 : lx > 50 ? 94 : 50; break;
      case "FW": d = clamp(Math.max(bd + 14, 42), 38, oppLine - 1); x = 50 + (lx - 50) * 0.55; break;
      default: d = bd; x = lx;
    }
    if (!wide && r !== "GK") x += (bx - 50) * 0.18;
    out[p.id] = [d, clamp(x, 4, 96)];
  }
  return out;
}
/* チームから見た (d, x) を図の座標にして T に入れる */
function putTeam(T, side, pos) { for (const id in pos) T[side + id] = toScreen(side, pos[id][0], pos[id][1]); }
const tp = (side, scr) => { if (!scr) return [50, 50]; const f = fromScreen(side, scr[0], scr[1]); return [f.d, f.x]; };
const key = (p) => p.side + p.id;

/* 両チームの形を作る */
function shapes(st, att, bd, bx) {
  const m = st.m, A = m.t[att], Dt = m.t[other(att)];
  const def = defendShape(Dt, 100 - bd, 100 - bx);
  const T = {};
  putTeam(T, other(att), def.pos);
  putTeam(T, att, attackShape(A, bd, bx, 100 - def.DL));
  return { T, oppLine: 100 - def.DL };
}
function kickoffShape(st, side) {
  const T = {};
  for (const s of ["H", "A"]) {
    const pos = defendShape(st.m.t[s], 50, 50).pos;
    for (const id in pos) pos[id][0] = Math.min(pos[id][0], 47);
    putTeam(T, s, pos);
  }
  const fw = onP(st.m.t[side]).filter((p) => roleOf(p) === "FW" || roleOf(p) === "AM");
  if (fw[0]) T[key(fw[0])] = toScreen(side, 49, 47);
  if (fw[1]) T[key(fw[1])] = toScreen(side, 48, 56);
  return T;
}
/* 守る側のいちばん近い選手が、ボールを持つ選手に寄せる（ゴール側から） */
function press(st, T, defSide, ballScr, except) {
  let best = null, bd = 1e9;
  for (const p of onP(st.m.t[defSide])) {
    if (roleOf(p) === "GK" || except.has(key(p))) continue;
    const q = T[key(p)]; if (!q) continue;
    const d = Math.hypot(q[0] - ballScr[0], q[1] - ballScr[1]);
    if (d < bd) { bd = d; best = p; }
  }
  if (best && bd < 30) { const [d, x] = tp(defSide, ballScr); T[key(best)] = toScreen(defSide, d - 4, x + (x < 50 ? 2 : -2)); except.add(key(best)); }
}
/* ゴール前の形（クロス・コーナー・シュート）：攻める側はニア・ファー・PKマークに入り、守る側はマークにつく */
function boxShape(st, T, att, wideSide, corner) {
  const A = onP(st.m.t[att]), Dd = onP(st.m.t[other(att)]);
  const spots = [[93, 44], [93, 58], [88, 50], [86, 38], [84, 64], [80, 50]];
  const runners = A.filter((p) => ["FW", "AM", "WG"].includes(roleOf(p)) || (corner && roleOf(p) === "CB"));
  runners.slice(0, corner ? 6 : 4).forEach((p, i) => { T[key(p)] = toScreen(att, spots[i][0], spots[i][1]); });
  // 守る側：ゴール前に下がって、走りこむ選手のそばにつく
  const defs = Dd.filter((p) => roleOf(p) !== "GK" && roleOf(p) !== "FW");
  defs.forEach((p, i) => {
    const s = spots[i % spots.length];
    T[key(p)] = toScreen(att, s[0] + 1.8, s[1] + (i % 2 ? 2.2 : -2.2));
  });
  const gk = Dd.find((p) => roleOf(p) === "GK");
  if (gk) T[key(gk)] = toScreen(att, 99, 50 + (wideSide === "右" ? 3 : wideSide === "左" ? -3 : 0));
  if (corner) { const back = A.filter((p) => !runners.slice(0, 6).includes(p) && roleOf(p) !== "GK"); back.forEach((p, i) => { T[key(p)] = toScreen(att, 52 + i * 3, 30 + i * 20); }); }
}

/* ゴールからの距離（メートル）と横のずれ（メートル）を、攻める側から見た (d, x) にする。ピッチは縦105m・横68m */
function spotFromGoal(dist, lat) {
  const l = clamp(lat, -dist * 0.7, dist * 0.7);
  const along = Math.sqrt(Math.max(dist * dist - l * l, 1));
  return [100 - along / 1.05, 50 + l / 0.68];
}

/* ===================== 1タップぶんを図にする =====================
   試合の仕組み（engine.js）が、出来事ごとに全員の場所（snap）とボールの通り道（path）を残している。
   図はそれをそのまま見せるだけ。 */
export function show(st, lines) {
  const names = new Set();
  for (const ln of lines) if (ln.cls !== "info" && ln.cls !== "talk") for (const s of ln.segs) if (s && s.p) names.add(key(s.p));
  let pts = [], last = null;
  for (const ln of lines) {
    const bs = ln.run ? ln.run : ln.b ? [ln.b] : [];
    for (const b of bs) {
      if (!b || !b.snap) continue;
      for (const q of b.path || []) { const l = pts[pts.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 0.3) pts.push(q); }
      last = b.snap;
    }
  }
  if (!last) { animate(st, [st.ballAt], [...names], false); return; }
  st.T = {};
  for (const k in last.pos) st.T[k] = [...last.pos[k]];
  if (!pts.length) pts = [last.ball];
  st.ballAt = last.ball;
  separate(st, new Set());
  animate(st, pts, [...names], false);
}

/* 重ならないように少しずらす（場所の決まった選手は動かさない） */
function separate(st, fixed) {
  const T = st.T;
  const keys = Object.keys(T).filter((k) => st.dots[k] && st.dots[k].p.onPitch);
  for (let it = 0; it < 2; it++) for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = T[keys[i]], c = T[keys[j]];
    const dx = c[0] - a[0], dy = c[1] - a[1], dd = Math.hypot(dx, dy);
    if (dd >= 5) continue;
    const k = (5 - dd) / (dd || 1), fa = fixed.has(keys[i]), fb = fixed.has(keys[j]);
    if (fa && fb) continue;
    if (fa) { c[0] += (dx || 1) * k; c[1] += dy * k; } else if (fb) { a[0] -= (dx || 1) * k; a[1] -= dy * k; } else { c[0] += (dx || 1) * k / 2; c[1] += dy * k / 2; a[0] -= (dx || 1) * k / 2; a[1] -= dy * k / 2; }
  }
  for (const k of keys) { T[k][0] = clamp(T[k][0], 2, 98); T[k][1] = clamp(T[k][1], 1, 103); }
}

/* 動かす。選手は走って、ボールは通り道にそって */
function animate(st, pts, names, instant) {
  const show = new Set(names);
  const from = {};
  for (const k in st.dots) from[k] = [st.dots[k].x, st.dots[k].y];
  st.pathNow.setAttribute("points", pts.length > 1 ? pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ") : "");
  const t0 = performance.now(), dur = instant ? 0 : 750, id = ++st.anim;
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = (now) => {
    if (id !== st.anim) return;
    const k = dur && !reduce ? Math.min(1, (now - t0) / dur) : 1;
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    for (const key2 in st.dots) {
      const dt = st.dots[key2], to = dt.p.onPitch ? st.T[key2] : null;
      if (!to) { dt.g.setAttribute("opacity", 0); dt.lab.setAttribute("opacity", 0); dt.shown = false; continue; }
      const f = dt.shown ? from[key2] : to;
      dt.x = f[0] + (to[0] - f[0]) * e; dt.y = f[1] + (to[1] - f[1]) * e;
      dt.g.setAttribute("transform", `translate(${dt.x.toFixed(2)},${dt.y.toFixed(2)})`);
      dt.g.setAttribute("opacity", 1);
      if (k >= 1) dt.shown = true;
      dt.lab.setAttribute("opacity", show.has(key2) ? 1 : 0);
    }
    const seg = pts.length - 1;
    let bx = pts[0][0], by = pts[0][1];
    if (seg > 0) { const pos = e * seg, i = Math.min(seg - 1, Math.floor(pos)), r = pos - i; bx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r; by = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r; }
    st.ball.setAttribute("cx", (bx + 1.9).toFixed(2)); st.ball.setAttribute("cy", (by + 1.9).toFixed(2));
    st.bx = bx; st.by = by;
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
