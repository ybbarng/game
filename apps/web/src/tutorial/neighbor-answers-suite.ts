// 시험 도우미(시험에서만 불러 쓴다): 앞 문제의 정답 글만 보고 찍는 풀이.
// 보기가 셋 이상이면 이웃한 두 문제의 정답 글이 같지 않아야 한다. 보기가 둘이면 늘 다르게 할 때 「앞과 반대」로 찍는 풀이가 맞으므로,
// 대신 「앞 정답과 같음」·「앞 정답과 반대」가 3분의 2를 넘지 않는지 본다(2026-12-22 HQ 정함).
import type { Step } from "./lessons";
import { guessMissesEnough, SEQUENCE_MIN_GROUP } from "./option-shortcuts";

type Quiz = Extract<Step, { kind: "quiz" }>;
type Question = Pick<Quiz, "options" | "answer">;

const NEGATIVE = /없|않|아니/;

/**
 * 두 보기 문제의 정답이 어느 쪽인지 견줄 글. 「할 수 있어요」·「할 수 없어요」처럼 한쪽만 부정이면 물음이 달라도 같은 쪽으로 보고,
 * 그 밖에는 정답 글 그대로 견준다
 */
function sideOf({ options, answer }: Question): string {
  const right = options[answer] as string;
  const negatives = options.filter((o) => NEGATIVE.test(o)).length;
  if (negatives !== 1) return right;
  return NEGATIVE.test(right) ? "부정" : "긍정";
}

/** 두 보기 문제만 차례로 모아(사이에 낀 보기 셋 문제는 건너뛴다) 앞 정답과 같거나 반대로 찍는 풀이가 기준을 넘으면 글로 낸다 */
export function pairGuessFaults(questions: readonly Question[]): string[] {
  const sides = questions.filter((q) => q.options.length === 2).map(sideOf);
  if (sides.length < SEQUENCE_MIN_GROUP) return [];
  const total = sides.length - 1;
  const same = sides.filter((s, i) => i > 0 && s === sides[i - 1]).length;
  const guesses = [
    ["앞 정답 글과 같음", same],
    ["앞 정답 글과 반대", total - same],
  ] as const;
  return guesses
    .filter(([, hits]) => !guessMissesEnough(hits, total))
    .map(([name, hits]) => `두 보기 「${name}」: ${hits}/${total}`);
}

/** 보기가 셋 이상인 이웃한 두 문제의 정답 글이 같은 곳 */
export function repeatedAnswers(questions: readonly Question[]): string[] {
  return questions.flatMap((q, i) => {
    const before = questions[i - 1];
    if (!before || q.options.length === 2 || before.options.length === 2)
      return [];
    const right = q.options[q.answer] as string;
    return right === before.options[before.answer]
      ? [`${i + 1}번째 문제: ${right}`]
      : [];
  });
}
