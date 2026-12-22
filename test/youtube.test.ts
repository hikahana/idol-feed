import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchYouTube, fetchYouTubeFeed } from "../src/sources/youtube";

afterEach(() => vi.unstubAllGlobals());

describe("fetchYouTube", () => {
  it("1回目だけ uploads プレイリストを調べ、2回目は playlistItems だけを呼ぶ", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(new URL(url).pathname);
      if (url.includes("/channels?"))
        return Response.json({ items: [{ contentDetails: { relatedPlaylists: { uploads: "UUabc" } } }] });
      return Response.json({
        items: [
          { snippet: { title: "新曲MV", publishedAt: "2026-12-16T03:00:00Z", resourceId: { videoId: "v1" } } },
          { snippet: { title: "Private video", publishedAt: "2026-12-15T03:00:00Z", resourceId: { videoId: "v0" } } },
        ],
      });
    });
    const first = await fetchYouTube("UCabc", "KEY", {});
    expect(first.state.uploadsPlaylistId).toBe("UUabc");
    expect(first.items).toEqual([
      { externalId: "v1", title: "新曲MV", url: "https://www.youtube.com/watch?v=v1", publishedAt: "2026-12-16T03:00:00Z" },
    ]);
    await fetchYouTube("UCabc", "KEY", first.state);
    expect(calls).toEqual(["/youtube/v3/channels", "/youtube/v3/playlistItems", "/youtube/v3/playlistItems"]);
  });
});

describe("fetchYouTubeFeed", () => {
  it("キーなしのチャンネルフィードを読み、動画IDを API と同じ形にそろえる", async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <title>Snow Man</title>
 <entry>
  <id>yt:video:abc123</id>
  <yt:videoId>abc123</yt:videoId>
  <title>Snow Man「新曲」Music Video</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=abc123"/>
  <published>2026-12-20T10:00:00+00:00</published>
 </entry>
</feed>`;
    let requested = "";
    vi.stubGlobal("fetch", async (url: string) => {
      requested = url;
      return new Response(xml, { headers: { ETag: '"e1"' } });
    });
    const { items, state } = await fetchYouTubeFeed("UCabc", {});
    expect(requested).toBe("https://www.youtube.com/feeds/videos.xml?channel_id=UCabc");
    expect(items).toEqual([
      expect.objectContaining({
        externalId: "abc123",
        title: "Snow Man「新曲」Music Video",
        url: "https://www.youtube.com/watch?v=abc123",
        publishedAt: "2026-12-20T10:00:00.000Z",
      }),
    ]);
    expect(state.etag).toBe('"e1"');
  });
});
