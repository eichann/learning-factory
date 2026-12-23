import { z } from "zod";

// 値オブジェクト。番号・版・割合などを、印のついた型にする。
// 作れるのは、ここの parse（入口で1回だけ確かめる）だけ。中では確かめ直さずに信じる。
// 例：ExamId を受け取る関数に QuestionId を渡すと、型の検査で止まる。

const slug = z
  .string()
  .regex(
    /^[a-z0-9-]{1,64}$/,
    "番号は英小文字・数字・ハイフン（64字まで）で書いてください",
  );

/** 教材（コース）の番号。book.json の id */
export const CourseId = slug.brand<"CourseId">();
export type CourseId = z.infer<typeof CourseId>;
/** 模試の回の番号。mock/exams.json の id */
export const ExamId = slug.brand<"ExamId">();
export type ExamId = z.infer<typeof ExamId>;
/** 問題の番号。教材の中で一意で、使い回さない（契約 I3） */
export const QuestionId = slug.brand<"QuestionId">();
export type QuestionId = z.infer<typeof QuestionId>;
/** 学ぶ人の番号。記録はすべてこの番号で分ける。作るのは本人の確認（server/access.ts）だけ */
export const LearnerId = slug.brand<"LearnerId">();
export type LearnerId = z.infer<typeof LearnerId>;
/** この機械の持ち主。人ごとに分ける前の記録は、全部この人のもの */
export const OWNER = LearnerId.parse("owner");
/** 模試を1回受けた記録の番号。端末で作る（送り直しで二重にならない） */
export const SessionId = z.uuid().brand<"SessionId">();
export type SessionId = z.infer<typeof SessionId>;
/** 選択肢の記号（ア〜エ、a〜d、○×）。空は「答えていない」 */
export const ChoiceId = z.string().max(8).brand<"ChoiceId">();
export type ChoiceId = z.infer<typeof ChoiceId>;
/** 公開した教材の版（契約 I2） */
export const ContentVersion = z.int().positive().brand<"ContentVersion">();
export type ContentVersion = z.infer<typeof ContentVersion>;
/** 中身の照合値（sha256 の16進） */
export const Digest = z
  .string()
  .regex(/^[a-f0-9]{64}$/)
  .brand<"Digest">();
export type Digest = z.infer<typeof Digest>;
/** 0〜100 の割合（点数・合格ライン） */
export const Percent = z.int().min(0).max(100).brand<"Percent">();
export type Percent = z.infer<typeof Percent>;

/** 公開した版の問題を指す（I2）。回答はこれを必ず持つ */
export const Pinned = z.object({ version: ContentVersion, digest: Digest });
export type Pinned = z.infer<typeof Pinned>;
