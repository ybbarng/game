/*
 * 킹+룩 대 킹+폰(docs/60 2-3절 「룩 대 폰」). 표는 `tablebase.ts`의 거꾸로 넓히기(`tbSolve`)를 그대로 쓰고, 판 범위만 이 단원에
 * 맞춰 정한다. 흑 폰은 잡히거나 승급하기 전까지 제 세로줄을 떠나지 않으므로(잡는 수는 짜임이 바뀐다), 폰 세로줄 하나의
 * 판(폰이 2~7번째 가로줄, 흑 쪽 처음 줄 포함)만 모아도 같은 짜임으로 두는 수는 그 범위 안에서만 돈다.
 * - 정확한 표(bench): 기물 넷 전체 표 `tbTable(KRKP, "w")`. 승급 뒤 짜임(킹+룩 대 킹+퀸·룩·비숍·나이트)의 표는 퀸 대 폰과 같은
 *   일반 표 만들기가 만든다. 한 벌에 몇 분이라 화면에서는 못 만든다
 * - 연습 표(`krkpFileTable`, 화면): 폰 세로줄 하나만 모으고, 흑 폰이 승급한 판은 퀸 대 폰과 같은 연습 규칙 「흑이 승급하면
 *   백은 바로 다음 수에 그 기물을 잡거나 메이트한다」로 백의 한 수만 읽는다(`shallowValue`, `PROMOTION_PLIES`). 폰을 잡은 판은
 *   킹+룩 대 킹 표(기물 셋)다. 두 표가 승패로 갈리는 판 수와, 연습 수순 위에서는 두 표가 같은지를 bench가 센다
 * 값은 백이 메이트할 때까지 플라이 + 1, 0이면 백이 이기지 못한다. 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import { PROMOTION_PLIES, shallowValue } from "./stop-line";
import {
  PROMOTIONS,
  TB_KING,
  type TbBoard,
  type TbMaterial,
  type TbMove,
  type TbSpace,
  tbHits,
  tbNear,
  tbSolve,
  tbTable,
  tbValid,
  tbValue,
} from "./tablebase";

/** 킹+룩 대 킹+폰 */
export const KRKP: TbMaterial = { white: "R", black: "P" };

/** 폰이 설 수 있는 가로줄(y=1~6, 흑 쪽에서 센 2~7번째 줄) 수 */
const ROWS = 6;

/** 세로줄 하나 표의 판 수: 차례 2 × 백 킹 64 × 흑 킹 64 × 룩 64 × 폰 가로줄 6 */
export const KRKP_FILE_SIZE = 2 * 64 * 64 * 64 * ROWS;

/** 폰 세로줄 f 표의 판 번호(폰이 그 세로줄이 아니거나 룩이 없으면 -1) */
export function krkpFileIndex(f: number, s: TbBoard): number {
  if (s.b < 0 || s.a < 0 || (s.b & 7) !== f) return -1;
  const y = s.b >> 3;
  if (y < 1 || y > ROWS) return -1;
  const stm = s.stm === "w" ? 0 : 1;
  return (((stm * 64 + s.wk) * 64 + s.bk) * 64 + s.a) * ROWS + (y - 1);
}

/** 세로줄 f 표의 판 번호를 판으로 */
export function krkpFileBoard(f: number, i: number): TbBoard {
  const y = (i % ROWS) + 1;
  let r = Math.floor(i / ROWS);
  const a = r & 63;
  r >>= 6;
  const bk = r & 63;
  r >>= 6;
  const wk = r & 63;
  return { stm: r >> 6 === 0 ? "w" : "b", wk, bk, a, b: y * 8 + f };
}

/** 흑 폰이 잡지 않고 승급한 수의 값: 연습 규칙대로 백의 한 수만 읽는다 */
const promotionShallow = (mv: TbMove) =>
  shallowValue(mv.material, mv.after, PROMOTION_PLIES);

/** 세로줄 f의 연습 표 판 범위 */
function fileSpace(f: number): TbSpace {
  return {
    material: KRKP,
    winner: "w",
    size: KRKP_FILE_SIZE,
    board: (i) => {
      const s = krkpFileBoard(f, i);
      return tbValid(KRKP, s) ? s : null;
    },
    index: (s) => krkpFileIndex(f, s),
    conv: (mv) =>
      mv.promotion && mv.material.white
        ? promotionShallow(mv)
        : tbValue(mv.material, "w", mv.after),
  };
}

const built = new Map<number, Uint8Array>();

/** 세로줄 f(0=a … 7=h)의 연습 표를 일반 표 만들기로 만든다(bench가 빠른 표와 견준다, 이 맥에서 20초 안팎) */
export const krkpFileSlow = (f: number) => tbSolve(fileSpace(f));

const KRK: TbMaterial = { white: "R", black: null };

/** 칸마다 룩이 네 방향으로 뻗는 칸(가까운 칸부터) */
const ROOK_RAYS = Array.from({ length: 64 }, (_, i) =>
  (
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const
  ).map(([dx, dy]) => {
    const out: number[] = [];
    for (
      let x = (i & 7) + dx, y = (i >> 3) + dy;
      x >= 0 && x < 8 && y >= 0 && y < 8;
      x += dx, y += dy
    )
      out.push(y * 8 + x);
    return out;
  }),
);
const near = tbNear;
const rookHits = (r: number, to: number, o1: number, o2: number) =>
  tbHits("R", r, to, o1, o2, -1);
/** 흑 폰(p)이 이 칸을 노리나 */
const pawnHits = (p: number, at: number) =>
  at >> 3 === (p >> 3) + 1 && Math.abs((at & 7) - (p & 7)) === 1;

/**
 * 화면이 쓰는 빠른 표: `tbSolve`와 같은 거꾸로 넓히기를 이 판들(폰이 세로줄 f)에만 맞춰 짠 것(`buildKqkpSlice`와 같은 짜임).
 * 승급한 판은 `fileSpace`와 같은 짧게 읽기다. bench가 일반 표 만들기(`krkpFileSlow`)와 판마다 같은지 본다
 */
export function buildKrkpFile(f: number): Uint8Array {
  const krk = tbTable(KRK, "w").value;
  const N = KRKP_FILE_SIZE;
  const value = new Uint8Array(N);
  const left = new Uint8Array(N);
  const convMax = new Uint8Array(N);
  const done = new Uint8Array(N);
  const DEAD = 255;
  const buckets: number[][] = [];
  const bucket = (p: number) => {
    if (p > 253) throw new Error("표 값이 너무 길다");
    buckets[p] ??= [];
    return buckets[p] as number[];
  };
  const I = (stm: number, wk: number, bk: number, r: number, y: number) =>
    (((stm * 64 + wk) * 64 + bk) * 64 + r) * ROWS + (y - 1);
  const krkB = (wk: number, bk: number, r: number) =>
    krk[((64 + wk) * 64 + bk) * 64 + r] ?? 0;

  for (let wk = 0; wk < 64; wk++)
    for (let bk = 0; bk < 64; bk++) {
      if (wk === bk || near(wk, bk)) continue;
      for (let r = 0; r < 64; r++) {
        if (r === wk || r === bk) continue;
        for (let y = 1; y <= ROWS; y++) {
          const p = y * 8 + f;
          if (p === wk || p === bk || p === r) continue;
          const blackChecked = rookHits(r, bk, wk, p);
          // 백 차례(흑이 체크를 받고 있으면 놓일 수 없다): 폰을 잡는 수의 가장 짧은 값을 후보로
          if (!blackChecked) {
            let best = 0;
            const take = (v: number) => {
              if (v > 0 && (best === 0 || v < best)) best = v;
            };
            if (near(wk, p) && !near(p, bk)) take(krkB(p, bk, r));
            if (rookHits(r, p, wk, bk)) take(krkB(wk, bk, p));
            if (best > 0) bucket(best).push(I(0, wk, bk, r, y));
          }
          // 흑 차례(백이 체크를 받고 있으면 놓일 수 없다)
          if (pawnHits(p, wk)) continue;
          const ib = I(1, wk, bk, r, y);
          let count = 0;
          let worst = 0;
          let dead = false;
          let moves = 0;
          for (const k of TB_KING[bk] as Int8Array) {
            if (k === p || near(k, wk)) continue;
            if (k === r) {
              dead = true; // 지켜지지 않은 룩을 잡는다
              break;
            }
            if (rookHits(r, k, wk, p)) continue;
            count++;
            moves++;
          }
          if (!dead) {
            const one = p + 8;
            const free = (t: number) => t !== wk && t !== bk && t !== r;
            // 폰을 잡지 않고 앞으로: 폰이 룩 길을 막아 체크를 풀 수도 있다
            if (free(one) && !rookHits(r, bk, wk, one)) {
              moves++;
              if (y + 1 === 7) {
                for (const piece of PROMOTIONS) {
                  const v = shallowValue(
                    { white: "R", black: piece },
                    { stm: "w", wk, bk, a: r, b: one },
                    PROMOTION_PLIES,
                  );
                  if (v === 0) {
                    dead = true;
                    break;
                  }
                  if (v > worst) worst = v;
                }
              } else count++;
            }
            // 처음 줄에서 두 칸
            if (
              !dead &&
              y === 1 &&
              free(one) &&
              free(p + 16) &&
              !rookHits(r, bk, wk, p + 16)
            ) {
              moves++;
              count++;
            }
            // 룩을 잡으면(승급하며 잡아도) 백은 이기지 못한다
            if (!dead && pawnHits(p, r)) dead = true;
          }
          if (dead) {
            left[ib] = DEAD;
            continue;
          }
          if (moves === 0) {
            if (blackChecked) {
              value[ib] = 1;
              bucket(0).push(ib);
            }
            continue;
          }
          convMax[ib] = worst;
          if (count === 0) {
            value[ib] = worst + 1;
            bucket(worst).push(ib);
            continue;
          }
          left[ib] = count;
        }
      }
    }

  for (let lv = 0; lv < buckets.length + 1 && lv <= 253; lv++) {
    const list = buckets[lv];
    if (!list) continue;
    for (let n = 0; n < list.length; n++) {
      const i = list[n] as number;
      const y = (i % ROWS) + 1;
      let rest = Math.floor(i / ROWS);
      const r = rest & 63;
      rest >>= 6;
      const bk = rest & 63;
      rest >>= 6;
      const wk = rest & 63;
      const stm = rest >> 6;
      const p = y * 8 + f;
      if (stm === 0) {
        if (done[i]) continue;
        if (value[i] !== 0 && value[i] !== lv + 1) continue;
        value[i] = lv + 1;
        done[i] = 1;
        const lower = (j: number) => {
          const l = left[j] as number;
          if (l === 0 || l === DEAD) return;
          left[j] = l - 1;
          if (l === 1) {
            const qq = Math.max(lv, (convMax[j] as number) - 1) + 1;
            value[j] = qq + 1;
            bucket(qq).push(j);
          }
        };
        const occupied = (t: number) =>
          t === wk || t === bk || t === r || t === p;
        // 앞 판: 흑 킹이 옮겨 온 흑 차례 판(백이 체크를 받고 있으면 놓일 수 없다)
        if (!pawnHits(p, wk))
          for (const src of TB_KING[bk] as Int8Array) {
            if (occupied(src) || near(src, wk)) continue;
            lower(I(1, wk, src, r, y));
          }
        // 앞 판: 폰이 한 칸(처음 줄에서는 두 칸) 나온 흑 차례 판
        if (y - 1 >= 1 && !occupied(p - 8)) {
          if (!pawnHits(p - 8, wk)) lower(I(1, wk, bk, r, y - 1));
          if (y === 3 && !occupied(p - 16) && !pawnHits(p - 16, wk))
            lower(I(1, wk, bk, r, 1));
        }
      } else {
        const visit = (j: number) => {
          if (value[j] === 0) {
            value[j] = lv + 2;
            bucket(lv + 1).push(j);
          }
        };
        // 앞 판: 백 킹이나 룩이 옮겨 온 백 차례 판(흑이 체크를 받고 있으면 놓일 수 없다)
        for (const src of TB_KING[wk] as Int8Array) {
          if (src === bk || src === r || src === p || near(src, bk)) continue;
          if (rookHits(r, bk, src, p)) continue;
          visit(I(0, src, bk, r, y));
        }
        for (const ray of ROOK_RAYS[r] as number[][])
          for (const src of ray) {
            if (src === wk || src === bk || src === p) break;
            if (rookHits(src, bk, wk, p)) continue;
            visit(I(0, wk, bk, src, y));
          }
      }
    }
  }
  return value;
}

/** 세로줄 f의 연습 표(한 번만 만든다) */
export function krkpFileTable(f: number): Uint8Array {
  let t = built.get(f);
  if (!t) {
    t = buildKrkpFile(f);
    built.set(f, t);
  }
  return t;
}

/** 만들어 둔 표를 넣는다(브라우저가 일꾼(Worker)에서 만든 표를 받을 때, bench가 표를 바꿔 볼 때) */
export function setKrkpFileTable(f: number, table: Uint8Array): void {
  built.set(f, table);
}

/** 세로줄 f의 표가 만들어져 있나 */
export const krkpFileReady = (f: number) => built.has(f);

/** 연습 표로 판의 값(플라이 + 1, 0이면 백이 이기지 못함). 범위 밖 판이면 -1 */
export function krkpValue(s: TbBoard): number {
  const f = s.b & 7;
  const i = krkpFileIndex(f, s);
  if (i < 0) return -1;
  return krkpFileTable(f)[i] ?? 0;
}
