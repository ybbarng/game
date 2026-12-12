// 「답 아홉 가지」·「답 두 개 겹쳐 읽기」(docs/60-curriculum-baseball.md 3절 차례 1).
// 정답과 해설의 사실(답 이름, 그 답과 맞는 수, 남은 후보 수·목록)을 엔진과 따로 세고,
// 퀴즈를 모으면 답 아홉 꼴과 두 질문의 경우(숫자를 나눔·함께 씀 × 볼만·스트라이크만·섞임)를 빠짐없이 덮는지 본다.
import { describe, expect, it } from "vitest";

import {
  guessMissesEnough,
  rankShortcutHits,
} from "@/tutorial/option-shortcuts";

import { BASEBALL_LESSONS } from "./tutorial";
import {
  MISCOUNT,
  NINE_EXPLAIN,
  NINE_GUESS,
  NINE_QUIZZES,
  TWO_CLUE_CHOICES,
  TWO_CLUE_EXPLAIN,
  TWO_CLUE_PROBLEMS,
  TWO_CLUE_QUIZZES,
} from "./tutorial-answers";

// ── 엔진과 따로 세는 판정 ──
/** 1~9 가운데 서로 다른 세 숫자로 된 모든 수 */
const ALL: string[] = [];
for (let a = 1; a <= 9; a++)
  for (let b = 1; b <= 9; b++)
    for (let c = 1; c <= 9; c++)
      if (a !== b && b !== c && a !== c) ALL.push(`${a}${b}${c}`);

/** 비밀 수 `secret`에 `guess`를 물으면 나오는 답 이름 */
function answerOf(secret: string, guess: string): string {
  let s = 0;
  let b = 0;
  [...guess].forEach((ch, i) => {
    if (secret[i] === ch) s++;
    else if (secret.includes(ch)) b++;
  });
  if (s === 0 && b === 0) return "아웃";
  return [s ? `${s}S` : "", b ? `${b}B` : ""].filter(Boolean).join(" ");
}

const matching = (clues: [string, string][]) =>
  ALL.filter((n) => clues.every(([g, a]) => answerOf(n, g) === a));

const plain = (text: string) => text.replaceAll("**", "");

/** 답 이름에서 스트라이크·볼 수: 「1S 2B」 → [1, 2] */
function scoreOf(label: string): [number, number] {
  if (label === "아웃") return [0, 0];
  return [
    Number(/(\d)S/.exec(label)?.[1] ?? 0),
    Number(/(\d)B/.exec(label)?.[1] ?? 0),
  ];
}
const labelOf = ([s, b]: [number, number]) =>
  s === 0 && b === 0
    ? "아웃"
    : [s ? `${s}S` : "", b ? `${b}B` : ""].filter(Boolean).join(" ");

/** 틀린 셈마다 엔진과 따로 센 개수(이름은 화면에 쓰는 이름과 같다) */
function miscountsOf(clues: [string, string][]): Record<string, number> {
  const [[g1, a1], [g2, a2]] = clues as [[string, string], [string, string]];
  const swap = (a: string) => {
    const [s, b] = scoreOf(a);
    return labelOf([b, s]);
  };
  const asked = new Set(g1 + g2);
  return {
    [MISCOUNT.firstOnly]: matching([[g1, a1]]).length,
    [MISCOUNT.secondOnly]: matching([[g2, a2]]).length,
    [MISCOUNT.swapped]: matching([
      [g1, swap(a1)],
      [g2, swap(a2)],
    ]).length,
    [MISCOUNT.askedOnly]: matching(clues).filter((n) =>
      [...n].every((d) => asked.has(d)),
    ).length,
  };
}

/** 틀린 셈마다 해설이 그 보기 뒤에 쓰는 첫 말 */
const NOTE_START: Record<string, string> = {
  [MISCOUNT.firstOnly]: "첫 답만 읽고 센 값이에요.",
  [MISCOUNT.secondOnly]: "둘째 답만 읽고 센 값이에요.",
  [MISCOUNT.swapped]: "스트라이크와 볼을 바꿔 읽고 센 값이에요.",
  [MISCOUNT.askedOnly]: "두 질문에 나온 숫자로만 만들어 센 값이에요.",
};

/** 1절 첫 질문 표(문서 값을 옮겨 둔 것) */
const FIRST_GUESS_TABLE: Record<string, number> = {
  아웃: 120,
  "1B": 180,
  "2B": 54,
  "3B": 2,
  "1S": 90,
  "1S 1B": 36,
  "1S 2B": 3,
  "2S": 18,
  "3S": 1,
};

describe("답 아홉 가지", () => {
  const labels = NINE_QUIZZES.map(
    (q) => q.quiz.question.match(/\*\*([^*]+)\*\*[이가] 나왔어요/)?.[1],
  );

  it("한 번 물어 나올 수 있는 답은 모든 비밀 수를 따라가 센 아홉 꼴이고, 퀴즈가 꼴마다 하나씩 다룬다", () => {
    const seen = new Set(ALL.map((n) => answerOf(n, NINE_GUESS)));
    expect(seen.size).toBe(9);
    expect(seen.has("2S 1B")).toBe(false);
    expect(new Set(labels)).toEqual(seen);
    expect(labels).toHaveLength(9);
  });

  it("퀴즈 보기를 모으면 답 아홉 꼴을 빠짐없이 덮는다", () => {
    const optionAnswers = new Set(
      NINE_QUIZZES.flatMap((q) =>
        q.quiz.options.map((o) => answerOf(o, NINE_GUESS)),
      ),
    );
    expect(optionAnswers).toEqual(new Set(Object.keys(FIRST_GUESS_TABLE)));
  });

  it("설명은 아홉 꼴을 모두 들고, 나올 수 없는 답은 2S 1B 하나다", () => {
    const body = plain(
      NINE_EXPLAIN.kind === "explain" ? NINE_EXPLAIN.body.join(" ") : "",
    );
    expect(body).toContain("9가지예요: 아웃·1B·2B·3B·1S·1S 1B·1S 2B·2S·3S.");
    expect(body).toContain("2S 1B는 나오지 않아요.");
  });

  it.each(NINE_QUIZZES.map((q, i) => [labels[i], q] as const))(
    "%s: 정답 보기 하나만 그 답이 나오고, 해설의 다른 보기 답과 맞는 수의 개수가 따로 센 값과 같다",
    (label, { quiz, matching: engineMatching }) => {
      const flags = quiz.options.map((o) => answerOf(o, NINE_GUESS) === label);
      expect(flags.filter(Boolean)).toHaveLength(1);
      expect(quiz.answer).toBe(flags.indexOf(true));
      const explain = plain(quiz.explain);
      for (const [i, o] of quiz.options.entries())
        if (i !== quiz.answer)
          expect(explain).toMatch(
            new RegExp(`${o}[이가] ${answerOf(o, NINE_GUESS)}[,이예]`),
          );
      const count = matching([[NINE_GUESS, label as string]]).length;
      expect(count).toBe(FIRST_GUESS_TABLE[label as string]);
      expect(engineMatching).toHaveLength(count);
      expect(explain).toContain(`504개 가운데 ${count}개예요.`);
    },
  );

  it("장면 그림은 정답 수를 비밀로 두어 묻는 수에 그 답이 보인다(3S는 판이 끝나 그림 없음)", () => {
    for (const [i, { quiz }] of NINE_QUIZZES.entries()) {
      if (labels[i] === "3S") {
        expect(quiz.scene).toBeUndefined();
        continue;
      }
      expect(quiz.scene?.guesses).toEqual([NINE_GUESS]);
      expect(quiz.scene?.secret).toBe(quiz.options[quiz.answer]);
    }
  });
});

describe("답 두 개 겹쳐 읽기", () => {
  const cases = TWO_CLUE_PROBLEMS.map((p, i) => {
    const quiz = TWO_CLUE_QUIZZES[i];
    if (quiz?.kind !== "quiz") throw new Error("퀴즈가 없다");
    const [g1, g2] = p.guesses;
    const m = plain(quiz.question).match(
      /^(\d{3})에 (.+), (\d{3})에 (.+)[이가] 나왔어요\./,
    );
    if (!m) throw new Error(`질문 꼴: ${quiz.question}`);
    expect([m[1], m[3]]).toEqual([g1, g2]);
    return {
      quiz,
      clues: [
        [g1, m[2]],
        [g2, m[4]],
      ] as [string, string][],
    };
  });

  it("문제는 열둘이다", () => {
    expect(cases).toHaveLength(12);
  });

  it.each(cases.map((c) => [plain(c.quiz.question), c] as const))(
    "%s 정답 개수와 해설의 후보 목록이 따로 센 값과 같다",
    (_q, { quiz, clues }) => {
      const left = matching(clues);
      expect(left.length).toBeGreaterThan(0);
      expect(quiz.options[quiz.answer]).toBe(`${left.length}개`);
      expect(quiz.options.filter((o) => o === `${left.length}개`)).toHaveLength(
        1,
      );
      const explain = plain(quiz.explain);
      expect(explain).toContain(
        `남은 후보는 ${left.join("·")}, ${left.length}개예요.`,
      );
      // 셈하는 길에 쓴 세 자리 수는 묻는 수, 남는 후보, 또는 첫째 답만 읽은 중간 후보다(「120개」 같은 개수 보기는 빼고)
      const named = explain.match(/(?<!\d)\d{3}(?![\d개])/g) ?? [];
      const guesses = clues.map(([g]) => g);
      const [[g1, a1]] = clues as [[string, string]];
      for (const n of named)
        if (!guesses.includes(n) && !left.includes(n))
          expect(answerOf(n, g1), `${n}: 첫째 답과 맞지 않는다`).toBe(a1);
      expect(left).toContain(quiz.scene?.secret);
      expect(quiz.scene?.guesses).toEqual(clues.map(([g]) => g));
    },
  );

  it("두 질문이 숫자를 나눌 때·함께 쓸 때마다 볼만(스트라이크 없음)·스트라이크만·섞인 답이 둘씩 있다", () => {
    const cells = new Map<string, number>();
    for (const { clues } of cases) {
      const [[g1], [g2]] = clues as [[string, string], [string, string]];
      const shared = [...g1].some((d) => g2.includes(d)) ? "함께" : "나눔";
      const text = clues.map(([, a]) => a).join(" ");
      const strikes = /\dS/.test(text);
      const balls = /\dB/.test(text);
      const kind =
        strikes && balls ? "섞임" : strikes ? "스트라이크만" : "볼만";
      const key = `${shared}/${kind}`;
      cells.set(key, (cells.get(key) ?? 0) + 1);
    }
    expect(Object.fromEntries(cells)).toEqual({
      "나눔/볼만": 2,
      "나눔/스트라이크만": 2,
      "나눔/섞임": 2,
      "함께/볼만": 2,
      "함께/스트라이크만": 2,
      "함께/섞임": 2,
    });
  });

  it("함께 쓰는 질문은 같은 자리에 같은 숫자(123·145)와 다른 자리에 같은 숫자(123·314·415)를 모두 다룬다", () => {
    const shapes = new Set<string>();
    for (const {
      guesses: [g1, g2],
    } of TWO_CLUE_PROBLEMS)
      for (const [i, d] of [...g1].entries()) {
        const j = g2.indexOf(d);
        if (j >= 0) shapes.add(i === j ? "같은 자리" : "다른 자리");
      }
    expect(shapes).toEqual(new Set(["같은 자리", "다른 자리"]));
  });

  it.each(cases.map((c) => [plain(c.quiz.question), c] as const))(
    "%s 개수 보기는 정답과 이름 붙은 틀린 셈 값뿐이고, 틀린 보기마다 그 셈 이름이 붙는다",
    (_q, { quiz, clues }) => {
      const i = cases.findIndex((c) => c.quiz === quiz);
      const right = matching(clues).length;
      const wrong = miscountsOf(clues);
      const expected = [
        ...new Set([
          right,
          ...Object.values(wrong).filter((v) => v > 0 && v !== right),
        ]),
      ].sort((a, b) => a - b);
      expect(quiz.options).toEqual(expected.map((v) => `${v}개`));
      expect(quiz.ordered).toBe(true);
      const choices = TWO_CLUE_CHOICES[i];
      expect(choices?.values).toEqual(expected);
      expected.forEach((v, k) => {
        const names = choices?.names[k] ?? [];
        if (v === right) {
          expect(names).toEqual([]);
          return;
        }
        expect(names.length, `${v}개에 이름이 없다`).toBeGreaterThan(0);
        for (const name of names) expect(wrong[name]).toBe(v);
      });
    },
  );

  it.each(cases.map((c) => [plain(c.quiz.question), c] as const))(
    "%s 해설은 틀린 보기마다 그 셈이 무엇을 빠뜨렸는지 말한다",
    (_q, { quiz, clues }) => {
      const right = matching(clues).length;
      const wrong = miscountsOf(clues);
      const explain = plain(quiz.explain);
      for (const [name, v] of Object.entries(wrong))
        if (v > 0 && v !== right)
          expect(explain).toContain(`${v}개는 ${NOTE_START[name]}`);
    },
  );

  it("「질문에 없던 숫자를 넣지 않음」이 정답보다 작은 보기로 나오는 문제가 셋 있다", () => {
    const smaller = cases.filter(({ clues }) => {
      const v = miscountsOf(clues)[MISCOUNT.askedOnly] as number;
      return v > 0 && v < matching(clues).length;
    });
    expect(smaller.map((c) => c.clues.map(([g]) => g).join("·"))).toEqual([
      "123·314",
      "123·145",
      "123·314",
    ]);
  });

  it("순위 지름길(가장 작은·큰 값, 가운데, k번째)은 어느 것도 문제의 3분의 2 넘게 맞히지 못한다", () => {
    const hits = rankShortcutHits(
      cases.map(({ quiz }) => ({
        rank: quiz.answer,
        count: quiz.options.length,
      })),
    );
    expect(
      hits
        .filter((h) => !guessMissesEnough(h.hits, h.total))
        .map((h) => h.name),
    ).toEqual([]);
    expect(Object.fromEntries(hits.map((h) => [h.name, h.hits]))).toMatchObject(
      { "가장 작은 값": 6, "둘째로 작은 값": 6 },
    );
  });

  it("설명은 두 질문이 숫자를 나눌 때와 함께 쓸 때를 모두 다룬다", () => {
    const body =
      TWO_CLUE_EXPLAIN.kind === "explain"
        ? TWO_CLUE_EXPLAIN.body.join(" ")
        : "";
    expect(body).toContain("같은 숫자가 없으면");
    expect(body).toContain("같은 숫자가 있으면");
  });
});

describe("후보 좁히기 그림의 남은 후보 퀴즈", () => {
  const quiz = BASEBALL_LESSONS.find((l) => l.id === "narrow")?.steps.find(
    (s) =>
      s.kind === "quiz" &&
      s.question === "그림의 답으로 남는 후보는 몇 개일까요?",
  );
  if (quiz?.kind !== "quiz") throw new Error("퀴즈가 없다");
  const guesses = quiz.scene?.guesses ?? [];
  const secret = quiz.scene?.secret ?? "";
  const clues = guesses.map(
    (g) => [g, answerOf(secret, g)] as [string, string],
  );

  it("개수 보기는 정답, 마지막 답을 읽지 않은 셈, 스트라이크·볼을 바꿔 읽은 셈뿐이다", () => {
    const right = matching(clues).length;
    const withoutLast = matching(clues.slice(0, -1)).length;
    const swappedAll = matching(
      clues.map(([g, a]) => {
        const [s, b] = scoreOf(a);
        return [g, labelOf([b, s])] as [string, string];
      }),
    ).length;
    expect([right, withoutLast, swappedAll]).toEqual([2, 6, 1]);
    expect(quiz.options).toEqual(["1개", "2개", "6개"]);
    expect(quiz.options[quiz.answer]).toBe("2개");
    const explain = plain(quiz.explain);
    expect(explain).toContain(
      "6개는 마지막 답을 읽지 않고 센 값이에요. 638에서 3B가 나오지 않는 수를 빼지 않았어요.",
    );
    expect(explain).toContain(
      "1개는 스트라이크와 볼을 바꿔 읽고 센 값이에요. 638의 3B를 3S로 읽었어요.",
    );
  });
});

describe("넣은 자리", () => {
  it("답 아홉 가지는 「아웃으로 숫자 지우기」 미션 뒤(그 뒤에 「0을 쓰는 판과 네 자리」), 겹쳐 읽기는 「후보 좁히기」 셋째 단계부터 있다", () => {
    const out = BASEBALL_LESSONS.find((l) => l.id === "out")?.steps ?? [];
    const narrow = BASEBALL_LESSONS.find((l) => l.id === "narrow")?.steps ?? [];
    const nine = out.indexOf(NINE_EXPLAIN);
    expect(out.slice(nine, nine + 10)).toEqual([
      NINE_EXPLAIN,
      ...NINE_QUIZZES.map((q) => q.quiz),
    ]);
    expect(nine).toBe(3);
    const two = narrow.indexOf(TWO_CLUE_EXPLAIN);
    expect(narrow.slice(two, two + 13)).toEqual([
      TWO_CLUE_EXPLAIN,
      ...TWO_CLUE_QUIZZES,
    ]);
    expect(two).toBe(3);
  });
});
