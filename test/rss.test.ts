import { describe, expect, it } from "vitest";
import { parseFeed } from "../src/sources/rss";

describe("parseFeed", () => {
  it("RSS 2.0 のタイトル、リンク、日時、抜粋を取り出す", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>
<item><title><![CDATA[Snow Man新曲「テスト」MV公開]]></title><link>https://natalie.mu/music/news/1</link>
<guid>https://natalie.mu/music/news/1</guid><pubDate>Tue, 16 Dec 2026 12:00:00 +0900</pubDate>
<description><![CDATA[<p>Snow Manの新曲&amp;MV</p>]]></description><enclosure url="https://example.invalid/a.jpg"/></item>
<item><title>別のアーティスト</title><link>https://natalie.mu/music/news/2</link></item>
</channel></rss>`;
    const items = parseFeed(xml);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      externalId: "https://natalie.mu/music/news/1",
      title: "Snow Man新曲「テスト」MV公開",
      url: "https://natalie.mu/music/news/1",
      publishedAt: "2026-12-16T03:00:00.000Z",
      excerpt: "Snow Manの新曲&MV",
    });
  });

  it("Atom の alternate リンクと id を使う", () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>A &amp; B</title>
<link rel="self" href="https://example.invalid/self"/><link rel="alternate" href="https://example.invalid/a"/>
<id>tag:example,2026:1</id><updated>2026-12-16T00:00:00Z</updated><summary>要約</summary></entry></feed>`;
    const [item] = parseFeed(xml);
    expect(item).toMatchObject({
      externalId: "tag:example,2026:1",
      title: "A & B",
      url: "https://example.invalid/a",
      publishedAt: "2026-12-16T00:00:00.000Z",
    });
  });
});
