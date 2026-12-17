export interface Env {
  DB: D1Database;
  SITE_NAME: string;
  VAPID_SUBJECT: string;
  YOUTUBE_API_KEY?: string;
  VAPID_PUBLIC_KEY?: string;      // base64url の公開鍵（ブラウザに渡す）
  VAPID_PRIVATE_KEY_JWK?: string; // 秘密鍵（JWK の JSON 文字列）
}

export interface Idol {
  id: number;
  slug: string;
  name: string;
  aliases: string[];
}

export type SourceKind = "youtube_channel" | "rss" | "x_embed" | "tiktok_embed" | "link";

export interface Source {
  id: number;
  idol_id: number;
  kind: SourceKind;
  identifier: string;
  label: string;
  needs_keyword: number;
  state: Record<string, string>;
  last_checked_at: string | null;
  last_error: string | null;
}

/** 情報源から取ってきた1件。保存前の形 */
export interface FetchedItem {
  externalId: string;
  title: string;
  url: string;
  publishedAt: string; // ISO 8601
  excerpt?: string;    // 絞り込みにだけ使い、保存しない
}

export interface EventRow {
  id: number;
  source_id: number;
  title: string;
  url: string;
  published_at: string;
  label: string;
  kind: SourceKind;
}
