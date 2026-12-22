const $ = (s) => document.querySelector(s);
const app = $("#app"),
  sheet = $("#sheet");
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const resources = [
  {
    title: "ドメイン駆動設計入門",
    subject: "ソフトウェア設計",
    color: "#8771cb",
    pos: 42,
    total: 120,
    chapters: [
      "モデルと言葉",
      "値オブジェクト",
      "同一性とエンティティ",
      "集約の境界",
    ],
    passages: [
      [
        "言葉の意味を揃える",
        "「顧客」が契約者を指すのか、サービスを使う人を指すのか。同じ言葉でも、業務によって意味は変わります。",
        "開発者と業務の専門家が同じ意味で使える言葉を選び、会話とコードの両方で使います。",
      ],
      [
        "値で判断する",
        "千円札を一枚、同額の別の千円札と交換します。支払い金額に注目するとき、二枚の記番号の違いは重要でしょうか。",
        "値オブジェクトは、必要な属性の値がすべて一致すれば同じものとして扱います。",
      ],
      [
        "何を「同じもの」として追いかけるか",
        "引っ越しをして住所が変わっても、同じ人の会員登録を使い続けられます。会員の同一性は、住所に依存していないからです。",
        "エンティティは、属性の値が変わっても同一の対象として追跡します。",
        "一方、注文の配送先を新しい住所に置き換えるだけなら、住所自体を追跡する必要はありません。この場合、住所は値オブジェクトとして表現できます。",
      ],
      [
        "注文と明細をまとめる",
        "注文に新しい明細を加えると、合計金額も変わります。更新の途中で合計だけが古いままだと、正しく決済できません。",
        "集約は、一緒に整合性を保つ必要がある対象をまとめる単位です。",
      ],
    ],
  },
  {
    title: "行政法の基礎",
    subject: "行政書士",
    color: "#de9257",
    pos: 86,
    total: 142,
    chapters: ["行政と法", "行政行為の効力と取消し", "行政手続", "行政救済"],
    passages: [
      [
        "行政と法律",
        "許認可を受けるとき、どのような要件があるかを法律から読み取ることができます。",
        "行政活動を法に基づいて行う考え方を、法律による行政の原理といいます。",
      ],
      [
        "行政行為の効力",
        "ある処分に違法な点が見つかりました。そのことだけで、処分の効力はただちに失われるのでしょうか。",
        "取り消し得る行政行為は、権限のある機関によって取り消されるまで有効として扱われます。",
        "初めから効力を持たない無効な行為とは区別しましょう。",
      ],
      [
        "手続を通じた公正さ",
        "結論に至るまでの過程も、公正な行政を考えるうえで重要な要素です。",
        "行政手続には、判断の過程を明らかにして透明性を高める役割があります。",
      ],
      [
        "不服を申し立てる",
        "処分に不服があるとき、救済を求める手段が用意されています。",
        "行政機関への審査請求と裁判所への訴えは、異なる手続です。",
      ],
    ],
  },
  {
    title: "はじめての量子力学",
    subject: "物理学",
    color: "#508bc6",
    pos: 18,
    total: 96,
    chapters: ["古典物理の限界", "波と粒子の二重性", "確率と観測", "不確定性"],
    passages: [
      [
        "光のエネルギー",
        "光と物質の相互作用に目を向けると、古典的な考え方だけでは説明しにくい現象があります。",
        "光子のエネルギーは光の振動数に比例します。",
      ],
      [
        "一つずつ届く電子",
        "小さな穴を二つ開けた板に向けて、電子を一つずつ飛ばします。その向こうのスクリーンには、点が一つずつ記録されます。",
        "電子を一つずつ送っても、経路を区別しない条件では、検出位置の分布に干渉縞が現れます。",
        "一回ごとの記録と、たくさんの記録を積み重ねたときの模様を区別して考えましょう。",
      ],
      [
        "確率を読む",
        "同じ実験を繰り返しても、電子が到着する場所は一つに決まりません。",
        "波動関数の絶対値の二乗は、位置の確率密度を表します。",
      ],
      [
        "位置と運動量",
        "狭い領域に波を閉じ込めるには、異なる波長を重ね合わせる必要があります。",
        "位置と運動量の不確かさの積には下限があります。",
      ],
    ],
  },
  {
    title: "植物の観察ノート",
    subject: "生物学",
    color: "#57916b",
    pos: 2,
    total: 3,
    chapters: ["植物のしくみ", "葉のはたらき", "水の通り道"],
    passages: [
      [
        "光と葉",
        "日当たりのよい場所に葉を広げる植物を観察しましょう。",
        "植物は光合成に光のエネルギーを利用します。",
      ],
      [
        "光合成のしくみ",
        "明るい日中、植物の葉ではどのような変化が起きているでしょうか。",
        "植物は光のエネルギーを用い、二酸化炭素と水から有機物をつくり、酸素を放出します。",
      ],
      [
        "根から葉へ",
        "根と葉は植物の中の細い通路でつながっています。",
        "根から吸収した水は道管を通って葉に届きます。",
      ],
    ],
  },
];
const points = [
  [6, 24, 42, 69],
  [12, 86, 98, 116],
  [3, 18, 45, 66],
  [1, 2, 3],
];
const prompts = [
  [
    0,
    2,
    "住所が変わったとき、住所は必ずエンティティとして扱うべきでしょうか？",
    [
      "はい。値が変わるものは必ずエンティティになる",
      "いいえ。住所自体の同一性を追跡するかで決まる",
      "はい。住所に複数の属性があるため",
    ],
    1,
    "転居しても同じ会員であることと、配送先の住所を追跡することは別の判断です。配送先を置き換えるだけなら、値オブジェクトで表現できます。",
  ],
  [
    1,
    1,
    "取り消し得る行政行為は、取り消されるまでどう扱われますか？",
    ["有効として扱われる", "当然に無効になる", "効力が自動で停止する"],
    0,
    "違法な点があることだけで当然に無効とは限りません。無効な行政行為と区別します。",
  ],
  [
    2,
    1,
    "二重スリットに電子を一つずつ送った場合、経路を区別しなければ何が現れますか？",
    ["二本の直線", "一様な分布", "干渉縞"],
    2,
    "一つずつの到着は点ですが、十分な回数を重ねると波の性質を示す縞模様が現れます。",
  ],
  [
    0,
    1,
    "二つの値オブジェクトを同じものとみなす基準は何ですか？",
    [
      "必要な属性の値がすべて一致する",
      "作成した日時が一致する",
      "保存先が同じである",
    ],
    0,
    "金額なら金額と通貨など、その値を構成する属性を比べます。個体を識別する番号は必要ありません。",
  ],
  [
    2,
    0,
    "光の振動数が2倍になると、光子1個のエネルギーはどうなりますか？",
    ["半分になる", "2倍になる", "変わらない"],
    1,
    "光子のエネルギーは振動数に比例するので、振動数を2倍にするとエネルギーも2倍になります。",
  ],
  [
    3,
    1,
    "光合成に使われる二つの材料は何でしょう？",
    ["酸素と水", "二酸化炭素と水", "窒素と酸素"],
    1,
    "光のエネルギーを利用して二酸化炭素と水から有機物をつくります。",
  ],
];
const navItems = [
  ["home", "ホーム"],
  ["books", "教材ライブラリ"],
  ["review", "復習"],
  ["chart", "学習記録"],
];
let view = "home",
  previous = "home",
  week = 0,
  book = 0,
  selectedTab = "すべて",
  saved = new Set(),
  chapter = [2, 1, 1, 1],
  count = 3,
  focusMode = false;
let queue = [0, 1, 2, 3, 4],
  session = null,
  historyLog = [],
  talks = {},
  timer;
const buttons = (id, name, symbol, cl = "") =>
  `<button ${id === "add" ? 'aria-label="教材を追加"' : ""} class="btn ${cl}" data-act="${id}">${symbol ? icon(symbol, 18) : ""}${name}</button>`;
const small = (id, name, symbol, cl = "") =>
  `<button type="button" class="icon ${cl}" data-act="${id}" title="${name}" aria-label="${name}">${icon(symbol)}</button>`;
const call = (id, name) =>
  `<button class="btn solid" data-act="${id}">${name}${icon("right", 19)}</button>`;
const bookmark = (i) =>
  `<button class="icon mark" data-act="save:${i}" aria-label="${saved.has(i) ? "保存を解除" : "あとで読む"}　${resources[i].title}" aria-pressed="${saved.has(i)}">${icon("bookmark", 18, saved.has(i) ? "currentColor" : "none")}</button>`;
const progress = (n, c) =>
  `<div class="meter"><i style="width:${n}%;background:${c}"></i></div>`;
function header() {
  return `<header><div class="top"><button class="brand" data-act="home">${logo}Learning Factory</button>
<nav>${navItems.map(([key, label]) => `<button data-act="${key}" ${view === key ? 'aria-current="page"' : ""}>${icon(key, 19)}<span>${label}</span>${key === "review" && queue.length ? "<em>" + queue.length + "</em>" : ""}</button>`).join("")}</nav>
<div class="tools">${small("search", "教材を検索", "search")}<b></b><button class="avatar" data-act="profile" aria-label="プロフィールとデモの設定">阿</button></div></div></header>`;
}
function cards(list) {
  return `<div class="cards">${list
    .map((i) => {
      const b = resources[i],
        percent = Math.round((b.pos / b.total) * 100);
      return `<article class="tile"><div class="cover">${cover(i)}</div>
<div class="meta"><h3><button data-act="read:${i}">${b.title}</button></h3><p>第${chapter[i] + 1}章　${b.chapters[chapter[i]]}</p><div class="pbar">${progress(percent, b.color)}<strong>${percent}%</strong></div></div>${bookmark(i)}</article>`;
    })
    .join("")}</div>`;
}
function weekPanel() {
  const now = !week,
    days = now
      ? [1, 1, 0, 1, +(historyLog.length > 0), 0, 0]
      : [1, 0, 1, 1, 0, 1, 1];
  return `<section class="week panel"><div class="line"><h3>${now ? "今週" : "先週"}の学習</h3><button class="icon" data-act="week" aria-label="${now ? "先週" : "今週"}を表示">${icon(now ? "prev" : "next", 18)}</button></div>
<div class="days">${days.map((d, i) => `<div class="${now && i === 4 ? "today" : ""}"><span>${"月火水木金土日"[i]}</span><b class="${d ? "done" : ""}" aria-label="12月${(now ? 14 : 7) + i}日 ${d ? "学習済み" : ""}">${d ? icon("check", 18) : (now ? 14 : 7) + i}</b></div>`).join("")}</div>
<div class="numbers"><div><span>${icon("clock", 16)}学習時間</span><strong>${now ? "1" : "2"}<small>時間</small>${now ? 24 + historyLog.length : 35}<small>分</small></strong></div>
<div><span>${icon("layers", 16)}解いた問題</span><strong>${now ? 32 + historyLog.length : 58}<small>問</small></strong></div></div></section>`;
}
function home() {
  return `<main><div class="pagehead"><div><p class="date">12月18日（金）</p><h1>おはようございます、阿部さん${sunrise}</h1></div>${buttons("add", "<span>教材を追加</span>", "plus", "outline add")}</div>
<div class="dashboard"><section class="hero"><div class="scene">${landscape()}</div><div class="intro">
<div class="tag">${icon(queue.length ? "review" : "check", 17)}${queue.length ? "今日の復習" : "復習完了"}</div>
<h2>${queue.length ? "昨日の学びを振り返る" : "今日の復習は完了です"}</h2>
<div class="facts">${queue.length ? icon("layers", 18) + queue.length + "問<i></i>" + icon("clock", 18) + "約" + Math.max(1, queue.length - 1) + "分" : "気になる教材の続きを読むことができます。"}</div>
${queue.length ? call("begin", daily ? "復習を再開" : "復習を始める") : call("read:0", "続きを読む")}</div></section>${weekPanel()}</div>
<div class="sectiontitle"><h2>学習を続ける</h2><button class="link" data-act="books">すべて見る ${icon("next", 16)}</button></div>${cards(count === 4 ? [3, 0, 1] : [0, 1, 2])}</main>`;
}

function library() {
  const list = Array.from({ length: count }, (_, i) => i).filter(
    (i) => selectedTab === "すべて" || saved.has(i),
  );
  return `<main><div class="pagehead"><h1>教材ライブラリ</h1>${buttons("add", "<span>教材を追加</span>", "plus", "outline add")}</div>
 <div class="line facets"><div class="inline">${["すべて", "あとで読む"].map((t) => `<button class="btn" aria-pressed="${t === selectedTab}" data-act="filter:${t}">${t}　${t === "すべて" ? count : saved.size}</button>`).join("")}</div>${small("search", "教材を検索", "search")}</div>
 ${list.length ? cards(list) : '<div class="panel blank">' + icon("bookmark", 36) + "<h3>あとで読みたい教材を保存できます</h3><p>表紙の右上にあるしおりを押すと、ここに並びます。</p>" + buttons("filter:すべて", "教材を見る", "", "outline") + "</div>"}</main>`;
}
function review() {
  return `<main class="narrow"><div class="pagehead"><h1>復習</h1></div><section class="panel block"><div class="line"><div><h2>今日の復習</h2><p class="muted">${queue.length ? "残り " + queue.length + " 問　・　約 " + Math.max(1, queue.length - 1) + " 分" : "今日の分はすべて終わりました。"}</p></div>${queue.length ? call("begin", daily ? "再開する" : "始める") : buttons("home", "ホームへ", "home", "outline")}</div>
 ${resources
   .map((b, i) => {
     const n = queue.filter((q) => prompts[q][0] === i).length;
     return !n
       ? ""
       : `<div class="row"><div class="mini">${cover(i)}</div><div><h3>${b.title}</h3><p class="muted">${b.subject}</p></div><b>${n} 問</b></div>`;
   })
   .join("")}</section>
 <h2 class="sectiontitle">次の復習予定</h2><div class="panel block"><div class="line"><span>12月19日（土）</span><strong>${3 + historyLog.length} 問</strong></div><div class="row"><span>12月20日（日）</span><b>4 問</b></div></div></main>`;
}
function stats() {
  const times = week
    ? [36, 0, 23, 38, 0, 26, 32]
    : [28, 22, 0, 34, historyLog.length, 0, 0];
  return `<main class="narrow"><div class="pagehead"><h1>学習記録</h1></div>${weekPanel()}<section class="panel block"><h3>1日ごとの学習時間</h3><div class="histogram">${times.map((n, i) => `<div><span>${n}分</span><i style="height:${n * 3 + 2}px"></i><span>${"月火水木金土日"[i]}</span></div>`).join("")}</div></section>
 <h2 class="sectiontitle">今日の解答</h2><section class="panel block">${historyLog.length ? historyLog.map((a) => `<div class="row"><div><span class="muted">${resources[prompts[a.id][0]].title}</span><p>${prompts[a.id][2]}</p></div><b>${a.ok ? "正解" : "誤答"}・${a.trust}</b></div>`).join("") : '<p class="muted">問題に答えると、正誤と自信をここで振り返れます。</p>'}</section></main>`;
}
function excerpt(i, c) {
  const [heading, first, key, last] = resources[i].passages[c];
  return `<div class="reading"><div class="tag">第${c + 1}章　${resources[i].chapters[c]}</div><h2>${heading}</h2><p>${first}</p><p><mark>${key}</mark></p>${last ? "<p>" + last + "</p>" : ""}</div>`;
}
function reader() {
  const i = book,
    b = resources[i],
    c = chapter[i];
  return `<div class="subhead"><div class="bar">${small("back", "教材を閉じる", "left")}<b>${b.title}</b><div class="inline">${small("toc", "目次", "list")}${bookmark(i)}${small("focus", focusMode ? "サイドバーを表示" : "集中して読む", "focus", "desk")}</div></div></div>
 <main class="reader ${focusMode ? "focus" : ""}"><div class="paper panel">
 <div class="line muted"><span>${icon("book", 16)}　${b.subject}</span><span>PDF　${b.pos} / ${b.total}</span></div>${progress(Math.round((b.pos / b.total) * 100), b.color)}
 ${excerpt(i, c)}
 <div class="turn">${c ? buttons("chapter:" + (c - 1), "前の章", "prev") : "<span></span>"}${c < b.chapters.length - 1 ? buttons("chapter:" + (c + 1), "次の章", "next") : "<span>最終章</span>"}</div></div>
 <aside><section class="panel block"><h3>ここまでの理解を確認</h3><p class="muted">本文を閉じて、1問に挑戦します。</p>${call("try", "ここまでを試す")}</section>${chat()}</aside>
 <div class="readerbar">${buttons("consult", "相談", "spark", "outline")}${call("try", "ここまでを試す")}</div></main>`;
}
function chat() {
  let turns = talks[book + "-" + chapter[book]] || [];
  return `<section class="panel block chat"><div class="line"><h3 class="chatLabel">${icon("spark", 21)} Claude に相談</h3><span class="badge">デモ</span></div>
 <p class="muted">参照中　PDF p. ${resources[book].pos}</p>
 <div class="thread" aria-live="polite">${turns.map(([q, a]) => `<p class="bubble">${esc(q)}</p><p>${a}</p>`).join("")}</div>
 <div class="suggest">${buttons("ask:0", "要点を教えて")}${buttons("ask:1", "別の例で説明して")}</div>
 <form class="chatForm"><input name="message" aria-label="教材について質問" placeholder="この章について質問…" maxlength="300" required>${small("ask", "質問を送信", "up")}</form><small>送信せず、回答例を表示します。</small></section>`;
}
function ask(question) {
  if (!question.trim()) return;
  const c = chapter[book],
    t = resources[book].passages[c];
  const examples = [
    "会員の名前が変わっても会員番号で同じ人を追えるとき、何を同一とみなしているか考えてみましょう。",
    "例えば、処分を受けた人が異議を唱えることと、処分そのものが取り消されることを分けて考えてみましょう。",
    "雨粒の落ちる場所は一滴ずつ違っていても、たくさんの跡から分布の形が見える、と考えてみてください。",
    "透明なコップに色水を入れ、白い花を挿すと、水が移動した様子を観察できます。",
  ];
  (talks[book + "-" + c] ??= []).push([
    question,
    question.includes("例") ? examples[book] : t[2],
  ]);
  const el = sheet.open ? sheet.querySelector(".chat") : $(".chat");
  el.outerHTML = chat();
  const thread = (sheet.open ? sheet : app).querySelector(".thread");
  thread.scrollTop = thread.scrollHeight;
}

let daily = null;
function begin(isDaily) {
  if (isDaily && daily) session = daily;
  else {
    const ids = isDaily ? [...queue] : [practiceId()];
    session = {
      daily: isDaily,
      ids,
      at: 0,
      chosen: -1,
      reveal: !isDaily,
      trust: "",
      answers: [],
    };
    if (isDaily) daily = session;
  }
  go("quiz");
}
function practiceId(bookIndex = book) {
  const c = chapter[bookIndex];
  let id = prompts.findIndex((q) => q[0] === bookIndex && q[1] === c);
  if (id >= 0) return id;
  const key = resources[bookIndex].passages[c][2];
  prompts.push([
    bookIndex,
    c,
    "この章の要点を最もよく表しているのはどれですか？",
    [
      key,
      resources[bookIndex].passages[
        (c + 1) % resources[bookIndex].passages.length
      ][2],
    ],
    0,
    key,
  ]);
  return prompts.length - 1;
}
function quiz() {
  const s = session,
    id = s.ids[s.at],
    q = prompts[id],
    done = s.at >= s.ids.length;
  const head = `<div class="subhead"><div class="bar">${small("exit", "終了", "close")}<b>${s.daily ? "今日の復習" : "確認問題"}</b><div class="qprogress">${progress((100 * (s.at + Number(!!s.trust && !done))) / s.ids.length, "#398466")}</div><span>${Math.min(s.at + 1, s.ids.length)} / ${s.ids.length}</span></div></div>`;
  if (done) {
    const score = s.answers.filter((a) => a.ok).length;
    return (
      head +
      `<main class="finish panel"><div class="finart">${landscape()}</div><div class="endtext"><h1>おつかれさまでした！</h1><p>全${s.answers.length}問中、${score}問正解しました。</p>
  ${s.answers.map((a) => `<div class="line"><span>${resources[prompts[a.id][0]].title}</span><span>${a.trust}・${a.ok ? "正解" : "誤答"}</span></div>`).join("")}
  <p class="muted">次の復習は明日、12月19日です。</p>${call("exit", s.daily ? "ホームに戻る" : "教材に戻る")}</div></main>`
    );
  }
  const [i, c, title, choices, correct, why] = q,
    ok = s.chosen === correct;
  return (
    head +
    `<main class="question"><div class="eyebrow"><i style="background:${resources[i].color}"></i>${resources[i].title}</div><h1>${title}</h1>
 ${
   !s.reveal
     ? `<section class="think"><div class="recall"><div>${icon("flash", 30)}</div><p>まずは頭の中で答えてみましょう。</p></div>${call("reveal", "選択肢を開く")}</section>`
     : s.trust
       ? `<section class="panel result"><div class="answer ${ok ? "" : "wrong"}"><strong>${icon(ok ? "check" : "review", 20)}${ok ? "正解です" : "もう一度、確認しましょう"}</strong><h3>${choices[correct]}</h3></div><div class="reason">${!ok ? '<div class="muted">あなたの回答　' + choices[s.chosen] + "</div>" : ""}<p>${why}</p><blockquote>${resources[i].passages[c][2]}</blockquote><button class="link" data-act="source">${icon("book", 17)} 原文を見る　p. ${points[i][c]}${icon("next", 15)}</button></div></section>
 <div class="line after"><span class="muted">次の復習　12月19日</span>${call("advance", s.at === s.ids.length - 1 ? "結果を見る" : "次の問題")}</div>`
       : `<div class="choices">${choices.map((str, k) => `<button aria-pressed="${s.chosen === k}" data-act="choose:${k}"><span>${k + 1}</span>${str}${s.chosen === k ? icon("check", 22) : ""}</button>`).join("")}</div><div class="confidence"><p>${s.chosen === -1 ? "答えを一つ選んでください" : "自信を選んで回答を確定"}</p><div>${["自力", "迷った", "わからない"].map((v) => `<button class="btn outline" data-act="answer:${v}" ${s.chosen === -1 ? "disabled" : ""}>${v}</button>`).join("")}</div></div>`
 }
 <button class="flag" data-act="flag">${icon("flag", 15)}問題がおかしい</button></main>`
  );
}
function advance() {
  if (session.daily) queue = queue.filter((k) => k !== session.ids[session.at]);
  session.at++;
  session.chosen = -1;
  session.reveal = !session.daily;
  session.trust = "";
  if (session.at >= session.ids.length && session.daily) daily = null;
  go("quiz");
}
function modal(title, body, style = "") {
  if (sheet.open) sheet.close();
  sheet.className = style;
  sheet.innerHTML = `<div class="line modalhead"><h2 id="sheetTitle">${title}</h2>${small("dismiss", "閉じる", "close")}</div>${body}`;
  sheet.showModal();
  sheet.scrollTop = 0;
}
function notice(message) {
  clearTimeout(timer);
  $("#toast").textContent = message;
  $("#toast").classList.add("pop");
  timer = setTimeout(() => $("#toast").classList.remove("pop"), 2400);
}
function searchList(q) {
  const hits = resources
    .slice(0, count)
    .map((b, i) => ({ ...b, i }))
    .filter((b) =>
      (b.title + b.subject + b.chapters.join("")).includes(q.trim()),
    );
  return (
    hits
      .map(
        (b) =>
          `<button class="row" data-act="read:${b.i}"><div class="mini">${cover(b.i)}</div><div>${b.title}<p class="muted">${b.subject}</p></div>${icon("next", 18)}</button>`,
      )
      .join("") || '<p class="muted">該当する教材がありません。</p>'
  );
}
function importDemo(stage) {
  if (stage === 0)
    modal(
      "教材を追加",
      `<p class="muted">デモではサンプルPDFで取り込みを体験できます。実際のファイルは送信されません。</p><div class="sample">${cover(3)}</div><div class="row">${icon("file", 25)}<div><strong>植物の観察ノート.pdf</strong><p class="muted">生物学　・　3ページ</p></div></div><div class="actions">${call("import:1", "ページを選ぶ")}</div>`,
    );
  if (stage === 1)
    modal(
      "ページを選ぶ",
      `<p class="muted">復習したいページを1つ選んでください。</p>${resources[3].chapters.map((v, i) => `<label class="pick"><input type="radio" name="page" value="${i}" ${chapter[3] === i ? "checked" : ""}><span>p. ${i + 1}</span> ${v}</label>`).join("")}<div class="actions">${buttons("import:0", "戻る")}${call("import:2", "本文をプレビュー")}</div>`,
    );
  if (stage === 2) {
    chapter[3] = Number(sheet.querySelector("input:checked").value);
    resources[3].pos = chapter[3] + 1;
    modal(
      "抽出した本文を確認",
      `<span class="badge">デモ用の抽出例</span>${excerpt(3, chapter[3])}<div class="actions">${buttons("import:1", "戻る")}${call("import:3", "問題を確認")}</div>`,
    );
  }
  if (stage === 3) {
    const q = prompts[practiceId(3)];
    modal(
      "問題を確認",
      `<span class="badge">問題例　1 / 1</span><h3 class="sampleQ">${q[2]}</h3>${q[3].map((s, i) => `<p class="pick">${i === q[4] ? icon("check", 18) : "・"} ${s}</p>`).join("")}<blockquote>${q[5]}</blockquote><p class="muted">解答を先に見たので、初回は練習扱いです。</p><div class="actions">${buttons("import:2", "戻る")}${call("take", "採用して読む")}</div>`,
    );
  }
}
function go(next, keep = false) {
  $("#toast").classList.remove("pop");
  if (sheet.open) sheet.close();
  if (next !== view && next !== "reader" && next !== "quiz") previous = next;
  view = next;
  const immersive = ["reader", "quiz"].includes(view);
  app.innerHTML =
    (immersive ? "" : header()) +
    { home, books: library, review, chart: stats, reader, quiz }[view]();
  document.title =
    (navItems.find((t) => t[0] === view)?.[1] ||
      (view === "quiz" ? "演習" : resources[book].title)) +
    " | Learning Factory";
  if (!keep) {
    window.scrollTo(0, 0);
    const main = $("main");
    main.tabIndex = -1;
    main.focus({ preventScroll: true });
  }
}
function act(code) {
  const [a, v] = code.split(":"),
    n = Number(v);
  if (navItems.some(([k]) => k === a)) {
    go(a);
    return;
  }
  switch (a) {
    case "profile":
      modal(
        "阿部さんの学習スペース",
        `<span class="badge">インタラクティブデモ</span><p class="detail">画面内の学習記録・教材・AI回答はサンプルです。実際のデータには影響せず、再読み込みで初期状態に戻ります。</p>${buttons("reset", "デモを最初からやり直す", "review", "outline")}`,
      );
      break;
    case "reset":
      location.reload();
      break;
    case "search":
      modal(
        "教材を検索",
        `<input id="searchBox" type="search" placeholder="教材名、科目、章で検索" aria-label="検索語"><div id="matches">${searchList("")}</div>`,
      );
      $("#searchBox").focus();
      break;
    case "week":
      week = 1 - week;
      go(view, true);
      break;
    case "filter":
      selectedTab = v;
      go(view, true);
      break;
    case "save":
      saved.has(n) ? saved.delete(n) : saved.add(n);
      go(view, true);
      notice(
        saved.has(n) ? "「あとで読む」に保存しました" : "保存を解除しました",
      );
      break;
    case "read":
      previous = view;
      book = n;
      focusMode = false;
      go("reader");
      break;
    case "toc":
      modal(
        "目次",
        resources[book].chapters
          .map(
            (c, k) =>
              `<button class="row ${k === chapter[book] ? "active" : ""}" data-act="chapter:${k}">第${k + 1}章　${c}<b>p. ${points[book][k]}</b></button>`,
          )
          .join(""),
      );
      break;
    case "chapter":
      chapter[book] = n;
      resources[book].pos = points[book][n];
      go("reader");
      break;
    case "consult":
      modal("教材について質問", chat(), "consult");
      break;
    case "ask":
      ask(
        v === undefined
          ? (sheet.open ? sheet : app).querySelector("form input").value
          : ["要点を教えて", "別の例で説明して"][n],
      );
      break;
    case "focus":
      focusMode = !focusMode;
      go("reader", true);
      break;
    case "back":
      go(previous);
      break;
    case "begin":
      begin(true);
      break;
    case "try":
      begin(false);
      break;
    case "reveal":
      session.reveal = true;
      go("quiz");
      break;
    case "choose":
      session.chosen = n;
      go("quiz", true);
      document
        .querySelector('[data-act="choose:' + n + '"]')
        .focus({ preventScroll: true });
      break;
    case "answer": {
      if (session.trust || session.chosen === -1) return;
      const id = session.ids[session.at],
        result = { id, trust: v, ok: session.chosen === prompts[id][4] };
      session.trust = v;
      session.answers.push(result);
      historyLog.push(result);

      go("quiz");
      break;
    }
    case "advance":
      advance();
      break;
    case "exit":
      go(session.daily ? "home" : "reader");
      break;
    case "source": {
      const [i, c] = prompts[session.ids[session.at]];
      modal(
        "原文を見る",
        `<p class="muted">${resources[i].title}　・　PDF p. ${points[i][c]}</p>${excerpt(i, c)}<div class="actions">${buttons("dismiss", "解説に戻る", "left", "outline")}</div>`,
        "source",
      );
      break;
    }
    case "flag":
      modal(
        "この問題を除外しますか？",
        `<p>この問題は復習と学習記録から外れます。誤答には数えません。</p><div class="actions">${buttons("dismiss", "キャンセル")}${buttons("exclude", "除外する", "", "solid")}</div>`,
      );
      break;
    case "exclude":
      queue = queue.filter((k) => k !== session.ids[session.at]);
      if (session.trust) {
        session.answers.pop();
        historyLog.pop();
      }
      advance();
      notice("問題を除外しました");
      break;
    case "add":
      count === 4 ? act("read:3") : importDemo(0);
      break;
    case "import":
      importDemo(n);
      break;
    case "take":
      count = 4;
      act("read:3");
      notice("教材を追加しました");
      break;
    case "dismiss":
      sheet.close();
      break;
  }
}
document.addEventListener("click", (e) => {
  const target = e.target.closest("[data-act]");
  if (target && !target.disabled) act(target.dataset.act);
  if (e.target === sheet && e.clientX) {
    const r = sheet.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      sheet.close();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "searchBox")
    $("#matches").innerHTML = searchList(e.target.value);
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.matches(".chatForm")) ask(e.target.message.value);
});
go("home");
