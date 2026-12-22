// 마이티 중급 3 「바닥 카드와 남은 카드의 확률」(odds-lessons.ts). 정답을 될 수 있는 판을 모두 세어 구한 확률과 견주고,
// 문제마다 가르치는 개념 하나만 모르는 셈은 틀리고 다른 개념만 모르는 셈은 맞히는지, 겉모습 지름길과 설명 글 속 수를 본다.
import {
  type Card,
  fullDeck,
  isDealMiss,
  isPointCard,
  rankPower,
  type Suit,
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
import {
  ME,
  RECORD_RULES,
  type RecordGame,
  replayGame,
  sceneOf,
} from "./mighty-record";
import { neighborGuessFaults, repeatedAnswers } from "./neighbor-answers-suite";
import { countWorlds, type Found } from "./odds-exact-suite";
import {
  about,
  COMBO_CHOICES,
  COMBO_QUESTION,
  DEAL_MISS,
  DEAL_MISS_CHOICES,
  ODDS_EXAMPLES,
  ODDS_LESSON_ID,
  ODDS_PROBLEMS,
  ODDS_STEP_DATA,
  type OddsProblem,
} from "./odds-lessons";
import { nearestGap } from "./odds-options";
import {
  COMPARE_WRONG,
  compareAnswer,
  compareValues,
  holdersOf,
  isCompare,
  type Layout,
  layoutOf,
  nearestOption,
  ODDS_CONCEPTS,
  type OddsConcept,
  SHARE_WRONG,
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
import { callerOf, jokerDenials } from "./void-quiz";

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

/** 그 무늬로 시작했을 때 누군가 간을 칠 수 있을 확률을 판을 모두 세어: 기루다가 있고 그 무늬가 없는 사람이 있는 판 */
function ruffShare(game: RecordGame, suit: Suit): number {
  const kiruda = sceneOf(game).view.goal?.kiruda;
  const { hits, all } = countWorlds(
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
}

/** 그 카드로 시작했을 때의 확률을 판을 모두 세어 */
function countedCompare({ data }: Quiz): number[] {
  const { asked, game, layout, scene } = data;
  if (!game || !scene || !isCompare(asked))
    throw new Error("견주는 문제가 아니다");
  return asked.cards.map((card) => {
    const suit = suitOf(card) as Suit;
    if (asked.kind === "ruff") return ruffShare(game, suit);
    const { hits, all } = countWorlds(
      game,
      (c) => c === topUnseen(layout, suit),
      (f) => f[asked.seat]?.length === 1,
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

  it.each(EACH.filter(([, q]) => !isCompare(q.data.asked)))(
    "%s: 개념 하나를 모르고 셈한 값마다 가장 가까운 보기가 하나로 뚜렷하다",
    (_n, { data }) => {
      if (isCompare(data.asked)) return;
      for (const c of ODDS_CONCEPTS) {
        const v = shareValue(data.layout, data.asked, without(c, data.tells));
        const near = Math.min(...data.values.map((x) => Math.abs(x - v)));
        expect(nearestGap(data.values, v), `${c} ${v}`).toBeGreaterThan(
          Math.max(0.02, near),
        );
      }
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
    // 판정 자료가 없는 퀴즈는 조합 문제와 딜미스 문제 둘이다
    expect(problems).toHaveLength(QUIZZES.length + 2);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("물음 앞 도움 문장이나 앞 문제의 정답 글로는 답을 좁히지 못한다", () => {
    const groups = asideGroups(
      STEPS,
      (step) => ODDS_STEP_DATA.get(step)?.asked.kind ?? "세기",
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
    expect(neighborGuessFaults(problems)).toEqual([]);
    expect(repeatedAnswers(problems)).toEqual([]);
  });

  const P = ODDS_PROBLEMS;
  /** 개념이 이어지는 쪽끼리 묶은 퍼센트 문제 */
  const GROUPS: Record<string, readonly OddsProblem[]> = {
    칸: [...P.size, ...P.buried],
    바닥: [...P.three, ...P.any],
    갈림: [...P.two, ...P.gather, ...P.apart, ...P.pair],
    "없는 무늬": [...P.void, ...P.voidSplit, ...P.filled],
  };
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
      for (const [group, list] of Object.entries(GROUPS)) {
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
        [...body.matchAll(/\d+(?:\.\d+)?(?:%|판|가지)/g)].map((m) => m[0]),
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
  /** 그 카드가 그 사람에게 있을 확률을 판을 모두 세어 */
  const share = (game: RecordGame, card: Card, seat: number) => {
    const { hits, all } = countWorlds(
      game,
      (c) => c === card,
      (f) => f[seat]?.length === 1,
    );
    return Number(hits) / Number(all);
  };
  /** 네 사람이 `h`장씩 들었을 때 찾는 카드가 그 모양으로 갈릴 확률 */
  const shape = (h: number, s: number[]) =>
    oddsValue(splitShape([h, h, h, h], s));
  /** 바닥 3장에 찾는 `n`장 가운데 하나라도 있을 확률 */
  const inKitty = (n: number) => oddsValue(anyIn(3, 43, n));
  /** 바닥 첫 쪽의 5장짜리 예를 글자로 늘어놓은 것 */
  const letters = [..."가나다라마"];
  const triples = letters.flatMap((a, i) =>
    letters
      .slice(i + 1)
      .flatMap((b, j) => letters.slice(i + j + 2).map((c) => `${a}${b}${c}`)),
  );
  const { cells, void: empty, ruff } = ODDS_EXAMPLES;

  /** 설명 쪽마다 글에 나오는 차례대로, 글과 따로 구한 퍼센트. 「0%에서 100%까지」·「100%에서 빼요」의 끝값만 그대로 적는다 */
  const PERCENTS: Record<string, () => string[]> = {
    "못 본 카드가 있을 칸": () => ["0%", "100%", about(share(cells, "HK", 1))],
    "주공이 아닐 때의 칸": () => [about(5 / 23)],
    "경우를 세는 법": () => [],
    "바닥 3장에 있을 확률": () => [
      about(triples.filter((t) => t.includes("가")).length / triples.length),
      about(inKitty(1)),
      "7%",
      `${3 * 7}%`,
      about(inKitty(3)),
    ],
    "여러 장 가운데 하나라도 있을 확률": () => [
      "7%",
      `${10 * 7}%`,
      about(inKitty(10)),
      "100%",
      about(1 - inKitty(10)),
      "100%",
      about(inKitty(10)),
    ],
    "두 장이 몰릴까, 갈릴까": () => [
      about(shape(5, [2])),
      about(1 / 4),
      about(shape(10, [2])),
      about(shape(3, [2])),
    ],
    "세 장이 몰릴까, 갈릴까": () => [about(shape(5, [1, 1, 1]))],
    "두 장과 한 장으로 갈릴 때": () => [],
    "없는 무늬를 알 때": () => [about(share(empty, "DJ", 1))],
    "손이 다른 무늬로 찬 사람": () => [
      about(share(empty, "H10", 2)),
      about(6 / 24),
      about(share(empty, "H10", 1)),
    ],
    "간을 맞지 않을 카드 고르기": () =>
      (["S", "D"] as const).map((suit) => about(ruffShare(ruff, suit))),
    "프렌드에게 선 넘기기": () => [],
    "딜미스는 얼마나 자주 나올까": () => [`약 ${DEAL_MISS.one * 100}%`],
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

  it("칸 쪽: 남은 장수와 못 본 카드 장수가 판과 같다", () => {
    const l = layoutOf(sceneOf(cells));
    expect(l.seats.map((s) => s.size)).toEqual([3, 3, 3, 3]);
    expect(l.unseen).toHaveLength(12);
    expect(l.unseen).toContain("HK");
    expect(l.voids).toEqual([]);
  });

  it("설명과 문제의 판에는 남은 조커가 누구에게 없는지 드러난 것이 없다", () => {
    const scenes = [
      ...Object.values(ODDS_EXAMPLES).map((game) => sceneOf(game)),
      ...QUIZZES.flatMap((q) => q.data.scene ?? []),
    ];
    const held = scenes.filter((s) => layoutOf(s).unseen.includes("JK"));
    expect(held.length).toBeGreaterThan(0);
    for (const scene of held) {
      expect(jokerDenials(scene).filter((d) => d.seat !== ME)).toEqual([]);
      expect(callerOf(scene, "JK")).toEqual([]);
    }
  });

  it("칸 수만 본다고 풀이한 문제의 판: 못 본 카드에 기루다와 조커가 없고, 못 본 카드가 남은 무늬는 누구에게 없는지 드러나지 않았다", () => {
    const own = QUIZZES.filter((q) =>
      q.step.explain.includes("네 사람의 칸 수만 봐요"),
    );
    expect(own.map((q) => q.data.concept)).toEqual(["one"]);
    for (const { data, step } of own) {
      expect(step.explain).toContain(
        "못 본 카드에 기루다도 조커도 없고, 남은 무늬가 누구에게 없는지는 아직 몰라요.",
      );
      const { unseen, voids } = data.layout;
      const kiruda = data.scene?.view.goal?.kiruda as Suit;
      expect(inSuit(unseen, kiruda)).toEqual([]);
      expect(unseen).not.toContain("JK");
      // `voids`는 못 본 카드가 남은 무늬만 담는다
      expect(voids).toEqual([]);
    }
  });

  it("없는 무늬 쪽의 판과 문제: 그 무늬가 있을 수 있는 사람에게 못 본 카드가 남은 다른 무늬가 없는지는 드러나지 않았다", () => {
    // 두 무늬를 견주는 문제는 사람을 빼고 세지 않아 이 조건과 상관없다
    const own = QUIZZES.filter(
      ({ data }) => data.concept === "void" && !isCompare(data.asked),
    );
    expect(own.length).toBeGreaterThan(0);
    const boards: [string, Layout, Suit][] = [
      ["설명", layoutOf(sceneOf(empty)), "D"],
      ...own.map(({ name, data }): [string, Layout, Suit] => {
        const { asked } = data;
        const card = "card" in asked ? asked.card : asked.cards[0];
        return [name, data.layout, suitOf(card as Card) as Suit];
      }),
    ];
    for (const [name, l, suit] of boards) {
      const holders = holdersOf(l, suit).map((p) => p.seat);
      expect(holders.length, name).toBeLessThan(l.seats.length);
      expect(
        l.voids.filter((v) => holders.includes(v.seat)),
        name,
      ).toEqual([]);
    }
  });

  it("경우 쪽과 바닥 쪽: 늘어놓은 바닥과 조합 수가 맞는다", () => {
    const count = body("경우를 세는 법");
    expect(count).toContain(`${triples.join("·")} ${triples.length}가지`);
    expect(choose(5, 3)).toBe(BigInt(triples.length));
    expect(count).toContain("5 × 4 × 3 = 60가지");
    expect(count).toContain("60 ÷ 6 = 10가지");
    const kitty = body("바닥 3장에 있을 확률");
    const withFirst = triples.filter((t) => t.includes("가"));
    expect(kitty).toContain(`${withFirst.join("·")} ${withFirst.length}가지`);
    expect((43 * 42 * 41) / 6).toBe(12341);
    expect([choose(43, 3), choose(42, 2)]).toEqual([12341n, 861n]);
    expect(kitty).toContain("43 × 42 × 41 ÷ 6 = 12,341가지");
    expect(kitty).toContain("42 × 41 ÷ 2 = 861가지");
    expect(kitty).toContain("열네 번에 한 번");
    expect(Math.round(1 / inKitty(1))).toBe(14);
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
    same(
      "여러 장 가운데 하나라도 있을 확률",
      "33/43 × 32/42 × 31/41",
      [
        [33, 43],
        [32, 42],
        [31, 41],
      ],
      oddsValue(noneIn(3, 43, 10)),
    );
    const two = "두 장이 몰릴까, 갈릴까";
    same(two, "4/19", [[4, 19]], shape(5, [2]));
    same(two, "9/39", [[9, 39]], shape(10, [2]));
    same(two, "2/11", [[2, 11]], shape(3, [2]));
    same(
      "세 장이 몰릴까, 갈릴까",
      "15/19 × 10/18",
      [
        [15, 19],
        [10, 18],
      ],
      shape(5, [1, 1, 1]),
    );
    same(
      "두 장과 한 장으로 갈릴 때",
      "4/19 × 15/18 × 3",
      [
        [4, 19],
        [15, 18],
      ],
      shape(5, [2, 1]),
      3,
    );
  });

  it("없는 무늬 두 쪽: 남은 장수와 ◆ 장수가 판과 같다", () => {
    const l = layoutOf(sceneOf(empty));
    expect(l.seats.map((s) => s.size)).toEqual([6, 6, 6, 6]);
    expect(l.unseen).toHaveLength(24);
    expect(inSuit(l.unseen, "D")).toHaveLength(2);
    expect(l.voids.map((v) => `${v.seat}${v.suit}`).sort()).toEqual([
      "2D",
      "3D",
    ]);
  });

  it("간 쪽: 못 본 기루다 한 장, ♠ 8장, ◆ 3장이 판과 같다", () => {
    const l = layoutOf(sceneOf(ruff));
    expect(body("간을 맞지 않을 카드 고르기")).toContain(
      "기루다는 ♣이고 못 본 기루다는 한 장뿐이에요. 못 본 ♠는 8장, ◆는 3장",
    );
    expect(
      (["C", "S", "D"] as const).map((s) => inSuit(l.unseen, s).length),
    ).toEqual([1, 8, 3]);
    expect(sceneOf(ruff).view.goal?.kiruda).toBe("C");
    expect(l.unseen).not.toContain("JK");
  });

  it("조합 문제: 정답은 여덟 장의 짝을 모두 늘어놓은 수다", () => {
    const step = STEPS.find(
      (s) => s.kind === "quiz" && s.question === COMBO_QUESTION,
    );
    if (step?.kind !== "quiz") throw new Error("조합 문제가 없다");
    let pairs = 0;
    for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) pairs++;
    expect(COMBO_CHOICES[step.answer]?.ways).toBe(pairs);
    expect(COMBO_CHOICES.map((c) => c.ways)).toEqual([7, 8 * 2, pairs, 8 * 7]);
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

  it("풀이는 정답 값을 말하고, 딱 떨어지는 값에는 「약」을 붙이지 않는다", () => {
    for (const q of QUIZZES) {
      if (!q.step.ordered) continue;
      const value = q.data.values[q.step.answer] as number;
      expect(q.step.explain, q.name).toContain(about(value));
      if (about(value) === right(q))
        expect(q.step.explain, q.name).not.toContain(`약 ${right(q)}`);
    }
    expect([about(2 / 5), about(1 / 4), about(3 / 8)]).toEqual([
      "40%",
      "25%",
      "약 38%",
    ]);
  });

  it("탑이 프렌드에게 있을 확률을 견주는 풀이는 없는 무늬를 몰랐을 때의 값에서 오르내린 것을 잇는다", () => {
    const q = QUIZZES.find(
      ({ data }) => data.asked.kind === "pass" && data.concept === "void",
    );
    expect(q?.step.explain).toMatch(
      /5 ÷ 20, 25%예요\. ♥K는 지호의 칸을 빼고 세니 약 33%로 올라가요\. .+ ◆K는 약 21%로 내려가요\.$/,
    );
  });

  it("판을 다시 두면 표와 같은 턴에 멈춘다", () => {
    for (const { data } of QUIZZES)
      if (data.game)
        expect(replayGame(data.game).round.turn, data.asked.kind).toBe(ME);
  });
});
