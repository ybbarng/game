/*
 * 전술 문제를 깊게 읽기(2026-12-27 HQ 정함). 문제를 고르는 기물 셈은 넉 수까지만 보고 되풀이를 모른다. 그래서 정답이 곧 지는
 * 문제(xray-5·clearance-5), 얻은 기물을 바로 되잃는 문제(overload-2·intermezzo-5), 다른 수로 메이트가 되는 문제(discovered-4·
 * intermezzo-2)가 섞여 들어왔다. 여기서는 고수 탐색으로 첫 수마다 끝까지 더 읽는다: 되풀이는 비김으로 세고, 읽는 판 수를 정해 두어
 * 다시 돌리면 같은 값이 나온다. 문제 하나에 15초에서 2분이 걸려 단위 시험은 이 읽기를 하지 않고 기록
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

/** 처음 읽는 판 수와, 의심스러울 때 다시 읽는 판 수 */
export const DEEP_NODES = { first: 3_000_000, again: 25_000_000 } as const;

/** 다른 첫 수로 이 수 안에 메이트가 되면 문제로 쓰지 않는다 */
export const OTHER_MATE_MOVES = 3;

/** 깊은 읽기의 기록. 값은 백 쪽이고 폰 하나가 100쯤, 메이트는 `MATE`에서 남은 수(양쪽 합)를 뺀 값이다 */
export interface DeepRead {
  /** 처음 판의 기물 차 */
  start: number;
  answer: number;
  /** 정답 말고 가장 좋은 첫 수와 그 값 */
  other: string;
  best: number;
  depth: number;
  nodes: number;
  /** 정답 말고 `OTHER_MATE_MOVES` 수 안에 메이트하는 첫 수들 */
  mates: string[];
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

/** 판 `nodes`개까지 깊이를 늘려 가며 정답과 가장 좋은 다른 첫 수의 값을 읽는다 */
export function deepRead(pos: Position, answer: Move, nodes: number): DeepRead {
  const ctx = newExpertContext(nodes, [positionKey(pos)], MASTER_TUNING);
  const enemy = pos.turn === "w" ? "b" : "w";
  let others = legalMoves(pos).filter((m) => !same(m, answer));
  const out: DeepRead = {
    start: material(pos.board, pos.turn),
    answer: 0,
    other: "",
    best: 0,
    depth: 0,
    nodes,
    mates: otherMates(pos, answer, OTHER_MATE_MOVES),
  };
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
    if (ctx.aborted || !top) break;
    const first = top;
    others = [first, ...others.filter((m) => !same(m, first))];
    out.depth = depth;
    out.answer = Math.round(a);
    out.other = moveToSan(pos, first);
    out.best = Math.round(best);
    if (a > MATE / 2 && best < MATE / 2 && depth > 12) break;
  }
  return out;
}

/** 다시 깊게 읽을 만큼 의심스러운가: 앞섬이 작은데 이득이나 다른 수와의 차이가 작거나, 다른 수가 더 낫다 */
export const doubtful = (r: DeepRead) =>
  r.best > r.answer + 100 ||
  (r.answer < 400 && (r.answer - r.best < 200 || r.answer - r.start < 200));

/** 깊은 읽기로 다시 고른 문제: 늘 2천5백만 판까지 읽고, 고르는 기준(`deepProblems`)까지 지킨다 */
export const DEEP_SELECTED: readonly string[] = [
  "discovered-4",
  "overload-2",
  "intermezzo-2",
  "intermezzo-5",
  "clearance-5",
  "xray-5",
];

/** 문제 하나를 읽는다: 3백만 판, `again`이면(기본은 의심스러우면) 2천5백만 판 */
export function deepCheck(
  fen: string,
  solution: string,
  again: (first: DeepRead) => boolean = doubtful,
): DeepRead {
  const pos = parseFen(fen);
  const answer = legalMoves(pos).find((m) => moveToSan(pos, m) === solution);
  if (!answer) throw new Error(`없는 수: ${fen} ${solution}`);
  const first = deepRead(pos, answer, DEEP_NODES.first);
  return again(first) ? deepRead(pos, answer, DEEP_NODES.again) : first;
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

/** 새로 고르는 판이 지킬 것: 위에 더해 정답이 이기고, 이득이 남고, 다른 수보다 폰 둘 이상 낫다 */
export function deepProblems(r: DeepRead): string[] {
  const out = deepWrong(r);
  if (r.answer < 100) out.push("정답이 비기거나 짐");
  if (r.answer - r.start < 200) out.push("얻은 이득이 곧 사라짐");
  if (r.answer - r.best < 200) out.push(`${r.other}와 차이가 작음`);
  return out;
}

/** 후보를 한 번씩만 깊게 읽고 결과를 `say`로 찍는 함수(고르기 bench 둘이 함께 쓴다) */
export function deepReader(say: (text: string) => void) {
  const reads = new Map<string, DeepRead>();
  return (c: { fen: string; solution: string }): DeepRead => {
    const was = reads.get(c.fen);
    if (was) return was;
    // 처음 읽기에서 걸리면 거기서 버리고, 지키는 후보만 더 깊게 읽는다
    const r = deepCheck(
      c.fen,
      c.solution,
      (first) => deepProblems(first).length === 0,
    );
    reads.set(c.fen, r);
    say(
      `깊은 읽기 ${c.fen} ${c.solution} 처음 ${r.start} 정답 ${r.answer} 다른 수 ${r.other} ${r.best} 깊이 ${r.depth} 판 ${r.nodes}${deepProblems(r).join(" | ") || "통과"}`,
    );
    return r;
  };
}

/**
 * 고르기 도구가 고른 후보를 깊게 읽어, 걸린 후보를 빼고 다시 고르기를 되풀이한다. `pick`은 후보 목록에서 묶음을 고르는 함수
 * (`replaceSome`·`selectSet` 등), `read`는 한 판을 읽는 함수(기록해 두고 다시 쓰게 bench가 넘긴다)
 */
export function pickDeep<
  C extends { fen: string; solution: string },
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
