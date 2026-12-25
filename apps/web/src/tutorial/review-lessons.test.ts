// 마이티 고급 5 「내 판 복기하기」(review-lessons.ts)의 글과 문제. 정답을 표의 값만으로 다시 구하고, 이름 붙은 틀린 생각과 겉모습만 보는
// 요령으로는 풀리지 않는지 본다. 적어 둔 값이 해설과 같은지는 `review-values.test.ts`, 추측을 새로 한 답은 `review-again.test.ts`가 본다.
import { describe, expect, it } from "vitest";

import { shownMoney } from "@/game/shown-money";
import { MIGHTY_VERDICT_STEPS } from "@/game/verdict-steps";
import { VERDICT_LABEL } from "@/review/commentary";
import { REVIEW_LESSON_LINKS } from "@/review/lesson-links";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import { LESSONS } from "./lessons";
import { repeatedAnswers } from "./neighbor-answers-suite";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";
import {
  bestOf,
  chosenOf,
  gapOf,
  gradeIndex,
  pairGap,
  REVIEW_LESSON_ID,
  REVIEW_STEP_DATA,
  type ReviewQuiz,
  whenOf,
  worstGap,
} from "./review-lessons";
import {
  AGAIN_SCENE,
  EXAMPLE_BID,
  EXAMPLE_MOVE,
  EXAMPLE_ROUND,
  type ReviewMove,
} from "./review-scenes";

const LESSON = LESSONS.find((l) => l.id === REVIEW_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const QUIZZES = STEPS.flatMap((step, i) => {
  const data = REVIEW_STEP_DATA.get(step);
  return step.kind === "quiz" && data
    ? [{ step, data, name: `${i + 1}쪽 ${data.concept}` }]
    : [];
});
const GRADES = ["good", "fine", "slip", "bad"] as const;
const own = (m: ReviewMove) => chosenOf(m)[1];
const most = <T>(list: readonly T[], of: (item: T) => number) =>
  list.reduce(
    (best, item, i) => (of(item) > of(list[best] as T) ? i : best),
    0,
  );
const GRADED = ["gap", "bid", "luck"];

/** 표의 값만으로 다시 구한 정답 */
function rightOf(q: ReviewQuiz): number {
  if (q.concept === "sign") return 0;
  if (q.concept === "first") return most(q.round.moves, gapOf);
  if (q.concept === "round") return most(q.rounds, worstGap);
  if (q.concept === "close") return most(q.scenes, (s) => -pairGap(s.move));
  return gradeIndex(gapOf(q.scene.move));
}

/** 이름 붙은 틀린 생각이 고르는 보기 */
const WRONG: Record<string, (q: ReviewQuiz) => number | null> = {
  "이 턴에 오가는 돈으로 읽는다": (q) => (q.concept === "sign" ? 1 : null),
  "가장 좋은 수와의 차이로 읽는다": (q) => (q.concept === "sign" ? 2 : null),
  "내가 고른 것의 평균만 보고 평가한다": (q) =>
    q.concept === "gap" || q.concept === "bid"
      ? gradeIndex(Math.max(0, -own(q.scene.move)))
      : null,
  "판이 끝나고 돈을 받았는지로 평가한다": (q) =>
    q.concept === "luck" ? (q.scene.end.money > 0 ? 0 : 3) : null,
  "가장 먼저 고른 곳": (q) => (q.concept === "first" ? 0 : null),
  "평균 돈이 가장 낮은 곳": (q) =>
    q.concept === "first" ? most(q.round.moves, (m) => -own(m)) : null,
  "평균 돈이 가장 높은 곳": (q) =>
    q.concept === "first" ? most(q.round.moves, own) : null,
  "돈을 가장 많이 잃은 판": (q) =>
    q.concept === "round" ? most(q.rounds, (r) => -r.end.money) : null,
  "돈을 가장 많이 딴 판": (q) =>
    q.concept === "round" ? most(q.rounds, (r) => r.end.money) : null,
  "차이가 클수록 바뀌기 쉽다고 본다": (q) =>
    q.concept === "close" ? most(q.scenes, (s) => pairGap(s.move)) : null,
  "0에 가까운 값이 바뀌기 쉽다고 본다": (q) =>
    q.concept === "close"
      ? most(q.scenes, (s) => -Math.abs(bestOf(s.move)[1]))
      : null,
};

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 정답은 표의 값만으로 다시 구한 것과 같다",
    (_n, { data, step }) => {
      expect(step.answer).toBe(rightOf(data));
    },
  );

  it.each(Object.entries(WRONG))(
    "「%s」는 그 개념의 문제를 하나도 맞히지 못한다",
    (_idea, pick) => {
      const picks = QUIZZES.map((q) => [pick(q.data), q.step.answer] as const);
      expect(picks.some(([p]) => p !== null)).toBe(true);
      for (const [p, answer] of picks) expect(p).not.toBe(answer);
    },
  );

  it("평가 네 등급은 정해진 이름이고, 그 밖의 틀린 보기에는 모두 이름 붙은 틀린 생각이 있다", () => {
    for (const { data, step, name } of QUIZZES) {
      if (GRADED.includes(data.concept)) {
        expect(step.options).toEqual(GRADES.map((g) => VERDICT_LABEL[g]));
        continue;
      }
      const named = new Set(Object.values(WRONG).map((pick) => pick(data)));
      step.options.forEach((option, i) => {
        if (i !== step.answer) expect(named, `${name} ${option}`).toContain(i);
      });
    }
  });

  it("카드 평가는 네 등급을 모두 묻고, 결과와 다른 평가는 받은 판의 나쁜 수와 낸 판의 좋은 수다", () => {
    const answers = (concept: string) =>
      QUIZZES.filter((q) => q.data.concept === concept)
        .map((q) => q.step.answer)
        .sort();
    expect(answers("gap")).toEqual([0, 1, 2, 3]);
    expect(answers("bid")).toEqual([0, 3]);
    expect(answers("luck")).toEqual([0, 3]);
  });

  it("바로 앞 설명의 평가와 다음 문제의 정답은 다르다", () => {
    const after = (move: ReviewMove, concept: string) =>
      expect(
        QUIZZES.find((q) => q.data.concept === concept)?.step.answer,
      ).not.toBe(gradeIndex(gapOf(move)));
    after(EXAMPLE_MOVE.move, "gap");
    after(EXAMPLE_BID.move, "bid");
  });
});

describe("지름길로 풀리지 않는다", () => {
  const orders = lessonQuizOrders(LESSONS).get(REVIEW_LESSON_ID);
  const shown = STEPS.flatMap((step, i) => {
    if (step.kind !== "quiz") return [];
    const order = orders?.[i] ?? step.options.map((_, k) => k);
    return [
      {
        concept: REVIEW_STEP_DATA.get(step)?.concept,
        options: order.map((k) => step.options[k] as string),
        answer: order.indexOf(step.answer),
      },
    ];
  });

  it("평가 문제 여덟은 보기만 보고 3분의 2를 맞힐 수 없다", () => {
    const verdicts = shown.filter((q) => GRADED.includes(q.concept as string));
    expect(verdicts).toHaveLength(8);
    expect(optionShortcutFaults(verdicts)).toEqual([]);
    expect(answerSpreadFaults(verdicts)).toEqual([]);
  });

  it("먼저 볼 곳 셋은 정답 자리가 모두 다르고, 한 평균만 보고 3분의 2를 넘게 맞힐 수 없다", () => {
    const firsts = QUIZZES.flatMap(({ data, step }) =>
      data.concept === "first" ? [{ moves: data.round.moves, step }] : [],
    );
    expect(new Set(firsts.map((q) => q.step.answer)).size).toBe(3);
    const picks: Record<string, (m: ReviewMove) => number> = {
      "맨 앞": (m) => (m.kind === "bid" ? 0 : -m.turn),
      "맨 뒤": (m) => (m.kind === "bid" ? 0 : m.turn),
      "고른 것의 평균이 가장 낮은": (m) => -own(m),
      "고른 것의 평균이 가장 높은": own,
      "가장 좋은 것의 평균이 가장 낮은": (m) => -bestOf(m)[1],
      "가장 좋은 것의 평균이 가장 높은": (m) => bestOf(m)[1],
    };
    const solved = Object.entries(picks)
      .filter(
        ([, by]) =>
          firsts.filter(({ moves, step }) => most(moves, by) === step.answer)
            .length > 2,
      )
      .map(([name]) => name);
    expect(solved).toEqual([]);
    // 고른 것이 가장 좋은 줄은 차이가 0이라 빼고 찍을 수 있다
    for (const { moves } of firsts)
      expect(moves.every((m) => gapOf(m) > 0)).toBe(true);
  });

  it("물음 앞 문장이나 앞 문제의 정답 글이 답을 가리키지 않는다", () => {
    expect(
      asideShortcutFaults(
        asideGroups(STEPS, (step) => REVIEW_STEP_DATA.get(step)?.concept),
      ),
    ).toEqual([]);
    expect(repeatedAnswers(shown)).toEqual([]);
  });
});

describe("글", () => {
  const pageText = (title: string) => {
    const page = STEPS.find((s) => s.kind === "explain" && s.title === title);
    return page?.kind === "explain" ? page.body.join(" ") : "";
  };

  it("해요체 마침표로 쓴다", () => {
    expect(LESSON && toneProblems(lessonTexts([LESSON]).slice(1))).toEqual([]);
  });

  it("평가를 묻는 표는 내가 고른 줄에만 표시가 있다(가장 큰 줄의 표시가 있고 없음으로 답이 드러나지 않는다)", () => {
    for (const { data, step } of QUIZZES)
      if (GRADED.includes(data.concept))
        expect(step.table?.rows.map((row) => row[2])).toEqual(
          step.table?.rows.map((_, i) => (i ? "" : "내가 고름")),
        );
  });

  it("다시 추측한 설명의 표는 세 카드의 값이 모두 내려갔다", () => {
    const { move, again } = AGAIN_SCENE;
    const before = Object.entries(move.values);
    expect(before).toHaveLength(3);
    for (const [card, value] of before)
      expect(again[card], card).toBeLessThan(value);
  });

  it("표의 줄마다 칸 수가 머리글과 같다", () => {
    const tables = STEPS.flatMap((s) =>
      s.kind !== "mission" && s.table ? [s.table] : [],
    );
    expect(tables.length).toBeGreaterThan(0);
    for (const { caption, columns, rows } of tables)
      for (const row of rows) expect(row, caption).toHaveLength(columns.length);
  });

  it("평가 표의 구간은 해설이 평가를 나누는 돈과 같다", () => {
    const page = STEPS.find(
      (s) => s.kind === "explain" && s.table?.columns[0] === "평가",
    );
    const [good, fine, slip] = MIGHTY_VERDICT_STEPS.map(shownMoney);
    expect(page?.kind === "explain" && page.table?.rows).toEqual([
      ["좋은 수", `${good} 미만`],
      ["괜찮은 수", `${good}부터 ${fine} 미만`],
      ["아쉬운 수", `${fine}부터 ${slip} 미만`],
      ["나쁜 수", `${slip} 이상`],
    ]);
  });

  it("설명 판은 돈을 냈지만 크게 놓친 것이 없고, 가장 큰 차이를 글이 말한 턴에 놓쳤다", () => {
    expect(EXAMPLE_ROUND.end.money).toBeLessThan(0);
    const worst = worstGap(EXAMPLE_ROUND);
    expect(gradeIndex(worst)).toBe(0);
    const at = EXAMPLE_ROUND.moves.find((m) => gapOf(m) === worst);
    expect(pageText("진 판에도 좋은 수가 있어요")).toContain(
      `가장 큰 차이가 ${at && whenOf(at)}의 ${worst}뿐`,
    );
  });

  it("다시 추측한 설명은 앞서던 카드가 바뀌었다고 한다", () => {
    const { move, again } = AGAIN_SCENE;
    const text = pageText("해설은 컴퓨터의 의견");
    const [before, after] = [bestOf(move), bestOf({ ...move, values: again })];
    expect(before[0]).not.toBe(after[0]);
    expect(text.indexOf(before[0])).toBeGreaterThan(-1);
    expect(text.indexOf(after[0])).toBeGreaterThan(text.indexOf(before[0]));
  });
});

it("지난 게임 화면의 단추는 이 단원을 연다", () => {
  expect(REVIEW_LESSON_LINKS.mighty?.href).toBe(
    `/mighty?lesson=${REVIEW_LESSON_ID}`,
  );
});
