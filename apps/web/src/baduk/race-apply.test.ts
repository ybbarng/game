// @vitest-environment node
/*
 * 수상전 응용: 끝까지 두어 따내기(docs/25 7-1). 판마다 엔진으로 본다.
 * - 첫 수는 정답 하나뿐이고, 그 뒤로 흑의 모든 수에 대해 백이 가장 오래 버티게 받을 때(`defenseFor` → 엔진 `raceDefense`)
 *   판정이 맞다고 하는 수만 백 무리를 따내고, 판정이 틀리다고 하는 수(쉬기·정한 자리 밖 포함)는 백이 먼저 흑 무리를 따낸다
 * - 둘째 수부터 맞는 수는 백의 바깥 공배가 남아 있으면 그것뿐이고, 공동 공배는 바깥 공배를 다 메운 뒤에만 맞다
 * - 첫 수 갈래(길목 막기·끊기·수 늘리기)의 까닭: 백이 먼저 그 자리에 두면 흑이 진다
 * - 해설에 쓴 사실(공배 수, 백이 먼저 단수, 따내는 수는 공동 공배, 따내는 돌 수)을 모든 맞는 수순에서 다시 센다
 * 두 무리가 벽과 이어지지 않는지와 첫 수가 하나뿐인지는 다른 수상전과 함께 race-apart.test.ts가 본다
 */
import {
  type BadukState,
  groupOf,
  pointName,
  raceAfter,
  raceWinner,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { koFree } from "./ko-free";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import { isRaceApply, type RaceApply, raceApplyFacts } from "./race-apply";
import {
  defenseFor,
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  raceDepth,
  raceProblem,
  solutionOf,
} from "./study";
import { explainSolved } from "./study-explain";

const set = BADUK_PUZZLE_SETS.find((s) => s.id === "race-apply");
const applies = (set?.puzzles ?? []).filter(isRaceApply);
const rows = applies.map((p) => [p.id, p] as const);
const name = (p: number) => pointName(p, PUZZLE_SIZE);
const names = (ps: readonly number[]) =>
  [...ps].sort((a, b) => a - b).map(name);

/** 흑 차례 판 하나: 흑이 둔 수들, 그 판에서 맞다고 판정한 수, 백 응수 */
interface Node {
  line: number[];
  state: BadukState;
  right: number[];
}

/**
 * 정답 길 나무: 처음 판부터 판정이 맞다고 하는 흑 수를 모두 따라가고, 백은 문제 화면과 같은 응수(`defenseFor`)로 받는다.
 * 흑 차례 판마다 흑의 모든 수(정한 자리의 빈 점과 쉬기)를 두어 보고, 판정과 엔진 결과가 맞는지 함께 본다
 */
function playOut(p: RaceApply): { nodes: Node[]; lines: number[][] } {
  const prob = raceProblem(p);
  const depth = raceDepth(p);
  const nodes: Node[] = [];
  const lines: number[][] = [];
  const walk = (state: BadukState, line: number[]) => {
    if (nodes.length > 50) throw new Error(`${p.id}: 나무가 너무 크다`);
    const right: number[] = [];
    for (const at of prob.area) {
      if (state.board[at] !== 0 || !tryPlace(state.board, at, 1).ok) continue;
      const verdict = judgeMove(p, state, at, line.length);
      const placed = tryPlace(state.board, at, 1);
      const captured = placed.ok && placed.board[prob.white] !== 2;
      const result = captured ? 1 : raceAfter(state.board, prob, at, depth);
      // 판정이 맞다고 하는 수는 흑이 끝내 따내고, 틀리다고 하는 수는 백이 먼저 흑 무리를 따낸다(빅·못 가림 없음)
      expect([at, verdict === "wrong" ? 2 : 1]).toEqual([at, result]);
      if (verdict !== "wrong") right.push(at);
      if (verdict === "solved") {
        expect(captured).toBe(true);
        lines.push([...line, at]);
      }
    }
    // 쉬기(정한 자리 밖에 두는 것과 같다)는 백이 먼저 따낸다
    expect(raceAfter(state.board, prob, null, depth)).toBe(2);
    nodes.push({ line, state, right });
    for (const at of right) {
      const mine = step(state, 0, { type: "place", at });
      if (!mine.ok) throw new Error(mine.error);
      if (mine.state.board[prob.white] !== 2) continue;
      const reply = defenseFor(p, mine.state, line.length);
      // 백은 쉬지 않고 흑 공배 하나를 메운다
      expect(reply.type).toBe("place");
      if (reply.type !== "place") continue;
      const before = groupOf(mine.state.board, prob.black).liberties;
      expect(before).toContain(reply.at);
      const theirs = step(mine.state, 1, reply);
      if (!theirs.ok) throw new Error(theirs.error);
      walk(theirs.state, [...line, at]);
    }
  };
  walk(puzzleState(p), []);
  return { nodes, lines };
}

// 나무는 시험 안에서 처음 쓸 때 만들고 다시 쓴다(만들다 확인이 틀리면 그 시험이 실패한다)
const trees = new Map<string, ReturnType<typeof playOut>>();
const treeOf = (p: RaceApply) => {
  const known = trees.get(p.id);
  if (known) return known;
  const tree = playOut(p);
  trees.set(p.id, tree);
  return tree;
};

describe("수상전 응용: 묶음", () => {
  it("문제가 여덟 개이고 첫 수 갈래는 길목 막기 넷·끊기 둘·수 늘리기 둘이다", () => {
    expect(applies).toHaveLength(8);
    const count = (lead: string) =>
      applies.filter((p) => p.playOut === lead).length;
    expect([count("block"), count("cut"), count("extend")]).toEqual([4, 2, 2]);
  });

  it("정답 둘레 모양(두 칸·세 칸 안)이 판 대칭으로도 모두 다르고, 정답 자리도 모두 다르다", () => {
    for (const r of [2, 3]) {
      const keys = applies.map((p) =>
        shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p), r),
      );
      expect(new Set(keys).size).toBe(applies.length);
    }
    expect(new Set(applies.map((p) => p.solution)).size).toBe(applies.length);
  });

  it.each(rows)(
    "%s: 정한 자리 안에서 어떤 차례로 두어도 패 모양이 생기지 않는다",
    (_id, p) => {
      expect(koFree(puzzleState(p).board, raceProblem(p).area)).toBe(true);
    },
  );
});

describe("수상전 응용: 처음 판", () => {
  it.each(rows)(
    "%s: 공동 공배는 하나이고, 바깥 공배 수는 막기·끊기면 흑과 백이 같고 수 늘리기면 흑이 하나 적다",
    (_id, p) => {
      const f = raceApplyFacts(p);
      expect(f.shared).toHaveLength(1);
      const blackOut = f.black.length - 1;
      const whiteOut = f.white.length - 1;
      expect(blackOut).toBe(p.playOut === "extend" ? whiteOut - 1 : whiteOut);
    },
  );

  it.each(rows)(
    "%s: 첫 수 자리는 막기·끊기면 백의 바깥 공배, 수 늘리기면 흑의 바깥 공배이고, 백이 먼저 그 자리에 두면 흑이 진다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const prob = raceProblem(p);
      const f = raceApplyFacts(p);
      const own = p.playOut === "extend" ? f.black : f.white;
      const other = p.playOut === "extend" ? f.white : f.black;
      expect(own).toContain(f.first);
      expect(other).not.toContain(f.first);
      const theirs = tryPlace(board, f.first, 2);
      if (!theirs.ok) throw new Error(theirs.error);
      expect(raceWinner(theirs.board, prob, 1, raceDepth(p))).toBe(2);
    },
  );

  it.each(rows.filter(([, p]) => p.playOut === "block"))(
    "%s(막기): 백이 먼저 정답 자리에 두면 정한 자리 밖(넓은 곳)에 공배가 생긴다",
    (_id, p) => {
      const prob = raceProblem(p);
      const theirs = tryPlace(puzzleState(p).board, solutionOf(p), 2);
      if (!theirs.ok) throw new Error(theirs.error);
      const libs = groupOf(theirs.board, prob.white).liberties;
      expect(libs.some((l) => !prob.area.includes(l))).toBe(true);
    },
  );

  it.each(rows.filter(([, p]) => p.playOut !== "block"))(
    "%s(끊기·수 늘리기): 정답 자리에 이으면 활로가 모두 정한 자리 안인 약한 돌과 이어져 공배가 둘 넘게 는다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const prob = raceProblem(p);
      const f = raceApplyFacts(p);
      expect(f.weak.length).toBeGreaterThan(0);
      for (const s of f.weak)
        expect(
          groupOf(board, s).liberties.every((l) => prob.area.includes(l)),
        ).toBe(true);
      const before = p.playOut === "cut" ? f.white.length : f.black.length;
      expect(f.libsAfter).toBeGreaterThanOrEqual(before + 2);
    },
  );
});

describe("수상전 응용: 끝까지 두기", () => {
  it.each(rows)(
    "%s: 첫 수는 정답 하나뿐이고, 둘째 수부터 맞는 수는 백의 바깥 공배가 남아 있으면 그것뿐, 다 메운 뒤에는 공동 공배뿐이다",
    (_id, p) => {
      const prob = raceProblem(p);
      const { nodes } = treeOf(p);
      for (const node of nodes) {
        if (node.line.length === 0) {
          expect(names(node.right)).toEqual([p.solution]);
          continue;
        }
        const board = node.state.board;
        const wl = groupOf(board, prob.white).liberties;
        const bl = groupOf(board, prob.black).liberties;
        const outside = wl.filter((l) => !bl.includes(l));
        const shared = wl.filter((l) => bl.includes(l));
        expect(names(node.right)).toEqual(
          names(outside.length > 0 ? outside : shared),
        );
      }
    },
  );

  it.each(rows)(
    "%s: 바깥 공배가 남았을 때 공동 공배를 메우면 백이 먼저 흑 무리를 따내는 자리가 둘째 수 뒤에 있다",
    (_id, p) => {
      const prob = raceProblem(p);
      const traps = treeOf(p).nodes.filter((node) => {
        if (node.line.length === 0) return false;
        const board = node.state.board;
        const wl = groupOf(board, prob.white).liberties;
        const bl = groupOf(board, prob.black).liberties;
        const shared = wl.filter((l) => bl.includes(l));
        return (
          wl.some((l) => !bl.includes(l)) &&
          shared.length > 0 &&
          shared.every((s) => raceAfter(board, prob, s, raceDepth(p)) === 2)
        );
      });
      expect(traps.length).toBeGreaterThan(0);
    },
  );

  it.each(rows)(
    "%s: 모든 맞는 수순은 첫 수 → 처음 판의 백 바깥 공배(첫 수 빼고)를 모두 → 공동 공배로 따내기이고, 바깥 공배를 다 메우면 백이 먼저 단수다",
    (_id, p) => {
      const prob = raceProblem(p);
      const f = raceApplyFacts(p);
      const { lines } = treeOf(p);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line[0]).toBe(f.first);
        expect(names(line.slice(1, -1))).toEqual(names(f.outside));
        expect(names(line.slice(-1))).toEqual(names(f.shared));
      }
      // 바깥 공배를 다 메운 흑 차례 판: 흑이 마지막 바깥 공배를 두면 백은 단수, 흑은 공배가 둘 넘는다
      for (const node of treeOf(p).nodes) {
        const board = node.state.board;
        const wl = groupOf(board, prob.white).liberties;
        const bl = groupOf(board, prob.black).liberties;
        const outside = wl.filter((l) => !bl.includes(l));
        if (node.line.length === 0 || outside.length !== 1) continue;
        const placed = tryPlace(board, outside[0] as number, 1);
        if (!placed.ok) throw new Error(placed.error);
        expect(groupOf(placed.board, prob.white).liberties).toHaveLength(1);
        expect(
          groupOf(placed.board, prob.black).liberties.length,
        ).toBeGreaterThanOrEqual(2);
      }
    },
  );
});

describe("수상전 응용: 판정", () => {
  it.each(rows)(
    "%s: 둘째 수부터도 정한 자리 밖(공배가 아닌 곳)에 두면 틀린 수다(쉬기와 같아 백이 먼저 따낸다)",
    (_id, p) => {
      const prob = raceProblem(p);
      const second = treeOf(p).nodes.find((n) => n.line.length === 1);
      if (!second) throw new Error(`${p.id}: 둘째 수 판이 없다`);
      const away = second.state.board.findIndex(
        (c, at) => c === 0 && !prob.area.includes(at),
      );
      expect(judgeMove(p, second.state, away, 1)).toBe("wrong");
    },
  );
});

describe("수상전 응용: 해설", () => {
  it("첫 문제 해설은 공배·공동 공배·길목·바깥 공배 먼저를 판에서 센 대로 말한다", () => {
    const p = applies[0] as RaceApply;
    const f = raceApplyFacts(p);
    const last = f.shared[0] as number;
    expect(
      explainSolved(p, puzzleState(p).board, last, f.outside.length + 2),
    ).toEqual([
      "B2 흑 무리의 공배는 B1·C1·E1 셋, △ 백 무리의 공배는 H2·E1·G1 셋이에요. 그 가운데 E1이 두 무리가 함께 쓰는 공동 공배예요.",
      "H2는 백이 넓은 빈 곳으로 나갈 길목이에요. 백이 먼저 H2로 나가면 흑이 잡을 수 없어, H2를 먼저 막았어요.",
      "그다음 백의 바깥 공배 G1을 메우자 백 무리가 먼저 단수가 됐어요. 공동 공배 E1은 마지막에 메워 백 네 점을 따냈어요.",
      "바깥 공배가 남았을 때 공동 공배부터 메우면 흑 공배도 함께 줄어, 백이 먼저 흑 무리를 따내요.",
    ]);
  });

  it.each(rows)(
    "%s: 해설의 공배 목록·이어지는 약한 돌·따내는 돌 수가 판에서 센 값이다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const prob = raceProblem(p);
      const f = raceApplyFacts(p);
      const lines = explainSolved(p, board, f.shared[0] as number, 3);
      const text = lines.join(" ");
      expect(text).toContain(
        `${p.mine} 흑 무리의 공배는 ${names(groupOf(board, prob.black).liberties).join("·")} `,
      );
      expect(text).toContain(
        `백 무리의 공배는 ${names(groupOf(board, prob.white).liberties).join("·")} `,
      );
      expect(text).toContain(`바깥 공배 ${names(f.outside).join("·")}`);
      if (p.playOut !== "block")
        expect(text).toContain(names(f.weak).join("·"));
      // 따내는 돌 수: 마지막 수를 두면 실제로 따내지는 백 돌 수
      const line = treeOf(p).lines[0] as number[];
      let state = puzzleState(p);
      for (const [i, at] of line.entries()) {
        const mine = step(state, 0, { type: "place", at });
        if (!mine.ok) throw new Error(mine.error);
        if (i === line.length - 1) {
          expect(mine.state.prisoners[1] - state.prisoners[1]).toBe(f.stones);
          break;
        }
        const theirs = step(mine.state, 1, defenseFor(p, mine.state, i));
        if (!theirs.ok) throw new Error(theirs.error);
        state = theirs.state;
      }
    },
  );
});
