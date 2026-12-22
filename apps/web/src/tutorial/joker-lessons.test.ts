// 마이티 입문 4에 더한 쪽: 정답을 엔진으로 다시 구하고, 문제마다 가르치는 개념 하나로 풀리는지 본다.
import {
  type Card,
  createMatch,
  createScenario,
  decisionFor,
  isJoker,
  jokerCallOf,
  mightyOf,
  playableCards,
  playDecision,
  presetRules,
  type RuleSet,
  rankPower,
  step,
  suitOf,
  type TrickCards,
  type TrickContext,
  trickWinnerIndex,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import {
  type CallOutcome,
  choiceLabel,
  JOKER_PROBLEMS,
  type JokerConcept,
  type JokerProblem,
} from "./joker-lessons";
import { LESSONS } from "./lessons";

const RULES = presetRules("standard5");
const ALL = Object.values(JOKER_PROBLEMS).flat();
const EACH = ALL.map((p) => [p.concept, p] as const);

/* ---------- 엔진 ---------- */

const context = (p: JokerProblem, rules: RuleSet = RULES): TrickContext => ({
  rules,
  kiruda: p.scene.kiruda,
  trickIndex: p.scene.turn - 1,
});
const trick = (p: JokerProblem): TrickCards => ({
  cards: p.scene.played,
  jokerSuit: p.scene.suit ?? null,
  jokerCalled: p.scene.called ?? false,
});

/** 엔진으로 두어 본 조커콜: 외칠 수 있는지, 외치면 다른 사람의 조커가 나오는지 */
function callOutcome(
  p: Extract<JokerProblem, { ask: "call" }>,
  rules: RuleSet = RULES,
  joker = p.joker,
): CallOutcome {
  const call = jokerCallOf(rules, p.scene.kiruda);
  const ctx = context(p, rules);
  // 엔진이 내 차례에 조커콜을 고르게 해 주는지 본다
  const mine = playDecision(ctx, [call, "S5"], trick(p), joker === "played");
  if (mine.kind !== "play" || mine.jokerCallCard === null) return "cannot";
  const hands: Card[][] = [
    joker === "mine" ? [call, "JK"] : [call, "S5"],
    ["C9", "S6"],
    ["C8", "S7"],
    joker === "other" ? ["JK", "C7"] : ["C7", "S8"],
    ["C6", "S9"],
  ];
  let state = createScenario({
    rules,
    phase: "play",
    declarer: 0,
    goal: { kiruda: p.scene.kiruda, score: 14 },
    trickIndex: p.scene.turn - 1,
    hands,
    ...(joker === "buried" ? { discarded: ["JK", "D2", "D3"] } : {}),
  });
  // 엔진이 이 판에서도 조커콜을 고르게 해 주는지 본다(버린 조커는 나온 것으로 치지 않는다)
  if (joker !== "played")
    expect(decisionFor(state, 0)).toMatchObject({ jokerCallCard: call });
  const out: Card[] = [];
  const play = (card: Card, jokerCall = false) => {
    const result = step(state, state.round.turn as number, {
      type: "play",
      card,
      ...(jokerCall ? { jokerCall } : {}),
    });
    if (!result.ok) throw new Error(result.error);
    state = result.state;
    out.push(card);
  };
  play(call, true);
  for (let i = 1; i < 5; i++) {
    const decision = decisionFor(state, state.round.turn as number);
    if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
    // 조커를 낼 수밖에 없을 때만 낸다
    play(
      (decision.cards.find((c) => !isJoker(c)) ?? decision.cards[0]) as Card,
    );
  }
  return out.some(isJoker) ? "pulls" : "nothing";
}

/* ---------- 개념 하나를 모르는 셈 ---------- */

type Playable = (p: JokerProblem, hand: readonly Card[]) => readonly Card[];
const engineCards =
  (more: Partial<RuleSet> = {}, scene: Partial<JokerProblem["scene"]> = {}) =>
  (p: JokerProblem, hand: readonly Card[]) => {
    const changed = { ...p, scene: { ...p.scene, ...scene } } as JokerProblem;
    return playableCards(
      context(changed, { ...RULES, ...more }),
      hand,
      trick(changed),
    );
  };
const suitCards = (hand: readonly Card[], suit: string) =>
  hand.filter((c) => suitOf(c) === suit);

/** 그 개념만 모를 때 낼 수 있다고 보는 카드. 그 개념이 걸리지 않는 판에서는 엔진과 같다 */
const NAIVE_CARDS: Partial<Record<JokerConcept, Playable>> = {
  calledSuit: (p, hand) => (p.scene.suit ? hand : engineCards()(p, hand)),
  voidFree: (p, hand) => {
    const { suit, kiruda } = p.scene;
    return suit && suitCards(hand, suit).length === 0
      ? suitCards(hand, kiruda)
      : engineCards()(p, hand);
  },
  jokerFirst: engineCards({ jokerInFirstTrick: true }),
  mightyFirst: engineCards({ mightyInFirstTrick: false }),
  jokerStuck: (p, hand) =>
    p.scene.turn === 9
      ? engineCards({ jokerInLastTrick: true })(p, hand)
      : engineCards()(p, hand),
  jokerFree: (p, hand) =>
    p.scene.turn < 9 && p.scene.turn > 1 && hand.includes("JK")
      ? ["JK"]
      : engineCards()(p, hand),
  kirudaLead: engineCards({ leaderKirudaInFirstTrick: true }),
  kirudaFollow: engineCards({ kirudaInFirstTrick: false }),
  noCard: (p, hand) => {
    const { kiruda, turn, played } = p.scene;
    const blocked = (c: Card) => isJoker(c) || suitOf(c) === kiruda;
    return turn === 1 && played.length === 0 && hand.every(blocked)
      ? []
      : engineCards()(p, hand);
  },
  noSwap: engineCards({ mightyOverridesJokerCall: true }),
  noJoker: (p, hand) =>
    p.scene.called && !hand.includes("JK") ? hand : engineCards()(p, hand),
  calledFirst: engineCards({ jokerCallEffectInFirstTrick: false }),
  notCalled: (p, hand) =>
    p.scene.played[0] === jokerCallOf(RULES, p.scene.kiruda)
      ? engineCards({}, { called: true })(p, hand)
      : engineCards()(p, hand),
};

/** 첫 장의 무늬. 내가 선이면 없다 */
const ledSuit = (p: JokerProblem) =>
  p.scene.played.slice(0, 1).map(suitOf).join();

/** 이름 붙은 틀린 생각. 개념을 모르는 셈 말고도 오답이 될 수 있다 */
const MISTAKES: Record<string, Playable> = {
  "선 무늬가 있어도 기루다는 언제든 낼 수 있다": (p, hand) =>
    hand.filter((c) =>
      [p.scene.suit, p.scene.kiruda].includes(suitOf(c) ?? undefined),
    ),
  "선 무늬가 없으면 기루다는 아껴야 한다": (p, hand) =>
    hand.filter((c) => suitOf(c) !== p.scene.kiruda),
  "선 무늬가 없으면 조커를 내야 한다": (_, hand) => hand.filter(isJoker),
  "마이티가 있으면 마이티를 내야 한다": (p, hand) =>
    hand.filter((c) => c === mightyOf(RULES, p.scene.kiruda)),
  "선 무늬가 있으면 그 무늬만 낼 수 있다": (p, hand) =>
    suitCards(hand, ledSuit(p)),
  "기루다가 있으면 기루다를 내야 한다": (p, hand) =>
    suitCards(hand, p.scene.kiruda),
  "낼 카드가 없으면 가장 낮은 카드를 내야 한다": (_, hand) => hand.slice(-1),
  "첫 턴 조커콜은 조커를 내도 된다는 뜻이다": (p, hand) => [
    ...hand.filter(isJoker),
    ...suitCards(hand, ledSuit(p)),
  ],
};

const winner = (p: JokerProblem, rules = RULES, scene = {}) => {
  const changed = { ...p, scene: { ...p.scene, ...scene } } as JokerProblem;
  return p.scene.played[
    trickWinnerIndex(context(changed, rules), trick(changed))
  ] as Card;
};
/** 그 개념만 모를 때 이긴다고 보는 카드 */
const NAIVE_WINNER: Partial<Record<JokerConcept, (p: JokerProblem) => Card>> = {
  // 선으로 나온 조커는 힘이 없다고 본다
  leadPower: (p) =>
    p.scene.suit
      ? winner(p, { ...RULES, jokerEffectInFirstTrick: false }, { turn: 1 })
      : winner(p),
  mightyLast: (p) => winner(p, { ...RULES, mightyEffectInLastTrick: false }),
  calledWeak: (p) => winner(p, { ...RULES, calledJokerKeepsEffect: true }),
};
const WINNER_MISTAKES: Record<string, (p: JokerProblem) => Card | undefined> = {
  "부른 무늬에서 가장 높은 카드가 이긴다": (p) =>
    p.scene.played.find((c) => c === `${p.scene.suit}A`),
  "무늬와 상관없이 가장 높은 숫자가 이긴다": (p) =>
    [...p.scene.played].sort((a, b) => rankPower(b) - rankPower(a))[0],
};

const NAIVE_CALL: Partial<
  Record<
    JokerConcept,
    (p: Extract<JokerProblem, { ask: "call" }>) => CallOutcome
  >
> = {
  gone: (p) => callOutcome(p, RULES, p.joker === "played" ? "other" : p.joker),
  own: (p) => callOutcome(p, RULES, p.joker === "mine" ? "other" : p.joker),
  // 버린 조커도 나온 것으로 친다고 본다
  buried: (p) =>
    callOutcome(p, RULES, p.joker === "buried" ? "played" : p.joker),
  leadOnly: (p) =>
    callOutcome({ ...p, scene: { ...p.scene, played: [] } }, RULES, p.joker),
  callFirst: (p) =>
    callOutcome(p, { ...RULES, jokerCallEffectInFirstTrick: false }),
};

const same = (a: readonly Card[], b: readonly Card[]) =>
  [...a].sort().join() === [...b].sort().join();

/* ---------- 시험 ---------- */

describe("정답", () => {
  it.each(EACH)("%s: 정답은 엔진 값이다", (_, p) => {
    if (p.ask === "playable")
      expect([...(p.choices[0] ?? [])].sort()).toEqual(
        [...engineCards()(p, p.hand)].sort(),
      );
    else if (p.ask === "winner") expect(p.choices[0]).toBe(winner(p));
    else expect(p.right).toBe(callOutcome(p));
  });

  it.each(EACH)("%s: 손의 장수와 카드는 그 턴에 있을 수 있다", (_, p) => {
    const cards = [...p.scene.played, ...(p.ask === "playable" ? p.hand : [])];
    expect(new Set(cards).size).toBe(cards.length);
    if (p.ask === "playable") expect(p.hand).toHaveLength(11 - p.scene.turn);
    if (p.ask === "winner") expect(p.scene.played).toHaveLength(5);
  });

  it.each(EACH)("%s: 글이 말하는 판이 자료와 같다", (_, p) => {
    const { turn, kiruda, called } = p.scene;
    const names = ["첫", "둘째", "셋째", "넷째", "다섯째", "여섯째", "일곱째"];
    const word = [...names, "여덟째", "아홉째", "마지막"][turn - 1];
    // 첫 턴·여덟째 턴부터는 규칙이 달라지니 반드시 말한다
    if (turn === 1 || turn >= 8 || /^\S+ 턴이에요/.test(p.setting))
      expect(p.setting).toMatch(new RegExp(`^${word} 턴이에요`));
    const said = p.setting.match(/기루다는 ([♠◆♥♣])/)?.[1];
    if (said) expect({ S: "♠", D: "◆", H: "♥", C: "♣" }[kiruda]).toBe(said);
    if (p.ask !== "call")
      expect(/조커콜을 외쳤/.test(p.setting)).toBe(called ?? false);
  });
});

describe("설명만 하고 묻지 않는 규칙", () => {
  const first = JOKER_PROBLEMS.first.find((p) => p.concept === "noCard");
  const hand: Card[] = [
    ...(["JK", "HA", "HK", "HQ", "HJ"] as const),
    ...(["H10", "H9", "H8", "H6", "H4"] as const),
  ];

  it("첫 턴 선의 손이 기루다와 조커뿐이면 조커까지 아무 카드나 낸다", () => {
    expect(first && engineCards()(first, hand)).toEqual(hand);
  });

  it("그 손을 문제로 내면 앞에서 배운 첫 턴 조커·기루다 제한만 몰라도 틀려 개념 하나로 풀리지 않는다", () => {
    const others = (["jokerFirst", "kirudaLead"] as const).map((c) =>
      first ? NAIVE_CARDS[c]?.(first, hand) : [],
    );
    expect(others).toEqual([["JK"], hand.slice(1)]);
  });

  it("첫 턴은 주공이 선이다", () => {
    let { state } = createMatch({ rules: RULES, seed: 1, firstBeginner: 2 });
    const act = (seat: number, action: Parameters<typeof step>[2]) => {
      const result = step(state, seat, action);
      if (!result.ok) throw new Error(result.error);
      state = result.state;
    };
    act(2, { type: "pass" });
    act(3, { type: "bid", goal: { kiruda: "H", score: 20 } });
    const discard = (state.round.hands[3] ?? []).slice(0, 3);
    act(3, { type: "exchange", goal: { kiruda: "H", score: 20 }, discard });
    act(3, { type: "friend", friend: { kind: "none" } });
    expect([state.round.trickIndex, state.round.turn]).toEqual([0, 3]);
  });
});

describe("개념", () => {
  it.each(EACH)("%s: 그 개념만 모르면 보기에 있는 오답을 고른다", (_, p) => {
    if (p.ask === "playable") {
      const guess = NAIVE_CARDS[p.concept]?.(p, p.hand) as readonly Card[];
      expect(p.choices.slice(1).some((c) => same(c, guess))).toBe(true);
    } else if (p.ask === "winner")
      expect(p.choices.slice(1)).toContain(NAIVE_WINNER[p.concept]?.(p));
    else expect(NAIVE_CALL[p.concept]?.(p)).not.toBe(p.right);
  });

  it.each(EACH)(
    "%s: 같은 단원의 다른 개념만 모르면 정답을 고른다",
    (concept, p) => {
      const { called, fails, buried, ...joker } = JOKER_PROBLEMS;
      // 버린 조커는 뒤 단원에서 묻지만, 조커콜 단원에서 배운 것과도 섞이지 않아야 한다
      const units = [
        Object.values(joker).flat(),
        [...called, ...fails, ...buried],
      ];
      const unit =
        units.find((u) => u.includes(p))?.map((q) => q.concept) ?? [];
      const others = <T>(table: Partial<Record<JokerConcept, T>>) =>
        (Object.entries(table) as [JokerConcept, T][]).filter(
          ([c]) => c !== concept && unit.includes(c),
        );
      const missed =
        p.ask === "playable"
          ? others(NAIVE_CARDS).filter(
              ([, f]) => !same(f(p, p.hand), p.choices[0] ?? []),
            )
          : p.ask === "winner"
            ? others(NAIVE_WINNER).filter(([, f]) => f(p) !== p.choices[0])
            : others(NAIVE_CALL).filter(([, f]) => f(p) !== p.right);
      expect(missed.map(([c]) => c)).toEqual([]);
    },
  );

  it.each(EACH)("%s: 오답은 모두 이름 붙은 틀린 생각에서 나온다", (_, p) => {
    if (p.ask === "playable") {
      const thoughts = [
        ...Object.values(NAIVE_CARDS),
        ...Object.values(MISTAKES),
      ].map((f) => f(p, p.hand));
      const unnamed = p.choices
        .slice(1)
        .filter((c) => !thoughts.some((t) => same(t, c)));
      expect(unnamed).toEqual([]);
    } else if (p.ask === "winner") {
      const thoughts = [
        ...Object.values(NAIVE_WINNER),
        ...Object.values(WINNER_MISTAKES),
      ].map((f) => f(p));
      for (const c of p.choices.slice(1)) expect(thoughts).toContain(c);
    }
  });

  it("틀린 생각은 모두 어느 문제의 오답으로 쓰인다", () => {
    const unused = Object.entries(MISTAKES).filter(
      ([, f]) =>
        !ALL.some(
          (p) =>
            p.ask === "playable" &&
            p.choices.slice(1).some((c) => same(c, f(p, p.hand))),
        ),
    );
    expect(unused.map(([n]) => n)).toEqual([]);
  });
});

describe("보기 글", () => {
  it("고른 카드마다 다른 글이고, 무늬 기호 뒤 조사는 읽는 이름을 따른다", () => {
    for (const p of ALL)
      if (p.ask === "playable") {
        const labels = p.choices.map((c) => choiceLabel(p.hand, c));
        expect(new Set(labels).size).toBe(labels.length);
      }
    expect(choiceLabel(["D9", "D4", "SA", "S7"], ["D9", "D4", "SA"])).toBe(
      "◆와 ♠A",
    );
  });

  it("조커 두 단원은 미션으로 끝난다", () => {
    for (const id of ["mighty", "jokerCall"])
      expect(LESSONS.find((l) => l.id === id)?.steps.at(-1)?.kind).toBe(
        "mission",
      );
  });
});
