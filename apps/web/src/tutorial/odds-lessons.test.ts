// 마이티 중급 3 「바닥 카드와 남은 카드의 확률」(odds-lessons.ts). 정답을 될 수 있는 판을 모두 세어 구한 확률과 견주고,
// 문제마다 가르치는 개념 하나만 모르는 셈은 틀리고 다른 개념만 모르는 셈은 맞히는지, 겉모습 지름길과 설명 글 속 수를 본다.
import {
  type Card,
  fullDeck,
  isDealMiss,
  isPointCard,
  rankPower,
  suitOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import {
  anyIn,
  choose,
  noneIn,
  odds,
  oddsValue,
  plus,
  splitShape,
  times,
} from "./card-odds";
import { LESSONS } from "./lessons";
import { ME, RECORD_RULES, replayGame, sceneOf } from "./mighty-record";
import { neighborGuessFaults, repeatedAnswers } from "./neighbor-answers-suite";
import { countWorlds, type Found } from "./odds-exact-suite";
import {
  DEAL_MISS,
  DEAL_MISS_CHOICES,
  ODDS_EXAMPLES,
  ODDS_LESSON_ID,
  ODDS_PROBLEMS,
  ODDS_STEP_DATA,
} from "./odds-lessons";
import {
  COMPARE_WRONG,
  compareAnswer,
  compareValues,
  isCompare,
  layoutOf,
  nearestOption,
  ODDS_CONCEPTS,
  type OddsConcept,
  SHARE_WRONG,
  type ShareAsked,
  shareOptionTexts,
  shareValue,
  topUnseen,
  without,
} from "./odds-quiz";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
  rankShortcutHits,
} from "./option-shortcuts";
import { inSuit } from "./trick-record";

const LESSON = LESSONS.find((l) => l.id === ODDS_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const QUIZZES = STEPS.flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = ODDS_STEP_DATA.get(step);
  return data ? [{ step, data, name: `${i + 1}쪽 ${data.asked.kind}` }] : [];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
type Quiz = (typeof QUIZZES)[number];
const right = ({ step }: Quiz) => step.options[step.answer];

/** 판을 모두 세어 구한 확률 */
function counted({ data }: Quiz): number {
  const { asked, game } = data;
  if (!game || isCompare(asked) || asked.kind === "kitty")
    throw new Error("판을 세는 문제가 아니다");
  const sizes = (found: Found) =>
    found.map((f) => f.length).filter((n) => n > 0);
  const wanted: readonly Card[] =
    asked.kind === "seat" ? [asked.card] : asked.cards;
  const { hits, all } = countWorlds(
    game,
    (c) => wanted.includes(c),
    (found) => {
      switch (asked.kind) {
        case "seat":
          return found[asked.seat]?.length === 1;
        case "apart":
          return sizes(found).every((n) => n === 1);
        case "together":
          return sizes(found).length === 1;
        case "pair":
          return sizes(found).length === 2;
      }
    },
  );
  return Number(hits) / Number(all);
}

/** 그 카드로 시작했을 때의 확률을 판을 모두 세어 */
function countedCompare({ data }: Quiz): number[] {
  const { asked, game, layout, scene } = data;
  if (!game || !scene || !isCompare(asked))
    throw new Error("견주는 문제가 아니다");
  const kiruda = scene.view.goal?.kiruda;
  return asked.cards.map((card) => {
    const suit = suitOf(card);
    const { hits, all } =
      asked.kind === "pass"
        ? countWorlds(
            game,
            (c) => c === topUnseen(layout, suit as "S"),
            (f) => f[asked.seat]?.length === 1,
          )
        : countWorlds(
            game,
            (c) => suitOf(c) === suit || suitOf(c) === kiruda,
            (f) =>
              f.some(
                (held) =>
                  held.some((c) => suitOf(c) === kiruda) &&
                  !held.some((c) => suitOf(c) === suit),
              ),
          );
    return Number(hits) / Number(all);
  });
}

const pick = ({ step, data }: Quiz, c: OddsConcept) => {
  const knows = without(c, data.tells);
  return isCompare(data.asked)
    ? compareAnswer(data.layout, data.asked, knows)
    : step.options[
        nearestOption(data.values, shareValue(data.layout, data.asked, knows))
      ];
};

describe("정답과 보기", () => {
  it("문제가 모두 단원에 있다", () => {
    expect(QUIZZES).toHaveLength(Object.values(ODDS_PROBLEMS).flat().length);
  });

  it.each(EACH.filter(([, q]) => q.data.game && !isCompare(q.data.asked)))(
    "%s: 정답은 될 수 있는 판을 모두 세어 구한 확률이다",
    (_n, q) => {
      expect(q.data.values[q.step.answer]).toBeCloseTo(counted(q), 12);
    },
  );

  it.each(EACH.filter(([, q]) => isCompare(q.data.asked)))(
    "%s: 견주는 확률은 될 수 있는 판을 모두 세어 구한 것과 같다",
    (_n, q) => {
      if (!isCompare(q.data.asked)) return;
      const values = compareValues(q.data.layout, q.data.asked);
      for (const [i, v] of countedCompare(q).entries())
        expect(values[i]).toBeCloseTo(v, 12);
    },
  );

  it.each(EACH.filter(([, q]) => q.data.asked.kind === "kitty"))(
    "%s: 정답은 바닥 3장을 모두 늘어놓아 센 확률이다",
    (_n, { step, data }) => {
      if (data.asked.kind !== "kitty") return;
      const { cards } = data.asked;
      const unseen = fullDeck().filter((c) => !step.cards?.includes(c));
      expect(unseen).toHaveLength(43);
      expect(cards.every((c) => unseen.includes(c))).toBe(true);
      const hit = unseen.map((c) => cards.includes(c));
      let hits = 0;
      let all = 0;
      for (let a = 0; a < 43; a++)
        for (let b = a + 1; b < 43; b++)
          for (let c = b + 1; c < 43; c++) {
            all++;
            if (hit[a] || hit[b] || hit[c]) hits++;
          }
      expect(all).toBe(12341);
      expect(data.values[step.answer]).toBeCloseTo(hits / all, 12);
    },
  );

  it("물은 카드는 그 무늬의 못 본 카드 모두이고, 견주는 카드는 내 손에 있으며 내가 선이다", () => {
    for (const { data, name } of QUIZZES) {
      const { asked, layout, scene } = data;
      if (asked.kind === "seat") expect(layout.unseen).toContain(asked.card);
      if (
        asked.kind === "apart" ||
        asked.kind === "together" ||
        asked.kind === "pair"
      )
        expect([...asked.cards].sort(), name).toEqual(
          inSuit(layout.unseen, suitOf(asked.cards[0] as Card) as "S").sort(),
        );
      if (!isCompare(asked)) continue;
      expect(scene?.view.turn).toBe(ME);
      expect(scene?.view.trick?.plays ?? []).toEqual([]);
      for (const c of asked.cards) expect(scene?.record.hand).toContain(c);
      // 마이티나 조커가 남았으면 「탑」과 「간」만으로 정해지지 않는다
      expect(layout.unseen).not.toContain("JK");
      const kiruda = inSuit(
        layout.unseen,
        scene?.view.goal?.kiruda as "S",
      ).length;
      expect(kiruda, name).toBe(asked.kind === "ruff" ? 1 : 0);
      if (asked.kind === "pass") {
        expect(scene?.view.friendRevealed).toBe(true);
        expect(scene?.view.friend).toBe(asked.seat);
        // 내 카드는 탑에게 진다
        for (const c of asked.cards)
          expect(rankPower(c)).toBeLessThan(
            rankPower(topUnseen(layout, suitOf(c) as "S")),
          );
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

  it("이름 붙인 개념마다 문제가 있다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(ODDS_CONCEPTS),
    );
  });
});

describe("지름길: 셈하지 않는 풀이", () => {
  const orders = lessonQuizOrders(LESSONS).get(ODDS_LESSON_ID) ?? [];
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
    const groups = asideGroups(
      STEPS,
      // 판정 자료가 없는 퀴즈는 마지막 딜미스 문제 하나다
      (step) => ODDS_STEP_DATA.get(step)?.asked.kind ?? "dealMiss",
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
    expect(neighborGuessFaults(problems)).toEqual([]);
    expect(repeatedAnswers(problems)).toEqual([]);
  });

  const percent = QUIZZES.filter((q) => q.step.ordered);
  /** 못 본 카드를 셈하지 않고 고르는 요령. 모두 보기 번호를 돌려준다 */
  const TRICKS: Record<string, (q: Quiz) => number> = {
    "가장 작은 값": () => 0,
    "둘째로 작은 값": () => 1,
    "가운데 값": (q) => Math.floor((q.data.values.length - 1) / 2),
    "둘째로 큰 값": (q) => q.data.values.length - 2,
    "가장 큰 값": (q) => q.data.values.length - 1,
    "25%에 가장 가까운 값": (q) => nearestOption(q.data.values, 0.25),
    "50%에 가장 가까운 값": (q) => nearestOption(q.data.values, 0.5),
    // 그런 값이 없으면 고르지 못한다
    "25%보다 바로 위": (q) => q.data.values.findIndex((v) => v > 0.255),
    "25%보다 바로 아래": (q) => q.data.values.findLastIndex((v) => v < 0.245),
  };

  it.each(Object.entries(TRICKS))(
    "퍼센트 문제에서 「%s」을 고르면 단원과 묶음마다 3분의 1 넘게 틀린다",
    (_n, trick) => {
      const hits = (qs: readonly Quiz[]) =>
        qs.filter((q) => trick(q) === q.step.answer).length;
      expect(guessMissesEnough(hits(percent), percent.length)).toBe(true);
      for (const [group, list] of Object.entries(ODDS_PROBLEMS)) {
        if (group === "compare") continue;
        const own = percent.filter((q) =>
          list.some((p) => p.asked === q.data.asked),
        );
        expect(own.length).toBe(list.length);
        expect(hits(own), group).toBeLessThan(own.length);
        if (own.length >= 3)
          expect(guessMissesEnough(hits(own), own.length), group).toBe(true);
      }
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

  it("견주는 문제는 높은 카드, 많이 남은 무늬, 적게 남은 무늬, 늘 같다 가운데 어느 것으로도 넷 중 셋을 못 맞힌다", () => {
    const own = QUIZZES.filter((q) => isCompare(q.data.asked));
    const most = {
      name: "많이 남은 무늬",
      answer: (q: Quiz) => {
        if (!isCompare(q.data.asked)) return "";
        const n = q.data.asked.cards.map(
          (c) => inSuit(q.data.layout.unseen, suitOf(c) as "S").length,
        );
        return q.step.options[n.indexOf(Math.max(...n))] as string;
      },
    };
    const ways = [
      most,
      ...COMPARE_WRONG.map((w) => ({
        name: w.name,
        answer: (q: Quiz) =>
          isCompare(q.data.asked) ? w.answer(q.data.layout, q.data.asked) : "",
      })),
    ];
    for (const w of ways)
      expect(
        own.filter((q) => w.answer(q) === right(q)).length,
        w.name,
      ).toBeLessThanOrEqual(2);
  });

  it("바로 앞 설명의 숫자를 그대로 고르면 맞는 문제가 없다", () => {
    let body = "";
    for (const step of STEPS) {
      if (step.kind === "explain") body = step.body.join(" ");
      if (step.kind !== "quiz" || !step.ordered) continue;
      const answer = step.options[step.answer] as string;
      expect(
        [...body.matchAll(/\d+(?:\.\d+)?(?:%|판)/g)].map((m) => m[0]),
        step.question,
      ).not.toContain(answer);
    }
  });
});

describe("설명 글의 수", () => {
  const body = (title: string) => {
    const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
    return step?.kind === "explain" ? step.body.join(" ") : "";
  };
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  it("첫 쪽: 8턴 앞 판에서 ♥K가 민준에게 있을 확률은 판을 모두 세어도 25%다", () => {
    const { hits, all } = countWorlds(
      ODDS_EXAMPLES.cells,
      (c) => c === "HK",
      (f) => f[1]?.length === 1,
    );
    expect(Number(hits) / Number(all)).toBe(0.25);
    expect(body("못 본 카드가 있을 칸")).toContain("3 ÷ 12, 25%");
  });

  it("바닥 쪽: 조합과 어림이 정확한 값과 맞는다", () => {
    const text = body("바닥 3장에 있을 확률");
    expect([choose(5, 2), choose(4, 1), choose(43, 3), choose(42, 2)]).toEqual([
      10n,
      4n,
      12341n,
      861n,
    ]);
    expect(pct(oddsValue(anyIn(3, 43, 1)))).toBe("7%");
    expect(Math.round(1 / oddsValue(anyIn(3, 43, 1)))).toBe(14);
    expect(text).toContain(
      `네 장이면 28%인데, 하나라도 있을 정확한 확률은 ${pct(oddsValue(anyIn(3, 43, 4)))}`,
    );
    expect(text).toContain(
      `열 장이면 70%인데 정확히는 ${pct(oddsValue(anyIn(3, 43, 10)))}`,
    );
    expect(
      oddsValue(times(odds(33, 43), odds(32, 42), odds(31, 41))),
    ).toBeCloseTo(oddsValue(noneIn(3, 43, 10)), 12);
    expect(text).toContain(`곱하면 ${pct(oddsValue(noneIn(3, 43, 10)))}`);
  });

  it("갈림 쪽: 두 장이 몰릴 확률과 세 장이 모두 갈릴 확률", () => {
    const text = body("한 사람에게 몰릴까, 고루 갈릴까");
    /** 네 사람이 `h`장씩 들었을 때 */
    const shape = (h: number, s: number[]) =>
      pct(oddsValue(splitShape([h, h, h, h], s)));
    expect(text).toContain(`4/19, 약 ${shape(5, [2])}`);
    expect(text).toContain(`15/19 × 10/18, 약 ${shape(5, [1, 1, 1])}`);
    expect(text).toContain(`9/39로 ${shape(10, [2])}`);
    expect(text).toContain(`2/11로 ${shape(3, [2])}`);
  });

  it("없는 무늬 쪽: 판을 모두 세어도 50%와 27%다", () => {
    const share = (card: Card, seat: number) => {
      const { hits, all } = countWorlds(
        ODDS_EXAMPLES.void,
        (c) => c === card,
        (f) => f[seat]?.length === 1,
      );
      return Number(hits) / Number(all);
    };
    expect(share("DJ", 1)).toBe(0.5);
    const heart: ShareAsked = { kind: "seat", card: "H10", seat: 2 };
    const l = layoutOf(sceneOf(ODDS_EXAMPLES.void));
    expect(shareValue(l, heart)).toBeCloseTo(share("H10", 2), 12);
    expect(body("없는 무늬를 알 때")).toContain(
      `6 ÷ 22, 약 ${pct(share("H10", 2))}`,
    );
  });

  it("딜미스: 정확한 한 사람 비율이 인용한 값과 맞고, 답은 그 값을 뒤집은 판 수다", () => {
    // 점수 카드 20장 가운데 하나도 없거나 10 네 장 가운데 하나만. 표준 규칙은 마이티(♠A)도 점수 카드로 센다
    const ways = plus(
      odds(choose(33, 10), choose(53, 10)),
      odds(4n * choose(33, 9), choose(53, 10)),
    );
    expect(Math.round(oddsValue(ways) * 1000) / 1000).toBe(DEAL_MISS.one);
    expect(fullDeck().filter(isPointCard)).toHaveLength(20);
    const plain = ["S2", "S3", "S4", "H2", "H3", "D2", "D3", "C2", "JK"];
    const calls = (c: string) =>
      isDealMiss(RECORD_RULES, [...plain, c] as Card[], "NT");
    expect([calls("C4"), calls("D10"), calls("SA"), calls("DJ")]).toEqual([
      true,
      true,
      false,
      false,
    ]);
    const step = STEPS.at(-1);
    if (step?.kind !== "quiz")
      throw new Error("마지막 쪽이 딜미스 문제가 아니다");
    expect(DEAL_MISS_CHOICES[step.answer]?.rounds).toBe(
      Math.round(1 / DEAL_MISS.any),
    );
    expect(DEAL_MISS_CHOICES.map((c) => c.rounds)).toEqual([
      5,
      16,
      Math.round(1 / DEAL_MISS.one),
      Math.round(1 / DEAL_MISS.one) * 5,
    ]);
  });
});

describe("글", () => {
  it("설명·물음·풀이는 해요체 마침표 문장이고, 한 쪽은 다섯 문단까지다", () => {
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
    for (const s of STEPS)
      if (s.kind === "explain") expect(s.body.length).toBeLessThanOrEqual(5);
  });

  it("풀이는 정답 값을 말한다", () => {
    for (const q of QUIZZES)
      if (q.step.ordered) expect(q.step.explain).toContain(`약 ${right(q)}`);
  });

  it("판을 다시 두면 표와 같은 턴에 멈춘다", () => {
    for (const { data } of QUIZZES)
      if (data.game)
        expect(replayGame(data.game).round.turn, data.asked.kind).toBe(ME);
  });
});
