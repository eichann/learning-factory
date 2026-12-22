import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/server/store";
import { upload, original, render } from "../src/server/pdf";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
test("表紙を含む3ページの原本を一度だけ保存し、再起動後も通し番号2を開く", async () => {
  const root = mkdtempSync(tmpdir() + "/lf-");
  let s = openStore(root);
  const file = new File(
    [readFileSync("tests/fixtures/plant.pdf")],
    "plant.pdf",
  );
  const { id } = await upload(s.data, file, "理科", "");
  assert.equal((await upload(s.data, file, "理科", "")).duplicate, true);
  assert.equal(s.home(0).books[0].count, 3);
  s.data.db.prepare("UPDATE books SET position=2 WHERE id=?").run(id);
  s.close();
  s = openStore(root);
  assert.equal(s.home(0).books[0].position, 2);
  assert.ok((await render(original(s.data, id), 2)).length > 1000);
  await assert.rejects(
    upload(s.data, new File(["broken"], "x.pdf"), "", ""),
    /破損/,
  );
  s.close();
});
