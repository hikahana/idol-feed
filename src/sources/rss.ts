import type { FetchedItem } from "../types";

/**
 * RSS 2.0 と Atom の両方を読む小さなパーサー。
 * Workers には DOMParser がないので、必要な要素だけを正規表現で取り出す。
 * 画像や本文は読まない（タイトル、リンク、日時、絞り込み用の抜粋だけ）。
 */
export function parseFeed(xml: string): FetchedItem[] {
  const items: FetchedItem[] = [];
  const blocks = matchAll(xml, /<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  const isAtom = blocks.length === 0;
  const entries = isAtom ? matchAll(xml, /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi) : blocks;

  for (const body of entries) {
    const title = text(tag(body, "title"));
    const link = isAtom ? atomLink(body) : text(tag(body, "link"));
    if (!title || !link) continue;
    const guid = text(tag(body, isAtom ? "id" : "guid")) || link;
    const date =
      text(tag(body, "pubDate")) ||
      text(tag(body, "dc:date")) ||
      text(tag(body, "published")) ||
      text(tag(body, "updated"));
    const excerpt = stripTags(text(tag(body, "description")) || text(tag(body, "summary")));
    items.push({
      externalId: guid,
      title,
      url: link,
      publishedAt: toIso(date),
      excerpt,
    });
  }
  return items;
}

function matchAll(s: string, re: RegExp): string[] {
  return Array.from(s.matchAll(re), (m) => m[1]);
}

function tag(body: string, name: string): string | undefined {
  const escaped = name.replace(":", "\\:");
  const m = body.match(new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return m?.[1];
}

function atomLink(body: string): string {
  const links = Array.from(body.matchAll(/<link\b([^>]*)\/?>/gi), (m) => m[1]);
  const pick = links.find((a) => /rel=["']alternate["']/i.test(a)) ?? links.find((a) => !/rel=/i.test(a)) ?? links[0];
  return pick?.match(/href=["']([^"']+)["']/i)?.[1] ?? "";
}

function text(raw: string | undefined): string {
  if (!raw) return "";
  const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return decodeEntities(cdata ? cdata[1] : raw).trim();
}

function stripTags(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function toIso(date: string): string {
  const t = Date.parse(date);
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
}

/** 条件付き GET で取得し、変わっていなければ null を返す */
export async function fetchFeed(
  url: string,
  state: Record<string, string>,
): Promise<{ items: FetchedItem[] | null; state: Record<string, string> }> {
  const headers: Record<string, string> = {
    "User-Agent": "idol-feed/0.1 (+personal project; checks every 30 minutes)",
    Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.1",
  };
  if (state.etag) headers["If-None-Match"] = state.etag;
  if (state.lastModified) headers["If-Modified-Since"] = state.lastModified;

  const res = await fetch(url, { headers });
  if (res.status === 304) return { items: null, state };
  if (!res.ok) throw new Error(`RSS ${res.status}`);
  const next = { ...state };
  const etag = res.headers.get("ETag");
  const lm = res.headers.get("Last-Modified");
  if (etag) next.etag = etag;
  if (lm) next.lastModified = lm;
  return { items: parseFeed(await res.text()), state: next };
}
