/*
 * 숫자야구 배우기 초급 「0을 쓰는 판과 네 자리」(docs/60-curriculum-baseball.md 2절 초급, 3절 차례 4).
 * 새 단원 이름을 사용자가 아직 정하지 않아 「아웃으로 숫자 지우기」(out) 단원 끝, 「답 아홉 가지」 바로 뒤에 넣는다(그 설명이
 * 세 자리·1~9 후보 수 9 × 8 × 7과 나올 수 있는 답 아홉 가지를 알리고, 이 묶음은 그것을 옵션으로 넓힌다).
 *
 * 숫자는 모두 셈이 채운다.
 * - 후보 수: 자리마다 놓을 수 있는 숫자 가짓수의 곱(`countFactors`). 맞는 셈의 곱은 엔진 `allNumbers`가 센 수와 같은지
 *   자료를 만들 때 본다. 틀린 셈(오개념) 다섯은 같은 곱 셈에 오개념 하나를 넣어 센다. 정답과 상관없이 정의하고,
 *   정답과 값이 같은 셈은 그 문제에서 틀린 셈이 아니니 보기에서 뺀다(「답 두 개 겹쳐 읽기」와 같은 규칙)
 * - 맨 앞 0: 엔진 `isValidNumber`, 나올 수 없는 답: 엔진 `isPossibleScore`
 * 시험(tutorial-options.test.ts)은 이 곱 셈을 쓰지 않고 수를 하나하나 늘어놓아 세고, 답 가짓수는 비밀 수마다 엔진 `score`로 센다.
 */
import {
  allNumbers,
  type BaseballRules,
  digitPool,
  isPossibleScore,
  isValidNumber,
  type Score,
  score,
} from "@game/baseball-engine";

import { copula, obj, ro, subj, topic } from "@/lib/josa";

import type { BaseballLesson } from "./tutorial";
import { answerLabel } from "./tutorial-answers";

type Step = BaseballLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Rules = Pick<BaseballRules, "digits" | "zero">;

/** 문제가 가르치는 개념: 0~9는 0도 맨 앞에 온다 · 자리가 늘면 그 자리에도 남은 숫자만 놓는다 · 네 자리의 나올 수 없는 답 */
export type OptionsConcept = "zero" | "four" | "answers";

/** 「3,024」 */
export const withComma = (n: number) => n.toLocaleString("en-US");

/* ───────────────────────── 후보 수 ───────────────────────── */

/** 후보 수를 셀 때의 오개념(이름 붙은 틀린 셈) */
export type CountSlip =
  | "zeroLead"
  | "zeroSkip"
  | "extraFull"
  | "threeOnly"
  | "repeat";

/** 오개념마다 이름, 어떻게 셌는지(「… 센 값」 앞에 붙는 말), 무엇을 빠뜨렸는지 */
export const COUNT_SLIPS: Record<
  CountSlip,
  {
    name: string;
    how: (rules: Rules, first?: string) => string;
    fix: (rules: Rules) => string;
  }
> = {
  zeroLead: {
    name: "맨 앞에 0을 두지 않음",
    how: () => "맨 앞에 0을 두지 않고",
    fix: (rules) =>
      `${subj(allNumbers(rules)[0] as string)} 0으로 시작해도 비밀 수가 돼요.`,
  },
  zeroSkip: {
    name: "0을 쓰지 않음",
    how: () => "0을 쓰지 않고 1~9만으로",
    fix: () => "0~9에서는 0도 다른 숫자와 똑같이 써요.",
  },
  extraFull: {
    name: "늘어난 자리에 숫자를 모두 놓음",
    // 앞 세 자리 셈의 값을 밝힌다(첫째 자리를 정한 퀴즈의 504개가 「세 자리·1~9 전체」로 읽히지 않게)
    how: (rules, first) =>
      `앞 세 자리 셈 ${withComma(product(countFactors(rules, "threeOnly", first)))}개에 넷째 자리 ${digitPool(rules).length}가지를 곱해`,
    fix: () => "넷째 자리에도 앞 세 자리에 쓴 숫자는 다시 못 써요.",
  },
  threeOnly: {
    name: "세 자리로 셈",
    how: () => "세 자리로",
    fix: () => "자리가 하나 늘면 한 번 더 곱해요.",
  },
  repeat: {
    name: "같은 숫자를 다시 씀",
    how: () => "같은 숫자를 다시 쓸 수 있다고 보고",
    fix: () => "비밀 수는 서로 다른 숫자로 이뤄져요.",
  },
};

/**
 * 자리마다 놓을 수 있는 숫자 가짓수(차례대로, 곱하면 후보 수). 앞 자리에 쓴 숫자는 다시 못 써 한 자리마다 하나씩 준다.
 * `slip`을 주면 그 오개념대로 센다. `first`를 주면 첫째 자리를 그 숫자로 정한 수만 센다(첫째 자리 가짓수 1, 그 숫자를 쓸 수
 * 없거나 맨 앞 0을 두지 않는 오개념이면 0)
 */
export function countFactors(
  rules: Rules,
  slip?: CountSlip,
  first?: string,
): number[] {
  const pool = digitPool(slip === "zeroSkip" ? { zero: false } : rules);
  const digits = slip === "threeOnly" ? 3 : rules.digits;
  const hasZero = pool.includes("0");
  return Array.from({ length: digits }, (_, i) => {
    if (i === 0 && first !== undefined)
      return !pool.includes(first) || (slip === "zeroLead" && first === "0")
        ? 0
        : 1;
    if (slip === "repeat") return pool.length;
    if (slip === "extraFull" && i >= 3) return pool.length;
    // 맨 앞에 0을 두지 않으면 첫째 자리는 0을 뺀 가짓수, 그 뒤로는 0이 남아 있어 하나씩 준다
    if (slip === "zeroLead" && hasZero && i === 0) return pool.length - 1;
    return pool.length - i;
  });
}

export const product = (factors: readonly number[]) =>
  factors.reduce((a, b) => a * b, 1);

/** 「10 × 9 × 8 = 720개」 */
const factorText = (factors: readonly number[]) =>
  `${factors.join(" × ")} = ${withComma(product(factors))}개`;

/** 맞는 셈. 엔진이 센 후보 수(`first`가 있으면 그 숫자로 시작하는 수)와 다르면 자료를 만들 때 실패한다 */
export function rightCount(rules: Rules, first?: string): number {
  const n = product(countFactors(rules, undefined, first));
  const engine = allNumbers(rules).filter(
    (x) => first === undefined || x.startsWith(first),
  ).length;
  if (n !== engine)
    throw new Error(`${rules.digits}자리 후보 수 셈이 엔진과 다르다`);
  return n;
}

/** 개수 보기: 작은 차례의 값, 정답 번호, 보기마다 그 값을 내는 오개념(정답은 빈 목록) */
export interface CountOptions {
  values: number[];
  answer: number;
  slips: CountSlip[][];
}

/** 오개념 다섯으로 센 값 가운데 정답과 다른 것만 보기로 둔다(값을 지어 채우지 않는다) */
export function countOptions(rules: Rules, first?: string): CountOptions {
  const right = rightCount(rules, first);
  const wrong = (Object.keys(COUNT_SLIPS) as CountSlip[])
    .map((slip) => ({ slip, n: product(countFactors(rules, slip, first)) }))
    .filter((w) => w.n !== right);
  const values = [...new Set([right, ...wrong.map((w) => w.n)])].sort(
    (a, b) => a - b,
  );
  return {
    values,
    answer: values.indexOf(right),
    slips: values.map((v) => wrong.filter((w) => w.n === v).map((w) => w.slip)),
  };
}

/* ───────────────────────── 나올 수 없는 답 ───────────────────────── */

/** 나올 수 없는 답을 고를 때의 오개념 */
export type AnswerSlip = "threeRule" | "allPossible";

/** 스트라이크+볼이 자리 수 이하인 모든 답 꼴(스트라이크 수 → 볼 수 차례) */
export function answerShapes(digits: number): Score[] {
  const out: Score[] = [];
  for (let strikes = 0; strikes <= digits; strikes++)
    for (let balls = 0; strikes + balls <= digits; balls++)
      out.push({ strikes, balls });
  return out;
}

/**
 * 나올 수 없는 답(엔진 `isPossibleScore`). 오개념: 세 자리에서 배운 「2S 1B」를 자리 수와 상관없이 그대로 옮김(`threeRule`),
 * 자리가 늘면 모든 꼴이 나온다고 봄(`allPossible`)
 */
export function impossibleAnswers(digits: number, slip?: AnswerSlip): Score[] {
  if (slip === "allPossible") return [];
  if (slip === "threeRule")
    return answerShapes(3).filter((s) => !isPossibleScore(s, 3));
  return answerShapes(digits).filter((s) => !isPossibleScore(s, digits));
}

/** 「없음」 보기: 나올 수 없는 답이 없다 */
export const NONE_OPTION = "없음";

const labelOf = (answers: readonly Score[]) =>
  answers.length === 0 ? NONE_OPTION : answers.map(answerLabel).join("·");

export const ANSWER_SLIPS: Record<AnswerSlip, string> = {
  threeRule: "세 자리의 2S 1B를 그대로 옮김",
  allPossible: "네 자리는 모든 꼴이 나온다고 봄",
};

/* ───────────────────────── 퀴즈 ───────────────────────── */

/** 문제 장면의 규칙(퀴즈 셋) */
export const OPTION_RULES = {
  zero: { digits: 3, zero: true },
  four: { digits: 4, zero: false },
  answers: { digits: 4, zero: true },
} as const satisfies Record<OptionsConcept, Rules>;

export interface OptionsQuiz {
  concept: OptionsConcept;
  rules: Rules;
  /** 첫째 자리를 정한 수만 세는 퀴즈면 그 숫자 */
  first?: string;
  quiz: Quiz;
}

/**
 * 개수 보기 퀴즈의 틀린 보기 풀이: 「**648개**는 맨 앞에 0을 두지 않고 센 값이에요. …」. 두 오개념이 같은 값을 내면 한 문장으로
 * 「**0개**는 맨 앞에 0을 두지 않고 센 값이자, 0을 쓰지 않고 1~9만으로 센 값이에요. …」
 */
function slipNotes(rules: Rules, c: CountOptions, first?: string): string {
  return c.values
    .flatMap((v, i) => {
      if (i === c.answer) return [];
      const slips = (c.slips[i] as CountSlip[]).map((s) => COUNT_SLIPS[s]);
      const how = slips
        .map((s) => `${s.how(rules, first)} 센 값`)
        .join("이자, ");
      const fix = slips.map((s) => s.fix(rules)).join(" ");
      return [`${topic(`**${withComma(v)}개**`)} ${copula(how)}. ${fix}`];
    })
    .join(" ");
}

/** 「쓰는 숫자를 0~9로 바꿨어요.」·「자릿수를 4자리로 바꿨어요. 쓰는 숫자는 1~9예요.」 */
const rulesSentence = (concept: "zero" | "four") =>
  concept === "zero"
    ? "쓰는 숫자를 **0~9**로 바꿨어요."
    : "자릿수를 **4자리**로 바꿨어요. 쓰는 숫자는 1~9예요.";

function countQuiz(concept: "zero" | "four", first?: string): OptionsQuiz {
  const rules = OPTION_RULES[concept];
  const c = countOptions(rules, first);
  const factors = countFactors(rules, undefined, first);
  const pool = digitPool(rules).length;
  const what = concept === "zero" ? "세 자리 비밀 수" : "비밀 수";
  const question =
    first === undefined
      ? `${rulesSentence(concept)} ${subj(what)} 될 수 있는 수는 모두 몇 개일까요?`
      : `${rulesSentence(concept)} ${what} 가운데 ${ro(`**${first}**`)} 시작하는 수는 몇 개일까요?`;
  // 첫째 자리를 정한 퀴즈는 정한 자리(가짓수 1)를 빼고 곱을 보인다
  const shown = first === undefined ? factors : factors.slice(1);
  const how =
    first !== undefined
      ? `${concept === "zero" ? "0~9에서는 0도 맨 앞에 올 수 있어요. " : ""}첫째 자리를 ${ro(first)} 정하면 둘째 자리부터는 앞에 쓴 숫자를 빼고 차례로 ${obj(shown.map((n) => `${n}가지`).join(", "))} 놓을 수 있어요.`
      : concept === "zero"
        ? `0~9에서는 0도 맨 앞에 올 수 있어서 첫째 자리에 ${pool}가지를 놓아요. 둘째·셋째 자리는 앞에 쓴 숫자를 빼고 하나씩 줄어요.`
        : `첫째 자리에 ${pool}가지, 그 뒤 자리는 앞에 쓴 숫자를 빼고 하나씩 줄어요. 넷째 자리에는 앞 세 자리에 쓴 숫자를 뺀 ${factors[3]}가지가 남아요.`;
  return {
    concept,
    rules,
    ...(first === undefined ? {} : { first }),
    quiz: {
      kind: "quiz",
      question,
      options: c.values.map((v) => `${withComma(v)}개`),
      // 개수 보기는 작은 것부터(화면에서 차례를 깨지 않는다, 정답 자리는 공용 셈이 원래 차례·거꾸로 가운데 정한다)
      ordered: true,
      answer: c.answer,
      explain: `${how} 그래서 ${copula(factorText(shown))}. ${slipNotes(rules, c, first)}`,
    },
  };
}

/** 네 자리에서 2S 1B가 나오는 예: 0~9 네 자리 비밀 수 가운데 처음으로 `guess`에 2S 1B가 나오는 수 */
export function twoStrikeOneBall(guess: string): string {
  const rules = OPTION_RULES.answers;
  const found = allNumbers(rules).find((n) => {
    const s = score(n, guess);
    return s.strikes === 2 && s.balls === 1;
  });
  if (!found) throw new Error("네 자리 2S 1B 예가 없다");
  return found;
}

/** 「나올 수 없는 답」 퀴즈에서 묻는 네 자리 수 */
export const ANSWER_GUESS = "1234";

function answersQuiz(): OptionsQuiz {
  const rules = OPTION_RULES.answers;
  const right = labelOf(impossibleAnswers(rules.digits));
  const three = labelOf(impossibleAnswers(rules.digits, "threeRule"));
  const all = labelOf(impossibleAnswers(rules.digits, "allPossible"));
  const options = [right, three, all];
  if (new Set(options).size !== 3)
    throw new Error("나올 수 없는 답: 오개념 보기가 정답과 겹친다");
  const shapes = answerShapes(rules.digits).length;
  const possible = answerShapes(rules.digits).filter((s) =>
    isPossibleScore(s, rules.digits),
  ).length;
  const example = twoStrikeOneBall(ANSWER_GUESS);
  return {
    concept: "answers",
    rules,
    quiz: {
      kind: "quiz",
      question:
        "자릿수가 **4자리**, 쓰는 숫자가 0~9일 때 한 번 물어서 나올 수 없는 답은? 스트라이크와 볼을 합쳐 넷까지 나올 수 있어요.",
      options,
      // 보기는 답 이름이라 크기 차례가 아니다(화면에서 공용 셈으로 섞는다)
      ordered: false,
      answer: 0,
      explain: [
        `세 숫자가 제자리이고 나머지 한 숫자도 비밀 수에 있다면, 그 숫자가 들어갈 곳은 남은 한 자리뿐이에요. 그 자리는 물은 수에서 그 숫자가 있던 자리라 그 숫자도 제자리가 돼요. 그래서 ${topic(`**${right}**`)} 나오지 않아요.`,
        `${topic(`**${three}**`)} 네 자리에서는 나와요. 두 숫자가 제자리이고 하나가 다른 자리에 있으면, 나머지 하나는 비밀 수에 없으면 되니까요. 비밀 수가 ${example}일 때 ${obj(ANSWER_GUESS)} 물으면 2S 1B예요.`,
        `스트라이크와 볼을 합쳐 넷 이하인 답 꼴은 ${shapes}가지이고, 그 가운데 ${right}만 빠져 네 자리에서 나올 수 있는 답은 **${possible}가지**예요.`,
      ].join(" "),
    },
  };
}

/**
 * 「0을 쓰는 판과 네 자리」 퀴즈 다섯: 0~9 세 자리 후보 수, 그 가운데 0으로 시작하는 수, 1~9 네 자리 후보 수, 그 가운데 9로
 * 시작하는 수, 네 자리의 나올 수 없는 답. 처음 셋만 두면 「num 2째로 작은」 같은 값 지름길이 어느 보기 차례로도 셋 가운데
 * 둘을 맞혀, 꼴이 다른 개수 퀴즈 둘을 더했다(2026-12-12 HQ 리뷰). 정답 화면 자리는 단원의 다른 퀴즈와 함께 공용 셈이 정한다
 */
export const OPTIONS_QUIZZES: readonly OptionsQuiz[] = [
  countQuiz("zero"),
  countQuiz("zero", "0"),
  countQuiz("four"),
  countQuiz("four", "9"),
  answersQuiz(),
];

/* ───────────────────────── 개념 하나만 모르는 풀이 ───────────────────────── */

/** 개념마다 그 개념을 모르면 가지는 오개념(후보 수 퀴즈는 `CountSlip`, 답 퀴즈는 `AnswerSlip`) */
export const SLIP_OF: Record<OptionsConcept, CountSlip | AnswerSlip> = {
  zero: "zeroLead",
  four: "extraFull",
  answers: "threeRule",
};

/**
 * 퀴즈를 푸는 풀이: 정답과 같은 셈(`countFactors`·`impossibleAnswers`)에 `without` 개념의 오개념만 넣어 센 값과 같은 보기
 * 번호들. `without`이 없으면 맞게 푼다. 다른 개념의 오개념은 그 퀴즈의 셈에 닿지 않는다(후보 수 퀴즈에 답 오개념 등)
 */
export function solveOptions(
  q: OptionsQuiz,
  without?: OptionsConcept,
): number[] {
  const slip = without === undefined ? undefined : SLIP_OF[without];
  const { options } = q.quiz;
  if (q.concept === "answers") {
    const answerSlip =
      slip === "threeRule" || slip === "allPossible" ? slip : undefined;
    const label = labelOf(impossibleAnswers(q.rules.digits, answerSlip));
    return options.flatMap((o, i) => (o === label ? [i] : []));
  }
  const countSlip =
    slip === "threeRule" || slip === "allPossible" ? undefined : slip;
  const text = `${withComma(product(countFactors(q.rules, countSlip, q.first)))}개`;
  return options.flatMap((o, i) => (o === text ? [i] : []));
}

/** 설명의 예: 0~9 세 자리에서 가장 작은 수(0으로 시작한다) */
const ZERO_EXAMPLE = (() => {
  const first = allNumbers(OPTION_RULES.zero)[0] as string;
  if (!first.startsWith("0") || !isValidNumber(first, OPTION_RULES.zero))
    throw new Error(
      "0~9 세 자리의 가장 작은 수가 0으로 시작하는 비밀 수가 아니다",
    );
  return first;
})();

/** 설명의 예: 0~9 네 자리 후보 수 */
const BIG_RULES = { digits: 4, zero: true } as const;

export const OPTIONS_EXPLAIN: Step = {
  kind: "explain",
  title: "0을 쓰는 판과 네 자리",
  body: [
    "옵션에서 **자릿수**를 4자리로, **쓰는 숫자**를 0~9로 바꿀 수 있어요. 규칙이 바뀌어도 답을 읽는 방법은 같아요.",
    `0~9에서는 0도 다른 숫자와 똑같이 써요. 0이 맨 앞에 와도 돼요. 예를 들어 **${ZERO_EXAMPLE}**도 세 자리 비밀 수예요.`,
    `비밀 수가 될 수 있는 수는 자리마다 놓을 수 있는 숫자 가짓수를 곱해 세요. 앞 자리에 쓴 숫자는 다시 못 쓰니, 놓을 수 있는 숫자가 한 자리 갈 때마다 하나씩 줄어요. 세 자리·1~9는 ${factorText(countFactors({ digits: 3, zero: false }))}, 네 자리·0~9는 ${copula(factorText(countFactors(BIG_RULES)))}.`,
    "네 자리여도 스트라이크는 제자리, 볼은 숫자만 있고 자리가 다른 것이에요. 자리가 넷이라 스트라이크와 볼을 합쳐 넷까지 나와요.",
    "세 자리에서 2S 1B가 나오지 않았던 까닭을 떠올려 봐요. 자릿수가 몇이든, 한 숫자만 빼고 모두 제자리인데 그 숫자도 비밀 수에 있다면, 그 숫자가 갈 곳은 남은 한 자리뿐이라 그 숫자도 제자리가 돼요.",
  ],
};
