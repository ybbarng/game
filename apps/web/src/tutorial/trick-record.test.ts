// 판 기록 도우미(trick-record.ts·mighty-record.ts): 적어 둔 판을 엔진으로 다시 둔 기록에서 못 본 카드와 없는 무늬를 다시 구해,
// 컴퓨터의 추론(`inferFromPlays`)과 모든 손을 아는 엔진 상태에 견준다.
import { inferFromPlays } from "@game/mighty-ai";
import { isJoker, mightyOf, SUITS, suitOf } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { COUNT_PROBLEMS, exampleLater, exampleNow } from "./count-lessons";
import {
  RECORD_RULES,
  type RecordGame,
  replayGame,
  sceneOf,
} from "./mighty-record";
import { higherThan, missedFollows, mixedIn, playsOf } from "./trick-record";

const GAMES: RecordGame[] = Object.values(COUNT_PROBLEMS)
  .flat()
  .map((p) => p.game);
const BASE = GAMES[0] as RecordGame;

describe("엔진으로 다시 두기", () => {
  it("규칙에 어긋난 수가 있으면 장면을 만들지 않는다", () => {
    // 하린(4번)은 ♠가 있는데 ♥를 낸다
    expect(() => sceneOf({ ...BASE, tricks: ["S9 S5 S6 H5 SQ"] })).toThrow(
      /H5/,
    );
  });

  it("기록에 나온 카드와 지금 다섯 손·묻은 카드를 더하면 53장이고, 겹치지 않는다", () => {
    for (const game of GAMES) {
      const { round } = replayGame(game);
      const all = [
        ...playsOf(sceneOf(game).record).map((p) => p.card),
        ...round.hands.flat(),
        ...round.discarded,
      ];
      expect(all).toHaveLength(53);
      expect(new Set(all).size).toBe(53);
    }
  });

  it("주공에게만 묻은 카드가 보이고, 프렌드 역할은 밝혀진 뒤에만 보인다", () => {
    for (const game of GAMES) {
      const { view, record } = sceneOf(game);
      expect(record.buried !== undefined).toBe(game.declarer === 0);
      expect(record.seats.filter((s) => s.role === "프렌드").length).toBe(
        view.friendRevealed && view.friend !== null ? 1 : 0,
      );
    }
  });
});

describe("기록에서 세기", () => {
  it("따라 내지 않은 무늬: 마이티·조커를 빼면 컴퓨터의 추론과 같고, 엔진이 아는 그 사람 손에 정말 없다", () => {
    let found = 0;
    for (const game of GAMES) {
      const { view, record } = sceneOf(game);
      const kiruda = view.goal?.kiruda ?? "NT";
      const mighty = mightyOf(RECORD_RULES, kiruda);
      const misses = missedFollows(
        record,
        (c) => isJoker(c) || c === mighty,
      ).filter((m) => m.seat !== 0);
      const voids = inferFromPlays(view).voids;
      const { hands } = replayGame(game).round;
      for (let seat = 1; seat < 5; seat++)
        expect(
          SUITS.filter((s) =>
            misses.some((m) => m.seat === seat && m.suit === s),
          ),
        ).toEqual(SUITS.filter((s) => voids.get(seat)?.has(s)));
      for (const m of misses) {
        found++;
        expect(hands[m.seat]?.filter((c) => suitOf(c) === m.suit)).toEqual([]);
      }
    }
    expect(found).toBeGreaterThan(5);
  });

  it("다른 무늬 턴에 섞여 나온 카드: 간과 버린 카드를 턴 번호와 함께 찾는다", () => {
    expect(mixedIn(exampleNow().record, "C")).toEqual([
      { turn: 2, seat: 1, card: "C3" },
    ]);
    expect(mixedIn(exampleLater().record, "S")).toEqual([
      { turn: 4, seat: 4, card: "S4" },
    ]);
  });

  it("더 높은 카드는 높은 것부터이고, A와 조커에는 없다", () => {
    expect(higherThan("HJ")).toEqual(["HA", "HK", "HQ"]);
    expect(higherThan("HA")).toEqual([]);
    expect(higherThan("JK")).toEqual([]);
  });
});
