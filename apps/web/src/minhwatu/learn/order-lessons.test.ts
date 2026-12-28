/*
 * 민화투 배우기 고급 판단 「광 먼저냐 약 먼저냐」 단원(learn/order-lessons.ts `orderLessonOnce`, docs/60-curriculum-minhwatu.md M11).
 * 설명 둘 뒤에 「미뤄도 안전한 카드」·「빼앗길 확률」 문제를 둔다.
 * 여기서는 기록이 지금 소스로 만든 것인지, 장면과 굴려 보기가 기준을 넘는지, 문제가 그 개념 하나 때문에 풀리는지(지름길·두 개념을
 * 모두 모르는 판정·정답 화면 자리·같은 단원 두 개념이 부딪히지 않음), 글 속 숫자가 엔진·카드 자료·기록과 맞는지(확률은 못 본
 * 카드를 늘어놓고 따로 셈), 그림이 장면과 맞는지 본다.
 */
import { createRng } from "@game/core/rng";
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import { unseenCards } from "@game/minhwatu-ai";
import {
  cardPoints,
  matchOnFloor,
  STANDARD_RULES,
  viewOf,
  YAK_CARDS,
  YAK_NAMES,
  yakList,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { enumerateOdds } from "@/hwatu/learn/count-enumerate-suite";
import { SE_TIMES } from "@/hwatu/learn/strategy-pick";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";
import { toneProblems } from "@/study/tone";

import { minhwatuLessons } from "../tutorial";
import RECORD from "./order-bench.json";
import { type OrderFact, toldOrder } from "./order-facts";
import {
  ORDER_RECORD,
  ORDER_STEP_FACTS,
  ORDER_STEP_PROBLEM,
  type OrderProblem,
} from "./order-lessons";
import {
  ALL_CONCEPTS,
  FULL,
  greedyPick,
  knowingWithout,
  ORDER_CONCEPTS,
  ORDER_LESSON_ID,
  orderNaiveAllRight,
  orderShortcutHits,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  splittingConcepts,
  stealChance,
} from "./order-quiz";
import {
  ORDER_OPTION_COUNT,
  ORDER_SELECT,
  orderOptionsOk,
  orderSelector,
} from "./order-select-suite";
import {
  orderSourceCount,
  orderSourceHash,
  strategySourceCount,
} from "./strategy-hash-suite";
import { CAPTION, pileLabel, ROW_NAMES } from "./yak-lessons";
import {
  ME,
  MIN_GAP,
  type Move,
  movesOf,
  problemKey,
  sameMove,
  screenOrder,
  shortcutOk,
  type YakScene,
} from "./yak-quiz";
import { unseenIds, worldOf } from "./yak-rollout-suite";
import { sceneProblems } from "./yak-select-suite";

const LESSONS = minhwatuLessons();
const LESSON = LESSONS.find((l) => l.id === ORDER_LESSON_ID);
if (!LESSON) throw new Error("광 먼저냐 약 먼저냐 단원이 없다");
const STEPS = LESSON.steps as (Explain | Quiz)[];
const TEXT = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : [])).join(
  "\n",
);

const PROBLEMS = ORDER_RECORD.problems;
const PROBLEM_STEPS = STEPS.flatMap((s) => {
  if (s.kind !== "quiz") return [];
  const data = ORDER_STEP_PROBLEM.get(s);
  return data ? [{ step: s, data }] : [];
});
const CASES = PROBLEMS.map(
  (p, i) => [`${i}번 ${p.concept} ${p.game}/${p.turn}`, p] as const,
);
const stepOf = (p: OrderProblem) => {
  const q = PROBLEM_STEPS.find((x) => x.data.problem === p);
  if (!q) throw new Error("단원에 없는 문제");
  return q.step;
};

/** 그 수로 먹을 바닥 카드(엔진 바닥 맞추기로 따로 셈) */
const floorTakenBy = (scene: YakScene, m: Move) => {
  const r = matchOnFloor(scene.floor, m.card, m.target);
  if (!r.ok) throw new Error(r.error);
  return r.took.filter((id) => id !== m.card);
};
const monthBy = (scene: YakScene, m: Move) =>
  monthOf(floorTakenBy(scene, m)[0] as string);
/** 그 달 카드 가운데 내 자리에서 보이는 장수(손패·바닥·먹은 패를 따로 셈) */
const seenOfMonth = (scene: YakScene, month: Month) =>
  [...scene.hand, ...scene.floor, ...scene.captured.flat()].filter(
    (id) => monthOf(id) === month,
  ).length;
/** 남(지우·하준)이 그 달 카드를 하나라도 쥐었을 확률: 못 본 카드를 늘어놓고 셈 */
const enumeratedSteal = (scene: YakScene, month: Month) =>
  enumerateOdds(unseenIds(scene), scene.hand.length * 2, month).held;
/** 그 곳(내 손패·먹은 패 모두)에 있는 그 달 카드 장수(장면에서 따로 셈) */
const countAt = (scene: YakScene, where: "hand" | "piles", month: Month) =>
  (where === "hand" ? scene.hand : scene.captured.flat()).filter(
    (id) => monthOf(id) === month,
  ).length;

describe("bench 기록과 단원 자리", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 order.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    // 「무엇을 먹을까」 기록의 소스 + 이 단원 판정·장면 고르기·빼앗길 확률 공용 셈·조합 찾기 4
    expect(orderSourceCount()).toBe(strategySourceCount() + 4);
    expect(RECORD.source).toBe(orderSourceHash());
  });

  it("기록의 문제는 모두 이 단원에 쓰이고, 개념마다 정한 수만큼이다", () => {
    expect(PROBLEM_STEPS.map((q) => q.data.index)).toEqual(
      PROBLEMS.map((_, i) => i),
    );
    for (const c of ORDER_CONCEPTS)
      expect(PROBLEMS.filter((p) => p.concept === c)).toHaveLength(
        ORDER_SELECT.perConcept[c],
      );
  });

  it("「뒤집을 카드와 남의 손패 확률」 바로 뒤, 「마지막 두 장」 앞에 설명 둘(「카드 점수와 약」·「먹는 차례」) → 문제", () => {
    const ids = LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("count-odds") + 1]).toBe(ORDER_LESSON_ID);
    expect(ids[ids.indexOf(ORDER_LESSON_ID) + 1]).toBe("last-two");
    expect(STEPS.map((s) => (s.kind === "explain" ? s.title : s.kind))).toEqual(
      ["카드 점수와 약", "먹는 차례", ...PROBLEMS.map(() => "quiz")],
    );
  });
});

describe("장면 고르기 기준", () => {
  it.each(CASES)(
    "%s: 장면은 화투 공용 판정과 판 흐름(장수·먹은 달 수·바닥 넉 장 없음)을 지난다",
    (_n, p) => {
      expect(sceneProblems(p.scene)).toEqual([]);
    },
  );

  it.each(CASES)(
    "%s: 굴린 수는 그 장면의 모든 수이고, 정답은 그 가운데 평균 1등이며 다른 보기보다 평균이 기준 넘게 높다",
    (_n, p) => {
      expect(p.comparison.stats.map((s) => s.move)).toEqual(
        JSON.parse(JSON.stringify(movesOf(p.scene))),
      );
      expect(p.comparison.worlds).toBe(ORDER_RECORD.worlds);
      expect(p.comparison.seed).toBe(p.game);
      expect(p.comparison.stats[p.comparison.best]?.move).toEqual(p.options[0]);
      for (const o of p.options.slice(1)) {
        const i = p.comparison.stats.findIndex((s) => sameMove(s.move, o));
        const g = p.comparison.gaps[i];
        expect(g?.diff).toBeGreaterThan(MIN_GAP);
        expect(Math.round((g?.diff ?? 0) * 10) / 10).toBeGreaterThan(MIN_GAP);
        expect(g?.diff).toBeGreaterThan(SE_TIMES * (g?.se ?? Infinity));
      }
    },
  );

  it.each(CASES)(
    "%s: 보기는 둘이나 셋이고, 모두 바닥 카드를 먹으며 먹는 바닥 카드의 달이 서로 다르다(엔진 바닥 맞추기로 따로 봄)",
    (_n, p) => {
      expect(p.options.length).toBeGreaterThanOrEqual(2);
      expect(p.options.length).toBeLessThanOrEqual(ORDER_OPTION_COUNT);
      expect(orderOptionsOk(p.scene, p.options, p.concept)).toBe(true);
      for (const o of p.options) {
        expect(o.target).toBeUndefined();
        expect(floorTakenBy(p.scene, o).length, o.card).toBeGreaterThan(0);
      }
      const months = p.options.map((o) => monthBy(p.scene, o));
      expect(new Set(months).size).toBe(months.length);
    },
  );

  it("한 판에서 문제 하나만 쓰고, 첫 차례 장면만이 아니라 먹은 패가 있는 장면도 섞는다", () => {
    expect(new Set(PROBLEMS.map((p) => p.game)).size).toBe(PROBLEMS.length);
    expect(
      PROBLEMS.filter((p) => p.scene.captured.flat().length > 0).length,
    ).toBeGreaterThanOrEqual(PROBLEMS.length / 2);
  });

  it("굴려 보기의 채움은 보이는 정보만 쓴다: 못 본 카드는 컴퓨터의 못 본 카드 셈과 같고, 채운 판에서 내 자리 화면은 장면과 같다", () => {
    for (const p of PROBLEMS) {
      const view = viewOf(worldOf(p.scene, createRng(7)), ME);
      expect(new Set(unseenIds(p.scene))).toEqual(new Set(unseenCards(view)));
      expect(view.hand).toEqual(p.scene.hand);
      expect(view.floor).toEqual(p.scene.floor);
      expect(view.captured).toEqual(p.scene.captured);
    }
  });
});

describe("판정: 빼앗길 확률", () => {
  // 10월 마지막 장(10q)을 내가 쥐고 있고 10a·10r은 내가 먹었다: 바닥의 10p는 미뤄도 안전하다(컴퓨터 시험과 같은 장면)
  const scene: YakScene = {
    hand: ["10q", "11g", "01p"],
    floor: ["10p", "11p", "01r"],
    captured: [["10a", "10r"], [], []],
  };

  it("그 달 남은 카드가 모두 보이면 빼앗길 확률은 0이고, 내 손패나 먹은 패를 빼지 않으면 0보다 크다", () => {
    expect(stealChance(scene, { card: "10q" }, FULL)).toBe(0);
    expect(
      stealChance(scene, { card: "10q" }, knowingWithout("hand")),
    ).toBeGreaterThan(0);
    expect(
      stealChance(scene, { card: "10q" }, knowingWithout("piles")),
    ).toBeGreaterThan(0);
  });

  it("못 본 그 달 카드가 있으면 남 두 사람이 하나라도 쥐었을 확률이다(늘어놓고 센 값과 같다)", () => {
    for (const card of ["11g", "01p"]) {
      const month = monthOf(card);
      expect(stealChance(scene, { card }, FULL)).toBeCloseTo(
        enumeratedSteal(scene, month),
        12,
      );
    }
  });

  it("오개념은 모든 달에 똑같이 걸린다: 내 손패를 빼지 않으면 손패에 같은 달이 있는 모든 달의 확률이 오른다", () => {
    const k = knowingWithout("hand");
    for (const card of ["10q", "11g", "01p"])
      expect(stealChance(scene, { card }, k), card).toBeGreaterThan(
        stealChance(scene, { card }, FULL),
      );
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(CASES)(
    "%s: 모든 개념을 아는 판정은 정답을, 그 개념만 모르는 판정은 둘째 보기를 고르고, 두 판정 모두 가름 폭이 넉넉하다",
    (_n, p) => {
      const moves = movesOf(p.scene).filter(
        (m) => !m.target && floorTakenBy(p.scene, m).length > 0,
      );
      expect(pickWith(p.scene, p.options, FULL)).toBe(0);
      expect(pickMargin(p.scene, moves, FULL)).toBeGreaterThanOrEqual(
        PICK_MARGIN,
      );
      const naive = knowingWithout(p.concept);
      expect(pickWith(p.scene, p.options, naive)).toBe(1);
      expect(pickMargin(p.scene, moves, naive)).toBeGreaterThanOrEqual(
        PICK_MARGIN,
      );
    },
  );

  it.each(CASES)(
    "%s: 문제는 그 개념 하나로만 갈린다(같은 단원 다른 개념, 앞 전략 단원 개념만 모르는 판정은 정답을 고른다)",
    (_n, p) => {
      expect(splittingConcepts(p.scene, p.options)).toEqual([p.concept]);
      for (const c of ALL_CONCEPTS.filter((x) => x !== p.concept))
        expect(pickWith(p.scene, p.options, knowingWithout(c)), c).toBe(0);
    },
  );

  it.each(CASES)(
    "%s: 그 개념의 곳(내 손패·먹은 패)에 둘째 보기가 먹을 달 카드가 정답 달보다 많고, 정답이 먹을 달은 빼앗길 수 있다(장면에서 따로 셈)",
    (_n, p) => {
      const [a, n] = p.options.map((o) => monthBy(p.scene, o)) as Month[];
      expect(countAt(p.scene, p.concept, n as Month)).toBeGreaterThan(
        countAt(p.scene, p.concept, a as Month),
      );
      expect(seenOfMonth(p.scene, a as Month)).toBeLessThan(4);
      expect(enumeratedSteal(p.scene, a as Month)).toBeGreaterThan(
        enumeratedSteal(p.scene, n as Month),
      );
    },
  );

  it.each(CASES)(
    "%s: 빼앗길 수 있는지 보지 않고 얻을 값만 보는 풀이(「무엇을 먹을까」 판정)는 틀린다",
    (_n, p) => {
      expect(greedyPick(p.scene, p.options)).not.toBe(0);
    },
  );

  const sel = orderSelector(ORDER_SELECT);
  const problemOf = (q: (typeof PROBLEM_STEPS)[number]) => ({
    options: q.data.problem.options,
    at: q.step.answer,
    scene: q.data.problem.scene,
    concept: q.data.problem.concept,
  });

  it("묶음 검사(화투 공용 groupFaults)는 단원과 개념 묶음에서 걸리는 곳이 없다(지름길, 두 개념을 모두 모르는 판정, 정답 화면 자리와 차례 지름길)", () => {
    expect(groupFaults(PROBLEM_STEPS.map(problemOf), sel)).toEqual([]);
  });

  it("문제의 정답 화면 자리는 기록에 남긴 자리이고, 장면 고르기와 같은 공용 셈(lessonSlots)으로 다시 정해도 같다", () => {
    expect(PROBLEM_STEPS.map((q) => q.step.answer)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
    expect(lessonSlots(ORDER_LESSON_ID, PROBLEMS, sel)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
  });

  it("어느 지름길 풀이도 단원·개념 묶음 문제의 3분의 1 넘게 틀리고(가져오는 카드 종류·점수, 약 카드, 화면 보기 차례 등), 두 개념을 모두 모르는 판정은 반 넘게 틀린다", () => {
    for (const q of PROBLEM_STEPS)
      expect(q.data.order).toEqual(
        screenOrder(
          q.data.problem.options.length,
          q.step.answer,
          problemKey(q.data.problem),
        ),
      );
    const groups = [
      PROBLEM_STEPS,
      ...ORDER_CONCEPTS.map((c) =>
        PROBLEM_STEPS.filter((q) => q.data.problem.concept === c),
      ),
    ];
    for (const g of groups) {
      const hits = orderShortcutHits(g.map(problemOf));
      for (const name of [
        "가져오는 카드 종류 고른다 gwang",
        "가져오는 카드 점수가 가장 큰 보기",
        "먹는 카드 점수가 가장 큰 보기",
        "약 카드를 먹는 보기",
      ])
        expect(hits.get(name), name).toBeDefined();
      const tooEasy = [...hits].filter(([, h]) => !shortcutOk(h, g.length));
      expect(tooEasy).toEqual([]);
      const naiveRight = g.filter((q) =>
        orderNaiveAllRight(q.data.problem.scene, q.data.problem.options),
      ).length;
      expect(naiveRight).toBeLessThan(g.length / 2);
    }
  });
});

/** 근거 항목의 값을 엔진·카드 자료·장면·기록으로 따로 센다 */
const KIND_LABEL = { gwang: "광", animal: "열끗", ribbon: "띠", pi: "피" };
function computed(fact: OrderFact): string {
  switch (fact.kind) {
    case "kindPoints": {
      const pts = new Set(
        HWATU_DECK.filter((c) => c.kind === fact.card).map((c) =>
          cardPoints(c.id),
        ),
      );
      expect(pts.size).toBe(1);
      return `${[...pts][0]}점`;
    }
    case "yakValue":
      return `${yakList(STANDARD_RULES).find((y) => y.id === fact.yak)?.value}점`;
    case "yakSize":
      return `${YAK_CARDS[fact.yak].length}장`;
    case "yakMonth":
      return `${monthOf(YAK_CARDS[fact.yak][fact.index] as string)}월`;
    case "yakWorth":
      // 셋이서: 약 점수 × 받는 사람 둘
      return `${(yakList(STANDARD_RULES).find((y) => y.id === fact.yak)?.value ?? 0) * 2}점`;
    case "points":
      return `${fact.cards.reduce((n, id) => n + cardPoints(id), 0)}점`;
    case "worlds":
      return `${RECORD.worlds}번`;
    case "minGap":
      return `${MIN_GAP}점`;
    case "seTimes":
      return `${SE_TIMES}배`;
    case "card":
      return `${monthOf(fact.id)}월 ${KIND_LABEL[cardOf(fact.id).kind]}`;
    case "gap": {
      const p = PROBLEMS[fact.problem];
      const o = p?.options[fact.option];
      const i =
        p?.comparison.stats.findIndex((s) => o && sameMove(s.move, o)) ?? -1;
      return `${(Math.round((p?.comparison.gaps[i]?.diff ?? Number.NaN) * 10) / 10).toFixed(1)}점`;
    }
    case "perMonth": {
      const sizes = new Set(
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(
          (m) => HWATU_DECK.filter((c) => c.month === m).length,
        ),
      );
      expect(sizes.size).toBe(1);
      return `${[...sizes][0]}장`;
    }
    case "left":
      return `${4 - seenOfMonth(fact.scene, fact.month)}장`;
    case "inHand":
      return `${countAt(fact.scene, "hand", fact.month)}장`;
    case "inPiles":
      return `${countAt(fact.scene, "piles", fact.month)}장`;
    case "steal":
      return `${Math.round(enumeratedSteal(fact.scene, monthBy(fact.scene, fact.move)) * 100)}%`;
    default:
      throw new Error(`이 단원에 없을 근거 항목: ${fact.kind}`);
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·카드 자료·기록으로 다시 센다", () => {
  const facts = STEPS.flatMap((s) => ORDER_STEP_FACTS.get(s) ?? []);

  it.each(facts.map((f, i) => [`${i} ${f.kind} ${toldOrder(f)}`, f] as const))(
    "%s",
    (_t, fact) => {
      expect(fact.shown).toBe(computed(fact));
    },
  );

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
    for (const st of STEPS) {
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, ...st.options, st.explain].join("\n");
      for (const fact of ORDER_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldOrder(fact), "");
      // 「100%에서 … 빼서 세요」는 확률의 정의라 남긴다
      rest = rest.replace("100%에서", "");
      // 「○월 카드」의 달은 바로 앞 카드 이름(근거 항목)과 같은 달이다(아래 시험이 본다)
      rest = rest.replace(/(?<![\d*])\d{1,2}월 카드는/g, "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  it("풀이의 「○월 카드는」은 그 보기가 먹을 바닥 카드의 달이다", () => {
    for (const { step, data } of PROBLEM_STEPS) {
      const months = [
        ...step.explain.matchAll(/(?<![\d*])(\d{1,2})월 카드는/g),
      ].map((m) => Number(m[1]));
      expect(months).toEqual(
        data.order.map((i) =>
          monthBy(data.problem.scene, data.problem.options[i] as Move),
        ),
      );
    }
  });

  it("일부러 두 숫자를 맞바꾸면 다시 센 값과 어긋난다", () => {
    const steals = facts.filter((f) => f.kind === "steal");
    const a = steals[0];
    const b = steals.find((f) => f.shown !== a?.shown);
    if (!a || !b) throw new Error("맞바꿀 확률이 없다");
    expect({ ...a, shown: b.shown }.shown).not.toBe(computed(a));
  });

  it.each(PROBLEM_STEPS.map((q, i) => [`${i}번 문제`, q] as const))(
    "%s: 풀이에 보인 차이는 보기마다 하나씩, 모두 기준 점수 넘게",
    (_n, { step, data }) => {
      const gaps = (ORDER_STEP_FACTS.get(step) ?? []).filter(
        (f) => f.kind === "gap",
      );
      expect(gaps).toHaveLength(data.problem.options.length - 1);
      for (const g of gaps)
        expect(Number(g.shown.replace("점", ""))).toBeGreaterThan(MIN_GAP);
    },
  );
});

describe("질문이 말하는 장면은 그림과 맞고, 풀이는 장면 사실만 말한다", () => {
  it.each(CASES)(
    "%s: 그림은 내 손패·바닥·자리마다 먹은 패, 보기 카드에만 가·나·다, 그림 위와 물음에 인원과 기본 규칙",
    (_n, p) => {
      const step = stepOf(p);
      const order = ORDER_STEP_PROBLEM.get(step)?.order ?? [];
      expect(step.scene?.caption).toBe(CAPTION);
      expect(step.question).toContain("셋이서 기본 규칙으로");
      const rows = step.scene?.rows ?? [];
      expect(rows.map((r) => r.label)).toEqual([
        ROW_NAMES.hand,
        ROW_NAMES.floor,
        ...p.scene.captured.map((_, s) => pileLabel(s)),
      ]);
      expect(rows[0]?.cards.map((c) => c.id)).toEqual(p.scene.hand);
      expect(rows[1]?.cards.map((c) => c.id)).toEqual(p.scene.floor);
      p.scene.captured.forEach((pile, s) => {
        expect(rows[s + 2]?.cards.map((c) => c.id)).toEqual(pile);
      });
      const tagged = (rows[0]?.cards ?? []).filter((c) => "tag" in c && c.tag);
      for (const c of tagged)
        expect(
          TAGS[order.indexOf(p.options.findIndex((o) => o.card === c.id))],
        ).toBe((c as { tag?: string }).tag);
      expect(tagged).toHaveLength(p.options.length);
    },
  );

  it.each(CASES)(
    "%s: 풀이는 보기마다 그 달 카드가 내 손패·먹은 패에 몇 장인지와, 미뤄도 안전한지 아니면 못 본 카드 장수와 빼앗길 확률을 말한다(장면에서 따로 셈)",
    (_n, p) => {
      const step = stepOf(p);
      for (const o of p.options) {
        const month = monthBy(p.scene, o);
        const hand = countAt(p.scene, "hand", month);
        const piles = countAt(p.scene, "piles", month);
        const where = `내 손패에 **${hand}장**${piles > 0 ? `, 먹은 패에 **${piles}장**` : ""} 있`;
        const left = 4 - seenOfMonth(p.scene, month);
        expect(hand, "그 달 카드를 내 손패에서 낸다").toBeGreaterThan(0);
        if (left === 0)
          expect(step.explain).toContain(
            `${month}월 카드는 ${where}어 못 본 카드가 없으니, 미뤄도 안전해요.`,
          );
        else
          expect(step.explain).toContain(
            `${month}월 카드는 ${where}고 못 본 카드가 **${left}장** 남아`,
          );
      }
    },
  );

  it.each(CASES)(
    "%s: 풀이는 그 개념의 곳(내 손패·먹은 패)을 짚는다",
    (_n, p) => {
      const where = p.concept === "hand" ? "내 손패" : "먹은 패";
      expect(stepOf(p).explain).toContain(`${where}에 같은 달 카드가`);
      expect(stepOf(p).explain).toContain(
        `${where}의 같은 달 카드를 못 본 카드에서 빼지 않으면 그 카드`,
      );
    },
  );
});

describe("셋째 보기 풀이", () => {
  it.each(CASES.filter(([, p]) => p.options.length > 2))(
    "%s: 셋째 보기는 미뤄도 안전하거나, 정답보다 빼앗길 확률이 작거나, 빼앗길 확률이 같거나 커도 카드 점수와 약으로 얻을 값이 작다고 말하고 그 말이 맞다(늘어놓고 셈)",
    (_n, p) => {
      const step = stepOf(p);
      const order = ORDER_STEP_PROBLEM.get(step)?.order ?? [];
      const ra = enumeratedSteal(
        p.scene,
        monthBy(p.scene, p.options[0] as Move),
      );
      for (const [i, o] of p.options.entries()) {
        if (i < 2) continue;
        const name = `${TAGS[order.indexOf(i)]} 카드`;
        const a = `${TAGS[order.indexOf(0)]} 카드`;
        const r = enumeratedSteal(p.scene, monthBy(p.scene, o));
        const naiveSafe =
          enumeratedSteal(p.scene, monthBy(p.scene, p.options[1] as Move)) ===
          0;
        if (r === 0)
          expect(step.explain).toContain(
            naiveSafe
              ? `${name}도 ${TAGS[order.indexOf(1)]} 카드처럼 미뤄도 안전해요.`
              : `${name}는 미뤄도 안전해요.`,
          );
        else if (r < ra - 1e-9)
          expect(step.explain).toContain(
            `${name}는 ${a}보다 빼앗길 확률이 작아요.`,
          );
        else if (r > ra + 1e-9)
          expect(step.explain).toContain(
            `${name}는 ${a}보다 빼앗길 확률은 크지만 얻을 값이 작아요.`,
          );
        else
          expect(step.explain).toContain(
            `${name}는 ${a}와 빼앗길 확률은 같지만 얻을 값이 작아요.`,
          );
      }
    },
  );
});

describe("단원은 아무 차례로 시작할 수 있다", () => {
  it("두 개념과 미루면 잃을 값, 빼앗길 확률, 미뤄도 안전한 카드는 이 단원 설명 쪽에 있다", () => {
    expect(TEXT).toMatch(/\*\*미루면 잃을 값\*\*이라고/);
    expect(TEXT).toMatch(
      /\*\*빼앗길 확률\*\*: 바닥 카드와 같은 달에 못 본 카드가 있으면/,
    );
    expect(TEXT).toMatch(
      /\*\*내 손패도 세기\*\*: 못 본 그 달 카드를 셀 때 내 손패의 같은 달 카드를 빼요/,
    );
    expect(TEXT).toMatch(
      /\*\*먹은 패도 세기\*\*: 나·지우·하준의 먹은 패에 있는 같은 달 카드도 빼요/,
    );
    expect(TEXT).toMatch(
      /\*\*미뤄도 안전한 카드\*\*: 그렇게 빼고 나니 못 본 그 달 카드가 하나도 없으면/,
    );
    // 단원 제목과 설명을 잇는 첫 문장
    expect(TEXT).toMatch(
      /광이든 약 카드든, 어느 카드를 먼저 먹을지는 카드 종류보다 그 카드를 다음 차례로 미뤄도 되는지가 먼저예요\./,
    );
  });

  it("문제가 기대는 규칙(먹는 법, 카드 종류와 점수, 기본 규칙의 약 여섯, 죽은 약), 못 본 카드가 고르게 섞였다는 가정, 셈이 어림이라는 것, 정답을 정한 방법을 이 단원이 알린다", () => {
    expect(TEXT).toMatch(/짝을 지어 가져오고/);
    expect(TEXT).toMatch(
      /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류예요/,
    );
    for (const { id } of yakList(STANDARD_RULES))
      expect(TEXT).toContain(`**${YAK_NAMES[id]}**(`);
    expect(TEXT).toMatch(/\*\*죽은 약\*\*이라고/);
    expect(TEXT).toMatch(/고르게 섞여 있다고 봐요/);
    expect(TEXT).toMatch(/뒤집은 카드로 먹어 가는 경우는 넣지 않았고/);
    expect(TEXT).toMatch(/다른 사람이 보통 실력으로 친다고 볼 때의 답이에요/);
  });
});

describe("글", () => {
  it("설명·물음·풀이 글은 해요체 마침표·물음표 문장이다", () => {
    const texts = STEPS.flatMap((s) =>
      s.kind === "explain" ? s.body : [s.question, s.explain],
    );
    expect(toneProblems(texts)).toEqual([]);
  });
});
