/*
 * 킹+퀸 대 킹+폰(docs/60 2-3절 「퀸 대 폰」). 흑 폰이 2번째 가로줄(흑 쪽에서 센 7번째 줄, 한 칸이면 승급)에 있는 판만 모은
 * 표다. 이 판들에서 폰은 앞으로 가면 바로 승급하므로, 같은 짜임으로 두는 수(킹·퀸이 옮김)는 이 판들 안에서만 돈다.
 * 값은 `tablebase.ts`와 같은 거꾸로 넓히기로 채운다(백이 메이트할 때까지 플라이 + 1, 0이면 백이 이기지 못함).
 * 백이 폰을 잡으면 킹+퀸 대 킹 표, 흑 킹이 퀸을 잡거나 폰이 퀸을 잡으며 승급하면 백은 이기지 못한다(0).
 * 폰이 잡지 않고 승급한 판(킹+퀸 대 킹+퀸·룩·비숍·나이트)은 표가 둘이다.
 * - 정확한 표(`kqkpExactSlice`, bench): 승급 뒤 짜임의 표 넷을 모두 만들어 값을 가져온다. 한 벌에 십몇 초라 화면에서는 못 만든다
 * - 연습 표(`buildKqkpSlice`, 화면): 연습 규칙 「흑이 승급하면 백은 바로 다음 수에 그 기물을 잡거나 메이트한다」를 넣은 표.
 *   승급한 판은 백의 한 수만 읽는다(`PROMOTION_PLIES`, 잡으면 킹+퀸 대 킹 표). 그래서 승급한 기물을 바로 못 잡아도
 *   스큐어(체크한 뒤 잡기)나 긴 킹+퀸 대 킹+룩으로 이기는 판은 이 표에서 이기지 못하는 판이다. 두 표가 승패로 갈리는 판 수는
 *   bench 기록(`apps/web` `kqkp-checked.json`)에 있다
 * 연습 표는 같은 셈을 일반 표 만들기로 한 것(`kqkpShallowSlice`)과 판마다 같은지 bench가 본다.
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import {
  PROMOTIONS,
  TB_KING,
  TB_QUEEN_RAYS,
  type TbBoard,
  type TbMaterial,
  type TbMove,
  type TbPiece,
  type TbSpace,
  tbHits,
  tbInCheck,
  tbMoves,
  tbNear,
  tbSolve,
  tbTable,
  tbValid,
  tbValue,
} from "./tablebase";

/** 킹+퀸 대 킹+폰 */
export const KQKP: TbMaterial = { white: "Q", black: "P" };

/** 폰이 있는 가로줄(y=6, 2번째 가로줄) */
export const KQKP_PAWN_ROW = 6;

/** 판: 차례, 백 킹, 흑 킹, 퀸, 폰 */
export interface KqkpBoard {
  stm: "w" | "b";
  wk: number;
  bk: number;
  q: number;
  p: number;
}

/** 표의 판 수: 차례 2 × 백 킹 64 × 흑 킹 64 × 퀸 64 × 폰 세로줄 8 */
export const KQKP_SIZE = 2 * 64 * 64 * 64 * 8;

const toTb = (s: KqkpBoard): TbBoard => ({
  stm: s.stm,
  wk: s.wk,
  bk: s.bk,
  a: s.q,
  b: s.p,
});

/** 판 번호(폰이 2번째 가로줄이 아니면 -1) */
export function kqkpIndex(s: KqkpBoard): number {
  if (s.p >> 3 !== KQKP_PAWN_ROW || s.q < 0) return -1;
  return (
    ((((s.stm === "w" ? 0 : 1) * 64 + s.wk) * 64 + s.bk) * 64 + s.q) * 8 +
    (s.p & 7)
  );
}

/** 판 번호를 판으로 */
export function kqkpBoard(i: number): KqkpBoard {
  const file = i & 7;
  let r = i >> 3;
  const q = r & 63;
  r >>= 6;
  const bk = r & 63;
  r >>= 6;
  const wk = r & 63;
  return {
    stm: r >> 6 === 0 ? "w" : "b",
    wk,
    bk,
    q,
    p: KQKP_PAWN_ROW * 8 + file,
  };
}

/** 승급한 판(백 차례)을 읽는 깊이(플라이): 연습 규칙대로 백의 한 수 */
export const PROMOTION_PLIES = 1;

/**
 * 짧게 읽은 값: 이 판(짜임 m)에서 `plies` 플라이 안에 메이트하거나 기물이 잡혀 기물 셋 판이 되는 길만 본다.
 * 기물 셋 판은 그 표의 값(정확). 백이 이기면 플라이 + 1, 그 안에 정해지지 않으면 0
 */
export function shallowValue(m: TbMaterial, s: TbBoard, plies: number): number {
  // 깊이를 다 쓴 판은 흑이 메이트됐는지만 본다(체크가 아니면 수를 만들지 않는다)
  if (plies <= 0)
    return s.stm === "b" && tbInCheck(m, s) && tbMoves(m, s).length === 0
      ? 1
      : 0;
  const moves = tbMoves(m, s);
  if (moves.length === 0) return s.stm === "b" && tbInCheck(m, s) ? 1 : 0;
  if (s.stm === "w") {
    let best = 0;
    for (const mv of moves) {
      const v =
        mv.material === m
          ? shallowValue(m, mv.after, plies - 1)
          : tbValue(mv.material, "w", mv.after);
      if (v > 0 && (best === 0 || v + 1 < best)) best = v + 1;
    }
    return best;
  }
  let worst = 0;
  for (const mv of moves) {
    const v =
      mv.material === m
        ? shallowValue(m, mv.after, plies - 1)
        : tbValue(mv.material, "w", mv.after);
    if (v === 0) return 0;
    if (v > worst) worst = v;
  }
  return worst + 1;
}

/** 흑 폰이 잡지 않고 승급한 수의 값을 짧게 읽기로(화면) */
const promotionShallow = (mv: TbMove) =>
  shallowValue(mv.material, mv.after, PROMOTION_PLIES);

/** 흑 폰이 잡지 않고 승급한 수의 값을 승급 뒤 짜임의 표로(정확, bench) */
const promotionExact = (mv: TbMove) => tbValue(mv.material, "w", mv.after);

function space(promotion: (mv: TbMove) => number): TbSpace {
  return {
    material: KQKP,
    winner: "w",
    size: KQKP_SIZE,
    board: (i) => {
      const s = toTb(kqkpBoard(i));
      return tbValid(KQKP, s) ? s : null;
    },
    index: (s) => kqkpIndex({ stm: s.stm, wk: s.wk, bk: s.bk, q: s.a, p: s.b }),
    conv: (mv) =>
      mv.promotion && mv.material.white
        ? promotion(mv)
        : tbValue(mv.material, "w", mv.after),
  };
}

let built: Uint8Array | null = null;

/** 일반 표 만들기(`tbSolve`)에 승급을 짧게 읽기로 넣은 표(bench가 빠른 표와 견준다) */
export const kqkpShallowSlice = () => tbSolve(space(promotionShallow));

const KQK: TbMaterial = { white: "Q", black: null };
const near = tbNear;
const queenHits = (q: number, to: number, o1: number, o2: number) =>
  tbHits("Q", q, to, o1, o2, -1);
/** 흑 폰(p)이 이 칸을 노리나 */
const pawnHits = (p: number, at: number) =>
  at >> 3 === (p >> 3) + 1 && Math.abs((at & 7) - (p & 7)) === 1;

/**
 * 흑 폰이 잡지 않고 승급한 판(백 차례)의 값을 짧게 읽기로: 백이 승급한 기물을 잡거나(그 뒤 킹+퀸 대 킹 표) 한 수에 메이트하는
 * 길만 본다(`shallowValue`의 한 플라이와 같은 값, bench가 견준다)
 */
function promotionFast(
  kqk: Uint8Array,
  wk: number,
  bk: number,
  q: number,
  t: number,
  piece: TbPiece,
): number {
  // 백 킹이 승급한 기물에 체크를 받고 있으면 일반 셈으로(드물다)
  if (tbHits(piece, t, wk, bk, q, -1))
    return shallowValue(
      { white: "Q", black: piece },
      { stm: "w", wk, bk, a: q, b: t },
      1,
    );
  let best = 0;
  // 잡기: 킹(흑 킹이 지키지 않을 때)과 퀸(흑 킹이 지키면 표가 0)
  if (near(wk, t) && !near(t, bk)) {
    const v = kqk[((64 + t) * 64 + bk) * 64 + q] ?? 0;
    if (v > 0) best = v + 1;
  }
  if (queenHits(q, t, wk, bk)) {
    const v = kqk[((64 + wk) * 64 + bk) * 64 + t] ?? 0;
    if (v > 0 && (best === 0 || v + 1 < best)) best = v + 1;
  }
  if (best === 1 + 1) return best; // 잡자마자 메이트보다 빠를 수 없다
  // 한 수 메이트: 퀸 수 가운데 체크가 되는 수, 킹 수 가운데 퀸 길을 열어 체크가 되는 수만 본다
  for (const ray of TB_QUEEN_RAYS[q] as Int8Array[])
    for (const d of ray) {
      if (d === wk || d === bk) break;
      if (d === t) break; // 잡기는 위에서 셈
      if (!queenHits(d, bk, wk, t)) continue;
      if (tbHits(piece, t, wk, bk, d, -1)) continue; // 백 킹이 체크로 남는다
      if (matedBy(piece, wk, bk, d, t)) return 2;
    }
  for (const k of TB_KING[wk] as Int8Array) {
    if (k === q || k === t || near(k, bk)) continue;
    if (!queenHits(q, bk, k, t)) continue;
    if (tbHits(piece, t, k, bk, q, -1)) continue;
    if (matedBy(piece, k, bk, q, t)) return 2;
  }
  return best;
}

/**
 * 퀸(d)이 체크한 흑 킹(bk)이 메이트인가(흑 기물 piece가 t에 있다): 킹이 피할 칸, 기물이 퀸을 잡거나 사이에 끼는 수가 없다.
 * 흑 기물은 핀될 수 없다(백 기물이 퀸 하나라 그 퀸이 이미 체크 중이다)
 */
function matedBy(
  piece: TbPiece,
  wk: number,
  bk: number,
  d: number,
  t: number,
): boolean {
  for (const k of TB_KING[bk] as Int8Array) {
    if (k === t || near(k, wk)) continue;
    if (k === d) return false; // 지켜지지 않은 퀸을 잡는다(near(d, wk)면 위에서 걸렀다)
    if (!queenHits(d, k, wk, t)) return false;
  }
  if (tbHits(piece, t, d, wk, bk, -1)) return false; // 기물이 퀸을 잡는다
  // 사이에 끼기: 퀸과 흑 킹 사이 칸으로 기물이 간다(나이트는 체크 길과 상관없이 뛰어 간다)
  const dx = Math.sign((bk & 7) - (d & 7));
  const dy = Math.sign((bk >> 3) - (d >> 3));
  for (let at = d + dy * 8 + dx; at !== bk; at += dy * 8 + dx)
    if (tbHits(piece, t, at, wk, bk, d)) return false;
  return true;
}

/**
 * 화면이 쓰는 빠른 표: `tbSolve`와 같은 거꾸로 넓히기를 이 판들(폰이 2번째 가로줄)에만 맞춰 짠 것. 승급은 `promotionFast`.
 * bench가 일반 표 만들기로 만든 정확한 표(`kqkpExactSlice`)와 판마다 같은지 본다
 */
export function buildKqkpSlice(): Uint8Array {
  const kqk = tbTable(KQK, "w").value;
  const N = KQKP_SIZE;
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
  const I = (stm: number, wk: number, bk: number, q: number, f: number) =>
    (((stm * 64 + wk) * 64 + bk) * 64 + q) * 8 + f;
  const kqkB = (wk: number, bk: number, q: number) =>
    kqk[((64 + wk) * 64 + bk) * 64 + q] ?? 0;

  for (let wk = 0; wk < 64; wk++)
    for (let bk = 0; bk < 64; bk++) {
      if (wk === bk || near(wk, bk)) continue;
      for (let q = 0; q < 64; q++) {
        if (q === wk || q === bk) continue;
        for (let f = 0; f < 8; f++) {
          const p = 48 + f;
          if (p === wk || p === bk || p === q) continue;
          const whiteChecked = pawnHits(p, wk);
          const blackChecked = queenHits(q, bk, wk, p);
          // 백 차례(흑이 체크를 받고 있으면 놓일 수 없다): 폰을 잡는 수의 가장 짧은 값을 후보로
          if (!blackChecked) {
            const iw = I(0, wk, bk, q, f);
            let best = 0;
            const take = (v: number) => {
              if (v > 0 && (best === 0 || v < best)) best = v;
            };
            if (near(wk, p) && !near(p, bk)) take(kqkB(p, bk, q));
            if (queenHits(q, p, wk, bk)) take(kqkB(wk, bk, p));
            if (best > 0) bucket(best).push(iw);
          }
          // 흑 차례(백이 체크를 받고 있으면 놓일 수 없다)
          if (whiteChecked) continue;
          const ib = I(1, wk, bk, q, f);
          let count = 0;
          let worst = 0;
          let dead = false;
          let moves = 0;
          for (const k of TB_KING[bk] as Int8Array) {
            if (k === p || near(k, wk)) continue;
            if (k === q) {
              dead = true; // 지켜지지 않은 퀸을 잡는다
              break;
            }
            if (queenHits(q, k, wk, p)) continue;
            count++;
            moves++;
          }
          if (!dead) {
            const t = p + 8;
            // 승급(잡지 않고): 승급한 기물이 퀸 길을 막아 체크를 풀 수도 있다
            if (t !== wk && t !== bk && t !== q && !queenHits(q, bk, wk, t)) {
              moves++;
              for (const piece of PROMOTIONS) {
                const v = promotionFast(kqk, wk, bk, q, t, piece);
                if (v === 0) {
                  dead = true;
                  break;
                }
                if (v > worst) worst = v;
              }
            }
            // 퀸을 잡으며 승급하면 백은 이기지 못한다
            if (!dead && pawnHits(p, q)) dead = true;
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
      const f = i & 7;
      const q = (i >> 3) & 63;
      const bk = (i >> 9) & 63;
      const wk = (i >> 15) & 63;
      const stm = i >> 21;
      const p = 48 + f;
      if (stm === 0) {
        if (done[i]) continue;
        if (value[i] !== 0 && value[i] !== lv + 1) continue;
        value[i] = lv + 1;
        done[i] = 1;
        // 앞 판: 흑 킹이 옮겨 온 흑 차례 판(폰은 앞 가로줄에서 오면 이 판들 밖이다)
        if (pawnHits(p, wk)) continue; // 흑 차례에 백이 체크를 받고 있을 수 없다
        for (const src of TB_KING[bk] as Int8Array) {
          if (src === wk || src === q || src === p || near(src, wk)) continue;
          const j = I(1, wk, src, q, f);
          const l = left[j] as number;
          if (l === 0 || l === DEAD) continue;
          left[j] = l - 1;
          if (l === 1) {
            const qq = Math.max(lv, (convMax[j] as number) - 1) + 1;
            value[j] = qq + 1;
            bucket(qq).push(j);
          }
        }
      } else {
        const visit = (j: number) => {
          if (value[j] === 0) {
            value[j] = lv + 2;
            bucket(lv + 1).push(j);
          }
        };
        // 앞 판: 백 킹이나 퀸이 옮겨 온 백 차례 판(흑이 체크를 받고 있으면 놓일 수 없다)
        for (const src of TB_KING[wk] as Int8Array) {
          if (src === bk || src === q || src === p || near(src, bk)) continue;
          if (queenHits(q, bk, src, p)) continue;
          visit(I(0, src, bk, q, f));
        }
        for (const ray of TB_QUEEN_RAYS[q] as Int8Array[])
          for (const src of ray) {
            if (src === wk || src === bk || src === p) break;
            if (queenHits(src, bk, wk, p)) continue;
            visit(I(0, wk, bk, src, f));
          }
      }
    }
  }
  return value;
}

/** 승급 뒤 짜임의 표를 모두 만들어 채운 정확한 표(bench가 화면 표와 견준다, 표 넷을 만들어 1분 남짓) */
export const kqkpExactSlice = () => tbSolve(space(promotionExact));

/** 화면이 쓰는 표(한 번만 만든다) */
export function kqkpTable(): Uint8Array {
  if (!built) built = buildKqkpSlice();
  return built;
}

/** 표를 미리 넣어 둔다(브라우저가 일꾼(Worker)에서 만든 표를 받을 때) */
export function setKqkpTable(table: Uint8Array): void {
  built = table;
}

/** 표가 만들어져 있나 */
export const kqkpReady = () => built !== null;

/** 판의 값(플라이 + 1, 0이면 백이 이기지 못함). 폰이 2번째 가로줄이 아니면 -1 */
export function kqkpValue(s: KqkpBoard): number {
  const i = kqkpIndex(s);
  if (i < 0) return -1;
  return kqkpTable()[i] ?? 0;
}
