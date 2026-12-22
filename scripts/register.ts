// 教材を登録する（docs/CONTRACT.md の登録の流れ）。工房から呼ぶ：npm run register -- [教材のフォルダ]
// 検査に1つでも落ちたら何も書かない。同じ中身なら版を増やさない。
import { database } from "../src/server/database";
import { materialsRoot, readMaterials } from "../src/server/materials";
import { register } from "../src/server/content/register";
import { Notice } from "../src/domain/question";

const root = process.argv[2] || materialsRoot();
try {
  const result = register(
    database(process.env.LF_DATA || "data"),
    readMaterials(root),
  );
  for (const r of result)
    process.stdout.write(
      `${r.course}：版 ${r.version}${r.created ? "（新しい版を公開）" : "（中身が同じなので版はそのまま）"}\n`,
    );
} catch (e) {
  if (!(e instanceof Notice)) throw e;
  process.stderr.write(e.message + "\n");
  process.exitCode = 1;
}
