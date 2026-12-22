/*
 * 숫자야구 배우기 중급 「첫 질문은 무엇이든 같다」(docs/60-curriculum-baseball.md 2절 중급, 3절 차례 5).
 * 새 단원 이름을 사용자가 아직 정하지 않아 「후보 좁히기」(narrow) 단원의 「답 두 개 겹쳐 읽기」 뒤, 「좋은 질문은 고르게 나눈다」
 * 앞에 넣는다(그 단원 첫 설명이 「후보」를 풀고, 바로 뒤 설명이 첫 질문 123의 답 묶음으로 시작한다).
 *
 * 숫자는 모두 셈이 채운다.
 * - 첫 질문 표와 퀴즈 정답: 엔진 답 묶음 `partitionOf`(그 규칙의 모든 수 `allNumbers`에 물은 수 하나)
 * - 해설의 곱: 고르는 숫자 가짓수 × 갈 자리 가짓수 × 남은 자리 채우기(`firstFactors`). 엔진이 센 값과 다르면 자료를 만들 때
 *   실패한다. 틀린 셈(오개념) 다섯은 같은 곱에 오개념 하나를 넣어 센다. 정답과 상관없이 정의하고, 그 장면에 닿지 않아 정답과
 *   값이 같은 셈만 보기에서 뺀다(「0을 쓰는 판과 네 자리」와 같은 규칙)
 * 시험(tutorial-first.test.ts)은 이 곱을 쓰지 않고 수를 하나하나 늘어놓아 엔진 `score`로 센다.
 */
import {
  allNumbers,
  type BaseballRules,
  digitPool,
  partitionOf,
  type Score,
} from "@game/baseball-engine";

import { copula, obj, ro, subj, topic } from "@/lib/josa";
import {
  answerSlotsBest,
  type ChoiceQuiz,
  placeAnswer,
  slotChoices,
} from "@/tutorial/answer-slots";
import { optionShortcutHits } from "@/tutorial/option-shortcuts";

import type { BaseballLesson } from "./tutorial";
import { answerLabel } from "./tutorial-answers";
import { withComma } from "./tutorial-options";

type Step = BaseballLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
export type FirstRules = Pick<BaseballRules, "digits" | "zero">;

/** 이 묶음의 개념은 하나: 첫 질문 뒤 답마다 남는 후보를 같은 셈으로 센다(규칙이 바뀌면 다시 센다) */
export type FirstConcept = "first";

/** 표의 규칙(세 자리·1~9) */
export const TABLE_RULES: FirstRules = { digits: 3, zero: false };
/** 표의 첫 질문 */
export const TABLE_GUESS = "123";

/** 첫 질문 `guess`에 답이 `target`일 때 남는 후보 수(엔진 답 묶음) */
export function leftAfter(
  rules: FirstRules,
  guess: string,
  target: Score,
): number {
  const g = partitionOf(guess, allNumbers(rules)).find(
    (x) => x.score.strikes === target.strikes && x.score.balls === target.balls,
  );
  return g ? g.numbers.length : 0;
}

/* ───────────────────────── 곱 셈과 오개념 ───────────────────────── */

/** 후보 수를 셀 때의 오개념(이름 붙은 틀린 셈) */
export type FirstSlip =
  | "pickNone"
  | "ballSpots"
  | "ballAnywhere"
  | "fillGuessed"
  | "tableCopy";

/** 곱의 한 마디: 「볼인 숫자 3가지」, 「남은 두 자리 7 × 6」 */
export interface Factor {
  label: string;
  /** 곱하는 수들(남은 자리 채우기는 자리마다 하나) */
  values: number[];
}

const KOREAN_COUNT = ["", "한", "두", "세", "네"];

/** 앞에서부터 하나씩 줄이는 곱: 7 × 6 */
const falling = (from: number, k: number) =>
  Array.from({ length: k }, (_, i) => from - i);

const choose = (n: number, k: number): number =>
  k === 0 ? 1 : (choose(n - 1, k - 1) * n) / k;

/**
 * 첫 질문 뒤 답이 `target`(볼은 하나까지)일 때 남는 후보를 세는 곱의 마디들. `slip`을 주면 그 오개념대로 센다.
 * 표 옮기기(`tableCopy`)는 곱이 아니라 표 값이라 null
 */
export function firstFactors(
  rules: FirstRules,
  target: Score,
  slip?: FirstSlip,
): Factor[] | null {
  const { strikes: s, balls: b } = target;
  if (b > 1) throw new Error("볼이 둘 이상인 답은 이 셈으로 세지 않는다");
  if (slip === "tableCopy") return null;
  const d = rules.digits;
  const pool = digitPool(rules).length;
  const out: Factor[] = [];
  if (slip !== "pickNone") {
    if (s > 0)
      out.push({
        label:
          s === 1 ? "스트라이크인 숫자" : `스트라이크인 숫자 ${s}개 고르기`,
        values: [choose(d, s)],
      });
    if (b === 1)
      out.push({
        label: s > 0 ? "남은 숫자 가운데 볼인 숫자" : "볼인 숫자",
        values: [d - s],
      });
  }
  if (b === 1) {
    // 볼인 숫자는 원래 자리도, 스트라이크 자리도 아닌 곳에 간다
    const spots =
      slip === "ballSpots" ? 1 : slip === "ballAnywhere" ? d - s : d - s - 1;
    out.push({ label: "볼이 갈 자리", values: [spots] });
  }
  const rest = d - s - b;
  if (rest > 0) {
    // 남은 자리에는 물은 수에 없는 숫자만 온다(오개념: 답이 센 숫자만 빼고 물은 수의 다른 숫자도 넣음)
    const unused = slip === "fillGuessed" ? pool - s - b : pool - d;
    out.push({
      label: `남은 ${KOREAN_COUNT[rest]} 자리`,
      values: falling(unused, rest),
    });
  }
  return out;
}

const productOf = (factors: readonly Factor[]) =>
  factors.reduce((p, f) => f.values.reduce((q, v) => q * v, p), 1);

/** 오개념 `slip`으로 센 값(표 옮기기는 세 자리·1~9 표의 그 답 값, 표에 없는 답이면 null) */
export function slipCount(
  rules: FirstRules,
  target: Score,
  slip?: FirstSlip,
): number | null {
  const factors = firstFactors(rules, target, slip);
  if (factors) return productOf(factors);
  const n = leftAfter(TABLE_RULES, TABLE_GUESS, target);
  return n > 0 ? n : null;
}

/** 「볼인 숫자 3가지 × 볼이 갈 자리 2가지 × 남은 두 자리 7 × 6 = 252개」 */
export function factorText(factors: readonly Factor[]): string {
  const parts = factors.map((f) =>
    f.values.length === 1
      ? `${f.label} ${f.values[0]}가지`
      : `${f.label} ${f.values.join(" × ")}`,
  );
  return `${parts.join(" × ")} = ${withComma(productOf(factors))}개`;
}

/** 맞는 셈. 엔진 답 묶음이 센 수와 다르면 자료를 만들 때 실패한다 */
export function rightCount(
  rules: FirstRules,
  guess: string,
  target: Score,
): number {
  const n = slipCount(rules, target) as number;
  if (n !== leftAfter(rules, guess, target))
    throw new Error(`${guess}에 ${answerLabel(target)}: 곱 셈이 엔진과 다르다`);
  return n;
}

/** 오개념마다 이름, 그 셈으로 센 값이 무엇인지(「… 값」), 무엇을 빠뜨렸는지 */
export const FIRST_SLIPS: Record<
  FirstSlip,
  { name: string; what: string; fix: string }
> = {
  pickNone: {
    name: "맞은 숫자를 고르지 않음",
    what: "물은 수의 어느 숫자가 맞았는지 고르는 가짓수를 빼고 센 값",
    fix: "답은 몇 개가 맞았는지만 알려 주니, 어느 숫자인지 고르는 가짓수를 곱해요.",
  },
  ballSpots: {
    name: "볼이 갈 자리를 한 곳으로 셈",
    what: "볼인 숫자가 갈 자리를 한 곳으로 센 값",
    fix: "볼인 숫자는 원래 자리가 아닌 빈자리 어디에나 갈 수 있어요.",
  },
  ballAnywhere: {
    name: "볼을 원래 자리에도 둠",
    what: "볼인 숫자를 원래 자리에도 둘 수 있다고 보고 센 값",
    fix: "원래 자리에 있으면 볼이 아니라 스트라이크예요.",
  },
  fillGuessed: {
    name: "남은 자리에 물은 숫자도 넣음",
    what: "남은 자리에 물은 수의 다른 숫자도 넣어 센 값",
    fix: "답에 들지 않은 물은 숫자는 비밀 수에 없으니 남은 자리에 못 와요.",
  },
  tableCopy: {
    name: "세 자리·1~9 표를 그대로 씀",
    what: "세 자리·1~9 표의 값을 그대로 옮긴 값",
    fix: "규칙이 바뀌면 물은 수에 없는 숫자 수와 자리 수가 달라져 다시 세야 해요.",
  },
};

const SLIP_ORDER = Object.keys(FIRST_SLIPS) as FirstSlip[];

/** 개수 보기: 작은 차례의 값, 정답 번호, 보기마다 그 값을 내는 오개념(정답은 빈 목록) */
export interface FirstOptions {
  values: number[];
  answer: number;
  slips: FirstSlip[][];
}

/** 오개념 다섯으로 센 값 가운데 정답과 다른 것만 보기로 둔다(값을 지어 채우지 않는다) */
export function firstOptions(
  rules: FirstRules,
  guess: string,
  target: Score,
): FirstOptions {
  const right = rightCount(rules, guess, target);
  const wrong = SLIP_ORDER.flatMap((slip) => {
    const n = slipCount(rules, target, slip);
    return n === null || n === right ? [] : [{ slip, n }];
  });
  const values = [...new Set([right, ...wrong.map((w) => w.n)])].sort(
    (a, b) => a - b,
  );
  return {
    values,
    answer: values.indexOf(right),
    slips: values.map((v) => wrong.filter((w) => w.n === v).map((w) => w.slip)),
  };
}

/* ───────────────────────── 퀴즈 ───────────────────────── */

export interface FirstQuiz {
  concept: FirstConcept;
  rules: FirstRules;
  guess: string;
  target: Score;
  quiz: Quiz;
}

/** 「쓰는 숫자를 0~9로 바꿨어요.」·「자릿수를 4자리, 쓰는 숫자를 0~9로 바꿨어요.」 */
const rulesSentence = (rules: FirstRules) =>
  rules.digits === 4
    ? `자릿수를 **4자리**, 쓰는 숫자를 ${ro(`**${rules.zero ? "0~9" : "1~9"}**`)} 바꿨어요.`
    : `쓰는 숫자를 ${ro(`**${rules.zero ? "0~9" : "1~9"}**`)} 바꿨어요.`;

/** 틀린 보기 풀이: 「**126개**는 볼인 숫자가 갈 자리를 한 곳으로 센 값이에요. …」(두 오개념이 같은 값이면 한 문장으로) */
function slipNotes(c: FirstOptions): string {
  return c.values
    .flatMap((v, i) => {
      if (i === c.answer) return [];
      const slips = (c.slips[i] as FirstSlip[]).map((s) => FIRST_SLIPS[s]);
      const what = slips.map((s) => s.what).join("이자, ");
      const fix = slips.map((s) => s.fix).join(" ");
      return [`${topic(`**${withComma(v)}개**`)} ${copula(what)}. ${fix}`];
    })
    .join(" ");
}

function firstQuiz(rules: FirstRules, guess: string, target: Score): FirstQuiz {
  const c = firstOptions(rules, guess, target);
  const factors = firstFactors(rules, target) as Factor[];
  const unused = digitPool(rules).length - rules.digits;
  const label = answerLabel(target);
  return {
    concept: "first",
    rules,
    guess,
    target,
    quiz: {
      kind: "quiz",
      question: `${rulesSentence(rules)} 첫 질문으로 ${obj(`**${guess}**`)} 물었더니 ${subj(`**${label}**`)} 나왔어요. 남은 후보는 몇 개일까요?`,
      options: c.values.map((v) => `${withComma(v)}개`),
      // 개수 보기는 작은 것부터(화면에서 차례를 깨지 않는다, 정답 자리는 공용 셈이 원래 차례·거꾸로 가운데 정한다)
      ordered: true,
      answer: c.answer,
      explain: `물은 수에 없는 숫자는 ${unused}개예요. 그래서 ${copula(factorText(factors))}. ${slipNotes(c)}`,
    },
  };
}

/** 정답 화면 자리를 정하는 공용 셈(`answerSlotsBest`)의 씨앗. 단원 글이 차례를 정했다는 묶음 이름(`placed`)은 따로 "first" */
export const FIRST_SLOT_SEED = "baseball/first";

/** 화면 차례의 보기로 센 가장 센 글 보기 지름길(맞힌 수 기대값) */
export const strongestShortcut = (quizzes: readonly ChoiceQuiz[]) =>
  Math.max(...optionShortcutHits(quizzes).values());

/**
 * 퀴즈 둘: 0~9 세 자리에서 1B, 0~9 네 자리에서 1S. 세 자리·1~9의 첫 질문 값은 설명 표와 「좋은 질문은 고르게 나눈다」 설명이
 * 이미 보이므로(같은 사실을 묻지 않는다) 규칙을 바꾼 장면만 묻는다. 개수 보기는 작은 차례(원래 차례)나 거꾸로만 보이고, 어느
 * 쪽으로 둘지는 공용 셈(`answerSlotsBest`)이 가장 센 글 보기 지름길이 가장 덜 맞히는 쪽으로 정한다(단원 전체 섞기에 맡기면
 * 두 문제를 함께 맞히는 지름길이 생긴다, 「맞힐 확률 키우기」·「평균과 최악」과 같은 방법)
 */
export const FIRST_QUIZZES: readonly FirstQuiz[] = (() => {
  const base = [
    firstQuiz({ digits: 3, zero: true }, "408", { strikes: 0, balls: 1 }),
    firstQuiz({ digits: 4, zero: true }, "2690", { strikes: 1, balls: 0 }),
  ];
  const quizzes = base.map((q) => q.quiz);
  const place = (slots: readonly number[]) =>
    quizzes.map((q, i) =>
      placeAnswer(q, slots[i] as number, `${FIRST_SLOT_SEED}#${i}`),
    );
  // 섞기는 4,000개지만 서로 다른 배치는 네 가지(문제마다 원래 차례·거꾸로)뿐이다. 채점은 배치마다 한 번만 한다:
  // 이 자료는 숫자야구 페이지를 열 때 만들어져, 섞기마다 채점하면 첫 화면이 2초 넘게 멈춘다
  const scores = new Map<string, number>();
  const scoreOf = (s: readonly number[]) => {
    const key = s.join();
    const score = scores.get(key) ?? strongestShortcut(place(s));
    scores.set(key, score);
    return score;
  };
  const slots = answerSlotsBest(
    FIRST_SLOT_SEED,
    quizzes.map((q) => q.options.length),
    scoreOf,
    undefined,
    (p, slot) => slotChoices(quizzes[p] as ChoiceQuiz).includes(slot),
  );
  if (!slots) throw new Error("첫 질문 퀴즈: 정답 자리를 정하지 못했다");
  const placed = place(slots);
  return base.map((q, i) => ({
    ...q,
    quiz: { ...(placed[i] as Quiz), placed: "first" },
  }));
})();

/* ───────────────────────── 개념 하나만 모르는 풀이 ───────────────────────── */

/** 개념을 모르면 가지는 오개념: 「첫 질문은 무엇이든 같다」를 규칙이 바뀌어도 같은 값으로 넓혀 표를 옮긴다 */
export const SLIP_OF: Record<FirstConcept, FirstSlip> = { first: "tableCopy" };

/**
 * 퀴즈를 푸는 풀이: 정답과 같은 셈(`slipCount`)에 `without` 개념의 오개념만 넣어 센 값과 같은 보기 번호들.
 * `without`이 없으면 맞게 푼다
 */
export function solveFirst(q: FirstQuiz, without?: FirstConcept): number[] {
  const slip = without === undefined ? undefined : SLIP_OF[without];
  const n = slipCount(q.rules, q.target, slip);
  const text = n === null ? null : `${withComma(n)}개`;
  return q.quiz.options.flatMap((o, i) => (o === text ? [i] : []));
}

/* ───────────────────────── 설명 ───────────────────────── */

/** 표: 답마다 남는 후보(엔진 답 묶음, 3S 맞힘은 따로) */
const TABLE_GROUPS = partitionOf(TABLE_GUESS, allNumbers(TABLE_RULES));

/** 「아웃 120개·1B 180개·…」(작은 답부터, 3S는 뺀다) */
export const TABLE_TEXT = TABLE_GROUPS.filter(
  (g) => g.score.strikes < TABLE_RULES.digits,
)
  .map((g) => `${answerLabel(g.score)} ${g.numbers.length}개`)
  .join("·");

/** 설명에서 숫자 이름을 바꿔 보이는 다른 첫 질문(1→9, 2→4, 3→7) */
export const RENAMED_GUESS = "947";

/** 설명의 곱 예: 123에 1S 1B */
export const EXAMPLE_TARGET: Score = { strikes: 1, balls: 1 };
const EXAMPLE_FACTORS = firstFactors(TABLE_RULES, EXAMPLE_TARGET) as Factor[];
if (
  productOf(EXAMPLE_FACTORS) !==
  leftAfter(TABLE_RULES, TABLE_GUESS, EXAMPLE_TARGET)
)
  throw new Error("설명의 곱 예가 엔진과 다르다");

/** 규칙마다 물은 수에 없는 숫자 수 */
const unusedOf = (rules: FirstRules) => digitPool(rules).length - rules.digits;

export const FIRST_EXPLAIN: Step = {
  kind: "explain",
  title: "첫 질문은 무엇이든 같다",
  body: [
    `처음 묻는 수는 무엇이든 괜찮아요. 아직 받은 답이 없으니 어떤 수를 물어도 숫자 이름만 바뀔 뿐, 답마다 후보가 나뉘는 모양은 같아요. ${obj(`**${RENAMED_GUESS}**`)} 묻는 것은 ${obj(`**${TABLE_GUESS}**`)} 물은 뒤 1을 9로, 2를 4로, 3을 7로 바꿔 부르는 것과 같아서, 답마다 남는 후보 수가 같아요.`,
    `세 자리·1~9에서 첫 질문을 하면 후보 ${allNumbers(TABLE_RULES).length}개가 답마다 ${ro(TABLE_TEXT)} 나뉘고, 맞히는 3S는 1개예요. 2S 1B는 나오지 않아요. 두 숫자가 물은 수와 같은 자리에 있고 나머지 한 숫자도 비밀 수에 있으면, 그 숫자가 갈 곳은 물은 수에서 그 숫자가 있던 자리 하나만 남아 그 숫자도 스트라이크가 되기 때문이에요.`,
    "볼이 하나 이하인 답은 남는 후보를 곱해 세요. 먼저 물은 수의 숫자 가운데 스트라이크인 숫자와 볼인 숫자를 고르는 가짓수를 곱해요. 다음으로 그 숫자가 갈 자리의 가짓수를 곱해요. 스트라이크인 숫자는 물은 수와 같은 자리 하나뿐이고, 볼인 숫자는 물은 수에서 있던 자리도, 스트라이크 자리도 아닌 곳에 가요. 마지막으로 남은 자리를 채우는 가짓수를 곱해요. 남은 자리에는 물은 수에 없는 숫자만 오고, 앞 자리에 쓴 숫자는 다시 못 쓰니 하나씩 줄어요. 볼이 둘 이상이면 볼인 숫자끼리 자리를 나눠 써서 이 곱으로 세지 않아요.",
    `예를 들어 ${TABLE_GUESS}에 1S 1B가 나왔다면 ${copula(factorText(EXAMPLE_FACTORS))}.`,
    `쓰는 숫자를 0~9로 바꾸거나 자릿수를 4자리로 바꿔도 첫 질문은 무엇이든 같아요. 다만 남는 후보 수는 다시 세야 해요. 0~9에서는 0도 다른 숫자처럼 쓰고 맨 앞에도 와요. 물은 수에 없는 숫자가 세 자리·1~9는 ${unusedOf(TABLE_RULES)}개인데, 세 자리·0~9는 ${unusedOf({ digits: 3, zero: true })}개, 네 자리·0~9는 ${unusedOf({ digits: 4, zero: true })}개이고, 네 자리는 채울 자리도 하나 늘어요.`,
  ],
};
