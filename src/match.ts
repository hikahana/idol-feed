import type { FetchedItem, Idol } from "./types";

/** 全角・半角や大文字小文字、空白の違いをそろえて比べる */
export function normalize(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/** タイトルか抜粋にアイドル名か別名が入っている項目だけを残す */
export function filterByIdol(items: FetchedItem[], idol: Idol): FetchedItem[] {
  const words = [idol.name, ...idol.aliases].map(normalize).filter((w) => w.length > 0);
  return items.filter((item) => {
    const hay = normalize(`${item.title} ${item.excerpt ?? ""}`);
    return words.some((w) => hay.includes(w));
  });
}
