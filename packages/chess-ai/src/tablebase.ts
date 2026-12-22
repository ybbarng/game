/*
 * 기물 넷 이하 끝내기 표(docs/60 2-3절 「퀸 대 폰」). 두 킹과, 편마다 기물 하나까지(백은 퀸·룩·비숍·나이트, 흑은 그 넷과 폰)
 * 놓일 수 있는 모든 판에서 「이기는 편(winner)이 몇 플라이(한쪽이 한 번 두는 것) 만에 메이트하나」를 정확히 채운다.
 * `kxk.ts`·`kbnk.ts`와 같은 거꾸로 넓히기이고, 기물이 잡히거나 폰이 승급해 기물 짜임이 바뀌는 수는 그 짜임의 표를
 * 먼저 만들어 값을 가져온다(승급은 퀸·룩·비숍·나이트 넷 모두 본다).
 * - 이기는 편 차례 판: 진 편 차례 판 가운데 n플라이 만에 메이트되는 판으로 갈 수 있으면 n+1(가장 짧은 것)
 * - 진 편 차례 판: 모든 수가 이기는 편이 이기는 판으로 가면, 그 가운데 가장 긴 것 + 1
 * - 메이트된 판은 0플라이, 스테일메이트·놓일 수 없는 판·이기지 못하는 판은 표에 0(값이 없음)
 * 값은 플라이 + 1로 둔다(0은 「이 편이 이기지 못한다」). 이기는 편 차례 판은 홀수 플라이, 진 편 차례 판은 짝수 플라이다.
 * 비김과 진 편의 승리는 가르지 않는다. 가르려면 이기는 편을 바꿔 한 벌 더 만든다(bench가 그렇게 한다).
 * 같은 판 되풀이·50수 규칙은 보지 않는다(표 끝내기의 널리 쓰는 정의). 앙파상은 흑 폰 하나뿐이라 생기지 않는다.
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63). 흑 폰은 y가 커지는 쪽(1번째 가로줄 y=7)으로 가고 y=1에서 두 칸 갈 수 있다.
 * 판 번호: ((((차례 × 64 + 백 킹) × 64 + 흑 킹) × A + 백 기물) × B + 흑 기물), 기물이 없으면 그 자리 크기(A·B)는 1.
 * 기물 넷 판은 3,355만여 칸이라 한 벌에 몇 초~십몇 초 걸려 단위 시험에서는 기물 셋 판만 만든다.
 */

/** 표가 다루는 기물. 폰(P)은 흑 폰만 */
export type TbPiece = "Q" | "R" | "B" | "N" | "P";

export type TbSide = "w" | "b";

/** 기물 짜임: 두 킹 밖에 편마다 기물 하나까지 */
export interface TbMaterial {
  white: TbPiece | null;
  black: TbPiece | null;
}

/** 판: 차례, 두 킹, 백 기물(a)·흑 기물(b) 자리(없으면 -1) */
export interface TbBoard {
  stm: TbSide;
  wk: number;
  bk: number;
  a: number;
  b: number;
}

export interface TbTable {
  material: TbMaterial;
  winner: TbSide;
  /** 판 번호마다 이기는 편이 메이트할 때까지 플라이 + 1. 0이면 이기지 못하거나 놓일 수 없는 판 */
  value: Uint8Array;
}

/** 승급할 수 있는 기물 */
export const PROMOTIONS: readonly TbPiece[] = ["Q", "R", "B", "N"];

/* ───────────────────────── 칸 표 ───────────────────────── */

const fx = (i: number) => i & 7;
const fy = (i: number) => i >> 3;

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

const ROOK_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const BISHOP_DIRS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** 칸마다 방향마다 뻗는 칸(가까운 칸부터) */
const raysOf = (dirs: readonly (readonly [number, number])[]) =>
  Array.from({ length: 64 }, (_, i) =>
    dirs.map(([dx, dy]) => {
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
const ROOK_RAYS = raysOf(ROOK_DIRS);
const BISHOP_RAYS = raysOf(BISHOP_DIRS);
const QUEEN_RAYS = ROOK_RAYS.map((r, i) => [
  ...r,
  ...(BISHOP_RAYS[i] as Int8Array[]),
]);

const raysFor = (p: TbPiece): Int8Array[][] =>
  p === "R" ? ROOK_RAYS : p === "B" ? BISHOP_RAYS : QUEEN_RAYS;

/** 두 칸이 붙어 있나(같은 칸 포함) */
const NEAR = new Uint8Array(4096);
/** 두 칸이 같은 가로·세로줄(1)이나 대각선(2)인가 */
const ALIGN = new Uint8Array(4096);
/** 두 칸 사이 칸(양끝 빼고)을 64칸 비트로(아래 32·위 32) */
const BETWEEN_LO = new Uint32Array(4096);
const BETWEEN_HI = new Uint32Array(4096);
const KNIGHT_HIT = new Uint8Array(4096);
for (let a = 0; a < 64; a++)
  for (let b = 0; b < 64; b++) {
    const k = a * 64 + b;
    const dx = fx(b) - fx(a);
    const dy = fy(b) - fy(a);
    NEAR[k] = Math.abs(dx) <= 1 && Math.abs(dy) <= 1 ? 1 : 0;
    KNIGHT_HIT[k] =
      (Math.abs(dx) === 1 && Math.abs(dy) === 2) ||
      (Math.abs(dx) === 2 && Math.abs(dy) === 1)
        ? 1
        : 0;
    if (a === b) continue;
    if (dx === 0 || dy === 0) ALIGN[k] = 1;
    else if (Math.abs(dx) === Math.abs(dy)) ALIGN[k] = 2;
    else continue;
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    let x = fx(a) + sx;
    let y = fy(a) + sy;
    let lo = 0;
    let hi = 0;
    while (x !== fx(b) || y !== fy(b)) {
      const t = y * 8 + x;
      if (t < 32) lo |= 1 << t;
      else hi |= 1 << (t - 32);
      x += sx;
      y += sy;
    }
    BETWEEN_LO[k] = lo >>> 0;
    BETWEEN_HI[k] = hi >>> 0;
  }

/** 칸 t가 from–to 사이에 있나(t가 -1이면 아니다) */
const between = (from: number, to: number, t: number) =>
  t >= 0 &&
  (t < 32
    ? (((BETWEEN_LO[from * 64 + to] as number) >>> t) & 1) === 1
    : (((BETWEEN_HI[from * 64 + to] as number) >>> (t - 32)) & 1) === 1);

/**
 * 기물(종류 p, 자리 from)이 칸 to를 노리나. o1~o3은 길을 막을 수 있는 다른 기물 자리(없으면 -1).
 * 폰은 흑 폰(아래로 비스듬히 한 칸)
 */
function hits(
  p: TbPiece,
  from: number,
  to: number,
  o1: number,
  o2: number,
  o3: number,
): boolean {
  if (from < 0 || from === to) return false;
  const k = from * 64 + to;
  if (p === "N") return KNIGHT_HIT[k] === 1;
  if (p === "P")
    return fy(to) === fy(from) + 1 && Math.abs(fx(to) - fx(from)) === 1;
  const al = ALIGN[k] as number;
  if (al === 0) return false;
  if (p === "R" && al !== 1) return false;
  if (p === "B" && al !== 2) return false;
  return (
    !between(from, to, o1) && !between(from, to, o2) && !between(from, to, o3)
  );
}

/** 칸 표를 다른 표 만들기(`kqkp.ts`의 빠른 표)가 함께 쓴다 */
export const tbHits = hits;
export const tbNear = (a: number, b: number) => NEAR[a * 64 + b] === 1;
export const TB_KING = KING;
export const TB_QUEEN_RAYS = QUEEN_RAYS;

/** 판에서 백 킹이 체크를 받고 있나(흑 기물이 노림) */
const whiteInCheck = (
  m: TbMaterial,
  wk: number,
  bk: number,
  a: number,
  b: number,
) => b >= 0 && hits(m.black as TbPiece, b, wk, bk, a, -1);

/** 판에서 흑 킹이 체크를 받고 있나(백 기물이 노림) */
const blackInCheck = (
  m: TbMaterial,
  wk: number,
  bk: number,
  a: number,
  b: number,
) => a >= 0 && hits(m.white as TbPiece, a, bk, wk, b, -1);

/* ───────────────────────── 판 번호 ───────────────────────── */

const sizeA = (m: TbMaterial) => (m.white ? 64 : 1);
const sizeB = (m: TbMaterial) => (m.black ? 64 : 1);

/** 표의 판 수 */
export const tbSize = (m: TbMaterial) => 2 * 64 * 64 * sizeA(m) * sizeB(m);

/** 판 번호 */
export function tbIndex(m: TbMaterial, s: TbBoard): number {
  const A = sizeA(m);
  const B = sizeB(m);
  return (
    ((((s.stm === "w" ? 0 : 1) * 64 + s.wk) * 64 + s.bk) * A +
      Math.max(0, s.a)) *
      B +
    Math.max(0, s.b)
  );
}

/** 판 번호를 판으로 */
export function tbBoard(m: TbMaterial, i: number): TbBoard {
  const A = sizeA(m);
  const B = sizeB(m);
  const b = m.black ? i % B : -1;
  let r = Math.floor(i / B);
  const a = m.white ? r % A : -1;
  r = Math.floor(r / A);
  const bk = r % 64;
  r = Math.floor(r / 64);
  const wk = r % 64;
  const stm: TbSide = Math.floor(r / 64) === 0 ? "w" : "b";
  return { stm, wk, bk, a, b };
}

/** 놓일 수 있는 판인가: 칸이 겹치지 않고, 킹끼리 붙지 않고, 폰이 끝줄에 없고, 차례가 아닌 편이 체크를 받고 있지 않다 */
export function tbValid(m: TbMaterial, s: TbBoard): boolean {
  const { wk, bk, a, b } = s;
  if (wk === bk || NEAR[wk * 64 + bk]) return false;
  if (m.white && (a < 0 || a === wk || a === bk)) return false;
  if (m.black && (b < 0 || b === wk || b === bk || b === a)) return false;
  if (!m.white && a >= 0) return false;
  if (!m.black && b >= 0) return false;
  if (m.black === "P" && (fy(b) === 0 || fy(b) === 7)) return false;
  if (s.stm === "w") return !blackInCheck(m, wk, bk, a, b);
  return !whiteInCheck(m, wk, bk, a, b);
}

/* ───────────────────────── 수 ───────────────────────── */

/** 수 하나: 옮긴 칸과, 두고 난 판의 기물 짜임(잡기·승급이면 바뀐다)·판 */
export interface TbMove {
  from: number;
  to: number;
  /** 승급한 기물 */
  promotion?: TbPiece;
  capture: boolean;
  material: TbMaterial;
  after: TbBoard;
}

/** 차례인 편이 둘 수 있는 수(자기 킹을 체크에 두는 수는 뺀다) */
export function tbMoves(m: TbMaterial, s: TbBoard): TbMove[] {
  const out: TbMove[] = [];
  const { wk, bk, a, b } = s;
  if (s.stm === "w") {
    const next: TbSide = "b";
    const add = (
      from: number,
      to: number,
      nwk: number,
      na: number,
      capture: boolean,
    ) => {
      const nb = capture ? -1 : b;
      const nm: TbMaterial = capture ? { white: m.white, black: null } : m;
      if (whiteInCheck(nm, nwk, bk, na, nb)) return;
      out.push({
        from,
        to,
        capture,
        material: nm,
        after: { stm: next, wk: nwk, bk, a: na, b: nb },
      });
    };
    for (const t of KING[wk] as Int8Array) {
      if (t === a || NEAR[t * 64 + bk]) continue;
      add(wk, t, t, a, t === b);
    }
    if (a >= 0) {
      const p = m.white as TbPiece;
      if (p === "N") {
        for (const t of KNIGHT[a] as Int8Array) {
          if (t === wk || t === bk) continue;
          add(a, t, wk, t, t === b);
        }
      } else
        for (const ray of raysFor(p)[a] as Int8Array[])
          for (const t of ray) {
            if (t === wk || t === bk) break;
            add(a, t, wk, t, t === b);
            if (t === b) break;
          }
    }
    return out;
  }
  const next: TbSide = "w";
  const add = (
    from: number,
    to: number,
    nbk: number,
    nb: number,
    capture: boolean,
    promotion?: TbPiece,
  ) => {
    const na = capture ? -1 : a;
    const nm: TbMaterial = {
      white: capture ? null : m.white,
      black: promotion ?? m.black,
    };
    if (blackInCheck(nm, wk, nbk, na, nb)) return;
    out.push({
      from,
      to,
      capture,
      material: capture || promotion ? nm : m,
      after: { stm: next, wk, bk: nbk, a: na, b: nb },
      ...(promotion ? { promotion } : {}),
    });
  };
  for (const t of KING[bk] as Int8Array) {
    if (t === b || NEAR[t * 64 + wk]) continue;
    add(bk, t, t, b, t === a);
  }
  if (b >= 0) {
    const p = m.black as TbPiece;
    if (p === "P") {
      const y = fy(b);
      const one = b + 8;
      const promote = y + 1 === 7;
      if (one !== wk && one !== bk && one !== a) {
        if (promote) for (const q of PROMOTIONS) add(b, one, bk, one, false, q);
        else {
          add(b, one, bk, one, false);
          const two = b + 16;
          if (y === 1 && two !== wk && two !== bk && two !== a)
            add(b, two, bk, two, false);
        }
      }
      for (const dx of [-1, 1]) {
        const x = fx(b) + dx;
        if (x < 0 || x > 7) continue;
        const t = one + dx;
        if (t !== a) continue;
        if (promote) for (const q of PROMOTIONS) add(b, t, bk, t, true, q);
        else add(b, t, bk, t, true);
      }
    } else if (p === "N") {
      for (const t of KNIGHT[b] as Int8Array) {
        if (t === wk || t === bk) continue;
        add(b, t, bk, t, t === a);
      }
    } else
      for (const ray of raysFor(p)[b] as Int8Array[])
        for (const t of ray) {
          if (t === wk || t === bk) break;
          add(b, t, bk, t, t === a);
          if (t === a) break;
        }
  }
  return out;
}

/** 차례인 편의 킹이 체크를 받고 있나 */
export const tbInCheck = (m: TbMaterial, s: TbBoard) =>
  s.stm === "w"
    ? whiteInCheck(m, s.wk, s.bk, s.a, s.b)
    : blackInCheck(m, s.wk, s.bk, s.a, s.b);

/* ───────────────────────── 표 만들기 ───────────────────────── */

const key = (m: TbMaterial, winner: TbSide) =>
  `${m.white ?? "-"}${m.black ?? "-"}${winner}`;

const tables = new Map<string, TbTable>();

/** 만들어 둔 표(같은 짜임·이기는 편은 한 번만 만든다) */
export function tbTable(m: TbMaterial, winner: TbSide): TbTable {
  if (m.white === "P") throw new Error("백 폰은 다루지 않는다");
  const k = key(m, winner);
  const cached = tables.get(k);
  if (cached) return cached;
  const built = buildTable(m, winner);
  tables.set(k, built);
  return built;
}

/** 만들어 둔 표를 넣어 둔다(브라우저가 일꾼(Worker)에서 만든 표를 받을 때) */
export function setTbTable(table: TbTable): void {
  tables.set(key(table.material, table.winner), table);
}

/** 만들어 둔 표를 모두 버린다(bench가 메모리를 돌려받을 때) */
export const clearTbTables = () => tables.clear();

/**
 * 이 짜임에서 이기는 편이 메이트할 수 있나(없으면 표를 만들지 않고 모두 0). 비숍이나 나이트 하나로는 킹 하나를 메이트할 수 없다
 * (상대에게 기물이 있으면 그 기물이 제 킹의 길을 막아 메이트가 나올 수 있어 표를 만든다)
 */
const canWin = (m: TbMaterial, winner: TbSide) => {
  const [own, other] = winner === "w" ? [m.white, m.black] : [m.black, m.white];
  if (other === null && (own === "B" || own === "N")) return false;
  return own !== null;
};

/** 판의 값(플라이 + 1, 0이면 이기지 못함). 기물 짜임이 다른 판은 그 표를 만들어 찾는다 */
export function tbValue(m: TbMaterial, winner: TbSide, s: TbBoard): number {
  if (!canWin(m, winner)) return 0;
  return tbTable(m, winner).value[tbIndex(m, s)] ?? 0;
}

/** 늘어나는 Int32 목록 */
class Int32List {
  data = new Int32Array(1024);
  length = 0;
  push(v: number) {
    if (this.length === this.data.length) {
      const next = new Int32Array(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    this.data[this.length++] = v;
  }
}

/**
 * 표를 만들 판 범위. 기물 짜임 하나 안에서 판 번호를 따로 매긴 일부(예: 흑 폰이 한 가로줄에만 있는 판)도 된다.
 * 범위 안 판에서 같은 짜임으로 두는 수는 범위 안 판으로만 가야 한다(`index`가 -1이면 오류).
 * 짜임이 바뀌는 수(잡기·승급)의 값은 `conv`가 준다
 */
export interface TbSpace {
  material: TbMaterial;
  winner: TbSide;
  size: number;
  /** 판 번호 → 판(놓일 수 없거나 범위 밖이면 null) */
  board: (i: number) => TbBoard | null;
  /** 판 → 판 번호(범위 밖이면 -1) */
  index: (s: TbBoard) => number;
  /** 짜임이 바뀌는 수를 둔 판의 값(플라이 + 1, 0이면 이기는 편이 이기지 못함) */
  conv: (move: TbMove) => number;
}

/** 짜임 하나 전체 판 범위(짜임이 바뀌는 수는 그 짜임의 표에서 찾는다) */
function fullSpace(m: TbMaterial, winner: TbSide): TbSpace {
  return {
    material: m,
    winner,
    size: tbSize(m),
    board: (i) => {
      const s = tbBoard(m, i);
      return tbValid(m, s) ? s : null;
    },
    index: (s) => tbIndex(m, s),
    conv: (mv) => tbValue(mv.material, winner, mv.after),
  };
}

function buildTable(m: TbMaterial, winner: TbSide): TbTable {
  if (!canWin(m, winner))
    return { material: m, winner, value: new Uint8Array(tbSize(m)) };
  return { material: m, winner, value: tbSolve(fullSpace(m, winner)) };
}

/** 판 범위의 값(판 번호마다 플라이 + 1)을 거꾸로 넓혀 채운다 */
export function tbSolve(space: TbSpace): Uint8Array {
  const { material: m, winner, size: N } = space;
  const value = new Uint8Array(N);
  if (!canWin(m, winner)) return value;
  // 진 편 차례 판: 아직 값을 모르는 같은 짜임 수의 개수(255는 이길 수 없는 판), 짜임이 바뀌는 수 가운데 가장 긴 값
  const left = new Uint8Array(N);
  const convMax = new Uint8Array(N);
  // 이기는 편 차례 판: 앞 판들로 넓힐 차례를 끝냈나
  const done = new Uint8Array(N);
  const buckets: Int32List[] = [];
  const bucket = (p: number) => {
    if (p > 253) throw new Error(`표 값이 너무 길다: ${key(m, winner)}`);
    buckets[p] ??= new Int32List();
    return buckets[p] as Int32List;
  };
  const DEAD = 255;
  // 이기는 편이 기물 짜임을 바꾸는 수(잡기·승급)를 둘 수 있는 판인가. 아니면 그 편의 수를 만들어 볼 까닭이 없다
  const prey = winner === "w" ? m.black : m.white;
  const converts = (s: TbBoard) =>
    prey !== null || (winner === "b" && m.black === "P" && fy(s.b) === 6);
  for (let i = 0; i < N; i++) {
    const s = space.board(i);
    if (!s) continue;
    if (s.stm === winner && !converts(s)) continue;
    const moves = tbMoves(m, s);
    if (s.stm === winner) {
      let best = 0;
      for (const mv of moves) {
        if (mv.material === m) continue;
        const v = space.conv(mv);
        if (v > 0 && (best === 0 || v < best)) best = v;
      }
      // 짜임이 바뀌는 수로 이길 수 있으면 그 값을 후보로 둔다(같은 짜임 수로 더 빨리 이기면 그쪽이 먼저 정해진다)
      if (best > 0) bucket(best).push(i); // 값 best는 자식 플라이 + 1 = 이 판의 플라이
      continue;
    }
    if (moves.length === 0) {
      if (tbInCheck(m, s)) {
        value[i] = 1; // 메이트: 0플라이
        bucket(0).push(i);
      }
      continue; // 체크가 아니면 스테일메이트
    }
    let count = 0;
    let worst = 0;
    let dead = false;
    for (const mv of moves) {
      if (mv.material === m) {
        if (space.index(mv.after) < 0)
          throw new Error("같은 짜임 수가 판 범위 밖으로 간다");
        count++;
        continue;
      }
      const v = space.conv(mv);
      if (v === 0) {
        dead = true;
        break;
      }
      if (v > worst) worst = v;
    }
    if (dead) {
      left[i] = DEAD;
      continue;
    }
    convMax[i] = worst; // 자식 플라이 + 1
    if (count === 0) {
      value[i] = worst + 1; // 이 판의 플라이 = worst, 값은 + 1
      bucket(worst).push(i);
      continue;
    }
    if (count >= DEAD) throw new Error("수가 너무 많다");
    left[i] = count;
  }

  // 범위 밖 앞 판(예: 폰이 다른 가로줄)은 -1이라 건너뛴다
  const idx = (stm: TbSide, wk: number, bk: number, a: number, b: number) =>
    space.index({ stm, wk, bk, a, b });

  /** 이 판(차례 stm)으로 오는 앞 판들(다른 편이 잡지도 승급하지도 않고 둔 수). 앞 판은 놓일 수 있는 판만 */
  const preds = (s: TbBoard, see: (j: number) => void) => {
    const visit = (j: number) => {
      if (j >= 0) see(j);
    };
    const { wk, bk, a, b } = s;
    const mover: TbSide = s.stm === "w" ? "b" : "w";
    const occupied = (t: number) => t === wk || t === bk || t === a || t === b;
    if (mover === "w") {
      for (const src of KING[wk] as Int8Array) {
        if (occupied(src) || NEAR[src * 64 + bk]) continue;
        if (blackInCheck(m, src, bk, a, b)) continue;
        visit(idx("w", src, bk, a, b));
      }
      if (a >= 0) {
        const p = m.white as TbPiece;
        const srcs: number[] = [];
        if (p === "N") for (const t of KNIGHT[a] as Int8Array) srcs.push(t);
        else
          for (const ray of raysFor(p)[a] as Int8Array[])
            for (const t of ray) {
              if (occupied(t)) break;
              srcs.push(t);
            }
        for (const src of srcs) {
          if (occupied(src)) continue;
          if (blackInCheck(m, wk, bk, src, b)) continue;
          visit(idx("w", wk, bk, src, b));
        }
      }
      return;
    }
    for (const src of KING[bk] as Int8Array) {
      if (occupied(src) || NEAR[src * 64 + wk]) continue;
      if (whiteInCheck(m, wk, src, a, b)) continue;
      visit(idx("b", wk, src, a, b));
    }
    if (b >= 0) {
      const p = m.black as TbPiece;
      const srcs: number[] = [];
      if (p === "P") {
        const y = fy(b);
        if (y - 1 >= 1 && !occupied(b - 8)) {
          srcs.push(b - 8);
          if (y === 3 && !occupied(b - 16)) srcs.push(b - 16);
        }
      } else if (p === "N")
        for (const t of KNIGHT[b] as Int8Array) srcs.push(t);
      else
        for (const ray of raysFor(p)[b] as Int8Array[])
          for (const t of ray) {
            if (occupied(t)) break;
            srcs.push(t);
          }
      for (const src of srcs) {
        if (occupied(src)) continue;
        if (whiteInCheck(m, wk, bk, a, src)) continue;
        visit(idx("b", wk, bk, a, src));
      }
    }
  };

  // 플라이가 적은 판부터 차례로 넓힌다
  for (let p = 0; p < buckets.length + 1 && p <= 253; p++) {
    const list = buckets[p];
    if (!list) continue;
    for (let n = 0; n < list.length; n++) {
      const i = list.data[n] as number;
      const s = space.board(i) as TbBoard;
      if (s.stm === winner) {
        if (done[i]) continue;
        if (value[i] !== 0 && value[i] !== p + 1) continue; // 더 빨리 이기는 값이 이미 있다
        value[i] = p + 1;
        done[i] = 1;
        // 이 판으로 오는 진 편 차례 판: 남은 수를 하나 줄이고, 모두 정해지면 값을 정한다
        preds(s, (j) => {
          const l = left[j] as number;
          if (l === 0 || l === DEAD) return;
          left[j] = l - 1;
          if (l === 1) {
            const q = Math.max(p, (convMax[j] as number) - 1) + 1;
            value[j] = q + 1;
            bucket(q).push(j);
          }
        });
      } else {
        // 진 편 차례 판(값은 이미 정해 두었다): 이 판으로 오는 이기는 편 차례 판은 p + 1플라이
        preds(s, (j) => {
          if (value[j] === 0) {
            value[j] = p + 2;
            bucket(p + 1).push(j);
          }
        });
      }
    }
  }
  return value;
}

/** 판의 결과: 이기는 편(백·흑)과 메이트까지 플라이, 비기면 draw */
export type TbOutcome = { winner: TbSide; plies: number } | "draw";

/** 판의 결과(백이 이기는 표와 흑이 이기는 표를 함께 본다) */
export function tbOutcome(m: TbMaterial, s: TbBoard): TbOutcome {
  for (const w of ["w", "b"] as const) {
    const v = tbValue(m, w, s);
    if (v > 0) return { winner: w, plies: v - 1 };
  }
  return "draw";
}
