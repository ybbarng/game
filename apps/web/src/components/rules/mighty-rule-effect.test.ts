/*
 * 목록에서 빠지는 옵션은 값을 바꿔도 정말 결과가 같은지, 나오는 옵션은 정말 달라지는지를 엔진에 물어 견준다.
 * 숨기는 조건을 하나씩 적은 시험만으로는 빠뜨린 조건을 찾지 못한다(2마에서 「25까지 부르기: 켬」이 보였다)
 */
import {
  type Action,
  type Card,
  canDeclareJokerCall,
  createMatch,
  createRng,
  type DealMissRules,
  type Decision,
  decisionFor,
  fullDeck,
  handSizeFor,
  isDealMiss,
  isPointCard,
  jokerCallOf,
  type Kiruda,
  lastTrickIndex,
  type MatchState,
  mightyOf,
  nextFloat,
  nextInt,
  playableCards,
  presetRules,
  type RngState,
  type RuleSet,
  runScore,
  scoreRound,
  shuffleInPlace,
  step,
  suitOf,
  trickWinnerIndex,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { mightyRuleDiffs } from "./mighty-rule-diffs";
import { BOOL_GROUPS, DEAL_MISS_FIELDS, fieldText } from "./rule-fields";

const standard = presetRules("standard5");
const pick = <T>(rng: RngState, items: readonly T[]) =>
  items[nextInt(rng, items.length)] as T;

// ── 턴: 낼 수 있는 카드와 이기는 카드 ──

/** 이긴 사람과 힘이 갈리는 카드가 자주 모이게 고른 마지막 세 턴의 덱 */
const END_DECK: readonly Card[] = [
  ...(["JK", "SA", "DA", "C3", "S3", "H3", "HA", "HK"] as const),
  ...(["CA", "CK", "S5", "D5", "D7", "H7", "C7"] as const),
];

/** 첫 턴 하나, 또는 마지막 세 턴을 무작위로 두며 낼 수 있는 카드와 이긴 카드를 적는다 */
function playTricks(rules: RuleSet, seed: number): string {
  const rng = createRng(seed);
  const kiruda = pick<Kiruda>(rng, ["NT", "S", "H"]);
  const last = lastTrickIndex(rules);
  const seats = rules.playerCount === 2 ? 2 : 5;
  const first = seed % 2 === 0;
  const size = first ? handSizeFor(rules.playerCount) : 3;
  const deck = shuffleInPlace(rng, first ? [...fullDeck()] : [...END_DECK]);
  if (first && seed % 8 === 0)
    // 선이 기루다와 조커만 든 손: 첫 턴에 내지 못하는 카드도 내야 한다
    deck.sort(
      (a, b) =>
        +(b === "JK" || suitOf(b) === kiruda) -
        +(a === "JK" || suitOf(a) === kiruda),
    );
  const hands = Array.from({ length: seats }, (_, i) =>
    deck.slice(i * size, (i + 1) * size),
  );
  const log: string[] = [];
  let leader = 0;
  for (let index = first ? 0 : last - 2; index <= (first ? 0 : last); index++) {
    const ctx = { rules, kiruda, trickIndex: index };
    const cards: Card[] = [];
    let jokerSuit: "S" | "H" | "D" | "C" | null = null;
    let jokerCalled = false;
    for (let i = 0; i < seats; i++) {
      const hand = hands[(leader + i) % seats] as Card[];
      const can = playableCards(ctx, hand, { cards, jokerSuit, jokerCalled });
      const card = pick(rng, can);
      log.push(can.join());
      if (i === 0) {
        if (card === "JK") jokerSuit = pick(rng, ["S", "H", "D", "C"] as const);
        jokerCalled =
          card === jokerCallOf(rules, kiruda) &&
          canDeclareJokerCall(ctx, false);
        log.push(`${jokerCalled}`);
      }
      hand.splice(hand.indexOf(card), 1);
      cards.push(card);
    }
    const winner = trickWinnerIndex(ctx, { cards, jokerSuit, jokerCalled });
    log.push(`${winner}`);
    leader = (leader + winner) % seats;
  }
  return log.join("|");
}

const tricksDiffer = (a: RuleSet, b: RuleSet) =>
  Array.from({ length: 500 }, (_, i) => i + 1).some(
    (seed) => playTricks(a, seed) !== playTricks(b, seed),
  );

// ── 점수 ──

/** 런·백런처럼 무작위 판에서 드문 점수는 모든 득점을 넣어 견준다 */
function scores(rules: RuleSet): string {
  const total = rules.playerCount === 2 ? 13 : 20;
  const players = rules.playerCount === 2 ? [0, 1] : [0, 1, 2, 3, 4];
  const out: unknown[] = [];
  for (const kiruda of ["NT", "S"] as const)
    for (const score of [rules.minGoal, total])
      for (const friend of rules.friend ? [1, null] : [null])
        for (let ruling = 0; ruling <= total; ruling++)
          for (const discardedPoints of [0, 1])
            out.push(
              scoreRound({
                rules,
                goal: { kiruda, score },
                players,
                declarer: 0,
                friend,
                noFriendDeclared: friend === null,
                scoredBySeat: players.map((s) =>
                  s === 0
                    ? ruling
                    : s === players.length - 1
                      ? total - ruling
                      : 0,
                ),
                discardedPoints,
                money: players.map(() => 1000),
              }),
            );
  return JSON.stringify(out);
}

// ── 판 전체: 부르기, 프렌드, 다음 판 딜러 ──

function act(
  state: MatchState,
  seat: number,
  d: Decision,
  rng: RngState,
): Action {
  switch (d.kind) {
    case "pick":
      return { type: "pick", index: nextInt(rng, 2) as 0 | 1 };
    case "election": {
      const low = [...d.bids].sort((a, b) => a.score - b.score).slice(0, 6);
      return low.length > 0 && (!d.canPass || nextFloat(rng) < 0.4)
        ? { type: "bid", goal: pick(rng, low) }
        : { type: "pass" };
    }
    case "kill":
      return { type: "kill", card: pick(rng, d.candidates) };
    case "exchange": {
      const keep = ["JK", mightyOf(state.rules, d.electedGoal.kiruda)];
      return {
        type: "exchange",
        goal: d.electedGoal,
        discard: (state.round.hands[seat] ?? [])
          .filter((c) => !keep.includes(c))
          .slice(0, d.discardCount),
      };
    }
    case "friend":
      return { type: "friend", friend: pick(rng, d.options) };
    case "play": {
      const card = pick(rng, d.cards);
      return {
        type: "play",
        card,
        ...(d.leading && card === "JK" ? { jokerSuit: "S" as const } : {}),
      };
    }
    case "continue":
      return { type: "continue" };
  }
}

/** 지금 정할 사람의 화면(규칙 자체는 뺀다). 딜미스는 아래에서 손패를 따로 뽑아 견준다 */
function seen(state: MatchState, seat: number): string {
  const { rules: _, decision, ...view } = viewOf(state, seat);
  const shown =
    decision?.kind === "election"
      ? { ...decision, canDealMiss: false }
      : decision;
  return JSON.stringify([view, shown]);
}

/** 같은 씨앗, 같은 행동으로 두 규칙을 나란히 두 판 돌려 어디선가 달라지는지 */
function matchesDiffer(a: RuleSet, b: RuleSet): boolean {
  for (let seed = 1; seed <= 6; seed++) {
    const rng = createRng(seed);
    let x = createMatch({ rules: a, seed }).state;
    let y = createMatch({ rules: b, seed }).state;
    while (x.roundNumber <= 2) {
      const seat = x.order.find((s) => decisionFor(x, s) !== null);
      // 돈이 떨어지면 게임이 끝난다
      if (seat === undefined) break;
      if (seen(x, seat) !== seen(y, seat)) return true;
      const action = act(x, seat, decisionFor(x, seat) as Decision, rng);
      const nx = step(x, seat, action);
      const ny = step(y, seat, action);
      if (!nx.ok) throw new Error(nx.error);
      if (!ny.ok) return true;
      x = nx.state;
      y = ny.state;
    }
  }
  return false;
}

// ── 딜미스 ──

/** 많이 뽑은 손패. 점수 카드가 아주 적거나 모두 점수 카드인 손을 자주 뽑는다 */
const HANDS = (() => {
  const rng = createRng(20261224);
  const size = handSizeFor(5);
  return Array.from({ length: 1500 }, (_, i) => {
    const cards = shuffleInPlace(
      rng,
      fullDeck().filter((c) => c !== "JK"),
    );
    const count = [0, 1, 2, 3, size][i % 5] as number;
    return {
      kiruda: pick<Kiruda>(rng, ["NT", "S", "H", "D", "C"]),
      hand: [
        ...(nextFloat(rng) < 0.5 ? (["JK"] as const) : []),
        ...cards.filter(isPointCard).slice(0, count),
        ...cards.filter((c) => !isPointCard(c)),
      ].slice(0, size),
    };
  });
})();

const dealMissDiffers = (a: RuleSet, b: RuleSet) =>
  HANDS.some(
    ({ hand, kiruda }) =>
      isDealMiss(a, hand, kiruda) !== isDealMiss(b, hand, kiruda),
  );

/** 켜고 끄는 옵션의 효과를 바꾸는 다른 옵션들 */
const CONTEXTS: Record<string, Partial<RuleSet>> = {
  "표준 5마": {},
  "2마": presetRules("standard2"),
  "프렌드 없음": { friend: false },
  "막 턴에 마이티를 못 냄": { mightyInLastTrick: false },
  "막 턴에 조커를 냄": { jokerInLastTrick: true },
  "첫 턴에 기루다를 못 냄": { kirudaInFirstTrick: false },
  "런이면 기본 점수는 20": { staticRun: true },
  "선언한 런만 2배": { doubleForDeclaredRunOnly: true },
};

describe("켜고 끄는 옵션: 목록에 나오는 것과 엔진이 달라지는 것이 같다", () => {
  it.each(Object.entries(CONTEXTS))("%s", (_, context) => {
    const wrong: string[] = [];
    for (const field of BOOL_GROUPS.flatMap((g) => g.fields)) {
      const { key } = field;
      const base = { ...standard, ...context, [key]: standard[key] };
      const changed = { ...base, [key]: !standard[key] };
      const { label } = fieldText(field, changed.playerCount);
      const listed = mightyRuleDiffs(changed).some((d) => d.label === label);
      const differs =
        scores(changed) !== scores(base) ||
        tricksDiffer(changed, base) ||
        matchesDiffer(changed, base);
      if (listed !== differs)
        wrong.push(`${key}: 목록 ${listed}, 엔진 ${differs}`);
    }
    expect(wrong).toEqual([]);
  });
});

it("런이면 기본 점수는 20: 런 2배는 하지 않고, 노기루다와 노프렌드 2배는 한다", () => {
  const moved = (kiruda: Kiruda, noFriend: boolean) =>
    scoreRound({
      rules: { ...standard, staticRun: true, doubleForNoFriend: true },
      goal: { kiruda, score: 15 },
      players: [0, 1, 2, 3, 4],
      declarer: 0,
      friend: noFriend ? null : 1,
      noFriendDeclared: noFriend,
      scoredBySeat: [20, 0, 0, 0, 0],
      discardedPoints: 0,
      money: [1000, 1000, 1000, 1000, 1000],
    }).moved;
  expect(moved("D", false)).toBe(20);
  expect(moved("NT", false)).toBe(40);
  expect(moved("D", true)).toBe(40);
  expect(moved("NT", true)).toBe(80);
});

it.each([2, 5])("%i명일 때 런 옵션에 적힌 숫자는 엔진의 런과 같다", (n) => {
  const run = runScore({ ...standard, playerCount: n });
  const text = (key: string) => {
    const field = BOOL_GROUPS.flatMap((g) => g.fields).find(
      (f) => f.key === key,
    );
    if (!field) throw new Error(key);
    const { label, hint } = fieldText(field, n);
    return Number(/\d+/.exec(hint ?? label)?.[0]);
  };
  expect(
    ["doubleForRun", "doubleForDeclaredRunOnly", "staticRun"].map(text),
  ).toEqual([run, run, run]);
});

describe("딜미스 옵션(여덟 옵션의 모든 조합)", () => {
  const keys = DEAL_MISS_FIELDS.map((f) => f.key);
  const all = Array.from({ length: 2 ** keys.length }, (_, bits) => {
    const dealMiss = Object.fromEntries(
      keys.map((key, i) => [key, Boolean(bits & (1 << i))]),
    ) as unknown as DealMissRules;
    const rules: RuleSet = { ...standard, dealMiss };
    const labels = mightyRuleDiffs(rules).map((d) => d.label);
    const listed = DEAL_MISS_FIELDS.filter((f) =>
      labels.includes(`딜미스: ${f.label}`),
    ).map((f) => f.key);
    /** 목록을 읽은 사람이 아는 규칙: 나온 것만 바꾸고 나머지는 표준 */
    const read = { ...standard.dealMiss };
    for (const key of listed) read[key] = dealMiss[key];
    return { rules, listed, read };
  });

  it("나오지 않은 옵션을 모두 표준으로 읽어도 딜미스인 손이 같다", () => {
    const wrong = all.filter(({ rules, read }) =>
      dealMissDiffers(rules, { ...rules, dealMiss: read }),
    );
    expect(wrong.map((w) => w.rules.dealMiss)).toEqual([]);
  });

  it("나온 옵션은 하나라도 표준으로 읽으면 딜미스인 손이 달라진다", () => {
    const wrong = all.flatMap(({ rules, listed, read }) =>
      listed
        .filter((key) => {
          const dealMiss = { ...read, [key]: standard.dealMiss[key] };
          return !dealMissDiffers(rules, { ...rules, dealMiss });
        })
        .map((key) => ({ key, ...rules.dealMiss })),
    );
    expect(wrong).toEqual([]);
  });
});
