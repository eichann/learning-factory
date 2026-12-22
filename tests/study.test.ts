import { test } from "node:test";
import assert from "node:assert/strict";
import { schedule, ordered } from "../src/domain/review";
import { openStore } from "../src/server/store";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const now = Date.parse("2026-12-18T14:59:59Z");
test("自力正解は日本時間の翌日から。迷い・閲覧・同日再挑戦は昇格しない", () => {
  assert.deepEqual(schedule(0, true, "自力", false, false, now), {
    stage: 1,
    due: now + 1000,
  });
  assert.equal(schedule(1, true, "迷った", false, false, now).stage, 1);
  assert.equal(schedule(1, true, "自力", true, false, now).stage, 1);
  assert.equal(schedule(0, true, "自力", false, true, now).stage, 0);
  assert.equal(schedule(3, true, "わからない", false, false, now).stage, 0);
});
test("期限順、同期限なら自力の誤答から復習する", () => {
  assert.deepEqual(
    ordered([
      { due: 2, priority: 0 },
      { due: 2, priority: 1 },
      { due: 1, priority: 0 },
    ]).map((q) => q.priority),
    [0, 1, 0],
  );
});
test("再送と別端末の回答は一度だけ採点し、再起動後の翌朝にもう一度解く", () => {
  const root = mkdtempSync(tmpdir() + "/lf-");
  let s = openStore(root);
  s.start("sample", now);
  const slot = s.current()!.slot;
  const answer = {
    slot,
    choice: "b",
    confidence: "自力" as const,
    device: "pc" as const,
    elapsed: 300,
  };
  s.answer(answer, now);
  s.answer({ ...answer, choice: "a" }, now);
  assert.equal(s.current()?.result?.correct, true);
  s.close();
  s = openStore(root);
  assert.equal(s.current()?.result?.choice, "b");
  assert.equal(s.home(now).due, 0);
  s.start("review", now + 1000);
  s.answer({ ...answer, slot: s.current()!.slot }, now + 1000);
  assert.equal(s.home(now + 1000).due, 0);
  assert.equal(s.current()?.result?.stage, 2);
  s.close();
});

test("自信のある誤答の後に別問を挟み、同日中に正解しても翌日は復習する", () => {
  const s = openStore(mkdtempSync(tmpdir() + "/lf-"));
  s.start("sample", now);
  const first = s.current()!;
  function solve(choice: string) {
    const slot = s.current()!.slot;
    s.answer(
      { slot, choice, confidence: "自力", elapsed: 10, device: "pc" },
      now,
    );
    s.advance("sample", slot, false, now);
  }
  solve("a");
  assert.notEqual(s.current()?.prompt, first.prompt);
  solve("a");
  assert.equal(s.current()?.prompt, first.prompt);
  assert.equal(s.current()?.retry, true);
  solve("b");
  assert.equal(s.home(now + 1000).due, 2);
  assert.equal(s.home(now).books[0].items[0].seen, 2);
  assert.equal(
    s.data.db.prepare("SELECT min(stage) stage FROM cards WHERE last<>''").get()
      ?.stage,
    0,
  );
  s.close();
});
test("除外しても記録は残り、復習と集計には現れない", () => {
  const s = openStore(mkdtempSync(tmpdir() + "/lf-"));
  s.start("sample", now);
  const slot = s.current()!.slot;
  s.answer(
    { slot, choice: "a", confidence: "自力", elapsed: 10, device: "mobile" },
    now,
  );
  s.advance("sample", slot, true, now);
  assert.equal(s.home(now + 1000).due, 0);
  assert.equal(s.home(now).books[0].seen, 0);
  assert.equal(s.data.db.prepare("SELECT count(*) n FROM answers").get()?.n, 1);
  s.close();
});
