// 엑스레이 해설(2026-12-30 리뷰): 되잡기에서 무엇을 얻는지, 지키던 비싼 기물부터 잡으면 왜 정답만 못한지, 노려진 기물을 체크하며
// 옮기는 까닭. 까닭은 판에서 찾고, 말한 셈은 기물 값만 센 탐색과 견준다
import {
  applyMove,
  moveToSan,
  type Position,
  parseFen,
  sanToMove,
  squareName,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { xrayProblems } from "./tactic-gain";
import {
  checkGain,
  explainTactic,
  guardFirst,
  guardSwap,
  tacticsOf,
} from "./tactics";

const XRAYS = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "tactic" && p.tactic === "xray" ? [p] : [],
);
const board = (fen: string) => parseFen(`${fen} w - - 0 30`);
const moveOf = (pos: Position, san: string) => {
  const move = sanToMove(pos, san);
  if (!move) throw new Error(`없는 수: ${san}`);
  return move;
};
const textOf = (id: string) => {
  const p = XRAYS.find((x) => x.id === id);
  if (!p) throw new Error(`없는 문제: ${id}`);
  return explainTactic(
    puzzleState(p).position,
    solutionMove(p),
    p.tactic,
    p.line,
    p.more,
  );
};
const XRAY_9 = "3RR1n1/3n4/1P2q1P1/5Q1K/5r2/6N1/b2k1r2/8";

describe("엑스레이 해설: 지키던 기물부터 잡으면", () => {
  it("문제마다 잡는 수마다 흑의 잡기와 셈을 말한다", () => {
    const said = XRAYS.map((p) => [
      p.id,
      textOf(p.id).filter((t) => /^(흑 .*부터 잡으면|백 .* 잡아도)/.test(t)),
    ]);
    expect(Object.fromEntries(said)).toEqual({
      "xray-1": [
        "흑 룩(b7)부터 잡으면 정답만큼 얻지 못해요. 백 룩(b6)으로 잡으면(Rxb7) 흑 룩(c7)이 체크하며 되잡아(Rxb7+) 룩끼리 바꾸는 데 그쳐요.",
      ],
      "xray-2": [
        "흑 룩(b6)부터 잡으면 정답만큼 얻지 못해요. 백 룩(b3)으로 잡으면(Rxb6) 흑 나이트(c8)가 되잡아(Nxb6) 룩끼리 바꾸는 데 그쳐요.",
      ],
      "xray-3": [
        "흑 룩(c1)부터 잡으면 정답만큼 얻지 못해요. 백 룩(d1)으로 잡으면(Rxc1) 흑 룩(c4)이 체크하며 되잡아(Rxc1+) 룩끼리 바꾸는 데 그쳐요.",
      ],
      "xray-4": [
        "흑 룩(f6)부터 잡으면 정답만큼 얻지 못해요. 백 룩(g6)으로 잡으면(Rxf6) 흑 룩(f2)이 되잡아(Rxf6) 룩끼리 바꾸는 데 그쳐요.",
      ],
      "xray-6": [
        "흑 퀸(g6)부터 잡으면 정답만큼 얻지 못해요. 백 퀸(e8)으로 잡으면(Qxg6) 흑 비숍(h5)이 되잡아(Bxg6) 퀸끼리 바꾸는 데 그쳐요.",
      ],
      "xray-8": [
        "흑 룩(c5)부터 잡으면 오히려 손해예요. 백 퀸(f5)으로 잡으면(Qxc5) 흑 퀸(e3)이 되잡아요(Qxc5). 백은 퀸을 주고 룩을 얻어요.",
      ],
      "xray-9": [
        "흑 퀸(e6)부터 잡으면 정답만큼 얻지 못해요. 백 룩(e8)으로 잡으면(Rxe6) 흑 룩(f4)이 백 퀸(f5)을 체크하며 잡아요(Rxf5+). 백이 되잡아도(Nxf5) 흑 비숍(a2)이 백 룩(e6)까지 잡아(Bxe6) 퀸은 퀸끼리, 룩은 룩끼리 바꾸는 데 그쳐요.",
        "백 퀸(f5)으로 잡아도(Qxe6) 흑 비숍(a2)이 되잡아요(Bxe6). 백이 다시 잡아도(Rxe6) 퀸끼리 바꾸고 비숍만 얻어요. 정답은 나이트(d7)까지 얻어요.",
      ],
    });
  });

  it("흑에게 이득 보는 잡기가 없으면 정답만 못하다고 하지 않는다", () => {
    // xray-9에서 퀸을 되잡을 비숍(a2)과 백 룩(e8)·나이트(g3)를 뺀 판: 퀸이 퀸을 거저 얻는다
    const pos = board("3R2n1/3n4/1P2q1P1/5Q1K/5r2/8/3k1r2/8");
    const move = moveOf(pos, "Rxd7+");
    expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain("xray");
    expect(guardFirst(pos, move)).toEqual([]);
  });

  it("흑의 잡기가 여럿이면 가장 이득을 보는 것을 고른다", () => {
    // xray-9를 위아래로 뒤집은 판: 룩이 퀸을 잡으면 비숍(a7)이 되잡는 것보다 룩(f5)이 백 퀸을 잡는 것이 낫다
    const pos = board("8/b2k1r2/6N1/5r2/5Q1K/1P2q1P1/3n4/3RR1n1");
    const rows = guardFirst(pos, moveOf(pos, "Rxd2+")).map((r) => [
      squareName(r.take.from),
      squareName(r.reply.from),
    ]);
    expect(Object.fromEntries(rows)).toEqual({ e1: "f5", f4: "a7" });
  });

  it("이어지는 잡기가 해설이 적는 둘을 넘으면 말하지 않는다", () => {
    // 퀸(b4)부터 잡으면 폰(c5)이 되잡고 백이 다시 잡는다. c6이 폰 대신 나이트이면 그 칸에서 흑과 백이 한 번씩 더 잡는다
    const first = (fen: string) => {
      const pos = board(fen);
      const move = moveOf(pos, "Rxb6");
      expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain("xray");
      return guardFirst(pos, move).map((r) => r.then.length);
    };
    expect(first("8/5N2/1np5/1Rp3bk/1q6/B7/1Q6/7K")).toEqual([1, 0, 1]);
    expect(first("8/5N2/1nn5/1Rp3bk/1q6/B7/1Q6/7K")).toEqual([]);
  });

  it("지키던 기물이 정답이 잡는 기물보다 비싸지 않으면 말하지 않는다", () => {
    // 백 퀸이 b8의 룩을 잡고, 지키던 기물(b7)도 같은 룩이다
    const pos = board("1r4Q1/1r6/1R6/8/7P/8/8/1K4k1");
    const move = moveOf(pos, "Qxb8");
    expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain("xray");
    expect(guardFirst(pos, move)).toEqual([]);
  });
});

describe("엑스레이 해설: 되잡기의 셈", () => {
  it("흑이 되잡지 않는 수순만 보이는 문제는 둘째 줄이 수 표기와 셈을 말한다", () => {
    expect(textOf("xray-9")[1]).toBe(
      "흑 퀸(e6)이 d7에서 잡으면(Qxd7) 길이 열려 백 퀸(f5)이 다시 잡아요(Qxd7+). 백은 룩을 주고 퀸·나이트를 얻어요.",
    );
    expect(textOf("xray-6")[1]).toBe(
      "흑 퀸(g6)이 h5에서 잡으면(Qxh5) 길이 열려 백 퀸(e8)이 다시 잡아요(Qxh5). 백은 룩을 주고 퀸·비숍을 얻어요.",
    );
  });

  it("주된 수순이 되잡기를 보이고 세는 문제는 둘째 줄에서 되풀이하지 않는다", () => {
    expect(textOf("xray-1")[1]).toBe(
      "흑 룩(b7)이 b8에서 잡으면 길이 열려 백 룩(b6)이 다시 잡아요.",
    );
  });

  it("지키던 기물이 킹 앞에 묶여 되잡을 수 없으면 되잡기를 말하지 않는다", () => {
    const swap = (fen: string, san: string) => {
      const pos = board(fen);
      const move = moveOf(pos, san);
      expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain("xray");
      return guardSwap(pos, move)?.map((m) => squareName(m.from)) ?? null;
    };
    expect(swap(XRAY_9, "Rxd7+")).toEqual(["e6", "f5"]);
    // 흑 킹이 e1에 있어 퀸(e6)이 룩(e8) 앞에 묶인다
    expect(swap("3RR1n1/3n4/1P2q1P1/5Q1K/5r2/6N1/b4r2/4k3", "Rxd7")).toBeNull();
  });
});

describe("노려진 기물을 체크하며 옮기는 까닭", () => {
  const gain = (pos: Position, san: string) => {
    const { saved, won } = checkGain(pos, moveOf(pos, san));
    return [saved, won].map((at) => (at === null ? null : squareName(at)));
  };
  const after = (fen: string, ...sans: string[]) =>
    sans.reduce((p, san) => applyMove(p, moveOf(p, san)), board(fen));

  it("체크라서 흑이 퀸을 잡을 틈이 없고, 어떻게 받아도 흑 퀸을 잃는다고 말한다", () => {
    expect(gain(after(XRAY_9, "Rxd7+", "Kc1"), "Rc7+")).toEqual(["f5", "e6"]);
    expect(textOf("xray-9")[2]).toBe(
      "흑이 킹(d2)을 c1로 옮기면(Kc1), 되잡지 않았으니 백은 d7에서 잡은 흑 나이트를 그대로 가져요. 그다음 백은 룩(d7)을 c7로 옮기며 체크해요(Rc7+). 흑은 체크부터 풀어야 해서 백 퀸(f5)을 잡을 수 없고, 어떻게 받아도 다음 수에 백이 흑 퀸을 잡아요.",
    );
  });

  it("체크를 풀며 잡을 수 있는 백 기물은 잡을 수 없다고 하지 않는다", () => {
    // 흑 킹(d4)이 체크를 피하며 나이트(e4)를 잡는다
    expect(gain(board("R7/8/8/8/3kN3/8/8/6K1"), "Rd8+")).toEqual([null, null]);
  });

  it("흑이 살릴 수 있는 받기가 하나라도 있으면 다음 수에 잡는다고 하지 않는다", () => {
    // 룩이 a5에서 체크하면 킹 뒤의 퀸(h5)을 잃는다
    expect(gain(board("8/8/8/3k3q/8/8/8/R5K1"), "Ra5+")).toEqual([null, "h5"]);
    // 킹 뒤가 룩(f5)이면 e4나 e6으로 피하며 지킨다
    expect(gain(board("8/8/8/3k1r2/8/8/8/R5K1"), "Ra5+")).toEqual([null, null]);
    // 퀸이 d8에 있으면 룩을 잡는다
    expect(gain(board("3q4/8/8/3k4/8/8/8/R5K1"), "Ra5+")).toEqual([null, null]);
  });
});

describe("엑스레이 해설의 셈과 기물 값만 센 탐색", () => {
  // 모든 문제는 오래 걸려 bench(`tactics-material.strength.ts`)가 세고, 여기서는 빨리 끝나는 하나와 어긋난 값을 가려내는지만 본다
  const pos = board(XRAY_9);
  const move = moveOf(pos, "Rxd7+");
  const problems = (gains: Record<string, number>, swap: number) =>
    xrayProblems(
      pos,
      move,
      (p, m) => gains[moveToSan(p, m)] ?? 0,
      () => swap - 450,
    );

  it("xray-3은 해설의 셈이 탐색 값과 맞는다", () => {
    const small = board("R1n5/8/8/8/2r5/1k6/8/n1rRK3");
    expect(xrayProblems(small, moveOf(small, "Rxa1"))).toEqual([]);
  });

  it("탐색 값과 맞으면 어긋난 곳이 없다", () => {
    const gains = { "Rxd7+": 650, Rxe6: -100, Qxe6: 330 };
    expect(problems(gains, 720)).toEqual([]);
  });

  it("먼저 잡아도 정답만큼 얻거나, 말한 것보다 더 얻으면 가려낸다", () => {
    expect(problems({ "Rxd7+": 330, Rxe6: -100, Qxe6: 330 }, 720)).toContain(
      "먼저 Qxe6: 탐색 값 330 · 해설의 셈 330 · 정답 330",
    );
    expect(problems({ "Rxd7+": 650, Rxe6: 100, Qxe6: 330 }, 720)).toEqual([
      "먼저 Rxe6: 탐색 값 100 · 해설의 셈 0 · 정답 650",
    ]);
  });

  it("정답이 더 얻는 것이 해설이 말한 나이트(320)에 못 미치면 가려낸다", () => {
    const gains = { Rxe6: -100, Qxe6: 330 };
    expect(problems({ ...gains, "Rxd7+": 649 }, 720)).toEqual([
      "먼저 Qxe6: 정답이 더 얻는 것 319 · 정답이 잡는 기물 320",
    ]);
  });

  it("손해라고 한 수가 탐색 값으로는 잃지 않으면 가려낸다", () => {
    // 룩을 퀸으로 잡으면 흑 퀸이 되잡는다(xray-8)
    const p = board("1k4K1/8/5R2/Rnr2Q2/8/b3q2P/8/8");
    const read = (first: number) =>
      xrayProblems(
        p,
        moveOf(p, "Rxb5+"),
        (q, m) => (moveToSan(q, m) === "Qxc5" ? first : 320),
        () => 10_000,
      );
    expect(read(-400)).toEqual([]);
    expect(read(0)).toContain("먼저 Qxc5: 손해라고 하지만 탐색 값 0");
  });

  it("되잡기에서 얻는다고 말한 것이 탐색 값을 넘으면 가려낸다", () => {
    const gains = { "Rxd7+": 650, Rxe6: -100, Qxe6: 330 };
    expect(problems(gains, 700)).toEqual([
      "되잡기 Qxd7 Qxd7+: 해설의 셈 720 · 탐색 값 700",
    ]);
  });
});
