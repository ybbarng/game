// 하트 고급 4 「내 판 복기하기」(review-lessons.ts). 단원이 적어 둔 해설 값과 먹은 점수를 믿지 않고, 판을 엔진으로 처음부터 다시
// 두고 해설 셈(`cardValues`)을 돌려 다시 구한다. 추측을 새로 해도(다른 씨앗) 답이 같은지도 본다.
import { heartsDeck, pointsOf, viewOf } from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";
import { signed } from "@/lib/signed";
import { BEST_WORDS, VERDICT_LABEL, verdictOf } from "@/review/commentary";
import { REVIEW_LESSON_LINKS } from "@/review/lesson-links";
import { lessonTexts, toneProblems } from "@/study/tone";
import { lessonQuizOrders } from "@/tutorial/answer-slots";
import {
  asideGroups,
  asideShortcutFaults,
} from "@/tutorial/aside-shortcuts-suite";
import { repeatedAnswers } from "@/tutorial/neighbor-answers-suite";
import {
  answerSpreadFaults,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

import { cardValues, explainHearts } from "./commentary";
import {
  atMyTurn,
  cardsOf,
  type HeartsGame,
  ME,
  replayGame,
} from "./hearts-record";
import {
  bestOf,
  gapOf,
  meanOf,
  pairGap,
  REVIEW_STEP_DATA,
  type ReviewQuiz,
} from "./review-lessons";
import {
  AGAIN_SCENE,
  AGAIN_SEED,
  BEST_SCENE,
  CLOSE_SCENES,
  EXAMPLE_GAME,
  EXAMPLE_MOVES,
  FIRST_SCENES,
  MEANING_SCENE,
  type ReviewMove,
  VERDICT_SCENES,
} from "./review-scenes";
import { HEARTS_LESSONS } from "./tutorial";
import { HEARTS_VERDICT_STEPS } from "./verdict-steps";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "hearts-review");
const STEPS = LESSON?.steps ?? [];
const QUIZZES = STEPS.flatMap((step, i) => {
  const data = REVIEW_STEP_DATA.get(step);
  return step.kind === "quiz" && data
    ? [{ step, data, name: `${i + 1}쪽 ${data.concept}` }]
    : [];
});

const SCENES: [string, HeartsGame, ReviewMove][] = [
  ...Object.values(EXAMPLE_MOVES).map(
    (m) =>
      [`설명 ${m.turn}턴`, EXAMPLE_GAME, m] as [string, HeartsGame, ReviewMove],
  ),
  ...[
    MEANING_SCENE,
    BEST_SCENE,
    ...VERDICT_SCENES.gap,
    ...VERDICT_SCENES.result,
    AGAIN_SCENE,
    ...CLOSE_SCENES,
  ].map(
    (s) =>
      [`${s.move.turn}턴 ${s.move.card}`, s.game, s.move] as [
        string,
        HeartsGame,
        ReviewMove,
      ],
  ),
  ...FIRST_SCENES.flatMap((s, i) =>
    s.moves.map(
      (m) =>
        [`고르기 ${i + 1} ${m.turn}턴`, s.game, m] as [
          string,
          HeartsGame,
          ReviewMove,
        ],
    ),
  ),
];
const GAME_OF = new Map(SCENES.map(([, game, move]) => [move, game]));

const round1 = (n: number) => Math.round(n * 10) / 10;
/** 내가 그 카드를 낼 차례의 판과, 다시 보기에서 그 걸음의 번호(해설 씨앗) */
function before(move: ReviewMove) {
  const at = atMyTurn(GAME_OF.get(move) as HeartsGame, move.turn);
  return {
    state: replayGame(at),
    index: (at.passes?.length ?? 0) + at.tricks.flatMap(cardsOf).length,
  };
}
const counted = new Map<string, Map<Card, number>>();
/** 해설 셈. `again`이 0이면 다시 보기가 보여 주는 값, 아니면 추측을 새로 한 값 */
function means(move: ReviewMove, again = 0): Map<Card, number> {
  const { state, index } = before(move);
  const seed = again * 1000 + index;
  const key = JSON.stringify([GAME_OF.get(move)?.hands, move.turn, seed]);
  const known = counted.get(key);
  if (known) return known;
  const found = cardValues(viewOf(state, ME), seed);
  if (!found) throw new Error("셈할 카드가 없다");
  // 문 슛이 끼면 해설 글이 달라져 단원이 가르친 것만으로 읽을 수 없다
  expect(found.threat).toBeNull();
  expect(found.values.filter((v) => v.moon)).toEqual([]);
  const made = new Map(found.values.map((v) => [v.card, v.mean]));
  counted.set(key, made);
  return made;
}
const lossIn = (values: ReadonlyMap<Card, number>, card: Card) =>
  Math.max(...values.values()) - (values.get(card) as number);
const gradeOf = (loss: number) => verdictOf(loss, HEARTS_VERDICT_STEPS);

describe("해설 값", () => {
  it.each(SCENES)(
    "%s: 적어 둔 평균은 해설이 그 걸음에서 셈한 값이고, 가장 좋은 카드가 들어 있다",
    (_n, _g, move) => {
      const real = means(move);
      for (const [card, mean] of Object.entries(move.values))
        expect(round1(real.get(card as Card) as number), card).toBe(mean);
      expect(bestOf(move)[1]).toBe(round1(Math.max(...real.values())));
      // 소수 한 자리로 뺀 차이로 매긴 평가가 해설의 평가와 같다
      expect(gradeOf(gapOf(move))).toBe(gradeOf(lossIn(real, move.card)));
    },
  );

  it.each(SCENES)(
    "%s: 52장을 나눠 처음부터 둔 판이고, 그 턴에 그 카드를 냈고, 먹은 점수가 맞다",
    (_n, game, move) => {
      expect(game.hands.flatMap(cardsOf).sort()).toEqual(heartsDeck().sort());
      const state = replayGame({
        ...game,
        tricks: game.tricks.slice(0, move.turn),
      });
      const trick = state.round.tricks[move.turn - 1];
      expect(trick?.plays.find((p) => p.seat === ME)?.card).toBe(move.card);
      const all = pointsOf(trick?.plays.map((p) => p.card) ?? [], state.rules);
      expect(move.ate).toBe(trick?.winner === ME ? all : 0);
    },
  );

  it("표의 다른 후보는 해설 글에도 그 값으로 나온다", () => {
    for (const { data, step } of QUIZZES) {
      if (!("move" in data) || !step.table) continue;
      const { state, index } = before(data.move);
      const text = explainHearts(
        state,
        { seat: ME, action: { type: "play", card: data.move.card } },
        null,
        index,
        String,
      );
      const said = text.reasons.join(" ");
      expect(said).toContain(
        bestOf(data.move)[0] === data.move.card
          ? BEST_WORDS.played.card
          : BEST_WORDS.other.card,
      );
      for (const [card, mean] of step.table.rows)
        expect(said, card).toMatch(
          new RegExp(
            `${card}\\S* (평균 )?[^,]*${mean?.replace("점", "").replace("+", "\\+")}`,
          ),
        );
      if (data.concept !== "sign")
        expect(step.options[step.answer]).toBe(
          VERDICT_LABEL[text.verdict ?? "good"],
        );
    }
  });

  it("다시 추측한 표는 다른 씨앗의 값이고, 가장 좋은 카드가 바뀐다", () => {
    const { move, again } = AGAIN_SCENE;
    expect(AGAIN_SEED).toBe(1000 + before(move).index);
    const real = means(move, 1);
    for (const [card, mean] of Object.entries(again))
      expect(round1(real.get(card as Card) as number)).toBe(mean);
    expect(bestOf(move)[0]).toBe("CK");
    expect(bestOf({ ...move, values: again })[0]).toBe("H10");
  });
});

describe("추측을 새로 해도 답이 같다", () => {
  // 판을 고를 때는 1~5로 보았다. 시험은 파일 하나를 2초 안쪽으로 두려고 앞의 둘만 본다
  const AGAIN = [1, 2];
  const answersOf = (data: ReviewQuiz, again: number): unknown => {
    if ("move" in data) {
      const values = means(data.move, again);
      if (data.concept === "sign")
        return [...values].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
      return gradeOf(lossIn(values, data.move.card));
    }
    if (data.concept === "first") {
      const losses = data.moves.map((m) => lossIn(means(m, again), m.card));
      return losses.indexOf(Math.max(...losses));
    }
    return null;
  };
  // 평균의 뜻을 묻는 문제는 값이 조금 달라져도 답이 그대로라 뺀다
  it.each(
    QUIZZES.filter(
      ({ data }) =>
        data.concept !== "close" &&
        !("move" in data && data.move === MEANING_SCENE.move),
    ).map((q) => [q.name, q] as const),
  )("%s", (_n, { data }) => {
    const first = answersOf(data, 0);
    for (const again of AGAIN) expect(answersOf(data, again)).toEqual(first);
  });

  it("작은 차이 문제: 정답인 두 카드만 순서가 바뀐다", () => {
    const flips = CLOSE_SCENES.map(({ move }) => {
      const [a, b] = Object.keys(move.values) as [Card, Card];
      // 정답인 두 카드는 세 번째 추측에서 순서가 바뀐다
      return [...AGAIN, 3].some((again) => {
        const values = means(move, again);
        return (values.get(a) as number) < (values.get(b) as number);
      });
    });
    const quiz = QUIZZES.find((q) => q.data.concept === "close");
    expect(flips).toEqual(CLOSE_SCENES.map((_, i) => i === quiz?.step.answer));
  });
});

const GRADES = ["good", "fine", "slip", "bad"] as const;
const most = <T>(list: readonly T[], of: (item: T) => number) =>
  list.reduce(
    (best, item, i) => (of(item) > of(list[best] as T) ? i : best),
    0,
  );

/** 이름 붙은 틀린 생각이 고르는 보기 */
const WRONG: Record<string, (q: ReviewQuiz) => number | null> = {
  "부호를 거꾸로 읽는다": (q) =>
    q.concept === "sign"
      ? q.move === MEANING_SCENE.move
        ? 1
        : most(Object.values(q.move.values), (n) => -n)
      : null,
  "평균을 내 점수로 읽는다": (q) =>
    q.concept === "sign" && q.move === MEANING_SCENE.move ? 2 : null,
  "내가 낸 카드가 가장 좋다고 본다": (q) =>
    q.concept === "sign" && q.move === BEST_SCENE.move
      ? Object.keys(q.move.values).indexOf(q.move.card)
      : null,
  "낸 카드의 평균만 본다": (q) =>
    q.concept === "gap"
      ? GRADES.indexOf(gradeOf(Math.max(0, -meanOf(q.move))))
      : null,
  "이 턴에 먹은 점수로 평가한다": (q) =>
    q.concept === "result" ? (q.move.ate > 0 ? 3 : 0) : null,
  "점수를 가장 많이 먹은 턴": (q) =>
    q.concept === "first" ? most(q.moves, (m) => m.ate) : null,
  "평균이 가장 낮은 턴": (q) =>
    q.concept === "first" ? most(q.moves, (m) => -meanOf(m)) : null,
  "부호를 거꾸로 읽어 평균이 가장 높은 턴": (q) =>
    q.concept === "first" ? most(q.moves, meanOf) : null,
  "차이가 클수록 바뀌기 쉽다고 본다": (q) =>
    q.concept === "close" ? most(q.moves, pairGap) : null,
  "0에 가까운 값이 바뀌기 쉽다고 본다": (q) =>
    q.concept === "close" ? most(q.moves, (m) => bestOf(m)[1]) : null,
};

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it("정답은 표의 값만으로 다시 구한 것과 같다", () => {
    for (const { data, step, name } of QUIZZES) {
      const right =
        "moves" in data
          ? most(
              data.moves,
              data.concept === "first" ? gapOf : (m) => -pairGap(m),
            )
          : data.concept !== "sign"
            ? GRADES.indexOf(gradeOf(gapOf(data.move)))
            : data.move === MEANING_SCENE.move
              ? 0
              : most(Object.values(data.move.values), (n) => n);
      expect(step.answer, name).toBe(right);
    }
  });

  it("이름 붙은 틀린 생각은 그 개념의 문제를 하나도 맞히지 못한다", () => {
    for (const [idea, pick] of Object.entries(WRONG)) {
      const picks = QUIZZES.map((q) => [pick(q.data), q.step.answer] as const);
      expect(
        picks.some(([p]) => p !== null),
        idea,
      ).toBe(true);
      for (const [p, answer] of picks) expect(p, idea).not.toBe(answer);
    }
  });

  it("평가 네 등급은 정해진 이름이고, 그 밖의 틀린 보기에는 모두 이름 붙은 틀린 생각이 있다", () => {
    for (const { data, step, name } of QUIZZES) {
      if (data.concept === "gap" || data.concept === "result") {
        expect(step.options).toEqual(GRADES.map((g) => VERDICT_LABEL[g]));
        continue;
      }
      const named = new Set(Object.values(WRONG).map((pick) => pick(data)));
      step.options.forEach((option, i) => {
        if (i !== step.answer) expect(named, `${name} ${option}`).toContain(i);
      });
    }
  });

  it("차이를 묻는 문제는 네 평가를 모두 묻고, 먹은 점수 문제는 먹은 좋은 수와 먹지 않은 나쁜 수다", () => {
    const grades = (concept: string) =>
      QUIZZES.filter((q) => q.data.concept === concept)
        .map((q) => q.step.answer)
        .sort();
    expect(grades("gap")).toEqual([0, 1, 2, 3]);
    expect(grades("result")).toEqual([0, 3]);
  });
});

describe("지름길로 풀리지 않는다", () => {
  const orders = lessonQuizOrders(HEARTS_LESSONS).get("hearts-review");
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

  it("평가 문제 여섯은 보기만 보고 3분의 2를 맞힐 수 없다", () => {
    const verdicts = shown.filter(
      (q) => q.concept === "gap" || q.concept === "result",
    );
    expect(verdicts).toHaveLength(6);
    expect(optionShortcutFaults(verdicts)).toEqual([]);
    expect(answerSpreadFaults(verdicts)).toEqual([]);
  });

  it("턴 고르기 셋은 보기만 보고 바로 짚으면 둘을, 하나를 빼고 짚으면 셋을 맞힐 수 없다", () => {
    const firsts = shown.filter((q) => q.concept === "first");
    expect(firsts).toHaveLength(3);
    const faults = optionShortcutFaults(firsts);
    const steps = (fault: string) => fault.split("→").length - 1;
    expect(faults.filter((fault) => steps(fault) === 0)).toEqual([]);
    expect(
      faults.filter((fault) => steps(fault) === 1 && fault.endsWith("3.00/3")),
    ).toEqual([]);
    // 보기 넷에서 둘을 빼고 고르는 요령은 조합이 많아 문제 셋으로는 우연히 다 맞는 것이 생긴다. 그래서 보지 않는다
    expect(answerSpreadFaults(firsts)).toEqual([]);
  });

  it("턴 고르기 셋은 두 평균을 빼지 않고 3분의 2를 넘게 맞힐 수 없다", () => {
    const missed = (m: ReviewMove) => bestOf(m)[0] !== m.card;
    const rows: Record<string, (m: ReviewMove) => boolean> = {
      "모든 턴": () => true,
      "두 카드가 다른 턴": missed,
      "먹지 않은 턴": (m) => m.ate === 0,
      "두 카드가 다르고 먹지 않은 턴": (m) => missed(m) && m.ate === 0,
    };
    const picks: Record<string, (m: ReviewMove) => number> = {
      아무거나: () => 0,
      "맨 앞": (m) => -m.turn,
      "맨 뒤": (m) => m.turn,
      "낸 카드의 평균이 가장 낮은": (m) => -meanOf(m),
      "낸 카드의 평균이 가장 높은": meanOf,
      "가장 좋은 카드의 평균이 가장 낮은": (m) => -bestOf(m)[1],
      "가장 좋은 카드의 평균이 가장 높은": (m) => bestOf(m)[1],
      "가장 많이 먹은": (m) => m.ate,
      "가장 적게 먹은": (m) => -m.ate,
    };
    const firsts = QUIZZES.flatMap(({ data, step }) =>
      data.concept === "first"
        ? [{ moves: data.moves, right: data.moves[step.answer] }]
        : [],
    );
    for (const { moves } of firsts) {
      expect(moves.every(missed)).toBe(true);
      expect(moves.filter((m) => m.ate === 0).length).toBeGreaterThan(1);
    }
    // 여럿이 남으면 그 가운데 하나를 찍어 맞힐 기대값으로 센다
    const hits = (of: string, by: string) =>
      firsts.reduce((sum, { moves, right }) => {
        const left = moves.filter(rows[of] as (m: ReviewMove) => boolean);
        const score = picks[by] as (m: ReviewMove) => number;
        const top = Math.max(...left.map(score));
        const tied = left.filter((m) => score(m) === top);
        return sum + (tied.some((m) => m === right) ? 1 / tied.length : 0);
      }, 0);
    const faults = Object.keys(rows).flatMap((of) =>
      Object.keys(picks)
        .filter((by) => hits(of, by) > (firsts.length * 2) / 3)
        .map((by) => `${of} 가운데 ${by} 턴`),
    );
    expect(faults).toEqual([]);
  });

  it("물음 앞 문장이나 앞 문제의 정답 글이 답을 가리키지 않는다", () => {
    // 부호 문제 둘은 묻는 것이 달라(뜻, 가장 좋은 카드) 따로 센다
    expect(
      asideShortcutFaults(
        asideGroups(STEPS, (step) =>
          step.kind === "quiz" && step.options.length === 3 && !step.table
            ? "뜻"
            : REVIEW_STEP_DATA.get(step)?.concept,
        ),
      ),
    ).toEqual([]);
    expect(repeatedAnswers(shown)).toEqual([]);
  });
});

describe("글", () => {
  it("해요체 마침표로 쓴다", () => {
    expect(LESSON && toneProblems(lessonTexts([LESSON]).slice(1))).toEqual([]);
  });

  it("먼저 다시 볼 턴의 풀이는 네 수의 차이를 표에서 뺀 그대로 말한다", () => {
    for (const { data, step } of QUIZZES)
      if (data.concept === "first") {
        const first = data.moves[step.answer] as ReviewMove;
        expect(step.explain).toContain(`${first.turn}턴은`);
        expect(step.explain).toContain(`${gapOf(first).toFixed(1)}점`);
        const moveOf = (of: (m: ReviewMove) => number) =>
          data.moves[most(data.moves, of)] as ReviewMove;
        const ate = moveOf((m) => m.ate);
        const low = moveOf((m) => -meanOf(m));
        expect(step.explain).toContain(
          `${ate.turn}턴에 점수를 가장 많이 먹었지만 차이는 ${gapOf(ate).toFixed(1)}점`,
        );
        expect(step.explain).toContain(
          `${low.turn}턴은 평균이 가장 낮지만 차이는 ${gapOf(low).toFixed(1)}점`,
        );
      }
  });

  const quizText = (concept: string, at = 0) =>
    QUIZZES.filter((q) => q.data.concept === concept)[at]?.step.explain;
  const pageText = (title: string) => {
    const page = STEPS.find((s) => s.kind === "explain" && s.title === title);
    return page?.kind === "explain" ? page.body.join(" ") : "";
  };

  it("가장 좋은 카드를 고르는 문제의 풀이는 가장 큰 평균과 가장 작은 평균을 바르게 짚는다", () => {
    const text = quizText("sign", 1);
    expect(text).toContain("0에 가장 가까운 ♠K(−2.6점)가 가장 커요.");
    expect(text).toContain("♠Q(−16.0점)는 숫자가 가장 커 보이지만");
  });

  it("작은 차이 문제의 풀이는 ♦10과 ♠J의 차이를 0.2점이라고 한다", () => {
    expect(quizText("close")).toContain("차이가 0.2점뿐이라");
  });

  it("평균은 클수록 좋다고 하고, 표에서 가장 큰 ♥K를 가장 좋은 카드라고 한다", () => {
    const text = pageText("평균 읽기");
    expect(text).toContain("해설의 평균은 클수록 좋아요.");
    expect(text).toContain(
      "「문 슛을 노리면」이 앞에 붙은 평균도 똑같이 클수록 좋아요.",
    );
    expect(text).toContain("그래서 ♥K가 가장 좋은 카드예요.");
  });

  it("다시 추측하면 ♣K가 앞서다가 ♥10이 앞선다고 한다", () => {
    expect(pageText("해설은 컴퓨터의 의견")).toContain(
      "처음에는 ♣K가 더 좋았는데, 다시 추측하니 ♥10이 더 좋아요.",
    );
  });

  it("평가 표의 구간은 해설이 평가를 나누는 점수와 같다", () => {
    const page = STEPS.find(
      (s) => s.kind === "explain" && s.table?.columns[0] === "평가",
    );
    const [good, fine, slip] = HEARTS_VERDICT_STEPS;
    expect(page?.kind === "explain" && page.table?.rows).toEqual([
      ["좋은 수", `${good}점 미만`],
      ["괜찮은 수", `${good}점부터 ${fine}점 미만`],
      ["아쉬운 수", `${fine}점부터 ${slip}점 미만`],
      ["나쁜 수", `${slip}점 이상`],
    ]);
    expect([good, fine, slip].map(gradeOf)).toEqual(["fine", "slip", "bad"]);
  });

  it("설명 판의 말: 3턴은 먹었지만 좋은 수, 7턴은 먹지 않은 나쁜 수이고 차이가 가장 크며, 12턴은 무엇을 내도 같다", () => {
    const { third, seventh, eighth, twelfth } = EXAMPLE_MOVES;
    expect([third.ate > 0, gradeOf(gapOf(third))]).toEqual([true, "good"]);
    expect([seventh.ate, gradeOf(gapOf(seventh))]).toEqual([0, "bad"]);
    const all = [third, seventh, eighth, twelfth];
    expect(most(all, gapOf)).toBe(1);
    expect(most(all, (m) => m.ate)).toBe(2);
    expect(most(all, (m) => -meanOf(m))).toBe(3);
    expect(new Set([...means(twelfth).values()].map(round1)).size).toBe(1);
    const page = STEPS.find(
      (s) => s.kind === "explain" && s.title === "평균 읽기",
    );
    expect(page?.kind === "explain" && page.body.join(" ")).toContain(
      `♥K의 ${signed(bestOf(seventh)[1])}점이 가장 크고`,
    );
  });
});

it("지난 게임 화면의 단추는 이 단원을 연다", () => {
  expect(REVIEW_LESSON_LINKS.hearts?.href).toBe(`/hearts?lesson=${LESSON?.id}`);
});
