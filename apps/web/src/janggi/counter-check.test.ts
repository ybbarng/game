// 장기 수 배우기 「막으며 장군 되받기」 묶음이 이름대로 풀리는 판인지 본다(docs/60-curriculum-janggi.md 2-2).
// 정답이 막기이면서 장군인지, 장군을 거는 기물이 해설이 말하는 기물인지, 한의 모든 받는 수 뒤에 해설이 말하는
// 기물을 해설 점수만큼 얻는지, 처음 판이 합법이고 이미 외통·공짜 기물이 없는지를 판에서 다시 센다.
// 제품의 판정 함수(counterCheck·counterTarget) 결과만 믿지 않도록, 줄·멱·다리와 받는 수마다의 이득은 이 파일이 따로 센다.
import { negamax } from "@game/janggi-ai";
import {
  applyMove,
  attacked,
  type Board,
  type Cell,
  inCheck,
  isCheckmate,
  kingsFacing,
  legalMoves,
  type Move,
  materialScore,
  pointAt,
  pointName,
  pseudoTargets,
  xyOf,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import {
  counterCheck,
  counterTarget,
  explainCounter,
  parseMove,
  puzzleState,
  worstGain,
} from "./study";

/**
 * 판마다 해설이 말하는 사실. 자리는 처음 판(장군 부른 기물·막은 자리)과 정답 뒤 판(장군 거는 기물·얻는 기물) 기준
 * - checker: 초 궁에 장군을 부른 한 기물, block: 막은 자리, giver: 정답 뒤 한 궁에 장군을 부르는 초 기물
 * - how: 옮긴 기물 자신(self) · 옮긴 기물을 다리로 쓰는 포(bridge) · 옮긴 기물이 비켜 길이 열림(open)
 * - target: 한이 장군을 푸느라 지키지 못해 초가 다음 차례에 잡는 한 기물
 */
const FACTS: Record<
  string,
  {
    checker: [string, Cell];
    block: string;
    giver: [string, Cell];
    how: "self" | "bridge" | "open";
    target: [string, Cell];
  }
> = {
  "counter-1": {
    checker: ["24", "hC"],
    block: "54",
    giver: ["54", "cN"],
    how: "self",
    target: ["72", "hR"],
  },
  "counter-2": {
    checker: ["15", "hC"],
    block: "25",
    giver: ["25", "cP"],
    how: "self",
    target: ["15", "hC"],
  },
  "counter-3": {
    checker: ["05", "hN"],
    block: "95",
    giver: ["95", "cR"],
    how: "self",
    target: ["05", "hN"],
  },
  "counter-4": {
    checker: ["74", "hE"],
    block: "84",
    giver: ["84", "cC"],
    how: "self",
    target: ["77", "hC"],
  },
  "counter-5": {
    checker: ["89", "hR"],
    block: "86",
    giver: ["96", "cC"],
    how: "bridge",
    target: ["02", "hR"],
  },
  "counter-6": {
    checker: ["76", "hE"],
    block: "95",
    giver: ["05", "cC"],
    how: "bridge",
    target: ["03", "hN"],
  },
  "counter-7": {
    checker: ["77", "hE"],
    block: "76",
    giver: ["96", "cC"],
    how: "bridge",
    target: ["43", "hN"],
  },
  "counter-8": {
    checker: ["65", "hN"],
    block: "75",
    giver: ["19", "cR"],
    how: "open",
    target: ["03", "hC"],
  },
  "counter-9": {
    checker: ["54", "hR"],
    block: "64",
    giver: ["95", "cC"],
    how: "open",
    target: ["54", "hR"],
  },
  "counter-10": {
    checker: ["16", "hC"],
    block: "66",
    giver: ["04", "cR"],
    how: "open",
    target: ["03", "hC"],
  },
};

const set = JANGGI_PUZZLE_SETS.find((s) => s.id === "counter");
const puzzles = set?.puzzles ?? [];
const rows = puzzles.map((p) => [p.id, p] as const);
const name = (m: Move) => `${pointName(m.from)}-${pointName(m.to)}`;

function facts(p: JanggiPuzzle) {
  const f = FACTS[p.id];
  if (!f) throw new Error(`사실 표에 없는 문제: ${p.id}`);
  return f;
}

function setup(p: JanggiPuzzle) {
  const board = puzzleState(p).board;
  const move = parseMove(p.solution);
  return { board, move, after: applyMove(board, move) };
}

/** 이 칸을 노리는 그 편 기물 자리 */
const attackersOf = (board: Board, at: number, side: "c" | "h") =>
  board.flatMap((c, from) =>
    c.startsWith(side) && pseudoTargets(board, from).includes(at)
      ? [pointName(from)]
      : [],
  );

/** `at`이 `a`와 `b` 사이 같은 가로줄·세로줄 위에 있나(끝은 빼고) */
function onLineBetween(a: number, b: number, at: number): boolean {
  const [ax, ay] = xyOf(a);
  const [bx, by] = xyOf(b);
  const [x, y] = xyOf(at);
  if (ax === bx && x === ax)
    return y > Math.min(ay, by) && y < Math.max(ay, by);
  if (ay === by && y === ay)
    return x > Math.min(ax, bx) && x < Math.max(ax, bx);
  return false;
}

/** 마·상이 이 자리에서 저 자리로 갈 때 지나는 칸(멱). 마는 곧게 한 칸, 상은 거기에 비스듬히 한 칸 더 */
function legs(from: number, to: number, kind: "N" | "E"): number[] {
  const [fx, fy] = xyOf(from);
  const [tx, ty] = xyOf(to);
  const dx = tx - fx;
  const dy = ty - fy;
  const straight: [number, number] =
    Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
  const first = [fx + straight[0], fy + straight[1]] as const;
  const at = (x: number, y: number) => y * 9 + x;
  if (kind === "N") return [at(...first)];
  const diag = [
    first[0] + Math.sign(dx - straight[0]),
    first[1] + Math.sign(dy - straight[1]),
  ] as const;
  return [at(...first), at(...diag)];
}

/** 처음 판이 실제 장기에서 나올 수 있는 놓임인가: 궁·사는 제 궁성, 졸은 제 출발 줄보다 뒤로 가지 않고, 기물 수는 상차림을 넘지 않는다 */
function legalPlacement(board: Board): string[] {
  const problems: string[] = [];
  const count = new Map<string, number>();
  board.forEach((cell, at) => {
    if (cell === "") return;
    count.set(cell, (count.get(cell) ?? 0) + 1);
    const [x, y] = xyOf(at);
    const side = cell[0];
    const kind = cell[1];
    const palace = x >= 3 && x <= 5 && (side === "h" ? y <= 2 : y >= 7);
    if ((kind === "K" || kind === "A") && !palace)
      problems.push(`${pointName(at)} ${cell}: 궁성 밖`);
    if (kind === "P" && (side === "c" ? y > 6 : y < 3))
      problems.push(`${pointName(at)} ${cell}: 졸이 출발 줄보다 뒤`);
  });
  for (const [cell, n] of count) {
    const max = cell[1] === "K" ? 1 : cell[1] === "P" ? 5 : 2;
    if (n > max) problems.push(`${cell} ${n}개`);
  }
  if (!count.has("cK") || !count.has("hK")) problems.push("궁이 없다");
  return problems;
}

/** 초가 이 자리의 한 기물을 잡을 수 있고 지키는 한 기물이 없나 */
function freeToTake(board: Board, at: number, piece: Cell): boolean {
  if (board[at] !== piece) return false;
  if (!legalMoves(board, "c").some((m) => m.to === at)) return false;
  const probe = [...board];
  probe[at] = "cP";
  return !attacked(probe, at, "h");
}

const score = (board: Board, m: Move, depth: number) =>
  -negamax(applyMove(board, m), "h", depth, -Infinity, Infinity, {
    bikjangScore: true,
  });

describe("막으며 장군 되받기 묶음", () => {
  it("문제가 열 개이고, 막은 기물 자신·포의 다리·열린 길로 장군을 거는 판이 4·3·3개다", () => {
    expect(puzzles.map((p) => p.id)).toEqual(Object.keys(FACTS));
    const hows = puzzles.map((p) => facts(p).how);
    expect([
      hows.filter((h) => h === "self").length,
      hows.filter((h) => h === "bridge").length,
      hows.filter((h) => h === "open").length,
    ]).toEqual([4, 3, 3]);
  });

  it("장군 부른 한 기물은 차·포·마·상 넷이 모두 나오고, 막는 초 기물은 다섯 종류 넘게 나온다", () => {
    const checkers = new Set(puzzles.map((p) => facts(p).checker[1]));
    expect([...checkers].sort()).toEqual(["hC", "hE", "hN", "hR"]);
    const movers = new Set(
      puzzles.map((p) => p.pieces[p.solution.split("-")[0] ?? ""]),
    );
    expect(movers.size).toBeGreaterThanOrEqual(5);
  });

  it("두 궁은 궁성 왼쪽·가운데·오른쪽 세로줄에 고루 놓인다", () => {
    const columns = (piece: Cell) =>
      new Set(
        puzzles.map((p) => {
          const at = puzzleState(p).board.indexOf(piece);
          return pointName(at)[1];
        }),
      );
    expect([...columns("cK")].sort()).toEqual(["4", "5", "6"]);
    expect([...columns("hK")].sort()).toEqual(["4", "5", "6"]);
  });

  it("좌우를 뒤집어 같은 판을 하나로 세도 문제 수가 줄지 않는다", () => {
    const shape = (p: JanggiPuzzle, mirror: boolean) => {
      const at = (pt: string) =>
        mirror ? `${pt[0]}${10 - Number(pt[1])}` : pt;
      const pieces = Object.entries(p.pieces)
        .map(([pt, c]) => `${at(pt)}${c}`)
        .sort()
        .join(" ");
      return pieces;
    };
    const shapes = new Set(
      puzzles.map((p) => [shape(p, false), shape(p, true)].sort()[0]),
    );
    expect(shapes.size).toBe(puzzles.length);
  });

  it.each(rows)(
    "%s: 처음 판은 놓임이 합법이고, 한 기물 하나가 초 궁에 장군을 불렀으며, 이미 외통·빅장이 아니고 초가 잡을 수 있는 기물이 없다",
    (_id, p) => {
      const { board } = setup(p);
      const f = facts(p);
      expect(legalPlacement(board)).toEqual([]);
      expect(kingsFacing(board)).toBe(false);
      expect(inCheck(board, "h")).toBe(false);
      expect(attackersOf(board, board.indexOf("cK"), "h")).toEqual([
        f.checker[0],
      ]);
      expect(board[pointAt(f.checker[0])]).toBe(f.checker[1]);
      expect(isCheckmate(board, "c")).toBe(false);
      expect(legalMoves(board, "c").filter((m) => board[m.to] !== "")).toEqual(
        [],
      );
    },
  );

  it.each(rows)(
    "%s: 정답은 장군 길(마·상이면 멱)로 기물을 옮기는 막기이고, 옮긴 기물을 들어내면 장군이 살아난다",
    (_id, p) => {
      const { board, move, after } = setup(p);
      const f = facts(p);
      const king = board.indexOf("cK");
      const checker = pointAt(f.checker[0]);
      expect(pointName(move.to)).toBe(f.block);
      expect(board[move.to]).toBe("");
      expect(move.from).not.toBe(king);
      const kind = f.checker[1][1];
      if (kind === "R" || kind === "C")
        expect(onLineBetween(checker, king, move.to)).toBe(true);
      else expect(legs(checker, king, kind as "N" | "E")).toContain(move.to);
      expect(inCheck(after, "c")).toBe(false);
      const lifted = [...after];
      lifted[move.to] = "";
      expect(pseudoTargets(lifted, checker)).toContain(king);
    },
  );

  it.each(rows)(
    "%s: 정답 뒤 한 궁에 장군을 부르는 초 기물은 해설이 말하는 하나뿐이고, 옮긴 기물 자신·다리·열린 길 가운데 해설이 말하는 까닭으로 장군이다",
    (_id, p) => {
      const { board, move, after } = setup(p);
      const f = facts(p);
      const hanKing = after.indexOf("hK");
      expect(attackersOf(after, hanKing, "c")).toEqual([f.giver[0]]);
      const giver = pointAt(f.giver[0]);
      expect(after[giver]).toBe(f.giver[1]);
      const lifted = [...after];
      lifted[move.to] = "";
      if (f.how === "self") expect(giver).toBe(move.to);
      if (f.how === "bridge") {
        // 옮긴 기물이 포와 한 궁 사이의 하나뿐인 다리: 들어내면 포가 한 궁을 노리지 못한다.
        expect(f.giver[1]).toBe("cC");
        expect(onLineBetween(giver, hanKing, move.to)).toBe(true);
        expect(pseudoTargets(lifted, giver)).not.toContain(hanKing);
        expect(pseudoTargets(board, giver)).not.toContain(hanKing);
      }
      if (f.how === "open") {
        // 옮긴 기물이 떠난 자리가 장군 거는 기물과 한 궁 사이: 처음 판에서는 그 기물이 길을 막고 있었다.
        expect(giver).not.toBe(move.to);
        expect(onLineBetween(giver, hanKing, move.from)).toBe(true);
        expect(pseudoTargets(board, giver)).not.toContain(hanKing);
        expect(pseudoTargets(lifted, giver)).toContain(hanKing);
      }
      expect(counterCheck(board, move)).toEqual({
        checker: pointAt(f.checker[0]),
        giver,
        how: f.how,
      });
    },
  );

  it.each(rows)(
    "%s: 초가 둘 수 있는 수 가운데 한 궁에 장군이 되는 수는 정답 하나뿐이고, 정답 뒤 외통도 빅장도 아니다",
    (_id, p) => {
      const { board, after } = setup(p);
      const checking = legalMoves(board, "c")
        .filter((m) => inCheck(applyMove(board, m), "h"))
        .map(name);
      expect(checking).toEqual([p.solution]);
      expect(isCheckmate(after, "h")).toBe(false);
      expect(kingsFacing(after)).toBe(false);
      expect(legalMoves(board, "c").length).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(rows)(
    "%s: 한의 받는 수에 빅장이 하나도 없고, 어떻게 받아도 옮긴 기물은 그 자리에 남는다",
    (_id, p) => {
      const { move, after } = setup(p);
      const replies = legalMoves(after, "h");
      expect(replies.length).toBeGreaterThan(0);
      expect(
        replies.filter((r) => kingsFacing(applyMove(after, r))).map(name),
      ).toEqual([]);
      expect(replies.filter((r) => r.to === move.to).map(name)).toEqual([]);
    },
  );

  it.each(rows)(
    "%s: 한이 어떻게 받아도 초는 다음 차례에 해설이 말하는 기물을 잡고, 그 잡기의 이득이 해설 점수와 같다",
    (_id, p) => {
      const { board, move, after } = setup(p);
      const f = facts(p);
      const target = pointAt(f.target[0]);
      const points = Number(
        /\((\d+)점\)\.$/.exec(explainCounter(board, move)[3] ?? "")?.[1],
      );
      const balance = (b: Board) =>
        materialScore(b, "c") - materialScore(b, "h");
      // 받는 수마다 초가 그 칸으로 가는 잡기 가운데 가장 나은 이득(다시 잡히면 잡은 기물 값을 뺀다, 빅장이면 뺀다)
      const gains = legalMoves(after, "h").map((r) => {
        const b = applyMove(after, r);
        const best = Math.max(
          ...legalMoves(b, "c")
            .filter((m) => m.to === target && b[target] === f.target[1])
            .map((m) => applyMove(b, m))
            .filter((next) => !kingsFacing(next))
            .map((next) =>
              legalMoves(next, "h").some((back) => back.to === target)
                ? -Infinity
                : balance(next) - balance(board),
            ),
        );
        return [name(r), best];
      });
      expect(gains).toEqual(
        legalMoves(after, "h").map((r) => [name(r), points]),
      );
    },
  );

  it.each(rows)(
    "%s: 판정 함수가 같은 기물을 얻는 기물로 고르고, 장군이 아니었다면 한이 그 기물을 살릴 수 있었다",
    (_id, p) => {
      const { board, move, after } = setup(p);
      const f = facts(p);
      const target = pointAt(f.target[0]);
      expect(after[target]).toBe(f.target[1]);
      expect(counterTarget(board, move)).toBe(target);
      expect(worstGain(board, after)).toBeGreaterThan(0);
      // 장군을 무시하고 둘 수 있다면(궁이 잡히는 수도 둔다면) 그 기물을 살리는 수가 있다: 얻는 것은 장군 덕분이다.
      const saves = after.flatMap((cell, from) =>
        cell.startsWith("h")
          ? pseudoTargets(after, from).filter(
              (to) =>
                !freeToTake(
                  applyMove(after, { from, to }),
                  target,
                  f.target[1],
                ),
            )
          : [],
      );
      expect(saves.length).toBeGreaterThan(0);
    },
  );

  it.each(rows)(
    "%s: 두 수 앞을 읽으면 정답이 다른 모든 수보다 졸 하나 반 이상 낫고, 네 수 앞을 읽어도 맞먹는 다른 수가 없다",
    (_id, p) => {
      const { board } = setup(p);
      const moves = legalMoves(board, "c");
      const two = moves
        .map((m) => ({ m: name(m), s: score(board, m, 2) }))
        .sort((a, b) => b.s - a.s);
      expect(two[0]?.m).toBe(p.solution);
      expect((two[0]?.s ?? 0) - (two[1]?.s ?? 0)).toBeGreaterThanOrEqual(300);
      const best = score(board, parseMove(p.solution), 3);
      const rivals = moves
        .filter((m) => name(m) !== p.solution)
        .filter((m) => score(board, m, 3) >= best - 50)
        .map(name);
      expect(rivals).toEqual([]);
    },
  );

  it.each(rows)(
    "%s: 해설은 장군 부른 한 기물, 막은 자리, 장군 거는 초 기물, 공짜로 잡는 기물을 판의 자리 그대로 말한다",
    (_id, p) => {
      const { board, move } = setup(p);
      const f = facts(p);
      const lines = explainCounter(board, move);
      expect(lines).toHaveLength(5);
      expect(lines[0]).toMatch(
        new RegExp(`^한의 .\\(${f.checker[0]}\\)[이가] 장군을 불렀어요\\.$`),
      );
      expect(lines[1]).toMatch(
        new RegExp(`^내 .[을를] ${f.block}(으로|로) 옮`),
      );
      if (f.how === "self")
        expect(lines[2]).toMatch(/^막은 .[이가] 바로 한의 궁/);
      if (f.how === "bridge")
        expect(lines[2]).toContain(`다리가 되어 내 포(${f.giver[0]})가`);
      if (f.how === "open")
        expect(lines[2]).toContain(
          `${pointName(move.from)}에서 비키자, 그 자리를 지나는 내 `,
        );
      if (f.how !== "self") expect(lines[2]).toContain(`(${f.giver[0]})`);
      expect(lines[3]).toMatch(
        new RegExp(
          `^한은 장군을 푸느라 ${f.target[0]}의 .[을를] 지킬 수 없어요\\.`,
        ),
      );
    },
  );
});
