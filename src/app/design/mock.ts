// カタログと型見本だけで使う、作り物のデータ（実在の人・会社・教材ではない）。
import type { Day } from "@/components/learning/heatmap";

/** 2026-12-23 を最終日とする84日。決まった式で作るので毎回同じ絵になる。 */
export const days: Day[] = Array.from({ length: 84 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 11, 23 - 83 + i));
  const r = (i * 37 + 11) % 97;
  const minutes = i > 76 ? 20 + (i % 4) * 15 : r < 30 ? 0 : r < 50 ? 10 : r < 70 ? 25 : r < 88 ? 45 : 80;
  return { date: d.toISOString().slice(0, 10), minutes };
});

export const exam = {
  title: "模試 第1回（作り物）",
  minutes: 40,
  passPercent: 60,
  questions: [
    {
      number: 3,
      area: "情報セキュリティ",
      body: "みなと商会の通販サイトで、検索欄に `' OR '1'='1` と入れると全件が表示された。根本的な対策として最も適切なものはどれか。",
      options: [
        "入力された文字列から、シングルクォートを取り除く",
        "SQL 文を組み立てるときに、プレースホルダ（バインド機構）を使う",
        "WAF を導入し、攻撃らしい文字列を含む通信を止める",
        "エラーメッセージを画面に出さないようにする",
      ],
      correct: 1,
    },
  ],
};

export const areas = [
  { name: "セキュリティ技術（攻撃手法）", correct: 2, total: 6 },
  { name: "暗号・認証", correct: 5, total: 8 },
  { name: "セキュリティ管理", correct: 4, total: 5 },
  { name: "ネットワーク", correct: 3, total: 3 },
  { name: "システム開発", correct: 2, total: 3 },
];

export const wrong = [
  { number: 4, area: "セキュリティ技術（攻撃手法）", topic: "クロスサイトリクエストフォージェリ" },
  { number: 9, area: "暗号・認証", topic: "TLS 1.3 の鍵交換" },
  { number: 12, area: "セキュリティ技術（攻撃手法）", topic: "DNS キャッシュポイズニング" },
  { number: 17, area: "暗号・認証", topic: "パスワードの保存方式（ソルトとストレッチング）" },
  { number: 21, area: "セキュリティ技術（攻撃手法）", topic: "標的型メールの見分け方" },
];
