// @vitest-environment node
// 흑이 체크만 이어 비기는 전술 문제가 없는지(docs/26 6절 「끝없는 체크」). 세기는 무거워 bench `tactics-endless.strength.ts`가 하고,
// 여기서는 그 기록이 지금 문제의 것인지와 기록된 값, 그리고 작은 판에서 세는 함수만 본다
import { parseFen } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { shownMoves } from "./tactic-deep-suite";
import { endlessChecks, endlessRead } from "./tactic-endless-suite";
import DEEP from "./tactics-deep-checked.json";
import CHECKED from "./tactics-endless-checked.json";

const puzzles = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "tactic" ? [p] : [],
);

describe("전술 문제: 끝없는 체크 기록", () => {
  it("문제마다 지금 판과 정답, 지금 해설의 수로 센 기록이 있다", () => {
    expect(
      CHECKED.map(({ id, fen, solution, shown }) => [id, fen, solution, shown]),
    ).toEqual(
      puzzles.map((p) => [
        p.id,
        p.fen,
        p.solution,
        shownMoves(p).map((l) => l.join(" ")),
      ]),
    );
  });

  it("깊은 읽기로는 이기는데 흑이 체크만 이어 비기는 문제가 없다", () => {
    const wins = new Set(DEEP.filter((d) => d.answer >= 100).map((d) => d.id));
    expect(wins.size).toBeGreaterThan(0);
    expect(
      CHECKED.filter((c) => wins.has(c.id) && c.held.length > 0).map(
        (c) => `${c.id}: ${c.held.join(", ")}`,
      ),
    ).toEqual([]);
  });
});

describe("끝없는 체크 세기", () => {
  // 흑 퀸이 f3에서 g4와 f3을 오가며 체크한다. 백 킹은 g1과 h1뿐이고 룩과 폰이 길을 막는다
  const held = parseFen("6k1/R7/8/8/8/5q2/5P1P/5RK1 b - - 0 30");

  it("흑이 체크만 이어 갈 수 있으면 못 벗어남", () => {
    expect(endlessChecks(held, 1_000)).toBe("held");
  });

  it("체크하는 기물을 잡으면 벗어남", () => {
    // 흑 룩이 b1에서 체크하면 비숍(e4)이 잡는다
    const free = parseFen("1r4k1/8/8/8/4B3/8/5PPP/6K1 b - - 0 30");
    expect(endlessChecks(free, 1_000)).toBe("free");
  });

  it("백의 여러 수 가운데 하나만 벗어나도 벗어남", () => {
    // 비숍(e4)으로 잡으면 벗어나고, 룩(c3)으로 막으면 메이트다
    const one = parseFen("1r4k1/8/8/8/4B3/2R5/5PPP/6K1 b - - 0 30");
    expect(endlessChecks(one, 1_000)).toBe("free");
  });

  it("흑에게 체크가 없으면 벗어남", () => {
    const none = parseFen("6k1/8/8/8/8/8/5P1P/R5K1 b - - 0 30");
    expect(endlessChecks(none, 1_000)).toBe("free");
  });

  it("체크하며 메이트할 수 있어도 못 벗어남", () => {
    const back = parseFen("1r4k1/8/8/8/8/8/5PPP/6K1 b - - 0 30");
    expect(endlessChecks(back, 1_000)).toBe("held");
  });

  it("다 펼치지 못하면 모름", () => {
    expect(endlessChecks(held, 2)).toBe("unknown");
  });

  it("백이 기물을 얻어도 흑이 체크만 잇는 받기를 가려낸다", () => {
    // 룩이 e7의 나이트를 잡으면 흑은 g4와 f3에서 체크를 잇는다
    const p = {
      fen: "6k1/4n3/8/8/8/5q2/5P1P/4RRK1 w - - 0 30",
      solution: "Rxe7",
    };
    // 정답 바로 뒤, 해설의 수 뒤, 받기 Qg4+ 뒤 어디서 봐도 그렇다
    expect(endlessRead(p, [["Qg4+", "Kh1"]], 300).held).toEqual(
      expect.arrayContaining(["", "Qg4+ Kh1", "Qg4+"]),
    );
  });

  it("얻은 채로 남는 수가 있으면 곧 되잡히는 수는 보지 않는다", () => {
    // 룩이 e7의 나이트를 잡으면 얻은 채이지만 체크가 이어진다. 비숍이 d7의 나이트를 잡으면 룩이 되잡는다(이쪽만 보면 모름이다)
    const p = {
      fen: "3r2k1/3nn2p/8/8/B7/5q2/P4P1P/4RRK1 w - - 0 30",
      solution: "a3",
    };
    expect(endlessRead(p, [], 300).held).toContain("h6");
  });

  it("되잡히는 잡기뿐이면 그 잡기로 본다", () => {
    const p = {
      fen: "6k1/8/3p4/4n3/8/8/5PPP/4R1K1 w - - 0 30",
      solution: "h3",
    };
    const read = endlessRead(p, [], 300);
    expect(read.quiet).not.toContain("Kf8");
    // 나이트가 비키면 잡을 것이 없다
    expect(read.quiet).toContain("Nc6");
  });

  it("벗어나며 얻는 수가 하나 있으면 나머지를 몰라도 벗어남", () => {
    // 폰이 f3의 퀸을 잡으면 벗어난다. 룩이 a7의 나이트를 잡는 쪽은 판 둘로는 알 수 없다
    const p = {
      fen: "6k1/n7/8/8/8/5q2/4PP1P/R4RK1 w - - 0 30",
      solution: "Ra2",
    };
    expect(endlessRead(p, [], 2).unknown).not.toContain("Kh8");
  });
});
