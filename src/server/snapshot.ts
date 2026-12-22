import { DatabaseSync } from "node:sqlite";
import {
  mkdirSync,
  copyFileSync,
  readdirSync,
  existsSync,
  readFileSync,
  constants,
} from "node:fs";
import { resolve, join } from "node:path";
import { hash } from "./pdf";
import { Notice } from "../domain/question";
export function snapshot(source: string, destination: string) {
  const target = resolve(destination);
  if (existsSync(target) && readdirSync(target).length)
    throw new Notice("復元先・保存先は空のフォルダを指定してください。");
  mkdirSync(target, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(source, "study.sqlite"), { readOnly: true });
  try {
    db.prepare("VACUUM INTO ?").run(join(target, "study.sqlite"));
  } finally {
    db.close();
  }
  const saved = new DatabaseSync(join(target, "study.sqlite"), {
    readOnly: true,
  });
  try {
    if (
      saved.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok" ||
      saved.prepare("PRAGMA foreign_key_check").get()
    )
      throw new Notice("DBの整合性エラーです。");
    for (const { file, id } of saved
      .prepare("SELECT file,id FROM books WHERE file<>''")
      .all()) {
      if (typeof file !== "string" || !/^[0-9a-f]{64}\.pdf$/.test(file))
        throw new Notice("原本キーが無効です。");
      copyFileSync(
        join(source, file),
        join(target, file),
        constants.COPYFILE_EXCL,
      );
      if (hash(readFileSync(join(target, file))) !== id)
        throw new Notice("原本の照合に失敗しました。");
    }
  } finally {
    saved.close();
  }
}
