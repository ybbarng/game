/*
 * 루세나 꼴(백 킹+룩+7번째 가로줄 폰 대 흑 킹+룩)을 끝까지 푼 승패표(docs/26 6절 「룩 끝내기 기초」).
 * 7번째 가로줄의 폰은 승급(또는 흑 룩을 잡으며 승급)밖에 못 해서, 폰 자리를 하나로 묶으면 판은 두 킹·두 룩 자리뿐이다
 * (폰 칸마다 64⁴ × 차례 둘). 폰이 움직이거나 기물이 잡히면 이 판 밖으로 나가는데, 그 판의 값은 바로 정한다(`exit*`).
 * - 백이 승급: 흑이 지키지 않은 퀸을 바로 잡을 수 없고 스테일메이트가 아니면 이김(퀸 대 룩은 공개 자료대로 이김으로 본다)
 * - 백이 흑 룩을 잡음: 흑 킹만 남는다. 흑 킹이 지키지 않은 백 룩을 잡을 수 있으면 킹+폰 대 킹 승패표, 스테일메이트면 못 이김
 * - 흑 룩이 폰을 잡음: 백이 그 룩을 되잡아 룩 대 킹이 되면 이김. 흑 킹이 폰을 잡으면 룩 대 룩이라 못 이김
 * - 흑 룩이 백 룩을 잡음: 백 킹이 되잡아 킹+폰 대 킹 승패표로 이기면 이김. 흑 킹이 잡으면 못 이김
 * - 흑 차례에 둘 수가 없으면 메이트는 이김, 스테일메이트는 못 이김
 * 이 판 안은 끝에서부터 거꾸로 채운다(되돌린 수로 앞 판을 찾는 흔한 방법, `kpk.ts`와 같은 생각).
 * 끝까지 이김으로 정해지지 않은 판은 이기지 못한다(되풀이·50수 규칙으로 비김).
 * 값 `white[i]`·`black[i]`는 0(못 이김)이나 이김까지 걸린 반수 + 1(255에서 멈춤).
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63). 백 폰은 y가 줄어드는 쪽으로 간다.
 */

import { playRook, type RookEnding, rookMoves } from "./krpkr";
import { rookOutcome } from "./rook-ending";

const N = 64 * 64 * 64 * 64;

const fx = (i: number) => i & 7;
const fy = (i: number) => i >> 3;
const near = (a: number, b: number) =>
  Math.abs(fx(a) - fx(b)) <= 1 && Math.abs(fy(a) - fy(b)) <= 1;

const KING: Int8Array[] = Array.from({ length: 64 }, (_, i) => {
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = fx(i) + dx;
      const y = fy(i) + dy;
      if (x >= 0 && x < 8 && y >= 0 && y < 8) out.push(y * 8 + x);
    }
  return Int8Array.from(out);
});

/** 칸에서 네 방향으로 뻗는 줄(가까운 칸부터) */
const RAYS: Int8Array[][] = Array.from({ length: 64 }, (_, i) =>
  (
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const
  ).map(([dx, dy]) => {
    const out: number[] = [];
    let x = fx(i) + dx;
    let y = fy(i) + dy;
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      out.push(y * 8 + x);
      x += dx;
      y += dy;
    }
    return Int8Array.from(out);
  }),
);

/** 두 칸 사이의 칸(같은 가로·세로줄이 아니면 null) */
const BETWEEN: (Int8Array | null)[] = Array.from(
  { length: 64 * 64 },
  (_, k) => {
    const a = k >> 6;
    const b = k & 63;
    if (a === b) return null;
    if (fx(a) !== fx(b) && fy(a) !== fy(b)) return null;
    const sx = Math.sign(fx(b) - fx(a));
    const sy = Math.sign(fy(b) - fy(a));
    const out: number[] = [];
    let x = fx(a) + sx;
    let y = fy(a) + sy;
    while (x !== fx(b) || y !== fy(b)) {
      out.push(y * 8 + x);
      x += sx;
      y += sy;
    }
    return Int8Array.from(out);
  },
);

/** 룩(r)이 칸(t)을 노리나. 막는 칸은 o1~o4(-1은 없음) */
function sees(
  r: number,
  t: number,
  o1: number,
  o2: number,
  o3: number,
  o4: number,
): boolean {
  if (r < 0 || r === t) return false;
  const line = BETWEEN[r * 64 + t];
  if (!line) return false;
  for (let k = 0; k < line.length; k++) {
    const s = line[k] as number;
    if (s === o1 || s === o2 || s === o3 || s === o4) return false;
  }
  return true;
}

/** 루세나 꼴 승패표 하나(폰 칸 하나) */
export interface LucenaTable {
  /** 백 폰 칸(7번째 가로줄) */
  pawn: number;
  /** 백 차례 판의 값(0 못 이김, n은 이김까지 반수 + 1). 번호는 `lucenaIndex` */
  white: Uint8Array;
  /** 흑 차례 판의 값 */
  black: Uint8Array;
}

/** 판 번호(백 킹·백 룩·흑 킹·흑 룩) */
export const lucenaIndex = (wk: number, wr: number, bk: number, br: number) =>
  ((wk * 64 + wr) * 64 + bk) * 64 + br;

/** 표에서 판 하나의 값(백 차례·흑 차례). 폰이 표의 폰 칸이 아니거나 기물이 빠졌으면 null */
export function lucenaValue(t: LucenaTable, s: RookEnding): number | null {
  if (s.p !== t.pawn || s.pawn !== "w" || s.queen >= 0) return null;
  if (s.wr < 0 || s.br < 0) return null;
  const i = lucenaIndex(s.wk, s.wr, s.bk, s.br);
  return s.turn === "w" ? (t.white[i] as number) : (t.black[i] as number);
}

const state = (
  p: number,
  wk: number,
  wr: number,
  bk: number,
  br: number,
  turn: "w" | "b",
): RookEnding => ({ wk, wr, bk, br, p, pawn: "w", turn, queen: -1 });

/**
 * 표를 만든다. 폰 칸(7번째 가로줄, b~g)마다 몇십 초에서 몇 분 걸려 bench·도구에서만 쓴다.
 * `log`를 주면 단계마다 알린다
 */
export function buildLucenaTable(
  pawn: number,
  log?: (what: string) => void,
): LucenaTable {
  const p = pawn;
  const white = new Uint8Array(N);
  const black = new Uint8Array(N);
  // 흑 차례 판: 아직 이김으로 정해지지 않은 응수 수(-1은 못 이김으로 정해짐, 0은 아직 안 셈)
  const left = new Int8Array(N);

  const hitW = (t: number, wk: number, wr: number, bk: number, br: number) =>
    near(t, wk) ||
    (fy(t) === fy(p) - 1 && Math.abs(fx(t) - fx(p)) === 1) ||
    sees(wr, t, wk, bk, br, p);
  const hitB = (t: number, wk: number, wr: number, bk: number, br: number) =>
    near(t, bk) || sees(br, t, wk, wr, bk, p);
  const distinct = (wk: number, wr: number, bk: number, br: number) =>
    wk !== wr &&
    wk !== bk &&
    wk !== br &&
    wr !== bk &&
    wr !== br &&
    bk !== br &&
    wk !== p &&
    wr !== p &&
    bk !== p &&
    br !== p &&
    !near(wk, bk);
  /** 백 차례로 놓일 수 있나(흑 킹이 체크가 아님) */
  const okW = (wk: number, wr: number, bk: number, br: number) =>
    distinct(wk, wr, bk, br) && !hitW(bk, wk, wr, bk, br);
  /** 흑 차례로 놓일 수 있나(백 킹이 체크가 아님) */
  const okB = (wk: number, wr: number, bk: number, br: number) =>
    distinct(wk, wr, bk, br) && !hitB(wk, wk, wr, bk, br);

  const slow = (s: RookEnding) => rookOutcome(s) === "win";

  /** 백이 승급(곧장 q로): 판 밖의 값 */
  const exitPromote = (
    wk: number,
    wr: number,
    bk: number,
    br: number,
  ): boolean => {
    const q = p - 8;
    const attacked = near(q, bk) || sees(br, q, wk, wr, bk, -1);
    const guarded = near(q, wk) || sees(wr, q, wk, bk, br, -1);
    if (attacked && !guarded) return false;
    // 스테일메이트가 아닌지: 흑 룩이 묶이지 않고 움직일 칸이 있으면 둘 수가 있다. 아니면 천천히 센다
    const s: RookEnding = {
      wk,
      wr,
      bk,
      br,
      p: -1,
      pawn: "w",
      turn: "b",
      queen: q,
    };
    const aligned =
      fx(bk) === fx(br) ||
      fy(bk) === fy(br) ||
      Math.abs(fx(bk) - fx(br)) === Math.abs(fy(bk) - fy(br));
    if (!aligned) {
      for (const ray of RAYS[br] as Int8Array[]) {
        const first = ray[0];
        if (first === undefined) continue;
        if (first !== bk) return true;
      }
    }
    return slow(s);
  };

  /** 백이 흑 룩을 잡음(킹이나 룩으로, 또는 폰이 잡으며 승급): 판 밖의 값 */
  const exitTakeRook = (s: RookEnding) => slow(s);

  /** 흑 룩이 폰을 잡음(흑 룩이 p에 있다, 백 차례): 백이 되잡아 룩 대 킹이 되면 이김 */
  const exitRookTakesPawn = (wk: number, wr: number, bk: number): boolean => {
    // 백 킹이 되잡기(p가 흑 킹 옆이 아니어야): 룩 대 킹, 스테일메이트가 아닌지까지 `rookOutcome`으로
    if (near(wk, p) && !near(p, bk) && slow(state(-1, p, wr, bk, -1, "b")))
      return true;
    // 백 룩이 되잡기: 흑 킹이 지키지 않은 룩을 잡으면 킹 대 킹이라 `rookOutcome`이 못 이김으로 본다
    if (sees(wr, p, wk, bk, -1, -1) && slow(state(-1, wk, p, bk, -1, "b")))
      return true;
    return false;
  };

  /** 흑 룩이 백 룩을 잡음(흑 룩이 wr 자리, 백 차례): 백 킹이 되잡아 이기면 */
  const exitRookTakesRook = (s: RookEnding) =>
    rookMoves(s).some(
      (m) => m.from === s.wk && m.to === s.br && slow(playRook(s, m)),
    );

  // 1. 처음 값: 판 밖으로 나가는 수와 둘 수 없는 판
  const queue = new Int32Array(2 * N);
  let qHead = 0;
  let qTail = 0;
  for (let wk = 0; wk < 64; wk++) {
    for (let wr = 0; wr < 64; wr++)
      for (let bk = 0; bk < 64; bk++)
        for (let br = 0; br < 64; br++) {
          if (!distinct(wk, wr, bk, br)) continue;
          const i = lucenaIndex(wk, wr, bk, br);
          // 백 차례: 판 밖으로 나가 이기는 수가 있나
          if (!hitW(bk, wk, wr, bk, br)) {
            let win = false;
            // 승급: 앞 칸이 비었고, 승급한 뒤 백 킹이 흑 룩에 체크를 받지 않아야(퀸이 막을 수도, 폰이 막던 줄이 열릴 수도)
            const q = p - 8;
            if (
              q !== wk &&
              q !== wr &&
              q !== bk &&
              q !== br &&
              !sees(br, wk, wr, bk, q, -1)
            )
              win = exitPromote(wk, wr, bk, br);
            // 잡으며 승급
            if (!win)
              for (const t of [p - 9, p - 7]) {
                if (t !== br || Math.abs(fx(t) - fx(p)) !== 1) continue;
                const s = state(p, wk, wr, bk, br, "w");
                const m = rookMoves(s).find((x) => x.from === p && x.to === t);
                if (m && slow(playRook(s, m))) win = true;
              }
            // 킹·룩으로 흑 룩 잡기
            if (!win) {
              const kingTakes = near(wk, br) && !near(br, bk);
              const rookTakes = sees(wr, br, wk, bk, p, -1);
              if (kingTakes || rookTakes) {
                const s = state(p, wk, wr, bk, br, "w");
                for (const m of rookMoves(s))
                  if (m.to === br && exitTakeRook(playRook(s, m))) {
                    win = true;
                    break;
                  }
              }
            }
            if (win) {
              white[i] = 1;
              queue[qTail++] = i;
            }
          }
          // 흑 차례: 응수를 세고, 판 밖으로 나가 못 이기는 응수가 있으면 못 이김
          if (!hitB(wk, wk, wr, bk, br)) {
            let count = 0;
            let lose = false;
            let any = false;
            // 흑 킹
            const ks = KING[bk] as Int8Array;
            for (let k = 0; k < ks.length && !lose; k++) {
              const t = ks[k] as number;
              if (t === br || near(t, wk)) continue;
              if (t === wr) {
                if (hitW(t, wk, -1, t, br)) continue;
                any = true;
                lose = true; // 흑 킹이 백 룩을 잡으면 못 이김으로 본다
                continue;
              }
              if (t === p) {
                if (hitW(t, wk, wr, t, br)) continue;
                any = true;
                lose = true; // 흑 킹이 폰을 잡으면 룩 대 룩
                continue;
              }
              if (hitW(t, wk, wr, t, br)) continue;
              any = true;
              count++;
            }
            // 흑 룩
            const rays = RAYS[br] as Int8Array[];
            for (let d = 0; d < 4 && !lose; d++) {
              const ray = rays[d] as Int8Array;
              for (let k = 0; k < ray.length; k++) {
                const t = ray[k] as number;
                if (t === bk || t === wk) break;
                if (t === wr) {
                  if (!hitW(bk, wk, -1, bk, t)) {
                    any = true;
                    if (!exitRookTakesRook(state(p, wk, -1, bk, t, "w")))
                      lose = true;
                  }
                  break;
                }
                if (t === p) {
                  if (!sees(wr, bk, wk, t, -1, -1)) {
                    any = true;
                    if (!exitRookTakesPawn(wk, wr, bk)) lose = true;
                  }
                  break;
                }
                if (!hitW(bk, wk, wr, bk, t)) {
                  any = true;
                  count++;
                }
              }
            }
            if (lose) left[i] = -1;
            else if (!any) {
              // 둘 수가 없다: 메이트면 이김
              if (hitW(bk, wk, wr, bk, br)) {
                black[i] = 1;
                queue[qTail++] = N + i;
              } else left[i] = -1;
            } else if (count === 0) {
              black[i] = 1;
              queue[qTail++] = N + i;
            } else left[i] = count;
          }
        }
    if (log && wk % 8 === 7) log(`처음 값 ${wk + 1}/64`);
  }
  log?.(`처음 이김 ${qTail}`);

  // 2. 거꾸로 넓히기
  while (qHead < qTail) {
    const e = queue[qHead++] as number;
    const isBlack = e >= N;
    const i = isBlack ? e - N : e;
    const br = i & 63;
    const bk = (i >> 6) & 63;
    const wr = (i >> 12) & 63;
    const wk = (i >> 18) & 63;
    const v = (isBlack ? black[i] : white[i]) as number;
    const nv = v >= 254 ? 255 : v + 1;
    if (!isBlack) {
      // 이긴 백 차례 판 i: 흑이 방금 둔 수를 되돌려 앞의 흑 차례 판을 찾는다
      const ks = KING[bk] as Int8Array;
      for (let k = 0; k < ks.length; k++) {
        const s = ks[k] as number;
        if (s === wk || s === wr || s === br || s === p || near(s, wk))
          continue;
        if (!okB(wk, wr, s, br)) continue;
        const j = lucenaIndex(wk, wr, s, br);
        if (black[j] || (left[j] as number) <= 0) continue;
        left[j] = (left[j] as number) - 1;
        if (left[j] === 0) {
          black[j] = nv;
          queue[qTail++] = N + j;
        }
      }
      const rays = RAYS[br] as Int8Array[];
      for (let d = 0; d < 4; d++) {
        const ray = rays[d] as Int8Array;
        for (let k = 0; k < ray.length; k++) {
          const s = ray[k] as number;
          if (s === wk || s === wr || s === bk || s === p) break;
          if (!okB(wk, wr, bk, s)) continue;
          const j = lucenaIndex(wk, wr, bk, s);
          if (black[j] || (left[j] as number) <= 0) continue;
          left[j] = (left[j] as number) - 1;
          if (left[j] === 0) {
            black[j] = nv;
            queue[qTail++] = N + j;
          }
        }
      }
    } else {
      // 이긴 흑 차례 판 i: 백이 방금 둔 수(킹·룩)를 되돌려 앞의 백 차례 판을 찾는다
      const ks = KING[wk] as Int8Array;
      for (let k = 0; k < ks.length; k++) {
        const s = ks[k] as number;
        if (s === wr || s === bk || s === br || s === p || near(s, bk))
          continue;
        if (!okW(s, wr, bk, br)) continue;
        const j = lucenaIndex(s, wr, bk, br);
        if (white[j]) continue;
        white[j] = nv;
        queue[qTail++] = j;
      }
      const rays = RAYS[wr] as Int8Array[];
      for (let d = 0; d < 4; d++) {
        const ray = rays[d] as Int8Array;
        for (let k = 0; k < ray.length; k++) {
          const s = ray[k] as number;
          if (s === wk || s === bk || s === br || s === p) break;
          if (!okW(wk, s, bk, br)) continue;
          const j = lucenaIndex(wk, s, bk, br);
          if (white[j]) continue;
          white[j] = nv;
          queue[qTail++] = j;
        }
      }
    }
  }
  log?.(`끝: 넓힌 판 ${qTail}`);
  return { pawn, white, black };
}
