// 시험 도우미(시험·bench에서만 불러 쓴다): 수상전 「유가무가·큰 눈」 문제를 엔진으로 확인한다(docs/25 7-1 「유가무가·큰 눈」).
// 판마다 몇 초까지 걸려 bench(race-eyes.strength.ts)가 돌리고 기록(race-eyes-checked.json)으로 남긴다.
// 단위 시험 race-eyes.test.ts는 기록이 지금 판·지금 소스 지문(race-eyes-hash-suite.ts)과 맞고 걸림이 없는지 보고, 가벼운 판은 직접 다시 확인한다.
import {
  type BadukState,
  type Board,
  boardHash,
  groupOf,
  pointName,
  type RaceProblem,
  raceAfter,
  raceWinner,
  step,
  tryPlace,
} from "@game/baduk-engine";

import { koFree } from "./ko-free";
import type { BadukPuzzle } from "./puzzles";
import { raceStaysApart } from "./race-apart";
import {
  countKeyMoves,
  FULL_RULES,
  lessonMove,
  raceLiberties,
} from "./race-eyes";
import { raceKoSureAfter } from "./race-ko";
import {
  defenseFor,
  judgeRaceApply,
  PUZZLE_SIZE,
  puzzleState,
  raceDepth,
  raceProblem,
  solutionOf,
} from "./study";

type Race = Extract<BadukPuzzle, { kind: "race" }>;
const name = (p: number) => pointName(p, PUZZLE_SIZE);

/** 기록과 지금 판이 같은지 보는 열쇠: 문제 id, 돌, 정한 자리, 정답 */
export const raceEyesKey = (p: Race) =>
  [
    p.id,
    [...p.black].sort().join(","),
    [...p.white].sort().join(","),
    [...p.area].sort().join(","),
    p.solution,
  ].join("|");

export interface EyesCheck {
  key: string;
  /** 첫 수마다 엔진 결과(1 흑이 따냄, 2 백이 따냄), 「C7:1 E9:2」 */
  first: string;
  /** 패: 「없음」(어떤 차례로 두어도 같은 판이 나오지 않는다) 또는 「누가 이겨도 같음」 */
  ko: string;
  /** 끝까지 두기에서 본 흑 차례 판 수 */
  positions: number;
  /** 정한 자리를 넓힌 곳 */
  widened: string[];
  problems: string[];
}

/** 정한 자리에 두 칸(가로·세로 걸음) 안의 빈 점을 더한 자리 */
export function widenArea(board: Board, area: readonly number[]): number[] {
  const S = PUZZLE_SIZE;
  const out = new Set(area);
  for (let p = 0; p < board.length; p++) {
    if (board[p] !== 0) continue;
    const near = area.some(
      (a) =>
        Math.abs((a % S) - (p % S)) +
          Math.abs(Math.floor(a / S) - Math.floor(p / S)) <=
        2,
    );
    if (near) out.add(p);
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * 첫 수 갈래의 사실: 처음 판에서 흑이 열쇠 자리에 두면 흑 눈이 생기거나(eyePoint·close) 백 큰 눈이 막히고(deny),
 * 백이 먼저 두면 백 눈이 생기거나(eyePoint·deny) 흑 큰 눈이 깨진다(close). 큰 눈은 네모 모양 네 칸이다
 */
function keyProblems(p: Race): string[] {
  const eyes = p.eyes;
  if (!eyes) return ["유가무가·큰 눈 문제가 아니다"];
  const { board } = puzzleState(p);
  const prob = raceProblem(p);
  const key = solutionOf(p);
  const mine = tryPlace(board, key, 1);
  const theirs = tryPlace(board, key, 2);
  if (!mine.ok || !theirs.ok) return ["열쇠 자리에 둘 수 없다"];
  const after = raceLiberties(mine.board, prob);
  const swap = raceLiberties(theirs.board, prob);
  const start = raceLiberties(board, prob);
  if (!after || !swap || !start) return ["셀 수 없는 판"];
  const out: string[] = [];
  const square = (cells: readonly number[]) => {
    const xs = cells.map((c) => c % PUZZLE_SIZE);
    const ys = cells.map((c) => Math.floor(c / PUZZLE_SIZE));
    return (
      cells.length === 4 &&
      Math.max(...xs) - Math.min(...xs) === 1 &&
      Math.max(...ys) - Math.min(...ys) === 1
    );
  };
  if (start.black.eye.length > 0 || start.white.eye.length > 0)
    out.push("처음 판에 이미 눈이 있다");
  if (!start.shared.includes(key)) out.push("열쇠 자리가 공동 공배가 아니다");
  if (eyes.key === "eyePoint") {
    if (after.black.eye.length !== 1 || after.white.eye.length !== 0)
      out.push("흑이 두면 흑에만 한 칸 눈이 생겨야 한다");
    if (swap.white.eye.length !== 1 || swap.black.eye.length !== 0)
      out.push("백이 두면 백에만 한 칸 눈이 생겨야 한다");
  } else if (eyes.key === "close") {
    if (!square(after.black.eye) || after.white.eye.length > 0)
      out.push("흑이 두면 흑에만 네모 네 칸 눈이 생겨야 한다");
    if (swap.black.eye.length > 0 || swap.white.eye.length > 0)
      out.push("백이 두면 눈이 없어야 한다");
    if (after.shared.length > 0) out.push("닫은 뒤 공동 공배가 남는다");
  } else {
    if (after.black.eye.length > 0 || after.white.eye.length > 0)
      out.push("흑이 막으면 눈이 없어야 한다");
    if (!square(swap.white.eye) || swap.black.eye.length > 0)
      out.push("백이 두면 백에만 네모 네 칸 눈이 생겨야 한다");
    if (swap.shared.length > 0) out.push("백이 닫은 뒤 공동 공배가 남는다");
  }
  return out;
}

/** `prob` 자리에서 흑이 두어 이기는 수(`depth`수 안에) */
function blackWins(b: Board, prob: RaceProblem, depth: number): number[] {
  return prob.area.filter((m) => {
    const t = tryPlace(b, m, 1);
    if (b[m] !== 0 || !t.ok) return false;
    return (
      t.board[prob.white] !== 2 ||
      raceWinner(
        t.board,
        prob,
        2,
        depth - 1,
        false,
        new Set([boardHash(b), boardHash(t.board)]),
      ) === 1
    );
  });
}

/**
 * 판 하나를 확인한다.
 * - 첫 수: 정답만 흑이 따내고(엔진 `raceAfter` 1), 다른 모든 첫 수는 백이 따낸다(2). 0(어느 쪽도 못 따냄, 빅이거나 못 가림)은 없다
 * - 패: 정한 자리 안에 패가 생기지 않거나(`koFree`), 백이 모든 패를 이겨도 정답은 흑 승, 흑이 모든 패를 이겨도 다른 첫 수는 백 승
 * - 벽: 두 무리가 끝까지 바깥 같은 색 돌과 이어지지 않는다(`raceStaysApart`)
 * - 끝까지 두기: 판정이 맞다고 하는 흑 수를 모두 따라가며 백은 화면 응수로 받는다. 흑 차례 판마다 정한 자리의 모든 수를 판정해
 *   「어느 쪽도 못 따냄」은 흑이 제 눈을 메우는 수에서만 나오고, 맞는 수가 하나 이상이며, 맞다고 한 수는 엔진 읽기로도 흑이 따낸다.
 *   단원이 가르친 고르는 법(둘 때마다 세는 법으로 고른 수)으로만 두어도 판정이 늘 맞다고 하고 따낸다
 * - 넓혀 읽기: 처음 판에서 정한 자리를 두 칸 넓혀 읽어도 이기는 첫 수는 정답 하나다(정한 자리 밖의 수로 이기는 판이 아니다)
 */
export function checkRaceEyes(p: Race, widenDepth?: number): EyesCheck {
  const problems = keyProblems(p);
  const { board } = puzzleState(p);
  const prob = raceProblem(p);
  const depth = raceDepth(p);
  const sol = solutionOf(p);
  const firsts = prob.area.map(
    (m) => [m, raceAfter(board, prob, m, depth)] as const,
  );
  for (const [m, r] of firsts) {
    const want = m === sol ? 1 : 2;
    if (r !== want)
      problems.push(`첫 수 ${name(m)}: 엔진 ${r}, 바란 값 ${want}`);
  }
  let ko = "없음";
  if (!koFree(board, prob.area)) {
    ko = "누가 이겨도 같음";
    for (const m of prob.area) {
      const sure = raceKoSureAfter(board, prob, m, depth);
      if (!sure) continue;
      if (m === sol ? !sure.win : !sure.lose)
        problems.push(`패: 첫 수 ${name(m)}의 결과가 패에 기댄다`);
    }
  }
  if (!raceStaysApart(board, prob)) problems.push("두 무리가 벽과 이어진다");

  // 끝까지 두기
  let positions = 0;
  const seen = new Set<string>();
  const walk = (state: BadukState, stepNo: number, line: string) => {
    const key = `${boardHash(state.board)}:${stepNo === 0}`;
    if (seen.has(key)) return;
    seen.add(key);
    positions++;
    const right: number[] = [];
    const ownEye = raceLiberties(state.board, prob)?.black.eye ?? [];
    for (const m of prob.area) {
      if (state.board[m] !== 0) continue;
      const judged = judgeRaceApply(p, state, m, stepNo);
      // 「어느 쪽도 못 따냄」은 흑이 제 눈을 메워 눈 없는 수상전이 되는 틀린 수에서만 나온다(그 수는 어차피 틀린 수다)
      if (judged.reason === "noCapture" && !ownEye.includes(m))
        problems.push(`${line} ${name(m)}: 어느 쪽도 따내지 못한다`);
      if (judged.verdict !== "wrong") right.push(m);
    }
    if (right.length === 0) problems.push(`${line}: 맞는 수가 없다`);
    for (const m of right) {
      const mine = step(state, 0, { type: "place", at: m });
      if (!mine.ok) {
        problems.push(`${line} ${name(m)}: 둘 수 없다`);
        continue;
      }
      if (mine.state.board[prob.white] !== 2) continue;
      if (raceAfter(state.board, prob, m, depth) !== 1)
        problems.push(
          `${line} ${name(m)}: 맞다고 했지만 엔진은 흑 승이 아니다`,
        );
      const reply = step(mine.state, 1, defenseFor(p, mine.state, stepNo));
      if (!reply.ok) {
        problems.push(`${line} ${name(m)}: 백이 받을 수 없다`);
        continue;
      }
      if (reply.state.board[prob.black] !== 1) {
        problems.push(`${line} ${name(m)}: 백이 흑 무리를 따냈다`);
        continue;
      }
      walk(reply.state, stepNo + 1, `${line} ${name(m)}`);
    }
  };
  walk(puzzleState(p), 0, "");

  // 단원이 가르친 고르는 법(`lessonMove`)으로 끝까지 두기. 세는 법으로 못 고르는 판(셀 수 없는 판)에서는 백 무리 공배 가운데 첫 것을 둔다
  let state = puzzleState(p);
  for (let i = 0; i < 30; i++) {
    const board = state.board;
    const counted = countKeyMoves(board, prob, FULL_RULES);
    const fallback = groupOf(board, prob.white).liberties.find(
      (m) => tryPlace(board, m, 1).ok,
    );
    const move = lessonMove(board, prob) ?? fallback;
    if (move === undefined) {
      problems.push(`가르친 고르는 법: ${i + 1}수째 둘 곳이 없다`);
      break;
    }
    if (i === 0 && (counted.length !== 1 || move !== sol))
      problems.push("가르친 고르는 법: 첫 수가 정답 하나가 아니다");
    const judged = judgeRaceApply(p, state, move, i);
    if (judged.verdict === "wrong") {
      problems.push(`가르친 고르는 법: ${i + 1}수째 ${name(move)} 틀린 수`);
      break;
    }
    const mine = step(state, 0, { type: "place", at: move });
    if (!mine.ok) break;
    if (judged.verdict === "solved") break;
    const reply = step(mine.state, 1, defenseFor(p, mine.state, i));
    if (!reply.ok) break;
    state = reply.state;
    if (i === 29) problems.push("가르친 고르는 법: 30수 안에 따내지 못했다");
  }

  // 넓혀 읽기(처음 판의 첫 수)
  const wide: RaceProblem = { ...prob, area: widenArea(board, prob.area) };
  const wideWins = blackWins(board, wide, widenDepth ?? depth);
  if (wideWins.length !== 1 || wideWins[0] !== sol)
    problems.push(`넓혀 읽은 첫 수 ${wideWins.map(name).join("·")}`);

  return {
    key: raceEyesKey(p),
    first: firsts.map(([m, r]) => `${name(m)}:${r}`).join(" "),
    ko,
    positions,
    widened: wide.area.filter((a) => !prob.area.includes(a)).map(name),
    problems,
  };
}
