// 하트 판 기록 장면(hearts-record.ts): 적어 둔 판을 엔진으로 다시 두어 화면 형식으로 옮긴 것을, 엔진이 아는 손과 규칙에 견준다.
import { passTarget } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import { playsOf } from "@/tutorial/trick-record";

import { COUNT_GAMES } from "./count-scenes";
import {
  atMyTurn,
  cardsOf,
  type HeartsGame,
  replayGame,
  sceneOf,
} from "./hearts-record";

const GAMES: HeartsGame[] = Object.values(COUNT_GAMES);
const { rightA, leftA, acrossA, noneA } = COUNT_GAMES;

describe("엔진으로 다시 두기", () => {
  it("규칙에 어긋난 수가 있으면 장면을 만들지 않는다", () => {
    // 1턴 ♣2에 지호(3번)는 ♣가 있는데 ♠6을 낸다
    expect(() => sceneOf({ ...rightA, tricks: ["C2 S6"] })).toThrow(/S6/);
  });

  it("넘기지 않은 카드를 넘겼다고 적으면 장면을 만들지 않는다", () => {
    const passes = ["C2 C3 C4", ...rightA.passes.slice(1)];
    expect(() => sceneOf({ ...rightA, passes })).toThrow(/pass/);
  });

  it("나온 카드와 지금 네 손을 더하면 겹치지 않는 52장이다", () => {
    for (const game of GAMES) {
      const all = [
        ...playsOf(sceneOf(game).record).map((p) => p.card),
        ...replayGame(game).round.hands.flat(),
      ];
      expect(all).toHaveLength(52);
      expect(new Set(all).size).toBe(52);
    }
  });

  it("내가 낼 차례까지 자르면 엔진도 내 차례이고, 그 턴에 내가 낸 카드는 아직 손에 있다", () => {
    for (const game of GAMES)
      for (let turn = 2; turn <= 9; turn++) {
        const state = replayGame(atMyTurn(game, turn));
        expect(state.round.turn).toBe(0);
        expect(state.round.trickIndex).toBe(turn - 1);
        const mine = state.round.hands[0] ?? [];
        expect(
          cardsOf(game.tricks[turn - 1] ?? "").filter((c) => mine.includes(c)),
        ).toHaveLength(1);
      }
  });
});

describe("표에 보이는 것", () => {
  it.each([
    [leftA, "왼쪽으로 넘김", 1],
    [acrossA, "맞은편으로 넘김", 2],
    [rightA, "오른쪽으로 넘김", 3],
  ] as const)(
    "%#: 방향 글과 내가 넘긴 3장이 보이고, 그 3장은 엔진에서 그 방향 사람이 받았다",
    (game, fact, seat) => {
      const { record } = sceneOf(game);
      expect(record.facts).toEqual([fact]);
      expect(record.passed).toHaveLength(3);
      expect(passTarget(0, game.direction)).toBe(seat);
      const received = replayGame(game).round.received[seat] ?? [];
      expect([...received].sort()).toEqual([...(record.passed ?? [])].sort());
    },
  );

  it("안 넘기는 판에는 넘긴 카드가 없다", () => {
    const { record } = sceneOf(noneA);
    expect(record.facts).toEqual(["안 넘김"]);
    expect(record.passed).toBeUndefined();
  });

  it("턴마다 표의 먹은 사람은 엔진에서 그 턴의 카드를 가져간 사람이다", () => {
    for (const game of GAMES) {
      const { taken } = replayGame(game).round;
      for (const trick of sceneOf(game).record.tricks)
        for (const { card } of trick.plays)
          expect(taken.findIndex((cards) => cards.includes(card))).toBe(
            trick.winner,
          );
    }
  });

  it("점수 카드로 눈에 띄는 것은 하트 13장과 ♠Q뿐이다", () => {
    const { penalties = [] } = sceneOf(rightA).record;
    expect(penalties).toHaveLength(14);
    expect(penalties.filter((c) => !c.startsWith("H"))).toEqual(["SQ"]);
  });
});
