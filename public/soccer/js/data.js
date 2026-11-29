/* サッカーゲーム：決まった数字と名前の表。仕組み（sim.js）と画面（app.js）の両方から使う。 */

/* ===== 能力（問19・問23） ===== */
export const STATS = ["spd", "sht", "pas", "drb", "def", "phy", "sta", "hed", "iq", "men"];
export const STAT_NAME = { spd: "スピード", sht: "シュート", pas: "パス", drb: "ドリブル", def: "ディフェンス", phy: "フィジカル", sta: "スタミナ", hed: "ヘディング", iq: "判断力", men: "メンタル" };
export const GK_STAT_NAME = { spd: "スピード", sht: "セービング", pas: "キック", drb: "1対1", def: "飛び出し", phy: "フィジカル", sta: "スタミナ", hed: "ハイボール", iq: "判断力", men: "メンタル" };
export const statName = (pos, k) => (pos === "GK" ? GK_STAT_NAME : STAT_NAME)[k];
/* 能力の色の境目（問20） */
export const statTier = (v) => (v >= 80 ? "gold" : v >= 65 ? "good" : v >= 50 ? "mid" : "low");

/* ===== ポジション（問21） ===== */
export const POS = ["GK", "CB", "SB", "DM", "AM", "WG", "FW"];
export const POS_NAME = { GK: "キーパー", CB: "センターバック", SB: "サイドバック", DM: "守備的MF", AM: "攻撃的MF", WG: "ウイング", FW: "フォワード" };
export const POS_SHORT = { GK: "GK", CB: "CB", SB: "SB", DM: "DM", AM: "AM", WG: "WG", FW: "FW" };
/* 23人の内訳 */
export const SQUAD_MAKE = { GK: 3, CB: 4, SB: 4, DM: 3, AM: 3, WG: 3, FW: 3 };
/* ポジションごとの能力の伸び方（0.6〜1.2倍）。キーパーはキーパー用の能力 */
export const POS_PROFILE = {
  GK: { spd: 0.75, sht: 1.15, pas: 0.85, drb: 1.1, def: 1.05, phy: 1.0, sta: 0.8, hed: 1.1, iq: 1.0, men: 1.0 },
  CB: { spd: 0.85, sht: 0.6, pas: 0.85, drb: 0.65, def: 1.15, phy: 1.15, sta: 0.95, hed: 1.15, iq: 1.0, men: 1.0 },
  SB: { spd: 1.05, sht: 0.65, pas: 0.95, drb: 0.9, def: 1.05, phy: 0.95, sta: 1.12, hed: 0.8, iq: 0.95, men: 0.95 },
  DM: { spd: 0.85, sht: 0.75, pas: 1.08, drb: 0.85, def: 1.08, phy: 1.05, sta: 1.1, hed: 0.9, iq: 1.1, men: 1.0 },
  AM: { spd: 0.95, sht: 1.0, pas: 1.15, drb: 1.1, def: 0.7, phy: 0.8, sta: 1.0, hed: 0.75, iq: 1.12, men: 1.0 },
  WG: { spd: 1.18, sht: 0.95, pas: 0.95, drb: 1.15, def: 0.65, phy: 0.8, sta: 1.05, hed: 0.7, iq: 0.95, men: 0.95 },
  FW: { spd: 1.05, sht: 1.18, pas: 0.85, drb: 1.0, def: 0.6, phy: 1.05, sta: 0.95, hed: 1.08, iq: 1.0, men: 1.05 },
};
/* となりのポジション（向き不向きを作るときに使う） */
export const POS_NEAR = {
  GK: [], CB: ["SB", "DM"], SB: ["CB", "WG", "DM"], DM: ["CB", "AM"], AM: ["DM", "WG", "FW"], WG: ["SB", "AM", "FW"], FW: ["WG", "AM"],
};
/* 向き不向きの力の割合（問22） */
export const FIT_MUL = { "◎": 1.0, "○": 0.94, "△": 0.84, "×": 0.7 };

/* ===== 並び方（GKをのぞく10人の枠）。x：0左〜4右、y：0守り〜4攻め ===== */
export const FORMATIONS = {
  "4-4-2": ["SB:0", "CB:1", "CB:3", "SB:4", "WG:0", "DM:1", "DM:3", "WG:4", "FW:1", "FW:3"],
  "4-3-3": ["SB:0", "CB:1", "CB:3", "SB:4", "DM:2", "AM:1", "AM:3", "WG:0", "FW:2", "WG:4"],
  "4-2-3-1": ["SB:0", "CB:1", "CB:3", "SB:4", "DM:1", "DM:3", "WG:0", "AM:2", "WG:4", "FW:2"],
  "3-5-2": ["CB:1", "CB:2", "CB:3", "SB:0", "DM:1", "AM:2", "DM:3", "SB:4", "FW:1", "FW:3"],
  "5-4-1": ["SB:0", "CB:1", "CB:2", "CB:3", "SB:4", "WG:0", "DM:1", "DM:3", "WG:4", "FW:2"],
};
export const FORMATION_KEYS = Object.keys(FORMATIONS);
/* 並び方ごとの攻めと守りのかたむき */
export const FORMATION_TILT = { "4-4-2": { atk: 0, def: 0 }, "4-3-3": { atk: 3, def: -2 }, "4-2-3-1": { atk: 1, def: 1 }, "3-5-2": { atk: 2, def: -1 }, "5-4-1": { atk: -4, def: 4 } };

/* ===== 作戦（問7・問15） ===== */
export const TACTICS = {
  balance: { name: "バランスよく", desc: "攻めと守りを同じくらいにする", tempo: 0, atk: 0, def: 0, long: 0.12, side: 0.5, press: 0.5, tire: 1.0 },
  fast: { name: "速く攻める", desc: "奪ったら少ない手数で前へ。疲れやすい", tempo: 2, atk: 2, def: -1, long: 0.28, side: 0.45, press: 0.65, tire: 1.15 },
  pass: { name: "つないで攻める", desc: "パスをつないで崩す。ボールを持つ時間が長い", tempo: -1, atk: 1, def: 0, long: 0.05, side: 0.45, press: 0.55, tire: 1.0 },
  side: { name: "サイドから攻める", desc: "サイドを使い、クロスで点をねらう", tempo: 0, atk: 1, def: 0, long: 0.12, side: 0.8, press: 0.5, tire: 1.05 },
  guard: { name: "守りを固める", desc: "人数をかけて守り、カウンターをねらう", tempo: 1, atk: -3, def: 4, long: 0.25, side: 0.5, press: 0.3, tire: 0.9 },
};
export const TACTIC_KEYS = Object.keys(TACTICS);

/* ===== 特技（6章・問24〜問36） ===== */
export const SPECIALS = [
  { key: "fk", name: "フリーキック名人", kind: "セットプレー", desc: "直接フリーキックが決まりやすい", pos: ["AM", "WG", "FW", "DM", "SB"] },
  { key: "pkm", name: "PK職人", kind: "セットプレー", desc: "PKを外しにくい", pos: ["FW", "AM", "WG", "DM"] },
  { key: "ck", name: "コーナーの名手", kind: "セットプレー", desc: "コーナーキックから点になりやすい", pos: ["AM", "WG", "SB", "DM"] },
  { key: "throw", name: "ロングスロー", kind: "セットプレー", desc: "スローインがコーナーキックのようなチャンスになる", pos: ["SB"] },
  { key: "target", name: "セットプレーの的", kind: "セットプレー", desc: "コーナーやフリーキックで頭で合わせやすい", pos: ["CB", "FW", "DM"] },
  { key: "pkstop", name: "PKストッパー", kind: "キーパー", desc: "PKを止めやすい", pos: ["GK"] },
  { key: "super", name: "スーパーセーブ", kind: "キーパー", desc: "決まったと思ったシュートをときどき止める", pos: ["GK"] },
  { key: "feet", name: "足もとの技術", kind: "キーパー", desc: "キーパーからのパスで攻めが始まりやすい", pos: ["GK"] },
  { key: "cmd", name: "守備の司令塔", kind: "キーパー", desc: "声で守りをまとめる。いるとディフェンスが少し上がる", pos: ["GK"] },
  { key: "long", name: "ロングシュート", kind: "点を取る", desc: "遠くからのシュートが決まりやすい", pos: ["AM", "DM", "WG", "FW"] },
  { key: "oneone", name: "1対1", kind: "点を取る", desc: "キーパーと1対1になったときに決めやすい", pos: ["FW", "WG", "AM"] },
  { key: "fox", name: "ごっつぁん", kind: "点を取る", desc: "キーパーがはじいたボールを押しこむ", pos: ["FW", "AM", "WG"] },
  { key: "head", name: "頭で決める", kind: "点を取る", desc: "クロスからのヘディングが決まりやすい", pos: ["FW", "CB", "AM"] },
  { key: "thru", name: "スルーパス", kind: "チャンスを作る", desc: "守りのうしろへのパスが通りやすい", pos: ["AM", "DM", "FW"] },
  { key: "cross", name: "精密クロス", kind: "チャンスを作る", desc: "サイドからのボールが味方に合いやすい", pos: ["SB", "WG"] },
  { key: "winger", name: "サイドアタッカー", kind: "チャンスを作る", desc: "サイドでのドリブルで相手をかわしやすい", pos: ["WG", "SB"] },
  { key: "keep", name: "キープ力", kind: "チャンスを作る", desc: "囲まれてもボールを失いにくい", pos: ["AM", "DM", "FW", "WG"] },
  { key: "counter", name: "カウンターの起点", kind: "チャンスを作る", desc: "ボールを奪ったあとの攻めが速くなる", pos: ["DM", "AM", "CB"] },
  { key: "draw", name: "ファウルを誘う", kind: "チャンスを作る", desc: "ドリブルでファウルを受けやすい", pos: ["WG", "AM", "FW"] },
  { key: "slide", name: "スライディング", kind: "守る", desc: "ファウルにせずにボールを奪いやすい", pos: ["CB", "SB", "DM"] },
  { key: "air", name: "空中戦", kind: "守る", desc: "守りでのヘディングの競り合いに勝ちやすい", pos: ["CB", "DM"] },
  { key: "mark", name: "マンマーク", kind: "守る", desc: "相手のエースに自由にさせない", pos: ["CB", "SB", "DM"] },
  { key: "intercept", name: "インターセプト", kind: "守る", desc: "相手のパスを途中で取りやすい", pos: ["DM", "CB", "SB"] },
  { key: "block", name: "体を張る", kind: "守る", desc: "ゴール前でシュートを防ぎやすい", pos: ["CB", "SB", "DM"] },
  { key: "cover", name: "カバーリング", kind: "守る", desc: "味方が抜かれたときに助けに入りやすい", pos: ["CB", "DM"] },
  { key: "iron", name: "鉄人", kind: "体", desc: "試合中の体力が減りにくい", pos: ["SB", "DM", "WG", "AM", "CB", "FW"] },
  { key: "tough", name: "頑丈", kind: "体", desc: "試合中にケガをしにくい", pos: ["CB", "FW", "DM", "GK", "SB"] },
  { key: "util", name: "ユーティリティ", kind: "体", desc: "本職でないポジションでも力が落ちにくい", pos: ["SB", "DM", "AM", "WG", "CB"] },
  { key: "late", name: "ラストスパート", kind: "時間で効く", desc: "後半の最後15分に力が上がる", pos: ["FW", "WG", "AM", "DM", "SB"] },
  { key: "early", name: "スタートダッシュ", kind: "時間で効く", desc: "前半のはじめに力が上がる", pos: ["FW", "WG", "AM", "SB"] },
  { key: "sub", name: "スーパーサブ", kind: "時間で効く", desc: "途中から出たときに力が上がる", pos: ["FW", "WG", "AM"] },
  { key: "capt", name: "キャプテンシー", kind: "チームに効く", desc: "キャプテンにすると、まわりのメンタルが上がる", pos: ["CB", "DM", "GK", "AM"] },
  { key: "mood", name: "ムードメーカー", kind: "チームに効く", desc: "点を取られたあと、チームが落ちこみにくい", pos: ["FW", "SB", "WG", "DM", "AM"] },
  { key: "comeback", name: "逆境に強い", kind: "大事な場面", desc: "リードされているときに力が上がる", pos: ["FW", "AM", "WG", "DM", "CB"] },
  { key: "clutch", name: "勝負強い", kind: "大事な場面", desc: "同点や1点差の終盤に力が上がる", pos: ["FW", "AM", "CB", "GK", "WG"] },
  { key: "fair", name: "フェアプレー", kind: "大事な場面", desc: "カードをもらいにくい", pos: ["CB", "SB", "DM", "AM"] },
];
export const SPECIAL = Object.fromEntries(SPECIALS.map((s) => [s.key, s]));

/* ===== 調子（5段階） ===== */
export const FORM = [
  { key: 2, name: "絶好調", mul: 1.07, mark: "↑" },
  { key: 1, name: "好調", mul: 1.03, mark: "↗" },
  { key: 0, name: "ふつう", mul: 1.0, mark: "→" },
  { key: -1, name: "不調", mul: 0.96, mark: "↘" },
  { key: -2, name: "絶不調", mul: 0.92, mark: "↓" },
];
export const formOf = (k) => FORM.find((f) => f.key === k) || FORM[2];

/* ===== 色（チームの色） ===== */
export const COLORS = [
  { key: "red", name: "赤", main: "#d23a3a", ink: "#ffffff", hue: 0 },
  { key: "blue", name: "青", main: "#2c63c9", ink: "#ffffff", hue: 220 },
  { key: "sky", name: "空色", main: "#47a8e0", ink: "#0d2a3d", hue: 200 },
  { key: "navy", name: "紺", main: "#1d2f5e", ink: "#ffffff", hue: 225 },
  { key: "green", name: "緑", main: "#2b8a4b", ink: "#ffffff", hue: 140 },
  { key: "yellow", name: "黄", main: "#f0c232", ink: "#2a2205", hue: 48 },
  { key: "orange", name: "オレンジ", main: "#ec7a24", ink: "#ffffff", hue: 26 },
  { key: "purple", name: "紫", main: "#6c3fb0", ink: "#ffffff", hue: 270 },
  { key: "black", name: "黒", main: "#25262a", ink: "#ffffff", hue: -1 },
  { key: "white", name: "白", main: "#f4f4f1", ink: "#1b1b1b", hue: -2 },
];
export const colorOf = (k) => COLORS.find((c) => c.key === k) || COLORS[0];
export const EMBLEM_SHAPES = [
  { key: "shield", name: "盾" },
  { key: "circle", name: "丸" },
  { key: "diamond", name: "ひし形" },
  { key: "star", name: "星" },
  { key: "crest", name: "紋章" },
];

/* ===== 相手の3チーム（問30・問45） ===== */
export const OPPONENTS = [
  { key: "tateyama", name: "館山SC", short: "館山", town: "館山", level: "弱い", base: 56, spread: 7, formation: "5-4-1", tactic: "guard", color: "sky", away: "white", shape: "circle", style: "守りを固めて、少ないチャンスにかける" },
  { key: "hikone", name: "彦根ユナイテッド", short: "彦根", town: "彦根", level: "ふつう", base: 61, spread: 7, formation: "4-4-2", tactic: "balance", color: "red", away: "black", shape: "shield", style: "バランスよく戦う" },
  { key: "kurashiki", name: "倉敷FC", short: "倉敷", town: "倉敷", level: "強い", base: 67, spread: 6, formation: "4-3-3", tactic: "pass", color: "navy", away: "yellow", shape: "crest", style: "つないで攻める。うまい選手がそろっている" },
];
export const MY_BASE = 61;

/* ===== 名前（ふつうの日本の名前。実在の選手は使わない） ===== */
export const SURNAMES = ("佐藤 鈴木 高橋 田中 伊藤 渡辺 山本 中村 小林 加藤 吉田 山田 佐々木 山口 松本 井上 木村 林 斎藤 清水 山崎 森 池田 橋本 阿部 石川 山下 中島 石井 小川 前田 岡田 長谷川 藤田 後藤 近藤 村上 遠藤 青木 坂本 斉藤 福田 太田 西村 藤井 金子 岡本 藤原 中野 三浦 原田 中川 松田 竹内 小野 田村 中山 和田 石田 森田 上田 原 柴田 酒井 工藤 横山 宮崎 宮本 内田 高木 安藤 島田 谷口 大野 高田 丸山 今井 河野 藤本 村田 武田 上野 杉山 増田 小山 大塚 平野 菅原 久保 松井 千葉 岩崎 桜井 木下 野口 松尾 菊地 野村 新井 渡部 佐野 杉本 古川 浜田 市川 小松 水野 吉川 山内 西田 飯田 菅野 服部 樋口 永井 北村 安田 川口 中西 関 秋山 大西 田口 黒田 本田 荒木 平田 早川 宮田 小島 東 内藤 吉村 辻 堀 星野 西川 尾崎 荒井 大久保 片山 矢野 宮下 横田").split(" ");
export const GIVEN = ("翔太 大輝 拓海 蓮 颯太 陸 悠斗 大和 健太 亮 直人 翼 隼人 海斗 優太 一輝 和也 智也 達也 雄大 圭佑 慎吾 航 涼介 大地 湊 樹 瑛太 匠 純 健 誠 修平 康介 将太 良太 晴人 光 悠真 陽向 結翔 蒼 律 優斗 弘樹 浩二 恭平 俊介 哲也 啓太 賢人 遼 宏 友哉 雅人 篤 剛 歩 新 駿").split(" ");

/* 試合の長さ */
export const HALF = 45;
export const ET_HALF = 15;
export const MAX_SUBS = 5;
