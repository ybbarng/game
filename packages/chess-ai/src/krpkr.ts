/*
 * 킹+룩+폰 대 킹+룩(룩 끝내기, docs/26 6절 「룩 끝내기 기초」). 다섯 기물이라 표를 만들지 않고,
 * 수 만들기와 끝 판정만 둔다. 방법(루세나·필리도르)과 그 확인은 `rook-ending.ts`가 맡는다.
 * - 폰은 한 편에만 하나 있다(`pawn`이 그 편). 폰이 끝줄에 닿으면 퀸으로만 바꾼다(`queen`에 그 칸, 폰 편의 퀸).
 *   다른 기물로 바꾸는 승급은 보지 않는다(퀸이 되면 확인이 거기서 끝난다)
 * - 잡힌 기물은 -1
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63). 백 폰은 y가 줄어드는 쪽(8번째 가로줄)으로 간다.
 */

export type RookSide = "w" | "b";

/** 판: 두 킹·두 룩·폰 하나(와 승급한 퀸) 자리, 폰의 편, 둘 차례 */
export interface RookEnding {
  wk: number;
  wr: number;
  bk: number;
  br: number;
  p: number;
  pawn: RookSide;
  turn: RookSide;
  /** 폰이 퀸이 된 칸(폰 편의 퀸). 없으면 -1 */
  queen: number;
}

export interface RookMove {
  from: number;
  to: number;
}

export const otherSide = (s: RookSide): RookSide => (s === "w" ? "b" : "w");

export const fileOf = (i: number) => i & 7;
export const rowOf = (i: number) => i >> 3;
/** 그 편에서 센 가로줄(1~8). 백은 보통 가로줄, 흑은 거꾸로 */
export const rankFor = (side: RookSide, i: number) =>
  side === "w" ? 8 - rowOf(i) : rowOf(i) + 1;

export const kingDistance = (a: number, b: number) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rowOf(a) - rowOf(b)));

const near = (a: number, b: number) =>
  a >= 0 && b >= 0 && kingDistance(a, b) <= 1;

const KING_STEPS: number[][] = Array.from({ length: 64 }, (_, i) => {
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const x = fileOf(i) + dx;
      const y = rowOf(i) + dy;
      if (x >= 0 && x < 8 && y >= 0 && y < 8) out.push(y * 8 + x);
    }
  return out;
});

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

/** 판의 기물이 선 칸들 */
function occupied(s: RookEnding): number[] {
  return [s.wk, s.wr, s.bk, s.br, s.p, s.queen].filter((x) => x >= 0);
}

/** `from`에서 `to`까지 사이 칸이 모두 비었나(같은 가로·세로·대각선일 때) */
function clearBetween(
  from: number,
  to: number,
  occ: readonly number[],
): boolean {
  const dx = Math.sign(fileOf(to) - fileOf(from));
  const dy = Math.sign(rowOf(to) - rowOf(from));
  let x = fileOf(from) + dx;
  let y = rowOf(from) + dy;
  while (x !== fileOf(to) || y !== rowOf(to)) {
    if (occ.includes(y * 8 + x)) return false;
    x += dx;
    y += dy;
  }
  return true;
}

/** 룩(같은 가로·세로줄)으로 노리나 */
export function rookLine(
  r: number,
  at: number,
  occ: readonly number[],
): boolean {
  if (r < 0 || r === at) return false;
  if (fileOf(r) !== fileOf(at) && rowOf(r) !== rowOf(at)) return false;
  return clearBetween(r, at, occ);
}

function bishopLine(b: number, at: number, occ: readonly number[]): boolean {
  if (b < 0 || b === at) return false;
  if (Math.abs(fileOf(b) - fileOf(at)) !== Math.abs(rowOf(b) - rowOf(at)))
    return false;
  return clearBetween(b, at, occ);
}

/** 그 편 폰이 노리는 칸인가 */
function pawnHits(s: RookEnding, at: number): boolean {
  if (s.p < 0) return false;
  const dy = s.pawn === "w" ? -1 : 1;
  return (
    rowOf(at) === rowOf(s.p) + dy && Math.abs(fileOf(at) - fileOf(s.p)) === 1
  );
}

/** `by` 편이 이 칸을 노리나(그 칸에 무엇이 있든) */
export function attackedBy(s: RookEnding, at: number, by: RookSide): boolean {
  const occ = occupied(s);
  const king = by === "w" ? s.wk : s.bk;
  const rook = by === "w" ? s.wr : s.br;
  if (near(king, at) && king !== at) return true;
  if (rook !== at && rookLine(rook, at, occ)) return true;
  if (s.pawn === by) {
    if (pawnHits(s, at)) return true;
    if (
      s.queen >= 0 &&
      s.queen !== at &&
      (rookLine(s.queen, at, occ) || bishopLine(s.queen, at, occ))
    )
      return true;
  }
  return false;
}

export const kingOfSide = (s: RookEnding, side: RookSide) =>
  side === "w" ? s.wk : s.bk;
export const rookOfSide = (s: RookEnding, side: RookSide) =>
  side === "w" ? s.wr : s.br;

/** 이 편 킹이 체크를 받고 있나 */
export function inCheckSide(s: RookEnding, side: RookSide): boolean {
  return attackedBy(s, kingOfSide(s, side), otherSide(side));
}

/** 수를 둔 판(잡힌 기물은 -1, 끝줄에 닿은 폰은 퀸) */
export function playRook(s: RookEnding, m: RookMove): RookEnding {
  const n: RookEnding = { ...s, turn: otherSide(s.turn) };
  const { to } = m;
  if (n.wk === to) n.wk = -1;
  if (n.wr === to) n.wr = -1;
  if (n.bk === to) n.bk = -1;
  if (n.br === to) n.br = -1;
  if (n.p === to) n.p = -1;
  if (n.queen === to) n.queen = -1;
  if (s.wk === m.from) n.wk = to;
  else if (s.wr === m.from) n.wr = to;
  else if (s.bk === m.from) n.bk = to;
  else if (s.br === m.from) n.br = to;
  else if (s.queen === m.from) n.queen = to;
  else if (s.p === m.from) {
    const last = s.pawn === "w" ? rowOf(to) === 0 : rowOf(to) === 7;
    if (last) {
      n.p = -1;
      n.queen = to;
    } else n.p = to;
  }
  return n;
}

/** 이 편 기물이 선 칸인가 */
function ownAt(s: RookEnding, side: RookSide, at: number): boolean {
  if (side === "w")
    return (
      at === s.wk ||
      at === s.wr ||
      (s.pawn === "w" && (at === s.p || at === s.queen))
    );
  return (
    at === s.bk ||
    at === s.br ||
    (s.pawn === "b" && (at === s.p || at === s.queen))
  );
}

/** 둘 차례 편이 둘 수 있는 수(킹을 체크에 두지 않는 수만) */
export function rookMoves(s: RookEnding): RookMove[] {
  const side = s.turn;
  const foe = otherSide(side);
  const occ = occupied(s);
  const pseudo: RookMove[] = [];
  const king = kingOfSide(s, side);
  for (const to of KING_STEPS[king] ?? [])
    if (!ownAt(s, side, to)) pseudo.push({ from: king, to });
  const sliders: [number, readonly (readonly [number, number])[]][] = [];
  const rook = rookOfSide(s, side);
  if (rook >= 0) sliders.push([rook, ROOK_DIRS]);
  if (s.pawn === side && s.queen >= 0)
    sliders.push([s.queen, [...ROOK_DIRS, ...BISHOP_DIRS]]);
  for (const [from, dirs] of sliders)
    for (const [dx, dy] of dirs) {
      let x = fileOf(from) + dx;
      let y = rowOf(from) + dy;
      while (x >= 0 && x < 8 && y >= 0 && y < 8) {
        const at = y * 8 + x;
        if (ownAt(s, side, at)) break;
        pseudo.push({ from, to: at });
        if (occ.includes(at)) break;
        x += dx;
        y += dy;
      }
    }
  if (s.pawn === side && s.p >= 0) {
    const dy = side === "w" ? -1 : 1;
    const one = s.p + dy * 8;
    if (!occ.includes(one)) {
      pseudo.push({ from: s.p, to: one });
      const start = side === "w" ? rowOf(s.p) === 6 : rowOf(s.p) === 1;
      const two = one + dy * 8;
      if (start && !occ.includes(two)) pseudo.push({ from: s.p, to: two });
    }
    for (const dx of [-1, 1]) {
      const x = fileOf(s.p) + dx;
      if (x < 0 || x > 7) continue;
      const at = (rowOf(s.p) + dy) * 8 + x;
      if (occ.includes(at) && !ownAt(s, side, at))
        pseudo.push({ from: s.p, to: at });
    }
  }
  return pseudo.filter((m) => {
    const after = playRook(s, m);
    // 킹을 잡는 수는 없다(앞 수에서 이미 체크를 막았다)
    if (m.to === kingOfSide(s, foe)) return false;
    return !inCheckSide(after, side);
  });
}

/** 판에서 이 편 기물을 찾는 데 쓰는 글자(엔진 판 그림 칸) */
export function rookCells(s: RookEnding): string[] {
  const cells: string[] = Array<string>(64).fill("");
  if (s.wk >= 0) cells[s.wk] = "wK";
  if (s.bk >= 0) cells[s.bk] = "bK";
  if (s.wr >= 0) cells[s.wr] = "wR";
  if (s.br >= 0) cells[s.br] = "bR";
  if (s.p >= 0) cells[s.p] = `${s.pawn}P`;
  if (s.queen >= 0) cells[s.queen] = `${s.pawn}Q`;
  return cells;
}

/** 엔진 판 그림(칸 64개)과 둘 차례에서 판을 만든다. 이 끝내기 꼴이 아니면 null */
export function toRookEnding(
  board: readonly string[],
  turn: RookSide,
): RookEnding | null {
  const find = (c: string) => board.indexOf(c);
  const s: RookEnding = {
    wk: find("wK"),
    wr: find("wR"),
    bk: find("bK"),
    br: find("bR"),
    p: -1,
    pawn: "w",
    turn,
    queen: -1,
  };
  const wp = board.indexOf("wP");
  const bp = board.indexOf("bP");
  if (wp >= 0 && bp >= 0) return null;
  if (wp >= 0) s.p = wp;
  else if (bp >= 0) {
    s.p = bp;
    s.pawn = "b";
  }
  const known = new Set(["", "wK", "bK", "wR", "bR", "wP", "bP"]);
  if (board.some((c) => !known.has(c))) return null;
  if (board.filter((c) => c !== "").length !== occupied(s).length) return null;
  if (s.wk < 0 || s.bk < 0) return null;
  return s;
}

/** 판을 같은 판이면 같은 수 하나로(확인에서 본 판을 기억하는 데 쓴다) */
export function rookKey(s: RookEnding): number {
  const at = (x: number) => (x < 0 ? 64 : x);
  return (
    ((((at(s.wk) * 65 + at(s.wr)) * 65 + at(s.bk)) * 65 + at(s.br)) * 65 +
      at(s.p)) *
      65 *
      4 +
    at(s.queen) * 4 +
    (s.turn === "w" ? 0 : 2) +
    (s.pawn === "w" ? 0 : 1)
  );
}
