import { materialsRoot, readMaterials } from "../src/server/materials";
const { books, problems } = readMaterials(process.argv[2] || materialsRoot());
for (const b of books)
  for (const c of b.chapters)
    console.log(
      `${b.title} ${c.dir}：できること${c.goals.length}、問題${c.questions.length}`,
    );
for (const p of problems) console.error("要修正　" + p);
if (problems.length || !books.length) process.exitCode = 1;
