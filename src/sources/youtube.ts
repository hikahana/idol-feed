import type { FetchedItem } from "../types";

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
