/* 登場人物・敵・戦場・会話。数字の調整はこのファイルだけで済むようにする */

/* 戦技の形：single＝1人 / cross＝標的とその上下左右 / around＝自分のまわり8マス / line＝標的とその奥1マス */
export const CHARS = {
  kouran: { name: "紅蘭", read: "こうらん", job: "舞姫", weapon: "花扇", armor: "軽装", kind: "magic", hp: 10, atk: 5, def: 1, res: 3, mov: 4, range: [1, 2],
    skill: { name: "緋炎の舞", cost: 2, hits: 3, power: 4, shape: "single", range: [1, 2], fx: "fire", say: "炎よ、舞い散れ！" } },
  hakurei: { name: "白玲", read: "はくれい", job: "術師", weapon: "玉杖", armor: "軽装", kind: "magic", hp: 9, atk: 5, def: 1, res: 4, mov: 4, range: [1, 2],
    skill: { name: "氷華の陣", cost: 3, hits: 2, power: 2, shape: "cross", range: [1, 3], fx: "ice", say: "凍てつきなさい。" } },
  sougetsu: { name: "蒼月", read: "そうげつ", job: "剣士", weapon: "長剣", armor: "軽装", kind: "phys", hp: 11, atk: 6, def: 2, res: 2, mov: 5, range: [1, 1],
    skill: { name: "瞬影斬", cost: 2, hits: 2, power: 3, shape: "line", range: [1, 1], fx: "wind", say: "遅い。" } },
  gakurai: { name: "岳雷", read: "がくらい", job: "闘士", weapon: "大刀", armor: "重装", kind: "phys", hp: 14, atk: 6, def: 4, res: 1, mov: 3, range: [1, 1],
    skill: { name: "轟雷旋", cost: 2, hits: 1, power: 2, shape: "around", range: [1, 1], fx: "thunder", say: "まとめて来い！" } },
  suiu: { name: "翠羽", read: "すいう", job: "弓使い", weapon: "長弓", armor: "軽装", kind: "phys", hp: 9, atk: 5, def: 1, res: 2, mov: 4, range: [2, 3],
    skill: { name: "翡翠の一矢", cost: 2, hits: 1, power: 5, shape: "single", range: [2, 4], fx: "wind", say: "そこ、見えてるよ。" } },

  heisotsu: { name: "兵卒", job: "歩兵", weapon: "槍", armor: "軽装", kind: "phys", hp: 8, atk: 5, def: 2, res: 1, mov: 4, range: [1, 1] },
  yumihei: { name: "弓兵", job: "弓兵", weapon: "短弓", armor: "軽装", kind: "phys", hp: 7, atk: 5, def: 1, res: 1, mov: 3, range: [2, 3] },
  juuhei: { name: "重装兵", job: "歩兵", weapon: "大刀", armor: "重装", kind: "phys", hp: 12, atk: 6, def: 5, res: 0, mov: 3, range: [1, 1] },
  youjutsu: { name: "妖術師", job: "術師", weapon: "呪杖", armor: "軽装", kind: "magic", hp: 8, atk: 5, def: 1, res: 4, mov: 3, range: [1, 2] },
  kurogane: { name: "黒鉄", read: "くろがね", job: "将軍", weapon: "大刀", armor: "重装", kind: "phys", hp: 22, atk: 7, def: 5, res: 2, mov: 4, range: [1, 1],
    skill: { name: "黒獄旋", cost: 3, hits: 2, power: 2, shape: "around", range: [1, 1], fx: "dark", say: "まとめて散れ。" } },
};
export const HEROES = ["kouran", "hakurei", "sougetsu", "gakurai", "suiu"];

/* 地形：. 平地 / f 茂み（入るのに2、受ける傷-1）/ # 通れない。手前（画面の下）が最後の行 */
export const TERRAIN = { ".": { name: "平地", cost: 1, guard: 0 }, f: { name: "茂み", cost: 2, guard: 1 }, "#": { name: "障害物", cost: 99, guard: 0 } };

export const STAGES = [
  { id: "enbudai", no: "一", name: "演武台", theme: "wood", goal: "敵をすべて倒す", win: "all",
    map: ["........", "........", "..#.....", "........", "........", ".....#..", "........", "........", "........"],
    heroes: [["kouran", 3, 7], ["hakurei", 4, 8], ["sougetsu", 5, 7], ["gakurai", 2, 6]],
    foes: [["heisotsu", 2, 3, "rush"], ["heisotsu", 5, 2, "rush"], ["juuhei", 4, 2, "rush"], ["yumihei", 3, 0, "hold"]],
    before: [["gakurai", "見なれない旗だ。演武の客ではなさそうだな。"], ["heisotsu", "黒鉄将軍の命令だ。この演武台は、今日から我らのものとする！"], ["kouran", "あら、舞台に土足で上がるなんて。お仕置きが必要ね。"], ["hakurei", "鎧のかたい相手は、術で崩しましょう。わたしと紅蘭におまかせを。"]],
    after: [["sougetsu", "片づいた。だが、これは先触れだろう。"], ["hakurei", "黒鉄の城は、竹林の道を抜けた先です。"], ["kouran", "それなら、こちらから会いに行きましょう。"]] },
  { id: "chikurin", no: "二", name: "竹林の道", theme: "grass", goal: "敵をすべて倒す", win: "all",
    map: ["...ff...", ".f......", ".f..#...", "....f.ff", "ff......", "...f....", "#..f..f.", "......f.", ".f......", "........"],
    heroes: [["kouran", 3, 8], ["hakurei", 4, 9], ["sougetsu", 5, 8], ["gakurai", 2, 8], ["suiu", 3, 9]],
    foes: [["heisotsu", 2, 4, "rush"], ["heisotsu", 5, 4, "rush"], ["yumihei", 4, 3, "hold"], ["youjutsu", 6, 2, "hold"], ["juuhei", 3, 1, "hold"], ["yumihei", 1, 1, "hold"]],
    before: [["suiu", "止まって。この先、弓兵がかくれてる。"], ["sougetsu", "おまえは？"], ["suiu", "翠羽。この竹林で育ったの。あいつらに荒らされるのは、もうたくさん。わたしも行く。"], ["gakurai", "ありがたい。茂みに入れば、受ける傷も浅くなる。うまく使おう。"]],
    after: [["suiu", "これで竹林は静かになる。"], ["hakurei", "城の門が見えます。黒鉄も、もう気づいているでしょう。"]] },
  { id: "joumon", no: "三", name: "黒鉄城の門", theme: "stone", goal: "黒鉄を倒す", win: "boss",
    map: ["##....##", "........", "........", "#.#..#.#", "........", "........", ".#....#.", "........", "........", "........"],
    heroes: [["kouran", 3, 8], ["hakurei", 4, 9], ["sougetsu", 5, 8], ["gakurai", 2, 8], ["suiu", 3, 9]],
    foes: [["kurogane", 3, 1, "hold", "boss"], ["juuhei", 3, 4, "rush"], ["juuhei", 5, 2, "hold"], ["heisotsu", 1, 4, "rush"], ["heisotsu", 6, 4, "rush"], ["youjutsu", 2, 1, "hold"], ["yumihei", 5, 1, "hold"]],
    before: [["kurogane", "舞姫に書生、それに竹林の小娘か。ずいぶんにぎやかな軍勢だ。"], ["kouran", "幕を引きに来たの。あなたの舞台は、今日でおしまい。"], ["kurogane", "おもしろい。その足で立っていられたら、聞いてやろう。"], ["gakurai", "やつの黒獄旋は、まわりをまとめて斬る。固まりすぎるなよ。"]],
    after: [["kurogane", "見事だ……。この黒鉄が、舞に敗れるとはな。"], ["sougetsu", "終わったな。"], ["kouran", "いいえ。舞台を直して、お客さまを呼んで、それからよ。"]] },
];

/* 強化：戦いに勝つと修練が3つもらえ、好きな人に使う */
export const GROW = { hp: { name: "兵力", add: 2, max: 3 }, atk: { name: "攻撃", add: 1, max: 2 }, def: { name: "守り", add: 1, max: 2 } };
export const GROW_POINTS = 3;

/* 戦技の動画。素材ができたら movie/ に置いて、ここに1行足すだけで3Dの演出と入れかわる。
   hits は傷の数字を出す時刻（秒）。例：
   kouran: { src: "./movie/kouran-skill.mp4", hits: [2.6, 3.0, 3.4] }, */
export const MOVIES = {};
