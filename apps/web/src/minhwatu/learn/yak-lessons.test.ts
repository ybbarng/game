// 민화투 「약 막기와 죽은 약」 단원(yak-lessons.ts)의 기록·정답·숫자·장면을 확인한다.
// 퀴즈 답은 엔진 약 판정으로, 문제 정답은 컴퓨터 비교(bench 기록 yak-bench.json)로 정했다. 무거운 굴려 보기와 고수 컴퓨터는
// bench(yak.strength.ts)가 다시 돌리고, 여기서는 기록이 지금 소스로 만든 것인지(지문), 기록의 굴려 보기 결과가 기준을 넘는지,
// 문제마다 가르치는 개념 하나만 모르는 판정은 다른 보기를 고르는지(고정 규칙 1절) 본다.

import { createRng } from "@game/core/rng";
import { cardOf, HWATU_DECK, monthOf } from "@game/hwatu";
import { unseenCards } from "@game/minhwatu-ai";
import {
  cardPoints,
  STANDARD_RULES,
  viewOf,
  YAK_CARDS,
  YAK_NAMES,
  type YakId,
  yakList,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { TAGS } from "@/hwatu/learn/card-quiz";
import { boardProblems } from "@/hwatu/learn/realism";
import { SE_TIMES } from "@/hwatu/learn/strategy-pick";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";
import { toneProblems } from "@/study/tone";
import { slotFaults } from "@/tutorial/answer-slots";

import { minhwatuLessons } from "../tutorial";
import RECORD from "./yak-bench.json";
import { toldYak, type YakFact } from "./yak-facts";
import { yakSourceCount, yakSourceHash } from "./yak-hash-suite";
import {
  blockedBy,
  CAPTION,
  deadTargetOf,
  namedSeat,
  pileLabel,
  ROW_NAMES,
  type StatusAnswer,
  statusAnswerWith,
  statusSlots,
  YAK_RECORD,
  YAK_STEP_FACTS,
  YAK_STEP_PROBLEM,
  YAK_STEP_STATUS,
  yakBlockSteps,
  yakIsPlayed,
} from "./yak-lessons";
import {
  capturesOf,
  FULL,
  knowingWithout,
  LESSON_ID,
  lessonOf,
  ME,
  MIN_GAP,
  type Move,
  movesOf,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  problemKey,
  SEAT_NAMES,
  sameMove,
  screenOrder,
  shortcutHits,
  shortcutOk,
  slotSeed,
  splittingConcepts,
  takenShortcuts,
  YAK_CONCEPTS,
  type YakConcept,
} from "./yak-quiz";
import { unseenIds, worldOf } from "./yak-rollout-suite";
import {
  MIN_OPTIONS,
  naiveAllRight,
  OPTION_COUNT,
  optionsOk,
  sceneProblems,
} from "./yak-select-suite";

const LESSON = minhwatuLessons().find((l) => l.id === LESSON_ID);
if (!LESSON) throw new Error("약 막기 단원이 없다");
const STEPS = yakBlockSteps();
type Step = (typeof STEPS)[number];
type QuizStep = Extract<Step, { kind: "quiz" }>;

const PROBLEMS = YAK_RECORD.problems;
const PROBLEM_STEPS = STEPS.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = YAK_STEP_PROBLEM.get(s);
  return data ? [{ step: s, data, name: `${i + 1}쪽 문제` }] : [];
});
const STATUS_STEPS = STEPS.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = YAK_STEP_STATUS.get(s);
  return data ? [{ step: s, data, name: `${i + 1}쪽 퀴즈` }] : [];
});
const CASES = PROBLEMS.map((p, i) => [`${i}번 ${p.concept}`, p] as const);
const stepOf = (p: (typeof PROBLEMS)[number]): QuizStep => {
  const q = PROBLEM_STEPS.find((x) => x.data.problem === p);
  if (!q) throw new Error("단원에 없는 문제");
  return q.step;
};

/** 약 카드를 먹은 사람 수로 약의 형편을 따로 센다(규칙 글 그대로: 두 사람 이상이 나눠 먹으면 죽은 약, 하나면 그 사람만, 없으면 누구나) */
function holdersRule(captured: readonly (readonly string[])[], yak: YakId) {
  const holders = captured.flatMap((pile, seat) =>
    YAK_CARDS[yak].some((id) => pile.includes(id)) ? [seat] : [],
  );
  if (holders.length === 0) return { kind: "anyone" as const };
  if (holders.length === 1)
    return { kind: "only" as const, seat: holders[0] as number };
  return { kind: "none" as const };
}

describe("bench 기록", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 yak.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    // 엔진 6 + 화투 3 + 컴퓨터 판단 1 + 난수 1 + 공용 판정·화투 공용 전략 셈 둘 3 + 정답 자리 공용 셈·공용 지름길 정의 2
    // + 판정·굴려 보기·고르기 3(경로를 잘못 적거나 파일이 늘면 바뀐다)
    expect(yakSourceCount()).toBe(19);
    expect(RECORD.source).toBe(yakSourceHash());
  });

  it("기록의 문제와 퀴즈는 모두 단원에 쓰인다: 문제 열다섯, 퀴즈 다섯", () => {
    expect(PROBLEM_STEPS.map((q) => q.data.index)).toEqual(
      PROBLEMS.map((_, i) => i),
    );
    expect(STATUS_STEPS.map((q) => q.data.index)).toEqual([0, 1, 2, 3, 4]);
    expect(PROBLEMS).toHaveLength(15);
    expect(
      YAK_CONCEPTS.map((c) => PROBLEMS.filter((p) => p.concept === c).length),
    ).toEqual([8, 7]);
  });

  it("단원 차례: 설명(살아 있는 약, 죽은 약) → 퀴즈 다섯 → 설명(막을까, 점수를 챙길까) → 문제 열다섯 → 미션", () => {
    const kinds = (LESSON?.steps ?? []).map((s) =>
      s.kind === "explain" ? s.title : s.kind === "mission" ? s.title : "Q",
    );
    expect(kinds).toEqual([
      "살아 있는 약, 죽은 약",
      ...Array(5).fill("Q"),
      "막을까, 점수를 챙길까",
      ...Array(15).fill("Q"),
      "홍단 막기",
    ]);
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
      expect(p.comparison.worlds).toBe(RECORD.worlds);
      expect(p.comparison.seed).toBe(RECORD.seedStart + p.game);
      expect(p.comparison.stats[p.comparison.best]?.move).toEqual(p.options[0]);
      expect(p.options.length).toBeGreaterThanOrEqual(MIN_OPTIONS);
      expect(p.options.length).toBeLessThanOrEqual(OPTION_COUNT);
      for (const o of p.options.slice(1)) {
        const i = p.comparison.stats.findIndex((s) => sameMove(s.move, o));
        const g = p.comparison.gaps[i];
        expect(g?.diff).toBeGreaterThan(MIN_GAP);
        expect(g?.diff).toBeGreaterThan(SE_TIMES * (g?.se ?? Infinity));
      }
    },
  );

  it.each(CASES)(
    "%s: 보기는 모두 바닥 카드를 먹고, 먹을 바닥 카드를 고르는 보기가 없다",
    (_n, p) => {
      expect(optionsOk(p.scene, p.options)).toBe(true);
      for (const o of p.options) {
        expect(o.target).toBeUndefined();
        expect(capturesOf(p.scene, o).length).toBeGreaterThanOrEqual(2);
      }
    },
  );

  it("굴려 보기의 채움은 보이는 정보만 쓴다: 못 본 카드는 컴퓨터의 못 본 카드 셈과 같고, 채운 판에서 내 자리 화면은 장면과 같다", () => {
    for (const p of PROBLEMS) {
      const view = viewOf(worldOf(p.scene, createRng(7)), ME);
      expect(new Set(unseenIds(p.scene))).toEqual(new Set(unseenCards(view)));
      expect(view.hand).toEqual(p.scene.hand);
      expect(view.floor).toEqual(p.scene.floor);
      expect(view.captured).toEqual(p.scene.captured);
      // 내가 선이라 모두 손패 장수가 같고, 더미는 손패 장수 × 인원이다
      expect(view.handCounts).toEqual([3, 3, 3].map(() => p.scene.hand.length));
      expect(view.deckCount).toBe(p.scene.hand.length * 3);
    }
  });

  it("다른 씨앗으로 채우면 남의 손패가 달라진다(채움이 고정된 한 판이 아니다)", () => {
    const p = PROBLEMS[0];
    if (!p) throw new Error("문제가 없다");
    expect(worldOf(p.scene, createRng(1)).hands[1]).not.toEqual(
      worldOf(p.scene, createRng(2)).hands[1],
    );
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(CASES)(
    "%s: 모든 개념을 아는 판정은 정답을, 그 개념만 모르는 판정은 다른 보기를 고르고, 두 판정 모두 가름 폭이 넉넉하다",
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
    },
  );

  it.each(CASES)(
    "%s: 문제는 이름 붙인 개념 하나로만 갈린다(다른 개념만 모르는 판정은 정답을 가름 폭 넘게 고른다)",
    (_n, p) => {
      expect(splittingConcepts(p.scene, p.options)).toEqual([p.concept]);
      for (const c of YAK_CONCEPTS.filter((x) => x !== p.concept))
        expect(pickWith(p.scene, p.options, knowingWithout(c))).toBe(0);
    },
  );

  /** 풀이가 개념을 짚는 문장의 표시 낱말(개념마다 그 개념 풀이에만 나온다) */
  const REASON: Record<YakConcept, string> = {
    block: "이루지 못하게 막아요",
    dead: "이미 죽은 약이에요",
  };
  it.each(CASES)("%s: 풀이는 그 문제를 가르는 개념만 짚는다", (_n, p) => {
    for (const c of YAK_CONCEPTS)
      expect(stepOf(p).explain.includes(REASON[c]), c).toBe(c === p.concept);
  });

  it.each([
    ["단원 전체", PROBLEMS] as const,
    ...YAK_CONCEPTS.map(
      (c) => [`${c} 묶음`, PROBLEMS.filter((p) => p.concept === c)] as const,
    ),
  ])(
    "%s: 두 개념을 모두 모르는 판정(카드 점수와 내 약 진행만 본다)은 문제의 반 넘게 틀린다",
    (_n, group) => {
      const naive = knowingWithout(...YAK_CONCEPTS);
      const wrong = group.filter(
        (p) => pickWith(p.scene, p.options, naive) !== 0,
      );
      expect(wrong.length).toBeGreaterThan(group.length / 2);
    },
  );

  const groupRules = {
    lessonOf,
    lessonTarget: () => PROBLEMS.length,
    perConcept: (c: YakConcept) =>
      PROBLEMS.filter((p) => p.concept === c).length,
    shortcutHits,
    naiveAllRight,
    conceptGroups: true,
    slotSeed,
  };

  it("묶음 검사(화투 공용 groupFaults)도 단원과 개념마다의 묶음에서 걸리는 곳이 없다(정답 화면 자리와 차례 지름길 포함)", () => {
    const problems = PROBLEM_STEPS.map((q) => ({
      options: q.data.problem.options,
      at: q.step.answer,
      scene: q.data.problem.scene,
      concept: q.data.problem.concept,
    }));
    expect(groupFaults(problems, groupRules)).toEqual([]);
  });

  it("문제의 정답 화면 자리는 기록에 남긴 자리이고, 장면 고르기와 같은 공용 셈(lessonSlots)으로 다시 정해도 같다", () => {
    expect(PROBLEM_STEPS.map((q) => q.step.answer)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
    expect(lessonSlots(LESSON_ID, PROBLEMS, groupRules)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
  });

  it("약 판정 퀴즈의 정답 화면 자리는 공용 셈(answerSlots)이 정한 자리이고 고르다", () => {
    const steps = yakBlockSteps().filter(
      (s): s is QuizStep => s.kind === "quiz" && s.placed === "약 판정 퀴즈",
    );
    const slots = steps.map((s) => s.answer);
    expect(slots).toEqual(statusSlots());
    expect(
      slotFaults(
        "약 판정 퀴즈",
        slots,
        steps.map((s) => s.options.length),
      ),
    ).toEqual([]);
  });

  /**
   * 지름길 풀이: 개념 없이 보기의 겉모습만 보고 고르는 셈. 낼 카드의 종류(광·열끗·띠·피·쌍피)마다 고른다·피한다,
   * 보기에 나온 카드마다 피한다, 먹는 바닥 카드의 종류마다 고른다·피한다, 먹는 카드 점수가 가장 큰 보기를 고른다.
   * 고를 것이 여럿이거나 없으면 화면 차례로 맨 앞 보기를 고른다. 어느 지름길도 문제의 3분의 1 넘게 틀려야 한다
   */
  it.each([
    ["단원 전체", PROBLEM_STEPS] as const,
    ...YAK_CONCEPTS.map(
      (c) =>
        [
          `${c} 묶음`,
          PROBLEM_STEPS.filter((q) => q.data.problem.concept === c),
        ] as const,
    ),
  ])(
    "%s: 어느 지름길 풀이도 문제의 3분의 1 넘게 틀린다(정답·오답 양쪽의 종류와 카드, 화면 보기 차례)",
    (_n, group) => {
      for (const q of group)
        expect(q.data.order).toEqual(
          screenOrder(
            q.data.problem.options.length,
            q.step.answer,
            problemKey(q.data.problem),
          ),
        );
      const hits = shortcutHits(
        group.map((q) => ({
          options: q.data.problem.options,
          at: q.step.answer,
          scene: q.data.problem.scene,
        })),
      );
      expect(hits.get("먹는 카드 점수가 가장 큰 보기")).toBeDefined();
      expect(hits.get("고른다 ribbon")).toBeDefined();
      expect(hits.get("약 카드를 먹는 보기")).toBeDefined();
      expect(hits.get("약 카드를 먹지 않는 보기")).toBeDefined();
      const tooEasy = [...hits].filter(([, h]) => !shortcutOk(h, group.length));
      expect(tooEasy).toEqual([]);
    },
  );

  it("지름길 풀이는 조건에 맞는 보기 모두를 고른다: 「먹는 카드 광을 고른다」는 광을 먹는 보기를, 없으면 모든 보기를 낸다", () => {
    const scene = { hand: [], floor: ["01g", "02p"], captured: [[], [], []] };
    const pick = (name: string, shown: Move[]) =>
      takenShortcuts()
        .find((s) => s.name === name)
        ?.pick(shown, scene);
    // 화면 [2월 피로 2월 피를 먹음, 1월 피로 1월 광을 먹음]: 광을 먹는 보기는 화면 1번
    expect(
      pick("먹는 카드 고른다 gwang", [{ card: "02q" }, { card: "01p" }]),
    ).toEqual([1]);
    // 광을 먹는 보기가 없으면 모든 보기 가운데 아무거나
    expect(
      pick("먹는 카드 고른다 gwang", [{ card: "02q" }, { card: "03p" }]),
    ).toEqual([0, 1]);
    // 먹는 카드 점수가 가장 큰 보기: 광(20점)을 먹는 1번
    expect(
      pick("먹는 카드 점수가 가장 큰 보기", [{ card: "02q" }, { card: "01p" }]),
    ).toEqual([1]);
  });

  it("정답 자리가 한쪽으로 몰리지 않는다(문제·퀴즈 모두 어느 자리도 반을 넘지 않는다)", () => {
    for (const group of [PROBLEM_STEPS, STATUS_STEPS])
      for (let i = 0; i < OPTION_COUNT; i++)
        expect(
          group.filter((q) => q.step.answer === i).length,
          `${i}번 자리`,
        ).toBeLessThanOrEqual(group.length / 2);
  });
});

describe("퀴즈: 약이 살았나", () => {
  it.each(STATUS_STEPS.map((q) => [q.name, q] as const))(
    "%s: 답은 엔진 약 판정으로 센 형편이고, 먹은 사람 수로 따로 센 형편과 같다",
    (_n, { step, data }) => {
      const { quiz } = data;
      const answer = statusAnswerWith(quiz, true);
      expect(data.order[step.answer]).toBe(answer);
      const rule = holdersRule(quiz.captured, quiz.yak);
      expect(rule.kind).toBe(answer);
      if (rule.kind === "only") expect(namedSeat(quiz)).toBe(rule.seat);
    },
  );

  it.each(STATUS_STEPS.map((q) => [q.name, q] as const))(
    "%s: 죽은 약을 모르는 풀이(남이 먹은 카드도 내 것처럼 센다)는 같은 판정으로 다른 보기를 고른다",
    (_n, { step, data }) => {
      const naive = statusAnswerWith(data.quiz, false);
      expect(naive).toBe("anyone");
      expect(data.order.indexOf(naive)).not.toBe(step.answer);
    },
  );

  it("퀴즈 답은 죽은 약과 한 사람만 이룰 수 있는 약이 섞여 있고, 약은 모두 다르다", () => {
    const answers = STATUS_STEPS.map((q) =>
      statusAnswerWith(q.data.quiz, true),
    );
    expect(answers).toEqual(["none", "only", "none", "only", "none"]);
    expect(new Set(STATUS_STEPS.map((q) => q.data.quiz.yak)).size).toBe(5);
  });

  it("보기 꼴(○○만·누구나·아무도)을 하나만 고르는 지름길은 퀴즈의 3분의 1 넘게 틀린다", () => {
    for (const kind of ["only", "anyone", "none"] as StatusAnswer[]) {
      const hits = STATUS_STEPS.filter(
        (q) => q.data.order[q.step.answer] === kind,
      ).length;
      expect(shortcutOk(hits, STATUS_STEPS.length), kind).toBe(true);
    }
  });

  it.each(STATUS_STEPS.map((q) => [q.name, q] as const))(
    "%s: 먹은 패는 실제 판에서 나올 수 있다(달마다 0·2·4장, 한 번 먹은 카드는 옮겨 가지 않는다)",
    (_n, { data }) => {
      expect(boardProblems({ captured: data.quiz.captured })).toEqual([]);
    },
  );

  it.each(STATUS_STEPS.map((q) => [q.name, q] as const))(
    "%s: 그림은 사람마다 먹은 패 한 줄, 「○○만」 보기는 그 약 카드를 먹은 사람을 부른다",
    (_n, { step, data }) => {
      expect(step.scene?.caption).toBe(CAPTION);
      expect(step.scene?.rows.map((r) => r.label)).toEqual(
        [0, 1, 2].map(pileLabel),
      );
      expect(step.scene?.rows.map((r) => r.cards.map((c) => c.id))).toEqual(
        data.quiz.captured,
      );
      const named = data.named;
      expect(
        YAK_CARDS[data.quiz.yak].some((id) =>
          data.quiz.captured[named]?.includes(id),
        ),
      ).toBe(true);
      expect(step.options).toContain(`${SEAT_NAMES[named]}만 이룰 수 있어요`);
      expect(step.question).toContain(YAK_NAMES[data.quiz.yak]);
    },
  );
});

describe("풀이가 짚는 사실은 장면과 맞는다", () => {
  it.each(CASES)("%s", (_n, p) => {
    const [answer, naive] = p.options as [Move, Move, ...Move[]];
    const got = capturesOf(p.scene, answer);
    const naiveGot = capturesOf(p.scene, naive);
    const explain = stepOf(p).explain;
    if (p.concept === "block") {
      const { yak, seat } = blockedBy(p.scene, answer);
      // 그 사람만 그 약 카드를 먹었다(나와 다른 사람은 없다)
      expect(holdersRule(p.scene.captured, yak)).toEqual({
        kind: "only",
        seat,
      });
      expect(seat).not.toBe(ME);
      // 정답 수는 그 약 카드를 가져오고, 모르는 판정의 수는 가져오지 않는다
      expect(got.some((id) => YAK_CARDS[yak].includes(id))).toBe(true);
      expect(naiveGot.some((id) => YAK_CARDS[yak].includes(id))).toBe(false);
      expect(explain.includes(`${YAK_NAMES[yak]} 카드라, 내서`)).toBe(
        yakIsPlayed(answer, yak),
      );
      // 「지금 먹지 않으면 남이 먼저 가져갈 수도」: 다른 보기로 먹을 바닥 카드마다 그 달 카드가 남의 손패나 더미에 남았다
      // (컴퓨터의 못 본 카드 셈으로 따로 센다). 그 달 나머지가 모두 보이면 다음 차례에도 나만 먹을 수 있다
      expect(explain).toContain("지금 먹지 않으면 남이 먼저 가져갈 수도");
      const unseen = unseenCards(viewOf(worldOf(p.scene, createRng(9)), ME));
      for (const o of p.options.slice(1)) {
        const floorTaken = capturesOf(p.scene, o).filter((id) => id !== o.card);
        expect(
          floorTaken.some((id) =>
            unseen.some((u) => monthOf(u) === monthOf(id)),
          ),
          `${o.card}로 먹을 ${floorTaken.join(",")}`,
        ).toBe(true);
      }
    } else {
      const yak = deadTargetOf(p.scene, naive);
      // 그 약 카드를 두 사람 이상이 나눠 먹었고, 모르는 판정의 수가 그 약 카드를 가져온다
      expect(holdersRule(p.scene.captured, yak).kind).toBe("none");
      expect(naiveGot.some((id) => YAK_CARDS[yak].includes(id))).toBe(true);
      const pts = (ids: string[]) =>
        ids.reduce((n, id) => n + cardPoints(id), 0);
      expect(explain.includes("점수가 더 큰 카드를 먹는")).toBe(
        pts(got) > pts(naiveGot),
      );
    }
  });
});

/* ---------- 글 속 숫자 ---------- */

const KIND_LABEL = {
  gwang: "광",
  animal: "열끗",
  ribbon: "띠",
  pi: "피",
} as const;
const rawProblem = (i: number) =>
  (RECORD as unknown as typeof YAK_RECORD).problems[i];

/** 근거 항목의 값을 엔진·카드 자료·기록으로 따로 센다 */
function computed(fact: YakFact): string {
  switch (fact.kind) {
    case "kindPoints": {
      const id = HWATU_DECK.filter((c) => c.kind === fact.card).map(
        (c) => c.id,
      );
      const pts = new Set(id.map(cardPoints));
      expect(pts.size).toBe(1);
      return `${[...pts][0]}점`;
    }
    case "yakValue":
      return `${yakList(STANDARD_RULES).find((y) => y.id === fact.yak)?.value}점`;
    case "yakSize":
      return `${YAK_CARDS[fact.yak].length}장`;
    case "yakMonth":
      return `${monthOf(YAK_CARDS[fact.yak][fact.index] as string)}월`;
    case "worlds":
      return `${RECORD.worlds}번`;
    case "minGap":
      return `${MIN_GAP}점`;
    case "seTimes":
      return `${SE_TIMES}배`;
    case "card":
      return `${monthOf(fact.id)}월 ${KIND_LABEL[cardOf(fact.id).kind]}`;
    case "have":
      return `${YAK_CARDS[fact.yak].filter((id) => fact.piles[fact.seat]?.includes(id)).length}장`;
    case "gap": {
      const p = rawProblem(fact.problem);
      const o = p?.options[fact.option];
      const i =
        p?.comparison.stats.findIndex((s) => o && sameMove(s.move, o)) ?? -1;
      return `${(Math.round((p?.comparison.gaps[i]?.diff ?? Number.NaN) * 10) / 10).toFixed(1)}점`;
    }
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·기록으로 다시 센다", () => {
  const facts = STEPS.flatMap((s) => YAK_STEP_FACTS.get(s) ?? []);

  it.each(facts.map((f, i) => [`${i} ${f.kind} ${toldYak(f)}`, f] as const))(
    "%s",
    (_t, fact) => {
      expect(fact.shown).toBe(computed(fact));
    },
  );

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON?.title} ${LESSON?.summary}`).not.toMatch(/\d/);
    for (const st of STEPS) {
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, ...st.options, st.explain].join("\n");
      for (const fact of YAK_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldYak(fact), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  it("일부러 두 숫자를 맞바꾸면 다시 센 값과 어긋난다", () => {
    const [a, b] = facts.filter((f) => f.kind === "gap");
    if (!a || !b || a.shown === b.shown) throw new Error("맞바꿀 차이가 없다");
    expect({ ...a, shown: b.shown }.shown).not.toBe(computed(a));
  });

  it.each(PROBLEM_STEPS.map((q) => [q.name, q] as const))(
    "%s: 풀이에 보인 차이는 보기마다 하나씩, 모두 기준 점수 넘게",
    (_n, { step, data }) => {
      const gaps = (YAK_STEP_FACTS.get(step) ?? []).filter(
        (f) => f.kind === "gap",
      );
      expect(gaps).toHaveLength(data.problem.options.length - 1);
      for (const g of gaps)
        expect(Number(g.shown.replace("점", ""))).toBeGreaterThan(MIN_GAP);
    },
  );
});

/* ---------- 그림과 물음 ---------- */

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("문제 그림: 내 손패·바닥·자리마다 먹은 패 다섯 줄, 보기 카드에만 가·나·다, 그림 위에 「셋이서 · 기본 규칙」", () => {
    for (const { step, data } of PROBLEM_STEPS) {
      const { problem: p, order } = data;
      const rows = step.scene?.rows ?? [];
      expect(step.scene?.caption).toBe(CAPTION);
      expect(rows.map((r) => r.label)).toEqual([
        ROW_NAMES.hand,
        ROW_NAMES.floor,
        ...[0, 1, 2].map(pileLabel),
      ]);
      const view = viewOf(worldOf(p.scene, createRng(5)), ME);
      expect(rows[0]?.cards.map((c) => c.id)).toEqual(view.hand);
      expect(rows[1]?.cards.map((c) => c.id)).toEqual(view.floor);
      for (const seat of [0, 1, 2])
        expect(rows[2 + seat]?.cards.map((c) => c.id)).toEqual(
          view.captured[seat],
        );
      const tagged = (rows[0]?.cards ?? []).filter((c) => c.tag);
      expect(tagged).toHaveLength(order.length);
      expect(tagged.map((c) => [c.tag, c.id]).sort()).toEqual(
        order.map((i, k) => [TAGS[k], p.options[i]?.card]).sort(),
      );
      expect(step.options).toEqual(order.map((_, k) => TAGS[k]));
      expect(order[step.answer]).toBe(0);
    }
  });

  it("문제 물음은 판단거리(약·막기·죽은 약·점수)를 먼저 말하지 않고, 인원·규칙·차례를 밝힌다", () => {
    for (const { name, step } of PROBLEM_STEPS) {
      expect(step.question, name).not.toMatch(/약|막|죽|점수|홍단|청단|초단/);
      expect(step.question).toContain("셋이서 기본 규칙으로");
      expect(step.question).toContain("내 다음은 지우, 그다음은 하준 차례예요");
    }
  });

  it("그림 속 글(줄 이름·인원)에 숫자·정답 보기가 없다", () => {
    for (const { step } of [...PROBLEM_STEPS, ...STATUS_STEPS]) {
      const text = [
        step.scene?.caption ?? "",
        ...(step.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      expect(text).not.toContain(step.options[step.answer]);
    }
  });
});

/** 개념마다 그 개념을 가르치는 설명 글(단원은 아무 차례로 시작할 수 있으니 이 단원 설명 쪽에 있어야 한다) */
const TAUGHT_BY: Record<YakConcept, RegExp> = {
  block:
    /남은 약 카드 가운데 하나를 내가 먹어 그 사람이 약을 이루지 못하게 막을 수 있어요/,
  dead: /한 장이라도 누군가 먹으면, 그 카드를 먹은 사람 말고는 아무도 그 약을 이룰 수 없어요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = STEPS.flatMap((s) =>
    s.kind === "explain" ? s.body : [],
  ).join("\n");
  it.each(YAK_CONCEPTS.map((c) => [c] as const))(
    "%s 개념은 이 단원 설명 쪽에 있다",
    (c) => {
      expect(explainText).toMatch(TAUGHT_BY[c]);
    },
  );
  it("문제가 기대는 약 규칙(기본 규칙의 약 여섯과 점수, 카드 점수)과 정답을 정한 방법을 이 단원이 알린다", () => {
    for (const { id } of yakList(STANDARD_RULES))
      expect(explainText).toContain(`**${YAK_NAMES[id]}**(`);
    expect(explainText).toMatch(/고르게 섞여 있다고 보고/);
    expect(explainText).toMatch(
      /다른 사람이 보통 실력으로 친다고 볼 때의 답이에요/,
    );
    expect(explainText).toMatch(
      /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류예요/,
    );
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
