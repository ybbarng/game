// 전술 문제 해설의 주된 수순 뒤 글(2026-12-14 처음 보는 독자 점검): 흑이 되찾는 수와 주고받은 기물, 다른 받기마다 잃는 기물,
// 흑의 수가 하나뿐일 때 「어떻게 풀어도」를 쓰지 않는지. 자료(`more`)가 기물 값만 센 탐색과 같은지는 bench 기록이 본다
// (tactics-suite.ts `material`).
import { applyMove, legalMoves } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { explainTactic } from "./tactics";

type TacticPuzzle = Extract<ChessPuzzle, { kind: "tactic" }>;

const TACTICS = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is TacticPuzzle => p.kind === "tactic",
);

const explain = (id: string) => {
  const p = TACTICS.find((x) => x.id === id) as TacticPuzzle;
  return explainTactic(
    puzzleState(p).position,
    solutionMove(p),
    p.tactic,
    p.line,
    p.more,
  );
};

describe("전술 해설: 주된 수순 뒤 흑이 되찾는 것", () => {
  it("interference-1: Rxf3 뒤 흑 Bxb6+로 비숍 둘을 주고 퀸을 얻는다고 말하고, 다른 받기마다 잃는 기물과 기물 점수로는 같은데 Qxf3을 고른 까닭을 밝힌다", () => {
    expect(explain("interference-1").slice(2)).toEqual([
      "흑이 가장 좋게 받아 퀸(h3)으로 백 비숍(f3)을 잡아도(Qxf3), Rxf3으로 백 룩(f6)이 흑 퀸(f3)을 잡아요. 그 뒤 흑이 Bxb6+으로 백 비숍(b6)을 잡아도, 백은 비숍 둘을 주고 퀸을 얻어요.",
      "다른 받기를 보면 퀸(h3)을 g2로 옮기면(Qg2) 백 비숍(f3)이 흑 퀸(g2)을 잡고, 킹(h1)을 g1·h2로 옮기면(Kg1·Kh2) 백 비숍(b6)이 흑 비숍(e3)을 잡아요. 기물 점수로 세면 Qxf3도 가장 덜 잃는 다른 받기도 똑같이 3점을 잃어요. 이 사이트의 컴퓨터는 비숍을 3.3점으로 조금 높게 세어, Qxf3을 조금 덜 잃는 받기로 봐요.",
    ]);
  });

  it("fork-6: 다른 받기는 더 잃는다고 하고 받기마다 잃는 기물과 메이트를 말한다", () => {
    expect(explain("fork-6").at(-1)).toBe(
      "다른 받기는 더 잃어요. 킹(a3)을 b2로 옮기면(Kb2) 백 룩(f3)이 흑 퀸(h3)을 잡고, 킹(a3)을 a2·b4로 옮기면(Ka2·Kb4) 백이 메이트할 수 있어요.",
    );
  });

  it("clearance-6: 포크한 룩을 흑 퀸이 잡으면 백 비숍이 되잡는다고 말한다", () => {
    expect(explain("clearance-6").at(-1)).toBe(
      "흑이 둘 수 있는 수는 하나뿐이에요. 킹(h8)을 h7로 옮기면(Kh7), Rh4+로 백 룩(g4)이 비운 h4로 가서 흑 퀸(h2)·킹(h7)을 함께 노려요(포크). 그 뒤 흑이 Qxh4로 백 룩(h4)을 잡으면 Bxh4로 백 비숍(f6)이 되잡아, 백은 룩을 주고 퀸을 얻어요.",
    );
  });

  it("clearance-8: 포크한 비숍을 흑 퀸이 잡으면 백 룩이 되잡는다고 말한다", () => {
    expect(explain("clearance-8").at(-1)).toBe(
      "흑이 어떻게 받아도 백이 얻는 것은 같아요. 예를 들어 비숍(g8)을 h7로 옮기면(Bh7), Bd4+로 백 비숍(g1)이 비운 d4로 가서 흑 킹(h8)·퀸(b2)을 함께 노려요(포크). 그 뒤 흑이 Qxd4로 백 비숍(d4)을 잡으면 Rxd4로 백 룩(h4)이 되잡아, 백은 비숍을 주고 퀸을 얻어요.",
    );
  });

  it("clearance-2: 흑은 포크한 룩을 잡을 수밖에 없고, 백이 체크로 퀸을 얻은 뒤 룩도 되찾는다고 말한다", () => {
    expect(explain("clearance-2").at(-1)).toBe(
      "흑이 둘 수 있는 수는 하나뿐이에요. 킹(d3)을 e3으로 옮기면(Ke3), Re4+로 백 룩(h4)이 비운 g4를 지나 흑 킹(e3)·룩(e8)을 함께 노려요(포크). 그 뒤 흑은 Rxe4로 백 룩(e4)을 잡을 수밖에 없고, Bg1+로 체크해요. 흑은 Qf2+로 받을 수밖에 없고, Bxf2+로 백 비숍(g1)이 흑 퀸(f2)을 잡아요. 흑이 Kd2를 둘 수밖에 없어 Qxe4로 백 퀸(c4)이 흑 룩(e4)도 잡아, 백은 룩을 주고 퀸·룩을 얻어요.",
    );
  });

  it("skewer-6: 해설이 말하는 주고받은 셈이 탐색 값과 다르면(그 뒤 폰 승급) 되찾는 수를 말하지 않는다", () => {
    expect(explain("skewer-6").at(-1)).toBe(
      "흑이 어떻게 받아도 백이 얻는 것은 같아요. 예를 들어 킹(g7)을 h7로 옮기면(Kh7), Rxg8로 백 룩(g2)이 흑 퀸(g8)을 잡아요.",
    );
  });
});

describe("전술 해설: 흑의 수가 하나뿐인 문제", () => {
  const only = TACTICS.filter(
    (p) =>
      legalMoves(applyMove(puzzleState(p).position, solutionMove(p))).length ===
      1,
  );

  it("흑의 수가 하나뿐인 문제가 있다(clearance-1·2·4·5·6·7, intermezzo-6, fork-2)", () => {
    expect(only.map((p) => p.id).sort()).toEqual(
      [
        "clearance-1",
        "clearance-2",
        "clearance-4",
        "clearance-5",
        "clearance-6",
        "clearance-7",
        "fork-2",
        "intermezzo-6",
      ].sort(),
    );
  });

  it.each(only.map((p) => [p.id]))(
    "%s: 해설이 「흑이 둘 수 있는 수는 하나뿐이에요」와 어긋나게 「어떻게」 받아도·풀어도·두어도라고 말하지 않는다",
    (id) => {
      const text = explain(id).join(" ");
      expect(text).toContain("흑이 둘 수 있는 수는 하나뿐이에요.");
      expect(text).not.toMatch(/어떻게 (받아도|풀어도|두어도)/);
    },
  );
});
