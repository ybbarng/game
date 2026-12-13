// 처음 판이 한쪽으로 크게 기울었는지, 정답 수순 끝 값이 처음 값과 어긋나는지(전술 문제 판 거르기, docs/26 6절 「모양부터 짓는
// 판」). 문제는 전술로 이득을 보는 판이라, 처음부터 어느 편이 크게 이긴 판(예: 백이 이미 폰 일곱쯤 지는 판)은 전술 이득이 판 흐름을
// 바꾸지 못해 쓰지 않는다. 판 값은 고수 탐색(`negamax`, 기물 값 + 자리 값, 폰 100)으로 깊이 4까지 읽은 백 쪽 값이다. 시험·bench에서만 쓴다.
import { negamax, newContext } from "@game/chess-ai";
import {
  applyMove,
  type Move,
  type Position,
  sanToMove,
} from "@game/chess-engine";

/** 판 값을 읽는 깊이 */
export const BALANCE_DEPTH = 4;
/** 어느 편이든 이 값(폰 셋)을 넘게 앞서면 기운 판이다 */
export const BALANCE_MAX = 300;
/** 정답 수순 끝 값이 처음 값과 이만큼(폰 둘) 넘게 다르면 수순이 무너진 것이다 */
export const LINE_DRIFT_MAX = 200;

/** 백 차례 판의 백 쪽 판 값(깊이 `BALANCE_DEPTH`) */
export const startBalance = (pos: Position) =>
  negamax(pos, BALANCE_DEPTH, -Infinity, Infinity, newContext());

/** 처음 판 값이 어느 쪽으로든 폰 셋을 넘게 기울었나 */
export const tilted = (value: number) => Math.abs(value) > BALANCE_MAX;

/**
 * 정답과 주된 수순(흑의 받기, 백의 다음 수)을 둔 판을 같은 깊이로 읽은 백 쪽 값. 처음 판 값은 깊이 4로 전술의 이득까지 읽으므로, 수순이
 * 맞으면 끝 값도 비슷하다. 수순의 수를 둘 수 없으면 null. 수순은 흑의 받기와 백의 다음 수 두 수가 있어야 한다(없으면 던진다)
 */
export function lineEndBalance(
  pos: Position,
  move: Move,
  line: readonly string[],
): number | null {
  if (line.length < 2)
    throw new Error(`주된 수순은 두 수가 있어야 한다: ${line.join(" ")}`);
  let p = applyMove(pos, move);
  for (const san of line.slice(0, 2)) {
    const m = sanToMove(p, san);
    if (!m) return null;
    p = applyMove(p, m);
  }
  // 흑 차례 판이라 흑 쪽 값을 뒤집어 백 쪽으로 본다
  return -negamax(p, BALANCE_DEPTH, -Infinity, Infinity, newContext());
}

/** 수순 끝 값이 처음 값과 폰 둘 넘게 어긋나나(수순을 둘 수 없어도 어긋난 것으로 본다) */
export const lineDrifts = (start: number, end: number | null) =>
  end === null || Math.abs(end - start) > LINE_DRIFT_MAX;
