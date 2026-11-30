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

/* ===================== 1タップぶんを図にする ===================== */
const ZD2 = [10, 30, 50, 68, 84];
export function show(st, lines) {
  // 途中から入った選手は、下がった選手の場所から始める
  for (const s2 of ["H", "A"]) for (const p of onP(st.m.t[s2])) if (!st.T[key(p)]) {
    const gone = st.m.t[s2].players.find((x) => !x.onPitch && x.slot === p.slot && st.T[key(x)]);
    st.T[key(p)] = gone ? [...st.T[key(gone)]] : toScreen(s2, 30, 50);
  }
  const names = new Set();
  for (const ln of lines) if (ln.cls !== "info" && ln.cls !== "talk") for (const s of ln.segs) if (s && s.p) names.add(key(s.p));
  let pts = [];
  const fixed = new Set();
  let changed = false;
  for (const ln of lines) {
    const b = ln.b;
    if (!b) continue;
    const r = step(st, ln, b, fixed);
    if (!r) continue;
    changed = true;
    for (const q of r) { const l = pts[pts.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 0.3) pts.push(q); }
  }
  if (!pts.length) pts = [st.ballAt];
  st.ballAt = pts[pts.length - 1];
  separate(st, fixed);
  animate(st, pts, [...names], !changed && false);
}

/* 1つの出来事で、形とボールの通り道を決める。通り道（図の座標）を返す */
function step(st, ln, b, fixed) {
  const m = st.m;
  const k = b.kind;
  const s = b.p ? b.p.side : b.d ? other(b.d.side) : st.att || "H";
  const start = st.ballAt;
  const sd = tp(s, start); // 攻める側から見たいまのボールの位置
  // 図にいない選手（直前に交代した選手など）は、そのポジションの目安の場所
  const posOf = (p) => st.T[key(p)] || (st.T[key(p)] = toScreen(p.side, 50, laneX(p)));
  const fix = (p, pt) => { if (p && pt) { st.T[key(p)] = pt; fixed.add(key(p)); } };
  // 形を作りなおすときも、1タップで走れる距離（約18）までしか動かさない
  const setShape = (bd, bx) => {
    const r = shapes(st, s, bd, bx);
    for (const k2 in r.T) { const d = st.dots[k2]; if (d && d.shown) r.T[k2] = capMove([d.x, d.y], r.T[k2], 18); }
    st.T = r.T; st.att = s; fixed.clear(); return r;
  };
  // パスを奪う選手は、パスの線の上で、いまの場所からいちばん近い点で奪う
  const cutPoint = (p, a, c) => {
    const d = st.dots[key(p)]; const me = d && d.shown ? [d.x, d.y] : st.T[key(p)] || c;
    const vx = c[0] - a[0], vy = c[1] - a[1], L2 = vx * vx + vy * vy || 1;
    const t = clamp(((me[0] - a[0]) * vx + (me[1] - a[1]) * vy) / L2, 0.25, 0.9);
    return [a[0] + vx * t, a[1] + vy * t];
  };
  const lerp = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
  switch (k) {
    case "kickoff": { st.T = kickoffShape(st, s); fixed.clear(); st.att = s; const c = [50, 52]; if (b.p) fix(b.p, c); return [c]; }
    case "goalkick": case "gkhold": {
      setShape(8, 50);
      const gk = b.p; const at = toScreen(s, 5, 50); fix(gk, at);
      // センターバックは左右に開いて受ける
      onP(m.t[s]).filter((p) => roleOf(p) === "CB").forEach((p, i) => fix(p, toScreen(s, 12, i ? 72 : 28)));
      return [at];
    }
    case "throw": {
      const lx = laneX(b.p) < 50 ? 1 : 99, d = ZD2[b.z ?? 2];
      setShape(d, lx); const at = toScreen(s, d, lx); fix(b.p, at); return [at];
    }
    case "foul": {
      // 直接フリーキックになるファウルは、その場所で起きたことにする（倒れた選手はそこまで運んでいた）
      let at = start;
      if (ln.spot) { const [d, x] = spotFromGoal(ln.spot.dist, ln.spot.lat); at = toScreen(s, d, x); setShape(d, x); }
      fix(b.p, at); if (b.d) fix(b.d, [at[0] + 2.5, at[1] + (b.d.side === "H" ? 2.5 : -2.5)]);
      return at === start ? [start] : [start, at];
    }
    case "restart": case "start": case "fk": {
      if (k === "fk" && b.direct) {
        // 直接フリーキック：文の距離・向きの場所にボールを置き、壁を作る
        const sp = ln.spot || { dist: 22, lat: 0 };
        const [d, x] = spotFromGoal(sp.dist, sp.lat);
        const at = toScreen(s, d, x);
        setShape(d, x);
        boxShape(st, st.T, s, "", false);
        const wall = onP(m.t[other(s)]).filter((p) => roleOf(p) !== "GK").slice(0, 4);
        const toward = [100, 50];
        const dist = Math.hypot(toward[0] - d, toward[1] - x) || 1;
        wall.forEach((p, i) => fix(p, toScreen(s, d + ((toward[0] - d) / dist) * 8.7, x + ((toward[1] - x) / dist) * 8.7 + (i - 1.5) * 2.6)));
        fix(b.p, at);
        st.ballAt = at;
        return [at];
      }
      return [start];
    }
    case "cornerWon": return null;
    case "corner": {
      const side = start[0] < 50 ? 0 : 1;
      const flag = toScreen(s, 99.5, (s === "H" ? side === 0 : side === 1) ? 1 : 99);
      boxShape(st, st.T, s, "", true); st.att = s;
      fix(b.p, flag);
      return [flag];
    }
    case "pass": {
      if (ln.run) {
        const last = ln.run[ln.run.length - 1];
        const r = setShape(ZD2[last.z2], laneX(last.q));
        fix(ln.run[0].p, start);
        const path = [start];
        for (const x of ln.run) { const q = posOf(x.q); path.push(q); fixed.add(key(x.q)); }
        press(st, st.T, other(s), path[path.length - 1], fixed);
        return path;
      }
      const r = setShape(b.k === "square" ? 90 : ZD2[b.z2], laneX(b.q));
      fix(b.p, start);
      let end = posOf(b.q);
      if (b.k === "square") { end = toScreen(s, 90, 50 + (laneX(b.q) - 50) * 0.3); fix(b.q, end); }
      if (b.fail && b.d) { const cut = cutPoint(b.d, start, end); fix(b.d, cut); fixed.add(key(b.q)); return [start, cut]; }
      if (b.out) { const o = toScreen(s, tp(s, end)[0] + 4, laneX(b.q) < 50 ? 0 : 100); return [start, o]; }
      fixed.add(key(b.q));
      press(st, st.T, other(s), end, fixed);
      return [start, end];
    }
    case "long": {
      setShape(ZD2[b.z2], laneX(b.q));
      fix(b.p, start);
      const end = posOf(b.q);
      fixed.add(key(b.q));
      if (b.d) fix(b.d, [end[0] + 2.5, end[1] + (b.d.side === "H" ? 2.5 : -2.5)]);
      return [start, end];
    }
    case "thru": {
      // スルーパス：受け手は相手の最終ラインの裏へ。抜かれた守りの選手は後ろから追う
      const r = setShape(Math.min(sd[0] + 8, 70), laneX(b.q));
      fix(b.p, start);
      const behind = Math.min(r.oppLine + (b.offside ? 3 : 9), 91);
      const qx = clamp(laneX(b.q), 32, 68);
      const end = toScreen(s, behind, qx);
      if (b.ok || b.offside) {
        fix(b.q, end);
        const chasers = onP(m.t[other(s)]).filter((p) => ["CB", "SB"].includes(roleOf(p)))
          .sort((a, c) => Math.abs(tp(s, st.T[key(a)])[1] - qx) - Math.abs(tp(s, st.T[key(c)])[1] - qx)).slice(0, 2);
        chasers.forEach((p, i) => fix(p, toScreen(s, behind - 5 - i * 2, qx + (i ? 6 : -5))));
        const gk = onP(m.t[other(s)]).find((p) => roleOf(p) === "GK");
        if (gk && b.ok) fix(gk, toScreen(s, 93, 50 + (qx - 50) * 0.4));
        return [start, end];
      }
      const cut = b.d ? cutPoint(b.d, start, end) : lerp(start, end, 0.6); if (b.d) fix(b.d, cut); return [start, cut];
    }
    case "dribble": {
      const [d, x] = sd;
      const nd = b.ok ? Math.min(d + (b.box ? 10 : 12), 90) : d;
      const nx = b.box ? clamp(x, 30, 70) : x;
      if (b.ok) {
        setShape(nd, nx);
        const end = toScreen(s, nd, nx); fix(b.p, end);
        if (b.d) fix(b.d, toScreen(s, d - 1, x + (x < 50 ? 4 : -4))); // 抜かれた選手は置いていかれる
        return [start, end];
      }
      fix(b.p, start);
      if (b.d) fix(b.d, toScreen(s, d + 1.5, x + 2));
      return [start];
    }
    case "cross": {
      const left = start[0] < 50 === (s === "H");
      const by = toScreen(s, b.set ? 99.5 : 94, left ? 5 : 95);
      if (!b.set) { boxShape(st, st.T, s, left ? "左" : "右", false); capAll(st, fixed, 24); }
      st.att = s;
      if (b.blocked) { fix(b.p, start); if (b.d) fix(b.d, lerp(start, toScreen(s, 92, 50), 0.15)); return [start]; }
      if (!b.set) fix(b.p, by);
      const end = b.q ? posOf(b.q) : toScreen(s, 92, 50);
      if (b.q) fixed.add(key(b.q));
      return b.set ? [start, end] : [start, by, end];
    }
    case "shot": {
      const box = ["box", "close", "head", "rebound"].includes(b.k);
      if (box && !fixed.size) { boxShape(st, st.T, s, "", false); capAll(st, fixed, 20); }
      if (b.k === "pk") {
        // PK：キッカー以外はエリアの外
        st.T = {}; const pos = shapes(st, s, 70, 50).T; st.T = pos;
        for (const p of [...onP(m.t.H), ...onP(m.t.A)]) { if (roleOf(p) === "GK") continue; const [d, x] = tp(s, st.T[key(p)]); st.T[key(p)] = toScreen(s, Math.min(d, 78), x); }
        const gk = onP(m.t[other(s)]).find((p) => roleOf(p) === "GK"); if (gk) fix(gk, toScreen(s, 99.5, 50));
        const spot = toScreen(s, 89, 50); fix(b.p, spot); st.ballAt = spot;
        return [spot, toScreen(s, 100, 50)];
      }
      // 文の距離から打つ。横の位置は、いまのボールの側（ゴール前では内側へ）
      const sp = ln.spot || {};
      const dist = sp.dist || { long: 25, box: 15, close: 7, oneone: 12, head: 8, fk: 22, rebound: 6 }[b.k] || 14;
      const lat = sp.lat != null ? sp.lat : clamp((sd[1] - 50) * 0.68, -dist * 0.55, dist * 0.55);
      const [d, x] = spotFromGoal(dist, lat);
      const from = b.k === "fk" ? st.ballAt : toScreen(s, d, x);
      fix(b.p, from);
      const gk = onP(m.t[other(s)]).find((p) => roleOf(p) === "GK");
      if (gk && b.k !== "oneone") fix(gk, toScreen(s, 98, 50 + (x - 50) * 0.2));
      if (gk && b.k === "oneone") {
        fix(gk, toScreen(s, Math.min(d + 5, 97), 50 + (x - 50) * 0.5));
        // 1対1：シュートを打つ選手とゴールのあいだには、キーパーしかいない。守りの選手は後ろから追う
        let i = 0;
        for (const p of onP(m.t[other(s)])) {
          if (roleOf(p) === "GK") continue;
          const [pd, px] = tp(s, st.T[key(p)]);
          if (pd > d - 3) { fix(p, toScreen(s, d - 4 - (i % 3) * 3, x + (i % 2 ? 5 : -5) + Math.floor(i / 2) * 2)); i++; }
        }
      }
      const gx = sp.aimS === "右" ? 54 : sp.aimS === "左" ? 46 : sp.aimS === "near" ? (x < 50 ? 46 : 54) : sp.aimS === "far" ? (x < 50 ? 54 : 46) : 50;
      // ドリブルなどでボールが離れていたときは、打つ場所まで運ぶ
      const path = Math.hypot(start[0] - from[0], start[1] - from[1]) > 3 && b.k !== "fk" ? [start, from] : [from];
      path.push(toScreen(s, 100, gx));
      return path;
    }
    case "save": { const gk = b.gk; const at = posOf(gk) || toScreen(s, 98, 50); return [at]; }
    case "miss": return [toScreen(s, 101, b.post ? 44 : 38)];
    case "goal": case "goalPending": return [toScreen(s, 101, 50)];
    case "blocked": { const at = b.d ? st.T[key(b.d)] : start; return [at]; }
    case "headclear": { const at = toScreen(s, 92, 50); if (b.d) fix(b.d, at); const out = toScreen(s, 72, 50 + (Math.random() - 0.5) * 30); return [at, out]; }
    case "gkclaim": { const at = toScreen(s, 94, 50); fix(b.gk, at); return [at]; }
    case "rebound": { const at = toScreen(s, 93, 50 + (Math.random() - 0.5) * 16); fix(b.p, at); return [start, at]; }
    case "clear": { const out = b.out ? toScreen(b.d.side, 30, 0) : toScreen(b.d.side, 55, 50); return [start, out]; }
    case "cover": { if (b.d) fix(b.d, [start[0] + 2, start[1]]); return [start]; }
    default: return null;
  }
}

function capAll(st, fixed, mx) { for (const k in st.T) { if (fixed.has(k)) continue; const d = st.dots[k]; if (d && d.shown) st.T[k] = capMove([d.x, d.y], st.T[k], mx); } }
function capMove(cur, to, mx) { const dx = to[0] - cur[0], dy = to[1] - cur[1], L = Math.hypot(dx, dy); return L <= mx ? to : [cur[0] + (dx * mx) / L, cur[1] + (dy * mx) / L]; }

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
      if (!to) { dt.g.setAttribute("opacity", 0); dt.shown = false; continue; }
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
