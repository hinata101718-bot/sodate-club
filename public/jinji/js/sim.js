/* 人事のゲームの仕組み。画面には触らない。状態（s）を受け取って、進めたり変えたりする。
   お金の単位は「万円」。時間の単位は「月」。t=0 が1年目4月。 */
import * as D from "./data.js";

/* ===== 乱数（保存できるように、状態の中に種を持つ） ===== */
export function rand(s) {
  let t = (s.seed = (s.seed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rf = (s, a, b) => a + rand(s) * (b - a);
const ri = (s, a, b) => a + Math.floor(rand(s) * (b - a + 1));
const pick = (s, arr) => arr[Math.floor(rand(s) * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = (s) => (s.nextId = (s.nextId || 1) + 1);
const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

/* ===== 日付 ===== */
export const yearOf = (t) => Math.floor(t / 12) + 1;
export const monthOf = (t) => ((t + 3) % 12) + 1;
export const dateText = (t) => `${yearOf(t)}年目 ${monthOf(t)}月`;
export function yen(man) {
  const v = Math.round(man);
  if (Math.abs(v) >= 10000) {
    const oku = v / 10000;
    return (Math.abs(oku) >= 10 ? oku.toFixed(0) : oku.toFixed(1).replace(/\.0$/, "")) + "億";
  }
  return v.toLocaleString("ja-JP") + "万";
}

/* ===== 人 ===== */
export const fullName = (p) => `${p.fam} ${p.given}`;
export const callName = (s, p) => {
  const all = [...s.people, s.boss];
  return all.some((q) => q !== p && q.fam === p.fam) ? `${p.fam}${p.given.slice(0, 1)}` : p.fam;
};
const MAINS = ["tech", "sales", "plan", "admin"];
export const topMain = (p) => Math.max(...MAINS.map((k) => p.ab[k]));
export function fairPay(p) {
  return Math.round(20 + (p.age - 22) * 0.55 + topMain(p) * 0.22 + D.ROLES[p.role || "none"].add);
}
function makeLook(s, sex) {
  return { h: sex === "f" ? pick(s, [1, 3, 3, 2, 0]) : pick(s, [0, 2, 0, 2, 4]), hc: ri(s, 0, 5), sk: ri(s, 0, 3), c: ri(s, 0, 5), g: rand(s) < 0.25 ? 1 : 0 };
}
export function makePerson(s, o = {}) {
  const sex = o.sex || (rand(s) < 0.45 ? "f" : "m");
  const grad = !!o.grad;
  const exp = grad ? false : o.exp != null ? o.exp : rand(s) < 0.6;
  const age = o.age || (grad ? ri(s, 22, 23) : exp ? ri(s, 26, 50) : ri(s, 22, 30));
  const boost = o.boost || 0;
  const L = grad ? rf(s, 12, 34) : exp ? rf(s, 30, 58) + boost : rf(s, 18, 40) + boost / 2;
  const ab = {};
  for (const a of D.ABILITIES) ab[a.key] = L + rf(s, -12, 12);
  const wish = o.wish || pickWish(s, grad);
  const d = D.deptOf(o.dept || wish);
  ab[d.main] += exp ? rf(s, 12, 26) : rf(s, 4, 12);
  ab[d.sub] += rf(s, 2, 8);
  if (exp) { ab.mgmt += (age - 25) * 0.5; ab.coach += (age - 25) * 0.4; }
  for (const k in ab) ab[k] = Math.round(clamp(ab[k], 5, 95));
  if (o.ab) Object.assign(ab, o.ab);
  const p = {
    id: uid(s), fam: o.fam || pick(s, D.FAMS), given: o.given || pick(s, sex === "f" ? D.GIVEN_F : D.GIVEN_M), sex, age,
    look: makeLook(s, sex), an: o.an != null ? o.an : ri(s, 0, 11), ab, pot: grad ? (rand(s) < 0.06 ? rf(s, 2.2, 2.6) : rf(s, 1.0, 1.9)) : rf(s, 0.7, 1.3),
    exp, grad, wish, salary: 0, dept: null, ka: null, role: "none", mot: 65, busy: 40, attach: 30, months: 0, movedAt: -99, moves: [],
    mentor: null, state: "ok", reason: null, reasonKnown: false, triedKeep: false, hist: [], isMe: false, known: 0, anKnown: false, rng: null, last: null,
  };
  p.salary = fairPay(p);
  return p;
}
function pickWish(s, grad) {
  const r = rand(s);
  if (grad) return r < 0.4 ? "dev" : r < 0.65 ? "sales" : r < 0.8 ? "plan" : r < 0.9 ? "pr" : "hr";
  if (r < 0.34) return "dev";
  if (r < 0.56) return "sales";
  return pick(s, ["plan", "pr", "acct", "ga", "labor", "strat", "legal", "hr"]);
}
const histAdd = (s, p, text) => { p.hist.push([s.t, text]); if (p.hist.length > 12) p.hist.shift(); };

/* ===== はじめる（問68） ===== */
export function newGame(company, myName, bossType, seed = Date.now() >>> 0) {
  const s = {
    v: D.VERSION, seed, nextId: 1, t: 0, company: company || "ミナトソフト", myName: myName || "高木", bossType: bossType || "ikioi",
    people: [], boss: null, depts: [{ key: "dev", kas: [] }, { key: "sales", kas: [] }, { key: "hr", kas: [] }],
    rel: {}, q: 45, C: 50, apps: [{ name: D.APP_NAMES[0], q: 45, t: 0 }], appAcc: 0, appIdx: 1,
    budget: 250, allot: 500, actions: 4, applicants: [], naitei: [], seminar: 0, adDone: false, revHist: [], payHist: [], profitHist: [],
    reports: [], pending: [], goalIdx: 0, req: null, evals: [], rank: null, overpay: 0, quitsYear: 0, joinYear: 0, revYearStart: 0,
    promises: [], lastPower: {}, lastNewC: 0, lastQ: 45, rivals: D.RIVALS.map((r) => ({ ...r })), over: false, sound: true, achieved: [],
  };
  s.boss = makePerson(s, { exp: true, age: 44, wish: "plan", sex: "m" });
  s.boss.role = "boss"; s.boss.salary = 60; s.boss.anKnown = true;
  const me = makePerson(s, { exp: true, age: 38, wish: "hr", dept: "hr", fam: s.myName, ab: { admin: 58, sales: 46, mgmt: 52, coach: 50 } });
  me.isMe = true; me.role = "bucho"; me.dept = "hr"; me.salary = 45; me.anKnown = true; me.months = 12; me.known = 12;
  s.people.push(me);
  const dev = makePerson(s, { exp: true, age: 31, wish: "dev", dept: "dev", ab: { tech: 58, wits: 52 } });
  const sal = makePerson(s, { exp: true, age: 29, wish: "sales", dept: "sales", ab: { sales: 55, grit: 50 } });
  for (const p of [dev, sal]) { p.dept = p.wish; p.months = 6; p.known = 6; p.anKnown = true; p.salary = fairPay(p); p.attach = 50; histAdd(s, p, "創業メンバー"); s.people.push(p); }
  rankUpdate(s, true);
  s.req = { from: 0, until: 5, items: [{ dept: "dev", n: 2, base: 1 }], say: D.BOSS_SAY.first, judged: false };
  s.actions = actionsMax(s);
  s.pending.push({ kind: "boss", text: D.BOSS_SAY.first, title: "社長から" });
  return s;
}

/* ===== 数える ===== */
export const staffCount = (s) => s.people.length; // 社長を除く
export const hasDept = (s, k) => s.depts.some((d) => d.key === k);
export const membersOf = (s, k) => s.people.filter((p) => p.dept === k);
export const needOf = (s, k) => D.deptOf(k).need(staffCount(s));
export function actionsMax(s) {
  let n = 4;
  for (const p of membersOf(s, "hr")) if (!p.isMe) n += clamp(Math.round(2 + p.ab.admin / 45), 2, 4);
  return n;
}
export const deptHead = (s, k) => s.people.find((p) => p.dept === k && (p.role === "bucho" || p.role === "yakuin"));
export const kaLeader = (s, ka) => s.people.find((p) => p.ka === ka && p.role === "kacho");
export const kaOf = (s, id) => { for (const d of s.depts) { const k = d.kas.find((x) => x.id === id); if (k) return k; } return null; };
/* 上司：課にいれば課長、課長なら部長、部長なら社長（null） */
export function leaderOf(s, p) {
  if (p.role === "bucho" || p.role === "yakuin") return null;
  if (p.ka && p.role !== "kacho") { const l = kaLeader(s, p.ka); if (l) return l; }
  return deptHead(s, p.dept) || null;
}
/* まとまり（課、または部の直属）。相性はこの中で効く（問37） */
export const unitOf = (p) => (p.ka ? p.ka : "d:" + p.dept);
export function unitMembers(s, u) {
  if (u.startsWith("d:")) { const k = u.slice(2); return s.people.filter((p) => p.dept === k && !p.ka); }
  return s.people.filter((p) => p.ka === u);
}
export function unitLeader(s, u) {
  if (u.startsWith("d:")) return deptHead(s, u.slice(2));
  return kaLeader(s, u) || deptHead(s, kaDept(s, u));
}
export function kaDept(s, ka) { for (const d of s.depts) if (d.kas.some((x) => x.id === ka)) return d.key; return null; }
export function unitName(s, u) { if (u.startsWith("d:")) return D.deptName(u.slice(2)); const k = kaOf(s, u); return k ? k.name : ""; }

/* ===== 相性（問37・問38・問83） ===== */
const rk = (a, b) => (a < b ? a + "-" + b : b + "-" + a);
export function relOf(s, a, b) {
  const k = rk(a.id, b.id);
  if (!s.rel[k]) s.rel[k] = { b: D.compat(a.an, b.an) * 6 + Math.round(rf(s, -5, 5)), n: 0, k: 0 };
  return s.rel[k];
}
/* 見えている相性："g" 良い・"m" ふつう・"b" 悪い・"u" まだわからない */
export function relView(s, a, b) {
  if (!a || !b) return "u";
  const r = relOf(s, a, b);
  if (r.k < 2) return "u";
  return r.n >= 6 ? "g" : r.n <= -6 ? "b" : "m";
}
/* 課のまとまり：-30〜30 */
export function cohesion(s, u, list) {
  const ms = list || unitMembers(s, u);
  const lead = unitLeader(s, u);
  const all = lead && !ms.includes(lead) ? [...ms, lead] : ms;
  if (all.length < 2) return 0;
  let sum = 0, w = 0;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const isLead = all[i] === lead || all[j] === lead;
    const ww = isLead ? 2 : 1;
    sum += relOf(s, all[i], all[j]).n * ww; w += ww;
  }
  return sum / w;
}
export function cohesionView(s, u) {
  const ms = unitMembers(s, u);
  const lead = unitLeader(s, u);
  const all = lead && !ms.includes(lead) ? [...ms, lead] : ms;
  if (all.length < 2) return "m";
  let known = 0, n = 0;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { n++; if (relOf(s, all[i], all[j]).k >= 2) known++; }
  if (known < n / 2) return "u";
  const c = cohesion(s, u);
  return c >= 4 ? "g" : c <= -4 ? "b" : "m";
}

/* ===== 成果（問39・問40・問59） ===== */
function contrib(s, p, k) {
  const d = D.deptOf(k);
  let v = p.ab[d.main] * 0.65 + p.ab[d.sub] * 0.35;
  v *= 0.6 + p.mot / 250;
  if (s.t - p.movedAt < 3) v *= 0.8;
  if (s.people.some((q) => q.mentor === p.id)) v *= 0.9;
  if (p.isMe) v *= 0.5;
  return v;
}
function unitFactor(s, u, list) {
  let f = 1 + cohesion(s, u, list) / 100;
  const lead = unitLeader(s, u);
  const n = (list || unitMembers(s, u)).length;
  if (lead) f *= 0.85 + lead.ab.mgmt / 300;
  else if (n > 4) f *= 0.9;
  return f;
}
export function deptPower(s, k, override) {
  const ppl = override || s.people;
  const units = {};
  for (const p of ppl) if (p.dept === k) (units[unitOf(p)] ||= []).push(p);
  let sum = 0;
  for (const u in units) { const f = unitFactor(s, u, units[u]); for (const p of units[u]) sum += contrib(s, p, k) * f; }
  return sum;
}
/* 部署の充足（0〜1.2）。開発・営業以外は会社全体へのおかげになる */
export function deptEff(s, k) {
  const n = membersOf(s, k).length;
  if (!n) return 0;
  const need = Math.max(1, needOf(s, k));
  return clamp(deptPower(s, k) / (need * 42), 0, 1.2);
}
export const fee = (s) => 4 * (0.5 + s.q / 100) * (1 + 0.3 * (1 - Math.exp(-(s.apps.length - 1) / 6)));
export const revenue = (s) => s.C * fee(s);
export const payroll = (s) => s.people.reduce((a, p) => a + p.salary, 0) + s.boss.salary;
export function yearRevenue(s) {
  const h = s.revHist.slice(-12);
  if (!h.length) return revenue(s) * 12;
  return (h.reduce((a, b) => a + b, 0) / h.length) * 12;
}
export function rankBoost(s) { const r = s.rank ? s.rank.mine : 9; return 1 + (9 - r) * 0.05; }

/* 異動の目安（問33・問119）：置き先の○×と、成果の増減 */
export function previewMove(s, pid, dept, ka) {
  const p = s.people.find((x) => x.id === pid);
  if (!p) return null;
  const from = p.dept;
  const moved = s.people.map((x) => (x === p ? { ...x, dept, ka: ka || null, role: roleAfterMove(s, x, dept, ka), movedAt: s.t } : x));
  const np = moved.find((x) => x.id === pid);
  const u = ka || "d:" + dept;
  const before = s.people.filter((x) => unitOf(x) === u && x !== p);
  const lead = unitLeader(s, u);
  const others = lead && !before.includes(lead) && lead !== p ? [lead, ...before] : before;
  const rels = others.slice(0, 6).map((o) => ({ id: o.id, name: callName(s, o), v: relView(s, p, o) }));
  const pct = (a, b) => (a > 0 ? Math.round(((b - a) / a) * 100) : b > 0 ? 100 : 0);
  const toP = pct(deptPower(s, dept), deptPower(s, dept, moved));
  const fromP = from === dept ? 0 : pct(deptPower(s, from), deptPower(s, from, moved));
  return { rels, to: from === dept ? toP : toP, from: fromP, fromDept: from, np };
}
function roleAfterMove(s, p, dept, ka) {
  if (p.isMe) return p.role;
  if (p.role === "kacho" && (p.dept !== dept || p.ka !== ka)) return "shunin";
  if ((p.role === "bucho" || p.role === "yakuin") && p.dept !== dept) return p.role === "yakuin" && !deptHead(s, dept) ? "yakuin" : "shunin";
  return p.role;
}

/* ===== 組織を変える ===== */
export function createDept(s, k) {
  if (hasDept(s, k)) return false;
  s.depts.push({ key: k, kas: [] });
  s.depts.sort((a, b) => D.DEPTS.findIndex((d) => d.key === a.key) - D.DEPTS.findIndex((d) => d.key === b.key));
  return true;
}
export function createKa(s, k) {
  const d = s.depts.find((x) => x.key === k);
  if (!d) return null;
  let n = 1;
  while (d.kas.some((x) => x.name === `${D.deptOf(k).name}${n}課`)) n++;
  const ka = { id: "k" + uid(s), name: `${D.deptOf(k).name}${n}課` };
  d.kas.push(ka);
  d.kas.sort((a, b) => a.name.localeCompare(b.name, "ja"));
  return ka;
}
export function removeKa(s, id) {
  for (const d of s.depts) {
    const i = d.kas.findIndex((x) => x.id === id);
    if (i >= 0) {
      for (const p of s.people) if (p.ka === id) { p.ka = null; if (p.role === "kacho") p.role = "shunin"; }
      d.kas.splice(i, 1);
      return true;
    }
  }
  return false;
}
export function removeDept(s, k) {
  if (membersOf(s, k).length || k === "hr") return false;
  s.depts = s.depts.filter((d) => d.key !== k);
  return true;
}
export function canMoveP(p) { return !p.isMe; }
export function moveTo(s, pid, dept, ka) {
  const p = s.people.find((x) => x.id === pid);
  if (!p || p.isMe) return false;
  ka = ka || null;
  if (p.dept === dept && p.ka === ka) return false;
  const role = roleAfterMove(s, p, dept, ka);
  if (role !== p.role && (p.role === "kacho" || p.role === "bucho")) histAdd(s, p, `${D.ROLES[p.role].name}を外れた`);
  p.role = role;
  p.dept = dept; p.ka = ka; p.movedAt = s.t; p.moves.push(s.t);
  if (p.mentor) { const m = s.people.find((x) => x.id === p.mentor); if (!m || m.dept !== dept) p.mentor = null; }
  for (const q of s.people) if (q.mentor === p.id && q.dept !== dept) q.mentor = null;
  histAdd(s, p, `${ka ? kaOf(s, ka).name : D.deptName(dept)}へ異動`);
  return true;
}
/* 昇進（問28・問64） */
export function promoteOptions(s, pid) {
  const p = s.people.find((x) => x.id === pid);
  if (!p || p.isMe) return [];
  const out = [];
  const d = s.depts.find((x) => x.key === p.dept);
  if (p.role === "none") out.push({ role: "shunin", text: "主任にする" });
  if (p.role === "none" || p.role === "shunin") for (const ka of d.kas) if (!kaLeader(s, ka.id)) out.push({ role: "kacho", ka: ka.id, text: `${ka.name}の課長にする` });
  if (p.role !== "bucho" && p.role !== "yakuin" && !deptHead(s, p.dept)) out.push({ role: "bucho", text: `${D.deptName(p.dept)}の部長にする` });
  if (p.role === "bucho" && staffCount(s) >= 30 && s.people.filter((x) => x.role === "yakuin").length < 3) out.push({ role: "yakuin", text: "役員にする" });
  if (p.role !== "none") out.push({ role: "none", text: "役職を外す", down: true });
  return out;
}
export function promote(s, pid, opt) {
  const p = s.people.find((x) => x.id === pid);
  if (!p) return null;
  const before = p.salary;
  const up = opt.role !== "none" && roleRank(opt.role) > roleRank(p.role);
  if (opt.role === "kacho") p.ka = opt.ka;
  p.role = opt.role;
  if (up) {
    p.salary = Math.max(p.salary + D.ROLES[opt.role].add - D.ROLES.none.add, fairPay(p));
    p.mot = clamp(p.mot + 15, 0, 100);
    histAdd(s, p, `${D.ROLES[opt.role].name}に昇進`);
    // 年下が上に立つと、先輩のやる気が下がることがある（問64）
    for (const q of s.people) if (q !== p && q.dept === p.dept && q.age > p.age + 2 && q.months > p.months && roleRank(q.role) <= roleRank(p.role)) q.mot = clamp(q.mot - 8, 0, 100);
  } else {
    p.mot = clamp(p.mot - 12, 0, 100);
    histAdd(s, p, opt.role === "none" ? "役職を外れた" : `${D.ROLES[opt.role].name}になった`);
  }
  return { before, after: p.salary, up };
}
export const roleRank = (r) => ({ none: 0, shunin: 1, kacho: 2, bucho: 3, yakuin: 4 })[r] || 0;
/* 指導役（問76） */
export const isNewbie = (p) => p.months < 12 && !p.isMe;
export function mentorCands(s, pid) {
  const p = s.people.find((x) => x.id === pid);
  if (!p) return [];
  return s.people.filter((q) => q !== p && q.dept === p.dept && q.months >= 12 && !q.isMe && !s.people.some((r) => r.mentor === q.id && r !== p));
}
export function setMentor(s, pid, mid) {
  const p = s.people.find((x) => x.id === pid);
  if (!p) return false;
  p.mentor = mid || null;
  if (mid) { const m = s.people.find((x) => x.id === mid); histAdd(s, p, `${callName(s, m)}が指導役になった`); histAdd(s, m, `${callName(s, p)}の指導役`); }
  return true;
}
/* 面談（問50） */
export function talk(s, pid) {
  const p = s.people.find((x) => x.id === pid);
  if (!p || s.actions <= 0) return null;
  s.actions--;
  p.mot = clamp(p.mot + 6, 0, 100);
  p.attach = clamp(p.attach + 2, 0, 100);
  p.reason = reasonOf(s, p);
  p.reasonKnown = true;
  p.talkedAt = s.t;
  return { reason: p.reason, worried: p.state !== "ok" || p.mot < 45 };
}
export function reasonOf(s, p) {
  const c = [];
  const l = leaderOf(s, p);
  if (l) c.push(["boss", -relOf(s, p, l).n - 4]);
  const peers = unitMembers(s, unitOf(p)).filter((q) => q !== p);
  if (peers.length) c.push(["peer", -Math.min(...peers.map((q) => relOf(s, p, q).n)) - 8]);
  c.push(["busy", (p.busy - 62) / 2]);
  if (p.wish && p.wish !== p.dept && p.months >= 6) c.push(["wish", 6]);
  c.push(["pay", (1 - p.salary / fairPay(p)) * 60]);
  c.sort((a, b) => b[1] - a[1]);
  return c[0][1] > 0 ? c[0][0] : "mood";
}

/* ===== 採用（問10・問25・問41〜46・問61・問66・問92・問93） ===== */
function rangeOf(s, v, w) {
  const lo = clamp(Math.round(v - rf(s, 0, w)), 0, 100);
  return [lo, clamp(lo + w, 0, 100)];
}
export const rangeText = (r) => { const a = D.grade(r[0]), b = D.grade(r[1]); return a === b ? a : `${a}〜${b}`; };
function makeApplicant(s, grad) {
  const p = makePerson(s, { grad, boost: (rankBoost(s) - 1) * 40 });
  const strong = topMain(p) >= 60;
  const others = [...Array(12).keys()].filter((i) => i !== p.an);
  const cands = [p.an, others.splice(ri(s, 0, others.length - 1), 1)[0], others.splice(ri(s, 0, others.length - 1), 1)[0]].sort((a, b) => a - b);
  const want = grad ? ri(s, 22, 24) : Math.round(fairPay(p) * rf(s, 0.95, 1.15));
  const rival = rand(s) < (strong ? 0.5 : 0.1) * (grad ? 1.2 : 1);
  const a = {
    id: p.id, p, grad, stage: "doc", left: grad ? 2 : strong ? 1 : 2, asked: [], memos: [], cands, cands0: [...cands], want, wantKnown: false, wishKnown: grad ? false : true,
    rival, rivalName: rival ? pick(s, s.rivals.slice(0, 6)).name : null, rng: {}, comment: null, target: null,
  };
  for (const ab of D.ABILITIES) a.rng[ab.key] = rangeOf(s, p.ab[ab.key], 30);
  return a;
}
export function adApplicants(s, amount) {
  return Math.round((amount / 14) * (1 + deptEff(s, "pr") * 0.5) * rankBoost(s));
}
export function postAd(s, amount) {
  amount = Math.round(amount);
  if (s.adDone || amount <= 0 || amount > s.budget) return null;
  s.budget -= amount; s.adDone = true; s.adSpent = (s.adSpent || 0) + amount;
  const n = clamp(Math.round(adApplicants(s, amount) * rf(s, 0.75, 1.25)), 0, 12);
  const list = [];
  for (let i = 0; i < n; i++) { const a = makeApplicant(s, false); s.applicants.push(a); list.push(a); }
  return list;
}
export function holdSeminar(s, amount) {
  amount = Math.round(amount);
  if (amount > s.budget) return false;
  s.budget -= amount; s.seminar = amount; s.adSpent = (s.adSpent || 0) + amount;
  return true;
}
export const appOf = (s, id) => s.applicants.find((a) => a.id === id);
/* 面接を始める：面接・面談を1回使う */
export function startInterview(s, id) {
  const a = appOf(s, id);
  if (!a || s.actions <= 0) return false;
  if (a.stage !== "doc" && a.stage !== "first") return false;
  s.actions--;
  a.inRound = a.stage === "doc" ? "first" : "final";
  a.qLeft = a.inRound === "first" ? 2 : 1;
  if (a.inRound === "final") {
    a.target = a.target || (hasDept(s, a.p.wish) ? a.p.wish : "dev");
    const lead = deptHead(s, a.target) || (a.target === "hr" ? null : null);
    if (lead) {
      const v = relOf(s, a.p, lead).b;
      a.comment = { id: lead.id, text: v >= 5 ? D.LEADER_SAYS.good : v >= -4 ? D.LEADER_SAYS.mid : D.LEADER_SAYS.bad, v: v >= 5 ? "g" : v >= -4 ? "m" : "b" };
    } else a.comment = { id: null, text: "社長：いいんじゃないか。", v: "m" };
  }
  return true;
}
export function questionsFor(s, a) { return D.QUESTIONS.filter((q) => !a.asked.includes(q.key)); }
const lvl = (v) => (v >= 60 ? "hi" : v >= 40 ? "mid" : "lo");
function narrow(a, k, w = 10) {
  const v = a.p.ab[k];
  const lo = clamp(Math.round(v - w / 2), 0, 100);
  a.rng[k] = [lo, clamp(lo + w, 0, 100)];
}
function strikeAnimal(s, a) {
  const wrong = a.cands.filter((x) => x !== a.p.an);
  if (wrong.length) a.cands = a.cands.filter((x) => x !== pick(s, wrong));
}
export function ask(s, id, key) {
  const a = appOf(s, id);
  if (!a || !a.inRound || a.qLeft <= 0 || a.asked.includes(key)) return null;
  a.asked.push(key); a.qLeft--;
  const p = a.p;
  let say = "", memo = "";
  if (key === "trouble") {
    say = pick(s, (a.grad ? D.ANSWERS.troubleGrad : D.ANSWERS.trouble)[lvl(p.ab.grit)]);
    narrow(a, "grit"); strikeAnimal(s, a);
    memo = `粘り強さ：${D.grade(p.ab.grit)}`;
    memo += a.cands.length === 1 ? `　動物：${D.ANIMALS[a.cands[0]].name}` : "";
  } else if (key === "skill") {
    const mk = D.deptOf(p.wish).main;
    say = (a.grad ? D.ANSWERS.skillGrad : D.ANSWERS.skill)[mk][lvl(p.ab[mk])];
    narrow(a, mk);
    memo = `${D.abName(mk)}：${D.grade(p.ab[mk])}`;
  } else if (key === "junior") {
    say = D.ANSWERS.junior[lvl((p.ab.coach + p.ab.mgmt) / 2)];
    narrow(a, "coach", 14); narrow(a, "mgmt", 14);
    memo = `育成力：${rangeText(a.rng.coach)}　マネジメント力：${rangeText(a.rng.mgmt)}`;
  } else if (key === "holiday") {
    say = D.ANSWERS.holiday[p.an];
    a.cands = [p.an];
    memo = `動物：${D.ANIMALS[p.an].name}`;
  } else if (key === "want") {
    say = `${D.deptOf(p.wish).name}の仕事がしたいです。` + (a.grad ? D.ANSWERS.wantTailGrad : D.ANSWERS.wantTail)[lvl(p.ab.wits)];
    a.wishKnown = true; narrow(a, "wits", 14);
    memo = `希望：${D.deptOf(p.wish).name}　地頭：${rangeText(a.rng.wits)}`;
  } else if (key === "pay") {
    say = `月給${a.want}万くらいを考えています。` + (a.rival ? "ほかの会社からも、お話をいただいています。" : "");
    a.wantKnown = true;
    memo = `希望の月給：${a.want}万` + (a.rival ? `　${a.rivalName}も内定` : "");
  }
  a.memos.push(memo);
  if (a.qLeft <= 0) { a.stage = a.inRound; a.inRound = null; }
  return { say, memo };
}
/* 一次面接を人事部の部下に任せる（問88） */
export function delegateFirst(s, id) {
  const a = appOf(s, id);
  const hrp = membersOf(s, "hr").filter((p) => !p.isMe).sort((x, y) => y.ab.admin - x.ab.admin)[0];
  if (!a || !hrp || a.stage !== "doc" || s.actions <= 0) return null;
  startInterview(s, id);
  const qs = questionsFor(s, a);
  const res = [];
  for (let i = 0; i < 2; i++) { const q = pick(s, questionsFor(s, a)); res.push(ask(s, id, q.key)); }
  // 目が確かでないと、いい人を見送るようすすめることがある
  const eye = (hrp.ab.admin + hrp.ab.wits) / 2;
  const good = topMain(a.p) >= 50;
  const rec = rand(s) < 0.55 + eye / 200 ? (good ? "pass" : "drop") : good ? "drop" : "pass";
  a.rec = { by: hrp.id, v: rec };
  return { by: hrp, res, rec };
}
export function dropApplicant(s, id) { s.applicants = s.applicants.filter((a) => a.id !== id); }
/* 内定（問43・問66） */
export function offerChance(s, a, pay) {
  const ratio = pay / a.want;
  let p = 0.5 + (ratio - 1) * 4;
  if (a.rival) p = 0.35 + (pay / (a.want * 1.06) - 1) * 5 + (rankBoost(s) - 1);
  return clamp(p, 0.05, 0.96);
}
export function offer(s, id, dept, pay) {
  const a = appOf(s, id);
  if (!a || a.stage !== "final") return null;
  const ok = rand(s) < offerChance(s, a, pay);
  dropApplicant(s, id);
  if (!ok) return { ok: false, a };
  const p = a.p;
  p.salary = Math.round(pay);
  p.mot = clamp(65 + (pay / a.want - 1) * 60, 40, 95);
  p.dept = dept; p.ka = null;
  p.rng = a.rng; p.anKnown = a.cands.length === 1;
  if (a.grad) { s.naitei.push(p); histAdd(s, p, "内定"); return { ok: true, a, grad: true }; }
  join(s, p);
  return { ok: true, a };
}
function join(s, p) {
  if (!hasDept(s, p.dept)) p.dept = "dev";
  p.movedAt = s.t; p.months = 0;
  histAdd(s, p, `${p.grad ? "新卒" : "中途"}で入社（${D.deptName(p.dept)}）`);
  s.people.push(p);
  s.joinYear++;
  s.joinedNow = (s.joinedNow || []).concat(p.id);
}
/* 能力の見え方（問61）：入社して3か月で幅がせまくなり、6か月で正確にわかる */
export function abView(p, k) {
  if (p.known >= 6 || !p.rng) return { exact: true, v: Math.round(p.ab[k]) };
  if (p.known >= 3) { const v = p.ab[k]; const lo = clamp(Math.round(v - 5), 0, 100); return { exact: false, r: [lo, lo + 10] }; }
  return { exact: false, r: p.rng[k] };
}
export const anView = (p) => (p.anKnown || p.known >= 3 ? p.an : null);

/* ===== 1か月進める ===== */
export function advance(s) {
  const r = { t: s.t, news: [], lead: null, rows: [], joined: [], left: [], events: [] };
  const N = staffCount(s);
  const say = (k, text, ids) => r.news.push({ k, text, ids: ids || [] });

  // 部署ごとの忙しさと成果
  const missing = s.people.length ? D.DEPTS.filter((d) => needOf(s, d.key) > 0 && !membersOf(s, d.key).length).map((d) => d.key) : [];
  const ga = deptEff(s, "ga");
  for (const d of s.depts) {
    const ms = membersOf(s, d.key);
    const need = Math.max(1, needOf(s, d.key));
    const tgt = clamp(35 + ((need - ms.length) / need) * 80 - ga * 10 + missing.length * 4, 5, 100);
    for (const p of ms) p.busy = Math.round(p.busy + (tgt - p.busy) * 0.4 + rf(s, -3, 3));
  }
  const power = {};
  for (const d of D.DEPTS) power[d.key] = deptPower(s, d.key);

  // 開発 × 営業 ＝ 売上（問59・問87・問97）
  const devP = power.dev * (1 + 0.25 * deptEff(s, "plan"));
  const devNeed = 55 + s.C * 0.5;
  const tq = 25 + 70 * (1 - Math.exp(-devP / devNeed));
  const q0 = s.q;
  s.q = clamp(s.q + (tq - s.q) * 0.2, 5, 99);
  s.appAcc += devP;
  let released = null;
  if (s.appAcc >= 650 * Math.pow(s.apps.length, 0.7)) {
    s.appAcc = 0;
    released = { name: D.APP_NAMES[s.appIdx % D.APP_NAMES.length], q: Math.round(s.q), t: s.t };
    s.appIdx++; s.apps.push(released);
  }
  s.apps[s.apps.length - 1].q = Math.round(s.q);
  const newC = (power.sales / 18) * (0.5 + s.q / 100) * (1 + 0.3 * deptEff(s, "pr")) * (0.9 + rankBoost(s) * 0.1);
  const churn = s.C * 0.025 * (1.2 - (s.q / 100) * 0.4);
  s.C = Math.max(5, s.C + newC - churn);
  const rev = revenue(s);
  const pay = payroll(s);
  const other = rev * 0.2 * (1 - 0.5 * deptEff(s, "acct")) + N * 3 + 20;
  const prevRev = s.revHist.length ? s.revHist[s.revHist.length - 1] : rev;
  s.revHist.push(rev); s.payHist.push(pay); s.profitHist.push(rev - pay - other - (s.adSpent || 0));
  if (s.revHist.length > 48) { s.revHist.shift(); s.payHist.shift(); s.profitHist.shift(); }
  r.rev = rev; r.revPrev = prevRev; r.pay = pay;
  if (pay > rev) { s.overpay++; if (s.overpay === 3) r.events.push({ kind: "boss", title: "社長から", text: D.BOSS_SAY.overpay }); }
  else s.overpay = 0;

  // 部署の表
  for (const d of s.depts) {
    const ms = membersOf(s, d.key);
    const need = needOf(s, d.key);
    let text, delta;
    if (d.key === "dev") { text = `『${s.apps[s.apps.length - 1].name}』${Math.round(s.q)}点`; delta = Math.round(s.q) - Math.round(q0); }
    else if (d.key === "sales") { text = `契約 ${Math.round(newC)}件`; delta = Math.round(newC) - Math.round(s.lastNewC); }
    else if (d.key === "hr") { text = `入社 ${(s.joinedNow || []).length}人`; delta = null; }
    else { text = ms.length < need ? D.deptOf(d.key).short : "回っている"; delta = Math.round((power[d.key] - (s.lastPower[d.key] || 0)) / 5); }
    r.rows.push({ dept: d.key, text, have: ms.length, need: Math.max(need, d.key === "dev" || d.key === "sales" ? need : 0), delta });
  }
  for (const k of missing) say("warn", `${D.deptOf(k).name}がいなくて困っている`);
  s.lastPower = power; s.lastNewC = newC;
  if (released) { r.lead = { text: `『${released.name}』を出した。出来は${released.q}点`, ids: membersOf(s, "dev").slice(0, 2).map((p) => p.id) }; }

  // 人ごと：伸び・相性・やる気
  const units = {};
  for (const p of s.people) (units[unitOf(p)] ||= []).push(p);
  const relEvents = [];
  for (const u in units) {
    const lead = unitLeader(s, u);
    const all = lead && !units[u].includes(lead) ? [...units[u], lead] : units[u];
    const good = unitFactor(s, u, units[u]) > 1.02;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const rl = relOf(s, all[i], all[j]);
      const before = rl.k >= 2 ? (rl.n >= 6 ? "g" : rl.n <= -6 ? "b" : "m") : "u";
      rl.n = clamp(rl.n + (rl.b - rl.n) * 0.15 + (good ? 0.5 : -0.2) + rf(s, -1, 1), -30, 30);
      rl.k++;
      const after = rl.k >= 2 ? (rl.n >= 6 ? "g" : rl.n <= -6 ? "b" : "m") : "u";
      if (after !== before && (after === "g" || after === "b")) relEvents.push({ a: all[i], b: all[j], v: after, u });
    }
  }
  for (const e of relEvents.slice(0, 4)) {
    const t = `${callName(s, e.a)}と${callName(s, e.b)}${e.v === "g" ? "の息が合ってきた" : "がかみ合わない"}（${unitName(s, e.u)}）`;
    say(e.v === "g" ? "good" : "bad", t, [e.a.id, e.b.id]);
    if (!r.lead && e.v === "g") r.lead = { text: t.replace(/（.*）$/, ""), ids: [e.a.id, e.b.id] };
  }

  const labor = deptEff(s, "labor");
  const ups = [];
  for (const p of s.people) {
    p.months++; p.known++;
    if (p.known >= 3) p.anKnown = true;
    const before = { ...p.ab };
    // 伸び（問27・問76）
    const ageF = p.age < 25 ? 1.6 : p.age < 30 ? 1.3 : p.age < 35 ? 1 : p.age < 45 ? 0.7 : p.age < 55 ? 0.45 : 0.25;
    const lead = leaderOf(s, p);
    const men = p.mentor ? s.people.find((x) => x.id === p.mentor) : null;
    let k = 0.32 * ageF * p.pot * (1 + (lead ? lead.ab.coach : 30) / 150) * (0.6 + p.mot / 200);
    if (men) k *= 1.25 + Math.max(0, relOf(s, p, men).n) / 60 + men.ab.coach / 400;
    const d = D.deptOf(p.dept);
    p.ab[d.main] = clamp(p.ab[d.main] + k * rf(s, 0.5, 1.5) * (1 - p.ab[d.main] / 112), 0, 100);
    p.ab[d.sub] = clamp(p.ab[d.sub] + k * 0.6 * rf(s, 0.4, 1.4) * (1 - p.ab[d.sub] / 112), 0, 100);
    if (roleRank(p.role) >= 2) { p.ab.mgmt = clamp(p.ab.mgmt + k * 0.4 * rand(s), 0, 100); p.ab.coach = clamp(p.ab.coach + k * 0.3 * rand(s), 0, 100); }
    if (s.people.some((q) => q.mentor === p.id)) p.ab.coach = clamp(p.ab.coach + k * 0.4 * rand(s), 0, 100);
    p.ab.grit = clamp(p.ab.grit + k * 0.15 * rand(s), 0, 100);
    if (p.grad && p.pot > 2.1 && p.months >= 6 && p.months <= 36 && rand(s) < 0.04 && !p.boom) {
      p.boom = true; p.ab[d.main] = clamp(p.ab[d.main] + 10, 0, 100);
      say("up", `${callName(s, p)}が大きく伸びた。${D.abName(d.main)}が${Math.round(p.ab[d.main])}になった`, [p.id]);
      if (!r.lead) r.lead = { text: `新卒の${callName(s, p)}が大きく伸びた`, ids: [p.id] };
      histAdd(s, p, "大きく伸びた");
    }
    const gain = Math.floor(p.ab[d.main]) - Math.floor(before[d.main]);
    if (gain >= 2 && p.known >= 6) ups.push({ p, k: d.main, a: Math.floor(before[d.main]), b: Math.floor(p.ab[d.main]) });
    if (men && p.months >= 12) { p.mentor = null; histAdd(s, p, "指導役の期間が終わった"); }
    // やる気・愛着（問15・問74）
    const wishOk = p.wish === p.dept;
    const relL = lead ? relOf(s, p, lead).n : 0;
    const peers = (units[unitOf(p)] || []).filter((q) => q !== p);
    const relP = peers.length ? avg(peers.map((q) => relOf(s, p, q).n)) : 0;
    const recentMoves = p.moves.filter((t) => s.t - t < 12).length;
    let tgt = 58 + (wishOk ? 8 : p.months > 6 && p.wish ? -4 : 0) + D.ROLES[p.role].mot + relL * 0.7 + relP * 0.35 - Math.max(0, p.busy - 55) * 0.55
      - (recentMoves > 2 ? 8 : 0) + clamp((p.salary / fairPay(p) - 1) * 40, -12, 12) + (men ? 4 : 0) + p.attach * 0.08;
    if (p.isMe) tgt = 75;
    p.mot = clamp(p.mot + (tgt - p.mot) * (0.25 - labor * 0.06) + rf(s, -3, 3), 0, 100);
    p.attach = clamp(p.attach + 0.4 + (wishOk ? 0.6 : 0) - (p.mot < 40 ? 1.2 : 0), 0, 100);
    p.last = before;
  }
  ups.sort((a, b) => b.b - b.a - (a.b - a.a));
  for (const u of ups.slice(0, 2)) say("up", `${callName(s, u.p)}の${D.abName(u.k)}が上がった（${u.a}→${u.b}）`, [u.p.id]);

  // 辞める（問15・問50・問90）
  for (const p of [...s.people]) {
    if (p.state === "leaving") {
      s.people = s.people.filter((x) => x !== p);
      for (const q of s.people) { if (q.mentor === p.id) q.mentor = null; if (unitOf(q) === unitOf(p) || q.dept === p.dept) { const rl = relOf(s, p, q); q.mot = clamp(q.mot - (rl.n >= 6 ? 8 : 3), 0, 100); } }
      say("out", `${callName(s, p)}が退社した`, [p.id]); r.left.push(fullName(p));
      s.quitsYear++;
      continue;
    }
    if (p.isMe) continue;
    if (p.state === "ok" && p.mot < 38 && rand(s) < 0.3 * (1 - p.attach / 150) * (1 - labor * 0.4)) { p.state = "sign"; p.reason = reasonOf(s, p); p.reasonKnown = false; }
    else if (p.state === "sign" && p.mot > 52) { p.state = "ok"; }
    else if (p.state === "sign" && p.mot < 32 && rand(s) < 0.4) {
      p.state = "notice"; p.reason = reasonOf(s, p);
      r.events.push({ kind: "quit", pid: p.id });
    }
    if (p.state === "sign") say("warn", `${callName(s, p)}が辞めたがっている`, [p.id]);
  }

  // 応募者の期限（問93）
  for (const a of [...s.applicants]) {
    a.left--;
    if (a.left <= 0) { s.applicants = s.applicants.filter((x) => x !== a); if (a.stage !== "doc") say("info", `${callName(s, a.p)}が他社に決めた`, []); }
  }
  for (const id of s.joinedNow || []) { const p = s.people.find((x) => x.id === id); if (p) { say("in", `${callName(s, p)}が入社した（${D.deptName(p.dept)}）`, [p.id]); r.joined.push(p.id); } }
  s.joinedNow = [];

  // 部長との約束（問49）
  for (const pr of [...s.promises]) {
    const b = s.people.find((x) => x.id === pr.pid);
    if (!b) { s.promises = s.promises.filter((x) => x !== pr); continue; }
    if (membersOf(s, pr.dept).length >= pr.base + pr.n) { b.mot = clamp(b.mot + 8, 0, 100); say("good", `${callName(s, b)}部長の頼みに応えた`, [b.id]); s.promises = s.promises.filter((x) => x !== pr); }
    else if (s.t >= pr.until) { b.mot = clamp(b.mot - 6, 0, 100); s.promises = s.promises.filter((x) => x !== pr); }
  }

  // 社長の要望の期限（問23）
  const m = monthOf(s.t);
  if (s.req && !s.req.judged && s.t >= s.req.until) judgeReq(s, r);

  // 年末：社長の評価・ボーナス・業界ランキング（問31・問56・問96）
  if (m === 12) yearEnd(s, r);

  // 節目の目標
  checkGoals(s, r);

  // 月を進める
  s.t++;
  s.adDone = false; s.adSpent = 0;
  const nm = monthOf(s.t);
  if (nm === 4) springStart(s, r);
  if (nm === 7) r.events.push({ kind: "seminar" });
  if (nm === 10) { autumnGrads(s, r); newReq(s, r); }
  randomEvent(s, r);
  s.actions = actionsMax(s);

  r.staff = s.people.length;
  r.spark = s.revHist.slice(-12).map(Math.round);
  r.rank = s.rank ? s.rank.mine : null;
  if (!r.lead && r.news.length) { const n = r.news.find((x) => x.k === "good" || x.k === "in" || x.k === "up") || r.news[0]; r.lead = { text: n.text.replace(/（.*）$/, ""), ids: n.ids }; }
  s.reports.push(r);
  if (s.reports.length > 36) s.reports.shift();
  s.pending.push(...r.events);
  return r;
}

function springStart(s, r) {
  for (const p of [...s.people]) {
    p.age++;
    if (p.age >= 60 && !p.isMe) { s.people = s.people.filter((x) => x !== p); r.news.push({ k: "out", text: `${callName(s, p)}が定年で退社した`, ids: [] }); }
  }
  s.boss.age++;
  const gs = s.naitei; s.naitei = [];
  for (const p of gs) join(s, p);
  if (gs.length) r.events.push({ kind: "entrance", ids: gs.map((p) => p.id) });
  r.events.push({ kind: "spring" });
  newReq(s, r);
}
/* 社長の要望（半年ごと。問23） */
function newReq(s, r) {
  const N = staffCount(s);
  const short = s.depts.map((d) => ({ k: d.key, sh: needOf(s, d.key) - membersOf(s, d.key).length })).sort((a, b) => b.sh - a.sh);
  const big = s.bossType === "ikioi" ? 1.4 : s.bossType === "hito" ? 0.8 : 1;
  const growN = Math.max(2, Math.round(Math.min(N * 0.3, 5 + N * 0.12) * big));
  const items = [];
  const devShare = Math.max(1, Math.round(growN * 0.5));
  items.push({ dept: "dev", n: devShare, base: membersOf(s, "dev").length });
  if (growN - devShare > 0) items.push({ dept: "sales", n: growN - devShare, base: membersOf(s, "sales").length });
  const miss = D.DEPTS.find((d) => needOf(s, d.key) > membersOf(s, d.key).length && !["dev", "sales"].includes(d.key));
  if (miss) items.push({ dept: miss.key, n: Math.max(1, needOf(s, miss.key) - membersOf(s, miss.key).length), base: membersOf(s, miss.key).length });
  const txt = items.map((it) => `${D.deptOf(it.dept).name}をあと${it.n}人`).join("、");
  s.req = { from: s.t, until: s.t + 5, items, say: D.BOSS_SAY.req(txt), judged: false };
  const add = Math.round((s.allot || 500) / 2);
  s.budget += add;
  r.events.push({ kind: "boss", title: "社長の要望", text: `${s.req.say}\n採用予算を${yen(add)}足しておいた。` });
}
export function reqProgress(s, it) { return clamp(membersOf(s, it.dept).length - it.base, 0, it.n); }
function judgeReq(s, r) {
  const ok = s.req.items.every((it) => reqProgress(s, it) >= it.n);
  s.req.judged = true; s.req.ok = ok;
  s.reqScore = (s.reqScore || 0) + (ok ? 1 : -1);
  r.news.push({ k: ok ? "good" : "warn", text: ok ? "社長の要望を達成した" : "社長の要望に届かなかった", ids: [] });
}
function yearEnd(s, r) {
  const yr = yearRevenue(s);
  const growth = s.revYearStart ? (yr / s.revYearStart - 1) * 100 : 20;
  const t = s.bossType;
  let score = 55 + (s.reqScore || 0) * (t === "ikioi" ? 12 : 9) + clamp(growth, -40, 80) * (t === "ikioi" ? 0.35 : 0.22)
    - s.quitsYear * (t === "hito" ? 7 : 3.5) - (payroll(s) > revenue(s) ? (t === "suji" ? 14 : 7) : 0)
    + (t === "suji" ? clamp(avg(s.profitHist.slice(-12)) / Math.max(1, revenue(s)) * 60, -15, 15) : 0);
  score = clamp(score, 0, 100);
  const g = score >= 75 ? "S" : score >= 62 ? "A" : score >= 48 ? "B" : score >= 35 ? "C" : "D";
  const mult = { S: 1.4, A: 1.2, B: 1, C: 0.8, D: 0.65 }[g] * (t === "hito" ? 0.9 : 1);
  const budget = Math.round(((300 + yr * 0.012) * mult) / 10) * 10;
  s.evals.push({ year: yearOf(s.t), grade: g, score: Math.round(score), budget, quits: s.quitsYear, joins: s.joinYear, rev: yr });
  s.allot = budget;
  s.quitsYear = 0; s.joinYear = 0; s.reqScore = 0; s.revYearStart = yr;
  for (const p of s.people) p.mot = clamp(p.mot + 5, 0, 100); // ボーナス
  for (const rv of s.rivals) { rv.rev *= 1 + rv.g * rf(s, 0.5, 1.5); rv.staff = Math.round(rv.staff * (1 + rv.g * rf(s, 0.4, 1.2))); }
  rankUpdate(s);
  r.events.push({ kind: "eval", ev: s.evals[s.evals.length - 1], rank: s.rank });
}
function rankUpdate(s, first) {
  const mine = { name: s.company, rev: first ? revenue(s) * 12 : yearRevenue(s), staff: staffCount(s) + 1, me: true };
  const list = [...s.rivals.map((r) => ({ name: r.name, trait: r.trait, rev: r.rev, staff: r.staff })), mine].sort((a, b) => b.rev - a.rev);
  s.rank = { year: yearOf(s.t), list, mine: list.findIndex((x) => x.me) + 1 };
}
function autumnGrads(s, r) {
  if (!s.seminar) return;
  const n = clamp(Math.round((s.seminar / 14) * (1 + deptEff(s, "pr") * 0.5) * rankBoost(s) * rf(s, 0.8, 1.2)), 0, 14);
  for (let i = 0; i < n; i++) s.applicants.push(makeApplicant(s, true));
  s.seminar = 0;
  if (n) r.events.push({ kind: "grads", n });
}
/* ときどき来る相談（問16・問49） */
function randomEvent(s, r) {
  if (s.people.length < 6 || rand(s) > 0.3) return;
  const heads = s.people.filter((p) => (p.role === "bucho" || p.role === "yakuin") && !p.isMe);
  const opts = [];
  const shortHead = heads.find((h) => needOf(s, h.dept) > membersOf(s, h.dept).length && !s.promises.some((x) => x.pid === h.id));
  if (shortHead) opts.push({ kind: "more", pid: shortHead.id, n: Math.min(3, needOf(s, shortHead.dept) - membersOf(s, shortHead.dept).length) });
  const newb = s.people.find((p) => isNewbie(p) && !p.mentor && p.months >= 2 && (() => { const h = deptHead(s, p.dept); return h && !h.isMe && relOf(s, p, h).n < -3; })());
  if (newb) opts.push({ kind: "takeNew", pid: deptHead(s, newb.dept).id, nid: newb.id });
  const late = s.people.find((p) => !p.isMe && p.ab.grit < 35 && p.mot < 50);
  if (late) opts.push({ kind: "late", pid: late.id });
  const harsh = s.people.find((p) => !p.isMe && roleRank(p.role) >= 2 && p.ab.coach < 35 && unitMembers(s, unitOf(p)).length + (p.ka ? 0 : 0) >= 3);
  if (harsh) opts.push({ kind: "harsh", pid: harsh.id });
  if (opts.length) r.events.push(pick(s, opts));
}
/* できごとに答える */
export function resolve(s, ev, choice) {
  const P = (id) => s.people.find((x) => x.id === id);
  const p = P(ev.pid);
  if (ev.kind === "quit") {
    if (!p) return "";
    p.triedKeep = true;
    if (choice === "move") {
      const dst = moveSuggestion(s, p);
      if (dst) moveTo(s, p.id, dst.dept, dst.ka);
      if (rand(s) < 0.85) { p.state = "ok"; p.mot = clamp(p.mot + 18, 0, 100); return `${callName(s, p)}は残ることになった`; }
    } else if (choice === "talk") {
      if (s.actions > 0) s.actions--;
      if (rand(s) < 0.35 + p.attach / 200 + (p.reasonKnown ? 0.15 : 0)) { p.state = "ok"; p.mot = clamp(p.mot + 14, 0, 100); return `${callName(s, p)}は残ることになった`; }
    }
    p.state = "leaving";
    return choice === "accept" ? `${callName(s, p)}の退職届けを受け取った` : `${callName(s, p)}の気持ちは変わらなかった`;
  }
  if (ev.kind === "more") {
    if (choice === "ok" && p) s.promises.push({ pid: p.id, dept: p.dept, n: ev.n, base: membersOf(s, p.dept).length, until: s.t + 3 });
    return "";
  }
  if (ev.kind === "takeNew") {
    const nb = P(ev.nid);
    if (!nb) return "";
    if (choice === "move") { const dst = moveSuggestion(s, nb, true); if (dst) moveTo(s, nb.id, dst.dept, dst.ka); return `${callName(s, nb)}を${D.deptName(nb.dept)}へ異動した`; }
    if (choice === "mentor") { const m = mentorCands(s, nb.id).sort((a, b) => b.ab.coach - a.ab.coach)[0]; if (m) { setMentor(s, nb.id, m.id); return `${callName(s, m)}が指導役になった`; } }
    if (p) p.mot = clamp(p.mot - 5, 0, 100);
    nb.mot = clamp(nb.mot - 5, 0, 100);
    return "";
  }
  if (ev.kind === "late") {
    const peers = s.people.filter((q) => q !== p && p && q.dept === p.dept);
    if (choice === "warn" && p) { p.mot = clamp(p.mot - 6, 0, 100); p.ab.grit = clamp(p.ab.grit + 3, 0, 100); for (const q of peers) q.mot = clamp(q.mot + 2, 0, 100); }
    else for (const q of peers) q.mot = clamp(q.mot - 3, 0, 100);
    return "";
  }
  if (ev.kind === "harsh") {
    const ms = p ? unitMembers(s, unitOf(p)).filter((q) => q !== p) : [];
    if (choice === "warn" && p) { p.mot = clamp(p.mot - 6, 0, 100); p.ab.coach = clamp(p.ab.coach + 3, 0, 100); for (const q of ms) q.mot = clamp(q.mot + 4, 0, 100); }
    else if (choice === "move" && p) { const dst = moveSuggestion(s, p, true); if (dst) moveTo(s, p.id, dst.dept, dst.ka); for (const q of ms) q.mot = clamp(q.mot + 3, 0, 100); return p ? `${callName(s, p)}を${D.deptName(p.dept)}へ異動した` : ""; }
    else for (const q of ms) q.mot = clamp(q.mot - 5, 0, 100);
    return "";
  }
  return "";
}
/* 異動先のすすめ：希望の部署、なければ人手がいちばん足りない部署 */
export function moveSuggestion(s, p, other) {
  if (p.wish && p.wish !== p.dept && hasDept(s, p.wish)) return { dept: p.wish, ka: null };
  const c = s.depts.filter((d) => d.key !== p.dept).map((d) => ({ dept: d.key, sh: needOf(s, d.key) - membersOf(s, d.key).length })).sort((a, b) => b.sh - a.sh)[0];
  if (c) return { dept: c.dept, ka: null };
  const d = s.depts.find((x) => x.key === p.dept);
  const ka = d.kas.find((k) => k.id !== p.ka);
  return ka ? { dept: p.dept, ka: ka.id } : null;
}

/* ===== 節目の目標 ===== */
export function goalDone(s, g) {
  if (g.kind === "staff") return staffCount(s) + 1 >= g.v;
  if (g.kind === "depts") return s.depts.length >= g.v;
  if (g.kind === "rev") return s.revHist.length >= 12 && yearRevenue(s) >= g.v;
  if (g.kind === "ab") return s.people.some((p) => topMain(p) >= g.v);
  if (g.kind === "grad") return s.people.some((p) => p.grad && roleRank(p.role) >= roleRank(g.v));
  if (g.kind === "ipo") return ipoReady(s).ok;
  return false;
}
export function ipoReady(s) {
  const rev = s.revHist.length >= 12 && yearRevenue(s) >= D.IPO_REV;
  const depts = D.IPO_DEPTS.map((k) => ({ k, ok: needOf(s, k) > 0 && membersOf(s, k).length >= needOf(s, k) }));
  return { ok: rev && depts.every((d) => d.ok), rev, depts };
}
export function goalProgress(s, g) {
  if (g.kind === "staff") return `${staffCount(s) + 1}/${g.v}`;
  if (g.kind === "depts") return `${s.depts.length}/${g.v}`;
  if (g.kind === "rev") return `あと${yen(Math.max(0, g.v - yearRevenue(s)))}`;
  if (g.kind === "ab") return `いま${Math.floor(Math.max(...s.people.map(topMain)))}`;
  return "";
}
function checkGoals(s, r) {
  while (s.goalIdx < D.GOALS.length && goalDone(s, D.GOALS[s.goalIdx])) {
    const g = D.GOALS[s.goalIdx];
    s.achieved.push({ key: g.key, t: s.t });
    r.news.unshift({ k: "good", text: `節目の目標「${g.text}」を達成した`, ids: [] });
    r.lead = { text: g.kind === "ipo" ? `${s.company}が上場した` : `節目の目標「${g.text}」を達成した`, ids: [], goal: true };
    if (g.kind === "ipo") r.events.push({ kind: "ipo" });
    s.goalIdx++;
  }
}

/* ===== 保存 ===== */
export function serialize(s) { return JSON.stringify(s); }
export function deserialize(txt) {
  const s = JSON.parse(txt);
  if (!s || !s.people || !s.boss) throw new Error("bad");
  return s;
}
