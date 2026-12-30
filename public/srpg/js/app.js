/* 画面の流れと操作 */
import * as THREE from "three";
import { CHARS, HEROES, STAGES, GROW, GROW_POINTS, MOVIES } from "./data.js";
import * as E from "./engine.js";
import { shootPortraits, envFor, setup } from "./models.js";
import { Board, wait } from "./board.js";
import { Duel } from "./duel.js";
import { sfx, wake, setSound } from "./sound.js";

const $ = (s) => document.querySelector(s), KEY = "srpg-v1";
const save = Object.assign({ cleared: 0, points: 0, grow: {}, sound: true, show: "all" }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
setSound(save.sound);

/* 墨の板をその場で描く */
(() => { const c = document.createElement("canvas"); c.width = 520; c.height = 300; const x = c.getContext("2d"); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = "rgba(9,18,20,.93)"; x.beginPath(); const N = 150; for (let i = 0; i < N; i++) { const a = i / N * 6.283, q = (v) => Math.sign(v) * Math.abs(v) ** 0.32, k = 0.93 + r() * 0.055; x.lineTo(260 + q(Math.cos(a)) * 254 * k, 150 + q(Math.sin(a)) * 144 * k); } x.fill();
  for (let i = 0; i < 130; i++) { const a = r() * 6.283, q = (v) => Math.sign(v) * Math.abs(v) ** 0.32; x.globalAlpha = 0.3 + r() * 0.6; x.beginPath(); x.arc(260 + q(Math.cos(a)) * 250 * (0.93 + r() * 0.07), 150 + q(Math.sin(a)) * 142 * (0.93 + r() * 0.07), r() * 3.4, 0, 7); x.fill(); }
  document.documentElement.style.setProperty("--inkimg", `url(${c.toDataURL()})`); })();

const R = new THREE.WebGLRenderer({ canvas: $("#gl"), antialias: true, powerPreference: "high-performance" }); setup(R); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const env = envFor(R); let art = {}, board = null, duel = null, inDuel = false, b = null, sel = null, busy = true, danger = false, look = null, gen = 0;
function resize() { const w = innerWidth, h = innerHeight; R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(w, h, false); const low = h < 560 && w > h; board?.fit(w, h, low ? 6 : 150, low ? 6 : 205); duel?.resize(w, h); }
addEventListener("resize", resize);
let last = performance.now();
R.setAnimationLoop((t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (inDuel) { duel.update(dt); R.render(duel.scene, duel.cam); } else if (board) { board.update(dt); R.render(board.scene, board.cam); } });

/* ---------- 交戦の画面 ---------- */
const flash = (o = 0.75) => $("#white").animate([{ opacity: o }, { opacity: 0 }], { duration: 260, easing: "ease-out" });
const duelUI = {
  open(d) { const s = (u, k) => `<div class="nm">${u.name}</div>`, w = (u, sk) => `<div class="wp">${sk ? sk.name + "・" : ""}${u.weapon}・${u.armor}</div>`; const h = (u, k) => `<div><span class="num" id="n${k}">${u.hp}</span><div class="bar ${k}"><i id="h${k}" style="width:${u.hp / u.max * 100}%"></i></div></div>`;
    $("#duel").innerHTML = `<div class="tag ink">交戦</div><div class="skip">画面を押すと早送り</div><div class="band">${s(d.a)}${s(d.b)}${w(d.a, d.skill)}${w(d.b)}${h(d.a, "a")}${h(d.b, "b")}</div>`; $("#duel").hidden = false; },
  hp(k, v, m) { $("#n" + k).textContent = Math.max(0, v); $("#h" + k).style.width = Math.max(0, v) / m * 100 + "%"; },
  pop(n) { const e = document.createElement("div"); e.className = "pop"; e.textContent = n; $("#duel").append(e); setTimeout(() => e.remove(), 700); }, flash,
  say(n, t) { const e = document.createElement("div"); e.className = "say"; e.innerHTML = `<b>${n}</b><span>「${t}」</span>`; $("#duel").append(e); setTimeout(() => e.remove(), 1900); },
  movie: (src) => new Promise((ok) => { const v = document.createElement("video"); v.playsInline = true; v.muted = !save.sound; v.preload = "auto"; v.src = src; v.onplaying = () => ok(v); v.onerror = () => { v.remove(); ok(null); }; $("#duel").prepend(v); v.play().catch(() => { v.muted = true; v.play().catch(() => { v.remove(); ok(null); }); }); }),
  movieEnd() { $("#duel video")?.remove(); }, close() { $("#duel").hidden = true; $("#duel").innerHTML = ""; },
};
$("#duel").addEventListener("pointerdown", () => { duel.skip = true; });

/* ---------- 一手を実行する ---------- */
async function strike(u, pos, t, skill) {
  const r = E.reach(b, u), path = E.pathTo(r, pos.x, pos.y), f = E.forecast(b, u, pos, t, skill), g = gen; board.paint(null); board.cursor(null); board.drawPath(null);
  if (path.length > 1) await board.walk(u, path); if (g !== gen) return;
  const snap = (q) => ({ key: q.key, name: q.name, weapon: q.weapon, armor: q.armor, hp: q.hp, max: q.max, range: q.range, kind: q.kind, skill: q.skill }), A = snap(u), B = snap(t);
  const before = E.alive(b); E.act(b, u, pos, t, skill);
  if (save.show === "all" || (save.show === "skill" && skill)) {
    const n = skill ? Math.min(u.skill.hits, f.dmg) : 1, hits = Array.from({ length: n }, (_, i) => Math.floor(f.dmg / n) + (i < f.dmg % n ? 1 : 0)); board.face(u, t); flash(); inDuel = true; $("#hud").hidden = true; await duel.play({ a: A, b: B, skill: skill ? u.skill : null, hits, dead: f.dead, counter: f.counter }); inDuel = false; $("#hud").hidden = false; flash(0.5);
  } else { sfx(u.range[1] > 1 ? (u.kind === "magic" ? "magic" : "bow") : "slash"); await board.lunge(u, t, skill); sfx("hit"); if (f.counter) setTimeout(() => board.lunge(t, u), 260); }
  f.hits.forEach((h) => num(b.units.find((q) => q.uid === h.uid), h.dmg)); if (f.counter) num(u, f.counter);
  await Promise.all(before.filter((q) => f.hits.some((h) => h.uid === q.uid) || (q === u && f.counter)).map((q) => board.hurt(q))); board.sync();
}
function num(u, n) { const [x, y] = board.screen(u.x, 1.3, u.y), e = document.createElement("div"); e.className = "dn"; e.textContent = n; e.style.left = x - 9 + "px"; e.style.top = y - 20 + "px"; document.body.append(e); setTimeout(() => e.remove(), 900); }
const banner = async (t, foe) => { const e = document.createElement("div"); e.className = "banner" + (foe ? " foe" : ""); e.textContent = t; document.body.append(e); sfx("drum"); await wait(1100); e.remove(); };

/* ---------- 味方の番：選ぶ → 立つマスと標的を決める → 攻撃。決めるまでは何度でも選び直せる ---------- */
const k2 = (p) => E.key(p.x, p.y);
function info(u) { const el = $("#info"); el.hidden = !u; if (!u) return; el.className = "ink " + u.side; const c = CHARS[u.key]; el.innerHTML = `<img class="im" src="${art[u.key].bust}" alt=""><h2>${u.name}<i>${u.side === "me" ? "味方" : "敵"}</i></h2><dl><dt>兵力</dt><dd class="hp">${u.hp} / ${u.max}</dd><dt>兵種</dt><dd>${u.job}・${u.armor}</dd><dt>${u.kind === "magic" ? "術" : "武"}</dt><dd>${u.atk}　<span style="color:var(--mute)">守</span> ${u.def}　<span style="color:var(--mute)">術防</span> ${u.res}</dd><dt>射程</dt><dd>${u.range[0] === u.range[1] ? u.range[0] : u.range.join("〜")}　<span style="color:var(--mute)">移動</span> ${u.mov}</dd>${c.skill ? `<dt>気</dt><dd><span class="ki">${[0, 1, 2].map((i) => `<b class="${i < u.ki ? "on" : ""}"></b>`).join("")}</span></dd>` : ""}</dl>`; }
const hint = (t) => ($("#hint").hidden = false, $("#hint").innerHTML = `${t}<small>${b.stage.name}・${b.turn}番目・${b.stage.goal}</small>`);
function draw() {
  const cells = new Map(); if (danger) E.alive(b, "foe").forEach((f) => E.threat(b, f).forEach((k) => cells.set(k, "danger")));
  if (!sel) { if (look) { E.threat(b, look).forEach((k) => cells.set(k, "danger")); cells.set(k2(look), "target"); } board.paint(cells); board.cursor(look); board.drawPath(null); info(look); $("#cmd").hidden = $("#fc").hidden = true; hint(E.alive(b, "me").some((u) => !u.acted) ? "動かす味方を選ぶ" : "全員が動きました"); return; }
  const { u, r, pos, t, sk } = sel; E.stops(r).forEach((c) => { if (!danger || !cells.has(k2(c))) cells.set(k2(c), "move"); });
  E.alive(b, "me").forEach((a) => a !== u && r.has(k2(a)) && cells.set(k2(a), "ally")); E.alive(b, "foe").forEach((f) => E.spotsFor(b, u, r, f, sk).length && cells.set(k2(f), "foe"));
  if (t) { E.spotsFor(b, u, r, t, sk).forEach((c) => cells.set(k2(c), "from")); if (sk) E.skillCells(b, u, pos, t).forEach((c) => k2(c) !== k2(pos) && b.map[c.y][c.x] !== "#" && cells.set(k2(c), "area")); cells.set(k2(t), "target"); }
  board.paint(cells); board.cursor(pos); board.drawPath(E.pathTo(r, pos.x, pos.y)); info(u); hint(t ? "紫のマスから攻撃できる" : "標的か、移動先を選ぶ");
  const s = u.skill, moved = pos.x !== u.x || pos.y !== u.y; $("#cmd").hidden = false; $("#cmd").innerHTML = `<button data-c="atk" aria-pressed="${!sk}">攻撃</button><button data-c="skill" aria-pressed="${sk}" ${u.ki < s.cost ? "disabled" : ""}>戦技<small>気${s.cost}</small></button><button data-c="wait">待機<small>${moved ? "移動する" : "回復+1"}</small></button><button data-c="back">もどる</button>`;
  const F = $("#fc"); F.hidden = !t; $("#hint").hidden = !!t; if (t) { const f = E.forecast(b, u, pos, t, sk), v = (q, d) => `<div class="v"><s>${q.hp} →</s> <span class="${d >= q.hp ? "k" : ""}">${Math.max(0, q.hp - d)}</span></div>`; F.innerHTML = `<div class="l"><div class="n">${u.name}</div>${v(u, f.counter)}<em>${sk ? "反撃を受けない" : f.counter ? "反撃 " + f.counter : "反撃なし"}</em></div><div></div><div class="r"><div class="n">${t.name}</div>${v(t, f.dmg)}<em>${f.dead ? "<b>倒せる</b>" : "傷 " + f.dmg}${f.link ? ` <b>連携+${f.link}</b>` : ""}${f.guard ? " 茂み-1" : ""}${f.hits.length > 1 ? ` <b>${f.hits.length}人に当たる</b>` : ""}</em></div><button class="go" data-c="go">${sk ? "戦技を放つ" : "攻撃する"}</button>`; }
}
function pick(u) { look = null; sel = { u, r: E.reach(b, u), pos: { x: u.x, y: u.y }, t: null, sk: false }; sfx("pick"); draw(); }
function drop() { sel = null; look = null; draw(); }
function aim(t) { const { u, r, pos, sk } = sel; if (!E.canHit(u, pos, t, sk)) { const c = E.bestSpot(b, u, r, t, sk); if (!c) return false; sel.pos = { x: c.x, y: c.y }; } sel.t = t; sfx("pick"); draw(); return true; }
function tap(px, py) {
  if (busy || inDuel) return; const { cell, body } = board.pick(px, py), at = cell && E.unitAt(b, cell.x, cell.y); let u = at || body;
  if (sel && cell && !at && body && body !== sel.u) { const c = sel.r.get(k2(cell)); if (c && !c.pass && !(body.side === "foe" && E.spotsFor(b, sel.u, sel.r, body, sel.sk).length && !sel.t)) u = null; }
  if (sel && u === sel.u && at !== u) u = null;
  if (sel) {
    if (u && u.side === "foe") { if (!aim(u)) { sel = null; look = u; sfx("tap"); draw(); } return; }
    if (u && u !== sel.u && !u.acted) return pick(u);
    const c = cell && sel.r.get(k2(cell)); if (c && !c.pass) { sel.pos = { x: c.x, y: c.y }; if (sel.t && !E.canHit(sel.u, sel.pos, sel.t, sel.sk)) sel.t = null; sfx("step"); return draw(); } return drop();
  }
  if (u && u.side === "me" && !u.acted) return pick(u); look = look === u ? null : u; sfx("tap"); draw();
}
async function command(c) {
  if (!sel || busy) return; wake(); const { u, pos, t, sk, r } = sel; sfx("tap"); if (c === "back") return drop();
  if (c === "atk" || c === "skill") { sel.sk = c === "skill"; if (t && !E.canHit(u, pos, t, sel.sk)) { sel.t = null; aim(t); } return draw(); }
  busy = true; const g = gen; sel = null; $("#cmd").hidden = $("#fc").hidden = true; if (c === "go") await strike(u, pos, t, sk); else { board.paint(null); board.cursor(null); board.drawPath(null); await board.walk(u, E.pathTo(r, pos.x, pos.y)); E.wait(b, u, pos); board.sync(); } if (g !== gen) return; busy = false;
  if (await judge()) return; draw(); if (!E.alive(b, "me").some((q) => !q.acted)) endTurn();
}
async function endTurn() {
  if (busy) return; busy = true; const g = gen; drop(); $("#side").style.visibility = "hidden"; await banner("敵の番", true); E.startSide(b, "foe"); board.sync();
  for (const u of E.alive(b, "foe")) { if (g !== gen) return; if (u.hp <= 0) continue; const p = E.think(b, u); if (!p.target && p.pos.x === u.x && p.pos.y === u.y) { E.wait(b, u, p.pos); continue; } info(u); hint("敵が動いています"); board.cursor(u); await wait(260);
    if (p.target) await strike(u, p.pos, p.target, p.skill); else { await board.walk(u, E.pathTo(E.reach(b, u), p.pos.x, p.pos.y)); E.wait(b, u, p.pos); board.sync(); } if (g !== gen) return; if (await judge()) return; await wait(140); }
  E.startSide(b, "me"); board.sync(); await banner("味方の番"); if (g !== gen) return; $("#side").style.visibility = ""; busy = false; draw();
}
async function judge() {
  const r = E.result(b); if (!r) return false; busy = true; $("#side").style.visibility = ""; await wait(500); const i = STAGES.indexOf(b.stage); sfx(r); $("#hud").hidden = true;
  if (r === "win") { await talk(b.stage.after); const first = i >= save.cleared; if (first) { save.cleared = i + 1; save.points += GROW_POINTS; keep(); } const end = i === STAGES.length - 1; layer(`<div id="res" class="full"><div class="in"><h2>勝利</h2><p>${b.turn}番で決着・味方${E.alive(b, "me").length}人が健在</p>${first ? `<p style="color:var(--gold)">修練を${GROW_POINTS}つ手に入れた</p>` : ""}${end ? "<p>黒鉄との戦いは、ここまで。遊んでくれてありがとう。</p>" : ""}<button class="big p" data-go="prep">支度へ</button></div></div>`); }
  else layer(`<div id="res" class="full"><div class="in"><h2>敗北</h2><p>重装の敵には術が、術師には武器がよく効く。</p><button class="big p" data-go="stage" data-i="${i}">もう一度いどむ</button><button class="big" data-go="prep">支度へ</button></div></div>`); return true;
}

/* ---------- 会話・表紙・支度・設定 ---------- */
const layer = (h) => ($("#layer").innerHTML = h);
function talk(lines) { return new Promise((ok) => { let i = -1; const el = $("#talk"), next = () => { if (++i >= lines.length) { el.hidden = true; el.onclick = null; return ok(); } const [k, t] = lines[i]; el.innerHTML = `<img src="${art[k].bust}" alt=""><div class="bx"><b>${CHARS[k].name}</b>${t}</div>`; sfx("tap"); }; el.hidden = false; el.onclick = next; next(); }); }
function title() { layer(`<div id="title" class="full"><img src="${art.kouran.bust}" alt=""><div class="in"><h1>花刃戦記</h1><p>一手の読みが、勝ち負けを分ける。</p><button class="big p" data-go="${save.cleared ? "prep" : "stage"}" data-i="0">${save.cleared ? "つづきから" : "はじめる"}</button></div></div>`); }
function prep() {
  gen++; b = null; $("#hud").hidden = true; const g = (k, q) => save.grow[k]?.[q] || 0; layer(`<div id="prep" class="full"><div class="in"><h2>出陣の支度</h2><h3>戦場</h3>${STAGES.map((s, i) => `<button class="st" data-go="stage" data-i="${i}" ${i > save.cleared ? "disabled" : ""}><i>${s.no}</i><div><b>${s.name}</b><span>${i < save.cleared ? "勝利ずみ・" : ""}${s.goal}</span></div></button>`).join("")}
  <h3>修練　残り${save.points}</h3>${HEROES.map((k) => { const u = E.makeUnit(k, 0, 0, "me", 0, save.grow[k]); return `<div class="hero"><div><img src="${art[k].icon}" alt=""></div><div><b>${u.name}</b>　${u.job}<br><span>兵力${u.max}</span> <span>攻撃${u.atk}</span> <span>守り${u.def}</span></div><div class="g">${Object.entries(GROW).map(([q, v]) => `<button data-grow="${k}.${q}" ${!save.points || g(k, q) >= v.max ? "disabled" : ""}>${v.name}<br>+${v.add}</button>`).join("")}</div></div>`; }).join("")}<button class="big" data-go="menu">遊び方と設定</button></div></div>`);
}
const SHOW = { all: "すべて見る", skill: "戦技だけ見る", none: "見ない" };
function menu() { layer($("#layer").innerHTML.includes('id="menu"') ? "" : `<div id="menu" class="full"><div class="in"><h2>遊び方</h2><p>味方を選び、敵を押すと攻撃の予想が出ます。紫は、その敵に攻撃できるマスです。押すと立つ場所を変えられます。<br>結果は予想のとおりになり、運では変わりません。<br><b>連携</b>：標的のとなりに味方がいると、1人につき傷+1（2まで）。<br><b>反撃</b>：相手の射程の外から攻撃するか、戦技を使えば受けません。<br><b>気</b>：番が来るたびに1たまり、戦技で使います。動かずに待機すると、気と兵力が1ずつもどります。<br><b>茂み</b>：入るのに移動を2使い、受ける傷が1へります。<br>盤は指で動かせ、2本の指で大きくできます。</p><h2>設定</h2><button class="big" data-set="show">交戦の演出：${SHOW[save.show]}</button><button class="big" data-set="sound">音：${save.sound ? "オン" : "オフ"}</button>${b ? '<button class="big" data-go="prep">戦いをやめて支度へ</button>' : ""}<button class="big p" data-go="close">とじる</button></div></div>`); }
async function stage(i) {
  const g = ++gen; busy = true; $("#load").hidden = false; layer(""); await wait(40); board?.dispose(); b = E.newBattle(i, save.grow); sel = look = null; danger = false; $("#bDanger").setAttribute("aria-pressed", false); board = new Board(b, env, art); duel = new Duel(env, b.stage.theme, duelUI); if (new URLSearchParams(location.search).has("dev")) window.G = { b, board, duel, E, command, pick, aim, draw, tap, save, get busy() { return busy; } };
  resize(); $("#side").style.visibility = ""; $("#load").hidden = true; await talk(b.stage.before); if (g !== gen) return; $("#hud").hidden = false; info(null); $("#cmd").hidden = $("#fc").hidden = true; hint("出陣"); await banner("出陣"); if (g !== gen) return; busy = false; draw();
}
document.addEventListener("click", (e) => { wake(); const t = e.target.closest("button"); if (!t) return; const d = t.dataset; if (d.c) return command(d.c);
  if (d.go) { sfx("tap"); if (d.go === "prep") prep(); if (d.go === "stage") stage(+d.i); if (d.go === "menu") menu(); if (d.go === "close") { layer(""); if (!b) prep(); } }
  if (d.set === "show") { const k = Object.keys(SHOW); save.show = k[(k.indexOf(save.show) + 1) % 3]; keep(); t.textContent = "交戦の演出：" + SHOW[save.show]; } if (d.set === "sound") { setSound((save.sound = !save.sound)); keep(); t.textContent = "音：" + (save.sound ? "オン" : "オフ"); }
  if (d.grow) { const [k, q] = d.grow.split("."); (save.grow[k] ||= {})[q] = (save.grow[k][q] || 0) + 1; save.points--; keep(); sfx("pick"); const y = $("#prep").scrollTop; prep(); $("#prep").scrollTop = y; } });
$("#bMenu").onclick = () => { sfx("tap"); menu(); }; $("#bEnd").onclick = () => endTurn(); $("#bDanger").onclick = () => { if (busy) return; danger = !danger; $("#bDanger").setAttribute("aria-pressed", danger); sfx("tap"); draw(); };

/* 指1本で動かす・2本で大きさ・軽く押すと選ぶ */
const P = new Map(); let moved = 0, pinch = 0; const gl = $("#gl");
gl.addEventListener("pointerdown", (e) => { wake(); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; pinch = 0; });
addEventListener("pointermove", (e) => { const p = P.get(e.pointerId); if (!p || !board) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); P.set(e.pointerId, [e.clientX, e.clientY]); if (moved < 9) return; if (P.size === 1) { const k = board.dist * board.pan.k * 0.0011; board.pan.x -= dx * k; board.pan.z -= dy * k; } else { const [a, c] = [...P.values()], d = Math.hypot(a[0] - c[0], a[1] - c[1]); if (pinch) board.pan.k *= pinch / d; pinch = d; } board.place(); });
addEventListener("pointerup", (e) => { const had = P.delete(e.pointerId); pinch = 0; if (had && !P.size && moved < 9) tap(e.clientX, e.clientY); }); addEventListener("pointercancel", (e) => P.delete(e.pointerId));
gl.addEventListener("wheel", (e) => { if (!board) return; board.pan.k *= 1 + Math.sign(e.deltaY) * 0.07; board.place(); }, { passive: true });

(async () => { try { await document.fonts?.load("800 20px 'Shippori Mincho B1'", "花"); } catch {} art = await shootPortraits(Object.keys(CHARS)); $("#load").hidden = true; title(); if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("./sw.js").catch(() => {}); })().catch((e) => { $("#loadT").textContent = "読みこめませんでした。ページを開き直してください。"; console.error(e); });
