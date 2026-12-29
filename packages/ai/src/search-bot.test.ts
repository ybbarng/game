import {
  type Action,
  type Card,
  createMatch,
  createRng,
  createScenario,
  deckFor,
  type FriendDeclaration,
  fullDeck,
  type MatchState,
  presetRules,
  RULE_PRESETS,
  type RuleSet,
  step,
  suitOf,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { friendCardExcluded, friendCardHolder } from "./belief";
import { heuristicBot } from "./heuristic-bot";
import { CAREFUL } from "./persona";
import { randomBot } from "./random-bot";
import {
  buriedByTwo,
  canHold,
  createSearchBot,
  evaluatePlays,
  handGuesser,
  type Inference,
  inferFromPlays,
  sampleHands,
  searchBot,
} from "./search-bot";
import { simulate } from "./simulate";

const standard5 = presetRules("standard5");

/** 기루다 ♥, 1번이 선으로 ♣를 낸 장면에서 몇 장을 내 본다 */
function playedScene(plays: [number, Card][]) {
  const state = createScenario({
    rules: standard5,
    phase: "play",
    declarer: 1,
    goal: { kiruda: "H", score: 13 },
    leader: 1,
    hands: [
      ["H2", "D3"],
      ["C5", "D4"],
      ["SA", "S9"],
      ["D9", "C9"],
      ["C10", "S2"],
    ],
  });
  let current = state;
  for (const [seat, card] of plays) {
    const result = step(current, seat, { type: "play", card });
    if (!result.ok) throw new Error(result.error);
    current = result.state;
  }
  return current;
}

describe("수마다의 셈", () => {
  it("3마 마지막 턴에는 남은 두 장이 정해져 있어, 어떻게 추측해도 셈이 같다", () => {
    const rules = presetRules("standard3");
    // 주공이 ◆10을 내는 마지막 턴. 남은 ◆J에 지지만, 3마에 없는 ◆2·◆4~7이 남았다고 보면 이기는 판이 섞인다
    const hands: Card[][] = [["D10"], ["DJ"], ["D3"]];
    const discarded: Card[] = ["D8", "D9", "DQ"];
    const state = createScenario({
      rules,
      phase: "play",
      declarer: 0,
      goal: { kiruda: "H", score: 12 },
      trickIndex: 9,
      hands,
      discarded,
    });
    // 나머지 스물일곱 장은 앞의 아홉 턴에 나왔다: 조커로 ♠를 부른 턴부터 ♠, ♥, ♣, ◆ 차례
    const left = [...hands.flat(), ...discarded];
    const out: Card[] = ["JK"];
    for (const suit of ["S", "H", "C", "D"])
      out.push(
        ...deckFor(rules).filter(
          (c) => suitOf(c) === suit && !left.includes(c),
        ),
      );
    expect(out).toHaveLength(27);
    state.round.tricks = Array.from({ length: 9 }, (_, i) => ({
      leader: 0,
      plays: out.slice(i * 3, i * 3 + 3).map((card, seat) => ({ seat, card })),
      jokerSuit: i === 0 ? "S" : null,
      jokerCalled: false,
      winner: 0,
    }));
    const view = viewOf(state, 0);
    const means = Array.from(
      { length: 20 },
      (_, seed) =>
        evaluatePlays(view, createRng(seed), 1, { ...CAREFUL, memory: 1 })?.[0]
          ?.mean,
    );
    expect(means[0]).toBeTypeOf("number");
    expect(new Set(means).size).toBe(1);
  });

  it("둘이 할 때 야당은, 아무도 고르지 않은 카드의 점수까지 주공이 버린 것으로 세지 않는다", () => {
    // 버린 점수를 야당이 받고 야당이 공약만큼 따면 두 배인 규칙. 이 턴 하나와 버린 한 장으로는 8에 못 미친다
    const meanWith = (discardedPointsToOpposition: boolean) => {
      const state = createScenario({
        rules: {
          ...presetRules("standard2"),
          discardedPointsToOpposition,
          doubleForReverseRun: true,
          reverseRunCondition: "goal",
        },
        phase: "play",
        declarer: 0,
        goal: { kiruda: "H", score: 8 },
        leader: 1,
        trickIndex: 12,
        // 마이티로 늘 이기므로, 추측이 달라도 이 턴의 셈은 같다
        hands: [["C4"], ["SA"]],
      });
      return evaluatePlays(viewOf(state, 1), createRng(1), 8)?.[0]?.mean;
    };
    expect(meanWith(true)).toBeTypeOf("number");
    expect(meanWith(true)).toBe(meanWith(false));
  });

  it("둘이 할 때 주공이 버렸을 한 장은 남은 카드 가운데 고르게 뽑고, 셈에 들지 않는 규칙이면 난수를 쓰지 않는다", () => {
    const rules = {
      ...presetRules("standard2"),
      discardedPointsToOpposition: true,
    };
    const rest: Card[] = ["CK", "C5", "D4", "S10"];
    const rng = createRng(1);
    const drawn = Array.from({ length: 400 }, () =>
      buriedByTwo(rules, rest, rng),
    );
    for (const card of rest) {
      const times = drawn.filter((d) => d.length === 1 && d[0] === card).length;
      expect(times).toBeGreaterThan(70);
      expect(times).toBeLessThan(130);
    }
    const untouched = createRng(1);
    expect(buriedByTwo(presetRules("standard2"), rest, untouched)).toEqual([]);
    expect(untouched).toEqual(createRng(1));
  });
});

describe("낸 카드로 알아내기", () => {
  it("선 무늬를 따라 내지 않은 사람은 그 무늬가 떨어졌다", () => {
    // 2번은 ♣가 없어 ♠9를 냈다. 3번은 ♣9로 따라 냈다.
    const state = playedScene([
      [1, "C5"],
      [2, "S9"],
      [3, "C9"],
    ]);
    const { voids } = inferFromPlays(viewOf(state, 0));
    expect(voids.get(2)?.has("C")).toBe(true);
    expect(voids.has(3)).toBe(false);
  });

  it("마이티는 무늬와 상관없이 낼 수 있어서 무늬가 떨어졌다는 뜻이 아니다", () => {
    const state = playedScene([
      [1, "C5"],
      [2, "SA"],
    ]);
    expect(inferFromPlays(viewOf(state, 0)).voids.has(2)).toBe(false);
  });

  /** 기루다 ♥에 마이티 ♠A. 0번이 선으로 `lead`를 내고 1번이 `card`를 낸 뒤, 1번에 대해 알게 된 것 */
  function knownOf(
    over: Partial<RuleSet>,
    trickIndex: number,
    lead: Extract<Action, { type: "play" }>,
    hand: Card[],
  ) {
    const state = createScenario({
      rules: { ...standard5, ...over },
      phase: "play",
      declarer: 0,
      goal: { kiruda: "H", score: 13 },
      trickIndex,
      hands: [
        [lead.card, "D2"],
        hand,
        ["D4", "D5"],
        ["D6", "D7"],
        ["D8", "D9"],
      ],
    });
    let current = state;
    const plays: [number, Extract<Action, { type: "play" }>][] = [
      [0, lead],
      [1, { type: "play", card: hand[0] as Card }],
    ];
    for (const [seat, action] of plays) {
      const result = step(current, seat, action);
      if (!result.ok) throw new Error(result.error);
      current = result.state;
    }
    const known = inferFromPlays(viewOf(current, 2));
    return {
      voids: [...(known.voids.get(1) ?? [])],
      noJoker: known.noJoker.has(1),
      noMighty: known.noMighty.has(1),
      notBoth: known.notBoth.has(1),
    };
  }
  const leadOf = (card: Card, jokerCall = false) =>
    ({ type: "play", card, jokerCall }) as const;

  it("첫 턴에 마이티를 못 내는 규칙에서는, 선 무늬를 못 따라 낸 사람이 그 무늬의 마이티는 쥐고 있을 수 있다", () => {
    const hand: Card[] = ["D3", "SA"];
    expect(
      knownOf({ mightyInFirstTrick: false }, 0, leadOf("S5"), hand),
    ).toMatchObject({ voids: ["S"], noMighty: false });
    // 마이티를 낼 수 있는 턴이면 따라 냈어야 한다
    expect(
      knownOf({ mightyInFirstTrick: false }, 1, leadOf("S5"), ["D3", "C3"]),
    ).toMatchObject({ voids: ["S"], noMighty: true });
  });

  it("막 턴에 조커를 못 내면 그 앞 턴에 내야 한다. 다른 카드를 낸 사람은 조커가 없다", () => {
    const hand: Card[] = ["C3", "C4"];
    const at = (jokerInLastTrick: boolean, trickIndex: number) =>
      knownOf({ jokerInLastTrick }, trickIndex, leadOf("C5"), hand).noJoker;
    expect(at(false, 8)).toBe(true);
    expect(at(false, 7)).toBe(false);
    expect(at(true, 8)).toBe(false);
  });

  it("막 턴에 마이티도 조커도 못 내면, 그 앞 턴에는 마이티를 먼저 낸다. 마이티를 낸 사람은 조커를 쥐고 있을 수 있다", () => {
    const rules = { mightyInLastTrick: false, jokerInLastTrick: false };
    expect(knownOf(rules, 8, leadOf("C5"), ["SA", "C4"]).noJoker).toBe(false);
    expect(knownOf(rules, 8, leadOf("C5"), ["C3", "C4"])).toMatchObject({
      noJoker: true,
      noMighty: true,
    });
    // 두 턴 앞에는 둘을 함께 쥔 사람만 둘 가운데 하나를 내야 한다
    expect(knownOf(rules, 7, leadOf("C5"), ["C3", "C4"])).toMatchObject({
      noJoker: false,
      noMighty: false,
      notBoth: true,
    });
  });

  it("조커콜에 마이티를 낸 사람은, 마이티로 대신 낼 수 없는 규칙이면 조커가 없다", () => {
    const at = (mightyOverridesJokerCall: boolean) =>
      knownOf({ mightyOverridesJokerCall }, 3, leadOf("C3", true), ["SA", "D3"])
        .noJoker;
    expect(at(false)).toBe(true);
    expect(at(true)).toBe(false);
  });

  it("조커를 쥔 채 조커콜을 당해 첫 턴에 마이티를 냈으면, 다른 무늬가 떨어졌다고 보지 않는다", () => {
    const rules = {
      mightyInFirstTrick: false,
      mightyOverridesJokerCall: true,
      jokerCallEffectInFirstTrick: true,
    };
    expect(
      knownOf(rules, 0, leadOf("C3", true), ["SA", "JK", "C4"]).voids,
    ).toEqual([]);
  });

  it("선이 첫 턴에 기루다를 못 내는 규칙에서, 그런데도 기루다를 낸 선은 다른 무늬가 하나도 없다", () => {
    const voidsOfLeader = (leaderKirudaInFirstTrick: boolean) => {
      const state = createScenario({
        rules: { ...standard5, leaderKirudaInFirstTrick },
        phase: "play",
        declarer: 0,
        goal: { kiruda: "H", score: 13 },
        trickIndex: 0,
        hands: [
          ["H3", "H4"],
          ["C4", "C5"],
          ["D4", "D5"],
          ["D6", "D7"],
          ["D8", "D9"],
        ],
      });
      const result = step(state, 0, { type: "play", card: "H3" });
      if (!result.ok) throw new Error(result.error);
      return [
        ...(inferFromPlays(viewOf(result.state, 2)).voids.get(0) ?? []),
      ].sort();
    };
    expect(voidsOfLeader(false)).toEqual(["C", "D", "S"]);
    expect(voidsOfLeader(true)).toEqual([]);
  });

  it("첫 턴에 마이티도 기루다도 못 내는 규칙에서, 마이티로만 따라갈 수 있던 사람이 기루다를 냈으면 다른 무늬도 쥐고 있을 수 있다", () => {
    const rules = {
      mightyInFirstTrick: false,
      kirudaInFirstTrick: false,
      jokerInFirstTrick: true,
    };
    expect(knownOf(rules, 0, leadOf("S5"), ["H3", "SA", "D3"]).voids).toEqual([
      "S",
    ]);
  });

  it("조커콜을 한 선은 제가 조커를 쥐고 있을 수 있다", () => {
    const state = playedScene([]);
    state.round.hands[1] = ["C3", "JK"];
    const called = step(state, 1, {
      type: "play",
      card: "C3",
      jokerCall: true,
    });
    if (!called.ok) throw new Error(called.error);
    expect(called.state.round.trick?.jokerCalled).toBe(true);
    expect(inferFromPlays(viewOf(called.state, 0)).noJoker.size).toBe(0);
  });

  it("도중의 턴부터 시작한 장면에서 끝난 턴을 첫 턴으로 여기지 않는다", () => {
    // 표준 규칙은 첫 턴 선이 기루다를 내지 못한다. 첫 턴이었다면 선의 손이 모두 기루다라는 뜻이 된다
    const state = playAll(
      createScenario({
        rules: standard5,
        phase: "play",
        declarer: 0,
        goal: { kiruda: "H", score: 13 },
        hands: [
          ["H5", "D2"],
          ["H2", "D3"],
          ["H3", "D4"],
          ["H4", "D5"],
          ["H6", "D6"],
        ],
      }),
      ["H5", "H2", "H3", "H4", "H6"],
    );
    expect(state.round.tricks).toHaveLength(1);
    expect(inferFromPlays(viewOf(state, 1)).voids.size).toBe(0);
  });

  it.each([
    ["표준 5마", standard5],
    ["경기 5마", presetRules("gyeonggi5")],
    ["관악 6마", presetRules("gwanak6")],
    ["부산 4마", presetRules("busan4")],
    [
      "프렌드가 있는 2마",
      { ...presetRules("standard2"), friend: true, jokerFriend: true },
    ],
    [
      "첫 턴에 마이티를, 막 턴에 마이티와 조커를 못 내는 규칙",
      {
        ...standard5,
        mightyInFirstTrick: false,
        mightyInLastTrick: false,
        kirudaInFirstTrick: false,
        jokerInFirstTrick: true,
        jokerCallEffectInFirstTrick: true,
        mightyOverridesJokerCall: true,
      },
    ],
  ])(
    "%s: 아무렇게나 둔 판에서도 진짜 손패를 불가능하다고 하지 않는다",
    (_name, rules) => {
      const rng = createRng(11);
      const wrong: string[] = [];
      let looked = 0;
      for (let seed = 1; seed <= 6; seed++) {
        let { state } = createMatch({ rules, seed });
        while (state.round.turn !== null) {
          const seat = state.round.turn;
          const view = viewOf(state, seat);
          if (state.round.phase === "play") {
            const known = inferFromPlays(view);
            for (const s of view.players) {
              const hand = state.round.hands[s] as Card[];
              looked += hand.length;
              for (const card of hand)
                if (
                  !canHold(known, s, card) ||
                  friendCardExcluded(view, s, card)
                )
                  wrong.push(`${seed}판 ${s}번 ${card}`);
              if (
                known.notBoth.has(s) &&
                hand.includes("JK") &&
                hand.includes(known.mighty)
              )
                wrong.push(`${seed}판 ${s}번 마이티와 조커`);
            }
          }
          const bot = state.round.phase === "play" ? randomBot : heuristicBot;
          const result = step(state, seat, bot.decide(view, rng));
          if (!result.ok) throw new Error(result.error);
          state = result.state;
        }
      }
      expect(looked).toBeGreaterThan(1000);
      expect(wrong).toEqual([]);
    },
  );
});

describe("남의 손패 추측", () => {
  it("장수를 맞추고, 떨어진 무늬는 주지 않는다", () => {
    const pool: Card[] = ["C2", "C3", "C4", "D2", "D3", "D4", "S2", "S3"];
    const needs = new Map([
      [1, 3],
      [2, 3],
      [-1, 2],
    ]);
    const inference: Inference = {
      mighty: "SA",
      voids: new Map([[1, new Set(["C" as const])]]),
      noJoker: new Set(),
      noMighty: new Set(),
      notBoth: new Set(),
    };
    const rng = createRng(7);
    for (let i = 0; i < 50; i++) {
      const hands = sampleHands(pool, needs, inference, rng);
      expect(hands.get(1)).toHaveLength(3);
      expect(hands.get(2)).toHaveLength(3);
      expect(hands.get(-1)).toHaveLength(2);
      expect(hands.get(1)?.some((c) => suitOf(c) === "C")).toBe(false);
      expect(
        [...hands.values()].flat().sort((a, b) => a.localeCompare(b)),
      ).toEqual([...pool].sort((a, b) => a.localeCompare(b)));
    }
  });

  it("마이티가 없는 사람과, 마이티와 조커를 함께 쥘 수 없는 사람에게 그렇게 나눠 주지 않는다", () => {
    const pool: Card[] = ["SA", "JK", "S3", "D2", "D3", "D4"];
    const inference: Inference = {
      mighty: "SA",
      voids: new Map([[3, new Set(["S" as const])]]),
      noJoker: new Set(),
      noMighty: new Set([1]),
      notBoth: new Set([2]),
    };
    const needs = new Map([
      [1, 2],
      [2, 2],
      [3, 2],
    ]);
    const rng = createRng(3);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const hands = sampleHands(pool, needs, inference, rng);
      for (const [seat, cards] of hands) {
        for (const card of cards) seen.add(`${seat} ${card}`);
        if (cards.includes("SA") && cards.includes("JK"))
          seen.add(`${seat} 둘 다`);
      }
    }
    expect(seen).not.toContain("1 SA");
    expect(seen).not.toContain("2 둘 다");
    // ♠가 떨어졌어도 마이티 ♠A는 따로 본다
    expect(seen).not.toContain("3 S3");
    for (const one of ["2 SA", "2 JK", "3 SA", "3 둘 다"])
      expect(seen).toContain(one);
  });

  it("함께 쥘 수 없는 마이티와 조커는, 어느 것을 먼저 나눠 줘도 한 사람에게 가지 않는다", () => {
    const inference: Inference = {
      mighty: "SA",
      voids: new Map(),
      noJoker: new Set(),
      noMighty: new Set(),
      notBoth: new Set([1, 2]),
    };
    const needs = new Map([
      [1, 2],
      [2, 2],
    ]);
    const rng = createRng(5);
    for (let i = 0; i < 100; i++)
      for (const cards of sampleHands(
        ["SA", "JK", "D2", "D3"],
        needs,
        inference,
        rng,
      ).values())
        expect(cards.filter((c) => c === "SA" || c === "JK")).toHaveLength(1);
  });
});

/** 차례대로 카드를 낸다 */
function playAll(state: MatchState, cards: readonly Card[]) {
  let current = state;
  for (const card of cards) {
    const seat = current.round.turn as number;
    const result = step(current, seat, { type: "play", card });
    if (!result.ok) throw new Error(`${card}: ${result.error}`);
    current = result.state;
  }
  return current;
}

describe("프렌드 카드보다 먼저 드러난 프렌드", () => {
  const FRIEND = 1;
  /**
   * 첫 턴에 마이티를 못 내고, 프렌드가 점수를 따면 드러나는 규칙. 기루다 ♠에 마이티 ◆A가 프렌드 카드다.
   * ◆ 선에 1번이 ♠10으로 간을 쳐 드러났다. ◆로는 ◆A만 쥐어 따라 내지 않았으니, 낸 카드만 보면 ◆가 떨어진 것 같다
   */
  function revealedScene(
    preset: "standard5" | "standard6",
    friend: FriendDeclaration = { kind: "card", card: "DA" },
  ) {
    const rules = {
      ...presetRules(preset),
      revealFriendOnScore: true,
      mightyInFirstTrick: false,
    };
    const hands: Card[][] = [
      ["D2", "C4", "H2"],
      ["S10", "DA", "C9"],
      ["D3", "C6", "H3"],
      ["DK", "C7", "H4"],
      ["D5", "C8", "H5"],
      ["D6", "C10", "H6"],
    ];
    return playAll(
      createScenario({
        rules,
        phase: "play",
        declarer: 0,
        goal: { kiruda: "S", score: 13 },
        friend,
        trickIndex: 0,
        hands: hands.slice(0, rules.playerCount),
      }),
      (["D2", "S10", "D3", "DK", "D5", "D6"] as const).slice(
        0,
        rules.playerCount,
      ),
    );
  }

  it.each(["standard5", "standard6"] as const)(
    "%s: 주공과 야당은 추측할 때마다 그 카드를 프렌드 손에 두고, 손의 장수를 맞춘다",
    (preset) => {
      const state = revealedScene(preset);
      expect(state.round.friendRevealed).toBe(true);
      for (const seat of [0, 2]) {
        const view = viewOf(state, seat);
        const guess = handGuesser(view, CAREFUL);
        const rng = createRng(seat);
        for (let i = 0; i < 20; i++) {
          const hands = guess(rng);
          expect(hands.get(FRIEND)).toContain("DA");
          expect([...hands.values()].flat().sort()).toEqual(
            [...new Set([...hands.values()].flat())].sort(),
          );
          for (const s of view.players)
            if (s !== seat) expect(hands.get(s)).toHaveLength(2);
        }
      }
    },
  );

  it("프렌드 자신은 제 손에 있으니 따로 두지 않는다", () => {
    expect(friendCardHolder(viewOf(revealedScene("standard5"), FRIEND))).toBe(
      null,
    );
  });

  it("지금 턴이든 끝난 턴이든 그 카드가 나왔으면 아무 손에도 두지 않는다", () => {
    const led = playAll(revealedScene("standard5"), ["DA"]);
    expect(friendCardHolder(viewOf(led, 0))).toBe(null);
    const done = playAll(led, ["H3", "H4", "H5", "H2"]);
    expect(done.round.tricks).toHaveLength(2);
    expect(friendCardHolder(viewOf(done, 0))).toBe(null);
  });

  it.each([
    ["첫 턴 프렌드", { kind: "firstTrick" }],
    ["사람으로 부른 프렌드", { kind: "player", seat: FRIEND }],
  ] as const)("%s는 어떤 카드를 쥐었는지 모른다", (_name, friend) => {
    const view = viewOf(revealedScene("standard5", friend), 0);
    expect([view.friend, view.friendRevealed]).toEqual([FRIEND, true]);
    expect(friendCardHolder(view)).toBe(null);
  });
});

describe("점수를 땄는데 드러나지 않은 사람", () => {
  /**
   * 기루다 ♠에 마이티 ◆A가 프렌드 카드이고 1번이 쥐었다. 3번은 ♣K로 점수가 든 턴을, 4번은 ♥8로 점수가 없는 턴을 이겼다.
   * 주공은 0번이다
   */
  function scoredScene(
    revealFriendOnScore: boolean,
    friend: FriendDeclaration = { kind: "card", card: "DA" },
  ) {
    return playAll(
      createScenario({
        rules: { ...presetRules("standard5"), revealFriendOnScore },
        phase: "play",
        declarer: 0,
        goal: { kiruda: "S", score: 13 },
        friend,
        trickIndex: 0,
        hands: [
          ["C4", "H2", "D2"],
          ["C2", "H3", "DA"],
          ["C3", "H6", "D3"],
          ["CK", "H4", "D4"],
          ["C5", "H8", "DK"],
        ],
      }),
      ["C4", "C2", "C3", "CK", "C5", "H4", "H8", "H2", "H3", "H6"],
    );
  }
  const barred = (state: MatchState, card: Card = "DA") => {
    const view = viewOf(state, 2);
    return view.players.filter((s) => friendCardExcluded(view, s, card));
  };

  it("프렌드가 점수를 따면 드러나는 규칙에서는 프렌드 카드가 없다. 점수 없는 턴을 이긴 사람에게는 있을 수 있다", () => {
    const state = scoredScene(true);
    expect(state.round.tricks.map((t) => t.winner)).toEqual([3, 4]);
    expect(state.round.friendRevealed).toBe(false);
    expect(barred(state)).toEqual([0, 3]);
  });

  it("아직 끝나지 않은 턴은 세지 않는다", () => {
    expect(barred(playAll(scoredScene(true), ["DK", "D2"]))).toEqual([0, 3]);
  });

  it("드러나지 않는 규칙이거나, 다른 카드이거나, 카드로 부르지 않았으면 그렇게 볼 수 없다", () => {
    expect(barred(scoredScene(false))).toEqual([0]);
    expect(barred(scoredScene(true), "HA")).toEqual([]);
    expect(barred(scoredScene(true, { kind: "player", seat: 1 }))).toEqual([]);
  });

  it("고수가 추측한 손패에서도 그 사람에게는 가지 않고, 점수 없는 턴을 이긴 사람에게는 간다", () => {
    const guess = handGuesser(viewOf(scoredScene(true), 2), CAREFUL);
    const rng = createRng(1);
    const holders = new Set<number>();
    for (let i = 0; i < 300; i++)
      for (const [seat, cards] of guess(rng))
        if (cards.includes("DA")) holders.add(seat);
    expect(holders).not.toContain(3);
    expect(holders).toContain(4);
  });

  it.each([
    ["야당", 2],
    ["주공", 0],
  ])(
    "%s이 추측하면 드러나지 않은 프렌드의 카드는 늘 누군가의 손에 있다. 묻은 카드로 두지 않는다",
    (_name, seat) => {
      const view = viewOf(scoredScene(false), seat);
      expect(friendCardExcluded(view, -1, "DA")).toBe(true);
      expect(friendCardExcluded(view, -1, "HA")).toBe(false);
      const guess = handGuesser(view, CAREFUL);
      const rng = createRng(1);
      const buried = new Set<Card>();
      for (let i = 0; i < 300; i++)
        for (const card of guess(rng).get(-1) ?? []) buried.add(card);
      expect(buried).not.toContain("DA");
      expect(buried).toContain("HA");
    },
  );
});

describe("인원마다 드러나지 않은 프렌드의 카드를 둘 수 있는 곳", () => {
  /** 기루다 ♥. 주공 0번이 ◆A를 프렌드로 부르고 ♣4를 냈다. 1번이 ◆A를 쥐었다 */
  function calledScene(rules: RuleSet) {
    const hands: Card[][] = [
      ["C4", "H2"],
      ["C5", "DA"],
      ["C6", "D7"],
      ["C7", "D8"],
      ["C8", "D9"],
      ["C9", "D10"],
    ];
    return playAll(
      createScenario({
        rules,
        phase: "play",
        declarer: 0,
        goal: { kiruda: "H", score: rules.minGoal },
        friend: { kind: "card", card: "DA" },
        hands: hands.slice(0, rules.playerCount),
      }),
      ["C4"],
    );
  }
  const holdersOf = (state: MatchState, seat: number) => {
    const guess = handGuesser(viewOf(state, seat), CAREFUL);
    const rng = createRng(1);
    const holders = new Set<number>();
    for (let i = 0; i < 300; i++)
      for (const [s, cards] of guess(rng))
        if (cards.includes("DA")) holders.add(s);
    return [...holders].sort((a, b) => a - b);
  };

  it.each([
    ["standard4", [1, 3]],
    ["standard6", [1, 3, 4, 5]],
  ] as const)("%s: 주공이 아닌 다른 사람의 손에만 둔다", (preset, seats) => {
    const state = calledScene(presetRules(preset));
    expect(holdersOf(state, 2)).toEqual(seats);
  });

  it("둘이 하면 아무도 고르지 않은 카드일 수도 있다", () => {
    const rules = { ...presetRules("standard2"), friend: true };
    const state = calledScene(rules);
    expect(friendCardExcluded(viewOf(state, 0), -1, "DA")).toBe(false);
    expect(holdersOf(state, 0)).toEqual([-1, 1]);
  });

  it("그 카드가 나와 드러난 뒤에는 아무것도 막지 않는다", () => {
    const state = playAll(calledScene(standard5), [
      "C5",
      "C6",
      "C7",
      "C8",
      "D9",
      "H2",
      "DA",
    ]);
    const view = viewOf(state, 2);
    expect(view.friendRevealed).toBe(true);
    for (const seat of [-1, ...view.players])
      expect(friendCardExcluded(view, seat, "DA")).toBe(false);
  });
});

describe("2단계 봇", () => {
  // 규칙에 맞는지만 보므로 카드 고르기·판 계획 모두 적은 세계 수로 같은 길을 지난다(세기는 bench가 잰다)
  it("고르는 카드는 늘 낼 수 있는 카드다", () => {
    const bot = createSearchBot({ worlds: 4, planWorlds: 4 });
    const rng = createRng(3);
    let { state } = createMatch({ rules: standard5, seed: 11 });
    for (let guard = 0; guard < 400; guard++) {
      const seat = state.round.turn;
      if (seat === null || state.round.phase === "roundEnd") break;
      const view = viewOf(state, seat);
      const action = bot.decide(view, rng);
      const result = step(state, seat, action);
      expect(result.ok, JSON.stringify(action)).toBe(true);
      if (!result.ok) break;
      state = result.state;
    }
    expect(state.round.phase).toBe("roundEnd");
  });

  it.each(RULE_PRESETS.map((p) => [p.name, p.rules] as const))(
    "%s 규칙에서 오류 없이 판을 끝낸다",
    (_name, rules) => {
      const bots = Array.from({ length: rules.playerCount }, (_, i) =>
        i % 2 === 0
          ? createSearchBot({ worlds: 3, planWorlds: 3 })
          : heuristicBot,
      );
      const result = simulate({ rules, seed: 5, bots, rounds: 1 });
      expect(
        result.roundsPlayed > 0 || result.state.round.phase === "gameOver",
      ).toBe(true);
    },
  );
});

describe("2단계 봇의 판 전체 계획", () => {
  /** 0번 손패를 정해 두고 나머지는 덱에서 차례로 나눈다 */
  function dealWith(mine: Card[]) {
    const rest = fullDeck().filter((c) => !mine.includes(c));
    const hands = [
      mine,
      ...[1, 2, 3, 4].map((i) => rest.slice((i - 1) * 10, i * 10)),
    ];
    return createMatch({
      rules: standard5,
      seed: 1,
      firstBeginner: 0,
      presetDeal: { hands, kitty: rest.slice(40) },
    }).state;
  }
  const bot = createSearchBot({ worlds: 4, planWorlds: 16 });

  it("아주 센 패면 그 무늬로 공약을 건다", () => {
    const state = dealWith([
      "JK",
      "DA",
      "SA",
      "SK",
      "SQ",
      "SJ",
      "S10",
      "S9",
      "HA",
      "CA",
    ]);
    const action = bot.decide(viewOf(state, 0), createRng(1));
    expect(action.type).toBe("bid");
    if (action.type === "bid") expect(action.goal.kiruda).toBe("S");
  });

  it("아주 약한 패면 포기한다", () => {
    const state = dealWith([
      "S2",
      "S3",
      "D2",
      "D4",
      "H2",
      "H3",
      "H5",
      "C2",
      "C10",
      "DJ",
    ]);
    expect(bot.decide(viewOf(state, 0), createRng(1)).type).toBe("pass");
  });

  it("교환과 프렌드 결정은 엔진이 받아 준다", () => {
    let state = createScenario({
      rules: standard5,
      phase: "exchange",
      declarer: 0,
      goal: { kiruda: "S", score: 13 },
      hands: [
        ["SA", "SK", "SQ", "S10", "S5", "HA", "H4", "D3", "C7", "C8"],
        ["D2", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "DJ", "DQ"],
        ["H2", "H3", "H5", "H6", "H7", "H8", "H9", "H10", "HJ", "HQ"],
        ["C2", "C3", "C4", "C5", "C6", "C9", "C10", "CJ", "CQ", "CK"],
        ["S2", "S3", "S4", "S6", "S7", "S8", "S9", "SJ", "HK", "DK"],
      ],
      kitty: ["JK", "DA", "CA"],
    });
    const rng = createRng(2);
    for (const kind of ["exchange", "friend"]) {
      const view = viewOf(state, 0);
      expect(view.decision?.kind).toBe(kind);
      const result = step(state, 0, bot.decide(view, rng));
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      state = result.state;
    }
    // 버린 카드에 마이티·조커는 없다.
    expect(state.round.discarded).not.toContain("DA");
    expect(state.round.discarded).not.toContain("JK");
  });
});

describe("공약: 가망 없는 패", () => {
  it("마이티·조커·높은 기루다가 없으면 공격형도 출마하지 않는다(잡음으로 ◆13에 나선 사례)", () => {
    const hand: Card[] = [
      "H5",
      "D4",
      "D6",
      "SQ",
      "D9",
      "D3",
      "SK",
      "H6",
      "C10",
      "S9",
    ];
    const rest = fullDeck().filter((c) => !hand.includes(c));
    // 3번 자리가 공격형이고 선이다.
    const hands = [
      rest.slice(0, 10),
      rest.slice(10, 20),
      rest.slice(20, 30),
      hand,
      rest.slice(30, 40),
    ];
    const { state } = createMatch({
      rules: standard5,
      seed: 1,
      firstBeginner: 3,
      presetDeal: { hands, kitty: rest.slice(40) },
    });
    const view = viewOf(state, 3);
    expect(view.decision?.kind).toBe("election");
    for (let seed = 0; seed < 8; seed++)
      expect(searchBot.decide(view, { seed })).toEqual({ type: "pass" });
  });
});
