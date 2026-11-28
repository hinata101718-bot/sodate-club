/* 人事のゲームの画面。仕組み（sim.js）を呼び、結果を描く。
   画面の言葉は docs/jinji/nihongo.md の決まりで書く（お知らせは「〜した」、説明はなるべく消す）。 */
import * as D from "./data.js";
import * as S from "./sim.js";
import { face } from "./face.js";

const KEY = "jinji-save-v1";
const app = document.getElementById("app");
const layer = document.getElementById("layer");
let s = null;
const ui = { tab: "org", zoom: 1, hire: "mid", sort: "dept", stack: [], ilog: [] };

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const P = (id) => s.people.find((p) => p.id === id) || (s.boss.id === id ? s.boss : null) || s.naitei.find((p) => p.id === id) || null;
const nm = (p) => (p ? S.callName(s, p) : "");
const yen = S.yen;

/* ===== 保存（問70） ===== */
function save() { try { localStorage.setItem(KEY, S.serialize(s)); } catch (e) { /* 保存できない環境でも遊べるようにする */ } }
function load() { try { const t = localStorage.getItem(KEY); if (t) s = S.deserialize(t); } catch (e) { s = null; } }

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
  setTimeout(() => t.remove(), 2200);
}

/* ===== 顔 ===== */
function faceOf(p, size = 32, o = {}) {
  if (!p) return "";
  const mood = p.mot >= 58 ? 0 : p.mot >= 38 ? 1 : 2;
  const inStaff = s.people.includes(p);
  const mark = p.state === "sign" || p.state === "notice" ? "!" : inStaff && !p.isMe && p.months < 3 ? "新" : null;
  return face({ look: p.look, mood: o.mood ?? (p.role === "boss" ? 0 : mood), an: o.noAn ? null : p.role === "boss" ? null : S.anView(p), mark: o.noMark ? null : mark, ring: p.isMe ? "#1b2a4a" : null, old: p.age >= 52 }, size);
}
function appFace(a, size = 44) {
  return face({ look: a.p.look, mood: 1, an: a.cands.length === 1 ? a.cands[0] : null }, size);
}
const roleName = (p) => (p.role === "boss" ? "社長" : D.ROLES[p.role]?.name || "");
function placeText(p) {
  if (p.role === "boss") return "社長";
  const ka = p.ka ? S.kaOf(s, p.ka) : null;
  return `${D.deptName(p.dept)}${ka ? " " + ka.name : ""}${roleName(p) ? "　" + roleName(p) : ""}`;
}
const relWord = { g: "良い", m: "ふつう", b: "悪い", u: "まだわからない" };
const relColor = { g: "var(--good)", m: "var(--muted)", b: "var(--bad)", u: "var(--mid)" };

/* ===== アイコン ===== */
const IC = {
  org: '<rect x="9" y="2.5" width="6" height="4.5" rx="1"/><rect x="2.5" y="15" width="6" height="4.5" rx="1"/><rect x="15.5" y="15" width="6" height="4.5" rx="1"/><path d="M12 7v4M5.5 15v-2.5h13V15"/>',
  hire: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.6-3.8 3.2-6 6.5-6s5.9 2.2 6.5 6M18.5 7v6M15.5 10h6"/>',
  staff: '<circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M2.5 19.5c.5-3.3 2.8-5.2 6-5.2s5.5 1.9 6 5.2M14.5 14.6c3.4-.5 6.3 1 6.8 4.6"/>',
  co: '<path d="M4 21V4h10v17M14 9h6v12M2.5 21h19M7 8h4M7 12h4M7 16h4M17 13h1M17 16h1"/>',
  log: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4.5"/>',
};
const TABS = [["org", "組織"], ["hire", "採用"], ["staff", "社員"], ["co", "会社"], ["log", "記録"]];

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
  const waiting = s.applicants.filter((a) => a.stage !== "doc" || true).length;
  const worried = s.people.filter((p) => p.state === "sign").length;
  app.innerHTML = `
  <header class="top">
    <div class="r1"><span class="n date">${S.dateText(s.t)}</span><span class="co">株式会社${esc(s.company)}</span><button class="gear" data-act="settings">設定</button></div>
    <div class="r2"><span>採用予算<b class="n">${yen(s.budget)}</b></span><span>面接・面談 残り<b class="n">${s.actions}回</b></span></div>
    ${g ? `<button class="goal" data-act="tab" data-tab="co"><span>目標 <b>${esc(g.text)}</b></span><span class="gb"><i style="width:${Math.round(Math.min(1, frac) * 100)}%"></i></span><span class="n">${esc(gp)}</span></button>` : ""}
  </header>
  <main id="main">${ui.tab === "org" ? orgHtml() : `<div class="scroll" id="sc">${tabHtml()}</div>`}</main>
  <nav class="foot">
    <div class="tabs">${TABS.map(([k, t]) => `<button class="${ui.tab === k ? "on" : ""}" data-act="tab" data-tab="${k}"><svg viewBox="0 0 24 24">${IC[k]}</svg>${t}${k === "hire" && waiting ? `<span class="badge">${waiting}</span>` : ""}${k === "staff" && worried ? `<span class="badge">${worried}</span>` : ""}</button>`).join("")}</div>
    ${ui.tab === "org" ? `<button class="next" data-act="next">次の月へ</button>` : ""}
  </nav>`;
  if (ui.tab === "org") bindOrg();
}
function tabHtml() {
  if (ui.tab === "hire") return hireHtml();
  if (ui.tab === "staff") return staffHtml();
  if (ui.tab === "co") return coHtml();
  return logHtml();
}

/* ===== はじめる（問98） ===== */
let startBoss = "ikioi";
function renderStart() {
  app.innerHTML = `<div class="start">
    <h1>人事のゲーム</h1>
    <p>できたばかりのIT・アプリの会社に、人事部長として入る。社員は社長を入れて4人。</p>
    <label class="field">会社の名前<input id="co" value="ミナトソフト" maxlength="16"></label>
    <label class="field">あなたの名字<input id="me" value="高木" maxlength="6"></label>
    <div class="field">社長の人柄<div class="bosspick">${D.BOSSES.map((b) => `<button data-act="pickboss" data-k="${b.key}" class="${startBoss === b.key ? "on" : ""}"><b>${b.name}</b><small>${b.desc}</small></button>`).join("")}</div></div>
    <button class="next" data-act="start">はじめる</button>
  </div>`;
}

/* ===== 組織図（問11・問33・問53・問57・問58・問62・問79・問107） ===== */
function prRow(p, opt = {}) {
  const lead = S.leaderOf(s, p);
  const rv = opt.head ? "" : lead ? "rel-" + S.relView(s, p, lead) : "rel-m";
  const sub = [roleName(p), p.state === "sign" ? "辞めたがっている" : "", !p.isMe && p.months < 3 ? "新人" : ""].filter(Boolean)[0] || "";
  return `<div class="pr ${rv} ${opt.head ? "head" : ""} ${p.isMe ? "me" : ""}" data-id="${p.id}">${faceOf(p, opt.head ? 36 : 32)}<div class="nm"><b>${esc(p.isMe ? "あなた" : nm(p))}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div></div>`;
}
function unitHtml(u, dept, kaObj) {
  const big = s.people.length >= 100;
  let ms = S.unitMembers(s, u).filter((p) => !(p.role === "bucho" || p.role === "yakuin"));
  ms.sort((a, b) => S.roleRank(b.role) - S.roleRank(a.role) || b.months - a.months);
  let hidden = 0;
  if (big) {
    const keep = ms.filter((p) => p.role !== "none" || p.state !== "ok" || p.months < 3);
    hidden = ms.length - keep.length; ms = keep;
  }
  const rows = ms.map((p) => prRow(p)).join("") + (hidden ? `<button class="more" data-act="unitlist" data-unit="${u}">ほか${hidden}人</button>` : "");
  if (kaObj) {
    const cv = S.cohesionView(s, u);
    const empty = !S.unitMembers(s, u).length;
    const lead = S.kaLeader(s, u);
    return `<div class="unit ka ${cv === "g" || cv === "b" ? cv : ""} ${empty ? "empty" : ""}" data-unit="${u}" data-dept="${dept}" data-ka="${u}">
      <span class="kn">${esc(kaObj.name)}${!lead && !empty ? `<button class="pill" data-act="pickleader" data-ka="${u}">課長なし</button>` : ""}${empty ? `<button class="pill" data-act="delka" data-ka="${u}">なくす</button>` : ""}</span>
      ${rows || `<span class="muted" style="font-size:10.5px">ここに運ぶ</span>`}</div>`;
  }
  if (!rows) return "";
  return `<div class="unit" data-unit="${u}" data-dept="${dept}" data-ka="">${rows}</div>`;
}
function orgHtml() {
  const N = S.staffCount(s);
  const cols = s.depts.map((d) => {
    const ms = S.membersOf(s, d.key);
    const need = S.needOf(s, d.key);
    const head = S.deptHead(s, d.key);
    const short = need > ms.length;
    const cap = need > 0 ? `<span class="cap"><i><b style="width:${Math.min(100, (ms.length / need) * 100)}%"></b></i>${ms.length}/${need}</span>` : `<span class="cap">${ms.length}人</span>`;
    return `<div class="col" data-dept="${d.key}">
      <div class="dhead ${short ? "short" : ""}">${D.deptName(d.key)}${cap}</div>
      <div class="headslot">${head ? prRow(head, { head: true }) : ms.length ? `<button class="none" data-act="pickleader" data-dept="${d.key}">部長なし</button>` : `<span class="none">まだ誰もいない</span>`}</div>
      ${d.kas.map((k) => unitHtml(k.id, d.key, k)).join("")}
      ${unitHtml("d:" + d.key, d.key, null)}
      ${ms.length >= 4 ? `<button class="addka" data-act="addka" data-dept="${d.key}">＋課を作る</button>` : ""}
    </div>`;
  }).join("");
  const boss = s.boss;
  return `<div class="orgwrap" id="orgwrap">
    <div class="legend"><span><i style="border-color:var(--good)"></i>相性が良い</span><span><i style="border-color:var(--mid);border-top-width:1.5px"></i>ふつう・まだわからない</span><span><i style="border-color:var(--bad)"></i>相性が悪い</span></div>
    <div class="tree" id="tree" style="zoom:${ui.zoom}">
      <div style="display:flex;gap:14px;align-items:flex-start">
        <div>
          <div class="bossrow"><div class="pr head" data-id="${boss.id}" style="flex-direction:column;text-align:center;width:92px">${faceOf(boss, 38)}<div class="nm" style="justify-items:center"><b>社長 ${esc(boss.fam)}</b><small>${D.BOSSES.find((b) => b.key === s.bossType).name}</small></div></div></div>
          <div class="cols" style="--l:68px;--r:68px">${cols}</div>
        </div>
        <button class="adddept" data-act="adddept">＋部署を作る</button>
      </div>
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
      if (!drag || drag.moved || !p || p.isMe || p.role === "boss") return;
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
  const t = el && (el.closest(".unit[data-unit]") || el.closest(".col[data-dept]"));
  if (t === drag.target) return;
  document.querySelectorAll(".over").forEach((x) => x.classList.remove("over"));
  document.querySelectorAll(".chip").forEach((x) => x.remove());
  drag.target = t;
  if (!t) return;
  t.classList.add("over");
  const dept = t.dataset.dept, ka = t.dataset.ka || null;
  const p = P(drag.pid);
  if (p.dept === dept && (p.ka || null) === ka) return;
  const pv = S.previewMove(s, drag.pid, dept, ka);
  const mark = (v) => (v === "g" ? `<span class="o">○</span>` : v === "b" ? `<span class="x">×</span>` : v === "m" ? `<span class="u">－</span>` : `<span class="u">？</span>`);
  const rels = pv.rels.slice(0, 4).map((r) => `${esc(r.name)} ${mark(r.v)}`).join(" ");
  const r = t.getBoundingClientRect();
  const c = document.createElement("div");
  c.className = "chip";
  c.innerHTML = `${rels}${pv.to ? `<span class="${pv.to > 0 ? "o" : "x"}">${pv.to > 0 ? "＋" : "−"}${Math.abs(pv.to)}%</span>` : ""}`;
  c.style.left = Math.max(6, Math.min(window.innerWidth - 200, r.left)) + "px"; c.style.top = Math.max(6, r.top - 30) + "px";
  if (rels || pv.to) document.body.appendChild(c);
  if (pv.from < 0 && pv.fromDept !== dept) {
    const col = document.querySelector(`.col[data-dept="${pv.fromDept}"] .dhead`);
    if (col) {
      const rr = col.getBoundingClientRect();
      const c2 = document.createElement("div");
      c2.className = "chip red"; c2.textContent = `${D.deptName(pv.fromDept)} −${Math.abs(pv.from)}%`;
      c2.style.left = Math.max(6, rr.left) + "px"; c2.style.top = Math.max(6, rr.top - 28) + "px";
      document.body.appendChild(c2);
    }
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
      const dept = d.target.dataset.dept, ka = d.target.dataset.ka || null;
      if (S.moveTo(s, d.pid, dept, ka)) {
        const p = P(d.pid);
        toast(`${nm(p)}を${ka ? S.kaOf(s, ka).name : D.deptName(dept)}へ異動した`);
        save(); render();
      }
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

/* ===== 採用（問10・問41・問55・問92・問93） ===== */
let adAmount = 40, semAmount = 60;
function apCard(a) {
  const p = a.p;
  const mk = D.deptOf(p.wish).main;
  const grades = [];
  grades.push(`${D.abName(mk)} <b>${S.rangeText(a.rng[mk])}</b>`);
  const sk = a.asked.includes("trouble") ? "grit" : a.asked.includes("junior") ? "coach" : "wits";
  grades.push(`${D.abName(sk)} <b>${S.rangeText(a.rng[sk])}</b>`);
  const st = a.stage === "doc" ? `<span class="pill">書類のみ</span>` : a.stage === "first" ? `<span class="pill good">最終面接へ</span>` : `<span class="pill navy">内定を出せる</span>`;
  return `<button class="ap ${a.stage === "final" ? "hot" : ""}" data-act="app" data-id="${a.id}">
    ${appFace(a, 44)}
    <div><div class="nm">${esc(S.fullName(p))}</div><div class="mt"><span class="n">${p.age}</span>歳　${a.grad ? "新卒" : p.exp ? "経験者" : "未経験"}${a.wishKnown ? `　希望：${D.deptOf(p.wish).name}` : ""}</div><div class="gr">${grades.map((g) => `<span>${g}</span>`).join("")}</div></div>
    <div class="st">${st}${a.rival ? `<span class="pill bad">他社も内定</span>` : ""}<span class="pill ${a.left <= 1 ? "warn" : ""}">あと${a.left}か月</span></div>
  </button>`;
}
function hireHtml() {
  const mid = s.applicants.filter((a) => !a.grad).sort((a, b) => ["final", "first", "doc"].indexOf(a.stage) - ["final", "first", "doc"].indexOf(b.stage) || a.left - b.left);
  const grads = s.applicants.filter((a) => a.grad);
  const seg = `<div class="seg"><button class="${ui.hire === "mid" ? "on" : ""}" data-act="hireseg" data-k="mid">中途 ${mid.length}</button><button class="${ui.hire === "grad" ? "on" : ""}" data-act="hireseg" data-k="grad">新卒 ${grads.length}</button><button class="${ui.hire === "ad" ? "on" : ""}" data-act="hireseg" data-k="ad">求人</button></div>`;
  if (ui.hire === "ad") {
    adAmount = Math.max(10, Math.min(adAmount, Math.max(10, s.budget)));
    return seg + `<div class="card">
      <div class="h3">今月の求人広告<small>採用予算 ${yen(s.budget)}</small></div>
      ${s.adDone ? `<div class="muted">今月の求人は出した</div>` : `
      <div class="step"><div class="stepper"><button data-act="ad" data-d="-10">−</button><span class="v n">${adAmount}万</span><button data-act="ad" data-d="10">＋</button></div><span class="muted">応募 約<span class="n">${S.adApplicants(s, adAmount)}</span>人</span></div>
      <button class="btn fill" data-act="postad" ${adAmount > s.budget ? "disabled" : ""}>求人を出す</button>`}
    </div>
    <div class="card"><div class="h3">新卒の説明会<small>7月</small></div><div class="muted" style="font-size:12.5px">${s.seminar ? `今年は${yen(s.seminar)}で開いた。10月に学生が応募してくる` : S.monthOf(s.t) <= 7 && S.monthOf(s.t) >= 4 ? "7月に開く" : "来年の7月に開く"}</div></div>`;
  }
  if (ui.hire === "grad") {
    const nt = s.naitei;
    return seg + `${grads.length ? `<div class="h3">応募した学生<small>${grads.length}人</small></div><div class="list">${grads.map(apCard).join("")}</div>` : `<div class="empty-note">${S.monthOf(s.t) >= 10 && S.monthOf(s.t) <= 11 ? "応募はもうない" : "10月に、説明会に来た学生が応募してくる"}</div>`}
      <div class="h3">内定者<small>4月に入社</small></div>
      ${nt.length ? `<div class="list">${nt.map((p) => `<div class="sr">${faceOf(p, 36, { noMark: true })}<div><div class="nm">${esc(S.fullName(p))}</div><div class="mt">${D.deptName(p.dept)}　月給 ${p.salary}万</div></div><span></span></div>`).join("")}</div>` : `<div class="empty-note">まだいない</div>`}`;
  }
  return seg + (mid.length ? `<div class="list">${mid.map(apCard).join("")}</div>` : `<div class="empty-note">応募者はいない<br><button class="btn" style="margin-top:10px" data-act="hireseg" data-k="ad">求人を出す</button></div>`);
}

/* ===== 社員（一覧） ===== */
function staffHtml() {
  const list = [...s.people];
  const sorters = {
    dept: (a, b) => s.depts.findIndex((d) => d.key === a.dept) - s.depts.findIndex((d) => d.key === b.dept) || S.roleRank(b.role) - S.roleRank(a.role),
    mot: (a, b) => a.mot - b.mot,
    ab: (a, b) => S.topMain(b) - S.topMain(a),
    new: (a, b) => a.months - b.months,
  };
  list.sort(sorters[ui.sort]);
  const worried = s.people.filter((p) => p.state === "sign");
  const row = (p) => `<button class="sr" data-act="person" data-id="${p.id}">${faceOf(p, 38)}<div><div class="nm">${esc(p.isMe ? `${p.fam}（あなた）` : S.fullName(p))}${p.state === "sign" ? `<span class="pill warn">辞めたがっている</span>` : ""}</div><div class="mt">${esc(placeText(p))}　${p.age}歳</div></div><div class="g" style="grid-template-columns:1fr"><div class="bar ${p.mot < 40 ? "warn" : ""}"><i style="width:${Math.round(p.mot)}%"></i></div></div></button>`;
  return `${worried.length ? `<div class="h3">気になる人<small>${worried.length}人</small></div><div class="list">${worried.map(row).join("")}</div>` : ""}
    <div class="h3">社員<small>${S.staffCount(s) + 1}人（社長を入れて）　右はやる気</small></div>
    <div class="seg"><button class="${ui.sort === "dept" ? "on" : ""}" data-act="sort" data-k="dept">部署</button><button class="${ui.sort === "mot" ? "on" : ""}" data-act="sort" data-k="mot">やる気</button><button class="${ui.sort === "ab" ? "on" : ""}" data-act="sort" data-k="ab">能力</button><button class="${ui.sort === "new" ? "on" : ""}" data-act="sort" data-k="new">新しい順</button></div>
    <div>${list.map(row).join("")}</div>`;
}

/* ===== 会社（問23・問56・問96） ===== */
function chartSvg(vals, vals2, W = 320, H = 90) {
  if (vals.length < 2) return `<div class="muted" style="font-size:12px">来月から線が出る</div>`;
  const mx = Math.max(...vals, ...(vals2 || [])) * 1.1;
  const X = (i) => 4 + (i * (W - 8)) / (vals.length - 1), Y = (v) => H - 14 - (v / mx) * (H - 24);
  const line = (a) => a.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join(" ");
  const last = vals.length - 1;
  return `<div style="aspect-ratio:${W}/${H};width:100%"><svg viewBox="0 0 ${W} ${H}" style="display:block;width:100%;height:100%" aria-label="売上と給料の推移">
    <path d="M0 ${H - 14} H${W}" stroke="#d8dee8"/>
    <path d="${line(vals)} L${X(last)} ${H - 14} L${X(0)} ${H - 14}Z" fill="rgba(45,66,112,.10)"/>
    ${vals2 ? `<path d="${line(vals2)}" stroke="#d98a1c" stroke-width="1.5" fill="none" stroke-dasharray="4 3"/>` : ""}
    <path d="${line(vals)}" stroke="#2d4270" stroke-width="2" fill="none"/>
    <circle cx="${X(last)}" cy="${Y(vals[last])}" r="3.5" fill="#2f9e5b"/>
    <text x="4" y="${H - 2}" font-size="9" fill="#66738c">${vals.length}か月前</text><text x="${W - 4}" y="${H - 2}" font-size="9" fill="#66738c" text-anchor="end">今月</text>
  </svg></div>`;
}
function coHtml() {
  const rq = s.req;
  const ev = s.evals[s.evals.length - 1];
  const ipo = S.ipoReady(s);
  const rev = s.revHist.slice(-24), pay = s.payHist.slice(-24);
  return `
  <div class="h3">社長の要望<small>${rq ? `${S.dateText(rq.from).replace(/^.*?年目 /, "")}〜${S.dateText(rq.until).replace(/^.*?年目 /, "")}` : ""}</small></div>
  ${rq ? `<div class="boss">${faceOf(s.boss, 44)}<p>${esc(rq.say)}</p></div>
  <div class="list">${rq.items.map((it) => { const pr = S.reqProgress(s, it); return `<div class="rq"><span>${D.deptOf(it.dept).name}を${it.n}人増やす</span><span class="n" ${pr < it.n ? "" : 'style="color:var(--good)"'}>${pr}/${it.n}</span><div class="bar ${pr < it.n ? "" : ""}"><i style="width:${Math.round((pr / it.n) * 100)}%"></i></div></div>`; }).join("")}</div>` : ""}
  <div class="h3">売上<small>実線が売上、点線が給料の総額</small></div>
  <div class="kv"><div>今月の売上<b class="n">${yen(S.revenue(s))}</b></div><div>給料の総額<b class="n">${yen(S.payroll(s))}</b></div><div>契約<b class="n">${Math.round(s.C)}件</b></div></div>
  ${chartSvg(rev, pay)}
  <div class="h3">アプリ<small>${s.apps.length}本</small></div>
  <div class="list">${[...s.apps].reverse().slice(0, 5).map((a, i) => `<div class="rq"><span>『${esc(a.name)}』${i === 0 ? `<span class="pill navy">いま育てている</span>` : ""}</span><span class="n">${a.q}点</span></div>`).join("")}</div>
  <div class="h3">業界ランキング<small>${s.rank ? `${s.rank.year}年目 12月` : ""}</small></div>
  <div class="rank">${(s.rank ? s.rank.list : []).map((r, i) => `<div class="row ${r.me ? "me" : ""}"><span class="no">${i + 1}</span><span>${esc(r.me ? s.company : r.name)}${r.trait ? `<span class="tg">${r.trait}</span>` : ""}</span><span class="sv">${yen(r.rev)}</span><span class="pp">${Math.round(r.staff).toLocaleString()}人</span></div>`).join("")}</div>
  <div class="h3">節目の目標</div>
  <div class="miles">${D.GOALS.map((g, i) => { const a = s.achieved.find((x) => x.key === g.key); const now = i === s.goalIdx; if (i > s.goalIdx + 2) return ""; return `<div class="ml ${a ? "done" : now ? "now" : ""}"><span class="ck">${a ? "✓" : ""}</span><span>${esc(g.text)}</span><small>${a ? S.dateText(a.t) : now ? esc(S.goalProgress(s, g)) : ""}</small></div>`; }).join("")}</div>
  ${S.staffCount(s) >= 30 || s.goalIdx >= D.GOALS.findIndex((g) => g.kind === "ipo") - 1 ? `<div class="h3">上場の条件</div><div class="miles">
    <div class="ml ${ipo.rev ? "done" : ""}"><span class="ck">${ipo.rev ? "✓" : ""}</span><span>年の売上10億円</span><small>${yen(S.yearRevenue(s))}</small></div>
    ${ipo.depts.map((d) => `<div class="ml ${d.ok ? "done" : ""}"><span class="ck">${d.ok ? "✓" : ""}</span><span>${D.deptName(d.k)}がそろっている</span><small>${S.membersOf(s, d.k).length}/${Math.max(1, S.needOf(s, d.k))}人</small></div>`).join("")}
  </div>` : ""}
  <div class="h3">社長の評価</div>
  ${s.evals.length ? `<div class="list">${[...s.evals].reverse().map((e) => `<div class="rq"><span>${e.year}年目　評価 <b class="n">${e.grade}</b>　入社 ${e.joins}人・退社 ${e.quits}人</span><span class="muted">翌年の採用予算 ${yen(e.budget)}</span></div>`).join("")}</div>` : `<div class="empty-note">12月に、社長から一年の評価が出る</div>`}`;
}

/* ===== 記録 ===== */
function logHtml() {
  if (!s.reports.length) return `<div class="empty-note">月報は、［次の月へ］を押すとここに残る</div>`;
  return `<div class="h3">月報<small>新しい順</small></div><div class="list">${[...s.reports].reverse().map((r, i) => `<button class="sr" data-act="report" data-i="${s.reports.length - 1 - i}" style="grid-template-columns:7em 1fr auto"><span class="n">${S.dateText(r.t)}</span><span class="mt" style="text-align:left">${esc(r.lead ? r.lead.text : "")}</span><span class="n" style="font-size:12px">${yen(r.rev)}</span></button>`).join("")}</div>`;
}

/* ===== 重ねる画面 ===== */
function push(o) { ui.stack.push(o); drawLayer(); }
function pop() { ui.stack.pop(); drawLayer(); }
function replaceTop(o) { ui.stack[ui.stack.length - 1] = o; drawLayer(); }
function drawLayer() {
  layer.innerHTML = ui.stack.map((o, i) => `<div class="ov ${o.cls || ""}" data-i="${i}">${o.html()}</div>`).join("");
  const top = layer.lastElementChild;
  const lastO = ui.stack[ui.stack.length - 1];
  if (lastO && lastO.after) lastO.after(top);
}

/* 社員カード（問63・問104） */
function openPerson(id) {
  const p = P(id);
  if (!p) return;
  push({ cls: "sheet", kind: "person", id, html: () => personHtml(P(id)) });
}
function personHtml(p) {
  if (!p) return "";
  if (p.role === "boss") {
    const b = D.BOSSES.find((x) => x.key === s.bossType);
    return `<div class="sheetbox"><div class="grip"></div><div class="scroll">
      <div class="who">${faceOf(p, 68)}<div><h2>${esc(S.fullName(p))}</h2><div class="meta">社長　${p.age}歳</div></div></div>
      <div class="tags"><span class="pill">${b.name}</span></div><div class="muted" style="font-size:12.5px">${b.desc}</div>
      <button class="btn" data-act="close">閉じる</button></div></div>`;
  }
  const d = D.deptOf(p.dept);
  const an = S.anView(p);
  const lead = S.leaderOf(s, p);
  const unit = S.unitOf(p);
  const peers = [...(lead ? [lead] : []), ...S.unitMembers(s, unit).filter((q) => q !== p && q !== lead)].slice(0, 10);
  const ab = D.ABILITIES.map((a) => {
    const v = S.abView(p, a.key);
    const isMain = a.key === d.main || a.key === d.sub;
    const gain = v.exact && p.last ? Math.floor(p.ab[a.key]) - Math.floor(p.last[a.key]) : 0;
    const bar = v.exact ? `<div class="bar"><i style="width:${v.v}%"></i></div>` : `<div class="bar"><i class="rg" style="left:${v.r[0]}%;width:${v.r[1] - v.r[0]}%"></i></div>`;
    return `<div class="ab ${isMain ? "main" : ""}"><span>${a.name}</span>${bar}<span class="v ${v.exact ? "n" : ""}">${v.exact ? v.v : S.rangeText(v.r)}</span><span class="up">${gain > 0 ? "+" + gain : ""}</span></div>`;
  }).join("");
  const opts = S.promoteOptions(s, p.id);
  const mentee = s.people.find((q) => q.mentor === p.id);
  const mentor = p.mentor ? P(p.mentor) : null;
  return `<div class="sheetbox"><div class="grip"></div><div class="scroll">
    <div class="who">${faceOf(p, 68)}<div><h2>${esc(S.fullName(p))}${p.isMe ? "（あなた）" : ""}</h2><div class="meta">${esc(placeText(p))}<br><span class="n">${p.age}</span>歳　月給 <span class="n">${p.salary}</span>万　${p.grad ? "新卒" : "中途"}入社</div></div></div>
    <div class="tags">
      <span class="pill">${an != null ? `${D.ANIMALS[an].e} ${D.ANIMALS[an].name}・${D.ANIMALS[an].trait}` : "動物：まだわからない"}</span>
      ${p.wish && !p.isMe ? `<span class="pill">${p.wish === p.dept ? "希望どおりの部署" : `希望：${D.deptOf(p.wish).name}をやりたい`}</span>` : ""}
      ${p.state === "sign" ? `<span class="pill warn">辞めたがっている</span>` : ""}
      ${p.reasonKnown && p.state !== "ok" ? `<span class="pill bad">理由：${D.REASONS[p.reason]}</span>` : ""}
      ${mentor ? `<span class="pill">指導役：${esc(nm(mentor))}</span>` : ""}${mentee ? `<span class="pill">${esc(nm(mentee))}の指導役</span>` : ""}
    </div>
    <div class="gauges">
      <div class="g"><span>やる気</span><div class="bar ${p.mot < 40 ? "warn" : ""}"><i style="width:${Math.round(p.mot)}%"></i></div><span class="n v">${Math.round(p.mot)}</span></div>
      <div class="g"><span>忙しさ</span><div class="bar ${p.busy > 60 ? "warn" : ""}"><i style="width:${Math.round(p.busy)}%"></i></div><span class="n v">${Math.round(p.busy)}</span></div>
      <div class="g"><span>愛着</span><div class="bar"><i style="width:${Math.round(p.attach)}%"></i></div><span class="n v">${Math.round(p.attach)}</span></div>
    </div>
    <div class="h3">能力<small>${p.known >= 6 ? "先月からの伸び" : p.known >= 3 ? "6か月でぴったりわかる" : "3か月で幅がせまくなる"}</small></div>
    <div class="abil">${ab}</div>
    ${peers.length ? `<div class="h3">相性（${esc(S.unitName(s, unit))}）</div><div class="pals">${peers.map((q) => { const v = S.relView(s, p, q); return `<span class="pal">${faceOf(q, 22, { noAn: true, noMark: true })}${esc(nm(q))}${q === lead ? `<small class="muted">${roleName(q)}</small>` : ""}<span class="s" style="color:${relColor[v]}">${relWord[v]}</span></span>`; }).join("")}</div>` : ""}
    <div class="h3">経歴</div>
    <div class="hist">${[...p.hist].reverse().map(([t, x]) => `<div><span class="n">${S.dateText(t)}</span><b>${esc(x)}</b></div>`).join("") || `<div><span></span><b>まだない</b></div>`}</div>
    ${p.isMe ? `<button class="btn" data-act="close">閉じる</button>` : `<div class="btns">
      <button class="btn" data-act="talk" data-id="${p.id}" ${s.actions <= 0 ? "disabled" : ""}>面談</button>
      <button class="btn" data-act="promote" data-id="${p.id}" ${opts.length ? "" : "disabled"}>昇進</button>
      <button class="btn" data-act="mentor" data-id="${p.id}" ${S.isNewbie(p) || mentee ? "" : "disabled"}>指導役</button>
      <button class="btn" data-act="move" data-id="${p.id}">異動</button>
    </div>`}
  </div></div>`;
}
/* 選ぶ画面（昇進・指導役・異動・部長を選ぶ など） */
function openPick(title, items, onPick, note) {
  push({ cls: "sheet", kind: "pick", html: () => `<div class="sheetbox"><div class="grip"></div><div class="scroll">
    <div class="h3">${esc(title)}${note ? `<small>${esc(note)}</small>` : ""}</div>
    <div class="opts">${items.map((it, i) => `<button class="opt ${it.quiet ? "quiet" : ""}" data-act="pick" data-i="${i}" ${it.disabled ? "disabled" : ""}>${it.face || ""}<b>${it.label}</b>${it.sub ? `<small>${it.sub}</small>` : ""}</button>`).join("")}</div>
    <button class="btn quiet" data-act="close">キャンセル</button>
  </div></div>`, onPick, items });
}

/* 面接（問25・問42・問45・問105） */
function openApplicant(id) {
  push({ cls: "sheet", kind: "app", id, html: () => applicantHtml(S.appOf(s, id)) });
}
function rangesHtml(a) {
  return `<div class="rng">${D.ABILITIES.map((ab) => { const r = a.rng[ab.key]; const known = r[1] - r[0] <= 14; return `<div class="rg ${known ? "known" : ""}"><span>${ab.name}</span><div class="track"><i style="left:${r[0]}%;width:${Math.max(3, r[1] - r[0])}%"></i></div></div>`; }).join("")}</div>`;
}
function animalsHtml(a) {
  return `<div class="animals">動物${a.cands0.map((i) => `<span class="pill ${a.cands.includes(i) ? "" : "x"}">${D.ANIMALS[i].e} ${D.ANIMALS[i].name}</span>`).join("")}</div>`;
}
function applicantHtml(a) {
  if (!a) return `<div class="sheetbox"><div class="scroll"><div class="empty-note">もう応募者の一覧にいない</div><button class="btn" data-act="close">閉じる</button></div></div>`;
  const p = a.p;
  const hrp = S.membersOf(s, "hr").filter((x) => !x.isMe).sort((x, y) => y.ab.admin - x.ab.admin)[0];
  const rec = a.rec ? `${nm(P(a.rec.by))}の見立て：${a.rec.v === "pass" ? "通すのがよい" : "見送りをすすめる"}` : "";
  return `<div class="sheetbox"><div class="grip"></div><div class="scroll">
    <div class="who">${appFace(a, 60)}<div><h2>${esc(S.fullName(p))}</h2><div class="meta"><span class="n">${p.age}</span>歳　${a.grad ? "新卒" : p.exp ? "経験者" : "未経験"}${a.wishKnown ? `　希望：${D.deptOf(p.wish).name}` : ""}</div></div></div>
    <div class="tags"><span class="pill ${a.left <= 1 ? "warn" : ""}">返事の期限 あと${a.left}か月</span>${a.rival ? `<span class="pill bad">${esc(a.rivalName)}も内定</span>` : ""}${a.wantKnown ? `<span class="pill">希望の月給：${a.want}万</span>` : ""}</div>
    <div class="h3">履歴書</div>
    ${rangesHtml(a)}${animalsHtml(a)}
    ${a.memos.length || rec ? `<div class="h3">メモ</div><div class="hist">${a.memos.map((m) => `<div style="grid-template-columns:1fr"><b>${esc(m)}</b></div>`).join("")}${rec ? `<div style="grid-template-columns:1fr"><b>${esc(rec)}</b></div>` : ""}${a.comment ? `<div style="grid-template-columns:1fr"><b>${esc(a.comment.id ? nm(P(a.comment.id)) + "：" + a.comment.text : a.comment.text)}</b></div>` : ""}</div>` : ""}
    <div class="btns">
      ${a.stage === "doc" ? `<button class="btn fill" data-act="interview" data-id="${a.id}" ${s.actions <= 0 ? "disabled" : ""}>一次面接</button>${hrp ? `<button class="btn" data-act="delegate" data-id="${a.id}" ${s.actions <= 0 ? "disabled" : ""}>${esc(nm(hrp))}に任せる</button>` : ""}` : ""}
      ${a.stage === "first" ? `<button class="btn fill" data-act="interview" data-id="${a.id}" ${s.actions <= 0 ? "disabled" : ""}>最終面接</button>` : ""}
      ${a.stage === "final" ? `<button class="btn fill" data-act="offer" data-id="${a.id}">内定を出す</button>` : ""}
      <button class="btn quiet" data-act="drop" data-id="${a.id}">見送る</button>
    </div>
    ${a.stage !== "final" ? `<div class="muted" style="font-size:11.5px;text-align:center">面接は1回ごとに、面接・面談の回数を1つ使う（残り${s.actions}回）</div>` : ""}
  </div></div>`;
}
function openInterview(id) {
  const a = S.appOf(s, id);
  ui.ilog = [];
  if (a.inRound === "final" && a.comment) {
    const l = a.comment.id ? P(a.comment.id) : s.boss;
    ui.ilog.push({ who: l, say: `${a.comment.id ? `${nm(l)}（同席）：` : ""}${a.comment.text.replace(/^社長：/, "")}`, memo: null, lead: true });
  }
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
    <div class="who">${appFace(a, 50)}<div><h2 style="font-size:17px">${esc(S.fullName(a.p))}</h2><div class="meta"><span class="n">${a.p.age}</span>歳　${a.grad ? "新卒" : a.p.exp ? "経験者" : "未経験"}${a.wishKnown ? `　希望：${D.deptOf(a.p.wish).name}` : ""}</div></div></div>
    ${rangesHtml(a)}${animalsHtml(a)}
  </div>
  <div class="talk" id="talk">${ui.ilog.map((l) => l.lead ? `<div class="a">${faceOf(l.who, 36, { noMark: true })}<p>${esc(l.say)}</p></div>` : `<div class="q">${esc(l.q)}</div><div class="a">${appFace(a, 36)}<p>${esc(l.say)}</p></div><div class="memo"><small>メモ</small><span>${esc(l.memo)}</span></div>`).join("")}</div>
  <div class="qs">${done ? `<div class="btns">${isFinal ? `<button class="btn fill" data-act="offer" data-id="${a.id}">内定を出す</button>` : ""}<button class="btn quiet" data-act="drop" data-id="${a.id}">見送る</button><button class="btn" data-act="close">閉じる</button></div>`
    : `<div class="lbl">次の質問　残り${a.qLeft}つ</div>${qs.map((q) => `<button class="qbtn" data-act="ask" data-id="${a.id}" data-k="${q.key}">${esc(a.grad ? q.grad : q.q)}<small>${q.hint}</small></button>`).join("")}`}</div>`;
}
/* 内定（問43・問66） */
let offerState = null;
function openOffer(id) {
  const a = S.appOf(s, id);
  const target = a.target && S.hasDept(s, a.target) ? a.target : S.hasDept(s, a.p.wish) ? a.p.wish : "dev";
  offerState = { id, dept: target, pay: a.wantKnown ? a.want : Math.round(S.fairPay(a.p)) };
  push({ cls: "dim", kind: "offer", html: () => offerHtml() });
}
function offerHtml() {
  const a = S.appOf(s, offerState.id);
  return `<div class="modal">
    <div class="kind"><span class="pill navy">内定</span><span>${a.grad ? "4月に入社" : "来月から"}</span></div>
    <div class="who">${appFace(a, 48)}<div><h2>${esc(S.fullName(a.p))}</h2><div class="meta">${a.wantKnown ? `希望の月給：${a.want}万` : "希望の月給：まだわからない"}${a.rival ? `　${esc(a.rivalName)}も内定` : ""}</div></div></div>
    <div class="h3">配属先</div>
    <div class="tags">${s.depts.map((d) => `<button class="pill ${offerState.dept === d.key ? "navy" : ""}" data-act="offerdept" data-k="${d.key}">${D.deptName(d.key)}</button>`).join("")}</div>
    <div class="h3">月給</div>
    <div class="step"><div class="stepper"><button data-act="offerpay" data-d="-1">−</button><span class="v n">${offerState.pay}万</span><button data-act="offerpay" data-d="1">＋</button></div></div>
    <div class="btns"><button class="btn quiet" data-act="close">キャンセル</button><button class="btn fill" data-act="dooffer">内定を出す</button></div>
  </div>`;
}

/* できごと（問16・問49・問50・問90） */
function nextEvent() {
  const ev = s.pending.shift();
  save();
  if (!ev) { render(); return; }
  const m = eventModal(ev);
  if (!m) return nextEvent();
  push({ cls: "dim", kind: "event", ev, html: () => m });
}
function eventModal(ev) {
  const p = ev.pid ? P(ev.pid) : null;
  const opt = (act, b, sm, quiet, dis) => `<button class="opt ${quiet ? "quiet" : ""}" data-act="evopt" data-c="${act}" ${dis ? "disabled" : ""}><b>${b}</b>${sm ? `<small>${sm}</small>` : ""}</button>`;
  const count = s.pending.length ? `できごと 残り${s.pending.length}件` : "";
  const head = (pill, cls) => `<div class="kind"><span class="pill ${cls || ""}">${pill}</span><span>${count}</span></div>`;
  if (ev.kind === "boss") return `<div class="modal">${head(ev.title || "社長から", "navy")}<div class="say">${faceOf(s.boss, 48)}<p>${esc(ev.text)}</p></div><button class="btn fill" data-act="evok">OK</button></div>`;
  if (ev.kind === "quit") {
    if (!p) return null;
    const dst = S.moveSuggestion(s, p);
    const dstName = dst ? (dst.ka ? S.kaOf(s, dst.ka).name : D.deptName(dst.dept)) : null;
    const best = s.people.filter((q) => q !== p && (q.dept === p.dept)).map((q) => ({ q, v: S.relOf(s, p, q).n })).sort((a, b) => b.v - a.v)[0];
    return `<div class="modal">${head("退職届け", "bad")}
      <div class="say">${faceOf(p, 48)}<p>${esc(D.QUIT_SAY[p.id % D.QUIT_SAY.length])}</p></div>
      <h2>${esc(nm(p))}が退職届けを出した</h2>
      <div class="facts"><div><span class="k">部署</span><span>${esc(placeText(p))}</span></div><div><span class="k">理由</span><span>${p.reasonKnown ? D.REASONS[p.reason] : "まだわからない"}</span></div>${best && best.v >= 6 ? `<div><span class="k">仲がいい</span><span>${esc(nm(best.q))}</span></div>` : ""}</div>
      <div class="opts">
        ${dst ? opt("move", `${esc(dstName)}へ異動`, "残る見込み：高い") : ""}
        ${opt("talk", "話を聞く", `面接・面談 1回　残る見込み：${p.attach > 50 || p.reasonKnown ? "ふつう" : "低い"}`, false, s.actions <= 0)}
        ${opt("accept", "受け取る", `来月で退社${best && best.v >= 6 ? `　${esc(nm(best.q))}のやる気が下がる` : ""}`, true)}
      </div></div>`;
  }
  if (ev.kind === "more") {
    if (!p) return null;
    return `<div class="modal">${head("部署からの要望")}<div class="say">${faceOf(p, 48)}<p>${D.deptOf(p.dept).name}に、あと${ev.n}人ほしいです。今のままだと回りません。</p></div><h2>${esc(nm(p))}部長が人を増やしてほしがっている</h2>
      <div class="opts">${opt("ok", "探します", "3か月で応えられれば、やる気が上がる")}${opt("no", "今は難しい", "", true)}</div></div>`;
  }
  if (ev.kind === "takeNew") {
    const nb = P(ev.nid);
    if (!p || !nb) return null;
    const dst = S.moveSuggestion(s, nb, true);
    const mc = S.mentorCands(s, nb.id).length;
    return `<div class="modal">${head("部署からの要望")}<div class="say">${faceOf(p, 48)}<p>${esc(nm(nb))}のことですが、うちでは育てきれません。ほかで預かってもらえませんか。</p></div><h2>${esc(nm(p))}部長が新人を引き取ってほしがっている</h2>
      <div class="opts">${dst ? opt("move", `${esc(nm(nb))}を${D.deptName(dst.dept)}へ異動`) : ""}${opt("mentor", "指導役をつける", mc ? "" : "つけられる先輩がいない", false, !mc)}${opt("keep", "このままにする", "二人ともやる気が下がる", true)}</div></div>`;
  }
  if (ev.kind === "late") {
    if (!p) return null;
    const by = S.leaderOf(s, p) || s.boss;
    return `<div class="modal">${head("相談")}<div class="say">${faceOf(by, 48)}<p>最近、${esc(nm(p))}さんの遅刻が続いています。</p></div><h2>${esc(nm(p))}の遅刻が多い</h2>
      <div class="opts">${opt("warn", "注意する", `${esc(nm(p))}のやる気は少し下がる`)}${opt("watch", "様子を見る", "まわりのやる気が下がる", true)}</div></div>`;
  }
  if (ev.kind === "harsh") {
    if (!p) return null;
    const by = S.unitMembers(s, S.unitOf(p)).find((q) => q !== p) || s.boss;
    return `<div class="modal">${head("相談")}<div class="say">${faceOf(by, 48)}<p>${esc(nm(p))}さんの言い方が、きついときがあって……。</p></div><h2>${esc(nm(p))}が部下に厳しすぎる</h2>
      <div class="opts">${opt("warn", "注意する", `${esc(nm(p))}のやる気は少し下がる`)}${opt("move", "異動させる")}${opt("watch", "様子を見る", "部下のやる気が下がる", true)}</div></div>`;
  }
  if (ev.kind === "seminar") {
    semAmount = Math.max(0, Math.min(semAmount, s.budget));
    return `<div class="modal">${head("新卒の説明会", "navy")}<h2>今年の説明会の大きさを決める</h2>
      <div class="muted" style="font-size:12.5px">10月に学生が応募してくる。来るのは 約${Math.round((semAmount / 14) * (1 + S.deptEff(s, "pr") * 0.5) * S.rankBoost(s))}人</div>
      <div class="step"><div class="stepper"><button data-act="sem" data-d="-10">−</button><span class="v n">${semAmount}万</span><button data-act="sem" data-d="10">＋</button></div><span class="muted">予算 ${yen(s.budget)}</span></div>
      <div class="opts">${opt("hold", "説明会を開く", "", false, semAmount <= 0 || semAmount > s.budget)}${opt("skip", "今年は開かない", "", true)}</div></div>`;
  }
  if (ev.kind === "grads") return `<div class="modal">${head("新卒", "navy")}<h2>説明会に来た学生のうち${ev.n}人が応募した</h2><div class="muted" style="font-size:12.5px">返事の期限は11月まで</div><button class="btn fill" data-act="evok" data-go="grad">応募者を見る</button></div>`;
  if (ev.kind === "entrance") {
    const ps = ev.ids.map(P).filter(Boolean);
    return `<div class="modal">${head("入社式", "navy")}<h2>新卒の${ps.length}人が入社した</h2><div class="tags">${ps.map((q) => `<span class="pal">${faceOf(q, 26, { noMark: true })}${esc(nm(q))}<small class="muted">${D.deptOf(q.dept).name}</small></span>`).join("")}</div><button class="btn fill" data-act="evok">OK</button></div>`;
  }
  if (ev.kind === "spring") return `<div class="modal">${head("春の人事異動", "navy")}<h2>役職と配置を見直す時期になった</h2><button class="btn fill" data-act="evok">OK</button></div>`;
  if (ev.kind === "eval") {
    const e = ev.ev;
    return `<div class="modal">${head("年末の評価", "navy")}
      <div class="say">${faceOf(s.boss, 48)}<p>${esc(D.BOSS_SAY.grade[e.grade])}</p></div>
      <div style="display:flex;align-items:baseline;gap:12px"><span class="n" style="font-size:44px;color:var(--navy)">${e.grade}</span><span class="muted">${e.year}年目の評価</span></div>
      <div class="facts"><div><span class="k">入社</span><span>${e.joins}人</span></div><div><span class="k">退社</span><span>${e.quits}人</span></div><div><span class="k">年の売上</span><span>${yen(e.rev)}</span></div><div><span class="k">来年の採用予算</span><span class="n">${yen(e.budget)}</span></div><div><span class="k">業界の順位</span><span>${ev.rank.mine}位（${ev.rank.list.length}社中）</span></div></div>
      <button class="btn fill" data-act="evok">OK</button></div>`;
  }
  if (ev.kind === "ipo") return `<div class="modal">${head("上場", "good")}<div class="say">${faceOf(s.boss, 48, { mood: 0 })}<p>ここまで来たか。ありがとう。</p></div><h2>${esc(s.company)}が上場した</h2><button class="btn fill" data-act="evok">OK</button></div>`;
  return null;
}

/* 月報（問34・問103・問106） */
function reportHtml(r, view) {
  const ids = (r.lead && r.lead.ids) || [];
  const fs = ids.map(P).filter(Boolean).slice(0, 2);
  const diff = r.revPrev ? Math.round(((r.rev - r.revPrev) / r.revPrev) * 100) : 0;
  const sp = r.spark || [];
  let spark = "";
  if (sp.length >= 2) {
    const mx = Math.max(...sp) * 1.1, W = 200, H = 44;
    const pts = sp.map((v, i) => [4 + (i * (W - 8)) / (sp.length - 1), H - 4 - (v / mx) * (H - 10)]);
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    const last = pts[pts.length - 1];
    spark = `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="売上の推移"><path d="M0 ${H - 4} H${W}" stroke="#d8dee8" vector-effect="non-scaling-stroke"/><path d="${d} L${last[0]} ${H - 4} L4 ${H - 4}Z" fill="rgba(45,66,112,.10)"/><path d="${d}" stroke="#2d4270" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const mk = { good: ["var(--good)", "◎"], bad: ["var(--bad)", "×"], up: ["var(--navy2)", "↑"], in: ["var(--navy2)", "＋"], out: ["var(--muted)", "−"], warn: ["var(--warn)", "!"], info: ["var(--mid)", "・"] };
  const news = r.news.filter((n) => !(r.lead && n.text.startsWith(r.lead.text.slice(0, 8))));
  const pend = s.pending.length;
  const no = Math.max(1, r.t + 1);
  return `<div class="scroll"><div class="paper">
    <div class="mast"><span class="t">月報</span><span class="s">${S.dateText(r.t)}号（第${no}号）<br>株式会社${esc(s.company)} 人事部</span></div>
    ${r.lead ? `<div class="lead">${fs.length ? `<span class="fs">${fs.map((p) => faceOf(p, 40, { noMark: true })).join("")}</span>` : `<span></span>`}<div><div class="k">今月の話題</div><div class="hd">${esc(r.lead.text)}</div></div></div>` : ""}
    <div class="sales"><div><div class="lbl">売上</div><div class="n big">${yen(r.rev)}</div><div class="n ${diff >= 0 ? "up" : "dn"}">先月より ${diff >= 0 ? "+" : "−"}${Math.abs(diff)}%</div></div>${spark}</div>
    <div class="tbl"><div class="tr th"><span>部署</span><span>今月</span><span>人手</span><span style="text-align:right">先月比</span></div>
      ${r.rows.map((row) => `<div class="tr"><span class="k">${D.deptOf(row.dept).name}</span><span>${esc(row.text)}</span><span class="hc ${row.need > row.have ? "short" : ""}">${row.have}/${Math.max(row.need, row.have ? 0 : 1) || row.have}人</span><span class="d ${row.delta > 0 ? "up" : row.delta < 0 ? "dn" : ""}">${row.delta == null ? "" : row.delta > 0 ? "+" + row.delta : row.delta < 0 ? "−" + Math.abs(row.delta) : "±0"}</span></div>`).join("")}
    </div>
    ${news.length ? `<div class="news">${news.slice(0, 8).map((n) => `<div class="it"><span class="mk" style="background:${mk[n.k][0]}">${mk[n.k][1]}</span><span>${esc(n.text)}</span></div>`).join("")}</div>` : ""}
    <div class="counts"><div>入社<b class="n">${r.joined.length}</b></div><div>退社<b class="n">${r.left.length}</b></div><div>社員<b class="n">${r.staff + 1}</b></div></div>
  </div></div>
  <div class="foot" style="border-top:1px solid var(--line)"><button class="next" data-act="${view ? "close" : "reportnext"}">${view ? "閉じる" : pend ? `できごと ${pend}件へ` : "閉じる"}</button></div>`;
}

/* 設定（問38・問70・問71） */
function settingsHtml(confirm) {
  return `<div class="sheetbox"><div class="grip"></div><div class="scroll">
    <div class="h3">設定</div>
    <button class="opt" data-act="sound"><b>効果音：${s.sound ? "出す" : "出さない"}</b><small>押すと切りかわる</small></button>
    <button class="opt" data-act="export"><b>データを書き出す</b><small>ファイルに保存して、念のため残しておく</small></button>
    <label class="opt" style="cursor:pointer"><b>データを読み込む</b><small>書き出したファイルから続ける</small><input type="file" id="importf" accept=".json,application/json" hidden></label>
    ${confirm ? `<div class="card"><b style="color:var(--bad)">いまの会社は消える。最初から始めますか</b><div class="btns"><button class="btn quiet" data-act="settings">キャンセル</button><button class="btn fill" data-act="reset" style="background:var(--bad);border-color:var(--bad)">最初から始める</button></div></div>`
      : `<button class="opt quiet" data-act="resetask"><b>最初から始める</b></button>`}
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
    case "next": {
      const r = S.advance(s);
      save(); render(); beep("tap");
      push({ cls: "", kind: "report", html: () => reportHtml(r, false) });
      break;
    }
    case "reportnext": pop(); nextEvent(); break;
    case "report": { const r = s.reports[+b.dataset.i]; push({ cls: "", kind: "report", html: () => reportHtml(r, true) }); break; }
    case "zoom": ui.zoom = Math.max(0.5, Math.min(1.3, +(ui.zoom + 0.15 * +b.dataset.d).toFixed(2))); render(); break;
    case "close":
      pop();
      if (top && top.kind === "event") nextEvent();
      else render();
      break;
    case "settings": if (top && top.kind === "settings") replaceTop({ cls: "sheet", kind: "settings", html: () => settingsHtml(false), after: bindImport }); else push({ cls: "sheet", kind: "settings", html: () => settingsHtml(false), after: bindImport }); break;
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
      push({ cls: "dim", kind: "talked", html: () => `<div class="modal"><div class="kind"><span class="pill navy">面談</span><span>面接・面談 残り${s.actions}回</span></div><div class="say">${faceOf(p, 48)}<p>${r.worried ? `正直に言うと、${D.REASONS[r.reason]}のが気になっています。` : "今のところ、困っていることは特にないです。"}</p></div><h2>${esc(nm(p))}と面談した</h2>${r.worried ? `<div class="facts"><div><span class="k">理由</span><span>${D.REASONS[r.reason]}</span></div></div>` : ""}<button class="btn fill" data-act="close">OK</button></div>` });
      break;
    }
    case "promote": {
      const p = P(id);
      const opts = S.promoteOptions(s, id);
      openPick(`${nm(p)}の役職`, opts.map((o) => ({ label: o.text, sub: o.down ? "やる気が下がる" : `月給 ${p.salary}万 → ${Math.max(p.salary + D.ROLES[o.role].add, S.fairPay({ ...p, role: o.role }))}万`, quiet: o.down })), (i) => {
        const r = S.promote(s, id, opts[i]);
        if (r && r.up) beep("up");
        toast(r.up ? `${nm(p)}を${D.ROLES[p.role].name}にした` : `${nm(p)}の役職を変えた`);
      });
      break;
    }
    case "mentor": {
      const p = P(id);
      const mentee = s.people.find((q) => q.mentor === p.id);
      if (mentee && !S.isNewbie(p)) {
        openPick(`${nm(mentee)}の指導役`, [{ label: "指導役を外す", quiet: true }], () => { S.setMentor(s, mentee.id, null); toast("指導役を外した"); });
        break;
      }
      const cs = S.mentorCands(s, id);
      const items = cs.map((q) => { const v = S.relView(s, p, q); return { face: faceOf(q, 30, { noMark: true }), label: S.fullName(q), sub: `育成力 ${S.abView(q, "coach").exact ? Math.round(q.ab.coach) : S.rangeText(S.abView(q, "coach").r)}　相性 ${relWord[v]}` }; });
      if (p.mentor) items.push({ label: "指導役を外す", quiet: true });
      if (!items.length) { toast("同じ部署に、指導役をつけられる先輩がいない"); break; }
      openPick(`${nm(p)}の指導役`, items, (i) => { const q = cs[i]; S.setMentor(s, id, q ? q.id : null); toast(q ? `${nm(q)}が指導役になった` : "指導役を外した"); });
      break;
    }
    case "move": {
      const p = P(id);
      const dests = [];
      for (const d of s.depts) {
        dests.push({ dept: d.key, ka: null, name: D.deptName(d.key) + (d.kas.length ? "（直属）" : "") });
        for (const k of d.kas) dests.push({ dept: d.key, ka: k.id, name: k.name });
      }
      const list = dests.filter((x) => !(x.dept === p.dept && x.ka === (p.ka || null)));
      openPick(`${nm(p)}の異動先`, list.map((x) => {
        const pv = S.previewMove(s, id, x.dept, x.ka);
        const rels = pv.rels.slice(0, 4).map((r) => `${r.name}${r.v === "g" ? "○" : r.v === "b" ? "×" : r.v === "m" ? "－" : "？"}`).join(" ");
        return { label: x.name, sub: `${rels ? rels + "　" : ""}${pv.to ? `${D.deptOf(x.dept).name} ${pv.to > 0 ? "＋" : "−"}${Math.abs(pv.to)}%` : ""}${pv.from < 0 && pv.fromDept !== x.dept ? `　${D.deptOf(pv.fromDept).name} −${Math.abs(pv.from)}%` : ""}` };
      }), (i) => { const x = list[i]; if (S.moveTo(s, id, x.dept, x.ka)) toast(`${nm(p)}を${x.name.replace("（直属）", "")}へ異動した`); });
      break;
    }
    case "pick": {
      const i = +b.dataset.i;
      const o = top;
      pop();
      o.onPick(i);
      save(); render(); drawLayer();
      break;
    }
    case "pickleader": {
      const ka = b.dataset.ka, dept = b.dataset.dept;
      const cs = ka ? S.unitMembers(s, ka).filter((q) => q.role !== "kacho") : S.membersOf(s, dept).filter((q) => !q.isMe);
      openPick(ka ? `${S.kaOf(s, ka).name}の課長` : `${D.deptName(dept)}の部長`, cs.map((q) => ({ face: faceOf(q, 30, { noMark: true }), label: S.fullName(q), sub: `マネジメント力 ${S.abView(q, "mgmt").exact ? Math.round(q.ab.mgmt) : S.rangeText(S.abView(q, "mgmt").r)}　${q.age}歳　${roleName(q) || "役職なし"}` })), (i) => {
        const q = cs[i];
        S.promote(s, q.id, ka ? { role: "kacho", ka } : { role: "bucho" });
        beep("up"); toast(`${nm(q)}を${ka ? "課長" : "部長"}にした`);
      });
      break;
    }
    case "unitlist": {
      const u = b.dataset.unit;
      const ms = S.unitMembers(s, u).filter((q) => q.role === "none" && q.state === "ok" && q.months >= 3);
      openPick(S.unitName(s, u), ms.map((q) => ({ face: faceOf(q, 30), label: S.fullName(q), sub: `${q.age}歳　やる気 ${Math.round(q.mot)}` })), (i) => setTimeout(() => openPerson(ms[i].id), 0));
      break;
    }
    case "addka": { const k = S.createKa(s, b.dataset.dept); toast(`${k.name}を作った`); save(); render(); break; }
    case "delka": S.removeKa(s, b.dataset.ka); save(); render(); break;
    case "adddept": {
      const N = S.staffCount(s);
      const list = D.DEPTS.filter((d) => !S.hasDept(s, d.key));
      if (!list.length) { toast("部署はすべてそろっている"); break; }
      openPick("部署を作る", list.map((d) => ({ label: D.deptName(d.key), sub: d.need(N) > 0 ? `必要 ${d.need(N)}人` : "いまはまだいらない", quiet: d.need(N) <= 0 })), (i) => {
        const d = list[i];
        S.createDept(s, d.key);
        setTimeout(() => push({ cls: "dim", kind: "info", html: () => `<div class="modal"><div class="kind"><span class="pill navy">社長から</span></div><div class="say">${faceOf(s.boss, 48)}<p>${esc(D.BOSS_SAY.dept(D.deptName(d.key)))}</p></div><button class="btn fill" data-act="close">OK</button></div>` }), 0);
      });
      break;
    }
    case "hireseg": ui.hire = b.dataset.k; ui.tab = "hire"; render(); break;
    case "sort": ui.sort = b.dataset.k; render(); break;
    case "ad": adAmount = Math.max(10, Math.min(Math.max(10, s.budget), adAmount + +b.dataset.d)); render(); break;
    case "postad": {
      const list = S.postAd(s, adAmount);
      if (!list) break;
      save(); ui.hire = "mid"; render();
      toast(list.length ? `求人に${list.length}人が応募した` : "今月は応募がなかった");
      break;
    }
    case "app": openApplicant(id); break;
    case "interview": {
      if (!S.startInterview(s, id)) break;
      save(); render(); pop(); openInterview(id);
      break;
    }
    case "delegate": {
      const r = S.delegateFirst(s, id);
      if (!r) break;
      save(); render(); drawLayer();
      toast(`${nm(r.by)}が一次面接をした`);
      break;
    }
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
    case "drop": {
      const a = S.appOf(s, id);
      S.dropApplicant(s, id); save();
      ui.stack = ui.stack.filter((o) => o.id !== id); drawLayer(); render();
      toast(`${a ? nm(a.p) : ""}を見送った`);
      break;
    }
    case "offer": ui.stack = ui.stack.filter((o) => !(o.kind === "interview" && o.id === id)); drawLayer(); openOffer(id); break;
    case "offerdept": offerState.dept = b.dataset.k; drawLayer(); break;
    case "offerpay": offerState.pay = Math.max(15, offerState.pay + +b.dataset.d); drawLayer(); break;
    case "dooffer": {
      const r = S.offer(s, offerState.id, offerState.dept, offerState.pay);
      if (!r) break;
      save();
      ui.stack = ui.stack.filter((o) => o.id !== offerState.id && o.kind !== "offer");
      render();
      const a = r.a;
      beep(r.ok ? "ok" : "bad");
      push({ cls: "dim", kind: "info", html: () => `<div class="modal"><div class="kind"><span class="pill ${r.ok ? "good" : "bad"}">内定</span></div>
        <div class="who">${face({ look: a.p.look, mood: r.ok ? 0 : 1 }, 56)}<div><h2>${esc(nm(a.p))}が内定を${r.ok ? "受けた" : "断った"}</h2><div class="meta">${r.ok ? (r.grad ? `4月に入社する（${D.deptName(a.p.dept)}）` : `入社した（${D.deptName(a.p.dept)}）　月給 ${a.p.salary}万`) : a.rival ? `${esc(a.rivalName)}に決めた` : "ほかの会社に決めた"}</div></div></div>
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
      pop(); save(); toast(msg); nextEvent();
      break;
    }
    case "sem": semAmount = Math.max(0, Math.min(s.budget, semAmount + +b.dataset.d)); replaceTop({ ...top, html: () => eventModal(top.ev) }); break;
  }
}
function bindImport(el) {
  const f = el && el.querySelector("#importf");
  if (!f) return;
  f.addEventListener("change", async () => {
    try {
      const txt = await f.files[0].text();
      s = S.deserialize(txt);
      save(); ui.stack = []; drawLayer(); render(); toast("データを読み込んだ");
    } catch (er) { toast("読み込めないファイルだった"); }
  });
}
document.addEventListener("click", onClick);
layer.addEventListener("click", (e) => {
  // シートの外側を押したら閉じる
  if (e.target.classList.contains("sheet")) { const top = ui.stack[ui.stack.length - 1]; if (top && top.kind !== "event") { pop(); render(); } }
});

load();
render();
if (s && s.pending.length) nextEvent();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
