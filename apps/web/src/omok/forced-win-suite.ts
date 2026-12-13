// 시험 도우미(시험·bench에서만 불러 쓴다): 「공격하는 쪽이 n수 안에 반드시 다섯을 만드나」를 양쪽의 모든 수로 따지는 읽기.
//
// 엔진의 몰아붙이기 읽기(`vct.ts`)는 공격하는 쪽 수를 넷과 셋 위협으로 좁히고, 막는 쪽 응수도 다섯 자리 막기·막을 수 없는
// 자리를 없애는 자리(그 자리를 지나는 줄의 네 칸 안)·자기 넷으로 좁힌다. 렌주에서는 흑 돌 하나가 네 칸 밖의 금지 여부를 바꿔,
// 흑이 금지를 푸는 응수를 놓칠 수 있다(docs/60 3-3). 이 읽기는 좁히지 않는다.
// - 공격하는 쪽 차례: 판의 모든 빈칸 가운데 둘 수 있는 수(흑은 엔진 `forbiddenReason`으로 금지 자리를 뺀다)를 모두 본다.
//   좁히는 것은 결과가 같다고 증명되는 것만이다: 상대에게 다섯 자리가 하나면 그 자리만(안 막으면 상대가 다섯), 둘 이상이면 진다.
//   남은 수가 둘(이번 수와 다섯)이면 이번 수가 다섯 자리를 만들어야 하므로, 그 줄 네 칸 안에 내 돌이 셋 이상인 자리만 본다.
// - 막는 쪽 차례: 둘 수 있는 모든 빈칸을 본다. 공격하는 쪽에 다섯 자리가 생겼으면 그 자리 막기(또는 내 다섯)만 남고,
//   다섯 자리가 둘 이상이거나 막을 자리가 막는 쪽에게 금지면 막는 쪽은 진다.
// 그래서 답은 「n수 안」이라는 범위 안에서 정확하다. 「이긴다」는 막는 쪽이 어떻게 받아도 n수 안에 다섯이 된다는 뜻이고,
// 「못 이긴다」는 공격하는 쪽이 무엇을 두어도(조용한 수를 섞어도) n수 안에는 다섯을 만들 수 없다는 뜻이다. n수 밖은 모른다.
// 수 차례: 공격하는 쪽 수를 센다(마지막 다섯 포함). 막는 쪽이 먼저 다섯을 만들면 공격하는 쪽이 진 것이다.
// 볼 판 수에 상한을 두고, 넘으면 틀린 답을 내지 않고 오류로 멈춘다.
import {
  CELLS,
  type Cell,
  forbiddenReason,
  hasForbidden,
  needsExactFive,
  other,
  SIZE,
  type Stone,
  type Variant,
} from "@game/omok-engine";

type Work = Cell[];

const DIRS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;
const REACH = 5;
const SPAN = 2 * REACH + 1;

/** 자리마다 방향(0~3)·거리(-5~5)로 간 자리. 판 밖이면 -1 */
const STEP = (() => {
  const table = new Int16Array(CELLS * 4 * SPAN);
  for (let at = 0; at < CELLS; at++)
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIRS[d] as readonly [number, number];
      for (let k = -REACH; k <= REACH; k++) {
        const x = (at % SIZE) + k * dx;
        const y = Math.floor(at / SIZE) + k * dy;
        table[(at * 4 + d) * SPAN + k + REACH] =
          x < 0 || x >= SIZE || y < 0 || y >= SIZE ? -1 : y * SIZE + x;
      }
    }
  return table;
})();

const step = (at: number, d: number, k: number) =>
  STEP[(at * 4 + d) * SPAN + k + REACH] as number;

/** 읽기가 상한을 넘었다(그 판은 이 읽기로 증명하지 않는다) */
export class ForcedWinLimit extends Error {
  constructor() {
    super("양쪽 모든 수 읽기가 상한을 넘었어요.");
  }
}

/** 한 번 물을 때 볼 수 있는 판 수 기본값 */
export const FORCED_WIN_LIMIT = 3_000_000;

interface Ctx {
  b: Work;
  v: Variant;
  a: Stone;
  d: Stone;
  exactA: boolean;
  exactD: boolean;
  nodes: number;
  limit: number;
  memo: Map<string, boolean>;
}

/** 빈칸 `q`에 `s`를 두면 방향 `d` 줄이 다섯인가 */
function fiveInDir(b: Work, q: number, d: number, s: Stone, exact: boolean) {
  let len = 1;
  for (let k = 1; k <= REACH; k++) {
    const n = step(q, d, k);
    if (n < 0 || b[n] !== s) break;
    len++;
  }
  for (let k = 1; k <= REACH; k++) {
    const n = step(q, d, -k);
    if (n < 0 || b[n] !== s) break;
    len++;
  }
  return exact ? len === 5 : len >= 5;
}

/** `at`을 지나는 방향 `d` 줄의 네 칸 안 `s` 돌 수(상대 돌을 넘지 않는다) */
function nearCount(b: Work, at: number, d: number, s: Stone): number {
  let count = 0;
  for (let sign = -1; sign <= 1; sign += 2)
    for (let k = 1; k <= 4; k++) {
      const n = step(at, d, sign * k);
      if (n < 0) break;
      const v = b[n];
      if (v === s) count++;
      else if (v !== 0) break;
    }
  return count;
}

function busyLine(b: Work, at: number, s: Stone, least: number): boolean {
  for (let d = 0; d < 4; d++) if (nearCount(b, at, d, s) >= least) return true;
  return false;
}

/** 금지일 수도 있나(3·3·4·4·장목은 두 줄에 내 돌이 둘 이상씩이거나 한 줄에 넷 이상이어야 생긴다). 거짓이면 엔진 판정을 건너뛴다 */
function mayBeForbidden(b: Work, at: number, s: Stone): boolean {
  let busy = 0;
  for (let d = 0; d < 4; d++) {
    let count = 0;
    for (let sign = -1; sign <= 1; sign += 2)
      for (let k = 1; k <= 5; k++) {
        const n = step(at, d, sign * k);
        if (n < 0) break;
        const v = b[n];
        if (v === s) count++;
        else if (v !== 0) break;
      }
    if (count >= 4) return true;
    if (count >= 2 && ++busy >= 2) return true;
  }
  return false;
}

/** 빈칸 `at`에 `s`가 둘 수 있나(금지는 엔진 판정) */
function canPlay(b: Work, at: number, s: Stone, v: Variant): boolean {
  if (b[at] !== 0) return false;
  if (!hasForbidden(v, s) || !mayBeForbidden(b, at, s)) return true;
  return forbiddenReason(b, at, s, v) === null;
}

/** `s`의 다섯 자리 모두 */
function fivesAll(b: Work, s: Stone, exact: boolean): number[] {
  const found: number[] = [];
  for (let q = 0; q < CELLS; q++) {
    if (b[q] !== 0 || !busyLine(b, q, s, 4)) continue;
    for (let d = 0; d < 4; d++)
      if (fiveInDir(b, q, d, s, exact)) {
        found.push(q);
        break;
      }
  }
  return found;
}

/** 방금 `e`에 둔 `s` 돌로 새로 생긴 다섯 자리(`e`를 지나는 줄) */
function fivesThrough(b: Work, e: number, s: Stone, exact: boolean): number[] {
  const seen: number[] = [];
  for (let d = 0; d < 4; d++)
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const q = step(e, d, k);
      if (q < 0 || b[q] !== 0 || seen.includes(q)) continue;
      if (fiveInDir(b, q, d, s, exact)) seen.push(q);
    }
  return seen;
}

/** 자리마다 공격하는 쪽 돌과 얼마나 이어지나(수를 보는 차례만 정한다. 답은 바뀌지 않는다) */
function weight(b: Work, at: number, s: Stone): number {
  let w = 0;
  for (let d = 0; d < 4; d++) {
    const c = nearCount(b, at, d, s);
    w += c * c;
  }
  return w;
}

/** 빈칸을 `s` 돌 둘레가 많은 차례로 */
function ordered(b: Work, s: Stone, also: Stone): number[] {
  const cells: number[] = [];
  const score = new Float64Array(CELLS);
  for (let q = 0; q < CELLS; q++) {
    if (b[q] !== 0) continue;
    cells.push(q);
    score[q] = weight(b, q, s) * 4 + weight(b, q, also);
  }
  return cells.sort(
    (p, q) => (score[q] as number) - (score[p] as number) || p - q,
  );
}

function tick(ctx: Ctx) {
  if (++ctx.nodes > ctx.limit) throw new ForcedWinLimit();
}

/**
 * 공격하는 쪽 차례. `n`수(공격하는 쪽 수, 마지막 다섯 포함) 안에 반드시 다섯을 만드나.
 * `aF`·`dF`는 지금 판의 공격하는 쪽·막는 쪽 다섯 자리(부르는 쪽이 이어 센다)
 */
function attack(ctx: Ctx, n: number, aF: number[], dF: number[]): boolean {
  tick(ctx);
  if (aF.length > 0) return true;
  if (n <= 1) return false;
  if (dF.length >= 2) return false;
  const { b, a, v } = ctx;
  const key = `${a}${n}${b.join("")}`;
  const known = ctx.memo.get(key);
  if (known !== undefined) return known;
  let moves: number[];
  if (dF.length === 1) {
    const block = dF[0] as number;
    moves = canPlay(b, block, a, v) ? [block] : [];
  } else {
    moves = ordered(b, a, ctx.d).filter(
      // 남은 수가 둘이면 이번 수가 다섯 자리를 만들어야 한다: 그 줄 네 칸 안에 내 돌이 셋은 있어야 한다
      (m) => (n > 2 || busyLine(b, m, a, 3)) && canPlay(b, m, a, v),
    );
  }
  let result = false;
  for (const m of moves)
    if (defend(ctx, n, m, dF)) {
      result = true;
      break;
    }
  ctx.memo.set(key, result);
  return result;
}

/** 빈칸 `q`에 `s`를 두면 어느 줄이든 다섯인가 */
function fiveAt(b: Work, q: number, s: Stone, exact: boolean): boolean {
  if (b[q] !== 0) return false;
  for (let d = 0; d < 4; d++) if (fiveInDir(b, q, d, s, exact)) return true;
  return false;
}

/**
 * 공격하는 쪽이 `m`에 둔 뒤 막는 쪽 차례. 막는 쪽의 모든 응수에도 공격하는 쪽이 남은 수 안에 다섯을 만드나.
 * `dF`는 `m`을 두기 전 막는 쪽 다섯 자리, `aF`는 `m`을 두기 전 공격하는 쪽 다섯 자리(`m`은 그 가운데 하나가 아니다)
 */
function defend(
  ctx: Ctx,
  n: number,
  m: number,
  dF: readonly number[],
  aF: readonly number[] = [],
): boolean {
  tick(ctx);
  const { b, a, d, v } = ctx;
  b[m] = a;
  try {
    const theirs = dF.filter((q) => q !== m);
    if (theirs.length > 0) return false;
    const mine = fivesThrough(b, m, a, ctx.exactA);
    // 앞서 있던 다섯 자리는 `m` 뒤에도 다섯 자리인 것만 남는다(흑은 돌이 붙어 장목이 되면 다섯 자리가 아니다)
    for (const q of aF)
      if (!mine.includes(q) && fiveAt(b, q, a, ctx.exactA)) mine.push(q);
    if (mine.length >= 2) return true;
    if (mine.length === 1) {
      const block = mine[0] as number;
      if (!canPlay(b, block, d, v)) return true;
      b[block] = d;
      try {
        return attack(ctx, n - 1, [], fivesThrough(b, block, d, ctx.exactD));
      } finally {
        b[block] = 0;
      }
    }
    // 다섯 자리가 없으면 막는 쪽 돌로는 생기지 않으니, 남은 수가 하나면 못 이긴다
    if (n - 1 <= 1) return false;
    for (const r of ordered(b, a, d)) {
      if (!canPlay(b, r, d, v)) continue;
      b[r] = d;
      let ok: boolean;
      try {
        ok = attack(ctx, n - 1, [], fivesThrough(b, r, d, ctx.exactD));
      } finally {
        b[r] = 0;
      }
      if (!ok) return false;
    }
    return true;
  } finally {
    b[m] = 0;
  }
}

function context(
  board: readonly Cell[],
  attacker: Stone,
  variant: Variant,
  limit: number,
): Ctx {
  return {
    b: [...board],
    v: variant,
    a: attacker,
    d: other(attacker),
    exactA: needsExactFive(variant, attacker),
    exactD: needsExactFive(variant, other(attacker)),
    nodes: 0,
    limit,
    memo: new Map(),
  };
}

/** 읽은 판 수와 답 */
export interface ForcedWinAnswer {
  wins: boolean;
  nodes: number;
}

/** `attacker` 차례에 막는 쪽의 모든 응수에도 `n`수(내 수, 마지막 다섯 포함) 안에 다섯을 만드나 */
export function forcedWin(
  board: readonly Cell[],
  attacker: Stone,
  variant: Variant,
  n: number,
  limit = FORCED_WIN_LIMIT,
): ForcedWinAnswer {
  const ctx = context(board, attacker, variant, limit);
  const wins = attack(
    ctx,
    n,
    fivesAll(ctx.b, attacker, ctx.exactA),
    fivesAll(ctx.b, ctx.d, ctx.exactD),
  );
  return { wins, nodes: ctx.nodes };
}

/**
 * `attacker`가 방금 `m`에 둔 뒤(이제 상대 차례) 상대의 모든 응수에도 `n`수(`m` 포함, 마지막 다섯 포함) 안에 다섯을 만드나.
 * `m`이 둘 수 없는 자리면 거짓
 */
export function forcedWinAfter(
  board: readonly Cell[],
  attacker: Stone,
  variant: Variant,
  m: number,
  n: number,
  limit = FORCED_WIN_LIMIT,
): ForcedWinAnswer {
  const ctx = context(board, attacker, variant, limit);
  if (!canPlay(ctx.b, m, attacker, variant)) return { wins: false, nodes: 0 };
  // 이미 다섯 자리가 있으면: `m`이 그 자리면 바로 다섯이고, 아니면 막는 쪽이 그 자리를 막아야 한다(`defend`가 이어 센다)
  const aF = fivesAll(ctx.b, attacker, ctx.exactA);
  if (aF.includes(m)) return { wins: true, nodes: 1 };
  const wins = defend(
    ctx,
    n,
    m,
    fivesAll(ctx.b, ctx.d, ctx.exactD).filter((q) => q !== m),
    aF,
  );
  return { wins, nodes: ctx.nodes };
}

/** `s`가 지금 둘 수 있는 빈칸 모두(금지는 엔진 판정) */
export function playable(
  board: readonly Cell[],
  s: Stone,
  variant: Variant,
): number[] {
  const b = [...board];
  const found: number[] = [];
  for (let q = 0; q < CELLS; q++) if (canPlay(b, q, s, variant)) found.push(q);
  return found;
}
