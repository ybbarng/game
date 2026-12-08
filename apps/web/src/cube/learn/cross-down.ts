// 아래 십자(흰 면을 아래로 쥐고 만드는 십자)의 경우와 강 자료(「3×3 십자와 F2L」 강의, docs/60 3절 1번).
// 흰-초록 엣지 블럭 하나가 있을 수 있는 여섯 모양과, 강이 쓰는 상황·풀이를 둔다. 풀이는 모두 십자 최적 풀이기
// (cross/solver.ts)가 찾은 가장 짧은 수이고, cross-down.test.ts가 상황마다 그 수로 십자가 되는지·더 짧은 수가 없는지 본다.
import { cubeTopology, faceColors } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

/** 흰-초록 엣지 블럭의 모양(넣을 제자리 아래-앞을 앞에 두고 본다) */
export type CrossDownCaseId =
  | "done"
  | "down"
  | "down-side"
  | "middle"
  | "top"
  | "top-side";

/** 모든 경우(단계 첫머리 그림이 빠짐없이 보이는지 시험이 본다) */
export const CROSS_DOWN_CASES: readonly {
  id: CrossDownCaseId;
  shape: string;
}[] = [
  { id: "done", shape: "제자리, 흰색이 아래" },
  { id: "down", shape: "아래 층 다른 자리, 흰색이 아래" },
  { id: "down-side", shape: "아래 층, 흰색이 옆" },
  { id: "middle", shape: "가운데 층" },
  { id: "top", shape: "위 층, 흰색이 위" },
  { id: "top-side", shape: "위 층, 흰색이 옆" },
];

const WHITE = 0;
const GREEN = 2;
const OPPOSITE = [3, 4, 5, 0, 1, 2] as const;

/** 흰-초록 엣지 블럭이 지금 어느 모양인가(센터 기준: 흰 센터가 있는 면이 아래, 초록 센터가 있는 면이 제자리 쪽) */
export function crossDownCase(state: PuzzleState): CrossDownCaseId {
  const topo = cubeTopology(3);
  const colors = faceColors(3, state);
  const faceOf = new Array<number>(6);
  for (const p of topo.pieces)
    if (p.kind === "center") {
      const s = p.stickers[0] as number;
      faceOf[colors[s] as number] = topo.stickers[s]?.face as number;
    }
  const down = faceOf[WHITE] as number;
  const home = faceOf[GREEN] as number;
  for (const p of topo.pieces) {
    if (p.kind !== "edge") continue;
    const [a, b] = p.stickers as [number, number];
    const ca = colors[a];
    const cb = colors[b];
    if (!((ca === WHITE && cb === GREEN) || (ca === GREEN && cb === WHITE)))
      continue;
    const [w, o] = ca === WHITE ? [a, b] : [b, a];
    const f = topo.stickers[w]?.face as number;
    const n = topo.stickers[o]?.face as number;
    if (f === down) return n === home ? "done" : "down";
    if (n === down) return "down-side";
    if (f === OPPOSITE[down]) return "top";
    if (n === OPPOSITE[down]) return "top-side";
    return "middle";
  }
  throw new Error("흰-초록 엣지 블럭이 없음");
}

// ── 마지막 흰 엣지 블럭 넣기(다른 흰 엣지 블럭 셋은 제자리, 흰 면 아래·초록 면 앞) ──

/** 위 층, 흰색이 위(위-오른쪽): U로 앞면 위에 옮기고 F2 */
export const LAST_TOP = "U F2";
/** 위 층, 흰색이 옆(위-오른쪽에서 흰색이 오른쪽): R'로 가운데 층에 내리고 F로 넣고 R로 되돌린다 */
export const LAST_TOP_SIDE = "R' F R";
/** 가운데 층, 초록이 앞면(앞-오른쪽): F 한 번 */
export const LAST_MIDDLE = "F";
/** 가운데 층, 흰색이 앞면(앞-오른쪽): D로 빈 제자리를 그 밑에 두고 R'로 내린 뒤 D'로 되돌린다 */
export const LAST_MIDDLE_FLIPPED = "D R' D'";
/** 아래 층 제자리에서 뒤집힘: F로 가운데 층(앞-왼쪽)에 올린 뒤 D' L D */
export const LAST_DOWN_SIDE = "F D' L D";
/**
 * 아래 층 다른 자리(아래-오른쪽, 흰색이 아래)이고 그 자리의 흰-주황 엣지 블럭이 위-앞(흰색이 위)에 있다: U'로 흰-주황을
 * 오른쪽 면 위에 옮겨 두면 R2가 흰-초록을 올리며 흰-주황을 넣는다. 그다음 U F2
 */
export const LAST_DOWN = "U' R2 U F2";

// ── 아랫면 돌리기(앞 흰 엣지 블럭끼리 차례를 맞추고 마지막에 D로 옆 센터와 맞춘다) ──

/** 흰 엣지 넷이 모두 아래 층에 차례대로 들어갔는데 한 칸씩 어긋났다 */
export const REL_ALL = "D'";
/**
 * 흰-초록(아래-오른쪽)·흰-주황(아래-뒤)은 서로 차례가 맞다. U L2로 흰-파랑을 둘에 맞춰 넣고, D'로 셋을 옆 센터와
 * 맞춘 뒤 L'로 흰-빨강을 넣는다
 */
export const REL_TWO = "U L2 D' L'";
/** 해 보기: 흰-초록(아래-왼쪽)·흰-주황(아래-앞)은 차례가 맞고, 흰-파랑·흰-빨강이 위 층에 있다 */
export const REL_TRY = "R B2 D B";

// ── 8수 안에(풀이기가 깊이마다 고른 상황의 가장 짧은 수) ──

/** 해 보기: 5수·6수·7수·8수가 가장 짧은 상황 */
export const EIGHT_TRIES = [
  "F2 D' F R' D'",
  "L' D B' U2 R L2",
  "U' R2 D R' F L F",
  "U F R2 U' L F' D' R",
] as const;
