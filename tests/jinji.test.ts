// @ts-nocheck
/* 人事のゲーム（2つ目の版）の仕組みのテスト。自動で遊ぶ「お試しの人事部長」で何年か回し、
   会社が早すぎず遅すぎず大きくなり、損益・評価・案件・退職が回るかを見る */
import { describe, it, expect } from "vitest";
import * as S from "../public/jinji/js/sim.js";
import * as D from "../public/jinji/js/data.js";

export function bot(s) {
  while (s.pending.length) {
    const e = s.pending.shift();
    if (e.kind === "quit") S.resolve(s, e, "move");
    else if (e.kind === "seminar") S.holdSeminar(s, Math.round(s.budget * 0.35));
    else if (e.kind === "meet") S.resolve(s, e, e.sub === "big" ? (S.teamsOf(s, "dev").filter((t) => t.job === "jdev").reduce((a, t) => a + S.teamMembers(s, t.id).length, 0) >= 6 ? "internal" : "decline") : e.sub === "deficit" ? "no" : "yes");
    else if (e.kind === "sickSign") S.resolve(s, e, "rest");
    else if (e.kind === "otHigh") S.resolve(s, e, "hire");
    else if (["late", "harsh"].includes(e.kind)) S.resolve(s, e, "warn");
    else if (e.kind === "eval") {
      for (let i = 0; i < 40; i++) { const u = S.evalUsage(s); if (!u.over && !u.sOver) break; const row = s.evalRound.rows.find((x) => x.final === "S") || s.evalRound.rows.find((x) => x.final === "A"); if (!row) break; S.setGrade(s, row.pid, S.GRADES[S.GRADES.indexOf(row.final) - 1]); }
      S.confirmEval(s);
    } else if (e.kind === "promoSeason") {
      for (const id of e.ids) { const opts = S.promoteOptions(s, id).filter((o) => !o.down); if (opts.length) S.promote(s, id, opts[0]); }
    }
  }
  for (const d of D.DEPTS) if (S.needOf(s, d.key) > 0 && !S.hasDept(s, d.key)) S.createDept(s, d.key);
  for (const a of s.apps) if (!a.team) S.createTeam(s, "dev", "adev", a.id);
  // 大きすぎるチームは分ける
  for (const t of [...s.teams]) { const ms = S.teamMembers(s, t.id).filter((p) => p.id !== t.tm); if (ms.length > 7 && !t.app) { const nt = S.createTeam(s, t.dept, t.job); for (const p of ms.slice(0, 4)) S.moveTo(s, p.id, t.dept, nt.id); } }
  if (!s.teams.some((t) => t.job === "asales") && S.staffCount(s) >= 8) S.createTeam(s, "sales", "asales");
  const N = S.staffCount(s);
  if (!s.freeze && s.applicants.filter((a) => !a.grad).length < 3 && s.budget > 20) S.postAd(s, Math.min(s.budget * 0.3, 30 + N * 4));
  const short = () => s.depts.map((d) => ({ k: d.key, sh: S.needOf(s, d.key) - S.membersOf(s, d.key).length })).sort((a, b) => b.sh - a.sh);
  for (const a of [...s.applicants].sort((x, y) => S.topMain(y.p) - S.topMain(x.p))) {
    if (s.actions <= 0) break;
    if (a.stage === "doc") { S.startInterview(s, a.id); for (const q of S.questionsFor(s, a).slice(0, 2)) S.ask(s, a.id, q.key); }
    else if (a.stage === "first") {
      S.startInterview(s, a.id); S.ask(s, a.id, "pay");
      const sh = short()[0];
      const dept = S.hasDept(s, a.p.wish) && S.needOf(s, a.p.wish) > S.membersOf(s, a.p.wish).length ? a.p.wish : sh.k;
      const team = S.teamsOf(s, dept).sort((x, y) => S.teamMembers(s, x.id).length - S.teamMembers(s, y.id).length)[0];
      if (sh.sh > -2 || a.grad) S.offer(s, a.id, dept, team ? team.id : null, Math.round(a.want * 1.05)); else S.dropApplicant(s, a.id);
    }
  }
  for (const p of s.people) if (!p.team && p.dept && !p.isMe && S.deptRow(s, p.dept).gm !== p.id && !S.isFM(s, p) && !S.isDM(s, p)) { const t = S.teamsOf(s, p.dept)[0]; if (t) S.moveTo(s, p.id, p.dept, t.id); }
  for (const p of s.people) if (S.isNewbie(p) && !p.mentor) { const m = S.mentorCands(s, p.id)[0]; if (m) S.setMentor(s, p.id, m.id); }
  for (const p of s.people) if (p.state === "sign" && s.actions > 0) S.talk(s, p.id);
}
export function run(years, seed, boss = "ikioi") {
  const s = S.newGame("テスト社", "高木", boss, seed);
  const rows = [];
  for (let m = 0; m < years * 12; m++) {
    bot(s);
    S.advance(s);
    if (S.monthOf(s.t) === 4) { const y = s.years[s.years.length - 1]; rows.push({ y: S.yearOf(s.t) - 1, staff: S.staffCount(s), depts: s.depts.length, teams: s.teams.length, rev: Math.round(y.pl.rev), op: Math.round(y.pl.op), lr: Math.round(y.people.laborRate * 100), quit: y.people.quit, apps: s.apps.length, con: Math.round(s.apps.reduce((a, b) => a + b.contracts, 0)), proj: s.projects.filter((p) => p.state === "done" && S.yearOf(p.doneT) === S.yearOf(s.t) - 1).length, budget: s.budget, grade: y.boss.grade, rank: y.rank, goal: s.goalIdx, alumni: s.alumni.length }); }
  }
  return { s, rows };
}

describe("人事のゲーム（2つ目の版）", () => {
  it("はじめると、社長・自分・開発・営業の4人。開発と営業は TM、自分は人事部の GM", () => {
    const s = S.newGame("A", "B", "ikioi", 1);
    expect(S.staffCount(s) + 1).toBe(4);
    expect(s.people.find((p) => p.isMe).rank).toBe("GM");
    expect(S.deptRow(s, "hr").gm).toBe(s.people.find((p) => p.isMe).id);
    expect(s.teams.filter((t) => t.tm).length).toBe(2);
    expect(s.projects.length).toBe(1);
    expect(s.apps.length).toBe(1);
  });
  it("面接は一次で質問2つ、最終で1つ。質問は15種類", () => {
    const s = S.newGame("A", "B", "ikioi", 3);
    expect(D.QUESTIONS.length).toBe(15);
    const list = S.postAd(s, 60);
    const a = list[0];
    S.startInterview(s, a.id); S.ask(s, a.id, "holiday"); S.ask(s, a.id, "quit");
    expect(a.stage).toBe("first");
    S.startInterview(s, a.id); S.ask(s, a.id, "pay");
    expect(a.stage).toBe("final");
    const t = S.teamsOf(s, "dev")[0];
    const r = S.offer(s, a.id, "dev", t.id, a.want * 1.3);
    if (r.ok) expect(S.teamMembers(s, t.id).length).toBe(2);
  });
  it("1年回すと、損益・評価・年の振り返りができる", () => {
    const { s } = run(1, 5);
    expect(s.plHist.length).toBe(12);
    expect(s.years.length).toBe(1);
    expect(s.years[0].awards.length).toBeGreaterThan(0);
    const p = s.people.find((x) => !x.isMe);
    expect(p.evals.length).toBeGreaterThanOrEqual(1);
  });
  it("保存して読み込める", () => {
    const { s } = run(2, 7);
    const t = S.deserialize(S.serialize(s));
    expect(t.people.length).toBe(s.people.length);
    S.advance(t);
  });
  it("お試しの人事部長で10年。会社が育ち、黒字の年が多い", () => {
    for (const seed of [11, 22, 33]) {
      const { s, rows } = run(10, seed);
      if (seed === 11) console.table(rows);
      expect(rows[1].staff).toBeGreaterThanOrEqual(8);
      expect(rows[4].staff).toBeGreaterThanOrEqual(25);
      expect(rows[9].staff).toBeLessThanOrEqual(450);
      expect(rows.filter((r) => r.op > 0).length).toBeGreaterThanOrEqual(6);
      expect(s.alumni.length).toBeGreaterThan(0);
    }
  });
});
