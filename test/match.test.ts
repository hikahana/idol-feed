import { describe, expect, it } from "vitest";
import { filterByIdol } from "../src/match";
import type { Idol } from "../src/types";

const idol: Idol = { id: 1, slug: "snowman", name: "Snow Man", aliases: ["スノーマン", "目黒蓮"] };
const item = (title: string, excerpt = "") => ({ externalId: title, title, url: "u", publishedAt: "", excerpt });

describe("filterByIdol", () => {
  it("名前の表記ゆれ（全角、空白、大文字小文字）をそろえて一致させる", () => {
    const kept = filterByIdol([item("ＳＮＯＷ ＭＡＮ 新曲"), item("snowman特集"), item("無関係")], idol);
    expect(kept.map((i) => i.title)).toEqual(["ＳＮＯＷ ＭＡＮ 新曲", "snowman特集"]);
  });

  it("抜粋にメンバー名があれば残す", () => {
    expect(filterByIdol([item("ドラマ情報", "目黒蓮が主演")], idol)).toHaveLength(1);
  });
});
