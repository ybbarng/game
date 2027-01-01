// 시험 도우미(시험에서만 불러 쓴다): 수상전 문제마다 흑이 이겨야 하는 첫 수와, 밖까지 읽은 첫 수를 모은다(race-outside-suite.ts)
import {
  type BadukState,
  boardHash,
  groupOf,
  legalPoints,
  neighbors,
  pointName,
  raceKeyMoves,
  step,
} from "@game/baduk-engine";

import { eyesJudgment } from "./race-eyes-quiz";
import { type Race, raceOutside } from "./race-outside-suite";
import {
  defenseFor,
  isPlayOutRace,
  judgeEyesMove,
  judgeRaceApply,
  PUZZLE_SIZE,
  puzzleState,
  raceDepth,
  raceProblem,
} from "./study";

/** 단위 시험으로 읽기엔 오래 걸려 bench가 읽는 문제 */
export const RACES_BY_BENCH: readonly string[] = [
  ...["race-apply-9", "race-apply-8"],
  ...["race-eyes-5", "race-eyes-7", "race-eyes-6", "race-eyes-8"],
];

const DEPTH = 18;

/** 끝까지 두는 문제인가. 유가무가·큰 눈에서 백이 따내는 판은 판단만 맞히면 끝이라 두지 않는다 */
export const playsOut = (p: Race): boolean =>
  isPlayOutRace(p) && !(p.eyes && eyesJudgment(p).winner === 2);

/**
 * 끝까지 두는 수상전의 도중 판(맞는 흑 수와 화면의 백 응수로 닿는 판)마다 흑의 틀린 수를 밖까지 읽어, 화면이 말한 까닭이 틀린 수를 모은다.
 * `lose`는 백이 먼저 따내야 하고, `noCapture`는 흑이 여전히 이기면서 백 공배를 메우지 않는 수여야 한다.
 * `selfAtari`는 race-apply-play-suite.ts가 본다
 */
export function midgameFalse(p: Race): string[] {
  const { white } = raceProblem(p);
  const judge = p.eyes ? judgeEyesMove : judgeRaceApply;
  const found: string[] = [];
  const seen = new Set<string>();
  const walk = (state: BadukState, line: readonly string[]) => {
    const key = boardHash(state.board);
    if (seen.has(key)) return;
    seen.add(key);
    const stones = (color: number) =>
      state.board.flatMap((c, at) =>
        c === color ? [pointName(at, PUZZLE_SIZE)] : [],
      );
    const now: Race = { ...p, black: stones(1), white: stones(2) };
    // 어느 돌에도 닿지 않은 자리는 하나만 본다(나머지도 손을 뺀 것과 같다)
    const touches = (at: number) =>
      neighbors(at, PUZZLE_SIZE).some((n) => state.board[n] !== 0);
    const legal = legalPoints(state);
    const far = legal.filter((at) => !touches(at)).slice(0, 1);
    for (const at of [...legal.filter(touches), ...far]) {
      const { verdict, reason } = judge(p, state, at, line.length);
      const played = [...line, pointName(at, PUZZLE_SIZE)];
      if (verdict === "wrong") {
        // 첫 수는 `raceAnswers`가 본다
        if (line.length === 0 || reason === "selfAtari") continue;
        const winner = raceOutside(now, at, DEPTH);
        const fills = groupOf(state.board, white).liberties.includes(at);
        const honest =
          reason === "noCapture" ? winner === 1 && !fills : winner === 2;
        if (!honest) found.push(`${played.join(" ")}: ${reason}`);
        continue;
      }
      const mine = step(state, 0, { type: "place", at });
      if (!mine.ok) throw new Error(mine.error);
      if (mine.state.board[white] !== 2) continue;
      const reply = defenseFor(p, mine.state, line.length);
      const theirs = step(mine.state, 1, reply);
      if (!theirs.ok) throw new Error(theirs.error);
      walk(theirs.state, played);
    }
  };
  walk(puzzleState(p), []);
  return found;
}

/**
 * 판 전체의 첫 수를 밖까지 읽는다. `expected`는 정한 자리 안만 읽어 흑이 이기는 첫 수(백이 이기는 판단 문제는 없다),
 * `black`은 밖까지 읽어 흑이 이기는 첫 수, `open`은 깊이 안에 가려지지 않은 첫 수다
 */
export function raceAnswers(p: Race): {
  expected: number[];
  black: number[];
  open: number[];
} {
  const state = puzzleState(p);
  const read = legalPoints(state).map(
    (first) => [first, raceOutside(p, first, DEPTH)] as const,
  );
  const ending = (winner: 1 | null) =>
    read.flatMap(([first, w]) => (w === winner ? [first] : []));
  return {
    expected: raceKeyMoves(state.board, raceProblem(p), raceDepth(p)).sort(
      (a, b) => a - b,
    ),
    black: ending(1),
    open: ending(null),
  };
}
