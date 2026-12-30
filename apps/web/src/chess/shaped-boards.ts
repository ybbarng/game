// 모양부터 짓는 판 만들기(bench `tactics-shaped.strength.ts`와 시험 `shaped-boards.test.ts`가 쓴다. 화면은 쓰지 않는다,
// docs/26 6절 「모양부터 짓는 판」). 무작위 판에서는 끌어들이기·엑스레이·겹쳐 노리기·길 비우기·사이에 끼우기 모양이 판 수십만에
// 하나 꼴이라, 전술마다 핵심 모양(노린 기물·지키는 기물·줄·비울 칸)을 먼저 놓고 나머지 기물을 무작위로 채운다.
//
// 만든 판은 고르기 도구(`tactics-select-suite.ts` `candidateOf`)의 기준을 그대로 지나야 문제가 된다. 여기서는 모양만 놓고 기준은
// 보지 않는다. 난수는 넘겨받은 것만 쓰므로 같은 씨앗이면 같은 판이 나온다.
import { see } from "@game/chess-ai";
import {
  applyMove,
  attacked,
  type Cell,
  inBounds,
  inCheck,
  indexOf,
  type Kind,
  legalMoves,
  type Move,
  type Position,
  xyOf,
} from "@game/chess-engine";

import { lureGainProblems } from "./tactic-gain";
import type { Tactic } from "./tactics";
import { attacksFrom, shapesOf } from "./tactics";
import { forcedTake, TACTIC_MISTAKES } from "./tactics-ideas-suite";
import { positionOf, START } from "./tactics-select-suite";

type Piece = Exclude<Kind, "K">;
type Rand = () => number;
type Dir = readonly [number, number];

const ORTHOGONAL: readonly Dir[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAGONAL: readonly Dir[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** 그 기물이 미끄러져 가는 방향(룩·비숍·퀸) */
const raysOf = (kind: Piece): readonly Dir[] =>
  kind === "R"
    ? ORTHOGONAL
    : kind === "B"
      ? DIAGONAL
      : kind === "Q"
        ? [...ORTHOGONAL, ...DIAGONAL]
        : [];

/** 목록에서 하나(비었으면 undefined) */
function pick<T>(rand: Rand, list: readonly T[]): T | undefined {
  return list.length === 0 ? undefined : list[Math.floor(rand() * list.length)];
}

const empty = (board: readonly Cell[]) =>
  board.flatMap((c, i) => (c === "" ? [i] : []));

/** 두 칸 사이 킹 걸음 수 */
const kingSteps = (a: number, b: number) => {
  const [ax, ay] = xyOf(a);
  const [bx, by] = xyOf(b);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
};

/** `at` 칸에 `cell`을 놓았다고 보고 그 기물이 노리는 칸들(판은 그대로 둔다) */
function attacksAs(board: readonly Cell[], at: number, cell: Cell): number[] {
  const b = [...board];
  b[at] = cell;
  return attacksFrom(b, at);
}

/** 빈칸 가운데 `side` `kind` 기물을 놓으면 `target`을 노리는 칸들 */
function squaresHitting(
  board: readonly Cell[],
  side: "w" | "b",
  kind: Piece,
  target: number,
): number[] {
  return empty(board).filter((s) =>
    attacksAs(board, s, `${side}${kind}` as Cell).includes(target),
  );
}

/** 빈칸 가운데 그 칸의 기물(룩·비숍·퀸·나이트)이 한 수로 `to`에 갈 수 있는 출발 칸들(지금 판의 줄 막힘대로) */
function squaresReaching(
  board: readonly Cell[],
  cell: Cell,
  to: number,
): number[] {
  // 이 기물들은 가는 길과 노리는 길이 같고 거꾸로 가도 같다
  return attacksAs(board, to, cell).filter((s) => board[s] === "");
}

/** `from`에서 `dir` 쪽으로 `steps`칸 간 칸(판 밖이면 -1) */
function step(from: number, dir: Dir, steps: number): number {
  const [x, y] = xyOf(from);
  const nx = x + dir[0] * steps;
  const ny = y + dir[1] * steps;
  return inBounds(nx, ny) ? indexOf(nx, ny) : -1;
}

/** 모양 기물로 고를 종류(폰 없음). 처음 판에 둘인 종류는 두 번 넣어 고르는 비율을 맞춘다 */
const PIECES: readonly Piece[] = ["Q", "R", "R", "B", "B", "N", "N"];
/** 덧붙이는 기물로 고를 종류(폰 포함) */
const EXTRA: readonly Piece[] = ["Q", "R", "R", "B", "B", "N", "N", "P", "P"];

const count = (board: readonly Cell[], cell: string) =>
  board.filter((c) => c === cell).length;

/** 그 편에 `kind`를 하나 더 놓을 수 있나(승급 없이 처음 판에서 나올 수 있는 만큼) */
const roomFor = (board: readonly Cell[], side: "w" | "b", kind: Piece) =>
  count(board, `${side}${kind}`) < START[kind];

/** 남은 수가 있는 기물 종류 가운데 하나 */
function pieceKind(
  rand: Rand,
  board: readonly Cell[],
  side: "w" | "b",
  from: readonly Piece[] = PIECES,
): Piece | undefined {
  return pick(
    rand,
    from.filter((k) => roomFor(board, side, k)),
  );
}

/**
 * 지킴 없이 상대에게 노려지는 기물(킹·폰 말고)마다 같은 편 기물 하나를 그 기물을 지키는 빈칸에 더한다. 처음부터 공짜로 잡히는
 * 기물이 있는 판은 고르기 도구가 버리므로(`hangingAtStart`, 깔끔한 판 기준), 버리기 전에 지킴을 채워 본다. 더할 기물이나 칸이
 * 없으면 그대로 둔다
 */
function cover(board: Cell[], rand: Rand) {
  for (const side of ["w", "b"] as const) {
    const foe = side === "w" ? "b" : "w";
    for (let at = 0; at < 64; at++) {
      const cell = board[at] ?? "";
      if (cell[0] !== side || cell[1] === "K" || cell[1] === "P") continue;
      if (!attacked(board, at, foe) || attacked(board, at, side)) continue;
      const kind = pieceKind(rand, board, side);
      if (!kind) continue;
      const spot = pick(rand, squaresHitting(board, side, kind, at));
      if (spot !== undefined) board[spot] = `${side}${kind}` as Cell;
    }
  }
}

/**
 * 모양 기물을 놓은 판에 킹(없으면)과 기물 몇 개를 무작위로 더한다: 백 킹은 흑 킹과 두 칸 넘게 떨어진 빈칸, 더하는 기물은 편마다
 * 0~`extra`개(폰은 1·8번째 가로줄에 두지 않음). `ballast`(전술로 얻을 기물 값 어림)가 있으면 흑 기물을 흑 킹 가까이에 더 놓는다:
 * 처음 판 값은 깊이 4로 읽어 전술로 얻을 기물까지 세므로(`start-balance.ts`), 전술 전에 흑이 그만큼 기물이 많아야 기운 판이 되지
 * 않는다(0이면 난수를 쓰지 않는다). 그 뒤 지킴 없이 노려지는 기물에 지킴을 더한다(`cover`). 문제 판이 될 수 없으면 null(`positionOf`)
 */
function finish(
  board: Cell[],
  rand: Rand,
  extra = 1,
  ballast = 0,
): Position | null {
  if (!board.includes("bK")) {
    const at = pick(rand, empty(board));
    if (at === undefined) return null;
    board[at] = "bK";
  }
  const bk = board.indexOf("bK");
  if (!board.includes("wK")) {
    const at = pick(
      rand,
      empty(board).filter((s) => kingSteps(s, bk) > 2),
    );
    if (at === undefined) return null;
    board[at] = "wK";
  }
  for (const side of ["w", "b"] as const) {
    const n = Math.floor(rand() * (extra + 1));
    for (let i = 0; i < n; i++) {
      const kind = pieceKind(rand, board, side, EXTRA);
      if (!kind) continue;
      const at = pick(
        rand,
        empty(board).filter((s) => kind !== "P" || (s >= 8 && s < 56)),
      );
      if (at === undefined) continue;
      board[at] = `${side}${kind}` as Cell;
    }
  }
  // 흑 기물 값이 백 기물 값 + 얻을 값 - 폰 셋에 닿을 때까지(넷까지) 흑 킹 두 칸 안에 더한다
  for (let i = 0; ballast > 0 && i < 4; i++) {
    if (worthOf(board, "b") >= worthOf(board, "w") + ballast - 300) break;
    const kind = pieceKind(rand, board, "b", ["R", "B", "N", "P"]);
    const at = pick(
      rand,
      empty(board).filter(
        (s) => kingSteps(s, bk) <= 2 && (kind !== "P" || (s >= 8 && s < 48)),
      ),
    );
    if (kind && at !== undefined) board[at] = `b${kind}` as Cell;
  }
  cover(board, rand);
  return positionOf(board);
}

/** 기물 값(폰 100, 판 값 탐색과 같은 어림) */
const WORTH: Record<Piece, number> = { Q: 900, R: 500, B: 330, N: 320, P: 100 };

/** 한 편 기물 값의 합(킹 말고) */
const worthOf = (board: readonly Cell[], side: "w" | "b") =>
  board.reduce(
    (sum, c) =>
      c[0] === side && c[1] !== "K" ? sum + WORTH[c[1] as Piece] : sum,
    0,
  );

/** 빈 판에 흑 킹 하나 */
function withBlackKing(rand: Rand): { board: Cell[]; bk: number } {
  const board: Cell[] = Array(64).fill("");
  const bk = Math.floor(rand() * 64);
  board[bk] = "bK";
  return { board, bk };
}

/**
 * 사이에 끼우기(이 묶음은 끼우는 기물이 체크도 한다): 흑 룩·비숍·퀸(지키는 기물)이 한 줄로 흑 기물(노린 기물)을 지키고, 그 줄 사이
 * 빈칸은 백 기물이 가면 흑 킹을 체크하는 칸이다. 백 기물 하나가 그 칸으로 갈 수 있고, 다른 백 기물 하나가 노린 기물을 노린다
 */
function interferenceBoard(rand: Rand): Position | null {
  const { board, bk } = withBlackKing(rand);
  const inserter = pick(rand, ["N", "N", "B", "R", "Q"] as const) as Piece;
  // 끼울 칸: 그 기물이 흑 킹을 체크하는 빈칸(킹 바로 옆은 킹이 잡기 쉬워 뺀다)
  const into = pick(
    rand,
    squaresHitting(board, "w", inserter, bk).filter(
      (s) => kingSteps(s, bk) > 1,
    ),
  );
  if (into === undefined) return null;
  const guardKind = pick(rand, ["R", "B", "Q"] as const) as Piece;
  const dir = pick(rand, raysOf(guardKind)) as Dir;
  const guard = step(into, dir, -(1 + Math.floor(rand() * 3)));
  const target = step(into, dir, 1 + Math.floor(rand() * 3));
  if (guard < 0 || target < 0 || board[guard] !== "" || board[target] !== "")
    return null;
  board[guard] = `b${guardKind}` as Cell;
  const targetKind = pieceKind(rand, board, "b", ["Q", "R", "B", "N"]);
  if (!targetKind) return null;
  board[target] = `b${targetKind}` as Cell;
  // 줄 사이가 비어 있어야 지킨다
  if (!attacksFrom(board, guard).includes(target)) return null;
  const from = pick(
    rand,
    squaresReaching(board, `w${inserter}` as Cell, into).filter(
      (s) => !attacksAs(board, s, `w${inserter}` as Cell).includes(bk),
    ),
  );
  if (from === undefined) return null;
  board[from] = `w${inserter}` as Cell;
  const attackerKind = pieceKind(rand, board, "w");
  if (!attackerKind) return null;
  const attacker = pick(
    rand,
    squaresHitting(board, "w", attackerKind, target).filter((s) => s !== into),
  );
  if (attacker === undefined) return null;
  board[attacker] = `w${attackerKind}` as Cell;
  // 지키던 기물이 끼운 기물을 잡으러 오면 되잡을 수 있게, 끼울 칸을 지키는 백 기물(노리는 기물이 이미 지키면 그대로)
  if (!attacked(board, into, "w")) {
    const supportKind = pieceKind(rand, board, "w");
    if (supportKind) {
      const cell = `w${supportKind}` as Cell;
      const support = pick(
        rand,
        squaresHitting(board, "w", supportKind, into).filter(
          (s) => !attacksAs(board, s, cell).includes(bk),
        ),
      );
      if (support !== undefined) board[support] = cell;
    }
  }
  return finish(board, rand);
}

/**
 * 길 비우기(이 묶음은 비키는 기물이 체크도 한다): 백 기물(쓰는 기물)이 내려앉으면 흑 킹 둘레와 흑 퀸·룩을 함께 노리는 칸(갈 칸)을
 * 먼저 정하고, 쓰는 기물이 그 칸으로 가는 길 위의 한 칸(비울 칸, 갈 칸 자신일 수도 있다)에 다른 백 기물(비키는 기물)을 놓는다.
 * 비키는 기물은 비울 칸에서 흑 킹을 체크하는 빈칸으로 갈 수 있다
 */
function clearanceBoard(rand: Rand): Position | null {
  const { board, bk } = withBlackKing(rand);
  const victimKind = pick(rand, ["Q", "R"] as const) as Piece;
  const userKind = pick(rand, ["N", "N", "Q", "R", "B"] as const) as Piece;
  const user = `w${userKind}` as Cell;
  // 갈 칸: 쓰는 기물이 거기서 흑 킹이나 그 둘레를 노리는 칸
  const near = (s: number) =>
    attacksAs(board, s, user).some((t) => kingSteps(t, bk) <= 1);
  const land = pick(
    rand,
    empty(board).filter((s) => kingSteps(s, bk) > 1 && near(s)),
  );
  if (land === undefined) return null;
  const victim = pick(
    rand,
    attacksAs(board, land, user).filter(
      (s) => board[s] === "" && kingSteps(s, bk) > 1,
    ),
  );
  if (victim === undefined) return null;
  board[victim] = `b${victimKind}` as Cell;
  // 쓰는 기물이 출발할 칸과 비울 칸
  const starts = squaresReaching(board, user, land);
  const from = pick(rand, starts);
  if (from === undefined) return null;
  board[from] = user;
  const path = [...betweenSquares(from, land), land];
  const cleared =
    raysOf(userKind).length > 0 && rand() < 0.5 ? pick(rand, path) : land;
  if (cleared === undefined || board[cleared] !== "") return null;
  const moverKind = pieceKind(rand, board, "w");
  if (!moverKind) return null;
  const mover = `w${moverKind}` as Cell;
  if (attacksAs(board, cleared, mover).includes(bk)) return null;
  board[cleared] = mover;
  // 비키며 체크할 칸이 있어야 한다
  const checks = attacksFrom(board, cleared).filter(
    (s) => board[s] === "" && attacksAs(board, s, mover).includes(bk),
  );
  if (checks.length === 0) return null;
  return finish(board, rand, 1, WORTH[victimKind]);
}

/** 두 칸이 한 줄이면 그 사이 칸들 */
function betweenSquares(a: number, b: number): number[] {
  const [ax, ay] = xyOf(a);
  const [bx, by] = xyOf(b);
  const dx = Math.sign(bx - ax);
  const dy = Math.sign(by - ay);
  const straight =
    ax === bx || ay === by || Math.abs(ax - bx) === Math.abs(ay - by);
  if (!straight || a === b) return [];
  const out: number[] = [];
  for (let x = ax + dx, y = ay + dy; x !== bx || y !== by; x += dx, y += dy)
    out.push(indexOf(x, y));
  return out;
}

/** 가장자리 칸들 */
const EDGE = Array.from({ length: 64 }, (_, i) => i).filter((i) => {
  const [x, y] = xyOf(i);
  return x === 0 || x === 7 || y === 0 || y === 7;
});

/** 그 칸의 킹 걸음 이웃 칸들 */
const neighbors = (at: number) =>
  ORTHOGONAL.concat(DIAGONAL)
    .map((d) => step(at, d, 1))
    .filter((s) => s >= 0);

/**
 * 흑 킹이 내준 기물을 잡지 않고는 체크를 풀 수 없게 킹 둘레를 막는다(2026-12-14, docs/26 6절 「끌어들이기 판 넓히기」). 백 기물이
 * 끌어들일 칸에서 체크한 판(`checked`, 출발 칸은 비움)으로 보아, 킹이 갈 수 있는 이웃 빈칸(백이 노리지 않음)마다 흑 폰을(1·8번째
 * 가로줄이면 나이트·비숍을) 놓는다. 이웃에 백 기물이 있거나 놓을 기물이 없으면 false(흑 킹은 가장자리라 이웃이 다섯을 넘지 않는다)
 */
function boxKing(
  board: Cell[],
  checked: readonly Cell[],
  bk: number,
  bait: number,
  rand: Rand,
  leave = false,
): boolean {
  // 킹을 빼고 노림을 본다(체크 줄을 따라 물러나는 칸도 노려진다)
  const without = checked.map((c, i) => (i === bk ? "" : c)) as Cell[];
  const open = neighbors(bk).filter((n) => {
    if (n === bait) return false;
    const c = checked[n] ?? "";
    if (c[0] === "b") return false;
    return c[0] === "w" || !attacked(without, n, "w");
  });
  if (open.some((n) => (checked[n] ?? "")[0] === "w")) return false;
  // 비킬 칸 하나를 남긴다(비킬 칸이 없으면 쓰지 않는다)
  const left = leave ? pick(rand, open) : undefined;
  if (leave && left === undefined) return false;
  for (const n of open) {
    if (n === left) continue;
    const pawnRow = n >= 8 && n < 56;
    const kind =
      pawnRow && roomFor(board, "b", "P")
        ? "P"
        : pieceKind(rand, board, "b", ["N", "B"]);
    if (!kind) return false;
    board[n] = `b${kind}` as Cell;
  }
  return true;
}

/**
 * 끌어들이기: 흑 킹이나 흑 퀸(끌려올 기물)이 잡을 수 있는 빈칸(끌어들일 칸)을 정하고, 흑 기물이 그 칸에 오면 백 기물이 그 칸과
 * 다른 흑 기물(킹이면 퀸·룩, 퀸이면 킹)을 함께 노리는 칸(포크 칸)을 둔다. 백은 끌어들일 칸으로 갈 기물 하나와 포크 칸으로 갈 기물
 * 하나를 놓는다.
 *
 * 내주는 수는 체크이고, 흑은 내준 기물을 잡지 않고는 체크를 풀 수 없다(2026-12-14, docs/26 6절 「끌어들이기 판 넓히기」). 처음 판
 * 만들기는 내줄 칸을 아무렇게나 골라, 기물 셈을 지난 판이 모두 흑이 잡지 않고 킹을 비켜도 같은 만큼 잃는 체크였다. 이제 흑 킹을
 * 가장자리에 두고, 킹을 끌어들일 때는 킹 바로 옆에서 체크하는 기물을 내주며(위키백과 예 Rf8+ Kxf8 Nd7+ 꼴, 사이에 막을 칸이 없다),
 * 퀸을 끌어들일 때는 두 칸 넘게 떨어진 곳에서 체크하는 룩·비숍을 내준다(킹은 잡지 못한다). 킹이 비킬 칸은 흑 기물로 막거나 백이
 * 노리는 칸으로 두고(`boxKing`), 다 채운 판에서 흑의 받기가 모두 내준 칸을 잡는 수인지 확인한다(`forcedLure`)
 *
 * `flee`이면 흑 킹이 비킬 칸을 하나 남기고, 내준 기물을 잡지 않으면 백이 한 수로 메이트하게 백 기물을 더해 본다
 * (`refuseMates`, 2026-12-27, docs/26 6절 「비키면 메이트인 끌어들이기」)
 */
function decoyBoard(rand: Rand, flee = false): Position | null {
  // 흑 킹은 가장자리(막을 이웃이 적다)
  const board: Cell[] = Array(64).fill("");
  const bk = pick(rand, EDGE) as number;
  board[bk] = "bK";
  // 끌려올 기물: 킹이나 퀸. 퀸은 떨어진 곳에서 체크하는 룩·비숍을 잡으러 온다(킹이 잡을 수 없고, 사이에 막을 흑 기물이 없게 둔다).
  // 룩은 끌어들여도 이득이 폰 둘에 못 미친다(체크로 내줄 수 있는 나이트·비숍 값을 빼면 170~180)
  // 킹을 끌어들일 때 아래에서 고르는 내줄 기물·노릴 기물 가운데에도 폰 둘에 못 미치는 조합(퀸을 내줌, 룩을 내주고 룩을 노림,
  // 비숍을 내주고 룩을 노림)이 있다. `lureGainProblems`가 걸러 잘못된 문제는 나오지 않지만 판을 버린다. 빼면 난수 흐름이 바뀌어
  // 묶음 없음의 근거 숫자(bench USED 범위의 판 8,461개·후보 104개, docs/26 6절 「끌어들이기 묶음 고르기」)를 다시 재야 해 남겨
  // 둔다(2026-12-14 리뷰, 다시 잴 때 함께 뺀다)
  const luredKind = pick(rand, ["K", "Q"] as const);
  // 내줄 기물과 내줄 칸(그 칸에서 흑 킹을 체크한다. 킹을 끌어들이면 킹 바로 옆, 퀸이면 두 칸 넘게 떨어진 곳)
  const baitKind = pieceKind(
    rand,
    board,
    "w",
    luredKind === "K" ? ["R", "B", "Q"] : ["R", "B"],
  );
  if (!baitKind) return null;
  const bait = pick(
    rand,
    squaresHitting(board, "w", baitKind, bk).filter((s) =>
      luredKind === "K" ? kingSteps(s, bk) === 1 : kingSteps(s, bk) > 1,
    ),
  );
  if (bait === undefined) return null;
  let lured = bk;
  let other: number;
  if (luredKind === "K") {
    const otherKind = pick(rand, ["Q", "R"] as const) as Piece;
    // 다른 흑 기물은 내준 칸을 노리지 않는다(노리면 킹 대신 그 기물이 잡는다)
    other =
      pick(
        rand,
        empty(board).filter(
          (s) =>
            kingSteps(s, bk) > 1 &&
            s !== bait &&
            !attacksAs(board, s, `b${otherKind}` as Cell).includes(bait),
        ),
      ) ?? -1;
    if (other < 0) return null;
    board[other] = `b${otherKind}` as Cell;
  } else {
    other = bk;
    lured =
      pick(
        rand,
        squaresHitting(board, "b", "Q", bait).filter(
          (s) => kingSteps(s, bk) > 1 && !betweenSquares(bait, bk).includes(s),
        ),
      ) ?? -1;
    if (lured < 0) return null;
    board[lured] = "bQ";
  }
  // 포크 칸: 끌려온 기물이 끌어들일 칸에 섰을 때 그 칸과 다른 흑 기물을 함께 노리는 빈칸. 포크 기물은 그런 칸이 있는 종류에서 고른다
  const lureBoard = [...board];
  lureBoard[bait] = board[lured] as Cell;
  lureBoard[lured] = "";
  const forkSquares = (kind: Piece) =>
    empty(lureBoard).filter((s) => {
      const hits = attacksAs(lureBoard, s, `w${kind}` as Cell);
      return (
        s !== bait &&
        hits.includes(bait) &&
        hits.includes(other) &&
        !attacked(lureBoard, s, "b")
      );
    });
  const forkerKind = pick(
    rand,
    (["N", "N", "Q", "R", "B"] as const).filter(
      (k) => roomFor(board, "w", k) && forkSquares(k).length > 0,
    ),
  );
  if (!forkerKind) return null;
  const forker = `w${forkerKind}` as Cell;
  const fork = pick(rand, forkSquares(forkerKind)) as number;
  // 포크 기물은 처음 판에서 흑 킹을 체크하지 않고 내줄 칸을 지키지 않는다(지키면 흑이 잡을 수 없다)
  const forkFrom = pick(
    rand,
    squaresReaching(board, forker, fork).filter((s) => {
      const hits = attacksAs(board, s, forker);
      return s !== bait && !hits.includes(bk) && !hits.includes(bait);
    }),
  );
  if (forkFrom === undefined) return null;
  board[forkFrom] = forker;
  if (!roomFor(board, "w", baitKind)) return null;
  const baitCell = `w${baitKind}` as Cell;
  // 처음 판에서 이미 체크하는 칸은 뺀다
  const baitFrom = pick(
    rand,
    squaresReaching(board, baitCell, bait).filter(
      (s) => !attacksAs(board, s, baitCell).includes(bk),
    ),
  );
  if (baitFrom === undefined) return null;
  board[baitFrom] = baitCell;
  const checked = [...board];
  checked[baitFrom] = "";
  checked[bait] = baitCell;
  // 내준 칸을 백이 지키면 흑이 잡을 수 없다
  if (attacked(checked, bait, "w")) return null;
  if (!boxKing(board, checked, bk, bait, rand, flee)) return null;
  // 헛체크는 늘 놓아 본다(놓을 수 없으면 없이 둔다). 헛체크가 없는 판은 「흑이 잡을 수밖에 없는 체크」가 정답 하나뿐이라 그 단서가
  // 맞힌다. 헛체크가 없는 판을 버리면 25분에 후보 둘뿐이었다(docs/26 6절 「끌어들이기 묶음 고르기」)
  // 비킬 칸을 남긴 판은 그 단서에 걸리지 않아 반만 놓는다(늘 놓으면 전술과 상관없는 기물이 늘고, 늘 빼면 「하나뿐인 체크」가 정답이다)
  const decoy = flee && rand() < 0.5 ? null : falseCheck(board, bk, bait, rand);
  // 백 킹은 흑이 노리지 않는 칸에(흑 퀸·룩이 판을 넓게 노려 마무리가 아무 칸에 놓으면 백이 체크인 판이 많다)
  const wk = pick(
    rand,
    empty(board).filter(
      (s) => kingSteps(s, bk) > 2 && !attacked(board, s, "b"),
    ),
  );
  if (wk === undefined) return null;
  board[wk] = "wK";
  // 내준 기물을 빼고 얻는 값이라 룩만큼으로 어림한다
  const pos = finish(board, rand, 1, WORTH.R);
  if (!pos) return null;
  // 헛체크는 끌어들이기 모양이 아니어야 한다(그 체크로 끌어들인 뒤 노릴 수가 있으면 정답이 둘이다)
  if (decoy) {
    const m = legalMoves(pos).find(
      (x) => x.from === decoy[0] && x.to === decoy[1] && !x.promotion,
    );
    // 헛체크도 흑이 그 기물을 잡을 수밖에 없는 체크여야 「흑이 잡을 수밖에 없는 체크」 단서로 정답이 갈리지 않는다(2026-12-16 HQ).
    // 비킬 칸을 남긴 판은 정답이 그런 체크가 아니라 헛체크가 어느 쪽이어도 된다
    if (
      !m ||
      shapesOf("decoy", pos, m).length > 0 ||
      (!flee && !forcedTake(pos, m))
    )
      return null;
  }
  if (!forcedLure(pos, baitFrom, bait, forkFrom, fork, other, flee))
    return null;
  return flee ? refuseMates(pos, baitFrom, bait, rand) : pos;
}

/**
 * 내준 기물을 흑이 잡지 않고 비키는 받기마다 백이 한 수로 메이트할 수 있는 판으로 만든다: 이미 그러면 그대로, 아니면 백 기물 하나를
 * 더해 본다(놓을 자리를 무작위 차례로 `MATE_TRIES`번까지). 더한 기물이 처음 판에서 메이트를 만들거나 내준 칸을 지키거나 끌려온
 * 기물을 노리는 수를 없애면 쓰지 않는다. 못 찾으면 null
 */
function refuseMates(
  pos: Position,
  baitFrom: number,
  bait: number,
  rand: Rand,
): Position | null {
  const works = (p: Position): boolean => {
    const moves = legalMoves(p);
    const sac = moves.find(
      (m) => m.from === baitFrom && m.to === bait && !m.promotion,
    );
    if (!sac) return false;
    const after = applyMove(p, sac);
    const replies = legalMoves(after);
    const away = replies.filter((r) => r.to !== bait);
    return (
      away.length > 0 &&
      away.length < replies.length &&
      away.every((r) => mateInOne(applyMove(after, r))) &&
      !mateInOne(p) &&
      // 끌어들이는 수는 내주는 수 하나뿐이다(더한 기물이 또 하나를 만들면 정답이 둘이다)
      moves.every((m) => shapesOf("decoy", p, m).length > 0 === (m === sac)) &&
      lureGainProblems(p, sac).length === 0
    );
  };
  const sac = legalMoves(pos).find(
    (m) => m.from === baitFrom && m.to === bait && !m.promotion,
  );
  if (!sac) return null;
  // 이미 끌어들이는 수가 여럿인 판은 기물을 더해도 하나로 줄지 않아 버린다(더해 보는 시간의 70%가 이런 판에 들었다)
  const lures = legalMoves(pos).filter(
    (m) => shapesOf("decoy", pos, m).length > 0,
  );
  if (lures.length !== 1) return null;
  // 잡은 뒤 끌려온 기물에서 폰 둘을 얻지 못하면 기물을 더해 볼 것도 없다(기물 셈 탐색이라 무거워 뒤에 둔다)
  if (lureGainProblems(pos, sac).length > 0) return null;
  if (works(pos)) return pos;
  for (let i = 0; i < MATE_TRIES; i++) {
    const kind = pieceKind(rand, pos.board, "w", ["Q", "R", "B", "N", "P"]);
    const at = pick(
      rand,
      empty(pos.board).filter(
        (s) => s !== bait && (kind !== "P" || (s >= 16 && s < 56)),
      ),
    );
    if (!kind || at === undefined) return null;
    const next = [...pos.board];
    next[at] = `w${kind}` as Cell;
    const p = positionOf(next);
    if (p && works(p)) return p;
  }
  return null;
}

/** 비키면 메이트가 되게 백 기물을 더해 보는 횟수 */
const MATE_TRIES = 60;

/**
 * 헛체크 하나를 더한다(되도록, 놓을 수 없으면 그대로 둔다): 백 기물 하나가 흑 킹을 체크할 수 있는 칸으로 갈 수 있는데, 그 칸은 내줄
 * 칸과 킹 거리가 반은 같거나 가깝고 반은 같거나 멀며, 백이 지키지 않고 흑이 잡을 수 있다(킹 바로 옆이면 킹이, 아니면 다른 흑
 * 기물이). 그 체크는 기물을 잃기만 하는 수라(끌어들인 뒤 노릴 수가 없으면), 「킹에 가장 가까이 가는 체크」 같은 겉모습 지름길이
 * 정답만 가리키지 않게 한다(2026-12-14, 처음 고른 후보 106개는 정답이 모두 킹 바로 옆 체크라 그 지름길이 다 맞혔다). 거리는 처음에
 * 같거나 가까운 쪽만 두었는데, 그러면 「흑 킹에서 가장 멀리 가는 체크」가 정답을 가리켜 묶음을 막았다(2026-12-16, docs/26 6절
 * 「끌어들이기 묶음 고르기」)
 */
function falseCheck(
  board: Cell[],
  bk: number,
  bait: number,
  rand: Rand,
): [number, number] | null {
  const kind = pieceKind(rand, board, "w", ["R", "B", "Q", "N"]);
  if (!kind) return null;
  const cell = `w${kind}` as Cell;
  const noKing = board.map((c, i) => (i === bk ? "" : c)) as Cell[];
  const nearer = rand() < 0.5;
  const spot = pick(
    rand,
    squaresHitting(board, "w", kind, bk).filter(
      (c) =>
        c !== bait &&
        (nearer
          ? kingSteps(c, bk) <= kingSteps(bait, bk)
          : kingSteps(c, bk) >= kingSteps(bait, bk)) &&
        !attacked(board, c, "w") &&
        (kingSteps(c, bk) === 1 || attacked(noKing, c, "b")),
    ),
  );
  if (spot === undefined) return null;
  const from = pick(
    rand,
    squaresReaching(board, cell, spot).filter(
      (s) => !attacksAs(board, s, cell).includes(bk),
    ),
  );
  if (from === undefined) return null;
  board[from] = cell;
  return [from, spot];
}

/**
 * 다 채운 판에서도 끌어들이기가 그대로 서는가: 내주는 수 뒤 흑의 받기는 모두 내준 칸을 잡는 수이고(잡지 않고 비킬 길이 없다), 어느
 * 받기 뒤에도 포크 기물이 포크 칸으로 가서 끌려온 기물과 다른 흑 기물을 함께 노리며, 그 칸은 흑에게 노려지지 않는다(덧붙인
 * 기물이 길을 막거나 포크 기물을 잡을 수 있으면 버린다)
 */
function forcedLure(
  pos: Position,
  baitFrom: number,
  bait: number,
  forkFrom: number,
  fork: number,
  other: number,
  flee = false,
): boolean {
  const sac = legalMoves(pos).find(
    (m) => m.from === baitFrom && m.to === bait && !m.promotion,
  );
  // 마무리가 내줄 칸에 기물을 놓거나 체크 줄을 막았으면 버린다
  if (!sac || pos.board[bait] !== "") return false;
  const after = applyMove(pos, sac);
  if (!inCheck(after.board, "b")) return false;
  const replies = legalMoves(after);
  const takes = replies.filter((r) => r.to === bait);
  if (takes.length === 0) return false;
  // 비킬 칸을 남긴 판(`flee`)은 비키는 받기가 하나는 있어야 하고, 아니면 받기가 모두 잡는 수여야 한다
  if (flee !== replies.length > takes.length) return false;
  return takes.every((r) => {
    const next = applyMove(after, r);
    const f = legalMoves(next).find(
      (m) => m.from === forkFrom && m.to === fork && !m.promotion,
    );
    if (!f) return false;
    const board = applyMove(next, f).board;
    const hits = attacksFrom(board, fork);
    return (
      hits.includes(bait) && hits.includes(other) && !attacked(board, fork, "b")
    );
  });
}

/** 백이 한 수로 메이트할 수 있나(흑이 한 수 쉬었다고 본 판에서) */
function mateInOne(pos: Position): boolean {
  const asWhite: Position = { ...pos, turn: "w", ep: null };
  return legalMoves(asWhite).some((f) => {
    const n = applyMove(asWhite, f);
    return inCheck(n.board, "b") && legalMoves(n).length === 0;
  });
}

/** 백이 체크로 시작해 두 수 만에 메이트할 수 있나(흑이 어떻게 받아도 다음 수에 메이트) */
function mateInTwoByChecks(pos: Position): boolean {
  return legalMoves(pos).some((f) => {
    const n = applyMove(pos, f);
    if (!inCheck(n.board, "b")) return false;
    const replies = legalMoves(n);
    return (
      replies.length > 0 && replies.every((r) => mateInOne(applyMove(n, r)))
    );
  });
}

/**
 * 체크가 아닌 끌어들이기(2026-12-16, docs/26 6절 「체크가 아닌 끌어들이기」): 흑 킹은 8번째 가로줄, 7번째 가로줄 이웃은 흑 폰(옆
 * 칸은 가끔 비움)이고 그 앞은 흑 폰·백 폰·빈칸이다. 흑 킹을 노리는 포크 칸(나이트·비숍)을 먼저 정하고, 그 칸의 기물이 노리는 3~6번째
 * 가로줄 빈칸을 내줄 칸으로 고른다(그 세로줄 위는 비어 있다). 백 룩이 같은 가로줄에서 내줄 칸으로 옮겨 그 세로줄로 8번째 가로줄에
 * 들어가 메이트하겠다고 노린다(체크는 아니다). 흑 퀸만 그 룩을 잡을 수 있고, 잡으면 포크 기물이 포크 칸으로 가서 끌려온 퀸과 흑 킹을
 * 함께 노린다. 퀸은 되도록 처음 판에서 포크 칸을 지키는 칸에 둔다(바로 체크하러 가면 퀸이 잡는다).
 *
 * 흑이 잡지 않으면 백이 메이트하거나 흑이 방금 옮긴 기물을 잡아야 주된 수순 기준을 지키므로, 그러지 못하는 퀸의 받기가 있으면 그
 * 받기가 간 칸을 노리는 백 기물을 둘까지 더해 본다(`unanswered`). 처음 판에서 한 수 메이트·체크로 시작하는 두 수 메이트가 있거나,
 * 포크가 메이트로 끝나거나(기물이 아니라 메이트로 얻는 문제), 끌어들이기 모양 수가 내주는 룩 수 하나가 아니거나, 다른 수가 흑이 잡을 수 없는
 * 칸에서 같은 메이트 위협을 거는 판은 버린다. 기준 자체는 고르기 도구가 본다
 */
export function quietDecoyBoard(rand: Rand): Position | null {
  const board: Cell[] = Array(64).fill("");
  const kx = Math.floor(rand() * 8);
  const bk = indexOf(kx, 0);
  board[bk] = "bK";
  // 7번째 가로줄 이웃은 흑 폰(가끔 비움), 그 앞은 흑 폰·백 폰·빈칸 가운데 하나
  for (const dx of [-1, 0, 1]) {
    const x = kx + dx;
    if (!inBounds(x, 1) || (dx !== 0 && rand() < 0.2)) continue;
    board[indexOf(x, 1)] = "bP";
    const r = rand();
    if (r < 0.35) board[indexOf(x, 2)] = "bP";
    else if (r < 0.7) board[indexOf(x, 2)] = "wP";
  }
  // 포크 칸: 흑 킹을 노리는 빈칸(흑이 노리지 않음). 나이트·비숍
  const forkerKind = pick(rand, ["N", "N", "N", "B"] as const) as Piece;
  const forker = `w${forkerKind}` as Cell;
  const noKing = board.map((c, i) => (i === bk ? "" : c)) as Cell[];
  const fork = pick(
    rand,
    squaresHitting(board, "w", forkerKind, bk).filter(
      (s) => !attacked(noKing, s, "b") && kingSteps(s, bk) > 1,
    ),
  );
  if (fork === undefined) return null;
  // 내줄 칸: 포크 칸의 기물이 노리는 3~6번째 가로줄(y 2~5) 빈칸, 그 세로줄로 8번째 가로줄까지 비어 있다
  const baits = attacksAs(board, fork, forker).filter((s) => {
    const [x, y] = xyOf(s);
    // 퀸 말고는 내줄 칸을 잡을 흑 기물이 없다
    if (y < 2 || y > 5 || board[s] !== "" || attacked(board, s, "b"))
      return false;
    for (let yy = 0; yy < y; yy++)
      if (board[indexOf(x, yy)] !== "") return false;
    return true;
  });
  // 묶음 갈래(`branchOf`)는 내줄 칸이 가장자리인지로 갈려, 가장자리 칸을 반쯤 고른다
  const edgeBaits = baits.filter((s) => xyOf(s)[0] % 7 === 0);
  const bait = pick(
    rand,
    edgeBaits.length > 0 && rand() < 0.5 ? edgeBaits : baits,
  );
  if (bait === undefined) return null;
  const [bx, by] = xyOf(bait);
  // 룩이 8번째 가로줄에 들어가 체크할 길(그 칸부터 킹 앞까지)
  const lane: number[] = [];
  for (let x = bx; x !== kx; x += Math.sign(kx - bx)) lane.push(indexOf(x, 0));
  // 룩이 지나갈 칸(내줄 칸 위 세로줄과 8번째 가로줄 길)은 끝까지 비워 둔다
  const path = [
    ...Array.from({ length: by }, (_, y) => indexOf(bx, y)),
    ...lane,
  ];
  // 8번째 가로줄 이웃 가운데 룩 반대쪽: 비우거나 흑 나이트·비숍
  const far = kx - Math.sign(bx - kx);
  if (inBounds(far, 0) && rand() < 0.4) {
    const kind = pieceKind(rand, board, "b", ["N", "B"]);
    if (kind) board[indexOf(far, 0)] = `b${kind}` as Cell;
  }
  // 흑 퀸: 내줄 칸을 노리는 칸(킹 가까이 말고), 퀸이 내줄 칸에 서도 포크 칸을 노리지 않는다. 룩이 내줄 칸에 선 판에서 그 길을
  // 노리지 않는다(노리면 메이트 위협이 없다). 룩이 8번째 가로줄에 들어간 판(내줄 칸은 빈칸)으로 본다
  const mated = [...board];
  mated[indexOf(bx, 0)] = "wR";
  const queens = squaresHitting(board, "b", "Q", bait).filter(
    (s) =>
      kingSteps(s, bk) > 1 &&
      xyOf(s)[1] > 0 &&
      s !== fork &&
      !attacksAs(mated, s, "bQ").some((t) => lane.includes(t)),
  );
  // 처음 판에서 퀸이 포크 칸을 지키는 칸을 먼저 고른다(포크 기물이 바로 체크하러 가면 퀸이 잡는다. 내줄 칸으로 끌려가면 지키지
  // 못한다). 없으면 아무 칸
  const guarding = queens.filter((s) =>
    attacksAs(board, s, "bQ").includes(fork),
  );
  const queen = pick(rand, guarding.length > 0 ? guarding : queens);
  if (queen === undefined) return null;
  board[queen] = "bQ";
  const lureBoard = [...board];
  lureBoard[bait] = "bQ";
  lureBoard[queen] = "";
  if (attacked(lureBoard, fork, "b")) return null;
  const forkFrom = pick(
    rand,
    squaresReaching(board, forker, fork).filter((s) => {
      const hits = attacksAs(board, s, forker);
      return (
        s !== bait &&
        !path.includes(s) &&
        !hits.includes(bk) &&
        !hits.includes(bait)
      );
    }),
  );
  if (forkFrom === undefined) return null;
  board[forkFrom] = forker;
  // 내줄 룩: 같은 가로줄에서 옮겨 온다(세로줄로 오면 처음부터 메이트를 노리고 있다)
  const rookFroms = squaresReaching(board, "wR", bait).filter(
    (s) => xyOf(s)[1] === by,
  );
  // 세로줄 위가 이미 막힌 칸을 먼저 고른다(열린 줄이면 백 킹으로 막아야 한다)
  const closed = rookFroms.filter((s) =>
    Array.from({ length: by }, (_, y) => indexOf(xyOf(s)[0], y)).some(
      (t) => board[t] !== "",
    ),
  );
  const rookFrom = pick(rand, closed.length > 0 ? closed : rookFroms);
  if (rookFrom === undefined) return null;
  board[rookFrom] = "wR";
  // 룩이 선 세로줄 위가 열려 있으면 처음부터 8번째 가로줄에 들어갈 수 있다. 그러면 백 킹을 그 위에 둬 막는다
  const ox = xyOf(rookFrom)[0];
  const above = Array.from({ length: by }, (_, y) => indexOf(ox, y));
  const open = above.every((s) => board[s] === "");
  // 백 킹은 흑이 노리지 않는 칸에
  const wk = pick(
    rand,
    (open ? above : empty(board)).filter(
      (s) =>
        board[s] === "" &&
        !path.includes(s) &&
        kingSteps(s, bk) > 2 &&
        !attacked(board, s, "b") &&
        // 퀸이 내줄 칸에서 잡은 뒤 백 킹을 체크하면 포크를 둘 수 없다
        !attacksAs(lureBoard, bait, "bQ").includes(s),
    ),
  );
  if (wk === undefined) return null;
  board[wk] = "wK";
  // 덧붙이는 기물은 두지 않는다(흑 기물이 늘면 막는 받기가, 백 기물이 늘면 정답 말고 좋은 수가 생긴다)
  let pos = finish(board, rand, 0);
  if (!pos || path.some((s) => pos?.board[s] !== "")) return null;
  // 흑이 잡지 않고 막는 받기가 있으면 그 받기가 간 칸을 노리는 백 기물을 둘까지 더해 본다
  for (let tries = 0; pos && tries < 3; tries++) {
    // 처음 판에서 이미 메이트할 수 있으면 문제가 아니다
    if (pos.board[bait] !== "" || mateInOne(pos)) return null;
    const sac = legalMoves(pos).find(
      (m) => m.from === rookFrom && m.to === bait && !m.promotion,
    );
    if (!sac) return null;
    const after = applyMove(pos, sac);
    // 체크가 아니고, 흑이 쉬면 백이 메이트한다
    if (inCheck(after.board, "b") || !mateInOne(after)) return null;
    // 내준 룩은 흑 퀸만 잡을 수 있고, 퀸이 잡은 뒤 포크는 메이트가 아니다(메이트면 기물이 아니라 메이트로 얻는 문제다)
    const takes = legalMoves(after).filter((r) => r.to === bait);
    if (takes.some((r) => r.from !== queen)) return null;
    for (const r of takes) {
      const next = applyMove(after, r);
      const f = legalMoves(next).find(
        (m) => m.from === forkFrom && m.to === fork,
      );
      if (!f || legalMoves(applyMove(next, f)).length === 0) return null;
    }
    // 처음 판에서 체크로 두 수 만에 메이트할 수 있으면 정답이 하나가 아니다
    if (mateInTwoByChecks(pos)) return null;
    // 끌려온 퀸을 포크로 잡아 폰 둘을 얻는다(고르기 도구의 이득 조건을 먼저 본다)
    if (lureGainProblems(pos, sac).length > 0) return null;
    const left = unanswered(after, bait);
    if (left.length === 0) {
      // 끌어들이기 모양 수는 내주는 룩 수 하나뿐이어야 한다(고르기 도구가 보는 조건을 먼저 본다. 다른 수 하나만 모양이면 지으려던
      // 판이 아니다)
      const p = pos;
      const shaped = legalMoves(p).filter(
        (m) => shapesOf("decoy", p, m).length > 0,
      );
      if (
        shaped.length !== 1 ||
        shaped[0]?.from !== rookFrom ||
        shaped[0]?.to !== bait
      )
        return null;
      // 다른 수가 흑이 잡을 수 없는 칸에서 같은 메이트 위협을 걸면 그 수가 더 좋다(다른 열린 세로줄로 가는 룩 등)
      if (
        legalMoves(p).some((m) => {
          if ((m.from === rookFrom && m.to === bait) || p.board[m.to] !== "")
            return false;
          const a = applyMove(p, m);
          return (
            !inCheck(a.board, "b") &&
            !attacked(a.board, m.to, "b") &&
            mateInOne(a)
          );
        })
      )
        return null;
      return pos;
    }
    if (tries === 2) return null;
    // 폰·킹의 받기는 백 기물을 더해 막을 수 없다
    const r = left[0] as Move;
    const mover = after.board[r.from]?.[1];
    if (mover === "P" || mover === "K") return null;
    const next = [...pos.board];
    const kind = pieceKind(rand, next, "w", ["N", "B", "R", "P"]);
    if (!kind) return null;
    const cell = `w${kind}` as Cell;
    const spot = pick(
      rand,
      squaresHitting(after.board, "w", kind, r.to).filter(
        (s) =>
          next[s] === "" &&
          (kind !== "P" || (s >= 16 && s < 56)) &&
          !attacksAs(next, s, cell).includes(bk) &&
          !attacksAs(after.board, s, cell).includes(bait),
      ),
    );
    if (spot === undefined) return null;
    next[spot] = cell;
    pos = positionOf(next);
  }
  return null;
}

/**
 * 체크가 아닌 끌어들이기에서 흑이 내준 칸을 잡지 않는 받기 가운데, 백이 한 수로 메이트하지도 흑이 방금 옮긴 기물을 잡아 폰 둘을
 * 얻지도 못하는 받기(주된 수순 기준을 어림으로 먼저 본다. 기준 자체는 고르기 도구가 본다)
 */
function unanswered(after: Position, bait: number): Move[] {
  // 폰·킹 받기를 먼저 본다(백 기물을 더해 막을 수 없어 하나만 걸려도 버린다). 하나 찾으면 멈춘다
  const replies = legalMoves(after)
    .filter((r) => r.to !== bait)
    .sort(
      (a, b) =>
        Number((after.board[b.from] ?? "")[1] !== "Q") -
        Number((after.board[a.from] ?? "")[1] !== "Q"),
    );
  for (const r of replies) {
    const next = applyMove(after, r);
    if (
      legalMoves(next).some((f) => f.to === r.to && see(next.board, f) >= 200)
    )
      continue;
    if (!mateInOne(next)) return [r];
  }
  return [];
}

/**
 * 엑스레이: 흑 기물(노린 기물)을 백 기물(잡는 기물, 노린 기물보다 비쌈)이 노리고, 노린 기물을 지키는 흑 룩·비숍·퀸이 백 룩·비숍·퀸과
 * 노린 기물 사이 한 줄에 끼어 있다. 같은 값의 다른 흑 기물도 하나 두어 백이 잡을 수 있게 한다(「가장 비싼 기물을 잡는 수」가 둘 가운데
 * 하나만 맞게)
 */
function xrayBoard(rand: Rand): Position | null {
  const { board } = withBlackKing(rand);
  const targetKind = pick(rand, ["R", "B", "N"] as const) as Piece;
  const target = pick(rand, empty(board)) as number;
  board[target] = `b${targetKind}` as Cell;
  const backKind = pick(rand, ["R", "B", "Q"] as const) as Piece;
  const dir = pick(rand, raysOf(backKind)) as Dir;
  const guardAt = step(target, dir, 1 + Math.floor(rand() * 2));
  const backAt = step(guardAt, dir, 1 + Math.floor(rand() * 3));
  if (guardAt < 0 || backAt < 0) return null;
  if (board[guardAt] !== "" || board[backAt] !== "") return null;
  const straight = ORTHOGONAL.some((d) => d[0] === dir[0] && d[1] === dir[1]);
  const guardKind = pieceKind(rand, board, "b", [straight ? "R" : "B", "Q"]);
  if (!guardKind) return null;
  board[guardAt] = `b${guardKind}` as Cell;
  if (!roomFor(board, "w", backKind)) return null;
  board[backAt] = `w${backKind}` as Cell;
  if (!attacksFrom(board, guardAt).includes(target)) return null;
  // 잡는 기물: 노린 기물보다 비싸다
  const takerKind = pick(
    rand,
    (["Q", "R"] as const).filter(
      (k) => k !== targetKind && roomFor(board, "w", k),
    ),
  );
  if (!takerKind) return null;
  const taker = pick(
    rand,
    squaresHitting(board, "w", takerKind, target).filter(
      (s) => !betweenSquares(backAt, target).includes(s),
    ),
  );
  if (taker === undefined) return null;
  board[taker] = `w${takerKind}` as Cell;
  // 같은 값의 다른 흑 기물을 잡는 기물이 함께 노린다
  const twinKind = targetKind === "R" ? "R" : pick(rand, ["B", "N"] as const);
  if (!twinKind || !roomFor(board, "b", twinKind)) return null;
  const twin = pick(
    rand,
    attacksFrom(board, taker).filter((s) => board[s] === ""),
  );
  if (twin === undefined) return null;
  board[twin] = `b${twinKind}` as Cell;
  if (!xrayPawnSquare(board, guardAt, dir, rand)) return null;
  const pos = finish(board, rand, 1, WORTH[targetKind]);
  // 다 채운 판에서도 폰 수에 틀린 생각이 걸려야 한다(덧붙인 기물이 줄을 막거나 S를 노리면 걸리지 않는다)
  return pos &&
    legalMoves(pos).some(
      (m) => pos.board[m.from] === "wP" && TACTIC_MISTAKES.xray.blind(pos, m),
    )
    ? pos
    : null;
}

/**
 * 엑스레이 판에 정답 아닌 수가 틀린 생각에 걸리는 칸을 하나 더한다(2026-12-16, docs/26 6절 「엑스레이 판 넓히기 둘째 시도」). 틀린
 * 생각 술어(「흑 기물 너머 같은 줄의 내 기물은 지킴으로 세지 않는다」)가 정답에만 걸리면 개념 짝 시험이 술어가 정답만 골라 내지
 * 않음을 보일 수 없다. 지키는 흑 기물(`guard`)의 다른 줄 하나를 골라, 그 줄 한쪽 끝에 백 룩·비숍·퀸을 두고 반대쪽 빈칸(S) 바로
 * 아래에 백 폰을 둔다. 폰이 S로 나가면 흑 기물이 잡아도 그 너머 백 기물이 되잡아 손해가 아니지만, 그 백 기물을 빼고 세면 손해로
 * 보인다(술어가 걸린다). 지난 시도(새 흑 기물과 그 너머 빈칸으로 갈 더 싼 백 기물)와 달리 흑 기물을 새로 두지 않는다. 더한 백
 * 룩·비숍·퀸은 그 줄의 첫 기물인 흑 기물을 늘 바로 노려, 흑 기물이 두 번 노려지는 판이 된다. 그래서 다른 좋은 수가 생길 수 있고
 * 고르기 도구(「다른 모든 수는 폰 둘 이상 못함」)가 그런 판을 거른다. 남은 판에서도 더한 기물이 이득을 낼 수 있다: 이렇게 고른
 * 옛 xray-7은 흑이 되잡지 않으면(Ke2) 더한 룩(e8)이 흑 퀸을 잡는 것이 주된 수순이었다. 놓을 수 없으면 false
 */
function xrayPawnSquare(
  board: Cell[],
  guard: number,
  mainDir: Dir,
  rand: Rand,
): boolean {
  const guardKind = (board[guard] ?? "")[1] as Piece;
  const dir = pick(
    rand,
    raysOf(guardKind).filter(
      (d) =>
        !(d[0] === mainDir[0] && d[1] === mainDir[1]) &&
        !(d[0] === -mainDir[0] && d[1] === -mainDir[1]),
    ),
  );
  if (!dir) return false;
  const straight = ORTHOGONAL.some((d) => d[0] === dir[0] && d[1] === dir[1]);
  const backKind = pieceKind(rand, board, "w", [straight ? "R" : "B", "Q"]);
  if (!backKind) return false;
  const back = step(guard, dir, -(1 + Math.floor(rand() * 2)));
  const square = step(guard, dir, 1 + Math.floor(rand() * 2));
  if (back < 0 || square < 0) return false;
  const [sx, sy] = xyOf(square);
  // 폰은 위(8번째 가로줄 쪽)로 한 칸 나간다. S가 8번째 가로줄이면 승급이라 뺀다
  if (sy === 0 || sy >= 6) return false;
  const pawn = indexOf(sx, sy + 1);
  const path = [
    ...betweenSquares(back, guard),
    ...betweenSquares(guard, square),
  ];
  if (
    [back, square, pawn, ...path].some((s) => board[s] !== "") ||
    new Set([back, square, pawn]).size < 3
  )
    return false;
  board[back] = `w${backKind}` as Cell;
  board[pawn] = "wP";
  // 흑 기물이 S를 노려야 한다(줄이 비어 있음)
  return attacksFrom(board, guard).includes(square);
}

/**
 * 겹쳐 노리기: 흑 기물(노린 기물)이 백 룩·비숍·퀸에게 흑 킹 앞에 묶여 있고(갈 칸이 없음), 다른 한 줄에서 백 룩·비숍·퀸 하나가 그
 * 기물을 노린다. 그 줄 뒤로 다른 백 룩·비숍·퀸이 들어와 겹칠 수 있는 칸이 있다. 노린 기물은 흑 기물 하나가 지킨다
 */
function batteryBoard(rand: Rand): Position | null {
  const { board, bk } = withBlackKing(rand);
  const pinKind = pick(rand, ["R", "B", "Q"] as const) as Piece;
  const pinDir = pick(rand, raysOf(pinKind)) as Dir;
  const target = step(bk, pinDir, 1 + Math.floor(rand() * 2));
  const pinner = step(target, pinDir, 1 + Math.floor(rand() * 3));
  if (target < 0 || pinner < 0) return null;
  if (board[target] !== "" || board[pinner] !== "") return null;
  // 묶인 기물은 핀 줄을 따라서도 움직이지 못하는 종류(갈 칸이 없어야 갇힌 기물의 틀린 생각과 갈린다)
  const pinStraight = ORTHOGONAL.some(
    (d) => d[0] === pinDir[0] && d[1] === pinDir[1],
  );
  const targetKind = pieceKind(rand, board, "b", [
    "N",
    pinStraight ? "B" : "R",
  ]);
  if (!targetKind) return null;
  board[target] = `b${targetKind}` as Cell;
  board[pinner] = `w${pinKind}` as Cell;
  if (!betweenSquares(bk, pinner).every((s) => s === target || board[s] === ""))
    return null;
  // 겹칠 줄: 앞 기물이 노린 기물을 노리고, 뒤 칸은 그 줄에서 앞 기물 너머
  const frontKind = pieceKind(rand, board, "w", ["Q", "R", "B"]);
  if (!frontKind) return null;
  const lineDir = pick(
    rand,
    raysOf(frontKind).filter(
      (d) =>
        !(d[0] === pinDir[0] && d[1] === pinDir[1]) &&
        !(d[0] === -pinDir[0] && d[1] === -pinDir[1]),
    ),
  );
  if (!lineDir) return null;
  const front = step(target, lineDir, 1 + Math.floor(rand() * 3));
  const rear =
    front < 0 ? -1 : step(front, lineDir, 1 + Math.floor(rand() * 2));
  if (front < 0 || rear < 0 || board[front] !== "" || board[rear] !== "")
    return null;
  board[front] = `w${frontKind}` as Cell;
  if (!attacksFrom(board, front).includes(target)) return null;
  const straight = ORTHOGONAL.some(
    (d) => d[0] === lineDir[0] && d[1] === lineDir[1],
  );
  const rearKind = pieceKind(rand, board, "w", [straight ? "R" : "B", "Q"]);
  if (!rearKind) return null;
  const rearCell = `w${rearKind}` as Cell;
  const rearFrom = pick(
    rand,
    squaresReaching(board, rearCell, rear).filter(
      (s) => !betweenSquares(front, rear).includes(s),
    ),
  );
  if (rearFrom === undefined) return null;
  board[rearFrom] = rearCell;
  // 지키는 흑 기물 하나
  const guardKind = pieceKind(rand, board, "b");
  if (!guardKind) return null;
  const guard = pick(rand, squaresHitting(board, "b", guardKind, target));
  if (guard === undefined) return null;
  board[guard] = `b${guardKind}` as Cell;
  return finish(board, rand, 1, WORTH[targetKind]);
}

/**
 * 과부하로 지을 기물: 정답이 잡는 흑 기물, 잡는 백 기물, 지킴이 무너질 흑 기물, 그것을 노리는 백 기물. 앞의 여덟은 지킴이 무너질
 * 기물이 정답이 잡는 기물보다 비싸거나 같아 「가장 비싼 기물을 잡는 수」만으로는 정답을 찍지 못하고, 뒤의 셋은 잡는 백 기물이
 * 노리는 백 기물보다 비싸 「가장 비싼 기물을 옮기는 수 빼기」로 좁혀 찍지 못한다(docs/26 6절 「과부하·중간 수 다시 고르기」)
 */
const OVERLOADS = [
  ["N", "B", "N", "Q"],
  ["N", "B", "R", "N"],
  ["N", "B", "R", "Q"],
  ["N", "N", "R", "Q"],
  ["B", "N", "R", "Q"],
  ["R", "R", "Q", "Q"],
  ["N", "B", "B", "R"],
  ["N", "B", "B", "P"],
  ["R", "R", "B", "N"],
  ["R", "R", "N", "B"],
  ["Q", "Q", "N", "B"],
] as const satisfies readonly (readonly [Piece, Piece, Piece, Piece])[];

/**
 * 과부하: 흑 기물 하나(킹일 수도 있다)를 놓고, 그 기물이 함께 지키는 칸 둘에 흑 기물을 놓은 뒤, 백 기물이 하나씩 노리게 한다
 */
function overloadBoard(rand: Rand): Position | null {
  const board: Cell[] = Array.from({ length: 64 }, () => "");
  const guard = pick(rand, empty(board));
  if (guard === undefined) return null;
  const guardKind = pick(rand, ["K", "Q", "R", "R", "B", "B", "N", "N"]);
  board[guard] = `b${guardKind}` as Cell;
  const [taken, taker, left, hunter] = pick(
    rand,
    OVERLOADS,
  ) as (typeof OVERLOADS)[number];
  const targets: number[] = [];
  for (const kind of [taken, left]) {
    if (!roomFor(board, "b", kind)) return null;
    const at = pick(
      rand,
      attacksFrom(board, guard).filter((s) => board[s] === ""),
    );
    if (at === undefined) return null;
    board[at] = `b${kind}` as Cell;
    targets.push(at);
  }
  // 뒤에 놓은 기물이 앞 기물을 지키는 줄을 막으면 과부하가 아니다
  if (!targets.every((s) => attacksFrom(board, guard).includes(s))) return null;
  for (const [i, kind] of [taker, hunter].entries()) {
    const at = pick(
      rand,
      squaresHitting(board, "w", kind, targets[i] as number).filter(
        (s) => kind !== "P" || (s >= 8 && s < 56),
      ),
    );
    if (at === undefined || !roomFor(board, "w", kind)) return null;
    board[at] = `w${kind}` as Cell;
  }
  return finish(board, rand, 2);
}

/** 모양부터 짓는 판을 만들 수 있는 전술과 그 판 만들기 */
export const SHAPED: Partial<Record<Tactic, (rand: Rand) => Position | null>> =
  {
    overload: overloadBoard,
    interference: interferenceBoard,
    clearance: clearanceBoard,
    decoy: quietDecoyBoard,
    xray: xrayBoard,
    battery: batteryBoard,
  };

/**
 * 앞서 쓴 끌어들이기 판 만들기(체크로 기물을 내주는 판, 2026-12-14~16). docs/26 6절 「끌어들이기 묶음 고르기」의 숫자(씨앗 101~103,
 * 판 8,461개·후보 104개)를 다시 내려고 남긴다(bench `DECOY_CHECK=1`). 지금 판 만들기는 체크가 아닌 끌어들이기(`quietDecoyBoard`)다
 */
export const CHECK_DECOY = (rand: Rand) => decoyBoard(rand);

/** 비키면 메이트인 끌어들이기 판 만들기(2026-12-27, docs/26 6절 「비키면 메이트인 끌어들이기」) */
export const ESCAPE_DECOY = (rand: Rand) => decoyBoard(rand, true);
