/*
 * 되풀이를 아는 증명 탐색(docs/60-curriculum-chess.md 3절 「되풀이를 아는 탐색」). 「비기는 수가 하나뿐이고 다른 수는 진다」를
 * 증명하려고 둔다.
 * - 꼴은 `search.ts`의 `negamax`와 같다(둘 차례 편에서 본 값, 메이트는 메이트된 판에서 −MATE + 플라이). 같은 판이 지나온 길에
 *   다시 나오면 비김(0)이다. 스테일메이트·50수(반수 100)·기물 부족도 0이다
 * - 값을 어림하게 만드는 것은 쓰지 않는다: 널 무브(한 수 쉬어 보고 자르기), 늦은 수 줄여 읽기, 치환표, 가망 없는 수 건너뛰기
 *   (futility), 잡기만 이어 보는 판 값(`quiesce`). 정한 깊이 끝에서 판 값 대신 「모름」을 돌려준다
 * - 그래서 값은 한 수가 아니라 구간 [lo, hi]다. 참값은 늘 이 구간 안에 있다. 끝판(메이트·비김)과 표 값으로만 닫힌 가지는
 *   lo = hi가 되어 값이 증명된다. 「모름」은 그 플라이에서 나올 수 있는 메이트 거리 끝까지의 구간이다(`unknownAt`)
 * - 한 편의 수를 좁혀 읽을 때(`movesOf`)의 참값은 좁힌 놀이의 값이다: 좁힌 범위에 둘 수가 없는 편은 그 판에서 메이트된 것으로
 *   센다. 이 판정을 깊이 끝보다 먼저 해서 「모름」 구간이 좁힌 놀이에서도 참이다
 * - 알파베타 자르기는 값을 바꾸지 않으니 둔다: lo가 beta 이상이면 나머지 수를 보지 않고 hi를 그 판에서 나올 수 있는 가장 큰 값으로
 *   둔다(구간은 여전히 참)
 * - 기물 넷 이하 판은 끝내기 표로 닫을 수 있다(`leaf`에 `tablebase-probe.ts`의 `tablebaseLeaf`). 표는 되풀이·50수를 보지 않는
 *   널리 쓰는 정의다
 * 같은 판 되풀이를 길 위의 한 번으로 비김을 매겨도 이김·짐·비김은 참과 같다. 이기는 편은 메이트까지 거리가 줄어드는 수만 두어
 * 이길 수 있고 그 길은 같은 판을 다시 지나지 않으니, 되풀이를 0으로 매겨도 이기는 판의 값이 지워지지 않는다. 그래서 0이 증명되면
 * 어느 편도 메이트를 강제하지 못한다는 뜻이고, 끝없이 이어지는 판은 세 번 되풀이·50수 규칙으로 비긴다. 치환표가 없어 길에 따라
 * 값이 바뀌는 문제(GHI)도 생기지 않는다.
 */

import {
  applyMove,
  inCheck,
  insufficientMaterial,
  legalMoves,
  type Move,
  type Position,
  positionKey,
} from "@game/chess-engine";

import { MATE } from "./search";

/** 「모름」의 끝(어느 메이트 값보다 크다) */
export const PROOF_INF = MATE * 2;

/** 증명 탐색의 값: 참값이 든 구간(둘 차례 편에서 본 값). lo = hi면 증명된 값 */
export interface ProofValue {
  lo: number;
  hi: number;
}

/** 끝판이 아닌 판의 값을 표 등에서 바로 아는 함수(둘 차례 편에서 본 값, 모르면 null). `ply`는 이 판까지 둔 플라이 + 1 */
export type ProofLeaf = (pos: Position, ply: number) => number | null;

export interface ProofContext {
  /** 본 판 수 */
  nodes: number;
  /** 판 수 상한(넘으면 그 아래는 「모름」, 값은 여전히 참이다) */
  budget: number;
  /** 표 등으로 값을 아는 판 */
  leaf?: ProofLeaf;
  /** 둘 수를 고르는 범위(없으면 모든 수). 「체크만 이어 두기」처럼 한 편의 수를 좁혀 볼 때 쓴다 */
  movesOf?: (pos: Position, moves: Move[]) => Move[];
  /** 지나온 길의 판 열쇠(되풀이를 본다) */
  path: string[];
}

export function newProofContext(
  options: {
    budget?: number;
    leaf?: ProofLeaf;
    movesOf?: ProofContext["movesOf"];
    /** 문제 판 앞에 이미 둔 판들(되풀이를 센다) */
    history?: readonly string[];
  } = {},
): ProofContext {
  return {
    nodes: 0,
    budget: options.budget ?? Number.POSITIVE_INFINITY,
    ...(options.leaf ? { leaf: options.leaf } : {}),
    ...(options.movesOf ? { movesOf: options.movesOf } : {}),
    path: [...(options.history ?? [])],
  };
}

const exact = (v: number): ProofValue => ({ lo: v, hi: v });
const UNKNOWN: ProofValue = { lo: -PROOF_INF, hi: PROOF_INF };

/**
 * 끝판이 아닌 판(ply)에서 값을 모를 때의 구간. 둘 차례 편이 바로 다음 수에 메이트해도 MATE − ply − 1을 넘지 못하고,
 * 메이트되더라도 상대가 한 수 둔 뒤라 −MATE + ply + 2보다 나쁘지 않다(메이트 거리로 정해지는 범위, 어림이 아니다)
 */
const unknownAt = (ply: number): ProofValue => ({
  lo: -MATE + ply + 2,
  hi: MATE - ply - 1,
});

/** 증명된 값인가(구간이 한 점) */
export const proven = (v: ProofValue) => v.lo === v.hi;

/** 수를 둔 판들을 체크·잡는 수 먼저로 늘어놓는다(자르기가 빨리 나게, 값은 바꾸지 않는다) */
function ordered(pos: Position, moves: Move[]): Position[] {
  return moves
    .map((m) => {
      const next = applyMove(pos, m);
      let s = 0;
      if (inCheck(next.board, next.turn)) s += 2;
      if (pos.board[m.to] !== "" || m.promotion) s += 1;
      return { next, s };
    })
    .sort((a, b) => b.s - a.s)
    .map((x) => x.next);
}

/**
 * 증명 탐색(negamax 꼴). 둘 차례 편에서 본 값의 구간을 돌려준다.
 * 메이트는 `search.ts`와 같이 메이트된 판에서 −MATE + ply다
 */
export function proveNegamax(
  pos: Position,
  depth: number,
  alpha: number,
  beta: number,
  ctx: ProofContext,
  ply = 1,
): ProofValue {
  const key = positionKey(pos);
  if (ctx.path.includes(key)) return exact(0);
  const moves = legalMoves(pos);
  if (moves.length === 0)
    return exact(inCheck(pos.board, pos.turn) ? -MATE + ply : 0);
  if (pos.halfmove >= 100 || insufficientMaterial(pos.board)) return exact(0);
  const known = ctx.leaf?.(pos, ply);
  if (known !== null && known !== undefined) return exact(known);
  const choices = ctx.movesOf ? ctx.movesOf(pos, moves) : moves;
  // 좁힌 범위에 둘 수가 없으면 그 편은 이 판에서 메이트된 것으로 센다(체크만 이어 두기에서 체크가 끊긴 판)
  if (choices.length === 0) return exact(-MATE + ply);
  if (depth <= 0 || ctx.nodes >= ctx.budget) return unknownAt(ply);
  ctx.nodes += 1;
  ctx.path.push(key);
  let lo = -PROOF_INF;
  let hi = -PROOF_INF;
  for (const next of ordered(pos, choices)) {
    const child = proveNegamax(
      next,
      depth - 1,
      -beta,
      -Math.max(alpha, lo),
      ctx,
      ply + 1,
    );
    if (-child.hi > lo) lo = -child.hi;
    if (-child.lo > hi) hi = -child.lo;
    if (lo >= beta) {
      // 나머지 수를 보지 않았으니 위 끝은 이 판에서 나올 수 있는 가장 큰 값
      hi = Math.max(hi, unknownAt(ply).hi);
      break;
    }
  }
  ctx.path.pop();
  return { lo, hi };
}

/**
 * 증명을 어디까지 하면 멈추나(수를 둔 편에서 본 값).
 * - sign: 이김(lo > 0)·짐(hi < 0)이 증명되거나 비김(0)이 정확히 증명됨
 * - hold: 지지 않음(lo ≥ 0)이나 짐(hi < 0)이 증명됨
 * - exact: 구간이 한 점(메이트 거리까지)
 */
export type ProofGoal = "sign" | "hold" | "exact";

/** 한 수를 둔 뒤의 값(수를 둔 편에서 본 값)을 깊이를 하나씩 늘려 가며 증명한다. 목표에 닿거나 깊이 상한에서 멈춘다 */
export function proveMove(
  pos: Position,
  move: Move,
  options: {
    maxDepth: number;
    budget?: number;
    leaf?: ProofLeaf;
    movesOf?: ProofContext["movesOf"];
    goal?: ProofGoal;
  },
): { value: ProofValue; depth: number; nodes: number } {
  const next = applyMove(pos, move);
  const goal = options.goal ?? "sign";
  const [alpha, beta] = goal === "exact" ? [-PROOF_INF, PROOF_INF] : [-1, 1];
  let nodes = 0;
  let last: ProofValue = UNKNOWN;
  for (let depth = 1; depth <= options.maxDepth; depth++) {
    const ctx = newProofContext({
      ...(options.budget !== undefined ? { budget: options.budget } : {}),
      ...(options.leaf ? { leaf: options.leaf } : {}),
      ...(options.movesOf ? { movesOf: options.movesOf } : {}),
      history: [positionKey(pos)],
    });
    const v = proveNegamax(next, depth - 1, -beta, -alpha, ctx, 2);
    nodes += ctx.nodes;
    last = { lo: -v.hi, hi: -v.lo };
    if (settled(last, goal)) return { value: last, depth, nodes };
  }
  return { value: last, depth: options.maxDepth, nodes };
}

function settled(v: ProofValue, goal: ProofGoal): boolean {
  if (goal === "exact") return proven(v);
  if (goal === "hold") return v.lo >= 0 || v.hi < 0;
  return v.lo > 0 || v.hi < 0 || proven(v);
}
