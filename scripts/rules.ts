import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { rules } from "../tests/rules";

// docs/RULES.md を tests/rules.ts から作る。手で書き換えない（試験「決まり R9」が食い違いを落とす）
export function testNames() {
  return readdirSync("tests")
    .filter((f) => f.endsWith(".test.ts"))
    .flatMap((f) =>
      [
        ...readFileSync("tests/" + f, "utf8").matchAll(/^test\(\s*"([^"]+)"/gm),
      ].map((m) => m[1]),
    );
}
export function render() {
  const names = testNames();
  const row = (r: (typeof rules)[number]) => {
    const found = r.guards.map((g) =>
      names.some((n) => n.startsWith(g))
        ? `「${g}…」`
        : `**見つからない：${g}**`,
    );
    const how =
      [...found, r.also].filter(Boolean).join("<br>") || "**機械の守りなし**";
    return `| ${r.id} | ${r.rule} | ${how} | ${r.manual ?? ""} |`;
  };
  const weak = rules.filter((r) => !r.guards.length).map((r) => r.id);
  return [
    "# 決まりと、それを守る仕組み",
    "",
    "自動で作る表（`npm run rules`）。元は `tests/rules.ts`。構造の決まりの正は `tests/architecture.ts`。",
    "",
    `機械の守りがない決まり：${weak.join("・") || "なし"}`,
    "",
    "| 番号 | 決まり | 守っている仕組み | 補い方 |",
    "|---|---|---|---|",
    ...rules.map(row),
    "",
  ].join("\n");
}
if (process.argv[1]?.endsWith("rules.ts")) {
  writeFileSync("docs/RULES.md", render());
  console.log("docs/RULES.md を作りました");
}
