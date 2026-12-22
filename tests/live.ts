import { claude, transcription, generation } from "../src/server/claude";
import { verify } from "../src/domain/question";
import { render } from "../src/server/pdf";
import { allow, digest, type Preview } from "../src/server/consent";
async function main() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  const run = (p: Preview) => claude(allow(p, digest(p)), controller, () => {});
  try {
    const p: Preview = {
      destination: "Anthropic / Claude Agent SDK",
      id: "plant",
      kind: "extract",
      model: "sonnet",
      numbers: [2],
      pages: [{ page: 2, text: "" }],
      images: [
        (await render("tests/fixtures/plant.pdf", 2)).toString("base64"),
      ],
      message: "",
      history: [],
    };
    const { pages } = transcription.parse(await run(p));
    if (!pages[0]?.text.includes("光合成")) throw Error();
    process.stdout.write("抽出成功\n");
    const { questions } = generation.parse(
      await run({ ...p, kind: "generate", images: [], pages }),
    );
    if (
      !questions.some((q) => {
        try {
          return !!verify(q, pages);
        } catch {
          return false;
        }
      })
    )
      throw Error();
    process.stdout.write("出題成功\n");
    const reply = await run({
      ...p,
      kind: "chat",
      images: [],
      pages,
      message: "水の通り道は？",
    });
    if (typeof reply !== "string" || !reply.includes("道管")) throw Error();
    process.stdout.write("相談成功\n");
  } finally {
    clearTimeout(timer);
  }
}
main().catch((e) => {
  process.stderr.write(
    "失敗 " +
      e.name +
      " " +
      String(e.message).match(
        /exit code [0-9]+|ENOENT|timed out|authentication|not logged in|Claude Code process exited with code [0-9]+|abort/i,
      )?.[0] +
      "\n",
  );
  process.exitCode = 1;
});
