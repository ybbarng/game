/*
 * 킹+비숍+나이트 대 킹 메이트 거리 표(docs/60 2-3절 「비숍과 나이트로 메이트」). `kxk.ts`와 같은 방식이다:
 * 메이트된 판에서 거꾸로 한 수씩 넓혀 가며 판마다 「백이 몇 수 만에 메이트하나」를 정확히 채운다.
 * - 백 차례 판: 흑 차례 판 가운데 n수 만에 메이트되는 판으로 갈 수 있으면 n+1수
 * - 흑 차례 판: 모든 수가 백이 이기는 판으로 가면, 그 가운데 가장 긴 것만큼 진다
 * - 흑 킹이 지켜지지 않은 비숍·나이트를 잡을 수 있으면 비긴다(남은 기물로 메이트할 수 없다). 둘 곳이 없는데 체크가
 *   아니면 스테일메이트로 비긴다
 * 비숍 칸 색마다 표가 다르다. 밝은 칸 비숍 표 하나만 만들고, 어두운 칸 비숍 판은 판을 좌우로 뒤집어(세로줄 a↔h) 밝은 칸
 * 비숍 판으로 바꿔 찾는다. 좌우로 뒤집으면 칸 색이 바뀌고 체스 규칙(킹·비숍·나이트 움직임)은 그대로라 메이트 거리가 같다.
 * 어두운 칸 표를 따로 만들어 뒤집은 값과 판마다 같은지는 bench(`kbnk.strength.ts`)가 확인한다.
 * 판 수: 백 킹 64 × 흑 킹 64 × 비숍 32 × 나이트 64(약 840만). 한 번 만드는 데 몇 초 걸려 단위 시험에서는 만들지 않는다.
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63). a8은 밝은 칸이다.
 */

const fx = (i: number) => i & 7;
const fy = (i: number) => i >> 3;
const near = (a: number, b: number) =>
  Math.abs(fx(a) - fx(b)) <= 1 && Math.abs(fy(a) - fy(b)) <= 1;

/** 밝은 칸인가(a8·h1이 밝은 칸) */
export const kbnkLight = (sq: number) => ((fx(sq) + fy(sq)) & 1) === 0;

/** 좌우로 뒤집은 칸(a↔h) */
export const kbnkMirror = (sq: number) => fy(sq) * 8 + (7 - fx(sq));

const steps = (deltas: readonly (readonly [number, number])[]) =>
  Array.from({ length: 64 }, (_, i) => {
    const out: number[] = [];
    for (const [dx, dy] of deltas) {
      const x = fx(i) + dx;
      const y = fy(i) + dy;
      if (x >= 0 && x < 8 && y >= 0 && y < 8) out.push(y * 8 + x);
    }
    return Int8Array.from(out);
  });

const KING = steps([
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
]);
const KNIGHT = steps([
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
]);
const DIAGONALS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** 비숍(b)에서 대각선으로 뻗는 칸. `stop`에 닿으면 그 칸 앞에서 멈춘다 */
function bishopRays(b: number, stop: (at: number) => boolean): number[] {
  const out: number[] = [];
  for (const [dx, dy] of DIAGONALS) {
    let x = fx(b) + dx;
    let y = fy(b) + dy;
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      const at = y * 8 + x;
      if (stop(at)) break;
      out.push(at);
      x += dx;
      y += dy;
    }
  }
  return out;
}

/** 밝은 칸 32개와 그 칸의 번호 */
const LIGHT = Array.from({ length: 64 }, (_, i) => i).filter(kbnkLight);
const LIGHT_INDEX = new Int8Array(64).fill(-1);
LIGHT.forEach((sq, k) => {
  LIGHT_INDEX[sq] = k;
});

/** 표의 판 수 */
export const KBNK_SIZE = 64 * 64 * 32 * 64;

/** 판 번호(밝은 칸 비숍 판만) */
const index = (wk: number, bk: number, b: number, n: number) =>
  ((wk * 64 + bk) * 32 + (LIGHT_INDEX[b] as number)) * 64 + n;

/**
 * 백이 노리는 칸(64칸을 32칸씩 둘로): 킹·나이트가 노리는 칸과, 비숍이 백 킹·나이트에 막히기 전까지 노리는 칸.
 * 비숍 줄은 막는 기물의 칸까지 넣는다(나이트가 그 칸에 있으면 비숍이 지킨다). 흑 킹은 길을 막지 않는다
 * (흑 킹이 비숍 줄을 따라 물러나도 그 칸은 여전히 노려진다)
 */
function attackMask(wk: number, b: number, n: number): [number, number] {
  let lo = 0;
  let hi = 0;
  const mark = (t: number) => {
    if (t < 32) lo |= 1 << t;
    else hi |= 1 << (t - 32);
  };
  for (const t of KING[wk] as Int8Array) mark(t);
  for (const t of KNIGHT[n] as Int8Array) mark(t);
  for (const [dx, dy] of DIAGONALS) {
    let x = fx(b) + dx;
    let y = fy(b) + dy;
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      const at = y * 8 + x;
      mark(at);
      if (at === wk || at === n) break;
      x += dx;
      y += dy;
    }
  }
  return [lo >>> 0, hi >>> 0];
}

/** 이 칸을 백이 노리나(흑 킹은 길을 막지 않는다). 비숍 칸 자체는 킹·나이트가 지킬 때만 참이다 */
export function kbnkAttacked(
  wk: number,
  b: number,
  n: number,
  at: number,
): boolean {
  const [lo, hi] = attackMask(wk, b, n);
  return at < 32 ? ((lo >>> at) & 1) === 1 : ((hi >>> (at - 32)) & 1) === 1;
}

/** 표 한 벌: 밝은 칸 비숍 판 */
export interface KbnkTable {
  /** 백 차례 판: 메이트까지 백의 수. 0이면 이기지 못하거나 놓일 수 없는 판 */
  white: Uint8Array;
  /** 흑 차례 판: 메이트까지 남은 백의 수 + 1(지금 메이트된 판은 1). 0이면 흑이 지지 않는다 */
  black: Uint8Array;
}

/**
 * 표를 만든다. `light`가 false면 어두운 칸 비숍 판으로 만든다(bench가 뒤집은 값과 견주는 데만 쓴다).
 * 어두운 칸 표의 번호는 밝은 칸 표의 번호에 좌우로 뒤집은 판을 넣은 것과 같다(`kbnkIndex`)
 */
export function buildKbnkTable(light = true): KbnkTable {
  const N = KBNK_SIZE;
  const white = new Uint8Array(N);
  const black = new Uint8Array(N);
  // 흑 차례 판마다 아직 백이 이기는지 모르는 흑의 수. -1은 비기거나 놓일 수 없는 판, 0은 정해짐(짐)
  const left = new Int8Array(N).fill(-1);
  const whiteOk = new Uint8Array(N);
  // 이 표가 쓰는 비숍 칸: 밝은 칸 표는 그대로, 어두운 칸 표는 뒤집은 칸
  const bishopOf = (k: number) =>
    light ? (LIGHT[k] as number) : kbnkMirror(LIGHT[k] as number);
  // 노리는 칸 표: (백 킹, 비숍 번호, 나이트)마다
  const maskLo = new Uint32Array(64 * 32 * 64);
  const maskHi = new Uint32Array(64 * 32 * 64);
  for (let wk = 0; wk < 64; wk++)
    for (let k = 0; k < 32; k++)
      for (let n = 0; n < 64; n++) {
        const [lo, hi] = attackMask(wk, bishopOf(k), n);
        const m = (wk * 32 + k) * 64 + n;
        maskLo[m] = lo;
        maskHi[m] = hi;
      }
  const hit = (m: number, t: number) =>
    t < 32
      ? ((maskLo[m] as number) >>> t) & 1
      : ((maskHi[m] as number) >>> (t - 32)) & 1;

  let queue: number[] = [];
  for (let wk = 0; wk < 64; wk++)
    for (let bk = 0; bk < 64; bk++) {
      if (wk === bk || near(wk, bk)) continue;
      for (let k = 0; k < 32; k++) {
        const b = bishopOf(k);
        if (b === wk || b === bk) continue;
        for (let n = 0; n < 64; n++) {
          if (n === wk || n === bk || n === b) continue;
          const i = ((wk * 64 + bk) * 32 + k) * 64 + n;
          const m = (wk * 32 + k) * 64 + n;
          const check = hit(m, bk) === 1;
          if (!check) whiteOk[i] = 1;
          let count = 0;
          let takes = false;
          for (const t of KING[bk] as Int8Array) {
            if (hit(m, t)) continue;
            if (t === b || t === n) {
              takes = true; // 지켜지지 않은 기물을 잡으면 비긴다
              break;
            }
            count++;
          }
          if (takes) continue;
          if (count === 0) {
            if (check) {
              black[i] = 1;
              left[i] = 0;
              queue.push(i);
            }
            continue; // 체크가 아니면 스테일메이트
          }
          left[i] = count;
        }
      }
    }

  // 메이트까지 수가 적은 판부터 거꾸로 넓힌다. 한 겹씩 처리해 처음 닿은 값이 가장 짧은 수가 된다
  while (queue.length > 0) {
    const next: number[] = [];
    for (const i of queue) {
      const d = black[i] as number; // 이 흑 차례 판에서 메이트까지 백의 수 + 1
      const n = i & 63;
      const k = (i >> 6) & 31;
      const bk = (i >> 11) & 63;
      const wk = i >> 17;
      const b = bishopOf(k);
      // 이 판으로 오는 백의 수(킹·비숍·나이트를 거꾸로 옮긴다)
      const preds: number[] = [];
      for (const s of KING[wk] as Int8Array)
        if (s !== bk && s !== b && s !== n && !near(s, bk))
          preds.push(((s * 64 + bk) * 32 + k) * 64 + n);
      for (const s of bishopRays(b, (at) => at === wk || at === bk || at === n))
        preds.push(
          ((wk * 64 + bk) * 32 +
            (LIGHT_INDEX[light ? s : kbnkMirror(s)] as number)) *
            64 +
            n,
        );
      for (const s of KNIGHT[n] as Int8Array)
        if (s !== wk && s !== bk && s !== b)
          preds.push(((wk * 64 + bk) * 32 + k) * 64 + s);
      for (const j of preds) {
        if (!whiteOk[j] || white[j] !== 0) continue;
        white[j] = d;
        // 이 백 차례 판으로 오는 흑의 수(흑 킹을 거꾸로 옮긴다)
        const jn = j & 63;
        const jk = (j >> 6) & 31;
        const jbk = (j >> 11) & 63;
        const jwk = j >> 17;
        const jb = bishopOf(jk);
        for (const s of KING[jbk] as Int8Array) {
          if (s === jwk || s === jb || s === jn || near(s, jwk)) continue;
          const q = ((jwk * 64 + s) * 32 + jk) * 64 + jn;
          if ((left[q] as number) <= 0) continue;
          left[q] = (left[q] as number) - 1;
          if (left[q] === 0) {
            black[q] = d + 1;
            next.push(q);
          }
        }
      }
    }
    queue = next;
  }
  return { white, black };
}

let built: KbnkTable | null = null;

/** 밝은 칸 비숍 표(한 번만 만든다) */
export function kbnkTable(): KbnkTable {
  if (!built) built = buildKbnkTable(true);
  return built;
}

/** 표를 미리 넣어 둔다(브라우저가 일꾼(Worker)에서 만든 표를 받을 때) */
export function setKbnkTable(table: KbnkTable): void {
  built = table;
}

/** 표가 만들어져 있나 */
export const kbnkReady = () => built !== null;

/** 판(아무 칸 색 비숍)의 표 번호. 어두운 칸 비숍이면 좌우로 뒤집는다. 놓일 수 없는 판이면 -1 */
export function kbnkIndex(
  wk: number,
  bk: number,
  b: number,
  n: number,
): number {
  if (
    wk === bk ||
    wk === b ||
    wk === n ||
    bk === b ||
    bk === n ||
    b === n ||
    near(wk, bk)
  )
    return -1;
  if (kbnkLight(b)) return index(wk, bk, b, n);
  return index(kbnkMirror(wk), kbnkMirror(bk), kbnkMirror(b), kbnkMirror(n));
}

/** 킹+비숍+나이트 대 킹 판(칸 번호) */
export interface KbnkBoard {
  wk: number;
  bk: number;
  b: number;
  n: number;
}

/** 백 차례 판에서 백이 메이트할 때까지 백의 수. 이기지 못하면 null */
export function kbnkWhiteDistance(s: KbnkBoard): number | null {
  const i = kbnkIndex(s.wk, s.bk, s.b, s.n);
  if (i < 0) return null;
  const d = kbnkTable().white[i] ?? 0;
  return d === 0 ? null : d;
}

/** 흑 차례 판에서 메이트까지 남은 백의 수(지금 메이트면 0). 흑이 지지 않으면 null */
export function kbnkBlackDistance(s: KbnkBoard): number | null {
  const i = kbnkIndex(s.wk, s.bk, s.b, s.n);
  if (i < 0) return null;
  const d = kbnkTable().black[i] ?? 0;
  return d === 0 ? null : d - 1;
}

/** 흑 킹의 수 하나: 갈 칸과, 그 수가 비숍·나이트를 잡는가 */
export interface KbnkBlackMove {
  to: number;
  capture: boolean;
}

/** 흑 차례에 흑 킹이 둘 수 있는 수 */
export function kbnkBlackMoves(s: KbnkBoard): KbnkBlackMove[] {
  const [lo, hi] = attackMask(s.wk, s.b, s.n);
  const out: KbnkBlackMove[] = [];
  for (const t of KING[s.bk] as Int8Array) {
    const attacked = t < 32 ? (lo >>> t) & 1 : (hi >>> (t - 32)) & 1;
    if (attacked) continue;
    out.push({ to: t, capture: t === s.b || t === s.n });
  }
  return out;
}

/** 흑 킹이 체크를 받고 있나 */
export const kbnkCheck = (s: KbnkBoard) => kbnkAttacked(s.wk, s.b, s.n, s.bk);

/** 백 차례에 둘 수 있는 수와 둔 뒤의 판 */
export function kbnkWhiteMoves(
  s: KbnkBoard,
): { from: number; to: number; after: KbnkBoard }[] {
  const out: { from: number; to: number; after: KbnkBoard }[] = [];
  for (const t of KING[s.wk] as Int8Array)
    if (t !== s.b && t !== s.n && !near(t, s.bk))
      out.push({ from: s.wk, to: t, after: { ...s, wk: t } });
  for (const t of bishopRays(
    s.b,
    (at) => at === s.wk || at === s.bk || at === s.n,
  ))
    out.push({ from: s.b, to: t, after: { ...s, b: t } });
  for (const t of KNIGHT[s.n] as Int8Array)
    if (t !== s.wk && t !== s.bk && t !== s.b)
      out.push({ from: s.n, to: t, after: { ...s, n: t } });
  return out;
}

/** 흑 차례 판이 체크메이트인가 */
export const kbnkMated = (s: KbnkBoard) =>
  kbnkCheck(s) && kbnkBlackMoves(s).length === 0;

/** 흑 차례 판이 스테일메이트인가 */
export const kbnkStalemate = (s: KbnkBoard) =>
  !kbnkCheck(s) && kbnkBlackMoves(s).length === 0;

/** 가운데(d4·d5·e4·e5)에서 떨어진 정도. 같은 값이면 가운데 쪽 칸을 고른다 */
const fromCenter = (at: number) =>
  Math.abs(2 * fx(at) - 7) + Math.abs(2 * fy(at) - 7);

/**
 * 흑 킹이 가장 오래 버티는 수. 둘 수가 없으면 null.
 * - 지켜지지 않은 비숍·나이트를 잡을 수 있으면 잡는다(비긴다)
 * - 백이 이기지 못하는 판으로 가는 수가 있으면 그 수
 * - 모두 지면 메이트까지 가장 먼 수. 같으면 가운데에 가까운 칸, 그래도 같으면 칸 번호가 작은 쪽(늘 같은 수)
 */
export function kbnkDefense(s: KbnkBoard): KbnkBlackMove | null {
  const moves = kbnkBlackMoves(s);
  const capture = moves.find((m) => m.capture);
  if (capture) return capture;
  let best: KbnkBlackMove | null = null;
  let bestScore = -1;
  for (const m of moves) {
    const d = kbnkWhiteDistance({ ...s, bk: m.to });
    const score = d === null ? 1000 : d;
    if (
      !best ||
      score > bestScore ||
      (score === bestScore &&
        (fromCenter(m.to) < fromCenter(best.to) ||
          (fromCenter(m.to) === fromCenter(best.to) && m.to < best.to)))
    ) {
      best = m;
      bestScore = score;
    }
  }
  return best;
}
