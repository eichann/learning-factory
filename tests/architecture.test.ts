import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import {
  brandFiles,
  contexts,
  tables,
  valueObjects,
  type ContextId,
} from "./architecture";

// 構造の試験（設計の決まりを、破ると機械が止める形にする）。
// 失敗の文は直し方を名指しする。試験自身が見えているかも確かめる（自己試験）。

const files = readdirSync("src", { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => f.split("\\").join("/"));
const code = new Map(files.map((f) => [f, readFileSync("src/" + f, "utf8")]));

export function contextOf(file: string): ContextId | undefined {
  // 長い道を先に当てる（server/content/ と server/ のような重なりで迷わない）
  let best: [ContextId, number] | undefined;
  for (const [id, c] of Object.entries(contexts) as [
    ContextId,
    (typeof contexts)[ContextId],
  ][])
    for (const p of c.files)
      if (
        (file === p || (p.endsWith("/") && file.startsWith(p))) &&
        (!best || p.length > best[1])
      )
        best = [id, p.length];
  return best?.[0];
}

/** import の一覧。type だけの import は別に数える（実行時には頼らないが、知識には頼っている） */
export function imports(file: string, src: string) {
  const out: { to: string; typeOnly: boolean }[] = [];
  for (const m of src.matchAll(
    /^import\s+(type\s+)?[^;]*?from\s+"(\.[^"]+)"/gms,
  )) {
    let to = normalize(join(dirname(file), m[2]))
      .split("\\")
      .join("/");
    to =
      [to + ".ts", to + ".tsx", to + "/index.ts", to].find((x) =>
        code.has(x),
      ) ?? to;
    out.push({ to, typeOnly: !!m[1] });
  }
  return out;
}
const edges = files.flatMap((f) =>
  imports(f, code.get(f)!).map((e) => ({ from: f, ...e })),
);

/** 輪（循環）を探す。見つけた輪を「a → b → a」の文で返す */
export function cycles(list: { from: string; to: string }[]) {
  const next = new Map<string, string[]>();
  for (const e of list) next.set(e.from, [...(next.get(e.from) ?? []), e.to]);
  const found = new Set<string>();
  const walk = (n: string, path: string[]) => {
    for (const m of next.get(n) ?? []) {
      const i = path.indexOf(m);
      if (i >= 0) {
        const ring = path.slice(i);
        const start = ring.indexOf(ring.toSorted()[0]);
        found.add(
          [
            ...ring.slice(start),
            ...ring.slice(0, start),
            ring.toSorted()[0],
          ].join(" → "),
        );
      } else if (path.length < 30) walk(m, [...path, m]);
    }
  };
  for (const f of next.keys()) walk(f, [f]);
  return [...found].toSorted();
}

/** SQL に出てくる表の名前（ファイルごと） */
export function tablesIn(src: string) {
  const out = new Set<string>();
  for (const m of src.matchAll(
    /\b(?:FROM|JOIN|INTO|UPDATE|TABLE(?:\s+IF\s+NOT\s+EXISTS)?|ON)\s+([a-z_]+)\b/g,
  ))
    out.add(m[1]);
  return out;
}
const ownerOf = (t: string) =>
  tables[t] ?? (t.startsWith("content_") ? tables["content_*"] : undefined);

/** import・export の行を除く（import * as React や { Tabs as T } は型の決めつけではない） */
const withoutImports = (c: string) =>
  c.replace(/^(import|export)\s[^;]*?from\s+"[^"]+";?/gms, "");

// ---- 基準の表（減るだけ）と例外 -------------------------------------------------

type Baseline = Record<string, number>;
const baseline: Baseline = JSON.parse(
  readFileSync("tests/baseline.json", "utf8"),
);
/** 元の版（直前のコミット）の基準。PR やコミットの中で基準を書き上げても通さない */
function baseOf(): Baseline | null {
  try {
    return JSON.parse(
      execFileSync("git", ["show", "HEAD:tests/baseline.json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  } catch {
    return null;
  }
}
const counts: Baseline = {
  // as での型の決めつけ（as const を除く）。値の確かめを通らずに型を作る道になる
  as: [...code.values()].reduce(
    (s, c) =>
      s +
      [...withoutImports(c).matchAll(/\bas (?!const\b)[A-Z][\w<>[\]|, ]*/g)]
        .length,
    0,
  ),
  // ブラウザの確認・知らせの窓。画面が止まり、スマホで使いにくい
  dialogs: [...code]
    .filter(([f]) => f.startsWith("app/"))
    .map(([, c]) => c)
    .reduce(
      (s, c) =>
        s +
        [...c.matchAll(/(?<![.\w]|function )(alert|confirm|prompt)\(/g)].length,
      0,
    ),
  // type だけの import の輪（実行時の輪は 0 で固定）
  typeCycles: cycles(edges).length,
  // 古い表を、持ち主のコンテキストの外から触っている数
  sharedTables: Object.values(tables).reduce(
    (s, t) => s + t.files.filter((f) => contextOf(f) !== t.owner).length,
    0,
  ),
};

test("決まり R1 依存の向き：domain は外（server・app・node・フレームワーク）に頼らない", () => {
  const domain = files.filter((f) => f.startsWith("domain/"));
  assert.ok(
    domain.length >= 5,
    "構造の試験が domain のファイルを読めていません",
  );
  for (const f of domain) {
    const bad = [...code.get(f)!.matchAll(/from\s+"([^"]+)"/g)]
      .map((m) => m[1])
      .filter((m) => !m.startsWith("./") && m !== "zod");
    assert.deepEqual(
      bad,
      [],
      `src/${f}：domain は ./ と zod だけを import できます。DB・画面・時計に頼る処理は server/ に置き、値は引数で受け取ってください`,
    );
    assert.doesNotMatch(
      code.get(f)!,
      /Date\.now\(\)|new Date\(\)|Math\.random\(/,
      `src/${f}：domain の決まりは時計と乱数を直接読みません。now を引数で受け取ってください（同じ入力なら同じ答えにするため）`,
    );
  }
});

test("決まり R2 依存の向き：server は app に頼らず、ブラウザの画面は server を type でだけ読む", () => {
  for (const e of edges) {
    if (e.from.startsWith("server/") || e.from.startsWith("domain/"))
      assert.ok(
        !e.to.startsWith("app/"),
        `src/${e.from} → src/${e.to}：server と domain から app を import しません。共通の物は domain/ に移してください`,
      );
    if (
      code.get(e.from)!.startsWith('"use client"') &&
      e.to.startsWith("server/")
    )
      assert.ok(
        e.typeOnly,
        `src/${e.from}：ブラウザで動く画面は server を import type でだけ読めます。データは /api から受け取ってください`,
      );
  }
});

test("決まり R3 import の輪を作らない（実行時は 0、type だけの輪は減るだけ）", () => {
  assert.ok(
    edges.length >= 60,
    `構造の試験が import を ${edges.length} 本しか見つけていません`,
  );
  const runtime = cycles(edges.filter((e) => !e.typeOnly));
  assert.deepEqual(
    runtime,
    [],
    "import の輪があります。共通の部分を domain/ か、輪の外の新しいファイルに移してください",
  );
});

test("決まり R4 境界づけられたコンテキスト：ほかのコンテキストは、許された物だけを import する", () => {
  const unknown = files.filter((f) => !contextOf(f));
  assert.deepEqual(
    unknown,
    [],
    "どのコンテキストにも入っていないファイルがあります。tests/architecture.ts の contexts に足してください（持ち主のないファイルを作らない）",
  );
  const bad = edges
    .filter((e) => {
      const a = contextOf(e.from)!,
        b = contextOf(e.to);
      const uses = contexts[a].uses as readonly string[];
      return b && a !== b && !uses.includes("*") && !uses.includes(b);
    })
    .map(
      (e) =>
        `src/${e.from} → src/${e.to}（${contexts[contextOf(e.from)!].name} → ${contexts[contextOf(e.to)!].name}）`,
    );
  assert.deepEqual(
    bad,
    [],
    "許されていないコンテキストへ頼っています。app/ の入口で組み合わせるか、共有の核に移してください。tests/architecture.ts の uses を広げるのはオーナーに確かめてから",
  );
});

test("決まり R5 表の持ち主：表の名前を SQL に書いてよいのは、持ち主のファイルだけ", () => {
  let seen = 0;
  for (const f of files.filter((x) => x.startsWith("server/")))
    for (const t of tablesIn(code.get(f)!)) {
      if (
        /_no_(update|delete)$|_pin_version$|^pragma_|^(conflict|excluded|v|s|f|a|g|p)$/.test(
          t,
        )
      )
        continue;
      const o = ownerOf(t);
      if (!o) continue; // 別名・列名の取り違えは数えない
      seen++;
      assert.ok(
        o.files.includes(f),
        `src/${f} が表「${t}」に触っています。持ち主は「${contexts[o.owner].name}」（${o.files.join("・")}）です。そこの関数を呼んでください`,
      );
    }
  assert.ok(
    seen >= 30,
    `構造の試験が表の名前を ${seen} か所しか見つけていません`,
  );
  for (const f of files)
    for (const t of tablesIn(code.get(f)!))
      if (
        /^(exam|study|content)_[a-z_]+$/.test(t) &&
        !/_no_|_pin_|_at$/.test(t)
      )
        assert.ok(
          ownerOf(t),
          `表「${t}」の持ち主が決まっていません。tests/architecture.ts の tables に足してください`,
        );
});

test("決まり R6 値オブジェクトは domain/values.ts の parse でだけ作る", () => {
  for (const [f, c] of code) {
    for (const v of valueObjects)
      assert.doesNotMatch(
        c,
        new RegExp(`\\bas ${v}\\b`),
        `src/${f}：${v} を as で作れません。domain/values.ts の ${v}.parse(...) を通してください（入口で1回だけ確かめる）`,
      );
    if (!brandFiles.includes(f))
      assert.doesNotMatch(
        c,
        /\.brand</,
        `src/${f}：印のついた型（brand）は domain/values.ts（確かめる関数と同じ場所）に置きます`,
      );
  }
});

test("決まり R7 基準の表は減るだけ（増えたら落ち、減ったら基準も下げる。元の版より上げない）", () => {
  const base = baseOf();
  for (const [k, now] of Object.entries(counts)) {
    assert.ok(k in baseline, `tests/baseline.json に「${k}」がありません`);
    assert.ok(
      now <= baseline[k],
      `「${k}」が基準 ${baseline[k]} から ${now} に増えました。増やさずに書く方法を選んでください（基準を上げて通さない）`,
    );
    assert.ok(
      now >= baseline[k],
      `「${k}」が ${now} に減りました。tests/baseline.json の ${k} を ${now} に下げてください（空いた余地を次の変更に使わせない）`,
    );
    if (base && k in base)
      assert.ok(
        baseline[k] <= base[k],
        `tests/baseline.json の「${k}」が元の版の ${base[k]} より上がっています。基準は上げられません`,
      );
  }
});

test("決まり R8 例外は理由・期限・承認つき。期限切れと未承認は許さない", () => {
  const list: {
    rule: string;
    where: string;
    reason: string;
    until: string;
    approvedBy: string;
  }[] = JSON.parse(readFileSync("tests/exceptions.json", "utf8"));
  const today = new Date().toISOString().slice(0, 10);
  for (const e of list) {
    assert.ok(
      e.rule && e.where && e.reason?.length >= 10,
      `例外「${e.where}」に決まり・場所・理由（10字以上）を書いてください`,
    );
    assert.match(
      e.until ?? "",
      /^\d{4}-\d{2}-\d{2}$/,
      `例外「${e.where}」に期限（YYYY-MM-DD）を書いてください`,
    );
    assert.ok(
      e.until >= today,
      `例外「${e.where}」は ${e.until} に期限が切れました。直すか、オーナーに延長を頼んでください`,
    );
    assert.equal(
      e.approvedBy,
      "owner",
      `例外「${e.where}」はオーナーの承認がまだです（AI の係は自分で承認できません）`,
    );
  }
});

test("自己試験：構造の試験は、わざと書いた違反を見つける", () => {
  assert.deepEqual(
    cycles([
      { from: "a", to: "b" },
      { from: "b", to: "a" },
    ]),
    ["a → b → a"],
  );
  assert.deepEqual(
    [
      ...tablesIn(
        "SELECT * FROM exam_answers a JOIN study_events e ON e.x=a.y",
      ),
    ].toSorted(),
    ["e", "exam_answers", "study_events"],
  );
  assert.equal(contextOf("server/content/read.ts"), "content");
  assert.equal(contextOf("server/exams.ts"), "exam");
  assert.equal(contextOf("server/nowhere.ts"), undefined);
  assert.match(
    "const x = y as ExamId;",
    new RegExp(`\\bas ${valueObjects.find((v) => v === "ExamId")}\\b`),
  );
  assert.equal(
    [
      ..."alert(1); obj.confirm(2); confirm(3)".matchAll(
        /(?<![.\w]|function )(alert|confirm|prompt)\(/g,
      ),
    ].length,
    2,
  );
});

test("決まり R9 決まりは必ず守りに結びつく。docs/RULES.md は tests/rules.ts から作った物と同じ", async () => {
  const { rules } = await import("./rules");
  const { render, testNames } = await import("../scripts/rules");
  const names = testNames();
  assert.ok(
    names.length >= 40,
    `試験の名前を ${names.length} 個しか読めていません`,
  );
  for (const r of rules)
    for (const g of r.guards)
      assert.ok(
        names.some((n) => n.startsWith(g)),
        `決まり ${r.id} の守り「${g}」という試験が見つかりません。試験の名前を直したら tests/rules.ts も直してください`,
      );
  const ids = rules.map((r) => r.id);
  assert.equal(
    new Set(ids).size,
    ids.length,
    "tests/rules.ts の番号が重複しています",
  );
  assert.equal(
    readFileSync("docs/RULES.md", "utf8"),
    render(),
    "docs/RULES.md が古いです。npm run rules で作り直してください",
  );
});
