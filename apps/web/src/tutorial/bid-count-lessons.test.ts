// 마이티 초급 1 「공약 어림하기」(bid-count-lessons.ts). 정답은 단원 셈(bid-count-quiz.ts)을 쓰지 않고 엔진으로 다시 구한다: 선으로 낸
// 카드를 남은 카드마다 붙여 누가 이기는지 보고, 낼 수 있는지는 `playableCards`, 이기는 장수는 `scoreRound`로 센다. 득점 표는 bench
// 기록의 소스 지문·두 묶음이 같은지·이웃 칸이 정말 다른지를 보고, 글에 적은 수를 기록에서 다시 센다.
import {
  type Card,
  fullDeck,
  isJoker,
  type Kiruda,
  mightyOf,
  playableCards,
  presetRules,
  SUITS,
  type Suit,
  scoreRound,
  suitOf,
  trickWinnerIndex,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import RECORD_A from "./bid-cells-a.json";
import RECORD_B from "./bid-cells-b.json";
import {
  bidCellsSourceCount,
  bidCellsSourceHash,
} from "./bid-cells-hash-suite";
import { BID_CELLS } from "./bid-cells-suite";
import {
  BID_COUNT_LESSON_ID,
  BID_EXAMPLES,
  BID_PROBLEMS,
  BID_STEP_DATA,
} from "./bid-count-lessons";
import {
  BID_CONCEPTS,
  BID_WRONG,
  type BidAsked,
  bidAnswer,
  without,
} from "./bid-count-quiz";
import { CELLS, statsOf, winShare } from "./bid-table";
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
      const row = n >= 6 ? "6장 이상" : n === 5 ? "5장" : "3~4장";
      return `기루다 ${row}, 센 카드 ${strongIn(asked.hand, asked.kiruda).length}장`;
    }
  }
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
        `20 − ${asked.goal} = ${spare}장까지`,
        `${spare + 1}장을 가져가`,
        ...(asked.side === "max"
          ? [`여당은 ${asked.goal - 1}장이라 져요`]
          : []),
      ];
    }
    case "strong":
      return [
        `마이티는 ${cardLabel(mightyOf(RULES, asked.kiruda))}예요`,
        `마이티와 조커는 ${engineAnswer(asked)}예요`,
      ];
    case "holds":
      return asked.suits.flatMap((s) => {
        const m = mightyOf(RULES, s);
        const name = cardLabel(m);
        return asked.hand.includes(m)
          ? [`마이티는 ${name}이고, 내 패에 있어요`]
          : [`마이티는 ${name}로 바뀌는데 내 패에 ${name}가 없어요`];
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
        ...(ruffs > 0 ? [`내 패에 없는 기루다 ${ruffs}장`] : []),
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
      const at = (n: number) =>
        SUITS.filter(
          (s) => s !== asked.kiruda && hold(asked.hand, s, "JK").length === n,
        ).map((s) => cardLabel(`${s}A` as Card)[0]);
      return [
        `${at(0).join("·")}는 한 장도 없고 ${at(1).join("·")}는 한 장뿐이라 모두 ${engineAnswer(asked)}예요`,
        `${at(2).join("·")}는 2장이라`,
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
      const strong = strongIn(hand, kiruda);
      const n = hold(hand, kiruda, mightyOf(RULES, kiruda)).length;
      return [
        `${cardLabel(`${kiruda}A` as Card)[0]}는 ${n}장이고`,
        `${strong.map((c) => (isJoker(c) ? "조커" : `마이티인 ${cardLabel(c)}`)).join("·")} ${strong.length}장이에요`,
      ];
    }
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
});

describe("설명의 수", () => {
  const texts = (title: string) => {
    const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
    if (step?.kind !== "explain") throw new Error(`없는 쪽: ${title}`);
    return step.body.join("\n");
  };
  const E = BID_EXAMPLES;

  it("설명 패에서 이길 수 있는 카드 수가 엔진과 같다", () => {
    expect(beaters(E.ace, "H", "HA")).toHaveLength(2);
    expect(texts("기루다 A를 이길 수 있는 카드")).toContain(
      "마이티·조커 2장이에요.",
    );
    // 「이 패에 마이티가 있었다면 조커 1장만 남아요」: 가장 낮은 ♠ 대신 ♠A를 쥔 패
    const withMighty = E.ace.map((c) => (c === "SQ" ? "SA" : c)) as Card[];
    expect(beaters(withMighty, "H", "HA")).toEqual(["JK"]);

    expect(beaters(E.run, "C", "CJ").sort()).toEqual(["CQ", "JK", "SA"]);
    expect(beaters(E.run, "C", "CK")).toHaveLength(2);
    expect(texts("이어진 K와 Q도 A만큼 세요")).toContain("모두 3장이에요.");

    expect(beaters(E.side, "S", "HA")).toHaveLength(10);
    expect(texts("기루다가 아닌 무늬의 A")).toContain(
      "내 패에 없는 기루다 8장, 마이티·조커 2장이라 모두 10장이에요.",
    );
    expect(beaters(E.friend, "H", "HA")).toHaveLength(2);
  });

  it("노기루다에서 다른 무늬의 A를 이길 수 있는 카드는 마이티와 조커뿐이다", () => {
    for (const s of SUITS.filter((x) => x !== "S")) {
      const ace = `${s}A` as Card;
      expect(beaters([ace], "NT", ace).sort()).toEqual(["JK", "SA"]);
    }
  });

  it("간 칠 자리 설명: ♣는 첫 번째, ♠는 두 번째부터 간을 칠 수 있다", () => {
    expect(firstRuff(E.seats, "H", "C")).toBe(1);
    expect(firstRuff(E.seats, "H", "S")).toBe(2);
    expect(firstRuff(E.seats, "H", "D")).toBe(5);
  });

  it("마이티 설명: 기루다가 ♠면 이 패에 마이티가 없고 ♥면 있다", () => {
    expect(strongIn(E.mighty, "S")).toEqual([]);
    expect(strongIn(E.mighty, "H")).toEqual(["SA"]);
    expect(E.mighty.filter((c) => suitOf(c) === "S")).toHaveLength(5);
    expect(E.mighty.filter((c) => suitOf(c) === "H")).toHaveLength(4);
  });

  it("끝까지 어림하는 패: 마이티만 ♥A·♥K를 이기고, 표의 칸은 기루다 5장·센 카드 1장이다", () => {
    expect(beaters(E.whole, "H", "HA")).toEqual(["SA"]);
    expect(beaters(E.whole, "H", "HK")).toEqual(["SA"]);
    expect(
      beaters(E.whole, "H", "DA").filter((c) => suitOf(c) === "H"),
    ).toHaveLength(8);
    expect(texts("패 하나를 처음부터 끝까지 어림하기")).toContain(
      "내 패에 없는 기루다 8장에도 져요.",
    );
    expect(engineAnswer({ kind: "cell", hand: E.whole, kiruda: "H" })).toBe(
      "기루다 5장, 센 카드 1장",
    );
    expect(firstRuff(E.whole, "H", "C")).toBe(1);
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
