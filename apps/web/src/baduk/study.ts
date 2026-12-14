import {
  type Action,
  areaScore,
  type BadukState,
  type Board,
  bestDefense,
  boardHash,
  capturesWithin,
  createBadukScenario,
  endgameSize,
  groupOf,
  type LifeProblem,
  ladderDefense,
  ladderMoves,
  legalPoints,
  step as playStep,
  pointAt,
  pointName,
  type RaceProblem,
  raceAfter,
  raceDefense,
  type Stone,
  solveEndgame,
  tryPlace,
} from "@game/baduk-engine";

import { nextAccepted } from "../study/next-move";
import { type BadukPuzzle, LADDER_THEMES } from "./puzzles";
// 화면 시험(Playwright 노드 로더)도 이 파일을 불러와 JSON 가져오기 속성을 붙인다
import EYES_PLAY from "./race-eyes-play.json" with { type: "json" };

type KoFight = Extract<BadukPuzzle, { kind: "kofight" }>;
type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/** 문제 판 크기: 모두 9줄 판이다 */
export const PUZZLE_SIZE = 9;

const at = (name: string) => pointAt(name, PUZZLE_SIZE);

/**
 * 문제 장면에서 시작하는 판. 늘 흑(나, 0번 자리)이 둔다.
 * 패로 버티기는 `setup`의 수를 실제로 두고 시작한다. 그래서 판 기록이 남아 같은 판 모양 금지(바로 되따내기 금지)가 걸린다
 */
export function puzzleState(puzzle: BadukPuzzle): BadukState {
  const scene = createBadukScenario({
    black: puzzle.black,
    white: puzzle.white,
    me: 1,
  });
  if (puzzle.kind !== "kofight") return scene;
  // setup의 마지막 수는 백이다: 수가 홀수 개면 백부터, 짝수 개면 흑부터 번갈아 둔다
  let state: BadukState = {
    ...scene,
    toPlay: (puzzle.setup.length % 2 === 1 ? 2 : 1) as Stone,
  };
  for (const name of puzzle.setup) {
    const seat = state.toPlay === 1 ? 0 : 1;
    const result = playStep(state, seat, { type: "place", at: at(name) });
    if (!result.ok) throw new Error(`${puzzle.id}: 둘 수 없는 자리 ${name}`);
    state = result.state;
  }
  return state;
}

/** 패로 버티기의 되따낼 자리 */
export const koPointOf = (puzzle: KoFight) => at(puzzle.ko);

/**
 * 패를 지면 잃는 흑 돌(팻감 받기·패 잇기): 흑이 받는 대신 다른 곳에 두었다고 보고(쉬기) 백이 패를 되따낼 때 따이는 돌과,
 * 그때 단수가 되어 흑이 어디에 두어도(쉬기 포함) 백이 다음 수에 따낼 수 있는 흑 돌. 처음 판의 자리로 돌려준다
 */
export function koLossStones(puzzle: KoFight): number[] {
  const start = puzzleState(puzzle);
  const passed = playStep(start, 0, { type: "pass" });
  if (!passed.ok) throw new Error(`${puzzle.id}: 쉴 수 없다`);
  const retaken = playStep(passed.state, 1, {
    type: "place",
    at: koPointOf(puzzle),
  });
  if (!retaken.ok) throw new Error(`${puzzle.id}: 백이 되따낼 수 없다`);
  const after = retaken.state;
  const lost = start.board
    .map((c, p) => (c === 1 && after.board[p] !== 1 ? p : -1))
    .filter((p) => p >= 0);
  const seen = new Set<number>();
  for (let p = 0; p < after.board.length; p++) {
    if (after.board[p] !== 1 || seen.has(p)) continue;
    const group = groupOf(after.board, p);
    for (const s of group.stones) seen.add(s);
    if (group.liberties.length !== 1) continue;
    // 흑이 어디에 두어도 백이 다음 수에 이 무리를 따낼 수 있나
    const replies: (number | null)[] = [...legalPoints(after), null];
    const saved = replies.some((m) => {
      let board = after.board;
      if (m !== null) {
        const tried = tryPlace(board, m, 1);
        if (!tried.ok) return false;
        board = tried.board;
      }
      if (board[p] !== 1) return false;
      const libs = groupOf(board, p).liberties;
      if (libs.length !== 1) return true;
      const capture = tryPlace(board, libs[0] as number, 2);
      return !capture.ok || capture.board[p] === 1;
    });
    if (!saved) lost.push(...group.stones);
  }
  return lost.sort((a, b) => a - b);
}

/** 패를 지면 잃는 흑 돌 수 */
export const koLossOf = (puzzle: KoFight) => koLossStones(puzzle).length;

/** 끝내기 곳(두세 곳)의 자리 번호. 문제마다 곳이 둘 이상이다 */
export const spotsOf = (
  puzzle: Endgame,
): [number[], number[], ...number[][]] => {
  const [a, b, ...rest] = puzzle.spots;
  if (!a || !b) throw new Error(`${puzzle.id}: 끝내기 곳이 둘보다 적다`);
  return [a.map(at), b.map(at), ...rest.map((s) => s.map(at))];
};

/**
 * 끝내기 읽을 범위: 두 곳의 자리 전부. 이미 둔 자리도 넘긴다(엔진은 빈 자리에만 두고,
 * 두 곳에 붙은 무리가 단수가 되면 잇거나 따내는 수를 더 본다). `state`는 부르는 쪽 모양을 맞추려고 받는다
 */
export function endgameArea(puzzle: Endgame, _state?: BadukState): number[] {
  return spotsOf(puzzle).flat();
}

/** 끝내기 한 곳에서 흑이 먼저 둘 때 가장 좋은 첫 수(그 곳 안에서만 읽는다). 그림의 A·B 자리 */
export function spotMoveOf(board: Board, spot: readonly number[]): number {
  const best = solveEndgame(board, spot, 1).best.find((m) => m !== null);
  if (best === undefined || best === null)
    throw new Error("끝내기 곳에 둘 수가 없다");
  return best;
}

/**
 * 끝내기 한 곳을 `first`가 먼저 두어 두 편이 그 곳 안에서 가장 좋게 마무리했을 때, 흑·백 점수가 처음 판보다 몇 점 늘었나.
 * 「흑이 먼저 두면 흑이 2점, 백이 먼저 두면 백이 2점 늘어 4점짜리」처럼 단원 글이 쓴다
 */
export function endgameGain(
  board: Board,
  spot: readonly number[],
  first: Stone,
): { black: number; white: number } {
  let now = board;
  let turn = first;
  let passes = 0;
  for (let i = 0; i < 40 && passes < 2; i++) {
    const move = solveEndgame(now, spot, turn, passes > 0).best[0] ?? null;
    if (move === null) passes++;
    else {
      const placed = tryPlace(now, move, turn);
      if (!placed.ok) throw new Error("끝내기 수를 둘 수 없다");
      now = placed.board;
      passes = 0;
    }
    turn = turn === 1 ? 2 : 1;
  }
  const before = areaScore(board);
  const after = areaScore(now);
  return {
    black: after.black - before.black,
    white: after.white - before.white,
  };
}

/** 끝내기 곳마다의 크기(처음 판에서, 곳마다 따로 읽는다) */
export function spotSizesOf(puzzle: Endgame): [number, number, ...number[]] {
  const { board } = puzzleState(puzzle);
  const [a, b, ...rest] = spotsOf(puzzle);
  return [
    endgameSize(board, a),
    endgameSize(board, b),
    ...rest.map((s) => endgameSize(board, s)),
  ];
}

/** 노리는(살릴) 무리의 돌 자리 */
export const targetOf = (puzzle: BadukPuzzle) => at(puzzle.target);

/** 잡기 문제가 노리는 무리들의 돌 자리: 보통 하나, 양단수는 둘(그 가운데 하나를 따내면 푼 것이다) */
export const targetsOf = (puzzle: BadukPuzzle): number[] =>
  puzzle.kind === "capture" && puzzle.also
    ? [at(puzzle.target), at(puzzle.also)]
    : [at(puzzle.target)];

/** 첫 정답 자리 */
export const solutionOf = (puzzle: BadukPuzzle) => at(puzzle.solution);

/**
 * 사활을 읽는 깊이(두 편 합): 빈 자리 수의 두 배와 조금.
 * 이름 있는 모양은 더 깊게 읽는다. 다섯·여섯 집을 잡으려면 백이 안에 든 흑 돌을 따낸 뒤 다시 급소에 두고 채워야 해서
 * 따내기까지 수가 길다(뭉친 다섯 집·오궁도화는 22수, 매화육궁은 32수가 있어야 따낸다). life.test.ts·life-ko.test.ts가 함께 쓴다
 */
export const SHAPE_DEPTH: Readonly<Record<number, number>> = {
  3: 8,
  4: 16,
  5: 28,
  6: 34,
};
export const lifeDepth = (
  puzzle: Extract<BadukPuzzle, { kind: "life" }>,
): number =>
  (puzzle.shape && SHAPE_DEPTH[puzzle.area.length]) ||
  Math.min(16, 2 * puzzle.area.length + 2);

/** 사활 문제의 읽는 범위 */
export function lifeProblem(
  puzzle: Extract<BadukPuzzle, { kind: "life" }>,
): LifeProblem {
  return { target: targetOf(puzzle), area: puzzle.area.map(at) };
}

type Race = Extract<BadukPuzzle, { kind: "race" }>;

/** 수상전의 읽는 범위: 백 무리(잡을 쪽)와 흑 무리(잡힐 수 있는 쪽) */
export function raceProblems(puzzle: Race): {
  white: LifeProblem;
  black: LifeProblem;
} {
  const area = puzzle.area.map(at);
  return {
    white: { target: targetOf(puzzle), area },
    black: { target: at(puzzle.mine), area },
  };
}

/** 수상전을 읽는 깊이(두 편 합): 빈 자리 수의 두 배와 조금(사활과 같다) */
export const raceDepth = (puzzle: Race) => 2 * puzzle.area.length + 2;

/** 두 무리를 함께 읽는 수상전 읽기(`raceWinner`)의 범위 */
export const raceProblem = (puzzle: Race): RaceProblem => ({
  black: at(puzzle.mine),
  white: targetOf(puzzle),
  area: puzzle.area.map(at),
});

/**
 * 수상전 응용에서 틀린 수의 까닭. 화면은 까닭마다 다른 글을 보인다(BadukPuzzleScreen `RACE_APPLY_WRONG`).
 * - lose: 두 편이 가장 좋게 두면 백이 먼저 흑 무리를 따낸다(`raceAfter`가 2)
 * - noCapture: 어느 쪽도 상대를 따내지 못한다(`raceAfter`가 0)
 * - selfAtari: 그 수로도 흑이 이기지만, 메운 흑 돌이 스스로 단수가 되어 백이 바로 그 돌을 따낼 수 있다
 */
export type RaceWrong = "lose" | "noCapture" | "selfAtari";

/** 흑이 `move`에 두었을 때 따낼 수 있는 백 수(메운 흑 돌의 하나뿐인 활로). 없으면 null */
export function selfAtariCapture(board: Board, move: number): number | null {
  const placed = tryPlace(board, move, 1);
  if (!placed.ok) return null;
  const libs = groupOf(placed.board, move).liberties;
  const lib = libs[0];
  if (libs.length !== 1 || lib === undefined) return null;
  const taken = tryPlace(placed.board, lib, 2);
  return taken.ok && taken.board[move] !== 1 ? lib : null;
}

/** 끝까지 두어 따내는 수상전: 수상전 응용과 「유가무가·큰 눈」 */
export const isPlayOutRace = (puzzle: BadukPuzzle): boolean =>
  puzzle.kind === "race" &&
  (puzzle.playOut !== undefined || puzzle.eyes !== undefined);

/**
 * 끝까지 두어 따내는 수상전의 판정과 틀린 까닭. 흑이 끝내 백 무리를 따내는 수면 맞고, 백 무리를 따내면 푼 것이다.
 * - 수상전 응용(`playOut`): 첫 수는 정답 자리만이다. 이기는 수라도 메운 흑 돌이 스스로 단수가 되어 백이 따낼 수 있으면 틀린 수다.
 *   정한 자리 밖의 수도 같은 읽기로 판정한다(읽기는 정한 자리 안만 두니 그 수는 쉬기와 같다. 정한 자리를 넓혀 읽어도
 *   밖의 수로 이기는 판이 없다는 것은 bench race-apply.strength.ts가 확인한다)
 * - 유가무가·큰 눈(`eyes`): 판단을 맞힌 뒤 끝까지 두는 단계라 첫 수도 이기는 수면 맞다. 스스로 단수 규칙은 걸지 않는다
 *   (상대 큰 눈 안을 메우는 수는 스스로 단수가 되어도 이기는 수다)
 */
export function judgeRaceApply(
  puzzle: Race,
  state: BadukState,
  move: number,
  step: number,
): { verdict: "solved" | "next" | "wrong"; reason?: RaceWrong } {
  const placed = tryPlace(state.board, move, 1);
  if (!placed.ok) return { verdict: "wrong", reason: "lose" };
  if (placed.board[targetOf(puzzle)] !== 2 && step > 0)
    return { verdict: "solved" };
  const result = raceAfter(
    state.board,
    raceProblem(puzzle),
    move,
    raceDepth(puzzle),
  );
  const firstOk =
    step > 0 || puzzle.eyes !== undefined || move === solutionOf(puzzle);
  if (result === 1 && firstOk && puzzle.area.map(at).includes(move)) {
    if (puzzle.playOut && selfAtariCapture(state.board, move) !== null)
      return { verdict: "wrong", reason: "selfAtari" };
    return { verdict: "next" };
  }
  return { verdict: "wrong", reason: result === 0 ? "noCapture" : "lose" };
}

type EyesPlayTable = Record<
  string,
  {
    judge: Record<string, Record<string, string>>;
    reply: Record<string, string | null>;
  }
>;
const eyesPlay = EYES_PLAY.puzzles as EyesPlayTable;

/** 길 표의 판 열쇠: 판 지문을 FNV-1a 32비트로 줄인 8자리(한 문제 안의 판 수십 개를 가른다) */
export function playKey(board: Board): string {
  const text = boardHash(board);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/**
 * 유가무가·큰 눈 끝까지 두기의 판정: bench가 만든 길 표(race-eyes-play.json)에서 찾는다(큰 눈 판은 한 수 읽기가 0.3초를 넘는다).
 * 표의 판에는 「lose」(백이 먼저 따냄)가 아닌 판정만 적혀 있고, 적히지 않은 자리는 lose다.
 * 정한 자리 밖의 수는 표의 「쉬기」(pass) 판정을 쓴다(읽기는 정한 자리 안만 두니 밖의 수는 쉬기와 같고, 늘 틀린 수다).
 * 표에 없는 판이면 읽는다
 */
export function judgeEyesMove(
  puzzle: Race,
  state: BadukState,
  move: number,
  step: number,
): { verdict: "solved" | "next" | "wrong"; reason?: RaceWrong } {
  const node = eyesPlay[puzzle.id]?.judge[playKey(state.board)];
  if (!node) return judgeRaceApply(puzzle, state, move, step);
  const inArea = puzzle.area.map(at).includes(move);
  const v = node[inArea ? pointName(move, PUZZLE_SIZE) : "pass"] ?? "lose";
  if (inArea && (v === "next" || v === "solved")) return { verdict: v };
  return {
    verdict: "wrong",
    reason: v === "noCapture" || v === "selfAtari" ? v : "lose",
  };
}

/**
 * 내 수를 판정한다.
 * - 사활·수상전: 첫 수가 정답이면 푼 것이다
 * - 수상전 응용(끝까지 두어 따내기): 첫 수는 정답 자리만, 그다음은 정한 자리 안에서 흑이 끝내 백 무리를 따내는 수면 맞고,
 *   백 무리를 따내면 푼 것이다. 메운 흑 돌이 스스로 단수가 되는 수는 틀린 수다(race-apply.test.ts가 모든 수순에서 본다)
 * - 잡기: 노리는 돌을 따내면 푼 것이다. 첫 수는 정답 자리만, 그다음은 남은 수 안에 따내는 수면 맞다.
 *   긴 축·축머리는 그다음 수도 축(단수만 쳐서 잡는 길)으로 남은 수 안에 따내야 맞다
 * - 팻감 쓰기: 첫 수는 팻감, 백이 받은 뒤 둘째 수로 되따내면 푼 것이다
 * - 팻감 받기: 첫 수로 받으면 푼 것이다
 */
export function judgeMove(
  puzzle: BadukPuzzle,
  state: BadukState,
  move: number,
  step: number,
): "solved" | "next" | "wrong" {
  if (puzzle.kind === "race" && puzzle.eyes)
    return judgeEyesMove(puzzle, state, move, step).verdict;
  if (puzzle.kind === "race" && isPlayOutRace(puzzle))
    return judgeRaceApply(puzzle, state, move, step).verdict;
  if (puzzle.kind === "life" || puzzle.kind === "race")
    return move === solutionOf(puzzle) ? "solved" : "wrong";
  if (puzzle.kind === "endgame") {
    if (step === 0) {
      if (move !== solutionOf(puzzle)) return "wrong";
      // 큰 곳부터·네 곳은 한 수로 끝나고, 선수·역끝내기·양선수는 백이 둔 뒤 남은 곳까지 둔다.
      // 네 곳은 백이 받은 뒤 엔진의 가장 좋은 수가 단원에서 가르친 차례(역끝내기 먼저 등)와 다른 판이 있어 첫 수만 본다
      return puzzle.mode === "bigger" || puzzle.mode === "four"
        ? "solved"
        : "next";
    }
    const best = solveEndgame(state.board, endgameArea(puzzle, state), 1).best;
    return best.includes(move) ? "solved" : "wrong";
  }
  if (puzzle.kind === "kofight") {
    if (puzzle.mode !== "threat")
      return move === solutionOf(puzzle) ? "solved" : "wrong";
    if (step === 0) return move === solutionOf(puzzle) ? "next" : "wrong";
    return move === koPointOf(puzzle) ? "solved" : "wrong";
  }
  const target = targetOf(puzzle);
  const targets = targetsOf(puzzle);
  const placed = tryPlace(state.board, move, 1);
  if (!placed.ok) return "wrong";
  if (targets.some((t) => placed.board[t] !== 2)) return "solved";
  if (step === 0) return move === solutionOf(puzzle) ? "next" : "wrong";
  if (LADDER_THEMES.includes(puzzle.theme)) {
    const n = ladderMoves(
      state.board,
      1,
      target,
      move,
      new Set(state.positions),
    );
    return n !== null && n <= puzzle.within - step ? "next" : "wrong";
  }
  return capturesWithin(state.board, 1, targets, move, puzzle.within - step)
    ? "next"
    : "wrong";
}

/**
 * 정답 보기 뒤 보일 다음 수(`step`은 지금까지 둔 흑 수). 첫 수는 문제의 정답 자리, 그 뒤는 판정이 맞다고 하는 수 가운데
 * 노리는 무리를 바로 따내는 수가 있으면 그 수, 없으면 첫 수. 후보 차례는
 * 수상전은 정한 자리, 끝내기는 판정이 읽은 가장 좋은 수, 팻감 쓰기는 패 자리, 잡기는 노리는 무리의 활로부터 나머지 빈 자리까지다
 */
export function nextMove(
  puzzle: BadukPuzzle,
  state: BadukState,
  step: number,
): number | null {
  if (step === 0) return solutionOf(puzzle);
  const legal = legalPoints(state);
  const targets = targetsOf(puzzle);
  const candidates =
    puzzle.kind === "race"
      ? puzzle.area.map(at).filter((p) => legal.includes(p))
      : puzzle.kind === "endgame"
        ? // 판정과 같은 읽기(두 곳 밖의 잇는 수·따내는 수도 든다)
          solveEndgame(state.board, endgameArea(puzzle, state), 1)
            .best.filter((m): m is number => m !== null)
            .filter((p) => legal.includes(p))
        : puzzle.kind === "kofight"
          ? [koPointOf(puzzle)].filter((p) => legal.includes(p))
          : [
              ...new Set([
                ...targets.flatMap((t) =>
                  state.board[t] === 2 ? groupOf(state.board, t).liberties : [],
                ),
                ...legal,
              ]),
            ].filter((p) => legal.includes(p));
  return nextAccepted(
    candidates,
    (m) => judgeMove(puzzle, state, m, step),
    (m) => {
      const placed = tryPlace(state.board, m, 1);
      return placed.ok && targets.some((t) => placed.board[t] !== 2);
    },
  );
}

/**
 * 상대(백)가 받는 수: 따내는 데 가장 오래 걸리게 버틴다. 버틸 수가 없으면 쉰다.
 * 같은 판 모양 금지를 지킨다(패를 바로 되따내지 않는다). 같은 판은 늘 같은 수.
 * 팻감 쓰기는 정해진 받는 수(`reply`)로 받는다
 */
export function defenseFor(
  puzzle: BadukPuzzle,
  state: BadukState,
  step: number,
): Action {
  if (puzzle.kind === "endgame") {
    // 백은 두 곳 안에서 가장 좋은 수로 받는다(같은 판은 늘 같은 수: 자리 차례대로 첫 것)
    const best = solveEndgame(state.board, endgameArea(puzzle, state), 2).best;
    const first = best.find((m) => m !== null);
    return first === undefined || first === null
      ? { type: "pass" }
      : { type: "place", at: first };
  }
  if (puzzle.kind === "kofight")
    return puzzle.reply
      ? { type: "place", at: at(puzzle.reply) }
      : { type: "pass" };
  if (puzzle.kind === "race" && puzzle.eyes) {
    // 유가무가·큰 눈: bench가 만든 길 표의 응수(엔진 `raceDefense`로 만든 것). 표에 없는 판이면 읽는다
    const hit = eyesPlay[puzzle.id]?.reply[playKey(state.board)];
    if (hit !== undefined)
      return hit === null ? { type: "pass" } : { type: "place", at: at(hit) };
  }
  if (puzzle.kind === "race" && isPlayOutRace(puzzle)) {
    // 끝까지 두어 따내기: 흑이 따내기까지 가장 오래 걸리게 버틴다(엔진 `raceDefense`)
    const d = raceDefense(
      state.board,
      raceProblem(puzzle),
      raceDepth(puzzle),
      state.positions,
    );
    return d === null ? { type: "pass" } : { type: "place", at: d };
  }
  if (puzzle.kind !== "capture") return { type: "pass" };
  if (LADDER_THEMES.includes(puzzle.theme)) {
    const d = ladderDefense(state.board, 1, targetOf(puzzle), state.positions);
    return d === null ? { type: "pass" } : { type: "place", at: d };
  }
  const left = Math.max(0, puzzle.within - step - 1);
  // 판 기록을 넘겨 패 되따내기(같은 판 모양)는 두지 않는다
  const d = bestDefense(
    state.board,
    1,
    targetsOf(puzzle),
    left,
    state.positions,
  );
  return d === null ? { type: "pass" } : { type: "place", at: d };
}
