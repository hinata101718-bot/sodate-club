/* 戦いのルール。画面のことは何も知らない（テストと自動対戦でそのまま使う）。運の要素はなく、予想どおりの結果になる */
import { CHARS, TERRAIN, STAGES, GROW } from "./data.js";

export const KI_MAX = 3;
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function makeUnit(key, x, y, side, uid, grow = {}) {
  const c = CHARS[key], g = (k) => (grow[k] || 0) * GROW[k].add;
  return { uid, key, side, x, y, name: c.name, job: c.job, weapon: c.weapon, armor: c.armor, kind: c.kind, hp: c.hp + g("hp"), max: c.hp + g("hp"),
    atk: c.atk + g("atk"), def: c.def + g("def"), res: c.res + g("def"), mov: c.mov, range: c.range, skill: c.skill || null, ki: 1, acted: false, ai: null, boss: false };
}
export function newBattle(stageIndex, grow = {}) {
  const st = STAGES[stageIndex]; let n = 0;
  const units = [
    ...st.heroes.map(([k, x, y]) => makeUnit(k, x, y, "me", n++, grow[k])),
    ...st.foes.map(([k, x, y, ai, boss]) => Object.assign(makeUnit(k, x, y, "foe", n++), { ai, boss: !!boss })),
  ];
  return { stage: st, w: st.map[0].length, h: st.map.length, map: st.map, units, turn: 1, side: "me" };
}
export const alive = (b, side) => b.units.filter((u) => u.hp > 0 && (!side || u.side === side));
export const unitAt = (b, x, y) => b.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
export const terrainAt = (b, x, y) => TERRAIN[b.map[y]?.[x] ?? "#"];
export const key = (x, y) => x + "," + y;

/* 行けるマス。味方のマスは通れるが止まれない。敵のマスは通れない */
export function reach(b, u, mov = u.mov) {
  const best = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, from: null }]]);
  const open = [best.get(key(u.x, u.y))];
  while (open.length) {
    open.sort((p, q) => p.cost - q.cost);
    const c = open.shift();
    if (best.get(key(c.x, c.y)) !== c) continue;
    for (const [dx, dy] of D4) {
      const x = c.x + dx, y = c.y + dy, t = terrainAt(b, x, y);
      const cost = c.cost + t.cost;
      if (t.cost >= 99 || cost > mov) continue;
      const o = unitAt(b, x, y);
      if (o && o.side !== u.side) continue;
      const old = best.get(key(x, y));
      if (old && old.cost <= cost) continue;
      const nn = { x, y, cost, from: c };
      best.set(key(x, y), nn); open.push(nn);
    }
  }
  for (const [k, c] of best) { const o = unitAt(b, c.x, c.y); if (o && o !== u) c.pass = true; }
  return best;
}
export const stops = (r) => [...r.values()].filter((c) => !c.pass);
export function pathTo(r, x, y) { const out = []; for (let c = r.get(key(x, y)); c; c = c.from) out.unshift({ x: c.x, y: c.y }); return out; }

const inRange = (d, [a, z]) => d >= a && d <= z;
/* pos に立ったとき標的に届くか。around は8方向（ななめを含む） */
export function canHit(u, pos, t, useSkill) {
  if (!useSkill) return inRange(dist(pos, t), u.range);
  if (!u.skill || u.ki < u.skill.cost) return false;
  if (u.skill.shape === "around") return Math.max(Math.abs(pos.x - t.x), Math.abs(pos.y - t.y)) === 1;
  return inRange(dist(pos, t), u.skill.range);
}
/* 戦技が当たるマス */
export function skillCells(b, u, pos, t) {
  const s = u.skill, out = [];
  const push = (x, y) => { if (x >= 0 && y >= 0 && x < b.w && y < b.h) out.push({ x, y }); };
  if (s.shape === "around") { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) push(pos.x + dx, pos.y + dy); return out; }
  push(t.x, t.y);
  if (s.shape === "cross") D4.forEach(([dx, dy]) => push(t.x + dx, t.y + dy));
  if (s.shape === "line") push(t.x + Math.sign(t.x - pos.x), t.y + Math.sign(t.y - pos.y));
  return out;
}
/* 連携：標的のとなりにいる味方1人につき+1（2まで） */
export const linkOf = (b, u, t) => Math.min(2, alive(b, u.side).filter((a) => a !== u && dist(a, t) === 1).length);

export function damage(b, u, t, useSkill = false, tpos = t) {
  const base = u.atk + (useSkill ? u.skill.power : 0) + linkOf(b, u, tpos === t ? t : { ...t, x: tpos.x, y: tpos.y });
  return Math.max(1, base - (u.kind === "magic" ? t.res : t.def) - terrainAt(b, tpos.x, tpos.y).guard);
}
/* 戦う前の予想。実際の結果もこれをそのまま使う */
export function forecast(b, u, pos, t, useSkill = false) {
  const link = linkOf(b, u, t);
  const hits = [];
  const cells = useSkill ? skillCells(b, u, pos, t) : [{ x: t.x, y: t.y }];
  for (const c of cells) { const o = unitAt(b, c.x, c.y); if (o && o.side !== u.side) hits.push({ uid: o.uid, dmg: Math.min(o.hp, damage(b, u, o, useSkill)) }); }
  hits.sort((p, q) => (q.uid === t.uid) - (p.uid === t.uid));
  const main = hits[0], dead = main.dmg >= t.hp;
  let counter = 0;
  if (!useSkill && !dead && inRange(dist(pos, t), t.range)) {
    /* 反撃する側の連携は、攻め手が動いたあとの位置で数える */
    const old = [u.x, u.y]; u.x = pos.x; u.y = pos.y;
    counter = Math.min(u.hp, damage(b, t, u, false)); [u.x, u.y] = old;
  }
  return { hits, dmg: main.dmg, dead, counter, link, guard: terrainAt(b, t.x, t.y).guard };
}
export function act(b, u, pos, t, useSkill = false) {
  const f = t ? forecast(b, u, pos, t, useSkill) : null;
  u.x = pos.x; u.y = pos.y; u.acted = true;
  if (f) {
    if (useSkill) u.ki -= u.skill.cost;
    f.hits.forEach((h) => { b.units.find((o) => o.uid === h.uid).hp -= h.dmg; });
    u.hp -= f.counter;
  }
  return f;
}
/* 待機。その場を動かなければ息を整えて、兵力が1、気が1もどる */
export function wait(b, u, pos) {
  const still = pos.x === u.x && pos.y === u.y;
  u.x = pos.x; u.y = pos.y; u.acted = true;
  if (still) { u.hp = Math.min(u.max, u.hp + 1); u.ki = Math.min(KI_MAX, u.ki + 1); }
  return still;
}
export function startSide(b, side) {
  if (side === "me") b.turn++;
  b.side = side;
  alive(b).forEach((u) => { u.acted = false; if (u.side === side) u.ki = Math.min(KI_MAX, u.ki + 1); });
}
export function result(b) {
  if (!alive(b, "me").length) return "lose";
  if (b.stage.win === "boss" ? !alive(b, "foe").some((u) => u.boss) : !alive(b, "foe").length) return "win";
  return null;
}
/* どこからなら標的を攻撃できるか（紫のマス） */
export const spotsFor = (b, u, r, t, useSkill) => stops(r).filter((c) => canHit(u, c, t, useSkill));
/* おすすめの立ち位置：反撃が少ない → 地形がよい → 近い */
export function bestSpot(b, u, r, t, useSkill) {
  const v = (c) => -forecast(b, u, c, t, useSkill).counter * 10 + forecast(b, u, c, t, useSkill).hits.length * 6 + terrainAt(b, c.x, c.y).guard * 2 - c.cost * 0.1;
  return spotsFor(b, u, r, t, useSkill).sort((p, q) => v(q) - v(p))[0] || null;
}
/* 敵が次の番に攻撃できるマス */
export function threat(b, u) {
  const out = new Set(), max = u.range[1];
  for (const c of stops(reach(b, u))) for (let dy = -max; dy <= max; dy++) for (let dx = -max; dx <= max; dx++) {
    const x = c.x + dx, y = c.y + dy;
    if (inRange(Math.abs(dx) + Math.abs(dy), u.range) && x >= 0 && y >= 0 && x < b.w && y < b.h && b.map[y][x] !== "#") out.add(key(x, y));
  }
  return out;
}
/* 相手の考え方。いちばん得な一手を選び、届かなければ近づく（hold は届くまで動かない） */
export function think(b, u) {
  const r = reach(b, u), foes = alive(b, u.side === "me" ? "foe" : "me");
  let best = null;
  for (const c of stops(r)) for (const t of foes) for (const sk of [false, true]) {
    if (!canHit(u, c, t, sk)) continue;
    const f = forecast(b, u, c, t, sk);
    let s = 0;
    f.hits.forEach((h) => { const o = b.units.find((q) => q.uid === h.uid); s += h.dmg + (h.dmg >= o.hp ? 8 : 0) + (h.dmg / o.max) * 2; });
    s -= f.counter * 0.7 + (f.counter >= u.hp ? 12 : 0) + (sk ? 1.5 : 0) + c.cost * 0.02 - terrainAt(b, c.x, c.y).guard * 0.5;
    if (!best || s > best.s) best = { s, pos: { x: c.x, y: c.y }, target: t, skill: sk };
  }
  if (best) return best;
  if (u.ai === "hold" && u.hp === u.max) return { pos: { x: u.x, y: u.y }, target: null, skill: false };
  const far = reach(b, u, 60);
  let goal = null;
  for (const t of foes) for (const c of far.values()) if (dist(c, t) === 1 && (!goal || c.cost < goal.cost)) goal = c;
  let pos = { x: u.x, y: u.y };
  for (let c = goal; c; c = c.from) { const q = r.get(key(c.x, c.y)); if (q && !q.pass) { pos = { x: q.x, y: q.y }; break; } }
  return { pos, target: null, skill: false };
}
