import {
  type Action,
  type Card,
  createMatch,
  createRng,
  createScenario,
  deckFor,
  type Goal,
  type MatchState,
  presetRules,
  step,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { bestKiruda, estimatePoints } from "./hand";
import { heuristicBot } from "./heuristic-bot";
import { analyzeElection, searchBot } from "./search-bot";
import {
  guessTwoSeatHand,
  takesFaceUp,
  twoSeatAuction,
} from "./two-seat-auction";

const two = presetRules("standard2");

function act(state: MatchState, action: Action): MatchState {
  const result = step(state, state.round.turn as number, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

/** 두 사람이 앞면만 골라 13장씩 쥔, 처음 부르는 사람의 공약 차례 */
function firstBid(seed: number, rules = two): MatchState {
  let { state } = createMatch({ rules, seed });
  while (state.round.phase === "pick")
    state = act(state, { type: "pick", index: 0 });
  return state;
}

const mean = (xs: readonly number[]) =>
  xs.reduce((a, b) => a + b, 0) / xs.length;

describe("둘이 하는 판의 공약", () => {
  // ◆ 여섯 장(A 포함)과 ♥A
  const hand: Card[] = [
    ...(["DA", "D10", "D8", "D7", "D6", "D4"] as const),
    ...(["HA", "H9", "S7", "S5", "C10", "C4", "C2"] as const),
  ];

  it("같은 패를 둘이면 이길 턴 수로, 다섯이면 점수 카드 장수로 어림한다", () => {
    expect(estimatePoints(two, hand, "D")).toBeCloseTo(7.75);
    expect(estimatePoints(presetRules("standard5"), hand, "D")).toBeCloseTo(
      13.75,
    );
  });

  // 어림 7.75에 2를 더해 9까지
  it.each([
    [8, { type: "bid", goal: { kiruda: "D", score: 9 } }],
    [9, { type: "pass" }],
  ])(
    "상대가 %i턴을 부르면 어림보다 2턴 위 안에서만 올린다",
    (raise, answer) => {
      let state = firstBid(1);
      const me = state.round.turn as number;
      expect([...(state.round.hands[me] as Card[])].sort()).toEqual(
        [...hand].sort(),
      );
      state = act(state, { type: "bid", goal: { kiruda: "D", score: 7 } });
      state = act(state, { type: "bid", goal: { kiruda: "S", score: raise } });
      expect(heuristicBot.decide(viewOf(state, me), createRng(1))).toEqual(
        answer,
      );
    },
  );
});

describe("둘이 하는 판에서 쓰지 않는 요령", () => {
  it("한 장뿐인 무늬를 비우는 대신 가장 낮은 카드를 묻는다", () => {
    const state = createScenario({
      rules: two,
      phase: "exchange",
      declarer: 0,
      goal: { kiruda: "D", score: 9 },
      hands: [
        [
          ...(["C3", "C4", "C7", "CK", "CA", "D4", "D6"] as const),
          ...(["D7", "DJ", "DQ", "H3", "H6", "HA", "SJ"] as const),
        ],
        [
          ...(["C2", "C5", "C6", "D2", "D3", "D5", "H2"] as const),
          ...(["H4", "H5", "S2", "S3", "S4", "S5"] as const),
        ],
      ],
    });
    expect(heuristicBot.decide(viewOf(state, 0), createRng(1))).toEqual({
      type: "exchange",
      goal: { kiruda: "D", score: 9 },
      discard: ["H3"],
    });
  });

  it("선 무늬가 없어 기루다로 자를 때 10 대신 가장 싼 기루다를 낸다", () => {
    const lead = createScenario({
      rules: two,
      phase: "play",
      declarer: 0,
      goal: { kiruda: "H", score: 9 },
      hands: [
        ["CA", "D5", "CQ", "HJ", "DJ"],
        ["SK", "S2", "DA", "H10", "H5"],
      ],
      trickIndex: 8,
    });
    const state = act(lead, { type: "play", card: "CA" });
    expect(heuristicBot.decide(viewOf(state, 1), createRng(1))).toEqual({
      type: "play",
      card: "H5",
    });
  });

  it("조커가 어디 있는지 몰라도 조커콜을 한다", () => {
    const state = createScenario({
      rules: two,
      phase: "play",
      declarer: 0,
      goal: { kiruda: "H", score: 9 },
      hands: [
        ["C3", "H9", "H5", "D7", "S4", "S6"],
        ["JK", "HQ", "C9", "D2", "D8", "S9"],
      ],
      trickIndex: 7,
    });
    expect(heuristicBot.decide(viewOf(state, 0), createRng(1))).toEqual({
      type: "play",
      card: "C3",
      jokerCall: true,
    });
  });
});

describe("둘이 하는 판의 고수", () => {
  it("판을 둬 보고 나은 기루다로 공약한다(어림으로는 ♠, 둬 보면 노기루다)", () => {
    const state = firstBid(35);
    const view = viewOf(state, state.round.turn as number);
    expect(heuristicBot.decide(view, createRng(1))).toEqual({
      type: "bid",
      goal: { kiruda: "S", score: 7 },
    });
    expect(searchBot.decide(view, createRng(1))).toEqual({
      type: "bid",
      goal: { kiruda: "NT", score: 7 },
    });
  });

  // 주공이 남은 27장을 모두 받아 두면 거의 모든 턴을 이긴다: 내가 주공이면 크게 벌고, 상대가 주공이면 크게 잃는다
  it("출마와 포기를 둬 볼 때 주공은 바닥 카드 한 장만 받는다", () => {
    const state = firstBid(35);
    const view = viewOf(state, state.round.turn as number);
    if (view.decision?.kind !== "election")
      throw new Error("공약 차례가 아니다");
    const { bid, stay } = analyzeElection(
      view,
      view.decision,
      24,
      createRng(1),
    );
    expect(mean(bid?.samples ?? [])).toBeLessThan(4);
    expect(mean(stay)).toBeGreaterThan(-2);
  });
});

describe("둘이 하는 판의 고수가 셈하는 포기의 값", () => {
  /** 포기했을 때의 평균 돈 */
  const stayMean = (state: MatchState) => {
    const view = viewOf(state, state.round.turn as number);
    if (view.decision?.kind !== "election")
      throw new Error("공약 차례가 아니다");
    return mean(analyzeElection(view, view.decision, 24, createRng(1)).stay);
  };

  it("상대가 공약했으면 그 공약으로 둔다: 높게 불렀을수록 내가 번다", () => {
    const after = (score: number) =>
      stayMean(
        act(firstBid(27), { type: "bid", goal: { kiruda: "S", score } }),
      );
    expect(after(10) - after(7)).toBeGreaterThan(1.5);
  });

  it("아직 공약이 없으면 상대가 가장 낮은 공약을 부른다: 최소 10턴이면 내가 번다", () => {
    expect(stayMean(firstBid(45, { ...two, minGoal: 10 }))).toBeGreaterThan(3);
  });

  it("상대도 포기했으면 다시 나누므로 0이다", () => {
    expect(stayMean(act(firstBid(35), { type: "pass" }))).toBe(0);
  });
});

describe("둘이 하는 판에서 상대가 먼저 포기했을 때", () => {
  // 최소 공약 13이면 어느 패로도 어림이 모자라, 포기하면 다시 나누기만 되풀이된다
  it.each([
    ["중수", heuristicBot],
    ["고수", searchBot],
  ])("%s는 다시 나누지 않게 가장 낮은 공약을 부른다", (_, bot) => {
    let state = firstBid(5, { ...two, minGoal: 13 });
    state = act(state, { type: "pass" });
    const view = viewOf(state, state.round.turn as number);
    expect(view.decision).toMatchObject({ kind: "election", canPass: true });
    expect(bot.decide(view, createRng(1))).toMatchObject({
      type: "bid",
      goal: { score: 13 },
    });
  });
});

describe("둘이 하는 판의 공약 이어 보기", () => {
  // 어림 7.75(◆)
  const strong: Card[] = [
    ...(["DA", "D10", "D8", "D7", "D6", "D4"] as const),
    ...(["HA", "H9", "S7", "S5", "C10", "C4", "C2"] as const),
  ];
  // 그림 카드가 없다
  const weak: Card[] = [
    ...(["D2", "D3", "D5", "H2", "H3", "H4", "H5"] as const),
    ...(["S2", "S3", "S4", "C3", "C5", "C6"] as const),
  ];
  const auction = (
    hands: Card[][],
    start: Partial<Parameters<typeof twoSeatAuction>[2]>,
    rules = two,
  ) =>
    twoSeatAuction(rules, hands, {
      turn: 0,
      goal: null,
      bidder: null,
      passed: [false, false],
      ...start,
    });

  it("상대가 부른 공약보다 높게, 어림보다 2턴 위 안에서 올린다", () => {
    const goal = { kiruda: "S", score: 8 } as const;
    expect(auction([strong, weak], { goal, bidder: 1 })).toEqual({
      seat: 0,
      goal: { kiruda: "D", score: 9 },
    });
  });

  it("더 올릴 수 없으면 먼저 부른 사람이 그 공약으로 주공이 된다", () => {
    const goal = { kiruda: "S", score: 9 } as const;
    expect(auction([strong, weak], { goal, bidder: 1 })).toEqual({
      seat: 1,
      goal,
    });
  });

  it("한 사람이 포기했으면 남은 사람이 모자란 패로도 가장 낮은 공약을 부른다", () => {
    expect(
      auction(
        [weak, strong],
        { passed: [false, true] },
        { ...two, minGoal: 13 },
      ),
    ).toMatchObject({ seat: 0, goal: { score: 13 } });
  });
});

describe("둘이 하는 판의 상대 손패 추측", () => {
  const pool = deckFor(two).slice(0, 40);

  it("J보다 낮은 앞면 카드는 버리고 다음 카드를 받아, 무작위로 나눈 패보다 높은 카드가 많다", () => {
    const rng = createRng(1);
    const high = Array.from({ length: 200 }, () => {
      const { hand, rest } = guessTwoSeatHand(two, pool, 13, null, rng);
      expect([...hand, ...rest].sort()).toEqual([...pool].sort());
      expect(hand).toHaveLength(13);
      return hand.filter(takesFaceUp).length;
    });
    const share = pool.filter(takesFaceUp).length / pool.length;
    // 앞면이 낮은 카드였던 자리(1 − share)에서 한 번 더 기회가 있다
    expect(mean(high) / 13).toBeGreaterThan(share * 1.3);
  });

  it("상대가 부른 기루다와 공약을 부를 만한 패로 추측한다", () => {
    const said = { kiruda: "H", score: 8 } as const;
    const rng = createRng(1);
    const fits = Array.from({ length: 50 }, () => {
      const { hand } = guessTwoSeatHand(two, deckFor(two), 13, said, rng);
      const { kiruda, estimate } = bestKiruda(two, hand);
      return kiruda === "H" && estimate + 2 >= 8;
    });
    // 마흔 번 안에 못 찾은 것은 드물다
    expect(fits.filter(Boolean).length).toBeGreaterThan(40);
  });

  it("부를 만한 패를 못 찾으면, 나눠 본 패 가운데 그 공약에 가장 가까운 것으로 추측한다", () => {
    // 기준대로면 노기루다는 부르는 일이 드물어 늘 못 찾는다
    const turns = (said: Goal | null) => {
      const rng = createRng(1);
      return mean(
        Array.from({ length: 50 }, () => {
          const { hand } = guessTwoSeatHand(two, deckFor(two), 13, said, rng);
          return estimatePoints(two, hand, "NT");
        }),
      );
    };
    expect(turns({ kiruda: "NT", score: 10 })).toBeGreaterThan(turns(null) + 1);
  });
});
