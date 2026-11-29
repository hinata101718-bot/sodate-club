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
  const st = { m, root, dots, ball, pathOld, pathNow, bx: 50, by: 52, anim: 0 };
  layout(st, { side: "H", pts: [[50, 52]], keep: true, names: [] });
  return st;
}

/* 1行の文から、ボールの通り道（図の座標）を作る */
function ballPath(ln, prev) {
  const b = ln.b;
  if (!b) return null;
  const r = ballPath0(ln, prev);
  // 文に出てくる守りの選手を、ボールのそばに置く
  if (r && b.d && r.holder !== b.d) r.def = b.d;
  // 文の主語の選手（ボールを動かした人）は、線の始まりに置く
  if (r && !r.from && b.p && r.holder !== b.p && r.pts.length) r.from = b.p;
  // 線の端に、出した選手と受けた選手を置く
  if (r && !r.snaps) {
    r.snaps = [];
    if (r.from && r.pts.length) r.snaps.push([r.from, r.pts[0]]);
    if (ln.run) ln.run.forEach((x, i) => { r.snaps.push([x.q, r.pts[i + 1]]); if (i === 0) r.snaps.push([x.p, r.pts[0]]); });
    // ねらった相手（パスが通らなかったとき）も、ボールの先のそばに置く
    if (!ln.run && b.q && r.holder !== b.q && r.pts.length) { const e = r.pts[r.pts.length - 1]; const up = b.q.side === "H" ? -1 : 1; r.snaps.push([b.q, [e[0] - 3.5, e[1] + up * 4]]); }
  }
  return r;
}
function ballPath0(ln, prev) {
  const b = ln.b;
  const run = ln.run;
  const at = (side, d, x) => toScreen(side, d, x);
  const P = (p, d) => at(p.side, d, laneOf(p));
  switch (b.kind) {
    case "pass": {
      if (run) { const pts = [P(run[0].p, ZD[run[0].z])]; for (const r of run) pts.push(P(r.q, ZD[r.z2])); return { side: run[0].p.side, pts, holder: run[run.length - 1].q }; }
      if (b.fail) { const a = P(b.p, ZD[b.z]), q = P(b.q, ZD[b.z2]); return { side: b.d ? b.d.side : b.p.side, pts: [a, [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]], holder: b.d, from: b.p }; }
      if (b.out) { const a = P(b.p, ZD[b.z]); return { side: b.p.side, pts: [a, at(b.p.side, ZD[b.z2] + 4, laneOf(b.q) < 50 ? 0 : 100)], holder: null }; }
      return { side: b.p.side, pts: [P(b.p, ZD[b.z]), P(b.q, b.k === "square" ? 92 : ZD[b.z2])], holder: b.q, from: b.p };
    }
    case "long": { const a = P(b.p, ZD[b.z]), q = P(b.q, ZD[b.z2]); return { side: b.ok ? b.p.side : b.d.side, pts: [a, q], holder: b.ok ? b.q : b.d, from: b.p }; }
    case "dribble": { const z2 = b.ok ? (b.box ? 4 : b.z2 ?? b.z + 1) : b.z; const x = laneOf(b.p); const x2 = b.box ? clamp(x, 30, 70) : x; return { side: b.ok ? b.p.side : b.d.side, pts: [P(b.p, ZD[b.z]), at(b.p.side, b.ok ? ZD[Math.min(z2, 4)] : ZD[b.z] + 4, b.ok ? x2 : x)], holder: b.ok ? b.p : b.d }; }
    case "thru": { const a = P(b.p, ZD[b.z]); const to = at(b.p.side, b.offside ? 84 : 90, clamp(laneOf(b.q), 30, 70)); return { side: b.ok ? b.p.side : (b.d ? b.d.side : b.p.side), pts: [a, to], holder: b.ok ? b.q : b.d, from: b.p }; }
    case "cross": {
      const s = b.p.side;
      const from = b.set ? at(s, 99, prev && prev[0] > 50 ? (s === "H" ? 98 : 2) : (s === "H" ? 2 : 98)) : at(s, 86, laneOf(b.p) < 50 ? 6 : 94);
      if (b.blocked) return { side: b.d ? b.d.side : s, pts: [from, at(s, 84, laneOf(b.p) < 50 ? 12 : 88)], holder: b.d };
      return { side: s, pts: [from, at(s, 93, clamp(laneOf(b.q), 38, 62))], holder: b.q, from: b.p };
    }
    case "corner": case "cornerWon": { const s = b.p ? b.p.side : b.d ? (b.d.side === "H" ? "A" : "H") : "H"; const left = prev ? prev[0] < 50 : true; return { side: s, pts: [at(s, 99.5, s === "H" ? (left ? 2 : 98) : (left ? 98 : 2))], holder: b.p || null }; }
    case "shot": {
      const s = b.p.side, d = SHOT_D[b.k] || 86;
      const from = b.k === "pk" ? at(s, 89, 50) : b.k === "fk" && prev ? prev : at(s, d, clamp(laneOf(b.p), 28, 72));
      return { side: s, pts: [from, at(s, 99, 50)], holder: b.p, focus: from };
    }
    case "headclear": case "gkclaim": case "blocked": {
      // ゴール前の競り合い：ボールはその場で、競った2人をそこに置く
      const e = prev || [50, 52];
      const who = b.d || b.gk, att = b.q || b.p;
      const snaps = [];
      if (who) snaps.push([who, [e[0] + 2, e[1] + (who.side === "H" ? 2 : -2)]]);
      if (att && att !== who) snaps.push([att, [e[0] - 2.5, e[1]]]);
      return { side: who ? who.side : "H", pts: [e], holder: null, still: true, snaps };
    }
    case "save": case "miss": case "goal": case "goalPending": case "rebound":
      return null; // ボールはゴール前のまま
    case "foul": case "fk": case "pk": case "restart": case "start": return { side: b.p ? b.p.side : "H", pts: prev ? [prev] : [[50, 52]], holder: b.p || null, still: true };
    case "goalkick": case "gkhold": return { side: b.p.side, pts: [at(b.p.side, 7, 50)], holder: b.p };
    case "kickoff": return { side: b.p ? b.p.side : "H", pts: [[50, 52]], holder: b.p };
    case "throw": return { side: b.p.side, pts: [at(b.p.side, ZD[b.z ?? 2], laneOf(b.p) < 50 ? 2 : 98)], holder: b.p };
    case "clear": return b.d ? { side: b.d.side, pts: [prev || [50, 52], at(b.d.side, b.out ? 40 : 45, b.out ? 2 : 50)], holder: null } : null;
    default: return null;
  }
}

/* 1回のタップぶんの行で、図を動かす */
export function show(st, lines, sceneSide) {
  let pts = [], side = st.side || sceneSide || "H", holder = st.holder || null, last = [st.bx, st.by], focus = null;
  const snaps = [];
  const names = new Set();
  // 図に名前を出すのは、プレーの文に出てきた選手だけ（交代の知らせや解説はのぞく）
  for (const ln of lines) if (ln.cls !== "info" && ln.cls !== "talk") for (const s of ln.segs) if (s && s.p) names.add(s.p.side + s.p.id);
  for (const ln of lines) {
    const bp = ballPath(ln, last);
    if (!bp) continue;
    // 前の場所から線を引かない（ボールは新しい場所から動き出す）
    for (const q of bp.pts) { const l = pts[pts.length - 1]; if (!l || Math.abs(l[0] - q[0]) > 0.1 || Math.abs(l[1] - q[1]) > 0.1) pts.push(q); }
    side = bp.side;
    holder = bp.holder || null;
    focus = bp.focus || null;
    st.def = bp.def || null;
    if (bp.snaps) snaps.push(...bp.snaps);
    last = bp.pts[bp.pts.length - 1];
  }
  // 結果だけの文（セーブ・外れなど）は、選手を前の場所のまま動かさない
  if (!pts.length) { layout(st, { side, pts: [last], holder, names: [...names], focus: st.focus || last, still: true, def: null }); return; }
  st.side = side; st.holder = holder;
  st.focus = focus || pts[pts.length - 1];
  layout(st, { side, pts, holder, names: [...names], focus: st.focus, def: st.def, snaps });
}

/* 選手を置く。ボールを持つチームは前へ、守るチームは下がってボールの側へ寄る */
function layout(st, { side, pts, holder, names, keep, focus, still, def, snaps }) {
  const end = focus || pts[pts.length - 1];
  const target = {};
  for (const s of ["H", "A"]) {
    const t = st.m.t[s];
    const own = fromScreen(s, end[0], end[1]);
    const has = s === side;
    const shift = (own.d - 45) * 0.55 + (has ? 6 : -4);
    for (const p of t.players) {
      if (!p.onPitch) continue;
      const role = roleOf(p);
      let d = role === "GK" ? 3 + Math.max(0, shift) * 0.12 : clamp(BASE[role] + shift, 6, role === "FW" ? 94 : 90);
      let x = role === "GK" ? 50 + (own.x - 50) * 0.12 : laneOf(p) + (own.x - laneOf(p)) * (has ? 0.12 : 0.3);
      // 守る側の最終ラインは、自分のゴール前まで下がりすぎない
      if (!has && ["CB", "SB"].includes(role)) d = clamp(d, 8, 40);
      // 守るときに前から追いかけるのは「速く攻める」のときだけ。ほかはハーフウェーライン付近までで待つ
      if (!has && role !== "GK") d = Math.min(d, t.tactic === "fast" ? 78 : t.tactic === "guard" ? 46 : 56);
      target[s + p.id] = toScreen(s, d, x);
    }
  }
  // ボールを持つ選手はボールの場所へ
  const hp = focus && focus !== pts[pts.length - 1] ? focus : pts[pts.length - 1];
  for (const [pl, pt] of snaps || []) if (pl && pt && target[pl.side + pl.id]) target[pl.side + pl.id] = [pt[0], pt[1]];
  if (holder && target[holder.side + holder.id]) target[holder.side + holder.id] = [hp[0], hp[1]];
  const fixed = new Set([...(snaps || []).map(([pl]) => pl && pl.side + pl.id), holder && holder.side + holder.id].filter(Boolean));
  // 守りの選手は、ボールを持つ選手のゴール側に寄せる
  if (def && target[def.side + def.id]) { const up = def.side === "H" ? 1 : -1; target[def.side + def.id] = [hp[0] + 3.2, hp[1] + up * 5]; }
  // 同じ場所に重ならないよう、少しずらす
  const keys = Object.keys(target);
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = target[keys[i]], b = target[keys[j]];
    const dx = b[0] - a[0], dy = b[1] - a[1], dd = Math.hypot(dx, dy);
    if (dd < 5.6) {
      const k = (5.6 - dd) / (dd || 1);
      const fa = fixed.has(keys[i]), fb = fixed.has(keys[j]);
      if (fa && fb) continue;
      if (fa) { b[0] += (dx || 1) * k; b[1] += dy * k; } else if (fb) { a[0] -= (dx || 1) * k; a[1] -= dy * k; } else { b[0] += (dx || 1) * k / 2; b[1] += dy * k / 2; a[0] -= (dx || 1) * k / 2; a[1] -= dy * k / 2; }
    }
  }
  // 名前を出す選手
  const show = new Set(names || []);
  // 動かす
  const from = {};
  for (const k in st.dots) from[k] = [st.dots[k].x, st.dots[k].y];
  const pl = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  if (!still) {
    st.pathOld.setAttribute("points", st.pathNow.getAttribute("points") || "");
    st.pathNow.setAttribute("points", pts.length > 1 ? pl : "");
  }
  const t0 = performance.now(), dur = keep ? 0 : 650;
  const id = ++st.anim;
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = (now) => {
    if (id !== st.anim) return;
    const k = dur && !reduce ? Math.min(1, (now - t0) / dur) : 1;
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    for (const key in st.dots) {
      const dt = st.dots[key];
      const to = target[key];
      if (!to) { dt.g.setAttribute("opacity", 0); continue; }
      const f = from[key];
      dt.x = f[0] + (to[0] - f[0]) * e; dt.y = f[1] + (to[1] - f[1]) * e;
      dt.g.setAttribute("transform", `translate(${dt.x.toFixed(2)},${dt.y.toFixed(2)})`);
      dt.g.setAttribute("opacity", 1);
      dt.lab.setAttribute("opacity", show.has(key) ? 1 : 0);
    }
    // ボールは通り道にそって動く
    const seg = pts.length - 1;
    let bx = pts[0][0], by = pts[0][1];
    if (seg > 0) { const pos = e * seg, i = Math.min(seg - 1, Math.floor(pos)), r = pos - i; bx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r; by = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r; }
    // ボールは選手の足もと（少し右下）に描く。線の先は選手の上
    st.ball.setAttribute("cx", (bx + 1.9).toFixed(2)); st.ball.setAttribute("cy", (by + 1.9).toFixed(2));
    st.bx = bx; st.by = by;
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
