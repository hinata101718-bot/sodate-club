/* 人事のゲームの画面（2つ目の版）。仕組み（sim.js）を呼び、結果を描く。
   画面の言葉は docs/jinji/nihongo.md の決まりで書く。見本：docs/jinji/mihon.html */
import * as D from "./data.js";
import * as S from "./sim.js";
import { face } from "./face.js";

const KEY = "jinji-save-v2";
const OLD_KEY = "jinji-save-v1";
const app = document.getElementById("app");
const layer = document.getElementById("layer");
let s = null;
const ui = { tab: "org", orgView: "chart", zoom: 1, hire: "mid", sort: "dept", filter: "all", caseView: "juku", coView: "month", logView: "report", stack: [], ilog: [], oldNotice: false };

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const P = (id) => S.P(s, id) || s.naitei.find((p) => p.id === id) || null;
const nm = (p) => (p ? S.callName(s, p) : "");
const yen = S.yen;
const sum = (a) => a.reduce((x, y) => x + y, 0);

/* ===== 保存（問70・問212） ===== */
function save() { try { localStorage.setItem(KEY, S.serialize(s)); } catch (e) { /* 保存できなくても遊べる */ } }
function load() {
  try { const t = localStorage.getItem(KEY); if (t) s = S.deserialize(t); } catch (e) { s = null; }
  try { if (!s && localStorage.getItem(OLD_KEY)) { ui.oldNotice = true; localStorage.removeItem(OLD_KEY); } } catch (e) { /* なくてもよい */ }
}

/* ===== 効果音（問71） ===== */
let ac = null;
function beep(kind) {
  if (!s || !s.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { ok: [660, 880], up: [523, 659, 784], bad: [330, 262], tap: [880] }[kind] || [660];
    notes.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "triangle"; o.frequency.value = f;
      const t0 = ac.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + 0.18);
    });
  } catch (e) { /* 音が出せなくても続ける */ }
}
function toast(text) {
  if (!text) return;
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}

/* ===== 顔・名前 ===== */
function faceOf(p, size = 32, o = {}) {
  if (!p) return "";
  const mood = p.mot >= 58 ? 0 : p.mot >= 38 ? 1 : 2;
  const inStaff = s.people.includes(p);
  const mark = p.state === "sign" || p.state === "notice" || p.sickSign ? "!" : inStaff && !p.isMe && p.months < 3 ? "新" : null;
  return face({ look: p.look, mood: o.mood ?? (p.rank === "BOSS" ? 0 : mood), an: o.noAn || p.rank === "BOSS" ? null : S.anView(p), mark: o.noMark ? null : mark, ring: p.isMe ? "#1b2a4a" : null, old: p.age >= 52 }, size);
}
const appFace = (a, size = 44) => face({ look: a.p.look, mood: 1, an: a.cands.length === 1 ? a.cands[0] : null }, size);
const rankTag = (p) => { const k = S.seatName(s, p); const cls = k === "TM" ? "tm" : k === "TC-L" ? "tcl" : ""; return k && k !== "TC" ? `<span class="rk ${cls}">${k}</span>` : ""; };
function placeText(p) {
  if (!p) return "";
  if (p.rank === "BOSS") return "社長";
  const t = S.teamOf(s, p.team);
  return `${D.deptName(p.dept)}${t ? " " + t.name : ""}　${S.seatName(s, p)}`;
}
const relWord = { g: "良い", m: "ふつう", b: "悪い", u: "まだわからない" };
const relColor = { g: "var(--good)", m: "var(--muted)", b: "var(--bad)", u: "var(--mid)" };
const otCls = (h) => (h >= 80 ? "vhi" : h >= 45 ? "hi" : "");

/* ===== アイコン ===== */
const IC = {
  org: '<rect x="9" y="2.5" width="6" height="4.5" rx="1"/><rect x="2.5" y="15" width="6" height="4.5" rx="1"/><rect x="15.5" y="15" width="6" height="4.5" rx="1"/><path d="M12 7v4M5.5 15v-2.5h13V15"/>',
  hire: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.6-3.8 3.2-6 6.5-6s5.9 2.2 6.5 6M18.5 7v6M15.5 10h6"/>',
  case: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 12h18"/>',
  co: '<path d="M4 20V10M10 20V5M16 20v-8M21 20H3"/>',
  log: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4.5"/>',
};
const TABS = [["org", "組織"], ["hire", "採用"], ["case", "案件"], ["co", "経営"], ["log", "記録"]];

/* ===== 全体を描く ===== */
function render() {
  if (!s) return renderStart();
  const g = D.GOALS[s.goalIdx];
  let gp = "", frac = 0;
  if (g) {
    gp = S.goalProgress(s, g);
    if (g.kind === "staff") frac = (S.staffCount(s) + 1) / g.v;
    else if (g.kind === "depts") frac = s.depts.length / g.v;
    else if (g.kind === "rev") frac = S.yearRevenue(s) / g.v;
    else if (g.kind === "ab") frac = Math.max(...s.people.map(S.topMain)) / g.v;
  }
  const op = s.pl ? s.pl.op : null;
  const late = s.projects.filter((p) => p.state === "active" && p.late).length;
  const worried = s.people.filter((p) => p.state === "sign" || p.sickSign).length;
  app.innerHTML = `
  <header class="top">
    <div class="r1"><span class="n date">${S.dateText(s.t)}</span><span class="co">株式会社${esc(s.company)}</span><button class="gear" data-act="settings">設定</button></div>
    <div class="r2"><span>営業利益<b class="n ${op == null ? "" : op >= 0 ? "pl" : "mi"}">${op == null ? "―" : yen(op, true)}</b></span><span>採用予算<b class="n">${s.freeze ? "凍結" : yen(s.budget)}</b></span><span>面接・面談 残り<b class="n">${s.actions}回</b></span></div>
    ${g ? `<button class="goal" data-act="tab" data-tab="co"><span>目標 <b>${esc(g.text)}</b></span><span class="gb"><i style="width:${Math.round(Math.min(1, frac) * 100)}%"></i></span><span class="n">${esc(gp)}</span></button>` : ""}
  </header>
  <main id="main">${ui.tab === "org" && ui.orgView === "chart" ? orgHtml() : `<div class="scroll" id="sc">${tabHtml()}</div>`}</main>
  <nav class="foot">
    <div class="tabs">${TABS.map(([k, t]) => `<button class="${ui.tab === k ? "on" : ""}" data-act="tab" data-tab="${k}"><svg viewBox="0 0 24 24">${IC[k]}</svg>${t}${k === "hire" && s.applicants.length ? `<span class="badge">${s.applicants.length}</span>` : ""}${k === "case" && late ? `<span class="badge">${late}</span>` : ""}${k === "org" && worried ? `<span class="badge">${worried}</span>` : ""}</button>`).join("")}</div>
    ${ui.tab === "org" ? `<button class="next" data-act="next">次の月へ</button>` : ""}
  </nav>`;
  if (ui.tab === "org" && ui.orgView === "chart") bindOrg();
}
function tabHtml() {
  if (ui.tab === "org") return staffHtml();
  if (ui.tab === "hire") return hireHtml();
  if (ui.tab === "case") return caseHtml();
  if (ui.tab === "co") return coHtml();
  return logHtml();
}
const seg = (act, cur, items) => `<div class="seg">${items.map(([k, t]) => `<button class="${cur === k ? "on" : ""}" data-act="${act}" data-k="${k}">${t}</button>`).join("")}</div>`;

/* ===== はじめる（問98・問212） ===== */
let startBoss = "ikioi";
function renderStart() {
  app.innerHTML = `<div class="start">
    <h1>人事のゲーム</h1>
    ${ui.oldNotice ? `<div class="card" style="border-color:var(--warn)"><b style="color:var(--warn)">新しい版になった</b><span class="muted" style="font-size:12.5px">前の版の会社は引き継がず、最初から始めます。</span></div>` : ""}
    <p>できたばかりのIT・アプリの会社に、人事部長として入る。社員は社長を入れて4人。</p>
    <label class="field">会社の名前<input id="co" value="ミナトソフト" maxlength="16"></label>
    <label class="field">あなたの名字<input id="me" value="高木" maxlength="6"></label>
    <div class="field">社長の人柄<div class="bosspick">${D.BOSSES.map((b) => `<button data-act="pickboss" data-k="${b.key}" class="${startBoss === b.key ? "on" : ""}"><b>${b.name}</b><small>${b.desc}</small></button>`).join("")}</div></div>
    <button class="next" data-act="start">はじめる</button>
  </div>`;
}

/* ===== 組織図（問11・問62・問79・問135〜143・問178・問185） ===== */
function memRow(p, leadOf) {
  const lead = leadOf || S.leaderOf(s, p);
  const rv0 = lead && lead !== s.boss ? "rel-" + S.relView(s, p, lead) : "rel-m";
  const flag = p.leave ? (p.leave.kind === "sick" ? "休職中" : p.leave.kind === "baby" ? "育休中" : "介護休業中") : p.state === "sign" ? "辞めたがっている" : p.sickSign ? "顔色が悪い" : !p.isMe && p.months < 3 ? "新人" : "";
  return `<div class="pr ${rv0} ${p.leave ? "away" : ""}" data-id="${p.id}">${faceOf(p, 26)}<div class="nm"><b>${esc(nm(p))}${rankTag(p)}</b>${flag ? `<small>${flag}</small>` : ""}</div><span class="ot ${otCls(p.ot)}">${p.leave ? "" : p.ot + "h"}</span></div>`;
}
function leadRow(p, label) {
  return `<div class="pr head ${p.isMe ? "me" : ""}" data-id="${p.id}">${faceOf(p, 30)}<div class="nm"><b>${esc(p.isMe ? "あなた" : nm(p))}${rankTag(p)}</b><small>${label || ""}</small></div></div>`;
}
function memRowLead(p) {
  const up = S.leaderOf(s, p);
  const rv0 = up && up !== s.boss ? "rel-" + S.relView(s, p, up) : "";
  return `<div class="pr tml ${rv0}" data-id="${p.id}">${faceOf(p, 28)}<div class="nm"><b>${esc(nm(p))}${rankTag(p)}</b></div></div>`;
}
function teamHtml(t) {
  const big = s.people.length >= 100;
  const tm = t.tm ? P(t.tm) : null;
  let ms = S.teamMembers(s, t.id).filter((p) => p !== tm).sort((a, b) => D.rankIdx(b.rank) - D.rankIdx(a.rank) || b.months - a.months);
  let hidden = 0;
  if (big) { const keep = ms.filter((p) => p.rank !== "TC" || p.state !== "ok" || p.months < 3 || p.leave || p.sickSign); hidden = ms.length - keep.length; ms = keep; }
  const cv = S.cohesionView(s, t.id);
  const all = [...(tm ? [tm] : []), ...S.teamMembers(s, t.id).filter((p) => p !== tm)];
  const otAvg = all.length ? Math.round(sum(all.map((p) => p.ot)) / all.length) : 0;
  let job = "";
  if (t.job === "jdev") {
    const prs = s.projects.filter((p) => p.team === t.id && p.state === "active");
    job = prs.length ? prs.slice(0, 2).map((pr) => `<span>${esc(pr.name)}　<b class="n">${Math.round(pr.progress * 100)}%</b>${pr.late ? `<em class="late">遅れ</em>` : ""}</span><div class="bar ${pr.late ? "bad" : ""}"><i style="width:${Math.round(pr.progress * 100)}%"></i></div>`).join("") : `<span class="muted">次の案件を待っている</span>`;
  } else if (t.job === "adev") {
    const a = s.apps.find((x) => x.team === t.id);
    job = a ? `<span>『${esc(a.name)}』満足度 <b class="n">${Math.round(a.sat)}%</b>　契約 <b class="n">${Math.round(a.contracts)}件</b></span>` : `<span class="muted">担当のアプリがない</span>`;
  } else job = `<span>${D.jobOf(t.job).name}</span>`;
  const rows = ms.map((p) => memRow(p, tm || S.upperOfTeam(s, t))).join("") + (hidden ? `<button class="more" data-act="unitlist" data-team="${t.id}">ほか${hidden}人</button>` : "");
  const empty = !all.length;
  return `<div class="team ${cv === "g" || cv === "b" ? cv : ""} ${empty ? "empty" : ""}" data-team="${t.id}" data-dept="${t.dept}">
    <span class="tn">${esc(t.name)}${empty ? `<button class="pill" data-act="delteam" data-team="${t.id}">なくす</button>` : ""}</span>
    <div class="job">${job}</div>
    ${tm ? `<div class="tmrow">${memRowLead(tm)}<span class="ot ${otCls(otAvg)}">平均 ${otAvg}h</span></div>` : all.length ? `<button class="vac" data-act="pickleader" data-team="${t.id}">TM：空席</button>` : ""}
    ${rows || (empty ? `<span class="muted" style="font-size:10.5px">ここに運ぶ</span>` : "")}
  </div>`;
}
function deptCol(d) {
  const ms = S.membersOf(s, d.key);
  const need = S.needOf(s, d.key);
  const gm = d.gm ? P(d.gm) : null;
  const teams = S.teamsOf(s, d.key);
  const dms = s.people.filter((p) => p.dept === d.key && S.isDM(s, p));
  const fms = s.people.filter((p) => p.dept === d.key && S.isFM(s, p));
  const fmBlock = (fm) => `<div class="grp"><div class="mgr">${leadRow(fm, "FM")}</div>${teams.filter((t) => t.fm === fm.id).map(teamHtml).join("")}</div>`;
  let body = "";
  for (const dm of dms) body += `<div class="grp dm"><div class="mgr">${leadRow(dm, "DM")}</div>${fms.filter((f) => f.dm === dm.id).map(fmBlock).join("")}</div>`;
  for (const fm of fms.filter((f) => !f.dm)) body += fmBlock(fm);
  body += teams.filter((t) => !t.fm).map(teamHtml).join("");
  const loose = ms.filter((p) => !p.team && p !== gm && !S.isFM(s, p) && !S.isDM(s, p));
  if (loose.length) body += `<div class="team loose" data-dept="${d.key}" data-team=""><span class="tn">チーム未配属</span>${loose.map((p) => memRow(p, gm || s.boss)).join("")}</div>`;
  const short = need > ms.length;
  return `<div class="col" data-dept="${d.key}">
    <div class="dh ${short ? "short" : ""}">${D.deptName(d.key)}<small>${ms.length}${need ? `/${need}` : ""}人</small></div>
    ${gm ? leadRow(gm, "部長") : `<button class="vac" data-act="pickleader" data-dept="${d.key}">GM：空席</button>`}
    ${body}
    <button class="addka" data-act="addteam" data-dept="${d.key}">＋チームを作る</button>
  </div>`;
}
function orgHtml() {
  const boss = s.boss;
  return `<div class="orgwrap" id="orgwrap">
    <div class="legend">${seg("orgview", ui.orgView, [["chart", "組織図"], ["staff", `社員 ${S.staffCount(s) + 1}人`]])}</div>
    <div class="tree" id="tree" style="zoom:${ui.zoom}">
      <div class="bossline"><div class="pr head" data-id="${boss.id}">${faceOf(boss, 32)}<div class="nm"><b>社長 ${esc(boss.fam)}</b><small>${D.BOSSES.find((b) => b.key === s.bossType).name}</small></div></div></div>
      <div class="cols">${s.depts.map(deptCol).join("")}<button class="adddept" data-act="adddept">＋部を作る</button></div>
    </div>
    <div class="zoom"><button data-act="zoom" data-d="1">＋</button><button data-act="zoom" data-d="-1">−</button></div>
  </div>`;
}
/* 長押しで運ぶ（問33・問119） */
let drag = null;
function bindOrg() {
  const wrap = document.getElementById("orgwrap");
  if (!wrap) return;
  if (ui.orgScroll) { wrap.scrollLeft = ui.orgScroll[0]; wrap.scrollTop = ui.orgScroll[1]; }
  wrap.addEventListener("scroll", () => { ui.orgScroll = [wrap.scrollLeft, wrap.scrollTop]; }, { passive: true });
  wrap.addEventListener("pointerdown", (e) => {
    const row = e.target.closest(".pr[data-id]");
    if (!row || e.button > 0) return;
    const pid = +row.dataset.id;
    drag = { pid, row, x: e.clientX, y: e.clientY, active: false, moved: false, target: null };
    drag.timer = setTimeout(() => {
      const p = P(pid);
      if (!drag || drag.moved || !p || p.isMe || p.rank === "BOSS") return;
      drag.active = true;
      row.classList.add("lifted");
      const g = document.createElement("div");
      g.className = "ghost"; g.innerHTML = faceOf(p, 44);
      g.style.left = drag.x + "px"; g.style.top = drag.y + "px";
      document.body.appendChild(g); drag.ghost = g;
      const h = document.createElement("div"); h.className = "hint"; h.textContent = "指を離すと異動"; wrap.appendChild(h); drag.hint = h;
      try { navigator.vibrate && navigator.vibrate(12); } catch (er) { /* 振動できなくてもよい */ }
    }, 380);
  });
}
function dragMove(e) {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.active) { if (Math.hypot(dx, dy) > 8) { drag.moved = true; clearTimeout(drag.timer); } return; }
  e.preventDefault();
  drag.ghost.style.left = e.clientX + "px"; drag.ghost.style.top = e.clientY + "px";
  drag.ghost.style.visibility = "hidden";
  const el = document.elementFromPoint(e.clientX, e.clientY);
  drag.ghost.style.visibility = "";
  const t = el && (el.closest(".team[data-dept]") || el.closest(".col[data-dept]"));
  if (t === drag.target) return;
  document.querySelectorAll(".over").forEach((x) => x.classList.remove("over"));
  document.querySelectorAll(".chip").forEach((x) => x.remove());
  drag.target = t;
  if (!t) return;
  t.classList.add("over");
  const dept = t.dataset.dept, tid = t.dataset.team || null;
  const p = P(drag.pid);
  if (p.dept === dept && (p.team || null) === tid) return;
  const pv = S.previewMove(s, drag.pid, dept, tid);
  const mark = (v) => (v === "g" ? `<span class="o">○</span>` : v === "b" ? `<span class="x">×</span>` : v === "m" ? `<span class="u">－</span>` : `<span class="u">？</span>`);
  const rels = pv.rels.slice(0, 4).map((r) => `${esc(r.name)} ${mark(r.v)}`).join(" ");
  const r = t.getBoundingClientRect();
  const c = document.createElement("div");
  c.className = "chip";
  c.innerHTML = `${rels}${pv.to ? `<span class="${pv.to > 0 ? "o" : "x"}">${pv.to > 0 ? "＋" : "−"}${Math.abs(pv.to)}%</span>` : ""}`;
  c.style.left = Math.max(6, Math.min(window.innerWidth - 200, r.left)) + "px"; c.style.top = Math.max(6, r.top - 30) + "px";
  if (rels || pv.to) document.body.appendChild(c);
  if (pv.from < 0) {
    const src = document.querySelector(`.team[data-team="${p.team}"]`);
    if (src) { const rr = src.getBoundingClientRect(); const c2 = document.createElement("div"); c2.className = "chip red"; c2.textContent = `${pv.fromName} −${Math.abs(pv.from)}%`; c2.style.left = Math.max(6, rr.left) + "px"; c2.style.top = Math.max(6, rr.top - 28) + "px"; document.body.appendChild(c2); }
  }
}
function dragEnd(e, cancel) {
  if (!drag) return;
  clearTimeout(drag.timer);
  const d = drag; drag = null;
  document.querySelectorAll(".over").forEach((x) => x.classList.remove("over"));
  document.querySelectorAll(".chip").forEach((x) => x.remove());
  if (d.ghost) d.ghost.remove();
  if (d.hint) d.hint.remove();
  d.row.classList.remove("lifted");
  if (d.active) {
    if (!cancel && d.target) {
      const dept = d.target.dataset.dept, tid = d.target.dataset.team || null;
      if (S.moveTo(s, d.pid, dept, tid)) { const t = S.teamOf(s, tid); toast(`${nm(P(d.pid))}を${t ? t.name : D.deptName(dept)}へ異動した`); save(); render(); }
    }
    return;
  }
  if (!cancel && !d.moved && e && e.type === "pointerup") openPerson(d.pid);
}
window.addEventListener("pointermove", dragMove, { passive: false });
window.addEventListener("pointerup", (e) => dragEnd(e, false));
window.addEventListener("pointercancel", (e) => dragEnd(e, true));
document.addEventListener("touchmove", (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
document.addEventListener("contextmenu", (e) => { if (e.target.closest && e.target.closest(".pr")) e.preventDefault(); });

/* ===== 社員の一覧（問208） ===== */
function staffHtml() {
  let list = [...s.people];
  const lastG = (p) => (p.evals.length ? S.GRADES.indexOf(p.evals[p.evals.length - 1].final) : 2);
  const sorters = {
    dept: (a, b) => s.depts.findIndex((d) => d.key === a.dept) - s.depts.findIndex((d) => d.key === b.dept) || D.rankIdx(b.rank) - D.rankIdx(a.rank),
    ot: (a, b) => b.ot - a.ot, mot: (a, b) => a.mot - b.mot, eval: (a, b) => lastG(b) - lastG(a), tenure: (a, b) => b.months - a.months,
  };
  if (ui.filter === "cand") list = list.filter((p) => p.cand || p.demote);
  if (ui.filter === "sign") list = list.filter((p) => p.state === "sign" || p.sickSign);
  list.sort(sorters[ui.sort]);
  const row = (p) => `<button class="sr" data-act="person" data-id="${p.id}">${faceOf(p, 36)}<div><div class="nm">${esc(p.isMe ? `${p.fam}（あなた）` : S.fullName(p))}${rankTag(p)}${p.cand ? `<span class="pill good">昇格候補</span>` : ""}${p.demote ? `<span class="pill bad">降格候補</span>` : ""}${p.state === "sign" ? `<span class="pill warn">辞めたがっている</span>` : ""}</div><div class="mt">${esc(placeText(p))}　${p.age}歳</div></div><div class="sv"><span class="ot ${otCls(p.ot)}">${p.ot}h</span><div class="bar ${p.mot < 40 ? "warn" : ""}"><i style="width:${Math.round(p.mot)}%"></i></div></div></button>`;
  return `${seg("orgview", ui.orgView, [["chart", "組織図"], ["staff", `社員 ${S.staffCount(s) + 1}人`]])}
    ${seg("sort", ui.sort, [["dept", "部"], ["ot", "残業"], ["mot", "やる気"], ["eval", "評価"], ["tenure", "勤続"]])}
    ${seg("filter", ui.filter, [["all", "全員"], ["cand", "昇格候補"], ["sign", "辞めたがっている"]])}
    <div class="h3"><span>${list.length}人</span><small>右は残業とやる気</small></div>
    <div>${list.map(row).join("") || `<div class="empty-note">あてはまる人はいない</div>`}</div>`;
}

/* ===== 採用（問10・問41・問55・問92・問93・問156） ===== */
let adAmount = 40, semAmount = 60;
function apCard(a) {
  const p = a.p;
  const mk = D.deptOf(p.wish).main;
  const sk = a.asked.includes("trouble") || a.asked.includes("ot") ? "grit" : a.asked.includes("junior") || a.asked.includes("role") ? "mgmt" : "wits";
  const st = a.stage === "doc" ? `<span class="pill">書類のみ</span>` : a.stage === "first" ? `<span class="pill good">最終面接へ</span>` : `<span class="pill navy">内定を出せる</span>`;
  return `<button class="ap ${a.stage === "final" ? "hot" : ""}" data-act="app" data-id="${a.id}">
    ${appFace(a, 44)}
    <div><div class="nm">${esc(S.fullName(p))}${a.back ? `<span class="pill good">出戻り</span>` : ""}</div><div class="mt"><span class="n">${p.age}</span>歳　${a.grad ? "新卒" : p.exp ? "経験者" : "未経験"}${a.wishKnown ? `　希望：${D.deptOf(p.wish).name}` : ""}</div>
      <div class="gr"><span>${D.abName(mk)} <b>${S.rangeText(a.rng[mk])}</b></span><span>${D.abName(sk)} <b>${S.rangeText(a.rng[sk])}</b></span></div>
      ${a.tags.length ? `<div class="gr">${a.tags.map((t) => `<span class="pill warn">${D.DILEMMAS[t]}</span>`).join("")}</div>` : ""}</div>
    <div class="st">${st}${a.rival ? `<span class="pill bad">他社も内定</span>` : ""}<span class="pill ${a.left <= 1 ? "warn" : ""}">あと${a.left}か月</span></div>
  </button>`;
}
function hireHtml() {
  const mid = s.applicants.filter((a) => !a.grad).sort((a, b) => ["final", "first", "doc"].indexOf(a.stage) - ["final", "first", "doc"].indexOf(b.stage) || a.left - b.left);
  const grads = s.applicants.filter((a) => a.grad);
  const top = seg("hireseg", ui.hire, [["mid", `中途 ${mid.length}`], ["grad", `新卒 ${grads.length}`], ["ad", "求人"], ["auto", "任せる"]]);
  const frozen = s.freeze ? `<div class="note">赤字が続いているため、採用は止まっている</div>` : "";
  if (ui.hire === "ad") {
    adAmount = Math.max(10, Math.min(adAmount, Math.max(10, s.budget)));
    return top + frozen + `<div class="card">
      <div class="h3">今月の求人広告<small>採用予算 ${yen(s.budget)}</small></div>
      ${s.adDone ? `<div class="muted">今月の求人は出した</div>` : `
      <div class="step"><div class="stepper"><button data-act="ad" data-d="-10">−</button><span class="v n">${adAmount}万</span><button data-act="ad" data-d="10">＋</button></div><span class="muted">応募 約<span class="n">${S.adApplicants(s, adAmount)}</span>人</span></div>
      <button class="btn fill" data-act="postad" ${adAmount > s.budget || s.freeze ? "disabled" : ""}>求人を出す</button>`}
    </div>
    <div class="card"><div class="h3">新卒の説明会<small>7月</small></div><div class="muted" style="font-size:12.5px">${s.seminar ? `今年は${yen(s.seminar)}で開いた。10月に学生が応募してくる` : S.monthOf(s.t) <= 7 && S.monthOf(s.t) >= 4 ? "7月に開く" : "来年の7月に開く"}</div></div>`;
  }
  if (ui.hire === "auto") {
    const hp = s.hirePolicy;
    const hrp = S.membersOf(s, "hr").filter((p) => !p.isMe);
    ui.policyDraft = ui.policyDraft || { ...(hp || { dept: "dev", n: 2, exp: true, max: 32 }) };
    const d = ui.policyDraft;
    return top + frozen + `<div class="card">
      <div class="h3">採用を任せる<small>${hp ? "任せている" : "任せていない"}</small></div>
      ${hrp.length ? "" : `<div class="note">人事部に部下がいないと任せられない</div>`}
      <div class="tags">${s.depts.map((x) => `<button class="pill ${d.dept === x.key ? "navy" : ""}" data-act="pol" data-k="dept" data-v="${x.key}">${D.deptName(x.key)}</button>`).join("")}</div>
      <div class="step"><span>月に</span><div class="stepper"><button data-act="pol" data-k="n" data-v="-1">−</button><span class="v n">${d.n}人</span><button data-act="pol" data-k="n" data-v="1">＋</button></div></div>
      <div class="step"><span>月給の上限</span><div class="stepper"><button data-act="pol" data-k="max" data-v="-1">−</button><span class="v n">${d.max}万</span><button data-act="pol" data-k="max" data-v="1">＋</button></div></div>
      <div class="tags"><button class="pill ${d.exp ? "navy" : ""}" data-act="pol" data-k="exp" data-v="1">経験者を優先</button><button class="pill ${!d.exp ? "navy" : ""}" data-act="pol" data-k="exp" data-v="0">こだわらない</button></div>
      <div class="muted" style="font-size:11.5px">迷う応募者（相性・給料・転職の多さ）は、任せず一覧に残る</div>
      <div class="btns">${hp ? `<button class="btn quiet" data-act="polstop">任せるのをやめる</button>` : ""}<button class="btn fill" data-act="polset" ${hrp.length ? "" : "disabled"}>この方針で任せる</button></div>
    </div>`;
  }
  if (ui.hire === "grad") {
    const nt = s.naitei;
    return top + `${grads.length ? `<div class="h3">応募した学生<small>${grads.length}人</small></div><div class="list">${grads.map(apCard).join("")}</div>` : `<div class="empty-note">${S.monthOf(s.t) >= 10 && S.monthOf(s.t) <= 11 ? "応募はもうない" : "10月に、説明会に来た学生が応募してくる"}</div>`}
      <div class="h3">内定者<small>4月の入社式で配属を決める</small></div>
      ${nt.length ? `<div class="list">${nt.map((p) => `<div class="sr">${faceOf(p, 36, { noMark: true })}<div><div class="nm">${esc(S.fullName(p))}</div><div class="mt">希望：${D.deptOf(p.wish).name}　月給 ${p.salary}万</div></div><span></span></div>`).join("")}</div>` : `<div class="empty-note">まだいない</div>`}`;
  }
  return top + frozen + (mid.length ? `<div class="list">${mid.map(apCard).join("")}</div>` : `<div class="empty-note">応募者はいない<br><button class="btn" style="margin-top:10px" data-act="hireseg" data-k="ad">求人を出す</button></div>`);
}

/* ===== 案件（問149・問206） ===== */
function caseHtml() {
  const act = s.projects.filter((p) => p.state === "active").sort((a, b) => (b.late - a.late) || a.deadline - b.deadline);
  const done = s.projects.filter((p) => p.state === "done").sort((a, b) => b.doneT - a.doneT).slice(0, 6);
  const top = seg("caseview", ui.caseView, [["juku", `受託 ${act.length}`], ["app", `アプリ ${s.apps.length}`]]);
  if (ui.caseView === "app") {
    return top + `<div class="list">${s.apps.map((a) => { const t = S.teamOf(s, a.team); return `<div class="pj"><div class="t"><b>『${esc(a.name)}』</b>${t ? `<span class="pill">${esc(t.name)}</span>` : `<span class="pill bad">担当チームなし</span>`}</div>
      <div class="m"><span>満足度 <b>${Math.round(a.sat)}%</b></span><span>契約 <b>${Math.round(a.contracts)}件</b></span><span>月の売上 <b>${yen(a.contracts * a.price)}</b></span></div>
      <div class="prg"><div class="bar ${a.sat < 50 ? "warn" : ""}"><i style="width:${Math.round(a.sat)}%"></i></div><span class="n">${Math.round(a.sat)}%</span></div></div>`; }).join("")}</div>
      <div class="muted" style="font-size:11.5px">満足度が低いと解約が増える。アプリ開発チームが満足度を上げ、アプリ営業チームが契約を増やす。</div>`;
  }
  const card = (pr) => {
    const t = S.teamOf(s, pr.team);
    const prof = Math.round(pr.value - pr.cost - (1 - pr.progress) * (pr.cost / Math.max(0.05, pr.progress)));
    return `<div class="pj ${pr.late ? "late" : ""}"><div class="t"><b>${esc(pr.name)}</b>${pr.late ? `<span class="pill bad">${s.t - pr.deadline + 1}か月遅れ</span>` : `<span class="pill">${D.SIZES[pr.size].name}</span>`}</div>
      <div class="m"><span>${t ? esc(t.name) : ""}</span><span>金額 <b>${yen(pr.value)}</b></span><span>${pr.need}人</span></div>
      <div class="prg"><div class="bar ${pr.late ? "bad" : ""}"><i style="width:${Math.round(pr.progress * 100)}%"></i></div><span class="n">${Math.round(pr.progress * 100)}%</span></div>
      <div class="m"><span>納期 ${S.monthOf(pr.deadline)}月</span><span>利益見込み <b class="${prof >= 0 ? "up" : "dn"}">${yen(prof, true)}</b></span>${pr.out ? `<span>外注 ${pr.out}人</span>` : ""}</div></div>`;
  };
  return top + (act.length ? `<div class="list">${act.map(card).join("")}</div>` : `<div class="empty-note">動いている受託案件はない。受託営業チームが案件を取ってくる</div>`) +
    (done.length ? `<div class="h3">納品した案件</div><div class="list">${done.map((pr) => `<div class="pj"><div class="t"><b>${esc(pr.name)}</b><span class="pill good">納品</span></div><div class="m"><span>${S.dateText(pr.doneT)}</span><span>利益 <b class="${pr.value - pr.cost >= 0 ? "up" : "dn"}">${yen(pr.value - pr.cost, true)}</b></span></div></div>`).join("")}</div>` : "");
}

/* ===== 経営（問125・問146・問162・問163・問186・問205・問241） ===== */
function plRows(pl, prev) {
  const d = (k) => (prev ? pl[k] - prev[k] : null);
  const cell = (k, neg) => { const v = d(k); if (v == null || Math.round(v) === 0) return `<span></span>`; const good = neg ? v < 0 : v > 0; return `<span class="${good ? "up" : "dn"}">${yen(v, true)}</span>`; };
  return `<div class="pl">
    <div class="r"><span>売上</span><span>${yen(pl.rev)}</span>${cell("rev")}</div>
    <div class="r sub"><span>受託</span><span>${yen(pl.caseRev)}</span><span></span></div>
    <div class="r sub"><span>自社アプリ</span><span>${yen(pl.appRev)}</span><span></span></div>
    <div class="r"><span>外注費・サーバー代</span><span>${yen(-pl.cogs)}</span>${cell("cogs", 1)}</div>
    <div class="r"><span>人件費</span><span>${yen(-pl.labor)}</span>${cell("labor", 1)}</div>
    ${pl.otPay ? `<div class="r sub"><span>うち残業代</span><span>${yen(-pl.otPay)}</span><span></span></div>` : ""}
    ${pl.bonus ? `<div class="r sub"><span>うち賞与</span><span>${yen(-pl.bonus)}</span><span></span></div>` : ""}
    <div class="r"><span>採用費</span><span>${yen(-pl.hire)}</span>${cell("hire", 1)}</div>
    <div class="r"><span>家賃</span><span>${yen(-pl.rent)}</span>${cell("rent", 1)}</div>
    <div class="r"><span>広告宣伝費</span><span>${yen(-pl.adv)}</span>${cell("adv", 1)}</div>
    <div class="r"><span>その他</span><span>${yen(-pl.other)}</span>${cell("other", 1)}</div>
    <div class="r tot"><span>営業利益</span><span class="${pl.op >= 0 ? "up" : "dn"}">${yen(pl.op, true)}</span>${cell("op")}</div>
  </div>`;
}
function sumPL(list) { const o = {}; for (const k of ["caseRev", "appRev", "rev", "cogs", "labor", "otPay", "bonus", "hire", "rent", "adv", "other", "op"]) o[k] = sum(list.map((x) => x[k] || 0)); return o; }
function coHtml() {
  const pl = s.pl;
  const prev = s.plHist[s.plHist.length - 2] || null;
  const fyN = S.yearOf(Math.max(0, s.t - 1));
  const fy = s.plHist.filter((x) => S.yearOf(x.t) === fyN);
  const fyPrev = s.plHist.filter((x) => S.yearOf(x.t) === fyN - 1 && fy.some((z) => S.monthOf(z.t) === S.monthOf(x.t)));
  const N = S.staffCount(s);
  const rq = s.req;
  const ipo = S.ipoReady(s);
  let body = "";
  if (!pl) body = `<div class="empty-note">［次の月へ］を押すと、今月の損益が出る</div>`;
  else {
    const isMonth = ui.coView === "month";
    const P0 = isMonth ? pl : sumPL(fy), P1 = isMonth ? prev : fyPrev.length ? sumPL(fyPrev) : null;
    const ys = s.plHist.slice(-12);
    const lr = sum(ys.map((x) => x.labor)) / Math.max(1, sum(ys.map((x) => x.rev)));
    const tenure = N ? sum(s.people.map((p) => p.months)) / N / 12 : 0;
    const lastY = s.years[s.years.length - 1];
    body = `${seg("coview", ui.coView, [["month", "今月"], ["year", "今年度"]])}
      <div class="big"><small>営業利益</small><span class="n v ${P0.op >= 0 ? "" : "neg"}">${yen(P0.op, true)}</span><small>${isMonth ? (prev ? `先月 ${yen(prev.op, true)}` : "") : `${fyN}年目 ${fy.length}か月分`}</small></div>
      ${plRows(P0, P1)}
      ${isMonth ? `<div class="h3">部ごと<small>売上／利益</small></div><div class="pl">${s.depts.map((d) => { const x = pl.dept[d.key]; if (!x) return ""; return `<div class="r"><span>${D.deptOf(d.key).name}${x.note ? ` <small class="muted">${esc(x.note)}</small>` : ""}</span><span>${x.rev ? yen(x.rev) : "―"}</span><span class="${x.profit >= 0 ? "up" : "dn"}">${yen(x.profit, true)}</span></div>`; }).join("")}</div>` : ""}
      <div class="h3">一人あたり<small>直近12か月</small></div>
      <div class="kv"><div>売上（月）<b class="n">${yen(sum(ys.map((x) => x.rev)) / ys.length / Math.max(1, N))}</b></div><div>利益（月）<b class="n">${yen(sum(ys.map((x) => x.op)) / ys.length / Math.max(1, N), true)}</b></div><div>人件費率<b class="n">${Math.round(lr * 100)}%</b></div>
        <div>離職率<b class="n">${lastY ? Math.round(lastY.people.rate * 100) : 0}%</b></div><div>平均勤続<b class="n">${tenure.toFixed(1)}年</b></div><div>平均残業<b class="n">${Math.round(pl.otAvg)}h</b></div>
        <div>採用費（一人）<b class="n">${lastY && lastY.people.join ? yen(lastY.pl.hire / lastY.people.join) : "―"}</b></div></div>`;
  }
  return body + `
  <div class="h3">今年度の方針<small>社長</small></div>
  <div class="policy"><b>今年度の方針：</b>${esc(s.policy ? s.policy.text : "")}</div>
  <div class="h3">社長の要望<small>半年ごと</small></div>
  ${rq ? `<div class="list">${rq.items.map((it) => { const pr = S.reqProgress(s, it); return `<div class="rq"><span>${D.deptOf(it.dept).name}を${it.n}人増やす</span><span class="n" ${pr < it.n ? "" : 'style="color:var(--good)"'}>${pr}/${it.n}</span><div class="bar"><i style="width:${Math.round((pr / it.n) * 100)}%"></i></div></div>`; }).join("")}</div>` : ""}
  <div class="h3">業界ランキング<small>${s.rank ? `${s.rank.year}年目` : ""}</small></div>
  <div class="rank">${(s.rank ? s.rank.list : []).map((r, i) => `<div class="row ${r.me ? "me" : ""}"><span class="no">${i + 1}</span><span>${esc(r.me ? s.company : r.name)}${r.trait ? `<span class="tg">${r.trait}</span>` : ""}</span><span class="sv">${yen(r.rev)}</span><span class="pp">${Math.round(r.staff).toLocaleString()}人</span></div>`).join("")}</div>
  <div class="h3">節目の目標</div>
  <div class="miles">${D.GOALS.map((g, i) => { const a = s.achieved.find((x) => x.key === g.key); const now = i === s.goalIdx; if (i > s.goalIdx + 2) return ""; return `<div class="ml ${a ? "done" : now ? "now" : ""}"><span class="ck">${a ? "✓" : ""}</span><span>${esc(g.text)}</span><small>${a ? S.dateText(a.t) : now ? esc(S.goalProgress(s, g)) : ""}</small></div>`; }).join("")}</div>
  ${N >= 30 ? `<div class="h3">上場の条件</div><div class="miles"><div class="ml ${ipo.rev ? "done" : ""}"><span class="ck">${ipo.rev ? "✓" : ""}</span><span>年の売上10億円</span><small>${yen(S.yearRevenue(s))}</small></div>${ipo.depts.map((d) => `<div class="ml ${d.ok ? "done" : ""}"><span class="ck">${d.ok ? "✓" : ""}</span><span>${D.deptName(d.k)}がそろっている</span><small>${S.membersOf(s, d.k).length}/${Math.max(1, S.needOf(s, d.k))}人</small></div>`).join("")}</div>` : ""}
  <div class="h3">社長の評価</div>
  ${s.evals.length ? `<div class="list">${[...s.evals].reverse().map((e) => `<div class="rq"><span>${e.year}年目　評価 <b class="n">${e.grade}</b>　方針の達成 ${e.polDone}%</span><span class="muted">翌年の採用予算 ${yen(e.budget)}</span></div>`).join("")}</div>` : `<div class="empty-note">3月に、社長から一年の評価が出る</div>`}`;
}

/* ===== 記録（問144・問175・問179） ===== */
function logHtml() {
  const top = seg("logview", ui.logView, [["report", "月報"], ["year", "振り返り"], ["album", "アルバム"], ["alumni", "退職者"]]);
  if (ui.logView === "year") return top + (s.years.length ? `<div class="list">${[...s.years].reverse().map((y, i) => `<button class="sr" data-act="openyear" data-i="${s.years.length - 1 - i}" style="grid-template-columns:auto 1fr auto"><span class="n">${y.year}年目</span><span class="mt" style="text-align:left">営業利益 ${yen(y.pl.op, true)}　入社 ${y.people.join}・退社 ${y.people.quit}</span><span class="pill navy">${y.boss.grade}</span></button>`).join("")}</div>` : `<div class="empty-note">3月の年度末に、一年の振り返りがここに残る</div>`);
  if (ui.logView === "album") {
    const ys = Object.keys(s.cohorts).map(Number).sort((a, b) => b - a);
    const findP = (id) => P(id) || (s.alumni.find((x) => x.p.id === id) || {}).p;
    const gone = (id) => !P(id);
    const pageRow = (ids, title) => ids.length ? `<div class="album"><div class="h3">${title}<small>${ids.length}人</small></div><div class="photo">${ids.map((id) => { const p = findP(id); if (!p) return ""; return `<button class="ph1 ${gone(id) ? "gone" : ""}" data-act="${gone(id) ? "alum" : "person"}" data-id="${id}">${face({ look: p.look, mood: 0 }, 40)}<b>${esc(p.fam)}</b><small>${gone(id) ? "退職" : `${D.deptOf(p.dept).name}　${S.seatName(s, p)}`}</small></button>`; }).join("")}</div></div>` : "";
    return top + (ys.map((y) => pageRow(s.cohorts[y].grads, `${y}年目 新卒入社`) + pageRow(s.cohorts[y].mids, `${y}年目 中途入社`)).join("") || `<div class="empty-note">入社した人が、入社年ごとにここに並ぶ</div>`);
  }
  if (ui.logView === "alumni") return top + (s.alumni.length ? `<div class="list">${[...s.alumni].reverse().map((al, i) => `<button class="sr" data-act="alumi" data-i="${s.alumni.length - 1 - i}">${face({ look: al.p.look, mood: 1 }, 36)}<div><div class="nm">${esc(S.fullName(al.p))}</div><div class="mt">${S.dateText(al.t)}　${esc(al.label)}　在籍${Math.max(1, Math.round(al.p.months / 12))}年</div></div><span></span></button>`).join("")}</div>` : `<div class="empty-note">退職した人の経歴が、ここに残る</div>`);
  if (!s.reports.length) return top + `<div class="empty-note">月報は、［次の月へ］を押すとここに残る</div>`;
  return top + `<div class="list">${[...s.reports].reverse().map((r, i) => `<button class="sr" data-act="report" data-i="${s.reports.length - 1 - i}" style="grid-template-columns:7em 1fr auto"><span class="n">${S.dateText(r.t)}</span><span class="mt" style="text-align:left">${esc(r.lead ? r.lead.text : "")}</span><span class="n ${r.pl && r.pl.op < 0 ? "dn" : ""}" style="font-size:12px">${r.pl ? yen(r.pl.op, true) : ""}</span></button>`).join("")}</div>`;
}

/* ===== 重ねる画面 ===== */
function push(o) { ui.stack.push(o); drawLayer(); }
function pop() { ui.stack.pop(); drawLayer(); }
function replaceTop(o) { ui.stack[ui.stack.length - 1] = o; drawLayer(); }
function drawLayer() {
  layer.innerHTML = ui.stack.map((o, i) => `<div class="ov ${o.cls || ""}" data-i="${i}">${o.html()}</div>`).join("");
  const last = ui.stack[ui.stack.length - 1];
  if (last && last.after) last.after(layer.lastElementChild);
}

/* 社員カード（問63・問104・問142・問229・問230） */
function openPerson(id) { if (P(id)) push({ cls: "sheet", kind: "person", id, html: () => personHtml(P(id)) }); }
function histHtml(p) {
  return `<div class="tl">${p.hist.map(([t, x, k]) => `<div class="ti ${k === "rank" || k === "join" || k === "exit" ? "big" : k === "award" ? "prize" : ""}"><span class="d">${S.dateText(t)}</span><b>${esc(x)}</b></div>`).join("") || `<div class="ti"><span class="d"></span><b>まだない</b></div>`}</div>`;
}
function personHtml(p) {
  if (!p) return "";
  if (p.rank === "BOSS") {
    const b = D.BOSSES.find((x) => x.key === s.bossType);
    return `<div class="sheetbox"><div class="grip"></div><button class="x" data-act="close" aria-label="閉じる">×</button><div class="scroll">
      <div class="who">${faceOf(p, 68)}<div><h2>${esc(S.fullName(p))}</h2><div class="meta">社長　${p.age}歳</div></div></div>
      <div class="tags"><span class="pill">${b.name}</span></div><div class="muted" style="font-size:12.5px">${b.desc}</div>
      <button class="btn" data-act="close">閉じる</button></div></div>`;
  }
  const t = S.teamOf(s, p.team);
  const j = D.jobOf(t ? t.job : D.jobsOf(p.dept)[0].key);
  const an = S.anView(p);
  const lead = S.leaderOf(s, p);
  const peers = [...(lead && lead !== s.boss ? [lead] : []), ...(t ? S.teamMembers(s, t.id).filter((q) => q !== p && q !== lead) : [])].slice(0, 10);
  const ab = D.ABILITIES.map((a) => {
    const v = S.abView(p, a.key);
    const isMain = a.key === j.main || a.key === j.sub;
    const gain = v.exact && p.last ? Math.floor(p.ab[a.key]) - Math.floor(p.last[a.key]) : 0;
    const bar = v.exact ? `<div class="bar"><i style="width:${v.v}%"></i></div>` : `<div class="bar"><i class="rg" style="left:${v.r[0]}%;width:${v.r[1] - v.r[0]}%"></i></div>`;
    return `<div class="ab ${isMain ? "main" : ""}"><span>${a.name}</span>${bar}<span class="v ${v.exact ? "n" : ""}">${v.exact ? v.v : S.rangeText(v.r)}</span><span class="up">${gain > 0 ? "+" + gain : ""}</span></div>`;
  }).join("");
  const opts = S.promoteOptions(s, p.id);
  const mentee = s.people.find((q) => q.mentor === p.id);
  const mentor = p.mentor ? P(p.mentor) : null;
  const band = D.rankOf(p.rank === "BOSS" ? "GM" : p.rank);
  const evs = p.evals.slice(-4);
  return `<div class="sheetbox"><div class="grip"></div><button class="x" data-act="close" aria-label="閉じる">×</button><div class="scroll">
    <div class="who">${faceOf(p, 68)}<div><h2>${esc(S.fullName(p))}${p.isMe ? "（あなた）" : ""}</h2><div class="meta">${esc(placeText(p))}<br><span class="n">${p.age}</span>歳　月給 <span class="n">${p.salary}</span>万（${D.rankName(p.rank)} ${band.lo}〜${band.hi}万）</div></div></div>
    <div class="work"><small>今の仕事</small>${esc(p.work || "―")}</div>
    <div class="tags">
      <span class="pill">${an != null ? `${D.ANIMALS[an].e} ${D.ANIMALS[an].name}・${D.ANIMALS[an].trait}` : "動物：まだわからない"}</span>
      ${p.wish && !p.isMe ? `<span class="pill">${p.wish === p.dept ? "希望どおりの部" : `希望：${D.deptOf(p.wish).name}をやりたい`}</span>` : ""}
      ${p.cand ? `<span class="pill good">昇格候補</span>` : ""}${p.demote ? `<span class="pill bad">降格候補</span>` : ""}
      ${p.state === "sign" ? `<span class="pill warn">辞めたがっている</span>` : ""}${p.sickSign ? `<span class="pill bad">顔色が悪い</span>` : ""}
      ${p.reasonKnown && p.state !== "ok" ? `<span class="pill bad">理由：${D.REASONS[p.reason] || "転職したい"}</span>` : ""}
      ${p.preLeave ? `<span class="pill">${S.dateText(p.preLeave.from)}から${p.preLeave.kind === "baby" ? "育休" : "介護休業"}</span>` : ""}
      ${mentor ? `<span class="pill">指導役：${esc(nm(mentor))}</span>` : ""}${mentee ? `<span class="pill">${esc(nm(mentee))}の指導役</span>` : ""}
      ${p.lenKnown && p.len ? `<span class="pill warn">評価は${p.len > 0 ? "甘め" : "辛め"}</span>` : ""}
    </div>
    <div class="gauges">
      <div class="g"><span>やる気</span><div class="bar ${p.mot < 40 ? "warn" : ""}"><i style="width:${Math.round(p.mot)}%"></i></div><span class="n v">${Math.round(p.mot)}</span></div>
      <div class="g"><span>残業</span><div class="bar ${p.ot >= 45 ? "warn" : ""}"><i style="width:${Math.min(100, p.ot)}%"></i></div><span class="n v">${p.ot}h</span></div>
      <div class="g"><span>愛着</span><div class="bar"><i style="width:${Math.round(p.attach)}%"></i></div><span class="n v">${Math.round(p.attach)}</span></div>
    </div>
    <div class="h3">能力<small>${p.known >= 6 ? "太字は今の仕事で使う能力" : p.known >= 3 ? "6か月でぴったりわかる" : "3か月で幅がせまくなる"}</small></div>
    <div class="abil">${ab}</div>
    ${evs.length ? `<div class="h3">評価</div><div class="tags">${evs.map((e) => `<span class="pill">${S.yearOf(e.t)}年目 ${e.kind === "H1" ? "上期" : "下期"} <b class="n">${e.final}</b></span>`).join("")}</div>` : ""}
    ${peers.length ? `<div class="h3">相性（${esc(t ? t.name : D.deptName(p.dept))}）</div><div class="pals">${peers.map((q) => { const v = S.relView(s, p, q); return `<span class="pal">${faceOf(q, 22, { noAn: true, noMark: true })}${esc(nm(q))}<span class="s" style="color:${relColor[v]}">${relWord[v]}</span></span>`; }).join("")}</div>` : ""}
    <div class="h3">経歴</div>
    ${histHtml(p)}
    ${p.isMe ? `<button class="btn" data-act="close">閉じる</button>` : `<div class="btns">
      <button class="btn" data-act="talk" data-id="${p.id}" ${s.actions <= 0 ? "disabled" : ""}>面談</button>
      <button class="btn" data-act="promote" data-id="${p.id}" ${opts.length ? "" : "disabled"}>${opts.some((o) => o.down) && !opts.some((o) => !o.down) ? "降格" : "昇格"}</button>
      <button class="btn" data-act="mentor" data-id="${p.id}" ${S.isNewbie(p) || mentee ? "" : "disabled"}>指導役</button>
      <button class="btn" data-act="move" data-id="${p.id}">異動</button>
    </div>`}
  </div></div>`;
}
function openPick(title, items, onPick, note) {
  push({ cls: "sheet", kind: "pick", html: () => `<div class="sheetbox"><div class="grip"></div><button class="x" data-act="close" aria-label="閉じる">×</button><div class="scroll">
    <div class="h3">${esc(title)}${note ? `<small>${esc(note)}</small>` : ""}</div>
    <div class="opts">${items.map((it, i) => `<button class="opt ${it.quiet ? "quiet" : ""}" data-act="pick" data-i="${i}" ${it.disabled ? "disabled" : ""}><span class="ol">${it.face || ""}<span><b>${it.label}</b>${it.sub ? `<small>${it.sub}</small>` : ""}</span></span></button>`).join("")}</div>
    <button class="btn quiet" data-act="close">キャンセル</button>
  </div></div>`, onPick, items });
}
function teamDestList(p) {
  const out = [];
  for (const d of s.depts) {
    for (const t of S.teamsOf(s, d.key)) if (!p || t.id !== p.team) out.push({ dept: d.key, team: t.id, name: `${D.deptName(d.key)} ${t.name}` });
    if (p && (p.dept !== d.key || p.team)) out.push({ dept: d.key, team: null, name: `${D.deptName(d.key)}（チーム未配属）` });
  }
  return out;
}

/* 面接（問25・問42・問45・問105・問211） */
function openApplicant(id) { push({ cls: "sheet", kind: "app", id, html: () => applicantHtml(S.appOf(s, id)) }); }
function rangesHtml(a) { return `<div class="rng">${D.ABILITIES.map((ab) => { const r = a.rng[ab.key]; const known = r[1] - r[0] <= 14; return `<div class="rg ${known ? "known" : ""}"><span>${ab.name}</span><div class="track"><i style="left:${r[0]}%;width:${Math.max(3, r[1] - r[0])}%"></i></div></div>`; }).join("")}</div>`; }
function animalsHtml(a) { return `<div class="animals">動物${a.cands0.map((i) => `<span class="pill ${a.cands.includes(i) ? "" : "x"}">${D.ANIMALS[i].e} ${D.ANIMALS[i].name}</span>`).join("")}</div>`; }
function applicantHtml(a) {
  if (!a) return `<div class="sheetbox"><div class="scroll"><div class="empty-note">もう応募者の一覧にいない</div><button class="btn" data-act="close">閉じる</button></div></div>`;
  const p = a.p;
  const hrp = S.membersOf(s, "hr").filter((x) => !x.isMe).sort((x, y) => y.ab.admin - x.ab.admin)[0];
  const rec = a.rec ? `${nm(P(a.rec.by))}の見立て：${a.rec.v === "pass" ? "通すのがよい" : "見送りをすすめる"}` : "";
  return `<div class="sheetbox"><div class="grip"></div><button class="x" data-act="close" aria-label="閉じる">×</button><div class="scroll">
    <div class="who">${appFace(a, 60)}<div><h2>${esc(S.fullName(p))}</h2><div class="meta"><span class="n">${p.age}</span>歳　${a.grad ? "新卒" : p.exp ? "経験者" : "未経験"}${a.wishKnown ? `　希望：${D.deptOf(p.wish).name}` : ""}</div></div></div>
    <div class="tags"><span class="pill ${a.left <= 1 ? "warn" : ""}">返事の期限 あと${a.left}か月</span>${a.back ? `<span class="pill good">出戻り</span>` : ""}${a.rival ? `<span class="pill bad">${esc(a.rivalName)}も内定</span>` : ""}${a.wantKnown ? `<span class="pill">希望の月給：${a.want}万</span>` : ""}${a.tags.map((t) => `<span class="pill warn">${D.DILEMMAS[t]}</span>`).join("")}</div>
    <div class="h3">履歴書</div>
    ${rangesHtml(a)}${animalsHtml(a)}
    ${a.memos.length || rec || a.comment ? `<div class="h3">メモ</div><div class="hist">${a.memos.map((m) => `<div><b>${esc(m)}</b></div>`).join("")}${rec ? `<div><b>${esc(rec)}</b></div>` : ""}${a.comment ? `<div><b>${esc(a.comment.id ? nm(P(a.comment.id)) + "：" + a.comment.text : a.comment.text)}</b></div>` : ""}</div>` : ""}
    <div class="btns">
      ${a.stage === "doc" ? `<button class="btn fill" data-act="interview" data-id="${a.id}" ${s.actions <= 0 ? "disabled" : ""}>一次面接</button>${hrp ? `<button class="btn" data-act="delegate" data-id="${a.id}" ${s.actions <= 0 ? "disabled" : ""}>${esc(nm(hrp))}に任せる</button>` : ""}` : ""}
      ${a.stage === "first" ? `<button class="btn fill" data-act="interview" data-id="${a.id}" ${s.actions <= 0 ? "disabled" : ""}>最終面接</button>` : ""}
      ${a.stage === "final" ? `<button class="btn fill" data-act="offer" data-id="${a.id}" ${s.freeze ? "disabled" : ""}>内定を出す</button>` : ""}
      <button class="btn quiet" data-act="drop" data-id="${a.id}">見送る</button>
    </div>
    ${a.stage !== "final" ? `<div class="muted" style="font-size:11.5px;text-align:center">面接は1回ごとに、面接・面談の回数を1つ使う（残り${s.actions}回）</div>` : ""}
  </div></div>`;
}
function openInterview(id) {
  const a = S.appOf(s, id);
  ui.ilog = [];
  if (a.inRound === "final" && a.comment) { const l = a.comment.id ? P(a.comment.id) : s.boss; ui.ilog.push({ who: l, say: `${a.comment.id ? `${nm(l)}（同席）：` : ""}${a.comment.text.replace(/^社長：/, "")}`, lead: true }); }
  push({ cls: "", kind: "interview", id, html: () => interviewHtml(S.appOf(s, id)) });
}
function interviewHtml(a) {
  const round = a.inRound || a.stage;
  const isFinal = round === "final";
  const total = isFinal ? 1 : 2;
  const done = !a.inRound;
  const asked = total - (a.inRound ? a.qLeft : 0);
  const qs = S.questionsFor(s, a);
  return `<div class="ovtop"><span class="t">${isFinal ? "最終面接" : "一次面接"}</span><span style="font-size:12px;opacity:.8">${esc(S.fullName(a.p))}</span></div>
  <div class="cv">
    <div class="step"><span class="dots">質問${Array.from({ length: total }, (_, i) => `<i class="${i < asked ? "on" : ""}"></i>`).join("")}${isFinal ? "" : "　最終面接<i></i>"}</span><span class="muted" style="font-size:12px">返事の期限 あと<b class="n">${a.left}</b>か月</span></div>
    <div class="who">${appFace(a, 46)}<div><h2 style="font-size:17px">${esc(S.fullName(a.p))}</h2><div class="meta"><span class="n">${a.p.age}</span>歳　${a.grad ? "新卒" : a.p.exp ? "経験者" : "未経験"}${a.wishKnown ? `　希望：${D.deptOf(a.p.wish).name}` : ""}</div></div></div>
    ${rangesHtml(a)}${animalsHtml(a)}
  </div>
  <div class="talk" id="talk">${ui.ilog.map((l) => l.lead ? `<div class="a">${faceOf(l.who, 36, { noMark: true })}<p>${esc(l.say)}</p></div>` : `<div class="q">${esc(l.q)}</div><div class="a">${appFace(a, 36)}<p>${esc(l.say)}</p></div><div class="memo"><small>メモ</small><span>${esc(l.memo)}</span></div>`).join("")}</div>
  <div class="qs">${done ? `<div class="btns">${isFinal ? `<button class="btn fill" data-act="offer" data-id="${a.id}" ${s.freeze ? "disabled" : ""}>内定を出す</button>` : ""}<button class="btn quiet" data-act="drop" data-id="${a.id}">見送る</button><button class="btn" data-act="close">閉じる</button></div>`
    : `<div class="lbl">次の質問　残り${a.qLeft}つ</div><div class="qlist">${qs.map((q) => `<button class="qbtn" data-act="ask" data-id="${a.id}" data-k="${q.key}">${esc(a.grad ? q.grad : q.q)}<small>${q.hint}</small></button>`).join("")}</div>`}</div>`;
}
let offerState = null;
function openOffer(id) {
  const a = S.appOf(s, id);
  const dept = a.target && S.hasDept(s, a.target) ? a.target : S.hasDept(s, a.p.wish) ? a.p.wish : "dev";
  const t = S.teamsOf(s, dept)[0];
  offerState = { id, dept, team: a.grad ? null : t ? t.id : null, pay: a.wantKnown ? a.want : Math.round(S.marketPay(a.p) * 1.05) };
  push({ cls: "dim", kind: "offer", html: () => offerHtml() });
}
function offerHtml() {
  const a = S.appOf(s, offerState.id);
  const teams = S.teamsOf(s, offerState.dept);
  return `<div class="modal">
    <div class="kind"><span class="pill navy">内定</span><span>${a.grad ? "4月に入社" : "来月から"}</span></div>
    <div class="who">${appFace(a, 48)}<div><h2>${esc(S.fullName(a.p))}</h2><div class="meta">${a.wantKnown ? `希望の月給：${a.want}万` : "希望の月給：まだわからない"}${a.rival ? `　${esc(a.rivalName)}も内定` : ""}</div></div></div>
    ${a.tags.length ? `<div class="tags">${a.tags.map((t) => `<span class="pill warn">${D.DILEMMAS[t]}</span>`).join("")}</div>` : ""}
    <div class="h3">配属先</div>
    <div class="tags">${s.depts.map((d) => `<button class="pill ${offerState.dept === d.key ? "navy" : ""}" data-act="offerdept" data-k="${d.key}">${D.deptName(d.key)}</button>`).join("")}</div>
    ${a.grad ? `<div class="muted" style="font-size:11.5px">チームは4月の入社式で決める</div>` : `<div class="tags">${teams.map((t) => `<button class="pill ${offerState.team === t.id ? "navy" : ""}" data-act="offerteam" data-k="${t.id}">${esc(t.name)}</button>`).join("")}</div>`}
    <div class="h3">月給<small>${D.rankName(a.p.rank)} ${D.rankOf(a.p.rank).lo}〜${D.rankOf(a.p.rank).hi}万</small></div>
    <div class="step"><div class="stepper"><button data-act="offerpay" data-d="-1">−</button><span class="v n">${offerState.pay}万</span><button data-act="offerpay" data-d="1">＋</button></div></div>
    <div class="btns"><button class="btn quiet" data-act="close">キャンセル</button><button class="btn fill" data-act="dooffer">内定を出す</button></div>
  </div>`;
}

/* ===== できごと ===== */
function nextEvent() {
  const ev = s.pending.shift();
  save();
  if (!ev) { render(); return; }
  if (ev.kind === "eval") { if (s.evalRound && !s.evalRound.done) { openEval(); return; } return nextEvent(); }
  if (ev.kind === "entrance") { openEntrance(ev); return; }
  if (ev.kind === "review") { openReview(s.years.length - 1, true); return; }
  if (ev.kind === "farewell") { if (s.alumni[ev.alumni]) { openFarewell(ev.alumni, true); return; } return nextEvent(); }
  const m = eventModal(ev);
  if (!m) return nextEvent();
  push({ cls: "dim", kind: "event", ev, html: () => eventModal(ev) || "" });
}
function eventModal(ev) {
  const p = ev.pid ? P(ev.pid) : null;
  const opt = (act, b, sm, quiet, dis) => `<button class="opt ${quiet ? "quiet" : ""}" data-act="evopt" data-c="${act}" ${dis ? "disabled" : ""}><b>${b}</b>${sm ? `<small>${sm}</small>` : ""}</button>`;
  const count = s.pending.length ? `できごと 残り${s.pending.length}件` : "";
  const head = (pill, cls) => `<div class="kind"><span class="pill ${cls || ""}">${pill}</span><span>${count}</span></div>`;
  const sayBy = (who, label, text) => `<div class="say">${faceOf(who, 40, { noMark: true })}<p>${label ? `<small>${esc(label)}</small>` : ""}${esc(text)}</p></div>`;
  if (ev.kind === "boss") return `<div class="modal">${head(ev.title || "社長から", "navy")}${sayBy(s.boss, "社長", ev.text)}<button class="btn fill" data-act="evok">OK</button></div>`;
  if (ev.kind === "quit") {
    if (!p) return null;
    const dst = S.moveSuggestion(s, p);
    const dstT = dst ? S.teamOf(s, dst.team) : null;
    const dstName = dst ? (dstT ? dstT.name : D.deptName(dst.dept)) : null;
    const best = s.people.filter((q) => q !== p && q.team === p.team).map((q) => ({ q, v: S.relOf(s, p, q).n })).sort((a, b) => b.v - a.v)[0];
    const job = p.reason === "job";
    return `<div class="modal">${head("退職届け", "bad")}
      <div class="say">${faceOf(p, 48)}<p>${esc(job ? "ほかの会社で挑戦したいと思っています。来月で辞めさせてください。" : D.QUIT_SAY[p.id % D.QUIT_SAY.length])}</p></div>
      <h2>${esc(nm(p))}が退職届けを出した</h2>
      <div class="facts"><div><span class="k">所属</span><span>${esc(placeText(p))}</span></div><div><span class="k">理由</span><span>${job ? "転職" : p.reasonKnown ? D.REASONS[p.reason] || "はっきりしない" : "まだわからない"}</span></div>${best && best.v >= 6 ? `<div><span class="k">仲がいい</span><span>${esc(nm(best.q))}</span></div>` : ""}</div>
      <div class="opts">
        ${dst && !job ? opt("move", `${esc(dstName)}へ異動`, "残る見込み：高い") : ""}
        ${opt("talk", "話を聞く", `面接・面談 1回　残る見込み：${job ? "低い" : p.attach > 50 || p.reasonKnown ? "ふつう" : "低い"}`, false, s.actions <= 0)}
        ${opt("accept", "受け取る", `来月で退職${best && best.v >= 6 ? `　${esc(nm(best.q))}のやる気が下がる` : ""}`, true)}
      </div></div>`;
  }
  if (ev.kind === "late") { if (!p) return null; const by = S.leaderOf(s, p) || s.boss; return `<div class="modal">${head("相談")}${sayBy(by, `${nm(by)} ${S.seatName(s, by)}`, `最近、${nm(p)}さんの遅刻が続いています。`)}<h2>${esc(nm(p))}の遅刻が多い</h2><div class="opts">${opt("warn", "注意する", `${esc(nm(p))}のやる気は少し下がる`)}${opt("watch", "様子を見る", "まわりのやる気が下がる", true)}</div></div>`; }
  if (ev.kind === "harsh") { if (!p) return null; const t = s.teams.find((x) => x.tm === p.id); const by = (t && S.teamMembers(s, t.id).find((q) => q !== p)) || s.boss; return `<div class="modal">${head("相談")}${sayBy(by, nm(by), `${nm(p)}さんの言い方が、きついときがあって……。`)}<h2>${esc(nm(p))}が部下に厳しすぎる</h2><div class="opts">${opt("warn", "注意する", `${esc(nm(p))}のやる気は少し下がる`)}${opt("watch", "様子を見る", "部下のやる気が下がる", true)}</div></div>`; }
  if (ev.kind === "otHigh") {
    const t = S.teamOf(s, ev.tid); if (!t) return null;
    const tm = t.tm ? P(t.tm) : S.teamMembers(s, t.id)[0];
    if (!tm) return null;
    return `<div class="modal">${head("労務", "warn")}${sayBy(tm, `${nm(tm)} ${S.seatName(s, tm)}`, `${t.name}、先月は平均${ev.o}時間です。このままだともちません。`)}<h2>${esc(t.name)}の残業が多い</h2>
      <div class="opts">${opt("hire", "採用で人を足す", "採用の画面を開く")}${t.job === "jdev" ? opt("pause", "案件を減らす", "3か月、新しい案件を受けない") : ""}${opt("keep", "このまま", "チームのやる気が下がる", true)}</div></div>`;
  }
  if (ev.kind === "sickSign") { if (!p) return null; const by = S.leaderOf(s, p) || s.boss; return `<div class="modal">${head("労務", "warn")}${sayBy(by, by === s.boss ? "社長" : `${nm(by)} ${S.seatName(s, by)}`, `${nm(p)}さん、最近顔色が悪いです。残業が${p.ot}時間を超えています。`)}<h2>${esc(nm(p))}の顔色が悪い</h2><div class="opts">${opt("rest", "残業を減らす", "3か月、残業を20時間までにする。チームの成果は少し落ちる")}${opt("watch", "様子を見る", "休職するかもしれない", true)}</div></div>`; }
  if (ev.kind === "sickBack") {
    if (!p) return null;
    const ts = s.teams.filter((t) => t.dept === p.dept && t.id !== p.team).slice(0, 3);
    return `<div class="modal">${head("復帰", "navy")}${sayBy(p, nm(p), "ご迷惑をおかけしました。また、よろしくお願いします。")}<h2>${esc(nm(p))}が休職から復帰した</h2><div class="muted" style="font-size:12px">3か月は残業なし・成果は半分</div><div class="opts">${opt("same", "元のチームに戻す", "安心するが、忙しいとまた崩しやすい")}${ts.map((t) => opt(t.id, `${esc(t.name)}へ`, `残業 平均${Math.round(sum(S.teamMembers(s, t.id).map((q) => q.ot)) / Math.max(1, S.teamMembers(s, t.id).length))}h`)).join("")}</div></div>`;
  }
  if (ev.kind === "leaveNotice") { if (!p || !p.preLeave) return null; const kind = p.preLeave.kind; return `<div class="modal">${head("労務", "navy")}${sayBy(p, nm(p), kind === "baby" ? `${S.monthOf(p.preLeave.from)}月から、${p.preLeave.len}か月ほど育休を取りたいです。` : `親の介護で、${S.monthOf(p.preLeave.from)}月から${p.preLeave.len}か月ほど休ませてください。`)}<h2>${esc(nm(p))}が${kind === "baby" ? "育休" : "介護休業"}を取る</h2><div class="muted" style="font-size:12px">${esc(placeText(p))}。穴埋めの採用や異動を考える</div><button class="btn fill" data-act="evok">わかりました</button></div>`; }
  if (ev.kind === "meet") return meetModal(ev, opt, head);
  if (ev.kind === "seminar") {
    semAmount = Math.max(0, Math.min(semAmount, s.budget));
    return `<div class="modal">${head("新卒の説明会", "navy")}<h2>今年の説明会の大きさを決める</h2>
      <div class="muted" style="font-size:12.5px">10月に学生が応募してくる。来るのは 約${Math.round((semAmount / 14) * (1 + S.deptEff(s, "pr") * 0.5) * S.rankBoost(s))}人</div>
      <div class="step"><div class="stepper"><button data-act="sem" data-d="-10">−</button><span class="v n">${semAmount}万</span><button data-act="sem" data-d="10">＋</button></div><span class="muted">予算 ${yen(s.budget)}</span></div>
      <div class="opts">${opt("hold", "説明会を開く", "", false, semAmount <= 0 || semAmount > s.budget || s.freeze)}${opt("skip", "今年は開かない", "", true)}</div></div>`;
  }
  if (ev.kind === "grads") return `<div class="modal">${head("新卒", "navy")}<h2>説明会に来た学生のうち${ev.n}人が応募した</h2><div class="muted" style="font-size:12.5px">返事の期限は11月まで</div><button class="btn fill" data-act="evok" data-go="grad">応募者を見る</button></div>`;
  if (ev.kind === "promoSeason") {
    const ps = ev.ids.map(P).filter(Boolean);
    if (!ps.length) return null;
    return `<div class="modal">${head("4月の昇格", "navy")}<h2>昇格候補 ${ps.filter((x) => x.cand).length}人${ps.some((x) => x.demote) ? `・降格候補 ${ps.filter((x) => x.demote).length}人` : ""}</h2>
      <div class="opts">${ps.map((q) => `<button class="opt" data-act="person" data-id="${q.id}"><span class="ol">${faceOf(q, 30, { noMark: true })}<span><b>${esc(S.fullName(q))}</b><small>${esc(placeText(q))}　${q.cand ? "昇格候補" : "降格候補"}</small></span></span></button>`).join("")}</div>
      <div class="muted" style="font-size:11.5px">社員カードの［昇格］から決める。TM 以上は空いた席がいる</div>
      <button class="btn fill" data-act="evok">閉じる</button></div>`;
  }
  if (ev.kind === "ipo") return `<div class="modal">${head("上場", "good")}${sayBy(s.boss, "社長", "ここまで来たか。ありがとう。")}<h2>${esc(s.company)}が上場した</h2><button class="btn fill" data-act="evok">OK</button></div>`;
  return null;
}
/* 経営会議（問234〜236・問242） */
function meetModal(ev, opt, head) {
  const mk = (who, label, text) => `<div class="say">${faceOf(who, 34, { noMark: true })}<p><small>${esc(label)}</small>${esc(text)}</p></div>`;
  const devG = P(S.deptRow(s, "dev")?.gm) || P(S.teamsOf(s, "dev").find((t) => t.tm)?.tm) || s.boss;
  const salG = P(S.deptRow(s, "sales")?.gm) || P(S.teamsOf(s, "sales").find((t) => t.tm)?.tm) || s.boss;
  const lab = (p) => (p === s.boss ? "社長" : `${D.deptName(p.dept)} ${nm(p)} ${S.seatName(s, p)}`);
  if (ev.sub === "big") {
    const L = ev.lead;
    const free = S.teamsOf(s, "dev").filter((t) => t.job === "jdev").reduce((a, t) => a + Math.max(0, S.teamMembers(s, t.id).length - s.projects.filter((p) => p.team === t.id && p.state === "active").reduce((x, p) => x + p.need, 0)), 0);
    const outCost = Math.max(0, L.need - free) * S.OUT_COST * L.months;
    return `<div class="modal">${head("経営会議", "navy")}
      <div class="agenda"><small class="muted">議題</small><b>${esc(L.name.replace("の", " "))}の受注</b><div class="m"><span>大</span><span>見積 <b>${yen(L.value)}</b></span><span>期間 <b>${L.months}か月</b></span><span>必要 <b>${L.need}人</b></span></div></div>
      ${mk(salG, lab(salG), "受注できれば、今期の受託売上は目標を超えます。")}
      ${mk(devG, lab(devG), `今のメンバーで回せるのは${Math.max(0, free)}人までです。`)}
      ${mk(s.boss, "社長", "人は用意できるか。")}
      <div class="opts two">${opt("internal", "社内で集めます", "ほかの開発チームから移す")}${opt("hire", "採用します", `開発 ${Math.max(1, L.need - free)}人を社長の要望に足す`)}${opt("out", "外注を使います", `外注費 約${yen(outCost)}`)}${opt("decline", "今回は見送りましょう", "営業のやる気が下がる", true)}</div></div>`;
  }
  if (ev.sub === "newApp") return `<div class="modal">${head("経営会議", "navy")}<div class="agenda"><small class="muted">議題</small><b>新しい自社アプリ『${esc(ev.name)}』</b></div>${mk(s.boss, "社長", `次は『${ev.name}』を作りたい。チームは立ち上げられるか。`)}<div class="opts two">${opt("yes", "立ち上げます", "開発部に新しいチームを作る。TM とメンバーを置く")}${opt("no", "今はまだ早いです", "", true)}</div></div>`;
  if (ev.sub === "deficit") return `<div class="modal">${head("経営会議", "bad")}<div class="agenda"><small class="muted">議題</small><b>赤字への対応</b><div class="m"><span>赤字 <b>${s.deficit}か月</b>続いている</span></div></div>${mk(s.boss, "社長", "このままでは続かない。人を減らすことも考えてくれ。")}<div class="opts two">${opt("vol", "希望退職を募ります", `${Math.max(1, Math.round(S.staffCount(s) * 0.1))}人・給料の6か月分を上乗せ`)}${opt("no", "募りません", "社長の評価が下がる", true)}</div></div>`;
  if (ev.sub === "newDept") return `<div class="modal">${head("経営会議", "navy")}<div class="agenda"><small class="muted">議題</small><b>${D.deptName(ev.dept)}を作るか</b><div class="m"><span>必要 <b>${S.needOf(s, ev.dept)}人</b></span></div></div>${mk(s.boss, "社長", `${D.deptOf(ev.dept).name}がいなくて困っている声が出ている。作るか。`)}<div class="opts two">${opt("yes", "作ります", "部と最初のチームができる")}${opt("no", "まだいいです", "", true)}</div></div>`;
  return null;
}

/* 評価（問131〜134・問164〜166・問193〜196） */
function openEval() { push({ cls: "", kind: "evalscr", html: () => evalHtml() }); }
function evalHtml() {
  const er = s.evalRound;
  const u = S.evalUsage(s);
  const byTeam = {};
  for (const row of er.rows) (byTeam[row.team || "x"] ||= []).push(row);
  return `<div class="ovtop"><span class="t">${er.kind === "H1" ? "上期評価" : "下期評価"}</span><span style="font-size:12px;opacity:.8">${S.dateText(er.t)}</span></div>
  <div class="scroll">
    <div class="kv"><div>${er.kind === "H2" ? "昇給の予算" : "ボーナス"}<b class="n ${u.over ? "dn" : ""}">${er.kind === "H2" ? `${u.used}/${u.budget}万` : "評価で決まる"}</b></div><div>S の目安<b class="n ${u.sOver ? "dn" : ""}">${u.sN}/${u.sMax}人</b></div><div>人数<b class="n">${er.rows.length}人</b></div></div>
    ${Object.entries(byTeam).map(([tid, rows]) => { const t = S.teamOf(s, tid); const by = rows[0].by ? P(rows[0].by) : null; return `<div class="h3">${esc(t ? t.name : "部の直属")}<small>${by ? `一次評価：${esc(nm(by))} ${S.seatName(s, by)}` : "一次評価：社長"}</small></div>
      ${by && by.lenKnown && by.len ? `<div class="note">${esc(nm(by))} ${S.seatName(s, by)}は${by.len > 0 ? "甘め" : "辛め"}（評価を重ねて）</div>` : ""}
      ${rows.map((row) => { const p = P(row.pid); if (!p) return ""; return `<div class="ev">${faceOf(p, 34, { noMark: true })}<div><div class="nm">${esc(nm(p))}${rankTag(p)}</div><div class="cm">${esc(row.comment)}${p.ot >= 45 ? `<br>残業 ${p.ot}h` : ""}</div></div>
        <div class="gr">${row.final !== row.first ? `<span class="g1">${row.first}</span>` : ""}${S.GRADES.slice().reverse().map((g) => `<button class="g2 ${row.final === g ? "s" : ""}" data-act="grade" data-id="${p.id}" data-g="${g}">${g}</button>`).join("")}</div></div>`; }).join("")}`; }).join("")}
    ${u.over ? `<div class="note">昇給の予算を超えている</div>` : ""}${u.sOver ? `<div class="note">S が目安を超えている</div>` : ""}
  </div>
  <div class="foot"><button class="next" data-act="evalok" ${u.over || u.sOver ? "disabled" : ""}>評価を確定する</button></div>`;
}

/* 入社式（問138・問172〜175・問221・問227） */
let ent = null;
function openEntrance(ev) {
  const ids = ev.ids.filter((id) => P(id));
  ent = { ids, i: -1, dest: null, mentor: null };
  push({ cls: "", kind: "entrance", html: () => entranceHtml() });
}
function entDests(cur) {
  return s.teams.map((t) => { const tm = t.tm ? P(t.tm) : null; const have = S.teamMembers(s, t.id).length; const want = Math.max(0, 5 - have); const hint = tm ? (S.relOf(s, cur, tm).b >= 5 ? "話しやすそう" : S.relOf(s, cur, tm).b <= -5 ? "合わないかもしれない" : "ふつう") : "TM：空席"; return { t, tm, want, hint, wishOk: t.dept === cur.wish }; }).sort((a, b) => (b.wishOk - a.wishOk) || b.want - a.want);
}
function entranceHtml() {
  const ps = ent.ids.map(P).filter(Boolean);
  const cur = ent.i >= 0 ? ps[ent.i] : null;
  const head = `<div class="stage"><span class="t">${S.dateText(s.t)}　入社式</span><div class="policy"><b>今年度の方針：</b>${esc(s.policy.text)}<br><small class="muted">社長 ${esc(s.boss.fam)}</small></div>
    ${ps.length ? `<div class="row">${ps.map((p, i) => `<div class="p ${i === ent.i ? "on" : ""}">${face({ look: p.look, mood: 0 }, i === ent.i ? 40 : 30)}${esc(p.fam)}</div>`).join("")}</div>` : `<div style="color:#c6d0e4;font-size:12px">今年の新卒はいない</div>`}</div>`;
  if (!cur) return head + `<div class="scroll"><div class="muted" style="font-size:12.5px">${ps.length ? `新卒 ${ps.length}人が入社した。一人ずつあいさつし、配属先と指導役を決める。` : "今年は新卒の入社はない。"}</div></div><div class="foot"><button class="next" data-act="entnext">${ps.length ? "あいさつへ" : "閉じる"}</button></div>`;
  const mk = D.deptOf(cur.wish).main;
  const greet = `${S.fullName(cur).replace(" ", "")}です。${D.GREET.grad[mk] || D.GREET.grad.tech}${D.GREET.tail[cur.id % D.GREET.tail.length]}`;
  const dests = entDests(cur);
  const sel = ent.dest || (dests[0] && dests[0].t.id);
  const mcs = sel ? s.people.filter((q) => q.team === sel && q.months >= 12 && !q.isMe && !s.people.some((r) => r.mentor === q.id)) : [];
  return head + `<div class="scroll">
    <div class="speech">${face({ look: cur.look, mood: 0, an: S.anView(cur) }, 40)}<p>${esc(greet)}</p></div>
    <div class="h3">${esc(nm(cur))}の配属<small>${ent.i + 1}/${ps.length}人目　希望：${D.deptOf(cur.wish).name}</small></div>
    <div class="dest">${dests.slice(0, 6).map((d) => `<button class="dst ${sel === d.t.id ? "on" : ""}" data-act="entdest" data-k="${d.t.id}"><b>${esc(d.t.name)}</b><span class="pill">${d.want ? `あと${d.want}人` : "足りている"}</span><small>${d.tm ? `${esc(nm(d.tm))} TM との相性：${d.hint}` : d.hint}${d.wishOk ? "　希望に合う" : ""}${s.policy && ((s.policy.key === "app" && d.t.job.startsWith("a")) || (s.policy.key === "juku" && d.t.job.startsWith("j"))) ? "　方針に合う" : ""}</small></button>`).join("")}</div>
    <div class="h3">指導役</div>
    <div class="dest">${mcs.length ? mcs.slice(0, 3).map((q) => { const v = S.relOf(s, cur, q).b; return `<button class="dst ${ent.mentor === q.id ? "on" : ""}" data-act="entmentor" data-k="${q.id}"><b>${esc(nm(q))}（${S.seatName(s, q)}）</b><span class="pill ${v >= 5 ? "good" : ""}">相性 ${v >= 5 ? "良さそう" : v <= -5 ? "心配" : "ふつう"}</span><small>育成力 ${S.abView(q, "coach").exact ? Math.round(q.ab.coach) : S.rangeText(S.abView(q, "coach").r)}</small></button>`; }).join("") : `<div class="muted" style="font-size:12px">このチームには、指導役をつけられる先輩がいない</div>`}</div>
  </div><div class="foot"><button class="next" data-act="entnext">${ent.i + 1 < ps.length ? "次の人へ" : "入社式を終える"}</button></div>`;
}

/* 年の振り返り（問137・問152・問202〜204・問232・問237） */
let rv = null;
function openReview(i, fromEvent) { rv = { i, org: "now", fromEvent }; push({ cls: "", kind: "review", html: () => reviewHtml() }); }
function bars(a, b, la, lb, col) {
  const mx = Math.max(Math.abs(a), Math.abs(b), 1) * 1.15, H = 52, y = (v) => H - Math.max(0, v) / mx * (H - 6) + 4;
  return `<svg viewBox="0 0 120 70"><path d="M0 ${H + 4} H120" stroke="#d8dee8"/>
    <rect x="18" y="${y(a)}" width="34" height="${H + 4 - y(a)}" fill="#c6d0e4"/><rect x="68" y="${y(b)}" width="34" height="${H + 4 - y(b)}" fill="${b >= 0 ? col : "#d2463f"}"/>
    <text x="35" y="${y(a) - 3}" font-size="9" text-anchor="middle" fill="#66738c">${la}</text><text x="85" y="${y(b) - 3}" font-size="9" text-anchor="middle" fill="#1b2a4a" font-weight="700">${lb}</text>
    <text x="35" y="68" font-size="8.5" text-anchor="middle" fill="#66738c">去年</text><text x="85" y="68" font-size="8.5" text-anchor="middle" fill="#66738c">今年</text></svg>`;
}
function reviewHtml() {
  const y = s.years[rv.i];
  const pp = y.plPrev;
  const aw = y.awards.map((a) => { const p = P(a.pid) || (s.alumni.find((x) => x.p.id === a.pid) || {}).p; const t = a.tid ? S.teamOf(s, a.tid) : null; return `<div class="award">${p ? face({ look: p.look, mood: 0 }, 38) : ""}<div><span class="k ${a.kind}">${D.AWARDS[a.kind]}</span><b>${a.kind === "team" ? esc(t ? t.name : a.reason) : `${esc(p ? S.fullName(p) : "")}`}${a.kind !== "team" && p ? `（${esc(S.teamOf(s, p.team)?.name || D.deptName(p.dept))}）` : ""}</b><small>${a.kind === "team" ? `TM ${esc(p ? nm(p) : "")}` : esc(a.reason)}${a.say ? `<br>「${esc(a.say)}」` : ""}</small></div></div>`; }).join("");
  const orgList = rv.org === "now" ? y.org : y.orgPrev || [];
  const other = rv.org === "now" ? y.orgPrev || [] : y.org;
  const ids = new Set(other.map((x) => x.id));
  const byDept = {};
  for (const o of orgList) (byDept[o.dept] ||= []).push(o);
  const orgHtml2 = Object.entries(byDept).map(([dk, list]) => `<div class="cmpd"><b>${D.deptName(dk)} ${list.length}人</b><div>${list.map((o) => { const old = other.find((x) => x.id === o.id); const tag = !ids.has(o.id) ? (rv.org === "now" ? "新" : "退") : old && old.rank !== o.rank ? "昇" : ""; return `<span class="cm1 ${tag ? "t" : ""}">${esc(o.name.split(" ")[0])}${o.seat && o.seat !== "TC" ? `<small>${o.seat}</small>` : ""}${tag ? `<i>${tag}</i>` : ""}</span>`; }).join("")}</div></div>`).join("");
  return `<div class="scroll"><div class="paper">
    <div class="mast"><span class="t">${y.year}年目の振り返り</span><span class="s">${y.year}年目 3月<br>株式会社${esc(s.company)}</span></div>
    <div class="bars"><div class="bc">売上${bars(pp ? pp.rev : 0, y.pl.rev, pp ? yen(pp.rev) : "", yen(y.pl.rev), "#2d4270")}</div><div class="bc">営業利益${bars(pp ? pp.op : 0, y.pl.op, pp ? yen(pp.op, true) : "", yen(y.pl.op, true), "#2f9e5b")}</div></div>
    <div class="h3">決算</div>
    ${plRows(y.pl, pp)}
    <div class="h3">人の数字<small>${y.peoplePrev ? "かっこは去年" : ""}</small></div>
    <div class="ppl"><div>入社<b class="n">${y.people.join}</b>${y.peoplePrev ? `<small>(${y.peoplePrev.join})</small>` : ""}</div><div>退社<b class="n">${y.people.quit}</b>${y.peoplePrev ? `<small>(${y.peoplePrev.quit})</small>` : ""}</div><div>離職率<b class="n">${Math.round(y.people.rate * 100)}%</b></div><div>人件費率<b class="n">${Math.round(y.people.laborRate * 100)}%</b></div><div>平均勤続<b class="n">${y.people.tenure.toFixed(1)}年</b></div><div>社員<b class="n">${y.people.n + 1}</b></div></div>
    <div class="h3">表彰</div>${aw || `<div class="muted">今年は表彰なし</div>`}
    <div class="h3">今年の出来事</div>
    <div class="pl">${[["case", "案件"], ["people", "人"], ["org", "組織"]].map(([k, t]) => `<div class="r ev3"><span><b style="color:var(--navy)">${t}</b>　${esc(y.log[k].slice(-4).map((x) => x.text).join("／") || "特になし")}</span></div>`).join("")}</div>
    <div class="h3">組織図</div>
    ${y.orgPrev ? seg("revorg", rv.org, [["prev", "去年の組織図"], ["now", "今年の組織図"]]) : ""}
    <div class="cmp">${orgHtml2}</div>
    <div class="h3">社長の評価</div>
    <div class="say">${faceOf(s.boss, 40)}<p>${esc(D.BOSS_SAY.grade[y.boss.grade])}</p></div>
    <div class="facts"><div><span class="k">評価</span><span class="n">${y.boss.grade}</span></div><div><span class="k">方針</span><span>${esc(y.boss.policy)}（達成 ${y.boss.polDone}%）</span></div><div><span class="k">来年の採用予算</span><span>${yen(y.boss.budget)}</span></div><div><span class="k">業界の順位</span><span>${y.rank}位</span></div></div>
  </div></div><div class="foot"><button class="next" data-act="${rv.fromEvent ? "revdone" : "close"}">閉じる</button></div>`;
}

/* 退職の振り返り（問144・問170・問207・問222・問243） */
let fw = null;
function openFarewell(i, fromEvent) { fw = { i, fromEvent }; push({ cls: "", kind: "farewell", html: () => farewellHtml() }); }
function farewellHtml() {
  const al = s.alumni[fw.i];
  const p = al.p;
  const y = S.yearOf(p.joinT < 0 ? 0 : p.joinT);
  const co = s.cohorts[y] ? (p.grad ? s.cohorts[y].grads : s.cohorts[y].mids) : [];
  const mates = co.filter((id) => id !== p.id).slice(0, 6).map((id) => P(id) || (s.alumni.find((x) => x.p.id === id) || {}).p).filter(Boolean);
  return `<div class="leave"><div class="who">${face({ look: p.look, mood: al.kind === "retire" || al.kind === "job" ? 0 : 1, an: p.an }, 60)}<div><h2>${esc(S.fullName(p))}</h2><div class="meta">在籍 <b class="n">${Math.max(1, Math.round(p.months / 12))}</b>年　${esc(al.team)} ${esc(al.seat)}で退職<br>${esc(al.label)}</div></div></div></div>
  <div class="scroll">${histHtml(p)}
    <div class="last"><small>最後のひとこと</small>${esc(al.say)}</div>
    ${mates.length ? `<div class="photo"><small>${y}年目 ${p.grad ? "新卒" : "中途"}入社</small>${mates.map((m) => face({ look: m.look, mood: 0 }, 26)).join("")}</div>` : ""}
  </div>
  <div class="foot"><button class="next" data-act="${fw.fromEvent ? "fwdone" : "close"}">閉じる</button></div>`;
}

/* 月報（問106・問213・問225） */
function reportHtml(r, view) {
  const ids = (r.lead && r.lead.ids) || [];
  const fs = ids.map(P).filter(Boolean).slice(0, 2);
  const pl = r.pl, pv = r.plPrev;
  const mk = { good: ["var(--good)", "◎"], bad: ["var(--bad)", "×"], up: ["var(--navy2)", "↑"], in: ["var(--navy2)", "＋"], out: ["var(--muted)", "−"], warn: ["var(--warn)", "!"], info: ["var(--mid)", "・"] };
  const news = r.news.filter((n) => !(r.lead && n.text === r.lead.text));
  const pend = s.pending.length;
  const lr = pl && pl.rev ? Math.round((pl.labor / pl.rev) * 100) : 0;
  const lrPrev = pv && pv.rev ? Math.round((pv.labor / pv.rev) * 100) : null;
  return `<div class="scroll"><div class="paper">
    <div class="mast"><span class="t">月報</span><span class="s">${S.dateText(r.t)}号（第${r.t + 1}号）<br>株式会社${esc(s.company)} 人事部</span></div>
    ${r.lead ? `<div class="lead">${fs.length ? `<span class="fs">${fs.map((p) => faceOf(p, 40, { noMark: true })).join("")}</span>` : `<span></span>`}<div><div class="k">今月の話題</div><div class="hd">${esc(r.lead.text)}</div></div></div>` : ""}
    ${pl ? `<div class="kv"><div>営業利益<b class="n ${pl.op >= 0 ? "up" : "dn"}">${yen(pl.op, true)}</b>${pv ? `<small>先月 ${yen(pv.op, true)}</small>` : ""}</div><div>売上<b class="n">${yen(pl.rev)}</b>${pv ? `<small>${yen(pl.rev - pv.rev, true)}</small>` : ""}</div><div>人件費率<b class="n">${lr}%</b>${lrPrev != null ? `<small>先月 ${lrPrev}%</small>` : ""}</div></div>` : ""}
    <div class="h3">案件</div>
    ${r.caseNews.length || (pl && pl.newCon) ? `<div class="news">${r.caseNews.slice(0, 6).map((n) => `<div class="it"><span class="mk" style="background:${mk[n.k][0]}">${mk[n.k][1]}</span><span>${esc(n.text)}</span></div>`).join("")}${pl && pl.newCon ? `<div class="it"><span class="mk" style="background:var(--navy2)">${pl.newCon > 0 ? "＋" : "−"}</span><span>自社アプリの契約が${Math.abs(pl.newCon)}件${pl.newCon > 0 ? "増えた" : "減った"}（${pl.contracts}件）</span></div>` : ""}</div>` : `<div class="muted" style="font-size:12px">大きな動きはない</div>`}
    <div class="h3">人</div>
    ${news.length ? `<div class="news">${news.slice(0, 8).map((n) => `<div class="it"><span class="mk" style="background:${mk[n.k][0]}">${mk[n.k][1]}</span><span>${esc(n.text)}</span></div>`).join("")}</div>` : `<div class="muted" style="font-size:12px">大きな動きはない</div>`}
    <div class="counts"><div>入社<b class="n">${r.joined.length}</b></div><div>退職<b class="n">${r.left.length}</b></div><div>社員<b class="n">${r.staff + 1}</b></div></div>
  </div></div>
  <div class="foot"><button class="next" data-act="${view ? "close" : "reportnext"}">${view ? "閉じる" : pend ? `できごと ${pend}件へ` : "閉じる"}</button></div>`;
}

/* 設定 */
function settingsHtml(confirm) {
  return `<div class="sheetbox"><div class="grip"></div><button class="x" data-act="close" aria-label="閉じる">×</button><div class="scroll">
    <div class="h3">設定</div>
    <button class="opt" data-act="sound"><b>効果音：${s.sound ? "出す" : "出さない"}</b><small>押すと切りかわる</small></button>
    <button class="opt" data-act="export"><b>データを書き出す</b><small>ファイルに保存して、念のため残しておく</small></button>
    <label class="opt" style="cursor:pointer"><b>データを読み込む</b><small>書き出したファイルから続ける</small><input type="file" id="importf" accept=".json,application/json" hidden></label>
    ${confirm ? `<div class="card"><b style="color:var(--bad)">いまの会社は消える。最初から始めますか</b><div class="btns"><button class="btn quiet" data-act="settings">キャンセル</button><button class="btn fill" data-act="reset" style="background:var(--bad);border-color:var(--bad)">最初から始める</button></div></div>` : `<button class="opt quiet" data-act="resetask"><b>最初から始める</b></button>`}
    <button class="btn" data-act="close">閉じる</button>
  </div></div>`;
}

/* ===== 押したとき ===== */
function onClick(e) {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const act = b.dataset.act;
  const id = b.dataset.id ? +b.dataset.id : null;
  const top = ui.stack[ui.stack.length - 1];
  switch (act) {
    case "pickboss": startBoss = b.dataset.k; renderStart(); break;
    case "start": {
      const co = document.getElementById("co").value.trim() || "ミナトソフト";
      const me = document.getElementById("me").value.trim() || "高木";
      s = S.newGame(co, me, startBoss);
      save(); render(); beep("up"); nextEvent();
      break;
    }
    case "tab": ui.tab = b.dataset.tab; render(); break;
    case "orgview": ui.orgView = b.dataset.k; ui.tab = "org"; render(); break;
    case "sort": ui.sort = b.dataset.k; render(); break;
    case "filter": ui.filter = b.dataset.k; render(); break;
    case "caseview": ui.caseView = b.dataset.k; render(); break;
    case "coview": ui.coView = b.dataset.k; render(); break;
    case "logview": ui.logView = b.dataset.k; render(); break;
    case "next": {
      if (s.evalRound && !s.evalRound.done) { if (!ui.stack.some((o) => o.kind === "evalscr")) openEval(); break; }
      const r = S.advance(s);
      save(); render(); beep("tap");
      push({ cls: "", kind: "report", html: () => reportHtml(r, false) });
      break;
    }
    case "reportnext": pop(); nextEvent(); break;
    case "report": { const r = s.reports[+b.dataset.i]; push({ cls: "", kind: "report", html: () => reportHtml(r, true) }); break; }
    case "openyear": openReview(+b.dataset.i, false); break;
    case "alumi": openFarewell(+b.dataset.i, false); break;
    case "alum": { const i = s.alumni.findIndex((x) => x.p.id === id); if (i >= 0) openFarewell(i, false); break; }
    case "zoom": ui.zoom = Math.max(0.5, Math.min(1.3, +(ui.zoom + 0.15 * +b.dataset.d).toFixed(2))); render(); break;
    case "close": pop(); if (top && top.kind === "event") nextEvent(); else render(); break;
    case "settings": { const o = { cls: "sheet", kind: "settings", html: () => settingsHtml(false), after: bindImport }; if (top && top.kind === "settings") replaceTop(o); else push(o); break; }
    case "resetask": replaceTop({ cls: "sheet", kind: "settings", html: () => settingsHtml(true), after: bindImport }); break;
    case "reset": try { localStorage.removeItem(KEY); } catch (er) { /* なくてもよい */ } s = null; ui.stack = []; drawLayer(); ui.tab = "org"; render(); break;
    case "sound": s.sound = !s.sound; save(); drawLayer(); break;
    case "export": {
      const blob = new Blob([S.serialize(s)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `jinji-${s.company}-${S.yearOf(s.t)}年目${S.monthOf(s.t)}月.json`;
      document.body.appendChild(a); a.click(); a.remove();
      toast("データを書き出した");
      break;
    }
    case "person": openPerson(id); break;
    case "talk": {
      const r = S.talk(s, id);
      if (!r) break;
      save(); render(); drawLayer();
      const p = P(id);
      const why = r.reason === "eval" ? "評価に納得していない" : D.REASONS[r.reason] || "はっきりしない";
      push({ cls: "dim", kind: "info", html: () => `<div class="modal"><div class="kind"><span class="pill navy">面談</span><span>面接・面談 残り${s.actions}回</span></div><div class="say">${faceOf(p, 48)}<p>${r.worried ? (r.reason === "eval" ? "正直に言うと、評価に納得していません。" : `正直に言うと、${D.REASONS[r.reason] || "先のこと"}のが気になっています。`) : "今のところ、困っていることは特にないです。"}</p></div><h2>${esc(nm(p))}と面談した</h2>${r.worried ? `<div class="facts"><div><span class="k">理由</span><span>${why}</span></div></div>` : ""}<button class="btn fill" data-act="close">OK</button></div>` });
      break;
    }
    case "promote": {
      const p = P(id);
      const opts = S.promoteOptions(s, id);
      openPick(`${nm(p)}の等級`, opts.map((o) => { const band = D.rankOf(o.rank); return { label: o.text, sub: o.down ? "給料が下がり、やる気が大きく下がる" : `月給 ${p.salary}万 → ${Math.max(p.salary + Math.ceil(band.step * 2), band.lo)}万`, quiet: o.down }; }), (i) => {
        const r = S.promote(s, id, opts[i]);
        if (r && r.up) beep("up");
        toast(r.up ? `${nm(p)}を${D.rankName(p.rank)}にした` : `${nm(p)}を${D.rankName(p.rank)}に降格した`);
      });
      break;
    }
    case "mentor": {
      const p = P(id);
      const mentee = s.people.find((q) => q.mentor === p.id);
      if (mentee && !S.isNewbie(p)) { openPick(`${nm(mentee)}の指導役`, [{ label: "指導役を外す", quiet: true }], () => { S.setMentor(s, mentee.id, null); toast("指導役を外した"); }); break; }
      const cs = S.mentorCands(s, id);
      const items = cs.map((q) => { const v = S.relView(s, p, q); return { face: faceOf(q, 30, { noMark: true }), label: S.fullName(q), sub: `育成力 ${S.abView(q, "coach").exact ? Math.round(q.ab.coach) : S.rangeText(S.abView(q, "coach").r)}　相性 ${relWord[v]}` }; });
      if (p.mentor) items.push({ label: "指導役を外す", quiet: true });
      if (!items.length) { toast("同じ部に、指導役をつけられる先輩がいない"); break; }
      openPick(`${nm(p)}の指導役`, items, (i) => { const q = cs[i]; S.setMentor(s, id, q ? q.id : null); toast(q ? `${nm(q)}が指導役になった` : "指導役を外した"); });
      break;
    }
    case "move": {
      const p = P(id);
      const list = teamDestList(p);
      openPick(`${nm(p)}の異動先`, list.map((x) => {
        const pv = S.previewMove(s, id, x.dept, x.team);
        const rels = pv.rels.slice(0, 4).map((r) => `${r.name}${r.v === "g" ? "○" : r.v === "b" ? "×" : r.v === "m" ? "－" : "？"}`).join(" ");
        return { label: x.name, sub: `${rels ? rels + "　" : ""}${pv.to ? `${pv.to > 0 ? "＋" : "−"}${Math.abs(pv.to)}%` : ""}${pv.from < 0 ? `　${pv.fromName} −${Math.abs(pv.from)}%` : ""}` };
      }), (i) => { const x = list[i]; if (S.moveTo(s, id, x.dept, x.team)) toast(`${nm(p)}を${x.name}へ異動した`); });
      break;
    }
    case "pick": { const i = +b.dataset.i; const o = top; pop(); o.onPick(i); save(); render(); drawLayer(); break; }
    case "pickleader": {
      const tid = b.dataset.team, dept = b.dataset.dept;
      if (tid) {
        const t = S.teamOf(s, tid);
        const cs = s.people.filter((q) => q.dept === t.dept && q.rank === "TM" && !s.teams.some((x) => x.tm === q.id));
        const cands = S.teamMembers(s, tid).filter((q) => q.cand && q.rank === "TCL");
        const items = [...cs.map((q) => ({ face: faceOf(q, 30, { noMark: true }), label: `${S.fullName(q)}（TM）`, sub: `異動して TM の席に入る　マネジメント力 ${S.abView(q, "mgmt").exact ? Math.round(q.ab.mgmt) : S.rangeText(S.abView(q, "mgmt").r)}` })), ...cands.map((q) => ({ face: faceOf(q, 30, { noMark: true }), label: `${S.fullName(q)}（TC-L・昇格候補）`, sub: "TM に昇格して席に入る" }))];
        if (!items.length) { toast("TM の等級の人か、昇格候補の TC-L がいない"); break; }
        openPick(`${t.name}の TM`, items, (i) => { if (i < cs.length) S.moveTo(s, cs[i].id, t.dept, tid); else { S.promote(s, cands[i - cs.length].id, { rank: "TM", team: tid }); beep("up"); } toast("TM の席が埋まった"); });
      } else {
        if (S.membersOf(s, dept).length < 8) { toast("GM は、部が8人以上になってから置ける"); break; }
        const ms = S.membersOf(s, dept).filter((q) => !q.isMe && (q.cand || D.rankIdx(q.rank) >= 3));
        if (!ms.length) { toast("GM に上げられる人がいない（昇格候補か FM 以上）"); break; }
        openPick(`${D.deptName(dept)}の GM（部長）`, ms.map((q) => ({ face: faceOf(q, 30, { noMark: true }), label: S.fullName(q), sub: `${S.seatName(s, q)}　マネジメント力 ${S.abView(q, "mgmt").exact ? Math.round(q.ab.mgmt) : S.rangeText(S.abView(q, "mgmt").r)}` })), (i) => { S.promote(s, ms[i].id, { rank: "GM" }); beep("up"); toast(`${nm(ms[i])}を GM にした`); });
      }
      break;
    }
    case "unitlist": {
      const t = S.teamOf(s, b.dataset.team);
      const ms = S.teamMembers(s, t.id).filter((q) => q.rank === "TC" && q.state === "ok" && q.months >= 3 && !q.leave);
      openPick(t.name, ms.map((q) => ({ face: faceOf(q, 30), label: S.fullName(q), sub: `${q.age}歳　残業 ${q.ot}h　やる気 ${Math.round(q.mot)}` })), (i) => setTimeout(() => openPerson(ms[i].id), 0));
      break;
    }
    case "addteam": {
      const dept = b.dataset.dept;
      const items = [];
      for (const j of D.jobsOf(dept)) { if (j.key === "adev") { for (const a of s.apps) items.push({ job: j.key, app: a.id, label: `${j.name}（『${a.name}』）`, sub: a.team ? `いまの担当：${S.teamOf(s, a.team)?.name || ""}` : "担当チームがない" }); } else items.push({ job: j.key, label: j.name }); }
      openPick(`${D.deptName(dept)}に作るチーム`, items, (i) => { const it = items[i]; const t = S.createTeam(s, dept, it.job, it.app); toast(`${t.name}を作った`); });
      break;
    }
    case "delteam": if (!S.removeTeam(s, b.dataset.team)) toast("人か案件が残っているチームはなくせない"); save(); render(); break;
    case "adddept": {
      const N = S.staffCount(s);
      const list = D.DEPTS.filter((d) => !S.hasDept(s, d.key));
      if (!list.length) { toast("部はすべてそろっている"); break; }
      openPick("部を作る", list.map((d) => ({ label: D.deptName(d.key), sub: d.need(N) > 0 ? `必要 ${d.need(N)}人` : "いまはまだいらない", quiet: d.need(N) <= 0 })), (i) => { S.createDept(s, list[i].key); toast(`${D.deptName(list[i].key)}を作った`); });
      break;
    }
    case "hireseg": ui.hire = b.dataset.k; ui.tab = "hire"; render(); break;
    case "ad": adAmount = Math.max(10, Math.min(Math.max(10, s.budget), adAmount + +b.dataset.d)); render(); break;
    case "postad": { const list = S.postAd(s, adAmount); if (!list) break; save(); ui.hire = "mid"; render(); toast(list.length ? `求人に${list.length}人が応募した` : "今月は応募がなかった"); break; }
    case "pol": { const d = ui.policyDraft; const k = b.dataset.k, v = b.dataset.v; if (k === "dept") d.dept = v; if (k === "n") d.n = Math.max(1, Math.min(6, d.n + +v)); if (k === "max") d.max = Math.max(19, Math.min(80, d.max + +v)); if (k === "exp") d.exp = v === "1"; render(); break; }
    case "polset": S.setHirePolicy(s, { ...ui.policyDraft }); save(); toast("採用を人事部に任せた"); render(); break;
    case "polstop": S.setHirePolicy(s, null); ui.policyDraft = null; save(); toast("任せるのをやめた"); render(); break;
    case "app": openApplicant(id); break;
    case "interview": if (!S.startInterview(s, id)) break; save(); render(); pop(); openInterview(id); break;
    case "delegate": { const r = S.delegateFirst(s, id); if (!r) break; save(); render(); drawLayer(); toast(`${nm(r.by)}が一次面接をした`); break; }
    case "ask": {
      const a = S.appOf(s, id);
      const q = D.QUESTIONS.find((x) => x.key === b.dataset.k);
      const r = S.ask(s, id, b.dataset.k);
      if (!r) break;
      ui.ilog.push({ q: a.grad ? q.grad : q.q, say: r.say, memo: r.memo });
      save(); drawLayer();
      const t = document.getElementById("talk"); if (t) t.scrollTop = t.scrollHeight;
      break;
    }
    case "drop": { const a = S.appOf(s, id); S.dropApplicant(s, id); save(); ui.stack = ui.stack.filter((o) => o.id !== id); drawLayer(); render(); toast(`${a ? nm(a.p) : ""}を見送った`); break; }
    case "offer": ui.stack = ui.stack.filter((o) => !(o.kind === "interview" && o.id === id)); drawLayer(); openOffer(id); break;
    case "offerdept": { offerState.dept = b.dataset.k; const t = S.teamsOf(s, offerState.dept)[0]; offerState.team = S.appOf(s, offerState.id).grad ? null : t ? t.id : null; drawLayer(); break; }
    case "offerteam": offerState.team = b.dataset.k; drawLayer(); break;
    case "offerpay": offerState.pay = Math.max(15, offerState.pay + +b.dataset.d); drawLayer(); break;
    case "dooffer": {
      const r = S.offer(s, offerState.id, offerState.dept, offerState.team, offerState.pay);
      if (!r) break;
      save();
      ui.stack = ui.stack.filter((o) => o.id !== offerState.id && o.kind !== "offer");
      render();
      const a = r.a;
      beep(r.ok ? "ok" : "bad");
      push({ cls: "dim", kind: "info", html: () => `<div class="modal"><div class="kind"><span class="pill ${r.ok ? "good" : "bad"}">内定</span></div>
        <div class="who">${face({ look: a.p.look, mood: r.ok ? 0 : 1 }, 56)}<div><h2>${esc(nm(a.p))}が内定を${r.ok ? "受けた" : "断った"}</h2><div class="meta">${r.ok ? (r.grad ? "4月に入社する" : `入社した（${esc(S.teamOf(s, a.p.team)?.name || D.deptName(a.p.dept))}）　月給 ${a.p.salary}万`) : a.rival ? `${esc(a.rivalName)}に決めた` : "ほかの会社に決めた"}</div></div></div>
        <button class="btn fill" data-act="close">OK</button></div>` });
      break;
    }
    case "evok": { const go = b.dataset.go; pop(); if (go === "grad") { ui.tab = "hire"; ui.hire = "grad"; } nextEvent(); break; }
    case "evopt": {
      const ev = top.ev;
      const c = b.dataset.c;
      let msg = "";
      if (ev.kind === "seminar") { if (c === "hold" && S.holdSeminar(s, semAmount)) msg = `説明会を${yen(semAmount)}で開いた`; }
      else msg = S.resolve(s, ev, c);
      if (ev.kind === "otHigh" && c === "hire") { ui.tab = "hire"; ui.hire = "ad"; }
      pop(); save(); toast(msg); nextEvent();
      break;
    }
    case "sem": semAmount = Math.max(0, Math.min(s.budget, semAmount + +b.dataset.d)); drawLayer(); break;
    case "grade": S.setGrade(s, id, b.dataset.g); drawLayer(); break;
    case "evalok": { const r = S.confirmEval(s); if (!r || !r.ok) { toast("予算か S の目安を超えている"); break; } pop(); save(); toast(`評価を確定した（納得 ${r.res.up}人・不満 ${r.res.down}人）`); nextEvent(); break; }
    case "entnext": {
      const ps = ent.ids.map(P).filter(Boolean);
      if (ent.i >= 0) {
        const cur = ps[ent.i];
        const sel = ent.dest || (entDests(cur)[0] || {}).t?.id;
        const t = S.teamOf(s, sel);
        if (t) { cur.dept = t.dept; cur.team = t.id; S.histAdd(s, cur, `${t.name}に配属`, "move"); }
        if (ent.mentor) S.setMentor(s, cur.id, ent.mentor);
      }
      ent.i++; ent.dest = null; ent.mentor = null;
      if (ent.i >= ps.length) { pop(); save(); render(); nextEvent(); } else drawLayer();
      break;
    }
    case "entdest": ent.dest = b.dataset.k; ent.mentor = null; drawLayer(); break;
    case "entmentor": ent.mentor = +b.dataset.k; drawLayer(); break;
    case "revorg": rv.org = b.dataset.k; drawLayer(); break;
    case "revdone": pop(); nextEvent(); break;
    case "fwdone": pop(); nextEvent(); break;
  }
}
function bindImport(el) {
  const f = el && el.querySelector("#importf");
  if (!f) return;
  f.addEventListener("change", async () => {
    try { const txt = await f.files[0].text(); s = S.deserialize(txt); save(); ui.stack = []; drawLayer(); render(); toast("データを読み込んだ"); }
    catch (er) { toast("読み込めないファイルだった"); }
  });
}
document.addEventListener("click", onClick);
layer.addEventListener("click", (e) => {
  if (e.target.classList.contains("sheet")) { const top = ui.stack[ui.stack.length - 1]; if (top && top.kind !== "event") { pop(); render(); } }
});

load();
render();
if (s && s.pending.length) nextEvent();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
