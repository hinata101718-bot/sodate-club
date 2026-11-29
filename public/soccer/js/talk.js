/* サッカーゲーム：実況の文を作る。sim.js が返した「起きたこと」を、テレビの実況風の文にする。
   決まり（問37〜問43・問50）
   - ふだんのパス回しは落ち着いて、チャンスとピンチで「！」、ゴールでいちばん大きく
   - 選手は名字だけ。名前の前にチームの色の丸をつける（画面側）
   - 時間は場面ごとに書かない（画面の上で見る）
   - 同じ文を続けて使わない */
import * as D from "./data.js";

/* 文の中の {p} などを、選手の印つきの部品に分ける */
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
/* 同じ言い回しを続けない */
function choose(m, key, list) {
  const rec = (m.recent[key] = m.recent[key] || []);
  const free = list.map((_, i) => i).filter((i) => !rec.includes(i));
  const pool = free.length ? free : list.map((_, i) => i);
  const i = pool[Math.floor(m.r() * pool.length)];
  rec.push(i);
  if (rec.length > Math.min(5, list.length - 1)) rec.shift();
  return list[i];
}

const ZW = ["自陣のゴール前", "自陣", "中盤", "相手陣内", "ゴール前"];
const sideWord = (p) => { const x = p && p.slot ? Number(p.slot.split(":")[1]) : 2; return x <= 0 ? "左" : x >= 4 ? "右" : x === 1 ? "左寄り" : x === 3 ? "右寄り" : "中央"; };
const wingWord = (p) => { const x = p && p.slot ? Number(p.slot.split(":")[1]) : 2; return x <= 1 ? "左" : x >= 3 ? "右" : "中央"; };

/* ===== 文の表 ===== */
const T = {
  kickoffGoal: [
    "{T}のキックオフで再開。{p}がまず後ろへ下げる。",
    "取り返したい{T}、{p}から再び動き出す。",
    "{T}ボールで試合再開。{p}が中盤へつなぐ。",
    "センターサークルから{T}が再開。{p}が軽く前へ出して、すぐに下げる。",
    "追う{T}のキックオフ。{p}から。",
    "{T}、気持ちを切りかえて再開。{p}がボールを持つ。",
    "再開は{T}ボール。{p}が落ち着いて後ろへ。",
    "{T}が{p}のキックオフから、もう一度攻めを組み立てる。",
  ],
  kickoff: [
    "{T}ボールでキックオフ。{p}が後ろへ下げる。",
    "{T}のキックオフ。{p}から始まる。",
    "センターサークルから{T}。{p}がまず味方へ預ける。",
    "{T}ボールで始まる。{p}が中盤へつなぐ。",
    "{T}のキックオフで始まる。{p}が左へはたく。",
    "{p}がちょんと出して、{T}の攻めが始まる。",
    "{T}ボール。{p}から後ろへ下げて、ゆっくり組み立てる。",
    "{T}が{p}のキックオフから。",
  ],
  goalkick: [
    "{T}のゴールキック。{p}が前線へ大きく蹴る。",
    "ゴールキックは{p}。近くの味方に短く出す。",
    "{T}、{p}のゴールキックから組み立てる。",
    "{p}がボールを置いて、ゆっくりと蹴る。",
    "{T}ボールのゴールキック。{p}は短くつなぐ。",
    "{p}のゴールキックから、{T}が攻めに出る。",
    "ゴールキック。{p}がサイドへ蹴り分ける。",
    "{T}は{p}のゴールキックから。",
  ],
  gkhold: [
    "{p}がボールを持って、味方の位置を見る。",
    "キーパー{p}から{T}の攻め。",
    "{p}、すぐに投げて前へ。",
    "{T}は{p}から落ち着いてつなぐ。",
    "{p}が時間をかけずに味方へ渡す。",
    "{p}からのボール。{T}が攻めに出る。",
    "{p}がサイドバックへ転がす。",
    "{p}、前を見て大きく蹴った。",
  ],
  throw: [
    "{T}のスローイン。{p}が投げる。",
    "{Z}で{T}のスローイン。{p}から。",
    "スローインは{T}。{p}が近くの味方へ。",
    "{p}がタッチラインからボールを入れる。",
    "{T}ボールのスローイン。{p}が素早く投げ入れる。",
    "{p}のスローインで再開。",
    "{T}、{Z}でのスローイン。{p}が投げる。",
    "タッチラインの外へ出て、{T}ボール。{p}が投げる。",
  ],
  counter: [
    "奪った{T}、カウンター！ {p}が前を向く！",
    "{T}、一気に攻める！ {p}が持ち上がる！",
    "ここから{T}のカウンター！ {p}が走る！",
    "{p}、奪ってすぐ前へ！ {T}が速い！",
    "{T}が攻めに転じる！ {p}がスピードに乗る！",
    "カウンターのチャンス、{T}！ {p}がドリブルで運ぶ！",
    "{T}、数的有利！ {p}が前へ！",
    "{p}が持ち出す！ {T}、ひっくり返した！",
  ],
  win: [
    "{T}がボールを取り返した。{p}が持つ。",
    "{p}が拾って、{T}ボールに。",
    "{T}、{Z}で{p}がボールを持つ。",
    "ボールは{T}へ。{p}が落ち着かせる。",
    "{p}がこぼれ球を拾った。今度は{T}の攻め。",
    "{T}ボール。{p}が前を見る。",
    "{p}がしっかり収めて、{T}が攻めに移る。",
    "攻守が入れかわって{T}。{p}から。",
    "{T}が{Z}で取り返す。{p}がボールを持つ。",
  ],
  restart: [
    "{T}のフリーキック。{p}が素早く始める。",
    "{Z}で{T}のフリーキック。{p}が近くへ出す。",
    "{p}がボールを置いて、すぐに再開。",
    "{T}ボールのフリーキック。{p}から。",
    "フリーキックは{T}。{p}が後ろへ下げて組み立てなおす。",
    "{T}、{p}のフリーキックで再開。",
    "{p}がフリーキックを蹴る。{T}が攻めに出る。",
    "ここは{T}ボール。{p}が素早くつなぐ。",
  ],
  passFwd1: [
    "{p}から{q}へ。{T}が後ろからつなぐ。",
    "{p}が{q}に預ける。",
    "{T}は最終ラインでボールを回す。{p}から{q}。",
    "{p}、近くの{q}へ。",
    "{p}が持ち出して、{q}へ渡す。",
    "{T}、後ろからゆっくり。{p}から{q}へ。",
    "{q}が下がって受ける。出したのは{p}。",
    "{p}が顔を上げて、{q}へ。",
  ],
  passFwd2: [
    "{p}から中盤の{q}へ縦パス。",
    "{q}が受けて前を向く。出したのは{p}。",
    "{p}、くさびのパスを{q}へ。",
    "{T}が中盤まで運ぶ。{p}から{q}。",
    "{p}が{q}へつける。{q}は落ち着いている。",
    "{p}から{q}。{T}が少しずつ前へ。",
    "{q}が中盤でボールを受ける。",
    "{p}の縦パス、{q}がしっかり収めた。",
  ],
  passFwd3: [
    "{p}から{q}へ！ {T}が相手陣内に入った。",
    "{p}のパスを、{q}が相手陣内で受ける。",
    "{p}、前の{q}へ通した！",
    "{T}、{p}から{q}へ。ゴールに近づいてきた。",
    "{p}が{wing}の{q}へ展開！",
    "{q}が受けた。{T}が押しこんでいく。",
    "{p}のパスが{q}に通る。相手陣内へ。",
    "{p}から{q}へつながった！ {T}の攻め。",
  ],
  passSide: [
    "{T}は{Z}でボールを動かす。{p}から{q}。",
    "{p}と{q}でパスを回す。",
    "{p}、横の{q}へ。",
    "{p}は無理をせず{q}へ。",
    "{T}、{Z}でじっくり。{p}から{q}。",
    "{p}から{q}へ。{T}はすき間をうかがう。",
    "{q}が受けて、もう一度前を見る。",
    "{p}が反対サイドの{q}へ大きく振る。",
  ],
  passBack: [
    "{p}は無理をせず、{q}へ戻す。",
    "前が詰まって、{p}は後ろの{q}へ。",
    "{p}から{q}へ下げる。{T}、組み立てなおし。",
    "{q}まで戻して、{T}はやり直す。",
    "{p}がいったん{q}へ戻した。",
    "{T}、焦らない。{p}から{q}へ。",
    "{p}、後ろの{q}へ。{T}はボールを大事にする。",
    "ここは{q}まで下げる。出したのは{p}。",
  ],
  passSquare: [
    "{p}が中へ折り返す！ {q}が待っている！",
    "{p}から{q}へ横パス！",
    "{p}、ゴール前で{q}へ落とした！",
    "{p}が引きつけて、{q}へ！",
    "{p}、中を見て{q}へ！",
    "{p}がマイナスのボール！ {q}が走りこむ！",
    "{p}、ためて、ためて……{q}へ！",
    "{p}が横へ出す！ {q}の前があいた！",
  ],
  passFail: [
    "{p}のパス……{d}が読んでいた！ カット！",
    "{p}から{q}へ、と思ったら{d}が足を出した！",
    "{p}のパスは{d}に引っかかる。",
    "{q}へのパスを{d}がカット。",
    "{p}、パスが少しずれた。{d}が拾う。",
    "{d}がうまく間に入った。{p}のパスは通らない。",
    "{p}のパスを{d}が奪う。",
    "{d}がパスコースをふさいでいた。{p}のパスはカットされる。",
  ],
  passOut: [
    "{p}のパスが長すぎて、タッチラインを割る。",
    "{p}から{q}へ……合わない。ボールは外へ。",
    "{q}が追いつけず、ボールはラインの外へ。",
    "{p}のパス、少し強かった。ボールは外へ出る。",
    "{p}のパスはだれにも合わず、外へ出た。",
    "{p}と{q}の息が合わない。ボールはタッチラインの外。",
    "{p}のパスが流れて、相手ボールのスローインに。",
    "{q}へのパス、わずかに届かずラインを割る。",
  ],
  longOk: [
    "{p}が前線へ大きく蹴る！ {q}が{d}との競り合いに勝った！",
    "{p}のロングボール！ {q}が胸で収める！",
    "{p}から一気に前へ！ {q}が{d}に競り勝つ！",
    "{p}が大きく蹴った！ {q}が落下点に入って、マイボールに！",
    "{p}のロングボールに{q}が反応！ {d}より先に触った！",
    "前線へ長いボール。{q}が{d}を背負って収める！",
    "{p}から対角線のロングボール！ {q}がトラップ！",
    "{p}のロングボール、{q}がうまく体を入れて収めた！",
  ],
  longFail: [
    "{p}のロングボール。{d}が頭で跳ね返す。",
    "{p}が前へ蹴るが、{d}が先に触った。",
    "{p}のロングボールは{d}に競り負ける。",
    "前線へ蹴った{p}。{d}がしっかり跳ね返した。",
    "{q}をねらった{p}のボール、{d}がカット。",
    "{p}から長いボール。{d}が落ち着いて処理する。",
    "{p}のロングボールに{q}が走るが、{d}のほうが早い。",
    "{p}が蹴ったボールは長すぎた。{d}が拾う。",
  ],
  dribbleOk: [
    "{p}、{d}をかわした！",
    "{p}が切り返して{d}を外す！",
    "{p}、スピードで{d}を置き去りに！",
    "{p}のドリブル！ {d}を抜いた！",
    "{p}が{d}の逆を取る！",
    "{p}、{d}と1対1……抜いた！",
    "{p}が体を入れて{d}をはがした！",
    "{p}がするすると前へ。{d}はついていけない！",
  ],
  dribbleBox: [
    "{p}、ペナルティエリアに入った！",
    "{p}が{d}をかわしてエリアの中へ！",
    "{p}、ゴール前まで持ちこんだ！",
    "{p}がそのままエリアに入っていく！",
    "{p}、{d}を置き去りにしてゴール前へ！",
    "{p}がエリアの角から中へ切れこむ！",
    "{p}、ゴール前でボールを持った！",
    "{p}がスピードに乗ったままエリアへ！",
  ],
  dribbleFail: [
    "{p}のドリブル、{d}が体を入れて奪う。",
    "{p}が仕掛けるが、{d}が止めた。",
    "{d}がうまく足を伸ばして、{p}からボールを奪う。",
    "{p}、{d}に捕まった。",
    "{p}のドリブルは{d}が読んでいた。",
    "{d}がしっかり寄せて、{p}の前進を止める。",
    "{p}が抜きにかかるが、{d}が粘り強く奪い返す。",
    "{d}、{p}を止めた！ よく守った。",
  ],
  tackle: [
    "{d}がスライディングで止めた。",
    "{d}がボールを奪う。",
    "{d}が体を寄せて奪い取った。",
    "{d}がうまく足を出した。",
    "{d}が足を伸ばしてボールをつつき出す。",
    "{d}、きれいに奪った。",
    "{d}が前に出て、ボールを取りきる。",
    "{d}が粘って、ボールを奪い返す。",
  ],
  cover: [
    "抜けた！……と思ったら{d}がカバーに入った！",
    "{d}が後ろから戻って、{p}を止める！",
    "{d}の素早いカバー！ {p}は止められた。",
    "{d}が戻ってきた！ {p}の前に立ちはだかる！",
    "すかさず{d}がカバー！ {p}は止められた。",
    "{d}の読みがよかった。{p}を止める。",
    "{d}が間に合った！ ピンチを防ぐ。",
    "{d}がうまく寄せて、{p}の前進を止めた。",
  ],
  thruOk: [
    "{p}からスルーパス！ {q}が抜け出した！",
    "{p}、守りの裏へ！ {q}が走りこむ！",
    "{p}のスルーパスが通った！ {q}！",
    "{q}が裏へ抜けた！ {p}から絶妙のパス！",
    "{p}が一瞬のすきを見のがさない！ {q}へスルーパス！",
    "{p}から縦へ！ {q}が{d}の裏を取った！",
    "{p}のパスに{q}が飛び出す！",
    "{q}、抜け出した！ {p}のスルーパス！",
  ],
  thruFail: [
    "{p}が裏へ出すが、{d}がカット。",
    "{p}のスルーパスは{d}に読まれた。",
    "{q}をねらったパス、{d}が先に触る。",
    "{p}から裏へ、少し長い。{d}が処理する。",
    "{p}のスルーパス、{d}がうまくコースに入っていた。",
    "{d}が{q}より先にボールへ。{p}のパスは通らない。",
    "{p}のスルーパス、少し長い。{d}がそのまま拾う。",
    "{d}がしっかり戻って、裏へのボールを処理した。",
  ],
  offside: [
    "{p}からスルーパス、{q}が抜け出す……オフサイド！ 旗が上がった。",
    "{q}が裏へ抜けたが、ここはオフサイドの判定。",
    "{p}のパスに{q}が飛び出す……旗が上がっている。オフサイド。",
    "{q}、飛び出すのが少し早かった。オフサイド。",
    "{p}から{q}へ。でもオフサイド。{T}のチャンスは消えた。",
    "{q}が飛び出した……しかし旗が上がる。オフサイド。",
    "{p}のパスに{q}が反応。ただ、ラインを越えていた。オフサイド。",
    "副審の旗が上がっている。{q}のオフサイド。",
  ],
  cross: [
    "{p}が{wing}からクロス！",
    "{p}、{wing}サイドからクロスを上げる！",
    "{p}がえぐって、クロス！",
    "{wing}の{p}、ゴール前へ！",
    "{p}が早めのクロス！",
    "{p}、ゴール前へ送った！",
    "{p}がクロスを入れる！ 中には{q}！",
    "{p}から高いボール！",
  ],
  crossSet: [
    "{p}が蹴った！",
    "{p}のボールがゴール前へ！",
    "{p}が蹴る！ 中で競り合う！",
    "{p}から鋭いボール！",
    "{p}、ゴール前へ蹴りこむ！",
    "{p}が高いボールを入れた！",
    "{p}がゴール前へふわりと上げる！",
    "{p}が速いボールを入れる！",
  ],
  crossBlocked: [
    "{p}のクロスは{d}に当たる。",
    "{p}がクロスを上げるが、{d}がブロック。",
    "{d}が{p}のクロスをはね返した。",
    "{p}、クロスを上げられない。{d}がしっかり寄せている。",
    "{p}のクロス、{d}の足に当たった。",
    "{p}のクロスは{d}が体で止める。",
    "{d}がクロスのコースに立っていた。",
    "{p}のクロス、{d}がブロックした。",
  ],
  gkclaim: [
    "{gk}が飛び出してキャッチ。",
    "{gk}が前に出て、しっかりつかむ。",
    "ここは{gk}。高いところでキャッチ。",
    "{gk}が出てきて、ボールを押さえた。",
    "{gk}、落ち着いてキャッチ。",
    "{gk}が高い位置でボールをつかんだ。",
    "{gk}がジャンプしてキャッチ。危なげない。",
    "{gk}が前に出て処理する。",
  ],
  gkpunch: [
    "{gk}がパンチで弾き出す。",
    "{gk}、こぶしで遠くへ！",
    "{gk}が飛び出してパンチング！",
    "{gk}がパンチ！ ボールはエリアの外へ。",
    "{gk}、両手のこぶしではじき返す。",
    "{gk}が人の間から手を伸ばしてパンチング。",
    "{gk}がこぶしで大きく弾いた。",
    "{gk}、迷わず出てパンチ！",
  ],
  headclear: [
    "{d}が頭で跳ね返す。",
    "{d}が{q}より先に触った。クリア。",
    "{d}が競り勝って、大きく跳ね返した。",
    "中で{d}が跳ね返す。{q}は合わせられない。",
    "{d}、高い打点でクリア。",
    "{q}と{d}の競り合い、{d}が勝った。",
    "{d}が{q}をおさえて、頭で跳ね返した。",
    "{d}が先に頭で触って、ボールはエリアの外へ。",
  ],
  cornerWon: [
    "{T}がコーナーキックを得た。",
    "ボールはラインを割って、{T}のコーナーキック。",
    "{T}、コーナーキックのチャンス。",
    "ここはコーナーキック、{T}。",
    "{T}、コーナーキックを得る。",
    "{T}のコーナーキック。ゴール前に人が集まる。",
    "コーナーキックになった。{T}のチャンス。",
    "ボールはゴールラインを割った。{T}のコーナーキック。",
  ],
  corner: [
    "キッカーは{p}。",
    "{p}がコーナーへ向かう。",
    "{p}がボールを置く。ゴール前には大きな選手が集まる。",
    "{p}が手を上げて合図。",
    "{p}がコーナーアークにボールを置く。",
    "コーナーキックは{p}が蹴る。",
    "{p}がゴール前の味方を見る。",
    "{p}が助走をとる。",
  ],
  clear: [
    "{d}が大きくクリア。",
    "{d}が前へ蹴り出す。",
    "{d}がなんとか跳ね返した。",
    "{d}が大きく蹴って、ピンチをしのぐ。",
    "{d}がとにかく前へ蹴り出す。",
    "{d}、大きく蹴ってピンチを脱した。",
    "{d}が体を投げ出してクリア。",
    "{d}がヘディングでクリア。",
  ],
  clearOut: [
    "{d}がタッチラインの外へ蹴り出す。",
    "{d}、無理をせず外へ出した。",
    "{d}がサイドへ蹴り出して、いったん切る。",
    "{d}がボールをタッチラインの外へ。",
    "{d}、ボールを外へ出して一度落ち着かせる。",
    "{d}が蹴り出して、プレーを切る。",
    "{d}がスタンドへ蹴り出した。",
    "{d}がしっかり外へ出す。",
  ],
  foul: [
    "{p}が倒された！ {d}のファウル。",
    "{d}が{p}を倒してしまう。笛が鳴る。",
    "{p}、{d}に後ろから当たられた。ファウル。",
    "{d}の足が{p}にかかった。ファウル。",
    "{p}が{d}に引っ張られて倒れる。ファウル。",
    "ここは{d}のファウル。{p}が倒れた。",
    "{d}、遅れて当たってしまった。{p}が倒れる。",
    "笛！ {d}が{p}を止めにいって、ファウル。",
  ],
  foulBox: [
    "エリアの中で{p}が倒れた！ 笛が鳴る！ PKだ！",
    "{d}が{p}を倒した！ 主審がペナルティスポットを指さす！",
    "エリアの中！ {p}が{d}に倒された！ PK！",
    "{p}が倒れて……笛！ {T}にPK！",
    "{d}の足が{p}にかかった！ エリアの中だ！ PK！",
    "{p}が倒れた！ 主審の笛！ PKの判定！",
    "{p}が{d}と接触して倒れる！ PKだ！",
    "エリアの中で{d}がつかんでしまった！ PK！",
  ],
  yellow: [
    "{p}にイエローカード。",
    "主審がイエローカードを出す。{p}。",
    "{p}はイエローカードをもらった。",
    "ここで{p}にイエロー。",
    "{p}、イエローカード。",
    "主審は迷わずイエロー。{p}。",
    "{p}に警告。これで次は気をつけないといけない。",
    "{p}にイエローカードが出た。",
  ],
  second: [
    "{p}に2枚目のイエロー！ 退場！",
    "{p}、これで2枚目！ レッドカードで退場！",
    "2枚目のイエロー！ {p}がピッチを去る！",
  ],
  red: [
    "一発レッド！ {p}が退場！",
    "レッドカード！ {p}、退場！",
    "主審が赤いカードを出した！ {p}が退場！",
  ],
  injury: [
    "{p}が倒れたまま起き上がれない。プレーが止まる。",
    "{p}が足を押さえている。ケガをしたようだ。",
    "{p}、痛そうだ。スタッフがピッチに入る。",
    "{p}が座りこんでしまった。続けられるだろうか。",
  ],
  fkDirect: [
    "{p}が直接ねらえる位置。",
    "フリーキック、{p}がボールを置く。直接ねらえる距離だ。",
    "{p}の前には壁。ゴールまでは20メートルほど。",
    "これは直接いける位置。キッカーは{p}。",
  ],
  fkCross: [
    "{p}がフリーキックをゴール前へ蹴りこむ。",
    "フリーキック、{p}が中へ入れる。",
    "{p}のフリーキック。ゴール前に人が集まる。",
  ],
  pk: [
    "PK！ キッカーは{p}。",
    "{p}がボールを置く。キーパーと向かい合う。",
    "PKのキッカーは{p}。",
  ],
  shotLong: [
    "{p}、遠くから打った！",
    "{p}がミドルシュート！",
    "{p}、思い切って打った！",
    "距離はあるが、{p}が足を振った！",
    "{p}のロングシュート！",
    "{p}、ゴールが見えた！ 打った！",
    "{p}、ペナルティエリアの外から！",
    "{p}が遠目から足を振った！",
  ],
  shotBox: [
    "{p}、シュート！",
    "{p}が打った！",
    "{p}、右足を振り抜く！",
    "{p}、ゴールをねらう！",
    "{p}がシュート！",
    "{p}、反転してシュート！",
    "{p}、迷わず打った！",
    "{p}がエリアの中からシュート！",
  ],
  shotClose: [
    "{p}、ゴール前からシュート！",
    "{p}が合わせた！",
    "{p}、至近距離から！",
    "{p}が押しこみにいく！",
    "{p}、目の前のボールを打つ！",
    "{p}、ゴールの前で合わせる！",
    "{p}がワンタッチでシュート！",
    "{p}、ゴール前でフリー！ 打った！",
  ],
  shotOneone: [
    "{p}、キーパーと1対1！ 打った！",
    "{p}、抜け出した！ キーパーと向かい合う！ シュート！",
    "{p}、独走！ そのまま打った！",
    "{p}、落ち着いて……シュート！",
    "{p}、キーパーをよく見て……打った！",
    "{p}が独走！ キーパーと1対1！",
    "{p}が抜けた！ あとはキーパーだけ！",
    "{p}、キーパーとの1対1！ シュート！",
  ],
  shotHead: [
    "{p}、頭で合わせた！",
    "{p}のヘディング！",
    "{p}が飛びこんだ！ ヘディング！",
    "{p}、高い！ ヘディングシュート！",
    "{p}、ドンピシャのヘディング！",
    "{p}が頭でたたきつける！",
    "{p}が競り勝って、ヘディング！",
    "{p}が飛びこんで頭で合わせた！",
  ],
  shotFk: [
    "{p}が蹴った！ 壁の上を越えて——",
    "{p}、直接ねらった！",
    "{p}のフリーキック！ ゴールへ向かう！",
    "{p}が蹴った！ 鋭く曲がる！",
    "{p}が壁の横をねらった！",
  ],
  shotPk: [
    "{p}、助走から……蹴った！",
    "{p}が蹴る！",
    "{p}、ゆっくり助走して……",
  ],
  shotRebound: [
    "{p}がもう一度打つ！",
    "{p}、こぼれ球に詰めた！",
    "{p}、押しこみにいく！",
    "{p}が素早く打つ！",
    "{p}、もう一度シュート！",
  ],
  blocked: [
    "{d}が体でブロック！",
    "{d}が足に当てた！",
    "{d}が体を投げ出して止めた！",
    "シュートは{d}に当たる！",
    "{d}がコースに入っていた！",
    "{d}が体を張った！",
    "{d}がシュートの前に飛びこむ！",
    "{d}が足を伸ばしてはね返した！",
  ],
  saveHold: [
    "{gk}がキャッチ！",
    "{gk}、正面でしっかり止めた。",
    "{gk}が横っ飛びでつかんだ！",
    "{gk}ががっちり押さえる。",
    "キーパー{gk}の正面。",
    "{gk}が冷静にキャッチ。",
    "{gk}ががっちりつかむ。",
    "{gk}、落ち着いて押さえた。",
  ],
  saveParry: [
    "{gk}が弾いた！",
    "{gk}、片手で弾き出す！",
    "{gk}がなんとか止めた！ ボールはこぼれる！",
    "{gk}、ファインセーブ！",
    "{gk}が指先で触った！",
    "{gk}がはじき出す！",
    "{gk}、手に当てた！",
    "{gk}が反応した！ ボールは前にこぼれる！",
  ],
  saveSuper: [
    "{gk}、スーパーセーブ！ よく止めた！",
    "止めた！ {gk}！ 信じられないセーブ！",
    "{gk}が飛んだ！ かき出した！",
  ],
  savePk: [
    "{gk}が止めた！ PKを止めた！",
    "{gk}、読んでいた！ PKストップ！",
  ],
  rebound: [
    "こぼれ球！ {p}が詰めている！",
    "ボールがこぼれた！ {p}！",
    "こぼれたところに{p}！",
    "こぼれ球に{p}が反応した！",
    "{p}がこぼれ球に詰める！",
    "はじいたボールの先に{p}！",
    "{p}が拾った！ もう一度！",
    "こぼれた！ {p}が走りこむ！",
  ],
  miss: [
    "枠の外！",
    "わずかに外れた。",
    "ゴールの上へ。",
    "惜しい！ 枠をそれた。",
    "ボールはゴールの横へ。",
    "ふかしてしまった。",
    "コースが甘かった。外れる。",
    "ゴールの左へそれていく。",
  ],
  missPk: [
    "外した！ ボールはゴールの外へ！",
    "上に外した！ {p}、頭を抱える！",
  ],
  post: [
    "ポスト！ 惜しい！",
    "バーに当たった！ 入らない！",
    "ポストに嫌われた！",
  ],
  goalBig: ["ゴール！！", "入ったー！！", "決まったー！！", "ゴーーール！！"],
  goal: [
    "{p}が決めた！ {T}！",
    "{p}！ ネットを揺らした！",
    "{p}のゴール！ {T}が喜びを爆発させる！",
    "{p}、やった！ {T}のゴール！",
    "{p}が決めた！ スタンドが揺れる！",
    "{p}、ゴール！ {T}に大きな1点！",
    "{p}のシュートがネットに突き刺さる！",
    "{p}が決めた！ {T}がガッツポーズ！",
  ],
  assist: [
    "アシストは{a}。",
    "{a}からのボールだった。",
    "{a}のパスが生きた。",
  ],
  varGoal: [
    "ちょっと待ってください……VARが確かめている。",
    "主審が耳に手を当てる。VARで確かめている。",
  ],
  varCancel: [
    "オフサイドの判定！ ゴールは取り消し！",
    "ゴールは認められない！ その前にファウルがあった！",
  ],
  varOk: [
    "ゴールは認められた！",
    "問題なし！ ゴールが認められた！",
  ],
  varPk: ["VARで確かめている……"],
  varPkCancel: ["PKは取り消し！ 判定がくつがえった。"],
  varPkOk: ["判定は変わらず。PKだ。"],
  added: [
    "アディショナルタイムは{n}分。",
    "{n}分のアディショナルタイムが表示された。",
  ],
  sub: [
    "{T}は選手交代。{o}に代わって{i}が入る。",
    "{T}、交代。{o}が下がって{i}。",
    "{i}がピッチへ。{o}と代わる。{T}の交代。",
    "{T}が動いた。{o}を下げて{i}を入れる。",
    "{T}の交代。{o}がベンチへ下がり、{i}が入る。",
    "{i}がピッチに入る。下がるのは{o}。",
    "{T}は{o}に代えて{i}。",
    "交代で{i}が登場。{o}は拍手を受けて下がる。",
  ],
  tacticChange: [
    "{T}の監督が身ぶりで指示を出す。「{name}」に切りかえたようだ。",
    "{T}、戦い方を変えてきた。「{name}」。",
  ],
};

/* ===== 解説（です・ます。3〜4場面に1回くらい） ===== */
const TALK = {
  goal: [
    "いまのは{a}のボールがよかったですね。",
    "{p}、落ち着いていました。",
    "これは大きな1点です。",
    "ゴール前での動き出しが見事でした。",
    "守る側は、一瞬だけ{p}をはなしてしまいましたね。",
    "このゴールで試合が動きます。",
    "{p}らしい、思い切りのいいシュートでした。",
    "チーム全体で取ったゴールですね。",
  ],
  goalHead: ["高さで勝ちましたね。", "あの高さは止められません。", "ヘディングの強さが出ました。"],
  goalSet: ["セットプレーはやはり大事ですね。", "練習してきた形かもしれません。"],
  poss: [
    "{T}がボールを持つ時間が長くなってきました。",
    "{T}は焦らずに回していますね。",
    "{O}は守る時間が続いています。我慢のしどころです。",
    "{T}が試合を落ち着かせています。",
  ],
  tired: [
    "{p}、少し足が重くなってきましたね。",
    "{p}は疲れが見えます。交代もあるかもしれません。",
    "このあたりで足が止まる選手が出てきます。",
  ],
  close: [
    "1点差。最後まで何が起きるかわかりません。",
    "残り時間が少なくなってきました。",
    "ここからは1つのミスが命取りです。",
    "どちらにも勝つチャンスがあります。",
  ],
  draw: [
    "まだ点が入りませんね。どちらが先に取るか。",
    "落ち着いた立ち上がりです。",
    "お互いに慎重ですね。",
    "{T}のほうが少し押しているように見えます。",
  ],
  lead: [
    "{T}は追いつきたいところです。",
    "{O}は、このまま試合を進めたいですね。",
    "{T}はもう少し前へ出たいですね。",
  ],
  red: ["1人少なくなるのは大きいです。", "ここからは守り方が変わってきます。"],
  general: [
    "{p}のポジショニングがいいですね。",
    "中盤の争いが激しくなってきました。",
    "サイドの攻防がカギになりそうです。",
    "守備の切りかえが早いですね。",
    "{p}は今日、よく走っています。",
    "ボールを失ったあとの戻りが速いです。",
  ],
};

/* ===== 起きたことを文にする ===== */
export function sceneLines(m, sc) {
  const lines = [];
  const name = (side) => (side ? m.t[side].short : "");
  const add = (cls, side, tpl, ctx) => lines.push({ cls, side, segs: parse(tpl, ctx) });
  const t = (key, ctx, side, cls = "play") => add(cls, side, choose(m, key, T[key]), ctx);
  for (const b of sc.beats) {
    const side = b.p ? b.p.side : b.side ?? sc.side;
    const ctx = { ...b, T: name(side), O: side ? name(side === "H" ? "A" : "H") : "", Z: ZW[b.z ?? 2] ?? "", wing: wingWord(b.kind === "pass" ? b.q : b.p) };
    switch (b.kind) {
      case "periodStart": {
        const H = m.t.H, A = m.t.A;
        const words = {
          1: [`キックオフ！ ${H.name}対${A.name}、試合が始まった！`, `さあ、キックオフ！ ${H.name}と${A.name}の一戦が始まる！`],
          2: [`後半キックオフ！ ${m.t[b.side].name}ボールで始まる。`, `後半が始まった！ ${m.t[b.side].short}のキックオフ。`],
          3: ["延長戦、前半が始まる！ 15分ずつの延長。", "延長戦に入った！ まだ勝負はついていない！"],
          4: ["延長戦、後半キックオフ。泣いても笑っても最後の15分！", "延長戦の後半が始まった。"],
        }[b.period];
        lines.push({ cls: "info", side: null, segs: [words[Math.floor(m.r() * words.length)]] });
        if (b.period === 1) lines.push({ cls: "talk", side: null, segs: [choose(m, "intro", [`${H.name}は「${D.TACTICS[H.tactic].name}」、${A.name}は「${D.TACTICS[A.tactic].name}」で入ります。`, `${A.name}は${D.FORMATIONS[A.formation] ? A.formation : ""}の形ですね。${H.name}は${H.formation}です。`, "どんな試合になるか、楽しみです。"])] });
        break;
      }
      case "periodEnd": {
        const H = m.t.H, A = m.t.A;
        const sc2 = `${H.short} ${H.score}-${A.score} ${A.short}`;
        if (b.period === 1) lines.push({ cls: "info", side: null, segs: [`ここで前半終了の笛。${sc2}。`] });
        else if (b.toPk) lines.push({ cls: "info", side: null, segs: [`延長戦も終わって${sc2}。勝負はPK戦へ！`] });
        else if (b.toEt) lines.push({ cls: "info", side: null, segs: [`90分が終わって${sc2}。試合は延長戦へ！`] });
        else lines.push({ cls: "info", side: null, segs: [`延長前半が終わった。${sc2}。`] });
        break;
      }
      case "fullTime": {
        const H = m.t.H, A = m.t.A;
        const w = H.score > A.score ? H : A;
        lines.push({ cls: "info", side: null, segs: [`試合終了！ ${H.short} ${H.score}-${A.score} ${A.short}。${w.name}の勝利！`] });
        break;
      }
      case "kickoff": t(b.after === "goal" ? "kickoffGoal" : "kickoff", ctx, side); break;
      case "goalkick": t("goalkick", ctx, side); break;
      case "gkhold": t("gkhold", ctx, side); break;
      case "throw": t("throw", ctx, side); break;
      case "win": t(b.counter ? "counter" : "win", ctx, side, b.counter ? "hot" : "play"); break;
      case "restart": case "start": t("restart", ctx, side); break;
      case "pass": {
        if (b.out) { t("passOut", ctx, side); break; }
        if (b.fail) { t("passFail", ctx, b.d ? b.d.side : side); break; }
        if (b.k === "square") { t("passSquare", ctx, side, "hot"); break; }
        if (b.k === "back") { t("passBack", ctx, side); break; }
        if (b.k === "side" || b.k === "short") { t("passSide", ctx, side); break; }
        t(b.z2 >= 3 ? "passFwd3" : b.z2 === 2 ? "passFwd2" : "passFwd1", ctx, side, b.z2 >= 3 ? "warm" : "play");
        break;
      }
      case "long": t(b.ok ? "longOk" : "longFail", ctx, b.ok ? side : b.d.side, b.ok ? "warm" : "play"); break;
      case "dribble":
        if (b.ok) t(b.box || b.z2 === 4 ? "dribbleBox" : "dribbleOk", ctx, side, b.box || b.z2 >= 3 ? "hot" : "warm");
        else t("dribbleFail", ctx, b.d.side);
        break;
      case "tackle": t("tackle", ctx, b.d.side); break;
      case "cover": t("cover", ctx, b.d.side, "warm"); break;
      case "thru":
        if (b.offside) t("offside", ctx, side);
        else if (b.ok) t("thruOk", ctx, side, "hot");
        else t("thruFail", ctx, b.d ? b.d.side : side);
        break;
      case "cross":
        if (b.blocked) t("crossBlocked", ctx, b.d ? b.d.side : side);
        else t(b.set ? "crossSet" : "cross", ctx, side, "hot");
        break;
      case "gkclaim": t(b.punch ? "gkpunch" : "gkclaim", ctx, b.gk.side); break;
      case "headclear": t("headclear", ctx, b.d.side); break;
      case "cornerWon": t("cornerWon", { ...ctx, T: name(b.d ? (b.d.side === "H" ? "A" : "H") : sc.side) }, b.d ? (b.d.side === "H" ? "A" : "H") : sc.side); break;
      case "corner": t("corner", ctx, side); break;
      case "clear": t(b.out ? "clearOut" : "clear", ctx, b.d.side); break;
      case "foul": t(b.box ? "foulBox" : "foul", ctx, side, b.box ? "hot" : "play"); break;
      case "card": t(b.color === "yellow" ? "yellow" : b.color === "second" ? "second" : "red", ctx, side, b.color === "yellow" ? "card" : "red"); break;
      case "injury": t("injury", ctx, side, "info"); break;
      case "fk": t(b.direct ? "fkDirect" : "fkCross", ctx, side, b.direct ? "warm" : "play"); break;
      case "pk": t("pk", ctx, side, "hot"); break;
      case "shot": {
        const key = { long: "shotLong", box: "shotBox", close: "shotClose", oneone: "shotOneone", head: "shotHead", fk: "shotFk", pk: "shotPk", rebound: "shotRebound" }[b.k] || "shotBox";
        t(key, ctx, side, "hot");
        break;
      }
      case "blocked": t("blocked", ctx, b.d.side, "warm"); break;
      case "save":
        if (b.k === "pk") t("savePk", ctx, b.gk.side, "hot");
        else t(b.sup ? "saveSuper" : b.hold ? "saveHold" : "saveParry", ctx, b.gk.side, b.sup ? "hot" : "warm");
        break;
      case "rebound": t("rebound", ctx, side, "hot"); break;
      case "miss":
        if (b.post) t("post", ctx, side, "warm");
        else if (b.k === "pk") t("missPk", ctx, side, "hot");
        else t("miss", ctx, side, "play");
        break;
      case "goalPending":
        lines.push({ cls: "goal", side, segs: [choose(m, "goalBig", T.goalBig)] });
        t("goal", ctx, side, "goal2");
        t("varGoal", ctx, null, "info");
        break;
      case "var":
        if (b.what === "goal") t(b.cancel ? "varCancel" : "varOk", ctx, null, "info");
        else { t("varPk", ctx, null, "info"); t(b.cancel ? "varPkCancel" : "varPkOk", ctx, null, "info"); }
        break;
      case "goal": {
        const H = m.t.H, A = m.t.A;
        const prevPending = sc.beats[sc.beats.indexOf(b) - 2]?.kind === "goalPending" || sc.beats[sc.beats.indexOf(b) - 1]?.kind === "var";
        if (!prevPending) { lines.push({ cls: "goal", side, segs: [choose(m, "goalBig", T.goalBig)] }); t("goal", ctx, side, "goal2"); }
        if (b.a) t("assist", ctx, side, "play");
        lines.push({ cls: "score", side, segs: [`${H.short} ${b.score[0]}-${b.score[1]} ${A.short}`] });
        break;
      }
      case "added": lines.push({ cls: "info", side: null, segs: parse(choose(m, "added", T.added), b) }); break;
      case "sub": add("info", b.side, choose(m, "sub", T.sub), { T: name(b.side), o: b.out, i: b.in }); break;
      case "tacticChange": add("info", b.side, choose(m, "tac", T.tacticChange), { T: name(b.side), name: D.TACTICS[b.key].name }); break;
      case "special": {
        const sp = D.SPECIAL[b.key];
        if (!sp || !b.p) break;
        lines.push({ cls: "special", side: b.p.side, segs: [`【${sp.name}】`, { p: b.p }] });
        break;
      }
      case "pkKick": {
        const res = b.res;
        const lead = `${b.n}人目、`;
        const pTxt = res === "goal" ? choose(m, "pkG", ["{p}、決めた！", "{p}、落ち着いてゴール左へ！", "{p}、キーパーの逆をついた！", "{p}、ど真ん中に決めた！"]) : res === "save" ? choose(m, "pkS", ["{gk}が止めた！", "{gk}、読み切った！ ストップ！", "{p}のキック、{gk}がはじいた！"]) : choose(m, "pkM", ["{p}、外した！", "{p}のキックはバーの上！", "{p}、ポストに当てた！ 入らない！"]);
        lines.push({ cls: res === "goal" ? "warm" : "hot", side: b.side, segs: [lead, ...parse(pTxt, b)] });
        lines.push({ cls: "score", side: null, segs: [`PK ${m.t.H.short} ${b.pk[0]}-${b.pk[1]} ${m.t.A.short}`] });
        break;
      }
      case "pkEnd": lines.push({ cls: "info", side: null, segs: [`PK戦は${b.pk[0]}-${b.pk[1]}。${m.t[b.side].name}の勝利！`] }); break;
      default: break;
    }
  }
  if (sc.talk && sc.kind === "play") { const c = commentary(m, sc); if (c) lines.push(c); }
  return lines;
}

function commentary(m, sc) {
  const H = m.t.H, A = m.t.A;
  const g = sc.beats.find((b) => b.kind === "goal");
  const ctxBase = (side) => ({ T: m.t[side].short, O: m.t[side === "H" ? "A" : "H"].short });
  if (g) {
    const k = g.k === "head" ? "goalHead" : sc.beats.some((b) => b.kind === "corner" || b.kind === "fk") ? "goalSet" : "goal";
    const list = k === "goal" && !g.a ? TALK.goal.filter((s) => !s.includes("{a}")) : TALK[k];
    return { cls: "talk", side: null, segs: parse(choose(m, "talk-" + k, list), { p: g.p, a: g.a }) };
  }
  const r = m.r();
  const diff = H.score - A.score;
  const late = m.period >= 2 && m.minute >= 70;
  if (sc.beats.some((b) => b.kind === "card" && b.color !== "yellow")) return { cls: "talk", side: null, segs: [choose(m, "talk-red", TALK.red)] };
  if (late && Math.abs(diff) <= 1 && r < 0.5) return { cls: "talk", side: null, segs: [choose(m, "talk-close", TALK.close)] };
  if (r < 0.25) {
    const tired = [...H.players, ...A.players].filter((p) => p.onPitch && p.st < 55).sort((a, b) => a.st - b.st)[0];
    if (tired) return { cls: "talk", side: null, segs: parse(choose(m, "talk-tired", TALK.tired), { p: tired }) };
  }
  const [ph] = [H.st.poss / Math.max(1, H.st.poss + A.st.poss)];
  if (r < 0.5 && (ph > 0.58 || ph < 0.42)) { const s = ph > 0.5 ? "H" : "A"; return { cls: "talk", side: null, segs: parse(choose(m, "talk-poss", TALK.poss), ctxBase(s)) }; }
  if (diff !== 0 && r < 0.7) { const s = diff < 0 ? "H" : "A"; return { cls: "talk", side: null, segs: parse(choose(m, "talk-lead", TALK.lead), ctxBase(s)) }; }
  if (diff === 0 && r < 0.75) return { cls: "talk", side: null, segs: parse(choose(m, "talk-draw", TALK.draw), ctxBase(sc.side)) };
  const p = sc.beats.find((b) => b.p && b.p.pos !== "GK" && b.kind !== "special")?.p;
  if (!p) return null;
  return { cls: "talk", side: null, segs: parse(choose(m, "talk-gen", TALK.general), { p }) };
}

/* ===== 試合のあとのふり返り（新聞の記事のように数行） ===== */
export function summary(m) {
  const H = m.t.H, A = m.t.A;
  const w = m.t[m.winner], l = m.t[m.winner === "H" ? "A" : "H"];
  const goals = m.events.filter((e) => e.type === "goal");
  const nm = (side, id) => m.t[side].byId[id]?.sei ?? "";
  const out = [];
  const pk = m.period === 5;
  const head = pk ? `${H.name}と${A.name}の一戦は、${H.score}-${A.score}のまま延長戦でも決着がつかず、PK戦を${w.pk}-${l.pk}で制した${w.name}が勝った。`
    : m.period >= 3 ? `${w.name}が延長戦の末、${w.score}-${l.score}で${l.name}を下した。`
    : w.score - l.score >= 3 ? `${w.name}が${w.score}-${l.score}で${l.name}に大勝した。`
    : w.score - l.score === 1 ? `${w.name}が${w.score}-${l.score}の接戦を制した。`
    : `${w.name}が${w.score}-${l.score}で${l.name}に勝った。`;
  out.push(head);
  if (goals.length) {
    const first = goals[0];
    out.push(`先制は${first.minText}、${m.t[first.side].short}の${nm(first.side, first.pid)}${first.kind === "head" ? "のヘディング" : first.kind === "pk" ? "のPK" : first.kind === "fk" ? "の直接フリーキック" : ""}。`);
    const wg = goals.filter((g) => g.side === m.winner);
    const last = wg[l.score];
    if (last && last !== first && !pk) out.push(`決勝点は${last.minText}、${nm(last.side, last.pid)}だった。`);
    const multi = Object.entries(goals.reduce((a, g) => { const k = g.side + ":" + g.pid; a[k] = (a[k] || 0) + 1; return a; }, {})).find(([, n]) => n >= 2);
    if (multi) { const [s, id] = multi[0].split(":"); out.push(`${nm(s, Number(id))}は${multi[1]}点を挙げた。`); }
  } else out.push("90分を通して、どちらもゴールを割れなかった。");
  const subsScored = goals.find((g) => { const p = m.t[g.side].byId[g.pid]; return p && p.inAt > 0; });
  if (subsScored) out.push(`途中出場の${nm(subsScored.side, subsScored.pid)}がゴールを決め、交代が当たった。`);
  const reds = [H, A].filter((t) => t.st.red > 0);
  if (reds.length) out.push(`${reds.map((t) => t.short).join("と")}は退場者を出し、数的不利の時間があった。`);
  const [ph, pa] = possession(m);
  const lose = l;
  if (Math.abs(ph - pa) >= 14) { const more = ph > pa ? H : A; out.push(more === w ? `${more.short}はボールを${Math.max(ph, pa)}%持ち、試合を支配した。` : `${more.short}はボールを${Math.max(ph, pa)}%持ったが、決めきれなかった。`); }
  else if (lose.st.shots > w.st.shots) out.push(`シュートの数は${lose.short}が上回った（${lose.st.shots}本対${w.st.shots}本）。`);
  return out;
}
function possession(m) { const h = m.t.H.st.poss, a = m.t.A.st.poss; const ph = Math.round((h / Math.max(1, h + a)) * 100); return [ph, 100 - ph]; }

/* 試しに全部の言い回しの数を数える（テスト用） */
export const PHRASES = T;
export const TALKS = TALK;
