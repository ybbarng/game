// @vitest-environment node
/*
 * 수상전 응용: 끝까지 두어 따내기(docs/25 7-1). 처음 판과 해설을 판마다 엔진으로 본다.
 * - 처음 판: 공동 공배 하나, 바깥 공배 수, 첫 수 갈래(길목 막기·끊기·수 늘리기)의 까닭(백이 먼저 그 자리에 두면 흑이 진다)
 * - 해설에 쓴 사실(공배 목록, 이어지는 약한 돌, 늘어나는 공배 수, 먼저 두면 안 되는 자리, 따내는 돌 수)을 판에서 다시 센다
 * 끝까지 둬 보는 시험(흑의 모든 수에 대해 백이 버티게 받을 때 맞는 수만 따내는지)은 race-apply-play-a·b.test.ts,
 * 정한 자리를 넓혀 읽어도 같은지는 race-apply.strength.ts(기록 race-apply-widened.json, 이 파일이 기록과 판이 맞는지 본다),
 * 두 무리가 벽과 이어지지 않는지와 첫 수가 하나뿐인지는 다른 수상전과 함께 race-apart.test.ts가 본다
 */
import {
  type BadukState,
  groupOf,
  pointName,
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
  widenSourceCount,
  widenSourceHash,
} from "./race-apply-widen-hash-suite";
import { checkWidened, raceApplyKey } from "./race-apply-widen-suite";
import WIDENED from "./race-apply-widened.json";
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
import { solvedLines } from "./study-solved";

const set = BADUK_PUZZLE_SETS.find((s) => s.id === "race-apply");
const applies = (set?.puzzles ?? []).filter(isRaceApply);
const rows = applies.map((p) => [p.id, p] as const);
const name = (p: number) => pointName(p, PUZZLE_SIZE);
const names = (ps: readonly number[]) =>
  [...ps].sort((a, b) => a - b).map(name);

/** 화면처럼 풀어 본 한 수순: 흑은 판정이 받아 주는 첫 자리, 백은 문제 화면의 응수. 마지막 수에 따낸 백 돌 수를 돌려준다 */
function capturedAtEnd(p: RaceApply): number {
  const prob = raceProblem(p);
  let state: BadukState = puzzleState(p);
  for (let i = 0; i < 10; i++) {
    const move =
      i === 0
        ? solutionOf(p)
        : prob.area.find(
            (at) =>
              state.board[at] === 0 && judgeMove(p, state, at, i) !== "wrong",
          );
    if (move === undefined) throw new Error(`${p.id}: 둘 수가 없다`);
    const verdict = judgeMove(p, state, move, i);
    const mine = step(state, 0, { type: "place", at: move });
    if (!mine.ok) throw new Error(mine.error);
    if (verdict === "solved")
      return mine.state.prisoners[1] - state.prisoners[1];
    const theirs = step(mine.state, 1, defenseFor(p, mine.state, i));
    if (!theirs.ok) throw new Error(theirs.error);
    state = theirs.state;
  }
  throw new Error(`${p.id}: 끝나지 않는다`);
}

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

  it("정한 자리를 넓혀 읽은 기록(race-apply.strength.ts)이 지금 소스·지금 판 모두로 만든 것이고, 모두 걸림이 없다", () => {
    expect(widenSourceCount()).toBe(4);
    expect(
      WIDENED.source,
      "엔진 판·수상전 읽기, 판정, 넓혀 읽기 소스가 바뀌었어요. `UPDATE=1 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baduk/race-apply.strength.ts`로 기록을 다시 만들어요",
    ).toBe(widenSourceHash());
    expect(WIDENED.puzzles.map((r) => r.key)).toEqual(
      applies.map(raceApplyKey),
    );
    expect(WIDENED.puzzles.filter((r) => r.problems.length > 0)).toEqual([]);
  });

  it("가장 가벼운 5번은 넓혀 읽기를 직접 다시 돌려도 기록과 같다", () => {
    const p = applies.find((q) => q.id === "race-apply-5") as RaceApply;
    expect(checkWidened(p)).toEqual(
      WIDENED.puzzles.find((r) => r.key === raceApplyKey(p)),
    );
  });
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
    "%s(막기): 백이 먼저 정답 자리에 두면 정한 자리 밖(넓은 빈 곳)에 공배가 생긴다",
    (_id, p) => {
      const prob = raceProblem(p);
      const theirs = tryPlace(puzzleState(p).board, solutionOf(p), 2);
      if (!theirs.ok) throw new Error(theirs.error);
      const libs = groupOf(theirs.board, prob.white).liberties;
      expect(libs.filter((l) => !prob.area.includes(l)).length).toBeGreaterThan(
        0,
      );
    },
  );

  it.each(rows.filter(([, p]) => p.playOut !== "block"))(
    "%s(끊기·수 늘리기): 정답 자리에 이으면 활로가 모두 정한 자리 안인 약한 돌과 이어져 공배가 둘 는다",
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
      expect(f.libsAfter).toBe(before + 2);
    },
  );
});

describe("수상전 응용: 해설", () => {
  it("첫 문제 해설은 공배·공동 공배·길목·바깥 공배 먼저를 판에서 센 대로 말한다", () => {
    expect(solvedLines(applies[0] as RaceApply)).toEqual([
      "B2 흑 무리의 공배는 B1·C1·E1 셋, △ 백 무리의 공배는 H2·E1·G1 셋이에요. 그 가운데 E1이 두 무리가 함께 쓰는 공동 공배예요.",
      "H2는 백이 넓은 빈 곳으로 나갈 길목이에요. 백이 먼저 H2로 나가면 흑이 잡을 수 없어, H2를 먼저 막았어요.",
      "그다음 백의 바깥 공배 G1을 메우자 백 무리가 먼저 단수가 됐어요. 공동 공배 E1은 마지막에 메워 백 네 점을 따냈어요.",
      "바깥 공배가 남았을 때 공동 공배부터 메우면 흑 공배도 함께 줄어, 백이 먼저 흑 무리를 따내요.",
    ]);
  });

  it.each(rows)(
    "%s: 해설의 공배 목록·이어지는 약한 돌·바깥 공배 차례·따내는 돌 수가 판에서 센 값이다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const prob = raceProblem(p);
      const f = raceApplyFacts(p);
      const text = explainSolved(p, board, f.shared[0] as number, 3).join(" ");
      expect(text).toContain(
        `${p.mine} 흑 무리의 공배는 ${names(groupOf(board, prob.black).liberties).join("·")} `,
      );
      expect(text).toContain(
        `백 무리의 공배는 ${names(groupOf(board, prob.white).liberties).join("·")} `,
      );
      expect(text).toContain(`바깥 공배 ${f.outside.map(name).join("·")}`);
      expect(names(f.outside)).toEqual(
        names(f.white.filter((l) => !f.shared.includes(l) && l !== f.first)),
      );
      if (p.playOut !== "block")
        expect(text).toContain(names(f.weak).join("·"));
      expect(text).toContain(
        `백 ${["", "한", "두", "세", "네", "다섯", "여섯"][f.stones]} 점을 따냈어요`,
      );
      expect(capturedAtEnd(p)).toBe(f.stones);
    },
  );

  it("먼저 두면 메운 흑 돌이 스스로 단수가 되는 바깥 공배는 6·8번에만 있고, 해설이 그 자리와 먼저 메울 자리를 짚는다", () => {
    const withSelfAtari = applies.filter(
      (p) => raceApplyFacts(p).selfAtari.length > 0,
    );
    expect(withSelfAtari.map((p) => p.id)).toEqual([
      "race-apply-6",
      "race-apply-8",
    ]);
    for (const p of withSelfAtari) {
      const text = solvedLines(p).join(" ");
      for (const { late, early } of raceApplyFacts(p).selfAtari) {
        expect(text).toContain(`${name(late)}에 먼저 두면`);
        expect(text).toContain(`${name(early)}부터 메워요`);
        // 먼저 메울 자리가 바깥 공배 차례에서 앞선다
        const order = raceApplyFacts(p).outside;
        expect(order.indexOf(early)).toBeLessThan(order.indexOf(late));
      }
    }
  });
});
