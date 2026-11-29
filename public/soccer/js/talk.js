/* サッカーゲーム：実況・解説・ふり返りの文を作る。
   決まりは docs/soccer/nihongo.md。
   - ふだんは文、チャンスは名前で区切る（問53）
   - つなぎのパスは1文にまとめ、大事な動きだけ書く（問54）
   - 攻めが入れかわったら、前の場面で書いたことは繰り返さない（問55）
   - 特技は、効いた文のうしろに小さな札でつける（問56）
   - 解説は、その場面で起きたことに合わせる（問57） */
import * as D from "./data.js";

/* ===== 文の部品 ===== */
/* {p} などを選手の印つきの部品に分ける */
function parse(tpl, ctx) {
  const segs = [];
  const re = /\{(\w+)\}/g;
  let last = 0, mm;
  while ((mm = re.exec(tpl))) {
    if (mm.index > last) segs.push(tpl.slice(last, mm.index));
    const v = ctx[mm[1]];
    if (v && typeof v === "object" && v.sei) segs.push({ p: v });
    else segs.push(v == null ? "" : String(v));
    last = re.lastIndex;
  }
  if (last < tpl.length) segs.push(tpl.slice(last));
  return segs;
}
/* {a} などの空いた部品を使う文は外す */
function usable(list, ctx) { return list.filter((s) => [...s.matchAll(/\{(\w+)\}/g)].every((x) => ctx[x[1]] != null && ctx[x[1]] !== "")); }
/* 同じ言い回しを続けない */
function choose(m, key, list) {
  if (!list.length) return null;
  const rec = (m.recent[key] = m.recent[key] || []);
  const free = list.filter((s) => !rec.includes(s));
  const pool = free.length ? free : list;
  const s = pool[Math.floor(m.r() * pool.length)];
  rec.push(s);
  if (rec.length > Math.max(1, Math.min(6, list.length - 1))) rec.shift();
  return s;
}
const roleOf = (p) => (p && p.slot ? p.slot.split(":")[0] : p ? p.pos : "");
const xOf = (p) => (p && p.slot ? Number(p.slot.split(":")[1]) : 2);
/* 攻める向きから見た左右。まん中は空 */
const sideOf = (p) => { const x = xOf(p); return x <= 0 ? "左" : x >= 4 ? "右" : x === 1 ? "左" : x === 3 ? "右" : ""; };
const wideOf = (p) => { const x = xOf(p); return x === 0 ? "左" : x === 4 ? "右" : ""; };
const ZONE = ["自陣のゴール前", "最終ライン", "中盤", "相手陣内", "ゴール前"];
const ZONE_FROM = ["後ろ", "最終ライン", "中盤", "相手陣内", "ゴール前"];

/* ===== 実況の文 ===== */
const T = {
  /* 再開（何が起きたかだけ） */
  kickoffGoal: ["{T}のキックオフで再開。", "{T}ボールで試合再開。", "試合再開。{T}のキックオフ。", "{T}が取り返しにいく。キックオフで再開。"],
  goalkick: ["{T}のゴールキック。", "ボールはゴールラインを割って、{T}のゴールキック。", "ゴールキックは{T}。", "{T}ボールのゴールキックで再開。"],
  throw: ["{T}のスローイン。", "{Z}で{T}のスローイン。", "スローインは{T}。", "タッチラインを割って、{T}ボール。"],
  restart: ["{T}のフリーキック。", "{Z}で{T}のフリーキック。", "ここは{T}ボールのフリーキック。", "{T}がフリーキックから素早く始める。"],
  clearWin: ["クリアボールは{T}が拾う。", "こぼれたボールを{T}が拾う。", "{T}がセカンドボールを拾った。"],
  counter: ["{T}、カウンター！", "そのまま{T}のカウンター！", "{T}が一気に攻める！", "{T}、ここは速い！"],
  /* つなぎのパスを1文にまとめる */
  build1: ["{p}から{q}へ。", "{p}が{q}へつなぐ。", "{p}が{q}へ渡す。", "{p}から{q}。"],
  buildFwd: ["{p}から中盤の{q}へ縦パス。", "{p}が前の{q}へつける。", "{p}の縦パスを{q}が受ける。", "{p}から{q}へ。{q}が前を向く。"],
  buildSide: ["{p}が横の{q}へ。", "{p}は{q}へ横パス。", "{p}から{q}へ、ボールを横に動かす。", "{p}は前が詰まって、{q}へ。"],
  buildBack: ["{p}はいったん{q}へ戻す。", "{p}は無理をせず、{q}へ下げる。", "{p}から後ろの{q}へ。組み立てなおし。", "前が詰まって、{p}は{q}へ戻す。"],
  buildGk: ["キーパーの{p}から{q}へ。", "{p}が{q}へ短く渡す。", "{p}がボールを転がして{q}へ。"],
  buildMany: [
    "{T}は{Z0}からパスをつなぎ、{q}が{Z}で受ける。",
    "{T}がパスを回す。{Z}で{q}がボールを持つ。",
    "{T}は落ち着いてボールを回し、{q}へ。",
    "{T}、{Z0}から丁寧につなぐ。{q}が受けた。",
    "{T}はパスをつないで、{Z}の{q}へ。",
    "{T}がボールを動かす。{p}から{q}へ。",
    "{T}は{Z0}で横へ、縦へとつなぎ、最後は{q}。",
    "{T}がじっくり組み立てる。{p}から{q}へ渡った。",
  ],
  /* 相手陣内へ入るパス */
  enter: [
    "{p}から{side}の{q}へ。{T}が相手陣内に入る。",
    "{p}が{side}の{q}へ展開。",
    "{p}の縦パスが{q}に通る。",
    "{p}から前の{q}へ。{T}の攻め。",
    "{p}が{side}へ大きく振る。受けたのは{q}。",
    "{p}から{q}へつながった。",
    "{q}が相手陣内でボールを受ける。{p}からのパス。",
    "{p}が前を向いて、{q}へ。",
  ],
  /* 相手陣内でのつなぎ */
  attackPass: [
    "{p}から{q}へ。",
    "{p}が{q}へ落とす。",
    "{p}、{q}とのパス交換。",
    "{p}から{q}。{T}は押しこんでいる。",
    "{p}が{side}の{q}へ。",
    "{p}は{q}へ戻して、組み立てなおす。",
  ],
  passFail: [
    "{p}のパスを{d}がカット。",
    "{p}から{q}へのパス、{d}が読んでいた。",
    "{p}のパスは{d}に引っかかる。",
    "{d}が{p}のパスを奪う。",
    "{p}のパスが少しずれて、{d}が拾う。",
    "{d}がパスコースに入っていた。{p}のパスは通らない。",
    "{q}へのパスを{d}が足を伸ばしてカット。",
    "{p}が出したところを、{d}がうまく奪った。",
  ],
  passOut: [
    "{p}のパスは長すぎて、タッチラインを割る。",
    "{p}から{q}へ。合わずに外へ出る。",
    "{p}のパスに{q}が追いつけない。ボールはラインの外へ。",
    "{p}のパスが流れて、ボールは外へ。",
  ],
  longOk: [
    "{p}が前線へ大きく蹴る。{q}が{d}に競り勝つ。",
    "{p}のロングボールを、{q}が胸で収める。",
    "{p}から一気に前へ。{q}が{d}より先に触る。",
    "{p}が大きく蹴った。{q}が落下点に入って収める。",
    "{p}のロングボール。{q}が{d}を背負ってキープ。",
    "{p}が前線の{q}へ長いボール。{q}がうまく体を入れた。",
  ],
  longFail: [
    "{p}が前線へ大きく蹴るが、{d}が頭で跳ね返す。",
    "{p}のロングボール。{d}が先に触った。",
    "{p}が前へ蹴る。{q}は{d}との競り合いに負けた。",
    "{p}のロングボールは、{d}がしっかり跳ね返す。",
    "{p}から長いボール。{d}が落ち着いて処理する。",
    "{q}をねらった{p}のロングボール。{d}がカット。",
  ],
  /* ドリブル（ふだん） */
  dribbleOk: [
    "{p}が{d}をかわして前へ。",
    "{p}が切り返して{d}を外す。",
    "{p}がドリブルで{d}を抜く。",
    "{p}がスピードで{d}を置き去りにする。",
    "{p}が体を入れて{d}をはがす。",
    "{p}が{d}の逆を取って前へ運ぶ。",
  ],
  /* ドリブル（チャンス） */
  dribbleHot: [
    "{p}、{d}をかわした！",
    "{p}、切り返して{d}を外す！",
    "{p}、{d}を抜いた！",
    "{p}、縦へ！ {d}を置き去り！",
  ],
  dribbleBox: [
    "{p}、エリアに入った！",
    "{p}、{d}をかわしてエリアの中へ！",
    "{p}、ゴール前まで持ちこむ！",
    "{p}、そのままエリアへ！",
  ],
  dribbleFail: [
    "{p}のドリブルを、{d}が体を入れて止める。",
    "{p}が仕掛けるが、{d}が奪う。",
    "{d}が足を伸ばして、{p}からボールを奪う。",
    "{p}は{d}に捕まった。",
    "{d}が{p}のドリブルを読んでいた。",
    "{d}がしっかり寄せて、{p}を止める。",
    "{p}が抜きにかかるが、{d}が粘って奪い返す。",
    "{d}、{p}との1対1に勝つ。",
  ],
  cover: [
    "抜けたか、と思ったら{d}がカバーに入る。",
    "{d}が戻ってきて、{p}を止める。",
    "すかさず{d}がカバー。{p}は止められた。",
    "{d}が後ろから追いついて、ボールを奪う。",
  ],
  thruOk: [
    "{p}、スルーパス！ {q}が抜け出した！",
    "{p}から裏へ！ {q}！",
    "{p}のスルーパスが通った！ {q}！",
    "{p}、守りの裏へ！ {q}が走りこむ！",
    "{p}から縦へ！ {q}が{d}の裏を取った！",
    "{p}、ここで裏へ！ {q}、抜けた！",
  ],
  thruFail: [
    "{p}が裏へ出すが、{d}がカット。",
    "{p}のスルーパスは{d}に読まれた。",
    "{q}をねらったパス、{d}が先に触る。",
    "{p}から裏へ。少し長く、{d}が処理する。",
    "{p}のスルーパス。{d}がコースに入っていた。",
    "{d}が{q}より先にボールに追いつく。",
  ],
  offside: [
    "{p}から裏へ。{q}が抜け出すが、旗が上がる。オフサイド。",
    "{q}が裏へ抜けたが、オフサイドの判定。",
    "{p}のパスに{q}が飛び出す。ここはオフサイド。",
    "{q}、飛び出しが少し早かった。オフサイド。",
    "副審の旗が上がる。{q}のオフサイド。",
  ],
  /* クロス（名前で区切る） */
  cross: [
    "{p}、クロス！",
    "{p}、上げた！",
    "{side}から{p}、クロス！",
    "{p}、縦へ！ クロス！",
    "{p}、早めに上げる！",
    "{p}、ゴール前へ！",
  ],
  crossSet: ["{p}が蹴った！", "{p}、ゴール前へ！", "{p}のボール！", "{p}、蹴る！"],
  crossBlocked: [
    "{p}のクロスは{d}がブロック。",
    "{p}がクロスを上げるが、{d}に当たる。",
    "{d}がしっかり寄せて、{p}にクロスを上げさせない。",
    "{p}のクロスを{d}が足で止める。",
    "{p}のクロス、{d}にはね返される。",
  ],
  gkclaim: ["{gk}が前に出てキャッチ。", "{gk}、高いところでつかむ。", "{gk}が飛び出して押さえる。", "{gk}が落ち着いてキャッチ。"],
  gkpunch: ["{gk}がパンチで弾き出す。", "{gk}、こぶしで遠くへ。", "{gk}が飛び出してパンチング。"],
  headclear: [
    "{d}が頭で跳ね返す。",
    "{q}より先に{d}が触った。クリア。",
    "{d}が競り勝って、大きく跳ね返す。",
    "中で{d}がクリア。{q}は合わせられない。",
    "{q}と{d}の競り合い。{d}が勝った。",
    "{d}が{q}をおさえて、頭でクリア。",
  ],
  cornerWon: ["{T}のコーナーキック。", "ボールはゴールラインを割って、{T}のコーナーキック。", "{T}、コーナーキックを得る。", "ここはコーナーキック。{T}のチャンス。"],
  corner: ["キッカーは{p}。", "{p}がコーナーへ向かう。", "{p}がボールを置く。ゴール前に大きな選手が集まる。", "{p}が手を上げて合図。"],
  clear: ["{d}が大きくクリア。", "{d}が前へ蹴り出す。", "{d}がなんとか跳ね返す。", "{d}が大きく蹴って、ピンチをしのぐ。", "{d}が体を投げ出してクリア。"],
  clearOut: ["{d}がタッチラインの外へ蹴り出す。", "{d}は無理をせず、外へ出す。", "{d}がボールを外へ出して、プレーを切る。"],
  foul: [
    "{d}が{p}を倒してファウル。",
    "{p}が{d}に倒される。笛。",
    "{d}が後ろから{p}に当たってしまう。ファウル。",
    "{d}の足が{p}にかかった。ファウル。",
    "{p}が{d}に引っ張られる。ファウル。",
    "{d}が遅れて当たり、{p}が倒れる。笛が鳴る。",
    "{d}が{p}を止めにいって、ファウル。",
    "{p}が{d}に押されて倒れる。ファウル。",
  ],
  foulBox: [
    "エリアの中で{p}が倒れた！ 笛！ PK！",
    "{d}が{p}を倒した！ 主審がペナルティスポットを指さす！",
    "エリアの中！ {d}の足が{p}にかかった！ PK！",
    "{p}が倒れて……笛が鳴った！ PKの判定！",
  ],
  yellow: ["{p}にイエローカード。", "主審は{p}にイエローカード。", "{p}は警告を受ける。", "{p}にイエロー。"],
  second: ["{p}に2枚目のイエロー！ 退場！", "{p}、これで2枚目！ 退場！", "2枚目のイエローカード。{p}が退場。"],
  red: ["一発レッド！ {p}が退場！", "レッドカード！ {p}、退場！", "主審は赤いカード。{p}が退場！"],
  injury: ["{p}が倒れたまま起き上がれない。プレーが止まる。", "{p}が足を押さえている。ケガをしたようだ。", "{p}が座りこむ。スタッフがピッチに入る。", "{p}、痛そうだ。続けられるか。"],
  fkDirect: ["直接ねらえる位置。キッカーは{p}。", "{p}がボールを置く。ゴールまで20メートルほど。", "{p}の前に相手の壁。直接ねらえる距離。", "これは直接いける。{p}が蹴る。"],
  fkCross: ["{p}がフリーキックをゴール前へ蹴りこむ。", "フリーキック。{p}が中へ入れる。", "{p}のフリーキック。ゴール前に人が集まる。"],
  pk: ["キッカーは{p}。", "{p}がボールを置く。キーパーと向かい合う。", "PKを蹴るのは{p}。"],
  /* シュート（名前で区切る） */
  shotLong: ["{p}、遠くから打った！", "{p}、ミドルシュート！", "{p}、思い切って打った！", "{p}、エリアの外から！", "{p}、ロングシュート！", "{p}、足を振り抜く！"],
  shotBox: ["{p}、シュート！", "{p}、打った！", "{p}、右足で！", "{p}、左足で！", "{p}、迷わず打った！", "{p}、反転してシュート！"],
  shotClose: ["{p}、合わせる！", "{p}、目の前！", "{p}、ゴール前で打った！", "{p}、ワンタッチで！"],
  shotOneone: ["{p}、キーパーと1対1！", "{p}、キーパーをよく見て……", "{p}、あとはキーパーだけ！", "{p}、落ち着いて打つ！"],
  shotHead: ["{p}！ 頭で合わせる！", "{p}、ヘディング！", "{p}が飛びこんだ！", "{p}、高い！"],
  shotFk: ["{p}が蹴った！", "{p}、直接ねらう！", "{p}、壁の上を越えて——"],
  shotPk: ["{p}、助走から……蹴った！", "{p}が蹴る！", "{p}、ゆっくり助走して……"],
  shotRebound: ["{p}、もう一度！", "{p}、押しこみにいく！", "{p}が詰める！"],
  rebound: ["こぼれ球！ {p}！", "ボールがこぼれた！ {p}が詰める！", "こぼれたところに{p}！"],
  blocked: ["{d}がブロック！", "{d}が体で止める！", "{d}、足に当てた！", "{d}が体を投げ出す！", "シュートは{d}に当たる！"],
  saveHold: ["……キーパー{gk}、正面。", "{gk}がキャッチ。", "{gk}、しっかり止める。", "{gk}が横に飛んでつかんだ。", "{gk}ががっちり押さえる。"],
  saveParry: ["{gk}がはじいた！", "{gk}、片手ではじき出す！", "{gk}が止めた！ ボールはこぼれる！", "{gk}、ファインセーブ！", "{gk}が指先で触った！"],
  saveSuper: ["{gk}、止めた！ すごいセーブ！", "止めた！ {gk}！", "{gk}が飛んだ！ かき出した！"],
  savePk: ["{gk}が止めた！ PKストップ！", "{gk}、読んでいた！ 止めた！"],
  miss: ["枠の外。", "わずかに外れる。", "ゴールの上。", "枠をそれる。", "ボールはゴールの横へ。", "ふかしてしまった。", "コースが甘い。外れる。", "ゴールの左へそれていく。"],
  missPk: ["外した！ ボールはゴールの外へ！", "上に外した！ {p}、頭を抱える！"],
  post: ["ポスト！", "バーに当たった！ 入らない！", "ポストに嫌われた！"],
  goalBig: ["入ったー！", "決まったー！", "ゴール！", "ゴーーール！"],
  goal: ["{p}！ {T}、{what}！", "{p}が決めた！ {T}、{what}！", "{p}のゴール！ {T}、{what}！", "{p}！ ネットを揺らした！ {T}、{what}！"],
  assist: ["アシストは{a}。", "{a}からのボールだった。", "{a}のパスから。"],
  varGoal: ["主審が耳に手を当てる。VARで確かめている。", "ちょっと待て、VARのチェックが入る。"],
  varCancel: ["オフサイドの判定。ゴールは取り消し！", "その前にファウルがあった。ゴールは取り消し！"],
  varOk: ["ゴールは認められた！", "問題なし。ゴールが認められた！"],
  varPk: ["VARで確かめている。"],
  varPkCancel: ["PKは取り消し。判定がくつがえった。"],
  varPkOk: ["判定は変わらない。PKだ。"],
  added: ["アディショナルタイムは{n}分。", "{n}分のアディショナルタイムが表示された。"],
  sub: ["{T}は選手交代。{o}に代わって{i}が入る。", "{T}、交代。{o}が下がって{i}。", "{i}がピッチへ。{T}は{o}と交代。", "{T}が動く。{o}を下げて{i}を入れる。"],
  tacticChange: ["{T}は「{name}」に切りかえた。", "{T}が戦い方を変えた。「{name}」。"],
};

/* ===== 起きたことを文にする ===== */
export function sceneLines(m, sc) {
  m.introduced = m.introduced || {};
  const lines = [];
  const short = (side) => (side ? m.t[side].short : "");
  const other = (s) => (s === "H" ? "A" : "H");
  const push = (cls, side, tpl, ctx) => { if (!tpl) return null; const ln = { cls, side, segs: parse(tpl, ctx), tags: [] }; lines.push(ln); return ln; };
  const say = (key, ctx, side, cls = "play") => push(cls, side, choose(m, key, usable(T[key], ctx)), ctx);
  const beats = sc.beats;
  const tagWait = []; // まだ文が出ていない特技
  const later = []; // 点の場面では、交代の文を解説のあとに出す
  const tag = (p, key) => {
    const name = D.SPECIAL[key]?.name;
    if (!name || !p) return;
    // 動きの前に出る特技は、次の文につける
    if (["winger", "super", "cover", "target", "block", "pkstop", "throw"].includes(key)) { tagWait.push({ p, name }); return; }
    for (let i = lines.length - 1; i >= 0 && i >= lines.length - 3; i--) if (lines[i].segs.some((s) => s && s.p === p)) { if (!lines[i].tags.includes(name)) lines[i].tags.push(name); return; }
    tagWait.push({ p, name });
  };
  const flushTags = () => {
    const ln = lines[lines.length - 1];
    if (!ln) return;
    for (let i = tagWait.length - 1; i >= 0; i--) if (ln.segs.some((s) => s && s.p === tagWait[i].p)) { ln.tags.push(tagWait[i].name); tagWait.splice(i, 1); }
  };

  let i = 0;
  while (i < beats.length) {
    const b = beats[i];
    // セットプレーの前で止める（1回のタップで進みすぎないように）
    if ((b.kind === "corner" || b.kind === "fk" || b.kind === "pk") && lines.length) lines[lines.length - 1].brk = true;
    const side = b.p ? b.p.side : b.side ?? sc.side;
    const ctx = { ...b, T: short(side), O: side ? short(other(side)) : "", Z: ZONE[b.z ?? 2], side: sideOf(b.q || b.p) };
    // つなぎのパスをまとめる（問54）
    if (b.kind === "pass" && !b.fail && !b.out && b.k !== "square" && b.z2 <= 2) {
      let j = i;
      while (j < beats.length && beats[j].kind === "pass" && !beats[j].fail && !beats[j].out && beats[j].k !== "square" && beats[j].z2 <= 2) j++;
      const run = beats.slice(i, j);
      const first = run[0], last = run[run.length - 1];
      const c = { T: short(first.p.side), p: last.p, q: last.q, Z0: ZONE_FROM[first.z], Z: ZONE[Math.max(1, last.z2)] };
      if (run.length === 1) {
        const key = first.p.pos === "GK" && roleOf(first.p) === "GK" ? "buildGk" : last.k === "back" ? "buildBack" : last.k === "side" || last.k === "short" ? (last.z2 > last.z ? "buildFwd" : "buildSide") : last.z2 > last.z ? "buildFwd" : "build1";
        say(key, c, first.p.side);
      } else say("buildMany", c, first.p.side);
      flushTags();
      i = j;
      continue;
    }
    switch (b.kind) {
      case "periodStart": {
        const H = m.t.H, A = m.t.A;
        const txt = {
          1: [`${H.name}対${A.name}、いまキックオフ！`, `キックオフ！ ${H.name}と${A.name}の一戦が始まった！`],
          2: [`後半が始まった。${short(b.side)}のキックオフ。`, `後半キックオフ。${short(b.side)}ボールで始まる。`],
          3: ["延長戦に入った。前半15分が始まる。", "勝負は延長戦へ。延長前半のキックオフ。"],
          4: ["延長後半。最後の15分。", "延長後半が始まった。残り15分。"],
        }[b.period];
        push("info", null, choose(m, "ps" + b.period, txt), {});
        if (b.period === 1) {
          const o = m.t.A, me = m.t.H;
          push("talk", null, choose(m, "intro", [
            `${o.short}は「${D.TACTICS[o.tactic].name}」で入ります。${me.short}は${me.formation}ですね。`,
            `${o.short}は${o.formation}の形。${me.short}が、どう崩すかですね。`,
            `${me.short}は「${D.TACTICS[me.tactic].name}」。${o.short}は${o.formation}で構えます。`,
          ]), {});
        }
        break;
      }
      case "periodEnd": {
        const H = m.t.H, A = m.t.A, s = `${H.short} ${H.score}-${A.score} ${A.short}`;
        if (b.period === 1) push("info", null, `前半終了。${s}。`, {});
        else if (b.toPk) push("info", null, `延長戦も終わって${s}。勝負はPK戦へ！`, {});
        else if (b.toEt) push("info", null, `90分が終わって${s}。試合は延長戦へ！`, {});
        else push("info", null, `延長前半終了。${s}。`, {});
        break;
      }
      case "fullTime": {
        const H = m.t.H, A = m.t.A, w = H.score > A.score ? H : A;
        push("info", null, `試合終了！ ${H.short} ${H.score}-${A.score} ${A.short}。${w.short}の勝利！`, {});
        break;
      }
      /* 再開：何が起きたかだけ。前の場面と同じことは書かない（問55） */
      case "kickoff": if (b.after === "goal") say("kickoffGoal", ctx, side); break;
      case "goalkick": say("goalkick", ctx, side); break;
      case "throw": say("throw", ctx, side); break;
      case "restart": case "start": say("restart", ctx, side); break;
      case "gkhold": break;
      case "win":
        if (b.counter) say("counter", ctx, side, "hot");
        else if (b.from === "clear") say("clearWin", ctx, side);
        break;
      case "pass": {
        if (b.out) { say("passOut", ctx, side); break; }
        if (b.fail) { say("passFail", ctx, b.d ? b.d.side : side); break; }
        if (b.k === "square") { push("hot", side, choose(m, "sq", ["{p}、中へ！ {q}！", "{p}、折り返す！ {q}！", "{p}から横へ！ {q}！", "{p}、ゴール前へ落とす！ {q}！"]), ctx); break; }
        if (b.z === 2 && b.z2 === 3) say("enter", ctx, side, "warm");
        else say("attackPass", ctx, side);
        break;
      }
      case "long": say(b.ok ? "longOk" : "longFail", ctx, b.ok ? side : b.d.side, b.ok ? "warm" : "play"); break;
      case "dribble":
        if (b.ok) say(b.box || b.z2 === 4 ? "dribbleBox" : b.z >= 3 ? "dribbleHot" : "dribbleOk", ctx, side, b.z >= 3 || b.box ? "hot" : "warm");
        else say("dribbleFail", ctx, b.d.side);
        break;
      case "tackle": break; // 「止める」は dribble の文で書いている
      case "cover": say("cover", ctx, b.d.side, "warm"); break;
      case "thru":
        if (b.offside) say("offside", ctx, side);
        else if (b.ok) say("thruOk", ctx, side, "hot");
        else say("thruFail", ctx, b.d ? b.d.side : side);
        break;
      case "cross":
        if (b.blocked) say("crossBlocked", ctx, b.d ? b.d.side : side);
        else say(b.set ? "crossSet" : "cross", { ...ctx, side: wideOf(b.p) }, side, "hot");
        break;
      case "gkclaim": say(b.punch ? "gkpunch" : "gkclaim", ctx, b.gk.side); break;
      case "headclear": say("headclear", ctx, b.d.side); break;
      case "cornerWon": { const s = b.d ? other(b.d.side) : sc.side; say("cornerWon", { T: short(s) }, s); break; }
      case "corner": say("corner", ctx, side); break;
      case "clear": say(b.out ? "clearOut" : "clear", ctx, b.d.side); break;
      case "foul": say(b.box ? "foulBox" : "foul", ctx, side, b.box ? "hot" : "play"); break;
      case "card": say(b.color === "yellow" ? "yellow" : b.color === "second" ? "second" : "red", ctx, side, b.color === "yellow" ? "card" : "red"); break;
      case "injury": say("injury", ctx, side, "info"); break;
      case "fk": say(b.direct ? "fkDirect" : "fkCross", ctx, side, b.direct ? "warm" : "play"); break;
      case "pk": say("pk", ctx, side, "hot"); break;
      case "shot": {
        const key = { long: "shotLong", box: "shotBox", close: "shotClose", oneone: "shotOneone", head: "shotHead", fk: "shotFk", pk: "shotPk", rebound: "shotRebound" }[b.k] || "shotBox";
        const list = key === "shotBox" ? T.shotBox.filter((s) => !s.includes(b.p.foot === "左" ? "右足" : "左足")) : T[key];
        const ln = push("hot", side, choose(m, key, list), ctx);
        if (ln) ln.brk = true; // シュートの結果は次のタップで
        break;
      }
      case "blocked": say("blocked", ctx, b.d.side, "warm"); break;
      case "save":
        if (b.k === "pk") say("savePk", ctx, b.gk.side, "hot");
        else say(b.sup ? "saveSuper" : b.hold ? "saveHold" : "saveParry", ctx, b.gk.side, b.sup ? "hot" : "warm");
        break;
      case "rebound": say("rebound", ctx, side, "hot"); break;
      case "miss":
        if (b.post) say("post", ctx, side, "warm");
        else if (b.k === "pk") say("missPk", ctx, side, "hot");
        else say("miss", ctx, side, "play");
        break;
      case "goalPending":
        push("goal", side, choose(m, "goalBig", T.goalBig), {});
        say("varGoal", ctx, null, "info");
        break;
      case "var":
        if (b.what === "goal") say(b.cancel ? "varCancel" : "varOk", ctx, null, "info");
        else { say("varPk", ctx, null, "info"); say(b.cancel ? "varPkCancel" : "varPkOk", ctx, null, "info"); }
        break;
      case "goal": {
        const H = m.t.H, A = m.t.A;
        const mine = b.score[side === "H" ? 0 : 1], theirs = b.score[side === "H" ? 1 : 0];
        const what = mine === 1 && theirs === 0 ? "先制" : mine === theirs ? "同点" : mine === theirs + 1 ? "勝ち越し" : mine > theirs ? "追加点" : "1点を返す";
        const pending = beats[i - 1]?.kind === "var";
        if (!pending) push("goal", side, choose(m, "goalBig", T.goalBig), {});
        say("goal", { ...ctx, what }, side, "goal2");
        if (b.a) say("assist", ctx, side);
        push("score", side, `${H.short} ${b.score[0]}-${b.score[1]} ${A.short}`, {});
        break;
      }
      case "added": say("added", b, null, "info"); break;
      case "sub": { const ln = say("sub", { T: short(b.side), o: b.out, i: b.in }, b.side, "info"); if (ln && sc.kind === "play" && beats.some((x) => x.kind === "goal")) { lines.pop(); later.push(ln); } break; }
      case "tacticChange": { const ln = say("tacticChange", { T: short(b.side), name: D.TACTICS[b.key].name }, b.side, "info"); if (ln && beats.some((x) => x.kind === "goal")) { lines.pop(); later.push(ln); } break; }
      case "special": if (b.key !== "mood") tag(b.p, b.key); break;
      case "pkKick": {
        const lead = `${b.n}人目、`;
        const txt = b.res === "goal" ? choose(m, "pkG", ["{p}、決めた！", "{p}、ゴール左へ！", "{p}、キーパーの逆をついた！", "{p}、まん中に決めた！"])
          : b.res === "save" ? choose(m, "pkS", ["{p}のキック、{gk}が止めた！", "{gk}、読み切った！ {p}のキックを止める！", "{p}のキックを{gk}がはじいた！"])
          : choose(m, "pkM", ["{p}、外した！", "{p}のキックはバーの上！", "{p}、ポストに当てた！ 入らない！"]);
        const ln = push(b.res === "goal" ? "warm" : "hot", b.side, txt, b);
        ln.segs.unshift(lead);
        push("score", null, `PK ${m.t.H.short} ${b.pk[0]}-${b.pk[1]} ${m.t.A.short}`, {});
        break;
      }
      case "pkEnd": push("info", null, `PK戦は${b.pk[0]}-${b.pk[1]}。${m.t[b.side].short}の勝利！`, {}); break;
      default: break;
    }
    if (b.kind !== "special") flushTags();
    i++;
  }
  if (sc.kind === "play") { const c = commentary(m, sc); if (c) lines.push(c); }
  lines.push(...later);
  return lines;
}

/* ===== 解説（その場面に合わせる。問57） ===== */
const TALK = {
  goalHeadTall: ["{p}は身長{h}センチ。あの高さには勝てませんね。"],
  goalHead: ["{a}のボールに、{p}がうまく相手の前に入りました。", "ヘディングは入るタイミングが大事です。{p}、完璧でした。"],
  goalLong: ["あの距離から打ってくるとは。{p}、思い切りがいいですね。", "キーパーは見えていなかったと思います。コースもよかった。", "{p}、打つ前に一度ボールを置いて、落ち着いていましたね。"],
  goalFk: ["壁の上を越えて、すっと落ちるボール。キーパーは届きません。", "{p}、蹴る前からコースを決めていましたね。"],
  goalPk: ["{p}、キーパーの動きを最後まで見ていましたね。", "PKは決めて当たり前と言われるぶん、重圧があります。{p}は落ち着いていました。"],
  goalOneone: ["{a}のパスが出た瞬間に、もう{p}は走り出していました。", "1対1でも{p}は慌てませんでした。キーパーの動きを見て流しこみましたね。", "守る側はラインがそろっていませんでした。そのすき間を{p}につかれました。"],
  goalRebound: ["{p}、こぼれ球を信じて詰めていました。これが大事なんです。", "キーパーがはじいたところに、もう{p}がいましたね。"],
  goalCross: ["{a}が中をよく見ていました。{p}がフリーでしたね。", "{a}から、キーパーとディフェンスの間のいいところにボールが入りました。"],
  goalOther: ["{p}、少ないチャンスをものにしました。", "守る側が一瞬、{p}をはなしてしまいましたね。", "{p}、シュートまでの動きに迷いがありませんでした。"],
  save: ["{gk}、いい位置に立っていました。", "{p}のシュートは悪くなかったんですが、{gk}がよく反応しました。", "{gk}、最後までボールをよく見ていましたね。"],
  offside: ["{q}、飛び出すのがほんの少し早かったですね。", "いい形でしたが、オフサイド。タイミングを合わせたいところです。"],
  block: ["{d}がよく体を投げ出しました。", "シュートコースに{d}が入っていましたね。"],
  missLong: ["少し遠かったですね。", "打つのはいいんですが、もう一歩近づきたかったですね。"],
  miss: ["決めたかった場面です。", "{p}、少し力が入りましたかね。", "いい形は作れていました。あとは決めるだけです。"],
  crossCleared: ["中に人が足りませんでした。", "{d}が先に動いていましたね。"],
  thruFail: ["{d}がうしろの位置をしっかり取っていました。", "裏へのパスは、{d}に読まれていましたね。"],
  sub: ["入った{i}は{pos}。{trait}", "{o}を下げて{i}。{T}は流れを変えたいところでしょう。{trait}"],
  tactic: { fast: "前に出て、点を取りにいくということですね。", guard: "このまま守りきろうという采配でしょう。", pass: "ボールを大事にして、相手を動かしたいところです。", side: "サイドから崩そうということですね。", balance: "いったん落ち着かせたいのでしょう。" },
  red: ["1人少なくなりました。{T}は守り方を考えないといけません。", "ここからは{T}が苦しくなります。"],
  poss: ["ここは{T}がボールを持つ時間が長くなっています。", "{O}はなかなかボールを持てません。我慢の時間です。", "{T}が落ち着いてボールを回していますね。"],
  lateClose: ["残り時間が少なくなってきました。1点差、まだわかりません。", "ここからは1つのミスが命取りになります。"],
  lateDraw: ["同点のまま終盤です。次の1点が大きいですよ。", "どちらも、あと1点がほしいところです。"],
  behind: ["{T}は1点を追いかけています。前に人をかけたいですね。", "{T}は、少し攻めが単調になっていますね。"],
  tired: ["{p}、少し足が止まってきましたね。", "{p}は疲れが見えます。交代を考えてもいい時間です。"],
  form: ["{p}は今日、調子がよさそうですね。動きが軽いです。"],
  introSp: ["{p}は{age}歳の{pos}。特技は「{sp}」です。", "{p}は{pos}。「{sp}」の特技を持っています。"],
  introTall: ["{p}は身長{h}センチ。空中戦に強い選手です。"],
  introFast: ["{p}は{pos}。足の速さが武器です。"],
};
function talkLine(m, key, list, ctx) { const s = choose(m, key, usable(list, ctx)); return s ? { cls: "talk", side: null, segs: parse(s, ctx), tags: [] } : null; }
function commentary(m, sc) {
  const B = sc.beats;
  const g = B.find((b) => b.kind === "goal");
  const H = m.t.H, A = m.t.A;
  const pos = (p) => D.POS_NAME[roleOf(p)] || D.POS_NAME[p.pos];
  // 点が入ったら、どこがよかったかを言う
  if (g) {
    const c = { p: g.p, a: g.a, h: g.p.height };
    const crossed = B.some((b) => b.kind === "cross" && !b.blocked);
    const key = g.k === "head" ? (g.p.height >= 183 && m.r() < 0.6 ? "goalHeadTall" : "goalHead") : g.k === "long" ? "goalLong" : g.k === "fk" ? "goalFk" : g.k === "pk" ? "goalPk" : g.k === "oneone" ? "goalOneone" : g.k === "rebound" ? "goalRebound" : crossed && g.a ? "goalCross" : "goalOther";
    if (m.r() < 0.85) return talkLine(m, key, TALK[key], c);
  }
  // 交代と作戦の切りかえ（監督の采配）
  const sub = B.find((b) => b.kind === "sub");
  if (sub && m.r() < 0.7) {
    const p = sub.in;
    const sp = p.specials[0] ? D.SPECIAL[p.specials[0]].name : null;
    const trait = sp ? `特技は「${sp}」です。` : p.stats.spd >= 70 ? "足の速い選手です。" : p.stats.def >= 70 ? "守りの強い選手です。" : "";
    return talkLine(m, "t-sub", TALK.sub, { i: p, o: sub.out, pos: pos(p), T: m.t[sub.side].short, trait });
  }
  const tc = B.find((b) => b.kind === "tacticChange");
  if (tc) return { cls: "talk", side: null, segs: [TALK.tactic[tc.key]], tags: [] };
  if (B.some((b) => b.kind === "card" && b.color !== "yellow")) { const c = B.find((b) => b.kind === "card" && b.color !== "yellow"); return talkLine(m, "t-red", TALK.red, { T: m.t[c.p.side].short }); }
  if (!sc.talk) return null;
  // うまくいかなかった理由
  const last = B[B.length - 1];
  const sv = B.find((b) => b.kind === "save");
  if (sv && sv.k !== "pk") return talkLine(m, "t-save", TALK.save, { gk: sv.gk, p: sv.p });
  const off = B.find((b) => b.kind === "thru" && b.offside);
  if (off) return talkLine(m, "t-off", TALK.offside, { q: off.q });
  const bl = B.find((b) => b.kind === "blocked");
  if (bl) return talkLine(m, "t-block", TALK.block, { d: bl.d });
  const ms = B.find((b) => b.kind === "miss");
  if (ms && ms.k !== "pk") return talkLine(m, ms.k === "long" ? "t-ml" : "t-m", ms.k === "long" ? TALK.missLong : TALK.miss, { p: ms.p });
  const hc = B.find((b) => b.kind === "headclear");
  if (hc) return talkLine(m, "t-cc", TALK.crossCleared, { d: hc.d });
  const tf = B.find((b) => b.kind === "thru" && !b.ok && !b.offside && b.d);
  if (tf) return talkLine(m, "t-tf", TALK.thruFail, { d: tf.d });
  // 試合の流れ
  const diff = H.score - A.score;
  const late = m.period >= 2 && m.minute >= 70;
  if (late && Math.abs(diff) === 1) return talkLine(m, "t-lc", TALK.lateClose, {});
  if (late && diff === 0 && m.period === 2) return talkLine(m, "t-ld", TALK.lateDraw, {});
  const tired = [...H.players, ...A.players].filter((p) => p.onPitch && p.st < 50 && roleOf(p) !== "GK").sort((a, b) => a.st - b.st)[0];
  if (tired && m.r() < 0.5) return talkLine(m, "t-tired", TALK.tired, { p: tired });
  const ph = H.st.poss / Math.max(1, H.st.poss + A.st.poss);
  if ((ph > 0.58 || ph < 0.42) && m.r() < 0.5) { const s = ph > 0.5 ? "H" : "A"; return talkLine(m, "t-poss", TALK.poss, { T: m.t[s].short, O: m.t[s === "H" ? "A" : "H"].short }); }
  if (diff !== 0 && m.period >= 2 && m.r() < 0.5) { const s = diff < 0 ? "H" : "A"; return talkLine(m, "t-behind", TALK.behind, { T: m.t[s].short }); }
  // 選手の紹介（1人1回）
  // いいプレーをした選手だけ
  const good = B.map((b) => (b.kind === "dribble" && b.ok) || b.kind === "shot" || (b.kind === "long" && b.ok) ? b.p : (b.kind === "thru" && b.ok) || (b.kind === "pass" && !b.fail && b.z2 >= 3) ? b.q : b.kind === "pass" && b.fail ? b.d : null);
  const cand = good.filter((p) => p && !m.introduced[p.side + p.id] && roleOf(p) !== "GK");
  for (const p of cand) {
    const c = { p, age: p.age, h: p.height, pos: pos(p), sp: p.specials[0] ? D.SPECIAL[p.specials[0]].name : null };
    let ln = null;
    if (c.sp) ln = talkLine(m, "t-isp", TALK.introSp, c);
    else if (p.height >= 186 && p.stats.hed >= 65) ln = talkLine(m, "t-it", TALK.introTall, c);
    else if (p.stats.spd >= 72) ln = talkLine(m, "t-if", TALK.introFast, c);
    else if (p.form >= 2) ln = talkLine(m, "t-form", TALK.form, c);
    if (ln) { m.introduced[p.side + p.id] = true; return ln; }
  }
  return null;
}

/* ===== 試合のふり返り（スポーツ新聞の記事。問59） ===== */
export function summary(m) {
  const H = m.t.H, A = m.t.A;
  const W = m.t[m.winner], L = m.t[m.winner === "H" ? "A" : "H"];
  const goals = m.events.filter((e) => e.type === "goal");
  const nm = (e) => m.t[e.side].byId[e.pid]?.sei ?? "";
  const how = (e) => (e.kind === "head" ? "のヘディング" : e.kind === "pk" ? "のPK" : e.kind === "fk" ? "の直接フリーキック" : e.kind === "long" ? "のミドルシュート" : "");
  const when = (e, prev) => {
    const half = e.period === 1 ? "前半" : e.period === 2 ? "後半" : e.period === 3 ? "延長前半" : "延長後半";
    return !prev || prev.period !== e.period ? `${half}${e.minText}` : e.minText;
  };
  const out = [];
  const pk = m.period === 5;
  if (pk) out.push(`${H.name}と${A.name}の一戦は${H.score}-${A.score}のまま決着がつかず、PK戦を${W.pk}-${L.pk}で制した${W.name}が勝った。`);
  else if (m.period >= 3) out.push(`${W.name}が延長戦の末、${W.score}-${L.score}で${L.name}を下した。`);
  else if (W.score - L.score >= 3) out.push(`${W.name}が${W.score}-${L.score}で${L.name}に大勝した。`);
  else if (goals.length && goals[0].side !== m.winner) out.push(`${W.name}が${W.score}-${L.score}で${L.name}に逆転勝ちした。`);
  else out.push(`${W.name}が${W.score}-${L.score}で${L.name}を下した。`);
  // 点の入った順に
  if (!goals.length) out.push("90分を通して、どちらもゴールを割れなかった。");
  const sc = { H: 0, A: 0 };
  let prev = null;
  const parts = [];
  goals.forEach((e, k) => {
    sc[e.side]++;
    const me = sc[e.side], op = sc[e.side === "H" ? "A" : "H"];
    const t = m.t[e.side].short;
    const w = when(e, prev);
    const g = `${nm(e)}${how(e) || "のゴール"}`;
    const same = prev && prev.side === e.side;
    const tg = same ? "" : `${t}が`;
    const lastWin = k === goals.length - 1 && e.side === m.winner && me - op >= 2 && !pk;
    let s;
    if (me + op === 1) s = [`${w}、${t}は${g}で先制`, "し", "した"];
    else if (me === op) s = [same ? `${w}には${g}で追いつ` : `${t}も${w}に${g}で追いつ`, "き", "いた"];
    else if (me === op + 1) s = [`${w}に${tg}${g}で勝ち越`, "し", "した"];
    else if (me > op && lastWin) s = [`${w}には${g}でとどめを刺`, "し", "した"];
    else if (me > op) s = [`${w}には${tg}${g}で追加点を挙げ`, "", "た"];
    else s = [`${same ? "" : t + "は"}${w}に${g}で1点を返`, "し", "した"];
    parts.push(s);
    prev = e;
  });
  for (let k = 0; k < parts.length; k += 2) {
    const [a, b] = [parts[k], parts[k + 1]];
    out.push(b ? `${a[0]}${a[1]}、${b[0]}${b[2]}。` : `${a[0]}${a[2]}。`);
  }
  // 試合を決めたこと
  const subGoal = goals.find((e) => e.side === m.winner && (m.t[e.side].byId[e.pid]?.inAt ?? 0) > 0);
  const red = [H, A].find((t) => t.st.red > 0);
  const gkSaves = L.st.saves >= 5 ? L : W.st.saves >= 5 ? W : null;
  const ph = Math.round((H.st.poss / Math.max(1, H.st.poss + A.st.poss)) * 100);
  if (subGoal) out.push(`途中から入った${nm(subGoal)}がゴールを決め、交代が当たった。`);
  else if (red) out.push(`${red.short}は退場者を出し、1人少ない時間が響いた。`);
  else if (gkSaves) { const gk = gkSaves.players.find((p) => p.onPitch && roleOf(p) === "GK") || gkSaves.players.find((p) => p.played && p.pos === "GK"); if (gk) out.push(`${gkSaves.short}のキーパー${gk.sei}は${gkSaves.st.saves}本のシュートを止めた。`); }
  else if (Math.abs(ph - 50) >= 7) { const more = ph > 50 ? H : A, pct = Math.max(ph, 100 - ph); out.push(more === W ? `${more.short}はボールを${pct}%持ち、試合の主導権を握った。` : `${more.short}はボールを${pct}%持ったが、決めきれなかった。`); }
  return out;
}

/* テスト用 */
export const PHRASES = T;
export const TALKS = TALK;
