import { describe, it, expect } from 'vitest';
// @ts-ignore
import * as E from '../public/srpg/js/engine.js';
// @ts-ignore
import { STAGES, CHARS } from '../public/srpg/js/data.js';

const auto = (i: number, grow: any = {}) => {
  const b = E.newBattle(i, grow);
  for (let t = 0; t < 60; t++) for (const side of ['me', 'foe']) {
    if (!(t === 0 && side === 'me')) E.startSide(b, side);
    for (const u of E.alive(b, side)) {
      if (u.hp <= 0) continue;
      const p = E.think(b, u);
      p.target ? E.act(b, u, p.pos, p.target, p.skill) : E.wait(b, u, p.pos);
      const r = E.result(b); if (r) return { r, turn: b.turn, left: E.alive(b, 'me').length, b };
    }
  }
  return { r: 'timeout', turn: b.turn, left: E.alive(b, 'me').length, b };
};

describe('SRPG のルール', () => {
  it('戦場の決め方にまちがいがない', () => {
    for (const s of STAGES) {
      expect(new Set(s.map.map((r: string) => r.length)).size).toBe(1);
      const seen = new Set();
      for (const [k, x, y] of [...s.heroes, ...s.foes] as any[]) {
        expect(CHARS[k]).toBeTruthy(); expect(s.map[y][x]).not.toBe('#');
        expect(seen.has(x + ',' + y)).toBe(false); seen.add(x + ',' + y);
      }
      for (const [k] of [...s.before, ...s.after] as any[]) expect(CHARS[k]).toBeTruthy();
    }
  });
  it('敵のマスは通れず、味方のマスには止まれない', () => {
    const b = E.newBattle(0); const u = b.units[0]; const r = E.reach(b, u);
    for (const c of E.stops(r)) { const o = E.unitAt(b, c.x, c.y); expect(!o || o === u).toBe(true); }
    for (const f of E.alive(b, 'foe')) expect(r.has(E.key(f.x, f.y))).toBe(false);
  });
  it('予想どおりの結果になり、倒した相手は反撃しない', () => {
    const b = E.newBattle(0); const [u] = b.units; const t = b.units.find((q: any) => q.key === 'heisotsu');
    t.x = u.x; t.y = u.y - 1;
    const f = E.forecast(b, u, u, t, false); const hp = [u.hp, t.hp];
    E.act(b, u, { x: u.x, y: u.y }, t, false);
    expect(t.hp).toBe(hp[1] - f.dmg); expect(u.hp).toBe(hp[0] - f.counter); expect(f.counter).toBeGreaterThan(0);
    u.ki = 3; expect(E.forecast(b, u, u, t, true).counter).toBe(0);
  });
  it('連携は2人ぶんまで、離れて撃てば近くの敵は反撃できない', () => {
    const b = E.newBattle(0); const me = E.alive(b, 'me'); const t = E.alive(b, 'foe')[0];
    t.x = 4; t.y = 4; [[4, 5], [3, 4], [5, 4], [4, 6]].forEach(([x, y], i) => { me[i].x = x; me[i].y = y; });
    expect(E.linkOf(b, me[0], t)).toBe(2);
    expect(E.forecast(b, me[0], { x: 4, y: 6 }, t, false).counter).toBe(0);
  });
  it('気が足りないと戦技は使えない', () => {
    const b = E.newBattle(0); const u = b.units[0]; const t = b.units[4]; t.x = u.x; t.y = u.y - 1;
    u.ki = 1; expect(E.canHit(u, u, t, true)).toBe(false); u.ki = 2; expect(E.canHit(u, u, t, true)).toBe(true);
  });
  it('自動対戦が最後まで進み、どの戦場にも勝てる', () => {
    const g = { kouran: { atk: 1 }, sougetsu: { atk: 1 }, gakurai: { hp: 1 }, hakurei: { atk: 1 }, suiu: { atk: 1, hp: 1 } };
    const rs = [auto(0), auto(1, { kouran: { atk: 1 }, hakurei: { atk: 1 }, gakurai: { hp: 1 } }), auto(2, g)];
    if (process.env.SHOW) rs.forEach((r) => console.log(r.r, r.turn, r.left, r.b.units.map((u: any) => u.name + u.hp).join(' ')));
    rs.forEach((r) => expect(r.r).toBe('win'));
  });
});
