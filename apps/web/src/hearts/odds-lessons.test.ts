// 하트 중급 3 「♠Q와 남은 카드의 확률」(odds-lessons.ts). 정답은 단원의 셈을 믿지 않고, 엔진 규칙으로 될 수 있는 판을 모두 세어 구한
// 확률과 견준다. 문제마다 가르치는 개념 하나만 모르는 셈은 틀리고 다른 개념만 모르는 셈은 맞히는지, 겉모습 지름길과 설명 글 속 수도 본다.
import { step as play, QUEEN_OF_SPADES, viewOf } from "@game/hearts-engine";
import { type Card, rankPower, type Suit, suitOf } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";
import { lessonQuizOrders } from "@/tutorial/answer-slots";
import {
  asideGroups,
  asideShortcutFaults,
} from "@/tutorial/aside-shortcuts-suite";
import { odds, oddsValue, splitShape, times } from "@/tutorial/card-odds";
import { countDeals, type Found } from "@/tutorial/count-deals-suite";
import {
  neighborGuessFaults,
  repeatedAnswers,
} from "@/tutorial/neighbor-answers-suite";
import {
  about,
  nearestGap,
  nearestOption,
  SAME,
  shareOptionTexts,
} from "@/tutorial/odds-options";
import { oppositeHit } from "@/tutorial/opposite-options-suite";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
  rankShortcutHits,
} from "@/tutorial/option-shortcuts";
import { inSuit } from "@/tutorial/trick-record";

import { ExactWorlds } from "./hearts-exact-suite";
import { type HeartsGame, ME, replayGame, sceneOf } from "./hearts-record";
import {
  COMBO_QUESTION,
  ODDS_LESSON_ID,
  ODDS_PROBLEMS,
  ODDS_STEP_DATA,
  type OddsProblem,
} from "./odds-lessons";
import {
  COMBO_CHOICES,
  COMPARE_WRONG,
  compareAnswer,
  compareValues,
  dumpShare,
  isCompare,
  KEPT_COUNTED,
  type Layout,
  layoutOf,
  looseIn,
  ODDS_CONCEPTS,
  type OddsConcept,
  otherSpades,
  SHARE_WRONG,
  shareValue,
  without,
} from "./odds-quiz";
import { ODDS_EXAMPLES, ODDS_GAMES } from "./odds-scenes";
import { HEARTS_LESSONS } from "./tutorial";

const LESSON = HEARTS_LESSONS.find((l) => l.id === ODDS_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const QUIZZES = STEPS.flatMap((step, i) => {
  // 판이 없는 조합 문제는 아래 「조합 문제」 시험이 따로 본다
  if (step.kind !== "quiz" || step.question === COMBO_QUESTION) return [];
  const data = ODDS_STEP_DATA.get(step);
  if (!data) throw new Error(`자료가 없는 문제: ${i + 1}쪽`);
  return [{ step, data, name: `${i + 1}쪽 ${data.asked.kind}` }];
});
type Quiz = (typeof QUIZZES)[number];
const EACH = QUIZZES.map((q) => [q.name, q] as const);
const COMPARE = EACH.filter(([, q]) => isCompare(q.data.asked));
const right = ({ step }: Quiz) => step.options[step.answer] as string;

const ratio = ({ hits, all }: { hits: bigint; all: bigint }) =>
  Number(hits) / Number(all);
const sizes = (found: Found) => found.map((f) => f.length).filter((n) => n > 0);
/** ♠Q를 쥔 사람이 함께 쥔 찾는 카드 */
const withQueen = (found: Found) =>
  (found.find((f) => f.includes(QUEEN_OF_SPADES)) ?? []).filter(
    (c) => c !== QUEEN_OF_SPADES,
  );

/** 판을 모두 세어 구한 확률 */
function counted({ data }: Quiz): number {
  const { asked, game } = data;
  if (isCompare(asked)) throw new Error("견주는 문제다");
  const wanted: readonly Card[] =
    asked.kind === "seat"
      ? [asked.card]
      : asked.kind === "forced"
        ? [...asked.cards, QUEEN_OF_SPADES]
        : asked.cards;
  return ratio(
    countDeals(
      new ExactWorlds(game),
      (c) => wanted.includes(c),
      (found) => {
        switch (asked.kind) {
          case "seat":
            return found[asked.seat]?.length === 1;
          case "none":
            return found[asked.seat]?.length === 0;
          case "apart":
            return sizes(found).every((n) => n === 1);
          case "together":
            return sizes(found).length === 1;
          case "pair":
            return sizes(found).length === 2;
          case "forced":
            return withQueen(found).length === 0;
        }
      },
    ),
  );
}

/** 그 무늬로 시작했을 때 ♠Q를 쥔 사람에게 그 무늬가 없는 판의 비율 */
const dumpCounted = (game: HeartsGame, suit: Suit) =>
  ratio(
    countDeals(
      new ExactWorlds(game),
      (c) => suitOf(c) === suit || c === QUEEN_OF_SPADES,
      (found) => withQueen(found).length === 0,
    ),
  );

const pick = ({ step, data }: Quiz, c: OddsConcept) => {
  const knows = without(c, data.tells);
  return isCompare(data.asked)
    ? compareAnswer(data.layout, data.asked, knows)
    : (step.options[
        nearestOption(data.values, shareValue(data.layout, data.asked, knows))
      ] as string);
};

describe("정답과 보기", () => {
  it("적어 둔 문제가 모두 단원에 있고, 한 판은 한 문제에만 쓴다", () => {
    const all: OddsProblem[] = Object.values(ODDS_PROBLEMS).flat();
    expect(QUIZZES.map((q) => q.data.asked)).toEqual(all.map((p) => p.asked));
    expect(new Set(all.map((p) => p.game)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.game))).toEqual(
      new Set(Object.values(ODDS_GAMES)),
    );
  });

  it.each(EACH.filter(([, q]) => !isCompare(q.data.asked)))(
    "%s: 정답은 될 수 있는 판을 모두 세어 구한 확률이다",
    (_n, q) => {
      expect(q.data.values[q.step.answer]).toBeCloseTo(counted(q), 12);
    },
  );

  it.each(COMPARE)(
    "%s: 견주는 확률은 될 수 있는 판을 모두 세어 구한 것과 같고, 정답이 가장 낮다",
    (_n, q) => {
      if (!isCompare(q.data.asked)) return;
      const { cards } = q.data.asked;
      const exact = cards.map((c) =>
        dumpCounted(q.data.game, suitOf(c) as Suit),
      );
      const values = compareValues(q.data.layout, q.data.asked);
      for (const [i, v] of exact.entries())
        expect(values[i]).toBeCloseTo(v, 12);
      expect(q.step.answer).toBe(exact.indexOf(Math.min(...exact)));
      expect(Math.abs((exact[0] ?? 0) - (exact[1] ?? 0))).toBeGreaterThan(0.1);
    },
  );

  it("견주는 두 카드는 모두 그 무늬의 못 본 카드보다 높아서, 그 턴은 꼭 내가 먹는다. 견주는 설명 판도 같다", () => {
    const boards: [HeartsGame, readonly Card[]][] = [
      ...COMPARE.map(([, { data }]): [HeartsGame, readonly Card[]] => [
        data.game,
        isCompare(data.asked) ? data.asked.cards : [],
      ]),
      [ODDS_EXAMPLES.compare, ["CA", "DA"]],
      [ODDS_EXAMPLES.compareVoid, ["CA", "DK"]],
      [ODDS_EXAMPLES.compareKept, ["CK", "DA"]],
    ];
    expect(boards).toHaveLength(7);
    for (const [game, cards] of boards) {
      const { unseen } = new ExactWorlds(game);
      const { hand } = sceneOf(game).record;
      expect(cards).toHaveLength(2);
      for (const card of cards) {
        expect(hand).toContain(card);
        const rivals = unseen.filter((c) => suitOf(c) === suitOf(card));
        expect(rivals.length, card).toBeGreaterThan(0);
        expect(
          rivals.filter((c) => rankPower(c) > rankPower(card)),
          card,
        ).toEqual([]);
      }
    }
  });

  it("물은 카드는 그 무늬의 못 본 카드 모두이고, 시작하는 문제는 내가 선이며 그 카드를 쥐었다", () => {
    for (const { data, name } of QUIZZES) {
      const { asked, layout, scene, game, lead } = data;
      const state = replayGame(game);
      expect(state.round.turn, name).toBe(ME);
      const spades = inSuit(layout.unseen, "S");
      if (asked.kind === "seat") {
        expect(layout.unseen, name).toContain(asked.card);
        continue;
      }
      if (asked.kind === "forced") {
        expect([...asked.cards].sort(), name).toEqual(
          otherSpades(layout).sort(),
        );
        expect(spades).toContain(QUEEN_OF_SPADES);
        expect(rankPower(lead as Card)).toBeLessThan(
          rankPower(QUEEN_OF_SPADES),
        );
      } else if (asked.kind === "dump") {
        expect(layout.unseen, name).toContain(QUEEN_OF_SPADES);
      } else {
        expect([...asked.cards].sort(), name).toEqual(
          inSuit(layout.unseen, suitOf(asked.cards[0] as Card) as Suit).sort(),
        );
        continue;
      }
      // 내가 선이고, 물은 카드로 정말 시작할 수 있다
      expect(state.round.trick?.plays ?? [], name).toEqual([]);
      const decision = viewOf(state, ME).decision;
      if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
      for (const c of asked.kind === "dump" ? asked.cards : [lead as Card])
        expect(decision.cards, name).toContain(c);
      expect(scene.record.hand).not.toContain(QUEEN_OF_SPADES);
    }
  });

  it("풀이가 없다고 한 무늬는 어느 판에도 없고, 넘긴 카드는 받은 사람만 쥘 수 있으며, 「아직 몰라요」는 있는 판과 없는 판이 다 있다", () => {
    const seen = { void: 0, kept: 0, unsure: 0 };
    for (const { data, step, name } of QUIZZES) {
      const { layout, game, asked } = data;
      const worlds = new ExactWorlds(game);
      for (const v of layout.voids) {
        expect(worlds.lacks(v.seat, v.suit), name).toBe(true);
        seen.void++;
      }
      for (const c of layout.kept) {
        expect(worlds.holders(c), name).toEqual([layout.receiver]);
        seen.kept++;
      }
      if (asked.kind !== "dump" || !step.explain.includes("아직 몰라요"))
        continue;
      for (const c of asked.cards)
        for (const seat of [1, 2, 3]) {
          const { has, none } = worlds.withSuit(seat, suitOf(c) as Suit);
          expect([has !== null, none !== null], name).toEqual([true, true]);
          seen.unsure++;
        }
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(0);
  });

  it("퀸 사냥: 엔진에서 ♠Q를 쥔 사람은 다른 ♠가 없을 때만 ♠Q밖에 낼 수 없다", () => {
    for (const { data } of QUIZZES) {
      const { asked, game, lead } = data;
      if (asked.kind !== "forced") continue;
      const worlds = new ExactWorlds(game);
      const isOther = (c: Card) => asked.cards.includes(c);
      // 민준이 ♠Q를 쥔 판 둘: 다른 ♠가 없는 판과, 다른 ♠도 쥔 판
      const alone = worlds.find((c, s) =>
        c === QUEEN_OF_SPADES ? s !== 1 : s === 1 && isOther(c),
      );
      const both = worlds.find(
        (c, s) => (c === QUEEN_OF_SPADES || c === asked.cards[0]) && s !== 1,
      );
      for (const [world, forced] of [
        [alone, true],
        [both, false],
      ] as const) {
        if (!world) throw new Error("그런 판이 없다");
        const next = play(world, ME, { type: "play", card: lead as Card });
        if (!next.ok) throw new Error(next.error);
        const decision = viewOf(next.state, 1).decision;
        if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
        expect(decision.cards).toContain(QUEEN_OF_SPADES);
        expect(decision.cards.length === 1).toBe(forced);
      }
    }
  });

  it.each(EACH)(
    "%s: 오답은 모두 개념 하나를 모르는 셈이나 이름 붙은 틀린 셈에서 나온다",
    (_n, q) => {
      const { step, data } = q;
      const { asked, layout } = data;
      const named = isCompare(asked)
        ? [
            ...ODDS_CONCEPTS.map((c) => pick(q, c)),
            ...COMPARE_WRONG.map((w) => w.answer(layout, asked)),
          ]
        : shareOptionTexts([
            ...ODDS_CONCEPTS.map((c) =>
              shareValue(layout, asked, without(c, data.tells)),
            ),
            ...SHARE_WRONG.flatMap((w) => w.value(layout, asked) ?? []),
          ]);
      for (const o of step.options)
        if (o !== right(q)) expect(named).toContain(o);
      expect(new Set(step.options).size).toBe(step.options.length);
      expect(step.options.length).toBeGreaterThanOrEqual(3);
      expect(step.options.length).toBeLessThanOrEqual(5);
    },
  );
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 셈은 틀리고, 다른 개념만 모르는 셈은 맞힌다",
    (_n, q) => {
      for (const c of ODDS_CONCEPTS) {
        if (c === q.data.concept) expect(pick(q, c), c).not.toBe(right(q));
        else expect(pick(q, c), c).toBe(right(q));
      }
    },
  );

  it("개념 하나를 모르는 셈의 값은 보기 하나에 뚜렷이 가깝다(두 보기의 한가운데가 아니다)", () => {
    for (const { data, name } of QUIZZES) {
      const { asked, layout, values, tells } = data;
      if (isCompare(asked)) continue;
      for (const c of ODDS_CONCEPTS) {
        const value = shareValue(layout, asked, without(c, tells));
        expect(nearestGap(values, value), `${name} ${c}`).toBeGreaterThan(0.02);
      }
    }
    // 46%와 54%의 한가운데인 50%는 고를 수 없다
    expect(nearestGap([0.33, 6 / 13, 7 / 13], 1 / 2)).toBeCloseTo(0, 12);
  });

  it("넘긴 카드를 못 본 카드 장수에서 빼지 않은 셈으로 틀리는 문제가 있다", () => {
    const wrong = SHARE_WRONG.find((w) => w.name === KEPT_COUNTED);
    const missed = QUIZZES.filter(({ step, data }) => {
      if (isCompare(data.asked)) return false;
      const value = wrong?.value(data.layout, data.asked) ?? null;
      return (
        value !== null && nearestOption(data.values, value) !== step.answer
      );
    });
    expect(missed.map((q) => q.data.concept)).toEqual(["kept"]);
  });

  it("이름 붙인 개념마다 문제가 있다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(ODDS_CONCEPTS),
    );
  });
});

describe("지름길: 셈하지 않는 풀이", () => {
  const orders = lessonQuizOrders(HEARTS_LESSONS).get(ODDS_LESSON_ID) ?? [];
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

  it("보기 글로 고르거나 빼는 풀이와 정답 쏠림이 기준 안이다", () => {
    expect(problems).toHaveLength(QUIZZES.length + 1);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("물음 앞 도움 문장이나 앞 문제의 정답 글로는 답을 좁히지 못한다", () => {
    const groups = asideGroups(STEPS, (step) =>
      step.kind === "quiz" && step.question === COMBO_QUESTION
        ? "combo"
        : ODDS_STEP_DATA.get(step)?.asked.kind,
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
    expect(neighborGuessFaults(problems)).toEqual([]);
    expect(repeatedAnswers(problems)).toEqual([]);
  });

  const P = ODDS_PROBLEMS;
  /** 개념이 이어지는 쪽끼리 묶은 퍼센트 문제 */
  const GROUPS: Record<string, readonly OddsProblem[]> = {
    칸: [...P.size, ...P.passed, ...P.void, ...P.filled],
    "여러 장": [...P.none, ...P.two, ...P.three, ...P.pair],
    "퀸 사냥": P.forced,
  };
  const percent = QUIZZES.filter((q) => q.step.ordered);
  const pickAt = (index: (values: readonly number[]) => number) => (q: Quiz) =>
    index(q.data.values) === q.step.answer ? 1 : 0;
  const opposite = (side: "작은 쪽" | "큰 쪽") => (q: Quiz) =>
    oppositeHit({ values: q.data.values, answer: q.step.answer }, side);
  /** 못 본 카드를 셈하지 않고 고르는 요령. 맞힐 기대값을 돌려준다 */
  const TRICKS: Record<string, (q: Quiz) => number> = {
    "가장 작은 값": pickAt(() => 0),
    "둘째로 작은 값": pickAt(() => 1),
    "가운데 값": pickAt((v) => Math.floor((v.length - 1) / 2)),
    "둘째로 큰 값": pickAt((v) => v.length - 2),
    "가장 큰 값": pickAt((v) => v.length - 1),
    "33%에 가장 가까운 값": pickAt((v) => nearestOption(v, 1 / 3)),
    "50%에 가장 가까운 값": pickAt((v) => nearestOption(v, 0.5)),
    // 그런 값이 없으면 고르지 못한다
    "33%보다 바로 위": pickAt((v) => v.findIndex((x) => x > 0.34)),
    "33%보다 바로 아래": pickAt((v) => v.findLastIndex((x) => x < 0.326)),
    "더해서 100%인 두 보기 가운데 작은 쪽": opposite("작은 쪽"),
    "더해서 100%인 두 보기 가운데 큰 쪽": opposite("큰 쪽"),
  };

  it.each(Object.entries(TRICKS))(
    "퍼센트 문제에서 「%s」을 고르면 단원과 묶음마다 3분의 1 넘게 틀린다",
    (_n, trick) => {
      const hits = (qs: readonly Quiz[]) =>
        qs.reduce((n, q) => n + trick(q), 0);
      expect(guessMissesEnough(hits(percent), percent.length)).toBe(true);
      let grouped = 0;
      for (const [group, list] of Object.entries(GROUPS)) {
        const own = percent.filter((q) =>
          list.some((p) => p.asked === q.data.asked),
        );
        grouped += own.length;
        expect(own.length).toBe(list.length);
        expect(guessMissesEnough(hits(own), own.length), group).toBe(true);
      }
      expect(grouped).toBe(percent.length);
    },
  );

  it("순위만 보고 고르는 풀이는 3분의 1 넘게 틀린다", () => {
    const ranked = percent.map((q) => ({
      rank: q.step.answer,
      count: q.step.options.length,
    }));
    for (const h of rankShortcutHits(ranked))
      expect(guessMissesEnough(h.hits, h.total), `${h.name} ${h.hits}`).toBe(
        true,
      );
  });

  it("견주는 문제는 카드 높낮이, 못 본 장수, 무늬, 없는 무늬만 보는 요령으로 넷 가운데 셋을 맞히지 못한다", () => {
    const own = COMPARE.map(([, q]) => q);
    const count = (q: Quiz, c: string) =>
      inSuit(q.data.layout.unseen, suitOf(c as Card) as Suit).length;
    /** 값이 가장 큰 카드 보기. 둘이 같으면 「같다」 */
    const most = (q: Quiz, value: (c: Card) => number) => {
      if (!isCompare(q.data.asked)) throw new Error("견주는 문제가 아니다");
      const values = q.data.asked.cards.map(value);
      const best = Math.max(...values);
      return values.filter((v) => v === best).length > 1
        ? SAME
        : (q.step.options[values.indexOf(best)] as string);
    };
    const held = (q: Quiz, c: Card) =>
      inSuit(q.data.scene.record.hand, suitOf(c) as Suit).length;
    const ways: Record<string, (q: Quiz) => string> = {
      "높은 카드": (q) => most(q, rankPower),
      "낮은 카드로 시작": (q) => most(q, (c) => -rankPower(c)),
      "못 본 카드가 많은 무늬": (q) => most(q, (c) => count(q, c)),
      "못 본 카드가 적은 무늬": (q) => most(q, (c) => -count(q, c)),
      "내가 많이 든 무늬": (q) => most(q, (c) => held(q, c)),
      "내가 적게 든 무늬": (q) => most(q, (c) => -held(q, c)),
      "늘 앞 카드": (q) => q.step.options[0] as string,
      "늘 뒤 카드": (q) => q.step.options[1] as string,
      "늘 같다": () => SAME,
      "없는 무늬 있는 쪽 피하기": (q) =>
        most(q, (c) =>
          q.data.layout.voids.some((v) => v.suit === suitOf(c)) ? 0 : 1,
        ),
      "넘긴 카드의 무늬": (q) =>
        most(q, (c) =>
          q.data.layout.kept.some((k) => suitOf(k) === suitOf(c)) ? 1 : 0,
        ),
    };
    for (const [name, way] of Object.entries(ways))
      expect(
        own.filter((q) => way(q) === right(q)).length,
        name,
      ).toBeLessThanOrEqual(2);
  });

  it("바로 앞 설명의 퍼센트와 가짓수를 그대로 고르면 맞는 문제가 없다", () => {
    let body = "";
    for (const step of STEPS) {
      if (step.kind === "explain") body = step.body.join(" ");
      if (step.kind !== "quiz" || !step.ordered) continue;
      expect(
        [...body.matchAll(/\d+(?:\.\d+)?(?:%|가지)/g)].map((m) => m[0]),
        step.question,
      ).not.toContain(step.options[step.answer]);
    }
  });
});

describe("설명 글의 수", () => {
  const body = (title: string) => {
    const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
    return step?.kind === "explain" ? step.body.join(" ") : "";
  };
  /** 그 카드가 그 사람에게 있을 확률을 판을 모두 세어 */
  const share = (game: HeartsGame, card: Card, seat: number) =>
    ratio(
      countDeals(
        new ExactWorlds(game),
        (c) => c === card,
        (f) => f[seat]?.length === 1,
      ),
    );
  /** 세 사람이 `h`장씩 들었을 때 찾는 카드가 그 모양으로 갈릴 확률 */
  const shape = (s: number[], h = 5) => oddsValue(splitShape([h, h, h], s));
  const { cells, passed, empty, alone, compare, compareVoid, compareKept } =
    ODDS_EXAMPLES;

  /** 여섯 칸에서 두 칸을 고르는 짝을 모두 늘어놓은 것. 앞 두 칸이 민준의 칸이다 */
  const pairs = [0, 1, 2, 3, 4, 5].flatMap((a) =>
    [0, 1, 2, 3, 4, 5].filter((b) => b > a).map((b) => [a, b] as const),
  );
  const free = pairs.filter(([a, b]) => a > 1 && b > 1);

  /** 설명 쪽마다 글에 나오는 차례대로, 글과 따로 구한 퍼센트. 「0%에서 100%까지」의 끝값만 그대로 적는다 */
  const PERCENTS: Record<string, () => string[]> = {
    "못 본 카드가 누구에게 있을까": () => [
      "0%",
      "100%",
      about(share(cells, "SQ", 1)),
      about(share(cells, "SQ", 3)),
    ],
    "넘긴 카드가 차지한 칸": () => [
      about(share(passed, "SQ", 3)),
      about(share(passed, "SQ", 1)),
    ],
    "없는 무늬를 알 때": () => [about(share(empty, "DA", 2))],
    "손이 다른 무늬로 찬 사람": () => [
      about(share(empty, "SQ", 1)),
      about(1 - share(empty, "SQ", 1)),
      about(share(empty, "SQ", 2)),
    ],
    "경우를 세는 법": () => [
      about(free.length / pairs.length),
      about(free.length / pairs.length),
    ],
    "두 장이 몰릴까, 갈릴까": () => [about(shape([2])), about(1 / 3)],
    "세 장이 몰릴까, 갈릴까": () => [about(shape([1, 1, 1]))],
    "두 장과 한 장으로 갈릴 때": () => [about(shape([2, 1], 3))],
    "♠Q를 낼 수밖에 없을 때": () => [
      about(
        ratio(
          countDeals(
            new ExactWorlds(alone),
            (c) => suitOf(c) === "S",
            (f) => withQueen(f).length === 0,
          ),
        ),
      ),
    ],
    "♠Q가 버려지지 않을 카드 고르기": () => [
      about(dumpCounted(compare, "C")),
      about(dumpCounted(compare, "D")),
    ],
    "시작할 무늬가 없는 사람이 있을 때": () => [
      about(share(compareVoid, "SQ", 3)),
      about(dumpCounted(compareVoid, "C")),
      about(dumpCounted(compareVoid, "D")),
    ],
    "시작할 무늬에 넘긴 카드가 남아 있을 때": () => [
      about(dumpCounted(compareKept, "C")),
      about(dumpCounted(compareKept, "D")),
    ],
    "한눈에 정리": () => [],
  };

  it("설명 쪽의 퍼센트는 모두 판을 세거나 공식으로 따로 구한 값이다", () => {
    const pages = STEPS.filter((s) => s.kind === "explain");
    expect(pages.map((s) => s.title)).toEqual(Object.keys(PERCENTS));
    for (const { title } of pages) {
      const said = [...body(title).matchAll(/(?:약 )?\d+(?:\.\d+)?%/g)];
      expect(
        said.map((m) => m[0]),
        title,
      ).toEqual(PERCENTS[title]?.());
    }
  });

  it("설명 쪽의 장수와 턴이 판과 같다", () => {
    const of = (game: HeartsGame) => {
      const scene = sceneOf(game);
      const l = layoutOf(scene);
      return {
        sizes: l.seats.map((s) => s.size),
        unseen: l.unseen.length,
        turn: scene.record.tricks.length,
        l,
        plays: scene.record.tricks.at(-1)?.plays,
      };
    };
    const a = of(cells);
    expect([a.sizes, a.unseen, a.turn]).toEqual([[3, 3, 2], 8, 11]);
    expect(a.plays).toMatchObject([{ seat: 3, card: "H10" }]);
    expect([a.l.voids, a.l.kept]).toEqual([[], []]);
    const b = of(passed);
    expect([b.sizes, b.unseen, b.l.receiver]).toEqual([[4, 4, 4], 12, 3]);
    expect([...b.l.kept].sort()).toEqual(["DK", "DQ"]);
    expect(b.l.passed).toContain("CA");
    const cTurn = sceneOf(passed).record.tricks.findIndex((t) =>
      t.plays.some((p) => p.card === "CA"),
    );
    expect(body("넘긴 카드가 차지한 칸")).toContain(`♣A는 ${cTurn + 1}턴에`);
    const c = of(empty);
    expect([c.sizes, c.unseen]).toEqual([[6, 6, 6], 18]);
    expect(c.l.voids).toEqual([{ seat: 1, suit: "D" }]);
    expect(inSuit(c.l.unseen, "D")).toHaveLength(4);
    const d = of(alone);
    expect([d.sizes, d.unseen]).toEqual([[9, 9, 9], 27]);
    expect(otherSpades(d.l).sort()).toEqual(["SJ", "SK"]);
    const e = of(compare);
    expect(
      (["C", "D"] as const).map((s) => inSuit(e.l.unseen, s).length),
    ).toEqual([6, 4]);
    expect([e.l.voids, e.l.kept]).toEqual([[], []]);
    const f = of(compareVoid);
    expect([f.sizes, f.unseen, f.l.kept]).toEqual([[9, 9, 9], 27, []]);
    expect(f.l.voids).toEqual([{ seat: 3, suit: "C" }]);
    expect(
      (["C", "D"] as const).map((s) => inSuit(f.l.unseen, s).length),
    ).toEqual([8, 5]);
    const g = of(compareKept);
    expect([g.l.voids, g.l.receiver]).toEqual([[], 1]);
    expect([...g.l.kept].sort()).toEqual(["C6", "C7", "C8"]);
    expect(
      (["C", "D"] as const).map((s) => [
        inSuit(g.l.unseen, s).length,
        looseIn(g.l, s).length,
      ]),
    ).toEqual([
      [4, 1],
      [4, 4],
    ]);
    expect(sceneOf(empty).record.tricks).toHaveLength(7);
  });

  /** 위에서 판과 맞춰 본 수를 적은 글 */
  const SAID: [string, string[]][] = [
    [
      "못 본 카드가 누구에게 있을까",
      [
        "11턴이고 지호가 ♥10으로",
        "민준과 서연은 3장씩, 지호는 2장",
        "못 본 카드 8장이 있을 곳은 모두 8칸",
      ],
    ],
    [
      "넘긴 카드가 차지한 칸",
      [
        "세 사람이 4장씩, 모두 12장",
        "◆K와 ◆Q는 지호 손",
        "지호의 남은 칸은 2칸",
        "모르는 카드는 10장",
      ],
    ],
    ["없는 무늬를 알 때", ["8턴을 시작하기 전", "세 사람이 6장씩"]],
    ["손이 다른 무늬로 찬 사람", ["못 본 카드 18장에서 ◆ 4장을 빼면 14장"]],
    [
      "♠Q를 낼 수밖에 없을 때",
      ["세 사람이 9장씩, 모두 27칸", "못 본 ♠는 ♠J와 ♠K"],
    ],
    [
      "♠Q가 버려지지 않을 카드 고르기",
      ["못 본 ♣는 6장, ◆는 4장", "내게는 ♣A와 ◆A가"],
    ],
    [
      "시작할 무늬가 없는 사람이 있을 때",
      [
        "♣A와 ◆K 가운데",
        "못 본 ♣는 8장, ◆는 5장",
        "지호의 9칸은 못 본 카드 27장에서 ♣ 8장을 뺀 19장",
        "9 ÷ 19",
      ],
    ],
    [
      "시작할 무늬에 넘긴 카드가 남아 있을 때",
      [
        "♣K와 ◆A 가운데",
        "못 본 ♣와 ◆는 4장씩",
        "♣6·♣7·♣8은 내가 넘겨서 민준 손에",
        "모르는 ♣는 1장뿐",
        "♣를 1 + 1 = 2장으로 보고 ◆ 4장과",
      ],
    ],
  ];
  it.each(SAID)("「%s」 글의 장수와 턴이 판과 같다", (title, parts) => {
    for (const part of parts) expect(body(title)).toContain(part);
  });

  it("경우 쪽: 조합 수가 늘어놓은 것과 같다", () => {
    const text = body("경우를 세는 법");
    expect(text).toContain(`30 ÷ 2 = ${pairs.length}가지`);
    expect(text).toContain(`4 × 3 ÷ 2 = ${free.length}가지`);
    expect((4 / 6) * (3 / 5)).toBeCloseTo(free.length / pairs.length, 12);
  });

  it("조합 문제: 정답은 아홉 칸에서 두 칸을 고르는 짝을 모두 늘어놓은 수다", () => {
    const step = STEPS.find(
      (s) => s.kind === "quiz" && s.question === COMBO_QUESTION,
    );
    if (step?.kind !== "quiz") throw new Error("조합 문제가 없다");
    let pairs = 0;
    for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) pairs++;
    expect(step.options[step.answer]).toBe(`${pairs}가지`);
    expect(COMBO_CHOICES.map((c) => c.ways)).toEqual([8, 9 * 2, pairs, 9 * 8]);
  });

  it("넘긴 카드를 뺀 장수에 한 장을 더해 견주는 법은, 받은 사람이 몇 장을 받았고 몇 장씩 들었든 대강 맞는다", () => {
    const cards = (suit: Suit, n: number) =>
      ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
        .slice(0, n)
        .map((r) => `${suit}${r}` as Card);
    const same: number[] = [];
    for (let hand = 3; hand <= 11; hand++)
      for (let kept = 1; kept <= 3; kept++)
        for (let loose = 0; loose + kept <= 9; loose++)
          for (let other = 1; other <= 9; other++) {
            if (loose + other + 1 > 3 * hand - kept) continue;
            const clubs = cards("C", loose + kept);
            const layout: Layout = {
              seats: [1, 2, 3].map((seat) => ({ seat, size: hand })),
              unseen: [...clubs, ...cards("D", other), QUEEN_OF_SPADES],
              receiver: 1,
              passed: clubs.slice(0, kept),
              kept: clubs.slice(0, kept),
              voids: [],
            };
            const more = dumpShare(layout, "C") - dumpShare(layout, "D");
            const at = `${hand}장씩, 넘긴 ${kept}, 나머지 ${loose}, 다른 무늬 ${other}`;
            if (loose + 1 > other) expect(more, at).toBeLessThan(1e-9);
            // 못 본 카드가 많아 둘 다 드물 때만 2%포인트 안쪽으로 뒤집힌다
            else if (loose + 1 < other) expect(more, at).toBeGreaterThan(-0.02);
            else same.push(more);
          }
    // 더한 장수가 같으면 어느 쪽이 안전한지 갈리므로 글은 알 수 없다고 말한다
    expect(Math.min(...same)).toBeLessThan(-0.01);
    expect(Math.max(...same)).toBeGreaterThan(0.01);
  });

  it("곱하는 식은 정확한 확률과 같다", () => {
    const same = (
      title: string,
      text: string,
      parts: [number, number][],
      exact: number,
      by = 1,
    ) => {
      expect(body(title)).toContain(text);
      expect(
        oddsValue(times(...parts.map(([n, d]) => odds(n, d)))) * by,
      ).toBeCloseTo(exact, 12);
    };
    same("두 장이 몰릴까, 갈릴까", "4/14", [[4, 14]], shape([2]));
    same(
      "세 장이 몰릴까, 갈릴까",
      "10/14 × 5/13",
      [
        [10, 14],
        [5, 13],
      ],
      shape([1, 1, 1]),
    );
    same(
      "두 장과 한 장으로 갈릴 때",
      "2/8 × 6/7 × 3",
      [
        [2, 8],
        [6, 7],
      ],
      shape([2, 1], 3),
      3,
    );
    expect(body("♠Q를 낼 수밖에 없을 때")).toContain("18/26 × 17/25");
    expect(((18 / 26) * 17) / 25).toBeCloseTo(
      ratio(
        countDeals(
          new ExactWorlds(alone),
          (c) => suitOf(c) === "S",
          (f) => withQueen(f).length === 0,
        ),
      ),
      12,
    );
  });
});

describe("글", () => {
  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });

  it("풀이는 정답 값을 말하고, 딱 떨어지는 값에는 「약」을 붙이지 않는다", () => {
    for (const q of QUIZZES) {
      const { asked, layout, values } = q.data;
      const said = isCompare(asked)
        ? compareValues(layout, asked)
        : [values[q.step.answer] as number];
      for (const v of said) {
        expect(q.step.explain, q.name).toContain(about(v));
        if (!about(v).startsWith("약"))
          expect(q.step.explain, q.name).not.toContain(`약 ${about(v)}`);
      }
    }
  });
});
