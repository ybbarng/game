// 시험 도우미(시험·bench에서만 불러 쓴다): 수상전 「유가무가·큰 눈」 판단 문제를 엔진으로 확인하고, 끝까지 두기 길을 표로 만든다
// (docs/25 7-1 「유가무가·큰 눈」). 판마다 몇 초까지 걸려 bench(race-eyes.strength.ts)가 돌리고 기록 두 개로 남긴다.
// - race-eyes-checked.json: 판마다 엔진 결과·패·넓혀 읽기·걸림
// - race-eyes-play.json: 흑이 따내는 판의 끝까지 두기 길(흑 차례 판마다 흑 수의 판정, 백 차례 판마다 백 응수). 화면과 판정이
//   이 표에서 찾아 쓴다(큰 눈 판은 한 수 읽기가 0.3초를 넘어 휴대폰에서 멈춘다)
// 단위 시험 race-eyes.test.ts는 두 기록이 지금 판·지금 소스 지문(race-eyes-hash-suite.ts)과 맞고 걸림이 없는지 보고, 가벼운 판은 직접 다시 만든다.
import {
  type BadukState,
  type Board,
  pointName,
  type RaceProblem,
  raceAfter,
  raceDefense,
  raceWinner,
  step,
} from "@game/baduk-engine";

import { koFree } from "./ko-free";
import type { BadukPuzzle } from "./puzzles";
import { raceStaysApart } from "./race-apart";
import { judgeByCount } from "./race-eyes";
import { raceKoWinner } from "./race-ko";
import {
  judgeRaceApply,
  PUZZLE_SIZE,
  playKey,
  puzzleState,
  raceDepth,
  raceProblem,
} from "./study";

type Race = Extract<BadukPuzzle, { kind: "race" }>;
const name = (p: number) => pointName(p, PUZZLE_SIZE);

/** 기록과 지금 판이 같은지 보는 열쇠: 문제 id, 돌, 정한 자리, 노리는 두 무리, 개념, 정답 첫 수 */
export const raceEyesKey = (p: Race) =>
  [
    p.id,
    [...p.black].sort().join(","),
    [...p.white].sort().join(","),
    [...p.area].sort().join(","),
    p.target,
    p.mine,
    p.eyes?.concept ?? "",
    p.solution,
  ].join("|");

export interface EyesCheck {
  key: string;
  /** 흑이 먼저 둘 때 엔진이 읽은 결과(1 흑이 따냄, 2 백이 따냄) */
  winner: number;
  /** 패: 「없음」(어떤 차례로 두어도 같은 판이 나오지 않는다) 또는 「누가 이겨도 같음」 */
  ko: string;
  /** 끝까지 두기에서 본 흑 차례 판 수(백이 따내는 판은 0) */
  positions: number;
  /** 정한 자리를 넓힌 곳 */
  widened: string[];
  problems: string[];
}

/** 끝까지 두기 길: 흑 차례 판 지문 → 흑 수(자리 이름) → 판정, 백 차례 판 지문 → 백 응수(자리 이름, 쉬면 null) */
export interface EyesPlay {
  judge: Record<string, Record<string, string>>;
  reply: Record<string, string | null>;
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
 * 끝까지 두기 길을 만든다(흑이 따내는 판만). 흑 차례 판마다 정한 자리의 모든 빈 점을 판정하고(`judgeRaceApply`),
 * 맞는 수는 백 응수(엔진 `raceDefense`)까지 두어 다음 흑 차례 판으로 이어 간다.
 * 걸림: 맞는 수가 없는 판, 정한 자리 안의 수에서 「어느 쪽도 못 따냄」이 나온 판, 백이 흑 무리를 따낸 판
 */
export function buildPlay(p: Race): {
  play: EyesPlay;
  positions: number;
  problems: string[];
} {
  const prob = raceProblem(p);
  const depth = raceDepth(p);
  const play: EyesPlay = { judge: {}, reply: {} };
  const problems: string[] = [];
  let positions = 0;
  const walk = (state: BadukState, stepNo: number, line: string) => {
    const key = playKey(state.board);
    if (play.judge[key]) return;
    positions++;
    // lose(백이 먼저 따냄)가 아닌 판정만 적는다. 적히지 않은 자리는 lose다(study.ts `judgeEyesMove`)
    const verdicts: Record<string, string> = {};
    play.judge[key] = verdicts;
    const right: number[] = [];
    for (const m of prob.area) {
      if (state.board[m] !== 0) continue;
      const judged = judgeRaceApply(p, state, m, stepNo);
      const v = judged.reason ?? judged.verdict;
      if (v !== "lose") verdicts[name(m)] = v;
      // 정한 자리 안의 수는 이기거나 지거나 둘 중 하나다(제 눈을 메우는 수도 진다). 못 따냄은 자리 밖의 수(쉬기)에서만 나온다
      if (judged.reason === "noCapture")
        problems.push(`${line} ${name(m)}: 어느 쪽도 따내지 못한다`);
      if (judged.verdict !== "wrong") right.push(m);
    }
    // 쉬기(정한 자리 밖의 수와 같다): 판정은 늘 틀린 수이고, 까닭은 읽은 결과대로
    if (raceAfter(state.board, prob, null, depth) === 0)
      verdicts.pass = "noCapture";
    if (right.length === 0) problems.push(`${line}: 맞는 수가 없다`);
    for (const m of right) {
      const mine = step(state, 0, { type: "place", at: m });
      if (!mine.ok) {
        problems.push(`${line} ${name(m)}: 둘 수 없다`);
        continue;
      }
      if (mine.state.board[prob.white] !== 2) continue;
      const d = raceDefense(
        mine.state.board,
        prob,
        depth,
        mine.state.positions,
      );
      play.reply[playKey(mine.state.board)] = d === null ? null : name(d);
      const reply = step(
        mine.state,
        1,
        d === null ? { type: "pass" } : { type: "place", at: d },
      );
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
  return { play, positions, problems };
}

/**
 * 판 하나를 확인한다.
 * - 판단: 흑이 먼저 둘 때 엔진 수상전 읽기 결과가 단원의 셈(`judgeByCount`)이 정한 판단과 같다. 0(어느 쪽도 못 따냄)은 없다
 * - 패: 정한 자리 안에 패가 생기지 않거나(`koFree`), 어느 편이 모든 패를 이겨도 결과가 같다(`raceKoWinner`)
 * - 벽: 두 무리가 끝까지 바깥 같은 색 돌과 이어지지 않는다(`raceStaysApart`)
 * - 끝까지 두기(흑이 따내는 판): `buildPlay`
 * - 넓혀 읽기: 정한 자리를 두 칸 넓혀 읽어도 결과가 같다(정한 자리 밖의 수로 뒤집히는 판이 아니다)
 */
export function checkRaceEyes(p: Race): {
  check: EyesCheck;
  play: EyesPlay | null;
} {
  const problems: string[] = [];
  const { board } = puzzleState(p);
  const prob = raceProblem(p);
  const depth = raceDepth(p);
  const counted = judgeByCount(board, prob).winner;
  const winner = raceWinner(board, prob, 1, depth);
  if (winner !== counted) problems.push(`판단: 엔진 ${winner}, 셈 ${counted}`);
  let ko = "없음";
  if (!koFree(board, prob.area)) {
    ko = "누가 이겨도 같음";
    for (const free of [1, 2] as const)
      if (raceKoWinner(board, prob, 1, depth, free) !== winner)
        problems.push(
          `패: ${free === 1 ? "흑" : "백"}이 모든 패를 이기면 결과가 바뀐다`,
        );
  }
  if (!raceStaysApart(board, prob)) problems.push("두 무리가 벽과 이어진다");
  let play: EyesPlay | null = null;
  let positions = 0;
  if (winner === 1) {
    const built = buildPlay(p);
    play = built.play;
    positions = built.positions;
    problems.push(...built.problems);
    // 힌트·정답 보기가 두는 첫 수는 엔진이 맞다고 읽은 수여야 한다
    const first = built.play.judge[playKey(board)]?.[p.solution];
    if (first !== "next" && first !== "solved")
      problems.push(`정답 첫 수 ${p.solution}: 흑이 이기는 수가 아니다`);
  }
  const wide: RaceProblem = { ...prob, area: widenArea(board, prob.area) };
  const wideWinner = raceWinner(board, wide, 1, depth);
  if (wideWinner !== winner)
    problems.push(`넓혀 읽은 결과 ${wideWinner}, 정한 자리 ${winner}`);
  return {
    check: {
      key: raceEyesKey(p),
      winner,
      ko,
      positions,
      widened: wide.area.filter((a) => !prob.area.includes(a)).map(name),
      problems,
    },
    play,
  };
}
