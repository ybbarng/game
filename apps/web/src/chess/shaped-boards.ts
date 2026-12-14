// 모양부터 짓는 판 만들기(bench `tactics-shaped.strength.ts`와 시험 `shaped-boards.test.ts`가 쓴다. 화면은 쓰지 않는다,
// docs/26 6절 「모양부터 짓는 판」). 무작위 판에서는 끌어들이기·엑스레이·겹쳐 노리기·길 비우기·사이에 끼우기 모양이 판 수십만에
// 하나 꼴이라, 전술마다 핵심 모양(노린 기물·지키는 기물·줄·비울 칸)을 먼저 놓고 나머지 기물을 무작위로 채운다.
//
// 만든 판은 고르기 도구(`tactics-select-suite.ts` `candidateOf`)의 기준을 그대로 지나야 문제가 된다. 여기서는 모양만 놓고 기준은
// 보지 않는다. 난수는 넘겨받은 것만 쓰므로 같은 씨앗이면 같은 판이 나온다.
import {
  attacked,
  type Cell,
  inBounds,
  indexOf,
  type Kind,
  type Position,
  xyOf,
} from "@game/chess-engine";

import type { Tactic } from "./tactics";
import { attacksFrom } from "./tactics";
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

/**
 * 끌어들이기: 흑 킹이나 흑 퀸·룩(끌려올 기물)이 잡을 수 있는 빈칸(끌어들일 칸)을 정하고, 흑 기물이 그 칸에 오면 백 기물이 그 칸과
 * 다른 흑 기물(킹이면 퀸·룩, 아니면 킹)을 함께 노리는 칸(포크 칸)을 둔다. 백은 끌어들일 칸으로 갈 기물 하나와 포크 칸으로 갈 기물
 * 하나를 놓는다
 */
function decoyBoard(rand: Rand): Position | null {
  const { board, bk } = withBlackKing(rand);
  const luredKind = pick(rand, ["K", "Q", "R"] as const);
  let lured = bk;
  let other: number;
  if (luredKind === "K") {
    const otherKind = pick(rand, ["Q", "R"] as const) as Piece;
    other =
      pick(
        rand,
        empty(board).filter((s) => kingSteps(s, bk) > 1),
      ) ?? -1;
    if (other < 0) return null;
    board[other] = `b${otherKind}` as Cell;
  } else {
    other = bk;
    lured =
      pick(
        rand,
        empty(board).filter((s) => kingSteps(s, bk) > 1),
      ) ?? -1;
    if (lured < 0) return null;
    board[lured] = `b${luredKind}` as Cell;
  }
  const bait = pick(
    rand,
    attacksFrom(board, lured).filter((s) => board[s] === ""),
  );
  if (bait === undefined) return null;
  // 포크 칸: 끌려온 기물이 끌어들일 칸에 섰을 때 그 칸과 다른 흑 기물을 함께 노리는 빈칸
  const forkerKind = pick(rand, ["N", "N", "Q", "R", "B"] as const) as Piece;
  const forker = `w${forkerKind}` as Cell;
  const lureBoard = [...board];
  lureBoard[bait] = board[lured] as Cell;
  lureBoard[lured] = "";
  const fork = pick(
    rand,
    empty(lureBoard).filter((s) => {
      const hits = attacksAs(lureBoard, s, forker);
      return s !== bait && hits.includes(bait) && hits.includes(other);
    }),
  );
  if (fork === undefined) return null;
  const forkFrom = pick(
    rand,
    squaresReaching(board, forker, fork).filter((s) => s !== bait),
  );
  if (forkFrom === undefined) return null;
  board[forkFrom] = forker;
  const baitKind = pieceKind(rand, board, "w", ["Q", "R", "B", "N"]);
  if (!baitKind) return null;
  const baitFrom = pick(
    rand,
    squaresReaching(board, `w${baitKind}` as Cell, bait),
  );
  if (baitFrom === undefined) return null;
  board[baitFrom] = `w${baitKind}` as Cell;
  // 내준 기물을 빼고 얻는 값이라 룩만큼으로 어림한다
  return finish(board, rand, 1, WORTH.R);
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
  // 지키는 흑 기물과 노린 기물 사이가 한 칸 비었으면, 반쯤은 그 빈칸으로 갈 수 있는 백 기물(지키는 기물보다 싸고 노린 기물은 노리지
  // 않음)을 둔다. 그 칸도 흑 기물 너머 백 기물이 지켜, 틀린 생각(흑 기물 너머 내 기물은 지킴으로 세지 않는다)이 정답 아닌 수에도
  // 걸린다. 무작위로 둔 판 25개에서는 틀린 생각이 정답에만 걸려, 술어가 정답만 골라 내는지 시험(`tactics-ideas.test.ts`)할 수
  // 없었다(2026-12-14)
  const gap = step(target, dir, 1);
  if (gap !== guardAt && board[gap] === "" && rand() < 0.5) {
    const stepKind = pick(
      rand,
      (["R", "B", "N"] as const).filter(
        (k) => WORTH[k] <= WORTH[guardKind as Piece] && roomFor(board, "w", k),
      ),
    );
    if (stepKind) {
      const from = pick(
        rand,
        squaresReaching(board, `w${stepKind}` as Cell, gap).filter(
          (s) =>
            !attacksAs(board, s, `w${stepKind}` as Cell).includes(target) &&
            !betweenSquares(backAt, target).includes(s),
        ),
      );
      if (from !== undefined) board[from] = `w${stepKind}` as Cell;
    }
  }
  return finish(board, rand, 1, WORTH[targetKind]);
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

/** 모양부터 짓는 판을 만들 수 있는 전술과 그 판 만들기 */
export const SHAPED: Partial<Record<Tactic, (rand: Rand) => Position | null>> =
  {
    interference: interferenceBoard,
    clearance: clearanceBoard,
    decoy: decoyBoard,
    xray: xrayBoard,
    battery: batteryBoard,
  };
