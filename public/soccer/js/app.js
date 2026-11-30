/* サッカーゲーム：画面。仕組みは sim.js、実況の文は talk.js。
   画面の文は PRESS START の日本語の決まり（docs/kaisha/nihongo.md）で書く（問44）。 */
import * as D from "./data.js";
import * as S from "./sim.js";
import * as T from "./talk.js";
import * as PI from "./pitch.js";

const SAVE_KEY = "soccer-v1";
const $top = document.getElementById("top");
const $main = document.getElementById("main");
const $foot = document.getElementById("foot");
const $sheet = document.getElementById("sheet");

/* ===== 保存 ===== */
function load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); return s && s.v === 1 ? s : null; } catch { return null; } }
function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* 保存できなくても遊べる */ } }
let save = load() || { v: 1, team: null, opp: null, sound: true, last: { formation: "4-4-2", tactic: "balance" } };
function ensureOpponents() {
  if (save.opp) return;
  save.opp = {};
  let used = [];
  D.OPPONENTS.forEach((o, i) => { const ps = S.makeSquad(7001 + i * 977, o.base, o.spread, used); used = used.concat(ps.map((p) => p.sei)); save.opp[o.key] = ps; });
}

/* ===== 小さな道具 ===== */
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "style") e.style.cssText = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
const btn = (text, onclick, cls = "btn", extra = {}) => el("button", { type: "button", class: cls, onclick, ...extra }, text);
function clear(n) { n.replaceChildren(); if (n === $main) n.scrollTop = 0; }
const _append = Element.prototype.append;
/* null や false は入れない */
function put(n, ...kids) { _append.apply(n, kids.flat().filter((k) => k != null && k !== false)); }
function colorVars(c) { const col = typeof c === "string" ? D.colorOf(c) : c; const border = col.key === "white" || col.key === "yellow" ? "rgba(0,0,0,.45)" : "rgba(0,0,0,.12)"; return `--tc:${col.main};--ti:${col.ink};--tb:${border}`; }
/* 特技の名前を並べる。多いときは「ほかNつ」 */
function spText(p, max = 2) { const n = p.specials.map((k) => D.SPECIAL[k].name); return n.length <= max ? n.join("・") : `${n.slice(0, max).join("・")} ほか${n.length - max}つ`; }
function pn(p, color) { return el("span", { class: "pn", style: colorVars(color) }, p.sei); }

/* エンブレム */
const SVGNS = "http://www.w3.org/2000/svg";
function svg(tag, attrs) { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; }
function emblem(team, size = 48) {
  const col = D.colorOf(team.color);
  const s = svg("svg", { viewBox: "0 0 100 100", width: size, height: size, class: "emb", "aria-hidden": "true" });
  const shapes = {
    shield: "M50 4 L92 16 L88 58 C84 78 68 90 50 97 C32 90 16 78 12 58 L8 16 Z",
    circle: null,
    diamond: "M50 3 L97 50 L50 97 L3 50 Z",
    star: "M50 3 L61 34 L95 35 L68 56 L78 90 L50 70 L22 90 L32 56 L5 35 L39 34 Z",
    crest: "M14 10 H86 V54 C86 76 68 90 50 97 C32 90 14 76 14 54 Z",
  };
  const stroke = col.key === "white" || col.key === "yellow" ? "#1b1b1b" : "#ffffff";
  if (team.shape === "circle") { s.append(svg("circle", { cx: 50, cy: 50, r: 46, fill: col.main, stroke: "#1b1b1b", "stroke-width": 3 })); s.append(svg("circle", { cx: 50, cy: 50, r: 36, fill: "none", stroke, "stroke-width": 3 })); }
  else s.append(svg("path", { d: shapes[team.shape] || shapes.shield, fill: col.main, stroke: "#1b1b1b", "stroke-width": 3, "stroke-linejoin": "round" }));
  const tx = svg("text", { x: 50, y: team.shape === "star" ? 63 : 64, "text-anchor": "middle", "font-size": team.shape === "star" ? 24 : 36, "font-weight": 900, "font-family": "Zen Kaku Gothic New, Hiragino Sans, sans-serif", fill: stroke });
  tx.textContent = [...(team.short || team.name || "?")][0];
  s.append(tx);
  return s;
}

/* ===== 音（効果音だけ。問47） ===== */
let ac = null;
function audio() { if (!save.sound) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); return ac; } catch { return null; } }
function tone(freq, dur, type = "sine", vol = 0.12, when = 0) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + when;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
function whistle(times = 1) {
  const a = audio(); if (!a) return;
  for (let i = 0; i < times; i++) {
    const t0 = a.currentTime + i * 0.45, len = i === times - 1 && times > 1 ? 0.7 : 0.3;
    const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain();
    o.type = "sine"; o.frequency.value = 2900; lfo.frequency.value = 28; lg.gain.value = 120;
    lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.08, t0 + 0.02); g.gain.setValueAtTime(0.08, t0 + len - 0.05); g.gain.linearRampToValueAtTime(0, t0 + len);
    o.connect(g).connect(a.destination); o.start(t0); lfo.start(t0); o.stop(t0 + len + 0.05); lfo.stop(t0 + len + 0.05);
  }
}
function cheer() {
  const a = audio(); if (!a) return;
  const len = 2.2, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.7;
  const g = a.createGain(); const t0 = a.currentTime;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.25, t0 + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t0 + len);
  src.connect(f).connect(g).connect(a.destination); src.start(t0);
}
const click = () => tone(1400, 0.04, "square", 0.03);
/* 心臓の音（チャンス） */
function heartbeat() { tone(62, 0.16, "sine", 0.35, 0); tone(55, 0.2, "sine", 0.28, 0.22); }
/* どよめき（シュートの瞬間） */
function murmur() {
  const a = audio(); if (!a) return;
  const len = 1.1, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 500; f.Q.value = 0.8;
  const g = a.createGain(); const t0 = a.currentTime;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.12, t0 + 0.5); g.gain.linearRampToValueAtTime(0, t0 + len);
  src.connect(f).connect(g).connect(a.destination); src.start(t0);
}

/* ===== 上の帯 ===== */
function header(title, back) {
  clear($top);
  const row = el("div", { class: "top-in" });
  if (back) row.append(btn("← 戻る", () => { click(); back(); }, "iconbtn"));
  row.append(el("h1", { text: title }));
  const sb = btn(speaker(save.sound), (e) => { save.sound = !save.sound; store(); e.currentTarget.replaceChildren(speaker(save.sound)); e.currentTarget.setAttribute("aria-label", save.sound ? "効果音を消す" : "効果音を鳴らす"); if (save.sound) click(); }, "iconbtn", { "aria-label": save.sound ? "効果音を消す" : "効果音を鳴らす" });
  row.append(sb);
  $top.append(row);
}
function speaker(on) {
  const s = svg("svg", { viewBox: "0 0 24 24", width: 22, height: 22, "aria-hidden": "true" });
  s.append(svg("path", { d: "M4 9h4l5-4v14l-5-4H4z", fill: "currentColor" }));
  if (on) { s.append(svg("path", { d: "M16 8.5a5 5 0 0 1 0 7", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round" })); s.append(svg("path", { d: "M18.5 6a8.5 8.5 0 0 1 0 12", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round" })); }
  else s.append(svg("path", { d: "M16 9l5 6M21 9l-5 6", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round" }));
  return s;
}
function footer(...buttons) { clear($foot); $foot.hidden = !buttons.length; for (const b of buttons) $foot.append(b); }

/* ===== 1. チームを作る（問17） ===== */
function renderCreate() {
  header("チームを作る");
  clear($main);
  const draft = { name: "", short: "", town: "", coach: "", color: "blue", shape: "shield" };
  const preview = el("div", { class: "hero" });
  const drawPreview = () => { clear(preview); preview.append(emblem({ ...draft, short: draft.short || draft.name || "?" }, 84), el("div", { class: "name", text: draft.name || "チーム名" }), el("div", { class: "sub", text: `${draft.town || "ホームの町"}・監督 ${draft.coach || "あなた"}` })); };
  const field = (label, key, ph, max) => {
    const id = "f-" + key;
    const inp = el("input", { id, placeholder: ph, maxlength: max, autocomplete: "off" });
    inp.addEventListener("input", () => { draft[key] = inp.value.trim(); if (key === "name" && !shortTouched) { draft.short = [...draft.name.replace(/(FC|ＦＣ|SC|ユナイテッド|シティ)/g, "").trim()].slice(0, 3).join(""); shortInp.value = draft.short; } drawPreview(); check(); });
    return { box: el("div", { class: "field" }, el("label", { for: id, text: label }), inp), inp };
  };
  let shortTouched = false;
  const fName = field("チーム名", "name", "例：港町FC", 14);
  const fShort = field("短い名前（実況やスコアで使う。3文字まで）", "short", "例：港町", 3);
  const shortInp = fShort.inp;
  shortInp.addEventListener("input", () => { shortTouched = true; });
  const fTown = field("ホームの町", "town", "例：港町", 10);
  const fCoach = field("監督（あなた）の名前", "coach", "例：山田", 10);
  const colors = el("div", { class: "chips" });
  const drawColors = () => { clear(colors); for (const c of D.COLORS) colors.append(el("button", { type: "button", class: "swatch", style: `background:${c.main}`, "aria-label": c.name, "aria-pressed": String(draft.color === c.key), onclick: () => { draft.color = c.key; drawColors(); drawPreview(); } })); };
  const shapes = el("div", { class: "chips" });
  const drawShapes = () => { clear(shapes); for (const s of D.EMBLEM_SHAPES) shapes.append(el("button", { type: "button", class: "chip", "aria-pressed": String(draft.shape === s.key), onclick: () => { draft.shape = s.key; drawShapes(); drawPreview(); } }, emblem({ ...draft, shape: s.key, short: draft.short || "?" }, 22), s.name)); };
  drawColors(); drawShapes(); drawPreview();
  put($main, preview, fName.box, fShort.box, fTown.box, fCoach.box, el("h2", { text: "チームの色" }), colors, el("h2", { text: "エンブレムの形" }), shapes,
    el("p", { class: "note", text: "選手23人は、チームを作るとゲームが用意します。" }));
  const go = btn("チームを作る", () => {
    ensureOpponents();
    const used = Object.values(save.opp).flat().map((p) => p.sei);
    const seed = (Date.now() ^ 0x5bd1e995) >>> 0;
    save.team = { ...draft, short: draft.short || [...draft.name].slice(0, 3).join(""), players: S.makeSquad(seed, D.MY_BASE, 7, used), created: Date.now() };
    store(); click(); renderHome(true);
  });
  const check = () => { go.disabled = !(draft.name && draft.town && draft.coach); };
  check();
  footer(go);
}

/* ===== 2. ホーム ===== */
function renderHome(fresh) {
  header(save.team.name);
  clear($main);
  const t = save.team;
  const top3 = [...t.players].sort((a, b) => S.ovr(b) - S.ovr(a)).slice(0, 3);
  put($main, 
    el("div", { class: "hero" }, emblem(t, 96), el("div", { class: "name", text: t.name }), el("div", { class: "sub", text: `ホーム：${t.town}　監督：${t.coach}` })),
    fresh ? el("p", { class: "alert", text: `選手23人がそろいました。中心になりそうなのは、${top3.map((p) => p.sei).join("・")}です。` }) : null,
    el("div", { class: "stack" },
      btn("試合をする", () => { click(); renderOpponents("normal"); }),
      btn("おまかせで始める", () => { click(); renderOpponents("auto"); }, "btn sub"),
      btn("選手を見る", () => { click(); renderPlayers(); }, "btn sub")),
    el("p", { class: "note", text: "おまかせで始めると、先発と作戦を自動で決めて、すぐにキックオフします。" }),
  );
  footer();
}

/* ===== 3. 相手を選ぶ（問13・問30） ===== */
function oppTeam(o) { return { name: o.name, short: o.short, town: o.town, color: awayColor(o), shape: o.shape }; }
function awayColor(o) {
  const mine = D.colorOf(save.team.color), theirs = D.colorOf(o.color);
  const near = mine.key === theirs.key || (mine.hue >= 0 && theirs.hue >= 0 && Math.min(Math.abs(mine.hue - theirs.hue), 360 - Math.abs(mine.hue - theirs.hue)) < 28);
  return near ? o.away : o.color;
}
function avg(players) { const xi = [...players].sort((a, b) => S.ovr(b) - S.ovr(a)).slice(0, 11); return Math.round(xi.reduce((s, p) => s + S.ovr(p), 0) / xi.length); }
function renderOpponents(mode) {
  ensureOpponents();
  header("相手を選ぶ", renderHome);
  clear($main);
  put($main, el("p", { class: "lead", text: "どのチームと戦いますか。" }));
  for (const o of D.OPPONENTS) {
    const tm = oppTeam(o);
    put($main, el("button", { type: "button", class: "card", onclick: () => { click(); startPrep(o, mode); } },
      emblem(tm, 52),
      el("div", {}, el("div", { class: "t" }, o.name, el("span", { class: `lvl ${o.level}`, text: o.level })), el("div", { class: "s", text: `${o.style}。並び方は${o.formation}。` }), el("div", { class: "s", text: `チームの強さ ${avg(save.opp[o.key])}（あなたのチームは ${avg(save.team.players)}）` }))));
  }
  footer();
}

/* ===== 4. 試合の準備（問7） ===== */
let prep = null;
function startPrep(o, mode) {
  const seed = (Date.now() * 7 + 13) >>> 0;
  const mine = save.team.players.map((p) => ({ ...p }));
  const theirs = save.opp[o.key].map((p) => ({ ...p }));
  S.rollForm(seed, mine); S.rollForm(seed + 101, theirs);
  const formation = mode === "auto" ? "4-4-2" : save.last.formation;
  const lu = S.autoLineup(mine, formation);
  prep = { o, mode, seed, mine, theirs, formation, tactic: mode === "auto" ? "balance" : save.last.tactic, xi: lu.xi, bench: lu.bench, kick: S.autoKickers(mine, lu.xi), sel: null };
  if (mode === "auto") return kickoff();
  renderPrep();
}
function renderPrep() {
  const P = prep;
  header("試合の準備", () => renderOpponents(P.mode));
  clear($main);
  const my = save.team;
  const byId = Object.fromEntries(P.mine.map((p) => [p.id, p]));
  // 並び方
  const fChips = el("div", { class: "chips" }, D.FORMATION_KEYS.map((k) => el("button", { type: "button", class: "chip", "aria-pressed": String(P.formation === k), onclick: () => { P.formation = k; renderPrep(); } }, k)));
  const tChips = el("div", { class: "chips" }, D.TACTIC_KEYS.map((k) => el("button", { type: "button", class: "chip", "aria-pressed": String(P.tactic === k), onclick: () => { P.tactic = k; renderPrep(); } }, D.TACTICS[k].name)));
  // 先発の枠
  const slots = S.assignSlots(P.xi.map((id) => byId[id]), P.formation);
  const slotOf = Object.fromEntries(slots.map((s) => [s.pid, s.slot.split(":")[0]]));
  const order = ["GK", "CB", "SB", "DM", "AM", "WG", "FW"];
  const xiSorted = [...P.xi].sort((a, b) => order.indexOf(slotOf[a]) - order.indexOf(slotOf[b]));
  const out = P.mine.filter((p) => !P.xi.includes(p.id) && !P.bench.includes(p.id)).map((p) => p.id);
  const row = (id, where) => {
    const p = byId[id];
    const role = where === "xi" ? slotOf[id] : p.pos;
    const fit = p.fit[role];
    const f = D.formOf(p.form);
    const sel = P.sel === id;
    return el("button", { type: "button", class: "row" + (sel ? " sel" : ""), onclick: () => onPick(id) },
      el("span", { class: "pos", text: D.POS_SHORT[role] }),
      el("span", { class: "no", text: p.num }),
      el("span", { class: "nm" }, el("b", {}, pn(p, my.color)), el("span", {}, `${D.POS_NAME[p.pos]}　`, el("span", { class: "fit", text: where === "xi" ? `適性 ${fit}` : "" }), where === "xi" ? "　" : "", el("span", { class: `form f${p.form}`, text: `${f.mark}${f.name}` })), p.specials.length ? el("span", { class: "spl", text: spText(p, 3) }) : null),
      el("span", { class: `ov tier-${D.statTier(S.ovr({ ...p, pos: role }))}`, text: Math.round(S.ovr({ ...p, pos: role }) * D.FIT_MUL[fit]) }));
  };
  const onPick = (id) => {
    if (P.sel == null) { P.sel = id; renderPrep(); return; }
    if (P.sel === id) { P.sel = null; renderPrep(); return; }
    const a = P.sel, b = id;
    const where = (x) => (P.xi.includes(x) ? "xi" : P.bench.includes(x) ? "bench" : "out");
    const wa = where(a), wb = where(b);
    const arr = { xi: P.xi, bench: P.bench };
    if (wa !== "out" && wb !== "out") { const ia = arr[wa].indexOf(a), ib = arr[wb].indexOf(b); arr[wa][ia] = b; arr[wb][ib] = a; }
    else if (wa === "out" && wb !== "out") arr[wb][arr[wb].indexOf(b)] = a;
    else if (wb === "out" && wa !== "out") arr[wa][arr[wa].indexOf(a)] = b;
    P.sel = null;
    fixKickers();
    renderPrep();
  };
  const fixKickers = () => { for (const k of ["pk", "fk", "ck", "captain"]) if (!P.xi.includes(P.kick[k])) P.kick[k] = S.autoKickers(P.mine, P.xi)[k]; };
  const kickSel = (label, key) => {
    const s = el("select", { id: "k-" + key, onchange: (e) => { P.kick[key] = Number(e.target.value); } });
    for (const id of xiSorted) { const p = byId[id]; if (key !== "captain" && p.pos === "GK") continue; const o = el("option", { value: id }, `${p.num} ${p.sei}${p.specials.includes({ pk: "pkm", fk: "fk", ck: "ck", captain: "capt" }[key]) ? "（特技）" : ""}`); if (P.kick[key] === id) o.selected = true; s.append(o); }
    return el("div", { class: "kick" }, el("label", { for: "k-" + key, text: label }), s);
  };
  const gkIn = P.xi.some((id) => byId[id].pos === "GK");
  put($main, 
    el("p", { class: "lead" }, "相手は", el("b", { text: P.o.name }), `（${P.o.level}）。${P.o.style}。`),
    el("h2", { text: "並び方" }), fChips,
    el("h2", { text: "チームの作戦" }), tChips, el("p", { class: "note", text: D.TACTICS[P.tactic].desc + "。" }),
    el("h2", { text: `先発 ${P.xi.length}人` }),
    el("p", { class: "note", text: P.sel ? "入れかえる相手の選手を押してください。" : "選手を2人続けて押すと、入れかわります。数字は、そのポジションでの強さです。" }),
    !gkIn ? el("p", { class: "alert", text: "先発にキーパーがいません。" }) : null,
    el("div", { class: "list" }, xiSorted.map((id) => row(id, "xi"))),
    el("h2", { text: `控え ${P.bench.length}人` }),
    el("div", { class: "list" }, P.bench.map((id) => row(id, "bench"))),
    el("h2", { text: `メンバー外 ${out.length}人` }),
    el("div", { class: "list" }, out.map((id) => row(id, "out"))),
    el("h2", { text: "キッカーとキャプテン" }),
    kickSel("PK", "pk"), kickSel("フリーキック", "fk"), kickSel("コーナーキック", "ck"), kickSel("キャプテン", "captain"),
  );
  footer(btn("おまかせで選ぶ", () => { const lu = S.autoLineup(P.mine, P.formation); P.xi = lu.xi; P.bench = lu.bench; P.kick = S.autoKickers(P.mine, P.xi); P.sel = null; renderPrep(); }, "btn sub small"),
    btn("キックオフ", () => { save.last = { formation: P.formation, tactic: P.tactic }; store(); kickoff(); }, "btn", { disabled: P.xi.length !== 11 || !gkIn }));
}

/* ===== 5. 試合 ===== */
let M = null; // { m, home, away, feed }
function kickoff() {
  const P = prep;
  const my = save.team, o = P.o;
  const ok = S.autoLineup(P.theirs, o.formation);
  const home = { name: my.name, short: my.short, town: my.town, color: my.color, ai: false, players: P.mine, lineup: { xi: P.xi, bench: P.bench, formation: P.formation, tactic: P.tactic, kick: { ...P.kick } } };
  const away = { name: o.name, short: o.short, town: o.town, color: awayColor(o), ai: true, players: P.theirs, lineup: { ...ok, formation: o.formation, tactic: o.tactic, kick: S.autoKickers(P.theirs, ok.xi) } };
  const m = S.createMatch(home, away, P.seed ^ 0x9e3779b9);
  M = { m, colors: { H: my.color, A: away.color }, queue: [], hold: null };
  renderMatch();
  step();
}
function teamColor(side) { return M.colors[side]; }
/* 場面の途中では、ゴールの文が出るまで点と時計を前のままにする */
function nowBoard() { const m = M.m; return { score: [m.t.H.score, m.t.A.score], pk: [m.t.H.pk, m.t.A.pk], clock: m.period === 5 ? "PK戦" : S.clockText(m), poss: S.possession(m) }; }
function scoreboard() {
  const m = M.m;
  clear($top);
  const H = m.t.H, A = m.t.A;
  const v = M.hold || nowBoard();
  const [ph, pa] = v.poss;
  const sc = `${v.score[0]}-${v.score[1]}`;
  $top.append(
    el("div", { class: "score" },
      el("div", { class: "tm" }, el("i", { class: "tc", style: `background:${D.colorOf(teamColor("H")).main}` }), el("span", { text: H.short })),
      el("div", { class: "mid" }, el("div", { class: "sc", text: sc }), el("div", { class: "clock", text: m.period === 5 ? `PK ${v.pk[0]}-${v.pk[1]}` : v.clock })),
      el("div", { class: "tm a" }, el("span", { text: A.short }), el("i", { class: "tc", style: `background:${D.colorOf(teamColor("A")).main}` }))),
    momRow(),
    el("div", { class: "poss" }, el("span", { text: `${ph}%` }), el("div", { class: "bar", "aria-label": `ボールを持った割合 ${ph}% 対 ${pa}%` }, el("i", { style: `width:${ph}%;background:${D.colorOf(teamColor("H")).main}` }), el("i", { style: `width:${pa}%;background:${D.colorOf(teamColor("A")).main}` })), el("span", { text: `${pa}%` })),
  );
}
function momRow() {
  const mo = M.mom || { H: 0, A: 0 };
  const v = Math.max(-1, Math.min(1, (mo.H - mo.A) / (mo.H + mo.A + 3)));
  const side = v >= 0 ? "H" : "A";
  const w = Math.round(Math.abs(v) * 50);
  const word = Math.abs(v) < 0.12 ? "互角" : `${M.m.t[side].short}が押している`;
  return el("div", { class: "mom", "aria-label": `試合の勢い：${word}` },
    el("span", { class: "mom-l", text: "勢い" }),
    el("div", { class: "mom-bar" }, el("i", { class: "mom-mid" }), el("i", { class: "mom-fill", style: `${side === "H" ? "right:50%" : "left:50%"};width:${w}%;background:${D.colorOf(teamColor(side)).main}` })),
    el("span", { class: "mom-w", text: word }));
}
/* 図の大きさを、文が入るぶんを残した高さに合わせる（iPhoneのSafariで図が文に重なっていた） */
function fitPitch() {
  if (!M || !M.stage || !M.pitch) return;
  const svgEl = M.pitch.root;
  const H = M.stage.clientHeight, W = M.stage.clientWidth;
  const capH = M.cap.offsetHeight;
  const h = Math.max(120, Math.min(H - capH - 10, W * 1.04));
  svgEl.style.height = `${Math.floor(h)}px`;
  svgEl.style.width = `${Math.floor(h / 1.04)}px`;
}
window.addEventListener("resize", () => fitPitch());
function renderMatch() {
  $app.classList.remove("chance");
  scoreboard();
  clear($main);
  // ピッチの図と、そのタップの文だけを出す（問65・問66）。それまでの実況は［記録］で見る
  M.pitch = PI.createPitch(M.m, M.colors);
  M.cap = el("div", { class: "cap" });
  M.feed = el("div", { class: "feed" });
  M.log = el("div", { class: "log", hidden: true }, el("div", { class: "log-h" }, el("b", { text: "実況の記録" }), btn("閉じる", () => { M.log.hidden = true; }, "chip")), M.feed);
  const stage = el("div", { class: "stage" }, M.pitch.root, M.cap);
  M.stage = stage;
  put($main, stage, M.log);
  $main.classList.add("match");
  matchFooter();
}
function matchFooter() {
  const m = M.m;
  if (m.done) { footer(btn("結果を見る", () => { click(); renderResult(); })); return; }
  const logBtn = btn("記録", () => { M.log.hidden = !M.log.hidden; if (!M.log.hidden) M.feed.lastElementChild?.scrollIntoView({ block: "end" }); }, "btn sub small");
  if (M.queue.length) { footer(logBtn, btn("采配", null, "btn sub small", { disabled: true }), btn("次へ", () => step(), "btn", { id: "next" })); return; }
  footer(logBtn, btn("采配", () => { click(); openSheet("sub"); }, "btn sub small"), btn(m.phase === "pk" ? "次のキッカー" : "次へ", () => step(), "btn", { id: "next" }));
}
function segsToNodes(segs) { return segs.map((s) => (typeof s === "string" ? s : pn(s.p, teamColor(s.p.side)))); }
function addScene(side, lines, label) {
  const color = side ? teamColor(side) : null;
  const box = el("div", { class: "scene" + (side ? "" : " neutral"), style: color ? colorVars(color) : "" });
  box.append(el("i", { class: "band" }));
  const body = el("div", { class: "body" });
  if (label) body.append(el("div", { class: "who" }, el("span", { text: label })));
  box.append(body);
  M.feed.append(box);
  M.body = body;
  M.side = side;
  addLines(lines, true);
}
function lineNode(ln) { return el("p", { class: "ln " + ln.cls }, segsToNodes(ln.segs), (ln.tags || []).map((t) => el("span", { class: "tag", text: `【${t}】` }))); }
function addLines(lines, first) {
  for (const ln of lines) M.body.append(lineNode(ln));
  // 画面には、このタップの文だけ
  clear(M.cap);
  // 帯の色は、その文のチームの色（守る側の形の文なら守る側）
  const lineSide = (lines.find((l) => l.side && l.cls !== "talk") || {}).side || M.side;
  const color = lineSide ? teamColor(lineSide) : null;
  M.cap.setAttribute("style", color ? colorVars(color) : "");
  M.cap.classList.toggle("neutral", !lineSide);
  for (const ln of lines) M.cap.append(lineNode(ln));
  fitPitch();
  if (M.pitch) PI.show(M.pitch, lines, M.side);
}
/* 止めるところ（brk）で区切る */
/* ふだんは2行まで、チャンス（hot）は1行ずつ（問63）。解説と点の表示は前の行といっしょに出す */
const ATTACH = new Set(["talk", "score"]);
function chunks(lines) {
  // 1回のタップで1文ずつ。解説と点の表示は、前の文といっしょに出す。ゴールの文はまとめて出す
  const out = [];
  let goalMode = false;
  for (const ln of lines) {
    if (out.length && (ATTACH.has(ln.cls) || (goalMode && ln.cls !== "goal"))) { out[out.length - 1].push(ln); continue; }
    out.push([ln]);
    goalMode = ln.cls === "goal";
  }
  return out;
}
/* ふだんのパス回し（自陣・中盤の静かな動き）は自動で進める（問68） */
const AUTO_KINDS = new Set(["pass", "long", "dribble", "throw", "goalkick", "gkhold", "restart", "start", "kickoff", "win"]);
function isAuto(part) {
  if (!part || !part.length) return false;
  return part.every((ln) => ln.cls === "talk" || ln.cls === "score" ? ln.cls === "talk" : (ln.cls === "play" || ln.cls === "warm") && ln.b && AUTO_KINDS.has(ln.b.kind) && !ln.brk && (ln.b.z2 ?? ln.b.z ?? 0) <= 2 && !(ln.tags && ln.tags.length));
}
let autoTimer = null;
function stopAuto() { if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } }
function scheduleAuto(part) {
  stopAuto();
  if (!M || M.m.done || M.m.need || !isAuto(part) || !$sheet.hidden) return;
  const wait = part.some((ln) => ln.cls === "talk") ? 1700 : 850;
  autoTimer = setTimeout(() => { autoTimer = null; if (M && $sheet.hidden && !M.m.need) step(true); }, wait);
}
/* 区切りの続きを出す */
function reveal() {
  const part = M.queue.shift();
  M.lastPart = part;
  if (M.pendingScene) {
    // 待っていた新しい場面を、ここで出す
    const ps = M.pendingScene; M.pendingScene = null;
    if (ps.period) { const b = ps.period; if (b.kind === "periodStart") whistle(1); else if (b.kind === "fullTime" || b.toPk) whistle(3); else whistle(2); }
    addScene(ps.side, part, ps.label);
    if (ps.pkEnd) whistle(3);
    if (!ps.period) effects(part);
    if (!M.queue.length) { M.hold = null; if (M.momNext) { M.mom = M.momNext; M.momNext = null; } }
    finishStep();
    return;
  }
  addLines(part, false);
  effects(part);
  if (part.some((ln) => ln.cls === "score") && M.hold) M.hold.score = nowBoard().score;
  if (!M.queue.length) { M.hold = null; if (M.momNext) { M.mom = M.momNext; M.momNext = null; } }
  finishStep();
}
/* チャンスとゴールの演出（問64） */
const $app = document.getElementById("app");
function effects(part) {
  const goalLn = part.find((ln) => ln.cls === "goal");
  if (goalLn) { $app.classList.remove("chance"); goalFx(part); cheer(); return; }
  const hot = part.some((ln) => ln.cls === "hot");
  $app.classList.toggle("chance", hot);
  if (hot && part.some((ln) => ln.brk)) { heartbeat(); murmur(); }
  else if (hot) heartbeat();
  else click();
}
function goalFx(part) {
  const ln = part.find((l) => l.cls === "goal2") || part[0];
  const seg = ln.segs.find((x) => x && x.p);
  const p = seg ? seg.p : null;
  const col = p ? D.colorOf(teamColor(p.side)) : D.colorOf("green");
  const fx = el("div", { class: "goalfx", style: `--tc:${col.main};--ti:${col.ink}`, onclick: () => fx.remove() },
    el("div", { class: "gf-in" }, el("div", { class: "gf-big", text: "ゴール！" }), p ? el("div", { class: "gf-who" }, el("span", { class: "gf-no", text: p.num }), p.sei) : null, p ? el("div", { class: "gf-team", text: M.m.t[p.side].name }) : null));
  document.body.append(fx);
  $app.classList.remove("shake"); void $app.offsetWidth; $app.classList.add("shake");
  setTimeout(() => fx.remove(), 2300);
}
/* 試合の勢い：相手陣内に入る・シュート・コーナー・ゴールで増え、場面ごとに少しずつ減る */
function momentum(sc) {
  const cur = { ...(M.mom || { H: 0, A: 0 }) };
  cur.H *= 0.72; cur.A *= 0.72;
  for (const b of sc.beats) {
    const s = b.p ? b.p.side : sc.side;
    if (!s) continue;
    if (b.kind === "pass" && !b.fail && b.z2 >= 3) cur[s] += 0.8;
    if ((b.kind === "thru" && b.ok) || (b.kind === "dribble" && b.ok && b.z >= 3)) cur[s] += 1;
    if (b.kind === "cross" && !b.blocked) cur[s] += 1;
    if (b.kind === "shot") cur[s] += 1.6;
    if (b.kind === "corner") cur[s] += 0.8;
    if (b.kind === "goal") cur[s] += 2.5;
    if (b.kind === "win" && b.counter) cur[s] += 0.8;
  }
  return cur;
}
function finishStep() {
  const m = M.m;
  scoreboard();
  matchFooter();
  if (!M.queue.length && m.need) { stopAuto(); openSheet("sub"); return; }
  // 静かな動きなら、次も自動で（次の区切りが静かでなくても、そこで止まる）
  scheduleAuto(M.lastPart);
}
function step(auto) {
  const m = M.m;
  stopAuto();
  // 自動で進んでいるとき、次がチャンスなどの静かでない動きなら、ここで止まって待つ
  if (auto && M.queue.length && !isAuto(M.queue[0])) { M.waitTap = true; return; }
  M.waitTap = false;
  if (M.log) M.log.hidden = true;
  if (M.queue.length) { reveal(); return; }
  if (m.need) { openSheet("sub"); return; }
  const before = nowBoard();
  const sc = S.nextScene(m);
  if (!sc) { if (m.need) openSheet("sub"); matchFooter(); return; }
  const lines = T.sceneLines(m, sc);
  // 自動で進んでいて、次の場面の最初が静かでないなら、出さずに待つ（次のタップで出す）
  if (auto && (sc.kind !== "play" || !isAuto(chunks(lines)[0]))) {
    const parts = sc.kind === "play" ? chunks(lines) : [lines];
    const b0 = sc.beats[0];
    M.queue = parts;
    M.pendingScene = { side: sc.kind === "period" ? null : sc.side, label: sc.kind === "period" && b0.kind === "periodStart" ? ["", "前半", "後半", "延長前半", "延長後半"][b0.period] : sc.kind === "pk" ? "PK戦" : "", period: sc.kind === "period" ? b0 : null, pkEnd: sc.beats.some((x) => x.kind === "pkEnd") };
    M.hold = { ...before, clock: S.clockText(m) };
    if (sc.kind === "play") M.momNext = momentum(sc);
    M.waitTap = true;
    matchFooter();
    return;
  }
  if (sc.kind === "period") {
    const b = sc.beats[0];
    if (b.kind === "periodStart") whistle(1);
    else if (b.kind === "fullTime" || b.toPk) whistle(3);
    else whistle(2);
    addScene(null, lines, b.kind === "periodStart" ? ["", "前半", "後半", "延長前半", "延長後半"][b.period] : "");
  } else {
    const parts = sc.kind === "play" ? chunks(lines) : [lines];
    const firstPart = parts.shift();
    M.queue = parts;
    // 区切りが残っているあいだは、点と時計を前のままにする（時計だけは少し進める）
    M.hold = parts.length ? { ...before, clock: S.clockText(m) } : null;
    if (M.hold && !firstPart.some((ln) => ln.cls === "score")) M.hold.score = before.score;
    M.lastPart = firstPart;
    addScene(sc.side, firstPart, sc.kind === "pk" ? "PK戦" : "");
    if (sc.kind === "play") M.momNext = momentum(sc);
    effects(firstPart);
  }
  if (sc.beats.some((b) => b.kind === "pkEnd")) whistle(3);
  finishStep();
}

/* 指示（交代・作戦・並び方・キッカー。問15） */
function openSheet(tab) {
  stopAuto();
  const m = M.m;
  const t = m.t.H;
  $sheet.hidden = false;
  clear($sheet);
  const bg = el("div", { class: "sheet-bg", onclick: (e) => { if (e.target === bg && !m.need) closeSheet(); } });
  const sh = el("div", { class: "sheet", role: "dialog", "aria-label": "采配" });
  const tabs = [["sub", "交代"], ["tactic", "作戦"], ["formation", "並び方"], ["kick", "キッカー"]];
  const head = el("div", { class: "sheet-h" }, el("b", { text: "采配" }), m.need ? null : btn("閉じる", closeSheet, "chip"));
  const tabRow = el("div", { class: "tabs" }, tabs.map(([k, n]) => el("button", { type: "button", class: "chip", "aria-pressed": String(tab === k), disabled: m.need && k !== "sub" ? true : null, onclick: () => openSheet(k) }, n)));
  const body = el("div", { class: "sheet-b" });
  const foot = el("div", { class: "sheet-f" });
  const color = teamColor("H");
  if (tab === "sub") {
    let outSel = m.need ? m.need.pid : null, inSel = null;
    const need = m.need;
    const draw = () => {
      clear(body); clear(foot);
      if (need) {
        const p = t.byId[need.pid];
        body.append(el("p", { class: "alert" }, need.reason === "injury" ? [pn(p, color), "がケガで続けられません。代わりに入れる選手を選んでください。"] : ["キーパーの", pn(p, color), "が退場しました。控えのキーパーを入れると、フィールドの選手が1人下がります。"]));
      }
      const left = t.maxSubs - t.subs;
      body.append(el("p", { class: "note", text: `交代できるのは、あと${left}人です。` }));
      body.append(el("h2", { text: need && need.reason === "gk" ? "下げる選手" : "下げる選手" }));
      const onList = S.onPitch(t).sort((a, b) => ["GK", "CB", "SB", "DM", "AM", "WG", "FW"].indexOf(a.slot.split(":")[0]) - ["GK", "CB", "SB", "DM", "AM", "WG", "FW"].indexOf(b.slot.split(":")[0]));
      const pl = el("div", { class: "list" });
      const outList = need && need.reason === "injury" ? [t.byId[need.pid]] : onList.filter((p) => !(need && need.reason === "gk" && p.slot.startsWith("GK")));
      for (const p of outList) {
        const role = p.slot ? p.slot.split(":")[0] : p.pos;
        pl.append(el("button", { type: "button", class: "row" + (outSel === p.id ? " sel" : ""), onclick: () => { if (need && need.reason === "injury") return; outSel = p.id; draw(); } },
          el("span", { class: "pos", text: D.POS_SHORT[role] }), el("span", { class: "no", text: p.num }),
          el("span", { class: "nm" }, el("b", {}, pn(p, color), p.yellow ? el("span", { class: "badge y", text: "警告" }) : null, p.injured ? el("span", { class: "badge inj", text: "ケガ" }) : null, t.kick.captain === p.id ? el("span", { class: "badge c", text: "C" }) : null), el("span", {}, `体力 ${Math.round(p.st)}`, el("div", { class: "stbar" }, el("i", { class: p.st < 50 ? "lo" : "", style: `width:${Math.round(p.st)}%` })))),
          el("span", { class: `ov tier-${D.statTier(S.ovr({ ...p, pos: role }))}`, text: S.ovr({ ...p, pos: role }) })));
      }
      body.append(pl);
      body.append(el("h2", { text: "入れる選手" }));
      const bl = el("div", { class: "list" });
      const outRole = t.byId[outSel] && t.byId[outSel].slot ? t.byId[outSel].slot.split(":")[0] : null;
      const bench = S.benchList(m, "H").filter((p) => !(need && need.reason === "gk") || p.pos === "GK").sort((a, b) => (outRole ? D.FIT_MUL[b.fit[outRole]] * S.ovr({ ...b, pos: outRole }) - D.FIT_MUL[a.fit[outRole]] * S.ovr({ ...a, pos: outRole }) : 0));
      if (!bench.length) bl.append(el("p", { class: "note", text: "入れられる控えの選手はいません。" }));
      for (const p of bench) {
        const outP = t.byId[outSel];
        const role = outP && outP.slot ? outP.slot.split(":")[0] : p.pos;
        bl.append(el("button", { type: "button", class: "row" + (inSel === p.id ? " sel" : ""), onclick: () => { inSel = p.id; draw(); } },
          el("span", { class: "pos", text: D.POS_SHORT[p.pos] }), el("span", { class: "no", text: p.num }),
          el("span", { class: "nm" }, el("b", {}, pn(p, color)), el("span", {}, `${D.POS_NAME[p.pos]}　${outP ? "適性 " + p.fit[role] : ""}`), p.specials.length ? el("span", { class: "spl", text: spText(p, 3) }) : null),
          el("span", { class: `ov tier-${D.statTier(S.ovr({ ...p, pos: role }))}`, text: Math.round(S.ovr({ ...p, pos: role }) * D.FIT_MUL[p.fit[role]]) })));
      }
      body.append(bl);
      if (need) foot.append(btn(need.reason === "injury" ? "交代しない（10人で戦う）" : "フィールドの選手がキーパーをする", () => { S.declineNeed(m); closeSheet(); addScene("H", [{ cls: "info", segs: [need.reason === "injury" ? `${t.short}は交代せず、10人で戦う。` : `${t.short}は、フィールドの選手がキーパーに入る。`] }]); scoreboard(); matchFooter(); }, "btn sub small"));
      foot.append(btn(`交代する`, () => {
        const res = S.substitute(m, "H", outSel, inSel);
        if (!res.ok) return;
        if (need && need.reason === "gk") { const gkP = t.byId[inSel]; gkP.slot = "GK:2"; S.setFormation(m, "H", t.formation); }
        closeSheet();
        addScene("H", T.sceneLines(m, { kind: "play", side: "H", beats: [res.beat] }));
        scoreboard(); matchFooter();
      }, "btn", { disabled: !(outSel && inSel && left > 0) }));
    };
    draw();
  }
  if (tab === "tactic") {
    body.append(el("p", { class: "note", text: `いまの作戦は「${D.TACTICS[t.tactic].name}」です。` }));
    for (const k of D.TACTIC_KEYS) body.append(el("button", { type: "button", class: "card", "aria-pressed": String(t.tactic === k), onclick: () => { if (t.tactic !== k) { S.setTactic(m, "H", k); addScene("H", T.sceneLines(m, { kind: "play", side: "H", beats: [{ kind: "tacticChange", side: "H", key: k }] })); } closeSheet(); } },
      el("div", {}, el("div", { class: "t", text: (t.tactic === k ? "● " : "") + D.TACTICS[k].name }), el("div", { class: "s", text: D.TACTICS[k].desc }))));
  }
  if (tab === "formation") {
    body.append(el("p", { class: "note", text: `いまの並び方は${t.formation}です。ピッチにいる選手を、新しい並び方に合わせて置きなおします。` }));
    body.append(el("div", { class: "chips" }, D.FORMATION_KEYS.map((k) => el("button", { type: "button", class: "chip", "aria-pressed": String(t.formation === k), onclick: () => { if (t.formation !== k) { S.setFormation(m, "H", k); addScene("H", [{ cls: "info", segs: [`${t.short}は並び方を${k}に変える。`] }]); } closeSheet(); } }, k))));
  }
  if (tab === "kick") {
    const on = S.onPitch(t);
    for (const [key, label] of [["pk", "PK"], ["fk", "フリーキック"], ["ck", "コーナーキック"], ["captain", "キャプテン"]]) {
      const s = el("select", { id: "mk-" + key, onchange: (e) => S.setKick(m, "H", key, Number(e.target.value)) });
      for (const p of on) { if (key !== "captain" && p.slot && p.slot.startsWith("GK")) continue; const o = el("option", { value: p.id }, `${p.num} ${p.sei}`); if (t.kick[key] === p.id) o.selected = true; s.append(o); }
      if (!on.some((p) => p.id === t.kick[key])) s.prepend(el("option", { value: "", selected: true }, "（いない）"));
      body.append(el("div", { class: "kick" }, el("label", { for: "mk-" + key, text: label }), s));
    }
    foot.append(btn("閉じる", closeSheet, "btn"));
  }
  sh.append(head, tabRow, body, foot);
  bg.append(sh);
  $sheet.append(bg);
}
function closeSheet() { $sheet.hidden = true; clear($sheet); }
/* 試合の画面を離れるときは、ピッチの画面のつくりをもとに戻す */
function leaveMatch() { $main.classList.remove("match"); }

/* ===== 6. 試合のあと（問14） ===== */
function renderResult() {
  leaveMatch();
  const m = M.m;
  header("試合結果");
  clear($main);
  const H = m.t.H, A = m.t.A;
  const won = m.winner === "H";
  const goals = (side) => m.events.filter((e) => e.type === "goal" && e.side === side).map((e) => el("div", {}, `${e.minText} `, pn(m.t[side].byId[e.pid], teamColor(side)), e.kind === "pk" ? "（PK）" : ""));
  const mom = S.mom(m);
  put($main, 
    el("div", { class: "result-score" }, el("div", { class: "nm" }, emblem({ ...save.team }, 44), el("div", { text: H.name })), el("div", { class: "sc", text: `${H.score}-${A.score}` }), el("div", { class: "nm" }, emblem(oppTeam(prep.o), 44), el("div", { text: A.name }))),
    m.period === 5 ? el("p", { class: "winner", text: `PK戦 ${H.pk}-${A.pk}` }) : null,
    el("p", { class: "winner", text: won ? "勝利" : "敗戦" }),
    el("div", { class: "goals" }, el("div", {}, goals("H")), el("div", {}, goals("A"))),
    el("h2", { text: "試合のふり返り" }),
    el("p", { class: "summary", text: T.summary(m).join("") }),
    el("h2", { text: "試合の数字" }),
    el("table", { class: "stats" }, el("tbody", {}, S.stats(m).map(([n, h, a]) => el("tr", {}, el("td", { text: h }), el("td", { text: n }), el("td", { text: a }))))),
    el("h2", { text: "評価点（10点満点）" }),
    mom ? el("p", { class: "note" }, "いちばんよかった選手：", pn(mom.p, teamColor(mom.side)), `（${mom.p.rating.toFixed(1)}）`) : null,
    ratingList(m, "H"), ratingList(m, "A"),
  );
  footer(btn("ホームに戻る", () => { click(); M = null; renderHome(); }));
}
function ratingList(m, side) {
  const t = m.t[side];
  const mom = S.mom(m);
  const list = t.players.filter((p) => p.played).sort((a, b) => b.rating - a.rating);
  return el("div", {}, el("h2", { text: t.name }), el("div", { class: "list" }, list.map((p) => el("div", { class: "row" },
    el("span", { class: "pos", text: D.POS_SHORT[p.slot ? p.slot.split(":")[0] : p.pos] }), el("span", { class: "no", text: p.num }),
    el("span", { class: "nm" }, el("b", {}, pn(p, teamColor(side)), p.g ? ` ${"⚽".repeat(Math.min(p.g, 4))}` : "", p.yellow === 1 && !p.red ? el("span", { class: "badge y", text: "警告" }) : null, p.red ? el("span", { class: "badge r", text: "退場" }) : null), el("span", {}, p.inAt > 0 ? `${p.inAt}分から出場` : p.outAt != null && !p.red ? `${Math.floor(p.outAt) + 1}分に交代` : "")),
    el("span", { class: "rt" + (mom && mom.p === p ? " mom" : ""), text: (mom && mom.p === p ? "★" : "") + p.rating.toFixed(1) })))));
}

/* ===== 選手を見る ===== */
function renderPlayers() {
  header("選手", renderHome);
  clear($main);
  const t = save.team;
  const order = D.POS;
  const list = [...t.players].sort((a, b) => order.indexOf(a.pos) - order.indexOf(b.pos) || S.ovr(b) - S.ovr(a));
  put($main, el("p", { class: "note", text: "選手を押すと、能力と特技を見られます。" }));
  put($main, el("div", { class: "list" }, list.map((p) => el("button", { type: "button", class: "row", onclick: () => renderPlayer(p) },
    el("span", { class: "pos", text: D.POS_SHORT[p.pos] }), el("span", { class: "no", text: p.num }),
    el("span", { class: "nm" }, el("b", {}, pn(p, t.color)), el("span", { text: `${p.age}歳・${p.height}cm・${p.foot === "両" ? "両足" : p.foot + "足"}${p.specials.length ? "・" + p.specials.map((k) => D.SPECIAL[k].name).join("、") : ""}` })),
    el("span", { class: `ov tier-${D.statTier(S.ovr(p))}`, text: S.ovr(p) })))));
  footer();
}
function renderPlayer(p) {
  header(`${p.num} ${p.sei}`, renderPlayers);
  clear($main);
  const t = save.team;
  put($main, 
    el("div", { class: "pd-head", style: colorVars(t.color) }, el("div", { class: "pd-no", text: p.num }), el("div", {}, el("div", { class: "pd-name", text: `${p.sei} ${p.mei}` }), el("div", { class: "pd-sub", text: `${D.POS_NAME[p.pos]}・${p.age}歳・${p.height}cm・${p.foot === "両" ? "両足" : p.foot + "足"}` }))),
    el("h2", { text: `能力（総合 ${S.ovr(p)}）` }),
    el("div", { class: "abil" }, D.STATS.map((k) => el("div", {}, el("span", { text: D.statName(p.pos, k) }), el("b", { class: `tier-${D.statTier(p.stats[k])}`, text: p.stats[k] })))),
    el("h2", { text: "ポジションの適性" }),
    el("div", { class: "fits" }, D.POS.map((ps) => el("div", {}, el("b", { text: p.fit[ps] }), D.POS_SHORT[ps]))),
    el("p", { class: "note", text: "◎はそのままの力、○は少し、△はかなり、×は大きく力が下がります。" }),
    el("h2", { text: `特技 ${p.specials.length}つ` }),
    p.specials.length ? el("div", {}, p.specials.map((k) => el("div", { class: "sp" }, el("b", { text: D.SPECIAL[k].name }), el("span", { text: D.SPECIAL[k].desc })))) : el("p", { class: "note", text: "特技はありません。" }),
  );
  footer();
}

/* ===== はじめ ===== */
if (save.team) renderHome(); else renderCreate();
window.__soccer = { get save() { return save; }, get M() { return M; } };
