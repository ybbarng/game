// 시험 도우미(시험 파일에서만 불러 쓴다): 문제를 화면처럼 풀어 푼 순간의 해설을 만든다.
// study-explain.test.ts(해설 되풀이)와 study-set-terms.test.ts(묶음 글 용어 차례)가 함께 쓴다.
import { type BadukState, solveEndgame, step } from "@game/baduk-engine";
import type { BadukPuzzle } from "./puzzles";
import {
  defenseFor,
  endgameArea,
  judgeMove,
  koPointOf,
  puzzleState,
  solutionOf,
} from "./study";
import { explainSolved } from "./study-explain";

/** 화면에서 푼 순간과 같은 판으로 해설을 만든다: 정답 첫 수를 두고, 문제가 이어지면 백이 받은 뒤 다음 정답까지 */
export function solvedLines(p: BadukPuzzle): string[] {
  // 유가무가·큰 눈의 해설은 처음 판과 첫 수만으로 만든다(끝까지 두는 판은 쓰지 않는다). 끝까지 두기는 bench race-eyes.strength.ts가 본다
  if (p.kind === "race" && p.eyes)
    return explainSolved(p, puzzleState(p).board, solutionOf(p), 1);
  let state: BadukState = puzzleState(p);
  let move = solutionOf(p);
  for (let i = 0; i < 20; i++) {
    const verdict = judgeMove(p, state, move, i);
    if (verdict === "wrong") throw new Error(`${p.id}: ${i + 1}수가 틀렸다`);
    const before = state.board;
    const mine = step(state, 0, { type: "place", at: move });
    if (!mine.ok) throw new Error(`${p.id}: ${mine.error}`);
    state = mine.state;
    if (verdict === "solved") return explainSolved(p, before, move, i + 1);
    const theirs = step(state, 1, defenseFor(p, state, i));
    if (!theirs.ok) throw new Error(`${p.id}: ${theirs.error}`);
    state = theirs.state;
    // 다음 정답: 패로 버티기는 되따낼 자리, 끝내기는 판정이 받아 주는 가장 좋은 수 가운데 첫 것
    // (빈 점마다 판정하면 세 곳 끝내기는 빈 점마다 끝까지 읽어 느리다), 그 밖은 판정이 받아 주는 첫 수
    const next =
      p.kind === "kofight"
        ? koPointOf(p)
        : p.kind === "endgame"
          ? (solveEndgame(state.board, endgameArea(p), 1).best.find(
              (m) => m !== null,
            ) ?? -1)
          : state.board.findIndex(
              (c, at) => c === 0 && judgeMove(p, state, at, i + 1) !== "wrong",
            );
    if (next < 0) throw new Error(`${p.id}: 다음 수가 없다`);
    move = next;
  }
  throw new Error(`${p.id}: 끝나지 않는다`);
}
