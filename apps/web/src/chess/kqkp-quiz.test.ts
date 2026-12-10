// 「퀸 대 폰: 이기나 비기나」 문제(kqkp-quiz.ts): 정답이 bench가 정확한 표로 센 값과 같은지, 문제가 이름 붙인 개념 하나로만
// 갈리는지(고정 규칙 1절), 보기 겉모습 지름길로는 3분의 2 넘게 맞히지 못하는지, 해설이 말하는 사실이 판에서 맞는지.
import {
  type QpState,
  qpFind,
  qpMoves,
  qpPlay,
  qpStart,
  type TbMove,
  tbInCheck,
} from "@game/chess-ai";
import { squareAt } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { groupFaultsOf } from "@/tutorial/answer-slots";
import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import {
  QP_CASES,
  type QpConcept,
  qpFile,
  qpKingNear,
  qpKingSteps,
  qpTargets,
} from "./kqkp-cases";
import CHECKED from "./kqkp-checked.json";
import {
  explainQp,
  QP_DRAW,
  QP_JUDGE_SET,
  QP_NEAR_FIGURE,
  QP_WIN,
  qpJudge,
} from "./kqkp-quiz";
import { readingAnswers } from "./reading";

const CONCEPTS: readonly QpConcept[] = ["pawn-file", "king-near"];
const exactOf = (id: string) => CHECKED.cases.find((c) => c.id === id)?.exact;

describe("정답", () => {
  it.each(QP_CASES.map((c) => [c.id, c] as const))(
    "%s: 단원 판정이 정확한 표의 결과와 같다(흑이 이기는 판은 없다)",
    (id, c) => {
      expect(exactOf(id)).toBe(qpJudge(c));
    },
  );

  it("화면 정답(보기 글)이 판정과 같다", () => {
    for (const q of QP_JUDGE_SET.quizzes) {
      const c = QP_CASES.find((x) => x.id === q.id);
      expect(readingAnswers(q), q.id).toEqual([
        c && qpJudge(c) === "win" ? QP_WIN : QP_DRAW,
      ]);
    }
  });
});

describe("개념 짝", () => {
  it.each(QP_CASES.map((c) => [c.id, c.concept, c] as const))(
    "%s(%s): 그 개념만 모르는 풀이는 틀리고, 다른 개념만 모르는 풀이는 맞힌다",
    (_, concept, c) => {
      const right = qpJudge(c);
      expect(qpJudge(c, concept)).not.toBe(right);
      for (const other of CONCEPTS.filter((k) => k !== concept))
        expect(qpJudge(c, other), other).toBe(right);
    },
  );

  it("개념마다 문제가 여섯이다", () => {
    expect(
      CONCEPTS.map((k) => QP_CASES.filter((c) => c.concept === k).length),
    ).toEqual([6, 6]);
  });
});

describe("지름길", () => {
  it("한 보기만 고르는 풀이(이김만·비김만)는 3분의 2 넘게 맞히지 못한다", () => {
    const wins = QP_CASES.filter((c) => qpJudge(c) === "win").length;
    const n = QP_CASES.length;
    expect(wins).toBeLessThan((n * 2) / 3);
    expect(n - wins).toBeLessThan((n * 2) / 3);
  });

  it("화면 보기 차례의 정답 자리·차례 지름길이 기준을 넘는다(공용 점검)", () => {
    const qs = QP_JUDGE_SET.quizzes;
    const g = {
      name: "퀸 대 폰",
      slots: qs.map((q) => (q.options ?? []).indexOf(q.answer[0] as string)),
      counts: qs.map((q) => (q.options ?? []).length),
      shown: qs.map((q) => [...(q.options ?? [])]),
    };
    expect(groupFaultsOf(g)).toEqual([]);
  });

  it.each(CONCEPTS)(
    "개념 「%s」 묶음 안에서도 이김만·비김만 고르는 풀이는 3분의 2 넘게 맞히지 못한다",
    (concept) => {
      const group = QP_CASES.filter((c) => c.concept === concept);
      for (const pick of ["win", "draw"] as const) {
        const hits = group.filter((c) => qpJudge(c) === pick).length;
        expect(
          guessMissesEnough(hits, group.length),
          `${pick} ${hits}/${group.length}`,
        ).toBe(true);
      }
    },
  );

  it.each([...CONCEPTS, "전체"])(
    "「%s」 묶음에서 내 킹과 폰의 킹 걸음 거리 문턱(그 안이면 이김) 풀이는 어느 문턱으로도 3분의 2 넘게 맞히지 못한다",
    (name) => {
      const group = QP_CASES.filter(
        (c) => name === "전체" || c.concept === name,
      );
      const best = Math.max(
        ...[0, 1, 2, 3, 4, 5, 6, 7].map(
          (t) =>
            group.filter(
              (c) =>
                (qpKingSteps(c.wk, c.p) <= t ? "win" : "draw") === qpJudge(c),
            ).length,
        ),
      );
      expect(
        guessMissesEnough(best, group.length),
        `${best}/${group.length}`,
      ).toBe(true);
    },
  );

  it("폰 세로줄 개념의 판은 내 킹이 모두 멀고, 내 킹 거리 개념의 판은 모두 비숍·룩 폰이다", () => {
    for (const c of QP_CASES)
      if (c.concept === "pawn-file") expect(qpKingNear(c), c.id).toBe(false);
      else expect(["bishop", "rook"]).toContain(qpFile(c.p));
  });
});

describe("설명 쪽 그림", () => {
  it("문제 판과 같은 그림이 없다", () => {
    const quizFens = new Set(QP_JUDGE_SET.quizzes.map((q) => q.fen));
    expect(QP_JUDGE_SET.pages.filter((p) => quizFens.has(p.fen))).toEqual([]);
  });

  it("「내 킹이 가까우면」 그림은 표와 규칙이 모든 내 킹 칸에서 같은 가족이고, 규칙으로 이긴다", () => {
    const f = QP_NEAR_FIGURE;
    const family = CHECKED.zone.find(
      (z) => z.family === `${f.p} ${f.bk} Q${f.q}`,
    );
    expect(family?.agree).toBe(family?.total);
    expect(qpKingNear(f)).toBe(true);
  });
});

describe("해설이 말하는 사실", () => {
  /** 흑 차례 판에서 흑이 둘 수가 없고 체크도 아닌가 */
  const stalemate = (st: QpState) =>
    qpMoves(st).length === 0 && !tbInCheck(st.m, st.s);

  it.each(["c2", "f2"])(
    "비숍 폰 %s: 흑 킹이 구석에 있을 때 퀸이 폰을 잡으면 스테일메이트다",
    (p) => {
      const corner = p === "c2" ? "a1" : "h1";
      const queen = p === "c2" ? "c8" : "f8";
      const st = qpStart("e6", queen, corner, p);
      const take = qpFind(st, st.s.a, st.s.b) as TbMove;
      expect(stalemate(qpPlay(st, take))).toBe(true);
    },
  );

  it.each([
    ["a2", "a1", "c2"],
    ["h2", "h1", "f2"],
  ])(
    "룩 폰 %s: 흑 킹이 구석 %s에 들어가면 퀸이 둘레 칸을 막는 수(%s)로 스테일메이트가 된다",
    (p, corner, to) => {
      const st = qpStart("e6", p === "a2" ? "c8" : "f8", corner, p);
      const block = qpFind(st, st.s.a, squareAt(to)) as TbMove;
      expect(block).not.toBeNull();
      expect(stalemate(qpPlay(st, block))).toBe(true);
    },
  );

  it("해설의 이기는 칸은 규칙 자료와 같고, 정답과 같은 결론을 말한다", () => {
    for (const c of QP_CASES) {
      const text = explainQp(c).join(" ");
      const t = qpTargets(c.p);
      if (t) for (const s of t.squares) expect(text, c.id).toContain(s);
      expect(
        text.endsWith(qpJudge(c) === "win" ? "이겨요." : "비겨요."),
        c.id,
      ).toBe(true);
    }
  });
});
