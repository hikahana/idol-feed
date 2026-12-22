import { filterByIdol } from "./match";
import { sendPush, type VapidConfig } from "./push/webpush";
import { fetchFeed } from "./sources/rss";
import { fetchYouTube, fetchYouTubeFeed } from "./sources/youtube";
import * as store from "./store";
import type { Env, FetchedItem, Source } from "./types";

/** 定期実行の本体。情報源ごとに1回だけ取得し、新着をフォロー中の端末に通知する */
export async function runScheduled(env: Env, now = new Date()): Promise<{ checked: number; added: number; sent: number }> {
  const nowIso = now.toISOString();
  const sources = (await store.listSources(env.DB)).filter((s) => s.kind === "youtube_channel" || s.kind === "rss");
  let added = 0;

  for (const source of sources) {
    try {
      const { items, state } = await fetchSource(source, env);
      let kept = items;
      if (kept && source.needs_keyword) {
        const idol = await store.getIdol(env.DB, source.idol_id);
        kept = idol ? filterByIdol(kept, idol) : [];
      }
      const firstRun = source.last_checked_at === null;
      if (kept) added += await store.upsertItems(env.DB, source.id, kept, nowIso, firstRun);
      await store.saveSourceState(env.DB, source.id, state, null, nowIso);
    } catch (e) {
      // 1つの情報源が失敗しても、ほかの情報源は続ける
      await store.saveSourceState(env.DB, source.id, source.state, String(e), nowIso);
    }
  }

  await store.purgeOld(env.DB, now);
  const sent = await notify(env);
  return { checked: sources.length, added, sent };
}

async function fetchSource(
  source: Source,
  env: Env,
): Promise<{ items: FetchedItem[] | null; state: Record<string, string> }> {
  if (source.kind === "rss") return fetchFeed(source.identifier, source.state);
  // キーがなければ、キー不要のチャンネルフィードで取る
  if (!env.YOUTUBE_API_KEY) return fetchYouTubeFeed(source.identifier, source.state);
  return fetchYouTube(source.identifier, env.YOUTUBE_API_KEY, source.state);
}

function vapidConfig(env: Env): VapidConfig | null {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY_JWK) return null;
  return {
    subject: env.VAPID_SUBJECT,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateJwk: JSON.parse(env.VAPID_PRIVATE_KEY_JWK) as JsonWebKey,
  };
}

/** まだ通知していない出来事を、アイドルごとにまとめて1通にして送る */
export async function notify(env: Env): Promise<number> {
  const pending = await store.pendingNotifications(env.DB);
  if (pending.length === 0) return 0;
  const vapid = vapidConfig(env);
  if (!vapid) return 0; // 鍵が未設定なら通知せず、次回に持ち越す

  const byIdol = new Map<number, typeof pending>();
  for (const e of pending) byIdol.set(e.idol_id, [...(byIdol.get(e.idol_id) ?? []), e]);

  let sent = 0;
  for (const [idolId, events] of byIdol) {
    const idol = await store.getIdol(env.DB, idolId);
    if (!idol) continue;
    const latest = events[events.length - 1];
    const payload = {
      title: events.length === 1 ? `${idol.name}：${latest.label}` : `${idol.name}：新着 ${events.length} 件`,
      body: latest.title,
      url: events.length === 1 ? latest.url : `/i/${idol.slug}`,
    };
    for (const sub of await store.followersOf(env.DB, idolId)) {
      const result = await sendPush(sub, payload, vapid);
      if (result === "gone") await store.deleteSubscriptionById(env.DB, sub.id);
      if (result === "sent") sent++;
    }
    await store.markNotified(
      env.DB,
      events.map((e) => e.id),
    );
  }
  return sent;
}
