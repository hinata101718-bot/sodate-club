/* 人事のゲームの仕組み（2つ目の版）。画面には触らない。状態（s）を受け取って、進めたり変えたりする。
   お金の単位は「万円」。時間の単位は「月」。t=0 が1年目4月。
   企画書：docs/jinji/kikaku.md（2つ目の版） */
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
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
export const GRADES = ["D", "C", "B", "A", "S"];
const gi = (g) => GRADES.indexOf(g);

/* ===== 日付 ===== */
export const yearOf = (t) => Math.floor(t / 12) + 1;
export const monthOf = (t) => ((t + 3) % 12) + 1;
export const dateText = (t) => `${yearOf(t)}年目 ${monthOf(t)}月`;
export function yen(man, sign) {
  const v = Math.round(man);
  const pre = sign && v > 0 ? "+" : v < 0 ? "−" : "";
  const a = Math.abs(v);
  if (a >= 10000) { const oku = a / 10000; return pre + (oku >= 10 ? oku.toFixed(0) : oku.toFixed(1).replace(/\.0$/, "")) + "億"; }
  return pre + a.toLocaleString("ja-JP") + "万";
}

/* ===== 人 ===== */
export const fullName = (p) => `${p.fam} ${p.given}`;
export const callName = (s, p) => {
  if (!p) return "";
  const all = [...s.people, s.boss];
  return all.some((q) => q !== p && q.fam === p.fam) ? `${p.fam}${p.given.slice(0, 1)}` : p.fam;
};
const MAINS = ["tech", "sales", "plan", "admin"];
export const topMain = (p) => Math.max(...MAINS.map((k) => p.ab[k]));
/* 世間の相場：前の会社でもらっていそうな月給（応募者の希望のもと） */
export function marketPay(p) { return Math.round(18 + (p.age - 22) * 0.45 + topMain(p) * 0.16); }
function rankForAge(age, exp) { return !exp ? "TC" : age >= 40 ? "TM" : age >= 32 ? "TCL" : "TC"; }
function makeLook(s, sex) {
  return { h: sex === "f" ? pick(s, [1, 3, 3, 2, 0]) : pick(s, [0, 2, 0, 2, 4]), hc: ri(s, 0, 5), sk: ri(s, 0, 3), c: ri(s, 0, 5), g: rand(s) < 0.25 ? 1 : 0 };
}
function pickWish(s, grad) {
  const r = rand(s);
  if (grad) return r < 0.45 ? "dev" : r < 0.72 ? "sales" : r < 0.86 ? "plan" : r < 0.94 ? "pr" : "hr";
  if (r < 0.38) return "dev";
  if (r < 0.6) return "sales";
  return pick(s, ["plan", "pr", "acct", "ga", "labor", "strat", "legal", "hr"]);
}
export function makePerson(s, o = {}) {
  const sex = o.sex || (rand(s) < 0.45 ? "f" : "m");
  const grad = !!o.grad;
  const exp = grad ? false : o.exp != null ? o.exp : rand(s) < 0.6;
  const age = o.age || (grad ? ri(s, 22, 23) : exp ? ri(s, 26, 50) : ri(s, 22, 30));
  const boost = o.boost || 0;
  const L = grad ? rf(s, 12, 34) : exp ? rf(s, 30, 56) + boost : rf(s, 18, 40) + boost / 2;
  const ab = {};
  for (const a of D.ABILITIES) ab[a.key] = L + rf(s, -12, 12);
  const wish = o.wish || pickWish(s, grad);
  const d = D.deptOf(o.dept || wish);
  ab[d.main] += exp ? rf(s, 12, 26) : rf(s, 4, 12);
  ab[d.sub] += rf(s, 2, 8);
  if (exp) { ab.mgmt += (age - 25) * 0.5; ab.coach += (age - 25) * 0.4; }
  for (const k in ab) ab[k] = Math.round(clamp(ab[k], 5, 95));
  if (o.ab) Object.assign(ab, o.ab);
  const hops = grad ? 0 : exp ? (rand(s) < 0.18 ? ri(s, 3, 5) : ri(s, 0, 2)) : ri(s, 0, 1);
  const p = {
    id: uid(s), fam: o.fam || pick(s, D.FAMS), given: o.given || pick(s, sex === "f" ? D.GIVEN_F : D.GIVEN_M), sex, age,
    look: makeLook(s, sex), an: o.an != null ? o.an : ri(s, 0, 11), ab, pot: grad ? (rand(s) < 0.06 ? rf(s, 2.2, 2.6) : rf(s, 1.0, 1.9)) : rf(s, 0.7, 1.3),
    exp, grad, wish, salary: 0, rank: o.rank || rankForAge(age, exp), dept: null, team: null, mot: 65, attach: 30, ot: 15, otHist: [],
    months: 0, known: 0, anKnown: false, rng: null, last: null, movedAt: -99, moves: [], mentor: null, state: "ok", reason: null, reasonKnown: false,
    hist: [], isMe: false, hops, ambition: rand(s) < 0.5, len: rand(s) < 0.2 ? 1 : rand(s) < 0.25 ? -1 : 0, lenKnown: false, evalsLed: 0,
    evals: [], perf: 0, perfN: 0, perfYear: 0, cand: false, demote: false, leave: null, preLeave: null, sickMonths: 0, sickSign: false, softUntil: -1,
    joinT: 0, work: "", delivered: [], home: pick(s, ["near", "mid", "mid", "far"]), license: exp && rand(s) < 0.4 ? (ab.tech > ab.admin ? "tech" : "admin") : "none",
  };
  p.salary = clamp(Math.round(marketPay(p)), D.rankOf(p.rank).lo, D.rankOf(p.rank).hi + 6);
  return p;
}
export const histAdd = (s, p, text, kind) => { p.hist.push([s.t, text, kind || ""]); };

/* ===== 組織 ===== */
export const teamOf = (s, id) => s.teams.find((t) => t.id === id) || null;
export const deptRow = (s, k) => s.depts.find((d) => d.key === k) || null;
export const hasDept = (s, k) => !!deptRow(s, k);
export const P = (s, id) => s.people.find((p) => p.id === id) || (s.boss && s.boss.id === id ? s.boss : null);
export const staffCount = (s) => s.people.length;
export const membersOf = (s, k) => s.people.filter((p) => p.dept === k);
export const teamMembers = (s, tid) => s.people.filter((p) => p.team === tid);
export const teamsOf = (s, k) => s.teams.filter((t) => t.dept === k);
export const needOf = (s, k) => D.deptOf(k).need(staffCount(s));
export const active = (p) => !p.leave;
export function teamName(s, t) { return t ? t.name : ""; }
function teamLabel(s, dept, job) {
  const j = D.jobOf(job);
  const same = s.teams.filter((t) => t.dept === dept && t.job === job);
  let n = 1;
  while (same.some((t) => t.name === `${j.name}${n}チーム`)) n++;
  return j.dept === "dev" || j.dept === "sales" || j.dept === "plan" || j.dept === "hr" ? `${j.name}${n}チーム` : `${D.deptOf(dept).name}${n}チーム`;
}
export function createDept(s, k) {
  if (hasDept(s, k)) return null;
  s.depts.push({ key: k, gm: null });
  s.depts.sort((a, b) => D.DEPTS.findIndex((d) => d.key === a.key) - D.DEPTS.findIndex((d) => d.key === b.key));
  logYear(s, "org", `${D.deptName(k)}を作った`);
  return createTeam(s, k, D.jobsOf(k)[0].key);
}
export function createTeam(s, dept, job, app) {
  if (!hasDept(s, dept)) return null;
  const t = { id: "t" + uid(s), dept, job, name: teamLabel(s, dept, job), tm: null, fm: null, app: app || null, pause: -1 };
  s.teams.push(t);
  if (app) { const a = s.apps.find((x) => x.id === app); if (a) a.team = t.id; }
  return t;
}
export function removeTeam(s, tid) {
  const t = teamOf(s, tid);
  if (!t || teamMembers(s, tid).length) return false;
  if (s.projects.some((p) => p.team === tid && p.state === "active")) return false;
  for (const a of s.apps) if (a.team === tid) a.team = null;
  s.teams = s.teams.filter((x) => x !== t);
  return true;
}
/* 上司（問139・問143・問185） */
export function upperOfTeam(s, t) {
  if (t.fm) return P(s, t.fm);
  const d = deptRow(s, t.dept);
  return d && d.gm ? P(s, d.gm) : s.boss;
}
export function leaderOf(s, p) {
  if (!p || p.rank === "BOSS") return null;
  const d = deptRow(s, p.dept);
  if (p.rank === "GM" && d && d.gm === p.id) return s.boss;
  if (p.rank === "DM") return d && d.gm ? P(s, d.gm) : s.boss;
  if (p.rank === "FM" && isFM(s, p)) { if (p.dm) return P(s, p.dm) || (d && d.gm ? P(s, d.gm) : s.boss); return d && d.gm ? P(s, d.gm) : s.boss; }
  const t = teamOf(s, p.team);
  if (t) { if (t.tm && t.tm !== p.id) return P(s, t.tm); return upperOfTeam(s, t); }
  return d && d.gm && d.gm !== p.id ? P(s, d.gm) : s.boss;
}
export const isFM = (s, p) => s.teams.some((t) => t.fm === p.id);
export const isDM = (s, p) => s.people.some((q) => q.dm === p.id);
export function seatName(s, p) {
  if (!p) return "";
  if (p.rank === "BOSS") return "社長";
  const d = deptRow(s, p.dept);
  if (d && d.gm === p.id) return "GM";
  if (isDM(s, p)) return "DM";
  if (isFM(s, p)) return "FM";
  const t = teamOf(s, p.team);
  if (t && t.tm === p.id) return "TM";
  return p.rank === "TCL" ? "TC-L" : p.rank === "TC" ? "TC" : D.rankName(p.rank);
}
/* チームのまとまり（相性。問37・問38） */
const rk = (a, b) => (a < b ? a + "-" + b : b + "-" + a);
export function relOf(s, a, b) {
  const k = rk(a.id, b.id);
  if (!s.rel[k]) s.rel[k] = { b: D.compat(a.an, b.an) * 6 + Math.round(rf(s, -5, 5)), n: 0, k: 0 };
  return s.rel[k];
}
export function relView(s, a, b) {
  if (!a || !b || a === s.boss || b === s.boss) return "u";
  const r = relOf(s, a, b);
  if (r.k < 2) return "u";
  return r.n >= 6 ? "g" : r.n <= -6 ? "b" : "m";
}
function unitPeople(s, tid) {
  const t = teamOf(s, tid);
  const ms = teamMembers(s, tid).filter(active);
  const tm = t && t.tm ? P(s, t.tm) : null;
  return tm && !ms.includes(tm) && active(tm) ? [...ms, tm] : ms;
}
export function cohesion(s, tid) {
  const t = teamOf(s, tid);
  const all = unitPeople(s, tid);
  if (all.length < 2) return 0;
  const lead = t && t.tm ? P(s, t.tm) : null;
  let tot = 0, w = 0;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const ww = all[i] === lead || all[j] === lead ? 2 : 1;
    tot += relOf(s, all[i], all[j]).n * ww; w += ww;
  }
  return tot / w;
}
export function cohesionView(s, tid) {
  const all = unitPeople(s, tid);
  if (all.length < 2) return "m";
  let known = 0, n = 0;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { n++; if (relOf(s, all[i], all[j]).k >= 2) known++; }
  if (known < n / 2) return "u";
  const c = cohesion(s, tid);
  return c >= 4 ? "g" : c <= -4 ? "b" : "m";
}

/* ===== 力（チームの成果） ===== */
function jobAbility(p, job) {
  const j = D.jobOf(job);
  return p.ab[j.main] * 0.65 + p.ab[j.sub] * 0.35;
}
export function contrib(s, p, job) {
  if (!active(p)) return 0;
  let v = jobAbility(p, job);
  v *= 0.6 + p.mot / 250;
  if (s.t - p.movedAt < 3) v *= 0.8;
  if (s.people.some((q) => q.mentor === p.id)) v *= 0.9;
  if (s.t <= p.softUntil) v *= 0.5;
  v *= 1 + Math.min(p.ot, 90) / 300;
  if (p.isMe) v *= 0.5;
  return v;
}
export function teamPower(s, tid, override) {
  const t = teamOf(s, tid);
  if (!t) return 0;
  const ms = (override || s.people).filter((p) => p.team === tid && active(p));
  if (!ms.length) return 0;
  let f = 1 + cohesion(s, tid) / 100;
  const tm = t.tm ? P(s, t.tm) : null;
  if (tm && active(tm)) f *= 0.85 + tm.ab.mgmt / 300; else if (ms.length > 3) f *= 0.88;
  // FM・DM・GM の上司がいると、まとめる力で少し上がる
  let up = upperOfTeam(s, t), hops = 0;
  while (up && up !== s.boss && hops < 3) { if (active(up)) f *= 1 + clamp((up.ab.mgmt - 40) / 400, -0.05, 0.12); up = leaderOf(s, up); hops++; }
  const limit = 8 + ms.filter((p) => p.rank === "TCL").length * 2;
  if (ms.length > limit) f *= Math.max(0.6, 1 - 0.06 * (ms.length - limit));
  return sum(ms.map((p) => contrib(s, p, t.job))) * f;
}
export const jobPower = (s, job) => sum(s.teams.filter((t) => t.job === job).map((t) => teamPower(s, t.id)));
export function deptEff(s, k) {
  const n = membersOf(s, k).filter(active).length;
  if (!n) return 0;
  const need = Math.max(1, needOf(s, k));
  return clamp(sum(teamsOf(s, k).map((t) => teamPower(s, t.id))) / (need * 40), 0, 1.2);
}

/* ===== はじめる（問68） ===== */
export function newGame(company, myName, bossType, seed = Date.now() >>> 0) {
  const s = {
    v: D.VERSION, seed, nextId: 1, t: 0, company: company || "ミナトソフト", myName: myName || "高木", bossType: bossType || "ikioi",
    people: [], boss: null, alumni: [], depts: [], teams: [], rel: {}, projects: [], apps: [], appIdx: 1,
    budget: 250, allot: 500, actions: 4, applicants: [], naitei: [], seminar: 0, adDone: false, spend: { hire: 0, ad: 0 },
    pl: null, plHist: [], reports: [], pending: [], later: [], goalIdx: 0, achieved: [], evals: [], rank: null,
    rivals: D.RIVALS.map((r) => ({ ...r })), sound: true, years: [], yearLog: { case: [], people: [], org: [] }, cohorts: {},
    evalRound: null, raises: null, deficit: 0, freeze: false, hirePolicy: null, policy: null, policyBase: null, req: null, reqScore: 0,
    quitsYear: 0, joinYear: 0, lastNewApp: -12, missingSince: {}, joinedNow: [], promises: [],
  };
  s.boss = makePerson(s, { exp: true, age: 44, wish: "plan", sex: "m" });
  s.boss.rank = "BOSS"; s.boss.salary = 60; s.boss.anKnown = true;
  for (const k of ["dev", "sales", "hr"]) s.depts.push({ key: k, gm: null });
  const tDev = createTeam(s, "dev", "jdev");
  const tSal = createTeam(s, "sales", "jsales");
  createTeam(s, "hr", "recruit");
  s.yearLog = { case: [], people: [], org: [] };
  const me = makePerson(s, { exp: true, age: 38, wish: "hr", dept: "hr", fam: s.myName, rank: "GM", ab: { admin: 58, sales: 46, mgmt: 52, coach: 50 } });
  me.isMe = true; me.dept = "hr"; me.salary = 56; me.anKnown = true; me.months = 12; me.known = 12; me.joinT = -12;
  deptRow(s, "hr").gm = me.id;
  histAdd(s, me, "人事部 GM として入社", "rank");
  s.people.push(me);
  const dev = makePerson(s, { exp: true, age: 31, wish: "dev", dept: "dev", rank: "TM", ab: { tech: 58, wits: 52 } });
  const sal = makePerson(s, { exp: true, age: 29, wish: "sales", dept: "sales", rank: "TM", ab: { sales: 55, grit: 50 } });
  for (const [p, t] of [[dev, tDev], [sal, tSal]]) {
    p.dept = t.dept; p.team = t.id; t.tm = p.id; p.months = 6; p.known = 6; p.anKnown = true; p.salary = 32; p.attach = 50; p.joinT = -6;
    histAdd(s, p, `創業メンバーとして入社（${t.name}）`, "join");
    s.people.push(p);
  }
  s.cohorts[1] = { grads: [], mids: [] };
  s.apps.push({ id: "a1", name: D.APP_NAMES[1], sat: 62, contracts: 70, team: null, price: 5 });
  s.appIdx = 2;
  addProject(s, "S", tDev.id, 0.3);
  rankUpdate(s, true);
  s.policy = { key: "juku", text: D.POLICIES[1].text, year: 1 };
  s.policyBase = basePolicyStats(s);
  s.req = { from: 0, until: 5, items: [{ dept: "dev", n: 2, base: 1 }], judged: false };
  s.actions = actionsMax(s);
  s.pending.push({ kind: "boss", title: "社長から", text: "まずは開発をあと2人。求人は「採用」から出せる。" });
  return s;
}

/* ===== 面接・面談の回数（問24・問65） ===== */
export function actionsMax(s) {
  let n = 4;
  for (const p of membersOf(s, "hr")) if (!p.isMe && active(p)) n += clamp(Math.round(2 + p.ab.admin / 45), 2, 4);
  return n;
}

/* ===== 受託案件（問127・問147・問160・問189・問192） ===== */
function projName(s) {
  for (let i = 0; i < 20; i++) {
    const n = `${pick(s, D.CLIENTS)}の${pick(s, D.THINGS)}`;
    if (!s.projects.some((p) => p.name === n && p.state === "active")) return n;
  }
  return `${pick(s, D.CLIENTS)}の${pick(s, D.THINGS)}`;
}
export function makeLead(s, size) {
  const z = D.SIZES[size];
  const sp = s.people.filter((p) => teamOf(s, p.team)?.job === "jsales");
  const skill = sp.length ? avg(sp.map((p) => p.ab.sales)) : 40;
  return { id: "p" + uid(s), name: projName(s), size, value: Math.round(z.value * (0.85 + skill / 250) * rf(s, 0.9, 1.1)), months: z.months, need: z.need };
}
export function addProject(s, size, tid, prog = 0, lead) {
  const L = lead || makeLead(s, size);
  const pr = { ...L, team: tid, progress: prog, start: s.t, deadline: s.t + L.months, cost: 0, revenue: Math.round(L.value * prog), out: 0, state: "active", late: false, members: [] };
  s.projects.push(pr);
  return pr;
}
function jdevTeams(s) { return s.teams.filter((t) => t.job === "jdev"); }
function teamFree(s, t) {
  const avail = teamMembers(s, t.id).filter(active).length;
  const used = sum(s.projects.filter((p) => p.team === t.id && p.state === "active").map((p) => p.need));
  return avail - used;
}
/* 受けられるか：人が足りない分は半分まで外注で埋める */
export function placeLead(s, L) {
  const ts = jdevTeams(s).filter((t) => t.pause < s.t).map((t) => ({ t, free: teamFree(s, t) })).sort((a, b) => b.free - a.free);
  if (!ts.length) return null;
  const best = ts[0];
  if (best.free >= 1 && best.free + Math.ceil(L.need * 0.75) >= L.need) return best.t;
  return null;
}
export const WORK = 40;
export const OUT_COST = 65;

/* ===== 自社アプリ（問161・問190・問240） ===== */
export function appRevenue(s) { return sum(s.apps.map((a) => a.contracts * a.price)); }

/* ===== 1か月進める ===== */
export function advance(s) {
  const r = { t: s.t, news: [], caseNews: [], lead: null, joined: [], left: [], events: [] };
  const say = (k, text, ids) => r.news.push({ k, text, ids: ids || [] });
  const sayCase = (k, text) => r.caseNews.push({ k, text });
  const N = staffCount(s);

  // 休みに入る・戻る
  for (const p of s.people) {
    if (p.preLeave && p.preLeave.from === s.t) {
      p.leave = { kind: p.preLeave.kind, from: s.t, until: s.t + p.preLeave.len };
      histAdd(s, p, p.preLeave.kind === "baby" ? `育休（${p.preLeave.len}か月）` : `介護休業（${p.preLeave.len}か月）`, "leave");
      say("info", `${callName(s, p)}が${p.preLeave.kind === "baby" ? "育休" : "介護休業"}に入った`, [p.id]);
      logYear(s, "people", `${callName(s, p)}が${p.preLeave.kind === "baby" ? "育休" : "介護休業"}に入った`);
      p.attach = clamp(p.attach + 10, 0, 100);
      p.preLeave = null;
    }
    if (p.leave && s.t >= p.leave.until) {
      const k = p.leave.kind;
      p.leave = null; p.softUntil = k === "sick" ? s.t + 3 : -1; p.ot = 0;
      say("in", `${callName(s, p)}が復帰した`, [p.id]);
      if (k === "sick") r.events.push({ kind: "sickBack", pid: p.id, pri: 3 });
    }
  }

  // 残業（問167）
  const ga = deptEff(s, "ga");
  for (const t of s.teams) {
    const ms = teamMembers(s, t.id).filter(active);
    const tmP = t.tm ? P(s, t.tm) : null;
    const all = tmP && active(tmP) && !ms.includes(tmP) ? [...ms, tmP] : ms;
    if (!all.length) continue;
    let load = 1;
    if (t.job === "jdev") { const prs = s.projects.filter((p) => p.team === t.id && p.state === "active"); const own = sum(prs.map((p) => (p.need - (p.out || 0)) * (p.late ? 1.3 : 1))); load = prs.length ? own / Math.max(1, all.length) + (prs.some((p) => p.late) ? 0.25 : 0) : 0.3; }
    else if (t.job === "adev") { const a = s.apps.find((x) => x.team === t.id); load = a ? 0.8 + a.contracts / (all.length * 120) : 0.6; }
    else if (t.job === "jsales" || t.job === "asales") load = 0.9 + N / (all.length * 40);
    else { const need = Math.max(1, needOf(s, t.dept)); load = need / membersOf(s, t.dept).filter(active).length; }
    const base = clamp(14 + (load - 1) * 50 - ga * 6, 0, 100);
    for (const p of all) {
      let o = base + rf(s, -6, 6) - (p.ab.grit - 50) / 8;
      if (s.t <= p.softUntil || (p.otCap && p.otCap >= s.t)) o = Math.min(o, 15);
      p.ot = Math.round(clamp(o, 0, 110));
      p.otHist.push(p.ot); if (p.otHist.length > 6) p.otHist.shift();
    }
  }
  for (const p of s.people) if (!p.team && active(p)) { p.ot = Math.round(clamp(15 + rf(s, -5, 10), 0, 60)); p.otHist.push(p.ot); if (p.otHist.length > 6) p.otHist.shift(); }
  for (const p of s.people) if (!active(p)) p.ot = 0;

  // 受託：新しい引き合い（営業が取ってくる）
  const salesP = jobPower(s, "jsales");
  let leads = salesP / 60 * rf(s, 0.6, 1.4) + (salesP === 0 ? 0.15 : 0);
  let nLeads = Math.floor(leads) + (rand(s) < leads % 1 ? 1 : 0);
  let caseRev = 0, outCost = 0;
  for (let i = 0; i < nLeads; i++) {
    const size = N >= 22 && rand(s) < 0.14 ? "L" : rand(s) < 0.4 + Math.min(0.2, N / 100) ? "M" : "S";
    const L = makeLead(s, size);
    if (size === "L") { if (!s.pending.some((e) => e.kind === "meet") && !r.events.some((e) => e.kind === "meet")) r.events.push({ kind: "meet", sub: "big", lead: L, pri: 1 }); continue; }
    const t = placeLead(s, L);
    if (t) { const pr = addProject(s, size, t.id, 0, L); sayCase("in", `${pr.name}を受注した（${yen(pr.value)}）`); logYear(s, "case", `${pr.name}を受注した`); }
    else { sayCase("bad", `人が足りず、${L.name}の案件を断った`); logYear(s, "case", `${L.name}の案件を断った`); }
  }
  // 受託：進める（問150）
  for (const t of jdevTeams(s)) {
    const prs = s.projects.filter((p) => p.team === t.id && p.state === "active").sort((a, b) => a.deadline - b.deadline);
    if (!prs.length) continue;
    const ms = teamMembers(s, t.id).filter(active);
    const power = teamPower(s, t.id);
    const per = ms.length ? power / ms.length : 0;
    let freeN = ms.length;
    const payPer = ms.length ? sum(ms.map((p) => p.salary)) / ms.length : 0;
    let msIdx = 0;
    for (const pr of prs) {
      const own = Math.min(pr.need, freeN); freeN -= own;
      const out = pr.need - own;
      pr.out = out;
      pr.members = ms.slice(msIdx, msIdx + own).map((p) => p.id); msIdx += own;
      const work = own * per + out * WORK * 0.95;
      const total = pr.need * pr.months * WORK;
      const before = pr.progress;
      pr.progress = Math.min(1, pr.progress + work / total);
      const rv = pr.value * (pr.progress - before);
      pr.revenue += rv; caseRev += rv;
      pr.cost += own * payPer * 1.15 + out * OUT_COST; outCost += out * OUT_COST;
      for (const id of pr.members) { const p = P(s, id); if (p) p.work = `${pr.name}（${D.jobOf(t.job).name}）`; }
      if (!pr.late && s.t >= pr.deadline && pr.progress < 1) { pr.late = true; sayCase("warn", `${pr.name}が遅れている`); }
      else if (pr.late && pr.progress < 1) sayCase("warn", `${pr.name}が${s.t - pr.deadline + 1}か月遅れている`);
      if (pr.progress >= 1) {
        pr.state = "done"; pr.doneT = s.t;
        const profit = Math.round(pr.value - pr.cost);
        sayCase("good", `${pr.name}を納品した（利益 ${yen(profit, true)}）`);
        logYear(s, "case", `${pr.name}を納品した（利益 ${yen(profit, true)}）`);
        const ids = [...new Set([...pr.members, t.tm].filter(Boolean))];
        for (const id of ids) { const p = P(s, id); if (p) { histAdd(s, p, `${pr.name}を納品`, "case"); p.delivered.push({ t: s.t, name: pr.name, late: pr.late }); p.perf += pr.late ? 0.15 : 0.4; } }
        if (!r.lead || r.lead.kind !== "goal") r.lead = { text: `${pr.name}を納品した`, ids: ids.slice(0, 2), kind: "case" };
      }
    }
    for (const p of ms.slice(msIdx)) p.work = "次の案件を待っている";
  }
  if (s.projects.length > 60) s.projects = s.projects.filter((p) => p.state === "active" || s.t - (p.doneT ?? p.start) < 18);
  // 自社アプリ
  let newCon = 0;
  const aSales = jobPower(s, "asales");
  const satSum = sum(s.apps.map((a) => a.sat)) || 1;
  for (const a of s.apps) {
    const t = a.team ? teamOf(s, a.team) : null;
    const pw = t ? teamPower(s, t.id) * (1 + 0.2 * deptEff(s, "plan")) : 0;
    const need = 40 + a.contracts * 0.25;
    const tgt = t ? 40 + 55 * (1 - Math.exp(-pw / need)) : a.sat - 3;
    const s0 = a.sat;
    a.sat = clamp(a.sat + (tgt - a.sat) * 0.18, 10, 98);
    const nc = (aSales / 22) * (a.sat / satSum) * (a.sat / 100 + 0.3) * (1 + 0.3 * deptEff(s, "pr")) + (aSales === 0 ? 0.4 : 0);
    const churn = a.contracts * clamp(0.045 - a.sat / 100 * 0.04, 0.004, 0.05);
    const c0 = a.contracts;
    a.contracts = Math.max(0, a.contracts + nc - churn);
    newCon += Math.round(a.contracts) - Math.round(c0);
    if (t) for (const p of teamMembers(s, t.id)) p.work = `『${a.name}』の改善`;
    if (Math.round(a.sat) - Math.round(s0) <= -3) sayCase("warn", `『${a.name}』の満足度が下がった（${Math.round(a.sat)}%）`);
  }
  for (const t of s.teams) if (["jsales", "asales"].includes(t.job)) for (const p of teamMembers(s, t.id)) p.work = t.job === "jsales" ? `新規営業（見込み ${nLeads}件）` : "アプリの契約の営業";
    else if (!["jdev", "adev"].includes(t.job)) for (const p of teamMembers(s, t.id)) p.work = D.jobOf(t.job).name === "採用" ? "採用と面接" : `${D.jobOf(t.job).name}の仕事`;
  for (const p of s.people) if (!active(p)) p.work = p.leave.kind === "sick" ? "休職中" : p.leave.kind === "baby" ? "育休中" : "介護休業中";

  // 損益（問146）
  const appRev = appRevenue(s);
  const server = sum(s.apps.map((a) => a.contracts)) * 0.3 + 10;
  const salaries = sum(s.people.map((p) => (p.leave && p.leave.kind !== "sick" ? 0 : p.salary))) + s.boss.salary;
  const otPay = sum(s.people.map((p) => (p.salary / 160) * 1.25 * p.ot));
  let bonus = 0;
  const m = monthOf(s.t);
  if (m === 9 || m === 12) bonus = payBonus(s, r);
  const rent = 20 + N * 2.5;
  const adv = 8 + N * 0.6 + (s.spend.ad || 0);
  const otherRaw = 12 + N * 2 + (caseRev + appRev) * 0.04;
  const acctSave = otherRaw * 0.35 * deptEff(s, "acct");
  const other = otherRaw - acctSave;
  const hireCost = s.spend.hire || 0;
  const pl = {
    t: s.t, caseRev, appRev, rev: caseRev + appRev, out: outCost, server, cogs: outCost + server,
    salaries, otPay, bonus, labor: salaries + otPay + bonus, hire: hireCost, rent, adv, other, acctSave,
  };
  pl.op = pl.rev - pl.cogs - pl.labor - pl.hire - pl.rent - pl.adv - pl.other;
  pl.n = N; pl.otAvg = avg(s.people.filter(active).map((p) => p.ot));
  pl.newCon = newCon; pl.contracts = Math.round(sum(s.apps.map((a) => a.contracts)));
  pl.dept = deptPL(s, pl);
  const prev = s.plHist[s.plHist.length - 1] || null;
  s.plHist.push(pl); if (s.plHist.length > 48) s.plHist.shift();
  s.pl = pl; r.pl = pl; r.plPrev = prev;
  s.spend = { hire: 0, ad: 0 };
  // 赤字（問187）
  const op12 = sum(s.plHist.slice(-12).map((x) => x.op));
  if (pl.op < 0 && s.t >= 12) { s.deficit++; if (s.deficit >= 3 && !s.freeze && op12 < 0) { s.freeze = true; r.events.push({ kind: "boss", title: "社長から", text: "赤字が3か月続いている。黒字に戻るまで、採用は止める。", pri: 1 }); } if (s.deficit === 6 && op12 < 0) r.events.push({ kind: "meet", sub: "deficit", pri: 1 }); }
  else { s.deficit = 0; if (s.freeze) { s.freeze = false; say("good", "黒字に戻り、採用を再開した"); } }

  // 人ごと：伸び・相性・やる気・体調
  const relEv = [];
  for (const t of s.teams) {
    const all = unitPeople(s, t.id);
    const good = teamPower(s, t.id) > 0 && cohesion(s, t.id) > 2;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const rl = relOf(s, all[i], all[j]);
      const before = rl.k >= 2 ? (rl.n >= 6 ? "g" : rl.n <= -6 ? "b" : "m") : "u";
      rl.n = clamp(rl.n + (rl.b - rl.n) * 0.15 + (good ? 0.4 : -0.1) + rf(s, -1, 1), -30, 30);
      rl.k++;
      const after = rl.k >= 2 ? (rl.n >= 6 ? "g" : rl.n <= -6 ? "b" : "m") : "u";
      if (after !== before && (after === "g" || after === "b")) relEv.push({ a: all[i], b: all[j], v: after, t });
    }
  }
  for (const e of relEv.slice(0, 3)) say(e.v === "g" ? "good" : "bad", `${callName(s, e.a)}と${callName(s, e.b)}${e.v === "g" ? "の息が合ってきた" : "がかみ合わない"}（${e.t.name}）`, [e.a.id, e.b.id]);
  const labor = deptEff(s, "labor");
  const ups = [];
  for (const p of s.people) {
    p.months++; p.known++;
    if (p.known >= 3) p.anKnown = true;
    const before = { ...p.ab };
    const t = teamOf(s, p.team);
    const job = t ? t.job : D.jobsOf(p.dept)[0].key;
    const j = D.jobOf(job);
    if (active(p)) {
      const ageF = p.age < 25 ? 1.6 : p.age < 30 ? 1.3 : p.age < 35 ? 1 : p.age < 45 ? 0.7 : p.age < 55 ? 0.45 : 0.25;
      const lead = leaderOf(s, p);
      const men = p.mentor ? P(s, p.mentor) : null;
      let k = 0.3 * ageF * p.pot * (1 + (lead && lead !== s.boss ? lead.ab.coach : 30) / 150) * (0.6 + p.mot / 200);
      if (men) k *= 1.25 + Math.max(0, relOf(s, p, men).n) / 60 + men.ab.coach / 400;
      if (t) { const tcl = teamMembers(s, t.id).some((q) => q.rank === "TCL" && q !== p); if (tcl && p.months < 24) k *= 1.1; }
      p.ab[j.main] = clamp(p.ab[j.main] + k * rf(s, 0.5, 1.5) * (1 - p.ab[j.main] / 112), 0, 100);
      p.ab[j.sub] = clamp(p.ab[j.sub] + k * 0.6 * rf(s, 0.4, 1.4) * (1 - p.ab[j.sub] / 112), 0, 100);
      if (D.rankIdx(p.rank) >= 2) { p.ab.mgmt = clamp(p.ab.mgmt + k * 0.4 * rand(s), 0, 100); p.ab.coach = clamp(p.ab.coach + k * 0.3 * rand(s), 0, 100); }
      if (s.people.some((q) => q.mentor === p.id)) p.ab.coach = clamp(p.ab.coach + k * 0.4 * rand(s), 0, 100);
      p.ab.grit = clamp(p.ab.grit + k * 0.15 * rand(s), 0, 100);
      if (p.grad && p.pot > 2.1 && p.months >= 6 && p.months <= 36 && rand(s) < 0.04 && !p.boom) {
        p.boom = true; p.ab[j.main] = clamp(p.ab[j.main] + 10, 0, 100);
        say("up", `${callName(s, p)}が大きく伸びた。${D.abName(j.main)}が${Math.round(p.ab[j.main])}になった`, [p.id]);
        histAdd(s, p, "大きく伸びた", "event");
        logYear(s, "people", `新卒の${callName(s, p)}が大きく伸びた`);
      }
      const gain = Math.floor(p.ab[j.main]) - Math.floor(before[j.main]);
      if (gain >= 2 && p.known >= 6) ups.push({ p, k: j.main, a: Math.floor(before[j.main]), b: Math.floor(p.ab[j.main]) });
      if (men && p.months >= 12) { p.mentor = null; }
      // 評価のための成果
      p.perf += contrib(s, p, job) / (34 + D.rankIdx(p.rank === "BOSS" ? "GM" : p.rank) * 5);
      p.perfN++;
    }
    // やる気・愛着
    const lead = leaderOf(s, p);
    const wishOk = p.wish === p.dept;
    const relL = lead && lead !== s.boss ? relOf(s, p, lead).n : 0;
    const peers = t ? unitPeople(s, t.id).filter((q) => q !== p) : [];
    const relP = peers.length ? avg(peers.map((q) => relOf(s, p, q).n)) : 0;
    const recentMoves = p.moves.filter((x) => s.t - x < 12).length;
    const band = D.rankOf(p.rank === "BOSS" ? "GM" : p.rank);
    const payF = clamp(((p.salary - marketPay(p)) / Math.max(10, marketPay(p))) * 40, -12, 12);
    let tgt = 58 + (wishOk ? 8 : p.months > 6 && p.wish ? -4 : 0) + D.rankIdx(p.rank) * 2 + relL * 0.7 + relP * 0.35 - Math.max(0, p.ot - 40) * 0.45
      - (recentMoves > 2 ? 8 : 0) + payF + (p.mentor ? 4 : 0) + p.attach * 0.08;
    if (p.isMe) tgt = 75;
    if (active(p)) p.mot = clamp(p.mot + (tgt - p.mot) * (0.25 - labor * 0.06) + rf(s, -3, 3), 0, 100);
    p.attach = clamp(p.attach + 0.4 + (wishOk ? 0.5 : 0) - (p.mot < 40 ? 1.2 : 0), 0, 100);
    p.last = before;
    // 体調（問168）
    if (active(p) && !p.isMe) {
      if (p.ot >= 80) p.sickMonths++; else p.sickMonths = Math.max(0, p.sickMonths - 1);
      if (p.sickMonths >= 2 && !p.sickSign) { p.sickSign = true; r.events.push({ kind: "sickSign", pid: p.id, pri: 2 }); }
      else if (p.sickSign && p.sickMonths >= 3 && rand(s) < 0.45) {
        const len = ri(s, 2, 6);
        p.leave = { kind: "sick", from: s.t + 1, until: s.t + 1 + len }; p.sickSign = false; p.sickMonths = 0;
        histAdd(s, p, `休職（${len}か月）`, "leave");
        say("bad", `${callName(s, p)}が体調を崩して休職した（${len}か月）`, [p.id]);
        logYear(s, "people", `${callName(s, p)}が休職した`);
        if (rand(s) < 0.2) { p.state = "leaving"; p.exitKind = "sick"; }
      } else if (p.sickSign && p.ot < 60) p.sickSign = false;
    }
    // 育休・介護の知らせ（問169）
    if (active(p) && !p.preLeave && !p.isMe && !p.leave) {
      const babyP = p.age >= 27 && p.age <= 40 ? 0.006 : 0;
      const careP = p.age >= 45 && p.age <= 58 ? 0.003 : 0;
      if (rand(s) < babyP + careP) {
        const kind = rand(s) < babyP / (babyP + careP) ? "baby" : "care";
        p.preLeave = { kind, from: s.t + 6, len: kind === "baby" ? ri(s, 6, 12) : ri(s, 3, 6) };
        r.events.push({ kind: "leaveNotice", pid: p.id, pri: 3 });
      }
    }
  }
  ups.sort((a, b) => b.b - b.a - (a.b - a.a));
  for (const u of ups.slice(0, 2)) say("up", `${callName(s, u.p)}の${D.abName(u.k)}が上がった（${u.a}→${u.b}）`, [u.p.id]);

  // 残業の多いチーム（問151・問226）
  const hot = s.teams.map((t) => ({ t, o: avg(unitPeople(s, t.id).map((p) => p.ot)) })).filter((x) => x.o >= 45 && unitPeople(s, x.t.id).length >= 2 && !(x.t.warnAt > s.t - 4)).sort((a, b) => b.o - a.o)[0];
  if (hot) { hot.t.warnAt = s.t; r.events.push({ kind: "otHigh", tid: hot.t.id, o: Math.round(hot.o), pri: 2 }); }

  // 辞める（問15・問50・問90）
  for (const p of [...s.people]) {
    if (p.state === "leaving") { retire(s, p, p.exitKind || p.reason || "mood", r); continue; }
    if (p.isMe || !active(p)) continue;
    if (p.state === "ok" && p.mot < 38 && rand(s) < 0.3 * (1 - p.attach / 150) * (1 - labor * 0.4) * (p.hops >= 3 ? 1.6 : 1)) { p.state = "sign"; p.reason = reasonOf(s, p); p.reasonKnown = false; }
    else if (p.state === "sign" && p.mot > 52) p.state = "ok";
    else if (p.state === "sign" && p.mot < 32 && rand(s) < 0.4) { p.state = "notice"; p.reason = reasonOf(s, p); r.events.push({ kind: "quit", pid: p.id, pri: 0 }); }
    if (p.state === "sign") say("warn", `${callName(s, p)}が辞めたがっている`, [p.id]);
    // 転職して出ていく人（キャリアのため）
    if (p.state === "ok" && p.hops >= 1 && p.months > 24 && rand(s) < 0.006) { p.state = "notice"; p.reason = "job"; r.events.push({ kind: "quit", pid: p.id, pri: 0 }); }
  }
  // 応募者の期限
  for (const a of [...s.applicants]) {
    a.left--;
    if (a.left <= 0) { s.applicants = s.applicants.filter((x) => x !== a); if (a.stage !== "doc") say("info", `${callName(s, a.p)}が他社に決めた`); }
  }
  for (const id of s.joinedNow) { const p = P(s, id); if (p) { say("in", `${callName(s, p)}が入社した（${D.deptName(p.dept)}）`, [p.id]); r.joined.push(p.id); } }
  s.joinedNow = [];
  // 出戻り（問171）
  for (const al of s.alumni) {
    if (al.back || !["job", "retire", "vol"].includes(al.kind) || al.kind === "retire" || s.t - al.t < 24 || al.p.attach < 55) continue;
    if (rand(s) < 0.015) { al.back = true; const a = makeReturnee(s, al); if (a) { s.applicants.push(a); say("info", `${fullName(al.p)}が出戻りで応募してきた`, []); } }
  }
  // 社長の要望の期限
  if (s.req && !s.req.judged && s.t >= s.req.until) judgeReq(s, r);
  // 採用を任せる（問156）
  if (s.hirePolicy) autoHire(s, r);
  // 新しい部がいるのに無い（問236）
  for (const d of D.DEPTS) {
    if (needOf(s, d.key) > 0 && !hasDept(s, d.key)) { s.missingSince[d.key] = s.missingSince[d.key] ?? s.t; say("warn", `${d.name}がいなくて困っている`); if (s.t - s.missingSince[d.key] === 3) r.events.push({ kind: "meet", sub: "newDept", dept: d.key, pri: 1 }); }
    else delete s.missingSince[d.key];
  }
  // 新しい自社アプリ（問191）
  if (N >= 12 && s.t - s.lastNewApp >= 14 && s.apps.length < 1 + Math.floor(N / 25) && rand(s) < 0.15) { s.lastNewApp = s.t; r.events.push({ kind: "meet", sub: "newApp", name: D.APP_NAMES[s.appIdx % D.APP_NAMES.length], pri: 1 }); }
  // ときどき来る相談
  randomEvent(s, r);

  // 季節
  if (m === 9) startEval(s, r, "H1");
  if (m === 3) { startEval(s, r, "H2"); yearEnd(s, r); }
  checkGoals(s, r);
  s.t++;
  s.adDone = false;
  const nm = monthOf(s.t);
  if (nm === 4) springStart(s, r);
  if (nm === 7) r.events.push({ kind: "seminar", season: true });
  if (nm === 10) { autumnGrads(s, r); newReq(s, r); }
  s.actions = actionsMax(s);

  // できごとは月に多くて3件（問199）。季節の行事は数えない
  const season = r.events.filter((e) => e.season);
  const rest = [...s.later.map((e) => ({ ...e, aged: (e.aged || 0) + 1 })), ...r.events.filter((e) => !e.season)].sort((a, b) => (a.pri ?? 5) - (b.pri ?? 5));
  const take = rest.slice(0, 3);
  s.later = rest.slice(3).filter((e) => (e.pri ?? 5) <= 1 || (e.aged || 0) < 2);
  r.events = [...take, ...season];
  r.staff = s.people.length;
  if (!r.lead) { const n = r.news.find((x) => x.k === "good" || x.k === "in" || x.k === "up") || r.caseNews[0] || r.news[0]; if (n) r.lead = { text: n.text.replace(/（.*）$/, ""), ids: n.ids || [] }; }
  s.reports.push(r); if (s.reports.length > 36) s.reports.shift();
  s.pending.push(...r.events);
  return r;
}

/* 部ごとの損益（問162） */
function deptPL(s, pl) {
  const out = {};
  for (const d of s.depts) {
    const ms = membersOf(s, d.key);
    const cost = sum(ms.map((p) => p.salary + (p.salary / 160) * 1.25 * p.ot));
    let rev = 0, extra = 0, note = "";
    if (d.key === "dev") { rev = pl.rev; extra = pl.cogs; }
    if (d.key === "hr") note = `採用 ${s.joinedNow.length}人`;
    if (d.key === "acct") note = `その他の費用を ${yen(-pl.acctSave)}`;
    if (d.key === "ga") note = "残業を少し減らした";
    if (d.key === "labor") note = "辞める人を減らした";
    if (d.key === "pr") note = "応募と契約を増やした";
    if (d.key === "plan") note = "開発の出来を上げた";
    if (d.key === "legal") note = "契約のもめごとを防いだ";
    if (d.key === "strat") note = "上場の準備";
    if (d.key === "sales") note = `受注 ${s.projects.filter((p) => p.start === s.t).length}件・契約 ${pl.newCon >= 0 ? "+" : ""}${pl.newCon}`;
    out[d.key] = { rev, cost: cost + extra, profit: rev - cost - extra, note };
  }
  return out;
}

/* ===== 辞める ===== */
export function reasonOf(s, p) {
  const c = [];
  const l = leaderOf(s, p);
  if (l && l !== s.boss) c.push(["boss", -relOf(s, p, l).n - 4]);
  const t = teamOf(s, p.team);
  const peers = t ? unitPeople(s, t.id).filter((q) => q !== p) : [];
  if (peers.length) c.push(["peer", -Math.min(...peers.map((q) => relOf(s, p, q).n)) - 8]);
  c.push(["busy", (p.ot - 50) / 2]);
  if (p.wish && p.wish !== p.dept && p.months >= 6) c.push(["wish", 6]);
  c.push(["pay", (1 - p.salary / marketPay(p)) * 60]);
  const lastEval = p.evals[p.evals.length - 1];
  if (lastEval && gi(lastEval.final) < gi(lastEval.self)) c.push(["eval", 5 + 3 * (gi(lastEval.self) - gi(lastEval.final))]);
  c.sort((a, b) => b[1] - a[1]);
  return c[0][1] > 0 ? c[0][0] : "mood";
}
export function retire(s, p, kind, r) {
  s.people = s.people.filter((x) => x !== p);
  for (const t of s.teams) { if (t.tm === p.id) t.tm = null; if (t.fm === p.id) t.fm = null; }
  for (const d of s.depts) if (d.gm === p.id) d.gm = null;
  for (const q of s.people) { if (q.mentor === p.id) q.mentor = null; if (q.dm === p.id) q.dm = null; if (q.team && q.team === p.team) { const rl = relOf(s, p, q); q.mot = clamp(q.mot - (rl.n >= 6 ? 8 : 3), 0, 100); } }
  const ek = kind === "retire" ? "retire" : kind === "vol" ? "vol" : kind === "sick" ? "sick" : kind === "job" ? "job" : kind;
  const big = p.hist.find((h) => h[2] === "case");
  let sayText;
  if (ek === "retire") sayText = D.EXIT_SAY.retire(p.joinT <= 0 ? 10 : null);
  else if (ek === "job") sayText = D.EXIT_SAY.job(big ? big[1].replace(/を納品$/, "の案件") : null);
  else if (ek === "vol") sayText = D.EXIT_SAY.vol;
  else if (ek === "sick") sayText = D.EXIT_SAY.sick;
  else sayText = D.EXIT_SAY.bad[p.id % D.EXIT_SAY.bad.length];
  histAdd(s, p, D.EXIT_KIND[ek] || "退職", "exit");
  const al = { p: JSON.parse(JSON.stringify(p)), t: s.t, kind: ek, label: D.EXIT_KIND[ek] || "退職", say: sayText, seat: seatName(s, p), team: teamOf(s, p.team)?.name || D.deptName(p.dept) };
  s.alumni.push(al);
  s.quitsYear += ek === "retire" ? 0 : 1;
  if (r) {
    r.news.push({ k: "out", text: `${callName(s, p)}が退職した（${D.EXIT_KIND[ek] || "退職"}）`, ids: [] });
    r.left.push(p.id);
    r.events.push({ kind: "farewell", alumni: s.alumni.length - 1, season: true });
  }
  logYear(s, "people", `${callName(s, p)}が退職した`);
  return al;
}

/* ===== 組織を変える（問33・問183・問200） ===== */
export function moveTo(s, pid, dept, tid) {
  const p = P(s, pid);
  if (!p || p.isMe || p === s.boss) return false;
  tid = tid || null;
  if (p.dept === dept && p.team === tid) return false;
  clearSeats(s, p);
  p.dept = dept; p.team = tid; p.movedAt = s.t; p.moves.push(s.t);
  const t = teamOf(s, tid);
  if (t && !t.tm && p.rank === "TM") t.tm = p.id;
  if (p.mentor) { const m = P(s, p.mentor); if (!m || m.dept !== dept) p.mentor = null; }
  for (const q of s.people) if (q.mentor === p.id && q.dept !== dept) q.mentor = null;
  histAdd(s, p, `${t ? t.name : D.deptName(dept)}へ異動`, "move");
  return true;
}
function clearSeats(s, p) {
  for (const t of s.teams) { if (t.tm === p.id) t.tm = null; if (t.fm === p.id) t.fm = null; }
  for (const d of s.depts) if (d.gm === p.id) d.gm = null;
  for (const q of s.people) if (q.dm === p.id) q.dm = null;
  p.dm = null;
}
/* 異動の目安（問33・問119） */
export function previewMove(s, pid, dept, tid) {
  const p = P(s, pid);
  if (!p) return null;
  const from = p.dept, fromT = p.team;
  const moved = s.people.map((x) => (x === p ? { ...x, dept, team: tid || null, movedAt: s.t } : x));
  const t = teamOf(s, tid);
  const others = t ? unitPeople(s, t.id).filter((x) => x !== p) : membersOf(s, dept).filter((x) => x !== p).slice(0, 4);
  const rels = others.slice(0, 6).map((o) => ({ id: o.id, name: callName(s, o), v: relView(s, p, o) }));
  const pct = (a, b) => (a > 0 ? Math.round(((b - a) / a) * 100) : b > 0 ? 100 : 0);
  const to = t ? pct(teamPower(s, t.id), teamPower(s, t.id, moved)) : 0;
  const fromTeam = teamOf(s, fromT);
  const fromP = fromTeam && fromT !== tid ? pct(teamPower(s, fromTeam.id), teamPower(s, fromTeam.id, moved)) : 0;
  return { rels, to, from: fromP, fromName: fromTeam ? fromTeam.name : "" };
}
/* 昇格（問133・問193）と降格（問194） */
export function promoteOptions(s, pid) {
  const p = P(s, pid);
  if (!p || p.isMe || p === s.boss) return [];
  const out = [];
  const ri0 = D.rankIdx(p.rank);
  const d = deptRow(s, p.dept);
  if (p.cand) {
    if (p.rank === "TC") out.push({ rank: "TCL", text: "TC-L に昇格" });
    if (p.rank === "TCL" || (p.rank === "TC" && false)) {
      for (const t of teamsOf(s, p.dept)) if (!t.tm) out.push({ rank: "TM", team: t.id, text: `TM に昇格（${t.name}）` });
      out.push({ rank: "TM", newTeam: true, text: "TM に昇格（新しいチームを作る）" });
    }
    if (p.rank === "TM") {
      const free = teamsOf(s, p.dept).filter((t) => !t.fm && teamMembers(s, t.id).length >= 3);
      if (free.length >= 2) out.push({ rank: "FM", text: `FM に昇格（${Math.min(5, free.length)}チームをまとめる）` });
    }
    if (p.rank === "FM") {
      const fms = s.people.filter((q) => q.dept === p.dept && isFM(s, q) && !q.dm && q !== p && s.teams.filter((t) => t.fm === q.id).length >= 2);
      if (fms.length >= 1 && s.teams.filter((t) => t.fm === p.id).length >= 2) out.push({ rank: "DM", text: `DM に昇格（FM ${fms.length + 1}人をまとめる）` });
    }
    if (ri0 >= 2 && d && !d.gm && p.rank !== "GM" && membersOf(s, p.dept).length >= 8) out.push({ rank: "GM", text: `GM に昇格（${D.deptName(p.dept)}の部長）` });
  } else if (d && !d.gm && ri0 >= 3 && membersOf(s, p.dept).length >= 8) out.push({ rank: "GM", text: `GM に昇格（${D.deptName(p.dept)}の部長）` });
  if (p.demote && ri0 > 0) out.push({ rank: D.RANKS[ri0 - 1].key, down: true, text: `${D.rankName(D.RANKS[ri0 - 1].key)} に降格` });
  return out;
}
export function promote(s, pid, opt) {
  const p = P(s, pid);
  if (!p) return null;
  const before = p.salary;
  const up = !opt.down;
  if (up) {
    clearSeats(s, p);
    if (opt.rank === "TM") {
      let t = opt.team ? teamOf(s, opt.team) : null;
      if (opt.newTeam) { const cur = teamOf(s, p.team); t = createTeam(s, p.dept, cur ? cur.job : D.jobsOf(p.dept)[0].key); }
      if (t) { p.team = t.id; t.tm = p.id; }
    }
    if (opt.rank === "FM") { p.team = null; teamsOf(s, p.dept).filter((t) => !t.fm && teamMembers(s, t.id).length >= 3).slice(0, 5).forEach((t) => (t.fm = p.id)); }
    if (opt.rank === "DM") { p.team = null; s.people.filter((q) => q.dept === p.dept && isFM(s, q) && !q.dm && q !== p).slice(0, 5).forEach((q) => (q.dm = p.id)); }
    if (opt.rank === "GM") { p.team = null; deptRow(s, p.dept).gm = p.id; }
    const wasTM = p.rank;
    p.rank = opt.rank;
    if (wasTM === "TM" && opt.rank === "FM") { /* チームの TM は空席になる */ }
    const band = D.rankOf(p.rank);
    p.salary = Math.max(p.salary + Math.ceil(band.step * 2), band.lo);
    p.mot = clamp(p.mot + 15, 0, 100);
    p.cand = false;
    histAdd(s, p, `${D.rankName(p.rank)}に昇格`, "rank");
    logYear(s, "people", `${callName(s, p)}が${D.rankName(p.rank)}に昇格した`);
    for (const q of s.people) if (q !== p && q.dept === p.dept && q.age > p.age + 2 && q.months > p.months && D.rankIdx(q.rank) <= D.rankIdx(p.rank)) q.mot = clamp(q.mot - 8, 0, 100);
  } else {
    clearSeats(s, p);
    const t = teamOf(s, p.team);
    if (!t || t.dept !== p.dept) { const tt = teamsOf(s, p.dept)[0]; p.team = tt ? tt.id : null; }
    p.rank = opt.rank;
    const band = D.rankOf(p.rank);
    p.salary = Math.min(p.salary - Math.ceil(band.step), band.hi);
    p.mot = clamp(p.mot - 20, 0, 100);
    p.demote = false;
    histAdd(s, p, `${D.rankName(p.rank)}に降格`, "rank");
  }
  return { before, after: p.salary, up };
}
export const isNewbie = (p) => p.months < 12 && !p.isMe;
export function mentorCands(s, pid) {
  const p = P(s, pid);
  if (!p) return [];
  return s.people.filter((q) => q !== p && q.dept === p.dept && q.months >= 12 && !q.isMe && active(q) && !s.people.some((r) => r.mentor === q.id && r !== p));
}
export function setMentor(s, pid, mid) {
  const p = P(s, pid);
  if (!p) return false;
  p.mentor = mid || null;
  if (mid) { const m = P(s, mid); histAdd(s, m, `${callName(s, p)}の指導役`, "event"); }
  return true;
}
/* 面談（問50） */
export function talk(s, pid) {
  const p = P(s, pid);
  if (!p || s.actions <= 0) return null;
  s.actions--;
  p.mot = clamp(p.mot + 6, 0, 100);
  p.attach = clamp(p.attach + 2, 0, 100);
  p.reason = reasonOf(s, p); p.reasonKnown = true;
  return { reason: p.reason, worried: p.state !== "ok" || p.mot < 45 };
}

/* ===== 評価（問131〜134・問164〜166・問193〜196） ===== */
function trueGrade(p) {
  const v = p.perfN ? p.perf / p.perfN : 1;
  return v >= 1.18 ? "S" : v >= 1.04 ? "A" : v >= 0.9 ? "B" : v >= 0.76 ? "C" : "D";
}
function evalComment(s, p, g) {
  const t = teamOf(s, p.team);
  const since = s.t - 6;
  const dl = p.delivered.filter((x) => x.t > since);
  if (dl.length && gi(g) >= 3) return `${g}　${dl[0].name}を納品した${dl.some((x) => x.late) ? "" : "。納期も守った"}`;
  if (t && t.job === "jsales" && gi(g) >= 2) return `${g}　受注を重ねた`;
  if (t && t.job === "asales") return `${g}　${gi(g) >= 3 ? "契約を大きく増やした" : "契約は安定。新規は少ない"}`;
  return `${g}　${pick(s, D.EVAL_SAY[g])}`;
}
function startEval(s, r, kind) {
  const rows = [];
  for (const p of s.people) {
    if (p.isMe || p.perfN === 0) continue;
    const tg = trueGrade(p);
    const lead = leaderOf(s, p);
    const len = lead && lead !== s.boss ? lead.len : 0;
    let first = tg;
    if (len > 0 && rand(s) < 0.65) first = GRADES[Math.min(4, gi(tg) + 1)];
    if (len < 0 && rand(s) < 0.65) first = GRADES[Math.max(0, gi(tg) - 1)];
    let self = tg;
    if (p.ambition && rand(s) < 0.5) self = GRADES[Math.min(4, gi(tg) + 1)];
    rows.push({ pid: p.id, by: lead && lead !== s.boss ? lead.id : null, first, final: first, self, comment: evalComment(s, p, first).replace(/^./, first), ot: p.ot, team: p.team });
    if (lead && lead !== s.boss) lead.evalsLed++;
  }
  const budget = Math.round(sum(rows.map((x) => { const p = P(s, x.pid); return D.rankOf(p.rank).step * 1.4; })));
  s.evalRound = { kind, t: s.t, rows, budget, sMax: Math.max(1, Math.round(rows.length * 0.1)), done: false };
  for (const p of s.people) { p.perfYear += p.perf; p.perf = 0; p.perfN = 0; if (p.evalsLed >= 4) p.lenKnown = true; }
  r.events.push({ kind: "eval", season: true });
}
export function raiseOf(s, row) {
  const p = P(s, row.pid);
  const st = D.rankOf(p.rank).step;
  return Math.round({ S: 3, A: 2, B: 1, C: 0, D: -1 }[row.final] * st);
}
export function evalUsage(s) {
  const er = s.evalRound;
  if (!er) return null;
  const used = sum(er.rows.map((x) => Math.max(0, raiseOf(s, x))));
  const sN = er.rows.filter((x) => x.final === "S").length;
  return { used, budget: er.budget, sN, sMax: er.sMax, over: er.kind === "H2" && used > er.budget, sOver: sN > er.sMax };
}
export function setGrade(s, pid, g) {
  const row = s.evalRound && s.evalRound.rows.find((x) => x.pid === pid);
  if (row) row.final = g;
}
export function confirmEval(s) {
  const er = s.evalRound;
  if (!er || er.done) return null;
  const u = evalUsage(s);
  if (u.over || u.sOver) return { ok: false, u };
  const res = { up: 0, down: 0 };
  for (const row of er.rows) {
    const p = P(s, row.pid);
    if (!p) continue;
    p.evals.push({ t: er.t, kind: er.kind, first: row.first, final: row.final, self: row.self });
    const diff = gi(row.final) - gi(row.self);
    if (diff < 0) { p.mot = clamp(p.mot + diff * 7, 0, 100); p.attach = clamp(p.attach - 3, 0, 100); res.down++; }
    else { p.mot = clamp(p.mot + 4, 0, 100); res.up++; }
    const last2 = p.evals.slice(-2).map((e) => e.final);
    if (row.final === "S" || (last2.length === 2 && last2.every((g) => gi(g) >= 3))) p.cand = D.rankIdx(p.rank) < 5;
    if (last2.length === 2 && last2.every((g) => g === "D")) p.demote = true;
    if (er.kind === "H2") p.pendRaise = raiseOf(s, row);
    p.lastGrade = row.final;
  }
  er.done = true;
  s.lastEvalKind = er.kind;
  return { ok: true, res };
}
/* ボーナス（問198）：会社の利益×評価で自動 */
function payBonus(s, r) {
  const prof = sum(s.plHist.slice(-5).map((x) => x.op));
  const pay = sum(s.people.map((p) => p.salary));
  const pool = clamp(prof * 0.3 + pay * 0.6, pay * 0.3, pay * 2);
  const f = pool / pay;
  let tot = 0;
  for (const p of s.people) { const g = p.lastGrade || "B"; tot += p.salary * f * ({ S: 1.5, A: 1.2, B: 1, C: 0.8, D: 0.6 }[g]); if (f < 0.6) p.mot = clamp(p.mot - 3, 0, 100); }
  r.news.push({ k: f >= 1 ? "good" : "info", text: `ボーナスを出した（給料の${f.toFixed(1)}か月分）`, ids: [] });
  return tot;
}

/* ===== 採用（問10・問25・問41〜46・問61・問66・問156・問157・問171・問211・問216） ===== */
function rangeOf(s, v, w) { const lo = clamp(Math.round(v - rf(s, 0, w)), 0, 100); return [lo, clamp(lo + w, 0, 100)]; }
export const rangeText = (r) => { const a = D.grade(r[0]), b = D.grade(r[1]); return a === b ? a : `${a}〜${b}`; };
export function rankBoost(s) { const r = s.rank ? s.rank.mine : 9; return 1 + (9 - r) * 0.05; }
function makeApplicant(s, grad, base) {
  const p = base || makePerson(s, { grad, boost: (rankBoost(s) - 1) * 40 });
  const strong = topMain(p) >= 60;
  const others = [...Array(12).keys()].filter((i) => i !== p.an);
  const cands = [p.an, others.splice(ri(s, 0, others.length - 1), 1)[0], others.splice(ri(s, 0, others.length - 1), 1)[0]].sort((a, b) => a - b);
  const want = grad ? 19 + ri(s, 0, 1) : Math.round(marketPay(p) * rf(s, 1.02, 1.15));
  const rival = rand(s) < (strong ? 0.5 : 0.1) * (grad ? 1.2 : 1);
  const a = {
    id: p.id, p, grad, stage: "doc", left: grad ? 2 : strong ? 1 : 2, asked: [], memos: [], cands, cands0: [...cands], want, wantKnown: false, wishKnown: !grad,
    rival, rivalName: rival ? pick(s, s.rivals.slice(0, 6)).name : null, rng: {}, comment: null, target: null, tags: [], back: false,
  };
  for (const ab of D.ABILITIES) a.rng[ab.key] = rangeOf(s, p.ab[ab.key], 30);
  // 迷いどころ（問157）
  if (!grad) {
    const lead = targetLeader(s, p.wish);
    if (strong && lead && D.compat(p.an, lead.an) <= -1) a.tags.push("rel");
    const peers = membersOf(s, p.wish).filter((q) => D.rankIdx(q.rank) <= D.rankIdx(p.rank));
    if (peers.length && want > Math.max(...peers.map((q) => q.salary)) + 2) a.tags.push("pay");
    if (p.hops >= 3) a.tags.push("hop");
  }
  return a;
}
function targetLeader(s, dept) {
  const ts = teamsOf(s, dept);
  const t = ts.find((x) => x.tm);
  return t ? P(s, t.tm) : deptRow(s, dept)?.gm ? P(s, deptRow(s, dept).gm) : null;
}
function makeReturnee(s, al) {
  const p = JSON.parse(JSON.stringify(al.p));
  p.id = uid(s); p.age += Math.floor((s.t - al.t) / 12);
  for (const k of MAINS) p.ab[k] = clamp(p.ab[k] + 8, 0, 100);
  p.ab.mgmt = clamp(p.ab.mgmt + 6, 0, 100);
  p.state = "ok"; p.mot = 70; p.leave = null; p.preLeave = null; p.team = null; p.mentor = null; p.dm = null; p.cand = false; p.demote = false;
  p.perf = 0; p.perfN = 0; p.ot = 15; p.otHist = []; p.sickMonths = 0; p.sickSign = false;
  histAdd(s, p, "出戻りで応募", "event");
  const a = makeApplicant(s, false, p);
  a.back = true; a.cands = [p.an]; a.cands0 = [p.an]; a.wishKnown = true;
  for (const ab of D.ABILITIES) { const v = p.ab[ab.key]; a.rng[ab.key] = [clamp(Math.round(v - 5), 0, 100), clamp(Math.round(v + 5), 0, 100)]; }
  return a;
}
export function adApplicants(s, amount) { return Math.round((amount / 14) * (1 + deptEff(s, "pr") * 0.5) * rankBoost(s)); }
export function postAd(s, amount) {
  amount = Math.round(amount);
  if (s.adDone || s.freeze || amount <= 0 || amount > s.budget) return null;
  s.budget -= amount; s.adDone = true; s.spend.hire += amount;
  const n = clamp(Math.round(adApplicants(s, amount) * rf(s, 0.75, 1.25)), 0, 12);
  const list = [];
  for (let i = 0; i < n; i++) { const a = makeApplicant(s, false); s.applicants.push(a); list.push(a); }
  return list;
}
export function holdSeminar(s, amount) {
  amount = Math.round(amount);
  if (amount > s.budget || s.freeze) return false;
  s.budget -= amount; s.seminar = amount; s.spend.hire += amount;
  return true;
}
export const appOf = (s, id) => s.applicants.find((a) => a.id === id);
export function startInterview(s, id) {
  const a = appOf(s, id);
  if (!a || s.actions <= 0) return false;
  if (a.stage !== "doc" && a.stage !== "first") return false;
  s.actions--;
  a.inRound = a.stage === "doc" ? "first" : "final";
  a.qLeft = a.inRound === "first" ? 2 : 1;
  if (a.inRound === "final") {
    a.target = a.target || (hasDept(s, a.p.wish) ? a.p.wish : "dev");
    const lead = targetLeader(s, a.target);
    if (lead) { const v = relOf(s, a.p, lead).b; a.comment = { id: lead.id, text: v >= 5 ? D.LEADER_SAYS.good : v >= -4 ? D.LEADER_SAYS.mid : D.LEADER_SAYS.bad, v: v >= 5 ? "g" : v >= -4 ? "m" : "b" }; }
    else a.comment = { id: null, text: "社長：いいんじゃないか。", v: "m" };
  }
  return true;
}
export function questionsFor(s, a) { return D.QUESTIONS.filter((q) => !a.asked.includes(q.key)); }
const lvl = (v) => (v >= 60 ? "hi" : v >= 40 ? "mid" : "lo");
function narrow(a, k, w = 10) { const v = a.p.ab[k]; const lo = clamp(Math.round(v - w / 2), 0, 100); a.rng[k] = [lo, clamp(lo + w, 0, 100)]; }
function strikeAnimal(s, a, keep) {
  const wrong = a.cands.filter((x) => x !== a.p.an);
  if (wrong.length) { const w = pick(s, wrong); a.cands = a.cands.filter((x) => x !== w); }
}
export function ask(s, id, key) {
  const a = appOf(s, id);
  if (!a || !a.inRound || a.qLeft <= 0 || a.asked.includes(key)) return null;
  a.asked.push(key); a.qLeft--;
  const p = a.p, A2 = D.ANSWERS2;
  let say = "", memo = "";
  const mk = D.deptOf(p.wish).main;
  if (key === "trouble") { say = pick(s, (a.grad ? D.ANSWERS.troubleGrad : D.ANSWERS.trouble)[lvl(p.ab.grit)]); narrow(a, "grit"); strikeAnimal(s, a); memo = `粘り強さ：${D.grade(p.ab.grit)}${a.cands.length === 1 ? `　動物：${D.ANIMALS[a.cands[0]].name}` : ""}`; }
  else if (key === "skill") { say = (a.grad ? D.ANSWERS.skillGrad : D.ANSWERS.skill)[mk][lvl(p.ab[mk])]; narrow(a, mk); memo = `${D.abName(mk)}：${D.grade(p.ab[mk])}`; }
  else if (key === "junior") { say = D.ANSWERS.junior[lvl((p.ab.coach + p.ab.mgmt) / 2)]; narrow(a, "coach", 14); narrow(a, "mgmt", 14); memo = `育成力：${rangeText(a.rng.coach)}　マネジメント力：${rangeText(a.rng.mgmt)}`; }
  else if (key === "holiday") { say = D.ANSWERS.holiday[p.an]; a.cands = [p.an]; memo = `動物：${D.ANIMALS[p.an].name}`; }
  else if (key === "want") { say = `${D.deptOf(p.wish).name}の仕事がしたいです。` + (a.grad ? D.ANSWERS.wantTailGrad : D.ANSWERS.wantTail)[lvl(p.ab.wits)]; a.wishKnown = true; narrow(a, "wits", 14); memo = `希望：${D.deptOf(p.wish).name}　地頭：${rangeText(a.rng.wits)}`; }
  else if (key === "pay") { say = `月給${a.want}万くらいを考えています。` + (a.rival ? "ほかの会社からも、お話をいただいています。" : ""); a.wantKnown = true; memo = `希望の月給：${a.want}万` + (a.rival ? `　${a.rivalName}も内定` : ""); }
  else if (key === "quit") {
    if (a.grad) say = A2.quit.grad[lvl(p.ab.grit)];
    else say = p.hops >= 3 ? A2.quit.many : p.hops === 0 ? A2.quit.grow : pick(s, [A2.quit.boss, A2.quit.grow, A2.quit.pay]);
    memo = a.grad ? `粘り強さ：${rangeText(a.rng.grit)}` : `転職 ${p.hops}回`;
    if (!a.grad && p.hops >= 3 && !a.tags.includes("hop")) a.tags.push("hop");
  }
  else if (key === "boss") { say = A2.boss[p.an]; strikeAnimal(s, a); strikeAnimal(s, a); memo = a.cands.length === 1 ? `動物：${D.ANIMALS[a.cands[0]].name}` : `動物：${a.cands.map((i) => D.ANIMALS[i].name).join("か")}`; }
  else if (key === "ot") { say = A2.ot[lvl(p.ab.grit)]; narrow(a, "grit"); memo = `粘り強さ：${D.grade(p.ab.grit)}`; }
  else if (key === "best") { say = A2.best[lvl((p.ab[mk] + p.ab.wits) / 2)]; narrow(a, mk, 14); narrow(a, "wits", 14); memo = `${D.abName(mk)}：${rangeText(a.rng[mk])}　地頭：${rangeText(a.rng.wits)}`; }
  else if (key === "role") { say = A2.role[lvl(p.ab.mgmt)]; narrow(a, "mgmt"); memo = `マネジメント力：${D.grade(p.ab.mgmt)}`; }
  else if (key === "study") { say = A2.study[p.pot >= 1.3 ? "hi" : p.pot >= 0.95 ? "mid" : "lo"]; memo = `伸びしろ：${p.pot >= 1.3 ? "大きい" : p.pot >= 0.95 ? "ふつう" : "小さい"}`; }
  else if (key === "future") { say = p.ambition ? A2.future.up : rand(s) < 0.5 ? A2.future.keep : A2.future.wish(D.deptOf(p.wish).name); a.wishKnown = true; memo = p.ambition ? "上を目指している" : "現場志向"; }
  else if (key === "license") { say = A2.license[p.license]; if (p.license !== "none") narrow(a, p.license, 14); memo = p.license === "tech" ? `技術力：${rangeText(a.rng.tech)}` : p.license === "admin" ? `事務力：${rangeText(a.rng.admin)}` : "資格なし"; }
  else if (key === "home") { say = A2.home[p.home]; memo = p.home === "far" ? "通勤が遠い" : "通勤は問題ない"; }
  a.memos.push(memo);
  if (a.qLeft <= 0) { a.stage = a.inRound; a.inRound = null; }
  return { say, memo };
}
export function delegateFirst(s, id) {
  const a = appOf(s, id);
  const hrp = membersOf(s, "hr").filter((p) => !p.isMe && active(p)).sort((x, y) => y.ab.admin - x.ab.admin)[0];
  if (!a || !hrp || a.stage !== "doc" || s.actions <= 0) return null;
  startInterview(s, id);
  const res = [];
  for (let i = 0; i < 2; i++) { const q = pick(s, questionsFor(s, a)); res.push(ask(s, id, q.key)); }
  const eye = (hrp.ab.admin + hrp.ab.wits) / 2;
  const good = topMain(a.p) >= 50;
  const rec = rand(s) < 0.55 + eye / 200 ? (good ? "pass" : "drop") : good ? "drop" : "pass";
  a.rec = { by: hrp.id, v: rec };
  return { by: hrp, res, rec };
}
export function dropApplicant(s, id) { s.applicants = s.applicants.filter((a) => a.id !== id); }
export function offerChance(s, a, pay) {
  const ratio = pay / a.want;
  let pr = 0.5 + (ratio - 1) * 4;
  if (a.rival) pr = 0.35 + (pay / (a.want * 1.06) - 1) * 5 + (rankBoost(s) - 1);
  if (a.back) pr += 0.25;
  return clamp(pr, 0.05, 0.96);
}
export function offer(s, id, dept, team, pay) {
  const a = appOf(s, id);
  if (!a || a.stage !== "final") return null;
  const ok = rand(s) < offerChance(s, a, pay);
  dropApplicant(s, id);
  if (!ok) return { ok: false, a };
  const p = a.p;
  p.salary = Math.round(pay);
  const band = D.rankOf(p.rank);
  if (p.salary > band.hi + 4 && p.rank !== "GM") p.rank = D.RANKS[Math.min(4, D.rankIdx(p.rank) + 1)].key;
  p.mot = clamp(65 + (pay / a.want - 1) * 60, 40, 95);
  p.dept = dept; p.team = team || null;
  p.rng = a.rng; p.anKnown = a.cands.length === 1;
  s.spend.hire += a.grad ? 10 : 25;
  if (a.grad) { s.naitei.push(p); return { ok: true, a, grad: true }; }
  join(s, p, a.back);
  return { ok: true, a };
}
function join(s, p, back) {
  if (!hasDept(s, p.dept)) p.dept = "dev";
  const t = teamOf(s, p.team);
  if (t && t.dept !== p.dept) p.team = null;
  if (p.team && !teamOf(s, p.team).tm && p.rank === "TM") teamOf(s, p.team).tm = p.id;
  p.movedAt = s.t; p.months = 0; p.joinT = s.t; p.known = back ? 6 : 0;
  histAdd(s, p, `${back ? "出戻りで" : p.grad ? "新卒" : "中途"}入社（${t ? t.name : D.deptName(p.dept)}）`, "join");
  s.people.push(p);
  s.joinYear++;
  s.joinedNow.push(p.id);
  const y = yearOf(s.t);
  s.cohorts[y] = s.cohorts[y] || { grads: [], mids: [] };
  (p.grad ? s.cohorts[y].grads : s.cohorts[y].mids).push(p.id);
}
/* 採用を任せる（問156）：方針 { dept, n, exp, max } */
export function setHirePolicy(s, pol) { s.hirePolicy = pol; }
function autoHire(s, r) {
  const pol = s.hirePolicy;
  const hrp = membersOf(s, "hr").filter((p) => !p.isMe && active(p));
  if (!hrp.length || s.freeze) return;
  const eye = avg(hrp.map((p) => (p.ab.admin + p.ab.wits) / 2));
  if (!s.adDone && s.applicants.filter((a) => !a.grad).length < pol.n * 2 && s.budget >= pol.n * 16) postAd(s, pol.n * 16);
  let hired = 0;
  for (const a of [...s.applicants]) {
    if (a.grad || a.stage !== "doc" || hired >= pol.n || a.tags.length) continue;
    if (pol.exp && !a.p.exp) continue;
    const est = topMain(a.p) + rf(s, -1, 1) * (100 - eye) / 3;
    if (est < 45 || a.want > pol.max) continue;
    a.stage = "final";
    const team = teamsOf(s, pol.dept).sort((x, y) => teamMembers(s, x.id).length - teamMembers(s, y.id).length)[0];
    const res = offer(s, a.id, pol.dept, team ? team.id : null, a.want);
    if (res && res.ok) hired++;
  }
  if (hired) r.news.push({ k: "in", text: `人事部が${hired}人を採用した（任せた方針）`, ids: [] });
}

/* ===== できごと ===== */
function randomEvent(s, r) {
  if (s.people.length < 6 || rand(s) > 0.3) return;
  const opts = [];
  const late = s.people.find((p) => !p.isMe && active(p) && p.ab.grit < 35 && p.mot < 50);
  if (late) opts.push({ kind: "late", pid: late.id, pri: 4 });
  const harsh = s.people.find((p) => { const t = s.teams.find((x) => x.tm === p.id); return t && p.ab.coach < 35 && teamMembers(s, t.id).length >= 3; });
  if (harsh) opts.push({ kind: "harsh", pid: harsh.id, pri: 4 });
  if (opts.length) r.events.push(pick(s, opts));
}
export function moveSuggestion(s, p) {
  if (p.wish && p.wish !== p.dept && hasDept(s, p.wish)) { const t = teamsOf(s, p.wish)[0]; return { dept: p.wish, team: t ? t.id : null }; }
  const t = teamsOf(s, p.dept).find((x) => x.id !== p.team);
  if (t) return { dept: p.dept, team: t.id };
  const d = s.depts.find((x) => x.key !== p.dept && x.key !== "hr");
  if (d) { const tt = teamsOf(s, d.key)[0]; return { dept: d.key, team: tt ? tt.id : null }; }
  return null;
}
export function resolve(s, ev, choice) {
  const p = ev.pid ? P(s, ev.pid) : null;
  if (ev.kind === "quit") {
    if (!p) return "";
    if (choice === "move") {
      const dst = moveSuggestion(s, p);
      if (dst) moveTo(s, p.id, dst.dept, dst.team);
      if (p.reason !== "job" && rand(s) < 0.85) { p.state = "ok"; p.mot = clamp(p.mot + 18, 0, 100); return `${callName(s, p)}は残ることになった`; }
    } else if (choice === "talk") {
      if (s.actions > 0) s.actions--;
      if (rand(s) < (p.reason === "job" ? 0.15 : 0.35) + p.attach / 200 + (p.reasonKnown ? 0.15 : 0)) { p.state = "ok"; p.mot = clamp(p.mot + 14, 0, 100); return `${callName(s, p)}は残ることになった`; }
    }
    p.state = "leaving"; p.exitKind = p.reason === "job" ? "job" : p.reason;
    return choice === "accept" ? `${callName(s, p)}の退職届けを受け取った` : `${callName(s, p)}の気持ちは変わらなかった`;
  }
  if (ev.kind === "late") {
    const peers = p ? s.people.filter((q) => q !== p && q.team === p.team) : [];
    if (choice === "warn" && p) { p.mot = clamp(p.mot - 6, 0, 100); p.ab.grit = clamp(p.ab.grit + 3, 0, 100); for (const q of peers) q.mot = clamp(q.mot + 2, 0, 100); }
    else for (const q of peers) q.mot = clamp(q.mot - 3, 0, 100);
    return "";
  }
  if (ev.kind === "harsh") {
    const t = p ? s.teams.find((x) => x.tm === p.id) : null;
    const ms = t ? teamMembers(s, t.id).filter((q) => q !== p) : [];
    if (choice === "warn" && p) { p.mot = clamp(p.mot - 6, 0, 100); p.ab.coach = clamp(p.ab.coach + 3, 0, 100); for (const q of ms) q.mot = clamp(q.mot + 4, 0, 100); }
    else for (const q of ms) q.mot = clamp(q.mot - 5, 0, 100);
    return "";
  }
  if (ev.kind === "otHigh") {
    const t = teamOf(s, ev.tid);
    if (!t) return "";
    if (choice === "pause") { t.pause = s.t + 3; return `${t.name}は3か月、新しい案件を受けない`; }
    if (choice === "hire") return "採用で人を足す";
    for (const q of teamMembers(s, t.id)) q.mot = clamp(q.mot - 3, 0, 100);
    return "";
  }
  if (ev.kind === "sickSign") {
    if (!p) return "";
    if (choice === "rest") { p.otCap = s.t + 3; p.sickMonths = 0; p.sickSign = false; p.mot = clamp(p.mot + 4, 0, 100); return `${callName(s, p)}の残業を3か月減らす`; }
    return "";
  }
  if (ev.kind === "sickBack") {
    if (!p) return "";
    if (choice && choice !== "same") { const t = teamOf(s, choice); if (t) moveTo(s, p.id, t.dept, t.id); return `${callName(s, p)}は${t.name}で復帰した`; }
    return `${callName(s, p)}は元のチームで復帰した`;
  }
  if (ev.kind === "meet") return resolveMeet(s, ev, choice);
  return "";
}
/* 経営会議（問234〜236・問242） */
function resolveMeet(s, ev, choice) {
  if (ev.sub === "big") {
    const L = ev.lead;
    if (choice === "decline") { const sp = s.people.filter((p) => teamOf(s, p.team)?.job === "jsales"); for (const p of sp) p.mot = clamp(p.mot - 5, 0, 100); logYear(s, "case", `${L.name}の案件を見送った`); return `${L.name}の案件を見送った`; }
    let t = jdevTeams(s).sort((a, b) => teamFree(s, b) - teamFree(s, a))[0];
    if (!t) t = createTeam(s, "dev", "jdev");
    if (choice === "internal") {
      const gap = L.need - Math.max(0, teamFree(s, t));
      const donors = s.people.filter((p) => p.dept === "dev" && p.team !== t.id && !isTMof(s, p) && active(p)).sort((a, b) => b.ab.tech - a.ab.tech).slice(0, Math.max(0, gap));
      for (const p of donors) moveTo(s, p.id, "dev", t.id);
    }
    if (choice === "hire") { s.req = s.req || { items: [] }; s.req.items.push({ dept: "dev", n: Math.max(1, L.need - Math.max(0, teamFree(s, t))), base: membersOf(s, "dev").length }); }
    const pr = addProject(s, "L", t.id, 0, L);
    logYear(s, "case", `${pr.name}を受注した（${yen(pr.value)}）`);
    return `${pr.name}を受注した`;
  }
  if (ev.sub === "newApp") {
    if (choice !== "yes") return "";
    const a = { id: "a" + uid(s), name: ev.name, sat: 45, contracts: 0, team: null, price: 5 };
    s.apps.push(a); s.appIdx++;
    const t = createTeam(s, "dev", "adev", a.id);
    logYear(s, "org", `『${a.name}』のチームを作った`);
    return `『${a.name}』の開発チームを作った。TM とメンバーを組織図で置く`;
  }
  if (ev.sub === "deficit") {
    if (choice === "vol") {
      const n = Math.max(1, Math.round(staffCount(s) * 0.1));
      const vols = s.people.filter((p) => !p.isMe && deptRow(s, p.dept)?.gm !== p.id).sort((a, b) => topMain(b) - a.attach / 2 - (topMain(a) - b.attach / 2)).slice(0, n);
      let cost = 0;
      for (const p of vols) { cost += p.salary * 6; retire(s, p, "vol", null); }
      for (const p of s.people) p.mot = clamp(p.mot - 8, 0, 100);
      s.spend.ad += 0; s.volCost = (s.volCost || 0) + cost;
      s.deficit = 0;
      logYear(s, "people", `希望退職で${vols.length}人が辞めた`);
      return `希望退職で${vols.length}人が辞めた（上乗せ ${yen(cost)}）`;
    }
    s.reqScore -= 2;
    return "希望退職は募らなかった";
  }
  if (ev.sub === "newDept") {
    if (choice !== "yes") return "";
    createDept(s, ev.dept);
    return `${D.deptName(ev.dept)}を作った`;
  }
  return "";
}
const isTMof = (s, p) => s.teams.some((t) => t.tm === p.id);

/* ===== 一年 ===== */
export function logYear(s, kind, text) { if (s.yearLog) s.yearLog[kind].push({ t: s.t, text }); }
function basePolicyStats(s) {
  const ph = s.plHist.slice(-12);
  return { contracts: sum(s.apps.map((a) => a.contracts)), caseRev: sum(ph.map((x) => x.caseRev)) || 1, staff: staffCount(s) };
}
function policyDone(s) {
  const pol = s.policy; if (!pol) return 0.5;
  const ph = s.plHist.slice(-12);
  if (pol.key === "app") return clamp(sum(s.apps.map((a) => a.contracts)) / Math.max(1, s.policyBase.contracts * 1.5), 0, 1);
  if (pol.key === "juku") return clamp(sum(ph.map((x) => x.caseRev)) / Math.max(1, s.policyBase.caseRev * 1.3), 0, 1);
  if (pol.key === "profit") { const lr = sum(ph.map((x) => x.labor)) / Math.max(1, sum(ph.map((x) => x.rev))); return clamp(1 - (lr - 0.6) * 3, 0, 1); }
  const rate = s.quitsYear / Math.max(1, staffCount(s));
  return clamp(1 - (rate - 0.1) * 5, 0, 1);
}
function springStart(s, r) {
  for (const p of [...s.people]) {
    p.age++;
    if (p.age >= 60 && !p.isMe) retire(s, p, "retire", r);
  }
  s.boss.age++;
  // 4月の昇給（3月の評価から）
  for (const p of s.people) if (p.pendRaise) { const b = D.rankOf(p.rank); p.salary = clamp(p.salary + p.pendRaise, b.lo - 2, b.hi); p.pendRaise = 0; }
  // 勤続表彰の印
  // 今年度の方針（問174・問176・問177・問227）
  const t = s.bossType;
  const ph = s.plHist.slice(-12);
  const lr = sum(ph.map((x) => x.labor)) / Math.max(1, sum(ph.map((x) => x.rev)));
  let key = t === "suji" ? "profit" : t === "hito" ? "people" : "juku";
  if (lr > 0.7) key = "profit"; else if (s.apps.length && rand(s) < 0.4) key = "app"; else if (s.quitsYear > staffCount(s) * 0.12) key = "people";
  s.policy = { key, text: D.POLICIES.find((x) => x.key === key).text, year: yearOf(s.t) };
  s.policyBase = basePolicyStats(s);
  s.quitsYear = 0; s.joinYear = 0;
  const gs = s.naitei; s.naitei = [];
  for (const p of gs) join(s, p);
  r.events.push({ kind: "entrance", ids: gs.map((p) => p.id), season: true });
  const cands = s.people.filter((p) => p.cand || p.demote);
  if (cands.length) r.events.push({ kind: "promoSeason", ids: cands.map((p) => p.id), season: true });
  newReq(s, r);
}
/* 社長の要望（半年ごと。問23） */
function newReq(s, r) {
  const N = staffCount(s);
  const big = s.bossType === "ikioi" ? 1.4 : s.bossType === "hito" ? 0.8 : 1;
  const growN = Math.max(2, Math.round(Math.min(N * 0.3, 5 + N * 0.12) * big));
  const items = [];
  const devShare = Math.max(1, Math.round(growN * 0.55));
  items.push({ dept: "dev", n: devShare, base: membersOf(s, "dev").length });
  if (growN - devShare > 0) items.push({ dept: "sales", n: growN - devShare, base: membersOf(s, "sales").length });
  const miss = D.DEPTS.find((d) => needOf(s, d.key) > membersOf(s, d.key).length && !["dev", "sales"].includes(d.key));
  if (miss) items.push({ dept: miss.key, n: Math.max(1, needOf(s, miss.key) - membersOf(s, miss.key).length), base: membersOf(s, miss.key).length });
  const txt = items.map((it) => `${D.deptOf(it.dept).name}をあと${it.n}人`).join("、");
  s.req = { from: s.t, until: s.t + 5, items, judged: false };
  const add = Math.round((s.allot || 500) / 2);
  s.budget += add;
  r.events.push({ kind: "boss", title: "社長の要望", text: `半年で${txt}。\n採用予算を${yen(add)}足しておいた。`, season: true });
}
export function reqProgress(s, it) { return clamp(membersOf(s, it.dept).length - it.base, 0, it.n); }
function judgeReq(s, r) {
  const ok = s.req.items.every((it) => reqProgress(s, it) >= it.n);
  s.req.judged = true; s.req.ok = ok;
  s.reqScore += ok ? 1 : -1;
  r.news.push({ k: ok ? "good" : "warn", text: ok ? "社長の要望を達成した" : "社長の要望に届かなかった", ids: [] });
}
function autumnGrads(s, r) {
  if (!s.seminar) return;
  const n = clamp(Math.round((s.seminar / 14) * (1 + deptEff(s, "pr") * 0.5) * rankBoost(s) * rf(s, 0.8, 1.2)), 0, 14);
  for (let i = 0; i < n; i++) s.applicants.push(makeApplicant(s, true));
  s.seminar = 0;
  if (n) r.events.push({ kind: "grads", n, season: true });
}
/* 年度末（3月）：決算・人の数字・表彰・組織図・社長の評価（問137・問152・問153・問202〜204） */
function orgSnap(s) { return s.people.map((p) => ({ id: p.id, name: fullName(p), dept: p.dept, team: teamOf(s, p.team)?.name || "", rank: p.rank, seat: seatName(s, p) })); }
function plSum(list) {
  const keys = ["caseRev", "appRev", "rev", "cogs", "labor", "hire", "rent", "adv", "other", "op"];
  const o = {}; for (const k of keys) o[k] = sum(list.map((x) => x[k] || 0)); return o;
}
function yearEnd(s, r) {
  const year = yearOf(s.t);
  const ph = s.plHist.filter((x) => yearOf(x.t) === year);
  const pl = plSum(ph);
  const prevY = s.years[s.years.length - 1];
  const n = staffCount(s);
  const quits = s.quitsYear;
  const tenure = avg(s.people.map((p) => p.months / 12));
  const people = { join: s.joinYear, quit: quits, rate: n ? quits / (n + quits) : 0, tenure, laborRate: pl.rev ? pl.labor / pl.rev : 0, n };
  // 表彰（自動）
  const awards = [];
  const elig = s.people.filter((p) => !p.isMe);
  const mvp = elig.slice().sort((a, b) => b.perfYear - a.perfYear)[0];
  if (mvp) awards.push({ kind: "mvp", pid: mvp.id, reason: mvp.delivered.filter((x) => yearOf(x.t) === year).length ? `${mvp.delivered.filter((x) => yearOf(x.t) === year).map((x) => x.name.replace(/の.*$/, "")).slice(0, 2).join("と")}の案件を納期どおりに納品した` : "一年を通して高い成果を出した", say: "チームのおかげです。" });
  const rook = elig.filter((p) => p.months <= 12 && p !== mvp).sort((a, b) => b.perfYear - a.perfYear)[0];
  if (rook) awards.push({ kind: "rookie", pid: rook.id, reason: `入社1年目で${rook.delivered.length ? `${rook.delivered.length}件の案件を担当した` : "早く戦力になった"}`, say: "来年はもっと役に立ちます。" });
  const teamBest = s.teams.map((t) => ({ t, v: avg(teamMembers(s, t.id).map((p) => p.perfYear)) * Math.min(1, teamMembers(s, t.id).length / 3) })).filter((x) => teamMembers(s, x.t.id).length >= 2).sort((a, b) => b.v - a.v)[0];
  if (teamBest) { const tm = teamBest.t.tm ? P(s, teamBest.t.tm) : teamMembers(s, teamBest.t.id)[0]; awards.push({ kind: "team", tid: teamBest.t.id, pid: tm ? tm.id : null, reason: `${teamBest.t.name}`, say: "みんなでつかんだ賞です。" }); for (const p of teamMembers(s, teamBest.t.id)) histAdd(s, p, "ベストチームを受賞", "award"); }
  for (const p of s.people) for (const y of [5, 10, 20]) if (p.months >= y * 12 && p.months < y * 12 + 12 && !p.hist.some((h) => h[1] === `勤続${y}年で表彰`)) { awards.push({ kind: "long", pid: p.id, reason: `勤続${y}年`, say: "" }); histAdd(s, p, `勤続${y}年で表彰`, "award"); }
  if (mvp) histAdd(s, mvp, "MVPを受賞", "award");
  if (rook) histAdd(s, rook, "新人賞を受賞", "award");
  for (const a of awards) { const p = P(s, a.pid); if (p) { p.mot = clamp(p.mot + 8, 0, 100); p.attach = clamp(p.attach + 5, 0, 100); } }
  for (const p of s.people) p.perfYear = 0;
  // 社長の評価（問204）
  const target = prevY ? Math.max(prevY.pl.op * 1.1, prevY.pl.op + 300) : 0;
  const profitScore = prevY ? clamp(50 + (pl.op - target) / Math.max(300, Math.abs(target)) * 50, 0, 100) : clamp(50 + pl.op / 30, 0, 100);
  const polScore = clamp(policyDone(s) * 70 + (s.reqScore + 2) * 8, 0, 100);
  const wP = s.bossType === "suji" ? 0.6 : s.bossType === "hito" ? 0.4 : 0.5;
  const score = profitScore * wP + polScore * (1 - wP);
  const g = score >= 75 ? "S" : score >= 62 ? "A" : score >= 48 ? "B" : score >= 35 ? "C" : "D";
  const yr = pl.rev;
  const mult = { S: 1.4, A: 1.2, B: 1, C: 0.8, D: 0.65 }[g] * (s.bossType === "hito" ? 0.9 : 1);
  const budget = Math.round(((300 + yr * 0.012) * mult) / 10) * 10;
  s.allot = budget;
  s.reqScore = 0;
  for (const rv of s.rivals) { rv.rev *= 1 + rv.g * rf(s, 0.5, 1.5); rv.staff = Math.round(rv.staff * (1 + rv.g * rf(s, 0.4, 1.2))); }
  rankUpdate(s);
  const bossEval = { grade: g, score: Math.round(score), budget, policy: s.policy ? s.policy.text : "", polDone: Math.round(policyDone(s) * 100) };
  s.evals.push({ year, ...bossEval });
  const rec = { year, pl, plPrev: prevY ? prevY.pl : null, people, peoplePrev: prevY ? prevY.people : null, log: s.yearLog, awards, org: orgSnap(s), orgPrev: prevY ? prevY.org : null, boss: bossEval, rank: s.rank.mine };
  s.years.push(rec);
  s.yearLog = { case: [], people: [], org: [] };
  r.events.push({ kind: "review", year, season: true });
}
function rankUpdate(s, first) {
  const ph = s.plHist.slice(-12);
  const mine = { name: s.company, rev: first ? (appRevenue(s) + 150) * 12 : sum(ph.map((x) => x.rev)) * (12 / Math.max(1, ph.length)), staff: staffCount(s) + 1, me: true };
  const list = [...s.rivals.map((r) => ({ name: r.name, trait: r.trait, rev: r.rev, staff: r.staff })), mine].sort((a, b) => b.rev - a.rev);
  s.rank = { year: yearOf(s.t), list, mine: list.findIndex((x) => x.me) + 1 };
}
export function yearRevenue(s) { const h = s.plHist.slice(-12); return h.length ? sum(h.map((x) => x.rev)) * (12 / h.length) : appRevenue(s) * 12; }

/* ===== 節目の目標 ===== */
export function goalDone(s, g) {
  if (g.kind === "staff") return staffCount(s) + 1 >= g.v;
  if (g.kind === "depts") return s.depts.length >= g.v;
  if (g.kind === "rev") return s.plHist.length >= 12 && yearRevenue(s) >= g.v;
  if (g.kind === "ab") return s.people.some((p) => topMain(p) >= g.v);
  if (g.kind === "grad") return s.people.some((p) => p.grad && D.rankIdx(p.rank) >= (g.v === "kacho" ? 2 : 5));
  if (g.kind === "ipo") return ipoReady(s).ok;
  return false;
}
export function ipoReady(s) {
  const rev = s.plHist.length >= 12 && yearRevenue(s) >= D.IPO_REV;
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
    r.lead = { text: g.kind === "ipo" ? `${s.company}が上場した` : `節目の目標「${g.text}」を達成した`, ids: [], kind: "goal" };
    if (g.kind === "ipo") r.events.push({ kind: "ipo", season: true });
    s.goalIdx++;
  }
}

/* ===== 見え方 ===== */
export function abView(p, k) {
  if (p.known >= 6 || !p.rng) return { exact: true, v: Math.round(p.ab[k]) };
  if (p.known >= 3) { const v = p.ab[k]; const lo = clamp(Math.round(v - 5), 0, 100); return { exact: false, r: [lo, lo + 10] }; }
  return { exact: false, r: p.rng[k] };
}
export const anView = (p) => (p.anKnown || p.known >= 3 ? p.an : null);

/* ===== 保存 ===== */
export function serialize(s) { return JSON.stringify(s); }
export function deserialize(txt) {
  const s = JSON.parse(txt);
  if (!s || !s.people || !s.boss) throw new Error("bad");
  if (s.v !== D.VERSION) throw new Error("old");
  return s;
}
