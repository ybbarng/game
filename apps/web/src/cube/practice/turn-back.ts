// 상황 시작 모양을 쥔 방향 그대로 두는 상쇄 돌리기(docs/47 16-84·16-85). 공식 연습(`drill.ts` `drillStartWith`), 다른
// 해법 단계(`method-stages.ts` `startsAtGoal`), 사이트 공식 연습 `/cube/train`(`problem.ts`), 공식 모음 그림
// (`algs/check.ts`), 훈련(`learn/judge.ts` `makeTrainCase`), 마지막 층 열람 표(`learn/ll-sheets.ts` `llShownState`)와 2단계 표
// (`components/TwoLookSheets.tsx`)가 함께 쓴다. Rust 코어는 `practice.rs` `setup_turn_back`.
import {
  applyMoves,
  type CubeMove,
  cubeTopology,
  faceColors,
  invertMoves,
  isRotation,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { type PuzzleState, statesEqual } from "@game/puzzle-core";

/** 큐브 전체 방향 24가지(윗면에 올 면 여섯 × 세로축 넷)를 큐브 돌리기 글로 */
const ORIENTATIONS: readonly string[] = [
  "",
  "x",
  "x2",
  "x'",
  "z",
  "z'",
].flatMap((a) => ["", "y", "y2", "y'"].map((b) => `${a} ${b}`.trim()));

/** 가운데 칸(센터 블럭 자리, 큰 큐브는 안쪽 센터 모두)이 맞춘 큐브와 같은 색인가 */
function centersKept(n: number, s: PuzzleState): boolean {
  const have = faceColors(n, s);
  const want = faceColors(n, solvedCube(n));
  return cubeTopology(n).pieces.every(
    (p) =>
      p.stickers.length !== 1 ||
      have[p.stickers[0] as number] === want[p.stickers[0] as number],
  );
}

/**
 * 상황 만들기 수 안의 큐브 돌리기(x·y·z)를 상쇄하는 돌리기. 시작 모양 = 쥐기 → (채우기) → 이 돌리기 → 상황 만들기라,
 * 상황 만들기가 큐브를 통째로 돌려도 시작 모양은 쥔 방향 그대로 놓인다. 공식에 큐브 돌리기가 있으면(마주 봄
 * 「… U' y' …」) 공식을 다 친 뒤의 큐브는 그만큼 돌아간 채 맞는다(판정은 센터 색 기준이라 상관없다). 드러난 큐브
 * 돌리기만 상쇄한다: 가운데 줄(M·E)·넓게 돌리기가 가운데 칸을 쥔 방향에서 옮긴 채 끝나는 상황(루·코너 먼저)은 블럭
 * 기준으로 두어 가운데 칸이 쥔 방향과 다르다(가운데 칸에 맞춰 돌리면 루 블록·맞춘 코너 블럭이 제자리를 떠난다).
 * 상황 만들기 수 전체가 가운데 칸을 옮기지 않으면 상쇄하지 않는다: 넓게 돌리기와 큐브 돌리기가 서로 갚는 공식(1LLL
 * 「… r' U L U' x …」, 4×4 OLL 패리티 「Rw U2 x Rw …」)은 드러난 x만 거꾸로 하면 오히려 가운데 칸이 돌아간다
 */
export function setupTurnBack(n: number, setup: readonly CubeMove[]): string {
  const rots = setup.filter((m) => isRotation(n, m));
  if (rots.length === 0) return "";
  const solved = solvedCube(n);
  if (n >= 3 && centersKept(n, applyMoves(n, solved, setup))) return "";
  for (const g of ORIENTATIONS) {
    const turn = g ? parseMoves(n, g) : [];
    if (statesEqual(applyMoves(n, solved, [...turn, ...rots]), solved))
      return g;
  }
  throw new Error("큐브 돌리기를 상쇄할 방향이 없다");
}

/** 상쇄 돌리기를 앞에 붙인 상황 만들기 수 */
export function turnedBackSetup(
  n: number,
  setup: readonly CubeMove[],
): CubeMove[] {
  const back = setupTurnBack(n, setup);
  return [...(back ? parseMoves(n, back) : []), ...setup];
}

/**
 * 이 공식으로 풀리는 상황을 만드는 수(공식의 거꾸로) + 상쇄. 표 그림처럼 상황 자료 없이 공식만 있을 때(마지막 층 열람 표
 * `ll-sheets.ts` `llShownState`, 2단계 표 `TwoLookSheets.tsx`, 사이트 공식 연습 `problem.ts` `problemStart`)
 */
export function solvedBySetup(n: number, alg: string): CubeMove[] {
  return turnedBackSetup(n, alg.trim() ? invertMoves(parseMoves(n, alg)) : []);
}

/**
 * 상황 자료의 상황 만들기 수 + 상쇄. 자료의 setup이 있으면 그것, 없으면 대표 공식(첫 공식)의 거꾸로다. 상황 시작 모양을
 * 만드는 곳(공식 모음 그림 `algs/check.ts` `caseStart`, 훈련 `learn/judge.ts` `makeTrainCase`, 공식 연습
 * `practice/problem.ts` `caseStart`·`drill.ts` `drillStartWith`, 다른 해법 단계 `method-stages.ts` `startsAtGoal`)이 모두
 * 이것을 쓴다
 */
export function caseSetupMoves(
  n: number,
  c: { readonly setup?: string | undefined; readonly algs: readonly string[] },
): CubeMove[] {
  return c.setup
    ? turnedBackSetup(n, c.setup.trim() ? parseMoves(n, c.setup) : [])
    : solvedBySetup(n, c.algs[0] as string);
}
