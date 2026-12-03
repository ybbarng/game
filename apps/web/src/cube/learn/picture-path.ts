// 「센터 방향 맞추기」 강(그림 큐브, docs/55 3절 6번)의 규칙. 조각을 다 맞춘 그림 3×3에서 센터 블럭의 방향을 공식 셋으로
// 맞춘다. 강 글의 「이 모양이면 → 이렇게 쥐고 → 이 공식」과 같은 규칙이고, 시험이 센터 방향 2048가지를 모두 이 규칙으로 맞춘다
// (picture-path.test.ts). 공식 출처는 docs/55 6-2: 한 면 반 바퀴·맞은편 두 면은 Jaap Scherphuis 「Rubik's Cube 3x3x3」,
// 이웃한 두 면은 Ruwix 「Picture Cubes」.
import { applyMoves, parseMoves } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import { centerTurnsToFix } from "../picture/centers";

const reps = (alg: string, k: number) =>
  Array.from({ length: k }, () => alg).join(" ");

/** 여섯 수 덩어리(두 번 치면 제자리, 사이에 U를 끼우면 조각만 보면 D와 같다) */
export const SWAP_LAYERS = "R L' F2 B2 R L'";
/** 여섯 수 덩어리(R L U2 R' L' U)를 두 번: 윗면 센터만 반 바퀴 */
export const HALF_BLOCK = "R L U2 R' L' U";
export const CENTER_HALF = reps(HALF_BLOCK, 2);
/** 윗면 센터는 시계 방향, 아랫면 센터는 시계 반대 방향으로 90° */
export const CENTER_OPPOSITE = `${SWAP_LAYERS} U ${SWAP_LAYERS} D'`;
/** 윗면 센터는 시계 반대 방향, 아랫면 센터는 시계 방향으로 90°(U·D'를 U'·D로) */
export const CENTER_OPPOSITE_BACK = `${SWAP_LAYERS} U' ${SWAP_LAYERS} D`;
/** 네 수 덩어리 */
export const ADJ_BLOCK = "M' U M U'";
export const ADJ_BLOCK_BACK = "M' U' M U";
/** 앞면 센터는 시계 방향, 윗면 센터는 시계 반대 방향으로 90° */
export const CENTER_ADJACENT = reps(ADJ_BLOCK, 5);
/** 앞면 센터는 시계 반대 방향, 윗면 센터는 시계 방향으로 90° */
export const CENTER_ADJACENT_BACK = reps(ADJ_BLOCK_BACK, 5);

/** 강이 가르치는 공식 셋(지도 고리의 공식 수) */
export const CENTER_FORMULAS = [
  CENTER_HALF,
  CENTER_OPPOSITE,
  CENTER_ADJACENT,
] as const;

/** 면(U R F D L B) 하나를 위로 가져오는 큐브 돌리기 */
const TO_TOP = ["", "z'", "x", "x2", "z", "x'"] as const;
/** 옆면(R F L B) 하나를 앞으로 가져오는 y 돌리기 */
const TO_FRONT: Record<number, string> = { 1: "y", 2: "", 4: "y'", 5: "y2" };

/**
 * 조각이 다 맞은 그림 3×3의 센터를 강 규칙으로 맞추는 수(큐브 돌리기 포함). 차례:
 * 1. 90° 돈 센터가 있으면 하나(면 차례 U R F D L B의 첫째)를 위로 쥔다. 90° 돈 다른 센터가 옆에 있으면 그 면을 앞으로
 *    쥐고 이웃 공식, 옆에 없고 아래에 있으면 맞은편 공식. 위 센터가 돌아야 할 쪽에 맞춰 거꾸로 꼴을 고른다.
 * 2. 90° 돈 센터가 없으면 반 바퀴 돈 센터 하나를 위로 쥐고 반 바퀴 공식.
 * 모두 맞을 때까지 되풀이한다.
 */
export function centerRuleMoves(start: PuzzleState): string[] {
  let state = start;
  const out: string[] = [];
  const play = (alg: string) => {
    if (!alg) return;
    out.push(...alg.split(" "));
    state = applyMoves(3, state, parseMoves(3, alg));
  };
  for (let round = 0; round < 12; round++) {
    const turns = centerTurnsToFix(state);
    if (!turns) throw new Error("조각이 다 맞지 않았다");
    if (turns.every((t) => t === 0)) return out;
    const odd = turns.findIndex((t) => t % 2 === 1);
    if (odd >= 0) {
      play(TO_TOP[odd] as string);
      const now = centerTurnsToFix(state) as number[];
      // 옆 면(R F L B)에 90° 돈 센터가 있으면 그것, 없으면 아래(강 글: 「아래와 옆에 모두 있으면 옆 것」)
      const side = [1, 2, 4, 5].find((f) => (now[f] as number) % 2 === 1);
      const other = side ?? 3;
      const upCw = now[0] === 1;
      if (other === 3) play(upCw ? CENTER_OPPOSITE : CENTER_OPPOSITE_BACK);
      else {
        play(TO_FRONT[other] as string);
        play(upCw ? CENTER_ADJACENT_BACK : CENTER_ADJACENT);
      }
      continue;
    }
    const half = turns.indexOf(2);
    play(TO_TOP[half] as string);
    play(CENTER_HALF);
  }
  throw new Error("센터 방향을 맞추지 못했다");
}

/** 면 돌린 수(큐브 돌리기 x·y·z는 빼고, M도 한 수) */
export const turnCount = (moves: readonly string[]) =>
  moves.filter((m) => !/^[xyz]/.test(m)).length;
