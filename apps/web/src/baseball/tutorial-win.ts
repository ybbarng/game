/*
 * 숫자야구 배우기 고급 「맞힐 확률 키우기」(docs/60-curriculum-baseball.md 2절 고급, 3절 차례 3).
 * 새 단원 이름을 사용자가 아직 정하지 않아 「비밀 수와 공정한 답」(fair) 단원 끝에 넣는다(공정 규칙을 그 단원이 알린다).
 * 장면과 보기는 win-problems(장면 고르기 도구가 고른 기록 win-bench.json), 맞힐 확률·답 묶음·평균 남는 후보는 엔진 답 묶음
 * `partitionOf`를 거친 win-chance.ts·answer-groups.ts로 센다. 글 속 숫자는 모두 이 셈이 채운다.
 */
import {
  type AnswerGroup,
  candidatesFor,
  PUZZLE_RULES,
  partitionOf,
} from "@game/baseball-engine";

import { copula, obj, ro, subj, topic } from "@/lib/josa";

import { canHit } from "./answer-groups";
import type { BaseballLesson } from "./tutorial";
import {
  AVERAGE_DEFINITION,
  averageText,
  cluesSentence,
  GROUP_DEFINITION,
  groupsText,
} from "./tutorial-questions";
import WIN_RECORD from "./win-bench.json";
import {
  CHANCES_OF,
  solveWin,
  type WinProblem,
  WRONG_CALCS,
  winCount,
} from "./win-chance";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;

type Step = BaseballLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;

/** 장면 고르기 도구가 고른 문제(손으로 고치지 않는다, win-select.strength.ts가 다시 쓴다) */
export const WIN_PROBLEMS: readonly WinProblem[] =
  WIN_RECORD.problems as WinProblem[];

/** 확률 글: 「3 ÷ 7」 */
const fraction = (k: number, n: number) => `${k} ÷ ${n}`;

/** 질문 글. 앞서 물은 수와 남은 후보를 모두 늘어놓는다(지름길 「문제 글에 나온 수」가 이 글을 본다) */
export function questionText(
  problem: WinProblem,
  candidates: readonly string[],
): string {
  const head = `${cluesSentence(problem.clues)} 남은 후보는 ${candidates.join("·")}, ${candidates.length}개예요.`;
  return problem.concept === "one"
    ? `${head} 선공인 상대가 방금 맞혀서, 후공인 나에게 공정 규칙으로 한 번이 남았어요. 맞힐 확률이 가장 큰 질문은?`
    : `${head} 상대는 남은 후보가 하나라 다음 차례에 맞혀요. 후공인 나는 지금 한 번, 공정 규칙으로 한 번 더 물을 수 있어요. 두 번 안에 맞힐 확률이 가장 큰 질문은?`;
}

export interface WinQuiz {
  problem: WinProblem;
  candidates: string[];
  quiz: Quiz;
}

/**
 * 오답 하나를 고른 틀린 셈(보기 가운데서 센다)마다 그 셈이 무엇을 빠뜨렸는지. 한 번 남음은 까닭 조각만 돌려주고,
 * `oneChanceWrongs`가 까닭이 같은 오답을 한 문장으로 묶는다
 */
function wrongSentence(
  problem: WinProblem,
  candidates: readonly string[],
  wrong: string,
): string {
  const { options } = problem;
  const chances = CHANCES_OF[problem.concept];
  const correct = options[problem.answer] as string;
  const groupsOf = (o: string) => partitionOf(o, candidates);
  const by = WRONG_CALCS.filter((c) =>
    c.pick(candidates, options, chances).includes(wrong),
  ).map((c) => c.id);
  const w = `**${wrong}**`;
  const average = ro(averageText(groupsOf(wrong)));
  const groups = winCount(wrong, candidates, 2);
  const average1 = by.includes("average");
  const swap = by.includes("swap");
  if (chances === 1)
    return average1 && swap
      ? `평균 남는 후보가 ${average} 보기 가운데 가장 작고 답 묶음도 ${groups}개로 가장 많지만`
      : average1
        ? `평균 남는 후보가 ${average} 보기 가운데 가장 작지만`
        : `답 묶음이 ${groups}개로 보기 가운데 가장 많아 두 번 남았다면 좋은 질문이지만`;
  const parts: string[] = [];
  if (average1)
    parts.push(
      `${topic(w)} 평균 남는 후보가 ${average} 보기 가운데 가장 작아요. 그래도 답 묶음이 ${groups}개로 **${correct}**보다 적어 두 번 안에 맞힐 확률이 더 작아요.`,
    );
  if (swap)
    parts.push(
      `${topic(w)} 후보라 지금 바로 맞힐 수도 있지만, 그 3S 묶음까지 쳐도 답 묶음이 ${groups}개로 **${correct}**보다 적어요.`,
    );
  return parts.join(" ");
}

/** 한 번 남음 오답 문장: 까닭(셈한 값까지)이 같은 오답은 「**856**·**841**은 …」 한 문장으로 */
function oneChanceWrongs(
  problem: WinProblem,
  candidates: readonly string[],
  wrongs: readonly string[],
): string[] {
  const byWhy = new Map<string, string[]>();
  for (const w of wrongs) {
    const why = wrongSentence(problem, candidates, w);
    byWhy.set(why, [...(byWhy.get(why) ?? []), w]);
  }
  return [...byWhy].map(
    ([why, ws]) =>
      `${topic(ws.map((w) => `**${w}**`).join("·"))} ${why}, 후보가 아니라 지금은 맞힐 확률이 0이에요.`,
  );
}

/**
 * 정답의 평균 남는 후보를 평균으로 고른 오답과 견주는 맺음(평균을 줄이는 수와 맞힐 확률을 키우는 수가 다르다).
 * 평균으로 고른 오답이 없으면 빈 글
 */
function closeSentence(
  problem: WinProblem,
  candidates: readonly string[],
): string {
  const { options } = problem;
  const chances = CHANCES_OF[problem.concept];
  const correct = options[problem.answer] as string;
  const byAverage = (WRONG_CALCS[0] as (typeof WRONG_CALCS)[number])
    .pick(candidates, options, chances)
    .filter((o) => o !== correct);
  if (byAverage.length === 0) return "";
  const average = ro(averageText(partitionOf(correct, candidates)));
  const than = byAverage.map((o) => `**${o}**`).join("·");
  return chances === 1
    ? `${topic(`**${correct}**`)} 평균 남는 후보가 ${average} ${than}보다 크지만, 기회가 한 번이면 후보인 보기만 맞힐 수 있어요.`
    : `${topic(`**${correct}**`)} 평균 남는 후보가 ${average} ${than}보다 크지만, 두 번 안에 맞힐 확률은 가장 커요.`;
}

function winQuiz(problem: WinProblem): WinQuiz {
  const candidates = candidatesFor(RULES, problem.clues);
  const chances = CHANCES_OF[problem.concept];
  const { options, answer } = problem;
  const best = solveWin(candidates, options, chances);
  if (best.length !== 1 || best[0] !== answer)
    throw new Error(
      `${problem.game}번 판: 정답 보기가 맞힐 확률로 고른 것과 다르다`,
    );
  const correct = options[answer] as string;
  const n = candidates.length;
  const wrongs = options.filter((_, i) => i !== answer);
  let head: string[];
  if (chances === 1) {
    head = [
      `기회가 한 번이면 후보를 물어야만 맞힐 수 있어요. 남은 후보 ${n}개 가운데 무엇을 물어도 맞힐 확률은 ${copula(fraction(1, n))}.`,
      `보기 가운데 후보는 **${correct}**뿐이에요.`,
    ];
  } else {
    head = options.map((o) => {
      const groups: AnswerGroup[] = partitionOf(o, candidates);
      const k = winCount(o, candidates, 2);
      return `${obj(`**${o}**`)} 물으면 ${ro(groupsText(groups))} 나뉘어 답 묶음이 ${k}개, 두 번 안에 맞힐 확률은 ${copula(fraction(k, n))}.`;
    });
    head.push(`${subj(`**${correct}**`)} 답 묶음이 가장 많아요.`);
  }
  return {
    problem,
    candidates,
    quiz: {
      kind: "quiz",
      question: questionText(problem, candidates),
      scene: {
        secret: candidates[0] as string,
        guesses: problem.clues.map((c) => c.guess),
      },
      options: [...options],
      answer,
      explain: [
        ...head,
        ...(chances === 1
          ? oneChanceWrongs(problem, candidates, wrongs)
          : wrongs.map((w) => wrongSentence(problem, candidates, w))),
        closeSentence(problem, candidates),
      ]
        .filter((s) => s !== "")
        .join(" "),
      // 보기 차례는 장면 고르기가 지름길과 함께 따져 공용 셈으로 정했다(화면에서 다시 섞지 않는다).
      // 보기는 물을 수라 크기 차례가 아니다
      placed: "win",
      ordered: false,
    },
  };
}

/** 「맞힐 확률 키우기」 문제(한 번 남음과 두 번 남음이 번갈아) */
export const WIN_QUIZZES: readonly WinQuiz[] = WIN_PROBLEMS.map(winQuiz);

/** 후보인지(3S 묶음이 있는지) */
export const isCandidateOf = (candidates: readonly string[], o: string) =>
  canHit(partitionOf(o, candidates), DIGITS);

export const WIN_EXPLAIN: Step = {
  kind: "explain",
  title: "맞힐 확률 키우기",
  body: [
    "서로 맞히기 판 끝에서는 남은 기회가 한두 번뿐일 때가 있어요. 그때는 **맞힐 확률**을 따져요. 남은 기회 안에 비밀 수를 맞힐 가능성이에요. 남은 후보는 모두 똑같이 비밀 수일 수 있다고 보고 세요.",
    "**기회가 한 번 남았을 때**: 공정 규칙에서 선공이 맞히면 후공에게는 꼭 한 번이 남아요. 이때는 후보를 물어야만 맞힐 수 있어요. 어느 후보를 물어도 맞힐 확률은 1 ÷ 남은 후보 수로 같고, 후보가 아닌 수는 0이에요.",
    `**기회가 두 번 남았을 때**: 상대에게 남은 후보가 하나라 다음 차례에 꼭 맞힌다면, 후공인 나는 지금 한 번과 공정 규칙의 한 번, 두 번을 물을 수 있어요. 내가 선공이면 상대가 맞히는 순간 판이 끝나 한 번만 남아요. ${GROUP_DEFINITION}`,
    "첫 질문의 답을 받으면 비밀 수는 그 답 묶음 안에 있어요. 둘째 질문에서 그 묶음의 후보 하나를 물으면 1 ÷ 묶음 크기의 확률로 맞혀요. 묶음 크기가 k면 그 답이 나올 확률은 k ÷ 남은 후보 수라서, 그 답이 나오고 둘째에 맞힐 확률은 (k ÷ 남은 후보 수) × (1 ÷ k) = 1 ÷ 남은 후보 수예요. 묶음이 크든 작든 묶음 하나마다 1 ÷ 남은 후보 수씩 더해져요.",
    "묻는 수가 후보면 첫 질문에 바로 3S가 나와 맞힐 수도 있어요. 이것도 1개짜리 묶음 하나로 치면 같은 셈이 돼요. 그래서 두 번 안에 맞힐 확률은 3S 묶음까지 센 답 묶음 수 ÷ 남은 후보 수예요. 답 묶음이 많을수록 좋아요.",
    `${AVERAGE_DEFINITION} 보통은 평균 남는 후보가 가장 작은 수가 좋은 질문이에요. 그래도 그 수가 맞힐 확률까지 가장 크다고는 할 수 없어요. 기회가 한두 번 남으면 물을 수마다 맞힐 확률을 세어 견줘요.`,
  ],
};
