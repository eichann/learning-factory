import { snapshot } from "../src/server/snapshot";
const [source, target] = process.argv.slice(2);
if (!source || !target)
  throw Error("コピー元と空のコピー先を指定してください。");
snapshot(source, target);
process.stdout.write("DBと原本を照合しました。\n");
