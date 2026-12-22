import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { writeFileSync, unlinkSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Notice } from "../domain/question";
import type { Database } from "./database";
export const hash = (v: string | Buffer) =>
  createHash("sha256").update(v).digest("hex");
export const limit = 50 * 1024 * 1024;
export async function render(path: string, n?: number) {
  try {
    return (
      await promisify(execFile)(
        "./tmp/preview",
        n ? [path, String(n)] : [path],
        { encoding: "buffer", timeout: 15000, maxBuffer: 8000000 },
      )
    ).stdout;
  } catch (e) {
    throw new Notice(
      (e as { code?: number }).code === 3
        ? "暗号化されたPDFです。"
        : "破損したPDF、またはプレビューを作成できません。",
    );
  }
}
export function original(data: Database, id: string) {
  const b = data.books().find((b) => b.id === id);
  if (!b?.file) throw new Notice("原本が見つかりません。");
  const path = join(data.root, b.file);
  if (hash(readFileSync(path)) !== id)
    throw new Notice("原本が変更されています。");
  return path;
}
export async function upload(
  data: Database,
  file: File,
  subject: string,
  asOf: string,
) {
  if (file.size > limit)
    throw new Notice("サイズ超過です。50 MB 以下のPDFを選んでください。");
  const bytes = Buffer.from(await file.arrayBuffer());
  const id = hash(bytes);
  if (data.books().some((b) => b.id === id)) return { id, duplicate: true };
  const key = id + ".pdf",
    path = join(data.root, key);
  const temp = path + "." + crypto.randomUUID();
  writeFileSync(temp, bytes, { mode: 0o600 });
  try {
    const count = Number((await render(temp)).toString());
    if (!Number.isSafeInteger(count) || count < 1)
      throw new Notice("破損したPDFです。");
    if (data.books().some((b) => b.id === id)) return { id, duplicate: true };
    const version =
      data
        .books()
        .filter((b) => b.title === file.name)
        .reduce((v, b) => Math.max(v, b.version), 0) + 1;
    writeFileSync(path, bytes, { mode: 0o600 });
    data.db
      .prepare(
        "INSERT INTO books(id,title,subject,count,version,asOf,file,updated) VALUES(?,?,?,?,?,?,?,?)",
      )
      .run(
        id,
        file.name,
        subject || "未分類",
        count,
        version,
        asOf,
        key,
        Date.now(),
      );
    return { id, duplicate: false };
  } finally {
    unlinkSync(temp);
  }
}
