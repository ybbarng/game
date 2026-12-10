/*
 * 숫자야구 배우기의 「답 아홉 가지」·「답 두 개 겹쳐 읽기」(docs/60-curriculum-baseball.md 초급, 3절 차례 1).
 * 정답(나올 수 있는 답, 그 답과 맞는 수, 남은 후보 수·목록)은 손으로 쓰지 않고
 * 엔진 `isPossibleScore`·`score`·`candidatesFor`로 정한다. 손으로 쓴 것은 「답 아홉 가지」 보기와 셈하는 길(`why`)뿐이고
 * (개수 보기는 이름 붙은 틀린 셈 `MISCOUNT`로 엔진이 센다),
 * 시험(`tutorial-answers.test.ts`)이 엔진과 따로 다시 세어 맞춘다.
 */
import {
  allNumbers,
  type Clue,
  candidatesFor,
  isPossibleScore,
  PUZZLE_RULES,
  type Score,
  score,
} from "@game/baseball-engine";

import { copula, obj, ro, subj, topic } from "@/lib/josa";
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

/**
 * 두 질문이 숫자를 나눌 때 여섯, 함께 쓸 때 여섯. 답은 볼만(스트라이크 없음)·스트라이크만·섞임 둘씩.
 * 개수 보기는 이름 붙은 틀린 셈(`TWO_CLUE_MISCOUNTS`)에서만 나온다. 첫 답만·둘째 답만 읽은 셈은 늘 정답보다 커서, 두 질문이
 * 숫자를 함께 쓰고 두 질문에 없던 숫자가 남은 자리에 드는 문제(「질문에 나온 숫자로만 만듦」이 정답보다 작다)와
 * 스트라이크·볼을 바꿔 읽으면 후보가 줄어드는 문제를 섞어, 정답이 가장 작은 보기인 문제가 묶음의 3분의 2보다 적게 한다
 * (순위 지름길, 시험이 공용 `rankShortcutHits`로 본다)
 */
export const TWO_CLUE_PROBLEMS: readonly TwoClueProblem[] = [
  {
    guesses: ["123", "456"],
    answers: [S(0, 3), S(0, 0)],
    why: "123에 3B라 1·2·3이 모두 있지만, 셋 다 123에서 놓였던 자리에는 없어요. 456은 아웃이라 4·5·6은 없어요. 1을 첫째가 아닌 곳, 2를 둘째가 아닌 곳, 3을 셋째가 아닌 곳에 놓으면 231과 312예요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(0, 0), S(0, 3)],
    why: "123은 아웃이라 1·2·3은 없어요. 456에 3B라 4·5·6이 모두 있지만, 셋 다 456에서 놓였던 자리에는 없어요. 4를 첫째가 아닌 곳, 5를 둘째가 아닌 곳, 6을 셋째가 아닌 곳에 놓으면 564와 645예요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(1, 0), S(2, 0)],
    why: "456에 2S라 4·5·6 가운데 둘이 제자리이고 하나는 없어요. 123에 1S라 1·2·3 가운데 하나가 제자리인데, 4·5·6이 두 자리를 차지했으니 남은 한 자리예요. 그 자리에는 123에서 같은 자리에 있던 숫자가 들어가요. 첫째 자리면 1, 둘째 자리면 2, 셋째 자리면 3이에요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(2, 0), S(0, 0)],
    why: "123에 2S라 1·2·3 가운데 둘이 제자리이고 하나는 없어요. 456은 아웃이라 남은 한 자리에는 두 질문에 없던 7·8·9 가운데 하나가 들어가요. 1·2·3 가운데 어느 둘이 제자리인지 세 가지이고, 그때마다 7·8·9 세 가지를 놓을 수 있어요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(1, 1), S(1, 0)],
    why: "456에 1S라 4·5·6 가운데 하나가 제자리이고, 어느 숫자인지 세 가지예요. 예를 들어 6이 셋째 자리면, 첫째·둘째 자리에 1·2·3 가운데 둘이 들어가요. 123의 1S 1B대로 하나는 제자리, 하나는 다른 자리예요. 첫째에 1을 두면 둘째에는 3이 와요. 2가 오면 2S가 되기 때문이에요. 둘째에 2를 두면 같은 까닭으로 첫째에는 3이 와요. 그래서 두 가지이고, 4·5·6 세 경우마다 두 가지씩이에요.",
  },
  {
    guesses: ["123", "456"],
    answers: [S(0, 2), S(1, 0)],
    why: "456에 1S라 4·5·6 가운데 하나가 제자리이고, 어느 숫자인지 세 가지예요. 123에 2B라 남은 두 자리에는 1·2·3 가운데 둘이 123과 다른 자리로 들어가요. 예를 들어 6이 셋째 자리면 첫째 자리에 1이, 둘째 자리에 2가 올 수 없어서 첫째·둘째에 2·1, 2·3, 3·1을 놓는 세 가지예요. 4·5·6 세 경우마다 세 가지씩이에요.",
  },
  {
    guesses: ["123", "415"],
    answers: [S(0, 3), S(0, 1)],
    why: "123에 3B라 1·2·3이 모두 있지만, 셋 다 123에서 놓였던 자리에는 없어요. 이렇게 놓는 방법은 231과 312예요. 415에서 1은 둘째 자리라, 1이 둘째 자리에 있으면 415에 1S가 나와요. 답이 1B이니 1이 둘째인 312는 빠져요.",
  },
  {
    guesses: ["123", "314"],
    answers: [S(0, 2), S(0, 2)],
    why: "두 질문에 함께 있는 1과 3이 비밀 수에 있는지로 세 갈래예요. ① 1과 3이 모두 있으면, 두 답의 2B가 1·3이라 2와 4는 없어요. 3은 314에서 첫째, 123에서 셋째 자리였으니 둘째 자리예요. 1은 123에서 첫째, 314에서 둘째 자리였으니 셋째 자리예요. 첫째 자리에는 두 질문에 없던 5~9가 들어가요. ② 1과 3이 모두 없으면 123에서 2 하나만 남아 2B가 될 수 없어요. ③ 1과 3 가운데 하나만 있으면, 123의 2B를 채우는 2와 314의 2B를 채우는 4가 함께 있어요. 그 하나가 1이면 1은 첫째·둘째가 아니니 셋째, 4는 셋째가 아니니 둘째, 2는 남은 첫째라 241이에요. 3이면 3은 첫째·셋째가 아니니 둘째, 4는 셋째가 아니니 첫째, 2는 남은 셋째라 432예요.",
  },
  {
    guesses: ["123", "415"],
    answers: [S(2, 0), S(1, 0)],
    why: "123에 2S라 1·2·3 가운데 둘이 제자리예요. 1이 있다면 123의 스트라이크이니 첫째 자리인데, 415에서 1은 둘째 자리라 415에 볼이 나와야 해요. 볼이 없으니 1은 없어요. 그러면 2·3이 제자리이고, 415의 1S는 첫째 자리 4예요.",
  },
  {
    guesses: ["123", "415"],
    answers: [S(2, 0), S(0, 0)],
    why: "415가 아웃이라 1·4·5는 없어요. 그러면 123의 2S는 2와 3이 제자리라는 뜻이고, 첫째 자리에는 두 질문에 없던 6~9가 들어가요.",
  },
  {
    guesses: ["123", "145"],
    answers: [S(1, 0), S(1, 1)],
    why: "두 질문에 함께 있는 1이 비밀 수에 있는지로 두 갈래예요. ① 1이 있다면 첫째 자리예요. 다른 자리면 123에 볼이 나와야 하는데 볼이 없어요. 그러면 두 질문의 1S가 모두 1이라 2·3은 없고, 145의 1B는 4나 5 하나가 145와 다른 자리에 있다는 뜻이에요. 첫째는 1이 차지했으니 4라면 셋째, 5라면 둘째 자리이고, 남은 자리에는 두 질문에 없던 6~9가 들어가요. ② 1이 없으면 145의 1S 1B를 채우려고 4와 5가 모두 있어야 하고, 123의 1S는 둘째 자리 2나 셋째 자리 3이에요. 2가 둘째면 4·5는 첫째·셋째에 하나는 제자리, 하나는 다른 자리로 들어가요. 5가 셋째, 4가 첫째예요. 거꾸로 놓으면 둘 다 다른 자리라 2B가 돼요. 3이 셋째면 같은 까닭으로 4가 둘째, 5가 첫째예요. 그래서 425와 543이에요.",
  },
  {
    guesses: ["123", "314"],
    answers: [S(0, 2), S(2, 0)],
    why: "314에 2S라 3·1·4 가운데 둘이 제자리이고, 어느 둘인지로 세 갈래예요. ① 3이 첫째, 1이 둘째면 123에서도 두 숫자가 다른 자리라 2B가 맞아요. 셋째 자리에 4가 오면 3S, 2가 오면 123에 3B라 두 질문에 없던 5~9가 들어가요. ② 1이 둘째, 4가 셋째면 123의 2B를 채우려고 2가 첫째 자리에 와요. ③ 3이 첫째, 4가 셋째면 둘째 자리에 1이 오면 3S, 2가 오면 123의 스트라이크, 5~9가 오면 123에서 3만 볼이라 1B가 되니 안 돼요.",
  },
];

const clueOf = (guess: string, answer: Score): Clue => ({ guess, ...answer });

/** 이 문제의 남은 후보(엔진 `candidatesFor`) */
export function twoClueCandidates(p: TwoClueProblem): string[] {
  return candidatesFor(RULES, [
    clueOf(p.guesses[0], p.answers[0]),
    clueOf(p.guesses[1], p.answers[1]),
  ]);
}

/* ── 개수 보기: 이름 붙은 틀린 셈 ── */

/** 틀린 셈 하나: 이름, 그 셈으로 센 개수, 그 셈이 무엇을 빠뜨렸는지(풀이 글) */
export interface Miscount {
  name: string;
  count: number;
  note: string;
}

/** 개수 보기: 작은 차례의 값, 정답 번호, 보기마다 그 값을 내는 틀린 셈 이름(정답은 빈 목록) */
export interface CountChoices {
  values: number[];
  answer: number;
  names: string[][];
  notes: string[][];
}

/**
 * 개수 보기는 정답과 틀린 셈 값만 작은 차례로 둔다. 값을 지어 채우지 않는다(고정 규칙 1절).
 * 0개는 두지 않는다: 두 답은 실제 비밀 수에서 나왔으니 남은 후보가 없을 수 없고, 0개 보기는 개념 없이도 지워진다.
 * 정답과 같은 값의 틀린 셈은 그 문제에서 틀린 셈이 아니니 뺀다
 */
export function countChoices(
  right: number,
  wrong: readonly Miscount[],
): CountChoices {
  const kept = wrong.filter((w) => w.count > 0 && w.count !== right);
  const values = [...new Set([right, ...kept.map((w) => w.count)])].sort(
    (a, b) => a - b,
  );
  if (values.length < 2) throw new Error(`${right}개: 틀린 셈 보기가 없다`);
  const of = (v: number) => kept.filter((w) => w.count === v);
  return {
    values,
    answer: values.indexOf(right),
    names: values.map((v) => of(v).map((w) => w.name)),
    notes: values.map((v) => of(v).map((w) => w.note)),
  };
}

/** 스트라이크와 볼을 바꾼 답 */
const swapped = ({ strikes, balls }: Score): Score => ({
  strikes: balls,
  balls: strikes,
});

/** 두 질문 어디에도 없는 숫자(「5·6·7·8·9」) */
function unaskedDigits(guesses: readonly string[]): string {
  const asked = new Set(guesses.join(""));
  return "123456789"
    .split("")
    .filter((d) => !asked.has(d))
    .join("·");
}

/** 틀린 셈 이름(시험이 이 이름으로 따로 센다) */
export const MISCOUNT = {
  firstOnly: "첫 답만 읽음",
  secondOnly: "둘째 답만 읽음",
  swapped: "스트라이크·볼을 바꿔 읽음",
  askedOnly: "질문에 없던 숫자를 넣지 않음",
  withoutLast: "마지막 답을 읽지 않음",
} as const;

/** 읽지 않은 답이 지웠을 수: 아웃이면 「4·5·6이 든 수」, 아니면 「456에서 2S가 나오지 않는 수」 */
function unreadNote({ guess, strikes, balls }: Clue): string {
  const what =
    strikes === 0 && balls === 0
      ? `${subj(joinDigits(guess))} 든 수`
      : `${guess}에서 ${subj(answerLabel({ strikes, balls }))} 나오지 않는 수`;
  return `${obj(what)} 빼지 않았어요.`;
}

/** 스트라이크·볼을 바꿔 읽은 셈의 풀이: 「스트라이크와 볼을 바꿔 읽고 센 값이에요. 123의 3B를 3S로 읽었어요.」 */
function swappedNote(clues: readonly Clue[]): string {
  const read = clues
    .filter((c) => c.strikes !== c.balls)
    .map(
      (c) =>
        `${c.guess}의 ${obj(answerLabel(c))} ${ro(answerLabel(swapped(c)))}`,
    )
    .join(", ");
  return `스트라이크와 볼을 바꿔 읽고 센 값이에요. ${read} 읽었어요.`;
}

/** 두 답 겹쳐 읽기의 틀린 셈 넷(엔진 `candidatesFor`로 센다) */
export function twoClueMiscounts(p: TwoClueProblem): Miscount[] {
  const [g1, g2] = p.guesses;
  const [a1, a2] = p.answers;
  const left = twoClueCandidates(p);
  const asked = new Set(g1 + g2);
  const c1 = clueOf(g1, a1);
  const c2 = clueOf(g2, a2);
  return [
    {
      name: MISCOUNT.firstOnly,
      count: candidatesFor(RULES, [c1]).length,
      note: `첫 답만 읽고 센 값이에요. ${unreadNote(c2)}`,
    },
    {
      name: MISCOUNT.secondOnly,
      count: candidatesFor(RULES, [c2]).length,
      note: `둘째 답만 읽고 센 값이에요. ${unreadNote(c1)}`,
    },
    {
      name: MISCOUNT.swapped,
      count: candidatesFor(RULES, [
        clueOf(g1, swapped(a1)),
        clueOf(g2, swapped(a2)),
      ]).length,
      note: swappedNote([c1, c2]),
    },
    {
      name: MISCOUNT.askedOnly,
      count: left.filter((n) => [...n].every((d) => asked.has(d))).length,
      note: `두 질문에 나온 숫자로만 만들어 센 값이에요. 두 질문에 없던 ${unaskedDigits(p.guesses)}도 남은 자리에 들어갈 수 있어요.`,
    },
  ];
}

/**
 * 해설 끝에 붙이는 틀린 보기 풀이: 「**120개**는 첫 답만 읽고 센 값이에요. …」. 두 셈이 같은 값을 내면 그 값마다 따로 쓴다
 */
export function miscountNotes(c: CountChoices): string {
  return c.values
    .flatMap((v, i) =>
      i === c.answer
        ? []
        : (c.notes[i] as string[]).map((n) => `${topic(`**${v}개**`)} ${n}`),
    )
    .join(" ");
}

/**
 * 그림 장면(비밀 수와 물은 수들)의 남은 후보와 개수 보기. 틀린 셈은 마지막 답을 읽지 않은 셈과 모든 답의 스트라이크·볼을
 * 바꿔 읽은 셈이다(입문 「후보 좁히기」의 남은 후보 퀴즈)
 */
export function sceneCount(
  secret: string,
  guesses: readonly string[],
): { left: string[]; choices: CountChoices } {
  const clues = guesses.map((g) => clueOf(g, score(secret, g)));
  const left = candidatesFor(RULES, clues);
  const last = clues[clues.length - 1] as Clue;
  return {
    left,
    choices: countChoices(left.length, [
      {
        name: MISCOUNT.withoutLast,
        count: candidatesFor(RULES, clues.slice(0, -1)).length,
        note: `마지막 답을 읽지 않고 센 값이에요. ${unreadNote(last)}`,
      },
      {
        name: MISCOUNT.swapped,
        count: candidatesFor(
          RULES,
          clues.map((c) => clueOf(c.guess, swapped(c))),
        ).length,
        note: swappedNote(clues),
      },
    ]),
  };
}

/** 문제마다 개수 보기 */
export const TWO_CLUE_CHOICES: readonly CountChoices[] = TWO_CLUE_PROBLEMS.map(
  (p) => countChoices(twoClueCandidates(p).length, twoClueMiscounts(p)),
);

function twoClueQuiz(p: TwoClueProblem, index: number): Quiz {
  const left = twoClueCandidates(p);
  if (left.length === 0) throw new Error(`${p.guesses}: 남는 후보가 없다`);
  const choices = TWO_CLUE_CHOICES[index] as CountChoices;
  const [a, b] = p.answers.map(answerLabel) as [string, string];
  const [g1, g2] = p.guesses;
  return {
    kind: "quiz",
    question: `**${g1}**에 ${a}, **${g2}**에 ${subj(b)} 나왔어요. 남은 후보는 몇 개일까요?`,
    scene: { secret: left[0] as string, guesses: [...p.guesses] },
    options: choices.values.map((c) => `${c}개`),
    // 개수 보기는 작은 것부터(화면에서 차례를 깨지 않는다)
    ordered: true,
    answer: onlyIndex(
      choices.values.map((c) => c === left.length),
      `${g1}·${g2}`,
    ),
    explain: `${p.why} 남은 후보는 ${left.join("·")}, **${left.length}개**예요. ${miscountNotes(choices)}`,
  };
}

export const TWO_CLUE_QUIZZES: readonly Quiz[] =
  TWO_CLUE_PROBLEMS.map(twoClueQuiz);

export const TWO_CLUE_EXPLAIN: Step = {
  kind: "explain",
  title: "답 두 개 겹쳐 읽기",
  body: [
    "답 하나만으로는 후보가 많이 남아요. **두 답을 함께** 보면 두 답에 모두 맞는 수만 남아요.",
    "123과 456처럼 두 질문에 **같은 숫자가 없으면**, 답마다 따로 읽고 남은 자리를 채워요. 두 답에서 찾은 숫자가 셋보다 적으면, 두 질문 모두에 없던 7·8·9가 남은 자리에 들어가요.",
    "123과 145처럼 두 질문에 **같은 숫자가 있으면**, 그 숫자가 있는지와 자리부터 정해요. 같은 숫자가 비밀 수에 있으면 두 답 모두에서 스트라이크나 볼로 세어져요. 예를 들어 1이 첫째 자리에 있으면 123과 145 모두에서 스트라이크 하나는 1이에요. 그러면 두 답에서 1을 빼고 나머지 숫자를 읽어요.",
  ],
};
