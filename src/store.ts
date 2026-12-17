import type { EventRow, FetchedItem, Idol, Source } from "./types";

type IdolRow = { id: number; slug: string; name: string; aliases: string };
type SourceRow = Omit<Source, "state"> & { state: string };

function toIdol(r: IdolRow): Idol {
  return { ...r, aliases: JSON.parse(r.aliases) as string[] };
}

function toSource(r: SourceRow): Source {
  return { ...r, state: JSON.parse(r.state) as Record<string, string> };
}

export async function listIdols(db: D1Database): Promise<Idol[]> {
  const { results } = await db.prepare("SELECT * FROM idols ORDER BY name").all<IdolRow>();
  return results.map(toIdol);
}

export async function getIdolBySlug(db: D1Database, slug: string): Promise<Idol | null> {
  const r = await db.prepare("SELECT * FROM idols WHERE slug = ?").bind(slug).first<IdolRow>();
  return r ? toIdol(r) : null;
}

export async function getIdol(db: D1Database, id: number): Promise<Idol | null> {
  const r = await db.prepare("SELECT * FROM idols WHERE id = ?").bind(id).first<IdolRow>();
  return r ? toIdol(r) : null;
}

export async function listSources(db: D1Database, idolId?: number): Promise<Source[]> {
  const stmt =
    idolId === undefined
      ? db.prepare("SELECT * FROM sources ORDER BY id")
      : db.prepare("SELECT * FROM sources WHERE idol_id = ? ORDER BY id").bind(idolId);
  const { results } = await stmt.all<SourceRow>();
  return results.map(toSource);
}

export async function saveSourceState(
  db: D1Database,
  id: number,
  state: Record<string, string>,
  error: string | null,
  now: string,
): Promise<void> {
  await db
    .prepare("UPDATE sources SET state = ?, last_error = ?, last_checked_at = ? WHERE id = ?")
    .bind(JSON.stringify(state), error, now, id)
    .run();
}

/**
 * 取得した項目を保存する。すでにある項目は fetched_at だけ更新する。
 * 新しく入った件数を返す。
 * firstRun のときは通知済みとして入れる（登録直後に過去の記事をまとめて通知しないため）。
 */
export async function upsertItems(
  db: D1Database,
  sourceId: number,
  items: FetchedItem[],
  now: string,
  firstRun: boolean,
): Promise<number> {
  if (items.length === 0) return 0;
  const before = await db.prepare("SELECT COUNT(*) AS n FROM events WHERE source_id = ?").bind(sourceId).first<{ n: number }>();
  const stmts = items.map((i) =>
    db
      .prepare(
        `INSERT INTO events (source_id, external_id, title, url, published_at, fetched_at, notified)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (source_id, external_id) DO UPDATE SET title = excluded.title, fetched_at = excluded.fetched_at`,
      )
      .bind(sourceId, i.externalId, i.title, i.url, i.publishedAt, now, firstRun ? 1 : 0),
  );
  await db.batch(stmts);
  const after = await db.prepare("SELECT COUNT(*) AS n FROM events WHERE source_id = ?").bind(sourceId).first<{ n: number }>();
  return (after?.n ?? 0) - (before?.n ?? 0);
}

/**
 * 保存期間のルール
 * - YouTube: API で取ったデータは 30 日以内に更新か削除が必要なので、30 日確認できていないものを消す
 * - それ以外: 一覧に出すのは新着だけなので 90 日で消す
 */
export async function purgeOld(db: D1Database, now: Date): Promise<void> {
  const d30 = new Date(now.getTime() - 30 * 86400_000).toISOString();
  const d90 = new Date(now.getTime() - 90 * 86400_000).toISOString();
  await db.batch([
    db
      .prepare(
        `DELETE FROM events WHERE fetched_at < ? AND source_id IN (SELECT id FROM sources WHERE kind = 'youtube_channel')`,
      )
      .bind(d30),
    db.prepare(`DELETE FROM events WHERE published_at < ?`).bind(d90),
  ]);
}

export async function recentEvents(db: D1Database, idolId: number, limit = 50): Promise<EventRow[]> {
  const { results } = await db
    .prepare(
      `SELECT e.id, e.source_id, e.title, e.url, e.published_at, s.label, s.kind
       FROM events e JOIN sources s ON s.id = e.source_id
       WHERE s.idol_id = ? ORDER BY e.published_at DESC LIMIT ?`,
    )
    .bind(idolId, limit)
    .all<EventRow>();
  return results;
}

export async function pendingNotifications(db: D1Database): Promise<(EventRow & { idol_id: number })[]> {
  const { results } = await db
    .prepare(
      `SELECT e.id, e.source_id, e.title, e.url, e.published_at, s.label, s.kind, s.idol_id
       FROM events e JOIN sources s ON s.id = e.source_id
       WHERE e.notified = 0 ORDER BY e.published_at`,
    )
    .all<EventRow & { idol_id: number }>();
  return results;
}

export async function markNotified(db: D1Database, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  await db.batch(ids.map((id) => db.prepare("UPDATE events SET notified = 1 WHERE id = ?").bind(id)));
}

export interface SubscriptionRow {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export async function followersOf(db: D1Database, idolId: number): Promise<SubscriptionRow[]> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.endpoint, s.p256dh, s.auth FROM subscriptions s
       JOIN follows f ON f.subscription_id = s.id WHERE f.idol_id = ?`,
    )
    .bind(idolId)
    .all<SubscriptionRow>();
  return results;
}

export async function saveSubscription(
  db: D1Database,
  sub: { endpoint: string; p256dh: string; auth: string },
  idolIds: number[],
  now: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO subscriptions (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
    )
    .bind(sub.endpoint, sub.p256dh, sub.auth, now)
    .run();
  const row = await db.prepare("SELECT id FROM subscriptions WHERE endpoint = ?").bind(sub.endpoint).first<{ id: number }>();
  if (!row) return;
  await db.batch([
    db.prepare("DELETE FROM follows WHERE subscription_id = ?").bind(row.id),
    ...idolIds.map((idolId) =>
      db.prepare("INSERT OR IGNORE INTO follows (subscription_id, idol_id) VALUES (?, ?)").bind(row.id, idolId),
    ),
  ]);
}

export async function followedIdolIds(db: D1Database, endpoint: string): Promise<number[]> {
  const { results } = await db
    .prepare(
      `SELECT f.idol_id FROM follows f JOIN subscriptions s ON s.id = f.subscription_id WHERE s.endpoint = ?`,
    )
    .bind(endpoint)
    .all<{ idol_id: number }>();
  return results.map((r) => r.idol_id);
}

export async function deleteSubscription(db: D1Database, endpoint: string): Promise<void> {
  await db.prepare("DELETE FROM subscriptions WHERE endpoint = ?").bind(endpoint).run();
}

export async function deleteSubscriptionById(db: D1Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM subscriptions WHERE id = ?").bind(id).run();
}
