// 고스톱 「기본 전략」 세 단원(strategy-lessons.ts)의 기록·정답·숫자·장면을 확인한다.
// 정답은 컴퓨터 비교(bench 기록 strategy-bench.json)로 정했다. 무거운 굴려 보기는 bench(strategy.strength.ts)가 다시 재고,
// 여기서는 기록이 지금 소스로 만든 것인지(지문), 기록의 굴려 보기 결과가 기준을 넘는지, 고수 컴퓨터도 같은 수를 고르는지,
// 문제마다 가르치는 개념 하나만 모르는 판정은 다른 보기를 고르는지(고정 규칙 1절) 본다.

import { createRng } from "@game/core/rng";
import { tableOf, unseenOfMonth } from "@game/gostop-ai";
import {
  createGostopScenario,
  PIBAK_UNDER as ENGINE_PIBAK,
  MATGO_RULES,
  piCountOf,
  scoreCaptured,
  settlementFor,
  viewOf,
} from "@game/gostop-engine";
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import { TAGS } from "@/hwatu/learn/card-quiz";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";
import { toneProblems } from "@/study/tone";

import { DEFAULT_GUKJIN } from "../settings";
import { GOSTOP_LESSONS } from "../tutorial";
import { FULL as COUNT_FULL, countWith, ME, OPP } from "./count-quiz";
import RECORD from "./strategy-bench.json";
import {
  gapOf,
  type StrategyFact,
  statOf,
  toldStrategy,
} from "./strategy-facts";
import { strategySourceCount, strategySourceHash } from "./strategy-hash-suite";
import {
  blockedSet,
  CAPTION,
  finishedSet,
  LESSON_CONCEPTS,
  ROW_NAMES,
  SET_LABEL,
  STRATEGY_RECORD,
  STRATEGY_STEP_FACTS,
  STRATEGY_STEP_QUIZ,
  strategyLessons,
} from "./strategy-lessons";
import {
  capturesOf,
  dangerOf,
  FULL,
  knowingWithout,
  lessonOf,
  MIN_GAP,
  type Move,
  movesOf,
  naiveAllRight,
  pickMargin,
  pickWith,
  piToScore,
  problemKey,
  SE_TIMES,
  SETS,
  type StrategyConcept,
  sameMove,
  screenOrder,
  setHave,
  setOf,
  shortcutHits,
  shortcutOk,
  shortcutsFor,
  slotSeed,
  splittingConcepts,
} from "./strategy-quiz";
import { unseenIds, worldOf } from "./strategy-rollout-suite";
import {
  BAK_CONCEPTS,
  countFor,
  expertMove,
  kindShared,
  lessBak,
  MIN_OPTIONS,
  OPTION_COUNT,
  PICK_MARGIN,
  passes,
  STRATEGY_SELECT,
  sceneProblems,
} from "./strategy-select-suite";

const LESSONS = strategyLessons();
const QUIZZES = LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((s, i) => {
    if (s.kind !== "quiz") return [];
    const data = STRATEGY_STEP_QUIZ.get(s);
    if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${lesson.id} ${i}`);
    return [{ lesson, step: s, data, name: `${lesson.id} ${i + 1}쪽` }];
  }),
);
const PROBLEMS = STRATEGY_RECORD.problems;
/** 그 문제의 풀이 글 */
const explainOf = (p: (typeof PROBLEMS)[number]) => {
  const q = QUIZZES.find((x) => x.data.problem === p);
  if (!q) throw new Error("단원에 없는 문제");
  return q.step.explain;
};
const questionOfProblem = (p: (typeof PROBLEMS)[number]) => {
  const q = QUIZZES.find((x) => x.data.problem === p);
  if (!q) throw new Error("단원에 없는 문제");
  return q.step.question;
};
const CASES = PROBLEMS.map((p, i) => [`${i}번 ${p.concept}`, p] as const);

describe("bench 기록", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 strategy.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    // 엔진 7 + 화투 3 + 컴퓨터 판단 2 + 난수 1 + 공용 판정·화투 공용 전략 셈 둘·설정·장면 꼴 둘·판정·굴려 보기·고르기 9
    // + 정답 자리 공용 셈·공용 지름길 정의 2 + 화투 공용 남은 패 셈 1(경로를 잘못 적거나 파일이 늘면 바뀐다)
    expect(strategySourceCount()).toBe(25);
    expect(RECORD.source).toBe(strategySourceHash());
  });

  it("문제는 모두 단원에 쓰이고, 단원 문제는 모두 기록에서 왔다", () => {
    expect(QUIZZES.map((q) => q.data.index).sort((a, b) => a - b)).toEqual(
      PROBLEMS.map((_, i) => i),
    );
    expect(QUIZZES.length).toBeGreaterThanOrEqual(20);
  });
});

describe("장면 고르기 기준", () => {
  it.each(CASES)(
    "%s: 장면은 화투 공용 판정과 판의 흐름(장수·점수·바닥 석 장 없음)을 지난다",
    (_n, p) => {
      expect(sceneProblems(p.scene)).toEqual([]);
    },
  );

  it.each(CASES)(
    "%s: 굴린 수는 그 장면의 모든 수이고, 정답은 그 가운데 평균 1등이며 다른 보기보다 평균이 기준 넘게 높다",
    (_n, p) => {
      const moves = movesOf(p.scene);
      expect(p.comparison.stats.map((s) => s.move)).toEqual(
        JSON.parse(JSON.stringify(moves)),
      );
      expect(p.comparison.worlds).toBe(RECORD.worlds);
      expect(p.comparison.seed).toBe(RECORD.seedStart + p.game);
      expect(passes(p.comparison, p.options)).toBe(true);
      expect(p.options.length).toBeGreaterThanOrEqual(MIN_OPTIONS);
      expect(p.options.length).toBeLessThanOrEqual(OPTION_COUNT);
      for (const o of p.options.slice(1)) {
        const g = p.comparison.gaps[statOf(p, p.options.indexOf(o)).index];
        expect(g?.diff).toBeGreaterThan(MIN_GAP);
        expect(g?.diff).toBeGreaterThan(SE_TIMES * (g?.se ?? Infinity));
      }
    },
  );

  it.each(CASES.filter(([, p]) => BAK_CONCEPTS.has(p.concept)))(
    "%s: 박 문제의 정답은 그 개념만 모르는 수보다 피박·광박을 쓰는 판이 적다",
    (_n, p) => {
      expect(
        lessBak(p.comparison, p.options[0] as Move, p.options[1] as Move),
      ).toBe(true);
    },
  );

  it.each(CASES)("%s: 고수 컴퓨터도 그 장면에서 정답 수를 고른다", (_n, p) => {
    // 고수는 자기 화면만 보니 못 본 카드를 어떻게 채워도 같은 수를 고른다(채움 둘로 본다)
    for (const seed of [1, 2])
      expect(expertMove(worldOf(p.scene, createRng(seed)))).toEqual(
        p.options[0],
      );
  });

  it("굴려 보기의 채움은 보이는 정보만 쓴다: 못 본 카드는 남은 패 세기·컴퓨터의 못 본 카드 셈과 같고, 채운 판에서 내 자리 화면은 장면과 같다", () => {
    for (const p of PROBLEMS) {
      const world = worldOf(p.scene, createRng(7));
      const view = viewOf(world, ME);
      const table = tableOf(view);
      expect(new Set(unseenIds(p.scene))).toEqual(table.unseen);
      expect(unseenIds(p.scene)).toHaveLength(
        countWith(p.scene, COUNT_FULL).unseen,
      );
      for (const m of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as Month[])
        expect(countWith(p.scene, COUNT_FULL).left(m)).toBe(
          unseenOfMonth(m, table),
        );
      expect(view.hand).toEqual(p.scene.hand);
      expect(view.floor).toEqual(p.scene.floor);
      expect(view.captured).toEqual(p.scene.captured);
    }
  });

  it("다른 씨앗으로 채우면 상대 손패가 달라진다(채움이 고정된 한 판이 아니다)", () => {
    const p = PROBLEMS[0];
    if (!p) throw new Error("문제가 없다");
    const a = worldOf(p.scene, createRng(1)).hands[OPP];
    const b = worldOf(p.scene, createRng(2)).hands[OPP];
    expect(a).not.toEqual(b);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(CASES)(
    "%s: 피박·내 약 끝내기 문제는 오답 하나 이상이 정답 카드와 같은 종류다(「그 종류를 고른다」가 1/2 이하)",
    (_n, p) => {
      expect(kindShared(p.options, p.concept)).toBe(true);
    },
  );

  it("종류를 나누지 않은 피박 보기(피 하나에 띠 둘)는 조건을 넘지 못한다", () => {
    const only = [{ card: "05p" }, { card: "01r" }, { card: "02r" }] as Move[];
    expect(kindShared(only, "pibak")).toBe(false);
    expect(kindShared(only, "block")).toBe(true);
  });

  it.each(CASES)(
    "%s: 모든 개념을 아는 판정은 정답을, 그 개념만 모르는 판정은 다른 보기를 고르고, 두 판정 모두 모든 수 가운데 가름 폭이 넉넉하다",
    (_n, p) => {
      const moves = movesOf(p.scene);
      expect(pickWith(p.scene, p.options, FULL)).toBe(0);
      expect(pickMargin(p.scene, moves, FULL)).toBeGreaterThanOrEqual(
        PICK_MARGIN,
      );
      const naive = knowingWithout(p.concept);
      expect(pickWith(p.scene, p.options, naive)).toBe(1);
      expect(pickMargin(p.scene, moves, naive)).toBeGreaterThanOrEqual(
        PICK_MARGIN,
      );
      expect(sameMove(p.options[0] as Move, p.options[1] as Move)).toBe(false);
    },
  );

  it.each(CASES)(
    "%s: 문제는 이름 붙인 개념 하나로만 갈린다(다른 개념만 모르는 판정은 같은 단원이든 아니든 정답을 고른다)",
    (_n, p) => {
      expect(splittingConcepts(p.scene, p.options)).toEqual([p.concept]);
    },
  );

  /** 풀이가 개념을 짚는 문장의 표시 낱말(개념마다 그 개념 풀이에만 나온다) */
  const REASON: Record<StrategyConcept, string> = {
    finish: "이루고,",
    block: "이루지 못하게 막아요",
    feed: "바닥에 두면 상대가 그 ",
    pibak: "피박 문턱",
    gwangbak: "광박을 피해요",
  };
  it.each(CASES)(
    "%s: 풀이는 그 문제를 실제로 가르는 개념만 짚는다",
    (_n, p) => {
      const splitting = splittingConcepts(p.scene, p.options);
      for (const c of Object.keys(REASON) as StrategyConcept[])
        expect(explainOf(p).includes(REASON[c]), c).toBe(splitting.includes(c));
    },
  );

  it("단원마다 가르치는 개념은 정한 수만큼 문제가 있다(광박은 설명에만, 문제 0)", () => {
    for (const c of Object.values(LESSON_CONCEPTS).flat())
      expect(PROBLEMS.filter((p) => p.concept === c).length, c).toBe(
        countFor(STRATEGY_SELECT, c as StrategyConcept),
      );
    expect(countFor(STRATEGY_SELECT, "gwangbak")).toBe(0);
  });

  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: 단원의 개념을 모두 모르는 판정은 그 단원 문제의 반 넘게 틀린다",
    (id, lesson) => {
      const naive = knowingWithout(...(LESSON_CONCEPTS[id] ?? []));
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      const wrong = mine.filter(
        (q) =>
          pickWith(q.data.problem.scene, q.data.problem.options, naive) !== 0,
      );
      expect(wrong.length).toBeGreaterThan(mine.length / 2);
    },
  );

  /**
   * 지름길 풀이: 개념 없이 낼 카드의 겉모습만 보고 고르는 셈. 종류(광·열끗·띠·피·쌍피)마다 「고른다」·「피한다」와
   * 보기에 나온 카드마다 「피한다」. 고를 카드가 여럿이거나 없으면 화면 차례로 맨 앞 보기를 고른다.
   * 화면 보기 차례(단원이 실제로 보이는 차례)로 세어, 어느 지름길도 단원 문제의 3분의 1 넘게 틀려야 한다
   */
  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: 어느 지름길 풀이도 단원 문제의 3분의 1 넘게 틀린다(정답·오답 양쪽의 종류와 카드)",
    (_id, lesson) => {
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      // 단원이 쓴 화면 차례는 공용 섞기(문제 열쇠)로 정답을 기록의 자리에 둔 것이다
      for (const q of mine)
        expect(q.data.order).toEqual(
          screenOrder(
            q.data.problem.options.length,
            q.step.answer,
            problemKey(q.data.problem),
          ),
        );
      const hits = shortcutHits(
        mine.map((q) => ({
          options: q.data.problem.options,
          at: q.step.answer,
          scene: q.data.problem.scene,
        })),
      );
      const tooEasy = [...hits].filter(([, h]) => !shortcutOk(h, mine.length));
      expect(tooEasy).toEqual([]);
    },
  );

  const YAK_SHORTCUTS = [
    "약 카드를 먹는 보기",
    "약 카드를 먹지 않는 보기",
    "약 카드를 바닥에 두는 보기",
    "약 카드를 바닥에 두지 않는 보기",
  ];
  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: 약 카드 지름길 넷(먹는·먹지 않는·바닥에 두는·두지 않는 보기)도 세고, 모두 단원 문제의 3분의 2 넘게 맞히지 못한다",
    (_id, lesson) => {
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      const hits = shortcutHits(
        mine.map((q) => ({
          options: q.data.problem.options,
          at: q.step.answer,
          scene: q.data.problem.scene,
        })),
      );
      for (const name of YAK_SHORTCUTS) {
        const h = hits.get(name);
        expect(h, name).toBeTypeOf("number");
        expect(h, name).toBeLessThan((mine.length * 2) / 3);
      }
    },
  );

  const count = (pick: (c: StrategyConcept) => boolean) =>
    PROBLEMS.filter((p) => pick(p.concept as StrategyConcept)).length;
  const groupRules = {
    lessonOf,
    lessonTarget: (lesson: string) =>
      count((c) => (LESSON_CONCEPTS[lesson] ?? []).includes(c)),
    perConcept: (c: StrategyConcept) => count((x) => x === c),
    shortcutHits,
    naiveAllRight,
    conceptGroups: true,
    slotSeed,
  };

  it("묶음 검사(화투 공용 groupFaults)도 단원과 개념마다의 묶음에서 걸리는 곳이 없다(지름길은 3분의 1 넘게, 단원 개념을 모두 모르는 판정은 반 넘게 틀린다, 정답 화면 자리는 고르고 차례 지름길에도 걸리지 않는다)", () => {
    const problems = QUIZZES.map((q) => ({
      options: q.data.problem.options,
      at: q.step.answer,
      scene: q.data.problem.scene,
      concept: q.data.problem.concept as StrategyConcept,
    }));
    expect(groupFaults(problems, groupRules)).toEqual([]);
  });

  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: 정답 화면 자리는 기록에 남긴 자리이고, 장면 고르기와 같은 공용 셈(lessonSlots)으로 다시 정해도 같다",
    (id, lesson) => {
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      const recorded = mine.map((q) => q.data.problem.at);
      expect(mine.map((q) => q.step.answer)).toEqual(recorded);
      expect(
        lessonSlots(
          id,
          mine.map((q) => ({
            options: q.data.problem.options,
            scene: q.data.problem.scene,
            concept: q.data.problem.concept as StrategyConcept,
          })),
          groupRules,
        ),
      ).toEqual(recorded);
    },
  );

  it("지름길 풀이는 조건에 맞는 보기 모두를 고르고(없으면 모든 보기), 그 가운데 정답이 있으면 1 ÷ 수로 센다", () => {
    const gwang = shortcutsFor([]).find((s) => s.name === "고른다 gwang");
    expect(gwang?.pick([{ card: "02a" }, { card: "01g" }])).toEqual([1]);
    expect(gwang?.pick([{ card: "02a" }, { card: "05r" }])).toEqual([0, 1]);
    expect(
      gwang?.pick([{ card: "01g" }, { card: "05r" }, { card: "03g" }]),
    ).toEqual([0, 2]);
    const avoid08a = shortcutsFor(["08a"]).find((s) => s.name === "피한다 08a");
    expect(avoid08a?.pick([{ card: "08a" }, { card: "05r" }])).toEqual([1]);
    // 정답(기록 0번)이 광 둘 가운데 하나면 반만 맞힌다. 화면 차례와 상관없다
    const hits = shortcutHits([
      {
        options: [
          { card: "01g" },
          { card: "05r" },
          { card: "03g" },
        ] as unknown as Move[],
        at: 2,
      },
    ]);
    expect(hits.get("고른다 gwang")).toBe(0.5);
  });

  it("정답 자리가 한쪽으로 몰리지 않는다(단원마다 어느 자리도 반을 넘지 않는다)", () => {
    for (const lesson of LESSONS) {
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      for (let i = 0; i < OPTION_COUNT; i++)
        expect(
          mine.filter((q) => q.step.answer === i).length,
          `${lesson.id} ${i}번 자리`,
        ).toBeLessThanOrEqual(mine.length / 2);
    }
  });
});

describe("풀이가 짚는 사실은 장면과 맞는다", () => {
  it.each(CASES)("%s", (_n, p) => {
    const [answer, naive] = p.options as [Move, Move, ...Move[]];
    const got = capturesOf(p.scene, answer);
    const naiveGot = capturesOf(p.scene, naive);
    const mine = p.scene.captured[ME];
    switch (p.concept as StrategyConcept) {
      case "finish":
      case "block": {
        const set =
          p.concept === "finish"
            ? finishedSet(p.scene, answer)
            : blockedSet(p.scene, answer);
        const owner = p.concept === "finish" ? ME : OPP;
        expect(setHave(p.scene.captured[owner], set)).toBe(
          SETS[set].length - 1,
        );
        if (p.concept === "block")
          expect(setHave(p.scene.captured[ME], set)).toBe(0);
        else expect(naiveGot.some((id) => SETS[set].includes(id))).toBe(false);
        // 남은 약 카드가 낼 카드면 「남은 ○○ 카드라」, 아니면 「바닥의 남은 ○○ 카드」(바닥에서 가져온다)
        const played = SETS[set].includes(answer.card);
        expect(explainOf(p).includes(`남은 ${SET_LABEL[set]} 카드라`)).toBe(
          played,
        );
        expect(
          explainOf(p).includes(`바닥의 남은 ${SET_LABEL[set]} 카드`),
        ).toBe(!played);
        if (!played)
          expect(
            got.some((id) => id !== answer.card && SETS[set].includes(id)),
          ).toBe(true);
        break;
      }
      case "feed": {
        // 내주는 카드는 바닥에 놓인다(먹는 카드가 없다)
        expect(naiveGot).toEqual([]);
        const set = setOf(naive.card);
        if (set) {
          expect(setHave(p.scene.captured[OPP], set)).toBeGreaterThan(0);
          expect(setHave(p.scene.captured[ME], set)).toBe(0);
          // 「바로 ○○을 이뤄요」는 상대가 하나만 빼고 다 모았을 때만
          expect(explainOf(p).includes("먹어 바로")).toBe(
            setHave(p.scene.captured[OPP], set) === SETS[set].length - 1,
          );
        } else expect(cardOf(naive.card).kind).toBe("gwang");
        expect(explainOf(p).includes("광이라 상대가 먹으면 광이 늘지만")).toBe(
          cardOf(answer.card).kind === "gwang",
        );
        // 광이 아닌 정답 카드: 상대가 모으는 약에 들지 않으면 그렇게 말하고, 들면 정답 쪽 약이 덜 위험한 까닭
        // (약 점수가 작거나, 같으면 상대가 덜 모았다)을 엔진 점수 셈으로 다시 본다
        if (cardOf(answer.card).kind !== "gwang") {
          const s = setOf(answer.card);
          const fedToo =
            s !== undefined &&
            setHave(p.scene.captured[OPP], s) > 0 &&
            setHave(p.scene.captured[ME], s) === 0;
          expect(explainOf(p).includes("상대가 모으는 약에 들지 않아요")).toBe(
            !fedToo,
          );
          if (fedToo && s && set) {
            const pts = (x: typeof s) =>
              scoreCaptured([...SETS[x]], DEFAULT_GUKJIN).total -
              scoreCaptured([...SETS[x]], DEFAULT_GUKJIN).animal -
              scoreCaptured([...SETS[x]], DEFAULT_GUKJIN).ribbon;
            const by = explainOf(p).includes(`${SET_LABEL[s]} 점수는`)
              ? "points"
              : "have";
            if (by === "points") expect(pts(s)).toBeLessThan(pts(set));
            else {
              expect(pts(s)).toBe(pts(set));
              expect(setHave(p.scene.captured[OPP], s)).toBeLessThan(
                setHave(p.scene.captured[OPP], set),
              );
            }
          }
        }
        break;
      }
      case "pibak":
        expect(dangerOf(p.scene).piThreat).toBe(true);
        // 피박 셈은 엔진(진 사람 피 장수 piCountOf)으로: 정답 수가 더 많이 늘린다
        expect(enginePiBak([...mine, ...got])).toBeGreaterThan(
          enginePiBak([...mine, ...naiveGot]),
        );
        // 「이미 피 점수가 났어요」는 엔진 점수 셈으로 상대 피 점수가 있을 때만, 아니면 남은 장수를 말한다
        expect(explainOf(p).includes("이미 피 점수가 났어요")).toBe(
          engineScore(p.scene.captured[OPP]).pi > 0,
        );
        // 「피박을 면해요」는 정답 수로 내 피가 피박 문턱에 닿을 때만
        expect(explainOf(p).includes("피박을 면해요")).toBe(
          enginePiBak([...mine, ...got]) >= ENGINE_PIBAK,
        );
        // 먹은 패에 국진이 있으면 물음이 설정을 밝힌다
        expect(questionOfProblem(p).includes("국진은 유리하게")).toBe(
          p.scene.captured.some((c) => c.includes("09a")),
        );
        break;
      case "gwangbak":
        expect(dangerOf(p.scene).gwangThreat).toBe(true);
        expect(explainOf(p).includes("이미 광 점수가 났고")).toBe(
          gwangCount(p.scene.captured[OPP]) >=
            firstScoring(PLAIN_GWANG, "gwang"),
        );
        expect(got.some((id) => cardOf(id).kind === "gwang")).toBe(true);
        expect(naiveGot.some((id) => cardOf(id).kind === "gwang")).toBe(false);
        break;
      default:
        throw new Error(`단원에 없는 개념: ${p.concept}`);
    }
  });
});

/* ---------- 글 속 숫자 ---------- */

/** 점수가 처음 생기는 장수를 엔진 점수 셈으로 따로 찾는다 */
function firstScoring(ids: readonly string[], part: "pi" | "gwang"): number {
  for (let n = 1; n <= ids.length; n++)
    if (scoreCaptured(ids.slice(0, n), DEFAULT_GUKJIN)[part] > 0) return n;
  throw new Error("점수가 생기지 않는다");
}
const PLAIN_PI = HWATU_DECK.filter(
  (c) => c.kind === "pi" && (c.piValue ?? 1) === 1,
).map((c) => c.id);
const PLAIN_GWANG = ["01g", "03g", "08g", "11g"];

/** 박 하나의 배수: 엔진 정산에서 피박이 붙은 진 사람과 붙지 않은 진 사람의 몫 비 */
function bakDouble(): number {
  const winner = [...PLAIN_PI.slice(0, 10), "01g", "03g"];
  const loserPi = (n: number) => PLAIN_PI.slice(10, 10 + n);
  const pay = (n: number) => {
    const s = createGostopScenario({
      rules: { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN },
      hands: [[], []],
      floor: [],
      deck: [],
      captured: [winner, [...loserPi(n), "08g"]],
    });
    return -(settlementFor(s, ME).deltas[OPP] ?? 0);
  };
  return pay(ENGINE_PIBAK - 1) / pay(ENGINE_PIBAK);
}

/** 문제 번호로 기록을 따로 읽는다(단원 코드의 기록 읽기를 거치지 않는다) */
const rawProblem = (i: number) =>
  (RECORD as unknown as { problems: typeof PROBLEMS }).problems[i];

function computed(fact: StrategyFact): string {
  switch (fact.kind) {
    case "setPoints": {
      const b = scoreCaptured([...SETS[fact.set]], DEFAULT_GUKJIN);
      return `${b.total - b.animal - b.ribbon}점`;
    }
    case "setSize":
      return `${SETS[fact.set].length}장`;
    case "piScoreAt":
      return `${firstScoring(PLAIN_PI, "pi")}장`;
    case "gwangScoreAt":
      return `${firstScoring(PLAIN_GWANG, "gwang")}장`;
    case "pibakUnder":
      return `${ENGINE_PIBAK}장`;
    case "bakDouble":
      return `${bakDouble()}배`;
    case "ssangpi":
      return `${enginePiBak(["11d"]) / enginePiBak(["11p"])}장`;
    case "gukjinPi":
      return `${enginePiBak(["09a"])}장`;
    case "piNear":
    case "gwangNear":
      // 「가깝다」는 이 단원이 정한 기준이다: 판정(dangerOf)이 쓰는 값과 같은지 본다
      return fact.shown;
    case "worlds":
      return `${RECORD.worlds}번`;
    case "minGap":
      return `${MIN_GAP}점`;
    case "seTimes":
      return `${SE_TIMES}배`;
    case "card": {
      const c = cardOf(fact.id);
      const kind =
        c.kind === "pi"
          ? (c.piValue ?? 1) === 2
            ? "쌍피"
            : "피"
          : { gwang: "광", animal: "열끗", ribbon: "띠" }[c.kind];
      return `${monthOf(fact.id)}월 ${kind}`;
    }
    case "month":
      return `${fact.month}월`;
    case "have":
      return `${SETS[fact.set].filter((id) => viewCaptured(fact.scene, fact.who).includes(id)).length}장`;
    case "piScore": {
      // 피 점수가 났으면 엔진이 점수로 센 피 장수, 아니면 피 점수 장수 − 더 먹어야 할 보통 피 장수
      const ids = viewCaptured(fact.scene, fact.who);
      return engineScore(ids).pi > 0
        ? `${engineScore(ids).counts.pi}장`
        : `${firstScoring(PLAIN_PI, "pi") - plainPiToScore(ids)}장`;
    }
    case "piBak":
      return `${enginePiBak(viewCaptured(fact.scene, fact.who))}장`;
    case "gwang":
      return `${gwangCount(viewCaptured(fact.scene, fact.who))}장`;
    case "piLeft":
      return `${plainPiToScore(viewCaptured(fact.scene, OPP))}장`;
    case "gwangLeft":
      return `${firstScoring(PLAIN_GWANG, "gwang") - gwangCount(viewCaptured(fact.scene, OPP))}장`;
    case "gap": {
      const p = rawProblem(fact.problem);
      if (!p) throw new Error("기록에 없는 문제");
      return `${(Math.round(gapOf(p, fact.option) * 10) / 10).toFixed(1)}점`;
    }
    case "bak": {
      const p = rawProblem(fact.problem);
      if (!p) throw new Error("기록에 없는 문제");
      return `${Math.round(statOf(p, fact.option).bak * 100)}%`;
    }
  }
}

/** 피 장수는 엔진으로 센다(설정 기본값): 피박은 piCountOf, 피 점수는 scoreCaptured */
const enginePiBak = (ids: readonly string[]) => piCountOf(ids, DEFAULT_GUKJIN);
const engineScore = (ids: readonly string[]) =>
  scoreCaptured(ids, DEFAULT_GUKJIN);
/** 피 점수가 나려면 더 먹어야 할 보통 피 장수: 먹지 않은 보통 피를 하나씩 더해 엔진 점수 셈으로 본다 */
function plainPiToScore(ids: readonly string[]): number {
  const extra = PLAIN_PI.filter((id) => !ids.includes(id));
  let n = 0;
  while (engineScore([...ids, ...extra.slice(0, n)]).pi === 0) n++;
  return n;
}

describe("피 점수까지 남은 장수는 국진을 피로 세는 몫까지 엔진으로 센다", () => {
  it("국진과 보통 피 일곱 장이면 보통 피 한 장만 더 먹으면 피 점수가 난다(국진을 빼먹으면 석 장)", () => {
    const theirs = ["09a", ...PLAIN_PI.slice(0, 7)];
    expect(piToScore(theirs)).toBe(1);
    expect(plainPiToScore(theirs)).toBe(1);
    // 국진이 피 점수를 내는 쪽으로 세여 상대가 피 점수에 가깝다(내 피가 문턱 아래면 피박 위험)
    expect(
      dangerOf({
        hand: [],
        floor: [],
        captured: [[PLAIN_PI[20] as string], theirs],
      }).piThreat,
    ).toBe(true);
  });
  it("국진 없이 보통 피 일곱 장이면 석 장 더 먹어야 한다", () => {
    expect(piToScore(PLAIN_PI.slice(0, 7))).toBe(3);
  });
});
const gwangCount = (ids: readonly string[]) =>
  ids.filter((id) => cardOf(id).kind === "gwang").length;
/** 엔진 화면에서 그 사람의 먹은 패 */
const viewCaptured = (scene: (typeof PROBLEMS)[number]["scene"], who: 0 | 1) =>
  viewOf(worldOf(scene, createRng(3)), ME).captured[who] ?? [];

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·기록으로 다시 센다", () => {
  const facts = LESSONS.flatMap((l) =>
    l.steps.flatMap((s) => STRATEGY_STEP_FACTS.get(s) ?? []),
  );

  it.each(
    facts.map((f, i) => [`${i} ${f.kind} ${toldStrategy(f)}`, f] as const),
  )("%s", (_told, fact) => {
    expect(fact.shown).toBe(computed(fact));
  });

  it("「가깝다」로 보는 장수는 판정이 쓰는 값이다", async () => {
    const q = await import("./strategy-quiz");
    for (const f of facts) {
      if (f.kind === "piNear") expect(f.shown).toBe(`${q.PI_NEAR}장`);
      if (f.kind === "gwangNear") expect(f.shown).toBe(`${q.GWANG_NEAR}장`);
    }
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    for (const lesson of LESSONS) {
      expect(`${lesson.title} ${lesson.summary}`).not.toMatch(/\d/);
      for (const st of lesson.steps) {
        let rest =
          st.kind === "explain"
            ? [st.title, ...st.body].join("\n")
            : [st.question, st.explain].join("\n");
        for (const fact of STRATEGY_STEP_FACTS.get(st) ?? [])
          rest = rest.replace(toldStrategy(fact), "");
        expect(rest, rest).not.toMatch(/\d/);
        expect(rest, rest).not.toMatch(
          /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
        );
      }
    }
  });

  /** 풀이에 보인 숫자로 다시 셈한다 */
  const num = (shown: string) => Number(shown.replace(/[장점%배번월]/g, ""));
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 풀이에 보인 숫자로 다시 셈해도 맞다(남은 장수 = 점수 장수 − 먹은 장수, 차이는 기준 넘게)",
    (_name, { step: st, data }) => {
      const fs = STRATEGY_STEP_FACTS.get(st) ?? [];
      const of = (kind: StrategyFact["kind"]) =>
        fs.filter((f) => f.kind === kind);
      const left = of("piLeft")[0];
      if (left) {
        const oppPi = of("piScore")[0];
        const minePi = of("piBak")[0];
        expect(num(left.shown)).toBe(
          num(computed({ kind: "piScoreAt", shown: "" })) -
            num(oppPi?.shown ?? ""),
        );
        expect(num(minePi?.shown ?? "")).toBeLessThan(ENGINE_PIBAK);
      }
      for (const g of of("gap")) expect(num(g.shown)).toBeGreaterThan(MIN_GAP);
      expect(of("gap")).toHaveLength(data.problem.options.length - 1);
    },
  );
});

/* ---------- 그림과 물음 ---------- */

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("그림: 내 손패·바닥·내 먹은 패·상대 먹은 패 네 줄, 보기 카드에만 가·나·다, 그림 위에 「맞고」", () => {
    for (const { step: st, data } of QUIZZES) {
      const { problem: p, order } = data;
      const rows = st.scene?.rows ?? [];
      expect(st.scene?.caption).toBe(CAPTION);
      expect(rows.map((r) => r.label)).toEqual(Object.values(ROW_NAMES));
      const view = viewOf(worldOf(p.scene, createRng(5)), ME);
      expect(rows[0]?.cards.map((c) => c.id)).toEqual(view.hand);
      expect(rows[1]?.cards.map((c) => c.id)).toEqual(view.floor);
      expect(rows[2]?.cards.map((c) => c.id)).toEqual(view.captured[ME]);
      expect(rows[3]?.cards.map((c) => c.id)).toEqual(view.captured[OPP]);
      const tagged = (rows[0]?.cards ?? []).filter((c) => c.tag);
      expect(tagged.map((c) => [c.tag, c.id])).toEqual(
        expect.arrayContaining(
          order.map((i, k) => [TAGS[k], p.options[i]?.card]),
        ),
      );
      expect(tagged).toHaveLength(order.length);
      expect(st.options).toEqual(order.map((_, k) => TAGS[k]));
      expect(order[st.answer]).toBe(0);
    }
  });

  it("물음은 판단거리(약·막기·박·피·광)를 먼저 말하지 않고, 판 흐름(고·흔들기·폭탄·뻑 없음)을 밝힌다", () => {
    for (const { name, step: st } of QUIZZES) {
      expect(st.question, name).not.toMatch(
        /약|막|박|피|광|고도리|홍단|청단|초단|점수/,
      );
      expect(st.question).toContain("아무도 고를 부르지 않았고");
      expect(st.question).toContain("흔들기·폭탄·뻑도 없었어요");
    }
  });

  it("그림 속 글(줄 이름·인원)에 숫자·정답 보기가 없다", () => {
    for (const { step: st } of QUIZZES) {
      const text = [
        st.scene?.caption ?? "",
        ...(st.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      expect(text).not.toContain(st.options[st.answer]);
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 개념(모르면 판정이 정답을 고르지 않는 개념 모두)은 그 단원 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Partial<Record<StrategyConcept, RegExp>> = {
  finish: /남은 그 카드를 먹는 순간 약 점수가 생겨요/,
  block: /상대가 그 약을 못 이루게 막을 수 있어요/,
  feed: /상대가 모으는 약에 드는 카드를 두지 않아요/,
  pibak: /피를 먼저 먹어 피박 문턱에 다가가요/,
  gwangbak: /광을 먼저 먹어요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = (lesson: (typeof LESSONS)[number]) =>
    lesson.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 판정이 정답을 고르지 않는 개념은 모두 같은 단원 설명 쪽에 있다",
    (_name, { lesson, data }) => {
      const { problem: p } = data;
      const needed = (Object.keys(TAUGHT_BY) as StrategyConcept[]).filter(
        (c) => pickWith(p.scene, p.options, knowingWithout(c)) !== 0,
      );
      expect(needed).toContain(p.concept);
      for (const c of needed)
        expect(explainText(lesson), c).toMatch(TAUGHT_BY[c] as RegExp);
    },
  );

  it("세 단원 모두 정답을 정한 방법(못 본 카드는 고르게 섞여 있다, 상대가 보통 실력으로 둔다)을 밝힌다", () => {
    for (const lesson of LESSONS) {
      const text = explainText(lesson);
      expect(text).toMatch(/고르게 섞여 있다고 보고/);
      expect(text).toMatch(/상대가 보통 실력으로 둔다고 볼 때의 답이에요/);
    }
  });
});

describe("글", () => {
  it("설명·물음·해설 글은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSONS.flatMap((l) =>
      l.steps.flatMap((s) =>
        s.kind === "explain" ? s.body : [s.question, s.explain],
      ),
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("단원 id와 배우기 목록 자리: 실전 뒤, 남은 패 세기 앞", () => {
    expect(LESSONS.map((l) => l.id)).toEqual([
      "strategy-eat",
      "strategy-floor",
      "strategy-bak",
    ]);
    const ids = GOSTOP_LESSONS.map((l) => l.id);
    expect(
      ids.slice(ids.indexOf("real") + 1, ids.indexOf("count-left")),
    ).toEqual(["strategy-eat", "strategy-floor", "strategy-bak"]);
  });
});
