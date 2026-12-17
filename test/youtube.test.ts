import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchYouTube } from "../src/sources/youtube";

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
