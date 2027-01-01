import {
  applyMove,
  type Board,
  inCheck,
  kingsFacing,
  legalMoves,
  type Move,
  pointAt,
  pointName,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { choLead } from "./bikjang";
import { BY_SCORE, MATED, materialAfter } from "./material-read";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { parseMove, puzzleState } from "./study";
import { materialWrong, type ReasonKind } from "./wrong-reason";
import CHECKED from "./wrong-reason-checked.json";
import {
  declarationOf,
  puzzleKey,
  reasonSourceCount,
  reasonSourceHash,
} from "./wrong-reason-hash-suite";
import RECORDED from "./wrong-reason-moves.json";
import { calledLine, isRead, reasonKind } from "./wrong-reason-suite";

const PUZZLES = JANGGI_PUZZLE_SETS.flatMap(
  (s): readonly JanggiPuzzle[] => s.puzzles,
);
const puzzleOf = (id: string) =>
  PUZZLES.find((p) => p.id === id) as JanggiPuzzle;
const boardOfPuzzle = (id: string) => puzzleState(puzzleOf(id)).board;

/** 화면이 고르는 까닭. null이면 묶음의 기본 글 */
const reasonOf = (id: string, move: string) =>
  materialWrong(puzzleOf(id), boardOfPuzzle(id), parseMove(move));

const boardOf = (pieces: Record<string, string>): Board => {
  const board: string[] = Array(90).fill("");
  for (const [at, piece] of Object.entries(pieces)) board[pointAt(at)] = piece;
  return board as Board;
};

describe("기물 점수 읽기", () => {
  const kings = { "14": "hK", "96": "cK" };

  it("지키지 않은 기물은 그 값만큼 얻고, 지킨 기물은 더 싼 기물로 잡을 때만 얻는다", () => {
    // 초 차(51)가 한 상(53)을 잡는다. 둘째 판은 한 차(59)가 그 상을 지킨다
    const free = boardOf({ ...kings, "51": "cR", "53": "hE" });
    const held = boardOf({ ...kings, "51": "cR", "53": "hE", "59": "hR" });
    const now = (b: Board) => materialAfter(b, "c", -12);
    expect(materialAfter(free, "c", 0) - now(free)).toBe(3);
    expect(materialAfter(held, "c", 0) - now(held)).toBe(0);
  });

  it("두 궁이 마주 보면 기물을 더 읽지 않고 점수로 끝난다", () => {
    const facing = boardOf({ "15": "hK", "95": "cK", "51": "cR", "53": "hE" });
    expect(materialAfter(facing, "c", 3)).toBe(BY_SCORE);
    expect(materialAfter(facing, "h", 3)).toBe(-BY_SCORE);
  });

  it("두 궁이 마주 본 판이 외통이기도 하면 엔진처럼 외통이 먼저다", () => {
    // 한 궁(15)은 차 셋에 갇혔고, 초 궁(95)과 마주 본다
    const both = boardOf({
      "15": "hK",
      "95": "cK",
      "11": "cR",
      "21": "cR",
      "31": "cR",
    });
    expect(materialAfter(both, "h", 3)).toBe(-MATED);
  });
});

/** 까닭마다 그 까닭인 수. 적어 둔 기록이 아니라 판에서 다시 센다(모두 세는 것은 bench `wrong-reason.strength.ts`) */
const SAMPLES: readonly [string, string, ReasonKind | null][] = [
  ["defend-8", "76-99", "mated"],
  ["defend-3", "04-05", "called"],
  ["defend-2", "47-55", "even"],
  ["defend-5", "75-54", "more"],
  ["trade-32", "43-33", "more"],
  // 한의 상(45)이 22의 차를 바로 잡는다. 「얻는 게 없어요」도 참이지만 잃는다는 말이 먼저다
  ["pin-11", "21-22", "lost"],
  ["palace-6", "16-19", "mate"],
  // 정답이 두 수 만에 외통
  ["palace-3", "14-13", "mate"],
  ["discover-2", "15-36", "other"],
  // 잃은 뒤 다음 수에 되찾는다
  ["block-3", "94-84", "leg"],
  // 한의 다음 수에는 그대로고, 그다음 수에 기물을 잃는다
  ["defend-8", "76-59", null],
  ["defend-10", "35-25", null],
  // 3·5걸음에서는 잃지만 7걸음까지 읽으면 손해가 없다
  ["discover-2", "13-14", null],
  // 잃지도 얻지도 않는 수. 「바로 얻는 이득이 없어요」는 참이다
  ["trade-27", "94-04", null],
  // 두자마자 빅장인 수는 화면이 바로 안다
  ["defend-2", "76-68", null],
];

describe("틀린 수의 까닭 가리기", () => {
  it("기록은 지금 문제의 판과 지금 읽는 방법으로 적은 것이다", () => {
    const again =
      "까닭을 가리는 방법이나 문제의 판이 바뀌었다. bench wrong-reason.strength.ts를 UPDATE=1로 돌려 기록을 다시 적는다";
    expect(reasonSourceCount()).toBe(5);
    expect(CHECKED.source, again).toBe(reasonSourceHash());
    expect(CHECKED.puzzles, again).toEqual(
      Object.fromEntries(
        PUZZLES.filter(isRead).map((p) => [p.id, puzzleKey(p)]),
      ),
    );
  });

  it("지문에 넣는 선언은 그 선언의 코드만 통째로 뽑고, 이름이 없으면 던진다", () => {
    const source = [
      "const before = 1;",
      "/** 설명 */",
      "export function read(",
      "  a: number,",
      ") {",
      "  const b = a;",
      "",
      "  return b;",
      "}",
      "export const after = 2;",
    ].join("\n");
    expect(declarationOf(source, "read")).toBe(
      "export function read(\n  a: number,\n) {\n  const b = a;\n  return b;\n}",
    );
    expect(declarationOf(source, "after")).toBe("export const after = 2;");
    expect(() => declarationOf(source, "gone")).toThrow("gone");
  });

  it.each(SAMPLES)("%s에서 %s: %s", (id, move, kind) => {
    expect(reasonKind(puzzleOf(id), boardOfPuzzle(id), parseMove(move))).toBe(
      kind,
    );
    const recorded = (RECORDED as Record<string, Record<string, string>>)[id];
    expect(
      Object.keys(recorded ?? {}).find((k) =>
        recorded?.[k]?.split(" ").some((word) => word.split(">")[0] === move),
      ) ?? null,
    ).toBe(kind);
  });

  it("까닭을 가리는 묶음의 문제는 모두 세어 적어 두었고, 적은 수는 그 판에서 둘 수 있는 틀린 수다", () => {
    expect(Object.keys(RECORDED)).toEqual(
      PUZZLES.filter(isRead).map((p) => p.id),
    );
    for (const [id, found] of Object.entries(RECORDED)) {
      const wrong = legalMoves(boardOfPuzzle(id), "c")
        .map((m) => `${pointName(m.from)}-${pointName(m.to)}`)
        .filter((m) => m !== puzzleOf(id).solution);
      const moves = Object.values(found).flatMap((line) =>
        line.split(" ").map((word) => word.split(">")[0] as string),
      );
      expect(moves.filter((m) => !wrong.includes(m))).toEqual([]);
      expect(new Set(moves).size).toBe(moves.length);
    }
  });

  it("한이 빅장으로 이기는 수마다 적은 수순은 둘 수 있는 수로 이어지고, 마지막 수에서야 두 궁이 마주 보며 한이 앞선다", () => {
    const wrong: string[] = [];
    let count = 0;
    const recorded = RECORDED as Record<string, Record<string, string>>;
    for (const [id, found] of Object.entries(recorded))
      for (const word of found.called?.split(" ") ?? []) {
        count++;
        const [mine, ...line] = word.split(">").map(parseMove) as [Move];
        let board = applyMove(boardOfPuzzle(id), mine);
        let legal = line.length > 0;
        for (const [i, m] of (line as Move[]).entries()) {
          legal &&=
            !kingsFacing(board) &&
            legalMoves(board, i % 2 === 0 ? "h" : "c").some(
              (l) => l.from === m.from && l.to === m.to,
            );
          // 내 궁이 피해서 마주 보는 길은 장군을 받았을 때뿐이다
          if (i % 2 === 1 && i === line.length - 1)
            legal &&= inCheck(board, "c") && board[m.from] === "cK";
          board = applyMove(board, m);
        }
        if (!legal || !kingsFacing(board) || choLead(board) >= 0)
          wrong.push(`${id} ${word}`);
      }
    expect(wrong).toEqual([]);
    expect(count).toBeGreaterThan(0);
  });

  it("한이 빅장으로 이기는 수순을 판에서 다시 찾는다", () => {
    const line = (id: string, move: string) =>
      calledLine(boardOfPuzzle(id), parseMove(move)).map(
        (m) => `${pointName(m.from)}-${pointName(m.to)}`,
      );
    expect(line("defend-3", "04-05")).toEqual(["26-25"]);
    expect(line("defend-1", "39-36")).toEqual(["26-36", "17-77", "36-35"]);
    expect(line("escape-7", "53-54")).toEqual(["24-54", "04-05"]);
  });
});

describe("기물을 얻거나 지키는 문제에서 틀린 수의 글", () => {
  it.each([
    ["defend-2", "76-68", "빅장이 되어 점수로 졌어요."],
    ["defend-8", "76-99", "그 수로는 외통을 당해요."],
    ["defend-3", "04-05", "한이 빅장을 불러 점수로 이겨요."],
    ["defend-2", "47-55", "기물을 얻는 수가 있어요."],
    ["trade-32", "43-33", "기물을 더 많이 얻는 수가 있어요."],
    ["pin-11", "21-22", "그 수로는 기물을 잃어요."],
    ["palace-6", "16-19", "외통으로 이기는 수가 있어요."],
    ["block-12", "98-68", "멱을 막는 수가 아니에요."],
  ])("%s에서 %s: %s", (id, move, wrong) => {
    expect(reasonOf(id, move)?.wrong).toBe(wrong);
  });

  it("기물을 잃는 수는 묶음의 도움말 앞에 무엇을 잃는지부터 보라고 한다. 잡을까 말까는 도움말이 이미 그 말이라 붙이지 않는다", () => {
    expect(reasonOf("pin-11", "21-22")).toEqual({
      wrong: "그 수로는 기물을 잃어요.",
      hintFirst: expect.stringContaining("내 기물을 잡을 수 있는지"),
    });
    const trades = Object.keys(RECORDED).filter((id) =>
      id.startsWith("trade-"),
    );
    const lost = trades.flatMap((id) => {
      const moves = (RECORDED as Record<string, { lost?: string }>)[id]?.lost;
      return (moves?.split(" ") ?? []).map((move) => reasonOf(id, move));
    });
    expect(lost.length).toBeGreaterThan(0);
    for (const text of lost)
      expect(text).toEqual({ wrong: "그 수로는 기물을 잃어요." });
  });

  it("기본 글이 참인 수와 까닭을 가리지 않는 묶음은 화면의 글을 그대로 쓴다", () => {
    expect(reasonOf("defend-2", "47-39")).toBeNull();
    expect(reasonOf("fork-2", puzzleOf("fork-2").solution)).toBeNull();
  });

  it("두자마자 빅장이 되어 점수로 이기는 수는, 이기지만 찾는 수가 아니라고 말한다", () => {
    // 까닭을 가리는 묶음의 지금 문제에는 이런 수가 없다. 2027-01-01에 바꾼 묶인 기물 2의 옛 판이다
    const puzzle: JanggiPuzzle = {
      id: "pin-old",
      kind: "pin",
      pieces: { "23": "hN", "25": "hK", "62": "cR", "65": "cP", "95": "cK" },
      solution: "62-22",
    };
    const text = materialWrong(
      puzzle,
      puzzleState(puzzle).board,
      parseMove("65-64"),
    );
    expect(text?.wrong).toBe("이 문제에서 찾는 수가 아니에요.");
    expect(text?.wrongHint).toMatch(/^빅장이 되어 점수로는 이겨요\./);
  });

  it("빅장으로 지는 까닭은 어떻게 빅장이 되는지, 빅장의 뜻, 두 편 점수를 차례로 말한다", () => {
    const SCORE =
      /남은 기물을 세면 초는 .+점, 한은 덤 1\.5점을 더해 .+점이에요\. 한이 앞서요\.$/;
    const mine = reasonOf("defend-2", "76-68")?.wrongHint;
    expect(mine).toMatch(/^두 궁이 같은 세로줄에서/);
    expect(mine).toMatch(SCORE);
    const theirs = reasonOf("defend-3", "04-05")?.wrongHint;
    expect(theirs).toMatch(
      /^한의 궁이 25로 가서 빅장을 부를 수 있어요\. 두 궁이 같은 세로줄에서/,
    );
    expect(theirs).toMatch(SCORE);
  });

  // 둔 직후에는 초가 앞서도, 점수는 빅장이 되는 판의 것이다
  it.each([
    [
      "defend-1",
      "39-36",
      "한이 먼저 36의 차를 잡고, 그다음 빅장을 부를 수 있어요.",
    ],
    [
      "defend-3",
      "84-94",
      "한이 먼저 차를 03으로 옮기고, 그다음 빅장을 부를 수 있어요.",
    ],
    ["palace-3", "14-15", "한이 15의 차를 잡으면서 빅장을 부를 수 있어요."],
    ["block-2", "68-69", "한의 마가 68로 비켜서 빅장을 부를 수 있어요."],
    [
      "escape-7",
      "53-54",
      "한이 54의 차를 잡으며 장군을 부를 수 있어요. 내 궁이 05로 피하면 두 궁이 마주 봐 빅장이 돼요.",
    ],
  ])("%s에서 %s: %s", (id, move, calls) => {
    const hint = reasonOf(id, move)?.wrongHint ?? "";
    expect(hint.startsWith(`${calls} 두 궁이 같은 세로줄에서`)).toBe(true);
    expect(hint).toMatch(/그때 남은 기물을 세면 .+ 한이 앞서요\.$/);
  });

  it("한이 빅장을 부르지 않고 내 궁이 마주 서는 수는 「불러」라고 하지 않는다", () => {
    expect(reasonOf("escape-7", "53-54")?.wrong).toBe(
      "빅장이 되어 한이 점수로 이겨요.",
    );
  });
});
