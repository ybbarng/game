// 시험 도우미(시험 파일에서만 불러 쓴다): 수상전 응용을 문제 화면처럼 끝까지 둬 보는 시험 묶음.
// 무거워서 문제를 나눠 두 파일(race-apply-play-a·b.test.ts)이 부른다(파일 하나 2초 안쪽).
import {
  type BadukState,
  boardHash,
  groupOf,
  pointName,
  raceAfter,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import { isRaceApply, type RaceApply, raceApplyFacts } from "./race-apply";
import {
  defenseFor,
  judgeMove,
  judgeRaceApply,
  PUZZLE_SIZE,
  puzzleState,
  type RaceWrong,
  raceDepth,
  raceProblem,
  selfAtariCapture,
} from "./study";

const name = (p: number) => pointName(p, PUZZLE_SIZE);
const names = (ps: readonly number[]) =>
  [...ps].sort((a, b) => a - b).map(name);

/** 흑 차례 판 하나: 흑이 둔 수들, 그 판에서 맞다고 판정한 수, 메운 돌이 스스로 단수가 되어 틀린 가르치는 자리 */
interface Node {
  line: number[];
  state: BadukState;
  right: number[];
  selfAtari: number[];
}

/**
 * 문제 화면의 백 응수(`defenseFor`). 같은 판을 여러 번 묻으므로 판 모양으로 기억해 둔다
 * (정한 자리 안에 패가 생기지 않아 같은 판이면 판 기록과 상관없이 같은 수다)
 */
const replies = new Map<string, ReturnType<typeof defenseFor>>();
function replyFor(p: RaceApply, state: BadukState, at: number) {
  const key = `${p.id}:${boardHash(state.board)}`;
  const known = replies.get(key);
  if (known) return known;
  const reply = defenseFor(p, state, at);
  replies.set(key, reply);
  return reply;
}

/**
 * 틀린 수 뒤를 끝까지 둔다: 백은 문제 화면과 같은 응수, 흑은 정한 자리 안에서 백의 바깥 공배 → 공동 공배 → 다른 빈 점 차례로
 * 스스로 단수가 되지 않는 수를 고른다(둘 곳이 없으면 쉰다). 누가 먼저 상대 무리를 따내는지 돌려준다(0은 아무도 못 따냄).
 * 판정(`raceAfter`)과 다른 길로 센다
 */
function finishAfter(p: RaceApply, start: BadukState, from: number): 0 | 1 | 2 {
  const prob = raceProblem(p);
  let state = start;
  for (let ply = 0; ply < 40; ply++) {
    if (state.board[prob.white] !== 2) return 1;
    if (state.board[prob.black] !== 1) return 2;
    if (state.phase !== "play") return 0;
    if (state.toPlay === 2) {
      const r = step(state, 1, replyFor(p, state, from + ply));
      if (!r.ok) throw new Error(r.error);
      state = r.state;
      continue;
    }
    const wl = groupOf(state.board, prob.white).liberties;
    const bl = groupOf(state.board, prob.black).liberties;
    const safe = (at: number) => {
      const t = tryPlace(state.board, at, 1);
      return (
        t.ok &&
        (t.board[prob.white] !== 2 || groupOf(t.board, at).liberties.length > 1)
      );
    };
    const at = [
      ...wl.filter((l) => !bl.includes(l)),
      ...wl.filter((l) => bl.includes(l)),
      ...prob.area,
    ].find((m) => prob.area.includes(m) && state.board[m] === 0 && safe(m));
    const r = step(
      state,
      0,
      at === undefined ? { type: "pass" } : { type: "place", at },
    );
    if (!r.ok) throw new Error(r.error);
    state = r.state;
  }
  throw new Error(`${p.id}: 40수 안에 끝나지 않는다`);
}

/**
 * 정답 길 나무: 처음 판부터 판정이 맞다고 하는 흑 수를 모두 따라가고, 백은 문제 화면과 같은 응수로 받는다.
 * 흑 차례 판마다 흑의 모든 수(정한 자리의 빈 점, 정한 자리 밖 빈 점 하나, 쉬기)를 두어 보고, 틀린 수는 판정이 돌려준 까닭
 * (`judgeRaceApply`)이 판정과 같은 기준(`raceAfter`)으로 맞는지 본다.
 * - lose: `raceAfter`가 2(백이 먼저 흑 무리를 따냄). 화면 수순 확인으로, 화면의 백 응수로 끝까지 두어도(`finishAfter`) 백이 따낸다
 * - noCapture: `raceAfter`가 0
 * - selfAtari: `raceAfter`는 1(흑이 이김)이지만 메운 흑 돌의 활로가 하나뿐이고, 백이 그 활로에 두면 실제로 그 돌을 따낸다
 */
function playOut(p: RaceApply): {
  nodes: Node[];
  lines: number[][];
  reasons: Set<RaceWrong>;
} {
  const prob = raceProblem(p);
  const depth = raceDepth(p);
  const nodes: Node[] = [];
  const lines: number[][] = [];
  const reasons = new Set<RaceWrong>();
  const walk = (state: BadukState, line: number[]) => {
    if (nodes.length > 50) throw new Error(`${p.id}: 나무가 너무 크다`);
    const right: number[] = [];
    const selfAtari: number[] = [];
    const away = state.board.findIndex(
      (c, at) => c === 0 && !prob.area.includes(at),
    );
    for (const at of [...prob.area, away]) {
      const placed = tryPlace(state.board, at, 1);
      if (state.board[at] !== 0 || !placed.ok) continue;
      const { verdict, reason } = judgeRaceApply(p, state, at, line.length);
      if (verdict === "solved") {
        expect(placed.board[prob.white]).not.toBe(2);
        lines.push([...line, at]);
      }
      if (verdict !== "wrong") {
        expect(prob.area).toContain(at);
        right.push(at);
        continue;
      }
      if (reason === undefined) throw new Error(`${p.id}: 까닭 없는 틀린 수`);
      reasons.add(reason);
      const result = raceAfter(state.board, prob, at, depth);
      const want = { lose: 2, noCapture: 0, selfAtari: 1 }[reason];
      expect([name(at), reason, result]).toEqual([name(at), reason, want]);
      if (reason === "selfAtari") {
        // 메운 돌의 활로 하나에 백이 두면 그 돌이 실제로 따인다
        const lib = selfAtariCapture(state.board, at);
        expect(lib).not.toBeNull();
        const taken = tryPlace(placed.board, lib as number, 2);
        expect(taken.ok && taken.board[at]).toBe(0);
        selfAtari.push(at);
      }
      if (reason === "lose") {
        const mine = step(state, 0, { type: "place", at });
        if (!mine.ok) throw new Error(mine.error);
        expect([name(at), finishAfter(p, mine.state, line.length)]).toEqual([
          name(at),
          2,
        ]);
      }
    }
    // 쉬기도 백이 먼저 따낸다
    expect(raceAfter(state.board, prob, null, depth)).toBe(2);
    // 맞는 수가 하나는 있다(정답 길이 막히지 않는다)
    expect(right.length).toBeGreaterThan(0);
    nodes.push({ line, state, right, selfAtari });
    for (const at of right) {
      const mine = step(state, 0, { type: "place", at });
      if (!mine.ok) throw new Error(mine.error);
      if (mine.state.board[prob.white] !== 2) continue;
      const reply = replyFor(p, mine.state, line.length);
      // 백은 쉬지 않고 흑 공배 하나를 메운다(화면 글 「백이 흑 공배를 메웠어요」)
      expect(reply.type).toBe("place");
      if (reply.type !== "place") continue;
      expect(groupOf(mine.state.board, prob.black).liberties).toContain(
        reply.at,
      );
      const theirs = step(mine.state, 1, reply);
      if (!theirs.ok) throw new Error(theirs.error);
      walk(theirs.state, [...line, at]);
    }
  };
  walk(puzzleState(p), []);
  return { nodes, lines, reasons };
}

const trees = new Map<string, ReturnType<typeof playOut>>();
/** 나무는 시험 안에서 처음 쓸 때 만들고 다시 쓴다(만들다 확인이 틀리면 그 시험이 실패한다) */
function treeOf(p: RaceApply) {
  const known = trees.get(p.id);
  if (known) return known;
  const tree = playOut(p);
  trees.set(p.id, tree);
  return tree;
}

/** 수상전 응용 문제 가운데 `ids`를 끝까지 둬 보는 시험 */
export function racePlaySuite(ids: readonly string[]) {
  const applies = (
    BADUK_PUZZLE_SETS.find((s) => s.id === "race-apply")?.puzzles ?? []
  )
    .filter(isRaceApply)
    .filter((p) => ids.includes(p.id));
  const rows = applies.map((p) => [p.id, p] as const);

  describe("수상전 응용: 끝까지 두기", () => {
    it("고른 문제가 모두 있다", () => {
      expect(applies.map((p) => p.id)).toEqual([...ids]);
    });

    it.each(rows)(
      "%s: 틀린 수의 까닭은 「백이 먼저 따낸다」와 「메운 돌이 스스로 단수」뿐이다(아무도 못 따내는 수는 없다)",
      (_id, p) => {
        expect([...treeOf(p).reasons].sort()).toEqual(
          treeOf(p).nodes.some((n) => n.selfAtari.length > 0)
            ? ["lose", "selfAtari"]
            : ["lose"],
        );
      },
    );

    it.each(rows)(
      "%s: 첫 수는 정답 하나뿐이고, 둘째 수부터 맞는 수는 백의 바깥 공배가 남아 있으면 그것뿐, 다 메운 뒤에는 공동 공배뿐이다(메운 돌이 스스로 단수가 되는 자리는 빼고, 해설이 그 차례를 짚는다)",
      (_id, p) => {
        const prob = raceProblem(p);
        const f = raceApplyFacts(p);
        for (const node of treeOf(p).nodes) {
          if (node.line.length === 0) {
            expect(names(node.right)).toEqual([p.solution]);
            continue;
          }
          const board = node.state.board;
          const wl = groupOf(board, prob.white).liberties;
          const bl = groupOf(board, prob.black).liberties;
          const outside = wl.filter((l) => !bl.includes(l));
          const lesson =
            outside.length > 0 ? outside : wl.filter((l) => bl.includes(l));
          expect(names([...node.right, ...node.selfAtari])).toEqual(
            names(lesson),
          );
          // 스스로 단수가 되는 자리는 해설이 짚은 「먼저 두면 안 되는 자리」다
          for (const s of node.selfAtari)
            expect(f.selfAtari.map((x) => x.late)).toContain(s);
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
        const { lines, nodes } = treeOf(p);
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) {
          expect(line[0]).toBe(f.first);
          expect(names(line.slice(1, -1))).toEqual(names(f.outside));
          expect(names(line.slice(-1))).toEqual(names(f.shared));
        }
        // 바깥 공배가 하나 남은 흑 차례 판: 흑이 그것을 메우면 백은 단수, 흑은 공배가 둘 넘는다
        for (const node of nodes) {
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

    it.each(rows)(
      "%s: 둘째 수부터도 정한 자리 밖에 두면 틀린 수다(넓혀 읽어도 같다는 것은 race-apply.strength.ts가 확인한다)",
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
}
