// 처음 판이 한쪽으로 크게 기울었는지(전술 문제 판 거르기, docs/26 6절 「모양부터 짓는 판」). 문제는 전술로 이득을 보는 판이라,
// 처음부터 어느 편이 크게 이긴 판(예: 백이 이미 폰 일곱쯤 지는 판)은 전술 이득이 판 흐름을 바꾸지 못해 쓰지 않는다.
// 판 값은 고수 탐색(`negamax`, 기물 값 + 자리 값, 폰 100)으로 깊이 4까지 읽은 백 쪽 값이다. 시험·bench에서만 쓴다.
import { negamax, newContext } from "@game/chess-ai";
import type { Position } from "@game/chess-engine";

/** 판 값을 읽는 깊이 */
export const BALANCE_DEPTH = 4;
/** 어느 편이든 이 값(폰 셋)을 넘게 앞서면 기운 판이다 */
export const BALANCE_MAX = 300;

/** 백 차례 판의 백 쪽 판 값(깊이 `BALANCE_DEPTH`) */
export const startBalance = (pos: Position) =>
  negamax(pos, BALANCE_DEPTH, -Infinity, Infinity, newContext());

/** 처음 판 값이 어느 쪽으로든 폰 셋을 넘게 기울었나 */
export const tilted = (value: number) => Math.abs(value) > BALANCE_MAX;
