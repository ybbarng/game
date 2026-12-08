import {
  type Board,
  groupOf,
  pointName,
  type RaceProblem,
  raceDefense,
  raceWinner,
  tryPlace,
} from "@game/baduk-engine";

import type { RaceApply } from "./race-apply";
import { PUZZLE_SIZE, puzzleState, raceDepth, raceProblem } from "./study";

/*
 * 수상전 응용: 정한 자리(area)를 넓혀 읽어도 결과가 같은지.
 * 엔진 읽기·판정·백 응수는 정한 자리 안의 수만 둔다. 그래서 정한 자리 밖의 수로 판이 뒤집히면 문제가 틀린다
 * (예: 막은 돌과 이어진 흑 돌의 활로가 적으면, 백이 밖에서 그 돌을 몰아 가르치는 바깥 공배가 지는 수가 된다).
 * 정한 자리에서 두 칸(가로·세로 걸음) 안의 빈 점을 모두 더해 다시 읽어, 정답 길의 흑 차례 판마다
 * ① 넓혀 읽어도 이기는 흑 수가 같다(정한 자리 밖의 흑 수로 이기는 판이 없다: 판정의 「정한 자리 밖은 틀린 수」의 근거)
 * ② 흑이 맞는 수를 둔 뒤 백이 정한 자리 밖에 두어도, 가르치는 수(메운 돌이 단수가 되지 않는 백의 바깥 공배,
 *    다 메웠으면 공동 공배)가 남아 있고 그 수로 여전히 이긴다
 * 를 본다. 판마다 수십 초가 걸려 bench(race-apply.strength.ts)가 돌리고 기록(race-apply-widened.json)으로 남긴다.
 * 기록에는 결과를 정하는 소스(엔진 판·수상전 읽기, 판정, 이 파일)의 내용 지문을 함께 남겨, 소스가 바뀌면
 * 단위 시험이 기록을 다시 만들라고 실패한다.
 */

const S = PUZZLE_SIZE;
const name = (p: number) => pointName(p, S);

/** 정한 자리에 두 칸(가로·세로 걸음) 안의 빈 점을 더한 자리 */
export function widenedArea(board: Board, area: readonly number[]): number[] {
  const out = new Set(area);
  for (let p = 0; p < board.length; p++) {
    if (board[p] !== 0) continue;
    const x = p % S;
    const y = Math.floor(p / S);
    const near = area.some(
      (a) => Math.abs((a % S) - x) + Math.abs(Math.floor(a / S) - y) <= 2,
    );
    if (near) out.add(p);
  }
  return [...out].sort((a, b) => a - b);
}

/** 기록과 지금 판이 같은지 보는 열쇠: 문제 id, 돌, 정한 자리, 정답 */
export const raceApplyKey = (p: RaceApply) =>
  [
    p.id,
    [...p.black].sort().join(","),
    [...p.white].sort().join(","),
    [...p.area].sort().join(","),
    p.solution,
  ].join("|");

/** `prob` 자리에서 흑이 두어 이기는 수 */
function blackWins(b: Board, prob: RaceProblem, depth: number): number[] {
  const out: number[] = [];
  for (const m of prob.area) {
    const t = tryPlace(b, m, 1);
    if (b[m] !== 0 || !t.ok) continue;
    if (
      t.board[prob.white] !== 2 ||
      raceWinner(t.board, prob, 2, depth - 1) === 1
    )
      out.push(m);
  }
  return out;
}

export interface WidenResult {
  key: string;
  widened: string[];
  problems: string[];
}

/**
 * 넓혀 읽기 확인. 정답 길은 원래 읽기로 이기는 흑 수를 모두 따라가고 백은 문제 화면 응수(`raceDefense`)로 받는다.
 * 넓혀 읽는 깊이는 남은 수(흑 네 수 안에 따내는 판)와 백이 밖에 한 번 더 둘 여유를 더한 `plies`다
 */
export function checkWidened(p: RaceApply, plies = 11): WidenResult {
  const { board } = puzzleState(p);
  const prob = raceProblem(p);
  const wide: RaceProblem = { ...prob, area: widenedArea(board, prob.area) };
  const depth = raceDepth(p);
  const problems: string[] = [];
  const walk = (b: Board, line: number[]) => {
    if (b[prob.white] !== 2) return;
    const left = plies - line.length;
    const narrow = blackWins(b, prob, depth);
    const wideWins = blackWins(b, wide, left);
    if (wideWins.map(name).join() !== narrow.map(name).join())
      problems.push(
        `① ${line.map(name).join(" ")}: 정한 자리 ${narrow.map(name)}, 넓혀 ${wideWins.map(name)}`,
      );
    for (const m of narrow) {
      const t = tryPlace(b, m, 1);
      if (!t.ok || t.board[prob.white] !== 2) continue;
      for (const w of wide.area) {
        if (prob.area.includes(w) || t.board[w] !== 0) continue;
        const tw = tryPlace(t.board, w, 2);
        if (!tw.ok) continue;
        if (tw.board[prob.black] !== 1) {
          problems.push(
            `② ${[...line, m].map(name).join(" ")} 백 ${name(w)}: 흑이 따인다`,
          );
          continue;
        }
        const wl = groupOf(tw.board, prob.white).liberties;
        const bl = groupOf(tw.board, prob.black).liberties;
        const outside = wl.filter((l) => !bl.includes(l));
        // 가르치는 수 가운데 메운 돌이 스스로 단수가 되는 자리는 판정이 틀린 수로 보므로 뺀다
        const lesson = (outside.length > 0 ? outside : wl).filter((l) => {
          const s = tryPlace(tw.board, l, 1);
          return (
            s.ok &&
            (s.board[prob.white] !== 2 ||
              groupOf(s.board, l).liberties.length > 1)
          );
        });
        const at = `② ${[...line, m].map(name).join(" ")} 백 ${name(w)}`;
        // 둘 만한 가르치는 수가 남지 않으면(모두 스스로 단수) 그것도 판이 뒤집힌 것이다
        if (lesson.length === 0) {
          problems.push(`${at}: 스스로 단수가 되지 않는 가르치는 수가 없음`);
          continue;
        }
        const ok = blackWins(tw.board, wide, left - 2);
        const lost = lesson.filter((l) => !ok.includes(l));
        if (lost.length > 0)
          problems.push(`${at}: 지는 가르치는 수 ${lost.map(name).join("·")}`);
      }
      const d = raceDefense(t.board, prob, depth);
      let next = t.board;
      if (d !== null) {
        const tw = tryPlace(next, d, 2);
        if (tw.ok) next = tw.board;
      }
      walk(next, [...line, m, d ?? -1]);
    }
  };
  walk(board, []);
  return {
    key: raceApplyKey(p),
    widened: wide.area.filter((a) => !prob.area.includes(a)).map(name),
    problems,
  };
}
