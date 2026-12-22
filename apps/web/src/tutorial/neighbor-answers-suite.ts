// 시험 도우미(시험에서만 불러 쓴다): 앞 문제의 정답 글만 보고 찍는 풀이. 화면 자리만 보는 차례 지름길은 `option-shortcuts.ts`가 본다.
// - 「앞 정답 글을 다시 고른다」·「앞 정답 글을 뺀다」: 바로 앞 문제의 정답 글이 이번 보기에도 있을 때만 쓸 수 있다
// - 「앞과 같은 쪽」·「앞과 반대쪽」: 보기가 둘인 문제만 차례로 모아(사이에 낀 보기 셋 문제는 건너뛴다) 센다
// 어느 찍기도 쓸 수 있는 자리의 3분의 2를 넘게 맞히지 못한다(2026-12-22 HQ 정함). 이웃한 정답 글을 늘 다르게만 하면 보기 둘에서
// 「반대쪽」이 맞으므로 둘을 함께 본다.
import { guessMissesEnough, SEQUENCE_MIN_GROUP } from "./option-shortcuts";

interface Question {
  options: readonly string[];
  answer: number;
}

export interface NeighborGuess {
  name: string;
  hits: number;
  total: number;
}

const NEGATIVE = /없|않|아니|못/;

/**
 * 두 보기를 견줄 이름. 「할 수 있어요」·「할 수 없어요」처럼 한쪽만 부정이면 물음이 달라도 같은 쪽으로 보고, 그 밖에는 보기 글 그대로다
 */
function sidesOf(options: readonly string[]): string[] {
  const negative = options.map((o) => NEGATIVE.test(o));
  return negative.filter(Boolean).length === 1
    ? negative.map((n) => (n ? "부정" : "긍정"))
    : [...options];
}

/** 바로 앞 정답(이름)이 이번 보기에도 있는 자리만 모아, 그것을 다시 고를 때와 빼고 고를 때의 맞힘 기대값 */
function guesses(
  questions: readonly Question[],
  again: string,
  without: string,
): NeighborGuess[] {
  let total = 0;
  let same = 0;
  let other = 0;
  questions.forEach((q, i) => {
    const before = questions[i - 1];
    const right = before?.options[before.answer];
    if (right === undefined || !q.options.includes(right)) return;
    total++;
    if (q.options[q.answer] === right) same++;
    else other += 1 / (q.options.length - 1);
  });
  return [
    { name: again, hits: same, total },
    { name: without, hits: other, total },
  ];
}

/** 묶음(단원 하나)에서 앞 정답 글로 찍는 풀이마다 맞힌 수와 쓸 수 있는 자리 수 */
export function neighborGuesses(
  questions: readonly Question[],
): NeighborGuess[] {
  const pairs = questions
    .filter((q) => q.options.length === 2)
    .map((q) => ({ options: sidesOf(q.options), answer: q.answer }));
  return [
    ...guesses(questions, "앞 정답 글을 다시 고른다", "앞 정답 글을 뺀다"),
    ...guesses(pairs, "두 보기: 앞과 같은 쪽", "두 보기: 앞과 반대쪽"),
  ];
}

/** 기준을 넘는 찍기(없으면 빈 목록). 쓸 수 있는 자리가 넷(문제 다섯)보다 적으면 우연과 가릴 수 없어 보지 않는다 */
export function neighborGuessFaults(questions: readonly Question[]): string[] {
  return neighborGuesses(questions)
    .filter(
      ({ hits, total }) =>
        total >= SEQUENCE_MIN_GROUP - 1 && !guessMissesEnough(hits, total),
    )
    .map(({ name, hits, total }) => `${name} ${hits.toFixed(2)}/${total}`);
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
