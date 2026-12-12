/*
 * 숫자야구 배우기 중급 「좋은 질문은 고르게 나눈다」·「후보 밖의 수 묻기」(docs/60-curriculum-baseball.md 2절 중급, 3절 차례 2).
 * 장면과 보기는 question-problems.ts(장면 고르기 도구가 고른 기록), 정답·해설의 묶음 크기와 평균 남는 후보는
 * 엔진 답 묶음 `partitionOf`와 answer-groups.ts로 센다. 손으로 쓴 숫자는 설명의 「9 × 8 × 7」(자리마다 놓을 수 있는
 * 숫자 가짓수)뿐이고, 그 곱은 엔진 `allNumbers`가 센 후보 수와 같은지 tutorial-answers.ts가 자료를 만들 때 본다.
 */
import {
  type AnswerGroup,
  allNumbers,
  type Clue,
  candidatesFor,
  PUZZLE_RULES,
  partitionOf,
} from "@game/baseball-engine";

import { copula, obj, ro, subj, topic, wa } from "@/lib/josa";
import { canHit } from "./answer-groups";
import { QUESTION_PROBLEMS } from "./question-problems";
import {
  optionGroups,
  pickBest,
  type QuestionConcept,
  type QuestionProblem,
} from "./question-quality";
import type { BaseballLesson } from "./tutorial";
import { answerLabel } from "./tutorial-answers";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;

type Step = BaseballLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;

/** 「아웃 2개·1B 3개·3S 1개」 */
export const groupsText = (groups: readonly AnswerGroup[]) =>
  groups.map((g) => `${answerLabel(g.score)} ${g.numbers.length}개`).join("·");

/** 묶음 크기들로 평균 남는 후보 값 글: 소수 첫째 자리 안에서 나누어떨어지면 「3개」·「1.8개」, 아니면 반올림해 「약 2.3개」 */
export function averageTextOfSizes(sizes: readonly number[]): string {
  const total = sizes.reduce((s, n) => s + n, 0);
  const squares = sizes.reduce((s, n) => s + n * n, 0);
  const tenths = Math.round((squares * 10) / total) / 10;
  return (squares * 10) % total === 0 ? `${tenths}개` : `약 ${tenths}개`;
}

/** 평균 남는 후보 값 글(답 묶음으로) */
export const averageText = (groups: readonly AnswerGroup[]) =>
  averageTextOfSizes(groups.map((g) => g.numbers.length));

/** 셈하는 식: 「(2×2 + 3×3 + 1×1) ÷ 6」 */
export const averageFormula = (groups: readonly AnswerGroup[]) =>
  `(${groups.map((g) => `${g.numbers.length}×${g.numbers.length}`).join(" + ")}) ÷ ${groups.reduce((s, g) => s + g.numbers.length, 0)}`;

/** 「**128**에 2S, **124**에 2S가 나왔어요.」 */
export function cluesSentence(clues: readonly Clue[]): string {
  const parts = clues.map((c) => `**${c.guess}**에 ${answerLabel(c)}`);
  const last = parts.pop() as string;
  const head = parts.length > 0 ? `${parts.join(", ")}, ` : "";
  return `${head}${subj(last)} 나왔어요.`;
}

/** 보기 하나의 셈 한 문장 */
function optionSentence(option: string, groups: readonly AnswerGroup[]) {
  return `${obj(`**${option}**`)} 물으면 ${ro(groupsText(groups))} 나뉘어 평균 남는 후보가 ${averageFormula(groups)} = ${copula(averageText(groups))}.`;
}

export interface QuestionQuiz {
  problem: QuestionProblem;
  candidates: string[];
  quiz: Quiz;
}

function questionQuiz(problem: QuestionProblem): QuestionQuiz {
  const candidates = candidatesFor(RULES, problem.clues);
  const groups = optionGroups(candidates, problem.options);
  const best = pickBest(candidates, problem.options);
  if (best !== problem.answer)
    throw new Error(
      `${problem.game}번 판: 정답 보기가 평균 남는 후보로 고른 것과 다르다`,
    );
  const correct = problem.options[best] as string;
  const lines = problem.options.map((o, i) =>
    optionSentence(o, groups[i] as AnswerGroup[]),
  );
  const inside = problem.options.filter((_, i) =>
    canHit(groups[i] as AnswerGroup[], DIGITS),
  );
  let close: string;
  if (problem.concept === "even") {
    const others = inside.filter((o) => o !== correct);
    close = `${topic(`**${correct}**`)} 답이 가장 고르게 나뉘어 평균 남는 후보가 가장 작아요. ${wa(correct)} ${others.join("·")} 모두 후보라 바로 맞힐 수도 있지만, 후보를 하나 찍어 묻기보다 답 묶음을 세어 골라야 후보가 덜 남아요.`;
  } else {
    close = `${topic(`**${correct}**`)} 후보가 아니라서 바로 맞힐 수는 없어요. 그래도 후보 가운데 평균 남는 후보가 가장 작은 ${obj(inside[0] as string)} 묻는 것보다 답이 고르게 나뉘어요.`;
  }
  return {
    problem,
    candidates,
    quiz: {
      kind: "quiz",
      question: `${cluesSentence(problem.clues)} 남은 후보는 ${candidates.join("·")}, ${candidates.length}개예요. 평균 남는 후보가 가장 작은 질문은?`,
      scene: {
        secret: candidates[0] as string,
        guesses: problem.clues.map((c) => c.guess),
      },
      options: [...problem.options],
      answer: problem.answer,
      explain: [...lines, close].join(" "),
      // 보기 차례는 장면 고르기가 지름길과 함께 따져 공용 셈으로 정했다(화면에서 다시 섞지 않는다).
      // 보기는 물을 수라 크기 차례가 아니다
      placed: problem.concept,
      ordered: false,
    },
  };
}

const quizzesOf = (concept: QuestionConcept) =>
  QUESTION_PROBLEMS.filter((p) => p.concept === concept).map(questionQuiz);

/** 「좋은 질문은 고르게 나눈다」 문제(보기 가운데 정답은 남은 후보) */
export const EVEN_QUIZZES: readonly QuestionQuiz[] = quizzesOf("even");
/** 「후보 밖의 수 묻기」 문제(정답은 후보 밖의 수) */
export const OUTSIDE_QUIZZES: readonly QuestionQuiz[] = quizzesOf("outside");

/** 처음 질문 123의 답 묶음(504개 전부) */
const FIRST_GUESS = "123";
const FIRST_GROUPS = partitionOf(FIRST_GUESS, allNumbers(RULES));
const FIRST_TOTAL = allNumbers(RULES).length;

/** 같은 뜻을 세 단원 설명이 함께 쓴다(어느 단원부터 열어도 셈하는 법을 안다, 고급 tutorial-win.ts도) */
export const GROUP_DEFINITION =
  "남은 후보 하나하나를 비밀 수라고 치고, 물을 수에 나올 답이 같은 것끼리 모은 것을 **답 묶음**이라고 해요.";
export const AVERAGE_DEFINITION =
  "**평균 남는 후보**는 물은 뒤 남을 후보 수의 평균이에요. 묶음마다 묶음 크기 × 묶음 크기를 더해 묻기 전 남은 후보 수로 나눠요. 맞히는 3S도 1개짜리 묶음으로 똑같이 세요.";
/** 평균 남는 후보를 묶음 크기 × 묶음 크기로 세는 까닭(중급 둘과 고급 「평균과 최악」 설명이 함께 쓴다) */
export const WHY_SQUARE =
  "후보는 모두 똑같이 비밀 수일 수 있으니, 묶음이 클수록 그 답이 나오기 쉽고 그 답이 나오면 그만큼 많이 남기 때문이에요.";

export const EVEN_EXPLAIN: Step = {
  kind: "explain",
  title: "좋은 질문은 고르게 나눈다",
  body: [
    `어떤 수를 물을지 고를 때는 답을 받은 뒤 후보가 얼마나 남을지 따져요. ${GROUP_DEFINITION}`,
    `처음에는 후보가 9 × 8 × 7 = ${FIRST_TOTAL}개예요. ${obj(FIRST_GUESS)} 물으면 ${ro(groupsText(FIRST_GROUPS))} 나뉘어요.`,
    `${AVERAGE_DEFINITION} ${WHY_SQUARE}`,
    `${obj(FIRST_GUESS)} 처음 물으면 평균 남는 후보는 ${copula(averageText(FIRST_GROUPS))}.`,
    "한 묶음으로 몰리는 질문은 나쁜 질문이에요. 큰 묶음의 답이 나오기 쉽고, 나오면 후보가 많이 남아요. 묶음이 고르게 작게 나뉠수록 좋은 질문이에요.",
    "후보는 모두 바로 맞힐 수도 있는 수지만, 어느 후보를 묻느냐에 따라 남는 후보가 달라요. 후보를 하나 찍어 묻기보다, 보기마다 답 묶음을 세어 평균 남는 후보가 가장 작은 수를 골라 봐요. 보기에는 후보가 아닌 수도 있어요. 그런 수는 물어도 바로 맞힐 수 없지만, 답 묶음은 똑같이 셀 수 있어요.",
  ],
};

export const OUTSIDE_EXPLAIN: Step = {
  kind: "explain",
  title: "후보 밖의 수 묻기",
  body: [
    "후보가 줄면 보통 후보 가운데 하나를 물어요. 그런데 이미 후보가 아닌 줄 아는 수를 묻는 편이 더 나을 때도 있어요. 이런 수를 **후보 밖의 수**라고 해요. 물어도 바로 맞힐 수는 없어요.",
    `어떤 수를 물을지는 답 묶음으로 견줘요. ${GROUP_DEFINITION} ${AVERAGE_DEFINITION} ${WHY_SQUARE} 작을수록 좋은 질문이에요.`,
    "후보를 물으면 바로 맞힐 수도 있다는 덤이 있어요. 이 셈은 덤을 따로 쳐 주지 않아요. 맞히면 더 찾을 후보가 없으니 3S 묶음을 0개로 쳐도, 아래 문제의 답은 바뀌지 않아요.",
    "그래도 후보 밖의 수가 남은 후보를 더 고르게 나누면 평균 남는 후보가 더 작을 때가 있어요. 그때는 후보 밖의 수를 물어요.",
    "후보 밖의 수라고 다 좋지는 않아요. 보기마다 답 묶음을 세어 견줘 봐요.",
  ],
};
