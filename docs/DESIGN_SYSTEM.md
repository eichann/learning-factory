# デザインシステム

学習アプリの見た目と操作の決まり。**決まりは文書でなく機械が止める**（下の「検査」）。
見本は `/design`（部品と状態の一覧、右上で暗い表示）と、型見本 `/design/home`・`/design/exam`・`/design/result`。

## 3つの層

| 層 | 置き場所 | 書くもの |
|---|---|---|
| ① 原色・寸法 | `src/styles/primitives.css`（`--p-*`） | 緑・灰・黄・赤・青の段階、余白の目盛り 4px、押せる最小 44px、角丸、字の大きさ（rem） |
| ② 意味の名前 | `src/styles/theme.css`（`--lf-*`） | `surface`・`ink`・`primary`・`danger-soft` など。light と dark で同じ名前 |
| ③ 部品 | `src/components/**` | ②の名前だけを Tailwind のクラスで使う（`bg-surface text-ink`） |

- 唯一の元は **`design/tokens.json`**（DTCG 形式）。`npm run tokens` で①②と `tailwind-bridge.css` を書き出す。CSS を手で直さない。
- `tailwind-bridge.css` は Tailwind と shadcn/ui の名前（`primary-foreground`・`muted` など）を②につなぐ。
  Tailwind の既定の色（`bg-red-500` など）・字の大きさ・角丸・影は消してあり、使えない。
- 暗い表示は `html` の `data-theme="dark"`。Tailwind では `dark:` で書ける（ただし②の名前が自動で切り替わるので、普通は要らない）。
- `accent` は**黄（連続日数・見直しの旗・注意）**。shadcn の「accent＝ホバーの背景」とは意味が違う。

## 部品

`src/components/ui`（shadcn/ui の書き方。Radix と vaul の上に作る）

- `Button` — primary / secondary / ghost / link / danger。size md・sm・lg・icon。**どの大きさも 44px 以上**。`asChild` でリンクにもなる
- `Card` 一式、`Progress`（読み上げ用の `label` 必須）、`Tabs`
- `Badge` と `MasteryBadge`（未診断・弱点・復習中・定着）、`ResultBadge`（正解・不正解。印と言葉付き）。段階の名前と色の対応は `MASTERY` だけで決める
- `Sheet` — 引き出し。スマホは下から、768px 以上は右から。題名必須
- `InlineConfirm` — その場で「本当に？」と聞くボタン。**ブラウザの `confirm()` は使わない**
- `Toaster` と `useToast` — 数秒で消える知らせ

`src/components/learning`（学習アプリ用）

- `AppShell`（広い画面は上の帯、スマホは下の帯にナビ）、`PageHeader`、`StatTile`・`StatGrid`
- `Heatmap` — 12週×7日、5段階（0・15・30・60分で区切る）。どのマスも「日付 分数」を読み上げる
- `OptionButton` — ア〜エの選択肢。中身は本物のラジオボタン。採点後は correct / wrong を色・印・言葉で示す
- `QuestionNav` — 問題番号の格子。今の問題・答えた・見直しの旗を、色と形（実線/点線・旗）の両方で示す
- `TimerChip` — 残り時間。5分を切ると黄、1分を切ると赤。読み上げは「残り○分」
- `EmptyState`（何がないか＋次にすること）、`Callout`（メモ・コツ・注意・危険）
- `CodeBlock`（長い行は囲みの中だけで横に動く）、`Prose`（Markdown の本文。番号付きの列挙・表・引用）

使い方の例：

```tsx
<Button size="lg">復習をはじめる</Button>
<MasteryBadge stage="weak" />
<OptionButton name="q3" value="1" letter="イ" checked={a === "1"} onChange={setA}>…</OptionButton>
```

## 書き方の決まり

- 色・寸法を直に書かない：`#fff`・`rgb()`・`text-[13px]`・`style={{ width: 12px }}`・`var(--p-…)` は検査で落ちる
- 押せるものは 44px 以上（`min-h-tap`・`size-tap`）。入力欄の字は 16px 以上（スマホで拡大されない）
- 色だけで意味を伝えない（正誤・状態には印か言葉を添える）
- ページ全体を横にはみ出させない。長いものは囲みの中で横に動かす（`overflow-x-auto` と `tabIndex={0}`）
- 新しい色が要るときは `tokens.json` の②に名前を足し、③はその名前を使う。コントラストの組にも足す

## 学習の画面

`src/app/page.tsx` が # で画面を切り替え、中身は `src/app/_study/`（ホーム・教科書と読む・試験の一覧・受験・結果・記録・診断と復習）。部品はこのデザインシステムだけを使い、生の値の検査の対象にも入れている。通しの操作は `npm run ui:check`（390px。サーバーは `UI_URL`、既定 3240 番。データは使い捨てにする）。`study.css` は `/review` だけが使う古い見た目。

## 検査

| コマンド | 調べること |
|---|---|
| `npm run check`（`tests/design.test.ts`） | CSS が `tokens.json` から作った通りか／文字と背景の組（27組×light・dark）が AA（文字 4.5、線 3）か／部品とカタログに生の値がないか。どの検査も、わざと壊すと落ちることを自分で試す |
| `npm run design:check`（`tests/design-browser.ts`） | `/design` と型見本3つを 390px・1280px、light・dark、文字100%・200% で開き、横はみ出し・押せる大きさ・入力欄の字・画面の誤りを調べる。画面写しは `tmp/design-shots/`（Git の対象外） |

`design:check` は `npm run build` のあとに。3230 番にサーバーがなければ自分で立てる（データは一時フォルダ）。
別の番号は `DESIGN_PORT`、立っているサーバーを使うなら `DESIGN_URL`。

## まだ決めていないこと

- 暗い表示を端末の設定に合わせて自動で切り替えるか（今は `data-theme` を明示したときだけ）
- 図（`::figure`）と動画（`::video`）の囲みの部品
