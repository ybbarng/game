/*
 * 숫자야구 배우기의 「답 아홉 가지」·「답 두 개 겹쳐 읽기」(docs/60-curriculum-baseball.md 초급, 3절 차례 1).
 * 정답(나올 수 있는 답, 그 답과 맞는 수, 남은 후보 수·목록)은 손으로 쓰지 않고
 * 엔진 `isPossibleScore`·`score`·`candidatesFor`로 정한다. 손으로 쓴 것은 보기 고르기와 셈하는 길(`why`)뿐이고,
 * 시험(`tutorial-answers.test.ts`)이 엔진과 따로 다시 세어 맞춘다.
 */
import {
  allNumbers,
  candidatesFor,
  isPossibleScore,
  PUZZLE_RULES,
  type Score,
  score,
} from "@game/baseball-engine";

import { copula, obj, subj, topic } from "@/lib/josa";
import { answerSlots } from "@/tutorial/answer-slots";
import type { BaseballLesson } from "./tutorial";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;

type Step = BaseballLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;

/** 답 이름: 「아웃」, 「1S」, 「1S 2B」, 「3S」 */
export function answerLabel({ strikes, balls }: Score): string {
  if (strikes === 0 && balls === 0) return "아웃";
  return [strikes > 0 ? `${strikes}S` : "", balls > 0 ? `${balls}B` : ""]
    .filter(Boolean)
    .join(" ");
}

/** 세 자리에서 나올 수 있는 모든 답(엔진 `isPossibleScore`). 스트라이크 수 → 볼 수 차례 */
export const POSSIBLE_ANSWERS: readonly Score[] = (() => {
  const out: Score[] = [];
  for (let strikes = 0; strikes <= DIGITS; strikes++)
    for (let balls = 0; strikes + balls <= DIGITS; balls++)
      if (isPossibleScore({ strikes, balls }, DIGITS))
        out.push({ strikes, balls });
  return out;
})();

/** 세 자리에서 나올 수 없는 답(2S 1B) */
export const IMPOSSIBLE_ANSWERS: readonly Score[] = (() => {
  const out: Score[] = [];
  for (let strikes = 0; strikes <= DIGITS; strikes++)
    for (let balls = 0; strikes + balls <= DIGITS; balls++)
      if (!isPossibleScore({ strikes, balls }, DIGITS))
        out.push({ strikes, balls });
  return out;
})();

/** 「**2S 1B**는」 */
const IMPOSSIBLE_TOPIC = topic(
  `**${IMPOSSIBLE_ANSWERS.map(answerLabel).join("·")}**`,
);

/** 「9 × 8 × 7 = 504개」(규칙이 바뀌면 자료를 만들 때 실패한다) */
const ALL_COUNT_TEXT = (() => {
  const total = allNumbers(RULES).length;
  if (total !== 9 * 8 * 7) throw new Error(`세 자리·1~9가 아닌 규칙: ${total}`);
  return `9 × 8 × 7 = ${total}개`;
})();

const same = (a: Score, b: Score) =>
  a.strikes === b.strikes && a.balls === b.balls;

/** 보기 가운데 맞는 것이 하나뿐이면 그 번호. 아니면 자료를 만들 때 실패한다 */
function onlyIndex(flags: readonly boolean[], what: string): number {
  const hits = flags.flatMap((f, i) => (f ? [i] : []));
  if (hits.length !== 1)
    throw new Error(`${what}: 맞는 보기가 ${hits.length}개`);
  return hits[0] as number;
}

const joinDigits = (guess: string) => guess.split("").join("·");

// ───────────────────────── 답 아홉 가지 ─────────────────────────

/** 「답 아홉 가지」 퀴즈에서 묻는 수 */
export const NINE_GUESS = "123";

/** 답마다 그 답이 비밀 수에 대해 알려 주는 것(묻는 수의 숫자를 넣어 쓴다) */
function meaning({ strikes, balls }: Score, guess: string): string {
  const d = joinDigits(guess);
  const found = strikes + balls;
  if (found === 0) return `${subj(d)} 모두 비밀 수에 없어요.`;
  if (strikes === DIGITS) return "세 숫자가 모두 제자리예요. 맞힌 거예요.";
  const which =
    found === DIGITS
      ? `${subj(d)} 모두 있고`
      : `${d} 가운데 ${found === 1 ? "하나만" : "둘이"} 있고`;
  if (strikes === 0)
    return `${which}, ${found === 1 ? "그 숫자는" : found === 2 ? "둘 다" : "셋 다"} 물은 자리와 다른 자리에 있어요.`;
  if (balls === 0) {
    const missing =
      found === DIGITS - 1
        ? ` 나머지 하나는 비밀 수에 없어요. 있었다면 들어갈 곳이 남은 한 자리뿐인데, 그 자리가 바로 물은 수에서 그 숫자가 있던 자리라 제자리가 되어 3S였을 거예요. 그래서 ${IMPOSSIBLE_TOPIC} 나오지 않아요.`
        : "";
    return `${which}, ${found === 1 ? "그 숫자는" : "둘 다"} 제자리예요.${missing}`;
  }
  return `${which}, 그 가운데 하나만 제자리예요.`;
}

/** 답마다 보기 넷(비밀 수가 될 수 있는 수 하나와 그렇지 않은 수 셋). 답 번호는 엔진으로 정한다 */
const NINE_OPTIONS: readonly (readonly string[])[] = [
  ["415", "768", "352", "931"],
  ["476", "591", "182", "724"],
  ["231", "362", "143", "789"],
  ["312", "132", "213", "124"],
  ["156", "516", "235", "891"],
  ["135", "153", "315", "789"],
  ["132", "231", "124", "312"],
  ["124", "132", "142", "456"],
  ["132", "123", "312", "456"],
];

export interface NineQuiz {
  /** 이 퀴즈가 다루는 답 */
  target: Score;
  quiz: Quiz;
  /** 이 답과 맞는 수(엔진 `candidatesFor`) */
  matching: string[];
}

function nineQuiz(target: Score, options: readonly string[]): NineQuiz {
  const label = answerLabel(target);
  const answers = options.map((o) => score(o, NINE_GUESS));
  const answer = onlyIndex(
    answers.map((a) => same(a, target)),
    `${NINE_GUESS} ${label}`,
  );
  const correct = options[answer] as string;
  const matching = candidatesFor(RULES, [{ guess: NINE_GUESS, ...target }]);
  const others = options
    .map((o, i) => [o, answers[i] as Score] as const)
    .filter(([o]) => o !== correct)
    .map(([o, a]) => `${subj(o)} ${answerLabel(a)}`)
    .join(", ");
  const total = allNumbers(RULES).length;
  return {
    target,
    matching,
    quiz: {
      kind: "quiz",
      question: `${obj(`**${NINE_GUESS}**`)} 물어 ${subj(`**${label}**`)} 나왔어요. 비밀 수가 될 수 있는 수는?`,
      ...(target.strikes === DIGITS
        ? {}
        : { scene: { secret: correct, guesses: [NINE_GUESS] } }),
      options: [...options],
      // 보기는 물을 수라 크기 차례가 아니다(화면에서 섞는다)
      ordered: false,
      answer,
      explain: [
        meaning(target, NINE_GUESS),
        `${topic(`**${correct}**`)} ${copula(label)}.`,
        `나머지 보기는 ${copula(others)}.`,
        `${obj(NINE_GUESS)} 물어 ${subj(label)} 나오는 수는 ${total}개 가운데 **${matching.length}개**예요.`,
      ].join(" "),
    },
  };
}

if (NINE_OPTIONS.length !== POSSIBLE_ANSWERS.length)
  throw new Error("답 아홉 가지: 보기 묶음 수가 답 수와 다르다");

/** 답마다 퀴즈 하나(POSSIBLE_ANSWERS 차례: 아웃·1B·2B·3B·1S·1S 1B·1S 2B·2S·3S) */
export const NINE_QUIZZES: readonly NineQuiz[] = POSSIBLE_ANSWERS.map(
  (target, i) => nineQuiz(target, NINE_OPTIONS[i] as readonly string[]),
);

export const NINE_EXPLAIN: Step = {
  kind: "explain",
  title: "답은 아홉 가지",
  body: [
    "스트라이크인 숫자는 **제자리**에 있다고 해요. 숫자와 자리가 모두 맞았다는 뜻이에요.",
    `비밀 수가 될 수 있는 수는 모두 ${copula(ALL_COUNT_TEXT)}. 첫째 자리에 1~9 아홉 가지, 둘째 자리에 남은 여덟 가지, 셋째 자리에 남은 일곱 가지를 놓을 수 있어서요.`,
    `한 번 물으면 나올 수 있는 답은 **${POSSIBLE_ANSWERS.length}가지**예요: ${NINE_QUIZZES.map((q) => answerLabel(q.target)).join("·")}.`,
    `${IMPOSSIBLE_TOPIC} 나오지 않아요. 두 숫자가 제자리이고 셋째 숫자도 비밀 수에 있다면, 셋째 숫자가 들어갈 곳은 남은 한 자리뿐이에요. 그 자리는 물은 수에서 셋째 숫자가 있던 자리라서 셋째 숫자도 제자리가 돼요.`,
    `답마다 비밀 수에 대해 알려 주는 것이 달라요. ${obj(NINE_GUESS)} 물었을 때 답마다 비밀 수가 될 수 있는 수를 골라 봐요.`,
  ],
};

// ───────────────────────── 답 두 개 겹쳐 읽기 ─────────────────────────

export interface TwoClueProblem {
  guesses: readonly [string, string];
  answers: readonly [Score, Score];
  /** 셈하는 길(손으로 씀). 세 자리 수는 묻는 수, 남는 후보, 첫째 답과 맞는 중간 후보만 쓴다(시험이 본다) */
  why: string;
}

const S = (strikes: number, balls: number): Score => ({ strikes, balls });

/** 두 질문이 숫자를 나눌 때 여섯, 함께 쓸 때 여섯. 답은 볼만(스트라이크 없음)·스트라이크만·섞임 둘씩 */
export const TWO_CLUE_PROBLEMS: readonly TwoClueProblem[] = [
  {
    guesses: ["123", "456"],
    answers: [S(0, 3), S(0, 0)],
    why: "123에 3B라 1·2·3이 모두 있고 셋 다 물은 자리와 다른 자리예요. 456은 아웃이라 4·5·6은 없어요. 1은 첫째, 2는 둘째, 3은 셋째 자리가 아니라서, 셋을 모두 다른 자리로 놓으면 231과 312 둘이에요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(0, 0), S(0, 0)],
    why: "두 번 다 아웃이라 1~6이 모두 빠지고 7·8·9만 남아요. 첫째 자리에 셋 가운데 하나, 둘째 자리에 남은 둘 가운데 하나, 셋째 자리에 마지막 하나를 놓으니 3 × 2 × 1가지예요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(2, 0), S(1, 0)],
    why: "123에 2S라 1·2·3 가운데 둘이 제자리이고 하나는 없어요. 456에 1S라 4·5·6 가운데 하나가 제자리인데, 1·2·3이 두 자리를 차지했으니 남은 한 자리예요. 그 자리에는 456에서 같은 자리에 있던 숫자(첫째 4, 둘째 5, 셋째 6)가 들어가요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(2, 0), S(0, 0)],
    why: "123에 2S라 1·2·3 가운데 둘이 제자리이고 하나는 없어요. 456은 아웃이라 남은 한 자리에는 7·8·9 가운데 하나가 들어가요. 1·2·3 가운데 어느 둘이 제자리인지 세 가지이고, 그때마다 7·8·9 세 가지를 놓을 수 있으니 3 × 3가지예요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(1, 2), S(0, 0)],
    why: "123에 1S 2B라 1·2·3이 모두 있고 하나만 제자리예요. 456은 아웃이라 4·5·6은 없고, 1·2·3이 세 자리를 다 채워요. 제자리 숫자를 고르면(세 가지) 나머지 둘은 서로 자리를 맞바꿔요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(1, 1), S(1, 0)],
    why: "456에 1S라 4·5·6 가운데 하나가 제자리예요. 어느 숫자인지 세 가지예요. 예를 들어 6이 셋째 자리면, 첫째·둘째 자리에 1·2·3 가운데 둘이 123의 1S 1B대로 하나는 제자리, 하나는 다른 자리로 들어가요. 첫째에 1을 두면 둘째에는 2가 아닌 3, 둘째에 2를 두면 첫째에는 1이 아닌 3이라 두 가지예요. 4·5·6 세 경우마다 두 가지씩이라 3 × 2가지예요.",
  },
  {
    guesses: ["123", "145"],
    answers: [S(0, 1), S(0, 3)],
    why: "145에 3B라 1·4·5가 모두 있고 셋 다 물은 자리와 다른 자리예요. 그러면 2·3은 없으니 123의 1B는 1이에요. 1은 첫째, 4는 둘째, 5는 셋째 자리가 아니라서, 셋을 모두 다른 자리로 놓으면 451과 514 둘이에요.",
  },
  {
    guesses: ["123", "415"],
    answers: [S(0, 3), S(0, 1)],
    why: "123에 3B라 1·2·3이 모두 있고 셋 다 물은 자리와 다른 자리예요. 이렇게 놓는 방법은 231과 312 둘이에요. 415에 1B라 1은 둘째 자리가 아니니 312는 빠져요.",
  },
  {
    guesses: ["123", "145"],
    answers: [S(2, 0), S(2, 0)],
    why: "1이 첫째 자리에 없다면 123의 2S는 둘째 2·셋째 3, 145의 2S는 둘째 4·셋째 5여야 해요. 둘째 자리에 2와 4가 함께 올 수 없으니 안 돼요. 그래서 1은 첫째 자리예요. 둘째 자리가 2면 셋째는 5, 셋째 자리가 3이면 둘째는 4예요.",
  },
  {
    guesses: ["123", "314"],
    answers: [S(1, 0), S(1, 0)],
    why: "두 답 모두 1S뿐이고 볼이 없어요. 1과 3은 두 질문에서 자리가 달라서, 비밀 수에 있었다면 어느 한쪽에서는 볼이 나왔을 거예요. 그래서 1·3은 없어요. 그러면 123의 1S는 둘째 자리 2, 314의 1S는 셋째 자리 4예요. 첫째 자리는 5~9 가운데 하나예요.",
  },
  {
    guesses: ["123", "145"],
    answers: [S(2, 0), S(1, 1)],
    why: "1이 없다면 2·3이 둘째·셋째 자리에 있고, 첫째 자리에 4나 5가 와도 145와 자리가 달라 스트라이크가 나오지 않아요. 그래서 1은 첫째 자리예요. 2나 3 가운데 하나가 제자리이고, 빈 자리에는 4나 5가 145와 다른 자리로 들어가요.",
  },
  {
    guesses: ["123", "145"],
    answers: [S(1, 2), S(1, 0)],
    why: "123에 1S 2B라 1·2·3이 모두 있으니 4·5는 없어요. 145의 1S는 1이 첫째 자리라는 뜻이에요. 그러면 2와 3은 자리를 맞바꿔요.",
  },
];

/** 이 문제의 남은 후보(엔진 `candidatesFor`) */
export function twoClueCandidates(p: TwoClueProblem): string[] {
  return candidatesFor(RULES, [
    { guess: p.guesses[0], ...p.answers[0] },
    { guess: p.guesses[1], ...p.answers[1] },
  ]);
}

/** 개수 보기 수 */
const COUNT_CHOICES = 4;

/**
 * 개수 보기 넷: 정답 n과 이어진 수 넷(작은 차례). 정답은 `place`번째(0부터)에 둔다. n보다 작은 보기는 1 이상만 둘 수 있어
 * n − 1번째보다 뒤로는 못 간다(`countPlaces`)
 */
export function countOptions(n: number, place: number): number[] {
  if (place > n - 1) throw new Error(`${n}개를 ${place}번째에 둘 수 없다`);
  return Array.from({ length: COUNT_CHOICES }, (_, i) => n - place + i);
}

/** 정답 n이 갈 수 있는 순위들 */
export const countPlaces = (n: number) =>
  Array.from({ length: COUNT_CHOICES }, (_, i) => i).filter((i) => i <= n - 1);

/**
 * 문제마다 정답 순위: 묶음 전체를 공용 셈(`tutorial/answer-slots.ts`, 씨앗 `baseball/two-clue`)으로 고르게, 차례 규칙 없이.
 * 예전에는 문제 번호를 넷으로 나눈 나머지로 돌렸다(앞 문제 정답 자리 다음이 늘 맞음)
 */
export const TWO_CLUE_PLACES: readonly number[] = (() => {
  const sizes = TWO_CLUE_PROBLEMS.map((p) => twoClueCandidates(p).length);
  return answerSlots(
    "baseball/two-clue",
    sizes.map(() => COUNT_CHOICES),
    { allowed: (i, s) => countPlaces(sizes[i] as number).includes(s) },
  );
})();

function twoClueQuiz(p: TwoClueProblem, index: number): Quiz {
  const left = twoClueCandidates(p);
  if (left.length === 0) throw new Error(`${p.guesses}: 남는 후보가 없다`);
  const counts = countOptions(left.length, TWO_CLUE_PLACES[index] as number);
  const [a, b] = p.answers.map(answerLabel) as [string, string];
  const [g1, g2] = p.guesses;
  return {
    kind: "quiz",
    question: `**${g1}**에 ${a}, **${g2}**에 ${subj(b)} 나왔어요. 남은 후보는 몇 개일까요?`,
    scene: { secret: left[0] as string, guesses: [...p.guesses] },
    options: counts.map((c) => `${c}개`),
    // 개수 보기는 작은 것부터(화면에서 차례를 깨지 않는다)
    ordered: true,
    answer: onlyIndex(
      counts.map((c) => c === left.length),
      `${g1}·${g2}`,
    ),
    explain: `${p.why} 남은 후보는 ${left.join("·")}, **${left.length}개**예요.`,
  };
}

export const TWO_CLUE_QUIZZES: readonly Quiz[] =
  TWO_CLUE_PROBLEMS.map(twoClueQuiz);

export const TWO_CLUE_EXPLAIN: Step = {
  kind: "explain",
  title: "답 두 개 겹쳐 읽기",
  body: [
    "답 하나만으로는 후보가 많이 남아요. **두 답을 함께** 보면 두 답에 모두 맞는 수만 남아요.",
    "123과 456처럼 두 질문에 **같은 숫자가 없으면**, 답마다 따로 읽고 남은 자리를 채워요. 두 질문 모두에 없던 7·8·9도 남은 자리에 들어갈 수 있어요.",
    "123과 145처럼 두 질문에 **같은 숫자가 있으면**, 그 숫자가 있는지와 자리부터 정해요. 같은 숫자는 두 답 모두에서 스트라이크나 볼로 세어져요. 그래서 한쪽 답으로 그 숫자를 정하면 다른 쪽 답에서 남은 숫자가 무엇인지도 알 수 있어요.",
  ],
};
