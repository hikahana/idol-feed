import type { FetchedItem } from "../types";
import { fetchFeed } from "./rss";

const API = "https://www.googleapis.com/youtube/v3";

/**
 * チャンネルの新着動画を取得する。
 * 1回目だけ channels.list（1 ユニット）で uploads プレイリスト ID を調べて state に保存し、
 * 2回目以降は playlistItems.list（1 ユニット）だけを呼ぶ。
 */
export async function fetchYouTube(
  channelId: string,
  apiKey: string,
  state: Record<string, string>,
): Promise<{ items: FetchedItem[]; state: Record<string, string> }> {
  const next = { ...state };
  if (!next.uploadsPlaylistId) {
    const url = `${API}/channels?part=contentDetails&id=${encodeURIComponent(channelId)}&key=${apiKey}`;
    const data = await getJson<{ items?: { contentDetails: { relatedPlaylists: { uploads: string } } }[] }>(url);
    const uploads = data.items?.[0]?.contentDetails.relatedPlaylists.uploads;
    if (!uploads) throw new Error(`YouTube channel not found: ${channelId}`);
    next.uploadsPlaylistId = uploads;
  }

  const url =
    `${API}/playlistItems?part=snippet&maxResults=10` +
    `&playlistId=${encodeURIComponent(next.uploadsPlaylistId)}&key=${apiKey}`;
  const data = await getJson<{
    items?: { snippet: { title: string; publishedAt: string; resourceId: { videoId: string } } }[];
  }>(url);

  const items = (data.items ?? [])
    .filter((i) => i.snippet.title !== "Private video" && i.snippet.title !== "Deleted video")
    .map((i) => ({
      externalId: i.snippet.resourceId.videoId,
      title: i.snippet.title,
      url: `https://www.youtube.com/watch?v=${i.snippet.resourceId.videoId}`,
      publishedAt: i.snippet.publishedAt,
    }));
  return { items, state: next };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`YouTube API ${res.status}`);
  return res.json() as Promise<T>;
}

/**
 * APIキーなしで使える、チャンネルの新着動画フィード（Atom）から取得する。
 * 直近の動画だけが載り、ときどき404を返すことがあるが、30分ごとの確認なら次の回で取り戻せる。
 * 動画IDは API で取ったときと同じ形にそろえるので、あとからキーを入れても重複しない。
 */
export async function fetchYouTubeFeed(
  channelId: string,
  state: Record<string, string>,
): Promise<{ items: FetchedItem[] | null; state: Record<string, string> }> {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  const { items, state: next } = await fetchFeed(url, state);
  if (!items) return { items, state: next };
  return {
    items: items.map((i) => {
      const videoId = i.externalId.replace(/^yt:video:/, "");
      return { ...i, externalId: videoId, url: `https://www.youtube.com/watch?v=${videoId}` };
    }),
    state: next,
  };
}
