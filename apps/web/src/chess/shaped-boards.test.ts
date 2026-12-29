// @vitest-environment node
// 모양부터 짓는 판 만들기(shaped-boards.ts)와 처음 판 기울기 거르기(start-balance.ts). 문제 판을 고르는 무거운 일은 bench
// `tactics-shaped.strength.ts`가 하고, 여기서는 만든 판이 씨앗대로 다시 나오고 문제 판 규칙을 지키며 모양이 실제로 생기는지, 모양
// 판에서 고른 문제가 기울지 않고 깔끔하며 수순 끝 값이 처음 값과 어긋나지 않는지 본다
import {
  applyMove,
  inCheck,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
  setupProblems,
  toFen,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { CHECK_DECOY, ESCAPE_DECOY, SHAPED } from "./shaped-boards";
import {
  BALANCE_MAX,
  LINE_DRIFT_MAX,
  lineDrifts,
  lineEndBalance,
  startBalance,
  tilted,
} from "./start-balance";
import { puzzleState, solutionMove } from "./study";
import { CHOSEN_LINE_IDS, chosenLine } from "./tactic-chosen-lines";
import { cleanProblems } from "./tactic-gain";
import { attacksFrom, mateNet, shapesOf, type Tactic } from "./tactics";
import { seeded } from "./tactics-select-suite";

/**
 * 판을 여러 번 만들어 보는 공통 시험의 전술. 끌어들이기(체크가 아닌 끌어들이기)는 판 만들기 2천 번에 판이 0~1개라(docs/26 6절
 * 「체크가 아닌 끌어들이기」) 공통 시험 대신 판이 나오는 씨앗을 정해 아래 따로 본다
 */
const TACTICS = (Object.keys(SHAPED) as Tactic[]).filter((t) => t !== "decoy");

/**
 * 끌어들이기 판 하나: 씨앗 24의 1,199번째 판 만들기(앞의 1,198번이 난수 16,091개를 쓴다)가 짓는 판. 난수는 그만큼 미리 뽑아 두고 판
 * 만들기는 한 번만 부른다(판 만들기 한 번이 수 ms라 1,199번을 다 돌리면 시험이 몇 초 걸린다)
 */
const DECOY_SEED = 24;
const DECOY_SKIP = 16_091;
const DECOY_FEN = "2nk3N/2ppp3/2ppp3/2q1R3/8/3K4/1B6/3N4 w - - 0 30";

type TacticPuzzle = Extract<ChessPuzzle, { kind: "tactic" }>;

/** 모양부터 짓는 판에서 고른 문제(bench `tactics-shaped.strength.ts`, docs/26 6절 「모양부터 짓는 판」). undermining-9는 지금 문제를 고친 판이지만 같은 조건으로 골랐다 */
const SHAPED_PUZZLES = [
  "undermining-9",
  "overload-10",
  "overload-11",
  "overload-12",
  "overload-13",
  "interference-1",
  "interference-9",
  "interference-10",
  "interference-11",
  "clearance-4",
  "clearance-6",
  "clearance-8",
  "clearance-9",
  "clearance-10",
  "clearance-11",
  "clearance-12",
  "xray-1",
  "xray-2",
  "xray-3",
  "xray-4",
  "xray-6",
  "xray-7",
  "xray-8",
  ...Array.from({ length: 7 }, (_, i) => `decoy-${i + 1}`),
];

const puzzleOf = (id: string) =>
  CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (x): x is TacticPuzzle => x.id === id && x.kind === "tactic",
  );

/** 씨앗 하나로 판을 `tries`번 만들어 나온 판들 */
function boards(tactic: Tactic, seed: number, tries: number) {
  const make = SHAPED[tactic];
  const rand = seeded(seed);
  return Array.from({ length: tries }, () => make?.(rand) ?? null).filter(
    (p) => p !== null,
  );
}

/**
 * 전술마다 판을 만들어 볼 횟수(시험 이름에 찍힌다). 엑스레이는 2026-12-16 폰 칸을 늘 두며 판이 드물어 열 배 만든다(적게 만들면
 * 판이 0개라 시험이 빈 목록을 견준다)
 */
const tries = (base: number) =>
  TACTICS.map((t) => [t, t === "xray" ? base * 10 : base] as const);

describe("모양부터 짓는 판", () => {
  it.each(tries(60))(
    "%s: 판을 %i번 만들면, 같은 씨앗이면 같은 판들을 만든다",
    (tactic, n) => {
      const fens = (seed: number) =>
        boards(tactic, seed, n).map((p) => `${p.board.join(",")}`);
      expect(fens(7).length).toBeGreaterThan(0);
      expect(fens(7)).toEqual(fens(7));
      expect(fens(7)).not.toEqual(fens(8));
    },
  );

  it.each(tries(120))(
    "%s: 판을 %i번 만들면, 만든 판은 규칙에 맞고, 어느 편도 체크가 아니며, 기물 수가 승급 없이 처음 판에서 나올 수 있는 만큼이다",
    (tactic, n) => {
      const made = boards(tactic, 3, n);
      expect(made.length).toBeGreaterThan(0);
      for (const pos of made) {
        expect(setupProblems(pos)).toEqual([]);
        expect(inCheck(pos.board, "w") || inCheck(pos.board, "b")).toBe(false);
        for (const [kind, max] of Object.entries({ Q: 1, R: 2, B: 2, N: 2 }))
          for (const side of ["w", "b"])
            expect(
              pos.board.filter((c) => c === `${side}${kind}`).length,
            ).toBeLessThanOrEqual(max);
      }
    },
  );

  it(`끌어들이기: 씨앗 ${DECOY_SEED}에서 난수 ${DECOY_SKIP}개 뒤 판 만들기는 늘 같은 판을 짓고, 그 판의 끌어들이기 모양 수는 체크가 아닌 룩 수 하나이며 흑이 한 수 쉬면 백이 메이트한다`, () => {
    const rand = seeded(DECOY_SEED);
    for (let i = 0; i < DECOY_SKIP; i++) rand();
    const pos = SHAPED.decoy?.(rand);
    expect(pos && toFen(pos)).toBe(DECOY_FEN);
    if (!pos) return;
    expect(setupProblems(pos)).toEqual([]);
    const shaped = legalMoves(pos).filter(
      (m) => shapesOf("decoy", pos, m).length > 0,
    );
    expect(shaped.map((m) => pos.board[m.from])).toEqual(["wR"]);
    const after = applyMove(pos, shaped[0] as Move);
    expect(inCheck(after.board, "b")).toBe(false);
    // 흑이 한 수 쉬었다고 본 판에서 백의 한 수 메이트가 있다(메이트 그물)
    expect(mateNet(after).length).toBeGreaterThan(0);
  });

  it("예전 끌어들이기 판 만들기(CHECK_DECOY): 만든 판마다 체크로 기물을 내주는 수가 있고, 흑의 받기는 모두 그 기물을 잡는 수다(잡지 않고 비킬 길이 없다)", () => {
    const rand = seeded(9);
    const made = Array.from({ length: 400 }, () => CHECK_DECOY(rand)).filter(
      (p) => p !== null,
    );
    expect(made.length).toBeGreaterThan(0);
    const forced = made.filter((pos) =>
      legalMoves(pos).some((m) => {
        if (pos.board[m.to] !== "") return false;
        const after = applyMove(pos, m);
        const replies = legalMoves(after);
        return (
          inCheck(after.board, "b") &&
          replies.length > 0 &&
          replies.every((r) => r.to === m.to)
        );
      }),
    );
    expect(
      made.filter((p) => !forced.includes(p)).map((p) => toFen(p)),
    ).toEqual([]);
  });

  it("비키면 메이트인 끌어들이기 판 만들기(ESCAPE_DECOY): 만든 판마다 체크로 내주는 끌어들이기 수가 있고, 흑이 잡지 않고 비키는 길이 있으며 비키면 백이 한 수로 메이트한다", () => {
    // 판이 드물어(씨앗 24개 × 500번에 다섯) 판 둘이 일찍 나오는 씨앗으로 본다
    const rand = seeded(19);
    const made = Array.from({ length: 360 }, () => ESCAPE_DECOY(rand)).filter(
      (p) => p !== null,
    );
    expect(made.length).toBeGreaterThan(0);
    const kept = made.filter((pos) =>
      legalMoves(pos).some((m) => {
        if (pos.board[m.to] !== "") return false;
        const after = applyMove(pos, m);
        const away = legalMoves(after).filter((r) => r.to !== m.to);
        return (
          inCheck(after.board, "b") &&
          shapesOf("decoy", pos, m).length > 0 &&
          away.length > 0 &&
          away.every((r) => {
            const next = applyMove(after, r);
            return legalMoves(next).some((w) =>
              moveToSan(next, w).endsWith("#"),
            );
          })
        );
      }),
    );
    expect(made.filter((p) => !kept.includes(p)).map((p) => toFen(p))).toEqual(
      [],
    );
  });

  it.each(tries(300))(
    "%s: 판을 %i번 만들면, 만든 판의 스물에 하나 넘게 그 전술 모양의 수가 있다(무작위 판은 수십만에 하나 꼴)",
    (tactic, n) => {
      const made = boards(tactic, 5, n);
      const shaped = made.filter((pos) =>
        legalMoves(pos).some((m) => shapesOf(tactic, pos, m).length > 0),
      );
      expect(shaped.length * 20).toBeGreaterThan(made.length);
    },
  );
});

/** 백이 노리는 흑 기물(폰·킹 말고) 둘을 혼자 지키는 흑 기물이 있는 판인가 */
function guardsTwoHunted({ board }: Position): boolean {
  const at = (side: string) =>
    [...board.keys()].filter((s) => board[s]?.startsWith(side));
  const hunted = new Set(at("w").flatMap((s) => attacksFrom(board, s)));
  const targets = at("b").filter(
    (s) => hunted.has(s) && !["bP", "bK"].includes(board[s] as string),
  );
  const guards = (s: number) =>
    at("b").filter((g) => attacksFrom(board, g).includes(s));
  const alone = targets.map(guards).filter((g) => g.length === 1);
  return new Set(alone.flat()).size < alone.length;
}

it("과부하: 만든 판 셋에 하나 넘게(나머지는 덤으로 놓은 기물이 함께 지키거나 줄을 막음), 백이 노리는 흑 기물 둘을 흑 기물 하나가 혼자 지킨다", () => {
  const made = boards("overload", 5, 300);
  const overloaded = made.filter(guardsTwoHunted);
  expect(overloaded.length / made.length).toBeGreaterThan(1 / 3);
});

describe("처음 판 기울기", () => {
  it("판 값이 어느 쪽으로든 폰 셋을 넘으면 기운 판이다", () => {
    expect(tilted(BALANCE_MAX)).toBe(false);
    expect(tilted(-BALANCE_MAX)).toBe(false);
    expect(tilted(BALANCE_MAX + 1)).toBe(true);
    expect(tilted(-BALANCE_MAX - 1)).toBe(true);
  });

  it.each(SHAPED_PUZZLES)(
    "%s(모양부터 지은 판에서 고름): 처음 판 값이 어느 쪽으로든 폰 셋을 넘지 않는다",
    (id) => {
      const p = puzzleOf(id);
      expect(p).toBeDefined();
      expect(tilted(startBalance(parseFen(p?.fen ?? "")))).toBe(false);
    },
  );

  it.each(SHAPED_PUZZLES)(
    "%s(모양부터 지은 판에서 고름): 깔끔한 판 기준(공짜로 잡히는 백 기물·첫 받기의 공짜 잡기·승급 직전 폰 없음, 전술과 상관없는 기물 둘 이하)을 모두 지킨다",
    (id) => {
      const p = puzzleOf(id) as TacticPuzzle;
      expect(
        cleanProblems(
          puzzleState(p).position,
          solutionMove(p),
          p.tactic,
          chosenLine(p),
        ),
      ).toEqual([]);
    },
  );

  it.each(SHAPED_PUZZLES)(
    "%s(모양부터 지은 판에서 고름): 정답과 판을 고를 때 쓴 수순(흑의 받기, 백의 다음 수)을 둔 판을 같은 깊이로 읽은 값이 처음 판 값과 폰 둘 넘게 어긋나지 않는다(수순이 무너지지 않는다)",
    (id) => {
      const p = puzzleOf(id) as TacticPuzzle;
      const start = parseFen(p.fen);
      const before = startBalance(start);
      const after = lineEndBalance(start, solutionMove(p), chosenLine(p));
      expect(lineDrifts(before, after), `처음 ${before} 수순 끝 ${after}`).toBe(
        false,
      );
    },
  );

  it.each(CHOSEN_LINE_IDS)(
    "%s(해설이 더 잃는 되잡기를 보임): 해설 수순 끝 값은 판을 고를 때 쓴 수순의 끝 값보다 백에 나쁘지 않다",
    (id) => {
      const p = puzzleOf(id) as TacticPuzzle;
      const start = parseFen(p.fen);
      const ends = [p.line, chosenLine(p)].map((line) =>
        lineEndBalance(start, solutionMove(p), line ?? []),
      );
      expect(p.picked).toBe(true);
      expect(ends, "둘 수 없는 수순").not.toContain(null);
      expect(ends[0]).toBeGreaterThanOrEqual(ends[1] as number);
    },
  );

  it("수순 끝 값이 처음 값과 폰 둘 넘게 다르거나 수순을 둘 수 없으면 무너진 수순이다", () => {
    expect(lineDrifts(0, LINE_DRIFT_MAX)).toBe(false);
    expect(lineDrifts(0, -LINE_DRIFT_MAX - 1)).toBe(true);
    expect(lineDrifts(100, null)).toBe(true);
  });

  it("주된 수순이 두 수(흑의 받기, 백의 다음 수)가 아니면 수순 끝 값을 세지 않고 던진다", () => {
    const p = puzzleOf("clearance-4") as TacticPuzzle;
    expect(() =>
      lineEndBalance(parseFen(p.fen), solutionMove(p), ["Kb2"]),
    ).toThrow("주된 수순은 두 수가 있어야 한다");
  });

  it("사이에 끼우기의 예전 판(백 나이트 d1이 공짜로 잡히는 판)은 처음부터 백이 폰 셋 넘게 진다", () => {
    const value = startBalance(
      parseFen("K2b4/7B/8/4B3/2k2n2/8/3q1P2/3N2r1 w - - 0 30"),
    );
    expect(value).toBeLessThan(-BALANCE_MAX);
  });
});
