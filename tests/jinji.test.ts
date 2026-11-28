// @ts-nocheck
/* 人事のゲームの仕組みのテスト。自動で遊ぶ「お試しの人事部長」で何年か回し、早すぎず遅すぎず大きくなるかを見る */
import { describe, it, expect } from "vitest";
import * as S from "../public/jinji/js/sim.js";
import * as D from "../public/jinji/js/data.js";

export function bot(s) {
  // できごと
  while (s.pending.length) {
    const e = s.pending.shift();
    if (e.kind === "quit") S.resolve(s, e, "move");
    else if (e.kind === "seminar") S.holdSeminar(s, Math.round(s.budget * 0.35));
    else if (["more", "takeNew", "late", "harsh"].includes(e.kind)) S.resolve(s, e, e.kind === "takeNew" ? "mentor" : e.kind === "more" ? "ok" : "warn");
  }
  // 部署を作る
  for (const d of D.DEPTS) if (S.needOf(s, d.key) > 0 && !S.hasDept(s, d.key)) S.createDept(s, d.key);
  // 求人
  const N = S.staffCount(s);
  if (s.applicants.filter((a) => !a.grad).length < 3 && s.budget > 20) S.postAd(s, Math.min(s.budget * 0.3, 30 + N * 4));
  // 面接して内定
  const short = () => s.depts.map((d) => ({ k: d.key, sh: S.needOf(s, d.key) - S.membersOf(s, d.key).length })).sort((a, b) => b.sh - a.sh);
  for (const a of [...s.applicants].sort((x, y) => S.topMain(y.p) - S.topMain(x.p))) {
    if (s.actions <= 0) break;
    if (a.stage === "doc") { S.startInterview(s, a.id); for (const q of S.questionsFor(s, a).slice(0, 2)) S.ask(s, a.id, q.key); }
    else if (a.stage === "first") {
      S.startInterview(s, a.id); S.ask(s, a.id, "pay");
      const sh = short()[0];
      const dept = S.hasDept(s, a.p.wish) && S.needOf(s, a.p.wish) > S.membersOf(s, a.p.wish).length ? a.p.wish : sh.k;
      if (sh.sh > -2 || a.grad) S.offer(s, a.id, dept, Math.round(a.want * 1.05)); else S.dropApplicant(s, a.id);
    }
  }
  // 部長・課を置く
  for (const d of s.depts) {
    const ms = S.membersOf(s, d.key);
    if (ms.length >= 3 && !S.deptHead(s, d.key)) { const b = ms.sort((x, y) => y.ab.mgmt - x.ab.mgmt)[0]; S.promote(s, b.id, { role: "bucho" }); }
    if (ms.length >= 9 && d.kas.length < Math.floor(ms.length / 7)) {
      const ka = S.createKa(s, d.key);
      const free = ms.filter((p) => !p.ka && p.role === "none").slice(0, 6);
      for (const p of free) S.moveTo(s, p.id, d.key, ka.id);
      const l = free.sort((x, y) => y.ab.mgmt - x.ab.mgmt)[0];
      if (l) S.promote(s, l.id, { role: "kacho", ka: ka.id });
    }
  }
  for (const p of s.people) if (S.isNewbie(p) && !p.mentor) { const m = S.mentorCands(s, p.id)[0]; if (m) S.setMentor(s, p.id, m.id); }
  for (const p of s.people) if (p.state === "sign" && s.actions > 0) S.talk(s, p.id);
}
export function run(years, seed) {
  const s = S.newGame("テスト社", "高木", "ikioi", seed);
  const rows = [];
  for (let m = 0; m < years * 12; m++) {
    bot(s);
    S.advance(s);
    if (S.monthOf(s.t) === 4) rows.push({ y: S.yearOf(s.t) - 1, staff: S.staffCount(s), depts: s.depts.length, rev: Math.round(S.yearRevenue(s)), mon: Math.round(S.revenue(s)), pay: Math.round(S.payroll(s)), q: Math.round(s.q), C: Math.round(s.C), budget: s.budget, goal: s.goalIdx, rank: s.rank.mine, grade: s.evals.at(-1)?.grade, apps: s.apps.length });
  }
  return { s, rows };
}

describe("人事のゲーム", () => {
  it("はじめると、社長・自分・開発・営業の4人で、予算は250万", () => {
    const s = S.newGame("A", "B", "ikioi", 1);
    expect(S.staffCount(s) + 1).toBe(4);
    expect(s.budget).toBe(250);
    expect(S.membersOf(s, "dev").length).toBe(1);
    expect(S.membersOf(s, "sales").length).toBe(1);
    expect(s.actions).toBe(4);
  });
  it("面接は一次で質問2つ、最終で1つ。内定を出すと入社する", () => {
    const s = S.newGame("A", "B", "ikioi", 3);
    const list = S.postAd(s, 60);
    expect(list.length).toBeGreaterThan(0);
    const a = list[0];
    expect(S.startInterview(s, a.id)).toBe(true);
    S.ask(s, a.id, "holiday"); S.ask(s, a.id, "trouble");
    expect(a.stage).toBe("first");
    expect(a.cands.length).toBe(1);
    S.startInterview(s, a.id); S.ask(s, a.id, "pay");
    expect(a.stage).toBe("final");
    expect(a.wantKnown).toBe(true);
    const n = S.staffCount(s);
    const r = S.offer(s, a.id, "dev", a.want * 1.3);
    if (r.ok) expect(S.staffCount(s)).toBe(n + 1);
    expect(s.actions).toBe(2);
  });
  it("保存して読み込める", () => {
    const { s } = run(2, 7);
    const t = S.deserialize(S.serialize(s));
    expect(t.people.length).toBe(s.people.length);
    S.advance(t);
  });
  it("お試しの人事部長で10年。2年で十数〜数十人、5年で25人以上、10年で60〜400人", () => {
    const out = [];
    for (const seed of [11, 22, 33]) {
      const { s, rows } = run(10, seed);
      out.push(rows);
      const y2 = rows[1], y5 = rows[4], y10 = rows[9];
      expect(y2.staff).toBeGreaterThanOrEqual(8);
      expect(y2.staff).toBeLessThanOrEqual(40);
      expect(y5.staff).toBeGreaterThanOrEqual(25);
      expect(y10.staff).toBeGreaterThanOrEqual(60);
      expect(y10.staff).toBeLessThanOrEqual(400);
    }
    console.table(out[0]);
  });
});
