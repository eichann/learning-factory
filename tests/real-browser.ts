import { chromium } from "playwright";
import assert from "node:assert/strict";
async function live() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const pc = await browser.newPage({
      viewport: { width: 1300, height: 900 },
    });
    pc.setDefaultTimeout(30000);
    const click = async (name: string) =>
      pc.getByRole("button", { name, exact: true }).first().click();
    await pc.goto("http://127.0.0.1:3210/pdf");
    await pc.getByText("＋ 教材を追加").click();
    await pc
      .locator("input[type=file]")
      .setInputFiles("tests/fixtures/plant.pdf");
    await click("PDFを開く");
    if (!(await pc.getByAltText("原本 2 ページ").count()))
      await pc.getByRole("button", { name: "→", exact: true }).click();
    await pc.getByAltText("原本 2 ページ").waitFor();
    await pc.reload();
    await pc.getByAltText("原本 2 ページ").waitFor();
    process.stdout.write("原本と位置OK\n");
    const approve = async () => {
      await click("許可して送信");
      await pc
        .getByRole("button", { name: "許可して送信" })
        .waitFor({ state: "hidden" });
      await pc
        .getByRole("button", { name: "停止" })
        .waitFor({ state: "hidden", timeout: 200000 });
      const status = await pc.getByRole("status").innerText();
      process.stdout.write(status.slice(0, 60) + "\n");
    };
    if (!(await pc.locator("article").filter({ hasText: "光合成" }).count())) {
      await click("画像を確認して抽出");
      await approve();
    }
    await pc.locator("article").filter({ hasText: "光合成" }).first().waitFor();
    if (
      !(await pc.getByRole("button", { name: "採用", exact: true }).count())
    ) {
      await click("本文を確認して出題");
      await approve();
    }
    await click("採用");
    await pc.waitForTimeout(500);
    await click("ここまでを試す");
    await pc.locator(".option").first().click();
    await click("迷った");
    await click("原文を見る");
    await pc.getByAltText("原本 2 ページ").waitFor();
    await pc.setViewportSize({ width: 390, height: 844 });
    assert(
      await pc.evaluate(() => document.documentElement.scrollWidth <= 390),
    );
    await click("原文を閉じる");
    await click("終了");
    await click("続きを読む →");
    await pc.locator("textarea").fill("水の通り道は何ですか？");
    await click("質問と本文を確認");
    await approve();
    await pc.reload();
    await pc
      .locator("section")
      .filter({ hasText: "Claudeに相談" })
      .getByText(/道管/)
      .first()
      .waitFor();
    process.stdout.write("実生成・採用・出典・相談再開OK\n");
  } finally {
    await browser.close();
  }
}
if (process.env.LF_LIVE === "1") live();
