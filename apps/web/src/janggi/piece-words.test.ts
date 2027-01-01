// @vitest-environment node
// 장기 글이 기물을 부르는 말: 한의 병을 졸이라 하지 않는지, 궁성 대각선으로 간 수를 그렇게 말하는지,
// 정답이 함께 구한 기물을 빠짐없이 말하는지를 모든 문제의 해설에서 판과 견준다.
import {
  applyMove,
  type Board,
  createJanggiScenario,
  type Kind,
  legalMoves,
  PIECE_VALUE,
  type Piece,
  pointAt,
  pointName,
  pseudoTargets,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { diagonalWay, pieceName, wayTo } from "./piece-words";
import { JANGGI_PUZZLE_SETS } from "./puzzles";
import {
  alsoSavedLine,
  explainSolved,
  hangingPieces,
  parseMove,
  puzzleState,
  sameMove,
} from "./study";

/** 문제마다 첫 정답을 둔 앞뒤 판과 해설 */
const solved = JANGGI_PUZZLE_SETS.flatMap((s) =>
  s.puzzles.map((p) => {
    const { board } = puzzleState(p);
    const move = parseMove(p.solution);
    return {
      id: p.id,
      kind: p.kind,
      board,
      move,
      after: applyMove(board, move),
      lines: explainSolved(p, board, move),
    };
  }),
);

const SOURCES = import.meta.glob<string>(
  ["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}", "!./piece-words.ts"],
  { query: "?raw", import: "default", eager: true },
);

describe("기물 이름", () => {
  it("초는 졸, 한은 병이고 나머지는 두 편이 같다", () => {
    expect(pieceName("cP")).toBe("졸");
    expect(pieceName("hP")).toBe("병");
    expect([pieceName("cR"), pieceName("hR")]).toEqual(["차", "차"]);
  });

  it("장기 화면 코드는 편을 모르는 이름표(KIND_NAMES)를 바로 쓰지 않는다", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20);
    expect(
      Object.entries(SOURCES)
        .filter(([, text]) => text.includes("KIND_NAMES"))
        .map(([path]) => path),
    ).toEqual([]);
  });

  it("모든 문제의 해설에서 「이름(자리)」는 두기 전이나 둔 뒤 그 자리에 선 기물의 이름이다", () => {
    const wrong: string[] = [];
    let seen = 0;
    for (const { id, board, after, lines } of solved)
      for (const [word, name, at] of lines
        .join(" ")
        .matchAll(/([궁차포마상사졸병])\((\d\d)\)/g)) {
        seen++;
        const cells = [board, after].map((b) => b[pointAt(at ?? "")] ?? "");
        if (!cells.some((c) => c !== "" && pieceName(c) === name))
          wrong.push(`${id}: ${word}`);
      }
    expect(seen).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });

  it("자리를 괄호로 적지 않는 글도 한의 병을 병이라 부른다", () => {
    const text = (id: string) =>
      solved.find((s) => s.id === id)?.lines.join(" ") ?? "";
    // 포를 노리는 것도(defend-11), 그사이 잡는 것도(trade-25), 미끼도(trade-27) 한의 병이다
    expect(text("defend-11")).toContain("한의 병이 포(82)를");
    expect(text("trade-25")).toContain("한의 병(47)이 처음부터 내 차(48)를");
    expect(text("trade-27")).toContain("69의 병을");
  });
});

describe("궁성 대각선으로 간 수", () => {
  const KINGS: Record<string, Piece> = { "95": "cK", "24": "hK" };
  const way = (piece: Piece, from: string, to: string) =>
    wayTo(createJanggiScenario({ pieces: { ...KINGS, [from]: piece } }).board, {
      from: pointAt(from),
      to: pointAt(to),
    });

  it("차·포·졸이 비스듬히 가면 길을 말하고, 곧게 가거나 마·상·사면 자리만 말한다", () => {
    expect(way("cR", "86", "04")).toBe("궁성 대각선을 따라 04로");
    expect(way("cP", "36", "25")).toBe("궁성 대각선을 따라 25로");
    expect(way("cC", "36", "14")).toBe("궁성 대각선을 따라 14로");
    expect(way("cR", "86", "06")).toBe("06으로");
    expect(way("cN", "86", "65")).toBe("65로");
    expect(way("cE", "86", "54")).toBe("54로");
    expect(way("cA", "86", "95")).toBe("95로");
  });

  it("정답이 궁성 대각선으로 간 문제의 해설은 모두 그 길을 말하고, 다른 문제는 말하지 않는다", () => {
    const first = solved.filter((s) => s.kind !== "mate");
    const along = first.filter((s) => diagonalWay(s.board, s.move) !== "");
    expect(along.length).toBeGreaterThan(0);
    expect(
      first
        .filter((s) => s.lines.some((l) => l.includes("궁성 대각선을 따라")))
        .map((s) => s.id),
    ).toEqual(along.map((s) => s.id));
  });
});

describe("정답이 함께 구한 기물", () => {
  const TOLD =
    /한의 (.+)[이가] 내 (.)\((\d\d)\)도 노리고 있었어요\. .*내 .도 구해요\.$/;
  const told = solved.flatMap((s) =>
    s.lines.flatMap((l) => {
      const [, by, , at] = TOLD.exec(l) ?? [];
      return by && at ? [{ ...s, by, at: pointAt(at) }] : [];
    }),
  );

  it("장군 풀기·멱 막기에서 구한 기물이 더 있는 문제에만 나온다", () => {
    expect(told.map((s) => `${s.id} ${pointName(s.at)}`)).toEqual([
      "escape-1 59",
      "escape-3 76",
      "escape-16 85",
      "escape-20 95",
      "escape-17 74",
      "escape-12 83",
      "escape-18 45",
      "escape-19 42",
      "block-11 27",
      "block-2 68",
      "block-12 98",
    ]);
  });

  it("구한 기물이 스스로 움직이지 않았으면 옮긴 기물이 어떻게 구했는지 말한다", () => {
    expect(
      told
        .filter((s) => s.at !== s.move.from)
        .map((s) => `${s.id} ${s.lines.at(-1)}`),
    ).toEqual([
      "escape-16 한의 마(06)가 내 차(85)도 노리고 있었어요. 96의 궁이 그 마의 멱을 막아 내 차도 구해요.",
    ]);
  });

  // 지금 문제에는 멱을 막은 것뿐이라, 나머지는 작은 판으로 본다. 한의 기물이 초의 차 55를 노린다
  it.each([
    ["상의 멱", { "87": "hE" }, "85-66", "cN", "66의 마가 그 상의 멱을 막아"],
    ["차의 길", { "51": "hR" }, "63-53", "cP", "53의 졸이 그 차의 길을 막아"],
    [
      "포의 길",
      { "51": "hC", "52": "hP" },
      "63-53",
      "cP",
      "53의 졸이 그 포의 길을 막아",
    ],
    ["지키기", { "34": "hN" }, "75-65", "cP", "65의 졸이 지켜서"],
    ["스스로 비킴", { "34": "hN" }, "55-15", "cR", "이 수로"],
    ["노린 기물을 잡음", { "34": "hN" }, "37-34", "cR", "이 수로"],
    ["포의 다리를 치움", { "51": "hC", "53": "cP" }, "53-43", "cP", "이 수로"],
  ])("구한 까닭: %s", (_name, pieces, text, moved, how) => {
    const move = parseMove(text);
    const board: string[] = Array(90).fill("");
    board[pointAt("55")] = "cR";
    for (const [at, piece] of Object.entries(pieces))
      board[pointAt(at)] = piece;
    board[move.from] = moved;
    const at = pointAt("55");
    const by = pointAt(Object.keys(pieces)[0] as string);
    expect(pseudoTargets(board as Board, by)).toContain(at);
    expect(
      alsoSavedLine(board as Board, move, { at, attackers: [by] }, "이 수로"),
    ).toMatch(new RegExp(`도 노리고 있었어요\\. ${how} 내 차도 구해요\\.$`));
  });

  it.each<[string, Record<string, Piece>, string, string, string]>([
    [
      "길을 비켜 줘 뒤의 차가 지킴",
      {
        "94": "cK",
        "95": "cR",
        "75": "cP",
        "55": "cN",
        "15": "hK",
        "24": "hA",
        "51": "hR",
      },
      "75-76",
      "51",
      "55",
    ],
    [
      "노리던 차를 묶음",
      {
        "94": "cK",
        "61": "cR",
        "85": "cA",
        "49": "cN",
        "35": "hK",
        "45": "hR",
      },
      "61-65",
      "45",
      "49",
    ],
    [
      "노리던 마를 묶음(되잡을 수도 있지만 한이 잡지 못한다)",
      { "94": "cK", "61": "cR", "66": "cN", "35": "hK", "45": "hN" },
      "61-65",
      "45",
      "66",
    ],
  ])(
    "옮긴 기물이 되잡아 지킨 것이 아니면 지킨다고 하지 않는다: %s",
    (_name, pieces, text, by, at) => {
      const { board } = createJanggiScenario({ pieces });
      const threat = { at: pointAt(at), attackers: [pointAt(by)] };
      expect(
        alsoSavedLine(board, parseMove(text), threat, "이 수로"),
      ).toContain("노리고 있었어요. 이 수로 내 마도 구해요.");
    },
  );

  it("장군 풀기·멱 막기는 정답으로 위험을 벗어난 큰 기물을 모두 해설에 적는다", () => {
    const missing = solved
      .filter((s) => s.kind === "escape" || s.kind === "block")
      .flatMap((s) => {
        const text = s.lines.join(" ");
        const left = hangingPieces(s.after).map((t) => t.at);
        return hangingPieces(s.board)
          .filter(
            (t) => !left.includes(t.at === s.move.from ? s.move.to : t.at),
          )
          .filter((t) => !text.includes(`(${pointName(t.at)})`))
          .map((t) => `${s.id} ${pointName(t.at)}`);
      });
    expect(missing).toEqual([]);
  });

  it.each(told.map((s) => [s.id, s] as const))(
    "%s: 적은 기물이 정말 노리고 있었고, 정답을 두면 잡혀도 손해가 없으며, 다른 수로는(장군 풀기는 모두, 멱 막기는 절반 가까이) 그대로 위험하다",
    (_id, s) => {
      const aimers = hangingPieces(s.board).find((t) => t.at === s.at);
      expect(
        aimers?.attackers.map(
          (a) => `${pieceName(s.board[a] ?? "")}(${pointName(a)})`,
        ),
      ).toEqual(s.by.split("·"));
      // 둔 뒤: 한이 그 기물을 잡는 수마다, 내가 되잡고 잃은 것보다 적지 않게 얻는다
      const now = s.at === s.move.from ? s.move.to : s.at;
      const value = (cell: string | undefined) =>
        PIECE_VALUE[(cell as string)[1] as Kind];
      for (const take of legalMoves(s.after, "h").filter((m) => m.to === now)) {
        const next = applyMove(s.after, take);
        expect(legalMoves(next, "c").some((m) => m.to === now)).toBe(true);
        expect(value(s.after[take.from])).toBeGreaterThanOrEqual(
          value(s.after[now]),
        );
      }
      // 장군을 푸는 다른 수는 모두, 멱 막기는 절반 가까이에서 그 기물이 여전히 위험하다
      const others = legalMoves(s.board, "c").filter(
        (m) => !sameMove(m, s.move),
      );
      const lost = others.filter((m) =>
        hangingPieces(applyMove(s.board, m)).some(
          (t) => t.at === (m.from === s.at ? m.to : s.at),
        ),
      );
      if (s.kind === "escape") expect(lost).toHaveLength(others.length);
      else expect(lost.length).toBeGreaterThan(others.length * 0.45);
    },
  );
});
