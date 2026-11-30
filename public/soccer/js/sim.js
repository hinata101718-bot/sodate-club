/* サッカーゲーム：仕組み。画面には触らない。
   チーム作り（選手23人）と、1試合を「1つの攻め＝1場面」ずつ進める。
   場面の中身は「起きたこと」（beat）の並びで返し、文にするのは talk.js。 */
import * as D from "./data.js";
import { playGeo, setKickoff } from "./engine.js";

/* ===== 乱数（種を持つので、同じ種なら同じ結果） ===== */
export function makeRng(seed) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.state = () => s;
  return f;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
function gauss(r) { return (r() + r() + r() + r() - 2) * 1.2; }
function wpick(r, items, wf) {
  let tot = 0;
  const ws = items.map((x) => { const w = Math.max(0, wf(x)); tot += w; return w; });
  if (tot <= 0) return items.length ? items[Math.floor(r() * items.length)] : null;
  let v = r() * tot;
  for (let i = 0; i < items.length; i++) { v -= ws[i]; if (v <= 0) return items[i]; }
  return items[items.length - 1];
}
function shuffle(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ===== 選手を作る ===== */
const NUMBERS = { GK: [1, 12, 23], CB: [3, 4, 5, 22, 15], SB: [2, 6, 13, 16, 21], DM: [7, 17, 18, 24], AM: [10, 8, 14, 20], WG: [11, 19, 25, 26], FW: [9, 27, 28, 29] };

export function ovr(p) {
  const prof = D.POS_PROFILE[p.pos];
  let a = 0, b = 0;
  for (const k of D.STATS) { const w = prof[k] ** 3; a += p.stats[k] * w; b += w; }
  return Math.round(a / b);
}

function makePlayer(r, pos, q, used, numPool) {
  let sei;
  for (let i = 0; i < 400; i++) { sei = pick(r, D.SURNAMES); if (!used.has(sei)) break; }
  used.add(sei);
  const mei = pick(r, D.GIVEN);
  const prof = D.POS_PROFILE[pos];
  const stats = {};
  for (const k of D.STATS) stats[k] = clamp(Math.round(q * prof[k] + gauss(r) * 5), 15, 97);
  const age = clamp(Math.round(26 + gauss(r) * 3.5), 18, 36);
  const hBase = pos === "GK" ? 187 : pos === "CB" ? 184 : pos === "FW" ? 179 : 174;
  const height = clamp(Math.round(hBase + gauss(r) * 4.5), 162, 198);
  stats.hed = clamp(stats.hed + Math.round((height - hBase) * 0.6), 15, 97);
  const fr = r();
  const foot = fr < 0.68 ? "右" : fr < 0.92 ? "左" : "両";
  const fit = {};
  for (const ps of D.POS) {
    if (ps === pos) fit[ps] = "◎";
    else if (ps === "GK" || pos === "GK") fit[ps] = "×";
    else if (D.POS_NEAR[pos].includes(ps)) fit[ps] = r() < 0.55 ? "○" : "△";
    else fit[ps] = r() < 0.3 ? "△" : "×";
  }
  const p = { id: 0, sei, mei, pos, num: 0, age, height, foot, stats, fit, specials: [], form: 0 };
  const o = ovr(p);
  const nSp = clamp(Math.round((o - 47) / 8 + (r() * 1.8 - 0.9)), 0, 5);
  const cands = shuffle(r, D.SPECIALS.filter((s) => s.pos.includes(pos)).map((s) => s.key));
  p.specials = cands.slice(0, nSp);
  if (p.specials.includes("util")) for (const ps of D.POS) if (p.fit[ps] === "△" && ps !== "GK") p.fit[ps] = "○";
  const pool = numPool[pos];
  p.num = pool.shift() ?? 0;
  return p;
}

/* チーム（23人）を作る。base はチームの強さの目安 */
export function makeSquad(seed, base, spread, exclude = []) {
  const r = makeRng(seed);
  const used = new Set(exclude);
  const numPool = Object.fromEntries(Object.entries(NUMBERS).map(([k, v]) => [k, [...v]]));
  const players = [];
  for (const pos of D.POS) {
    const n = D.SQUAD_MAKE[pos];
    for (let i = 0; i < n; i++) {
      // 先頭ほど上手（先発の候補）。控えは少し下
      const tier = pos === "GK" ? [5, -4, -9][i] : i < Math.ceil(n / 2) ? 3 : -4;
      const q = base + tier + gauss(r) * (spread / 2);
      players.push(makePlayer(r, pos, q, used, numPool));
    }
  }
  // 背番号の空きを埋める
  const taken = new Set(players.map((p) => p.num).filter(Boolean));
  let next = 30;
  for (const p of players) if (!p.num) { while (taken.has(next)) next++; p.num = next; taken.add(next); }
  players.forEach((p, i) => (p.id = i + 1));
  return players;
}

/* 試合の前の調子を決めなおす */
export function rollForm(seed, players) {
  const r = makeRng(seed);
  for (const p of players) {
    const v = r();
    p.form = v < 0.07 ? 2 : v < 0.28 ? 1 : v < 0.72 ? 0 : v < 0.93 ? -1 : -2;
  }
}

/* ===== 先発を自動で選ぶ ===== */
function slotRole(slot) { return slot.split(":")[0]; }
function slotX(slot) { return Number(slot.split(":")[1]); }
export function fitMul(p, role) {
  let m = D.FIT_MUL[p.fit[role]] ?? 0.7;
  if (p.specials.includes("util") && m < 1) m = Math.min(1, m + 0.05);
  return m;
}
function roleValue(p, role) {
  const fake = { ...p, pos: role };
  return ovr(fake) * fitMul(p, role) * D.formOf(p.form).mul;
}
/* 決まった11人を並び方の枠に割りふる（いちばん合う人から） */
export function assignSlots(players, formation) {
  const slots = ["GK:2", ...D.FORMATIONS[formation]];
  const left = [...players];
  const out = new Array(slots.length).fill(null);
  // GKを先に
  const order = slots.map((s, i) => i).sort((a, b) => (slotRole(slots[a]) === "GK" ? -1 : slotRole(slots[b]) === "GK" ? 1 : 0));
  // 選手の本職と合う枠を先に埋める
  for (const i of order) {
    const role = slotRole(slots[i]);
    let best = null, bv = -1;
    for (const p of left) { const v = roleValue(p, role) + (p.pos === role ? 6 : 0); if (v > bv) { bv = v; best = p; } }
    if (best) { out[i] = { pid: best.id, slot: slots[i] }; left.splice(left.indexOf(best), 1); }
  }
  return out.filter(Boolean);
}
export function autoLineup(players, formation) {
  const slots = ["GK:2", ...D.FORMATIONS[formation]];
  const pool = players.filter((p) => !p.unavailable);
  const xi = [];
  for (const s of slots) {
    const role = slotRole(s);
    let best = null, bv = -1;
    for (const p of pool) { if (xi.includes(p)) continue; const v = roleValue(p, role); if (v > bv) { bv = v; best = p; } }
    if (best) xi.push(best);
  }
  const rest = pool.filter((p) => !xi.includes(p)).sort((a, b) => roleValue(b, b.pos) - roleValue(a, a.pos));
  const bench = [];
  const gk = rest.find((p) => p.pos === "GK");
  if (gk) bench.push(gk);
  // 控えは、いろいろなポジションが入るようにする
  const wantPos = ["CB", "SB", "DM", "AM", "WG", "FW"];
  for (const ps of wantPos) { const c = rest.find((p) => p.pos === ps && !bench.includes(p)); if (c && bench.length < 7) bench.push(c); }
  for (const p of rest) if (bench.length < 7 && !bench.includes(p)) bench.push(p);
  return { xi: xi.map((p) => p.id), bench: bench.map((p) => p.id) };
}
export function autoKickers(players, xiIds) {
  const xi = players.filter((p) => xiIds.includes(p.id) && p.pos !== "GK");
  const by = (f) => [...xi].sort((a, b) => f(b) - f(a))[0]?.id ?? null;
  const has = (p, k) => (p.specials.includes(k) ? 15 : 0);
  const all = players.filter((p) => xiIds.includes(p.id));
  return {
    pk: by((p) => p.stats.sht + p.stats.men * 0.6 + has(p, "pkm")),
    fk: by((p) => p.stats.sht * 0.6 + p.stats.pas * 0.6 + has(p, "fk")),
    ck: by((p) => p.stats.pas + has(p, "ck")),
    captain: [...all].sort((a, b) => b.stats.men + b.age * 0.8 + has(b, "capt") * 2 - (a.stats.men + a.age * 0.8 + has(a, "capt") * 2))[0]?.id ?? null,
  };
}

/* ===== 試合 ===== */
/* 陣地：攻める側から見て 0自陣ゴール前 1自陣 2中盤 3敵陣 4ゴール前 */
const ZONE_ATK = [
  { GK: 3, CB: 4, SB: 1.2, DM: 1.2 },
  { CB: 3, SB: 3, DM: 4, AM: 1, WG: 0.6 },
  { DM: 3, AM: 4, SB: 1.6, WG: 2.2, FW: 1.2 },
  { AM: 3, WG: 4, FW: 3, SB: 1.6, DM: 1 },
  { FW: 5, AM: 2, WG: 2.5, DM: 0.4, CB: 0.2 },
];
/* 守る側：攻める側の陣地 z のときに出てくる守り手 */
const ZONE_DEF = [
  { FW: 4, AM: 2, WG: 2 },
  { FW: 3, AM: 3, WG: 3, DM: 1 },
  { DM: 4, AM: 2, WG: 1.5, SB: 1, CB: 0.5 },
  { SB: 4, CB: 3, DM: 3, WG: 0.8 },
  { CB: 5, SB: 2, DM: 2 },
];

function teamRun(def, side, lineup) {
  const players = def.players.map((p) => ({ ...p, side, st: 100, yellow: 0, red: false, injured: false, onPitch: false, played: false, inAt: null, outAt: null, rt: 0, g: 0, a: 0, sh: 0, sot: 0 }));
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const xi = lineup.xi.map((id) => byId[id]).filter(Boolean);
  const slots = assignSlots(xi, lineup.formation);
  for (const s of slots) { const p = byId[s.pid]; p.onPitch = true; p.played = true; p.inAt = 0; p.slot = s.slot; }
  return {
    side, name: def.name, short: def.short, town: def.town, color: def.color, ai: !!def.ai,
    players, byId, bench: lineup.bench.slice(), formation: lineup.formation, tactic: lineup.tactic,
    kick: { ...lineup.kick }, subs: 0, maxSubs: D.MAX_SUBS, score: 0, pk: 0, mood: 0,
    st: { shots: 0, sot: 0, corners: 0, fouls: 0, yellow: 0, red: 0, offside: 0, saves: 0, poss: 0 },
  };
}
export const onPitch = (t) => t.players.filter((p) => p.onPitch);
const roleOf = (p) => (p.slot ? slotRole(p.slot) : p.pos);
const xOf = (p) => (p.slot ? slotX(p.slot) : 2);
const gkOf = (t) => onPitch(t).find((p) => roleOf(p) === "GK") || null;

export function createMatch(home, away, seed) {
  const m = {
    seed, r: makeRng(seed),
    t: { H: teamRun(home, "H", home.lineup), A: teamRun(away, "A", away.lineup) },
    minute: 0, period: 0, // 0前 1前半 2後半 3延長前半 4延長後半 5PK
    periodEnd: 0, added: 0, kickoffSide: "H", next: null, phase: "pre",
    scenes: 0, events: [], need: null, recent: {}, lastTalk: 0, pkRound: null, done: false, winner: null,
    P: {}, ball: { x: 34, y: 52.5 },
  };
  setKickoff(GEO, m, "H");
  return m;
}
const other = (s) => (s === "H" ? "A" : "H");

/* その場での能力（ポジション・調子・体力・特技・時間） */
function eff(m, t, p, k) {
  let v = p.stats[k] * fitMul(p, roleOf(p)) * D.formOf(p.form).mul;
  const stF = 0.78 + 0.22 * clamp(p.st, 0, 100) / 100;
  v *= stF;
  const min = m.minute;
  if (p.specials.includes("late") && m.period >= 2 && min >= 75) v += 6;
  if (p.specials.includes("early") && m.period === 1 && min <= 15) v += 6;
  if (p.specials.includes("sub") && p.inAt > 0) v += 5;
  const diff = t.score - m.t[other(t.side)].score;
  if (p.specials.includes("comeback") && diff < 0) v += 5;
  if (p.specials.includes("clutch") && Math.abs(diff) <= 1 && (min >= 75 || m.period >= 3)) v += 6;
  if (k === "men") { const cap = t.byId[t.kick.captain]; if (cap && cap.onPitch && cap.specials.includes("capt") && cap !== p) v += 4; v += t.mood; }
  if (k === "def") { const gk = gkOf(t); if (gk && gk.specials.includes("cmd")) v += 2; }
  return v;
}
const has = (p, k) => p && p.specials.includes(k);

function pickAtk(m, t, z, notP) {
  const w = ZONE_ATK[z];
  const tac = D.TACTICS[t.tactic];
  return wpick(m.r, onPitch(t).filter((p) => p !== notP && !p.injured), (p) => {
    let v = w[roleOf(p)] || 0;
    if (z >= 2 && (xOf(p) === 0 || xOf(p) === 4)) v *= 0.6 + tac.side;
    return v;
  });
}
function pickDef(m, t, z, vsP) {
  const w = ZONE_DEF[z];
  return wpick(m.r, onPitch(t).filter((p) => roleOf(p) !== "GK" && !p.injured), (p) => {
    let v = w[roleOf(p)] || 0.05;
    if (vsP && (xOf(vsP) === 0 || xOf(vsP) === 4) && xOf(p) === 4 - xOf(vsP)) v *= 2.2;
    return v;
  });
}
/* 勝負：攻め a と守り d の差で成功の確率がずれる */
function duel(m, base, a, d, scale = 55) { return m.r() < clamp(base + (a - d) / (scale * 1.5), 0.04, 0.97); }

const B = (kind, o = {}) => ({ kind, ...o });

/* ===== 時間の区切り ===== */
function periodLen(m) { return m.period <= 2 ? D.HALF : D.ET_HALF; }
function periodStart(m) { return [0, 0, 45, 90, 105][m.period] ?? 120; }

/* 1場面を進めて返す。{ side, beats[], minute, kind } */
export function nextScene(m) {
  if (m.done) return null;
  if (m.need) return null;
  const r = m.r;
  if (m.phase === "pre" || m.phase === "break") {
    return startPeriod(m);
  }
  if (m.phase === "pk") return pkStep(m);
  const end = periodStart(m) + periodLen(m);
  if (m.minute >= end + m.added) return endPeriod(m);
  m.scenes++;
  const evBefore = m.events.length;
  const sc = playGeo(m, GEO);
  // 時間を進める
  const dur = clamp(1.1 + sc.steps * 0.34 + r() * 0.9, 1, 5);
  const startMin = m.minute;
  m.minute = Math.min(m.minute + dur, end + m.added + 0.01);
  sc.minute = Math.floor(startMin) + 1;
  // 点の時間は、場面のあとの時計にそろえる
  for (const ev of m.events.slice(evBefore)) { ev.min = Math.max(ev.min, Math.floor(m.minute)); ev.minText = minuteText(m, ev.min); }
  // ボールを持った時間
  m.t[sc.side].st.poss += dur * (0.55 + sc.steps * 0.08);
  m.t[other(sc.side)].st.poss += dur * 0.25;
  // 体力
  tire(m, dur);
  // アディショナルタイムを決める
  if (!m.addedSet && m.minute >= end - 1) { m.addedSet = true; m.added = m.period === 1 ? ri(r, 1, 3) : m.period === 2 ? ri(r, 3, 6) : ri(r, 0, 2); sc.beats.push(B("added", { n: m.added })); }
  // 相手（AI）の采配
  for (const s of ["H", "A"]) if (m.t[s].ai) aiManage(m, s, sc);
  // 解説
  maybeCommentary(m, sc);
  return sc;
}

function startPeriod(m) {
  m.period++;
  m.phase = "play";
  m.minute = periodStart(m);
  m.added = 0; m.addedSet = false;
  const side = m.period % 2 === 1 ? m.kickoffSide : other(m.kickoffSide);
  m.next = { side, z: 1, how: "kickoff" };
  if (m.period >= 3) for (const s of ["H", "A"]) if (!m.t[s].etSub) { m.t[s].etSub = true; m.t[s].maxSubs += 1; }
  return { side, kind: "period", beats: [B("periodStart", { period: m.period, side })], minute: m.minute };
}
function endPeriod(m) {
  const H = m.t.H, A = m.t.A;
  const sc = { side: null, kind: "period", beats: [], minute: periodStart(m) + periodLen(m) };
  if (m.period === 1 || m.period === 3) {
    sc.beats.push(B("periodEnd", { period: m.period }));
    m.phase = "break";
    return sc;
  }
  if (H.score !== A.score || m.period === 4) {
    if (H.score !== A.score) { sc.beats.push(B("fullTime", { period: m.period })); finish(m, H.score > A.score ? "H" : "A"); return sc; }
    sc.beats.push(B("periodEnd", { period: m.period, toPk: true }));
    m.phase = "pk"; m.period = 5;
    m.pkRound = { n: 0, order: { H: pkOrder(H), A: pkOrder(A) }, kicks: { H: [], A: [] }, turn: m.kickoffSide };
    return sc;
  }
  sc.beats.push(B("periodEnd", { period: m.period, toEt: true }));
  m.phase = "break";
  return sc;
}
function finish(m, w) { m.done = true; m.winner = w; m.phase = "done"; finalizeRatings(m); }

/* ===== 1つの攻め ===== */
function playPossession(m) {
  const r = m.r;
  const n = m.next || { side: "H", z: 1, how: "kickoff" };
  const side = n.side;
  const t = m.t[side], o = m.t[other(side)];
  const tac = D.TACTICS[t.tactic], otac = D.TACTICS[o.tactic];
  const tiltA = D.FORMATION_TILT[t.formation], tiltD = D.FORMATION_TILT[o.formation];
  const sc = { side, kind: "play", beats: [], steps: 0 };
  const bt = (k, x) => { sc.beats.push(B(k, x)); return sc.beats[sc.beats.length - 1]; };
  let z = n.z;
  let holder = null;
  // 始まり方
  if (n.how === "kickoff") { holder = pickAtk(m, t, 2); z = 1; bt("kickoff", { p: holder, after: n.after }); }
  else if (n.how === "goalkick") { holder = gkOf(t); z = 0; bt("goalkick", { p: holder }); }
  else if (n.how === "throw") { holder = pickAtk(m, t, z); bt("throw", { p: holder, z }); if (z >= 3 && t.players.some((p) => p.onPitch && has(p, "throw") && roleOf(p) === "SB")) { const th = onPitch(t).find((p) => has(p, "throw") && roleOf(p) === "SB"); bt("special", { p: th, key: "throw" }); return setPiece(m, sc, t, o, "throwbox", th); } }
  else if (n.how === "win") { holder = n.p && n.p.onPitch ? n.p : pickAtk(m, t, z); bt("win", { p: holder, z, from: n.from, counter: n.counter }); }
  else if (n.how === "freekick") { holder = pickAtk(m, t, z); bt("restart", { p: holder, z }); }
  else if (n.how === "gkhold") { holder = gkOf(t); z = 0; bt("gkhold", { p: holder }); }
  else { holder = pickAtk(m, t, z); bt("start", { p: holder, z }); }
  if (!holder) holder = pickAtk(m, t, z);

  // 1場面で何回ボールを動かすか（つなぐほど長い）
  const maxSteps = clamp(4 + Math.round(-tac.tempo * 1.2) + ri(r, -1, 3), 2, 9);
  let counter = n.counter || false;
  let lastPasser = null;
  for (let step = 0; step < maxSteps + 3; step++) {
    sc.steps++;
    const def = pickDef(m, o, z, holder);
    const power = (k) => eff(m, t, holder, k);
    const dpow = (k) => (def ? eff(m, o, def, k) : 40);
    const atkTilt = (tac.atk + tiltA.atk) * 0.01, defTilt = (otac.def + tiltD.def) * 0.01;
    // ゴール前ならシュートへ
    if (z === 4) {
      const roll = r();
      if (roll < 0.72 || step >= maxSteps + 1) return shoot(m, sc, t, o, holder, counter ? "oneone" : "box", lastPasser);
      if (roll < 0.86) { // 最後のパス
        const q = pickAtk(m, t, 4, holder);
        if (duel(m, 0.58 + atkTilt - defTilt, power("pas") + power("iq") * 0.5, dpow("def") + dpow("iq") * 0.5, 70)) { bt("pass", { p: holder, q, z, z2: 4, k: "square" }); lastPasser = holder; holder = q; return shoot(m, sc, t, o, holder, "close", lastPasser); }
        bt("pass", { p: holder, q, d: def, z, z2: 4, k: "square", fail: true });
        return defWin(m, sc, t, o, def, z, "block");
      }
      // ドリブルで持ちこむ
      const ok = duel(m, 0.45, power("drb") + power("spd") * 0.4, dpow("def") + dpow("spd") * 0.4, 55);
      if (ok) { bt("dribble", { p: holder, d: def, z, ok: true, box: true }); return shoot(m, sc, t, o, holder, "close", null); }
      return foulOrTackle(m, sc, t, o, holder, def, z);
    }
    // 何をするか
    const role = roleOf(holder);
    const wide = xOf(holder) === 0 || xOf(holder) === 4;
    let act;
    const v = r();
    if (z === 0) act = v < 0.12 + tac.long ? "long" : "pass";
    else if (z === 1) act = v < tac.long * 0.9 ? "long" : v < 0.72 ? "pass" : v < 0.86 ? "side" : "dribble";
    else if (z === 2) act = v < 0.5 + tac.tempo * 0.03 ? "pass" : v < 0.6 ? "side" : v < 0.66 - tac.tempo * 0.03 ? "back" : v < 0.8 ? "dribble" : v < 0.97 ? "thru" : "pass"; // 中盤からは遠すぎるので、シュートは打たない
    else { // z === 3
      const crossW = wide || role === "SB" || role === "WG" ? 0.2 + tac.side * 0.35 : 0.04 + tac.side * 0.1;
      act = v < crossW ? "cross" : v < crossW + 0.19 ? "thru" : v < crossW + 0.4 ? "dribble" : v < crossW + 0.56 ? "longshot" : v < crossW + 0.76 ? "pass" : "side";
    }
    if (step >= maxSteps && z >= 2 && act !== "cross") act = z === 3 ? (r() < 0.5 ? "cross" : "longshot") : "thru";
    if (step >= maxSteps + 2) act = z >= 3 ? "longshot" : z === 2 ? "thru" : "long";

    if (act === "pass" || act === "side" || act === "back") {
      // 中盤での小さなファウル（流れを止める）
      if (def && z >= 1 && r() < 0.06 + (otac.press - 0.5) * 0.05) return foul(m, sc, t, o, holder, def, z);
      const z2 = act === "pass" ? Math.min(z + 1, 3) : act === "back" ? Math.max(z - 1, 0) : z;
      const q = pickAtk(m, t, z2, holder);
      const base = [0.95, 0.91, 0.84, 0.76][z] + (act === "pass" ? 0 : 0.06) + atkTilt - defTilt * 0.6 - (otac.press - 0.5) * 0.08;
      const ok = duel(m, base, power("pas") + power("iq") * 0.5 + (has(holder, "keep") ? 8 : 0), dpow("def") + dpow("iq") * 0.5 + (has(def, "intercept") ? 10 : 0), 80);
      if (ok) {
        bt("pass", { p: holder, q, z, z2, k: act === "pass" ? (z2 > z ? "forward" : "short") : act });
        if (z2 === 3 && z === 2 && has(holder, "keep") && r() < 0.25) bt("special", { p: holder, key: "keep" });
        lastPasser = holder; holder = q; z = z2; continue;
      }
      if (r() < 0.1) { bt("pass", { p: holder, q, z, z2, k: act, out: true }); return outOfPlay(m, sc, t, o, z, "throw"); }
      bt("pass", { p: holder, q, d: def, z, z2, k: act, fail: true });
      if (has(def, "intercept") && r() < 0.5) bt("special", { p: def, key: "intercept" });
      return defWin(m, sc, t, o, def, z, "intercept");
    }
    if (act === "long") {
      const z2 = r() < 0.5 ? 2 : 3;
      const q = pickAtk(m, t, z2, holder);
      const dd = pickDef(m, o, z2, q);
      const win = duel(m, 0.42 + atkTilt, eff(m, t, q, "hed") + eff(m, t, q, "phy") * 0.6, eff(m, o, dd, "hed") + eff(m, o, dd, "phy") * 0.6 + (has(dd, "air") ? 10 : 0), 60);
      bt("long", { p: holder, q, d: dd, z, z2, ok: win });
      if (win) { lastPasser = holder; holder = q; z = z2; counter = counter || z2 === 3; continue; }
      if (has(dd, "air") && r() < 0.5) bt("special", { p: dd, key: "air" });
      return defWin(m, sc, t, o, dd, z2, "header");
    }
    if (act === "dribble") {
      const bonus = (has(holder, "winger") && wide ? 10 : 0);
      const ok = duel(m, 0.55 + atkTilt - defTilt * 0.5, power("drb") + power("spd") * 0.5 + bonus, dpow("def") + dpow("spd") * 0.5 + (has(def, "slide") ? 6 : 0), 55);
      if (ok) {
        if (bonus && r() < 0.5) bt("special", { p: holder, key: "winger" });
        const z2 = Math.min(z + 1, 4);
        bt("dribble", { p: holder, d: def, z, z2, ok: true });
        // 抜いたあとカバーが入る
        const cov = onPitch(o).find((p) => has(p, "cover") && p !== def && roleOf(p) !== "GK");
        if (z2 >= 3 && cov && r() < 0.3) { bt("special", { p: cov, key: "cover" }); bt("cover", { d: cov, p: holder }); return defWin(m, sc, t, o, cov, z2, "tackle-done"); }
        z = z2; continue;
      }
      return foulOrTackle(m, sc, t, o, holder, def, z);
    }
    if (act === "thru") {
      const q = pickAtk(m, t, 4, holder);
      const sp = has(holder, "thru") ? 12 : 0;
      const roll = r();
      if (roll < 0.12) { bt("thru", { p: holder, q, z, offside: true }); t.st.offside++; m.next = { side: o.side, z: 1, how: "freekick" }; return sc; }
      const ok = duel(m, 0.36 + atkTilt - defTilt * 0.5 + (counter ? 0.12 : 0), power("pas") + power("iq") + sp, dpow("def") + dpow("iq") + (has(def, "intercept") ? 8 : 0), 70);
      bt("thru", { p: holder, q, z, ok, d: def });
      if (ok) {
        if (sp && r() < 0.7) bt("special", { p: holder, key: "thru" });
        lastPasser = holder; holder = q; z = 4;
        // 抜け出した（キーパーと1対1）
        if (r() < 0.45 + (counter ? 0.15 : 0)) return shoot(m, sc, t, o, holder, "oneone", lastPasser);
        continue;
      }
      return defWin(m, sc, t, o, def, z, "intercept");
    }
    if (act === "cross") return cross(m, sc, t, o, holder, def);
    if (act === "longshot") return shoot(m, sc, t, o, holder, "long", null);
  }
  return shoot(m, sc, t, o, holder, "long", null);
}

function cross(m, sc, t, o, p, def, fromSet) {
  const r = m.r;
  const bt = (k, x) => sc.beats.push(B(k, x));
  const q = wpick(r, onPitch(t).filter((x) => x !== p && roleOf(x) !== "GK"), (x) => ({ FW: 6, AM: 2, WG: 2, CB: fromSet ? 4 : 0.2, DM: fromSet ? 1.5 : 0.5, SB: 0.3 })[roleOf(x)] * (1 + eff(m, t, x, "hed") / 80) * (fromSet && has(x, "target") ? 2 : 1));
  const dd = pickDef(m, o, 4, q);
  const sp = has(p, "cross") || (fromSet && has(p, "ck"));
  const good = duel(m, 0.55, eff(m, t, p, "pas") + (sp ? 12 : 0), def ? eff(m, o, def, "def") : 45, 70);
  if (!fromSet) { if (!good) { bt("cross", { p, q, d: def, ok: false, blocked: true }); return r() < 0.6 ? corner(m, sc, t, o, def) : defWin(m, sc, t, o, def, 3, "block"); } }
  bt("cross", { p, q, ok: true, set: fromSet });
  if (sp && r() < 0.6) bt("special", { p, key: fromSet ? "ck" : "cross" });
  const gk = gkOf(o);
  // キーパーが出てくる
  if (gk && duel(m, fromSet ? 0.16 : 0.22, eff(m, o, gk, "hed") + eff(m, o, gk, "def") * 0.5, 80, 90)) { bt("gkclaim", { gk, punch: m.r() < 0.4 }); m.next = { side: o.side, z: 0, how: "gkhold" }; o.st.saves += 0; return sc; }
  const air = eff(m, t, q, "hed") + eff(m, t, q, "phy") * 0.5 + (has(q, "target") && fromSet ? 10 : 0) + (has(q, "head") ? 6 : 0) + (sp ? 6 : 0);
  const dair = eff(m, o, dd, "hed") + eff(m, o, dd, "phy") * 0.5 + (has(dd, "air") ? 10 : 0);
  const won = duel(m, fromSet ? 0.38 : 0.45, air, dair, 50);
  if (!won) {
    bt("headclear", { d: dd, q });
    if (has(dd, "air") && r() < 0.5) bt("special", { p: dd, key: "air" });
    if (r() < 0.4) return corner(m, sc, t, o, dd);
    return defWin(m, sc, t, o, dd, 4, "header");
  }
  if (fromSet && has(q, "target") && r() < 0.6) bt("special", { p: q, key: "target" });
  return shoot(m, sc, t, o, q, "head", p);
}

function corner(m, sc, t, o, by) {
  t.st.corners++;
  sc.beats.push(B("cornerWon", { d: by }));
  const taker = t.byId[t.kick.ck] && t.byId[t.kick.ck].onPitch ? t.byId[t.kick.ck] : pickAtk(m, t, 3);
  sc.beats.push(B("corner", { p: taker }));
  if (m.r() < 0.18) { // ショートコーナー
    const q = pickAtk(m, t, 3, taker);
    sc.beats.push(B("pass", { p: taker, q, z: 3, z2: 3, k: "short" }));
    return cross(m, sc, t, o, q, pickDef(m, o, 3, q), false);
  }
  return cross(m, sc, t, o, taker, null, true);
}
function setPiece(m, sc, t, o, kind, taker) {
  if (kind === "throwbox") return cross(m, sc, t, o, taker, null, true);
  return sc;
}

function outOfPlay(m, sc, t, o, z, kind) {
  if (kind === "throw") { m.next = { side: o.side, z: 4 - z, how: "throw" }; return sc; }
  m.next = { side: o.side, z: 0, how: "goalkick" };
  return sc;
}
/* 守る側が奪った */
function defWin(m, sc, t, o, d, z, how) {
  const r = m.r;
  const zz = clamp(4 - z, 0, 3);
  if (how === "tackle" || how === "intercept" || how === "header" || how === "block") {
    if (how !== "intercept" && how !== "header" && how !== "block") sc.beats.push(B("tackle", { d, z }));
    // クリアで外に出す
    if (zz === 0 && r() < 0.35) { sc.beats.push(B("clear", { d, out: true })); m.next = { side: t.side, z: 3, how: "throw" }; return sc; }
  }
  const counter = (has(d, "counter") || D.TACTICS[o.tactic].tempo >= 2 || o.tactic === "guard") && zz >= 1 && r() < 0.5;
  if (counter && has(d, "counter")) sc.beats.push(B("special", { p: d, key: "counter" }));
  m.next = { side: o.side, z: counter ? Math.min(zz + 1, 3) : zz, how: "win", p: d, from: how, counter };
  return sc;
}
function foulOrTackle(m, sc, t, o, p, d, z) {
  const r = m.r;
  const fp = 0.38 + (has(p, "draw") ? 0.18 : 0) - (has(d, "slide") ? 0.12 : 0) - (has(d, "fair") ? 0.08 : 0) + (z >= 3 ? 0.05 : 0);
  if (r() < fp) return foul(m, sc, t, o, p, d, z);
  sc.beats.push(B("dribble", { p, d, z, ok: false }));
  if (has(d, "slide") && r() < 0.5) sc.beats.push(B("special", { p: d, key: "slide" }));
  maybeInjury(m, sc, t, p, 0.006);
  return defWin(m, sc, t, o, d, z, "tackle-done");
}
function foul(m, sc, t, o, p, d, z) {
  const r = m.r;
  o.st.fouls++;
  const box = z === 4 && r() < 0.5;
  sc.beats.push(B("foul", { p, d, z, box }));
  if (has(p, "draw") && r() < 0.6) sc.beats.push(B("special", { p, key: "draw" }));
  // カード
  let yp = 0.24 + (z >= 3 ? 0.05 : 0) - (has(d, "fair") ? 0.1 : 0);
  let carded = false;
  if (r() < 0.012 && !has(d, "fair")) { giveCard(m, sc, o, d, "red"); carded = true; }
  else if (r() < yp) { giveCard(m, sc, o, d, "yellow"); carded = true; }
  // カードが出なかったときだけ「フェアプレー」の札（ファウルの文につく）
  if (!carded && has(d, "fair") && r() < 0.3) { const fb = sc.beats.findIndex((x) => x.kind === "foul" && x.d === d); sc.beats.splice(fb + 1, 0, B("special", { p: d, key: "fair" })); }
  maybeInjury(m, sc, t, p, 0.025);
  if (box) {
    // VAR
    if (r() < 0.12) { const cancel = r() < 0.35; sc.beats.push(B("var", { what: "pk", cancel })); if (cancel) { m.next = { side: t.side, z: 3, how: "freekick" }; return sc; } }
    return penalty(m, sc, t, o);
  }
  if (z >= 3) {
    const taker = t.byId[t.kick.fk] && t.byId[t.kick.fk].onPitch ? t.byId[t.kick.fk] : pickAtk(m, t, 3);
    if (r() < 0.45) { sc.beats.push(B("fk", { p: taker, direct: true })); return shoot(m, sc, t, o, taker, "fk", null); }
    sc.beats.push(B("fk", { p: taker, direct: false }));
    return cross(m, sc, t, o, taker, null, true);
  }
  m.next = { side: t.side, z, how: "freekick" };
  return sc;
}
function giveCard(m, sc, team, p, color) {
  if (color === "yellow") {
    p.yellow++; team.st.yellow++;
    if (p.yellow >= 2) { sc.beats.push(B("card", { p, color: "second" })); team.st.red++; sendOff(m, team, p); return; }
    sc.beats.push(B("card", { p, color: "yellow" })); p.rt -= 0.3; return;
  }
  team.st.red++;
  sc.beats.push(B("card", { p, color: "red" }));
  sendOff(m, team, p);
}
function sendOff(m, team, p) {
  p.red = true; p.onPitch = false; p.outAt = m.minute; p.rt -= 1.5;
  if (roleOf(p) === "GK") {
    // 代わりのキーパーが要る
    if (team.ai) aiGkReplace(m, team); else m.need = { side: team.side, reason: "gk", pid: p.id };
  }
  team.mood -= 2;
}
function maybeInjury(m, sc, t, p, base) {
  if (!p || !p.onPitch) return;
  const pr = base * (has(p, "tough") ? 0.4 : 1) * (1.3 - p.st / 200);
  if (m.r() < pr) {
    p.injured = true;
    sc.beats.push(B("injury", { p }));
    if (t.ai) aiInjury(m, t, p); else m.need = { side: t.side, reason: "injury", pid: p.id };
  }
}

function penalty(m, sc, t, o) {
  const taker = t.byId[t.kick.pk] && t.byId[t.kick.pk].onPitch ? t.byId[t.kick.pk] : [...onPitch(t)].sort((a, b) => b.stats.sht - a.stats.sht)[0];
  sc.beats.push(B("pk", { p: taker }));
  return shoot(m, sc, t, o, taker, "pk", null);
}

/* シュート */
const XG = { long: 0.17, box: 0.47, close: 0.7, oneone: 0.78, head: 0.5, fk: 0.18, pk: 0.78, rebound: 0.72 };
function shoot(m, sc, t, o, p, kind, assist) {
  const r = m.r;
  const bt = (k, x) => sc.beats.push(B(k, x));
  t.st.shots++; p.sh++;
  const gk = gkOf(o);
  const sk = kind === "head" ? eff(m, t, p, "hed") : eff(m, t, p, "sht");
  const gkv = gk ? eff(m, o, gk, kind === "oneone" ? "drb" : kind === "head" ? "hed" : "sht") : 20;
  let xg = XG[kind] * Math.exp((sk - gkv) / 48);
  if (kind === "pk") xg = clamp(0.78 + (eff(m, t, p, "men") - 65) / 300 + (has(p, "pkm") ? 0.08 : 0) - (has(gk, "pkstop") ? 0.1 : 0), 0.55, 0.93);
  let spUsed = null;
  if (kind === "long" && has(p, "long")) { xg *= 1.7; spUsed = "long"; }
  if (kind === "oneone" && has(p, "oneone")) { xg *= 1.35; spUsed = "oneone"; }
  if (kind === "head" && has(p, "head")) { xg *= 1.4; spUsed = "head"; }
  if (kind === "fk" && has(p, "fk")) { xg *= 1.9; spUsed = "fk"; }
  if (kind === "pk" && has(p, "pkm")) spUsed = "pkm";
  if (kind === "fk") xg = Math.min(xg, 0.22);
  // 守りの「体を張る」
  const blockers = onPitch(o).filter((x) => roleOf(x) !== "GK");
  const blocker = kind === "pk" || kind === "fk" || kind === "oneone" ? null : wpick(r, blockers, (x) => ({ CB: 4, DM: 2, SB: 1.5 })[roleOf(x)] || 0.2);
  const blockP = blocker ? (kind === "long" ? 0.28 : 0.18) * (has(blocker, "block") ? 1.6 : 1) : 0;
  bt("shot", { p, k: kind, sp: spUsed });
  if (spUsed && r() < 0.85) bt("special", { p, key: spUsed });
  if (r() < blockP) {
    if (has(blocker, "block")) bt("special", { p: blocker, key: "block" });
    bt("blocked", { d: blocker, p });
    if (r() < 0.55) return corner(m, sc, t, o, blocker);
    return defWin(m, sc, t, o, blocker, 4, "block");
  }
  const goalRoll = r() < xg / (1 - blockP * 0.8);
  if (goalRoll) {
    // スーパーセーブ
    if (gk && has(gk, "super") && kind !== "pk" && r() < 0.18) { bt("special", { p: gk, key: "super" }); return saved(m, sc, t, o, p, gk, kind, true); }
    return goal(m, sc, t, o, p, assist, kind);
  }
  // 外れたか、止めたか
  const onT = kind === "pk" ? 0.55 : kind === "long" ? 0.32 : kind === "head" ? 0.38 : 0.42;
  if (r() < onT && gk) {
    if (kind === "pk" && has(gk, "pkstop")) bt("special", { p: gk, key: "pkstop" });
    return saved(m, sc, t, o, p, gk, kind, false);
  }
  const post = r() < 0.08;
  bt("miss", { p, k: kind, post });
  if (kind === "pk") p.rt -= 0.6;
  m.next = { side: o.side, z: 0, how: "goalkick" };
  return sc;
}
function saved(m, sc, t, o, p, gk, kind, sup) {
  const r = m.r;
  t.st.sot++; p.sot++; o.st.saves++; gk.rt += sup ? 0.6 : 0.3;
  const hold = r() < 0.48 && !sup;
  sc.beats.push(B("save", { gk, p, k: kind, hold, sup }));
  if (hold) { m.next = { side: o.side, z: 0, how: "gkhold" }; return sc; }
  const v = r();
  if (v < 0.38 && kind !== "pk") return corner(m, sc, t, o, gk);
  if (v < 0.52 || kind === "pk") {
    // こぼれ球
    const f = wpick(r, onPitch(t).filter((x) => roleOf(x) !== "GK"), (x) => ({ FW: 4, AM: 2, WG: 2 })[roleOf(x)] * (has(x, "fox") ? 3 : 1) || 0.3);
    const d = pickDef(m, o, 4, f);
    const win = duel(m, 0.38, eff(m, t, f, "spd") + eff(m, t, f, "iq") + (has(f, "fox") ? 15 : 0), eff(m, o, d, "spd") + eff(m, o, d, "iq"), 60);
    if (win) { sc.beats.push(B("rebound", { p: f })); if (has(f, "fox")) sc.beats.push(B("special", { p: f, key: "fox" })); return shoot(m, sc, t, o, f, "rebound", null); }
    sc.beats.push(B("clear", { d }));
    m.next = { side: o.side, z: 1, how: "win", p: d, from: "clear" };
    return sc;
  }
  m.next = { side: o.side, z: 0, how: "gkhold" };
  return sc;
}
function goal(m, sc, t, o, p, assist, kind) {
  const r = m.r;
  t.st.sot++; p.sot++;
  // VAR
  if (r() < 0.06 && kind !== "pk") {
    sc.beats.push(B("goalPending", { p, k: kind }));
    const cancel = r() < 0.4;
    sc.beats.push(B("var", { what: "goal", cancel }));
    if (cancel) { t.st.offside++; m.next = { side: o.side, z: 1, how: "freekick" }; return sc; }
  }
  t.score++; p.g++; p.rt += 1.0;
  if (assist && assist !== p) { assist.a++; assist.rt += 0.6; }
  const gk = gkOf(o); if (gk) gk.rt -= 0.3;
  const ev = { type: "goal", side: t.side, pid: p.id, aid: assist && assist !== p ? assist.id : null, min: Math.floor(m.minute) + 1, period: m.period, kind, score: [m.t.H.score, m.t.A.score] };
  ev.minText = minuteText(m, ev.min);
  m.events.push(ev);
  sc.beats.push(B("goal", { p, a: assist && assist !== p ? assist : null, k: kind, side: t.side, score: [m.t.H.score, m.t.A.score] }));
  sc.goal = true;
  // 取られた側の気持ち
  const mood = onPitch(o).some((x) => has(x, "mood"));
  o.mood = mood ? o.mood : o.mood - 2;
  if (mood) sc.beats.push(B("special", { p: onPitch(o).find((x) => has(x, "mood")), key: "mood" }));
  t.mood = Math.min(t.mood + 1, 3);
  m.next = { side: o.side, z: 1, how: "kickoff", after: "goal" };
  return sc;
}

/* 場所を持って動く試合の仕組み（engine.js）に渡す道具 */
const GEO = {
  B: (kind, o) => B(kind, o),
  eff: (m, t, p, k) => eff(m, t, p, k),
  giveCard: (m, sc, team, p, color) => giveCard(m, sc, team, p, color),
  maybeInjury: (m, sc, t, p, base) => maybeInjury(m, sc, t, p, base),
  scoreGoal: (m, sc, t, o, p, assist, kind) => goal(m, sc, t, o, p, assist, kind),
};

function tire(m, dur) {
  for (const s of ["H", "A"]) {
    const t = m.t[s];
    const tac = D.TACTICS[t.tactic];
    for (const p of onPitch(t)) {
      const role = roleOf(p);
      const work = role === "GK" ? 0.25 : role === "CB" ? 0.8 : 1.0;
      const loss = dur * 0.48 * tac.tire * work * (1.18 - p.stats.sta / 220) * (has(p, "iron") ? 0.65 : 1);
      p.st = Math.max(0, p.st - loss);
    }
    // 気持ちは少しずつ戻る
    if (t.mood < 0) t.mood = Math.min(0, t.mood + dur * 0.08);
    if (t.mood > 0) t.mood = Math.max(0, t.mood - dur * 0.05);
  }
}

/* ===== 監督の操作 ===== */
export function canSub(m, side) { const t = m.t[side]; return t.subs < t.maxSubs; }
export function benchList(m, side) { const t = m.t[side]; return t.bench.map((id) => t.byId[id]).filter((p) => p && !p.played); }
export function substitute(m, side, outId, inId) {
  const t = m.t[side];
  const pOut = t.byId[outId], pIn = t.byId[inId];
  if (!pOut || !pIn || !pOut.onPitch || pIn.played || !t.bench.includes(inId) || t.subs >= t.maxSubs) return { ok: false };
  pOut.onPitch = false; pOut.outAt = m.minute;
  pIn.onPitch = true; pIn.played = true; pIn.inAt = Math.max(1, Math.floor(m.minute)); pIn.slot = pOut.slot; pIn.st = 100;
  t.subs++;
  const ev = { type: "sub", side, out: outId, in: inId, min: Math.floor(m.minute) + 1 };
  ev.minText = minuteText(m, ev.min);
  m.events.push(ev);
  if (m.need && m.need.side === side && m.need.pid === outId) m.need = null;
  if (m.need && m.need.reason === "gk" && m.need.side === side && pIn.pos === "GK") { pIn.slot = "GK:2"; m.need = null; reassign(t); }
  return { ok: true, beat: B("sub", { side, out: pOut, in: pIn, min: ev.min }) };
}
/* 交代しない（ケガ人は外れて10人に） */
export function declineNeed(m) {
  if (!m.need) return;
  const t = m.t[m.need.side];
  const p = t.byId[m.need.pid];
  if (m.need.reason === "injury" && p) { p.onPitch = false; p.outAt = m.minute; }
  if (m.need.reason === "gk") {
    // フィールドの選手がキーパーをする
    const c = [...onPitch(t)].sort((a, b) => b.stats.hed - a.stats.hed)[0];
    if (c) c.slot = "GK:2";
  }
  m.need = null;
}
export function setTactic(m, side, key) { if (D.TACTICS[key]) m.t[side].tactic = key; }
export function setFormation(m, side, key) { if (!D.FORMATIONS[key]) return; const t = m.t[side]; t.formation = key; reassign(t); }
function reassign(t) {
  const on = onPitch(t);
  const slots = assignSlots(on, t.formation);
  for (const s of slots) t.byId[s.pid].slot = s.slot;
}
export function setKick(m, side, key, pid) { m.t[side].kick[key] = pid; }

/* ===== 相手（AI）の采配 ===== */
function aiInjury(m, t, p) {
  if (t.subs < t.maxSubs) {
    const c = aiBestSub(t, roleOf(p));
    if (c) { const res = substitute(m, t.side, p.id, c.id); if (res.ok) { m.pendingBeats = m.pendingBeats || []; m.pendingBeats.push(res.beat); return; } }
  }
  p.onPitch = false; p.outAt = m.minute;
}
function aiGkReplace(m, t) {
  const gk = benchList(m, t.side).find((p) => p.pos === "GK");
  if (gk && t.subs < t.maxSubs) {
    const victim = [...onPitch(t)].filter((p) => roleOf(p) !== "GK").sort((a, b) => ({ FW: 0, WG: 1, AM: 2 }[roleOf(a)] ?? 5) - ({ FW: 0, WG: 1, AM: 2 }[roleOf(b)] ?? 5))[0];
    if (victim) { const res = substitute(m, t.side, victim.id, gk.id); gk.slot = "GK:2"; reassign(t); if (res.ok) { m.pendingBeats = m.pendingBeats || []; m.pendingBeats.push(res.beat); } return; }
  }
  const c = [...onPitch(t)].sort((a, b) => b.stats.hed - a.stats.hed)[0];
  if (c) c.slot = "GK:2";
}
function aiBestSub(t, role) {
  const list = t.bench.map((id) => t.byId[id]).filter((p) => p && !p.played && p.pos !== "GK");
  return list.sort((a, b) => roleValue(b, role) - roleValue(a, role))[0] || null;
}
function aiManage(m, side, sc) {
  const t = m.t[side];
  const diff = t.score - m.t[other(side)].score;
  if (m.pendingBeats && m.pendingBeats.length) { sc.beats.push(...m.pendingBeats); m.pendingBeats = []; }
  const min = m.minute;
  // 作戦
  if (m.period >= 2 && min >= 70 && diff < 0 && t.tactic !== "fast" && !t.aiPushed) { t.aiPushed = true; t.tactic = "fast"; sc.beats.push(B("tacticChange", { side, key: "fast" })); }
  if (m.period >= 2 && min >= 80 && diff === 1 && t.tactic !== "guard" && !t.aiParked) { t.aiParked = true; t.tactic = "guard"; sc.beats.push(B("tacticChange", { side, key: "guard" })); }
  // 交代
  if (t.subs >= t.maxSubs || m.period < 2 && !(m.period >= 3)) return;
  const plan = m.period >= 3 ? 99 : min >= 85 ? 5 : min >= 75 ? 4 : min >= 65 ? 2 : min >= 58 ? 1 : 0;
  if (t.subs >= plan) return;
  if (m.r() > 0.45) return;
  const tired = [...onPitch(t)].filter((p) => roleOf(p) !== "GK").sort((a, b) => (a.st + eff(m, t, a, a === a ? "sta" : "sta") * 0.1) - (b.st + eff(m, t, b, "sta") * 0.1))[0];
  if (!tired) return;
  let role = roleOf(tired);
  if (diff < 0 && min >= 70 && ["CB", "DM", "SB"].includes(role)) role = "FW";
  const c = aiBestSub(t, role);
  if (!c) return;
  const res = substitute(m, side, tired.id, c.id);
  if (res.ok) { sc.beats.push(res.beat); if (role !== roleOf(tired)) reassign(t); }
}

/* おまかせ（自分のチームも自動で采配するとき） */
export function autoNeed(m) {
  if (!m.need) return null;
  const t = m.t[m.need.side];
  const p = t.byId[m.need.pid];
  if (m.need.reason === "injury") {
    const c = t.subs < t.maxSubs ? aiBestSub(t, roleOf(p)) : null;
    if (c) return substitute(m, t.side, p.id, c.id);
    declineNeed(m); return { ok: true };
  }
  const gk = benchList(m, t.side).find((x) => x.pos === "GK");
  if (gk && t.subs < t.maxSubs) {
    const victim = onPitch(t).filter((x) => roleOf(x) !== "GK").sort((a, b) => a.st - b.st)[0];
    return substitute(m, t.side, victim.id, gk.id);
  }
  declineNeed(m); return { ok: true };
}

/* ===== 解説の出番 ===== */
function maybeCommentary(m, sc) {
  m.lastTalk++;
  const hasGoal = sc.beats.some((b) => b.kind === "goal");
  const want = hasGoal ? 0.75 : m.lastTalk >= 4 ? 0.7 : m.lastTalk >= 3 ? 0.35 : 0;
  if (m.r() < want) { sc.talk = true; m.lastTalk = 0; }
}

/* ===== PK戦 ===== */
function pkOrder(t) {
  const list = onPitch(t).filter((p) => roleOf(p) !== "GK");
  const first = t.byId[t.kick.pk];
  const rest = list.filter((p) => p !== first).sort((a, b) => (b.stats.sht + b.stats.men) - (a.stats.sht + a.stats.men));
  return (first && first.onPitch ? [first, ...rest] : rest).concat(onPitch(t).filter((p) => roleOf(p) === "GK"));
}
function pkStep(m) {
  const R = m.pkRound;
  const side = R.turn;
  const t = m.t[side], o = m.t[other(side)];
  const i = R.kicks[side].length;
  const order = R.order[side];
  const p = order[i % order.length];
  const gk = gkOf(o);
  let pr = clamp(0.76 + (eff(m, t, p, "men") + eff(m, t, p, "sht") - 130) / 400 + (has(p, "pkm") ? 0.07 : 0) - (has(gk, "pkstop") ? 0.09 : 0), 0.55, 0.92);
  const v = m.r();
  const res = v < pr ? "goal" : v < pr + (1 - pr) * 0.6 ? "save" : "miss";
  R.kicks[side].push(res === "goal");
  if (res === "goal") t.pk++;
  const beats = [B("pkKick", { p, gk, res, side, n: i + 1, pk: [m.t.H.pk, m.t.A.pk] })];
  if (res === "save" && has(gk, "pkstop")) beats.splice(0, 0, B("special", { p: gk, key: "pkstop" }));
  if (res === "save") gk.rt += 0.4;
  R.turn = other(side);
  // 決着
  const h = R.kicks.H, a = R.kicks.A;
  const hs = h.filter(Boolean).length, as = a.filter(Boolean).length;
  let w = null;
  if (h.length <= 5 && a.length <= 5) {
    const hl = 5 - h.length, al = 5 - a.length;
    if (hs > as + al) w = "H"; else if (as > hs + hl) w = "A";
  }
  if (!w && h.length >= 5 && h.length === a.length && hs !== as) w = hs > as ? "H" : "A";
  if (w) { beats.push(B("pkEnd", { side: w, pk: [hs, as] })); finish(m, w); }
  return { side, kind: "pk", beats, minute: 120 };
}

/* ===== 時間の書き方 ===== */
export function minuteText(m, min) {
  const p = m.period;
  const ends = [0, 45, 90, 105, 120];
  if (p >= 1 && p <= 4 && min > ends[p]) return `${ends[p]}+${min - ends[p]}分`;
  return `${min}分`;
}
export function clockText(m) {
  if (m.period === 0) return "0分";
  if (m.period === 5) return "PK戦";
  const min = Math.floor(m.minute);
  const ends = [0, 45, 90, 105, 120];
  if (m.phase === "break") return m.period === 1 ? "ハーフタイム" : m.period === 2 ? "90分" : "延長ハーフタイム";
  if (min >= ends[m.period]) return `${ends[m.period]}+${Math.min(min - ends[m.period] + 1, Math.max(m.added, 1))}分`;
  return `${min + 1}分`;
}
export function possession(m) {
  const h = m.t.H.st.poss, a = m.t.A.st.poss;
  if (h + a <= 0) return [50, 50];
  const ph = Math.round((h / (h + a)) * 100);
  return [ph, 100 - ph];
}

/* ===== 評価点 ===== */
function finalizeRatings(m) {
  for (const s of ["H", "A"]) {
    const t = m.t[s];
    const won = m.winner === s;
    const conceded = m.t[other(s)].score;
    for (const p of t.players) {
      if (!p.played) { p.rating = null; continue; }
      let v = 6.0 + p.rt + (won ? 0.3 : -0.2) + p.sot * 0.15;
      const role = roleOf(p);
      if (["GK", "CB", "SB"].includes(role) || p.pos === "GK" || p.pos === "CB") v -= Math.max(0, conceded - 1) * 0.25;
      if (conceded === 0 && ["GK", "CB", "SB", "DM"].includes(p.pos)) v += 0.4;
      v += (eff(m, t, p, p.pos === "GK" ? "sht" : "iq") - 60) / 80;
      p.rating = Math.round(clamp(v, 3.5, 10) * 10) / 10;
    }
  }
}
export function addRating(p, v) { p.rt += v; }

/* ===== 試合のあとのまとめ ===== */
export function stats(m) {
  const [ph, pa] = possession(m);
  const H = m.t.H.st, A = m.t.A.st;
  return [
    ["ボールを持った割合", `${ph}%`, `${pa}%`],
    ["シュート", H.shots, A.shots],
    ["枠内シュート", H.sot, A.sot],
    ["コーナーキック", H.corners, A.corners],
    ["ファウル", H.fouls, A.fouls],
    ["オフサイド", H.offside, A.offside],
    ["イエローカード", H.yellow, A.yellow],
    ["レッドカード", H.red, A.red],
    ["セーブ", H.saves, A.saves],
  ];
}
export function mom(m) {
  let best = null;
  for (const s of ["H", "A"]) for (const p of m.t[s].players) if (p.rating != null && (!best || p.rating > best.p.rating)) best = { p, side: s };
  return best;
}
