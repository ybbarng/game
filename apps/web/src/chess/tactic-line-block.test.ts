// 사이에 끼우기에서 줄을 지키던 흑 기물이 끼어든 백 기물을 잡으면 어떻게 되는지(`LineMore.block`): 자료를 세는 법과 해설 글.
// 문제마다 자료가 탐색과 같은지는 bench 기록이 본다(tactics-material.strength.ts).
import {
  applyMove,
  legalMoves,
  moveToSan,
  parseFen,
  sanToMove,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { lineMore } from "./tactic-gain";
import { explainTactic, type MainLine, tacticsOf } from "./tactics";

function board(fen: string, san: string) {
  const pos = parseFen(`${fen} w - - 0 30`);
  const move = sanToMove(pos, san);
  if (!move) throw new Error(`${san}을 둘 수 없다`);
  return { pos, move };
}

describe("끼어든 기물을 잡는 받기를 세는 법", () => {
  // 나이트가 퀸(a8)과 나이트(f3) 사이 e4에 끼어든다
  const { pos, move } = board("q7/8/p7/2k2K2/8/5n2/P4N2/3Q4", "Ne4+");

  it("주된 수순이 다른 받기면, 퀸이 잡고 백이 그 퀸을 잡는 두 수를 든다", () => {
    const line: MainLine = ["Kc4", "Qxf3", "some"];
    expect(lineMore(pos, move, line, "interference").block).toEqual([
      "Qxe4+",
      "Kxe4",
    ]);
  });

  it("주된 수순이 이미 퀸이 잡는 받기면 또 들지 않는다", () => {
    // 셋째 칸이 있으면 다른 받기(`others`)를 세지 않아 빠르다
    const line: MainLine = ["Qxe4+", "Kxe4", "some"];
    expect(lineMore(pos, move, line, "interference").block).toBeUndefined();
  });

  it("자료가 말하지 않기로 정했으면(picked에 block 없음) 들지 않는다", () => {
    const line: MainLine = ["Kc4", "Qxf3", "some"];
    expect(lineMore(pos, move, line, "interference", {}).block).toBeUndefined();
  });

  it("다른 흑 기물도 잡을 수 있으면, 줄을 지키던 퀸이 잡는 수를 든다", () => {
    // 룩(e8)도 e4를 잡을 수 있다
    const two = board("4r3/1q6/p7/2k2K2/8/3P1n2/P4N2/3Q4", "Ne4+");
    const line: MainLine = ["Kc6", "Qxf3", "some"];
    const { block } = lineMore(two.pos, two.move, line, "interference");
    expect(block).toEqual(["Qxe4+", "dxe4"]);
  });

  it("백이 퀸을 잡은 뒤 흑이 다른 백 기물을 잡으면, 셈이 부풀지 않게 두 수를 더 잇는다", () => {
    // Nxc5에서 멈추면 백이 비숍만 주고 퀸을 얻는 것으로 들리지만, 흑 킹이 룩(a3)도 잡는다. c5는 백 킹이 지켜 되잡지 못한다.
    // 흑이 나이트(f5)를 피하는 수도 값이 같고 먼저 나오지만, 잡는 수를 든다
    const rook = board("8/3B4/2K5/q4n2/Nk6/R7/1r6/6B1", "Bc5+");
    const line: MainLine = ["Kc4", "Be6#", "some"];
    expect(lineMore(rook.pos, rook.move, line, "interference").block).toEqual([
      "Qxc5+",
      "Nxc5",
      "Kxa3",
      "Bxf5",
    ]);
  });

  it("셈이 탐색 값을 넘지 않아도, 퀸을 잡은 백 나이트를 흑이 바로 되잡으면 두 수를 더 잇는다", () => {
    // 룩(c3)을 주고 퀸을 얻은 데서 멈추면, 흑 폰(b4)이 나이트까지 잡는 것이 빠진다
    const retaken = board("7n/2R5/5K2/4r3/1p2N3/8/k7/q7", "Rc3");
    const line: MainLine = ["Nf7", "Kg6", "some"];
    expect(
      lineMore(retaken.pos, retaken.move, line, "interference").block,
    ).toEqual(["Qxc3", "Nxc3+", "bxc3", "Kxe5"]);
  });

  it("끼어든 기물을 잡은 퀸을 백이 잡을 수 없으면 들지 않는다", () => {
    // 퀸(d5)을 지키는 백 기물이 없다
    const loose = board("q7/8/p7/2k2K2/8/3Q1n2/P4N2/8", "Qd5+");
    const line: MainLine = ["Kb4", "Qe5", "some"];
    expect(
      lineMore(loose.pos, loose.move, line, "interference").block,
    ).toBeUndefined();
  });

  it("두 수를 더 이어도 셈이 탐색 값과 다르면 들지 않는다", () => {
    // Qxc3 Rxe5 Nf7 Kxf7 뒤에 흑 퀸(c3)이 룩(e5)을 잡아, 네 수에서 멈추면 이득을 부풀린다
    const long = board("7n/8/5K2/4rR2/4N3/8/k7/q7", "Nc3+");
    const line: MainLine = ["Kb2", "Kg5", "some"];
    expect(
      lineMore(long.pos, long.move, line, "interference").block,
    ).toBeUndefined();
  });
});

describe("끼어든 기물을 잡는 받기의 해설", () => {
  const cases = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
    p.kind === "tactic" && p.tactic === "interference"
      ? [{ p, pos: puzzleState(p).position, move: solutionMove(p) }]
      : [],
  );
  const explain = (id: string) => {
    const c = cases.find((x) => x.p.id === id);
    if (!c) throw new Error(`없는 문제: ${id}`);
    return explainTactic(c.pos, c.move, c.p.tactic, c.p.line, c.p.more);
  };

  // 비기는 받기가 있어 판을 바꿀 문제라 해설을 늘리지 않는다(docs/26). 판을 바꾸면 여기서 뺀다
  const UNTOLD = ["interference-9"];

  it("줄을 지키던 흑 기물이 끼어든 기물을 잡을 수 있는 문제는 이름 적은 것 말고 모두 그 수를 해설에서 말한다", () => {
    const takes = cases.flatMap(({ p, pos, move }) => {
      const after = applyMove(pos, move);
      const guard = tacticsOf(pos, move).find(
        (s) => s.tactic === "interference",
      )?.guard;
      return legalMoves(after)
        .filter((m) => m.from === guard && m.to === move.to)
        .map((m) => ({ id: p.id, san: moveToSan(after, m) }));
    });
    expect(takes.length).toBeGreaterThan(0);
    expect(
      takes
        .filter(
          ({ id, san }) => !explain(id).some((t) => t.includes(`(${san})`)),
        )
        .map(({ id }) => id),
    ).toEqual(UNTOLD);
  });

  it("앞줄과 다른 갈래임을 밝히고, 흑이 또 되잡는 데까지 무엇을 주고 얻는지 말한다", () => {
    expect(explain("interference-2").at(-1)).toBe(
      "흑이 다르게 받아 퀸(a4)으로 백 비숍(c4)을 잡으면(Qxc4) 백 나이트(a5)가 흑 퀸(c4)을 잡고(Nxc4), 흑 킹(b5)이 백 나이트(c4)를 잡으면(Kxc4) 백 비숍(g3)이 흑 나이트(f4)도 잡아요(Bxf4). 여기까지 백은 비숍·나이트를 주고 퀸·나이트를 얻어요.",
    );
  });

  it("퀸이 체크하며 잡으면 그렇게 말한다", () => {
    expect(explain("interference-6").at(-1)).toBe(
      "흑이 다르게 받아 퀸(a8)으로 백 나이트(e4)를 잡으며 체크하면(Qxe4+) 백 킹(f5)이 흑 퀸(e4)을 잡아요(Kxe4). 여기까지 백은 나이트를 주고 퀸을 얻어요.",
    );
  });
});
