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
  /**
   * 체크가 아닌 끌어들이기: 흑이 내준 기물을 잡지 않으면 백이 메이트하는 그물을 이루는 기물 칸들(정답 뒤 판 기준, `mateNet`).
   * 깔끔한 판 기준이 이 기물들을 전술과 상관있는 기물로 센다(2026-12-16 HQ 정함)
   */
  net?: number[];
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
 * 중간 수에서 체크하지 않고 바로 잡으면 체크할 기물을 어떻게 잃는가. 남겨 둔 기물 가운데 가장 비싼 것을 바로 잡은 판에서 찾는다:
 * 남겨 둔 다른 기물이 그 기물을 잡고 빠져나가거나(백이 되잡지 못함), 흑이 체크하며 그 기물을 함께 노려 다음에 잡는다(체크부터
 * 하면 같은 체크가 그 기물을 함께 노리지 못할 때만). 없으면 null.
 * 체크한 기물이 끝내 잡히거나 처음에 노려지지 않아 `intermezzoWhy`로 까닭을 말할 수 없는 문제의 해설이 쓴다(2026-12-28 HQ 리뷰)
 */
export function hastyLoss(
  pos: Position,
  move: Move,
): { take: Move; reply: Move; check: boolean } | null {
  const targets = intermezzoShapes(pos, move)[0]?.targets ?? [];
  const worth = (m: Move) => VALUE[(pos.board[m.to] as string)[1] as Kind];
  const take = legalMoves(pos)
    .filter((m) => targets.includes(m.to) && see(pos.board, m) > 0)
    .reduce<Move | null>((a, b) => (a && worth(a) >= worth(b) ? a : b), null);
  if (!take || take.from === move.from) return null;
  const next = applyMove(pos, take);
  const replies = legalMoves(next).filter(
    (r) => !attacked(applyMove(next, r).board, r.to, "w"),
  );
  const flees = replies.find(
    (r) => r.to === move.from && targets.includes(r.from),
  );
  if (flees) return { take, reply: flees, check: false };
  const forks = replies.find(
    (r) => checksWhileHitting(next, r, move.from) && !stillForked(r),
  );
  return forks ? { take, reply: forks, check: true } : null;

  /** 체크부터 하고 흑이 받은 뒤 같은 기물을 잡아도, 같은 칸으로 가는 체크가 옮겨 간 기물을 여전히 함께 노리는 갈래가 있나 */
  function stillForked(fork: Move): boolean {
    const checked = applyMove(pos, move);
    return legalMoves(checked).some((d) => {
      const answered = applyMove(checked, d);
      const later = legalMoves(answered).find(
        (m) => m.from === take?.from && m.to === take.to,
      );
      if (!later) return false;
      const taken = applyMove(answered, later);
      return legalMoves(taken).some(
        (r) => r.to === fork.to && checksWhileHitting(taken, r, move.to),
      );
    });
  }
}

/** 흑이 `r`로 옮긴 기물이 체크하며 그 칸의 백 기물을 바로 노리고, 백이 체크를 어떻게 풀어도 흑이 그 기물을 잡아 이득을 보나 */
function checksWhileHitting(p: Position, r: Move, at: number): boolean {
  const forked = applyMove(p, r);
  const escapes = legalMoves(forked);
  return (
    inCheck(forked.board, "w") &&
    attacksFrom(forked.board, r.to).includes(at) &&
    escapes.length > 0 &&
    escapes.every((w) => bestCaptureSee(applyMove(forked, w), at) > 0)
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
  // 판정은 받기마다 그런 수가 하나 있는지만 본다(찾으면 멈춘다)
  const lured = recaptures.every((r) => {
    const next = applyMove(afterPos, r);
    return legalMoves(next).some((f) => lureTargets(next, f, to).length > 0);
  });
  if (!lured) return [];
  // 체크가 아니면 흑이 잡지 않을 때 무엇을 잃는지가 전술의 한 부분이다(내주지 않으면 메이트당하는 그물)
  const net = inCheck(afterPos.board, "b") ? [] : mateNet(afterPos);
  return [
    {
      tactic: "decoy",
      by: to,
      targets: [to],
      ...(net.length > 0 ? { net } : {}),
    },
  ];
}

/**
 * 메이트 그물(2026-12-16 HQ 정함): 흑이 한 수 쉬었다고 본 판(`after`는 흑 차례 판)에서 백이 한 수로 메이트하는 수마다, 메이트하는
 * 기물과 흑 킹 이웃 칸을 막는 흑 기물, 흑 킹 이웃 빈칸(메이트한 기물이 선 칸 포함)을 노리는 백 기물의 칸들(`after` 기준, 메이트한
 * 기물은 옮기기 전 칸). 메이트하는 수가 없으면 빈 목록
 */
export function mateNet(after: Position): number[] {
  const asWhite: Position = { ...after, turn: "w", ep: null };
  const out = new Set<number>();
  for (const f of legalMoves(asWhite)) {
    const n = applyMove(asWhite, f);
    if (!inCheck(n.board, "b") || legalMoves(n).length > 0) continue;
    out.add(f.from);
    const king = n.board.indexOf("bK");
    const [kx, ky] = xyOf(king);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        if ((dx === 0 && dy === 0) || !inBounds(kx + dx, ky + dy)) continue;
        const s = indexOf(kx + dx, ky + dy);
        if (isBlack(n.board[s])) {
          out.add(s);
          continue;
        }
        n.board.forEach((c, w) => {
          if (c[0] === "w" && w !== s && attacksFrom(n.board, w).includes(s))
            out.add(w === f.to ? f.from : w);
        });
      }
  }
  return [...out];
}

/**
 * 끌어들이기에서 흑이 `bait` 칸으로 끌려온 판(`next`, 백 차례)의 백 다음 수 가운데, 그 칸에 끌려온 흑 기물을 포크·핀·스큐어·발견
 * 공격으로 노리는 수. 그 칸을 바로 다시 잡는 수는 치지 않는다(서로 잡고 되잡기일 뿐 끌어들인 칸에서 노리는 것이 아니다). 판정
 * (`decoyShapes`), 해설, 주된 수순 기준(`tactic-gain.ts` `lineTells`)이 함께 쓴다
 */
export function lureFollows(next: Position, bait: number): Move[] {
  return legalMoves(next).filter((f) => lureTargets(next, f, bait).length > 0);
}

/**
 * 끌어들이기의 다음 수 `f`가 노리는 흑 기물 칸들: `bait`에 끌려온 기물을 노리는 포크·핀·스큐어·발견 공격 모양의 대상과 줄 뒤
 * 기물(`f` 뒤 판 기준). 그 칸을 바로 다시 잡는 수이거나 그런 모양이 없으면 빈 목록
 */
export function lureTargets(next: Position, f: Move, bait: number): number[] {
  if (f.to === bait) return [];
  const shapes = basicShapes(next, f).filter(
    (s) => s.targets.includes(bait) || s.back === bait,
  );
  return [
    ...new Set(
      shapes.flatMap((s) =>
        s.back === undefined ? s.targets : [...s.targets, s.back],
      ),
    ),
  ];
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
  // 줄마다 [줄 너머 백 기물, 그 사이에 낀 흑 기물]. 모양의 `by`·`guard`는 같은 줄의 짝이다
  const lines: [number, number][] = [];
  after.forEach((cell, w) => {
    if (cell[0] !== "w" || w === to || !slidesToward(after, w, to)) return;
    const mid = between(w, to).filter((s) => after[s] !== "");
    if (mid.length !== 1) return;
    const b = mid[0] as number;
    if (!isBlack(after[b]) || !attacksFrom(after, b).includes(to)) return;
    lines.push([w, b]);
  });
  const first = lines[0];
  if (!first) return [];
  const behind = lines.map(([w]) => w);
  const naive = pos.board.map((c, i) => (behind.includes(i) ? "" : c));
  if (see(naive, move) >= 0) return [];
  return [{ tactic: "xray", by: first[0], targets: [to], guard: first[1] }];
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

/**
 * 해설 첫머리 「○를 △로(수)」의 ○: 옮기는 기물 이름. 같은 편 같은 종류 기물(폰 말고)이 판에 하나 더 있으면 어느 기물인지 출발 칸을
 * 붙인다(「나이트(c1)」). 폰은 다른 폰이 그 칸을 잡을 수 있을 때만 붙인다. 수 표기는 묶인 기물을 빼고 갈리므로 출발 칸을 적지 않아,
 * 판을 보는 사람은 둘 가운데 어느 것인지 알 수 없었다(2026-12-14 interference-3 Ne2+, c1·g1 나이트)
 */
export function moverName(pos: Position, move: Move): string {
  const cell = pos.board[move.from] as string;
  const name = KIND_NAMES[cell[1] as Kind];
  // 폰 말고는 판에 같은 종류가 하나 더 있기만 해도 붙인다. 그 칸에 못 가는 기물이어도, 해설 뒤에서 「백 룩(h3)」처럼 다른 룩이
  // 나오면 어느 룩이었는지 다시 찾게 된다(2026-12-14 독자 점검 둘째, pin-4·overload-1)
  const twin = pos.board.some(
    (c, at) =>
      at !== move.from &&
      c === cell &&
      (cell[1] !== "P" ||
        (pos.board[move.to] !== "" &&
          attacksFrom(pos.board, at).includes(move.to))),
  );
  return twin ? `${name}(${squareName(move.from)})` : name;
}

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
 * 주된 수순을 더 풀어 주는 자료. 기물 값만 센 탐색으로 고른 것을 문제 자료에 적어 두고(`tactic-gain.ts` `lineMore`), 시험이 그
 * 탐색과 같은지 본다(화면에서 탐색을 다시 돌리지 않는다).
 * - regain: 주된 수순(흑 받기, 백 수) 뒤 흑의 가장 좋은 수가 백 기물을 잡는 수이면 그 수와, 그 뒤 백이 잡는 수(있으면. 백의 체크에
 *   흑의 수가 하나뿐이면 그 체크·받기·잡기 셋). 해설이 백이 잡은 데서 멈추면 흑이 되찾는 것이 빠져 이득이 커 보이고, 흑의 받기가
 *   왜 가장 좋은지도 안 보인다(2026-12-14 처음 보는 독자 점검: interference-1 Rxf3 뒤 Bxb6, clearance-6·8 포크한 기물을 퀸이
 *   잡으면 되잡기)
 *   흑이 체크하며 잡은 기물을 백이 잡고 흑이 되잡아 같은 종류끼리 바꾸면 그 둘까지 잇는다(interference-7 Qxg4+ Qxg4+ Kxg4)
 * - promote: `regain` 뒤 흑이 막지 못하는 백 폰의 승급(백 폰의 수들, 사이 흑의 수는 무엇이든). 탐색 값이 승급까지 센 값이라
 *   해설이 말하지 않으면 셈이 모자랐다(skewer-6 Kxg8 뒤 c7·c8=Q, 2026-12-14 독자 점검)
 * - others: 흑의 가장 좋은 받기가 하나뿐이고 그 받기가 더 비싼 기물을 내주는 잡기이거나 그 뒤 흑이 기물을 되찾을 때(`regain`),
 *   다른 받기마다 백의 가장 좋은 수("#"은 백이 메이트할 수 있음). 해설이 받기마다 흑이 무엇을 잃는지 말한다. 되찾는 받기는 왜
 *   그 받기인지 다른 받기와 견주어야 보인다(skewer-1 Kd7은 e8을 되잡을 수 있고, Kc7은 못 되잡고 Ke7은 메이트당함). 끌어들이기는
 *   흑이 내준 기물을 잡지 않으면 어떻게 되는지가 전술의 한 부분이라 늘 든다
 * - retake: 흑이 정답 칸을 되잡지 않는 받기가 하나뿐인 가장 좋은 받기일 때, 되잡으면 어떻게 되는지(되잡기, 백·흑·백의 가장 좋은 수).
 *   기물 점수로 세면 되잡기가 나아 보여, 까닭 없이 「되잡으면 더 잃어요」만으로는 반대로 읽혔다(overload-4 Rxd5 Qxb7+ Kh6 Qxd5)
 * - block: 사이에 끼우기에서 줄을 지키던 흑 기물이 끼어든 백 기물을 잡으면 어떻게 되는지(그 잡기, 백의 가장 좋은 잡기, 셈이 거기서
 *   끝나지 않거나 흑의 다음 가장 좋은 수가 또 잡는 수면 흑·백의 가장 좋은 수 둘 더). 주된 수순이나 `others`가 이미 말하면 없다. 끼어든 기물을 그냥 잡으면 되지 않느냐는
 *   물음에 답한다(2026-12-30 HQ 리뷰)
 * - guard: 주된 수순 끝에 백이 잡은 기물을 흑이 잡을 수 있지만 그러면 더 잃을 때(탐색 값이 더 나쁨), 흑의 그 잡기와 백의 되잡기.
 *   해설이 왜 흑이 그 기물을 잡지 않는지 말한다(overload-4 Kh6 Bxb7 뒤 Rxb7은 Qxb7)
 * - close: 흑의 가장 좋은 받기가 하나뿐이지만 다음 받기와 기물 셈 차가 폰 하나보다 작다. 기물 점수(폰 1·나이트 3·비숍 3·룩 5·
 *   퀸 9)로는 같을 수 있어, 해설이 「가장 좋게 받아」라고 단정하지 않고 다른 받기 줄도 「더 잃어요」 대신 「어떻게 받아도 ○점 이상
 *   잃어요」로 맺는다. 학습 글에 엔진 안의 점수(나이트 320·비숍 330)는 쓰지 않는다(2026-12-14 HQ 리뷰)
 */
export interface LineMore {
  readonly regain?: readonly string[];
  readonly promote?: readonly string[];
  readonly others?: readonly (readonly [reply: string, follow: string])[];
  readonly close?: true;
  readonly retake?: readonly string[];
  readonly block?: readonly string[];
  readonly guard?: readonly [take: string, back: string];
}

/**
 * 주된 수순을 한 줄로: 「흑이 ○로 받으면 △: (비운 칸을 지나) 흑 □를 잡아요.」 백의 수가 잡는 수면 잡는 기물, 포크면 함께 노리는
 * 기물, 메이트면 메이트를 말한다. `cleared`는 길 비우기가 비운 칸(그 밖은 null)
 */
function mainLineText(
  afterPos: Position,
  line: MainLine,
  cleared: number | null,
  solved: { at: number; name: string } | null = null,
  more: LineMore = {},
  retake: string | null = null,
): string | null {
  const close = more.close === true;
  const reply = sanToMove(afterPos, line[0]);
  if (!reply) return null;
  const next = applyMove(afterPos, reply);
  const f = sanToMove(next, line[1]);
  if (!f) return null;
  const sq = cleared === null ? "" : squareName(cleared);
  const dest = squareName(f.to);
  // 수 표기는 그 수를 두는 주어 문장 끝에 붙인다(「백 퀸(c6)이 흑 퀸(f3)을 잡아요(Qxf3+)」). 예전에는 「Qxf3+로 백 퀸(c6)이」처럼
  // 앞에 두어, 바로 앞 흑의 수 「(Qxf3)」와 같은 글자가 이어져 누구의 수인지 헷갈렸다(2026-12-14 독자 점검, fork-6·clearance-3)
  const pass =
    cleared === null
      ? ""
      : f.to === cleared
        ? `비운 ${ro(sq)} 가서 `
        : `비운 ${obj(sq)} 지나 `;
  const go =
    cleared !== null && f.to === cleared
      ? `비운 ${ro(sq)} 가서(${line[1]})`
      : `${pass}${ro(dest)} 가서(${line[1]})`;
  const fork = basicShapes(next, f).find((s) => s.tactic === "fork");
  const n2 = applyMove(next, f);
  const forked = n2.board;
  // 포크한 기물을 흑이 바로 잡고 백이 그 칸을 되잡지 않으면, 이득은 포크가 아니라 그 뒤 수순에서 나온다(clearance-2 Re4+ 뒤
  // Rxe4, 2026-12-14 독자 점검). 그때는 「포크」라 하지 않고 체크만 말한다
  const r0 = more.regain?.[0] ? sanToMove(n2, more.regain[0]) : null;
  const r1 =
    r0 && more.regain?.[1]
      ? sanToMove(applyMove(n2, r0), more.regain[1])
      : null;
  const forkTaken = !!r0 && r0.to === f.to && r1?.to !== f.to;
  const what = blackPiece(next.board[f.to])
    ? `${pass}흑 ${obj(named(next.board, f.to))} 잡아요(${line[1]}).`
    : isCheckmate(applyMove(next, f))
      ? `${go} 메이트해요.`
      : fork && !forkTaken
        ? `${go} 흑 ${obj(fork.targets.map((t) => named(forked, t)).join("·"))} 함께 노려요(포크).`
        : fork && inCheck(forked, "b")
          ? `${go} 흑 킹을 체크해요.`
          : null;
  const blackMover = named(afterPos.board, reply.from);
  const whiteMover = named(next.board, f.from);
  // 흑의 받기가 잡는 수면 무엇을 잡았는지 말한다(「퀸(b8)으로 룩(c8)을 잡아도」). 흑의 모든 받기가 같은 값이면 「가장 좋게」라고
  // 하지 않고 「어떻게 받아도」라고 한 뒤 그 가운데 하나를 든다. 가장 좋은 받기가 하나뿐이어도 기물 점수로 다음 받기와 같을 수
  // 있으면(`close`) 「가장 좋게」라고 단정하지 않는다(2026-12-14 HQ 리뷰)
  const every = line[2] === "every";
  const some = line[2] === "some";
  // 흑이 둘 수 있는 수가 하나뿐이면 그렇게 말한다
  const only = legalMoves(afterPos).length === 1;
  const plain = every || some || only || close;
  // 정답으로 잡은 칸을 흑이 되잡지 않으면 백은 잡은 기물을 그대로 가진다(그다음 백의 수가 잡는 수가 아니어도 된다)
  if (!what && solved && reply.to !== solved.at) {
    const head = some
      ? "흑의 가장 좋은 받기는 여럿이에요. 그 가운데"
      : plain
        ? "흑이"
        : "흑이 가장 좋게 받아";
    // 백이 그 기물을 옮기는 까닭: 흑이 노리고 있다(undermining-4 흑 비숍(f5)이 d3을 노림, 2026-12-14 독자 점검)
    const chasers = next.board.flatMap((c, at) =>
      isBlack(c) && attacksFrom(next.board, at).includes(f.from)
        ? [named(next.board, at)]
        : [],
    );
    const why =
      chasers.length > 0 ? `흑 ${subj(chasers.join("·"))} 노리는 ` : "";
    const kept = `${head} ${obj(blackMover)} ${ro(squareName(reply.to))} ${plain ? "옮기면" : "옮겨도"}(${line[0]}), 되잡지 않았으니 백은 ${keptText(solved)} 그대로 가져요. 그다음 백은`;
    // 체크하며 옮기면 까닭은 노려져서가 아니라 체크다(xray-9 Rc7+, 2026-12-30 리뷰)
    return inCheck(forked, "b")
      ? withSum(
          `${kept} ${obj(whiteMover)} ${ro(dest)} 옮기며 체크해요(${line[1]}).`,
          checkGainText(next, f),
        )
      : `${kept} ${why}${obj(whiteMover)} ${ro(dest)} 옮겨요(${line[1]}).`;
  }
  if (!what) return null;
  const taken = afterPos.board[reply.to] ?? "";
  const ending = plain ? ["잡으면", "옮기면"] : ["잡아도", "옮겨도"];
  const replyText =
    taken[0] === "w"
      ? `${ro(blackMover)} 백 ${obj(named(afterPos.board, reply.to))} ${ending[0]}`
      : `${obj(blackMover)} ${ro(squareName(reply.to))} ${ending[1]}`;
  // 정답으로 잡은 칸을 흑이 되잡지 않는 받기면 그 뜻(백이 잡은 기물을 그대로 가짐)을 말한다. 가장 좋은 받기가 하나뿐인데 되잡기가
  // 둘 수 있는 수였다면 되잡기는 흑에게 더 나쁜 수다(같은 값이면 `tacticLine`이 되잡기를 고르거나 「여럿」으로 적는다). 예전에는
  // overload-4 Bxd5 뒤 Kh6을 까닭 없이 「가장 좋게 받아」로만 보였다(2026-12-13 HQ 리뷰)
  const kept = solved && reply.to !== solved.at ? solved : null;
  const recapture = kept && legalMoves(afterPos).some((m) => m.to === kept.at);
  // 흑이 되찾는 받기가 있으면, 흑이 받기를 바꿔 되찾지 못하는 길이 있어 탐색 깊이 밖에서는 백이 더 얻을 수 있다(skewer-6 Kf6·Kh6
  // 뒤 흑 킹은 g8에 닿지 못함, 2026-12-14 독자 점검 둘째). 탐색이 센 값은 받기마다 같으므로 「적어도」로 말한다
  const lead = only
    ? "흑이 둘 수 있는 수는 하나뿐이에요."
    : every
      ? more.regain
        ? "흑이 어떻게 받아도 백은 적어도 다음 수순만큼 얻어요. 예를 들어"
        : "흑이 어떻게 받아도 백이 얻는 것은 같아요. 예를 들어"
      : some
        ? "흑의 가장 좋은 받기는 여럿이에요. 그 가운데"
        : kept && recapture && !retake
          ? `흑은 ${squareName(kept.at)}에서 되잡으면 더 잃어요. ${close ? "흑이" : "가장 좋게 받아"}`
          : close
            ? "흑이"
            : "흑이 가장 좋게 받아";
  const keep = kept ? `백은 ${keptText(kept)} 그대로 가진 채 ` : "";
  return `${lead} ${replyText}(${line[0]}), ${keep}백 ${subj(whiteMover)} ${what}`;
}

/**
 * 백이 체크하는 수로 무엇을 지키고 얻는지. 둘 다 흑의 모든 받기에서 참일 때만 말한다.
 * - 지킴: 체크가 아니면 흑이 이득을 보며 잡을 백 기물을, 어떻게 받아도 잡지 못한다(여럿이면 가장 비싼 것)
 * - 얻음: 흑이 어떻게 받아도 바로 다음에 백이 이득을 보며 잡는 흑 기물(여럿이면 가장 비싼 것)
 */
export function checkGain(
  before: Position,
  check: Move,
): { saved: number | null; won: number | null } {
  const after = applyMove(before, check);
  const { board } = after;
  const replies = legalMoves(after);
  if (replies.length === 0) return { saved: null, won: null };
  const dearest = (ats: readonly number[]) =>
    ats.reduce<number | null>(
      (a, b) =>
        a !== null && worth(board[a] as string) >= worth(board[b] as string)
          ? a
          : b,
      null,
    );
  const hunted = legalMoves(asTurn(before, "b")).filter(
    (m) =>
      m.to !== check.from &&
      before.board[m.to] !== "" &&
      see(before.board, m) > 0,
  );
  const saved = [...new Set(hunted.map((m) => m.to))].filter(
    (at) => !replies.some((r) => r.to === at),
  );
  const won = board.flatMap((c, at) =>
    blackPiece(c) &&
    replies.every((r) => {
      const next = applyMove(after, r);
      return bestCaptureSee(next, r.from === at ? r.to : at) > 0;
    })
      ? [at]
      : [],
  );
  return { saved: dearest(saved), won: dearest(won) };
}

/** 「흑은 체크부터 풀어야 해서 백 퀸(f5)을 잡을 수 없고, 어떻게 받아도 다음 수에 백이 흑 퀸을 잡아요.」(`checkGain`) */
function checkGainText(before: Position, check: Move): string {
  const { saved, won } = checkGain(before, check);
  const { board } = applyMove(before, check);
  const safe =
    saved === null
      ? null
      : `체크부터 풀어야 해서 백 ${obj(named(board, saved))} 잡을 수`;
  const gain =
    won === null
      ? null
      : `어떻게 받아도 다음 수에 백이 흑 ${obj(KIND_NAMES[(board[won] as string)[1] as Kind])} 잡아요.`;
  if (safe && gain) return `흑은 ${safe} 없고, ${gain}`;
  if (safe) return `흑은 ${safe} 없어요.`;
  return gain ? `흑이 ${gain}` : "";
}

/**
 * 「d3에서 잡은 흑 나이트를」: 정답으로 잡은 흑 기물. 그 칸에는 이제 백 기물이 서 있어 「흑 나이트(d3)」라 하면 헷갈린다(2026-12-14
 * 독자 점검 둘째, undermining-4)
 */
function keptText(solved: { at: number; name: string }): string {
  return `${squareName(solved.at)}에서 잡은 흑 ${obj(solved.name.replace(/\(.*\)$/, ""))}`;
}

/** 정답부터 수들을 차례로 두며 백이 내준 기물과 얻은 기물(종류). 수를 읽지 못하면 null */
export function tradeOf(
  pos: Position,
  move: Move,
  sans: readonly string[],
): { gave: Kind[]; got: Kind[] } | null {
  const gave: Kind[] = [];
  const got: Kind[] = [];
  const take = (p: Position, m: Move) => {
    const c = p.board[m.to] ?? "";
    if (c !== "") (c[0] === "w" ? gave : got).push(c[1] as Kind);
    return applyMove(p, m);
  };
  let cur = take(pos, move);
  for (const san of sans) {
    const m = sanToMove(cur, san);
    if (!m) return null;
    cur = take(cur, m);
  }
  return { gave, got };
}

/**
 * 끌어들이기 주된 수순(흑 받기, 백의 노리는 수) 뒤 백이 얻는 기물: 노리는 수가 체크라 흑이 체크부터 풀어야 하고, 흑이 어떻게 풀어도
 * 그 백 기물이 함께 노린 흑 기물 하나를 잡을 수 있으면 두 기물의 칸. 아니면 null
 */
export function lureWin(
  pos: Position,
  move: Move,
  line: MainLine,
): { by: number; target: number; kind: Kind; board: Board } | null {
  const after = applyMove(pos, move);
  const reply = sanToMove(after, line[0]);
  if (reply?.to !== move.to) return null;
  const next = applyMove(after, reply);
  const follow = sanToMove(next, line[1]);
  if (!follow) return null;
  const n2 = applyMove(next, follow);
  if (!inCheck(n2.board, "b")) return null;
  const replies = legalMoves(n2);
  const target = lureTargets(next, follow, move.to).find(
    (t) =>
      n2.board[t]?.[0] === "b" &&
      n2.board[t] !== "bK" &&
      replies.length > 0 &&
      replies.every((r) =>
        legalMoves(applyMove(n2, r)).some(
          (w) => w.from === follow.to && w.to === t,
        ),
      ),
  );
  return target === undefined
    ? null
    : {
        by: follow.to,
        target,
        kind: (n2.board[target] as string)[1] as Kind,
        board: n2.board,
      };
}

const COUNT_WORDS = ["", "", "둘", "셋", "넷"];

/**
 * 「비숍 둘」·「룩·폰」·「룩 하나와 나이트 둘」처럼 기물 종류를 값이 높은 차례로. 같은 종류가 여럿인 것이 끼면 종류마다 수를 붙이고
 * 마지막은 「와/과」로 잇는다(「룩·나이트 둘」은 룩도 둘인지 갈리지 않았다, 2026-12-14 #683 리뷰)
 */
function kindsText(kinds: readonly Kind[]): string {
  const order: Kind[] = ["Q", "R", "B", "N", "P"];
  const rows = order
    .filter((k) => kinds.includes(k))
    .map((k) => ({ k, n: kinds.filter((x) => x === k).length }));
  const counted = rows.length > 1 && rows.some((r) => r.n > 1);
  const parts = rows.map(({ k, n }) =>
    n > 1
      ? `${KIND_NAMES[k]} ${COUNT_WORDS[n] ?? n}`
      : counted
        ? `${KIND_NAMES[k]} 하나`
        : KIND_NAMES[k],
  );
  if (!counted) return parts.join("·");
  const head = parts.slice(0, -1).join("·");
  return `${wa(head)} ${parts.at(-1)}`;
}

const points = (kinds: readonly Kind[]) =>
  kinds.reduce((s, k) => s + PIECE_POINTS[k], 0);

/**
 * 주된 수순 뒤 흑이 기물을 되찾는 수(`LineMore.regain`)를 한 문장으로: 「그 뒤 흑이 ○로 백 □를 잡으면 △로 백 ◇가 되잡아, 백은
 * ■를 주고 ▲를 얻어요.」 주고받은 기물은 정답부터 센다
 */
/** 수 하나: 그 수를 두기 전 판, 수, 기보 */
type Step = { p: Position; m: Move; san: string };

/** 판에서 수들을 차례로 두며 수마다 `Step`을 만든다. 수를 읽지 못하면 null */
function stepsFrom(start: Position, sans: readonly string[]): Step[] | null {
  const steps: Step[] = [];
  let cur = start;
  for (const san of sans) {
    const m = sanToMove(cur, san);
    if (!m) return null;
    steps.push({ p: cur, m, san });
    cur = applyMove(cur, m);
  }
  return steps;
}

// 수마다 누가 어느 기물을 두는지 밝힌다(「흑 퀸(h2)이 백 룩(h4)을 잡으면(Qxh4)」). 예전에는 「흑은 Rxe4로 … 잡을 수밖에
// 없고, Bg1+로 체크해요」처럼 주어 없이 백의 수가 이어져 흑의 수로 읽혔다(2026-12-14 HQ 리뷰)
const sideOf = (s: Step) => (s.p.board[s.m.from]?.[0] === "w" ? "백" : "흑");
const otherOf = (s: Step) => (sideOf(s) === "백" ? "흑" : "백");
const pieceOf = (s: Step) => named(s.p.board, s.m.from);
const targetOf = (s: Step) => named(s.p.board, s.m.to);
const kingMove = (s: Step) => s.p.board[s.m.from]?.[1] === "K";
const checks = (s: Step) =>
  inCheck(
    applyMove(s.p, s.m).board,
    s.p.board[s.m.from]?.[0] === "w" ? "b" : "w",
  );

/**
 * 주고받은 기물 셈 한 문장: 「여기까지 백은 ■를 주고 ▲를 얻어요.」 보인 수순까지 센 것이라 「여기까지」로 말한다(탐색 값을 넘지
 * 않는지는 bench가 본다, `tactic-gain.ts` `moreProblems`). 같은 종류를 서로 바꾼 것(`swapped`, 퀸 맞교환)은 빼고 세고, 승급한 폰
 * 수(`promoted`)는 따로 말한다. 얻은 기물도 승급도 없으면 문장을 만들지 않는다(빈 이름에 조사가 붙어 「주고 을(를) 얻어요」로
 * 깨졌다, 2026-12-16 끌어들이기 후보)
 */
function sumText(
  trade: { gave: readonly Kind[]; got: readonly Kind[] },
  swapped: Kind | null = null,
  promoted = 0,
): string {
  const lead = "여기까지 백은";
  const drop = (ks: readonly Kind[]) => {
    const i = swapped ? ks.indexOf(swapped) : -1;
    return i < 0 ? ks : [...ks.slice(0, i), ...ks.slice(i + 1)];
  };
  const gave = drop(trade.gave);
  const got = drop(trade.got);
  if (got.length === 0 && promoted === 0) return "";
  const pawns = `${obj(`폰 ${promoted > 1 ? (COUNT_WORDS[promoted] ?? promoted) : "하나"}`)} 퀸으로 바꿔요.`;
  // 얻은 기물 없이 승급만 있으면 그것만 말한다
  if (got.length === 0)
    return gave.length > 0
      ? `${lead} ${obj(kindsText(gave))} 주고, ${pawns}`
      : `${lead} ${pawns}`;
  const head =
    gave.length > 0
      ? `${lead} ${obj(kindsText(gave))} 주고 ${obj(kindsText(got))} 얻`
      : `${lead} ${obj(kindsText(got))} 얻`;
  return promoted > 0 ? `${head}고, ${pawns}` : `${head}어요.`;
}

/**
 * 주된 수순 뒤 흑이 기물을 되찾는 수(`LineMore.regain`)를 한 문장으로: 「그 뒤 흑 ○이 백 □를 잡으면(…) 백 ◇가 되잡아(…), 여기까지
 * 백은 ■를 주고 ▲를 얻어요.」 주고받은 기물은 정답부터 센다. 그 뒤 백 폰이 막히지 않고 승급하면(`promote`) 그것도 말한다
 */
function thenText(
  pos: Position,
  move: Move,
  line: MainLine,
  more: LineMore,
): string | null {
  const then = more.regain ?? [];
  const trade = tradeOf(pos, move, [line[0], line[1], ...then]);
  const lineSteps = stepsFrom(applyMove(pos, move), [line[0], line[1]]);
  if (!trade || !lineSteps) return null;
  const last = lineSteps[1] as Step;
  const steps = stepsFrom(applyMove(last.p, last.m), then);
  if (!steps) return null;
  const [b, w, forced, x, again, y] = steps;
  if (!b) return null;
  // 흑의 수가 그 잡기 하나뿐이면 그렇게 말한다(clearance-2 Rxe4, 2026-12-14 처음 보는 독자 점검)
  const forcedFirst = legalMoves(b.p).length === 1;
  const takeB = `${sideOf(b)} ${subj(pieceOf(b))} ${otherOf(b)} ${obj(targetOf(b))}`;
  if (!w) {
    const promo = more.promote
      ? promoteText(applyMove(b.p, b.m), more.promote)
      : "";
    if (promo === null) return null;
    const sum = sumText(trade, null, more.promote ? 1 : 0);
    return forcedFirst
      ? `그 뒤 ${takeB} 잡을 수밖에 없지만(${b.san}), ${promo}${sum}`
      : `그 뒤 ${takeB} 잡아도(${b.san}), ${promo}${sum}`;
  }
  const took = (s: Step, back: boolean) =>
    `${sideOf(s)} ${subj(pieceOf(s))} ${back ? "되잡아" : `${otherOf(s)} ${obj(targetOf(s))} 잡아`}(${s.san})`;
  // 백이 바로 앞 수에서 흑 기물을 잡으므로(`took`) 얻은 기물이 있어 셈 문장이 비지 않는다
  if (!forced)
    return forcedFirst
      ? `그 뒤 ${takeB} 잡을 수밖에 없어요(${b.san}). ${took(w, w.m.to === b.m.to)}, ${sumText(trade)}`
      : `그 뒤 ${takeB} 잡으면(${b.san}) ${took(w, w.m.to === b.m.to)}, ${sumText(trade)}`;
  // 흑이 체크하며 잡고, 백이 그 기물을 잡으면 흑이 되잡는다: 같은 종류끼리 바꾼다(interference-7 Qxg4+ Qxg4+ Kxg4, 2026-12-14
  // 독자 점검. 예전에는 흑의 체크에서 멈춰 백이 체크를 어떻게 푸는지 안 보였다)
  if (!x) {
    const swapped = b.p.board[b.m.from]?.[1] as Kind;
    if (
      !checks(b) ||
      w.m.to !== b.m.to ||
      forced.m.to !== b.m.to ||
      w.p.board[w.m.from]?.[1] !== swapped
    )
      return null;
    return withSum(
      `그 뒤 ${takeB} 잡으며 체크해요(${b.san}). ${sideOf(w)} ${subj(pieceOf(w))} ${otherOf(w)} ${obj(targetOf(w))} 잡고(${w.san}) ${sideOf(forced)} ${subj(pieceOf(forced))} 되잡아(${forced.san}), ${KIND_NAMES[swapped]}끼리 바꿔요.`,
      sumText(trade, swapped),
    );
  }
  // 백의 체크에 흑의 수가 하나뿐이고 그 뒤 백이 잡는다. 그 뒤에도 흑의 수가 하나뿐이면 백이 한 번 더 잡는다.
  // 한 줄에 몰지 않고 수마다 문장을 나눈다
  const first = forcedFirst
    ? `그 뒤 ${takeB} 잡을 수밖에 없어요(${b.san}).`
    : `그 뒤 ${takeB} 잡을 수도 있어요(${b.san}).`;
  const check =
    w.p.board[w.m.to] === ""
      ? `${topic(sideOf(w))} ${obj(pieceOf(w))} ${ro(squareName(w.m.to))} 옮겨 체크해요(${w.san}).`
      : `${topic(sideOf(w))} ${ro(pieceOf(w))} ${otherOf(w)} ${obj(targetOf(w))} 잡으며 체크해요(${w.san}).`;
  // 체크를 푸는 흑의 수: 킹이 피하거나, 잡거나, 막는다. 그 수가 백 킹을 체크하면 덧붙인다
  const checksBack = checks(forced);
  const replyText = kingMove(forced)
    ? `흑 킹은 ${ro(squareName(forced.m.to))} 피해야 해요(${forced.san}).${checksBack ? " 이 수는 백 킹을 체크해요." : ""}`
    : forced.p.board[forced.m.to] !== ""
      ? `흑은 ${ro(pieceOf(forced))} 백 ${obj(targetOf(forced))} 잡아야 해요(${forced.san}).${checksBack ? " 이 수는 백 킹을 체크해요." : ""}`
      : `흑은 ${obj(pieceOf(forced))} ${ro(squareName(forced.m.to))} 옮겨 막아야 ${checksBack ? "하는데, 이 수는 백 킹을 체크해요" : "해요"}(${forced.san}).`;
  const takeX = `${sideOf(x)} ${subj(pieceOf(x))} ${otherOf(x)} ${obj(targetOf(x))} 잡아요(${x.san}).`;
  if (!again || !y)
    return withSum(`${first} ${check} ${replyText} ${takeX}`, sumText(trade));
  // 이 흑의 수도 하나뿐이다(`lineMore`가 그럴 때만 잇는다). 「피하면」은 고를 수 있는 수처럼 읽혀 쓰지 않는다(2026-12-14 독자 점검)
  const takeY = `${sideOf(y)} ${subj(pieceOf(y))} ${otherOf(y)} ${targetOf(y)}도 잡아요(${y.san}).`;
  const end = kingMove(again)
    ? `흑 킹이 갈 곳은 ${squareName(again.m.to)}뿐이고(${again.san}), ${takeY}`
    : `흑이 둘 수 있는 수는 ${again.san} 하나뿐이고, ${takeY}`;
  return withSum(
    `${first} ${check} ${replyText} ${takeX} ${end}`,
    sumText(trade),
  );
}

/** 문장 뒤에 셈 문장을 빈칸 하나로 잇는다(셈 문장이 비면 빈칸도 붙이지 않는다) */
const withSum = (text: string, sum: string) => (sum ? `${text} ${sum}` : text);

/** 동사 하나의 세 꼴: 흑의 수 뒤(「~면」), 백의 수 뒤(「~고」), 끝(「~요」의 앞, 「요」는 쓰는 자리에서 붙인다) */
const VERBS = {
  take: ["잡으면", "잡고", "잡아"],
  check: ["체크하면", "체크하고", "체크해"],
  flee: ["피하면", "피하고", "피해"],
  move: ["옮기면", "옮기고", "옮겨"],
} as const;

/**
 * 이어지는 수들을 한 문장으로, 수마다 누가 무엇을 하는지 밝혀: 「흑 룩(b5)이 백 비숍(d5)을 잡으면(Rxd5) 백 퀸(b8)이 흑 나이트(b7)를
 * 잡으며 체크하고(Qxb7+), 흑 킹이 h6으로 피하면(Kh6) 백 퀸(b7)이 흑 룩(d5)도 잡아요(Qxd5).」 백이 같은 기물을 두 번째로 잡으면
 * 「도」를 붙인다
 */
function narrate(steps: readonly Step[]): string {
  let whiteTook = false;
  return steps
    .map((s, i) => {
      const end = i === steps.length - 1;
      const form = end ? 2 : sideOf(s) === "흑" ? 0 : 1;
      const capture = s.p.board[s.m.to] !== "";
      const also = capture && sideOf(s) === "백" && whiteTook ? "도" : "";
      if (capture && sideOf(s) === "백") whiteTook = true;
      const verb = capture
        ? checks(s)
          ? `잡으며 ${VERBS.check[form]}`
          : VERBS.take[form]
        : kingMove(s)
          ? VERBS.flee[form]
          : checks(s)
            ? `옮겨 ${VERBS.check[form]}`
            : VERBS.move[form];
      const body = capture
        ? `${sideOf(s)} ${subj(pieceOf(s))} ${otherOf(s)} ${also ? `${targetOf(s)}${also}` : obj(targetOf(s))} ${verb}`
        : kingMove(s)
          ? `${sideOf(s)} 킹이 ${ro(squareName(s.m.to))} ${verb}`
          : `${sideOf(s)} ${obj(pieceOf(s))} ${ro(squareName(s.m.to))} ${verb}`;
      return `${body}${end ? "요" : ""}(${s.san})${end ? "." : form === 1 ? "," : ""}`;
    })
    .join(" ");
}

/**
 * 백 폰이 흑에게 막히지 않고 승급하는 것(`LineMore.promote`: 백 폰의 수들, 사이의 흑 수는 무엇이든)을 한 문장으로: 「흑은 백
 * 폰(c6)을 막지 못해요. 백 폰은 c7을 지나 c8에서 퀸이 돼요(c7·c8=Q).」 수를 읽지 못하면 null
 */
function promoteText(
  start: Position,
  pushes: readonly string[],
): string | null {
  const first = sanToMove(start, pushes[0] ?? "");
  if (!first) return null;
  const from = squareName(first.from);
  const squares = pushes.map((s) => s.replace(/[=+#].*$/, ""));
  const end = squares.at(-1) as string;
  const via = squares.slice(0, -1);
  return `흑은 백 폰(${from})을 막지 못해요. 백 폰은 ${via.length > 0 ? `${obj(via.join("·"))} 지나 ` : ""}${end}에서 퀸이 돼요(${pushes.join(", ")}). `;
}

/**
 * 흑의 다른 받기(`LineMore.others`)마다 흑이 무엇을 잃는지: 「다른 받기는 더 잃어요. 킹(h1)을 g1·h2로 옮기면(Kg1·Kh2) 백
 * 비숍(b6)이 흑 비숍(e3)을 잡고, …」. 기물 점수(폰 1·나이트 3·비숍 3·룩 5·퀸 9)로 주된 수순과 다른 받기가 같을 수 있으면
 * (`close`) 「다른 받기에서는 … 흑은 어떻게 받아도 기물 점수로 ○점 이상 잃어요」로 맺는다
 */
function othersText(
  pos: Position,
  move: Move,
  line: MainLine,
  more: LineMore,
): string | null {
  const after = applyMove(pos, move);
  const others = more.others ?? [];
  const groups: {
    key: string;
    rows: { r: Move; f: Move | null; next: Position }[];
  }[] = [];
  for (const [rs, fs] of others) {
    const r = sanToMove(after, rs);
    if (!r) return null;
    const next = applyMove(after, r);
    const f = fs === "#" ? null : sanToMove(next, fs);
    if (fs !== "#" && !f) return null;
    // 백의 같은 수라도 잡히는 흑 기물이 다르면 다른 무리다(interference-7 Qf4·Nf4 뒤 Rxf4+는 퀸과 나이트)
    const key = f ? `${f.from}-${f.to}-${next.board[f.to]}` : "#";
    const g = groups.find((x) => x.key === key);
    if (g) g.rows.push({ r, f, next });
    else groups.push({ key, rows: [{ r, f, next }] });
  }
  const trade = tradeOf(pos, move, [line[0], line[1], ...(more.regain ?? [])]);
  if (!trade) return null;
  const chosenLoss = points(trade.got) - points(trade.gave);
  let fewest = Number.POSITIVE_INFINITY;
  const clauses = groups.map((g, i) => {
    const last = i === groups.length - 1;
    // 같은 기물의 잡지 않는 받기는 칸을 묶는다(「킹(h1)을 g1·h2로 옮기」). 무리의 첫 수가 잡는 수면 그 무리는 「…을 잡으면」으로
    // 말하므로 잡지 않는 수를 끼우지 않는다
    const quiet = (m: Move) => after.board[m.to] === "";
    const movers: Move[][] = [];
    for (const { r } of g.rows) {
      const same = quiet(r)
        ? movers.find(
            (m) => (m[0] as Move).from === r.from && quiet(m[0] as Move),
          )
        : undefined;
      if (same) same.push(r);
      else movers.push([r]);
    }
    const stems = movers.map((ms, j) => {
      const first = ms[0] as Move;
      const end = j === movers.length - 1;
      const piece = named(after.board, first.from);
      return after.board[first.to]?.[0] === "w"
        ? `${ro(piece)} 백 ${obj(named(after.board, first.to))} ${end ? "잡으면" : "잡거나"}`
        : `${obj(piece)} ${ro(ms.map((m) => squareName(m.to)).join("·"))} ${end ? "옮기면" : "옮기거나"}`;
    });
    const sans = g.rows.map(({ r }) => moveToSan(after, r)).join("·");
    const cond = `${stems.join(" ")}(${sans})`;
    const { f, next } = g.rows[0] as { f: Move | null; next: Position };
    if (!f) return `${cond} 백이 메이트할 수 있${last ? "어요." : "고,"}`;
    const lost = next.board[f.to] ?? "";
    fewest = Math.min(fewest, lost === "" ? 0 : PIECE_POINTS[lost[1] as Kind]);
    return `${cond} 백 ${subj(named(next.board, f.from))} 흑 ${obj(named(next.board, f.to))} ${last ? "잡아요." : "잡고,"}`;
  });
  // 기물 점수로 다른 받기와 같을 수 있으면(`close`) 「다른 받기는 더 잃어요」라고 하지 않고, 어떻게 받아도 잃는 점수로 맺는다.
  // 엔진 안의 점수(나이트 320·비숍 330)는 학습 글에 쓰지 않는다(2026-12-14 HQ 리뷰)
  if (more.close || fewest <= chosenLoss)
    return `다른 받기에서는 ${clauses.join(" ")} 흑은 어떻게 받아도 기물 점수로 ${Math.min(fewest, chosenLoss)}점 이상 잃어요.`;
  return `다른 받기는 더 잃어요. ${clauses.join(" ")}`;
}

/**
 * 끌어들이기에서 흑이 내준 기물을 잡지 않으면 모두 메이트일 때, 받기마다 백이 메이트하는 수: 「흑이 잡지 않고 킹(g8)을 h7로
 * 옮기면(Kh7), 백 나이트(d7)가 f8로 가서(Nf8#) 메이트예요」. 메이트가 아닌 받기가 있으면 null(`othersText`가 말한다).
 * 「메이트할 수 있어요」만으로는 어떤 수인지 남았다(2026-12-27 독자 점검)
 */
function refuseText(
  after: Position,
  move: Move,
  more: LineMore,
): string | null {
  const said: string[] = [];
  for (const [rs, fs] of more.others ?? []) {
    const r = sanToMove(after, rs);
    if (!r || fs !== "#" || after.board[r.to] !== "" || r.to === move.to)
      return null;
    const next = applyMove(after, r);
    const mate = legalMoves(next).find((m) => moveToSan(next, m).endsWith("#"));
    if (!mate) return null;
    const san = moveToSan(next, mate);
    const by = subj(named(next.board, mate.from));
    const how =
      next.board[mate.to] === ""
        ? `${ro(squareName(mate.to))} 가서(${san})`
        : `흑 ${obj(named(next.board, mate.to))} 잡아(${san})`;
    // 체크를 받았으면 킹이 피하거나 다른 기물이 사이를 막는다(2026-12-27 HQ 리뷰: 막는 수도 「옮기면」이라고만 했다)
    const to = ro(squareName(r.to));
    const does = !inCheck(after.board, "b")
      ? `${to} 옮기면`
      : after.board[r.from] === "bK"
        ? `${to} 피하면`
        : `${to} 옮겨 체크를 막으면`;
    said.push(
      `${after.board[r.from] === "bK" ? subj(named(after.board, r.from)) : obj(named(after.board, r.from))} ${does}(${moveToSan(after, r)}), 백 ${by} ${how} 메이트예요. ${mateWhy(applyMove(next, mate).board)}`,
    );
  }
  return said.length > 0 ? `흑이 잡지 않고 ${said.join(" ")}` : null;
}

/**
 * 끌어들이기에서 왜 그 칸인가: 「퀸이 a2에 있으면 킹만 노리지만, e2로 끌려와 있으면 퀸까지 함께 노려요」. 주된 수순의 포크 기물이
 * 끌려온 기물의 처음 칸을 노리지 않고 다른 흑 기물 하나만 노릴 때만 말한다(아니면 null). 실제 대국에서 언제 떠올릴지가 이
 * 문장에 있다(2026-12-27 HQ 리뷰)
 */
export function lureWhy(
  pos: Position,
  move: Move,
  line: MainLine,
): string | null {
  const after = applyMove(pos, move);
  const reply = sanToMove(after, line[0]);
  if (reply?.to !== move.to) return null;
  const next = applyMove(after, reply);
  const f = sanToMove(next, line[1]);
  if (!f) return null;
  const others = lureTargets(next, f, move.to).filter((t) => t !== move.to);
  const other = others[0];
  if (others.length !== 1 || other === undefined) return null;
  const forked = applyMove(next, f).board;
  const hits = attacksFrom(forked, f.to);
  if (!hits.includes(move.to) || !hits.includes(other)) return null;
  // 흑이 잡지 않은 판에서 같은 칸에 선 포크 기물이 노리는 곳
  const stay = [...after.board];
  stay[f.to] = stay[f.from] ?? "";
  stay[f.from] = "";
  const before = attacksFrom(stay, f.to);
  if (before.includes(reply.from) || !before.includes(other)) return null;
  const name = (cell: string | undefined) =>
    KIND_NAMES[(cell?.[1] ?? "K") as Kind];
  const fork = name(forked[f.to]);
  const one = name(forked[other]);
  const pulled = name(after.board[reply.from]);
  // 아직 그 칸에 없는 나이트를 있는 것처럼 말하지 않는다(2026-12-30 독자 점검: 판에서 c6의 나이트를 찾았다)
  return `백 ${subj(fork)} ${ro(squareName(f.to))} 가면 ${obj(one)} 노려요. ${subj(pulled)} ${squareName(reply.from)}에 있으면 ${one}만 노리지만, ${ro(squareName(move.to))} 끌려와 있으면 ${pulled}까지 함께 노려요.`;
}

/**
 * 메이트한 판에서 흑 킹이 왜 못 벗어나는지: 킹 바로 옆에 백 기물이 있으면 무엇이 지키는지, 옆에 빈칸이 있으면 백이 모두 노린다고.
 * 「킹이 옆의 룩을 잡으면 되지 않나?」(2026-12-30 독자 점검)와 「다른 칸으로 피하면 되지 않나?」(HQ 리뷰)가 남았다
 */
export function mateWhy(board: Board): string {
  const king = board.indexOf("bK");
  const near = attacksFrom(board, king);
  const free = near.some((t) => board[t] === "");
  const held = near
    .filter((t) => board[t]?.[0] === "w")
    .map((t) => {
      const guards = board.flatMap((c, at) =>
        c[0] === "w" && attacksFrom(board, at).includes(t)
          ? [named(board, at)]
          : [],
      );
      return `백 ${topic(named(board, t))} 백 ${subj(guards.join("·"))}`;
    });
  if (held.length === 0)
    return free
      ? `흑 킹(${squareName(king)}) 옆의 빈칸은 모두 백이 노려요.`
      : `흑 킹(${squareName(king)}) 옆에는 빈칸이 없어요.`;
  return free
    ? `흑 킹 옆의 ${held.join(" 지키고, ")} 지키고, 빈칸도 모두 백이 노려서 킹이 갈 곳이 없어요.`
    : `흑 킹 옆의 ${held.join(" 지키고, ")} 지켜서 킹이 잡을 수 없어요.`;
}

/** 끌어들이기에서 흑의 받기가 내준 기물을 잡는 수 하나뿐인 까닭(2026-12-30 독자 점검). 받기가 여럿이면 null */
function onlyWhy(after: Position): string | null {
  const king = after.board.indexOf("bK");
  return legalMoves(after).length === 1 &&
    attacksFrom(after.board, king).some((t) => after.board[t] === "")
    ? `흑 킹(${squareName(king)}) 옆의 빈칸은 모두 백이 노리고, 체크를 막을 길도 없어요.`
    : null;
}

/** 백 나이트가 한 수로 흑 킹과 퀸을 함께 노리는 수들 */
export const royalForks = (pos: Position): Move[] =>
  legalMoves(pos).filter((m) => {
    if (pos.board[m.from] !== "wN") return false;
    const { board } = applyMove(pos, m);
    const hits = attacksFrom(board, m.to).map((t) => board[t]);
    return hits.includes("bK") && hits.includes("bQ");
  });

/**
 * 끌어들이기에서 정답 말고 빈칸으로 가며 체크하는 수(나이트는 뺀다)마다, 그 뒤 나이트로 킹과 퀸을 함께 노릴 수 없고 백이 바로
 * 메이트하지도 못하는 흑의 받기 하나. 체크한 기물을 잡는 받기를 먼저, 그다음 백이 잡아 얻는 것이 적은 받기를 고른다. 그런 받기가 없는
 * 체크가 있으면 `reply`가 null이다(까닭을 말하지 못한다)
 */
export function otherLures(
  pos: Position,
  move: Move,
): { check: Move; reply: Move | null }[] {
  return legalMoves(pos)
    .filter(
      (m) =>
        (m.from !== move.from || m.to !== move.to) &&
        pos.board[m.from] !== "wN" &&
        pos.board[m.to] === "" &&
        inCheck(applyMove(pos, m).board, "b"),
    )
    .map((check) => {
      const after = applyMove(pos, check);
      const rows = legalMoves(after).flatMap((reply) => {
        const next = applyMove(after, reply);
        const whites = legalMoves(next);
        if (
          royalForks(next).length > 0 ||
          whites.some((w) => moveToSan(next, w).endsWith("#"))
        )
          return [];
        const gain = Math.max(
          0,
          ...whites
            .filter((w) => next.board[w.to] !== "")
            .map((w) => see(next.board, w)),
        );
        return [{ reply, takes: reply.to === check.to, gain }];
      });
      rows.sort((a, b) => Number(b.takes) - Number(a.takes) || a.gain - b.gain);
      return { check, reply: rows[0]?.reply ?? null };
    });
}

/**
 * 다른 체크 뒤에도 백이 퀸을 잡을 수 있으면, 그때 백이 무엇을 내주게 되는지: 「백 룩(b5)이 그 퀸을 잡아도(Rxb7) 흑 킹(a8)이
 * 되잡아(Kxb7), 정답보다 비숍을 하나 더 내줘요」. 말하지 않으면 「이래도 퀸을 얻는데 왜 오답인가」가
 * 남는다(2026-12-30 독자 점검). 잡을 수 없으면 빈 글
 */
function lureCost(pos: Position, move: Move, check: Move, reply: Move) {
  const p = applyMove(pos, check);
  const next = applyMove(p, reply);
  const queen = next.board.indexOf("bQ");
  const take = legalMoves(next).find((m) => m.to === queen);
  if (!take || queen !== check.to) return "";
  const taken = applyMove(next, take);
  const back = legalMoves(taken).find((m) => m.to === queen);
  if (!back) return "";
  const kind = (b: Board, at: number) => (b[at] as string)[1] as Kind;
  const gone = [kind(p.board, check.to), kind(next.board, take.from)];
  const bait = kind(pos.board, move.from);
  // 정답보다 적거나 같게 내주면 이 말이 거짓이다
  if (gone.reduce((n, k) => n + PIECE_POINTS[k], 0) <= PIECE_POINTS[bait])
    return "";
  // 정답이 내주는 기물 말고 하나만 더 내주면 그것만 짚는다
  const at = gone.indexOf(bait);
  const more =
    at >= 0
      ? `정답보다 ${obj(KIND_NAMES[gone[1 - at] as Kind])} 하나 더 내줘요.`
      : `백은 ${obj(kindsText(gone))} 주고 퀸을 얻어요. ${KIND_NAMES[bait]}만 주는 정답보다 많이 내줘요.`;
  return ` 백 ${subj(named(next.board, take.from))} 그 퀸을 잡아도(${moveToSan(next, take)}) 흑 ${subj(named(taken.board, back.from))} 되잡아(${moveToSan(taken, back)}), ${more}`;
}

/** 끌어들이기: 다른 체크로는 왜 안 되는지(`otherLures`)를 체크마다 한 줄로. 주된 수순이 나이트로 킹·퀸을 함께 노릴 때만 말한다 */
function otherLuresText(pos: Position, move: Move, line: MainLine): string[] {
  const after = applyMove(pos, move);
  const taken = sanToMove(after, line[0]);
  const next = taken && applyMove(after, taken);
  const fork = next && sanToMove(next, line[1]);
  if (
    !fork ||
    !royalForks(next).some((m) => m.from === fork.from && m.to === fork.to)
  )
    return [];
  const lines = otherLures(pos, move).flatMap(({ check, reply }) => {
    if (!reply) return [];
    const p = applyMove(pos, check);
    const san = moveToSan(p, reply);
    const who = named(p.board, reply.from);
    const at = ro(squareName(reply.to));
    const bait = obj(KIND_NAMES[(p.board[check.to] as string)[1] as Kind]);
    // 킹도 잡을 수 있으면, 킹으로 잡는 수를 떠올린 사람에게 흑이 그렇게 받지 않는다고 말한다(킹이 잡으면 포크가 될 수 있다,
    // 2026-12-30 HQ 리뷰)
    const kingToo =
      p.board[reply.from] !== "bK" &&
      legalMoves(p).some((r) => r.to === check.to && p.board[r.from] === "bK");
    const does =
      reply.to === check.to
        ? kingToo
          ? `흑은 킹이 아니라 ${ro(who)} 그 ${bait} 잡아요(${san}).`
          : `흑 ${subj(who)} 그 ${bait} 잡아요(${san}).`
        : p.board[reply.from] === "bK"
          ? `흑 ${subj(who)} ${at} 피해요(${san}).`
          : `흑 ${subj(who)} ${at} 가서 막아요(${san}).`;
    return [
      {
        said: `백 ${obj(named(pos.board, check.from))} ${ro(squareName(check.to))} 옮기면(${moveToSan(pos, check)}) ${does}`,
        cost: lureCost(pos, move, check, reply),
      },
    ];
  });
  return lines.map(({ said, cost }, i) =>
    i === 0
      ? `다른 체크로는 안 돼요. ${said} 그러면 나이트로 킹과 퀸을 함께 노릴 수 없어요.${cost}`
      : `${said} 이때도 함께 노릴 수 없어요.${cost}`,
  );
}

/**
 * 전술을 말로 풀어 준다: 무엇이 무엇을 노리고, 흑이 왜 다 지킬 수 없나. `line`은 문제 자료에 적은 주된 수순이고, 있으면 해설
 * 마지막 줄에 그 수순을 한 줄로 더한다(`mainLineText`, 길 비우기는 비운 칸을 지나는지까지). `more`가 있으면 그 줄에 흑이 되찾는
 * 수와 주고받은 기물(`thenText`)을 잇고, 다른 받기마다 잃는 기물(`othersText`)을 한 줄 더한다
 */
export function explainTactic(
  pos: Position,
  move: Move,
  tactic: Tactic,
  line?: MainLine,
  more?: LineMore,
): string[] {
  const why = tactic === "decoy" && line ? lureWhy(pos, move, line) : null;
  const taken = !!line && moverTaken(pos, move, line, more);
  const swap = tactic === "xray" && line ? guardSwapText(pos, move, line) : "";
  const text = shapeText(pos, move, tactic, taken, !!line, !!why).map((t, i) =>
    i === 1 && why
      ? [t, why].filter(Boolean).join(" ")
      : i === 1 && swap
        ? swap
        : t,
  );
  const after = applyMove(pos, move);
  // 정답 칸을 흑이 되잡으면 어떻게 되는지(`retake`)는 주된 수순 다음 줄에 셈과 함께 둔다. 가장 좋은 받기를 먼저 보이고 견주게
  // 한다(2026-12-14 독자 점검 둘째: 한 문단에 이어 쓰니 두 갈래 모두 Kh6이 나와 어느 것이 받기인지 안 보였다)
  const retakeSteps = more?.retake ? stepsFrom(after, more.retake) : null;
  const retakeTrade = more?.retake ? tradeOf(pos, move, more.retake) : null;
  const retake =
    retakeSteps && retakeTrade
      ? withSum(
          `흑이 ${squareName(move.to)}에서 되잡으면 더 잃어요. ${narrate(retakeSteps)}`,
          sumText(retakeTrade),
        )
      : null;
  // 사이에 끼우기에서 줄을 지키던 흑 기물이 끼어든 기물을 잡으면(`block`) 백이 무엇을 얻는지. 앞줄의 수순에 이어지는 수로
  // 읽히지 않게, 다른 갈래임을 첫머리에서 밝힌다(2026-12-30 리뷰)
  const blockSteps = more?.block ? stepsFrom(after, more.block) : null;
  const blockTrade = more?.block ? tradeOf(pos, move, more.block) : null;
  const [blockTake, ...blockRest] = blockSteps ?? [];
  const block =
    blockTake && blockTrade
      ? withSum(
          `흑이 다르게 받아 ${ro(pieceOf(blockTake))} 백 ${obj(targetOf(blockTake))} ${checks(blockTake) ? "잡으며 체크하면" : "잡으면"}(${blockTake.san}) ${narrate(blockRest)}`,
          sumText(blockTrade),
        )
      : null;
  const example = line
    ? mainLineText(
        after,
        line,
        tactic === "clearance" ? move.from : null,
        pos.board[move.to]?.[0] === "b"
          ? { at: move.to, name: named(pos.board, move.to) }
          : null,
        more,
        retake,
      )
    : null;
  if (!line || !example || text.length <= 1) return text;
  const then = more?.regain ? thenText(pos, move, line, more) : null;
  // 흑이 되찾지 않아도 주된 수순에서 흑이 백 기물을 잡았으면(되잡기·내주는 잡기) 주고받은 기물을 센다. 흑이 백 기물을 잡지 않는
  // 수순은 백이 잡은 기물이 곧 얻은 것이라 세지 않는다(2026-12-14 독자 점검: 셈 문장이 문제마다 있다 없다 했다)
  // 되잡았을 때의 셈(`retake`)과 견주도록 그 문제는 주된 수순도 센다
  const lineTrade = tradeOf(pos, move, [line[0], line[1]]);
  // 얻은 기물이 없는 수순은 셈 문장을 만들지 않는다(끌어들이기 해설에서 내준 기물을 흑이 잡고 백이
  // 끌려온 기물을 노리는 데서 수순이 끝나 「주고 을(를) 얻어요」로 깨졌다, 2026-12-16. 지금은 아래 `lureWin`이 잇는다)
  const sumLine =
    !then && lineTrade && (lineTrade.gave.length > 0 || retake)
      ? sumText(lineTrade)
      : "";
  // 끌어들이기의 주된 수순은 백이 노리는 데서 끝나, 무엇을 얻는지까지 잇는다(`lureWin`)
  const win =
    tactic === "decoy" && !then && lineTrade ? lureWin(pos, move, line) : null;
  const winText =
    win && lineTrade
      ? // 폰을 잡으며 노리는 수는 주된 수순 줄이 잡기만 말하므로 무엇을 함께 노리는지 여기서 잇는다
        `${lineTrade.got.length > 0 ? ` 그러면서 흑 ${obj(`${named(win.board, win.board.indexOf("bK"))}·${named(win.board, win.target)}`)} 함께 노려요(포크).` : ""} 흑은 체크부터 풀어야 해서, 그다음 백 ${subj(named(win.board, win.by))} 흑 ${obj(named(win.board, win.target))} 잡아요. ${sumText({ gave: lineTrade.gave, got: [...lineTrade.got, win.kind] })}`
      : "";
  const sum = winText || (sumLine ? ` ${sumLine}` : "");
  // 백이 잡은 기물을 흑이 잡을 수 있지만 그러면 더 잃는다(`guard`): 왜 흑이 잡지 않는지
  const end = stepsFrom(after, [line[0], line[1]]);
  const last = end?.[1];
  const guardSteps =
    more?.guard && last
      ? stepsFrom(applyMove(last.p, last.m), more.guard)
      : null;
  const guard = guardSteps
    ? ` ${sideOf(guardSteps[0] as Step)} ${subj(pieceOf(guardSteps[0] as Step))} 백 ${obj(targetOf(guardSteps[0] as Step))} 잡으면(${guardSteps[0]?.san}) 백 ${subj(pieceOf(guardSteps[1] as Step))} 되잡아(${guardSteps[1]?.san}) 흑이 더 잃어요.`
    : "";
  const only = tactic === "decoy" ? onlyWhy(after) : null;
  const others = more?.others
    ? ((tactic === "decoy" ? refuseText(after, move, more) : null) ??
      othersText(pos, move, line, more))
    : null;
  return [
    ...text,
    ...besideKingText(pos, move),
    // 셈은 보인 수순 바로 뒤에 둔다. 흑이 잡지 않는 까닭(`guard`)은 일어나지 않는 가정 수순이라, 그 뒤에 셈을 두면 가정 수순까지
    // 센 것으로 읽혔다(2026-12-14 #683 리뷰, overload-4)
    then
      ? `${example} ${then}`
      : `${only ? `${only} ` : ""}${example}${sum}${guard}${last && !win ? alsoText(last) : ""}`,
    ...(retake ? [retake] : []),
    ...(tactic === "interference" ? kingAwayText(pos, move, line) : []),
    ...(block ? [block] : []),
    ...(others ? [others] : []),
    ...(tactic === "overload" ? otherFirstText(pos, move) : []),
    ...(tactic === "xray" ? guardFirstText(pos, move) : []),
    ...(tactic === "decoy" ? otherLuresText(pos, move, line) : []),
  ];
}

/**
 * 사이에 끼우기의 주된 수순에서 지키는 기물을 잃은 흑 기물이 달아나면(interference-9 Nc7), 그 기물이 남아 있을 때 무엇이 잡는지가
 * 보이지 않는다. 흑 킹이 어디로 피해도 백의 같은 기물이 그 자리에서 잡으면 한 문장으로 말한다
 */
function kingAwayText(pos: Position, move: Move, line: MainLine): string[] {
  const after = applyMove(pos, move);
  const held = tacticsOf(pos, move).find((s) => s.tactic === "interference")
    ?.targets[0];
  if (held === undefined || sanToMove(after, line[0])?.from !== held) return [];
  const away = legalMoves(after).filter((r) => after.board[r.from] === "bK");
  const takes = away.map((r) => {
    const next = applyMove(after, r);
    return legalMoves(next)
      .filter((m) => m.to === held)
      .map((m) => ({ from: m.from, san: moveToSan(next, m) }));
  });
  const take = takes[0]?.find((t) =>
    takes.every((all) => all.some((o) => o.from === t.from && o.san === t.san)),
  );
  return take
    ? [
        `흑이 킹을 피하면 백 ${subj(named(after.board, take.from))} 흑 ${obj(named(after.board, held))} 잡아요(${take.san}).`,
      ]
    : [];
}

/**
 * 주된 수순의 마지막 백 수가 흑 기물을 잡으며 체크하고, 지키는 흑 기물이 없는 다른 흑 기물(폰·킹 말고)도 함께 노리면 그것을 한
 * 문장으로. 보인 셈보다 이득이 더 남아 있다는 뜻이다(overload-4 Qxb7+가 d5의 룩도 노림, 2026-12-28 HQ 리뷰)
 */
function alsoText({ p, m }: Step): string {
  const { board } = applyMove(p, m);
  if (!isBlack(p.board[m.to]) || !inCheck(board, "b")) return "";
  const loose = attacksFrom(board, m.to).filter(
    (t) =>
      blackPiece(board[t]) && board[t] !== "bP" && !attacked(board, t, "b"),
  );
  return loose.length > 0
    ? ` 백 ${topic(named(board, m.to))} 체크하면서 흑 ${loose.map((t) => named(board, t)).join("·")}도 노려요.`
    : "";
}

/** 정답 뒤 흑이 둘 수 있는 수가 하나뿐인가 */
const onlyReply = (pos: Position, move: Move) =>
  legalMoves(applyMove(pos, move)).length === 1;

/** 해설이 보이는 주된 수순(되찾는 수까지)에서 정답으로 옮긴 기물이 흑에게 잡히는가 */
export function moverTaken(
  pos: Position,
  move: Move,
  line: MainLine,
  more: LineMore = {},
): boolean {
  let at = move.to;
  const steps = stepsFrom(applyMove(pos, move), [
    line[0],
    line[1],
    ...(more.regain ?? []),
  ]);
  for (const { p, m } of steps ?? []) {
    if (p.turn === "b" && m.to === at) return true;
    if (m.from === at) at = m.to;
  }
  return false;
}

/** 과부하에서 다른 하나부터 잡는 백 수 하나와 그 수가 정답만 못한 까닭(`otherFirst`) */
export interface OtherFirst {
  take: Move;
  reply: Move;
  why: "counter" | "dear" | "check" | "away";
  hit?: number | null;
  then: Move[];
  points: number;
}

/**
 * 과부하에서 정답이 잡는 기물(X) 말고 다른 하나부터 잡으면 왜 얻는 것이 적은가. 그 기물을 잡는 백 수마다 하나씩, 판에서 찾는다:
 * - counter: 남은 X가 백 기물을 잡아 이득을 본다
 * - dear: 지키던 기물이 되잡아 백은 더 비싼 기물을 잃는다(그 뒤 X를 잡아도 모자란다)
 * - check: 지키던 기물이 체크하며 되잡는다. 체크를 어떻게 풀어도 X가 `hit`의 백 기물을 잡거나(`hit`이 null이 아님), X가 안전한 칸으로
 *   갈 수 있다(null)
 * - away: 흑이 X를 잡을 백 기물을 잡아, X를 잡을 백 기물이 없어진다
 * `then`은 해설이 이어서 말하는 수들: 백이 그 칸을 되잡고 흑이 다시 잡는 둘, 또는 `dear`에서 백이 X를 잡는 하나. `points`는 말한
 * 잡기까지 주고받은 기물 점수(백이 얻으면 0보다 큼).
 * 어느 것도 아닌 수가 있으면 빈 목록(까닭을 말하지 못한다). 2026-12-29 HQ 리뷰
 */
export function otherFirst(pos: Position, move: Move): OtherFirst[] {
  type Row = Omit<OtherFirst, "then" | "points">;
  /** 되잡힌 칸을 백이 되잡고 흑이 다시 잡는 두 수. 둘 가운데 하나라도 없으면 빈 목록 */
  const again = (p: Position, at: number): Move[] => {
    const w = legalMoves(p).find((m) => m.to === at);
    const b = w && legalMoves(applyMove(p, w)).find((m) => m.to === at);
    return w && b ? [w, b] : [];
  };
  const finish = (r: Row): OtherFirst => {
    const replied = applyMove(applyMove(pos, r.take), r.reply);
    const onX =
      r.why === "dear" &&
      legalMoves(replied).find((m) => m.to === x && see(replied.board, m) > 0);
    const then = onX
      ? [onX]
      : r.why === "dear" || r.why === "counter"
        ? again(replied, r.reply.to)
        : [];
    let points = r.hit == null ? 0 : -worth(replied.board[r.hit] as string);
    let cur = pos;
    for (const m of [r.take, r.reply, ...then]) {
      const cell = cur.board[m.to] as string;
      if (cell !== "") points += (cell[0] === "b" ? 1 : -1) * worth(cell);
      cur = applyMove(cur, m);
    }
    return { ...r, then, points };
  };
  const shape = tacticsOf(pos, move).find((s) => s.tactic === "overload");
  const other = shape?.targets[1];
  const x = move.to;
  const row = (take: Move): Row | null => {
    const next = applyMove(pos, take);
    const replies = legalMoves(next);
    const wins = (p: Position, m: Move) =>
      p.board[m.to] !== "" && see(p.board, m) > 0;
    const counter = replies.find(
      (r) => r.from === x && r.to !== other && wins(next, r),
    );
    if (counter) return { take, reply: counter, why: "counter" };
    const back = replies.find((r) => r.from === shape?.guard && r.to === other);
    const price = (at: number) => VALUE[(pos.board[at] as string)[1] as Kind];
    const taken = back && applyMove(next, back);
    // 되잡힌 뒤 X까지 잡아도 잃은 기물이 더 비쌀 때만
    if (
      taken &&
      price(take.from) >
        price(take.to) + Math.max(0, bestCaptureSee(asTurn(taken, "w"), x))
    )
      return { take, reply: back, why: "dear" };
    if (back && taken && inCheck(taken.board, "w")) {
      const later = legalMoves(taken).map((w) => applyMove(taken, w));
      const from = (p: Position) => legalMoves(p).filter((m) => m.from === x);
      const hit = taken.board.findIndex(
        (c, at) =>
          c[0] === "w" &&
          later.every((p) => from(p).some((m) => m.to === at && wins(p, m))),
      );
      const safe = (p: Position) =>
        from(p).some((m) => bestCaptureSee(applyMove(p, m), m.to) <= 0);
      if (later.length > 0 && hit >= 0)
        return { take, reply: back, why: "check", hit };
      if (later.length > 0 && later.every(safe))
        return { take, reply: back, why: "check", hit: null };
    }
    const away = replies.find(
      (r) =>
        r.to === move.from &&
        wins(next, r) &&
        !attacked(applyMove(next, r).board, x, "w"),
    );
    return away ? { take, reply: away, why: "away" } : null;
  };
  const rows = legalMoves(pos)
    .filter((m) => m.to === other)
    .map(row);
  return rows.every((r) => r !== null) ? rows.map(finish) : [];
}

/**
 * 과부하: 다른 하나부터 잡으면 정답만 못한 까닭(`otherFirst`)을 잡는 수마다 한 줄로. 어느 수로 잡아도 기물 점수로 폰 둘 이상
 * 손해면 그렇게 말하고, 아니면 정답만큼 얻지 못한다고만 한다. 말할 것이 없으면 빈 목록
 */
function otherFirstText(pos: Position, move: Move): string[] {
  const rows = otherFirst(pos, move);
  const at = rows[0]?.take.to;
  if (at === undefined) return [];
  const other = named(pos.board, at);
  const x = named(pos.board, move.to);
  const why = (r: OtherFirst): string => {
    const next = applyMove(pos, r.take);
    const san = moveToSan(next, r.reply);
    const hunter = `흑 ${subj(named(next.board, r.reply.from))}`;
    const hit = `백 ${obj(named(next.board, r.reply.to))}`;
    if (r.why === "check") {
      const loss =
        r.hit == null
          ? `흑이 ${obj(x)} 살릴 수 있어요.`
          : `흑 ${subj(x)} 백 ${obj(named(next.board, r.hit))} 잡아요.`;
      return `${hunter} 체크하며 되잡아요(${san}). 체크를 푸는 사이 ${loss}`;
    }
    if (r.why === "away")
      return `${hunter} ${hit} 잡아(${san}), ${obj(x)} 잡을 백 기물이 없어져요.`;
    const replied = applyMove(next, r.reply);
    const lost = KIND_NAMES[(pos.board[r.take.from] as string)[1] as Kind];
    const took = `${hunter} ${r.why === "dear" ? "되잡아요" : `${hit} 잡아요`}(${san}).`;
    const [w, b] = r.then;
    if (!w)
      return r.why === "dear"
        ? `${hunter} 되잡아(${san}) 더 비싼 ${obj(lost)} 잃어요.`
        : took;
    if (!b)
      return `${took} ${x}까지 잡아도(${moveToSan(replied, w)}) ${lost}값에 못 미쳐요.`;
    const last = applyMove(replied, w);
    // 백이 그 칸을 되잡을 수 있어 보이면 흑이 다시 잡는 것까지 말한다(overload-1, 2026-12-29 독자 점검·HQ 리뷰)
    return `${took} 백이 다시 잡아도(${moveToSan(replied, w)}) 흑 ${subj(named(last.board, b.from))} 또 잡아요(${moveToSan(last, b)}).`;
  };
  // 폰 하나 차이는 이어지는 폰 잡기로 메워져 손해라고 하지 않는다(overload-9: 퀸을 주고 나이트·룩, 넉 수 앞까지 세면 본전)
  const loses = rows.every((r) => r.points <= -2);
  return rows.map((r, i) => {
    const by = ro(named(pos.board, r.take.from));
    const san = moveToSan(pos, r.take);
    return i === 0
      ? `${other}부터 잡으면 ${loses ? "오히려 손해예요" : "정답만큼 얻지 못해요"}. 백 ${by} 잡으면(${san}) ${why(r)}`
      : `백 ${by} 잡아도(${san}) ${why(r)}`;
  });
}

/**
 * 엑스레이: 지키던 흑 기물이 되잡고 줄 너머 백 기물이 다시 잡는 두 수. 되잡을 수 없는 판(지키던 기물이 킹 앞에 묶임 등)이면
 * null. 여기까지의 셈이 부풀지 않았는지는 bench가 본다(`tactic-gain.ts` `xrayProblems`)
 */
export function guardSwap(pos: Position, move: Move): [Move, Move] | null {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === "xray");
  const after = applyMove(pos, move);
  const back = legalMoves(after).find(
    (m) => m.from === shape?.guard && m.to === move.to,
  );
  if (!back) return null;
  const taken = applyMove(after, back);
  const again = legalMoves(taken).find(
    (m) => m.from === shape?.by && m.to === move.to,
  );
  return again ? [back, again] : null;
}

/**
 * 엑스레이 둘째 줄에 되잡기의 수 표기와 셈을 붙인 글. 주된 수순이 이미 그 되잡기를 보이고 세면(흑이 정답 칸을 되잡음) 빈 글이다.
 * 흑이 되잡지 않는 수순만 보이면 엑스레이로 무엇을 얻는지 해설 어디에도 없었다(xray-9, 2026-12-30 리뷰)
 */
function guardSwapText(pos: Position, move: Move, line: MainLine): string {
  const after = applyMove(pos, move);
  if (sanToMove(after, line[0])?.to === move.to) return "";
  const moves = guardSwap(pos, move);
  if (!moves) return "";
  const [back, again] = moves;
  const taken = applyMove(after, back);
  const sans = [moveToSan(after, back), moveToSan(taken, again)];
  const trade = tradeOf(pos, move, sans);
  if (!trade) return "";
  return `흑 ${subj(named(after.board, back.from))} ${squareName(move.to)}에서 잡으면(${sans[0]}) 길이 열려 백 ${subj(named(taken.board, again.from))} 다시 잡아요(${sans[1]}). ${sumText(trade).replace("여기까지 ", "")}`;
}

/** 엑스레이에서 지키던 흑 기물부터 잡는 백 수 하나와, 흑이 가장 이득을 보는 잡기, 이어지는 잡기들 */
export interface GuardFirst {
  take: Move;
  reply: Move;
  then: Move[];
  gave: Kind[];
  got: Kind[];
}

/**
 * 엑스레이: 지키던 흑 기물이 정답이 잡는 기물보다 비싸면 「그것부터 잡으면 안 되나」가 먼저 떠오른다(2026-12-30 리뷰). 그 기물을
 * 잡는 백 수마다 흑의 가장 좋은 잡기(이득이 같으면 그 뒤 백이 덜 잡는 것)를 찾는다.
 * - 그 칸을 되잡으면 이득인 잡기가 그 칸에서 끝날 때까지 잇는다
 * - 다른 백 기물을 잡으면, 백이 되잡고 흑이 처음 잡은 백 기물까지 잡는 두 수를 잇는다(둘 다 이득일 때만)
 * 주고받은 기물 점수가 엑스레이가 얻는 것(정답이 잡은 기물과 지키던 기물을 얻고 옮긴 기물을 줌)보다 적지 않거나 흑이 이득 보는
 * 잡기가 없는 수, 이어지는 잡기가 셋을 넘는 수가 하나라도 있으면 빈 목록(까닭을 말하지 못한다)
 */
export function guardFirst(pos: Position, move: Move): GuardFirst[] {
  const guard = tacticsOf(pos, move).find((s) => s.tactic === "xray")?.guard;
  if (guard === undefined) return [];
  const price = (at: number) =>
    PIECE_POINTS[(pos.board[at] as string)[1] as Kind];
  if (price(guard) <= price(move.to)) return [];
  const payoff = price(guard) + price(move.to) - price(move.from);
  /** 이득을 보는 잡기들, 이득이 큰 차례 */
  const wins = (p: Position) =>
    legalMoves(p)
      .filter((m) => p.board[m.to] !== "" && see(p.board, m) > 0)
      .map((m) => ({ m, v: see(p.board, m) }))
      .sort((a, b) => b.v - a.v);
  const on = (p: Position, at: number) => wins(p).find((x) => x.m.to === at)?.m;
  const row = (take: Move): GuardFirst | null => {
    const next = applyMove(pos, take);
    const all = wins(next);
    const reply = all
      .filter((x) => x.v === all[0]?.v)
      .map(({ m }) => ({ m, left: wins(applyMove(next, m))[0]?.v ?? 0 }))
      .sort((a, b) => a.left - b.left)[0]?.m;
    if (!reply) return null;
    const then: Move[] = [];
    let cur = applyMove(next, reply);
    const add = (m: Move) => {
      then.push(m);
      cur = applyMove(cur, m);
    };
    if (reply.to === guard)
      for (let m = on(cur, guard); m; m = on(cur, guard)) add(m);
    else {
      const w = on(cur, reply.to);
      const b = w && on(applyMove(cur, w), guard);
      if (w && b) {
        add(w);
        add(b);
      }
    }
    // 해설(`guardFirstText`)은 이어지는 잡기를 둘까지 적는다. 더 이어지면 적은 수순과 셈이 어긋난다
    if (then.length > 2) return null;
    const gave: Kind[] = [];
    const got: Kind[] = [];
    let p = pos;
    for (const m of [take, reply, ...then]) {
      const cell = p.board[m.to] as string;
      (cell[0] === "w" ? gave : got).push(cell[1] as Kind);
      p = applyMove(p, m);
    }
    return points(got) - points(gave) < payoff
      ? { take, reply, then, gave, got }
      : null;
  };
  const rows = legalMoves(pos)
    .filter((m) => m.to === guard)
    .map(row);
  return rows.every((r) => r !== null) ? rows : [];
}

/**
 * 엑스레이: 지키던 기물부터 잡는 수가 모두 두 점 넘게 잃으면 「오히려 손해예요」라고 한다(과부하 `otherFirstText`와 같은 기준). bench가
 * 기물 셈으로도 잃는지 본다(`tactic-gain.ts` `xrayProblems`)
 */
export const guardFirstLoses = (rows: readonly GuardFirst[]): boolean =>
  rows.length > 0 && rows.every((r) => points(r.got) - points(r.gave) <= -2);

/**
 * 엑스레이: 지키던 기물부터 잡아도 얻기는 하지만 정답이 잡는 기물은 못 얻는 수인가. 그러면 해설이 「정답은 나이트까지 얻어요」로 차이를
 * 말한다. 정답이 정말 그 기물 값만큼 더 얻는지는 bench가 본다
 */
export const guardFirstMisses = (r: GuardFirst, move: Move): boolean =>
  points(r.got) > points(r.gave) &&
  [r.reply, ...r.then].every((m) => m.to !== move.to);

/** 「퀸끼리 바꾸고 비숍만 얻어요」처럼 같은 종류를 서로 바꾼 것을 따로 말한 셈. 손해면 「백은」으로 여는 문장이다 */
function swapText(gave: readonly Kind[], got: readonly Kind[]): string {
  const rest = [...got];
  const swapped: Kind[] = [];
  const lost: Kind[] = [];
  for (const k of gave) {
    const i = rest.indexOf(k);
    if (i < 0) lost.push(k);
    else swapped.push(...rest.splice(i, 1));
  }
  // 「퀸·룩끼리」는 퀸과 룩을 맞바꾼 것으로 읽힌다(2026-12-30 리뷰)
  const kinds = [...new Set(swapped)].map((k) => KIND_NAMES[k]);
  const both =
    kinds.length > 1
      ? `${kinds.map((k) => `${topic(k)} ${k}끼리`).join(", ")} `
      : kinds.length === 1
        ? `${kinds[0]}끼리 `
        : "";
  if (lost.length === 0)
    return rest.length === 0
      ? `${both}바꾸는 데 그쳐요.`
      : `${both ? `${both}바꾸고 ` : ""}${kindsText(rest)}만 얻어요.`;
  const lead = both ? `${both}바꾸고, ` : "";
  // 앞 문장의 주어가 흑이라, 잃는 쪽이 백임을 밝힌다
  if (rest.length === 0) return `백은 ${lead}${obj(kindsText(lost))} 잃어요.`;
  return points(lost) > points(rest)
    ? `백은 ${lead}${obj(kindsText(lost))} 주고 ${obj(kindsText(rest))} 얻어요.`
    : `${lead}${obj(kindsText(lost))} 주고 ${obj(kindsText(rest))} 얻는 데 그쳐요.`;
}

/** 엑스레이: 지키던 흑 기물부터 잡으면 정답만 못한 까닭(`guardFirst`)을 잡는 수마다 한 줄로 */
function guardFirstText(pos: Position, move: Move): string[] {
  const rows = guardFirst(pos, move);
  const lead = guardFirstLoses(rows)
    ? "오히려 손해예요."
    : "정답만큼 얻지 못해요.";
  return rows.map((r, i) => {
    const { take, reply, then, gave, got } = r;
    const next = applyMove(pos, take);
    const replied = applyMove(next, reply);
    const hunter = `흑 ${subj(named(next.board, reply.from))}`;
    const back = reply.to === take.to;
    const does = `${back ? "" : `백 ${obj(named(next.board, reply.to))} `}${inCheck(replied.board, "w") ? "체크하며 " : ""}${back ? "되잡아" : "잡아"}`;
    const san = moveToSan(next, reply);
    const swap = swapText(gave, got);
    const sum =
      i === rows.length - 1 && guardFirstMisses(r, move)
        ? `${swap} 정답은 ${named(pos.board, move.to)}까지 얻어요.`
        : swap;
    /** 흑이 잡는 수 뒤에 셈을 잇는다. 「백은」으로 여는 셈은 새 문장이다 */
    const close = (s: string) =>
      sum.startsWith("백은") ? `요(${s}). ${sum}` : `(${s}) ${sum}`;
    const [w, b] = then;
    const last = w && applyMove(replied, w);
    const rest = !w
      ? close(san)
      : !b || !last
        ? `요(${san}). 백이 다시 잡아도(${moveToSan(replied, w)}) ${sum}`
        : back
          ? `요(${san}). 백이 다시 잡아도(${moveToSan(replied, w)}) 흑 ${subj(named(last.board, b.from))} 또 잡아${close(moveToSan(last, b))}`
          : `요(${san}). 백이 되잡아도(${moveToSan(replied, w)}) 흑 ${subj(named(last.board, b.from))} 백 ${named(last.board, b.to)}까지 잡아${close(moveToSan(last, b))}`;
    const by = ro(named(pos.board, take.from));
    const said = `(${moveToSan(pos, take)}) ${hunter} ${does}${rest}`;
    return i === 0
      ? `흑 ${named(pos.board, take.to)}부터 잡으면 ${lead} 백 ${by} 잡으면${said}`
      : `백 ${by} 잡아도${said}`;
  });
}

/** 과부하: 정답이 잡은 기물이 그 기물보다 비싼 백 기물도 노리고 있었고, 잡은 뒤 노리는 흑 기물이 없으면 그것을 한 줄로 */
function rescuedText(pos: Position, move: Move): string[] {
  const after = applyMove(pos, move).board;
  const price = (at: number) => VALUE[(pos.board[at] as string)[1] as Kind];
  return attacksFrom(pos.board, move.to)
    .filter(
      (t) =>
        t !== move.from &&
        pos.board[t]?.[0] === "w" &&
        pos.board[t] !== "wK" &&
        price(t) > price(move.to) &&
        !attacked(after, t, "b"),
    )
    .map(
      (t) =>
        `잡은 ${topic(named(pos.board, move.to))} 백 ${named(pos.board, t)}도 노리고 있었어요. 이제 ${obj(KIND_NAMES[(pos.board[t] as string)[1] as Kind])} 노리는 흑 기물은 없어요.`,
    );
}

/**
 * 정답으로 옮긴 기물이 흑 킹 바로 옆에 섰고 다른 백 기물이 지키면, 킹이 왜 잡지 못하는지 한 줄(2026-12-29 HQ 리뷰, intermezzo-11
 * Qf4+). 지키지 않아 킹이 잡을 수 있는 문제는 주된 수순이 그 잡기를 말한다
 */
function besideKingText(pos: Position, move: Move): string[] {
  const { board } = applyMove(pos, move);
  const king = board.indexOf("bK");
  const guards = board.flatMap((c, at) =>
    c[0] === "w" && attacksFrom(board, at).includes(move.to)
      ? [named(board, at)]
      : [],
  );
  return attacksFrom(board, king).includes(move.to) && guards.length > 0
    ? [
        `${topic(named(board, move.to))} 백 ${subj(guards.join("·"))} 지켜서 흑 킹이 잡을 수 없어요.`,
      ]
    : [];
}

/** 중간 수: 바로 잡으면 어떻게 되는지 한 문장(`hastyLoss`). 말할 것이 없으면 빈 목록 */
function hastyText(pos: Position, move: Move): string[] {
  const loss = hastyLoss(pos, move);
  if (!loss) return [];
  const next = applyMove(pos, loss.take);
  const taken = named(pos.board, loss.take.to);
  const hunter = named(next.board, loss.reply.from);
  const checker = named(pos.board, move.from);
  const mover = KIND_NAMES[(pos.board[move.from] as string)[1] as Kind];
  const san = moveToSan(next, loss.reply);
  return [
    loss.check
      ? `바로 흑 ${obj(taken)} 잡으면(${moveToSan(pos, loss.take)}), 흑 ${subj(hunter)} ${ro(squareName(loss.reply.to))} 가서 체크하며(${san}) 백 ${obj(checker)} 함께 노려요. 먼저 ${obj(mover)} ${ro(squareName(move.to))} 옮겨 체크해 두면, 나중에 흑 ${subj(KIND_NAMES[(next.board[loss.reply.from] as string)[1] as Kind])} ${squareName(loss.reply.to)}에서 체크해도 ${topic(mover)} 노리지 못해요.`
      : `바로 흑 ${obj(taken)} 잡으면(${moveToSan(pos, loss.take)}), 흑 ${subj(hunter)} 백 ${obj(checker)} 잡으며 빠져나가요(${san}).`,
  ];
}

/**
 * 발견 공격에서 길이 열린 기물도 옮긴 기물도 같은 흑 기물 하나를 노리는가. 그러면 「두 노림을 한 번에 막지 못해요」가 맞지 않는다.
 * `held`는 그 기물이 옮긴 기물과 흑 킹 사이의 줄을 벗어날 수 없고, 줄을 따라 어디로 옮겨도 백이 잡는지
 */
export function sameTarget(
  pos: Position,
  move: Move,
): { at: number; king: number; held: boolean } | null {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === "discovered");
  const next = applyMove(pos, move);
  const hit = attacksFrom(next.board, move.to).filter(
    (t) => isBlack(next.board[t]) && next.board[t]?.[1] !== "P",
  );
  const at = hit[0];
  if (
    !shape ||
    at === undefined ||
    [...hit, ...shape.targets].some((t) => t !== at)
  )
    return null;
  const king = next.board.indexOf("bK");
  const line = between(move.to, king);
  const held =
    aligned(move.to, king) &&
    line.includes(at) &&
    line.every((s) => s === at || next.board[s] === "") &&
    legalMoves(next)
      .filter((r) => r.from === at)
      .every(
        (r) =>
          (r.to === move.to || line.includes(r.to)) &&
          attacked(applyMove(next, r).board, r.to, "w"),
      );
  return { at, king, held };
}

/**
 * 전술 모양을 말로(무엇이 무엇을 노리고 흑이 왜 다 지킬 수 없나). 주된 수순 줄은 `explainTactic`이 붙인다. `taken`은 그
 * 수순에서 정답으로 옮긴 기물이 잡히는지. `withLine`이면 주된 수순 줄이 이어지므로, 끌어들이기에서 같은 수를 두 번 말하지 않는다
 */
function shapeText(
  pos: Position,
  move: Move,
  tactic: Tactic,
  taken: boolean,
  withLine: boolean,
  lured: boolean,
): string[] {
  const after = applyMove(pos, move).board;
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  const san = moveToSan(pos, move);
  const mover = KIND_NAMES[(after[move.to] as string)[1] as Kind];
  const head = `${obj(moverName(pos, move))} ${ro(squareName(move.to))}(${san})`;
  if (!shape) return [head];
  const targets = shape.targets.map((t) => named(after, t)).join("·");
  switch (tactic) {
    case "fork": {
      // 킹이 끼면 「하나만 지킬 수 있다」가 아니라 체크부터 풀어야 해서 다른 기물을 돌볼 수 없다(2026-12-14 독자 점검, fork-6·8)
      const others = shape.targets.filter((t) => after[t] !== "bK");
      return [
        `${head}: ${obj(targets)} 함께 노려요(포크).`,
        others.length < shape.targets.length
          ? // 흑이 그 기물로 체크를 풀기도 해(fork-6 Qxf3) 칸은 적지 않는다
            `킹이 체크를 받아 흑은 체크부터 풀어야 해서, 그다음 백이 흑 ${obj(others.map((t) => KIND_NAMES[(after[t] as string)[1] as Kind]).join("·"))} 잡을 수 있어요.`
          : "흑은 한 번에 하나만 지킬 수 있어 다른 하나를 잃어요.",
      ];
    }
    case "pin":
      return [
        `${head}: ${obj(named(after, shape.targets[0] as number))} 노려요. 뒤에 ${subj(named(after, shape.back as number))} 있어 비킬 수 없어요(핀).`,
        after[shape.back as number] !== "bK"
          ? "앞 기물이 비키면 뒤의 값이 더 높은 기물을 잡아요."
          : legalMoves(applyMove(pos, move)).some(
                (r) => r.from === shape.targets[0],
              )
            ? "뒤에 킹이 있으면 앞 기물은 그 줄을 벗어날 수 없어요. 줄을 따라 옮겨도 백이 그 칸에서 잡아요."
            : "뒤에 킹이 있으면 앞 기물은 그 줄 위로만 갈 수 있는데, 갈 칸이 없어 아예 움직일 수 없어요.",
      ];
    case "skewer":
      return [
        `${head}: ${obj(named(after, shape.targets[0] as number))} 노려요. 비키면 뒤의 ${obj(named(after, shape.back as number))} 잡아요(스큐어).`,
        // 앞이 킹이면 피하는 까닭은 값이 아니라 체크다(킹은 묶음 소개의 값 차례에 없다, 2026-12-13 독자 점검)
        after[shape.targets[0] as number] === "bK"
          ? "앞 기물이 킹이라 체크예요. 킹은 피할 수밖에 없어요."
          : "핀과 반대로 앞에 값이 더 높은 기물이 있어, 피할 수밖에 없어요.",
      ];
    case "discovered": {
      const same = sameTarget(pos, move);
      return [
        `${head}: 길이 열려 ${subj(named(after, shape.by))} ${obj(targets)} 노려요(발견 공격).`,
        ...(same
          ? [
              `옮긴 ${mover}도 같은 ${obj(named(after, same.at))} 노려요.${
                same.held
                  ? ` ${named(after, same.at)} 뒤에 흑 ${subj(named(after, same.king))} 있어 ${topic(KIND_NAMES[after[same.at]?.[1] as Kind])} 그 줄을 떠날 수 없고, 줄 위 어디로 옮겨도 백이 잡아요.`
                  : ""
              }`,
            ]
          : [
              `옮긴 ${mover}도 흑 ${obj(
                attacksFrom(after, move.to)
                  .filter((t) => isBlack(after[t]) && after[t]?.[1] !== "P")
                  .map((t) => named(after, t))
                  .join("·"),
              )} 노려, 흑은 두 노림을 한 번에 막지 못해요.`,
            ]),
      ];
    }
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
        ...rescuedText(pos, move),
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
      // 체크하기 전 판에서 그 기물을 노리는 흑 기물을 밝힌다(예전 「체크하는 백 비숍(g5)은 지금 흑에게 노려져」는 체크하기 전인데
      // 「체크하는」이고 누가 노리는지 없었다, 2026-12-14 독자 점검 둘째)
      const hunters = pos.board.flatMap((c, at) =>
        isBlack(c) && attacksFrom(pos.board, at).includes(move.from)
          ? [named(pos.board, at)]
          : [],
      );
      return [
        `${head}: 지금 잡으면 이득인 흑 ${obj(left)} 바로 잡지 않고 체크부터 해요(중간 수).`,
        // 체크한 기물이 주된 수순에서 잡히면 「체크하며 피해요」가 뒤의 수순과 어긋나 말하지 않는다
        ...(intermezzoWhy(pos, move) && !taken
          ? [
              `체크할 백 ${topic(checker)} 지금 흑 ${subj(hunters.join("·"))} 노리고 있어, 그대로 두고 다른 수를 두면 잃어요. 그래서 먼저 체크하며 피해요.`,
            ]
          : hastyText(pos, move)),
        // 흑의 수가 하나뿐이면 「어떻게 풀어도」라 하지 않는다(주된 수순 줄이 「흑이 둘 수 있는 수는 하나뿐이에요」라고 말한다,
        // 2026-12-14 처음 보는 독자 점검)
        `흑이 체크를 ${onlyReply(pos, move) ? "풀어도" : "어떻게 풀어도"} ${topic(left)} 그 자리에 남아 백이 잡을 수 있어요.`,
      ];
    }
    case "decoy": {
      const at = squareName(move.to);
      const afterPos = applyMove(pos, move);
      const follow = legalMoves(afterPos)
        .filter((r) => r.to === move.to)
        .map((r) => {
          const next = applyMove(afterPos, r);
          const f = lureFollows(next, move.to)[0];
          return f
            ? `${moveToSan(afterPos, r)} 뒤에는 ${ro(moveToSan(next, f))} 그 기물을 노려요.`
            : `${moveToSan(afterPos, r)} 뒤에 노리는 수가 없어요.`;
        });
      // 끌려온 기물을 노리는 수는 바로 다음 주된 수순 줄이 말하므로, 여기서는 무엇이 끌려오는지만 말한다(2026-12-27 독자 점검: 어느
      // 기물인지 없고 다음 줄과 겹쳤다). 왜 그 칸인지(`lureWhy`)를 이어 말하면 둘째 문장은 되풀이라 넣지 않는다(2026-12-30 HQ 리뷰)
      const taker = legalMoves(afterPos).find((r) => r.to === move.to);
      const pulled =
        KIND_NAMES[(afterPos.board[taker?.from ?? -1]?.[1] ?? "K") as Kind];
      return [
        `${head}: ${obj(KIND_NAMES[(pos.board[move.from]?.[1] ?? "P") as Kind])} 내주어 흑 ${obj(pulled)} 그 칸으로 불러들여요(끌어들이기).`,
        withLine && follow.length === 1
          ? lured
            ? ""
            : `흑이 ${at}에서 잡으면 흑 ${subj(pulled)} 그 칸으로 끌려와요.`
          : `흑이 ${at}에서 잡으면 그 칸에 끌려온 흑 기물을 다음 수로 노려요. ${follow.join(" ")}`,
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
      const only = onlyReply(pos, move);
      const reply = checking
        ? only
          ? "체크를 풀면"
          : "체크를 어떻게 풀어도"
        : only
          ? "수를 두면"
          : "어떻게 두어도";
      return [
        `${head}: ${checking ? "체크하며 " : ""}${obj(cleared)} 비워요(길 비우기).`,
        `흑이 ${reply} 백 ${subj(helper)} 비운 ${obj(cleared)} 써서 기물을 얻어요.`,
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
