import { see } from "@game/chess-ai";
import {
  applyMove,
  attacked,
  type Board,
  inBounds,
  inCheck,
  indexOf,
  KIND_NAMES,
  type Kind,
  legalMoves,
  type Move,
  moveToSan,
  PIECE_POINTS,
  type Position,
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
  | "intermezzo";

export const TACTIC_NAMES: Record<Tactic, string> = {
  fork: "포크",
  pin: "핀",
  skewer: "스큐어",
  discovered: "발견 공격",
  undermining: "지키는 기물 없애기",
  overload: "과부하",
  interference: "사이에 끼우기",
  intermezzo: "중간 수",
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
  /** 지키는 기물 없애기·과부하·사이에 끼우기: 지키던 흑 기물이 수 앞 판에서 서 있던 칸 */
  guard?: number;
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
function between(a: number, b: number): number[] {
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
  const after = applyMove(pos, move).board;
  const to = move.to;
  const mover = after[to] ?? "";
  const shapes: TacticShape[] = [
    ...underminingShapes(pos, move, after),
    ...overloadShapes(pos, move, after),
    ...interferenceShapes(pos, move, after),
    ...intermezzoShapes(pos, move),
  ];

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

/** 전술을 말로 풀어 준다: 무엇이 무엇을 노리고, 흑이 왜 다 지킬 수 없나 */
export function explainTactic(
  pos: Position,
  move: Move,
  tactic: Tactic,
): string[] {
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
        after[shape.back as number] === "bK"
          ? "뒤에 킹이 있으면 앞 기물은 아예 움직일 수 없어, 묶인 채로 잡혀요."
          : "앞 기물이 비키면 뒤의 값이 더 높은 기물을 잡아요.",
      ];
    case "skewer":
      return [
        `${head}: ${objOf(after, shape.targets[0] as number)} 노려요. 비키면 뒤의 ${objOf(after, shape.back as number)} 잡아요(스큐어).`,
        "핀과 반대로 앞에 값이 더 높은 기물이 있어, 피할 수밖에 없어요.",
      ];
    case "discovered":
      return [
        `${head}: 길이 열려 ${subjOf(after, shape.by)} ${targets}${hasBatchim(KIND_NAMES[(after[shape.targets.at(-1) as number] as string)[1] as Kind]) ? "을" : "를"} 노려요(발견 공격).`,
        "옮긴 기물도 다른 곳을 노려, 흑은 두 노림을 한 번에 막지 못해요.",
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
      const left = named(pos.board, shape.targets[0] as number);
      return [
        `${head}: 지금 잡으면 이득인 흑 ${obj(left)} 바로 잡지 않고 체크부터 해요(중간 수).`,
        `흑이 체크를 어떻게 풀어도 ${topic(left)} 그 자리에 남아 백이 잡을 수 있어요.`,
      ];
    }
  }
}
