// @ts-nocheck
/* サッカーゲームの仕組みのテスト。両チームおまかせで何百試合も回し、
   点の入り方・タップの回数・強さの差・実況の文がおかしくないかを見る */
import { describe, it, expect } from "vitest";
import * as S from "../public/soccer/js/sim.js";
import * as D from "../public/soccer/js/data.js";
import * as T from "../public/soccer/js/talk.js";

function team(name, short, base, seed, formation, tactic, exclude = []) {
  const players = S.makeSquad(seed, base, 7, exclude);
  S.rollForm(seed + 7, players);
  const lu = S.autoLineup(players, formation);
  return { name, short, color: "green", ai: true, players, lineup: { ...lu, formation, tactic, kick: S.autoKickers(players, lu.xi) } };
}
function play(oppIdx, i) {
  const o = D.OPPONENTS[oppIdx];
  const A = team(o.name, o.short, o.base, 5000 + i, o.formation, o.tactic);
  const H = team("港町FC", "港町", D.MY_BASE, 1000 + i, "4-4-2", "balance", A.players.map((p) => p.sei));
  const m = S.createMatch(H, A, 99 + i * 13);
  let taps = 0, guard = 0;
  const bad = [];
  while (!m.done && guard++ < 500) {
    if (m.need) { S.autoNeed(m); continue; }
    const sc = S.nextScene(m);
    if (!sc) continue;
    if (sc.kind === "play" && m.period <= 2) taps++;
    for (const l of T.sceneLines(m, sc)) for (const s of l.segs) if (typeof s === "string" && /undefined|NaN|null|\{/.test(s)) bad.push(s);
  }
  return { m, taps, bad };
}

describe("サッカーゲーム", () => {
  it("選手23人の名字は、相手チームとも重ならない", () => {
    const a = S.makeSquad(1, 60, 7);
    const b = S.makeSquad(2, 60, 7, a.map((p) => p.sei));
    expect(a).toHaveLength(23);
    expect(new Set([...a, ...b].map((p) => p.sei)).size).toBe(46);
    expect(a.filter((p) => p.pos === "GK")).toHaveLength(3);
  });

  it("試合はかならず決着し、数字が本物に近い", () => {
    let goals = 0, taps = 0, bad = [], et = 0;
    const N = 150;
    for (let i = 0; i < N; i++) {
      const r = play(1, i);
      expect(r.m.done).toBe(true);
      expect(["H", "A"]).toContain(r.m.winner);
      goals += r.m.events.filter((e) => e.type === "goal" && e.period <= 2).length;
      taps += r.taps;
      if (r.m.period >= 3) et++;
      bad = bad.concat(r.bad);
    }
    expect(bad).toEqual([]);
    expect(goals / N).toBeGreaterThan(1.8); // 90分の点（両チーム）
    expect(goals / N).toBeLessThan(3.2);
    expect(taps / N).toBeGreaterThan(20); // 90分の場面の数（1行ずつ出すので、タップは70回ほど）
    expect(taps / N).toBeLessThan(42);
    expect(et / N).toBeLessThan(0.4);
  });

  it("弱い相手ほど勝ちやすい", () => {
    const rate = (k) => { let w = 0; for (let i = 0; i < 120; i++) if (play(k, i).m.winner === "H") w++; return w / 120; };
    const weak = rate(0), mid = rate(1), strong = rate(2);
    expect(weak).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(strong);
    expect(strong).toBeGreaterThan(0.05); // 強い相手にも勝てることがある
    expect(weak).toBeLessThan(0.95);
  });

  it("守りの選手も実況に出てくる（問50）", () => {
    const r = play(1, 3);
    const roles = new Set();
    // もう一度回して、名前が出た選手のポジションを集める
    const o = D.OPPONENTS[1];
    const A = team(o.name, o.short, o.base, 5003, o.formation, o.tactic);
    const H = team("港町FC", "港町", D.MY_BASE, 1003, "4-4-2", "balance", A.players.map((p) => p.sei));
    const m = S.createMatch(H, A, 7);
    while (!m.done) { if (m.need) { S.autoNeed(m); continue; } const sc = S.nextScene(m); if (!sc) continue; for (const l of T.sceneLines(m, sc)) for (const s of l.segs) if (s && s.p) roles.add(s.p.pos); }
    for (const pos of ["GK", "CB", "SB", "DM", "AM", "WG", "FW"]) expect(roles.has(pos)).toBe(true);
    expect(r.m.done).toBe(true);
  });

  it("交代は5人まで、延長でもう1人", () => {
    const r = play(1, 11);
    for (const s of ["H", "A"]) expect(r.m.t[s].subs).toBeLessThanOrEqual(r.m.period >= 3 ? 6 : 5);
  });
});
