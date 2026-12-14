// @vitest-environment node
// 전술 더하기 둘째 묶음이 이름 붙인 개념 하나로만 풀리는지(고정 규칙 1절, `tactics-ideas-suite.ts`): 정답은 제 전술의 틀린 생각에
// 걸리고 다른 전술(데스페라도까지 여섯)의 틀린 생각에는 걸리지 않는다. 수 겉모습 지름길(빼기 두 번까지)은 묶음 문제의 3분의 2 넘게
// 맞히지 못한다.
import { legalMoves, moveToSan, type Position } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { STATIC_TACTIC_SET_IDS } from "./study-order";
import {
  moveProblem,
  OTHER_READINGS,
  STATIC_TACTICS,
  type StaticTactic,
  TACTIC_MISTAKES,
  worstMoveShortcut,
} from "./tactics-ideas-suite";

type TacticPuzzle = Extract<ChessPuzzle, { kind: "tactic" }>;

const setOf = (t: StaticTactic) =>
  (CHESS_PUZZLE_SETS.find((s) => s.id === t)?.puzzles ??
    []) as readonly TacticPuzzle[];

/** 문제 묶음이 있는 전술(고르기 도구 차례) */
const WITH_SET = STATIC_TACTIC_SET_IDS as readonly StaticTactic[];

/**
 * 문제 묶음이 없는 전술과 까닭(이름 붙은 예외, docs/26 6절 「전술 더하기 둘째 묶음」·docs/map.json `board-chess-study` next).
 * 고르기 도구(bench `tactics-select.strength.ts`)로 다시 셀 수 있다
 */
const NO_SET: Partial<Record<StaticTactic, string>> = {
  decoy:
    "판 약 210만 개에서 후보 9개, 넷만 골라도 「체크가 아닌 수 빼기」가 든 지름길이 3.33/4로 기준(2.67 미만)을 넘는다. 모양부터 짓는 판 17만 개에서는 주된 수순 기준을 끌어들이기 정의대로 고친 뒤에도 후보 0(정답이 처음 판보다 폰 둘 이상 나은 판이 10, 기물 셈까지 간 셋은 흑이 잡지 않고 비켜도 같은 만큼 잃는 체크 내주기)",
  xray: "판 약 210만 개에서 후보 14개, 넷만 골라도 「가장 비싼 기물을 잡는 수」가 4/4를 맞힌다. 모양부터 짓는 판은 주된 수순 기준을 엑스레이 정의대로 고친 뒤 후보 32개, 지름길로는 다섯까지 기준 안(3.00/5)이지만 32개 모두 틀린 생각이 정답에만 걸려 술어가 정답만 골라 내지 않음을 보일 판이 없다",
  battery:
    "판 약 210만 개에서 후보 1개, 모양부터 짓는 판 4만 4천 개에서도 후보 1개. 겹쳐 노려 얻을 기물은 피할 칸이 없어야 해 갇힌 기물의 틀린 생각과 겹치거나 흑 킹 앞에 묶인 기물뿐이다",
  desperado:
    "후보 282개 모두 정답이 「어차피 잡힐 기물이 가장 비싼 흑 기물을 잡는 수」라 「가장 비싼 기물을 잡는 수」 지름길이 모두 맞힌다. 갇힌 기물 묶음 소개에서 설명한다",
};

const rows = WITH_SET.flatMap((t) =>
  setOf(t).map((p) => [p.id, t, p] as const),
);

describe("전술 더하기 둘째 묶음: 개념 짝", () => {
  it("묶음마다 문제가 있고, 묶음 없는 전술은 이름 붙인 예외뿐이다", () => {
    expect(WITH_SET.map((t) => setOf(t).length > 0)).toEqual(
      WITH_SET.map(() => true),
    );
    expect(STATIC_TACTICS.filter((t) => !WITH_SET.includes(t))).toEqual(
      Object.keys(NO_SET),
    );
    for (const t of Object.keys(NO_SET) as StaticTactic[])
      expect(setOf(t)).toEqual([]);
  });

  it.each(rows)(
    "%s: 정답은 제 전술(%s)의 틀린 생각에 걸리고, 다른 다섯 전술의 틀린 생각에는 걸리지 않는다",
    (_id, tactic, p) => {
      const { position } = puzzleState(p);
      const move = solutionMove(p);
      const caught = STATIC_TACTICS.filter((t) =>
        TACTIC_MISTAKES[t].blind(position, move),
      );
      expect(caught).toEqual([tactic]);
    },
  );

  it.each(rows)(
    "%s: 정답은 전술 말고 다른 해석(7번째 가로줄 폰의 승급 위협·준비)으로 풀리는 수가 아니다",
    (_id, _tactic, p) => {
      const { position } = puzzleState(p);
      expect(OTHER_READINGS.promotion.blind(position, solutionMove(p))).toBe(
        false,
      );
    },
  );

  it.each(WITH_SET)(
    "%s의 틀린 생각은 정답만 골라 내는 술어가 아니다: 묶음 판들에서 정답 아닌 수에도 걸린다",
    (tactic) => {
      const others = setOf(tactic).flatMap((p) => {
        const pos: Position = puzzleState(p).position;
        return legalMoves(pos).filter(
          (m) =>
            moveToSan(pos, m) !== p.solution &&
            TACTIC_MISTAKES[tactic].blind(pos, m),
        );
      });
      expect(others.length).toBeGreaterThan(0);
    },
  );
});

describe("전술 더하기 둘째 묶음: 수 겉모습 지름길", () => {
  it.each(WITH_SET)(
    "%s: 가장 많이 맞히는 지름길도 묶음 문제의 3분의 2 넘게 맞히지 못한다",
    (tactic) => {
      const problems = setOf(tactic).map((p) =>
        moveProblem(puzzleState(p).position, solutionMove(p)),
      );
      const worst = worstMoveShortcut(problems);
      expect(
        guessMissesEnough(worst.hits, problems.length),
        `${worst.name} ${worst.hits}`,
      ).toBe(true);
    },
  );
});
