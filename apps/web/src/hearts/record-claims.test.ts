// 하트 중급 1·2(남은 카드 세기, 없는 무늬)의 설명·풀이가 표를 두고 「있다」·「없다」·「알 수 없다」고 한 말을 글에서 모두 뽑아,
// 손 장수까지 맞춰 될 수 있는 판을 빠짐없이 따진 결과와 견준다. 판을 만든 셈은 손 장수를 보지 않아 이것으로만 잡힌다.
import { heartsDeck } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import { falseClaims, readClaims } from "@/tutorial/claims-suite";

import { ExactWorlds } from "./hearts-exact-suite";
import { RECORD_GAMES } from "./hearts-record";
import { HEARTS_LESSONS } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

const PAGES = HEARTS_LESSONS.filter((l) =>
  ["hearts-count", "hearts-void"].includes(l.id),
).flatMap((l) =>
  l.steps.flatMap((s, i) => {
    if (s.kind === "mission" || !s.record) return [];
    const texts = s.kind === "explain" ? s.body : [s.question, s.explain];
    const game = RECORD_GAMES.get(s.record);
    if (!game) throw new Error(`판을 모르는 표: ${l.id} ${i + 1}쪽`);
    const read = texts.map((t) => readClaims(t, SEAT_NAMES, heartsDeck()));
    return [
      {
        name: `${l.id} ${i + 1}쪽`,
        lesson: l.id,
        game,
        claims: read.flatMap((r) => r.claims),
        unread: read.flatMap((r) => r.unread),
      },
    ];
  }),
);

/** 표를 두고 하는 말이 아닌 규칙 문장 */
const RULES = [/뿐이었다면/];

describe("표를 두고 하는 말", () => {
  it.each(PAGES.map((p) => [p.name, p] as const))(
    "%s: 있다·없다·알 수 없다고 한 것이 될 수 있는 모든 판과 맞는다",
    (_n, { game, claims, unread }) => {
      expect(unread.filter((s) => !RULES.some((r) => r.test(s)))).toEqual([]);
      if (claims.length === 0) return;
      const worlds = new ExactWorlds(game);
      expect(
        falseClaims(claims, {
          suit: (seat, suit) => {
            const { has, none } = worlds.withSuit(seat, suit);
            return has && none ? "unsure" : has ? "has" : "none";
          },
          holders: (card) => worlds.holders(card),
        }),
      ).toEqual([]);
    },
  );

  it("없는 무늬 단원의 모든 쪽과 남은 카드 세기의 「누구 손」 쪽에서 말을 읽어 냈다", () => {
    const silent = (id: string) =>
      PAGES.filter((p) => p.lesson === id && p.claims.length === 0);
    expect(silent("hearts-void")).toEqual([]);
    expect(
      PAGES.filter((p) => p.lesson === "hearts-count" && p.claims.length > 0)
        .length,
    ).toBeGreaterThan(5);
  });
});
