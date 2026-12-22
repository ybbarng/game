/*
 * 숫자야구 배우기 고급 「평균과 최악」(docs/60-curriculum-baseball.md 2절 고급, 3절 차례 4).
 * 새 단원 이름을 사용자가 아직 정하지 않아 「실전」(real) 단원 끝에 넣는다. 그 단원의 「맞히는 순서」가 평균 물음 수와 가장 많이
 * 걸린 물음 수를 함께 말하고(1절 표의 괄호 값), 바로 앞 「후보 밖의 수 묻기」가 평균 남는 후보로 질문을 견준다.
 * 장면과 보기는 장면 고르기 도구(worst-select-suite.ts)가 고른 기록 worst-bench.json을 `WORST_PROBLEMS`로 읽고, 가장 큰
 * 묶음·답 묶음·평균 남는 후보는 엔진 답 묶음 `partitionOf`를 거친 worst-case.ts·answer-groups.ts로 센다. 글 속 숫자는 모두
 * 이 셈이 채운다. 설명의 물음 수(`STRATEGY_FACTS`)는 시험이 모든 비밀 수를 풀어 다시 잰다.
 */
import {
  type AnswerGroup,
  candidatesFor,
  PUZZLE_RULES,
  partitionOf,
} from "@game/baseball-engine";

import { copula, obj, ro, topic, wa } from "@/lib/josa";

import type { BaseballLesson } from "./tutorial";
import {
  AVERAGE_DEFINITION,
  averageText,
  averageTextOfSizes,
  cluesSentence,
  GROUP_DEFINITION,
  groupsText,
  WHY_SQUARE,
} from "./tutorial-questions";
import WORST_RECORD from "./worst-bench.json" with { type: "json" };
import {
  bestWorst,
  groupCountOf,
  largestOf,
  WORST_WRONG_CALCS,
  type WorstProblem,
} from "./worst-case";

const RULES = PUZZLE_RULES;

type Step = BaseballLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;

/** 장면 고르기 도구가 고른 문제(손으로 고치지 않는다, worst-select.strength.ts가 다시 쓴다) */
export const WORST_PROBLEMS: readonly WorstProblem[] =
  WORST_RECORD.problems as WorstProblem[];

/** 질문 글. 앞서 물은 수와 남은 후보를 모두 늘어놓는다 */
export function worstQuestionText(
  problem: WorstProblem,
  candidates: readonly string[],
): string {
  return `${cluesSentence(problem.clues)} 남은 후보는 ${candidates.join("·")}, ${candidates.length}개예요. 보기 가운데 가장 큰 묶음이 가장 작은 질문은?`;
}

export interface WorstQuiz {
  problem: WorstProblem;
  candidates: string[];
  quiz: Quiz;
}

/** 오답 하나를 고른 틀린 셈(보기 가운데서 센다)이 무엇을 보고 무엇을 빠뜨렸는지(오답 이름은 빼고) */
function wrongReason(
  problem: WorstProblem,
  candidates: readonly string[],
  wrong: string,
): string {
  const { options } = problem;
  const correct = `**${options[problem.answer] as string}**`;
  const by = WORST_WRONG_CALCS.filter((c) =>
    c.pick(candidates, options).includes(wrong),
  ).map((c) => c.id);
  const largest = largestOf(wrong, candidates);
  /** 같은 셈이 함께 고른 다른 보기: 「**269**와 함께 」(없으면 빈 글) */
  const along = (id: string) => {
    const calc = WORST_WRONG_CALCS.find((c) => c.id === id);
    const others = (calc?.pick(candidates, options) ?? []).filter(
      (o) => o !== wrong,
    );
    return others.length === 0
      ? ""
      : `${wa(others.map((o) => `**${o}**`).join("·"))} 함께 `;
  };
  // 평균·묶음 수 셈이 본 것(이어 붙일 때 「~고」, 마지막은 「~지만」, 뒤에 후보 문장이 따로 오면 「~아요.」)
  const stems = [
    ...(by.includes("average")
      ? [
          `평균 남는 후보가 ${ro(averageText(partitionOf(wrong, candidates)))} ${along("average")}보기 가운데 가장 작`,
        ]
      : []),
    ...(by.includes("groups")
      ? [
          `답 묶음이 ${groupCountOf(wrong, candidates)}개로 ${along("groups")}보기 가운데 가장 많`,
        ]
      : []),
  ];
  const tail = `운 나쁘면 ${largest}개가 남아 ${obj(correct)} 물을 때보다 많아요.`;
  if (by.includes("candidate"))
    return stems.length === 0
      ? `후보라서 바로 맞힐 수도 있지만, ${tail}`
      : `${stems.map((s, i) => `${s}${i < stems.length - 1 ? "고" : "아요."}`).join(" ")} 후보라서 바로 맞힐 수도 있지만, ${tail}`;
  const why = stems
    .map((s, i) => `${s}${i < stems.length - 1 ? "고" : "지만"}`)
    .join(" ");
  return `${why}, ${tail}`;
}

/** 오답 풀이 문장: 까닭(셈한 값까지)이 같은 오답은 「**247**·**375**는 …」 한 문장으로 */
function wrongSentences(
  problem: WorstProblem,
  candidates: readonly string[],
): string[] {
  const byWhy = new Map<string, string[]>();
  problem.options.forEach((w, i) => {
    if (i === problem.answer) return;
    const why = wrongReason(problem, candidates, w);
    byWhy.set(why, [...(byWhy.get(why) ?? []), w]);
  });
  return [...byWhy].map(
    ([why, ws]) => `${topic(ws.map((w) => `**${w}**`).join("·"))} ${why}`,
  );
}

function worstQuiz(problem: WorstProblem): WorstQuiz {
  const candidates = candidatesFor(RULES, problem.clues);
  const { options, answer } = problem;
  const best = bestWorst(candidates, options);
  if (best.length !== 1 || best[0] !== options[answer])
    throw new Error(
      `${problem.game}번 판: 정답 보기가 가장 큰 묶음으로 고른 것과 다르다`,
    );
  const correct = options[answer] as string;
  const lines = options.map((o) => {
    const groups: AnswerGroup[] = partitionOf(o, candidates);
    return `${obj(`**${o}**`)} 물으면 ${ro(groupsText(groups))} 나뉘어 가장 큰 묶음이 ${largestOf(o, candidates)}개, 평균 남는 후보는 ${copula(averageText(groups))}.`;
  });
  return {
    problem,
    candidates,
    quiz: {
      kind: "quiz",
      question: worstQuestionText(problem, candidates),
      scene: {
        secret: candidates[0] as string,
        guesses: problem.clues.map((c) => c.guess),
      },
      options: [...options],
      answer,
      explain: [
        ...lines,
        `**${correct}**의 가장 큰 묶음이 가장 작아요.`,
        ...wrongSentences(problem, candidates),
      ].join(" "),
      // 보기 차례는 장면 고르기가 지름길과 함께 따져 공용 셈으로 정했다(화면에서 다시 섞지 않는다).
      // 보기는 물을 수라 크기 차례가 아니다
      placed: "worst",
      ordered: false,
    },
  };
}

/** 「평균과 최악」 문제 */
export const WORST_QUIZZES: readonly WorstQuiz[] =
  WORST_PROBLEMS.map(worstQuiz);

/**
 * 설명의 물음 수(1절 표, 세 자리·1~9에서 모든 비밀 수 504개를 끝까지 풀어 잰 값). 시험(worst-lessons.test.ts)이
 * question-quality.ts `solveAll`로 다시 잰다
 */
export const STRATEGY_FACTS = {
  /** ① 남은 후보 가운데 가장 작은 수 */
  smallest: { mean: "4.86", max: 8 },
  /** ③ 모든 수 가운데 평균 남는 후보가 가장 작은 수 */
  average: { mean: "4.74", max: 6 },
} as const;

/**
 * 설명의 예: 후보 8개를 나누는 질문 둘씩 두 쌍. 첫 쌍은 평균과 가장 큰 묶음이 다른 질문을 고르고(묶음이 적고 평균이 큰 쪽이
 * 가장 큰 묶음이 작다), 둘째 쌍은 묶음이 많고 평균이 작은 쪽이 가장 큰 묶음도 작다. 두 쌍을 함께 보여 「묶음이 적은 쪽」·
 * 「평균이 큰 쪽」 같은 한 규칙으로 일반화되지 않게 한다(2026-12-12 HQ 리뷰)
 */
export const EXAMPLE_SIZES = {
  /** 첫 쌍: 평균은 작지만 가장 큰 묶음이 큰 질문 */
  lumpy: [3, 1, 1, 1, 1, 1],
  /** 첫 쌍: 평균은 크지만 가장 큰 묶음이 작은 질문 */
  even: [2, 2, 2, 2],
  /** 둘째 쌍: 묶음이 많고 평균도 가장 큰 묶음도 작은 질문 */
  split: [2, 2, 2, 1, 1],
  /** 둘째 쌍: 묶음이 적고 평균도 가장 큰 묶음도 큰 질문 */
  heavy: [4, 2, 2],
} as const;

const sizesText = (sizes: readonly number[]) =>
  sizes.map((n) => `${n}개`).join("·");
const maxOf = (sizes: readonly number[]) => Math.max(...sizes);

const { smallest, average } = STRATEGY_FACTS;
const meanGap = (Number(smallest.mean) - Number(average.mean)).toFixed(2);
const { lumpy, even, split, heavy } = EXAMPLE_SIZES;

export const WORST_EXPLAIN: Step = {
  kind: "explain",
  title: "평균과 최악",
  body: [
    `물을 수를 고를 때 평균 남는 후보를 견줄 수 있어요. ${GROUP_DEFINITION} ${AVERAGE_DEFINITION} ${WHY_SQUARE}`,
    "평균은 여러 번 물었을 때 대체로 얼마나 남는지예요. 운이 나쁘면 가장 큰 답 묶음의 답이 나와 그 묶음의 후보가 모두 남아요. 가장 큰 답 묶음의 크기를 짧게 **가장 큰 묶음**이라고 불러요. 가장 큰 묶음이 작을수록 운이 나빠도 적게 남아요.",
    `두 기준이 서로 다른 질문을 고를 때가 있어요. 후보 8개를 ${ro(sizesText(lumpy))} 나누는 질문은 평균 남는 후보가 ${ro(averageTextOfSizes(lumpy))} 작고 묶음도 ${lumpy.length}개로 많지만, 가장 큰 묶음이 ${maxOf(lumpy)}개예요. ${ro(sizesText(even))} 나누는 질문은 평균 남는 후보가 ${ro(averageTextOfSizes(even))} 더 크고 묶음도 ${even.length}개뿐이지만, 가장 큰 묶음은 ${maxOf(even)}개로 더 작아요.`,
    `그렇다고 평균이 크거나 묶음이 적은 쪽이 늘 운 나쁠 때 유리한 것도 아니에요. ${ro(sizesText(split))} 나누는 질문은 ${ro(sizesText(heavy))} 나누는 질문보다 묶음이 많고 평균 남는 후보도 ${averageTextOfSizes(split)} 대 ${ro(averageTextOfSizes(heavy))} 작은데, 가장 큰 묶음도 ${maxOf(split)}개 대 ${maxOf(heavy)}개로 더 작아요. 묶음 수나 평균만 보지 말고 가장 큰 묶음을 직접 세요. 후보인 수를 물으면 바로 맞힐 수도 있지만, 운 나쁠 때 남는 수는 그와 상관없이 가장 큰 묶음으로 정해져요.`,
    `처음부터 끝까지 맞혀 봐도 평균보다 운 나쁠 때에서 차이가 더 크게 나요. 비밀 수 504개를 하나씩 맞혀 보면, 남은 후보 가운데 가장 작은 수를 차례로 물을 때 평균 ${smallest.mean}번, 가장 많이 ${smallest.max}번 걸려요. 모든 수 가운데 평균 남는 후보가 가장 작은 수를 차례로 물으면(그런 수가 여럿이면 남은 후보인 수가 있을 때는 그 가운데 가장 작은 수, 없을 때는 가장 작은 수를 골라요) 평균 ${average.mean}번, 가장 많이 ${average.max}번이에요. 평균은 ${meanGap}번밖에 줄지 않지만, 가장 많이 걸리는 횟수는 ${smallest.max - average.max}번 줄어요.`,
    "운 나쁠 때를 줄이고 싶으면 물어볼 수마다 답 묶음의 후보 수를 세어, 가장 큰 묶음이 가장 작은 수를 골라요.",
  ],
};
