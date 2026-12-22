# Learning Factory

Macで教材を読み、同じMacのSQLiteに回答と復習日を保存する個人用アプリです。

## 企画・設計を読む

初めて参加する人やAIは [引き継ぎ書](docs/HANDOFF.md) から。実装と検討中の画面案の違い、当初計画から変更した理由をまとめています。

[企画書](docs/PRODUCT.md) ｜ [機能設計書](docs/FUNCTIONS.md) ｜ [技術設計書](docs/ARCHITECTURE.md) ｜ [デザインガイド](docs/DESIGN.md) ｜ [検証状況](STATUS.md)

画面だけ試す場合は [demo/index.html](demo/index.html) をブラウザで開きます。デモはサンプルデータのみを使い、次の起動手順は不要です。

## 起動する

検証環境はmacOS、Node.js 22.20、npm、Swiftコンパイラ、Google Chrome、Claude Code 2.1.347です。SwiftコンパイラはXcode Command Line Toolsに含まれます。プロジェクト直下で実行します。

```sh
npm ci
npm run build
npm start
```

[今日の学習](http://127.0.0.1:3210) を開きます。停止はターミナルで Control+C、次回は `npm start` だけで再開できます。開発中は `npm run dev` を使えます。どちらもループバック限定で、同じ保存先を複数プロセスで開かないでください。

## 教材で学ぶ

最初の画面は「今日やること」です。[教材フォルダ](docs/MATERIALS.md)の章から診断、読み直し、復習を出します。教材を書き換えたら `npm run materials` で確かめ、画面を開き直します。教材は `~/work/products/learning-library/materials/` から読みます（`LF_MATERIALS` で変更可）。下のバックアップにはDBとアプリに取り込んだPDFが入り、教材は入りません。教材は learning-library 側で管理します。

## 動画を確認する

右上の「動画を確認」（`/review`）から、movie-factory の4つの関門（台本、絵コンテ、最初の3分の1、完成）を1つの画面で確かめます。読むのは `~/acb-movie-factory/videos/` で、別の場所は環境変数 `LF_MOVIES` で指定します。

- 台本は一言をクリック、絵コンテは案ごとの「FBを書く」、動画は再生中の「ここにFB」（キーの C）で書きます。動画には秒数とその時の一言が付きます。
- 書きかけはこの端末に残ります。「まとめてAIに送る」で、動画フォルダの `review/FB_関門N_日時.md` に言葉そのままで保存し、Claude Code に貼る文をコピーします。AI は会話の中でこのファイルを読んで直します。
- このページが書き込むのは、そのFBのファイルだけです。

## PDF機能の最初の10分

最初の画面の「PDFを読む」から開きます。

1. 「サンプルを読む」から「ここまでを試す」に進みます。固定3問には鍵もログインも不要です。選択肢は数字キーでも選べます。自信を選ぶと回答を確定し、理由と引用を表示します。
2. 実教材にはClaude Codeでログインします。ターミナルで `claude` を開いて /login を実行し、`claude auth status` で確認できます。ACB同様にCLIの保存済みログインを利用します。アプリにAPIキーを入力する必要はありません。CLIの場所を変更する場合は .env.local の LF_CLAUDE_PATH に実行ファイルの絶対パスを指定して再起動します。
3. 「教材を追加」で科目とPDFを指定します。上限50 MB、暗号化PDFは対象外です。表紙を含めて先頭が1です。ページ移動で読書位置が保存されます。同じファイルは再利用し、同名の別ファイルは別版になります。
4. 1〜5ページを選び、除外したいページのチェックを外します。「画像を確認して抽出」で送信画像を確認して許可します。Claudeが読んだ文字には誤りがあり得ます。原本と照らし、段組みや数式が崩れたページは出題範囲から外してください。抽出済みページと未抽出ページは分けて選びます。
5. 「本文を確認して出題」で選択本文を確認して許可します。最大5問です。引用が一致しても結論の妥当性は保証できません。採用した問題は初回を練習扱いとし、翌朝から復習できます。「問題がおかしい」で履歴を保ち、集計と復習から外せます。
6. 「Claudeに相談」では選択した本文、質問、同じ相談の直近最大6往復を確認して送信します。教材別に相談を切り替えられます。添付画像は抽出時だけ送ります。停止しても送信済みの内容は取り戻せません。失敗時にアプリは自動再送しません。Claudeの利用枠を消費します。
7. 翌朝は「復習を始める」で問いを読み、頭の中で答えてから選択肢を開きます。自力正解なら1、3、7、14、30日後へ進みます。迷った回は昇格しません。誤答や「わからない」は当日の再挑戦と翌日の復習に回ります。期日は日本時間の午前0時、DBはUTCミリ秒です。

## スマホをつなぐ

同じMacを起動し、スリープを解除した状態で使います。Macとスマホの両方で自分のTailscaleにログインし、端末間の接続を自分の端末に限定してください。初回は管理画面でHTTPSの有効化が必要な場合があります。既存のServe設定がないことを確認します。

```sh
tailscale serve status
tailscale serve --bg http://127.0.0.1:3210
```

表示された https から始まるホスト名を使い、プロジェクト直下の .env.local に以下を設定します。URL末尾にスラッシュは不要です。パスワードはパスワードマネージャー等で作成したランダムな英数字32文字以上に置き換え、ファイルの権限は `chmod 600 .env.local` にします。

```dotenv
LF_ORIGIN=https://your-mac.your-tailnet.ts.net
LF_PASSWORD=
```

アプリを再起動し、スマホで同じHTTPS URLを開いてログインします。認証CookieはUTC日付変更で失効します。スマホ接続をやめる場合は `tailscale serve --https=443 off` を実行します。LANへの直接公開、Funnel、ポート転送は使いません。Macローカルの同一オリジンは信頼します。インターネット公開向けの設計ではありません。

## 削除と復元

教材の「教材を削除」で対象の原本、抽出ページ、問題、回答、期日、相談をまとめて削除します。バックアップと外部へ送信済みの情報は対象外です。生成処理が終わり、アプリを停止してから次を実行します。

```sh
npm run snapshot -- data "$HOME/learning-backup-01"
npm run snapshot -- "$HOME/learning-backup-01" data-restored
LF_DATA=data-restored npm start
```

コピー先は空または未作成に限ります。復元後に元の保存先を置き換える必要はありません。継続利用する場合は .env.local に LF_DATA=data-restored を設定します。DBの整合性・外部キーと全原本のSHA-256を検査します。失敗したコピーは使わず、新しい空フォルダにやり直します。バックアップも個人情報です。Git管理外の安全な場所で保管してください。

## 検証と選定理由

- `npm run check` が型チェックとテスト、`npm run build && npm run e2e` が一時DBとChromeによるPC・390pxの検証です。ポート3211を空けてください。
- `npm run test:live` はテスト用植物教材の2ページ目をClaudeに送信します。実ブラウザのClaude試験は別途、空のテスト環境を `LF_DATA=tmp/live-new npm start` で起動し、別端末で `LF_LIVE=1 npx tsx tests/real-browser.ts` を実行します。どちらも利用枠を消費します。
- [Next.js App Router](https://nextjs.org/docs/app/getting-started/route-handlers) 16.5.3、React 19、TypeScript 5、[node:sqlite](https://nodejs.org/api/sqlite.html) を使い、1プロセスで動かします。Node 22ではSQLiteの実験的機能の警告が出ます。
- [PDFKit](https://developer.apple.com/documentation/pdfkit/pdfpage) はページ数確認と画像化のみです。文字抽出、出題、相談は [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript) 0.3.304 でログイン済みCLIを使用します。既定はSonnetで、ACBのモデル別名を使います。モデルの実体はCLI側で更新され得ます。外部ツール、MCP、セッションのディスク保存、自動メモリは無効です。
- [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) で端末間の非公開HTTPSを利用します。外部ホストにはさらにアプリのパスワード認証が必要です。

