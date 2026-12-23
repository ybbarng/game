// 마이티 초급 1 「공약 어림하기」(bid-count-lessons.ts). 정답은 단원 셈(bid-count-quiz.ts)을 쓰지 않고 엔진으로 다시 구한다: 선으로 낸
// 카드를 남은 카드마다 붙여 누가 이기는지 보고, 낼 수 있는지는 `playableCards`, 이기는 장수는 `scoreRound`로 센다. 득점 표는 bench
// 기록의 소스 지문·두 묶음이 같은지·이웃 칸이 정말 다른지를 보고, 글에 적은 수를 기록에서 다시 센다.
import {
  type Card,
  countPoints,
  createMatch,
  fullDeck,
  isJoker,
  type Kiruda,
  mightyOf,
  playableCards,
  presetRules,
  SUITS,
  type Suit,
  scoreRound,
  step,
  suitOf,
  trickWinnerIndex,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import type { LengthRow } from "./bid-cells";
import RECORD_A from "./bid-cells-a.json";
import RECORD_B from "./bid-cells-b.json";
import {
  bidCellsSourceCount,
  bidCellsSourceHash,
} from "./bid-cells-hash-suite";
import {
  BID_CELLS,
  type BidRounds,
  dealtHand,
  HIGHER,
  summarize,
} from "./bid-cells-suite";
import {
  BID_COUNT_LESSON_ID,
  BID_EXAMPLES,
  BID_PROBLEMS,
  BID_STEP_DATA,
  WITHIN,
} from "./bid-count-lessons";
import {
  BID_CONCEPTS,
  BID_WRONG,
  type BidAsked,
  bidAnswer,
  without,
} from "./bid-count-quiz";
import ROUNDS_A from "./bid-rounds-a.json";
import ROUNDS_B from "./bid-rounds-b.json";
import {
  CELLS,
  cellAt,
  rangeOf,
  rangeText,
  statsOf,
  winShare,
} from "./bid-table";
import { LESSONS } from "./lessons";
import {
  answerSpreadFaults,
  optionShortcutFaults,
  rankShortcutHits,
} from "./option-shortcuts";

const RULES = presetRules("standard5");
const LESSON = LESSONS.find((l) => l.id === BID_COUNT_LESSON_ID);
if (!LESSON) throw new Error("단원이 없다");
const STEPS = LESSON.steps;
const QUIZZES = STEPS.flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = BID_STEP_DATA.get(step);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i + 1}쪽`);
  return [
    { step, data, name: `${i + 1}쪽 ${data.asked.kind} ${data.concept}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);

/* ---------- 엔진으로 따로 구하는 답 ---------- */

const ctx = (kiruda: Kiruda, trickIndex = 1) => ({
  rules: RULES,
  kiruda,
  trickIndex,
});
const plain = (cards: Card[]) => ({
  cards,
  jokerSuit: null,
  jokerCalled: false,
});
const beats = (kiruda: Kiruda, lead: Card, card: Card) =>
  trickWinnerIndex(ctx(kiruda), plain([lead, card])) === 1;

/** 둘째 턴에 선으로 낸 카드를 이길 수 있는, 내 손에 없는 카드 */
const beaters = (hand: readonly Card[], kiruda: Kiruda, card: Card) =>
  fullDeck().filter((c) => !hand.includes(c) && beats(kiruda, card, c));

/** 여당이 그만큼 가져왔을 때 여당이 이기나(엔진 정산) */
const rulingWins = (goal: number, points: number) =>
  scoreRound({
    rules: RULES,
    goal: { kiruda: "H", score: goal },
    players: [0, 1, 2, 3, 4],
    declarer: 0,
    friend: 1,
    noFriendDeclared: false,
    scoredBySeat: [points, 0, 20 - points, 0, 0],
    discardedPoints: 0,
    money: [100, 100, 100, 100, 100],
  }).rulingWon;

/** 그 무늬가 나올 때마다 따라 내며 처음 기루다를 낼 수 있는 때(1부터) */
function firstRuff(hand: readonly Card[], kiruda: Suit, suit: Suit): number {
  let left = [...hand];
  for (let n = 1; ; n++) {
    const lead = fullDeck().find(
      (c) => suitOf(c) === suit && !hand.includes(c),
    );
    const can = playableCards(ctx(kiruda, n), left, plain([lead as Card]));
    if (can.some((c) => suitOf(c) === kiruda)) return n;
    const follow = can.find((c) => suitOf(c) === suit);
    left = left.filter((c) => c !== follow);
  }
}

const strongIn = (hand: readonly Card[], kiruda: Kiruda) =>
  hand.filter(
    // 기루다 A를 이기는 것이 마이티와 조커다
    (c) =>
      isJoker(c) ||
      (kiruda !== "NT" &&
        c !== `${kiruda}A` &&
        beats(kiruda, `${kiruda}A` as Card, c)),
  );

const nameOf = (kiruda: Kiruda, c: Card) =>
  c === mightyOf(RULES, kiruda) ? "마이티" : cardLabel(c);

function engineAnswer(asked: BidAsked): string {
  switch (asked.kind) {
    case "room": {
      const counts = Array.from({ length: 21 }, (_, n) => n);
      const lost = counts.filter((n) => rulingWins(asked.goal, 20 - n));
      return asked.side === "max"
        ? `${Math.max(...lost)}장`
        : `${Math.min(...counts.filter((n) => !lost.includes(n)))}장`;
    }
    case "strong":
      return strongIn(asked.hand, asked.kiruda).map(cardLabel).join("·");
    case "holds": {
      const at = asked.suits.filter((s) =>
        strongIn(asked.hand, s).some((c) => !isJoker(c)),
      );
      return at.length === 1
        ? `${cardLabel(`${at[0] as Suit}A`)[0]}일 때만`
        : "둘 다";
    }
    case "beat":
      return `${beaters(asked.hand, asked.kiruda, asked.card).length}장`;
    case "can": {
      const can = playableCards(
        ctx(asked.kiruda, 10 - asked.hand.length),
        asked.hand,
        plain([asked.lead]),
      );
      return can.includes(asked.card) &&
        beats(asked.kiruda, asked.lead, asked.card)
        ? "이길 수 있어요"
        : "이길 수 없어요";
    }
    case "seats":
      return `${
        SUITS.filter(
          (s) =>
            s !== asked.kiruda && firstRuff(asked.hand, asked.kiruda, s) <= 2,
        ).length
      }개`;
    case "when":
      return `${["첫", "두", "세", "네"][firstRuff(asked.hand, asked.kiruda, asked.suit) - 1]} 번째부터`;
    case "opponents":
      return beaters(asked.hand, asked.kiruda, asked.card)
        .filter((c) => c !== asked.friend)
        .map((c) => nameOf(asked.kiruda, c))
        .join("·");
    case "cell": {
      const n = asked.hand.filter(
        (c) =>
          suitOf(c) === asked.kiruda && c !== mightyOf(RULES, asked.kiruda),
      ).length;
      const row = n >= 6 ? "6장 이상" : `${n}장`;
      return `기루다 ${row}, 마이티·조커 ${strongIn(asked.hand, asked.kiruda).length}장`;
    }
    case "bids": {
      const [from, to] = asked.range;
      return [...new Set(bidsAfter(asked.bid))]
        .filter((n) => from <= n && n <= to)
        .join("·");
    }
  }
}

/** 첫 사람이 ♠로 그 숫자를 부른 뒤 다음 사람이 부를 수 있는 숫자(엔진) */
function bidsAfter(score: number): number[] {
  const { state } = createMatch({ rules: RULES, seed: 1 });
  const bid = step(state, state.round.turn as number, {
    type: "bid",
    goal: { kiruda: "S", score },
  });
  if (!bid.ok) throw new Error(bid.error);
  const { decision } = viewOf(bid.state, bid.state.round.turn as number);
  if (decision?.kind !== "election") throw new Error("선거가 아니다");
  return decision.bids.map((b) => b.score).sort((a, b) => a - b);
}

describe("정답과 보기", () => {
  it.each(EACH)("%s: 정답은 엔진으로 따로 구한 답과 같다", (_n, q) => {
    expect(q.step.options[q.step.answer]).toBe(engineAnswer(q.data.asked));
  });

  it.each(EACH)(
    "%s: 그 개념만 모르는 셈은 틀린 보기를, 다른 개념 하나만 모르는 셈은 정답을 고른다",
    (_n, { step, data }) => {
      const right = step.options[step.answer];
      const wrong = bidAnswer(data.asked, without(data.concept));
      expect(step.options).toContain(wrong);
      expect(
        BID_CONCEPTS.filter((c) => bidAnswer(data.asked, without(c)) !== right),
      ).toEqual([data.concept]);
    },
  );

  it.each(EACH)(
    "%s: 오답은 그 개념을 모르는 셈이나 이름 붙은 틀린 생각이 낸 답이다",
    (_n, { step, data }) => {
      const named = [
        bidAnswer(data.asked, without(data.concept)),
        ...BID_WRONG.map((w) => w.answer(data.asked)),
      ];
      expect(new Set(step.options).size).toBe(step.options.length);
      for (const [i, o] of step.options.entries())
        if (i !== step.answer) expect(named).toContain(o);
    },
  );

  it("개념을 모두 묻고, 적어 둔 문제가 모두 단원에 있다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(BID_CONCEPTS),
    );
    expect(QUIZZES).toHaveLength(Object.values(BID_PROBLEMS).flat().length);
  });

  it("보이는 패는 서로 다른 열 장이고, 문제끼리도 설명과도 겹치지 않는다", () => {
    const hands = [
      ...Object.values(BID_EXAMPLES),
      ...QUIZZES.flatMap(({ data: { asked } }) =>
        "hand" in asked && asked.kind !== "can" ? [asked.hand] : [],
      ),
    ];
    for (const h of hands) expect(new Set(h).size, h.join(" ")).toBe(10);
    const keys = hands.map((h) => [...h].sort().join(" "));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

/** 풀이에 있어야 할 말. 카드와 수는 엔진으로 따로 센다 */
function explainNeeds(asked: BidAsked): string[] {
  const hold = (h: readonly Card[], s: Suit, m: Card) =>
    h.filter((c) => c !== m && suitOf(c) === s);
  switch (asked.kind) {
    case "room": {
      const spare = 20 - asked.goal;
      return [
        `점수 카드는 모두 ${countPoints(fullDeck())}장이에요`,
        `20 − ${asked.goal} = ${spare}장까지`,
        `${spare + 1}장을 가져가`,
        ...(asked.side === "max"
          ? [`여당은 ${asked.goal - 1}장이라 져요`]
          : []),
      ];
    }
    case "strong":
      return [
        `기루다가 ${cardLabel(`${asked.kiruda}A` as Card)[0]}면 마이티는 ${cardLabel(mightyOf(RULES, asked.kiruda))}예요. ${cardLabel(`${asked.kiruda}A` as Card)}는 마이티가 아니라 가장 높은 기루다예요`,
        `마이티와 조커는 ${engineAnswer(asked)}예요`,
      ];
    case "holds":
      return asked.suits.flatMap((s) => {
        const m = mightyOf(RULES, s);
        const name = cardLabel(m);
        const top = cardLabel(`${s}A` as Card);
        return asked.hand.includes(m)
          ? [`기루다가 ${top[0]}면 마이티는 ${name}이고, 내 패에 있어요`]
          : [
              `기루다가 ${top[0]}면 마이티는 ${name}로 바뀌는데 내 패에 ${name}가 없어요. ${top}는 가장 높은 기루다가 돼요`,
            ];
      });
    case "beat": {
      const { hand, kiruda, card } = asked;
      const all = beaters(hand, kiruda, card);
      const mighty = mightyOf(RULES, kiruda);
      const strong = all.filter((c) => c === mighty || isJoker(c));
      const same = all.filter(
        (c) => suitOf(c) === suitOf(card) && !strong.includes(c),
      );
      const ruffs = all.length - strong.length - same.length;
      const mine = hand
        .filter((c) => c !== card && beats(kiruda, card, c))
        .filter((c) => suitOf(c) === suitOf(card) || strongOf(kiruda, c));
      return [
        ...(all.length === 0 ? ["이길 수 있는 카드가 남아 있지 않아요."] : []),
        ...(same.length > 0
          ? [`${same.map(cardLabel).join("·")} ${same.length}장`]
          : []),
        ...(ruffs > 0
          ? [
              `기루다 ${fullDeck().filter((c) => suitOf(c) === kiruda).length}장 가운데 ${hold(hand, kiruda as Suit, mighty).length}장이 내 패에 있어요`,
              `내 패에 없는 기루다 ${ruffs}장`,
            ]
          : []),
        ...(strong.length > 0
          ? [`${strong.length}장이`, ...strong.map((c) => nameOf(kiruda, c))]
          : []),
        ...(mine.length > 0
          ? [
              "내 패에 있어 남이 낼 수 없어요",
              ...mine.map((c) => nameOf(kiruda, c)),
            ]
          : []),
      ];
    }
    case "can": {
      const own = asked.hand.find((c) => suitOf(c) === suitOf(asked.lead));
      if (asked.kiruda === "NT") return ["간을 칠 수 없어요"];
      return own
        ? [`선 무늬인 ${cardLabel(own)}`, `기루다인 ${cardLabel(asked.card)}`]
        : ["한 장도 없어서 기루다를 낼 수 있어요"];
    }
    case "seats": {
      const from = (n: number) =>
        SUITS.filter(
          (s) =>
            s !== asked.kiruda && firstRuff(asked.hand, asked.kiruda, s) === n,
        )
          .map((s) => cardLabel(`${s}A` as Card)[0])
          .join("·");
      return [
        `${from(1)}는 한 장도 없어서 처음 나올 때부터, ${from(2)}는 한 장뿐이라 두 번째로 나올 때부터 간을 칠 수 있어요. 모두 ${engineAnswer(asked)}예요. ${from(3)}는 2장이라 세 번째부터예요.`,
      ];
    }
    case "when": {
      const s = cardLabel(`${asked.suit}A` as Card)[0];
      return [
        `내 ${s}는 ${hold(asked.hand, asked.suit, "JK").length}장이라`,
        engineAnswer(asked),
      ];
    }
    case "opponents":
      return [
        `부른 ${nameOf(asked.kiruda, asked.friend)}`,
        `야당이 가질 수 있는 것은 ${engineAnswer(asked)}뿐`,
      ];
    case "cell": {
      const { hand, kiruda } = asked;
      const strong = strongIn(hand, kiruda).sort(
        (a, b) => Number(isJoker(a)) - Number(isJoker(b)),
      );
      const mighty = mightyOf(RULES, kiruda);
      const own = hold(hand, kiruda, mighty);
      const high = own.filter((c) => /[AK]$/.test(c));
      return [
        `${cardLabel(`${kiruda}A` as Card)[0]}는 ${own.length}장이고`,
        strong.length > 0
          ? `${strong.map((c) => (isJoker(c) ? "조커" : `마이티인 ${cardLabel(c)}`)).join("·")}가 있어서 마이티·조커는 ${strong.length}장이에요`
          : `마이티인 ${cardLabel(mighty)}도 조커도 내 패에 없어서 마이티·조커는 0장이에요`,
        `${high.map(cardLabel).join("·")}는 기루다 장수에 이미 들어 있으니`,
      ];
    }
    case "bids":
      return [
        `남이 ${asked.bid}를 불렀으니 나는 ${Math.min(...bidsAfter(asked.bid))}부터예요`,
        `내 범위는 ${asked.range[1]}까지라서 부를 수 있는 숫자는 ${engineAnswer(asked)}뿐`,
      ];
  }
}
const strongOf = (kiruda: Kiruda, c: Card) =>
  isJoker(c) || c === mightyOf(RULES, kiruda);

describe("풀이", () => {
  it.each(EACH)("%s: 풀이의 카드와 셈은 엔진으로 센 것과 같다", (_n, q) => {
    for (const need of explainNeeds(q.data.asked))
      expect(q.step.explain).toContain(need);
  });
});

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  const orders = lessonQuizOrders(LESSONS).get(BID_COUNT_LESSON_ID) ?? [];
  const problems = STEPS.flatMap((step, i) => {
    const order = orders[i];
    return step.kind === "quiz" && order
      ? [
          {
            options: order.map((o) => step.options[o] as string),
            answer: order.indexOf(step.answer),
          },
        ]
      : [];
  });

  it("보기 글·수·자리로 고르거나 빼는 풀이와 정답 쏠림이 기준 안이다", () => {
    expect(problems).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("차례 있는 보기에서 「가장 큰 수」 같은 순위로 3분의 2를 맞히지 못한다", () => {
    const ordered = QUIZZES.filter((q) => q.step.ordered).map((q) => ({
      rank: q.step.answer,
      count: q.step.options.length,
    }));
    expect(ordered.length).toBeGreaterThan(5);
    for (const { name, hits } of rankShortcutHits(ordered))
      expect(hits, name).toBeLessThan(ordered.length * (2 / 3));
  });

  it("칸 찾기: 다른 보기와 조각이 많이 겹치는 보기나 마이티·조커 장수의 순위로 3분의 2를 맞히지 못한다", () => {
    const cells = QUIZZES.filter((q) => q.data.asked.kind === "cell").map(
      ({ step }) => ({ options: step.options, answer: step.answer }),
    );
    /** 점수가 가장 높은 보기 가운데 아무거나 고를 때 맞힐 확률 */
    const chance = (score: (o: string, all: string[]) => number) =>
      cells.reduce((sum, { options, answer }) => {
        const scores = options.map((o) => score(o, options));
        const best = Math.max(...scores);
        return scores[answer] === best
          ? sum + 1 / scores.filter((x) => x === best).length
          : sum;
      }, 0);
    const shared = (o: string, all: string[]) =>
      o
        .split(", ")
        .reduce((n, part) => n + all.filter((x) => x.includes(part)).length, 0);
    const strong = (o: string) => Number(/(\d)장$/.exec(o)?.[1]);
    const limit = cells.length * (2 / 3) - 1e-9;
    expect(chance(shared), "겹치는 조각").toBeLessThan(limit);
    expect(chance(strong), "마이티·조커가 가장 많은 보기").toBeLessThan(limit);
    expect(
      chance((o) => -strong(o)),
      "마이티·조커가 가장 적은 보기",
    ).toBeLessThan(limit);
    for (const n of [0, 1, 2])
      expect(
        chance((o) => (strong(o) === n ? 1 : 0)),
        `늘 ${n}장`,
      ).toBeLessThan(limit);
  });

  it("칸 찾기: 기루다 장수도 세어야 풀리는 문제가 둘 이상이고, 답의 기루다 장수가 모두 같지는 않다", () => {
    const row = (o: string) => o.split(", ")[0] as string;
    const cells = QUIZZES.filter((q) => q.data.asked.kind === "cell").map(
      ({ step }) => ({
        answer: row(step.options[step.answer] as string),
        rows: new Set(step.options.map(row)).size,
      }),
    );
    expect(cells.filter((c) => c.rows > 1).length).toBeGreaterThanOrEqual(2);
    expect(new Set(cells.map((c) => c.answer)).size).toBeGreaterThan(1);
  });
});

describe("설명의 수", () => {
  const texts = (title: string) => {
    const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
    if (step?.kind !== "explain") throw new Error(`없는 쪽: ${title}`);
    return step.body.join("\n").replaceAll("**", "");
  };
  const E = BID_EXAMPLES;
  const s = (suit: Suit) => cardLabel(`${suit}A` as Card).slice(0, 1);
  const held = (h: readonly Card[], suit: Suit) =>
    h.filter((c) => suitOf(c) === suit);
  /** 가장 많은 무늬 */
  const longest = (h: readonly Card[]) =>
    SUITS.reduce((a, b) => (held(h, b).length > held(h, a).length ? b : a));
  const has = (title: string, ...facts: string[]) => {
    for (const fact of facts) expect(texts(title)).toContain(fact);
  };

  it("공약: 야당이 가져가도 되는 장수가 엔진 정산과 같다", () => {
    const most = (goal: number) =>
      engineAnswer({ kind: "room", goal, side: "max" });
    has(
      "공약은 몇 장을 내줘도 되는지예요",
      `점수 카드는 모두 ${countPoints(fullDeck())}장이에요`,
      `공약이 13이면 ${most(13)}, 16이면 ${most(16)}까지`,
    );
  });

  it("마이티: 무늬마다 마이티가 무엇인지, 설명 패의 장수와 센 카드가 엔진과 같다", () => {
    const usual = (["H", "D", "C", "S"] as const).filter(
      (k) => mightyOf(RULES, k) === "SA",
    );
    const mine = longest(E.mighty);
    const other = "H";
    expect(strongIn(E.mighty, mine)).toEqual([]);
    expect(strongIn(E.mighty, other)).toEqual(["SA"]);
    has(
      "기루다를 고르면 마이티도 정해져요",
      `기루다가 ${usual.map(s).join("·")}면 마이티는 ♠A예요. 기루다가 ♠면 마이티는 ${cardLabel(mightyOf(RULES, "S"))}예요.`,
      `이 패는 ${s(mine)}가 ${held(E.mighty, mine).length}장으로 가장 많아요. 그런데 기루다를 ${s(mine)}로 하면 ${s(mine)}A는 가장 높은 기루다가 되고, 마이티인 ${cardLabel(mightyOf(RULES, mine))}는 내 패에 없어요. 기루다를 ${s(other)}로 하면 ${held(E.mighty, other).length}장이지만 ${cardLabel(mightyOf(RULES, other))}가 마이티예요.`,
      `장수가 더 많은 ${s(mine)}로 해요. 이때 기루다는 ${held(E.mighty, mine).length}장이고, 마이티와 조커는 내 패에 없다고 세요.`,
    );
  });

  it("기루다 A: 이길 수 있는 카드가 엔진과 같다", () => {
    const k = longest(E.ace);
    const ace = `${k}A` as Card;
    // 「기루다 A보다 센 카드는 마이티와 조커뿐」
    expect(beaters([ace], k, ace).sort()).toEqual(["JK", "SA"]);
    expect(beaters(E.ace, k, ace)).toEqual([mightyOf(RULES, k)]);
    has(
      "기루다 A를 이길 수 있는 카드",
      `이 패로 기루다를 ${s(k)}로 하고 ${s(k)}A를 선으로 내 볼게요. 기루다 A보다 센 카드는 마이티와 조커뿐이에요.`,
      `이 패에는 조커가 있어서 ${s(k)}A를 이길 수 있는 카드는 마이티 1장이에요.`,
    );
  });

  it("이어진 카드: 빠진 카드와 이길 수 있는 카드가 엔진과 같다", () => {
    const k = longest(E.run);
    const high = held(E.run, k).filter((c) => /[AKQJ]$/.test(c));
    const last = high.at(-1) as Card;
    const gap = beaters(E.run, k, last).filter((c) => suitOf(c) === k);
    expect(high).toHaveLength(3);
    expect(gap).toHaveLength(1);
    expect(beaters(E.run, k, high[1] as Card).sort()).toEqual(["JK", "SA"]);
    const missing = cardLabel(gap[0] as Card);
    has(
      "이어진 K와 Q도 A만큼 세요",
      `이 패는 기루다 ${s(k)}가 ${high.map((c) => c.slice(1)).join("·")}예요. 사이의 ${missing}가 내 패에 없어서 ${cardLabel(last)}는 ${missing}에도 져요. ${cardLabel(last)}를 선으로 내면 ${missing} 1장, 마이티·조커 2장이라 모두 ${beaters(E.run, k, last).length}장이에요.`,
    );
  });

  it("기루다 밖 A: 기루다 장수와 이길 수 있는 카드가 엔진과 같다", () => {
    const k = longest(E.side);
    const ace = E.side.find((c) => c.endsWith("A") && suitOf(c) !== k) as Card;
    const all = beaters(E.side, k, ace);
    const lead = s(suitOf(ace) as Suit);
    has(
      "기루다가 아닌 무늬의 A",
      `이 패로 기루다를 ${s(k)}로 하고 ${cardLabel(ace)}를 선으로 내 볼게요. 기루다는 ${held(fullDeck(), k).length}장인데 내 패에 ${held(E.side, k).length}장이 있어요.`,
      `내 패에 없는 기루다 ${held(all, k).length}장, 마이티·조커 2장이라 모두 ${all.length}장이에요.`,
      `${lead}가 손에 있는 사람은 ${lead}를 따라 내야 해서 기루다를 낼 수 없어요. ${lead}가 없는 사람만`,
    );
  });

  it("프렌드: 마이티를 프렌드로 부르면 야당에게 남는 것은 조커뿐이다", () => {
    const k = longest(E.friend);
    const all = beaters(E.friend, k, `${k}A` as Card);
    expect(all.filter((c) => c !== mightyOf(RULES, k))).toEqual(["JK"]);
    const lesson = LESSONS.findIndex((l) => l.id === "friend") + 1;
    has(
      "없는 카드는 프렌드로 불러요",
      `이 패로 기루다를 ${s(k)}로 하면 ${s(k)}A를 이길 수 있는 카드는 마이티와 조커 ${all.length}장이에요.`,
      `${lesson}단원에서 배운 정석`,
    );
  });

  it("노기루다에서 다른 무늬의 A를 이길 수 있는 카드는 마이티와 조커뿐이다", () => {
    for (const x of SUITS.filter((x) => x !== "S")) {
      const ace = `${x}A` as Card;
      expect(beaters([ace], "NT", ace).sort()).toEqual(["JK", "SA"]);
    }
    expect(RULES.doubleForNoKiruda).toBe(true);
    has(
      "노기루다를 걸 만한 패",
      "이기면 돈이 2배지만",
      `마이티와 조커에만 져요. 마이티는 ${cardLabel(mightyOf(RULES, "NT"))}예요.`,
    );
  });

  it("간 칠 자리: 무늬마다 몇 번째부터 간을 칠 수 있는지 엔진과 같다", () => {
    const k = longest(E.seats);
    const at = (n: number) =>
      SUITS.filter((x) => x !== k && firstRuff(E.seats, k, x) === n);
    const [none] = at(1);
    const [one] = at(2);
    const long = SUITS.find((x) => x !== k && x !== none && x !== one) as Suit;
    const kitty = fullDeck().length - 5 * 10;
    has(
      "간 칠 자리",
      `이 패로 기루다를 ${s(k)}로 하면 ${s(none as Suit)}는 없고 ${s(one as Suit)}는 1장이에요. ${s(none as Suit)}는 처음 나올 때부터, ${s(one as Suit)}는 두 번째로 나올 때부터 간을 칠 수 있어요. ${s(long)}는 ${held(E.seats, long).length}장이라`,
      `바닥 카드 ${kitty}장을 받고 ${kitty}장을 묻으면서`,
    );
    has("두 숫자로 평균 득점 찾기", `바닥 카드 ${kitty}장과 프렌드의 몫`);
  });

  it("끝까지 어림하는 패: 세는 것마다 엔진과 같다", () => {
    const h = E.whole;
    const k = longest(h);
    const mighty = mightyOf(RULES, k);
    expect(h).toContain("JK");
    expect(h).not.toContain(mighty);
    expect(beaters(h, k, `${k}A` as Card)).toEqual([mighty]);
    expect(beaters(h, k, `${k}K` as Card)).toEqual([mighty]);
    const ace = h.find((c) => c.endsWith("A") && suitOf(c) !== k) as Card;
    const none = SUITS.find((x) => firstRuff(h, k, x) === 1 && x !== k) as Suit;
    has(
      "패 하나를 처음부터 끝까지 어림하기",
      `가장 많은 무늬는 ${held(h, k).length}장인 ${s(k)}예요. 기루다를 ${s(k)}로 하면 마이티는 ${cardLabel(mighty)}이고 내 패에 없어요. 조커는 있어요.`,
      `${s(k)}A를 이길 수 있는 카드는 마이티 1장이고, 이어진 ${s(k)}K도 같아요.`,
      `${cardLabel(ace)}는 내 패에 없는 기루다 ${held(beaters(h, k, ace), k).length}장에도 져요.`,
      `간 칠 자리: ${s(none)}가 없어서 ${s(none)}가 나오면`,
      `표의 칸: ${engineAnswer({ kind: "cell", hand: h, kiruda: k })}이에요.`,
    );
  });

  it("부르기: 처음 부를 수 있는 숫자와 앞사람 다음에 부를 수 있는 숫자가 엔진과 같다", () => {
    const { state } = createMatch({ rules: RULES, seed: 1 });
    const lowest = (s: typeof state) => {
      const { decision } = viewOf(s, s.round.turn as number);
      if (decision?.kind !== "election") throw new Error("선거가 아니다");
      return Math.min(...decision.bids.map((b) => b.score));
    };
    const first = lowest(state);
    const goal = { kiruda: "S", score: 16 } as const;
    const bid = step(state, state.round.turn as number, { type: "bid", goal });
    if (!bid.ok) throw new Error(bid.error);
    has(
      "정리: 공약을 부르기 전에",
      `아무도 부르지 않았으면 ${first}부터, 누가 불렀으면 그보다 1만 크게`,
      `남이 ♠${goal.score}을 불렀는데 내 범위가 ${goal.score}까지라면, ${lowest(bid.state)}부터 부를 수 있으니 포기해요.`,
    );
  });
});

describe("득점 표", () => {
  it("기록은 지금 소스 지문으로 만든 것이다(다르면 bench를 GROUP=a·b와 UPDATE=1로 다시 돌린다)", () => {
    expect(bidCellsSourceCount()).toBeGreaterThan(30);
    for (const record of [RECORD_A, RECORD_B]) {
      expect(record.source).toBe(bidCellsSourceHash());
      expect(record.rounds).toBe(BID_CELLS.rounds);
    }
  });

  it("화면이 쓰는 득점 분포는 판마다 남긴 기록을 센 것이고, 판의 패는 그 칸의 패다", () => {
    for (const [cells, rounds] of [
      [RECORD_A, ROUNDS_A],
      [RECORD_B, ROUNDS_B],
    ] as const) {
      const record = rounds as unknown as BidRounds & { source: string };
      expect(record.source).toBe(cells.source);
      expect(summarize(record)).toEqual({
        cells: cells.cells,
        higher: cells.higher,
      });
      for (const [key, list] of Object.entries(record.rounds))
        for (const [seed] of list.slice(0, 20))
          expect(dealtHand(seed).key, `씨앗 ${seed}`).toBe(key);
    }
  });

  describe("같은 칸 안에서 나눠 보기", () => {
    /** 판마다 득점에서 그 칸의 평균을 뺀 값과 부른 사람의 패 */
    const rounds = [ROUNDS_A, ROUNDS_B].map((record) =>
      Object.entries((record as unknown as BidRounds).rounds).flatMap(
        ([key, list]) => {
          const [row, strong] = key.split("/") as [LengthRow, string];
          const { average } = cellAt(row, Number(strong));
          return list.map(([seed, points]) => {
            const { hand, kiruda } = dealtHand(seed);
            return {
              key,
              hand,
              kiruda,
              points,
              over: points - average,
              ace: hand.includes(`${kiruda}A` as Card),
              sideAce: SUITS.some((s) => {
                const card = `${s}A` as Card;
                return (
                  s !== kiruda &&
                  card !== mightyOf(RULES, kiruda) &&
                  hand.includes(card)
                );
              }),
              held: countPoints(hand),
              empty: SUITS.some(
                (s) => s !== kiruda && !hand.some((c) => suitOf(c) === s),
              ),
            };
          });
        },
      ),
    );
    type Round = (typeof rounds)[number][number];
    const summary = (values: number[]) => {
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const square = values.reduce((a, v) => a + (v - mean) ** 2, 0);
      return { mean, vary: square / (values.length - 1) / values.length };
    };
    /** 칸마다 두 무리의 평균 차를 구해, 믿을 만한 칸일수록 무겁게(오차 제곱의 역수) 모은다 */
    const gap = (
      all: Round[],
      yes: (r: Round) => boolean,
      no: (r: Round) => boolean,
    ) => {
      let weight = 0;
      let sum = 0;
      for (const key of new Set(all.map((r) => r.key))) {
        const of = (is: (r: Round) => boolean) =>
          all.filter((r) => r.key === key && is(r)).map((r) => r.points);
        const [a, b] = [of(yes), of(no)];
        // 몇 판뿐이면 흩어짐을 믿을 수 없다
        if (a.length < 8 || b.length < 8) continue;
        const [x, y] = [summary(a), summary(b)];
        const w = 1 / (x.vary + y.vary);
        weight += w;
        sum += w * (x.mean - y.mean);
      }
      return { mean: sum / weight, error: 1 / Math.sqrt(weight) };
    };
    const MANY = 5;
    const FEW = 3;
    const many = (r: Round) => r.held >= MANY;
    const few = (r: Round) => r.held <= FEW;

    const bodyOf = (title: string) => {
      const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
      if (step?.kind !== "explain") throw new Error(`없는 쪽: ${title}`);
      return step.body.join("\n").replaceAll("**", "");
    };
    const ADVICE = bodyOf("큰 수까지 갈 패, 작은 수에서 멈출 패");

    it("글이 나누는 점수 카드 장수는 잰 것과 같다", () => {
      expect(ADVICE).toContain(
        `좋은 패는 기루다 A가 있고 점수 카드도 ${MANY}장 이상인 패예요`,
      );
      expect(ADVICE).toContain(
        `나쁜 패는 기루다 A가 없고 점수 카드도 ${FEW}장 이하인 패예요`,
      );
    });

    // 글은 둘을 묶은 좋은 패·나쁜 패의 장수만 쓴다. 하나씩 잰 장수는 docs/60 초급 1의 표에 있다
    it.each([
      ["기루다 A", 1.2, (r: Round) => r.ace, (r: Round) => !r.ace],
      ["다른 무늬의 A", 1.4, (r: Round) => r.sideAce, (r: Round) => !r.sideAce],
      ["점수 카드", 1.3, many, few],
    ] as const)(
      "%s: 두 묶음에서 따로 재도 표준 오차의 세 배 넘게 더 가져온다",
      (_name, sheets, yes, no) => {
        for (const group of rounds) {
          const { mean, error } = gap(group, yes, no);
          expect(mean).toBeGreaterThan(3 * error);
        }
        expect(gap(rounds.flat(), yes, no).mean.toFixed(1)).toBe(`${sheets}`);
      },
    );

    it("둘 다 좋은 패와 둘 다 아닌 패가 칸의 평균과 다른 장수가 글과 같다", () => {
      const over = (is: (r: Round) => boolean) =>
        summary(
          rounds
            .flat()
            .filter(is)
            .map((r) => r.over),
        ).mean;
      expect(over((r) => r.ace && many(r)).toFixed(1)).toBe(`${WITHIN.good}`);
      expect((-over((r) => !r.ace && few(r))).toFixed(1)).toBe(`${WITHIN.bad}`);
    });

    const good = (r: Round) => r.ace && many(r);
    const bad = (r: Round) => !r.ace && few(r);
    /** 그 칸들의 패 가운데 공약에 못 미친 비율 */
    const loses = (all: Round[], goal: number) =>
      all.filter((r) => r.points < goal).length / all.length;
    const inCell = (key: string, is: (r: Round) => boolean) =>
      rounds.flat().filter((r) => r.key === key && is(r));
    const keyOf = (c: (typeof CELLS)[number][number]) => `${c.row}/${c.strong}`;

    it("숫자가 둘인 칸마다 좋은 패는 큰 수를, 나쁜 패는 작은 수를 불러도 열 판에 서너 판보다 많이 지지 않고, 큰 수에서는 나쁜 패가 더 진다", () => {
      const two = CELLS.flat().flatMap((c) => {
        const range = rangeOf(c);
        return range && range[0] < range[1] ? [{ key: keyOf(c), range }] : [];
      });
      expect(two.length).toBeGreaterThan(3);
      for (const { key, range } of two) {
        const [low, high] = range;
        expect(loses(inCell(key, good), high), key).toBeLessThan(0.4);
        expect(loses(inCell(key, bad), low), key).toBeLessThan(0.4);
        expect(loses(inCell(key, bad), high), key).toBeGreaterThan(
          loses(inCell(key, good), high) + 0.1,
        );
      }
      const [goodLine, badLine] = ["좋은 패는", "나쁜 패는"].map((start) =>
        ADVICE.split("\n").find((line) => line.startsWith(start)),
      );
      expect(goodLine).toContain("큰 수까지 따라 올라갈 만해요");
      expect(badLine).toContain("작은 수까지만 따라 올라가요");
      expect(ADVICE).toContain("이렇게 가르는 것은 숫자가 둘인 칸에서만이에요");
      expect(bodyOf("정리: 공약을 부르기 전에")).toContain(
        "숫자가 둘이면 좋은 패는 큰 수까지, 나쁜 패는 작은 수까지 가요. 「포기」 칸과 「13」만 적힌 칸의 나쁜 패는 포기해요.",
      );
    });

    it("「13」만 적힌 칸의 나쁜 패는 두 묶음 모두 13에 두 판에 한 판꼴로 못 미친다", () => {
      const keys = CELLS.flat()
        .filter((c) => rangeText(c) === "13")
        .map(keyOf);
      for (const group of rounds) {
        const lost = loses(
          group.filter((r) => keys.includes(r.key) && bad(r)),
          13,
        );
        expect(Math.round(lost * 10)).toBe(5);
      }
      expect(ADVICE).toContain(
        "「13」만 적힌 칸의 나쁜 패는 13을 불러도 두 판에 한 판꼴로 져서 포기하는 쪽이에요",
      );
    });

    it("「포기」 칸의 좋은 패는 13을 뚜렷하게 넘지 않아 글에서 따로 말하지 않는다", () => {
      const keys = CELLS.flat()
        .filter((c) => rangeText(c) === "포기")
        .map(keyOf);
      const { mean, vary } = summary(
        rounds
          .flat()
          .filter((r) => keys.includes(r.key) && good(r))
          .map((r) => r.points),
      );
      expect(mean - 13).toBeLessThan(3 * Math.sqrt(vary));
    });

    it("가장 많은 무늬가 여럿이면 마이티가 있게 되는 무늬, 그것도 같으면 대체로 점수 카드가 많은 무늬로 쟀다", () => {
      const most = (suits: Suit[], of: (s: Suit) => number) => {
        const top = Math.max(...suits.map(of));
        return suits.filter((s) => of(s) === top);
      };
      const picks = { strong: [] as boolean[], points: [] as boolean[] };
      for (const { hand, kiruda } of rounds.flat()) {
        const held = (s: Suit) =>
          hand.filter((c) => c !== mightyOf(RULES, s) && suitOf(c) === s);
        const longest = most([...SUITS], (s) => held(s).length);
        const strong = most(longest, (s) => strongIn(hand, s).length);
        if (strong.length < longest.length)
          picks.strong.push(strong.includes(kiruda));
        const points = most(strong, (s) => countPoints(held(s)));
        if (strong.length === longest.length && points.length < strong.length)
          picks.points.push(points.includes(kiruda));
      }
      const share = (x: boolean[]) => x.filter(Boolean).length / x.length;
      expect(picks.strong.length).toBeGreaterThan(300);
      expect(share(picks.strong)).toBeGreaterThan(0.99);
      expect(picks.points.length).toBeGreaterThan(300);
      expect(share(picks.points)).toBeGreaterThan(0.8);
      expect(bodyOf("두 숫자로 평균 득점 찾기")).toContain(
        "마이티가 내 패에 있게 되는 무늬를 골라요. 그것도 같으면 점수 카드가 많은 무늬를 골라요",
      );
    });

    it("표의 한계: 다른 사람은 모두 포기한 판이고, 큰 수는 열 판에 예닐곱 판 이기는 데까지다", () => {
      for (const c of CELLS.flat()) {
        const range = rangeOf(c);
        if (range)
          expect([6, 7]).toContain(
            Math.round(winShare(c.points, range[1]) * 10),
          );
      }
      const limits = bodyOf("범위는 부르기를 멈출 기준이에요");
      expect(limits).toContain("표는 남이 모두 포기한 판만 잰 것이에요");
      expect(limits).toContain("열 판 가운데 예닐곱 판은 이기는 데까지만");
    });

    it("빈 무늬가 있는 패와 없는 패는 뚜렷하게 다르지 않다(차이가 표준 오차의 세 배 안이고 반 장이 안 된다)", () => {
      const { mean, error } = gap(
        rounds.flat(),
        (r) => r.empty,
        (r) => !r.empty,
      );
      expect(Math.abs(mean)).toBeLessThan(3 * error);
      expect(Math.abs(mean) + 2 * error).toBeLessThan(0.5);
    });
  });

  it("칸마다 두 묶음이 같은 수의 판을 두었고, 다른 패로 재도 평균이 같다(차이가 표준 오차의 세 배 안)", () => {
    for (const cell of CELLS.flat()) {
      const [a, b] = cell.groups.map(statsOf) as [
        ReturnType<typeof statsOf>,
        ReturnType<typeof statsOf>,
      ];
      expect([a.rounds, b.rounds]).toEqual([
        BID_CELLS.rounds,
        BID_CELLS.rounds,
      ]);
      expect(
        Math.abs(a.average - b.average),
        `${cell.row}/${cell.strong}`,
      ).toBeLessThan(3 * Math.hypot(a.error, b.error));
    }
  });

  it("이웃한 칸의 평균은 표준 오차의 세 배 넘게 다르다", () => {
    const far = (
      x: (typeof CELLS)[number][number],
      y: (typeof CELLS)[number][number],
    ) =>
      expect(
        y.average - x.average,
        `${x.row}/${x.strong} → ${y.row}/${y.strong}`,
      ).toBeGreaterThan(3 * Math.hypot(x.error, y.error));
    CELLS.forEach((row, r) => {
      row.forEach((cell, c) => {
        const right = row[c + 1];
        const below = CELLS[r + 1]?.[c];
        if (right) far(cell, right);
        if (below) far(cell, below);
      });
    });
  });

  it("「넷 중 셋」은 그 장수 이상이 75% 이상이고 한 장 더는 75%가 안 된다", () => {
    for (const { points, safe } of CELLS.flat()) {
      expect(winShare(points, safe)).toBeGreaterThanOrEqual(0.75);
      expect(winShare(points, safe + 1)).toBeLessThan(0.75);
    }
  });
});

describe("표를 풀어 쓴 글", () => {
  const cells = CELLS.flat();
  const table = (title: string) => {
    const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
    if (step?.kind !== "explain" || !step.table) throw new Error(title);
    return step.table.rows.flatMap((r) => r.slice(1));
  };
  const range = table("칸마다 부를 만한 범위");
  const bodies = STEPS.flatMap((s) =>
    s.kind === "explain" ? s.body : [],
  ).join("\n");

  it("평균 표는 기록의 평균을 소수 첫째 자리로 적는다", () => {
    expect(table("두 숫자로 평균 득점 찾기")).toEqual(
      cells.map(({ groups: [a, b] }) => {
        const n = [...a, ...b].reduce((x, y) => x + y, 0);
        const sum = [...a, ...b].reduce((s, c, i) => s + c * (i % 21), 0);
        return `${(sum / n).toFixed(1)}장`;
      }),
    );
  });

  it("득점은 평균에서 3장쯤 흩어지고, 부를 만한 칸에서 평균(내림)만큼 부르면 열 판에 서너 판 진다", () => {
    for (const { spread, points, average } of cells) {
      expect(spread).toBeGreaterThan(2);
      expect(spread).toBeLessThan(4);
      if (average < 13) continue;
      const loses = 1 - winShare(points, Math.floor(average));
      expect([3, 4]).toContain(Math.round(loses * 10));
    }
    const mean = cells.reduce((s, { spread }) => s + spread, 0) / cells.length;
    expect(bodies).toContain(`위아래로 ${Math.round(mean)}장쯤 흩어져요`);
  });

  it("범위는 「넷 중 셋」 장수(13부터)에서 평균까지고, 「13」과 「포기」 칸의 지는 비율은 글과 같다", () => {
    cells.forEach(({ points, average }, i) => {
      const text = range[i] as string;
      const at13 = 1 - winShare(points, 13);
      if (text === "포기") {
        expect(average).toBeLessThan(13);
        // 「두 판에 한 판꼴이나 그보다 자주」
        expect(Math.round(at13 * 10)).toBeGreaterThanOrEqual(5);
        return;
      }
      const [from, to] = text.split("~").map(Number) as [number, number?];
      expect(to ?? from).toBe(Math.floor(average));
      if (text === "13") expect([3, 4]).toContain(Math.round(at13 * 10));
      else expect(winShare(points, from)).toBeGreaterThanOrEqual(0.75);
    });
    expect(bodies).toContain(
      `「포기」는 평균이 ${RULES.minGoal}장에 못 미치는 칸이에요. ${RULES.minGoal}을 불러도`,
    );
    expect(range).toContain("포기");
    expect(range).toContain("13");
  });

  it("범위 읽기 문제의 범위는 표에 있는 범위다", () => {
    const asked = QUIZZES.flatMap(({ data: { asked } }) =>
      asked.kind === "bids" ? [asked.range.join("~")] : [],
    );
    expect(asked).toHaveLength(1);
    expect(range).toContain(asked[0]);
  });

  it("보기로 든 칸(기루다 5장, 마이티·조커 1장)의 숫자가 기록과 같다", () => {
    const { points, average } = cellAt("5", 1);
    const all = points.reduce((a, b) => a + b, 0);
    const higher = [ROUNDS_A, ROUNDS_B].flatMap((r) => r.higher);
    const lost = higher.filter((p) => p < HIGHER.goal).length;
    expect(HIGHER.cell).toBe("5/1");
    const body = STEPS.flatMap((s) =>
      s.kind === "explain" ? s.body : [],
    ).join("\n");
    expect(body).toContain(
      `기루다 5장에 마이티·조커 1장인 칸에서 공약을 ${HIGHER.goal}로 두고 ${higher.length}판을 따로 재니, 100판 가운데 ${Math.round((lost / higher.length) * 100)}판꼴로 졌어요.`,
    );
    expect(body).toContain(`평균은 ${average.toFixed(1)}장이에요.`);
    expect(body).toContain(`**부를 만한 범위**: 표에서 ${range[7]}예요.`);
    expect(body).toContain(`칸마다 ${all}판씩`);
  });
});

describe("글", () => {
  it("설명은 한 쪽에 다섯 문단을 넘지 않는다", () => {
    for (const step of STEPS)
      if (step.kind === "explain")
        expect(step.body.length, step.title).toBeLessThanOrEqual(5);
  });

  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    // 단원 요약은 목록의 이름표라 문장이 아니다
    expect(toneProblems(lessonTexts([LESSON]).slice(1))).toEqual([]);
  });
});
