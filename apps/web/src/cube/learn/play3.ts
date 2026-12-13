// 3×3 상태에 수를 친다(빈 수는 그대로). 여러 경우별 정해진 길·강 자료가 함께 쓴다(예전에는 zz-path.ts·beginner-path.ts에
// 따로 있었다).
import { applyMoves, parseMoves } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

export const play3 = (s: PuzzleState, alg: string): PuzzleState =>
  alg.trim() ? applyMoves(3, s, parseMoves(3, alg)) : s;
