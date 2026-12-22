// 판 읽기 묶음 넷(reading.ts): 모든 판이 기본 규칙 점검(setupProblems)을 통과하고, 모든 퀴즈의 답이 엔진 판정 함수로 하나로 정해지는지 본다
// (docs/26 6절 「판 읽기」)
import {
  isOutpost,
  legalMoves,
  parseFen,
  setupProblems,
  squareAt,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { orderFlagFaults } from "@/tutorial/answer-slots";
import { neighborGuessFaults } from "@/tutorial/neighbor-answers-suite";

import { explainReading, READING_SETS, readingAnswers } from "./reading";

const quizzes = READING_SETS.flatMap((s) => s.quizzes);
const pages = READING_SETS.flatMap((s) =>
  s.pages.map((p) => ({ ...p, id: `${s.id} ${p.title}` })),
);

describe("판 읽기 묶음", () => {
  it("묶음마다 설명 3~6쪽, 퀴즈 8~12개다(퀸 대 폰 문제는 설명 3쪽·퀴즈 12)", () => {
    expect(
      READING_SETS.map((s) => [s.id, s.pages.length, s.quizzes.length]),
    ).toEqual([
      ["read-pawns", 6, 10],
      ["read-files", 4, 8],
      ["read-outposts", 4, 8],
      ["read-bishops", 5, 8],
      ["qp-judge", 3, 12],
      ["rp-judge", 3, 12],
      ["draw-defense", 5, 5],
    ]);
  });

  it("퀴즈 id는 겹치지 않고 묶음 id로 시작한다", () => {
    expect(new Set(quizzes.map((q) => q.id)).size).toBe(quizzes.length);
    for (const set of READING_SETS)
      expect(set.quizzes.filter((q) => !q.id.startsWith(`${set.id}-`))).toEqual(
        [],
      );
  });

  it.each([
    ...pages.map((p) => [p.id, p.fen] as const),
    ...quizzes.map((q) => [q.id, q.fen] as const),
  ])("%s: 기본 규칙 점검을 통과하는 판이다", (_, fen) => {
    expect(setupProblems(parseFen(fen))).toEqual([]);
  });

  it.each(quizzes.map((q) => [q.id, q] as const))(
    "%s: 답은 판정 함수가 고른 칸(보기)과 같다",
    (_, quiz) => {
      expect([...readingAnswers(quiz)].sort()).toEqual([...quiz.answer].sort());
      expect(quiz.answer.length).toBeGreaterThan(0);
    },
  );

  it("겹친 폰 말고는 답이 하나뿐이다", () => {
    expect(
      quizzes
        .filter((q) => q.ask.kind !== "doubled" && q.answer.length !== 1)
        .map((q) => q.id),
    ).toEqual([]);
  });

  it("보기 고르기는 답 보기가 보기 가운데 하나다", () => {
    for (const q of quizzes.filter((q) => q.options))
      expect(q.options?.filter((o) => q.answer.includes(o))).toHaveLength(1);
  });

  it("차례대로 놓인 수 보기는 ordered를 적었다(공용 정답 자리 점검 orderFlagFaults)", () => {
    expect(
      orderFlagFaults(
        "체스 판 읽기",
        quizzes.flatMap((q) =>
          q.options
            ? [
                {
                  options: q.options,
                  answer: q.options.findIndex((o) => q.answer.includes(o)),
                  ...(q.ordered === undefined ? {} : { ordered: q.ordered }),
                },
              ]
            : [],
        ),
      ),
    ).toEqual([]);
  });

  it.each(READING_SETS.map((s) => [s.id, s] as const))(
    "%s: 앞 문제의 정답 글(칸 이름)만 보고 찍는 풀이가 3분의 2를 넘게 맞히지 못한다",
    (_, set) => {
      expect(
        neighborGuessFaults(
          set.quizzes.map((q) => {
            const options = q.options ?? q.choices ?? [];
            return {
              options,
              answer: options.findIndex((o) => q.answer.includes(o)),
            };
          }),
        ),
      ).toEqual([]);
    },
  );

  it("기물을 옮길 칸을 고르는 퀴즈는 고를 칸이 모두 그 기물이 둘 수 있는 칸이다", () => {
    for (const q of quizzes.filter((q) => q.piece)) {
      const pos = parseFen(q.fen);
      const from = squareAt(q.piece ?? "");
      const reach = new Set(
        legalMoves(pos)
          .filter((m) => m.from === from)
          .map((m) => m.to),
      );
      expect(
        (q.choices ?? []).filter((c) => !reach.has(squareAt(c))),
        q.id,
      ).toEqual([]);
    }
  });

  it("전초기지 퀴즈는 위키백과 정의(4~7번째 줄)로 세어도 답이 같다", () => {
    for (const q of quizzes) {
      const ask = q.ask;
      if (ask.kind !== "outpost") continue;
      const board = parseFen(q.fen).board;
      expect(
        (q.choices ?? []).filter((c) =>
          isOutpost(board, squareAt(c), ask.side, 7),
        ),
        q.id,
      ).toEqual(q.answer);
    }
  });

  it.each(quizzes.map((q) => [q.id, q] as const))(
    "%s: 해설은 판에서 만든 문장이다",
    (_, quiz) => {
      const lines = explainReading(quiz);
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.every((l) => !l.includes("undefined"))).toBe(true);
    },
  );

  it("해설은 답 칸을 짚는다: 외톨이 폰 1번은 e4와 옆 세로줄을 말한다", () => {
    const quiz = quizzes.find((q) => q.id === "read-pawns-1");
    if (!quiz) throw new Error("퀴즈 없음");
    expect(explainReading(quiz)).toEqual([
      "백 e4 폰 옆 세로줄(d줄과 f줄)에 백 폰이 없어요. 그래서 외톨이 폰이에요.",
    ]);
  });

  it("나쁜 비숍 해설은 폰 수만 센다: 폰 사슬 밖에 꺼낸 슬라브의 f5 비숍도 길이 막혔다고 하지 않는다", () => {
    const quiz = quizzes.find((q) => q.id === "read-bishops-5");
    if (!quiz) throw new Error("퀴즈 없음");
    expect(explainReading(quiz)).toEqual([
      "흑 f5 비숍은 밝은 칸 비숍이에요. 비숍과 같은 색 칸에 가운데 흑 폰이 4개(c6·d5·e6·f7) 서 있어요. 둘 이상이라 나쁜 비숍으로 쳐요.",
    ]);
  });

  it("전초기지 해설은 지키는 폰과, 옆 세로줄마다 상대 폰이 노릴 수 없는 까닭을 판에서 말한다", () => {
    const quiz = quizzes.find((q) => q.id === "read-outposts-1");
    if (!quiz) throw new Error("퀴즈 없음");
    expect(explainReading(quiz)).toEqual([
      "d5는 백 쪽에서 센 5번째 가로줄이고, 백 c4·e4 폰이 지켜요.",
      "c줄에는 흑 폰이 없어요. 흑 e5 폰은 이 칸과 같은 가로줄이에요. 폰은 뒤로 갈 수 없으니, 앞으로도 이 칸을 노릴 흑 폰이 없어요.",
      "그래서 전초기지예요.",
    ]);
  });
});
