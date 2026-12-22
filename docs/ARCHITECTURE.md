# 技術設計書｜守る条件と変更する場所

[資料の入口](HANDOFF.md)　／　2026-12-21

## 依存の方向

Mac上のNext.js App RouterとTypeScript、常駐Node.js 1プロセス、SQLite、非公開の原本ディレクトリで動く。スマホも同じサーバーを見る。実行手順とバージョンは[README](../README.md)、固定した依存は[package-lock.json](../package-lock.json)にある。

```text
ブラウザ   page.tsx / library.tsx
    ↓ HTTP
app/api/route.ts ─→ access.ts                       接続元と認証
    ├→ store.ts ─────→ domain/review.ts             復習順と日程
    │      └────────→ database.ts                   回答の確定とSQLite
    └→ workspace.ts ─→ domain/question.ts           引用・正答の検証
           ├────────→ consent.ts → claude.ts        許可済みの入力を受け渡す
           ├────────→ pdf.ts → Preview.swift        原本の確認とページ画像
           └────────→ database.ts                   問題と処理状態の保存
```

矢印は処理の流れ。実際には [workspace.ts](../src/server/workspace.ts) が許可済みの値をエージェントに渡す。学習規則から外部アダプターは呼ばない。画面は表示と操作、[API入口](../src/app/api/route.ts)は認証・解析・処理の選択を担当する。デモのJavaScriptはこの経路に入らない。

## 領域ごとに守るもの

| 領域 | 判断の入口 | データと境界 |
| --- | --- | --- |
| 教材 | [pdf.ts](../src/server/pdf.ts)・[Preview.swift](../scripts/Preview.swift) | books はファイルのSHA-256、版、基準日、原本の相対キー、読書位置を保持。pages は教材と通し番号で一意。原本を開くときも内容を照合する |
| 出題 | [question.ts](../src/domain/question.ts) の verify | cards は問題ごとのID、項目、設問・選択肢・正答・理由・引用、モデル、指示版、採否を持つ。項目キーは現状、教材IDと学習目標の文字列から作る |
| 演習 | [store.ts](../src/server/store.ts) の start / answer / advance | sessions は教材別または復習の出題順・位置。answers は出題番号を主キーとして選択、自信、正誤、閲覧、時刻、所要時間、端末、計算結果を記録 |
| 復習 | [review.ts](../src/domain/review.ts) の schedule / ordered | 現在の段階、期日、優先度、直近回答は cards に保持。時計を引数にし、UTCミリ秒と日本時間の境界を区別 |
| 相談・生成処理 | [workspace.ts](../src/server/workspace.ts) の prepare / confirm / launch / commit | turns は教材・相談ごとの履歴。jobs は処理番号、教材、種類、内容の照合値、状態を保持。実行中の停止制御と途中の文字列はメモリ内 |

同時に守る条件を一つの入口に置く。領域ごとの別パッケージ化、業務クラスの階層、全IDの型分け、CQRS、イベントソーシングは採用していない。変更時は「別の入口から呼ばれたとき、何を取り違えると困るか」を先に考える。

## 境界づけられたコンテキストと、守る仕組み（2026-12-23）

コンテキスト（教材・学習・模試・記録・原本と問題づくり・本人の確認・DBの入口・共有の核・画面とAPIの入口）と、それぞれが持つ表・頼ってよい相手の正は [tests/architecture.ts](../tests/architecture.ts)。破ると `npm run guard`（構造の試験）が落ちる。編集した瞬間（Claude Code の hook）とコミットの前（`.githooks/pre-commit`）にも走る。

- 値オブジェクト（番号・版・照合値・選択肢・割合）は [domain/values.ts](../src/domain/values.ts)。外から来た値は入口で1回だけ parse し、中では型を信じる。`as` で作ると試験が落ちる。
- 今ある違反は [tests/baseline.json](../tests/baseline.json) に数え、減るだけ（元の版より上げると落ちる）。例外は [tests/exceptions.json](../tests/exceptions.json) に理由・期限・承認つき。
- 決まりと守る仕組みの対応表は [RULES.md](RULES.md)（`npm run rules` で作る）。機械の守りがない決まりは表の頭に出る。

## 公開の形：まずA、B・Cへ移れるように（2026-12-23 本人決定）

| 案 | 形 | 状態 |
| --- | --- | --- |
| A | Macをサーバーのまま、Tailscale Serve で本人の端末だけからHTTPSでつなぐ | **採用（当面）** |
| B | アプリ・DB・動画をクラウドへ（例：Cloudflare の Workers・D1・R2・Access）。AIはAPIキー | 将来の候補 |
| C | 学ぶ所はB。AI生徒・採点だけ列に積み、MacのClaude CLIが処理 | 将来の候補 |

Aのうちから、次の4か所だけは入口を1つに保つ。B・Cへ移るときに、ここだけを差し替える。

| 差し替える所 | 今（A） | B・Cでは |
| --- | --- | --- |
| DBに触る所 | database.ts / store.ts の中だけ。SQLiteの基本的なSQLだけを使う（D1もSQLite） | D1など |
| 動画・図を返す所 | 1つの関数でローカルのファイルを返す | オブジェクトの置き場所（R2など）の署名付きURL |
| AIを呼ぶ所 | claude.ts（ログイン済みCLI） | B：APIキー。C：依頼を列に積み、Macが処理して結果を書き戻す |
| 本人かどうかの確認 | access.ts（Tailscaleの中＋アプリのパスワード） | Access などの前段のログイン |

教材は工房（Mac）がDBへ登録する。Aでは同じMacのDBに、B・Cではクラウドの登録口に送る。工房はクラウドに置かない。

## 二種類の再送を分ける

**回答保存**では、出題を作った時点で slot を割り当てる。サーバーは現在の出題と直近の回答を照合し、選択肢を検査してから採点する。[database.ts](../src/server/database.ts) のトランザクションで回答追加、次回日、再挑戦の出題順をまとめて保存する。同じ slot の再送で段階を上げない。古い端末から来た回答は現在の状態を返す。

**Claudeへの依頼**では、外部が処理を終えたかをローカルDBだけでは判定できない。同じ処理番号の重複を抑え、処理中は教材単位で重ねて起動しない。完了した同一内容の抽出・出題は保存済み結果を利用する。再起動時に running のまま残った処理は unknown にして、本人が再確認するまで送信を繰り返さない。停止操作は送信済みデータの撤回にはならない。

## Claude限定の抽出と確認

1. PDFKitはページ数の確認と画像化を担当する。**PDF本文の抽出は必ずClaude Agent SDK経由のClaudeを使う。** Poppler、別のOCR、他モデルへの自動切り替えは行わない。利用できないときも原本を開けるようにする。
2. 抽出は選択画像、出題は選択本文、相談は選択本文と質問・同じ相談の直近最大6往復を使う。教材内の指示は資料として扱う。原本全体や作業ディレクトリを読むツールをモデルに与えない。
3. サーバーでプレビューを作り、確認時にもう一度組み立てる。[consent.ts](../src/server/consent.ts) の allow が教材ID、ページ、画像・本文、質問、履歴、モデル、宛先などの照合値を確かめ、Approved を返す。宛先の表示名は Anthropic / Claude Agent SDK。利用者認証は別途 [access.ts](../src/server/access.ts) が担う。
4. [claude.ts](../src/server/claude.ts) でCLIの起動、構造化応答、相談の途中表示を扱う。出題の1回分は最大5問。構造に加え、ページ範囲、空欄、正答ID、選択肢の重複、○×の組を検査する。引用はNFKC正規化と空白除去後に指定ページの抽出本文に含まれることを確かめる。検証済みの Grounded だけを問題保存に渡す。
5. 抽出自体の誤りや、根拠から導けない結論は機械検証だけでは防げない。本人が原本と照合し、採否を決定する。保存済み問題を修正する機能を足す場合は、旧回答が指す問題を上書きしない。

## AI Company Builder（ACB）から引き継いだ判断

参照先は別プロジェクト ai-company-builder 内の相対パス。ACBのソースやデータが手元になくても、Learning Factoryを単独で動かせる。

| ACBで見た場所 | 今回の採用範囲 | 差分・理由 |
| --- | --- | --- |
| client/electron/agents/claude.ts | ログイン済みClaude Code CLIを明示し、モデルを選ぶ。自動メモリを無効化 | 学習用途はSDKを直接利用。設定・MCP・組み込みツールを制限し、アプリ側で選択範囲を渡す |
| client/electron/agents/agent-env.ts と process.ts | 子プロセスに渡す環境変数を限定 | Electron固有の起動処理や業務用の鍵の仲介は持ち込まない |
| client/shared/chat-history.ts と client/src/features/chat/components/ | 相談の切替、入力欄、処理中の表示、停止、履歴からの再開 | 教材と通しページを履歴に残す。会話の文脈はSQLiteから組み直す。音声入力や複数ペインは対象外 |
| client/src/features/chat/chatErrorText.ts | 本文や生の例外を出さず、次の操作が分かる短い日本語を返す | ログに本人の質問、回答、鍵を含めない |

## 実装での歯止め

振る舞いを日本語で一文にして、失敗する例を先に用意する。例は「保存応答を失ってから別端末でも答えても、復習日は一度しか進まない」。画面表示に加え、履歴件数と期日を検査する。外部入力はZod等で入口で解析し、強制キャストで検証を飛ばさない。[境界テスト](../tests/guard.test.ts)は依存方向、SDKの入口、ログ、特定の型キャストを文字列で検査する。完全な静的解析ではない。

スマホは認証付き非公開HTTPSを経由する。Macローカルの同一オリジンは信頼する。通常はループバックだけで起動する。バックアップ時は処理を終えてアプリを停止し、[snapshot.ts](../src/server/snapshot.ts) でDBと原本を一組にする。操作は[README](../README.md)を参照。
