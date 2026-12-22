import { verify } from "../domain/question";
export const sample = {
  id: "sample",
  title: "住所はいつエンティティになる？",
  subject: "ドメイン駆動設計",
  count: 1,
};
const lines = [
  "エンティティは、属性が変わっても同じものとして追跡します。",
  "値オブジェクトは、属性の値がすべて一致すれば同じものとみなします。",
  "配送先を新しい住所に置き換えるだけなら、住所自体の同一性を追跡する必要はありません。",
];
export const lesson = { page: 1, text: lines.join("\n\n") };
export const questions = [
  [
    "住所が変更されるなら、住所は必ずエンティティである。この説明は？",
    ["妥当", "言い過ぎ", "判断できない"],
    "b",
    2,
    "変更の有無だけでは決まりません。配送先を丸ごと置き換える場合もあります。",
  ],
  [
    "エンティティとして扱う決め手は？",
    ["同一性を追跡する", "属性が多い", "値が変わらない"],
    "a",
    0,
    "属性が変わっても同一の対象として扱うことが重要です。",
  ],
  [
    "値オブジェクト同士の等しさは何で決める？",
    ["作成した順番", "保存場所", "属性の値"],
    "c",
    1,
    "属性の値がすべて一致すれば等しいと判断します。",
  ],
].map(([prompt, labels, answer, index, reason]) =>
  verify(
    {
      goal: "同一性を見分ける",
      format: "単一選択",
      page: 1,
      prompt,
      choices: (labels as string[]).map((label, i) => ({
        id: "abc"[i],
        label,
      })),
      answer,
      quote: lines[Number(index)],
      reason,
    },
    [lesson],
  ),
);
