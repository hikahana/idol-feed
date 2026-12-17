-- Snow Man の初期データ。
-- 確かめられたアカウントだけを入れている。なりすましアカウントが多いので、
-- 追加するときは公式サイトなどで本物か確かめてから入れること。
INSERT INTO idols (id, slug, name, aliases) VALUES
  (1, 'snowman', 'Snow Man',
   '["Snow Man","SnowMan","スノーマン","岩本照","深澤辰哉","ラウール","渡辺翔太","向井康二","阿部亮平","目黒蓮","宮舘涼太","佐久間大介"]');

INSERT INTO sources (idol_id, kind, identifier, label, needs_keyword) VALUES
  (1, 'rss', 'https://natalie.mu/music/feed/news', '音楽ナタリー', 1),
  (1, 'link', 'https://www.instagram.com/snowman_official_j/', 'Instagram（Snow Man 公式）', 0),
  (1, 'tiktok_embed', 'raul_official_sn', 'TikTok（ラウール）', 0),
  (1, 'link', 'https://tver.jp/', 'TVer', 0);

-- 公式の YouTube チャンネル ID と X のアカウント名は、確かめてから入れる:
-- INSERT INTO sources (idol_id, kind, identifier, label) VALUES
--   (1, 'youtube_channel', 'UCxxxxxxxxxxxxxxxxxxxxxx', 'YouTube（Snow Man 公式）'),
--   (1, 'x_embed', 'アカウント名', 'X（Snow Man 公式）');
