import { chromium } from "playwright";
async function create() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    await page.setContent(
      "<style>@page {size:A5;margin:22mm}body{font:16px/2 sans-serif;color:#163d37}section{break-before:page}</style><h1>植物の観察</h1>学習ノート<section><h2>葉のはたらき</h2>植物は光合成で光のエネルギーを利用します。<p>光合成では、二酸化炭素と水から有機物がつくられ、酸素が放出されます。</p><p>根から吸収された水は、道管を通って葉に届きます。</p><p>印刷ページ 1</p></section><section><h2>次の章</h2>種子の観察</section>",
    );
    await page.pdf({
      path: "tests/fixtures/plant.pdf",
      preferCSSPageSize: true,
    });
  } finally {
    await browser.close();
  }
}
create();
