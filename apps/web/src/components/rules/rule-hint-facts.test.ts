// @vitest-environment node
import {
  type Action,
  type Card,
  createMatch,
  isDealMiss,
  jokerCallOf,
  type Kiruda,
  mightyOf,
  playableCards,
  presetRules,
  type RuleSet,
  scoreRound,
  step,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import {
  BOOL_GROUPS,
  CARD_FIELDS,
  DEAL_MISS_FIELDS,
  fieldText,
} from "./rule-fields";

/*
 * 마이티 옵션 풀이가 엔진이 하는 일과 같은지. 풀이 글과 엔진 결과를 나란히 견주어, 어느 쪽이 바뀌어도 실패한다
 */

const FIVE = presetRules("standard5");
const TWO = presetRules("standard2");
const hintOf = (key: string, players = 5) =>
  BOOL_GROUPS.flatMap((g) => g.fields)
    .filter((f) => f.key === key)
    .map((f) => fieldText(f, players).hint)[0];

describe("기루다와 무늬가 같을 때의 카드", () => {
  const cards = (["S", "H", "D", "C", "NT"] as Kiruda[]).map((kiruda) => [
    kiruda,
    mightyOf(FIVE, kiruda),
    jokerCallOf(FIVE, kiruda),
  ]);

  it("마이티는 스페이드 기루다에서만, 조커콜 카드는 클로버 기루다에서만 바뀐다", () => {
    const { mighty, alterMighty, jokerCall, alterJokerCall } = FIVE;
    expect(cards).toEqual([
      ["S", alterMighty, jokerCall],
      ["H", mighty, jokerCall],
      ["D", mighty, jokerCall],
      ["C", mighty, alterJokerCall],
      ["NT", mighty, jokerCall],
    ]);
    expect(CARD_FIELDS.flatMap((f) => ("hint" in f ? [f.hint] : []))).toEqual([
      "기루다가 마이티와 같은 무늬면 이 카드가 마이티가 돼요.",
      "기루다가 조커콜 카드와 같은 무늬면 이 카드가 조커콜 카드가 돼요.",
    ]);
  });
});

describe("포기한 사람도 다시 부를 수 있어요", () => {
  /** 첫 사람이 부르고, 둘째가 포기하고, 셋째가 더 높이 부르고, 나머지는 포기한 뒤의 다음 차례들 */
  const turnsAfter = (passAgain: boolean) => {
    let { state } = createMatch({
      rules: { ...FIVE, passAgain },
      seed: 7,
    });
    const first = state.round.turn as number;
    const act = (action: Action) => {
      const done = step(state, state.round.turn as number, action);
      if (!done.ok) throw new Error(done.error);
      state = done.state;
    };
    const bid = (score: number) =>
      act({ type: "bid", goal: { kiruda: "H", score } });
    bid(13);
    act({ type: "pass" });
    bid(14);
    act({ type: "pass" });
    act({ type: "pass" });
    const again = state.round.turn;
    bid(15);
    return [again, state.round.turn].map((s) =>
      s === null ? null : (s - first + 5) % 5,
    );
  };

  it("켜면 새 공약 뒤에 포기한 둘째에게 차례가 오고, 끄면 부른 셋째에게 간다", () => {
    expect([turnsAfter(true), turnsAfter(false)]).toEqual([
      [0, 1],
      [0, 2],
    ]);
    expect(hintOf("passAgain")).toBe(
      "누가 공약을 새로 부르면 앞에서 포기한 사람에게도 다시 차례가 와요.",
    );
  });
});

describe("카드 내기", () => {
  /** 기루다는 하트. `lead`는 앞사람이 낸 카드 */
  const can = (
    rules: Partial<RuleSet>,
    trickIndex: number,
    hand: Card[],
    lead: Card[] = [],
  ) =>
    playableCards(
      { rules: { ...FIVE, ...rules }, kiruda: "H", trickIndex },
      hand,
      {
        cards: lead,
        jokerSuit: null,
        jokerCalled: false,
      },
    );

  it("「마지막 턴에 마이티 내기」를 끄면 그 앞 턴에 마이티를 내야 한다", () => {
    const hand: Card[] = ["SA", "D5"];
    expect([
      can({ mightyInLastTrick: false }, 8, hand),
      can({ mightyInLastTrick: true }, 8, hand),
    ]).toEqual([["SA"], hand]);
    expect(hintOf("mightyInLastTrick")).toMatch(/그 앞 턴까지 내야 해요\.$/);
  });

  it("「첫 턴에 기루다 내기」를 끄면 선 무늬가 없어도 못 내고, 기루다뿐이면 낸다", () => {
    const off = { kirudaInFirstTrick: false };
    const on = { kirudaInFirstTrick: true };
    expect([
      can(off, 0, ["H5", "D5"], ["C9"]),
      can(on, 0, ["H5", "D5"], ["C9"]),
      can(off, 0, ["H5", "H6"], ["C9"]),
    ]).toEqual([["D5"], ["H5", "D5"], ["H5", "H6"]]);
    expect(hintOf("kirudaInFirstTrick")).toBe(
      "끄면 첫 턴에 선 무늬가 손에 없어도 기루다를 낼 수 없어요. 손에 기루다뿐이면 낼 수 있어요.",
    );
  });

  it("주공이 첫 턴을 기루다로 시작하려면 두 옵션을 모두 켜야 한다", () => {
    const starts = (leader: boolean, others: boolean) =>
      can({ leaderKirudaInFirstTrick: leader, kirudaInFirstTrick: others }, 0, [
        "H5",
        "D5",
      ]).includes("H5");
    expect([
      starts(true, true),
      starts(true, false),
      starts(false, true),
      starts(false, false),
    ]).toEqual([true, false, false, false]);
    const label = BOOL_GROUPS.flatMap((g) => g.fields).find(
      (f) => f.key === "kirudaInFirstTrick",
    )?.label;
    expect(hintOf("leaderKirudaInFirstTrick")).toBe(
      `주공이 첫 턴을 기루다로 시작할 수 있어요. 「${label}」도 켜야 해요.`,
    );
  });
});

describe("점수 배수", () => {
  const NO_DOUBLE: Partial<RuleSet> = {
    doubleForRun: false,
    doubleForDeclaredRunOnly: false,
    staticRun: false,
    doubleForReverseRun: false,
  };
  /** 여당이 `got`만큼 땄을 때 2배가 되는가. 다섯 명은 점수 카드 20장, 둘은 13턴 */
  const doubled = (
    base: RuleSet,
    key: keyof RuleSet,
    score: number,
    got: number,
  ) => {
    const two = base.playerCount === 2;
    const result = scoreRound({
      rules: { ...base, ...NO_DOUBLE, [key]: true },
      goal: { kiruda: "H", score },
      players: two ? [0, 1] : [0, 1, 2, 3, 4],
      declarer: 0,
      friend: two ? null : 1,
      noFriendDeclared: false,
      scoredBySeat: two ? [got, 13 - got] : [got, 0, 20 - got, 0, 0],
      discardedPoints: 0,
      money: two ? [100, 100] : [100, 100, 100, 100, 100],
    });
    return result.multipliers.length > 0;
  };

  it("런 2배는 다 가져왔을 때만", () => {
    expect([
      doubled(FIVE, "doubleForRun", 15, 20),
      doubled(FIVE, "doubleForRun", 15, 19),
      doubled(TWO, "doubleForRun", 8, 13),
      doubled(TWO, "doubleForRun", 8, 12),
    ]).toEqual([true, false, true, false]);
    expect([hintOf("doubleForRun"), hintOf("doubleForRun", 2)]).toEqual([
      "여당이 점수 카드 20장을 다 가져오면 점수를 2배로 해요.",
      "주공이 13턴을 모두 이기면 점수를 2배로 해요.",
    ]);
  });

  it("선언한 런만 2배는 공약도 그만큼 불렀을 때만", () => {
    expect([
      doubled(FIVE, "doubleForDeclaredRunOnly", 20, 20),
      doubled(FIVE, "doubleForDeclaredRunOnly", 19, 20),
      doubled(TWO, "doubleForDeclaredRunOnly", 13, 13),
      doubled(TWO, "doubleForDeclaredRunOnly", 12, 13),
    ]).toEqual([true, false, true, false]);
    expect([
      hintOf("doubleForDeclaredRunOnly"),
      hintOf("doubleForDeclaredRunOnly", 2),
    ]).toEqual([
      "공약으로 20 이상을 부르고 20장을 다 가져왔을 때만 2배예요.",
      "공약으로 13을 부르고 13턴을 모두 이겼을 때만 2배예요.",
    ]);
  });

  it("백런 2배는 여당이 지고 야당이 정한 수를 채웠을 때만", () => {
    const five = { ...FIVE, reverseRunCondition: "eleven" } as const;
    const two = { ...TWO, reverseRunCondition: "eleven" } as const;
    expect([
      doubled(five, "doubleForReverseRun", 15, 9),
      doubled(five, "doubleForReverseRun", 15, 10),
      doubled(two, "doubleForReverseRun", 8, 2),
      doubled(two, "doubleForReverseRun", 8, 3),
    ]).toEqual([true, false, true, false]);
    // 야당이 11장을 가져가도 여당이 공약을 지키면 백런이 아니다
    expect(doubled({ ...five, minGoal: 8 }, "doubleForReverseRun", 8, 9)).toBe(
      false,
    );
    expect([
      hintOf("doubleForReverseRun"),
      hintOf("doubleForReverseRun", 2),
    ]).toEqual([
      "여당이 지고 야당이 점수 카드를 정한 장수 이상 가져오면 점수를 2배로 해요.",
      "주공이 지고 야당이 정한 수만큼 턴을 이기면 점수를 2배로 해요.",
    ]);
  });
});

it("「줄인 장수로도 10·J 조건 보기」: 10과 K에 조커가 있으면 10 한 장뿐인 것으로 친다", () => {
  const rest: Card[] = ["S5", "S6", "H7", "H8", "D6", "D7", "C5"];
  const miss = (duplicate: boolean, hand: Card[]) =>
    isDealMiss(
      {
        ...FIVE,
        dealMiss: {
          ...FIVE.dealMiss,
          only10: true,
          jokerCountsMinusOne: true,
          noPoint: false,
          duplicate,
        },
      },
      hand,
      "NT",
    );
  expect([
    miss(true, ["H10", "DK", "JK", ...rest]),
    miss(false, ["H10", "DK", "JK", ...rest]),
    miss(true, ["H10", "DK", "C6", ...rest]),
  ]).toEqual([true, false, false]);
  expect(DEAL_MISS_FIELDS.find((f) => f.key === "duplicate")).toMatchObject({
    label: "줄인 장수로도 10·J 조건 보기",
    hint: "점수 카드가 10과 K 두 장일 때 조커로 1장을 빼면 1장이 돼요. 그러면 점수 카드가 10 한 장뿐인 것으로 쳐요.",
  });
});
