/* サッカーゲーム：場所を持って動く試合の仕組み（問67）。
   ピッチは縦105m・横68m。22人とボールが座標を持ち、1つのプレーごとに数秒ずつ動く。
   ボールを持った選手は、まわりを見て「パス・スルーパス・ドリブル・シュート・クロス」から選ぶ。
   パスが通るかは線の近くの相手、シュートが入るかは距離と角度と前にいる相手で決まる。
   起きたことは「出来事」（beat）として返し、その瞬間の全員の場所（snap）とボールの通り道（path）をつける。
   座標：全体は H のゴールラインが y=0、A のゴールラインが y=105、x は 0〜68。
         「攻める側から見た場所」は u（0＝自分のゴール、105＝相手のゴール）と v（0＝攻める向きの左）。 */
import * as D from "./data.js";

export const LEN = 105, WID = 68;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const other = (s) => (s === "H" ? "A" : "H");
const roleOf = (p) => (p.slot ? p.slot.split(":")[0] : p.pos);
const laneIdx = (p) => (p.slot ? Number(p.slot.split(":")[1]) : 2);
const LANE_V = [6.8, 20.4, 34, 47.6, 61.2];
const key = (p) => p.side + p.id;
const onP = (t) => t.players.filter((p) => p.onPitch && !p.injured);
const has = (p, k) => p && p.specials.includes(k);

/* 攻める側から見た場所 ⇔ 全体の座標 */
export const toG = (side, u, v) => (side === "H" ? { x: v, y: u } : { x: WID - v, y: LEN - u });
export const toL = (side, g) => (side === "H" ? { u: g.y, v: g.x } : { u: LEN - g.y, v: WID - g.x });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const inBox = (l) => l.u > 88.5 && l.v > 13.85 && l.v < 54.15;
/* 図の座標（pitch.js と同じ：上が y=2、下が y=102、横 2〜98） */
export const toScr = (g) => [2 + (g.x / WID) * 96, 102 - (g.y / LEN) * 100];

/* ===== チームの形（メートル） ===== */
function defLineU(t, bu) {
  // 守る側から見たボールの深さ bu に対する、最終ラインの深さ
  if (t.tactic === "guard") return clamp(bu - 27, 7, 32);
  if (t.tactic === "fast") return clamp(bu - 16, 11, 52);
  return clamp(bu - 22, 8, 44);
}
function defendTargets(t, ball) {
  const b = toL(t.side, ball);
  const DL = defLineU(t, b.u);
  const OFF = { CB: 0, SB: 1, DM: 11, WG: 14, AM: 19, FW: t.tactic === "guard" ? 24 : 30 };
  const c = 34 + (b.v - 34) * 0.45;
  const out = {};
  for (const p of onP(t)) {
    const r = roleOf(p);
    if (r === "GK") { out[key(p)] = toG(t.side, clamp(2.5 + (DL - 8) * 0.22, 2, 11), 34 + (b.v - 34) * 0.12); continue; }
    const v = clamp(c + (LANE_V[laneIdx(p)] - 34) * 0.62, 4, 64);
    out[key(p)] = toG(t.side, DL + OFF[r], v);
  }
  return { out, DL };
}
function attackTargets(t, ball, oppLineU) {
  const b = toL(t.side, ball);
  const out = {};
  const cb = clamp(b.u - 32, 9, 52);
  const lateWide = b.u > 72 && (b.v < 15 || b.v > 53);
  const spots = [[99, 30], [99, 39], [93, 34], [91, 24], [90, 45]];
  let si = 0;
  for (const p of onP(t)) {
    const r = roleOf(p), lv = LANE_V[laneIdx(p)];
    let u, v;
    switch (r) {
      case "GK": u = b.u > 58 ? 12 : 4; v = 34; break;
      case "CB": u = cb; v = 34 + (lv - 34) * 1.15; break;
      case "SB": u = clamp(b.u - 12, 15, oppLineU - 6); v = lv < 34 ? (b.u > 37 ? 3.5 : 8) : (b.u > 37 ? 64.5 : 60); break;
      case "DM": u = clamp(b.u - 14, cb + 9, oppLineU - 12); v = 34 + (lv - 34) * 0.7; break;
      case "AM": u = clamp(b.u + 3, cb + 18, oppLineU - 3); v = 34 + (lv - 34) * 0.8; break;
      case "WG": u = clamp(b.u + 9, 32, oppLineU - 1); v = lv < 34 ? 4 : lv > 34 ? 64 : 34; break;
      case "FW": u = clamp(Math.max(b.u + 14, 44), 40, oppLineU - 1); v = 34 + (lv - 34) * 0.55; break;
      default: u = b.u; v = lv;
    }
    if (!["SB", "WG", "GK"].includes(r)) v += (b.v - 34) * 0.18;
    // サイドの深い位置にボールがあるときは、ゴール前に入る
    if (lateWide && ["FW", "AM", "WG"].includes(r) && si < spots.length && !(r === "WG" && Math.abs(v - b.v) < 20)) { [u, v] = spots[si++]; u = Math.min(u, oppLineU + 12); }
    out[key(p)] = toG(t.side, u, clamp(v, 2, 66));
  }
  return out;
}

/* ===== 走る ===== */
function speedOf(H, m, t, p) { return 4.2 + (H.eff(m, t, p, "spd") / 100) * 3.6; }
/* 全員を目標へ動かす（dt 秒）。ボールを持つ選手と、場所を決めた選手は動かさない */
function moveAll(H, m, att, ball, dt, holder, fixed = new Set()) {
  const A = m.t[att], Dt = m.t[other(att)];
  const def = defendTargets(Dt, ball);
  const T = { ...def.out, ...attackTargets(A, ball, LEN - def.DL) };
  // いちばん近い守りの選手が寄せ、2番目がカバーに入る
  const hpos = holder ? m.P[key(holder)] : ball;
  const ds = onP(Dt).filter((p) => roleOf(p) !== "GK" && !fixed.has(key(p))).map((p) => [p, dist(m.P[key(p)], hpos)]).sort((a, c) => a[1] - c[1]);
  const goal = toG(Dt.side, 0, 34);
  const toward = (a, b2, k) => ({ x: a.x + (b2.x - a.x) * k, y: a.y + (b2.y - a.y) * k });
  // 寄せる距離：自分のゴールに近いほど厳しく。前から追うのは「速く攻める」のときだけ
  const hb = toL(Dt.side, hpos).u;
  const gap = hb < 35 ? 2.2 : hb < 60 ? 4 : Dt.tactic === "fast" ? 2.6 : 6.5;
  if (ds[0]) { const k0 = gap / Math.max(dist(hpos, goal), 1); T[key(ds[0][0])] = toward(hpos, goal, k0); }
  if (ds[1]) T[key(ds[1][0])] = toward(hpos, goal, 7 / Math.max(dist(hpos, goal), 1));
  for (const s of ["H", "A"]) for (const p of onP(m.t[s])) {
    const k = key(p);
    if (fixed.has(k) || (holder && k === key(holder))) continue;
    const to = T[k]; if (!to) continue;
    const cur = m.P[k] || to;
    const sp = speedOf(H, m, m.t[s], p) * dt * (s === att ? 0.85 : 0.95);
    const d = dist(cur, to);
    m.P[k] = d <= sp ? { ...to } : { x: cur.x + ((to.x - cur.x) * sp) / d, y: cur.y + ((to.y - cur.y) * sp) / d };
  }
  return { DL: def.DL, oppLineU: LEN - def.DL };
}

/* ===== 場所の判断に使う道具 ===== */
/* パスの線のどこかで、相手が触れるか。通らない確率（0〜1）と、いちばん危ない相手 */
function laneRisk(H, m, from, to, opp, ballSpeed) {
  const L = Math.max(dist(from, to), 0.1);
  let risk = 0, worst = null, best = 0, at = null;
  for (const o of onP(opp)) {
    const po = m.P[key(o)];
    const vx = to.x - from.x, vy = to.y - from.y;
    const t = clamp(((po.x - from.x) * vx + (po.y - from.y) * vy) / (L * L), 0, 1);
    if (t < 0.08) continue;
    const px = from.x + vx * t, py = from.y + vy * t;
    const dperp = Math.hypot(po.x - px, po.y - py);
    const time = (t * L) / ballSpeed;
    const reach = 0.8 + speedOf(H, m, opp, o) * time * 0.34 + (has(o, "intercept") ? 0.8 : 0);
    if (dperp < reach) {
      const r = (1 - dperp / reach) * (t > 0.92 ? 0.6 : 1);
      risk = 1 - (1 - risk) * (1 - r);
      if (r > best) { best = r; worst = o; at = { x: px, y: py }; }
    }
  }
  return { risk, worst, at };
}
function nearestOpp(m, opp, g, except) { let b = null, bd = 1e9; for (const o of onP(opp)) { if (except && except(o)) continue; const d = dist(m.P[key(o)], g); if (d < bd) { bd = d; b = o; } } return { p: b, d: bd }; }
/* シュートの入りやすさ：ゴールの見える角度と距離。前にいる相手で下がる */
function xgAt(m, att, opp, g) {
  const l = toL(att, g);
  const dx = LEN - l.u, dy = l.v - 34;
  const d = Math.hypot(dx, dy);
  const ang = Math.abs(Math.atan2(3.66 - dy, dx) - Math.atan2(-3.66 - dy, dx));
  let xg = Math.min(0.62, 0.7 * ang * ang);
  if (d > 30) xg *= 0.4;
  // 前（シュートの三角形の中）にいる相手
  let blockers = 0;
  for (const o of onP(opp)) {
    if (roleOf(o) === "GK") continue;
    const ol = toL(att, m.P[key(o)]);
    if (ol.u <= l.u + 0.5) continue;
    const t = (ol.u - l.u) / Math.max(dx, 0.1);
    const cy = l.v + (34 - l.v) * t;
    if (Math.abs(ol.v - cy) < 1.2 + 3.66 * t) blockers++;
  }
  return { xg: xg * Math.pow(0.72, blockers), d, ang, blockers };
}
const zOf = (l) => (inBox(l) ? 4 : l.u < 20 ? 0 : l.u < 40 ? 1 : l.u < 63 ? 2 : 3);
const laneWord = (l) => (l.v < 22 ? "左" : l.v > 46 ? "右" : "");
const wideOf = (l) => l.v < 14 || l.v > 54;

/* ===== 出来事と、その瞬間の場所 ===== */
function snapOf(m) { const pos = {}; for (const s of ["H", "A"]) for (const p of m.t[s].players) if (p.onPitch && m.P[key(p)]) pos[key(p)] = toScr(m.P[key(p)]); return { pos, ball: toScr(m.ball) }; }
function emit(sc, b, m, path) {
  b.snap = snapOf(m);
  b.path = (path || [m.ball]).map(toScr);
  sc.beats.push(b);
  return b;
}
function laneInfo(b, side, m) {
  if (b.p && m.P[key(b.p)]) { const l = toL(side, m.P[key(b.p)]); b.pl = laneWord(l); b.pw = wideOf(l) ? laneWord(l) : ""; }
  if (b.q && m.P[key(b.q)]) { const l = toL(side, m.P[key(b.q)]); b.ql = laneWord(l); b.qw = wideOf(l) ? laneWord(l) : ""; }
}

/* ===== 再開の形 ===== */
export function setKickoff(H, m, side) {
  m.ball = { x: 34, y: 52.5 };
  for (const s of ["H", "A"]) {
    const t = m.t[s];
    const { out } = defendTargets(t, { x: 34, y: 52.5 });
    for (const k in out) { const l = toL(s, out[k]); l.u = Math.min(l.u, 50); m.P[k] = toG(s, l.u, l.v); }
  }
  const fw = onP(m.t[side]).filter((p) => ["FW", "AM"].includes(roleOf(p)));
  if (fw[0]) m.P[key(fw[0])] = toG(side, 52, 33);
  if (fw[1]) m.P[key(fw[1])] = toG(side, 51.5, 40);
  return fw[0] || onP(m.t[side])[5];
}
function placeAll(H, m, att, ball, secs) { for (let i = 0; i < secs; i++) moveAll(H, m, att, ball, 1, null); }

/* ===== 1つの攻め ===== */
export function playGeo(m, H) {
  const r = m.r;
  const n = m.next || { side: "H", how: "kickoff" };
  const side = n.side;
  const t = m.t[side], o = m.t[other(side)];
  const tac = D.TACTICS[t.tactic];
  const sc = { side, kind: "play", beats: [], steps: 0 };
  const L = (p) => toL(side, m.P[key(p)]);
  const gk = (team) => onP(team).find((p) => roleOf(p) === "GK");
  let holder = null;
  // 途中から入った選手は、下がった選手の場所から
  for (const s2 of ["H", "A"]) for (const p of onP(m.t[s2])) if (!m.P[key(p)]) {
    const gone = m.t[s2].players.find((x) => !x.onPitch && x.slot === p.slot && m.P[key(x)]);
    m.P[key(p)] = gone ? { ...m.P[key(gone)] } : toG(s2, 40, LANE_V[laneIdx(p)]);
  }

  // ----- 始まり方 -----
  if (n.how === "kickoff") {
    holder = setKickoff(H, m, side);
    emit(sc, H.B("kickoff", { p: holder, after: n.after }), m);
  } else if (n.how === "goalkick" || n.how === "gkhold") {
    holder = gk(t);
    m.ball = toG(side, n.how === "goalkick" ? 5.5 : 9, 34);
    m.P[key(holder)] = { ...m.ball };
    placeAll(H, m, side, m.ball, 4);
    if (n.how === "goalkick") onP(t).filter((p) => roleOf(p) === "CB").forEach((p, i) => (m.P[key(p)] = toG(side, 11, i ? 50 : 18)));
    emit(sc, H.B(n.how, { p: holder }), m);
  } else if (n.how === "throw") {
    const u = clamp(n.u ?? 50, 5, 100), v = n.v != null ? (n.v < 34 ? 0 : 68) : 0;
    m.ball = toG(side, u, v);
    holder = onP(t).filter((p) => roleOf(p) !== "GK").sort((a, c) => dist(m.P[key(a)], m.ball) - dist(m.P[key(c)], m.ball))[0];
    m.P[key(holder)] = { ...m.ball };
    placeAll(H, m, side, m.ball, 3);
    emit(sc, H.B("throw", { p: holder, z: zOf({ u, v: 34 }) }), m);
    if (u > 80 && has(holder, "throw")) { emit(sc, H.B("special", { p: holder, key: "throw" }), m); deliver(m, H, sc, holder, true); return sc; }
  } else if (n.how === "freekick") {
    m.ball = n.at ? { ...n.at } : m.ball;
    holder = n.p && n.p.onPitch ? n.p : onP(t).sort((a, c) => dist(m.P[key(a)], m.ball) - dist(m.P[key(c)], m.ball))[0];
    m.P[key(holder)] = { ...m.ball };
    emit(sc, H.B("restart", { p: holder, z: zOf(toL(side, m.ball)) }), m);
  } else if (n.how === "corner") {
    cornerKick(m, H, sc, n.left); return sc;
  } else if (n.how === "cont") {
    holder = n.p && n.p.onPitch ? n.p : onP(t)[5];
    m.ball = { ...m.P[key(holder)] };
  } else {
    // 奪ったところから（前の場面で書いたので、文は出さない）
    holder = n.p && n.p.onPitch ? n.p : onP(t).sort((a, c) => dist(m.P[key(a)], m.ball) - dist(m.P[key(c)], m.ball))[0];
    m.P[key(holder)] = { ...m.ball };
    // 前に相手が少なければカウンター
    const hl = L(holder);
    const ahead = onP(o).filter((x) => roleOf(x) !== "GK" && toL(side, m.P[key(x)]).u > hl.u).length;
    const counter = hl.u > 30 && ahead <= 4;
    emit(sc, H.B("win", { p: holder, z: zOf(hl), from: n.from, counter }), m);
    if (counter && has(holder, "counter")) emit(sc, H.B("special", { p: holder, key: "counter" }), m);
    sc.counter = counter;
  }

  // ----- ボールを動かす -----
  const maxSteps = 9;
  for (let step = 0; step < maxSteps; step++) {
    sc.steps++;
    const res = decide(m, H, sc, holder, step);
    if (!res) return sc; // 攻めが終わった（m.next は決まっている）
    holder = res;
  }
  // 攻めは続いている：次の場面は、この選手が持ったところから
  m.next = { side, how: "cont", p: holder };
  return sc;
}

/* ボールを持った選手が、次にすることを選んで、やってみる。続くなら次に持つ選手を返す */
function decide(m, H, sc, h, step) {
  const r = m.r, side = h.side, t = m.t[side], o = m.t[other(side)];
  const tac = D.TACTICS[t.tactic];
  const hp = m.P[key(h)], hl = toL(side, hp);
  const lines = moveAll(H, m, side, hp, 1.2, h);
  const oppLine = lines.oppLineU;
  const opts = [];
  const iq = H.eff(m, t, h, "iq");
  // パス（味方ごと）
  for (const q of onP(t)) {
    if (q === h) continue;
    const qp = m.P[key(q)], ql = toL(side, qp);
    const Ld = dist(hp, qp);
    if (Ld < 5 || Ld > 58) continue;
    if (roleOf(q) === "GK" && hl.u > 35) continue;
    const long = Ld > 32;
    const lr = laneRisk(H, m, hp, qp, o, long ? 18 : 15);
    const pq = nearestOpp(m, o, qp).d;
    const prog = (ql.u - hl.u) / 28;
    let val = prog * (0.9 + tac.tempo * 0.15) + (ql.u > 75 ? 0.3 : 0) + (inBox(ql) ? 0.3 : 0) + xgAt(m, side, o, qp).xg * 3 + Math.min(pq / 9, 1) * 0.4 - lr.risk * (1.8 - tac.tempo * 0.1) - (long ? 0.6 - tac.long : 0);
    if (tac.side > 0.6 && wideOf(ql) && ql.u > 55) val += 0.18;
    if (prog < -0.3 && hl.u > 60) val -= 0.2;
    opts.push({ kind: long ? "long" : "pass", q, val, lr });
  }
  // スルーパス：前線の選手が、相手の最終ラインの裏へ走る
  for (const q of onP(t).filter((x) => ["FW", "WG", "AM"].includes(roleOf(x)))) {
    const ql = toL(side, m.P[key(q)]);
    if (ql.u < oppLine - 8 || hl.u > oppLine + 2) continue;
    const tgt = toG(side, Math.min(oppLine + 10, 99), clamp(ql.v, 16, 52));
    const lr = laneRisk(H, m, hp, tgt, o, 16);
    const val = 0.7 + xgAt(m, side, o, tgt).xg * 2.2 - lr.risk * 1.5 + (has(h, "thru") ? 0.25 : 0) + (sc.counter ? 0.3 : 0);
    opts.push({ kind: "thru", q, tgt, val, lr });
  }
  // ドリブル：前が空いているほどよい
  {
    const goal = toG(side, LEN, 34);
    const ahead = nearestOpp(m, o, { x: hp.x + (goal.x - hp.x) * 0.06, y: hp.y + (goal.y - hp.y) * 0.06 }, (x) => roleOf(x) === "GK");
    const val = -0.05 + Math.min(ahead.d / 14, 0.5) * (0.6 + tac.tempo * 0.1) + (H.eff(m, t, h, "drb") - 65) / 110 + (has(h, "winger") && wideOf(hl) ? 0.2 : 0) - (hl.u < 35 ? 0.4 : 0) - (ahead.d < 3.5 ? 0.25 : 0) + (hl.u > 75 && !inBox(hl) && ahead.d > 5 ? 0.25 : 0);
    opts.push({ kind: "dribble", val, ahead });
  }
  // シュート
  {
    const s = xgAt(m, side, o, hp);
    if (s.d < 33) {
      const val = s.xg * 12 + (has(h, "long") && s.d > 18 ? 0.25 : 0) - (s.d > 26 ? 0.4 : 0) + (step >= 5 ? 0.2 : 0) + (hl.u > 80 ? 0.15 : 0);
      opts.push({ kind: "shot", val, s });
    }
  }
  // クロス：サイドの深い位置から
  if (hl.u > 72 && wideOf(hl)) {
    const inB = onP(t).filter((x) => x !== h && inBox(toL(side, m.P[key(x)]))).length;
    opts.push({ kind: "cross", val: 0.25 + inB * 0.18 + tac.side * 0.3 + (has(h, "cross") ? 0.2 : 0) });
  }
  // 選ぶ：判断力が高いほど、いちばんよい手を選びやすい
  const temp = clamp(0.32 - (iq - 55) / 260, 0.12, 0.45);
  const mx = Math.max(...opts.map((x) => x.val));
  const ws = opts.map((x) => Math.exp((x.val - mx) / temp));
  let pick = r() * ws.reduce((a, b) => a + b, 0), ch = opts[0];
  for (let i = 0; i < opts.length; i++) { pick -= ws[i]; if (pick <= 0) { ch = opts[i]; break; } }
  if (step >= 7 && ch.kind !== "shot" && opts.some((x) => x.kind === "shot")) ch = opts.find((x) => x.kind === "shot");

  switch (ch.kind) {
    case "pass": case "long": return doPass(m, H, sc, h, ch);
    case "thru": return doThru(m, H, sc, h, ch, oppLine);
    case "dribble": return doDribble(m, H, sc, h, ch);
    case "shot": return doShot(m, H, sc, h, ch.s, null);
    case "cross": return deliver(m, H, sc, h, false);
  }
  return null;
}

function doPass(m, H, sc, h, ch) {
  const r = m.r, side = h.side, t = m.t[side], o = m.t[other(side)];
  // 寄せられているときは、ファウルで止められることがある
  const pr = nearestOpp(m, o, m.P[key(h)], (x) => roleOf(x) === "GK");
  if (pr.p && pr.d < 3 && r() < 0.035 + (D.TACTICS[o.tactic].press - 0.5) * 0.05) return geoFoul(m, H, sc, t, o, h, pr.p, zOf(toL(side, m.P[key(h)])));
  const q = ch.q, from = { ...m.P[key(h)] }, to = { ...m.P[key(q)] };
  const fl = toL(side, from), tl = toL(side, to);
  const Ld = dist(from, to);
  const pas = H.eff(m, t, h, "pas") + H.eff(m, t, h, "iq") * 0.3 + (has(h, "keep") ? 4 : 0);
  // 奪われるか：線の近くの相手。パスの腕と、相手の守りの腕でずれる
  let pInt = ch.lr.risk;
  if (ch.lr.worst) pInt *= clamp(1 + (H.eff(m, o, ch.lr.worst, "def") + H.eff(m, o, ch.lr.worst, "iq") * 0.3 - pas) / 120, 0.4, 1.6);
  const pMiss = clamp(0.03 + Ld / 300 - (pas - 70) / 700, 0.01, 0.2);
  const z = zOf(fl), z2 = zOf(tl);
  const kind = ch.kind === "long" ? "long" : null;
  const v = r();
  if (v < pInt && ch.lr.worst) {
    const d = ch.lr.worst;
    m.ball = { ...ch.lr.at }; m.P[key(d)] = { ...m.ball };
    if (kind) { const b = H.B("long", { p: h, q, d, z, z2, ok: false }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]); }
    else { const b = H.B("pass", { p: h, q, d, z, z2, k: z2 > z ? "forward" : "short", fail: true }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]); if (has(d, "intercept") && r() < 0.5) emit(sc, H.B("special", { p: d, key: "intercept" }), m); }
    m.next = { side: d.side, how: "win", p: d, from: "intercept" };
    return null;
  }
  if (v < pInt + pMiss) {
    // ずれた：外に出るか、近い選手が拾う
    const off = { x: to.x + (r() - 0.5) * 12, y: to.y + (r() - 0.3) * 10 };
    if (off.x < 0 || off.x > WID) {
      m.ball = { x: clamp(off.x, 0, WID), y: clamp(off.y, 0, LEN) };
      const b = H.B("pass", { p: h, q, z, z2, k: "short", out: true }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]);
      m.next = { side: o.side, how: "throw", ...toL(o.side, m.ball) };
      return null;
    }
    m.ball = { x: clamp(off.x, 1, WID - 1), y: clamp(off.y, 1, LEN - 1) };
    const mine = nearestOpp(m, t, m.ball, (x) => x === h), theirs = nearestOpp(m, o, m.ball);
    if (theirs.d < mine.d) {
      const d = theirs.p; m.P[key(d)] = { ...m.ball };
      const b = H.B("pass", { p: h, q, d, z, z2, k: "short", fail: true }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]);
      m.next = { side: d.side, how: "win", p: d, from: "intercept" };
      return null;
    }
  }
  // 通った
  m.ball = { ...m.P[key(q)] };
  if (kind) {
    const dd = nearestOpp(m, o, m.ball).p;
    // ロングボールは競り合い
    const win = r() < clamp(0.5 + (H.eff(m, t, q, "hed") + H.eff(m, t, q, "phy") * 0.6 - H.eff(m, o, dd, "hed") - H.eff(m, o, dd, "phy") * 0.6) / 110 + (nearestOpp(m, o, m.ball).d > 4 ? 0.3 : 0), 0.1, 0.95);
    if (!win) {
      m.P[key(dd)] = { x: m.ball.x + 1, y: m.ball.y + (dd.side === "H" ? -1 : 1) };
      const b = H.B("long", { p: h, q, d: dd, z, z2, ok: false }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]);
      if (has(dd, "air") && r() < 0.5) emit(sc, H.B("special", { p: dd, key: "air" }), m);
      m.next = { side: dd.side, how: "win", p: dd, from: "header" };
      return null;
    }
    const b = H.B("long", { p: h, q, d: dd, z, z2, ok: true }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]);
    return q;
  }
  const k = tl.u > fl.u + 6 ? "forward" : tl.u < fl.u - 6 ? "back" : "side";
  const b = H.B("pass", { p: h, q, z, z2, k, d: null }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]);
  if (z2 >= 3 && z <= 2 && has(h, "keep") && r() < 0.25) emit(sc, H.B("special", { p: h, key: "keep" }), m);
  return q;
}

function doThru(m, H, sc, h, ch, oppLine) {
  const r = m.r, side = h.side, t = m.t[side], o = m.t[other(side)];
  const q = ch.q, from = { ...m.P[key(h)] }, tgt = ch.tgt;
  const z = zOf(toL(side, from));
  // オフサイド：走り出しが早すぎた
  if (r() < 0.12) {
    m.P[key(q)] = { ...tgt }; m.ball = { ...tgt };
    const b = H.B("thru", { p: h, q, z, offside: true }); laneInfo(b, side, m); emit(sc, b, m, [from, tgt]);
    t.st.offside++;
    m.next = { side: o.side, how: "freekick", at: toG(o.side, toL(o.side, tgt).u, toL(o.side, tgt).v) };
    return null;
  }
  const pas = H.eff(m, t, h, "pas") + H.eff(m, t, h, "iq") + (has(h, "thru") ? 12 : 0);
  let pInt = ch.lr.risk * clamp(1 + (110 - pas) / 160, 0.5, 1.5);
  if (r() < pInt && ch.lr.worst) {
    const d = ch.lr.worst; m.ball = { ...ch.lr.at }; m.P[key(d)] = { ...m.ball };
    const b = H.B("thru", { p: h, q, z, ok: false, d }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]);
    m.next = { side: d.side, how: "win", p: d, from: "intercept" };
    return null;
  }
  // 抜け出した：受け手は裏へ。守りの選手は後ろから追う
  m.P[key(q)] = { ...tgt }; m.ball = { ...tgt };
  const ql = toL(side, tgt);
  for (const x of onP(o)) {
    if (roleOf(x) === "GK") continue;
    const xl = toL(side, m.P[key(x)]);
    if (xl.u > ql.u - 4) m.P[key(x)] = toG(side, ql.u - 6 - r() * 6, clamp(xl.v, ql.v - 10, ql.v + 10));
  }
  const g = gkOf(o); if (g) m.P[key(g)] = toG(side, Math.min(ql.u + 6, 102), 34 + (ql.v - 34) * 0.4);
  const b = H.B("thru", { p: h, q, z, ok: true, d: ch.lr.worst }); laneInfo(b, side, m); emit(sc, b, m, [from, tgt]);
  if (has(h, "thru") && r() < 0.7) emit(sc, H.B("special", { p: h, key: "thru" }), m);
  // 抜け出した選手はそのまま運んで、キーパーと1対1
  const near = nearestOpp(m, o, tgt, (x) => roleOf(x) === "GK");
  if (near.d > 4) {
    const shotAt = toG(side, Math.min(ql.u + 6, 94), clamp(ql.v, 24, 44));
    m.P[key(q)] = { ...shotAt }; m.ball = { ...shotAt };
    return doShot(m, H, sc, q, xgAt(m, side, o, shotAt), "oneone");
  }
  return q;
}
const gkOf = (team) => team.players.find((p) => p.onPitch && roleOf(p) === "GK");

function doDribble(m, H, sc, h, ch) {
  const r = m.r, side = h.side, t = m.t[side], o = m.t[other(side)];
  const from = { ...m.P[key(h)] }, fl = toL(side, from);
  const d = ch.ahead.p;
  const z = zOf(fl);
  const close = ch.ahead.d < 4.5;
  if (close && d) {
    const bonus = has(h, "winger") && wideOf(fl) ? 10 : 0;
    const win = r() < clamp(0.55 + (H.eff(m, t, h, "drb") + H.eff(m, t, h, "spd") * 0.5 + bonus - H.eff(m, o, d, "def") - H.eff(m, o, d, "spd") * 0.5 - (has(d, "slide") ? 6 : 0)) / 110, 0.15, 0.85);
    if (!win) {
      const fp = 0.3 + (has(h, "draw") ? 0.18 : 0) - (has(d, "slide") ? 0.12 : 0) - (has(d, "fair") ? 0.08 : 0);
      if (r() < fp) return geoFoul(m, H, sc, t, o, h, d, z, { at: { ...from } });
      m.P[key(d)] = { ...from }; m.ball = { ...from };
      const b = H.B("dribble", { p: h, d, z, ok: false }); laneInfo(b, side, m); emit(sc, b, m);
      if (has(d, "slide") && r() < 0.5) emit(sc, H.B("special", { p: d, key: "slide" }), m);
      m.next = { side: d.side, how: "win", p: d, from: "tackle" };
      return null;
    }
    if (bonus && r() < 0.5) emit(sc, H.B("special", { p: h, key: "winger" }), m);
  }
  // 運ぶ：ゴールのほうへ。相手陣内の深い位置では中へ切れこむ
  const carry = close ? 7 : 10;
  const tv = fl.u > 70 ? fl.v + (34 - fl.v) * 0.35 : fl.v;
  const nu = Math.min(fl.u + carry, 97);
  const to = toG(side, nu, tv);
  m.P[key(h)] = { ...to }; m.ball = { ...to };
  if (d && close) m.P[key(d)] = toG(side, fl.u - 1, fl.v + (fl.v < 34 ? 2 : -2)); // 抜かれた選手は置いていかれる
  const tl = toL(side, to);
  const b = H.B("dribble", { p: h, d: close ? d : nearestOpp(m, o, to, (x) => roleOf(x) === "GK").p, z, z2: zOf(tl), ok: true, box: inBox(tl) && !inBox(fl) }); laneInfo(b, side, m); emit(sc, b, m, [from, to]);
  return h;
}

/* シュート。s は xgAt の結果、kindOverride は "oneone" など */
function doShot(m, H, sc, h, s, kindOverride, assist) {
  const r = m.r, side = h.side, t = m.t[side], o = m.t[other(side)];
  const from = { ...m.P[key(h)] }, fl = toL(side, from);
  const k = kindOverride || (s.d > 18 ? "long" : s.d < 8 ? "close" : "box");
  const g = gkOf(o);
  const sk = k === "head" ? H.eff(m, t, h, "hed") : H.eff(m, t, h, "sht");
  const gkv = g ? H.eff(m, o, g, k === "oneone" ? "drb" : k === "head" ? "hed" : "sht") : 20;
  let xg = k === "pk" ? s.xg : s.xg * Math.exp((sk - gkv) / 45) * (k === "head" ? 0.75 : 1) * (k === "oneone" ? 1.5 : 1);
  if (k === "long" && has(h, "long")) xg *= 1.6;
  if (k === "oneone" && has(h, "oneone")) xg *= 1.3;
  if (k === "head" && has(h, "head")) xg *= 1.35;
  // 1場面は「見どころの攻め」なので、本物より少ないシュートで同じくらいの点になるようにそろえる
  if (k !== "pk") xg *= 2.5;
  xg = clamp(xg, 0.01, k === "pk" ? 0.95 : 0.8);
  t.st.shots++; h.sh++;
  const aimV = 34 + (r() < 0.5 ? -1 : 1) * (1.5 + r() * 2);
  const goalPt = toG(side, LEN, aimV);
  const b = H.B("shot", { p: h, k, dist: Math.round(s.d), aimRight: toL(side, goalPt).v > 34 }); laneInfo(b, side, m); emit(sc, b, m, [from, goalPt]);
  const sp = { long: "long", oneone: "oneone", head: "head" }[k];
  if (sp && has(h, sp) && r() < 0.85) emit(sc, H.B("special", { p: h, key: sp }), m);
  // ブロック：前にいる相手の数で
  const blockP = 1 - Math.pow(1 - 0.16, s.blockers);
  if (k !== "oneone" && k !== "pk" && k !== "fk" && r() < blockP) {
    const bl = onP(o).filter((x) => roleOf(x) !== "GK").sort((a, c) => dist(m.P[key(a)], from) - dist(m.P[key(c)], from))[0];
    m.ball = { x: from.x + (goalPt.x - from.x) * 0.15, y: from.y + (goalPt.y - from.y) * 0.15 };
    if (has(bl, "block")) emit(sc, H.B("special", { p: bl, key: "block" }), m);
    emit(sc, H.B("blocked", { d: bl, p: h }), m, [from, m.ball]);
    if (r() < 0.45) { t.st.corners++; emit(sc, H.B("cornerWon", { d: bl }), m); m.next = { side, how: "corner", left: toL(side, from).v < 34 }; return null; }
    m.next = { side: o.side, how: "win", p: bl, from: "block" };
    return null;
  }
  if (r() < xg) {
    if (g && has(g, "super") && r() < 0.18) { emit(sc, H.B("special", { p: g, key: "super" }), m); return saveShot(m, H, sc, h, g, k, true, goalPt); }
    m.ball = { ...goalPt };
    H.scoreGoal(m, sc, t, o, h, assist, k);
    const last = sc.beats[sc.beats.length - 1]; last.snap = snapOf(m); last.path = [toScr(from), toScr(goalPt)];
    if (m.next && m.next.how === "kickoff") setKickoff(H, m, m.next.side);
    return null;
  }
  const onT = k === "pk" ? 0.6 : k === "long" ? 0.34 : k === "head" ? 0.4 : 0.46;
  if (g && r() < onT) return saveShot(m, H, sc, h, g, k, false, goalPt);
  const post = r() < 0.08;
  m.ball = toG(side, LEN + 1, aimV + (aimV > 34 ? 3 : -3));
  emit(sc, H.B("miss", { p: h, k, post }), m, [from, m.ball]);
  m.next = { side: o.side, how: "goalkick" };
  return null;
}
function saveShot(m, H, sc, h, g, k, sup, goalPt) {
  const r = m.r, side = h.side, t = m.t[side], o = m.t[other(side)];
  t.st.sot++; h.sot++; o.st.saves++; g.rt += sup ? 0.6 : 0.3;
  const hold = r() < 0.48 && !sup;
  m.P[key(g)] = toG(side, 103, toL(side, goalPt).v); m.ball = { ...m.P[key(g)] };
  emit(sc, H.B("save", { gk: g, p: h, k, hold, sup }), m);
  if (hold) { m.next = { side: o.side, how: "gkhold" }; return null; }
  const v = r();
  if (v < 0.35) { t.st.corners++; emit(sc, H.B("cornerWon", { d: g }), m); m.next = { side, how: "corner", left: toL(side, goalPt).v < 34 }; return null; }
  // こぼれ球：近い選手が拾う
  const loose = toG(side, 96 - r() * 6, 34 + (r() - 0.5) * 18);
  m.ball = loose;
  const a = nearestOpp(m, t, loose), d = nearestOpp(m, o, loose, (x) => roleOf(x) === "GK");
  const fox = a.p && has(a.p, "fox");
  if (a.p && (a.d < d.d || (fox && r() < 0.5))) {
    m.P[key(a.p)] = { ...loose };
    emit(sc, H.B("rebound", { p: a.p }), m, [m.P[key(g)], loose]);
    if (fox) emit(sc, H.B("special", { p: a.p, key: "fox" }), m);
    return doShot(m, H, sc, a.p, xgAt(m, side, o, loose), "rebound");
  }
  m.P[key(d.p)] = { ...loose };
  emit(sc, H.B("clear", { d: d.p }), m, [m.P[key(g)], loose]);
  m.ball = toG(side, 70, 34 + (r() - 0.5) * 30);
  m.next = { side: o.side, how: "win", p: d.p, from: "clear" };
  return null;
}

/* クロス（setPiece：コーナー・ロングスローなど） */
function deliver(m, H, sc, h, setPiece) {
  const r = m.r, side = h.side, t = m.t[side], o = m.t[other(side)];
  const from = { ...m.P[key(h)] };
  if (!setPiece) {
    // ゴール前に入る時間
    for (let i = 0; i < 2; i++) moveAll(H, m, side, from, 1, h);
    const near = nearestOpp(m, o, from).p;
    const good = r() < clamp(0.62 + (H.eff(m, t, h, "pas") + (has(h, "cross") ? 12 : 0) - H.eff(m, o, near, "def")) / 120, 0.2, 0.9);
    if (!good) {
      m.ball = { x: from.x + (34 - from.x) * 0.1, y: from.y }; m.P[key(near)] = { x: from.x + (from.x < 34 ? 2 : -2), y: from.y + (side === "H" ? 2 : -2) };
      const b = H.B("cross", { p: h, d: near, ok: false, blocked: true }); laneInfo(b, side, m); emit(sc, b, m, [from, m.ball]);
      if (r() < 0.6) { t.st.corners++; emit(sc, H.B("cornerWon", { d: near }), m); m.next = { side, how: "corner", left: toL(side, from).v < 34 }; return null; }
      m.next = { side: o.side, how: "win", p: near, from: "block" };
      return null;
    }
  }
  // ねらう場所：ニア・ファー・PKマーク
  const fl = toL(side, from);
  const spots = [[99, fl.v < 34 ? 30 : 38], [98, fl.v < 34 ? 40 : 28], [93, 34]];
  const sp = spots[Math.floor(r() * spots.length)];
  const tgt = toG(side, sp[0], sp[1]);
  const atk = onP(t).filter((x) => x !== h && roleOf(x) !== "GK").sort((a, c) => dist(m.P[key(a)], tgt) - dist(m.P[key(c)], tgt))[0];
  const dfn = onP(o).filter((x) => roleOf(x) !== "GK").sort((a, c) => dist(m.P[key(a)], tgt) - dist(m.P[key(c)], tgt))[0];
  m.P[key(atk)] = { ...tgt }; m.P[key(dfn)] = { x: tgt.x + 1.2, y: tgt.y + (side === "H" ? 1.5 : -1.5) };
  const b = H.B("cross", { p: h, q: atk, ok: true, set: setPiece }); laneInfo(b, side, m); m.ball = { ...tgt }; emit(sc, b, m, [from, tgt]);
  const sp2 = setPiece ? has(h, "ck") : has(h, "cross");
  if (sp2 && r() < 0.6) emit(sc, H.B("special", { p: h, key: setPiece ? "ck" : "cross" }), m);
  const g = gkOf(o);
  if (g && sp[0] >= 98 && r() < clamp(0.22 + (H.eff(m, o, g, "hed") - 60) / 200, 0.08, 0.4)) {
    m.P[key(g)] = { ...tgt };
    emit(sc, H.B("gkclaim", { gk: g, punch: r() < 0.4 }), m);
    m.next = { side: o.side, how: "gkhold" };
    return null;
  }
  const air = H.eff(m, t, atk, "hed") + H.eff(m, t, atk, "phy") * 0.5 + (has(atk, "target") && setPiece ? 10 : 0) + (has(atk, "head") ? 6 : 0) + (sp2 ? 6 : 0);
  const dair = H.eff(m, o, dfn, "hed") + H.eff(m, o, dfn, "phy") * 0.5 + (has(dfn, "air") ? 10 : 0);
  if (r() < clamp((setPiece ? 0.4 : 0.46) + (air - dair) / 90, 0.1, 0.85)) {
    if (setPiece && has(atk, "target") && r() < 0.6) emit(sc, H.B("special", { p: atk, key: "target" }), m);
    return doShot(m, H, sc, atk, xgAt(m, side, o, tgt), "head", h);
  }
  emit(sc, H.B("headclear", { d: dfn, q: atk }), m);
  if (has(dfn, "air") && r() < 0.5) emit(sc, H.B("special", { p: dfn, key: "air" }), m);
  if (r() < 0.3) { t.st.corners++; emit(sc, H.B("cornerWon", { d: dfn }), m); m.next = { side, how: "corner", left: toL(side, from).v < 34 }; return null; }
  m.ball = toG(side, 72, 34 + (r() - 0.5) * 30);
  const pick = nearestOpp(m, o, m.ball);
  m.P[key(pick.p)] = { ...m.ball };
  m.next = { side: o.side, how: "win", p: pick.p, from: "header" };
  return null;
}

function cornerKick(m, H, sc, left) {
  const side = sc.side, t = m.t[side], o = m.t[other(side)];
  const flagV = left ? 0.5 : 67.5;
  m.ball = toG(side, 104.5, flagV);
  // ゴール前の形：攻める側は5〜6人が入り、2人が後ろに残る。守る側はマークにつく
  const spots = [[99, 30], [99, 38], [95, 34], [93, 26], [93, 42], [88, 34]];
  const A = onP(t).filter((p) => roleOf(p) !== "GK");
  const taker = t.byId[t.kick.ck] && t.byId[t.kick.ck].onPitch ? t.byId[t.kick.ck] : A.sort((a, c) => H.eff(m, t, c, "pas") - H.eff(m, t, a, "pas"))[0];
  const runners = A.filter((p) => p !== taker).sort((a, c) => (H.eff(m, t, c, "hed") - H.eff(m, t, a, "hed")));
  runners.slice(0, 6).forEach((p, i) => (m.P[key(p)] = toG(side, spots[i][0], spots[i][1])));
  runners.slice(6).forEach((p, i) => (m.P[key(p)] = toG(side, 55 - i * 2, 20 + i * 14)));
  const Dd = onP(o).filter((p) => roleOf(p) !== "GK");
  Dd.forEach((p, i) => { const s = spots[i % spots.length]; m.P[key(p)] = i < 8 ? toG(side, s[0] + 1.2, s[1] + (i % 2 ? 1.5 : -1.5)) : toG(side, 70, 34); });
  const g = gkOf(o); if (g) m.P[key(g)] = toG(side, 104, 34);
  m.P[key(taker)] = { ...m.ball };
  emit(sc, H.B("corner", { p: taker }), m);
  return deliver(m, H, sc, taker, true);
}

/* ===== ファウル・フリーキック・PK（場所で決まる） ===== */
export function geoFoul(m, H, sc, t, o, p, d, z, opt = {}) {
  const r = m.r, side = p.side;
  const at = opt.at || { ...m.P[key(p)] };
  const al = toL(side, at);
  const box = inBox(al);
  o.st.fouls++;
  m.ball = { ...at }; m.P[key(p)] = { ...at }; m.P[key(d)] = { x: at.x + 1.5, y: at.y + (side === "H" ? 1.2 : -1.2) };
  // 直接フリーキックかどうか：ゴールまでの距離と向き
  const dx = LEN - al.u, lat = (al.v - 34);
  const gd = Math.hypot(dx, lat);
  const direct = !box && gd < 30 && Math.abs(lat) < gd * 0.75 && al.u > 70;
  const fb = H.B("foul", { p, d, z, box });
  if (direct) { fb.spot = { dist: Math.round(gd), lat: Math.round(lat * 0.68 * 10) / 10 }; }
  emit(sc, fb, m);
  if (has(p, "draw") && r() < 0.6) emit(sc, H.B("special", { p, key: "draw" }), m);
  let carded = false;
  const yp = 0.24 + (z >= 3 ? 0.05 : 0) - (has(d, "fair") ? 0.1 : 0);
  if (r() < 0.012 && !has(d, "fair")) { H.giveCard(m, sc, o, d, "red"); carded = true; }
  else if (r() < yp) { H.giveCard(m, sc, o, d, "yellow"); carded = true; }
  if (!carded && has(d, "fair") && r() < 0.3) { const i = sc.beats.indexOf(fb); sc.beats.splice(i + 1, 0, H.B("special", { p: d, key: "fair" })); }
  H.maybeInjury(m, sc, t, p, 0.025);
  for (const b of sc.beats) if (!b.snap) { b.snap = snapOf(m); b.path = [toScr(m.ball)]; }
  if (box) {
    if (r() < 0.12) { const cancel = r() < 0.35; emit(sc, H.B("var", { what: "pk", cancel }), m); if (cancel) { m.next = { side, how: "freekick", at: toG(side, 85, al.v) }; return null; } }
    return penaltyKick(m, H, sc, t, o);
  }
  const taker = t.byId[t.kick.fk] && t.byId[t.kick.fk].onPitch ? t.byId[t.kick.fk] : p;
  if (direct) {
    // 壁（4人）とキッカー
    m.P[key(taker)] = { ...at };
    const goal = toG(side, LEN, 34), L0 = dist(at, goal);
    onP(o).filter((x) => roleOf(x) !== "GK").sort((a, c) => dist(m.P[key(a)], at) - dist(m.P[key(c)], at)).slice(0, 4).forEach((x, i) => {
      const k = 9.15 / L0; const w = { x: at.x + (goal.x - at.x) * k, y: at.y + (goal.y - at.y) * k };
      m.P[key(x)] = { x: w.x + (i - 1.5) * 0.9, y: w.y };
    });
    const fkB = H.B("fk", { p: taker, direct: true, dist: Math.round(gd), lat: lat * 0.68 });
    emit(sc, fkB, m);
    // フリーキックのシュート：距離で入りやすさが決まる
    const s = { xg: clamp(0.11 * Math.exp(-(gd - 18) / 8), 0.02, 0.16) * (has(taker, "fk") ? 1.8 : 1), d: gd, blockers: 0 };
    return doShot(m, H, sc, taker, s, "fk");
  }
  if (al.u > 62) {
    m.P[key(taker)] = { ...at };
    for (let i = 0; i < 2; i++) moveAll(H, m, side, at, 1, taker);
    emit(sc, H.B("fk", { p: taker, direct: false }), m);
    return deliver(m, H, sc, taker, true);
  }
  m.next = { side, how: "freekick", at: { ...at }, p: taker };
  return null;
}
function penaltyKick(m, H, sc, t, o) {
  const r = m.r, side = sc.beats.find((b) => b.kind === "foul")?.p.side || t.side;
  const taker = t.byId[t.kick.pk] && t.byId[t.kick.pk].onPitch ? t.byId[t.kick.pk] : onP(t).filter((x) => roleOf(x) !== "GK").sort((a, c) => c.stats.sht - a.stats.sht)[0];
  const spot = toG(side, 94, 34);
  // キッカー以外はエリアの外
  for (const s of ["H", "A"]) for (const x of onP(m.t[s])) { if (roleOf(x) === "GK") continue; const l = toL(side, m.P[key(x)]); m.P[key(x)] = toG(side, Math.min(l.u, 86), l.v); }
  const g = gkOf(o); if (g) m.P[key(g)] = toG(side, 104.5, 34);
  m.P[key(taker)] = toG(side, 92.5, 33); m.ball = { ...spot };
  emit(sc, H.B("pk", { p: taker }), m);
  const xg = clamp(0.78 + (H.eff(m, t, taker, "men") - 65) / 300 + (has(taker, "pkm") ? 0.08 : 0) - (has(g, "pkstop") ? 0.1 : 0), 0.55, 0.93);
  m.P[key(taker)] = { ...spot };
  return doShot(m, H, sc, taker, { xg, d: 11, blockers: 0 }, "pk");
}
