/*
 * 시험 도우미(시험과 bench에서만 불러 쓴다): 마이티 고급 3 「노기루다·노프렌드·런」 설명의 근거. 셋을 잰다.
 *
 * - 두 갈래(`NO_TRUMP_SITUATIONS`): 같은 패로 두 가지 공약(노기루다와 기루다)이나 두 가지 프렌드(노프렌드와 프렌드)를 각각 정하고,
 *   나머지는 고수 다섯이 같은 난수로 끝까지 둔다. 2배와 4배가 걸린 결정이라 여당 득점과 함께 주공이 주고받은 돈을 남긴다.
 *   돈은 표준 규칙의 셈(`scoreRound`)에서 가진 돈이 모자랄 때의 메움을 뺀 것이다.
 *   공약을 견주는 자리는 묻기부터 갈라진다. 프렌드를 견주는 자리는 묻은 카드까지 같다.
 * - 고수의 솜씨(`measureSkill`): 기루다 판과 노기루다 판의 마지막 세 턴에서, 고수가 낸 카드가 다섯 손을 모두 알 때의 최선과 얼마나
 *   같은지 센다. 노기루다에서만 서투르면 두 갈래의 결과를 노기루다 탓으로 볼 수 없다.
 * - 고수끼리 선거부터 둔 판(`measureFree`): 노기루다·노프렌드·보통 판이 얼마나 나오고, 이긴 판 가운데 런이 얼마나 되는지 센다.
 * - 묶음 둘은 겹치지 않는 씨앗을 쓰고, 다른 단원의 씨앗과도 겹치지 않는다.
 */
import { createSearchBot } from "@game/mighty-ai";
import {
  type Action,
  type Card,
  createMatch,
  createRng,
  type FriendDeclaration,
  fullDeck,
  type Kiruda,
  type MatchState,
  mightyOf,
  type PlayerView,
  presetRules,
  type RngState,
  SUITS,
  type Suit,
  shuffleInPlace,
  step,
  suitOf,
  viewOf,
} from "@game/mighty-engine";

import { dealtHand } from "./bid-cells-suite";
import { EndReader, endStateOf } from "./endgame-solver-suite";

const RULES = presetRules("standard5");
const DECLARER = 0;

export const NO_TRUMP_PAIRS = {
  /** 자리 하나를 묶음마다 두는 판 수(갈래마다 이만큼) */
  rounds: 300,
  /** 솜씨를 재는 패 수(패마다 기루다와 노기루다로 한 판씩) */
  skill: 300,
  /** 고수끼리 선거부터 두는 판 수 */
  free: 2000,
  firstSeed: { a: 800_000_001, b: 900_000_001 },
  firstSkillSeed: { a: 1_000_000_001, b: 1_100_000_001 },
  firstFreeSeed: { a: 1_200_000_001, b: 1_300_000_001 },
} as const;

export type NoTrumpGroup = keyof typeof NO_TRUMP_PAIRS.firstSeed;

/* ---------- 패 ---------- */

type Dealt = ReturnType<typeof dealtHand>;

/** 가장 긴 무늬 하나와, 그 밖에서 선을 되찾을 카드(다른 무늬의 A와 조커) */
export function shapeOf(hand: readonly Card[]) {
  const [first, second] = SUITS.map((suit) => ({
    suit,
    cards: hand.filter((c) => c !== "JK" && suitOf(c) === suit),
  })).sort((a, b) => b.cards.length - a.cards.length) as [
    { suit: Suit; cards: Card[] },
    { suit: Suit; cards: Card[] },
  ];
  return {
    suit: first.suit,
    length: first.cards.length,
    alone: first.cards.length > second.cards.length,
    topped: (["A", "K"] as const).every((r) =>
      hand.includes(`${first.suit}${r}` as Card),
    ),
    back: hand.filter(
      (c) => c === "JK" || (c.endsWith("A") && suitOf(c) !== first.suit),
    ).length,
    /** A·K와 조커 */
    high: hand.filter((c) => c === "JK" || /[AK]$/.test(c)).length,
  };
}

/**
 * 한 무늬가 길고 높은 패인가. ♠가 긴 패는 뺀다: ♠A가 마이티라서 그 무늬의 A가 아니고, 기루다가 ♠면 마이티가 ◆A로 바뀐다
 */
const longSuit = (hand: readonly Card[]) => {
  const shape = shapeOf(hand);
  return shape.length >= 6 && shape.topped && shape.suit !== "S" ? shape : null;
};

/* ---------- 두 갈래 ---------- */

interface GoalSituation {
  kind: "goal";
  score: number;
  /** 기루다로 할 때의 무늬. 맞지 않는 패면 null */
  suit: (dealt: Dealt) => Suit | null;
}
interface FriendSituation {
  kind: "friend";
  /** 바닥 카드를 묻은 뒤의 손과 기루다로 맞는 패인지 본다 */
  fits: (trumps: number) => boolean;
}
export type NoTrumpSituation = GoalSituation | FriendSituation;

const longWith =
  (many: boolean) =>
  ({ hand }: Dealt) => {
    const shape = longSuit(hand);
    return shape && shape.back >= 2 === many ? shape.suit : null;
  };

/** 이름은 「앞 갈래 - 뒤 갈래」. 앞이 노기루다나 노프렌드다 */
export const NO_TRUMP_SITUATIONS = {
  /** 한 무늬가 여섯 장 이상이고 A·K가 있으며, 선을 되찾을 카드가 둘 이상: 노기루다 13 - 그 무늬 13 */
  longBack: { kind: "goal", score: 13, suit: longWith(true) },
  /** 같은 패, 선을 되찾을 카드가 하나 이하 */
  longAlone: { kind: "goal", score: 13, suit: longWith(false) },
  /** A·K·조커가 다섯 장 이상이고 긴 무늬가 없는 패(가장 많은 무늬가 네 장 이하): 노기루다 13 - 가장 많은 무늬 13 */
  flatHigh: {
    kind: "goal",
    score: 13,
    suit: ({ hand, kiruda }) => {
      const { high, length } = shapeOf(hand);
      return high >= 5 && length <= 4 ? kiruda : null;
    },
  },
  /** `longBack`과 같은 패를 공약 15로 */
  longBack15: { kind: "goal", score: 15, suit: longWith(true) },
  /** 마이티·조커·기루다 A를 모두 쥐고 기루다가 여섯 장 이상: 노프렌드 - 프렌드 */
  friendLong: { kind: "friend", fits: (trumps) => trumps >= 6 },
  /** 마이티·조커·기루다 A를 모두 쥐고 기루다가 다섯 장 이하: 노프렌드 - 프렌드 */
  friendShort: { kind: "friend", fits: (trumps) => trumps <= 5 },
} as const satisfies Record<string, NoTrumpSituation>;

export type NoTrumpId = keyof typeof NO_TRUMP_SITUATIONS;
export const NO_TRUMP_IDS = Object.keys(NO_TRUMP_SITUATIONS) as NoTrumpId[];

/** [씨앗, 앞 갈래 여당 득점, 뒤 갈래 여당 득점, 앞 갈래 주공의 돈, 뒤 갈래 주공의 돈] */
export type NoTrumpPair = [
  seed: number,
  frontPoints: number,
  backPoints: number,
  frontMoney: number,
  backMoney: number,
];

const act = (state: MatchState, action: Action) => {
  const result = step(state, state.round.turn as number, action);
  if (!result.ok) throw new Error(`${JSON.stringify(action)}: ${result.error}`);
  return result;
};

/** 교환할 때 고를 수 있는 공약을 당선된 공약 하나로 줄인다 */
const keepGoal = (view: PlayerView): PlayerView =>
  view.decision?.kind === "exchange"
    ? {
        ...view,
        decision: { ...view.decision, goals: [view.decision.electedGoal] },
      }
    : view;

const bot = createSearchBot();
const botAction = (state: MatchState, rng: RngState) =>
  bot.decide(keepGoal(viewOf(state, state.round.turn as number)), rng);

/** 그 공약으로 주공이 되어 바닥 카드를 받은 판 */
function opened(seed: number, preset: Dealt["preset"], goal: GoalOf) {
  let { state } = createMatch({
    rules: RULES,
    seed,
    firstBeginner: DECLARER,
    presetDeal: preset,
  });
  while (state.round.phase === "election")
    state = act(
      state,
      state.round.turn === DECLARER && !state.round.election.goal
        ? { type: "bid", goal }
        : { type: "pass" },
    ).state;
  return state;
}
type GoalOf = { kiruda: Kiruda; score: number };

/** 고수 다섯이 끝까지 둔다. `see`는 카드를 낼 때마다 그 판과 고른 수를 받는다 */
function finish(
  from: MatchState,
  rng: RngState,
  see: (state: MatchState, action: Action) => void = () => {},
) {
  let state = from;
  for (;;) {
    const action = botAction(state, rng);
    if (state.round.phase === "play") see(state, action);
    const { state: next, events } = act(state, action);
    for (const e of events)
      if (e.type === "roundScored") {
        const { rulingWon, rulingPoints, moved } = e.result;
        const shares = state.round.friend === null ? 4 : 2;
        return {
          points: rulingPoints,
          won: rulingWon,
          alone: state.round.friend === null,
          money: (rulingWon ? moved : -moved) * shares,
        };
      }
    state = next;
  }
}

/** 마이티·조커·기루다 A를 모두 쥔 주공이 부르는 카드: 기루다 K, 다른 무늬의 A, 기루다 Q 차례로 손과 묻은 카드에 없는 첫 장 */
export function nextFriend(kiruda: Suit, known: readonly Card[]): Card | null {
  const order = [
    `${kiruda}K`,
    ...SUITS.filter((s) => s !== kiruda).map((s) => `${s}A`),
    `${kiruda}Q`,
  ] as Card[];
  return order.find((c) => !known.includes(c)) ?? null;
}

/** 그 씨앗의 패가 자리에 맞으면 두 갈래를 끝까지 둔다. 맞지 않으면 null */
export const playNoTrump = (id: NoTrumpId, seed: number) =>
  playSituation(NO_TRUMP_SITUATIONS[id], seed, dealtHand(seed));

/** 나눠 준 패가 자리에 맞으면 두 갈래를 끝까지 둔다. 내 손을 정해 두고 나머지만 다시 나눈 판도 넘길 수 있다 */
export function playSituation(
  situation: NoTrumpSituation,
  seed: number,
  dealt: Dealt,
): NoTrumpPair | null {
  const { preset } = dealt;
  let arms: [MatchState, MatchState];
  if (situation.kind === "goal") {
    const suit = situation.suit(dealt);
    if (!suit) return null;
    const { score } = situation;
    arms = [
      opened(seed, preset, { kiruda: "NT", score }),
      opened(seed, preset, { kiruda: suit, score }),
    ];
  } else {
    const { kiruda } = dealt;
    const strong = [mightyOf(RULES, kiruda), "JK", `${kiruda}A`] as Card[];
    // 고수가 묻기를 고르기 전에, 바닥까지 받은 13장으로 맞지 않는 패를 먼저 뺀다
    const thirteen = [...dealt.hand, ...preset.kitty];
    if (!strong.every((c) => thirteen.includes(c))) return null;
    const goal = { kiruda, score: RULES.minGoal };
    const before = opened(seed, preset, goal);
    const buried = act(
      before,
      botAction(before, createRng(seed ^ 0x5bd1e995)),
    ).state;
    const hand = buried.round.hands[DECLARER] as Card[];
    if (!strong.every((c) => hand.includes(c))) return null;
    const trumps = hand.filter((c) => c !== "JK" && suitOf(c) === kiruda);
    if (!situation.fits(trumps.length)) return null;
    const card = nextFriend(kiruda, [...hand, ...buried.round.discarded]);
    if (!card) return null;
    const call = (friend: FriendDeclaration) =>
      act(buried, { type: "friend", friend }).state;
    arms = [call({ kind: "none" }), call({ kind: "card", card })];
  }
  const [front, back] = arms.map((state) =>
    finish(state, createRng(seed ^ 0x2545f491)),
  ) as [ReturnType<typeof finish>, ReturnType<typeof finish>];
  return [seed, front.points, back.points, front.money, back.money];
}

/** 자리마다 `rounds`판이 찰 때까지 씨앗을 차례로 본다 */
export function measureNoTrump(
  ids: readonly NoTrumpId[],
  group: NoTrumpGroup,
  rounds: number = NO_TRUMP_PAIRS.rounds,
): Record<string, NoTrumpPair[]> {
  return Object.fromEntries(
    ids.map((id) => {
      const pairs: NoTrumpPair[] = [];
      for (
        let seed: number = NO_TRUMP_PAIRS.firstSeed[group];
        pairs.length < rounds;
        seed++
      ) {
        const pair = playNoTrump(id, seed);
        if (pair) pairs.push(pair);
      }
      return [id, pairs];
    }),
  );
}

/** 갈래마다 주공이 받은 돈의 평균·이긴 판·런·여당의 점수 카드 평균과, 돈의 차(앞 − 뒤)와 표준 오차 */
export function moneyStats(pairs: readonly NoTrumpPair[]) {
  const n = pairs.length;
  const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / n;
  const diffs = pairs.map((p) => p[3] - p[4]);
  const diff = mean(diffs);
  const arm = (points: 1 | 2, money: 3 | 4) => ({
    money: mean(pairs.map((p) => p[money])),
    points: mean(pairs.map((p) => p[points])),
    // 돈 0은 공약과 똑같이 가져온 판이다(진 판은 늘 낸다)
    won: pairs.filter((p) => p[money] >= 0).length,
    runs: pairs.filter((p) => p[points] === 20).length,
  });
  return {
    n,
    diff,
    se: Math.sqrt(
      diffs.reduce((sum, d) => sum + (d - diff) ** 2, 0) / (n - 1) / n,
    ),
    front: arm(1, 3),
    back: arm(2, 4),
  };
}

/** 가르칠 만큼 뚜렷한가: 두 묶음의 돈의 차가 모두 표준 오차의 세 배를 넘고 방향이 같다 */
export function richerSide(
  a: readonly NoTrumpPair[],
  b: readonly NoTrumpPair[],
): "front" | "back" | null {
  const [x, y] = [moneyStats(a), moneyStats(b)];
  if (![x, y].every((s) => Math.abs(s.diff) > 3 * s.se)) return null;
  if (x.diff > 0 && y.diff > 0) return "front";
  return x.diff < 0 && y.diff < 0 ? "back" : null;
}

/* ---------- 고수의 솜씨 ---------- */

/** [고를 수가 둘 이상이던 차례, 그 가운데 최선을 고른 차례, 최선보다 잃은 점수 카드] */
export type Skill = [turns: number, best: number, lost: number];
export type SkillSide = "여당" | "야당";
export type SkillTable = Record<
  "기루다" | "노기루다",
  Record<SkillSide, Skill>
>;

const emptySkill = (): Record<SkillSide, Skill> => ({
  여당: [0, 0, 0],
  야당: [0, 0, 0],
});

/** 마지막 세 턴에서 고수의 수를 다 보이는 판의 최선과 견준다. 패는 가장 긴 무늬가 하나로 다섯 장 이상인 것만 쓴다 */
export function measureSkill(
  group: NoTrumpGroup,
  rounds: number = NO_TRUMP_PAIRS.skill,
): SkillTable {
  const table: SkillTable = { 기루다: emptySkill(), 노기루다: emptySkill() };
  let seed: number = NO_TRUMP_PAIRS.firstSkillSeed[group];
  for (let n = 0; n < rounds; seed++) {
    const { preset, hand } = dealtHand(seed);
    const { suit, length, alone } = shapeOf(hand);
    if (length < 5 || !alone) continue;
    n++;
    for (const [name, kiruda] of [
      ["기루다", suit],
      ["노기루다", "NT"],
    ] as const) {
      const reader = new EndReader();
      const state = opened(seed, preset, { kiruda, score: RULES.minGoal });
      finish(state, createRng(seed ^ 0x2545f491), (now, action) => {
        if (now.round.trickIndex < 7 || action.type !== "play") return;
        const end = endStateOf(now);
        const values = reader.values(end);
        if (values.length < 2) return;
        const mine = end.ruling[end.turn] === true;
        const best = Math[mine ? "max" : "min"](...values.map((v) => v.value));
        const chosen = values.find(
          ({ move }) =>
            move.card === action.card &&
            (move.jokerSuit ?? null) === (action.jokerSuit ?? null) &&
            (move.jokerCall ?? false) === (action.jokerCall ?? false),
        );
        if (!chosen) throw new Error(`${seed}: 읽지 않은 수`);
        const skill = table[name][mine ? "여당" : "야당"];
        const lost = Math.abs(best - chosen.value);
        skill[0]++;
        if (lost === 0) skill[1]++;
        skill[2] += lost;
      });
    }
  }
  return table;
}

/* ---------- 고수끼리 선거부터 둔 판 ---------- */

export type FreeKind = "보통" | "노기루다" | "노프렌드" | "둘 다";
/** [둔 판, 여당이 이긴 판, 런] */
export type FreeCount = [rounds: number, won: number, runs: number];

/** 다시 나누게 된 판은 세지 않는다 */
function freeRound(seed: number) {
  const deck = fullDeck();
  shuffleInPlace(createRng(seed), deck);
  const rng = createRng(seed ^ 0x5bd1e995);
  let { state } = createMatch({
    rules: RULES,
    seed,
    firstBeginner: seed % 5,
    presetDeal: {
      hands: [0, 1, 2, 3, 4].map((s) => deck.slice(s * 10, s * 10 + 10)),
      kitty: deck.slice(50),
    },
  });
  for (;;) {
    const seat = state.round.turn;
    if (seat === null) return null;
    const { goal, friendDeclaration } = state.round;
    const { state: next, events } = act(
      state,
      bot.decide(viewOf(state, seat), rng),
    );
    for (const e of events) {
      if (e.type === "dealt") return null;
      if (e.type === "roundScored") {
        const noTrump = goal?.kiruda === "NT";
        const alone = friendDeclaration?.kind === "none";
        const kind: FreeKind =
          noTrump && alone
            ? "둘 다"
            : noTrump
              ? "노기루다"
              : alone
                ? "노프렌드"
                : "보통";
        return {
          kind,
          won: e.result.rulingWon,
          run: e.result.rulingPoints === 20,
        };
      }
    }
    state = next;
  }
}

export function measureFree(
  group: NoTrumpGroup,
  rounds: number = NO_TRUMP_PAIRS.free,
) {
  const counts: Record<FreeKind, FreeCount> = {
    보통: [0, 0, 0],
    노기루다: [0, 0, 0],
    노프렌드: [0, 0, 0],
    "둘 다": [0, 0, 0],
  };
  let seed: number = NO_TRUMP_PAIRS.firstFreeSeed[group];
  for (let n = 0; n < rounds; seed++) {
    const round = freeRound(seed);
    if (!round) continue;
    n++;
    const count = counts[round.kind];
    count[0]++;
    if (round.won) count[1]++;
    if (round.run) count[2]++;
  }
  return { counts, lastSeed: seed - 1 };
}
