import { see, VALUE } from "@game/chess-ai";
import {
  applyMove,
  attacked,
  type Board,
  inBounds,
  inCheck,
  indexOf,
  isCheckmate,
  KIND_NAMES,
  type Kind,
  legalMoves,
  type Move,
  moveToSan,
  PIECE_POINTS,
  type Position,
  sanToMove,
  squareName,
  xyOf,
} from "@game/chess-engine";

import { obj, ro, subj, topic, wa } from "@/lib/josa";

/*
 * 체스 전술 문제(포크·핀·스큐어·발견 공격, 2026-12-08 더한 지키는 기물 없애기·과부하·사이에 끼우기·중간 수)의
 * 모양을 판에서 알아보고 말로 풀어 준다(docs/23, docs/26 6절).
 * 문제 데이터가 말하는 전술이 정말 그 모양인지 단위 시험이 이것으로 확인하고, 해설도 장면에서 만든다.
 * 백이 둔 수만 본다(문제는 늘 백 차례).
 */

export type Tactic =
  | "fork"
  | "pin"
  | "skewer"
  | "discovered"
  | "undermining"
  | "overload"
  | "interference"
  | "intermezzo"
  | "decoy"
  | "xray"
  | "trapped"
  | "clearance"
  | "battery"
  | "desperado";

export const TACTIC_NAMES: Record<Tactic, string> = {
  fork: "포크",
  pin: "핀",
  skewer: "스큐어",
  discovered: "발견 공격",
  undermining: "지키는 기물 없애기",
  overload: "과부하",
  interference: "사이에 끼우기",
  intermezzo: "중간 수",
  decoy: "끌어들이기",
  xray: "엑스레이",
  trapped: "갇힌 기물",
  clearance: "길 비우기",
  battery: "겹쳐 노리기",
  desperado: "데스페라도",
};

const KNIGHT: readonly [number, number][] = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];
const AROUND: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const ORTHOGONAL = AROUND.slice(0, 4);
const DIAGONAL = AROUND.slice(4);

/** 그 기물이 미끄러져 가는 방향(룩·비숍·퀸). 아니면 빈 목록 */
function rays(kind: Kind): readonly (readonly [number, number])[] {
  if (kind === "R") return ORTHOGONAL;
  if (kind === "B") return DIAGONAL;
  if (kind === "Q") return AROUND;
  return [];
}

/** 이 칸 기물이 노리는 칸들(잡을 수 있는 칸. 제 편 기물 칸은 빼지 않는다) */
export function attacksFrom(board: Board, from: number): number[] {
  const cell = board[from] ?? "";
  if (cell === "") return [];
  const kind = cell[1] as Kind;
  const [x, y] = xyOf(from);
  const out: number[] = [];
  const add = (nx: number, ny: number) => {
    if (inBounds(nx, ny)) out.push(indexOf(nx, ny));
  };
  if (kind === "P") {
    const f = cell[0] === "w" ? -1 : 1;
    add(x - 1, y + f);
    add(x + 1, y + f);
  } else if (kind === "N") for (const [dx, dy] of KNIGHT) add(x + dx, y + dy);
  else if (kind === "K") for (const [dx, dy] of AROUND) add(x + dx, y + dy);
  else
    for (const [dx, dy] of rays(kind)) {
      let nx = x + dx;
      let ny = y + dy;
      while (inBounds(nx, ny)) {
        out.push(indexOf(nx, ny));
        if (board[indexOf(nx, ny)] !== "") break;
        nx += dx;
        ny += dy;
      }
    }
  return out;
}

/** `from`의 미끄러지는 기물이 `target`을 노릴 때, 그 줄에서 `target` 뒤에 처음 있는 기물 칸 */
function behind(board: Board, from: number, target: number): number | null {
  const [fx, fy] = xyOf(from);
  const [tx, ty] = xyOf(target);
  const dx = Math.sign(tx - fx);
  const dy = Math.sign(ty - fy);
  let nx = tx + dx;
  let ny = ty + dy;
  while (inBounds(nx, ny)) {
    const at = indexOf(nx, ny);
    if (board[at] !== "") return at;
    nx += dx;
    ny += dy;
  }
  return null;
}

/** 기물 값(킹은 어떤 기물보다 크다) */
const worth = (cell: string) =>
  cell[1] === "K" ? 100 : PIECE_POINTS[cell[1] as Kind];

const isBlack = (cell: string | undefined) => cell?.[0] === "b";

/** 한 전술의 모습: 노리는 기물(들)과, 핀·스큐어면 뒤에 있는 기물, 발견 공격이면 길이 열린 기물 */
export interface TacticShape {
  tactic: Tactic;
  /** 전술을 거는 백 기물 칸 */
  by: number;
  targets: number[];
  /** 핀·스큐어: 줄 뒤쪽 기물 */
  back?: number;
  /** 지키는 기물 없애기·과부하·사이에 끼우기: 지키던 흑 기물이 수 앞 판에서 서 있던 칸. 엑스레이: 사이에 낀 흑 기물 칸 */
  guard?: number;
  /** 길 비우기: 비운 칸을 쓰는 백 기물 칸. 겹쳐 노리기: 앞에 선 백 기물 칸(`by`는 뒤에 선 기물) */
  helper?: number;
}

/** 흑 기물(킹 말고)인가 */
const blackPiece = (cell: string | undefined) =>
  isBlack(cell) && cell?.[1] !== "K";

/** 그 칸을 지키는 흑 기물 칸들(그 칸에 선 기물 자신은 빼고, 지금 판의 줄 막힘대로) */
function blackGuards(board: Board, at: number): number[] {
  return board.flatMap((cell, from) =>
    from !== at && isBlack(cell) && attacksFrom(board, from).includes(at)
      ? [from]
      : [],
  );
}

/** 판에서 그 칸 기물을 뺀 판 */
const without = (board: Board, at: number): Board =>
  board.map((c, i) => (i === at ? "" : c));

/**
 * 잡는 수가 잡기만으로는 이득이 아닌가: 흑 기물을 잡고, 그 칸에서 서로 잡고 되잡기를 끝까지 이어 간 값
 * (`@game/chess-ai` `see`, 킹은 노려지는 칸으로 되잡지 못한다)이 백에게 0 이하다.
 * 지키는 기물 없애기·과부하의 이득은 잡은 기물이 아니라 그 뒤에 지킴이 무너진 기물에서 나와야 한다
 */
export function evenCapture(pos: Position, move: Move): boolean {
  return blackPiece(pos.board[move.to]) && see(pos.board, move) <= 0;
}

/**
 * 지키는 기물 없애기(Undermining): 백이 흑 기물 하나를 잡는데, 그 기물이 지키던 다른 흑 기물(폰 말고)이
 * 잡은 뒤에는 지키는 흑 기물 없이 백에게 노려진다. 잡기만으로는 이득이 아니다(`evenCapture`).
 * 잡은 칸을 되잡을 수 있는 기물은 지켜지던 기물로 치지 않는다(되잡으러 가면 그 기물의 일이 바뀌어 과부하에 가깝다).
 */
function underminingShapes(pos: Position, move: Move, after: Board) {
  const guard = move.to;
  if (!evenCapture(pos, move)) return [];
  // 흑이 그 칸을 되잡은 판들(킹 포함 합법 수). 되잡은 자리에서 대상을 다시 지키면 지킴이 무너진 것이 아니다
  const afterPos = applyMove(pos, move);
  const recaptured = legalMoves(afterPos)
    .filter((r) => r.to === guard)
    .map((r) => applyMove(afterPos, r).board);
  const targets = attacksFrom(pos.board, guard).filter((t) => {
    const cell = pos.board[t] ?? "";
    return (
      t !== guard &&
      blackPiece(cell) &&
      cell[1] !== "P" &&
      after[t] === cell &&
      !attacksFrom(after, t).includes(guard) &&
      attacked(after, t, "w") &&
      !attacked(after, t, "b") &&
      recaptured.every(
        (b) => b[t] === cell && attacked(b, t, "w") && !attacked(b, t, "b"),
      )
    );
  });
  return targets.length > 0
    ? [{ tactic: "undermining" as const, by: move.to, targets, guard }]
    : [];
}

/**
 * 과부하(Overloading): 백이 흑 기물 하나를 잡는다(잡기만으로는 이득이 아니다, `evenCapture`). 잡은 칸을 되잡을 수
 * 있는 흑 기물은 하나뿐이고(지키는 기물), 그 기물은 다른 흑 기물(폰 말고)도 혼자 지킨다. 되잡으러 가면 그 다른
 * 기물을 지키는 흑 기물이 없고 백이 노린다.
 * 「혼자 지킨다」는 처음 판에서도 센다: 잡히는 기물과 다른 기물 모두 처음 판에서 지키는 흑 기물이 그 기물 하나뿐이다.
 * 처음 판의 줄 막힘대로 세므로, 백 기물이 비켜야 생기는 지킴(엑스레이)은 처음 판 지킴으로 치지 않는다.
 */
function overloadShapes(pos: Position, move: Move, after: Board) {
  const to = move.to;
  if (!evenCapture(pos, move)) return [];
  // 그 칸을 되잡을 수 있는 흑 기물(킹 포함, 합법 수로 센다. `see`와 같이 킹은 노려지는 칸으로 되잡지 못한다)
  const afterPos = applyMove(pos, move);
  const recaptures = legalMoves(afterPos).filter((r) => r.to === to);
  const defenders = [...new Set(recaptures.map((r) => r.from))];
  if (defenders.length !== 1) return [];
  const guard = defenders[0] as number;
  const onlyGuard = (at: number) => {
    const guards = blackGuards(pos.board, at);
    return guards.length === 1 && guards[0] === guard;
  };
  if (!onlyGuard(to)) return [];
  // 지키는 기물이 되잡은 판
  const recaptured = applyMove(afterPos, recaptures[0] as Move).board;
  const targets = attacksFrom(after, guard).filter((t) => {
    const cell = after[t] ?? "";
    return (
      t !== to &&
      blackPiece(cell) &&
      cell[1] !== "P" &&
      onlyGuard(t) &&
      attacked(after, t, "w") &&
      !attacked(without(after, guard), t, "b") &&
      attacked(recaptured, t, "w") &&
      !attacked(recaptured, t, "b")
    );
  });
  return targets.length > 0
    ? [
        {
          tactic: "overload" as const,
          by: to,
          targets: [to, ...targets],
          guard,
        },
      ]
    : [];
}

/**
 * 사이에 끼우기(Interference): 흑의 미끄러지는 기물(룩·비숍·퀸)이 한 줄로 지키던 흑 기물(킹 말고) 사이 칸에
 * 백 기물을 옮겨 그 줄을 끊는다. 끊긴 뒤 그 기물은 지키는 흑 기물 없이 백에게 노려진다.
 */
function interferenceShapes(pos: Position, move: Move, after: Board) {
  const to = move.to;
  if (pos.board[to] !== "") return [];
  const shapes: TacticShape[] = [];
  pos.board.forEach((cell, guard) => {
    if (!isBlack(cell) || rays(cell[1] as Kind).length === 0) return;
    for (const t of attacksFrom(pos.board, guard)) {
      const target = pos.board[t] ?? "";
      if (!blackPiece(target) || after[t] !== target) continue;
      if (!between(guard, t).includes(to)) continue;
      if (attacked(after, t, "w") && !attacked(after, t, "b"))
        shapes.push({ tactic: "interference", by: to, targets: [t], guard });
    }
  });
  return shapes;
}

/** 두 칸이 한 줄(가로·세로·대각선)이면 그 사이 칸들. 아니면 빈 목록 */
export function between(a: number, b: number): number[] {
  const [ax, ay] = xyOf(a);
  const [bx, by] = xyOf(b);
  const dx = Math.sign(bx - ax);
  const dy = Math.sign(by - ay);
  if ((bx - ax) * dy !== (by - ay) * dx || (dx === 0 && dy === 0)) return [];
  if (dx !== 0 && dy !== 0 && Math.abs(bx - ax) !== Math.abs(by - ay))
    return [];
  const out: number[] = [];
  for (let x = ax + dx, y = ay + dy; x !== bx || y !== by; x += dx, y += dy)
    out.push(indexOf(x, y));
  return out;
}

/**
 * 중간 수(Zwischenzug): 백이 지금 잡아서 이득인(잡기 손익 `see`가 0보다 큰) 흑 기물(폰·킹 말고)을 바로 잡지 않고,
 * 아무것도 잡지 않는 체크부터 한다. 흑이 체크를 어떻게 풀어도 그 기물은 제자리에 남아 백이 여전히 잡을 수 있다.
 * 지금 잡아서 이득이어야 「뻔한 수」다. 지켜지던 기물이 체크로 지킴을 잃는 판은 사이에 끼우기 같은 다른 전술이다.
 */
function intermezzoShapes(pos: Position, move: Move) {
  if (pos.board[move.to] !== "") return [];
  const next = applyMove(pos, move);
  if (!inCheck(next.board, "b")) return [];
  const captures = legalMoves(pos).filter(
    (m) =>
      m.to !== move.to &&
      blackPiece(pos.board[m.to]) &&
      pos.board[m.to]?.[1] !== "P" &&
      see(pos.board, m) > 0,
  );
  const squares = [...new Set(captures.map((m) => m.to))];
  const replies = legalMoves(next);
  const targets = squares.filter((s) => {
    const cell = pos.board[s];
    if (next.board[s] !== cell) return false;
    return replies.every((r) => {
      const board = applyMove(next, r).board;
      return board[s] === cell && attacked(board, s, "w");
    });
  });
  return targets.length > 0
    ? [{ tactic: "intermezzo" as const, by: move.to, targets }]
    : [];
}

/**
 * 중간 수에서 「왜 체크부터 두는지」가 판에서 읽히는가: 체크하는 백 기물이 처음 판에서 흑에게 노려져 흑이 잡아 이득을 보고(흑의
 * 잡기 손익이 0보다 큼), 그 기물이 남겨 둔 흑 기물을 스스로 잡아 이득을 볼 수는 없다(그러면 바로 잡아도 피하게 된다). 그래서
 * 바로 잡으면 그 기물을 잃고, 체크하며 피하면 잃지 않는다. 해설이 이 까닭을 말한다(2026-12-13 HQ 리뷰)
 */
export function intermezzoWhy(pos: Position, move: Move): boolean {
  const targets = intermezzoShapes(pos, move)[0]?.targets ?? [];
  return (
    bestCaptureSee(asTurn(pos, "b"), move.from) > 0 &&
    !legalMoves(pos).some(
      (m) =>
        m.from === move.from && targets.includes(m.to) && see(pos.board, m) > 0,
    )
  );
}

/**
 * 그 판을 `turn` 편 차례로 본 판(앙파상 자리는 지운다). 상대가 한 수 쉬었다고 보고 그 편이 둘 수를 센다: 백 수 뒤 백이 무엇을
 * 잡을 수 있는지(`"w"`), 백 수 앞에 흑이 무엇을 잡을 수 있는지(`"b"`)
 */
export const asTurn = (p: Position, turn: "w" | "b"): Position => ({
  ...p,
  turn,
  ep: null,
});

/** 둘 차례 편이 그 칸을 잡는 합법 수 가운데 가장 큰 잡기 손익(`see`, 폰 100). 없으면 -Infinity */
export function bestCaptureSee(p: Position, at: number): number {
  let best = Number.NEGATIVE_INFINITY;
  for (const m of legalMoves(p))
    if (m.to === at) best = Math.max(best, see(p.board, m));
  return best;
}

/** 두 칸이 한 줄(가로·세로·대각선)에 있나 */
function aligned(a: number, b: number): boolean {
  const [ax, ay] = xyOf(a);
  const [bx, by] = xyOf(b);
  if (a === b) return false;
  return ax === bx || ay === by || Math.abs(ax - bx) === Math.abs(ay - by);
}

/** 그 칸의 미끄러지는 기물이 `to` 쪽 방향으로 다닐 수 있나(룩은 가로·세로, 비숍은 대각선, 퀸은 둘 다) */
export function slidesToward(board: Board, from: number, to: number): boolean {
  const cell = board[from] ?? "";
  if (cell === "" || !aligned(from, to)) return false;
  const [fx, fy] = xyOf(from);
  const [tx, ty] = xyOf(to);
  const dx = Math.sign(tx - fx);
  const dy = Math.sign(ty - fy);
  return rays(cell[1] as Kind).some(([rx, ry]) => rx === dx && ry === dy);
}

/** `from`에서 (dx, dy) 쪽으로 처음 만나는 기물 칸(없으면 -1) */
function firstOnRay(board: Board, from: number, dx: number, dy: number) {
  const [x, y] = xyOf(from);
  for (let nx = x + dx, ny = y + dy; inBounds(nx, ny); nx += dx, ny += dy)
    if (board[indexOf(nx, ny)] !== "") return indexOf(nx, ny);
  return -1;
}

/**
 * 끌어들이기(Decoy, 킹이면 Attraction): 백이 잡히는 칸으로 기물을 내준다(그 칸에서 서로 잡고 되잡기를 끝까지 이어 간 값
 * `see`가 백에게 0보다 작다). 흑이 어느 기물로 그 칸을 잡아도, 백에게 그 칸에 끌려온 흑 기물을 포크·핀·스큐어·발견 공격으로
 * 노리는 다음 수가 있다(그 칸을 바로 다시 잡는 수는 치지 않는다). 내주는 수는 빈칸으로 가는 수만 본다. 흑 기물을 잡으며 내주면
 * 지키는 기물 없애기와 모양이 겹쳐, 한 판에 한 전술(docs/26 6절)을 지키려고 뺐다
 */
function decoyShapes(pos: Position, move: Move): TacticShape[] {
  if (pos.board[move.to] !== "" || see(pos.board, move) >= 0) return [];
  const to = move.to;
  const afterPos = applyMove(pos, move);
  const recaptures = legalMoves(afterPos).filter((r) => r.to === to);
  if (recaptures.length === 0) return [];
  const lured = recaptures.every((r) => {
    const next = applyMove(afterPos, r);
    return legalMoves(next).some(
      (f) =>
        f.to !== to &&
        basicShapes(next, f).some(
          (s) => s.targets.includes(to) || s.back === to,
        ),
    );
  });
  return lured ? [{ tactic: "decoy", by: to, targets: [to] }] : [];
}

/**
 * 엑스레이(X-ray, 사이에 낀 상대 기물 너머로 지키기): 백이 흑 기물(킹 말고)을 잡는다. 그 칸을 노리는 흑 기물 하나가 백 룩·비숍·퀸과
 * 그 칸 사이 한 줄에 끼어 있어, 그 흑 기물이 잡으러 나가면 길이 열려 백 기물이 다시 잡는다. 줄 너머 백 기물을 빼고 셈하면
 * 잡기 손익(`see`)이 0보다 작고, 넣고 셈하면 0 이상이다(엑스레이 지킴 덕에 잡을 수 있다)
 */
function xrayShapes(pos: Position, move: Move, after: Board): TacticShape[] {
  const to = move.to;
  if (!blackPiece(pos.board[to]) || move.promotion) return [];
  if (see(pos.board, move) < 0) return [];
  const behindLine: number[] = [];
  let guard = -1;
  after.forEach((cell, w) => {
    if (cell[0] !== "w" || w === to || !slidesToward(after, w, to)) return;
    const mid = between(w, to).filter((s) => after[s] !== "");
    if (mid.length !== 1) return;
    const b = mid[0] as number;
    if (!isBlack(after[b]) || !attacksFrom(after, b).includes(to)) return;
    behindLine.push(w);
    guard = b;
  });
  if (behindLine.length === 0) return [];
  const naive = pos.board.map((c, i) => (behindLine.includes(i) ? "" : c));
  if (see(naive, move) >= 0) return [];
  return [
    { tactic: "xray", by: behindLine[0] as number, targets: [to], guard },
  ];
}

/**
 * 갇힌 기물(Trapped piece, 「도망칠 칸이 없거나, 옮겨 가도 잡히지 않을 칸이 없는 기물」): 백이 잡지도 체크하지도 않는 수로
 * 흑 기물(퀸·룩·비숍·나이트)을 새로 노린다. 수 앞 판에서는 백이 그 기물을 잡아 이득을 볼 수 없었고, 수 뒤에는 볼 수 있다.
 * 그 기물은 갈 수 있는 칸이 있지만, 어느 칸으로 가도 백이 잡아 흑이 손해를 본다(그 칸에서 잡은 백 기물 값보다 백의 잡기 손익이 크다)
 */
function trappedShapes(
  pos: Position,
  move: Move,
  afterPos: Position,
): TacticShape[] {
  if (pos.board[move.to] !== "" || move.promotion) return [];
  if (inCheck(afterPos.board, "b")) return [];
  const after = afterPos.board;
  const asWhite = asTurn(afterPos, "w");
  const targets = attacksFrom(after, move.to).filter((t) => {
    const cell = after[t] ?? "";
    if (!blackPiece(cell) || cell[1] === "P") return false;
    if (bestCaptureSee(pos, t) > 0 || bestCaptureSee(asWhite, t) <= 0)
      return false;
    const escapes = legalMoves(afterPos).filter((r) => r.from === t);
    if (escapes.length === 0) return false;
    return escapes.every((r) => {
      const taken = after[r.to] ?? "";
      const back = taken === "" ? 0 : VALUE[taken[1] as Kind];
      return bestCaptureSee(asTurn(applyMove(afterPos, r), "w"), r.to) > back;
    });
  });
  return targets.length > 0
    ? [{ tactic: "trapped", by: move.to, targets }]
    : [];
}

/** 갇힌 기물이 갈 수 있는 칸(판정 `trappedShapes`가 본 칸) */
export function trappedEscapes(
  pos: Position,
  move: Move,
  at: number,
): number[] {
  return legalMoves(applyMove(pos, move))
    .filter((r) => r.from === at)
    .map((r) => r.to);
}

/**
 * 길 비우기(Clearance, 「다른 기물이 쓰도록 칸이나 줄에서 기물을 치운다」): 백 기물이 칸을 비운다. 흑이 어떻게 받아도, 같은
 * 다른 백 기물 하나가 그 빈칸으로 가거나 그 칸을 지나가는 수로 기물을 얻는다(잡기 손익이 0보다 큰 잡기, 메이트, 포크).
 * 수 앞 판에서는 그 칸에 백 기물이 있어 그 수를 둘 수 없었다
 */
function clearanceShapes(move: Move, afterPos: Position): TacticShape[] {
  const cleared = move.from;
  const replies = legalMoves(afterPos);
  if (replies.length === 0) return [];
  const uses = (f: Move) =>
    f.to === cleared || between(f.from, f.to).includes(cleared);
  const strong = (p: Position, f: Move) =>
    (blackPiece(p.board[f.to]) && see(p.board, f) > 0) ||
    isCheckmate(applyMove(p, f)) ||
    basicShapes(p, f).some((s) => s.tactic === "fork");
  let helpers = new Set(
    afterPos.board.flatMap((c, i) =>
      c[0] === "w" && i !== move.to ? [i] : [],
    ),
  );
  for (const r of replies) {
    const next = applyMove(afterPos, r);
    const ok = new Set(
      legalMoves(next)
        .filter((f) => helpers.has(f.from) && uses(f) && strong(next, f))
        .map((f) => f.from),
    );
    helpers = new Set([...helpers].filter((h) => ok.has(h)));
    if (helpers.size === 0) return [];
  }
  const helper = Math.min(...helpers);
  return [{ tactic: "clearance", by: helper, targets: [cleared], helper }];
}

/**
 * 겹쳐 노리기(Battery, 「같은 가로줄·세로줄·대각선에 선 기물 둘 이상」): 백이 잡지 않는 수로 룩·비숍·퀸 둘을 한 줄에 붙여 세운다
 * (사이에 기물이 없고 둘 다 그 줄 방향으로 다닌다). 앞 기물이 같은 줄의 흑 기물(킹 말고)을 노리는데, 뒤 기물까지 세면 잡기 손익이
 * 0보다 크고 뒤 기물을 빼면 0 이하다. 수 앞 판에서는 백이 그 기물을 잡아 이득을 볼 수 없었다
 */
function batteryShapes(pos: Position, move: Move, after: Board): TacticShape[] {
  if (pos.board[move.to] !== "" || move.promotion) return [];
  const mover = after[move.to] ?? "";
  const shapes: TacticShape[] = [];
  const pair = (front: number, rear: number, dx: number, dy: number) => {
    const t = firstOnRay(after, front, dx, dy);
    if (t < 0 || !blackPiece(after[t])) return;
    const take = { from: front, to: t };
    if (see(after, take) <= 0 || see(without(after, rear), take) > 0) return;
    if (bestCaptureSee(pos, t) > 0) return;
    shapes.push({ tactic: "battery", by: rear, helper: front, targets: [t] });
  };
  // 룩·비숍·퀸은 한 줄의 두 방향으로 다 다니므로, 짝이 될 백 기물이 옮긴 기물 쪽으로 다니면 그 줄 방향으로도 다닌다
  const partner = (at: number) =>
    at >= 0 && after[at]?.[0] === "w" && slidesToward(after, at, move.to);
  for (const [dx, dy] of rays(mover[1] as Kind)) {
    const ahead = firstOnRay(after, move.to, dx, dy);
    if (partner(ahead)) pair(ahead, move.to, dx, dy);
    const back = firstOnRay(after, move.to, -dx, -dy);
    if (partner(back)) pair(move.to, back, dx, dy);
  }
  return shapes;
}

/**
 * 데스페라도(Desperado, 「잡히게 놓였거나 갇힌 기물이 잡히기 전에 상대 기물을 잡아 손해를 조금이라도 메운다」): 흑이 잡아 이득을
 * 보는(흑의 잡기 손익이 0보다 큰) 백 기물(킹·폰 말고)이 흑 기물(킹 말고)을 잡는다. 그 기물은 잡지 않고 옮겨 갈 어느 칸에서도
 * 흑이 잡아 이득을 보고(어차피 잡힌다), 잡은 칸에서도 흑이 그 기물을 잡을 수 있다.
 * 자료가 말하는 흔한 장면대로 두 편 모두 잡힐 기물이 있는 판만 본다: 수 앞 판에서 백도 잡아 이득을 보는 흑 기물이 있다(잡힐 백
 * 기물만 있는 판은 과부하·지키는 기물 없애기 문제의 잡는 기물과 겹친다)
 */
function desperadoShapes(
  pos: Position,
  move: Move,
  afterPos: Position,
): TacticShape[] {
  const cell = pos.board[move.from] ?? "";
  if (cell[1] === "K" || cell[1] === "P") return [];
  if (!blackPiece(pos.board[move.to])) return [];
  if (bestCaptureSee(asTurn(pos, "b"), move.from) <= 0) return [];
  const blackEnPrise = pos.board.some(
    (c, at) => blackPiece(c) && bestCaptureSee(pos, at) > 0,
  );
  if (!blackEnPrise) return [];
  // 어차피 잡힌다: 그 기물이 잡지 않고 옮겨 갈 칸은 모두 흑이 잡아 이득을 본다
  const flees = legalMoves(pos).filter(
    (m) => m.from === move.from && pos.board[m.to] === "",
  );
  const safe = flees.some((m) => bestCaptureSee(applyMove(pos, m), m.to) <= 0);
  if (safe) return [];
  if (!legalMoves(afterPos).some((r) => r.to === move.to)) return [];
  return [{ tactic: "desperado", by: move.to, targets: [move.to] }];
}

/**
 * 옮긴 기물이 비킨 칸으로 길이 열려 다른 백 룩·비숍·퀸이 새로 노리게 된 흑 기물(킹·폰 포함) 칸들.
 * 발견 공격 판정(`tacticsOf`의 discovered)은 옮긴 기물도 무언가를 노려야 하지만, 이것은 열린 길만 본다.
 * 전술 더하기 문제는 이득이 열린 길에서 나오지 않게 이것이 비어야 한다
 */
export function openedLines(pos: Position, move: Move): number[] {
  const after = applyMove(pos, move).board;
  const out = new Set<number>();
  after.forEach((cell, at) => {
    if (at === move.to || cell[0] !== "w" || rays(cell[1] as Kind).length === 0)
      return;
    const before = attacksFrom(pos.board, at);
    for (const t of attacksFrom(after, at))
      if (
        isBlack(after[t]) &&
        !before.includes(t) &&
        between(at, t).includes(move.from)
      )
        out.add(t);
  });
  return [...out];
}

/** 이 수로 흑 킹을 체크하는 백 기물 칸들(둘이면 이중 체크) */
export function checkersAfter(pos: Position, move: Move): number[] {
  const board = applyMove(pos, move).board;
  const king = board.indexOf("bK");
  return board.flatMap((cell, at) =>
    cell[0] === "w" && attacksFrom(board, at).includes(king) ? [at] : [],
  );
}

/** 백이 이 수를 두면 생기는 전술들 */
export function tacticsOf(pos: Position, move: Move): TacticShape[] {
  const afterPos = applyMove(pos, move);
  const after = afterPos.board;
  return [
    ...underminingShapes(pos, move, after),
    ...overloadShapes(pos, move, after),
    ...interferenceShapes(pos, move, after),
    ...intermezzoShapes(pos, move),
    ...decoyShapes(pos, move),
    ...xrayShapes(pos, move, after),
    ...trappedShapes(pos, move, afterPos),
    ...clearanceShapes(move, afterPos),
    ...batteryShapes(pos, move, after),
    ...desperadoShapes(pos, move, afterPos),
    ...basicShapes(pos, move),
  ];
}

/** 한 전술의 모양만 본다(문제 고르기 도구가 많은 수를 빨리 거르는 데 쓴다. 결과는 `tacticsOf`에서 그 전술만 고른 것과 같다) */
export function shapesOf(
  tactic: Tactic,
  pos: Position,
  move: Move,
): TacticShape[] {
  const afterPos = applyMove(pos, move);
  switch (tactic) {
    case "decoy":
      return decoyShapes(pos, move);
    case "xray":
      return xrayShapes(pos, move, afterPos.board);
    case "trapped":
      return trappedShapes(pos, move, afterPos);
    case "clearance":
      return clearanceShapes(move, afterPos);
    case "battery":
      return batteryShapes(pos, move, afterPos.board);
    case "desperado":
      return desperadoShapes(pos, move, afterPos);
    case "undermining":
      return underminingShapes(pos, move, afterPos.board);
    case "overload":
      return overloadShapes(pos, move, afterPos.board);
    case "interference":
      return interferenceShapes(pos, move, afterPos.board);
    case "intermezzo":
      return intermezzoShapes(pos, move);
    default:
      return basicShapes(pos, move).filter((s) => s.tactic === tactic);
  }
}

/**
 * 백이 이 수를 두면 생기는 기본 전술 넷(포크·핀·스큐어·발견 공격). 노리는 대상은 늘 흑 기물로 센다(백 수만 본다). 문제 판의
 * 첫 수뿐 아니라, 끌어들이기·길 비우기가 흑이 받은 뒤 백의 다음 수를 볼 때도 같은 판정을 쓴다. 돌려주는 차례는 포크 → 핀·스큐어
 * (옮긴 기물이 노리는 칸 차례) → 발견 공격(길이 열린 기물 칸 차례)이다. `tacticsOf`는 전술 더하기 판정 열 다음에 이것을 붙인다
 */
function basicShapes(pos: Position, move: Move): TacticShape[] {
  const after = applyMove(pos, move).board;
  const to = move.to;
  const mover = after[to] ?? "";
  const shapes: TacticShape[] = [];

  // 포크: 옮긴 기물 하나가 킹, 더 비싼 기물, 지키는 이 없는 기물 가운데 둘 이상을 함께 노린다.
  const forked = attacksFrom(after, to).filter((t) => {
    const cell = after[t] ?? "";
    if (!isBlack(cell) || cell[1] === "P") return false;
    return (
      cell[1] === "K" || worth(cell) > worth(mover) || !attacked(after, t, "b")
    );
  });
  if (forked.length >= 2)
    shapes.push({ tactic: "fork", by: to, targets: forked });

  // 핀·스큐어: 옮긴 미끄러지는 기물이 노리는 흑 기물 뒤에 다른 흑 기물이 있다.
  if (rays(mover[1] as Kind).length > 0)
    for (const t of attacksFrom(after, to)) {
      const front = after[t] ?? "";
      if (!isBlack(front)) continue;
      const back = behind(after, to, t);
      if (back === null) continue;
      const rear = after[back] ?? "";
      if (!isBlack(rear) || rear[1] === "P") continue;
      if (front[1] !== "K" && worth(rear) > worth(front))
        shapes.push({ tactic: "pin", by: to, targets: [t], back });
      if ((front[1] === "K" || front[1] === "Q") && worth(front) > worth(rear))
        shapes.push({ tactic: "skewer", by: to, targets: [t], back });
    }

  // 발견 공격: 옮긴 기물이 비켜서 다른 백 기물이 킹·퀸·룩을 새로 노리고, 옮긴 기물도 무언가를 노린다.
  const moverHits = attacksFrom(after, to).filter((t) => {
    const cell = after[t] ?? "";
    return isBlack(cell) && cell[1] !== "P";
  });
  if (moverHits.length > 0)
    after.forEach((cell, at) => {
      if (at === to || cell[0] !== "w" || rays(cell[1] as Kind).length === 0)
        return;
      const before = attacksFrom(pos.board, at);
      const opened = attacksFrom(after, at).filter((t) => {
        const target = after[t] ?? "";
        return (
          isBlack(target) &&
          "KQR".includes(target[1] ?? "") &&
          !before.includes(t)
        );
      });
      if (opened.length > 0)
        shapes.push({ tactic: "discovered", by: at, targets: opened });
    });
  return shapes;
}

/** "룩(h8)"처럼 기물 이름과 칸 */
function named(board: Board, at: number): string {
  return `${KIND_NAMES[(board[at] as string)[1] as Kind]}(${squareName(at)})`;
}

/** 끝 글자에 받침이 있나(을/를, 이/가를 고른다) */
function hasBatchim(word: string): boolean {
  const code = (word.at(-1) ?? "").charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}
const objOf = (board: Board, at: number) => {
  const word = KIND_NAMES[(board[at] as string)[1] as Kind];
  return `${named(board, at)}${hasBatchim(word) ? "을" : "를"}`;
};
const subjOf = (board: Board, at: number) => {
  const word = KIND_NAMES[(board[at] as string)[1] as Kind];
  return `${named(board, at)}${hasBatchim(word) ? "이" : "가"}`;
};

/**
 * 문제의 주된 수순 첫 두 수(기보): 정답 뒤 흑의 가장 좋은 받기와 그 뒤 전술이 말하는 백의 수. 기물 값만 센 탐색으로 고른 것
 * (`tactic-gain.ts` `tacticLine`)을 문제 자료에 적어 두고, 시험이 그 탐색과 같은지 본다(화면에서 탐색을 다시 돌리지 않는다).
 * 셋째 칸 "every"는 흑의 모든 받기가 같은 값이라는 뜻이고(해설이 「흑이 어떻게 받아도 백이 얻는 것은 같아요」라고 말한다), "some"은
 * 흑의 가장 좋은 받기가 여럿이라 그 가운데 하나를 든다는 뜻이다
 */
export type MainLine =
  | readonly [reply: string, follow: string]
  | readonly [reply: string, follow: string, ties: "every" | "some"];

/**
 * 주된 수순을 한 줄로: 「흑이 ○로 받으면 △: (비운 칸을 지나) 흑 □를 잡아요.」 백의 수가 잡는 수면 잡는 기물, 포크면 함께 노리는
 * 기물, 메이트면 메이트를 말한다. `cleared`는 길 비우기가 비운 칸(그 밖은 null)
 */
function mainLineText(
  afterPos: Position,
  line: MainLine,
  cleared: number | null,
  solved: { at: number; name: string } | null = null,
): string | null {
  const reply = sanToMove(afterPos, line[0]);
  if (!reply) return null;
  const next = applyMove(afterPos, reply);
  const f = sanToMove(next, line[1]);
  if (!f) return null;
  const sq = cleared === null ? "" : squareName(cleared);
  const via =
    cleared === null
      ? ""
      : f.to === cleared
        ? `비운 ${ro(sq)} 가서 `
        : `비운 ${obj(sq)} 지나 `;
  const fork = basicShapes(next, f).find((s) => s.tactic === "fork");
  const forked = applyMove(next, f).board;
  const what = blackPiece(next.board[f.to])
    ? `흑 ${obj(named(next.board, f.to))} 잡아요.`
    : isCheckmate(applyMove(next, f))
      ? "메이트해요."
      : fork
        ? `흑 ${obj(fork.targets.map((t) => named(forked, t)).join("·"))} 함께 노려요(포크).`
        : null;
  const blackMover = named(afterPos.board, reply.from);
  const whiteMover = named(next.board, f.from);
  // 정답으로 잡은 칸을 흑이 되잡지 않으면 백은 잡은 기물을 그대로 가진다(그다음 백의 수가 잡는 수가 아니어도 된다)
  if (!what && solved && reply.to !== solved.at)
    return `흑이 가장 좋게 받아 ${obj(blackMover)} ${ro(squareName(reply.to))} 옮겨도(${line[0]}), 되잡지 않았으니 백은 잡은 흑 ${obj(solved.name)} 그대로 가져요. 그다음 ${ro(line[1])} 백 ${obj(whiteMover)} 옮겨요.`;
  if (!what) return null;
  // 흑의 받기가 잡는 수면 무엇을 잡았는지 말한다(「퀸(b8)으로 룩(c8)을 잡아도」). 흑의 모든 받기가 같은 값이면 「가장 좋게」라고
  // 하지 않고 「어떻게 받아도」라고 한 뒤 그 가운데 하나를 든다
  const every = line[2] === "every";
  const some = line[2] === "some";
  // 흑이 둘 수 있는 수가 하나뿐이면 그렇게 말한다
  const only = legalMoves(afterPos).length === 1;
  const taken = afterPos.board[reply.to] ?? "";
  const ending =
    every || some || only ? ["잡으면", "옮기면"] : ["잡아도", "옮겨도"];
  const replyText =
    taken[0] === "w"
      ? `${ro(blackMover)} 백 ${obj(named(afterPos.board, reply.to))} ${ending[0]}`
      : `${obj(blackMover)} ${ro(squareName(reply.to))} ${ending[1]}`;
  // 정답으로 잡은 칸을 흑이 되잡지 않는 받기면 그 뜻(백이 잡은 기물을 그대로 가짐)을 말한다. 가장 좋은 받기가 하나뿐인데 되잡기가
  // 둘 수 있는 수였다면 되잡기는 흑에게 더 나쁜 수다(같은 값이면 `tacticLine`이 되잡기를 고르거나 「여럿」으로 적는다). 예전에는
  // overload-4 Bxd5 뒤 Kh6을 까닭 없이 「가장 좋게 받아」로만 보였다(2026-12-13 HQ 리뷰)
  const kept = solved && reply.to !== solved.at ? solved : null;
  const recapture = kept && legalMoves(afterPos).some((m) => m.to === kept.at);
  const lead = only
    ? "흑이 둘 수 있는 수는 하나뿐이에요."
    : every
      ? "흑이 어떻게 받아도 백이 얻는 것은 같아요. 예를 들어"
      : some
        ? "흑의 가장 좋은 받기는 여럿이에요. 그 가운데"
        : kept && recapture
          ? `흑은 ${squareName(kept.at)}에서 되잡으면 더 잃어요. 가장 좋게 받아`
          : "흑이 가장 좋게 받아";
  const keep = kept ? `백은 잡은 흑 ${obj(kept.name)} 그대로 가진 채 ` : "";
  return `${lead} ${replyText}(${line[0]}), ${keep}${ro(line[1])} 백 ${subj(whiteMover)} ${via}${what}`;
}

/**
 * 전술을 말로 풀어 준다: 무엇이 무엇을 노리고, 흑이 왜 다 지킬 수 없나. `line`은 문제 자료에 적은 주된 수순이고, 있으면 해설
 * 마지막 줄에 그 수순을 한 줄로 더한다(`mainLineText`, 길 비우기는 비운 칸을 지나는지까지)
 */
export function explainTactic(
  pos: Position,
  move: Move,
  tactic: Tactic,
  line?: MainLine,
): string[] {
  const text = shapeText(pos, move, tactic);
  const example = line
    ? mainLineText(
        applyMove(pos, move),
        line,
        tactic === "clearance" ? move.from : null,
        pos.board[move.to]?.[0] === "b"
          ? { at: move.to, name: named(pos.board, move.to) }
          : null,
      )
    : null;
  return example && text.length > 1 ? [...text, example] : text;
}

/** 전술 모양을 말로(무엇이 무엇을 노리고 흑이 왜 다 지킬 수 없나). 주된 수순 줄은 `explainTactic`이 붙인다 */
function shapeText(pos: Position, move: Move, tactic: Tactic): string[] {
  const after = applyMove(pos, move).board;
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  const san = moveToSan(pos, move);
  const mover = KIND_NAMES[(after[move.to] as string)[1] as Kind];
  const head = `${mover}${hasBatchim(mover) ? "을" : "를"} ${ro(squareName(move.to))}(${san})`;
  if (!shape) return [head];
  const targets = shape.targets.map((t) => named(after, t)).join("·");
  switch (tactic) {
    case "fork":
      return [
        `${head}: ${targets}${hasBatchim(KIND_NAMES[(after[shape.targets.at(-1) as number] as string)[1] as Kind]) ? "을" : "를"} 함께 노려요(포크).`,
        "흑은 한 번에 하나만 지킬 수 있어 다른 하나를 잃어요.",
      ];
    case "pin":
      return [
        `${head}: ${objOf(after, shape.targets[0] as number)} 노려요. 뒤에 ${subjOf(after, shape.back as number)} 있어 비킬 수 없어요(핀).`,
        after[shape.back as number] !== "bK"
          ? "앞 기물이 비키면 뒤의 값이 더 높은 기물을 잡아요."
          : legalMoves(applyMove(pos, move)).some(
                (r) => r.from === shape.targets[0],
              )
            ? "뒤에 킹이 있으면 앞 기물은 그 줄을 벗어날 수 없어요. 줄을 따라 옮겨도 백이 그 칸에서 잡아요."
            : "뒤에 킹이 있으면 앞 기물은 그 줄 위로만 갈 수 있는데, 갈 칸이 없어 아예 움직일 수 없어요. 묶인 채로 잡혀요.",
      ];
    case "skewer":
      return [
        `${head}: ${objOf(after, shape.targets[0] as number)} 노려요. 비키면 뒤의 ${objOf(after, shape.back as number)} 잡아요(스큐어).`,
        // 앞이 킹이면 피하는 까닭은 값이 아니라 체크다(킹은 묶음 소개의 값 차례에 없다, 2026-12-13 독자 점검)
        after[shape.targets[0] as number] === "bK"
          ? "앞 기물이 킹이라 체크예요. 킹은 피할 수밖에 없어요."
          : "핀과 반대로 앞에 값이 더 높은 기물이 있어, 피할 수밖에 없어요.",
      ];
    case "discovered":
      return [
        `${head}: 길이 열려 ${subjOf(after, shape.by)} ${targets}${hasBatchim(KIND_NAMES[(after[shape.targets.at(-1) as number] as string)[1] as Kind]) ? "을" : "를"} 노려요(발견 공격).`,
        `옮긴 ${mover}도 흑 ${obj(
          attacksFrom(after, move.to)
            .filter((t) => isBlack(after[t]) && after[t]?.[1] !== "P")
            .map((t) => named(after, t))
            .join("·"),
        )} 노려, 흑은 두 노림을 한 번에 막지 못해요.`,
      ];
    case "undermining": {
      const guarded = named(pos.board, shape.targets[0] as number);
      return [
        `${head}: ${obj(guarded)} 지키던 흑 ${obj(named(pos.board, shape.guard as number))} 잡아요(지키는 기물 없애기).`,
        `이제 ${topic(guarded)} 지키는 흑 기물이 없는데, 백이 노리고 있어요.`,
      ];
    }
    case "overload": {
      const guard = named(pos.board, shape.guard as number);
      const taken = named(pos.board, move.to);
      const other = named(pos.board, shape.targets[1] as number);
      return [
        `${head}: 잡은 흑 ${wa(taken)} ${other}, 두 기물을 흑 ${subj(guard)} 혼자서 지키고 있었어요(과부하).`,
        `${subj(guard)} ${ro(squareName(move.to))} 되잡으러 가면 ${topic(other)} 지키는 흑 기물 없이 백에게 노려져요.`,
      ];
    }
    case "interference": {
      const guarded = named(pos.board, shape.targets[0] as number);
      return [
        `${head}: 흑 ${wa(named(pos.board, shape.guard as number))} ${guarded} 사이에 끼어들어, 지키던 줄을 끊어요(사이에 끼우기).`,
        `이제 ${topic(guarded)} 지키는 흑 기물이 없는데, 백이 노리고 있어요.`,
      ];
    }
    case "intermezzo": {
      // 남겨 둔 기물이 여럿이면 모두 말한다(주된 수순이 그 가운데 어느 것을 잡아도 해설과 맞게)
      const left = shape.targets.map((t) => named(pos.board, t)).join("·");
      const checker = named(pos.board, move.from);
      return [
        `${head}: 지금 잡으면 이득인 흑 ${obj(left)} 바로 잡지 않고 체크부터 해요(중간 수).`,
        ...(intermezzoWhy(pos, move)
          ? [
              `체크하는 백 ${topic(checker)} 지금 흑에게 노려져 있어, 그대로 두고 다른 수를 두면 잃어요. 그래서 먼저 체크하며 피해요.`,
            ]
          : []),
        `흑이 체크를 어떻게 풀어도 ${topic(left)} 그 자리에 남아 백이 잡을 수 있어요.`,
      ];
    }
    case "decoy": {
      const at = squareName(move.to);
      const afterPos = applyMove(pos, move);
      const follow = legalMoves(afterPos)
        .filter((r) => r.to === move.to)
        .map((r) => {
          const next = applyMove(afterPos, r);
          const f = legalMoves(next).find(
            (x) =>
              x.to !== move.to &&
              basicShapes(next, x).some(
                (s) => s.targets.includes(move.to) || s.back === move.to,
              ),
          );
          return f
            ? `${moveToSan(afterPos, r)} 뒤에는 ${ro(moveToSan(next, f))} 그 기물을 노려요.`
            : `${moveToSan(afterPos, r)} 뒤에 노리는 수가 없어요.`;
        });
      return [
        `${head}: 흑이 잡을 수 있는 ${ro(at)} 내 기물을 내줘요(끌어들이기).`,
        `흑이 ${at}에서 잡으면 그 칸에 끌려온 흑 기물을 다음 수로 노려요. ${follow.join(" ")}`,
      ];
    }
    case "xray": {
      const guard = named(pos.board, shape.guard as number);
      const behindPiece = named(pos.board, shape.by);
      const at = squareName(move.to);
      return [
        `${head}: 흑 ${subj(guard)} ${obj(at)} 지키지만, 그 뒤 같은 줄에 백 ${subj(behindPiece)} 있어요(엑스레이).`,
        `흑 ${subj(guard)} ${at}에서 잡으면 길이 열려 백 ${subj(behindPiece)} 다시 잡아요.`,
      ];
    }
    case "trapped": {
      const t = shape.targets[0] as number;
      const piece = named(after, t);
      const escapes = trappedEscapes(pos, move, t);
      const list = escapes.map(squareName).join("·");
      return [
        `${head}: 흑 ${obj(piece)} 노려요. 피할 곳이 없는 기물이에요(갇힌 기물).`,
        escapes.length === 1
          ? `${subj(piece)} 갈 수 있는 칸은 ${list} 하나뿐이고 그 칸도 백이 노려서, 그대로 있어도 그 칸으로 옮겨도 잡혀요.`
          : `${subj(piece)} 갈 수 있는 칸 ${topic(list)} 모두 백이 노리는 칸이라, 그대로 있어도 어디로 옮겨도 잡혀요.`,
      ];
    }
    case "clearance": {
      const helperAt = shape.helper as number;
      const helper = named(pos.board, helperAt);
      const cleared = squareName(move.from);
      const checking = inCheck(applyMove(pos, move).board, "b");
      return [
        `${head}: ${checking ? "체크하며 " : ""}${obj(cleared)} 비워요(길 비우기).`,
        `흑이 ${checking ? "체크를 어떻게 풀어도" : "어떻게 두어도"} 백 ${subj(helper)} 비운 ${obj(cleared)} 써서 기물을 얻어요.`,
      ];
    }
    case "battery": {
      const front = named(after, shape.helper as number);
      const rear = named(after, shape.by);
      const t = named(after, shape.targets[0] as number);
      return [
        `${head}: 백 ${wa(front)} ${subj(rear)} 한 줄로 겹쳐 흑 ${obj(t)} 노려요(겹쳐 노리기).`,
        `${subj(front)} ${obj(t)} 잡고 되잡혀도 뒤에 선 ${subj(rear)} 다시 잡아, 백이 이득을 봐요.`,
      ];
    }
    case "desperado": {
      const piece = named(pos.board, move.from);
      const taken = named(pos.board, move.to);
      return [
        `${head}: 흑에게 잡힐 백 ${ro(piece)} 흑 ${obj(taken)} 먼저 잡아요(데스페라도).`,
        `${topic(piece)} ${squareName(move.to)}에서도 잡힐 수 있지만, 그냥 잡히는 대신 ${obj(taken)} 얻어요.`,
      ];
    }
  }
}
