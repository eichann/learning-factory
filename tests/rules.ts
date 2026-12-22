// 決まり → 守っている仕組み の対応表の「正」。docs/RULES.md は npm run rules でここから作る（手で書かない）。
// guard は試験の名前（の頭）。どの試験にも結びつかない決まりは「守られていない」として表に出す。
export type Rule = {
  id: string;
  rule: string;
  /** 守っている試験の名前の頭。空なら機械では守れていない */
  guards: string[];
  /** 試験のほかに止める物（DB の見張り・型など） */
  also?: string;
  /** 機械で守れない時の補い方 */
  manual?: string;
};

export const rules: Rule[] = [
  {
    id: "I1",
    rule: "学習の記録（回答・学習時間・模試の答え）は消さない・書き換えない",
    guards: ["I1 学習の記録は", "I1 学習時間の記録は", "I1 模試の記録は"],
    also: "DB の見張り（*_no_update / *_no_delete）",
  },
  {
    id: "I2",
    rule: "回答は、回答した時の問題の版を指す",
    guards: ["I2 回答は回答した時", "I2 模試の回答は"],
    also: "DB の見張り（attempts_pin_version / exam_answers_pin_version）",
  },
  {
    id: "I3",
    rule: "一度使った番号は変えない・使い回さない",
    guards: ["I3 一度引退した番号"],
  },
  {
    id: "I4",
    rule: "教材の表に書くのは register.ts だけ",
    guards: ["I4・I5 教材の表に書くのは"],
  },
  {
    id: "I5",
    rule: "学習アプリに見えるのは公開した版だけ",
    guards: ["I5 登録した教材は", "I4・I5 教材の表に書くのは"],
  },
  {
    id: "I6",
    rule: "登録は全部か無しか。版の行は書き換えない",
    guards: ["I6・I7 検査に落ちる", "I6 登録した版の行は"],
    also: "DB の見張り",
  },
  {
    id: "I7",
    rule: "問題の根拠（引用）は同じ版の本文に実在する",
    guards: ["I6・I7 検査に落ちる", "架空の引用や範囲外のページ"],
  },
  {
    id: "I8",
    rule: "本文の差し込みの先は同じ版に実在する",
    guards: ["I8 差し込みの先がない"],
  },
  {
    id: "I9",
    rule: "習得は回答の記録から毎回計算し、別の値として保存しない",
    guards: [],
    manual:
      "未実装。goals の weak・stage・due を回答から計算する形に直す（模試の点数は保存せず毎回計算済み）",
  },
  {
    id: "I10",
    rule: "学習マップの前提の線に輪を作らない",
    guards: ["I10 前提の線に輪"],
  },
  {
    id: "I11",
    rule: "購入した原材料を外に出さない",
    guards: ["確認した本文や送信モデルが変わったら"],
    also: ".gitignore",
    manual: "learning-library の sources は Git に入れない（.gitignore）",
  },
  {
    id: "I12",
    rule: "同じ回答の送り直しで二度数えない",
    guards: ["再送と別端末の回答は", "I12 模試の答えの送り直しは"],
  },
  {
    id: "I13",
    rule: "Claude の結果は本人の確認のあとでだけ入る",
    guards: ["確認した本文や送信モデルが変わったら"],
  },
  {
    id: "R1",
    rule: "依存の向き：domain は外に頼らず、時計と乱数を直接読まない",
    guards: ["決まり R1"],
  },
  {
    id: "R2",
    rule: "依存の向き：server は app に頼らず、画面は server を type でだけ読む",
    guards: ["決まり R2"],
  },
  { id: "R3", rule: "import の輪を作らない", guards: ["決まり R3"] },
  {
    id: "R4",
    rule: "境界づけられたコンテキスト：決めた相手にだけ頼る（tests/architecture.ts）",
    guards: ["決まり R4"],
  },
  {
    id: "R5",
    rule: "表の持ち主：表に触れるのは持ち主のファイルだけ",
    guards: ["決まり R5"],
  },
  {
    id: "R6",
    rule: "値オブジェクトは確かめる関数でだけ作る（as で作らない）",
    guards: ["決まり R6"],
    also: "型（brand）",
  },
  {
    id: "R7",
    rule: "基準の表は減るだけ（as の数・確認の窓・type の輪・持ち主の外から触る表）",
    guards: ["決まり R7"],
  },
  { id: "R8", rule: "例外は理由・期限・承認つき", guards: ["決まり R8"] },
  {
    id: "R9",
    rule: "決まりは必ずどれかの守りに結びつける（この表）",
    guards: ["決まり R9"],
  },
  {
    id: "R10",
    rule: "全体の点検を20コミットごとにする",
    guards: [],
    also: "コミット前の見張り（.githooks/pre-commit）が知らせ、30を超えると止める",
    manual: "点検の結果は inbox のメモに残し、git tag audit-YYYYMMDD を打つ",
  },
  {
    id: "R11",
    rule: "見た目の値はトークン（design/tokens.json）からだけ使い、文字の読みやすさ（AA）と押せる大きさ（44px）を守る",
    guards: [
      "src/styles の CSS は design/tokens.json から作った通り",
      "文字と背景の組はすべて決めた比以上",
      "部品とカタログと学習の画面に色・寸法の生の値がない",
    ],
    also: "npm run design:check（はみ出し・44px・文字200%。ブラウザで確かめる）",
  },
];
