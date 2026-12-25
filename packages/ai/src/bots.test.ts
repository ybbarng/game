import {
  type Card,
  createRng,
  createScenario,
  type MatchState,
  presetRules,
  RULE_PRESETS,
  step,
  suitOf,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { estimatePoints } from "./hand";
import { createRuleBot, heuristicBot } from "./heuristic-bot";
import { simulate } from "./simulate";

const standard5 = presetRules("standard5");

describe("패 세기 어림", () => {
  it("마이티·조커와 긴 기루다를 가진 패는 공약 이상을 어림한다", () => {
    const strong = [
      "SA",
      "JK",
      "HA",
      "HK",
      "HQ",
      "H9",
      "H5",
      "DA",
      "C2",
      "D3",
    ] as const;
    expect(estimatePoints(standard5, strong, "H")).toBeGreaterThanOrEqual(14);
  });

  it("높은 카드가 없는 패는 최소 공약에 못 미친다", () => {
    const weak = [
      "S2",
      "S5",
      "H3",
      "H7",
      "D4",
      "D8",
      "C5",
      "C9",
      "S9",
      "H10",
    ] as const;
    expect(estimatePoints(standard5, weak, "S")).toBeLessThan(13);
  });
});

describe("봇은 모든 기본 규칙에서 오류 없이 대국을 끝낸다", () => {
  it.each(RULE_PRESETS.map((p) => [p.name, p.rules] as const))(
    "%s",
    (_name, rules) => {
      const bots = Array.from(
        { length: rules.playerCount },
        () => heuristicBot,
      );
      for (const seed of [1, 2, 3]) {
        const result = simulate({ rules, seed, bots, rounds: 10 });
        expect(
          result.roundsPlayed > 0 || result.state.round.phase === "gameOver",
        ).toBe(true);
      }
    },
  );
});

describe("정석", () => {
  const rules = presetRules("standard5");

  it("마공: 야당이 선이면 마이티 무늬의 낮은 카드를 낸다", () => {
    const state = createScenario({
      rules,
      phase: "play",
      declarer: 0,
      goal: { kiruda: "H", score: 13 },
      friend: { kind: "card", card: "HA" },
      leader: 2,
      hands: [
        ["SA", "H2"],
        ["HA", "H3"],
        ["S9", "D3"],
        ["C5", "C6"],
        ["C7", "C8"],
      ],
    });
    const view = viewOf(state, 2);
    expect(
      createRuleBot({ book: ["mightyAttack"] }).decide(view, createRng(1)),
    ).toMatchObject({
      type: "play",
      card: "S9",
    });
    expect(createRuleBot().decide(view, createRng(1))).toMatchObject({
      type: "play",
      card: "D3",
    });
  });

  it("무늬 비우기: A 없는 짧은 무늬를 통째로 묻는다", () => {
    const state = createScenario({
      rules,
      phase: "exchange",
      declarer: 0,
      goal: { kiruda: "S", score: 13 },
      hands: [
        ["SA", "SK", "SQ", "S10", "S5", "HA", "HK", "H4", "D9", "D8"],
        [],
        [],
        [],
        [],
      ],
      kitty: ["CQ", "H7", "D2"],
    });
    const action = createRuleBot({ book: ["voidSuit"] }).decide(
      viewOf(state, 0),
      createRng(1),
    );
    expect(action.type).toBe("exchange");
    // ♣Q 한 장뿐인 ♣를 비운다.
    if (action.type === "exchange") expect(action.discard).toContain("CQ");
  });

  it("기루다 세기: 3마는 한 무늬가 여덟 장뿐이라, 여덟 장을 다 쥐었으면 기루다를 빼지 않는다", () => {
    const led = (preset: "standard3" | "standard5") => {
      const state = createScenario({
        rules: presetRules(preset),
        phase: "play",
        declarer: 0,
        goal: { kiruda: "H", score: 13 },
        leader: 0,
        hands: [
          ["HA", "HK", "HQ", "HJ", "H10", "H9", "H8", "H3", "D8", "D9"],
          ["S8", "S9"],
          ["C8", "C9"],
        ],
      });
      const action = createRuleBot({ book: ["countKiruda"] }).decide(
        viewOf(state, 0),
        createRng(1),
      );
      return action.type === "play" ? suitOf(action.card) : null;
    };
    expect(led("standard3")).toBe("D");
    // 다섯 명은 열세 장이라 밖에 다섯 장이 남았다
    expect(led("standard5")).toBe("H");
  });

  describe("기루다 A 프렌드: ♥A를 부른 주공의 선", () => {
    /** 프렌드가 점수를 따면 드러나는 규칙. 1번이 ♥A를 쥔 채 드러났는지와, 그 ♥A를 이미 냈는지만 바꾼다 */
    const led = (revealed: boolean, acePlayed = false) => {
      const state = createScenario({
        rules: { ...standard5, revealFriendOnScore: true },
        phase: "play",
        declarer: 0,
        goal: { kiruda: "H", score: 13 },
        friend: { kind: "card", card: "HA" },
        leader: 0,
        trickIndex: 2,
        hands: [
          ["HK", "HQ", "H3", "D4"],
          ["HA", "C5", "C6", "C7"],
          ["H5", "D6", "D7", "D8"],
          ["H6", "S6", "S7", "S8"],
          ["H7", "S9", "S5", "C8"],
        ],
      });
      const view = { ...viewOf(state, 0), friendRevealed: revealed };
      if (revealed) view.friend = 1;
      if (acePlayed)
        view.tricks = [
          {
            leader: 1,
            winner: 1,
            jokerSuit: null,
            jokerCalled: false,
            plays: (["HA", "H8", "H9", "H10", "H2"] as const).map(
              (card, i) => ({
                seat: (i + 1) % 5,
                card,
              }),
            ),
          },
        ];
      return heuristicBot.decide(view, createRng(1));
    };

    it.each([
      ["아직 숨었으면", false],
      ["점수를 따서 드러났어도", true],
    ])("%s ♥A가 나오기 전에는 낮은 ♥부터 낸다", (_name, revealed) => {
      expect(led(revealed)).toEqual({ type: "play", card: "H3" });
    });

    it("♥A가 나온 뒤에는 높은 ♥부터 낸다", () => {
      expect(led(true, true)).toEqual({ type: "play", card: "HK" });
    });
  });

  describe("초간: ♣ 선에 ♣가 없어 ♥(기루다)로 간을 친다", () => {
    const cut = createRuleBot({ book: ["kirudaCut"] });
    const plain = createRuleBot();
    /** 기루다 ♥, 마이티 ♠A. 0번이 주공, ◆A를 가진 1번이 프렌드 */
    function scene(leader: number, hands: Card[][], plays: [number, Card][]) {
      let state: MatchState = createScenario({
        rules,
        phase: "play",
        declarer: 0,
        goal: { kiruda: "H", score: 13 },
        friend: { kind: "card", card: "DA" },
        leader,
        hands,
      });
      for (const [seat, card] of plays) {
        const result = step(state, seat, { type: "play", card });
        if (!result.ok) throw new Error(result.error);
        state = result.state;
      }
      return state;
    }
    const played = (state: MatchState, seat: number, bot = cut) =>
      bot.decide(viewOf(state, seat), createRng(1));

    it("기루다가 두 장뿐인 야당은 10·J로 쳐 점수를 먼저 챙긴다", () => {
      const state = scene(
        0,
        [
          ["CA", "S5", "S6"],
          ["C2", "DA", "D2"],
          ["H3", "H10", "D5"],
          ["C3", "D6", "D7"],
          ["C4", "D8", "D9"],
        ],
        [
          [0, "CA"],
          [1, "C2"],
        ],
      );
      expect(played(state, 2)).toMatchObject({ card: "H10" });
      expect(played(state, 2, plain)).toMatchObject({ card: "H3" });
    });

    it("기루다가 넉넉한 야당은 가장 싼 기루다로 친다", () => {
      const state = scene(
        0,
        [
          ["CA", "S5", "S6"],
          ["C2", "DA", "D2"],
          ["H3", "H10", "H4"],
          ["C3", "D6", "D7"],
          ["C4", "D8", "D9"],
        ],
        [
          [0, "CA"],
          [1, "C2"],
        ],
      );
      expect(played(state, 2)).toMatchObject({ card: "H3" });
    });

    it("뒤에 다시 자를 사람이 없으면 10·J로 쳐 점수를 챙긴다", () => {
      const state = scene(
        0,
        [
          ["CA", "S5", "S6"],
          ["C2", "DA", "D2"],
          ["C5", "D3", "D5"],
          ["C3", "D6", "D7"],
          ["H3", "H10", "H4"],
        ],
        [
          [0, "CA"],
          [1, "C2"],
          [2, "C5"],
          [3, "C3"],
        ],
      );
      expect(played(state, 4)).toMatchObject({ card: "H10" });
    });

    it("프렌드는 점수가 걸리면 밖의 기루다로 넘을 수 없는 카드로 친다", () => {
      // 밖에 남은 ♥ 가운데 가장 높은 것은 2번의 ♥K다. ♥5로 치면 다시 잘린다.
      const state = scene(
        4,
        [
          ["C10", "S5", "S6"],
          ["H5", "HA", "DA"],
          ["HK", "D3", "D4"],
          ["C3", "D6", "D7"],
          ["CK", "D8", "D9"],
        ],
        [
          [4, "CK"],
          [0, "C10"],
        ],
      );
      expect(played(state, 1)).toMatchObject({ card: "HA" });
      expect(played(state, 1, plain)).toMatchObject({ card: "H5" });
    });

    it("4마는 ♣2·♣4가 없으니, 나머지 ♣가 다 나왔으면 프렌드는 ♣3으로 쳐도 된다", () => {
      let state = createScenario({
        rules: presetRules("standard4"),
        phase: "play",
        declarer: 0,
        goal: { kiruda: "C", score: 14 },
        friend: { kind: "card", card: "DA" },
        leader: 0,
        hands: [
          ["CA", "CQ", "D5", "H10", "S9"],
          ["C5", "C8", "D6", "C3", "CK", "DA"],
          ["C6", "C9", "D7", "S5", "S6"],
          ["C7", "C10", "CJ", "HK", "H9"],
        ],
      });
      // ♣가 두 턴 돌고, ◆가 없는 3번이 ♣J로 간을 친 뒤 ♥K를 낸다. 0번은 ♥10으로 따라 낸다
      const plays: [number, Card][] = [
        [0, "CA"],
        [1, "C5"],
        [2, "C6"],
        [3, "C7"],
        [0, "CQ"],
        [1, "C8"],
        [2, "C9"],
        [3, "C10"],
        [0, "D5"],
        [1, "D6"],
        [2, "D7"],
        [3, "CJ"],
        [3, "HK"],
        [0, "H10"],
      ];
      for (const [seat, card] of plays) {
        const result = step(state, seat, { type: "play", card });
        if (!result.ok) throw new Error(result.error);
        state = result.state;
      }
      expect(played(state, 1)).toMatchObject({ card: "C3" });
    });
  });

  describe("조커 자살: 조커와 ♣A를 함께 쥔 프렌드만 첫 트릭에 조커를 버린다", () => {
    const suicide = createRuleBot({ book: ["jokerSuicide"] });
    const plain = createRuleBot();
    const firstJoker = { ...rules, jokerInFirstTrick: true };
    /** 기루다 ♥(조커콜 ♣3), ♣A 프렌드. 0번 주공이 ◆A로 첫 트릭을 연다 */
    const opened: [number, Card][] = [[0, "DA"]];
    const thenFriend: [number, Card][] = [...opened, [1, "S2"]];
    function scene(
      hands: Card[][],
      plays: [number, Card][],
      ruleSet = firstJoker,
    ) {
      let state: MatchState = createScenario({
        rules: ruleSet,
        phase: "play",
        declarer: 0,
        goal: { kiruda: "H", score: 13 },
        friend: { kind: "card", card: "CA" },
        leader: 0,
        trickIndex: 0,
        hands,
      });
      for (const [seat, card] of plays) {
        const result = step(state, seat, { type: "play", card });
        if (!result.ok) throw new Error(result.error);
        state = result.state;
      }
      return state;
    }
    const played = (state: MatchState, seat: number, bot = suicide) =>
      bot.decide(viewOf(state, seat), createRng(1));

    it("조커와 ♣A를 함께 가진 프렌드는 조커를 버린다", () => {
      const state = scene(
        [
          ["DA", "S5", "C3"],
          ["JK", "CA", "S2"],
          ["D3", "S6", "S7"],
          ["D4", "S8", "S9"],
          ["D5", "H8", "H9"],
        ],
        opened,
      );
      expect(played(state, 1)).toMatchObject({ card: "JK" });
      // 정석이 없으면 ♣A를 실어 버린다. 2구 조커콜에 조커는 그래도 힘없이 끌려 나온다.
      expect(played(state, 1, plain)).toMatchObject({ card: "CA" });
    });

    it("야당은 조커콜에 끌려 나올 수 있어도 조커를 버리지 않는다", () => {
      const state = scene(
        [
          ["DA", "S5", "C3"],
          ["CA", "S2", "S3"],
          ["JK", "D3", "S6"],
          ["D4", "S8", "S9"],
          ["D5", "H8", "H9"],
        ],
        thenFriend,
      );
      expect(played(state, 2)).toMatchObject({ card: "D3" });
    });

    it("조커콜을 내가 쥐었으면 버리지 않는다", () => {
      const state = scene(
        [
          ["DA", "S5", "S4"],
          ["JK", "CA", "C3"],
          ["S2", "D3", "S3"],
          ["D4", "S8", "S9"],
          ["D5", "H8", "H9"],
        ],
        opened,
      );
      expect(played(state, 1)).not.toMatchObject({ card: "JK" });
    });

    it("첫 트릭에 조커를 못 내는 기본 규칙에서는 버리지 않는다", () => {
      const state = scene(
        [
          ["DA", "S5", "C3"],
          ["JK", "CA", "S2"],
          ["D3", "S6", "S7"],
          ["D4", "S8", "S9"],
          ["D5", "H8", "H9"],
        ],
        opened,
        rules,
      );
      expect(played(state, 1)).toMatchObject({ card: "CA" });
    });
  });
});
