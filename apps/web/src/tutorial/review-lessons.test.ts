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
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
} from "./option-shortcuts";
import AGAIN_RECORD from "./review-again.json";
import {
  reviewAgainSourceHash,
  reviewAgainSources,
} from "./review-again-hash-suite";
import { gradeIndex } from "./review-grade";
import {
  BID_AGAIN,
  bestOf,
  chosenOf,
  gapOf,
  pairGap,
  pairOf,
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

const DOC = import.meta.glob<string>(
  "../../../../docs/60-curriculum-mighty.md",
  { query: "?raw", import: "default", eager: true },
);
const SCREEN = import.meta.glob<string>("../review/ReplayView.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});
/** 다시 추측했을 때의 재기 기록(`review-again.strength.ts`) */
const againOf = (band: string) => {
  const row = AGAIN_RECORD.bands.find((r) => r.band === band);
  if (!row) throw new Error(`기록이 없다: ${band}`);
  return row;
};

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
type Graded = Extract<ReviewQuiz, { scene: unknown }>;

/** 표의 값만으로 다시 구한 정답 */
function rightOf(q: ReviewQuiz): number {
  if (q.concept === "sign") return 0;
  if (q.concept === "first")
    return most(q.round.moves, (m) =>
      m.kind === "bid" && gapOf(m) < BID_AGAIN ? -1 : gapOf(m),
    );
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
  "가장 먼저 고른 곳": (q) => (q.concept === "first" ? 0 : null),
  "평균 돈이 가장 낮은 곳": (q) =>
    q.concept === "first" ? most(q.round.moves, (m) => -own(m)) : null,
  "평균 돈이 가장 높은 곳": (q) =>
    q.concept === "first" ? most(q.round.moves, own) : null,
  "카드를 낸 곳 가운데 평균 돈이 가장 높은 곳": (q) =>
    q.concept === "first"
      ? most(q.round.moves, (m) =>
          m.kind === "bid" ? Number.NEGATIVE_INFINITY : own(m),
        )
      : null,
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

  it("결과와 다른 평가는 돈을 받은 판과 낸 판마다 좋은 수와 그렇지 않은 수를 하나씩 묻는다", () => {
    const kinds = QUIZZES.flatMap(({ data, step }) =>
      data.concept === "luck"
        ? [
            `${data.scene.end.money > 0 ? "받음" : "냄"} ${step.answer ? "더 있음" : "좋음"}`,
          ]
        : [],
    );
    expect(kinds.sort()).toEqual([
      "냄 더 있음",
      "냄 좋음",
      "받음 더 있음",
      "받음 좋음",
    ]);
  });

  it("카드 평가는 네 등급을 모두 묻고, 차이가 0이 아닌 좋은 수도 묻는다", () => {
    const answers = (concept: string) =>
      QUIZZES.filter((q) => q.data.concept === concept)
        .map((q) => q.step.answer)
        .sort();
    expect(answers("gap")).toEqual([0, 1, 2, 3]);
    expect(answers("bid")).toEqual([0, 3]);
    const near = QUIZZES.filter(
      ({ data, step }) =>
        data.concept === "gap" &&
        step.answer === 0 &&
        gapOf(data.scene.move) > 0,
    );
    expect(near).toHaveLength(1);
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

  it("평가 문제는 보기만 보고 3분의 2를 맞힐 수 없다", () => {
    const verdicts = shown.filter((q) => GRADED.includes(q.concept as string));
    expect(optionShortcutFaults(verdicts)).toEqual([]);
    expect(answerSpreadFaults(verdicts)).toEqual([]);
  });

  /** 평가 문제에서 빼 보지 않고 읽을 수 있는 단서. 참이면 한 평가, 거짓이면 다른 평가로 찍는다 */
  const CUES: Record<string, (q: Graded) => boolean> = {
    "내가 고른 것이 가장 크다": (q) => gapOf(q.scene.move) === 0,
    "내 평균이 −다": (q) => own(q.scene.move) < 0,
    "판이 끝나고 돈을 받았다": (q) => q.scene.end.money > 0,
  };
  const graded = QUIZZES.flatMap(({ data, step }) =>
    GRADED.includes(data.concept)
      ? [{ data: data as Graded, answer: step.answer }]
      : [],
  );
  it.each(
    Object.entries(CUES).flatMap(([name, cue]) =>
      [
        ["평가 문제 모두", graded] as const,
        ...(["gap", "luck"] as const).map(
          (c) => [c, graded.filter((q) => q.data.concept === c)] as const,
        ),
      ].map(([group, list]) => [name, group, cue, list] as const),
    ),
  )(
    "「%s」로 두 평가를 갈라 찍어도 3분의 2를 맞힐 수 없다(%s)",
    (_n, _g, cue, list) => {
      const solved = GRADES.flatMap((_a, yes) =>
        GRADES.flatMap((_b, no) => {
          const hits = list.filter(
            (q) => q.answer === (cue(q.data) ? yes : no),
          ).length;
          return guessMissesEnough(hits, list.length)
            ? []
            : [`${GRADES[yes]}/${GRADES[no]} ${hits}`];
        }),
      );
      expect(solved).toEqual([]);
    },
  );

  // 공약은 다시 추측해도 답이 그대로인 것만 낼 수 있어, 차이가 없는 좋은 수와 차이가 큰 나쁜 수 둘뿐이다. 그래서 공약 둘만 보면
  // 「가장 크면 좋은 수, 아니면 나쁜 수」로 풀린다. 카드 문제에서 경계를 이미 묻고, 여기서는 출마와 포기를 견주는 것만 묻는다
  it("예외: 공약 문제 둘은 가장 큰지만 봐도 풀린다", () => {
    const bids = graded.filter((q) => q.data.concept === "bid");
    expect(bids).toHaveLength(2);
    for (const { data, answer } of bids)
      expect(answer).toBe(gapOf(data.scene.move) === 0 ? 0 : 3);
  });

  it("먼저 볼 곳 가운데 하나는 공약의 기준을 알아야 풀린다", () => {
    const missed = QUIZZES.flatMap(({ data, step }) =>
      data.concept === "first" && most(data.round.moves, gapOf) !== step.answer
        ? [data.round.moves[most(data.round.moves, gapOf)]?.kind]
        : [],
    );
    expect(missed).toEqual(["bid"]);
  });

  it("먼저 볼 곳 셋은 정답 자리가 모두 다르고, 한 평균만 보고 3분의 2를 맞힐 수 없다", () => {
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
          !guessMissesEnough(
            firsts.filter(({ moves, step }) => most(moves, by) === step.answer)
              .length,
            firsts.length,
          ),
      )
      .map(([name]) => name);
    expect(solved).toEqual([]);
    // 고른 것이 가장 좋은 줄은 차이가 0이라 빼고 찍을 수 있다
    for (const { moves } of firsts)
      expect(moves.every((m) => gapOf(m) > 0)).toBe(true);
  });

  it("카드 평가에는 내 평균이 −인 좋은 수와 좋지 않은 수가 모두 있다", () => {
    const good = QUIZZES.flatMap(({ data, step }) =>
      data.concept === "gap" && own(data.scene.move) < 0
        ? [step.answer === 0]
        : [],
    );
    expect(new Set(good)).toEqual(new Set([true, false]));
  });

  it("바뀌기 쉬운 짝은 카드의 높낮이만 봐서는 하나로 좁혀지지 않는다", () => {
    const [close] = QUIZZES.flatMap(({ data }) =>
      data.concept === "close" ? [data.scenes] : [],
    );
    const pairs = (close ?? []).map((s) =>
      pairOf(s.move).map(([name]) => name),
    );
    const low = (name: string) => /[2-9]$/.test(name);
    // 「A가 없는 짝」, 「둘 다 낮은 짝」으로 찍으면 둘이 남는다
    expect(pairs.filter((p) => !p.some((n) => n.endsWith("A")))).toHaveLength(
      2,
    );
    expect(pairs.filter((p) => p.every(low))).toHaveLength(2);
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

  it("다시 추측한 설명의 표는 두 번 모두 세 카드의 차이가 「아쉬운 수」보다 작다", () => {
    const { move, again } = AGAIN_SCENE;
    for (const values of [move.values, again].map(Object.values<number>)) {
      expect(values).toHaveLength(3);
      expect(
        gradeIndex(Math.max(...values) - Math.min(...values)),
      ).toBeLessThan(2);
    }
  });

  it("공약 문제의 나쁜 수는 다시 보라고 한 차이보다 크고, 설명 판의 이웃한 두 걸음은 글이 말한 만큼 떨어졌다", () => {
    for (const { data, step } of QUIZZES)
      if (data.concept === "bid" && step.answer === 3)
        expect(gapOf(data.scene.move)).toBeGreaterThanOrEqual(BID_AGAIN);
    expect(pageText("진 판에도 좋은 수가 있어요")).toContain(
      "3턴의 −8이 4턴에 −27로 떨어진",
    );
  });

  it("설명의 공약은 내가 부른 기루다와 해설이 셈한 기루다가 다르다", () => {
    const { called, goal } = EXAMPLE_BID.move;
    expect(called?.[0]).not.toBe(goal[0]);
    expect(pageText("출마와 포기의 평가")).toContain(
      "나는 ♥13을 불렀지만, 해설은 ♠13으로 셈했어요.",
    );
  });

  it("평가를 묻는 표에는 평가가 갈리는 차이를 함께 적는다", () => {
    const [good, fine, slip] = MIGHTY_VERDICT_STEPS.map(shownMoney);
    const said = `차이가 ${good} 미만이면 좋은 수, ${fine} 미만이면 괜찮은 수, ${slip} 미만이면 아쉬운 수, 그 이상이면 나쁜 수예요.`;
    for (const { data, step } of QUIZZES)
      expect(step.table?.note).toBe(
        GRADED.includes(data.concept) ? said : undefined,
      );
  });

  it("다시 추측해 본 횟수는 재기 기록과 같다", () => {
    const { moves, better, same } = againOf("카드, 나쁜 수(15 이상 30 미만)");
    const text = pageText("해설은 컴퓨터의 의견");
    expect(text).toContain(
      `「입문」 컴퓨터가 둔 판에서 차이가 15 이상 30 미만인 수 ${moves}개를 골랐어요. 다섯 번씩, 모두 ${moves * 5}번 다시 추측했더니 ${better}번은 여전히 더 좋은 카드가 있었어요.`,
    );
    const share = (bands: string[], key: "same" | "better") => {
      const rows = bands.map(againOf);
      return (
        rows.reduce((n, r) => n + r[key], 0) /
        rows.reduce((n, r) => n + r.moves * 5, 0)
      );
    };
    // 「절반쯤 바뀌었어요」
    expect(same / (moves * 5)).toBeCloseTo(0.5, 1);
    // 「셋 가운데 둘쯤」
    expect(
      share(
        [
          "공약, 나쁜 수(차이 15 이상 20 미만)",
          "공약, 나쁜 수(20 이상 30 미만)",
        ],
        "better",
      ),
    ).toBeCloseTo(2 / 3, 1);
    // 「열에 아홉」
    expect(share(["공약, 나쁜 수(30 이상)"], "better")).toBeCloseTo(0.9, 1);
  });

  it("다시 추측한 기록은 지금 소스 지문으로 만든 것이다(다르면 review-again.strength.ts를 UPDATE=1로 다시 돌린다)", () => {
    // 폴더째 넣은 엔진·컴퓨터 말고, 하나씩 적은 파일
    expect(reviewAgainSources()).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/core\/src\/rng\.ts$/),
        "../game/shown-money.ts",
        "../game/verdict-steps.ts",
        "../review/mean.ts",
        "./mighty-record.ts",
        "./review-again-suite.ts",
        "./review-grade.ts",
      ]),
    );
    expect(reviewAgainSources().length).toBeGreaterThan(30);
    expect(AGAIN_RECORD.source).toBe(reviewAgainSourceHash());
  });

  it("docs/60의 표는 재기 기록과 같다", () => {
    const doc = Object.values(DOC).join("");
    for (const { band, moves, same, better } of AGAIN_RECORD.bands)
      expect(doc).toContain(
        `| ${band} | ${moves} | ${same}/${moves * 5} | ${better}/${moves * 5} |`,
      );
  });

  it("상황판에서 찾으라고 한 이름은 다시 보기 화면에 있다", () => {
    const screen = Object.values(SCREEN).join("");
    const pages = `${pageText("다시 보기 화면 읽기")} ${pageText("다시 볼 곳을 찾았으면")}`;
    for (const name of [
      "상황판",
      "다음 수 · ",
      "실제",
      "고수라면",
      "무늬가 없다고 드러난 사람",
      "패 보기",
      "모든 패",
    ]) {
      expect(pages).toContain(`「${name}`);
      expect(screen).toContain(name);
    }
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
      ["괜찮은 수", `${good} 이상 ${fine} 미만`],
      ["아쉬운 수", `${fine} 이상 ${slip} 미만`],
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
