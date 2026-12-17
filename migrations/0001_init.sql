-- アイドル（グループ）。タグでフォローされる単位
CREATE TABLE idols (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,          -- URL に使う名前（例: snowman）
  name TEXT NOT NULL,                 -- 表示名（例: Snow Man）
  aliases TEXT NOT NULL DEFAULT '[]'  -- キーワード一致に使う別名やメンバー名（JSON 配列）
);

-- 情報源。運営者が登録してアイドルにひもづける
-- kind:
--   youtube_channel : YouTube Data API で新着動画を取得（identifier = チャンネル ID）
--   rss             : RSS / Atom を取得し、キーワードで絞り込む（identifier = フィード URL）
--   x_embed         : X の公式埋め込みタイムライン（identifier = アカウント名、取得はしない）
--   tiktok_embed    : TikTok の公式プロフィール埋め込み（identifier = アカウント名、取得はしない）
--   link            : リンクだけ載せる（identifier = URL）
CREATE TABLE sources (
  id INTEGER PRIMARY KEY,
  idol_id INTEGER NOT NULL REFERENCES idols(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  identifier TEXT NOT NULL,
  label TEXT NOT NULL,                -- 表示名（例: 音楽ナタリー）
  needs_keyword INTEGER NOT NULL DEFAULT 0, -- 1 ならアイドル名・別名に一致した項目だけ残す
  state TEXT NOT NULL DEFAULT '{}',   -- ETag や uploads プレイリスト ID など取得の状態（JSON）
  last_checked_at TEXT,
  last_error TEXT,
  UNIQUE (idol_id, kind, identifier)
);

-- 出来事（新着）。写真は保存しない
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL,          -- 情報源側の ID（動画 ID、記事 URL など）
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  published_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL,           -- 最後に情報源で確認した日時（YouTube の 30 日ルールに使う）
  notified INTEGER NOT NULL DEFAULT 0,
  UNIQUE (source_id, external_id)
);
CREATE INDEX events_published ON events (published_at DESC);

-- Web Push の購読（端末ごと。ログインはしない）
CREATE TABLE subscriptions (
  id INTEGER PRIMARY KEY,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- どの端末がどのアイドルをフォローしているか
CREATE TABLE follows (
  subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  idol_id INTEGER NOT NULL REFERENCES idols(id) ON DELETE CASCADE,
  PRIMARY KEY (subscription_id, idol_id)
);
