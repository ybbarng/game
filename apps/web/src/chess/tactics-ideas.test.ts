// @vitest-environment node
// 전술 더하기 둘째 묶음이 이름 붙인 개념 하나로만 풀리는지(고정 규칙 1절, `tactics-ideas-suite.ts`): 정답은 제 전술의 틀린 생각에
// 걸리고 다른 전술(데스페라도까지 여섯)의 틀린 생각에는 걸리지 않는다. 수 겉모습 지름길(빼기 두 번까지)은 묶음 문제의 3분의 2 넘게
// 맞히지 못한다.
import {
  legalMoves,
  moveToSan,
  type Position,
  parseFen,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { guessMissesEnough, tableHits } from "@/tutorial/option-shortcuts";

import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { STATIC_TACTIC_SET_IDS } from "./study-order";
import {
  evenTradeHits,
  MOVE_SHORTCUTS,
  moveFacts,
  moveProblem,
  OTHER_READINGS,
  royalCheckHits,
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

  // 엑스레이는 xray-9의 나이트 수 Ne4+ 하나에 기댄다(그 판을 바꾸면 이 시험이 실패할 수 있다, docs/26 6절 「과부하·중간 수 다시
  // 고르기」)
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
  // 받기를 하나씩 세어 보면 아는 단서(2026-12-16 HQ가 지름길로 정함, 끌어들이기 후보의 정답이 모두 이 꼴이었다)
  it("「흑이 그 기물을 잡을 수밖에 없는 체크」는 흑의 모든 받기가 그 칸을 잡는 체크만 센다", () => {
    const forced = (fen: string, s: string) => {
      const pos = parseFen(`${fen} w - - 0 30`);
      const move = legalMoves(pos).find((m) => moveToSan(pos, m) === s);
      if (!move) throw new Error(`둘 수 없는 수: ${s}`);
      return moveFacts(pos, move).forcedTake;
    };
    // Rd7+는 흑의 받기가 Kxd7 하나뿐이다. Rd4+(e4 룩)는 킹이 비킬 칸이 없지만 사이에 막을 수 있다(Nd6·Qd5)
    expect(forced("2nkn3/7R/8/8/N3R3/1q6/8/2K5", "Rd7+")).toBe(1);
    expect(forced("2nkn3/7R/8/8/N3R3/1q6/8/2K5", "Rd4+")).toBe(0);
    // 킹이 비킬 수 있는 체크
    expect(forced("4k3/8/8/8/8/8/8/R3K3", "Ra8+")).toBe(0);
    // 킹이 아닌 흑 기물이 잡을 수밖에 없는 체크(킹은 g8로 못 가고, 받기는 Qxe8뿐)
    expect(forced("3q3k/6pp/8/8/8/8/8/4R1K1", "Re8+")).toBe(1);
  });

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

  it.each(WITH_SET)(
    "%s: 「값이 같은 기물끼리 바꾸는 잡기를 고른다」도 묶음 문제의 3분의 2 넘게 맞히지 못한다",
    (tactic) => {
      const problems = setOf(tactic).map((p) =>
        moveProblem(puzzleState(p).position, solutionMove(p)),
      );
      const hits = evenTradeHits(problems);
      expect(guessMissesEnough(hits, problems.length), `${hits}`).toBe(true);
    },
  );

  // 끌어들이기 도움말만 읽고 고르는 단서 둘(2026-12-30 HQ 리뷰). 앞선 일곱 문제는 5.00/7이었다
  it.each(WITH_SET)(
    "%s: 「흑 킹이나 퀸이 잡을 수 있는 칸에서 하는 체크」도, 나이트가 아닌 기물로 좁힌 것도 묶음 문제의 3분의 2 넘게 맞히지 못한다",
    (tactic) => {
      const problems = setOf(tactic).map((p) =>
        moveProblem(puzzleState(p).position, solutionMove(p)),
      );
      const hits = royalCheckHits(problems);
      expect(
        [hits.any, hits.notKnight].map((h) =>
          guessMissesEnough(h, problems.length),
        ),
        JSON.stringify(hits),
      ).toEqual([true, true]);
    },
  );

  const problemAt = (fen: string, s: string) => {
    const pos = parseFen(`${fen} w - - 0 30`);
    const move = legalMoves(pos).find((m) => moveToSan(pos, m) === s);
    if (!move) throw new Error(`둘 수 없는 수: ${s}`);
    return moveProblem(pos, move);
  };

  it("킹이나 퀸이 잡을 수 있는 체크: 나이트의 체크까지 세는 단서와 빼는 단서를 가르고, 킹·퀸이 못 잡는 체크는 세지 않는다", () => {
    // Nc7+(퀸)·b7+(킹)·Bd5+(퀸) 셋, 나이트를 빼면 둘
    expect(
      royalCheckHits([problemAt("k7/8/NP1q4/7p/7p/8/B3K3/8", "Bd5+")]),
    ).toEqual({ any: 1 / 3, notKnight: 1 / 2 });
    // Rc8+는 킹이 잡을 수 있고, Rb6+는 폰만 잡을 수 있다
    expect(
      royalCheckHits([problemAt("1k6/p4q2/2R5/Kp6/2N5/3P4/8/8", "Rc8+")]),
    ).toEqual({ any: 1, notKnight: 1 });
  });

  it("표에 옮기는 기물이 나이트인지가 들어 있다: 나이트가 아닌 기물의 체크가 하나뿐인 판은 그 단서로 풀린다", () => {
    // Rb8+ 말고 체크는 나이트의 Nd7+·Ng6+뿐이다. 비숍과 점수가 같은 나이트를 `mover`만으로는 빼지 못한다
    const p = problemAt("5k2/8/8/1R2N3/4K3/8/8/8", "Rb8+");
    const hits = tableHits(MOVE_SHORTCUTS, [p]);
    expect(
      hits.get("체크가 아닌 수 빼기 → 나이트를 옮기는 수 빼기 → 아무거나"),
    ).toBe(1);
  });
});
