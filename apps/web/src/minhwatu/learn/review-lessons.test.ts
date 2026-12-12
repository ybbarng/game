// 민화투 고급 판단 「복기」 단원(docs/60-curriculum-minhwatu.md M13): bench 기록, 장면 고르기 기준, 개념 짝, 지름길, 글 속 숫자.
import { cardOf, HWATU_DECK, monthOf } from "@game/hwatu";
import {
  cardPoints,
  matchOnFloor,
  STANDARD_RULES,
  YAK_CARDS,
  YAK_NAMES,
  type YakId,
  yakList,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import type { Verdict } from "@/game/kit";
import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { SE_TIMES } from "@/hwatu/learn/strategy-pick";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";
import { toneProblems } from "@/study/tone";

import { minhwatuLessons } from "../tutorial";
import { VERDICT_STEPS, verdictOf } from "../verdict";
import RECORD from "./review-bench.json";
import { type ReviewFact, toldReview } from "./review-facts";
import {
  REVIEW_RECORD,
  REVIEW_STEP_FACTS,
  REVIEW_STEP_PROBLEM,
  REVIEW_STEP_VERDICT,
  type ReviewProblem,
} from "./review-lessons";
import {
  badMargin,
  badWith,
  FULL,
  knowingWithout,
  PICK_MARGIN,
  REVIEW_CONCEPTS,
  REVIEW_LESSON_ID,
  reviewNaiveAllRight,
  reviewShortcutHits,
  reviewSplitting,
} from "./review-quiz";
import {
  plainMoves,
  REVIEW_SELECT,
  reviewOptionsOk,
  reviewSelector,
} from "./review-select-suite";
import {
  BOUNDARY_WAYS,
  VERDICT_CONCEPT,
  VERDICTS as VERDICTS_ORDER,
  valueShortcutHits,
  verdictLabel,
  verdictOptions,
  verdictWith,
  WAY_NAMES,
  WRONG_WAYS,
} from "./review-verdict";
import { greedyOf, verdictFaults } from "./review-verdict-suite";
import {
  reviewSourceCount,
  reviewSourceHash,
  strategySourceCount,
} from "./strategy-hash-suite";
import { CAPTION, pileLabel, ROW_NAMES } from "./yak-lessons";
import {
  ME,
  type Move,
  movesOf,
  problemKey,
  sameMove,
  screenOrder,
  shortcutOk,
  type YakScene,
} from "./yak-quiz";
import { sceneProblems } from "./yak-select-suite";

const LESSONS = minhwatuLessons();
const LESSON = LESSONS.find((l) => l.id === REVIEW_LESSON_ID);
if (!LESSON) throw new Error("복기 단원이 없다");
const STEPS = LESSON.steps as (Explain | Quiz)[];
const TEXT = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : [])).join(
  "\n",
);

const PROBLEMS = REVIEW_RECORD.problems;
const PROBLEM_STEPS = STEPS.flatMap((s) => {
  if (s.kind !== "quiz") return [];
  const data = REVIEW_STEP_PROBLEM.get(s);
  return data ? [{ step: s, data }] : [];
});
const VERDICTS = REVIEW_RECORD.verdict.problems;
const VERDICT_STEPS_LIST = STEPS.flatMap((s) => {
  if (s.kind !== "quiz") return [];
  const data = REVIEW_STEP_VERDICT.get(s);
  return data ? [{ step: s, data }] : [];
});
const CASES = PROBLEMS.map(
  (p, i) => [`${i}번 ${p.concept} ${p.game}/${p.turn}`, p] as const,
);
const stepOf = (p: ReviewProblem) => {
  const q = PROBLEM_STEPS.find((x) => x.data.problem === p);
  if (!q) throw new Error("단원에 없는 문제");
  return q.step;
};
const tagsOf = (p: ReviewProblem) => {
  const order = REVIEW_STEP_PROBLEM.get(stepOf(p))?.order ?? [];
  return p.options.map((_, i) => `${TAGS[order.indexOf(i)]} 카드`);
};

/** 그 수로 먹을 바닥 카드(엔진 바닥 맞추기로 따로 셈) */
const floorTakenBy = (scene: YakScene, m: Move) => {
  const r = matchOnFloor(scene.floor, m.card, m.target);
  if (!r.ok) throw new Error(r.error);
  return r.took.filter((id) => id !== m.card);
};
/** 그 약 카드를 먹은 자리들(장면에서 따로 셈) */
const holders = (scene: YakScene, yak: YakId) =>
  scene.captured.flatMap((pile, s) =>
    pile.some((id) => YAK_CARDS[yak].includes(id)) ? [s] : [],
  );
/** 기본 규칙 약 가운데 그 카드가 드는 약 */
const yaksOfCard = (card: string) =>
  yakList(STANDARD_RULES)
    .map((y) => y.id)
    .filter((y) => YAK_CARDS[y].includes(card));
/** 그 카드가 드는 약 가운데 남 한 사람만 그 약 카드를 먹은 약(장면에서 따로 셈) */
const othersSoloYaks = (scene: YakScene, card: string) =>
  yaksOfCard(card).filter((y) => {
    const h = holders(scene, y);
    return h.length === 1 && h[0] !== ME;
  });
/** 그 카드가 드는 약 가운데 남이 그 약 카드를 하나도 먹지 않은 약(장면에서 따로 셈) */
const myOpenYaks = (scene: YakScene, card: string) =>
  yaksOfCard(card).filter((y) => holders(scene, y).every((s) => s === ME));

describe("bench 기록과 단원 자리", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 review.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    // 「무엇을 먹을까」 기록의 소스 + 이 단원 판정·장면 고르기 넷(나쁜 수 찾기·해설 평가 읽기), 다시 보기 해설과 평가 경계 둘, 조합 찾기 1
    // 이 단원 판정·고르기 넷, 해설 둘, 공용 조합 찾기·복기 판정·복기 고르기 셋
    expect(reviewSourceCount()).toBe(strategySourceCount() + 9);
    expect(RECORD.source).toBe(reviewSourceHash());
  });

  it("기록의 문제는 모두 이 단원에 쓰이고, 개념마다 정한 수만큼이다(남의 약 카드 내주지 않기·내 약 카드 지키기)", () => {
    expect(PROBLEM_STEPS.map((q) => q.data.index)).toEqual(
      PROBLEMS.map((_, i) => i),
    );
    for (const c of REVIEW_CONCEPTS)
      expect(
        PROBLEMS.filter((p) => p.concept === c),
        c,
      ).toHaveLength(REVIEW_SELECT.perConcept[c]);
    expect(REVIEW_SELECT.perConcept.feed).toBeGreaterThanOrEqual(4);
    expect(REVIEW_SELECT.perConcept.keep).toBeGreaterThanOrEqual(4);
  });

  it("「광 먼저냐 약 먼저냐」 바로 뒤, 실전 앞에: 규칙 → 해설 읽기 설명 → 해설 평가 읽기 문제 → 나쁜 수 찾기 설명 → 나쁜 수 찾기 문제", () => {
    const ids = LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("strategy-order") + 1]).toBe(REVIEW_LESSON_ID);
    expect(ids[ids.indexOf(REVIEW_LESSON_ID) + 1]).toBe("real");
    expect(STEPS.map((s) => (s.kind === "explain" ? s.title : s.kind))).toEqual(
      [
        "카드 점수와 약",
        "다시 보기 해설 읽기",
        ...VERDICTS.map(() => "quiz"),
        "나쁜 수 찾기",
        ...PROBLEMS.map(() => "quiz"),
      ],
    );
    expect(VERDICT_STEPS_LIST.map((q) => q.data.index)).toEqual(
      VERDICTS.map((_, i) => i),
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
    "%s: 굴린 수는 고르기 칸 없는 모든 수이고, 정답은 그 가운데 평균 꼴찌이며 다른 보기의 평균이 기준 넘게 높다(차이는 두 평균의 차와 같다)",
    (_n, p) => {
      const c = p.comparison;
      expect(c.stats.map((s) => s.move)).toEqual(
        JSON.parse(JSON.stringify(plainMoves(p.scene))),
      );
      expect(c.worlds).toBe(REVIEW_RECORD.worlds);
      expect(c.seed).toBe(p.game);
      const lowest = Math.min(...c.stats.map((s) => s.mean));
      expect(c.stats[c.worst]?.mean).toBe(lowest);
      expect(c.stats[c.worst]?.move).toEqual(p.options[0]);
      for (const o of p.options.slice(1)) {
        const i = c.stats.findIndex((s) => sameMove(s.move, o));
        const g = c.above[i];
        expect(g?.diff).toBeCloseTo((c.stats[i]?.mean ?? 0) - lowest, 9);
        expect(g?.diff).toBeGreaterThan(5);
        expect(Math.round((g?.diff ?? 0) * 10) / 10).toBeGreaterThan(5);
        expect(g?.diff).toBeGreaterThan(SE_TIMES * (g?.se ?? Infinity));
      }
    },
  );

  it.each(CASES)(
    "%s: 장면에 고르기 칸이 붙는 수가 없어, 굴린 수(고르기 칸 없는 수)가 손패의 모든 수와 같다",
    (_n, p) => {
      expect(plainMoves(p.scene)).toEqual(movesOf(p.scene));
    },
  );

  it.each(CASES)(
    "%s: 보기는 셋이고 고르기 칸이 없으며, 정답은 바닥에 내려놓는 수다(엔진 바닥 맞추기로 따로 봄)",
    (_n, p) => {
      expect(p.options).toHaveLength(3);
      expect(reviewOptionsOk(p.scene, p.options, p.concept)).toBe(true);
      for (const o of p.options) expect(o.target).toBeUndefined();
      expect(floorTakenBy(p.scene, p.options[0] as Move)).toHaveLength(0);
    },
  );

  it("한 판에서 문제 하나만 쓴다", () => {
    expect(new Set(PROBLEMS.map((p) => p.game)).size).toBe(PROBLEMS.length);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(CASES)(
    "%s: 모든 개념을 아는 판정은 정답을, 그 개념만 모르는 판정은 둘째 보기를 가장 손해로 보고, 두 판정 모두 가름 폭이 넉넉하다",
    (_n, p) => {
      const moves = plainMoves(p.scene);
      expect(badWith(p.scene, p.options, FULL)).toBe(0);
      expect(badMargin(p.scene, moves, FULL)).toBeGreaterThanOrEqual(
        PICK_MARGIN,
      );
      const naive = knowingWithout(p.concept);
      expect(badWith(p.scene, p.options, naive)).toBe(1);
      expect(badMargin(p.scene, moves, naive)).toBeGreaterThanOrEqual(
        PICK_MARGIN,
      );
    },
  );

  it.each(CASES)(
    "%s: 문제는 그 개념 하나로만 갈린다(다른 개념 하나만 모르는 판정은 정답을 고른다)",
    (_n, p) => {
      expect(reviewSplitting(p.scene, p.options)).toEqual([p.concept]);
      for (const c of REVIEW_CONCEPTS.filter((x) => x !== p.concept))
        expect(badWith(p.scene, p.options, knowingWithout(c)), c).toBe(0);
    },
  );

  it.each(CASES)(
    "%s: 개념이 말하는 사실이 장면에 있다(내주기는 남이 혼자 모으는 약의 카드, 지키기는 남이 하나도 먹지 않은 약의 카드, 장면에서 따로 셈)",
    (_n, p) => {
      const card = (p.options[0] as Move).card;
      if (p.concept === "feed")
        expect(othersSoloYaks(p.scene, card).length).toBeGreaterThan(0);
      else if (p.concept === "keep")
        expect(myOpenYaks(p.scene, card).length).toBeGreaterThan(0);
      else throw new Error(`이 단원 문제에 없을 개념: ${p.concept}`);
    },
  );

  const sel = reviewSelector(REVIEW_SELECT);
  const problemOf = (q: (typeof PROBLEM_STEPS)[number]) => ({
    options: q.data.problem.options,
    at: q.step.answer,
    scene: q.data.problem.scene,
    concept: q.data.problem.concept,
  });

  it("묶음 검사(화투 공용 groupFaults)는 단원과 개념 묶음에서 걸리는 곳이 없다(지름길, 개념을 모두 모르는 판정, 정답 화면 자리와 차례 지름길)", () => {
    expect(groupFaults(PROBLEM_STEPS.map(problemOf), sel)).toEqual([]);
  });

  it("문제의 정답 화면 자리는 기록에 남긴 자리이고, 장면 고르기와 같은 공용 셈(lessonSlots)으로 다시 정해도 같다", () => {
    expect(PROBLEM_STEPS.map((q) => q.step.answer)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
    expect(lessonSlots(REVIEW_LESSON_ID, PROBLEMS, sel)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
  });

  it("어느 지름길 풀이도 단원·개념 묶음 문제의 3분의 1 넘게 틀리고(점수가 가장 작은 보기, 내려놓는 보기, 약 카드를 두는 보기, 카드 종류 등), 카드 점수만 보는 판정은 반 넘게 틀린다", () => {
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
      ...(["feed", "keep"] as const).map((c) =>
        PROBLEM_STEPS.filter((q) => q.data.problem.concept === c),
      ),
    ];
    for (const g of groups) {
      const hits = reviewShortcutHits(g.map(problemOf));
      for (const name of [
        "먹는 카드 점수가 가장 작은 보기",
        "바닥 카드를 먹지 않는 보기",
        "약 카드를 바닥에 두는 보기",
        "고른다 ribbon",
        "낼 카드 점수가 가장 작은 보기",
        "같은 달 빼고 고르기: 같은 달인 보기를 빼고 띠를 고른다",
      ])
        expect(hits.get(name), name).toBeDefined();
      const tooEasy = [...hits].filter(([, h]) => !shortcutOk(h, g.length));
      expect(tooEasy).toEqual([]);
      const naiveRight = g.filter((q) =>
        reviewNaiveAllRight(q.data.problem.scene, q.data.problem.options),
      ).length;
      expect(naiveRight).toBeLessThan(g.length / 2);
    }
  });

  it("카드 점수만 보는 판정은 단원 열두 문제 가운데 넷, 개념마다 여섯 가운데 둘만 맞힌다(문서 docs/60 M13과 같은 숫자)", () => {
    const right = (c?: string) =>
      PROBLEMS.filter(
        (p) =>
          (!c || p.concept === c) && reviewNaiveAllRight(p.scene, p.options),
      ).length;
    expect(PROBLEMS).toHaveLength(12);
    expect(right()).toBe(4);
    expect(right("feed")).toBe(2);
    expect(right("keep")).toBe(2);
  });
});

describe("다시 보기 해설의 평가 경계", () => {
  it("해설은 어림 값 차이가 경계 이하면 좋은·괜찮은·아쉬운 수, 넘으면 나쁜 수로 본다", () => {
    expect(verdictOf(0)).toBe("good");
    expect(verdictOf(VERDICT_STEPS.good)).toBe("good");
    expect(verdictOf(VERDICT_STEPS.good + 0.01)).toBe("fine");
    expect(verdictOf(VERDICT_STEPS.fine)).toBe("fine");
    expect(verdictOf(VERDICT_STEPS.fine + 0.01)).toBe("slip");
    expect(verdictOf(VERDICT_STEPS.slip)).toBe("slip");
    expect(verdictOf(VERDICT_STEPS.slip + 0.01)).toBe("bad");
  });
});

describe("해설 평가 읽기 문제", () => {
  const VCASES = VERDICTS.map(
    (c, i) =>
      [
        `${i}번 ${c.game}/${c.turn} 내 수 ${c.mineValue} · 고수 ${c.expertValue}`,
        c,
      ] as const,
  );
  const stepOfCase = (i: number) =>
    (VERDICT_STEPS_LIST[i] as (typeof VERDICT_STEPS_LIST)[number]).step;

  it.each(VCASES)(
    "%s: 장면은 화투 공용 판정을 지나고, 두 수의 중수 어림 값은 기록과 같은 정수다(다시 보기 해설과 같은 셈으로 따로 셈)",
    (_n, c) => {
      expect(sceneProblems(c.scene)).toEqual([]);
      expect(sameMove(c.mine, c.expert)).toBe(false);
      // 기록(JSON)은 -0을 0으로 적으니 0을 더해 맞춘다
      expect(greedyOf(c.scene, c.mine) + 0).toBe(c.mineValue);
      expect(greedyOf(c.scene, c.expert) + 0).toBe(c.expertValue);
      expect(Number.isInteger(c.mineValue)).toBe(true);
      expect(Number.isInteger(c.expertValue)).toBe(true);
    },
  );

  it.each(VCASES)(
    "%s: 화면 정답은 바른 셈의 평가이고, 그 평가는 괜찮은 수나 아쉬운 수다",
    (_n, c) => {
      const step = stepOfCase(VERDICTS.indexOf(c));
      const right = verdictWith("right", c.mineValue, c.expertValue);
      expect(step.options[step.answer]).toBe(verdictLabel(right));
      expect(["fine", "slip"]).toContain(right);
    },
  );

  // 해설이 쓰는 차이(고수 − 내 수)를 바른 경계로 다시 나눈 평가와 견줄 때 쓰는 값
  const lossesOf = () => VERDICTS.map((c) => c.expertValue - c.mineValue);

  it("개념 짝: 경계 값을 헷갈리는 셈 셋(구간 맞바꾸기·한 칸 밀려 읽기·한 칸 당겨 읽기)은 여섯 문제를 하나도 맞히지 못한다", () => {
    for (const way of BOUNDARY_WAYS) {
      const hits = VERDICTS.filter(
        (c) =>
          verdictWith(way, c.mineValue, c.expertValue) ===
          verdictWith("right", c.mineValue, c.expertValue),
      ).length;
      expect(hits, WAY_NAMES[way]).toBe(0);
    }
  });

  it("문제 데이터의 개념은 모두 「해설 평가 읽기」이고, 나쁜 수 찾기의 개념 묶음과 겹치지 않는다", () => {
    expect(VERDICTS.map((c) => c.concept)).toEqual(
      VERDICTS.map(() => VERDICT_CONCEPT),
    );
    expect(REVIEW_CONCEPTS).not.toContain(VERDICT_CONCEPT);
  });

  it.each(VCASES)(
    "%s: 보기는 네 평가 모두이고, 정답 말고는 이름 붙은 틀린 생각이 낸 평가뿐이며, 정답 양옆 평가는 경계 값을 헷갈리는 셈이 낸다",
    (_n, c) => {
      const step = stepOfCase(VERDICTS.indexOf(c));
      const right = verdictWith("right", c.mineValue, c.expertValue);
      const named = new Set(
        WRONG_WAYS.map((w) =>
          verdictLabel(verdictWith(w, c.mineValue, c.expertValue)),
        ),
      );
      expect(step.ordered).toBe(true);
      expect(step.options).toEqual([
        "좋은 수",
        "괜찮은 수",
        "아쉬운 수",
        "나쁜 수",
      ]);
      for (const o of step.options)
        if (o !== verdictLabel(right)) expect(named.has(o), o).toBe(true);
      const at = VERDICTS_ORDER.indexOf(right);
      const boundary = new Set(
        BOUNDARY_WAYS.map((w) => verdictWith(w, c.mineValue, c.expertValue)),
      );
      expect(boundary.has(VERDICTS_ORDER[at - 1] as Verdict)).toBe(true);
      expect(boundary.has(VERDICTS_ORDER[at + 1] as Verdict)).toBe(true);
      expect(step.options).toEqual(
        verdictOptions(c.mineValue, c.expertValue).options.map(verdictLabel),
      );
    },
  );

  it("정답은 괜찮은 수 셋·아쉬운 수 셋이고, 문제마다 차이가 놓인 구간이 정답 평가의 구간이다", () => {
    const answers = VERDICTS.map((c) =>
      verdictWith("right", c.mineValue, c.expertValue),
    );
    expect(answers.filter((v) => v === "fine")).toHaveLength(3);
    expect(answers.filter((v) => v === "slip")).toHaveLength(3);
    expect(VERDICTS.filter((c) => c.mineValue >= c.expertValue)).toEqual([]);
    lossesOf().forEach((loss, i) => {
      if (answers[i] === "fine") {
        expect(loss).toBeGreaterThan(VERDICT_STEPS.good);
        expect(loss).toBeLessThanOrEqual(VERDICT_STEPS.fine);
      } else {
        expect(loss).toBeGreaterThan(VERDICT_STEPS.fine);
        expect(loss).toBeLessThanOrEqual(VERDICT_STEPS.slip);
      }
    });
  });

  it("차이가 경계 값과 같은 문제의 풀이는 경계 불포함이 낸 오답을 짚는다", () => {
    const onBoundary = VERDICTS.filter(
      (c) =>
        verdictWith("strict", c.mineValue, c.expertValue) !==
        verdictWith("right", c.mineValue, c.expertValue),
    );
    expect(onBoundary).toHaveLength(3);
    for (const c of onBoundary)
      expect(stepOfCase(VERDICTS.indexOf(c)).explain).toContain(
        "차이가 경계 값과 같을 때 그 위 평가에 넣지 않으면",
      );
  });

  it("묶음 검사: 글 보기 지름길·정답 쏠림·순위 지름길(가장 좋은·나쁜 평가, 가운데, k번째)과 값을 함께 쓰는 지름길(부호만 보기, 차이가 크면 더 나쁜 쪽)이 모두 3분의 2 미만이다", () => {
    expect(verdictFaults(VERDICTS)).toEqual([]);
    for (const h of valueShortcutHits(VERDICTS))
      expect(h.hits, h.name).toBeLessThan((h.total * 2) / 3);
  });

  it("값 지름길 「부호만 보고」는 내 수가 작으면 양 끝 아닌 보기 둘 가운데 하나를 찍어 문제마다 반을 맞힌다", () => {
    const sign = valueShortcutHits(VERDICTS)[0];
    expect(sign?.hits).toBe(3);
  });
});

/** 근거 항목의 값을 엔진·카드 자료·장면·기록으로 따로 센다 */
const KIND_LABEL = { gwang: "광", animal: "열끗", ribbon: "띠", pi: "피" };
const pts = (x: number) => `${(Math.round(x * 10) / 10).toFixed(1)}점`;
/** 해설의 평가 경계: 평가가 바뀌기 직전 값을 0.5점 간격으로 찾아 센다 */
const boundary = (from: "good" | "fine" | "slip") => {
  let x = 0;
  while (verdictOf(x) !== from || verdictOf(x + 0.5) === from) x += 0.5;
  return `${x}점`;
};
function computed(fact: ReviewFact): string {
  switch (fact.kind) {
    case "kindPoints": {
      const set = new Set(
        HWATU_DECK.filter((c) => c.kind === fact.card).map((c) =>
          cardPoints(c.id),
        ),
      );
      expect(set.size).toBe(1);
      return `${[...set][0]}점`;
    }
    case "yakValue":
      return `${yakList(STANDARD_RULES).find((y) => y.id === fact.yak)?.value}점`;
    case "yakSize":
      return `${YAK_CARDS[fact.yak].length}장`;
    case "yakMonth":
      return `${monthOf(YAK_CARDS[fact.yak][fact.index] as string)}월`;
    case "haveAfter": {
      // 남이 내 카드를 같은 달 카드로 먹으면: 한 달 넉 장 약은 둘, 띠 약은 하나 늘어난다
      const have = fact.pile.filter((id) =>
        YAK_CARDS[fact.yak].includes(id),
      ).length;
      const sameMonth = new Set(YAK_CARDS[fact.yak].map(monthOf)).size === 1;
      expect(fact.add).toBe(sameMonth ? 2 : 1);
      return `${have + fact.add}장`;
    }
    case "have":
      return `${(fact.piles[fact.seat] ?? []).filter((id) => YAK_CARDS[fact.yak].includes(id)).length}장`;
    case "worlds":
      return `${RECORD.worlds}번`;
    case "minGap":
      return "5점";
    case "seTimes":
      return `${SE_TIMES}배`;
    case "card":
      return `${monthOf(fact.id)}월 ${KIND_LABEL[cardOf(fact.id).kind]}`;
    case "verdictStep":
      return boundary(fact.step);
    case "greedy": {
      const c = VERDICTS[fact.problem] as (typeof VERDICTS)[number];
      return `${greedyOf(c.scene, fact.which === "mine" ? c.mine : c.expert)}점`;
    }
    case "loss": {
      const c = VERDICTS[fact.problem] as (typeof VERDICTS)[number];
      return `${greedyOf(c.scene, c.expert) - greedyOf(c.scene, c.mine)}점`;
    }
    case "above": {
      const p = PROBLEMS[fact.problem] as ReviewProblem;
      const o = p.options[fact.option] as Move;
      const stats = p.comparison.stats;
      const mean = stats.find((s) => sameMove(s.move, o))?.mean ?? Number.NaN;
      return pts(mean - Math.min(...stats.map((s) => s.mean)));
    }
    default:
      throw new Error(`이 단원에 없을 근거 항목: ${fact.kind}`);
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·카드 자료·기록으로 다시 센다", () => {
  const facts = STEPS.flatMap((s) => REVIEW_STEP_FACTS.get(s) ?? []);

  it.each(facts.map((f, i) => [`${i} ${f.kind} ${toldReview(f)}`, f] as const))(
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
      for (const fact of REVIEW_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldReview(fact), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  /** 글 속 굵은 숫자가 근거 항목과 같은 차례·같은 값인가(그 단계의 근거 항목을 글에서 차례대로 찾는다) */
  const textMatchesFacts = (text: string, stepFacts: readonly ReviewFact[]) => {
    let from = 0;
    for (const f of stepFacts) {
      const at = text.indexOf(toldReview(f), from);
      if (at < 0 || f.shown !== computed(f)) return false;
      from = at + toldReview(f).length;
    }
    return true;
  };

  it.each(STEPS.map((s, i) => [`${i}번 단계`, s] as const))(
    "%s: 글 속 숫자는 그 단계 근거 항목과 같은 차례·같은 값이다",
    (_n, st) => {
      const text =
        st.kind === "explain"
          ? st.body.join("\n")
          : [st.explain, st.question].join("\n");
      expect(textMatchesFacts(text, REVIEW_STEP_FACTS.get(st) ?? [])).toBe(
        true,
      );
    },
  );

  it("일부러 풀이 글의 두 숫자를 맞바꾸면 글이 근거 항목과 어긋난다고 잡는다", () => {
    const { step } = PROBLEM_STEPS[0] as (typeof PROBLEM_STEPS)[number];
    const stepFacts = REVIEW_STEP_FACTS.get(step) ?? [];
    const [a, b] = stepFacts.filter((f) => f.kind === "above");
    if (!a || !b || a.shown === b.shown) throw new Error("맞바꿀 차이가 없다");
    const swapped = step.explain
      .replace(toldReview(a), "@@")
      .replace(toldReview(b), toldReview(a))
      .replace("@@", toldReview(b));
    expect(textMatchesFacts(step.explain, stepFacts)).toBe(true);
    expect(textMatchesFacts(swapped, stepFacts)).toBe(false);
  });

  it.each(PROBLEM_STEPS.map((q, i) => [`${i}번 문제`, q] as const))(
    "%s: 풀이에 보인 차이는 다른 보기마다 하나씩, 모두 기준 점수 넘게",
    (_n, { step, data }) => {
      const gaps = (REVIEW_STEP_FACTS.get(step) ?? []).filter(
        (f) => f.kind === "above",
      );
      expect(gaps).toHaveLength(data.problem.options.length - 1);
      for (const g of gaps)
        expect(Number(g.shown.replace("점", ""))).toBeGreaterThan(5);
    },
  );
});

describe("질문이 말하는 장면은 그림과 맞고, 풀이는 장면 사실만 말한다", () => {
  it.each(CASES)(
    "%s: 그림은 내 손패·바닥·자리마다 먹은 패, 보기 카드에만 가·나·다, 그림 위와 물음에 인원과 기본 규칙",
    (_n, p) => {
      const step = stepOf(p);
      const order = REVIEW_STEP_PROBLEM.get(step)?.order ?? [];
      expect(step.scene?.caption).toBe(CAPTION);
      expect(step.question).toContain("셋이서 기본 규칙으로");
      expect(step.question).toContain("가장 손해였을까요?");
      const rows = step.scene?.rows ?? [];
      expect(rows.map((r) => r.label)).toEqual([
        ROW_NAMES.hand,
        ROW_NAMES.floor,
        ...p.scene.captured.map((_, s) => pileLabel(s)),
      ]);
      expect(rows[0]?.cards.map((c) => c.id)).toEqual(p.scene.hand);
      expect(rows[1]?.cards.map((c) => c.id)).toEqual(p.scene.floor);
      const tagged = (rows[0]?.cards ?? []).filter((c) => "tag" in c && c.tag);
      for (const c of tagged)
        expect(
          TAGS[order.indexOf(p.options.findIndex((o) => o.card === c.id))],
        ).toBe((c as { tag?: string }).tag);
      expect(tagged).toHaveLength(p.options.length);
    },
  );

  it.each(CASES)(
    "%s: 풀이는 보기마다 먹는 카드나 내려놓는다는 것을 말하고, 그 개념의 이름을 짚는다",
    (_n, p) => {
      const explain = stepOf(p).explain;
      const tags = tagsOf(p);
      for (const [i, o] of p.options.entries()) {
        const card = `${tags[i]}(**${monthOf(o.card)}월 ${KIND_LABEL[cardOf(o.card).kind]}**)`;
        const took = floorTakenBy(p.scene, o);
        expect(explain).toContain(
          took.length === 0
            ? `${card}를 내면 바닥에 같은 달 카드가 없어 바닥에 내려놓아요.`
            : `${card}를 내면 바닥의 `,
        );
      }
      const name =
        p.concept === "feed" ? "남의 약 카드 내주지 않기" : "내 약 카드 지키기";
      expect(explain).toContain(
        `${name}를 모르면 ${tags[1]}가 더 손해로 보여요.`,
      );
      expect(explain).toMatch(/내 평균 판 점수가 .* 낮아요\.$/);
    },
  );

  it.each(CASES.filter(([, p]) => p.concept === "feed"))(
    "%s: 내주기 풀이는 그 약을 혼자 모으는 사람과 그 사람의 약 카드 장수를 말한다(장면에서 따로 셈)",
    (_n, p) => {
      const yak = othersSoloYaks(p.scene, (p.options[0] as Move).card)[0];
      if (!yak) throw new Error("남이 혼자 모으는 약이 없다");
      const seat = holders(p.scene, yak)[0] as number;
      const have = (p.scene.captured[seat] ?? []).filter((id) =>
        YAK_CARDS[yak].includes(id),
      ).length;
      const who = ["나", "지우", "하준"][seat] as string;
      expect(stepOf(p).explain).toContain(
        `${who}의 먹은 패에 ${YAK_NAMES[yak]} 카드가 **${have}장** 있어요.`,
      );
    },
  );

  it.each(CASES.filter(([, p]) => p.concept === "keep"))(
    "%s: 지키기 풀이는 내가 아직 이룰 수 있는 그 약을 남이 먹으면 이룰 수 없다고 말한다(장면에서 따로 셈)",
    (_n, p) => {
      const yak = myOpenYaks(p.scene, (p.options[0] as Move).card)[0];
      if (!yak) throw new Error("내가 이룰 수 있는 약이 없다");
      expect(stepOf(p).explain).toContain(`그러면 나는 ${YAK_NAMES[yak]}`);
    },
  );
});

describe("단원은 아무 차례로 시작할 수 있다", () => {
  it("해설의 평가 이름 넷과 복기, 문제가 기대는 판단(혼자 모은다, 내주기·지키기, 못 본 카드)을 이 단원 설명 쪽이 알린다", () => {
    for (const re of [
      /\*\*복기\*\*라고/,
      /같은 수면 \*\*좋은 수\*\*예요/,
      /\*\*괜찮은 수\*\*/,
      /\*\*아쉬운 수\*\*/,
      /\*\*나쁜 수\*\*예요/,
      /\*\*혼자 모은다\*\*고/,
      /\*\*남의 약 카드 내주지 않기\*\*:/,
      /\*\*내 약 카드 지키기\*\*:/,
      /\*\*못 본 카드\*\*라고/,
    ])
      expect(TEXT).toMatch(re);
  });

  it("문제가 기대는 규칙(먹는 법, 카드 종류와 점수, 기본 규칙의 약 여섯, 죽은 약), 못 본 카드가 고르게 섞였다는 가정, 정답을 정한 방법을 이 단원이 알린다", () => {
    expect(TEXT).toMatch(/짝을 지어 가져오고/);
    expect(TEXT).toMatch(
      /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류예요/,
    );
    for (const { id } of yakList(STANDARD_RULES))
      expect(TEXT).toContain(`**${YAK_NAMES[id]}**(`);
    expect(TEXT).toMatch(/\*\*죽은 약\*\*이라고/);
    expect(TEXT).toMatch(/고르게 섞여 있다고 보고 정답을 정했어요/);
    expect(TEXT).toMatch(/손패의 카드 가운데 가장 낮은 카드가 정답이에요/);
    expect(TEXT).toMatch(/고수가 그 카드를 내지 않는 장면만 골랐어요/);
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
