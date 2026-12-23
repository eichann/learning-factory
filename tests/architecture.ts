// 構造の決まりの「正」。境界づけられたコンテキスト・表の持ち主・依存の向きを、ここ1か所に書く。
// 守るのは tests/architecture.test.ts。決まりと守る試験の対応表は npm run rules で docs/RULES.md に出す。

/** 境界づけられたコンテキスト。files は src からの道（前方一致）。uses は import してよいほかのコンテキスト */
export const contexts = {
  // どこからでも使ってよい共有の核。業務の決まりの値と、共通の部品だけ
  kernel: {
    name: "共有の核",
    files: ["domain/values.ts", "domain/question.ts", "domain/embeds.ts"],
    uses: [],
  },
  // DB を開く口。表を作る係を呼び集める（古い表をまだ自分でも作っている。基準の表 sharedTables で減らす）
  db: {
    name: "DBの入口",
    files: ["server/database.ts"],
    uses: ["kernel", "content", "workspace"],
  },
  content: {
    name: "教材（登録・公開・読み出し）",
    files: ["server/content/", "server/materials.ts"],
    uses: ["kernel", "db", "exam"],
  },
  study: {
    name: "学習（読む・解く・復習）",
    files: ["server/study.ts", "domain/goal.ts", "domain/review.ts"],
    uses: ["kernel", "db", "content"],
  },
  exam: {
    name: "模試（過去問を解く・採点）",
    files: ["server/exams.ts", "domain/exam.ts"],
    uses: ["kernel", "db", "content"],
  },
  record: {
    name: "記録（いつ何を学んだか）",
    files: ["server/events.ts", "domain/time.ts"],
    uses: ["kernel", "db", "content"],
  },
  workspace: {
    name: "原本と問題づくり（PDF・Claude）",
    files: [
      "server/workspace.ts",
      "server/store.ts",
      "server/pdf.ts",
      "server/consent.ts",
      "server/claude.ts",
      "server/snapshot.ts",
      "server/sample.ts",
      "server/review.ts",
    ],
    uses: ["kernel", "db", "study"],
  },
  access: { name: "本人の確認", files: ["server/access.ts"], uses: ["kernel"] },
  // 画面の部品（デザインシステム）。見た目だけを持ち、データの取り方や業務の決まりを知らない
  ui: {
    name: "画面の部品（デザインシステム）",
    files: ["components/", "lib/", "hooks/"],
    uses: [],
  },
  // 画面と API の入口。コンテキストを組み合わせる側（ここから下へだけ頼る）
  app: { name: "画面とAPIの入口", files: ["app/"], uses: ["*"] },
} as const;
export type ContextId = keyof typeof contexts;

/**
 * 表の持ち主。SQL でその表の名前を書いてよいファイルはここに書いた物だけ。
 * 教材の表は I4・I5（書くのは register.ts、読むのは read.ts）。schema.ts は表と見張り（trigger）を作るだけ。
 */
export const tables: Record<string, { owner: ContextId; files: string[] }> = {
  "content_*": {
    owner: "content",
    files: [
      "server/content/register.ts",
      "server/content/read.ts",
      "server/content/schema.ts",
    ],
  },
  attempts: {
    owner: "study",
    files: ["server/study.ts", "server/content/schema.ts"],
  },
  goals: { owner: "study", files: ["server/study.ts"] },
  reported: { owner: "study", files: ["server/study.ts"] },
  exam_sessions: { owner: "exam", files: ["server/exams.ts"] },
  exam_answers: {
    owner: "exam",
    files: ["server/exams.ts", "server/content/schema.ts"],
  },
  exam_finished: { owner: "exam", files: ["server/exams.ts"] },
  study_events: { owner: "record", files: ["server/events.ts"] },
  // 原本と問題づくりの古い表。いまは database.ts も作っている（基準の表で減らしていく）
  books: {
    owner: "workspace",
    files: [
      "server/database.ts",
      "server/workspace.ts",
      "server/pdf.ts",
      "server/snapshot.ts",
    ],
  },
  pages: {
    owner: "workspace",
    files: ["server/database.ts", "server/workspace.ts"],
  },
  cards: {
    owner: "workspace",
    files: ["server/database.ts", "server/store.ts", "server/workspace.ts"],
  },
  sessions: {
    owner: "workspace",
    files: ["server/database.ts", "server/store.ts", "server/workspace.ts"],
  },
  answers: {
    owner: "workspace",
    files: ["server/database.ts", "server/store.ts"],
  },
  jobs: { owner: "workspace", files: ["server/workspace.ts"] },
  turns: { owner: "workspace", files: ["server/workspace.ts"] },
};

/** 値オブジェクト。作ってよいのは domain/values.ts の parse だけ（as で作らない） */
export const valueObjects = [
  "Grounded", // 引用を確かめた問題。作れるのは domain/question.ts の verify だけ
  "Approved",
  "CourseId",
  "ExamId",
  "QuestionId",
  "SessionId",
  "LearnerId",
  "ChoiceId",
  "ContentVersion",
  "Digest",
  "Percent",
  "Pinned",
];

/** 印のついた型（brand）を定義してよいファイル。確かめる関数と同じファイルに置く */
export const brandFiles = [
  "domain/values.ts",
  "domain/question.ts",
  "server/consent.ts", // Approved：作れるのは allow だけ
];
