# idol-feed（推し情報まとめ）

アイドルの新着情報（動画、ニュース）を一か所にまとめ、フォローした人の端末に Web Push で通知するサービスの MVP です。
最初の対象は Snow Man です。写真は載せず、タイトルとリンクだけを載せます。

## できること

- 30 分ごとに情報源を1回ずつ確認し、新着を保存する
    - YouTube：公式チャンネルの新着動画を取得する。キーなしでも、YouTube が公開しているチャンネルの新着フィード（RSS）で動く。YouTube Data API のキーを入れると API で取得する
    - 音楽ナタリー：RSS を取得し、タイトルか抜粋にアイドル名かメンバー名がある記事だけを残す
- アイドルのページに、新着の一覧（タイトル、日時、出典、リンク）を出す
- X と TikTok は公式の埋め込みで表示する（API は使わない）
- Instagram、TVer などはリンクだけを載せる
- 「通知を受け取る」を押した端末に、新着を Web Push で送る（ログインなし）

## 使わないと決めたもの

- Instagram の投稿の自動取得：Meta の開発者ポリシーで、事前の許可なく投稿をそのまま表示するだけの使い方が禁止されているため
- 掲示板、ファンクラブ、オリコン、ザテレビジョン：転載に許諾が要るか、会員向けの情報のため

## 構成

- Cloudflare Workers（定期実行とページ配信）と D1（データベース）
- Web Push の暗号化（RFC 8291）と送信者の認証（VAPID、RFC 8292）は Web Crypto だけで実装している（外部ライブラリなし）

```
src/index.ts         ページと API、定期実行の入口
src/collect.ts       定期実行の本体（取得→保存→通知）
src/sources/         YouTube と RSS の取得
src/match.ts         キーワードでの絞り込み
src/store.ts         D1 の読み書きと保存期間のルール
src/push/            Web Push の送信
src/pages.ts         HTML、Service Worker、manifest
migrations/          テーブル定義
seed/snowman.sql     Snow Man の初期データ
scripts/generate-vapid.mjs  Web Push の鍵を作る
```

## 手元で動かす

```
npm install
node scripts/generate-vapid.mjs > .dev.vars
# YouTube のキーは任意。入れる場合だけ: echo "YOUTUBE_API_KEY=取得したキー" >> .dev.vars
npm run db:migrate:local
npm run db:seed:local
npm run dev
# 別のターミナルで定期実行を1回動かす
curl "http://localhost:8787/__scheduled?cron=*/30+*+*+*+*"
```

テストと型チェック：`npm test`、`npm run typecheck`

## 公開する前にやること

1. 公式の YouTube チャンネル ID と X のアカウント名を確かめて、`seed/snowman.sql` のコメントにある INSERT を入れる。なりすましアカウントが多いので、公式サイトなどで本物か確かめる
2. （任意）Google Cloud で YouTube Data API のキーを作る。なくても新着フィードで動く
3. `wrangler.toml` の `VAPID_SUBJECT` を運営者の連絡先にする
4. Cloudflare で D1 を作り（`wrangler d1 create idol-feed`）、`database_id` を置き換える
5. 秘密の値を登録する（`wrangler secret put VAPID_PUBLIC_KEY` と `VAPID_PRIVATE_KEY_JWK`。YouTube のキーを使う場合は `YOUTUBE_API_KEY` も）
6. `wrangler deploy`

## 守っているルール

- YouTube：取得したデータは 30 日確認できなかったら削除する。YouTube が出典だとわかる表示と、Google のプライバシーポリシーへのリンクを載せたプライバシーポリシーを置いている
- ナタリー：タイトルとリンクだけを載せ、条件付きリクエスト（ETag）で 30 分に1回だけ取得する
- 初めて登録した情報源の記事は、過去の分をまとめて通知しない

## わかっている限界

- YouTube の新着フィード（キーなしの場合）は直近の動画だけが載り、ときどき 404 を返すことが報告されている。30 分ごとに確認するので、失敗しても次の回で取り戻せる
- 「Snow Man」は空白を除いて比べるので、「Snowman」という別の曲名なども拾うことがある
- iPhone で通知を受け取るには iOS 16.4 以降で、ホーム画面に追加する必要がある
- 音楽ナタリーの RSS の生のデータは確かめられていない（RSS と Atom のどちらでも読めるようにしてある）
