/*
 * 전술 문제를 깊게 읽기(2026-12-27 HQ 정함). 문제를 고르는 기물 셈은 몇 수 앞까지만 보고 되풀이를 모른다. 그래서 정답이 곧 지거나
 * 얻은 기물을 되잃는 문제, 다른 수로 더 빨리 메이트가 되는 문제 여섯(`RETIRED_TACTIC_IDS`)이 섞여 들어왔다. 까닭은 docs/26 6절
 * 「깊은 읽기」. 여기서는 고수 탐색으로 첫 수마다 끝까지 더 읽는다: 되풀이는 비김으로 세고, 읽는 판 수를 정해 두어 다시 돌리면
 * 같은 값이 나온다. 문제 하나에 15초에서 2분이 걸려 단위 시험은 이 읽기를 하지 않고 기록
 * (`tactics-deep-checked.json`, bench `tactics-deep.strength.ts`)만 본다.
 */
import {
  hashOf,
  MASTER_TUNING,
  MATE,
  material,
  newExpertContext,
  searchExpert,
} from "@game/chess-ai";
import {
  applyMove,
  inCheck,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
  positionKey,
} from "@game/chess-engine";

import { CHESS_PUZZLE_SETS } from "./puzzles";

/** 처음 읽는 판 수와, 의심스러울 때 다시 읽는 판 수 */
export const DEEP_NODES = { first: 3_000_000, again: 25_000_000 } as const;

/** 다른 첫 수로 이 수 안에 메이트가 되면 문제로 쓰지 않는다 */
export const OTHER_MATE_MOVES = 3;

/** 한 판에서 둘 수를 읽은 값. 값은 백 쪽이고 폰 하나가 100쯤, 메이트는 `MATE`에서 남은 수(양쪽 합)를 뺀 값이다 */
export interface MoveRead {
  /** 볼 수의 값 */
  answer: number;
  /** 그 수 말고 가장 좋은 수와 그 값 */
  other: string;
  best: number;
  depth: number;
  nodes: number;
}

/** 깊은 읽기의 기록 */
export interface DeepRead extends MoveRead {
  /** 처음 판의 기물 차 */
  start: number;
  /** 정답 말고 `OTHER_MATE_MOVES` 수 안에 메이트하는 첫 수들 */
  mates: string[];
  /** 정답 다음의 해설 수순까지 읽은 값(깊은 읽기로 다시 고른 문제만) */
  after?: AfterRead;
}

/** 정답과 해설의 받기까지 둔 판에서, 해설의 다음 수(`answer`)와 가장 좋은 다른 수. 해설대로 두면 손해가 아닌지 본다 */
export interface AfterRead extends MoveRead {
  /** 읽은 받기와 다음 수 */
  line: string[];
}

const same = (a: Move, b: Move) =>
  a.from === b.from && a.to === b.to && a.promotion === b.promotion;

/** 백이 방금 둔 판이, 그 수까지 세어 `n`수 안에 어떻게 받아도 메이트인가(남김없이 본다) */
export function matesWithin(after: Position, n: number): boolean {
  const replies = legalMoves(after);
  if (replies.length === 0) return inCheck(after.board, after.turn);
  return (
    n > 1 &&
    replies.every((r) => {
      const next = applyMove(after, r);
      return legalMoves(next).some((m) =>
        matesWithin(applyMove(next, m), n - 1),
      );
    })
  );
}

/** 정답 말고 `n`수 안에 메이트하는 첫 수들 */
export function otherMates(pos: Position, answer: Move, n: number): string[] {
  return legalMoves(pos)
    .filter((m) => !same(m, answer) && matesWithin(applyMove(pos, m), n))
    .map((m) => moveToSan(pos, m));
}

/**
 * 판 `nodes`개까지 깊이를 늘려 가며 `answer`와 가장 좋은 다른 수의 값을 읽는다. `before`는 이 판까지 오며 나온 판(되풀이를 센다).
 * 둘 수 있는 수가 `answer`뿐이면 다른 수의 값도 그 값으로 둔다
 */
export function readMoves(
  pos: Position,
  answer: Move,
  nodes: number,
  before: readonly Position[] = [],
): MoveRead {
  const ctx = newExpertContext(
    nodes,
    [...before, pos].map(positionKey),
    MASTER_TUNING,
  );
  const enemy = pos.turn === "w" ? "b" : "w";
  let others = legalMoves(pos).filter((m) => !same(m, answer));
  const out: MoveRead = { answer: 0, other: "", best: 0, depth: 0, nodes };
  for (let depth = 2; depth <= 40; depth++) {
    const value = (m: Move, lo: number, hi: number) => {
      const next = applyMove(pos, m);
      return -searchExpert(
        next,
        hashOf(next),
        depth - 1,
        -hi,
        -lo,
        ctx,
        1,
        inCheck(next.board, enemy),
      );
    };
    const [low, high] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
    const a = value(answer, low, high);
    let best = low;
    let top: Move | null = null;
    for (const m of others) {
      if (ctx.aborted) break;
      let v = value(m, best, best === low ? high : best + 1);
      if (!ctx.aborted && best !== low && v > best) v = value(m, best, high);
      if (!ctx.aborted && v > best) {
        best = v;
        top = m;
      }
    }
    if (ctx.aborted) break;
    const first: Move | null = top;
    if (first) others = [first, ...others.filter((m) => !same(m, first))];
    out.depth = depth;
    out.answer = Math.round(a);
    out.other = first ? moveToSan(pos, first) : "";
    out.best = Math.round(first ? best : a);
    if (a > MATE / 2 && best < MATE / 2 && depth > 12) break;
  }
  return out;
}

/** 다시 깊게 읽을 만큼 의심스러운가: 앞섬이 작은데 이득이나 다른 수와의 차이가 작거나, 다른 수가 더 낫다 */
export const doubtful = (r: DeepRead) =>
  r.best > r.answer + 100 ||
  (r.answer < 400 && (r.answer - r.best < 200 || r.answer - r.start < 200));

/**
 * 깊은 읽기로 다시 고른 문제: 늘 2천5백만 판까지 읽고, 고르는 기준(`deepProblems`)까지 지킨다. 바꾼 문제는 `puzzles.ts`에서 `no`로
 * 새 번호를 받으므로, 묶음 안 차례와 번호가 다른 문제가 이것이다
 */
export const DEEP_SELECTED: readonly string[] = CHESS_PUZZLE_SETS.flatMap((s) =>
  s.puzzles.flatMap((p, i) =>
    p.kind === "tactic" && p.id !== `${p.tactic}-${i + 1}` ? [p.id] : [],
  ),
);

/** 읽을 문제. `line`은 해설의 주된 수순(정답 뒤 흑의 받기와 백의 다음 수) */
export interface DeepTarget {
  fen: string;
  solution: string;
  line: readonly string[];
}

/** 기보로 적은 수를 찾는다 */
function moveOf(pos: Position, san: string | undefined): Move {
  const move = legalMoves(pos).find((m) => moveToSan(pos, m) === san);
  if (!move) throw new Error(`없는 수: ${positionKey(pos)} ${san}`);
  return move;
}

/** 정답과 받기까지 둔 판에서 해설의 다음 수와 가장 좋은 다른 수를 읽는다 */
export function readAfter(p: DeepTarget, nodes: number): AfterRead {
  const [reply = "", follow = ""] = p.line;
  const start = parseFen(p.fen);
  const answered = applyMove(start, moveOf(start, p.solution));
  const pos = applyMove(answered, moveOf(answered, reply));
  return {
    line: [reply, follow],
    ...readMoves(pos, moveOf(pos, follow), nodes, [start, answered]),
  };
}

/** 문제의 첫 수를 읽는다. 다른 첫 수로 되는 짧은 메이트도 찾는다 */
export function deepRead(p: DeepTarget, nodes: number): DeepRead {
  const pos = parseFen(p.fen);
  const answer = moveOf(pos, p.solution);
  return {
    start: material(pos.board, pos.turn),
    ...readMoves(pos, answer, nodes),
    mates: otherMates(pos, answer, OTHER_MATE_MOVES),
  };
}

/** 문제 하나를 읽는다: 3백만 판, `again`이면(기본은 의심스러우면) 2천5백만 판 */
export function deepCheck(
  p: DeepTarget,
  again: (first: DeepRead) => boolean = doubtful,
): DeepRead {
  const first = deepRead(p, DEEP_NODES.first);
  return again(first) ? deepRead(p, DEEP_NODES.again) : first;
}

/** 해설의 다음 수가 문제인 까닭: 가장 좋은 수보다 폰 둘 이상 나쁘거나, 이기던 판이 비기거나 진다 */
export function afterProblems(r: MoveRead): string[] {
  if (r.best - r.answer >= 200)
    return [`받기 뒤 해설의 수보다 ${r.other}가 폰 둘 이상 나음`];
  if (r.answer < 100 && r.best >= 100 && r.best - r.answer >= 50)
    return [`받기 뒤 ${r.other}로 이기는데 해설의 수는 비기거나 짐`];
  return [];
}

/** 문제로 둘 수 없는 까닭: 세 수 안의 다른 메이트, 또는 정답이 비기거나 지는데 더 나은 수가 있음 */
export function deepWrong(r: DeepRead): string[] {
  const out: string[] = [];
  if (r.mates.length > 0)
    out.push(
      `다른 수로 ${OTHER_MATE_MOVES}수 안에 메이트: ${r.mates.join("·")}`,
    );
  if (r.answer < 100 && r.best >= r.answer + 50)
    out.push(`정답이 비기거나 지는데 ${r.other}가 더 나음`);
  return out;
}

/** 새로 고르는 판이 지킬 것: 위에 더해 정답이 이기고, 이득이 남고, 다른 수보다 폰 둘 이상 낫고, 해설대로 두어도 손해가 아니다 */
export function deepProblems(r: DeepRead): string[] {
  const out = deepWrong(r);
  if (r.answer < 100) out.push("정답이 비기거나 짐");
  if (r.answer - r.start < 200) out.push("얻은 이득이 곧 사라짐");
  if (r.answer - r.best < 200) out.push(`${r.other}와 차이가 작음`);
  if (r.after) out.push(...afterProblems(r.after));
  return out;
}

/** 읽은 값을 bench 출력 한 줄로 */
export const readText = (r: DeepRead) =>
  `처음 ${r.start} 정답 ${r.answer} 다른 수 ${r.other} ${r.best} 깊이 ${r.depth} 판 ${r.nodes}${
    r.after
      ? ` 받기 뒤 해설 ${r.after.answer} 다른 수 ${r.after.other} ${r.after.best} 깊이 ${r.after.depth}`
      : ""
  }`;

/** 후보를 한 번씩만 깊게 읽고 결과를 `say`로 찍는 함수(고르기 bench 둘이 함께 쓴다) */
export function deepReader(say: (text: string) => void) {
  const reads = new Map<string, DeepRead>();
  return (c: DeepTarget): DeepRead => {
    const was = reads.get(c.fen);
    if (was) return was;
    // 처음 읽기에서 걸리면 거기서 버리고, 지키는 후보만 받기 뒤 판까지 더 깊게 읽는다
    const passes = (r: DeepRead) => deepProblems(r).length === 0;
    const r = deepCheck(c, passes);
    if (passes(r)) r.after = readAfter(c, DEEP_NODES.first);
    if (passes(r)) r.after = readAfter(c, DEEP_NODES.again);
    reads.set(c.fen, r);
    say(
      `깊은 읽기 ${c.fen} ${c.solution} ${readText(r)} ${deepProblems(r).join(" | ") || "통과"}`,
    );
    return r;
  };
}

/**
 * 고르기 도구가 고른 후보를 깊게 읽어, 걸린 후보를 빼고 다시 고르기를 되풀이한다. `pick`은 후보 목록에서 묶음을 고르는 함수
 * (`replaceSome`·`selectSet` 등), `read`는 한 판을 읽는 함수(기록해 두고 다시 쓰게 bench가 넘긴다)
 */
export function pickDeep<
  C extends DeepTarget,
  R extends { cases: readonly C[] },
>(
  cands: readonly C[],
  pick: (left: readonly C[]) => R | null,
  read: (c: C) => DeepRead,
): R | null {
  const bad = new Set<string>();
  for (;;) {
    const r = pick(cands.filter((c) => !bad.has(c.fen)));
    const failed = r?.cases.find((c) => deepProblems(read(c)).length > 0);
    if (!failed) return r;
    bad.add(failed.fen);
  }
}
