import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { snapshot } from "../src/server/snapshot";
import { workspace } from "../src/server/workspace";
import { openStore } from "../src/server/store";
import { upload, original } from "../src/server/pdf";
import { digest } from "../src/server/consent";
import { setTimeout as pause } from "node:timers/promises";
test("空の保存先へ復元すると読書位置・原本・回答と期日が揃い、削除すると教材の履歴だけ消える", async () => {
  const root = mkdtempSync(tmpdir() + "/lf-");
  const s = openStore(root);
  const file = new File(
    [readFileSync("tests/fixtures/plant.pdf")],
    "plant.pdf",
  );
  const { id } = await upload(s.data, file, "理科", "");
  const text = "植物は光合成で光のエネルギーを利用します。";
  const q = {
    prompt: "光合成に光を用いる。",
    format: "○×",
    choices: [
      { id: "a", label: "○" },
      { id: "b", label: "×" },
    ],
    answer: "a",
    reason: "光のエネルギーを利用するため。",
    quote: text,
    page: 2,
    goal: "光合成",
  };
  let calls = 0;
  const library = workspace(s.data, async (p) => {
    calls++;
    return p.kind === "extract"
      ? { pages: [{ page: 2, text }] }
      : { questions: [q, { ...q, quote: "架空の引用" }] };
  });
  library.position(id, 2);
  for (const kind of ["extract", "generate"]) {
    const input = { kind, model: "sonnet", numbers: [2] };
    const preview = await library.prepare(id, input);
    const token = crypto.randomUUID();
    await library.confirm(id, input, digest(preview), token);
    await pause(5);
    await library.confirm(id, input, digest(preview), token);
  }
  assert.equal(calls, 2);
  const pending = library.read(id).pending;
  assert.equal(pending.length, 1);
  library.decide(id, pending[0].id, true);
  s.start(id, 1);
  s.answer(
    {
      slot: s.current()!.slot,
      choice: "a",
      confidence: "自力",
      elapsed: 110,
      device: "pc",
    },
    2,
  );
  assert.equal(s.current()?.result?.stage, 0);
  s.close();
  snapshot(root, root + "/backup");
  snapshot(root + "/backup", root + "/restored");
  assert.throws(() => snapshot(root, root + "/restored"));
  const r = openStore(root + "/restored");
  assert.equal(r.home(3).books[0].position, 2);
  assert.equal(r.current()?.result?.choice, "a");
  assert.equal(r.home(86400000).due, 1);
  assert.deepEqual(
    readFileSync(original(r.data, id)),
    readFileSync("tests/fixtures/plant.pdf"),
  );
  workspace(r.data).remove(id);
  assert.equal(r.home(86400000).due, 0);
  assert.equal(r.data.db.prepare("SELECT count(*) n FROM answers").get()?.n, 0);
  assert.equal(r.home(0).books.length, 1);
  r.close();
});
