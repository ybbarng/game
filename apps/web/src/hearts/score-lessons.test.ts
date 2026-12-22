// 하트 입문 4 「점수 계산과 문 슛」 단원과 입문 1의 함께 이기는 문제(score-lessons.ts). 문제마다 적은 표가 실제 게임에서 나오는지 엔진으로
// 처음부터 두어 보이고, 정답도 그 게임의 엔진 값으로 견준다. 문제마다 개념 하나로 풀리는지, 겉모습 지름길이 없는지도 본다.
import { WINDOWS_RULES } from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";
import { lessonQuizOrders } from "@/tutorial/answer-slots";
import {
  asideGroups,
  asideShortcutFaults,
} from "@/tutorial/aside-shortcuts-suite";
import {
  answerSpreadFaults,
  optionShortcutFaults,
  rankShortcutHits,
} from "@/tutorial/option-shortcuts";

import {
  overInRound,
  SCORE_PROBLEMS,
  SCORE_STEP_DATA,
  type ScoreGroup,
} from "./score-lessons";
import {
  END_SCORE,
  type ScoreBoard,
  type ScoreConcept,
  type ScoreProblem,
  type ScoreValue,
  scoreOption,
  scoreValue,
  type Taken,
  without,
} from "./score-quiz";
import {
  type Origin,
  type Reached,
  reach,
  SEAT_NUMBERS,
  settle,
  takenOf,
} from "./score-rounds-suite";
import { HEARTS_LESSONS, HEARTS_TUTORIAL_RULES } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

const RULES = HEARTS_TUTORIAL_RULES;

/** 문제마다 그 판이 나온 게임(씨앗과 앞서 끝난 판 수) */
const ORIGINS: Record<ScoreGroup, readonly Origin[]> = {
  share: [{ seed: 21, before: 9 }],
  count: [
    { seed: 8, before: 0 },
    { seed: 10, before: 0 },
    { seed: 33, before: 8 },
  ],
  moon: [
    { seed: 3, before: 7, grab: 1 },
    { seed: 43, before: 7, grab: 0 },
  ],
  miss: [
    { seed: 1, before: 7, grab: 3 },
    { seed: 292, before: 7, grab: 1 },
  ],
  block: [
    { seed: 262, before: 0, tricks: 6 },
    { seed: 91, before: 0, tricks: 8 },
    { seed: 85, before: 0, tricks: 7 },
  ],
  end: [
    { seed: 36, before: 8 },
    { seed: 103, before: 9 },
    { seed: 18, before: 10, tricks: 6 },
    { seed: 193, before: 11 },
    { seed: 155, before: 10 },
  ],
};

const STEPS = HEARTS_LESSONS.flatMap((l) => l.steps);
const QUIZZES = (Object.keys(SCORE_PROBLEMS) as ScoreGroup[]).flatMap((group) =>
  SCORE_PROBLEMS[group].map((data, i) => {
    const step = STEPS.find((s) => SCORE_STEP_DATA.get(s) === data);
    if (step?.kind !== "quiz")
      throw new Error(`단원에 없는 문제: ${group} ${i}`);
    const origin = ORIGINS[group][i];
    if (!origin) throw new Error(`판의 출처가 없는 문제: ${group} ${i}`);
    return { step, data, origin, name: `${group} ${data.concept}` };
  }),
);
const EACH = QUIZZES.map((q) => [q.name, q] as const);
const CONCEPTS = [...new Set(QUIZZES.map((q) => q.data.concept))];

function game(origin: Origin): Reached {
  const reached = reach(RULES, origin);
  if (!reached) throw new Error(`게임이 먼저 끝남: ${JSON.stringify(origin)}`);
  return reached;
}

/** 표의 물음에 그 게임의 엔진이 준 값 */
function engineValue(
  { asked }: ScoreProblem,
  { state, taken, winners }: Reached,
): ScoreValue {
  const points = state.history.at(-1) ?? [];
  switch (asked.kind) {
    case "points":
      return points;
    case "rest":
    case "round":
      return points[asked.seat] as number;
    case "sum":
      return state.scores[asked.seat] as number;
    case "alive": {
      // 남은 점수 카드를 그 자리가 모두 먹어도 문 슛인가
      const others = taken.map((cards, seat) =>
        seat === asked.seat ? { hearts: 0, queen: false } : takenOf(cards),
      );
      const rest: Taken = {
        hearts: 13 - others.reduce((n, t) => n + t.hearts, 0),
        queen: !others.some((t) => t.queen),
      };
      const best = others.map((t, seat) => (seat === asked.seat ? rest : t));
      return settle(RULES, best).moonShooter === asked.seat;
    }
    case "end":
    case "midEnd":
    case "tieEnd":
      return state.round.phase === "gameOver";
    case "winner":
      return winners ?? [];
  }
}

describe("정답", () => {
  it.each(EACH)("%s: 표는 실제 게임에서 나온 판이다", (_, { data, origin }) => {
    const { before, taken, state } = game(origin);
    const points = state.history.at(-1) ?? [];
    expect(data.board).toEqual(
      data.board.map((row, seat) => ({
        ...(row.taken ? { taken: takenOf(taken[seat] ?? []) } : {}),
        ...(row.before === undefined ? {} : { before: before[seat] }),
        ...(row.points === undefined
          ? {}
          : { points: row.points === null ? null : points[seat] }),
        ...(row.after === undefined ? {} : { after: state.scores[seat] }),
      })),
    );
  });

  it.each(EACH)("%s: 그 게임의 엔진 값과 같다", (_, { step, data, origin }) => {
    expect(step.options[step.answer]).toBe(
      scoreOption(data.asked, engineValue(data, game(origin)), data.board),
    );
    expect(new Set(step.options).size).toBe(step.options.length);
    expect(step.options.length).toBeGreaterThanOrEqual(3);
  });

  it("판 도중 문제는 하트만 더해 100점 이상이 된 사람이 정말 있고, 물음이 그 사람과 점수를 알린다", () => {
    const mid = QUIZZES.filter((q) => q.data.asked.kind === "midEnd");
    expect(mid).toHaveLength(1);
    for (const { step, data } of mid) {
      const over = data.board.flatMap((row, seat) => {
        const score = (row.before as number) + (row.taken as Taken).hearts;
        return score >= END_SCORE && !row.taken?.queen
          ? [
              `${SEAT_NAMES[seat]}는 지난 점수에 이 판에서 먹은 하트를 더하면 ${score}점이에요.`,
            ]
          : [];
      });
      expect(over).toHaveLength(1);
      expect(step.question).toContain(over[0]);
    }
    // 100점에 못 미치는 표는 그런 사람이 없다고 나온다
    const under = [28, 52, 83, 95].map((before, seat) => ({
      before,
      taken: { hearts: seat, queen: false },
    })) as unknown as ScoreBoard;
    expect(overInRound(under)).toBe(-1);
  });

  it("단원의 끝 점수는 배우기 규칙의 끝 점수다", () => {
    expect(END_SCORE).toBe(RULES.endScore);
    expect(RULES).toBe(WINDOWS_RULES);
  });

  it("단원 셈은 하트 13장과 스페이드 Q를 어떻게 나눠 먹어도 엔진과 같다", () => {
    const wrong: unknown[] = [];
    let checked = 0;
    for (let a = 0; a <= 13; a++)
      for (let b = 0; a + b <= 13; b++)
        for (let c = 0; a + b + c <= 13; c++)
          for (const queen of SEAT_NUMBERS) {
            const hearts = [a, b, c, 13 - a - b - c];
            const taken = SEAT_NUMBERS.map((s) => ({
              hearts: hearts[s] as number,
              queen: s === queen,
            }));
            const board = taken.map((t) => ({
              taken: t,
            })) as unknown as ScoreBoard;
            const got = scoreValue(board, { kind: "points" });
            const right = settle(RULES, taken).points;
            if (String(got) !== String(right))
              wrong.push({ taken, got, right });
            checked++;
          }
    expect(wrong.slice(0, 3)).toEqual([]);
    expect(checked).toBe(560 * 4);
  });
});

describe("개념", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르면 틀리고, 그 오답이 보기에 있다",
    (_, { step, data }) => {
      const wrong = scoreOption(
        data.asked,
        without(data.concept)(data.board, data.asked),
        data.board,
      );
      expect(wrong).not.toBe(step.options[step.answer]);
      expect(step.options).toContain(wrong);
    },
  );

  it.each(EACH)(
    "%s: 물음이 알려 주지 않은 다른 개념은 몰라도 맞는다",
    (_, { step, data }) => {
      const needed = CONCEPTS.filter(
        (c) =>
          c !== data.concept &&
          !data.tells?.includes(c) &&
          scoreOption(
            data.asked,
            without(c)(data.board, data.asked),
            data.board,
          ) !== step.options[step.answer],
      );
      expect(needed).toEqual([]);
    },
  );

  it("가르치는 개념마다 문제가 있다", () => {
    const all: Record<ScoreConcept, true> = {
      queen: true,
      rest: true,
      add: true,
      moonOther: true,
      moonMine: true,
      missHeart: true,
      missQueen: true,
      blocked: true,
      blockedQueen: true,
      open: true,
      under: true,
      exact: true,
      midRound: true,
      lowest: true,
      share: true,
      tieEnds: true,
    };
    expect(new Set(CONCEPTS)).toEqual(new Set(Object.keys(all)));
  });
});

const MOON = HEARTS_LESSONS.find((l) => l.id === "moon");

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  const steps = MOON?.steps ?? [];
  const orders = lessonQuizOrders(HEARTS_LESSONS).get("moon") ?? [];
  const problems = steps.flatMap((step, i) => {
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
    expect(problems.length).toBeGreaterThan(10);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("정답 순위(가장 작은 수·가운데·가장 큰 수)만으로 3분의 2 넘게 맞히지 못한다", () => {
    const ranked = steps.flatMap((s) =>
      s.kind === "quiz" && s.ordered
        ? [{ rank: s.answer, count: s.options.length }]
        : [],
    );
    expect(ranked).toHaveLength(6);
    for (const s of rankShortcutHits(ranked))
      expect(s.hits, s.name).toBeLessThan(ranked.length * (2 / 3));
  });

  it("물음 앞 도움 문장만 보고는 답을 좁히지 못한다", () => {
    const groups = asideGroups(
      steps,
      (step) => SCORE_STEP_DATA.get(step)?.asked.kind ?? "",
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
  });

  it("문 슛 막기 문제는 부정으로 끝나는 보기를 골라내서는 풀 수 없다", () => {
    const options = SCORE_PROBLEMS.block.flatMap(
      (data) =>
        QUIZZES.find((q) => q.data === data)?.step.options ?? ["없는 문제"],
    );
    expect(options).toHaveLength(9);
    expect(options.filter((o) => /없|않|아니/.test(o))).toEqual([]);
  });

  it("바로 앞 설명 쪽들이 정답 점수를 말하지 않는다", () => {
    let said = "";
    const copied: string[] = [];
    for (const [i, step] of steps.entries()) {
      if (step.kind === "explain")
        said =
          (steps[i - 1]?.kind === "explain" ? said : "") + step.body.join(" ");
      else if (step.kind === "quiz" && step.ordered) {
        const right = step.options[step.answer] as string;
        if (new RegExp(`(?<!\\d)${right}`).test(said))
          copied.push(`${step.question} → ${right}`);
      }
    }
    expect(copied).toEqual([]);
  });
});

describe("글", () => {
  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    // 단원 요약은 마침표 없는 꼬리표다
    for (const id of ["goal", "queen", "moon"]) {
      const lesson = HEARTS_LESSONS.find((l) => l.id === id);
      const texts = lessonTexts(lesson ? [lesson] : []).slice(1);
      expect(texts.length).toBeGreaterThan(0);
      expect(toneProblems(texts)).toEqual([]);
    }
  });
});
