// @vitest-environment node
// 흑이 체크만 이어 비기는 전술 문제가 없는지(docs/26 6절 「끝없는 체크」). 세기는 무거워 bench `tactics-endless.strength.ts`가 하고,
// 여기서는 그 기록이 지금 문제의 것인지와 기록된 값, 그리고 작은 판에서 세는 함수만 본다
import { parseFen } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import {
  DEEP_SELECTED,
  deepProblems,
  deepReader,
  shownMoves,
} from "./tactic-deep-suite";
import {
  ENDLESS_BOARDS,
  ENDLESS_GAIN,
  type EndlessRead,
  endlessChecks,
  endlessRead,
  endlessText,
} from "./tactic-endless-suite";
import DEEP from "./tactics-deep-checked.json";
import CHECKED from "./tactics-endless-checked.json";
import {
  tacticsEndlessSourceCount,
  tacticsEndlessSourceHash,
} from "./tactics-endless-hash-suite";

const puzzles = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "tactic" ? [p] : [],
);

const RECORDS: readonly (EndlessRead & {
  id: string;
  fen: string;
  solution: string;
  shown: string[];
})[] = CHECKED.puzzles;

// pin-4는 상한까지 펼쳐야 해, 펼친 판만으로 벗어남을 가리는 규칙이 바뀌면 답이 달라진다. 나머지는 상한에 닿지 않는다
const RECOUNT = [
  "pin-3",
  "pin-4",
  "skewer-2",
  "discovered-1",
  "undermining-9",
  "intermezzo-7",
  "trapped-5",
  "clearance-10",
  "decoy-1",
  "decoy-3",
];

describe("전술 문제: 끝없는 체크 기록", () => {
  it("문제마다 지금 판과 정답, 지금 해설의 수로 센 기록이 있다", () => {
    expect(
      RECORDS.map(({ id, fen, solution, shown }) => [id, fen, solution, shown]),
    ).toEqual(
      puzzles.map((p) => [
        p.id,
        p.fen,
        p.solution,
        shownMoves(p).map((l) => l.join(" ")),
      ]),
    );
  });

  it("지금 소스로 센 기록이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(tacticsEndlessSourceCount()).toBe(4);
    expect(CHECKED.source).toBe(tacticsEndlessSourceHash());
  });

  it("지금 상한과 기준값으로 센 기록이다", () => {
    expect([CHECKED.boards, CHECKED.gain]).toEqual([
      ENDLESS_BOARDS,
      ENDLESS_GAIN,
    ]);
  });

  // 금방 끝나는 문제만 여기서 다시 센다. 세는 규칙이 바뀌었는데 기록을 그대로 두면 실패한다
  it.each(RECOUNT)("%s: 다시 세어도 기록과 같다", (id) => {
    const p = puzzles.find((q) => q.id === id);
    const was = RECORDS.find((c) => c.id === id);
    if (!p || !was) throw new Error(`없는 문제: ${id}`);
    const { held, unknown, quiet } = was;
    expect(endlessRead(p, shownMoves(p), ENDLESS_BOARDS)).toEqual({
      held,
      unknown,
      quiet,
    });
  });

  it("깊은 읽기로는 이기는데 흑의 체크에서 못 벗어나는 문제가 없다", () => {
    const wins = new Set(
      DEEP.puzzles.filter((d) => d.answer >= 100).map((d) => d.id),
    );
    expect(wins.size).toBeGreaterThan(0);
    expect(
      RECORDS.filter((c) => wins.has(c.id) && c.held.length > 0).map(
        (c) => `${c.id}: ${c.held.join(", ")}`,
      ),
    ).toEqual([]);
  });

  it("새로 고른 문제에는 못 벗어남이나 모름이 없다", () => {
    // 바로 얻는 수가 없어 못 본 받기는 여기서 보지 않는다. 모름이 남은 판은 새로 넣지 않는다. interference-9는 이 확인이 생기기 전에
    // 골랐고, 바꿀 판이 없어 두기로 했다(docs/26 6절 「기물을 얻고도 지는 판 바꾸기」)
    expect(
      RECORDS.filter(
        (c) =>
          DEEP_SELECTED.includes(c.id) && c.held.length + c.unknown.length > 0,
      ).map((c) => c.id),
    ).toEqual(["interference-9"]);
  });
});

describe("끝없는 체크 세기", () => {
  // 흑 퀸이 f3에서 g4와 f3을 오가며 체크한다. 백 킹은 g1과 h1뿐이고 룩과 폰이 길을 막는다
  const held = parseFen("6k1/R7/8/8/8/5q2/5P1P/5RK1 b - - 0 30");
  const CAPS = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 1_000];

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

  it("흑이 스테일메이트가 되면 못 벗어남", () => {
    const now = parseFen("k7/2Q5/2K5/8/8/8/8/8 b - - 0 30");
    expect(endlessChecks(now, 1_000)).toBe("held");
    // Re1+에 백은 룩으로 잡는 수뿐이고, 잡으면 흑이 둘 수가 없다
    const taken = "k3r3/p7/P7/8/5B2/8/6PP/3R3K b - - 0 30";
    expect(endlessChecks(parseFen(taken), 1_000)).toBe("held");
    // 같은 판에 흑이 옮길 폰(d5)이 하나 더 있으면 벗어난다
    const spare = "k3r3/p7/P7/3p4/5B2/8/6PP/3R3K b - - 0 30";
    expect(endlessChecks(parseFen(spare), 1_000)).toBe("free");
  });

  it("흑이 메이트를 당한 판은 벗어남", () => {
    const mate = parseFen("k7/1Q6/2K5/8/8/8/8/8 b - - 0 30");
    expect(endlessChecks(mate, 1_000)).toBe("free");
  });

  it("다 펼치지 못하면 모름", () => {
    expect(endlessChecks(held, 2)).toBe("unknown");
  });

  it("다 펼치지 못해도 펼친 판만으로 벗어나면 벗어남", () => {
    // xray-9에서 흑이 Bd5로 받고 백 퀸이 퀸을 잡은 판이다. 모두 펼치면 40만 판이 넘지만, 흑의 체크는 네 번 안에 끊긴다
    const long = parseFen("4R1n1/3R4/1P2Q1P1/3b3K/5r2/6N1/3k1r2/8 b - - 0 30");
    expect(endlessChecks(long, 5_000)).toBe("free");
  });

  it("체크를 끝없이 잇는 판은 상한이 얼마든 벗어남으로 세지 않는다", () => {
    // 킹이 g1과 h1을 오가 앞에 나온 판으로 되돌아간다. 되돌아간 판을 벗어난 것으로 세면 여기서 실패한다
    const read = CAPS.map((n) => endlessChecks(held, n));
    expect(read).not.toContain("free");
    expect(read.at(-1)).toBe("held");
  });

  it("되풀이로 이어지는 받기와 벗어나는 받기가 함께 있으면 벗어나는 쪽으로 센다", () => {
    // 위 판에서 룩(a7) 대신 비숍이 c8에 있다. Qg4+에 비숍이 퀸을 잡으면 벗어나고, 킹이 h1로 가면 위처럼 되풀이된다
    const take = parseFen("2B3k1/8/8/8/8/5q2/5P1P/5RK1 b - - 0 30");
    const read = CAPS.map((n) => endlessChecks(take, n));
    expect(read).not.toContain("held");
    expect(read.at(-1)).toBe("free");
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

  it("백이 바로 메이트하는 받기는 벗어난 것이다", () => {
    // 흑 킹이 h8로 가면 Re8로 메이트다. 얻는 기물은 없다
    const p = {
      fen: "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 30",
      solution: "h3",
    };
    const { held, unknown, quiet } = endlessRead(p, [], 300);
    expect([held, unknown]).toEqual([[], []]);
    expect(quiet).not.toContain("Kh8");
    expect(quiet).toContain("Kf8");
  });

  it("스테일메이트는 메이트로 치지 않는다", () => {
    // 흑 킹이 h8로 가면 Kg6은 스테일메이트다. 메이트도, 얻는 기물도 없다
    const p = {
      fen: "8/6kP/8/6K1/8/8/8/8 w - - 0 30",
      solution: "Kf5",
    };
    expect(endlessRead(p, [], 300).quiet).toContain("Kh8");
  });

  it("결과 글은 받기의 결과가 바로 얻는 수만 본 것임을 밝힌다", () => {
    expect(
      endlessText({ held: ["Kd6"], unknown: ["", "Ke6 Rxb8"], quiet: ["Kf8"] }),
    ).toBe(
      "못 벗어남 [Kd6 뒤 바로 얻는 수] 모름 [정답 뒤, Ke6 Rxb8] 못 본 받기 [Kf8]",
    );
    expect(endlessText({ held: [], unknown: [], quiet: [] })).toBe("");
  });
});

describe("새 판 고르기: 끝없는 체크", () => {
  // 얕게(판 300개) 읽으면 기물을 얻고 이기는 것으로 보이지만, 흑이 g4와 f3에서 체크를 잇는다
  const pick = (boards: number) => {
    const said: string[] = [];
    const read = deepReader((s) => said.push(s), {
      first: 300,
      again: 300,
      boards,
    })({
      fen: "6k1/4n3/8/8/8/5q2/5P1P/4RRK1 w - - 0 30",
      solution: "Rxe7",
      line: ["Qg4+", "Kh1"],
      more: {},
      tactic: "undermining",
    });
    return { said: said.join("\n"), problems: deepProblems(read) };
  };

  it("못 벗어나는 판은 걸린다", () => {
    const { said, problems } = pick(300);
    expect(problems).toEqual(["흑의 체크에서 못 벗어남"]);
    expect(said).toContain("못 벗어남 [정답 뒤, Qg4+ Kh1");
  });

  it("모르는 판은 막지 않고 모름이라고 찍는다", () => {
    const { said, problems } = pick(2);
    expect(problems).toEqual([]);
    expect(said).toContain("통과 모름 [정답 뒤, Qg4+ Kh1");
  });
});
