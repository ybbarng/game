import {
  areaOwners,
  areaScore,
  type Board,
  boardHash,
  type Cell,
  groupOf,
  neighbors,
  other,
  type Stone,
  sizeOf,
  tryPlace,
} from "./board";

/*
 * 바둑 문제(수 배우기, docs/23)를 풀고 검증하는 도우미. 작은 장면에서 "정답이 하나뿐인지"를 엔진으로 본다.
 *
 * 1. 잡기(따내기·축·장문): 노리는 돌 무리를 `n`수 안에 따낼 수 있나.
 *    받는 쪽 후보는 그 무리 활로로 뻗기, 활로 옆에 미리 두기, 무리에 붙은 상대 돌 따내기·단수 치기, 쉬기로
 *    좁힌다(돌 주위 싸움만 본다. 정확한 자리는 `defenseCandidates`).
 *    공격하는 쪽은 첫 수는 판 전체를, 그다음은 무리 활로와 그 둘레만 본다.
 * 2. 사활(두 눈 만들기·눈 빼앗기): 둘러싸인 무리가 정해진 빈 자리 안에서만 두어 "두 눈으로 산 모양"이 되나.
 *    산 모양은 벤슨(Benson) 방법으로 가린다: 상대가 몇 수를 두어도 잡히지 않는 무리(쉬어도 사는 무리).
 * 3. 환격·패: 잡기 문제의 첫 수 모양을 가린다(`snapbackGain`, `koRecapturePoint`).
 *
 * 패(같은 판 되풀이)는 읽는 길 위에서 같은 판이 다시 나오면 둘 수 없는 것으로 본다.
 */

/** 무리의 활로 수 */
export function libertyCount(board: Board, at: number): number {
  return groupOf(board, at).liberties.length;
}

/** 길에 둔 적이 있는 판 하나 */
interface Seen {
  /** 흑이 있는 점, 백이 있는 점, 빈 점(31점씩 비트로) */
  readonly points: readonly number[];
  /** 지금 길에 몇 번 놓였나. 같은 판을 다시 둘 수 있는 읽기(`add`의 `free`)에서만 2가 넘는다 */
  onPath: number;
}

/** 한 장면을 읽은 것. 읽는 동안에는 모으고, 다 읽으면 기억한다 */
interface Reading<Answer> {
  answer: Answer | undefined;
  /** 길 위에 있어 두지 못한 판들(이 장면보다 앞에 둔 것만) */
  blocked: Set<Seen>;
  /** 이 장면에서 바로 둔 판들 */
  tried: Seen[];
  /** 답을 내며 읽은(또는 기억에서 꺼낸) 다음 장면들 */
  inner: Reading<Answer>[];
  /** 이 장면 아래에서 둔 판들의 `points`를 합친 것. 아무 판도 두지 않았으면 null */
  points: number[] | null;
  /** `holds`가 마지막으로 찾아봤지만 이 아래에 없던 판 */
  without: Seen | null;
  /** 같은 장면을 다른 길에서 먼저 읽어 둔 것 */
  older: Reading<Answer> | undefined;
}

const newReading = <Answer>(): Reading<Answer> => ({
  answer: undefined,
  blocked: new Set(),
  tried: [],
  inner: [],
  points: null,
  without: null,
  older: undefined,
});

/** 다 읽은 장면 거의 모두가 막힌 판이 없어 빈 것 하나를 함께 쓴다(고치지 않는다) */
const NO_BOARDS: Set<Seen> = new Set();

function pointsOf(board: Board): number[] {
  const chunks = Math.ceil(board.length / 31);
  const points = new Array<number>(chunks * 3).fill(0);
  board.forEach((c, i) => {
    const at = ((c + 2) % 3) * chunks + Math.floor(i / 31);
    points[at] = (points[at] as number) | (1 << (i % 31));
  });
  return points;
}

function addPoints(to: number[] | null, from: readonly number[]): number[] {
  if (!to) return [...from];
  for (let i = 0; i < from.length; i++)
    to[i] = (to[i] as number) | (from[i] as number);
  return to;
}

/** `reading` 아래에서 `board`를 둔 적이 있나 */
function holds<Answer>(reading: Reading<Answer>, board: Seen): boolean {
  const { points } = reading;
  if (!points) return false;
  // 어느 점이든 그 판의 모습(흑·백·빈 점)이 한 번도 나오지 않았으면 둔 적이 없다. 거의 모두 여기서 갈린다
  for (let i = 0; i < points.length; i++)
    if ((board.points[i] as number) & ~(points[i] as number)) return false;
  if (reading.without === board) return false;
  if (reading.tried.includes(board)) return true;
  if (reading.inner.some((next) => holds(next, board))) return true;
  reading.without = board;
  return false;
}

/**
 * 읽는 길과 기억. 길 위의 판이 다시 나오는 수는 둘 수 없으니(`place`), 같은 장면이라도 어떤 길로 왔느냐에 따라 답이 다를 수 있다.
 * 그래서 기억해 둔 답은 지금 길에서 읽어도 똑같이 읽게 될 때만 쓴다(`recall`): 그때 막힌 판이 지금도 모두 길 위에 있고,
 * 그때 둔 판은 지금 길 위에 하나도 없을 때다. 한 장면에 길마다 다른 답이 여럿 남을 수 있다.
 * 읽기를 시작할 때 이미 있던 판(`before`)은 읽는 내내 길 위에 있어 답이 달라지지 않는다
 */
class Path<Answer> {
  private readonly before: ReadonlySet<string>;
  private readonly boards = new Map<string, Seen>();
  /** 읽으면서 길에 둔 판들(차례대로) */
  private readonly placed: Seen[] = [];
  /** 장면마다 마지막으로 읽은 것 */
  private readonly memo = new Map<string, Reading<Answer>>();
  private reading: Reading<Answer> = newReading();

  constructor(before: Iterable<string>) {
    this.before = new Set(before);
  }

  has(key: string): boolean {
    return this.before.has(key) || !!this.boards.get(key)?.onPath;
  }

  /** 둘 수 없는 수인가(길 위의 판이 다시 나온다). 그렇다면 지금 읽는 장면의 답은 그 판에 기댄다 */
  blocks(key: string): boolean {
    if (this.before.has(key)) return true;
    const board = this.boards.get(key);
    if (!board?.onPath) return false;
    this.reading.blocked.add(board);
    return true;
  }

  /**
   * 길 끝에 판을 둔다. `free`면 길 위에 있는 판이어도 둘 수 있는 수(모든 패를 이긴다고 보는 편의 수)다.
   * 그 수는 어떤 길에서나 둘 수 있어, 답이 그 판에 기댄다고 적지 않는다
   */
  add(key: string, board: Board, free = false): void {
    let seen = this.boards.get(key);
    if (!seen) {
      seen = { points: pointsOf(board), onPath: 0 };
      this.boards.set(key, seen);
    }
    seen.onPath++;
    this.placed.push(seen);
    if (free) return;
    this.reading.tried.push(seen);
    this.reading.points = addPoints(this.reading.points, seen.points);
  }

  /** 길 끝의 판을 뺀다 */
  delete(): void {
    const last = this.placed.pop();
    if (last) last.onPath--;
  }

  /** 길 끝의 판에서 `key` 장면을 읽어 둔 답. 지금 길에서 쓸 수 있는 것이 없으면 undefined */
  recall(key: string): Answer | undefined {
    let known = this.memo.get(key);
    while (known && !this.sameHere(known)) known = known.older;
    if (!known) return undefined;
    this.take(known);
    return known.answer;
  }

  private sameHere(reading: Reading<Answer>): boolean {
    for (const board of reading.blocked) if (!board.onPath) return false;
    // 길 끝의 판은 그때도 길 끝에 있었다
    for (let i = this.placed.length - 2; i >= 0; i--) {
      const board = this.placed[i] as Seen;
      if (!reading.blocked.has(board) && holds(reading, board)) return false;
    }
    return true;
  }

  /** 지금 읽는 장면의 답이 `inner`의 답에 기댄다 */
  private take(inner: Reading<Answer>): void {
    const { reading } = this;
    if (inner.points) {
      reading.inner.push(inner);
      reading.points = addPoints(reading.points, inner.points);
    }
    for (const board of inner.blocked) reading.blocked.add(board);
  }

  /** 길 끝의 판에서 한 장면을 읽기 시작한다. 돌려준 값은 다 읽은 뒤 `close`에 넘긴다 */
  open(): Reading<Answer> {
    const outer = this.reading;
    this.reading = newReading();
    return outer;
  }

  /** 길 끝의 판에서 `key` 장면을 다 읽었다 */
  close(outer: Reading<Answer>, key: string, answer: Answer): Answer {
    const { reading } = this;
    const end = this.placed.at(-1);
    if (end) reading.blocked.delete(end);
    reading.answer = answer;
    // 기억하는 장면이 수백만이라, 모으느라 넉넉히 잡은 자리를 줄이고 같은 것은 함께 쓴다
    const { points } = reading;
    if (reading.blocked.size === 0) reading.blocked = NO_BOARDS;
    reading.tried = reading.tried.slice();
    reading.inner = reading.inner.slice();
    const same = reading.inner.find((next) =>
      next.points?.every((bits, i) => bits === points?.[i]),
    );
    if (same) reading.points = same.points;
    reading.older = this.memo.get(key);
    this.memo.set(key, reading);
    this.reading = outer;
    this.take(reading);
    return answer;
  }
}

/** 패를 따로 읽는 수 배우기 확인 도구(apps/web의 race-ko.ts·life-ko.ts)도 같은 기억을 쓴다 */
export { Path as ReadingPath };

/** 돌을 놓아 본다. 둘 수 없으면 null */
function place(
  board: Board,
  at: number,
  stone: Stone,
  path: { blocks(key: string): boolean },
) {
  const tried = tryPlace(board, at, stone);
  if (!tried.ok) return null;
  const key = boardHash(tried.board);
  if (path.blocks(key)) return null;
  return { board: tried.board, key, captured: tried.captured };
}

/** 이 무리에 붙은 상대 무리들의 대표 자리와 활로 */
function adjacentEnemies(board: Board, at: number) {
  const size = sizeOf(board);
  const { stones } = groupOf(board, at);
  const color = board[at] as Stone;
  const seen = new Set<number>();
  const out: { liberties: number[] }[] = [];
  for (const s of stones)
    for (const n of neighbors(s, size)) {
      if (board[n] !== other(color) || seen.has(n)) continue;
      const g = groupOf(board, n);
      for (const x of g.stones) seen.add(x);
      out.push({ liberties: g.liberties });
    }
  return out;
}

/**
 * 노리는 무리: 돌 자리 하나, 또는 여럿(양단수처럼 그 가운데 하나만 따내면 되는 문제).
 * 여럿이면 후보는 무리마다의 후보를 합치고, 하나라도 따내면 따낸 것이다
 */
export type CaptureTarget = number | readonly number[];

const targetList = (target: CaptureTarget): readonly number[] =>
  typeof target === "number" ? [target] : target;

/** 노리는 무리 가운데 하나라도 따냈나(그 자리에 받는 쪽 돌이 없다) */
function anyCaptured(board: Board, attacker: Stone, target: CaptureTarget) {
  return targetList(target).some((t) => board[t] !== other(attacker));
}

/**
 * 받는 쪽 후보: 활로로 뻗기, 활로 옆 빈자리에 두기, 붙은 상대 무리 따내기·단수 치기, 그리고 활로에 닿은 다른 자기 무리를
 * 늘리기. 활로 옆과 마지막 것은 노리는 무리가 뻗어 나갈 길을 미리 만드는 수다
 */
function defenseCandidates(board: Board, target: CaptureTarget): number[] {
  const size = sizeOf(board);
  const set = new Set<number>();
  for (const t of targetList(target)) {
    const { stones, liberties } = groupOf(board, t);
    for (const l of liberties) set.add(l);
    for (const l of liberties)
      for (const n of neighbors(l, size))
        if (board[n] === 0) set.add(n);
        else if (board[n] === board[t] && !stones.includes(n))
          for (const m of groupOf(board, n).liberties) set.add(m);
    for (const e of adjacentEnemies(board, t))
      if (e.liberties.length <= 2) for (const l of e.liberties) set.add(l);
  }
  return [...set];
}

/** 공격하는 쪽 후보: 무리 활로와 활로 둘레 빈 자리 */
function attackCandidates(board: Board, target: CaptureTarget): number[] {
  const size = sizeOf(board);
  const set = new Set<number>();
  for (const t of targetList(target)) {
    const libs = groupOf(board, t).liberties;
    for (const l of libs) set.add(l);
    if (libs.length >= 2)
      for (const l of libs)
        for (const n of neighbors(l, size)) if (board[n] === 0) set.add(n);
  }
  return [...set];
}

/**
 * `attacker`가 둘 차례에, 노리는 무리(`target` 자리의 돌, 여럿이면 그 가운데 하나)를 `n`수 안에 따낼 수 있나.
 * 받는 쪽은 무엇을 두든(후보 안에서, 쉬기 포함) 막지 못해야 한다
 */
export function canCapture(
  board: Board,
  attacker: Stone,
  target: CaptureTarget,
  n: number,
  history: Iterable<string> = [boardHash(board)],
): boolean {
  return readCapture(
    board,
    boardHash(board),
    attacker,
    target,
    n,
    new Path(history),
  );
}

/**
 * `canCapture`의 읽기. `hash`는 `board`의 판 지문으로, 둔 수에서 센 값을 넘겨 다시 세지 않는다.
 * 판과 지문이 어긋나면 길과 기억(`Path`)이 틀어지니 이 파일 안에서 판과 함께 센 지문만 넘긴다
 */
function readCapture(
  board: Board,
  hash: string,
  attacker: Stone,
  target: CaptureTarget,
  n: number,
  path: Path<boolean>,
): boolean {
  if (anyCaptured(board, attacker, target)) return true;
  if (n <= 0) return false;
  // 한 수에 활로는 하나만 줄일 수 있다. 받는 쪽이 쉬기만 해도 활로가 남는다.
  if (targetList(target).every((t) => libertyCount(board, t) > n)) return false;
  const key = `${hash}:${n}`;
  const known = path.recall(key);
  if (known !== undefined) return known;
  const outer = path.open();
  let result = false;
  for (const at of attackCandidates(board, target)) {
    if (capturesAfter(board, attacker, target, at, n, path)) {
      result = true;
      break;
    }
  }
  return path.close(outer, key, result);
}

/** `attacker`가 `at`에 두면 남은 `n`수(이 수 포함) 안에 따내나 */
function capturesAfter(
  board: Board,
  attacker: Stone,
  target: CaptureTarget,
  at: number,
  n: number,
  path: Path<boolean>,
): boolean {
  const next = place(board, at, attacker, path);
  if (!next) return false;
  if (anyCaptured(next.board, attacker, target)) return true;
  if (n <= 1) return false;
  const defender = other(attacker);
  path.add(next.key, next.board);
  try {
    // 쉬기
    if (!readCapture(next.board, next.key, attacker, target, n - 1, path))
      return false;
    for (const d of defenseCandidates(next.board, target)) {
      const reply = place(next.board, d, defender, path);
      if (!reply) continue;
      path.add(reply.key, reply.board);
      const ok = readCapture(
        reply.board,
        reply.key,
        attacker,
        target,
        n - 1,
        path,
      );
      path.delete();
      if (!ok) return false;
    }
    return true;
  } finally {
    path.delete();
  }
}

/** `attacker`가 `at`에 두면, 이 수를 포함해 `n`수 안에 노리는 무리를 따내나. `history`는 앞에서 지나온 판들(같은 판 금지) */
export function capturesWithin(
  board: Board,
  attacker: Stone,
  target: CaptureTarget,
  at: number,
  n: number,
  history: readonly string[] = [],
): boolean {
  return capturesAfter(
    board,
    attacker,
    target,
    at,
    n,
    new Path([...history, boardHash(board)]),
  );
}

/** 첫 수로 판 어디든 두어, 노리는 무리를 `n`수 안에 따내는 수들 */
export function captureMoves(
  board: Board,
  attacker: Stone,
  target: CaptureTarget,
  n: number,
): number[] {
  const path = new Path<boolean>([boardHash(board)]);
  const out: number[] = [];
  for (let at = 0; at < board.length; at++) {
    if (board[at] !== 0) continue;
    if (capturesAfter(board, attacker, target, at, n, path)) out.push(at);
  }
  return out;
}

/** 이 판에서 `n`수 안에 따내려면 몇 수가 드나(못 따내면 null). 받는 쪽 응수를 고를 때 쓴다 */
export function movesToCapture(
  board: Board,
  attacker: Stone,
  target: CaptureTarget,
  n: number,
  history: Iterable<string> = [],
): number | null {
  for (let k = 0; k <= n; k++)
    if (canCapture(board, attacker, target, k, [...history, boardHash(board)]))
      return k;
  return null;
}

/**
 * 받는 쪽(노리는 무리 편)의 응수: 공격하는 쪽이 따내는 데 가장 오래 걸리게 하는 후보.
 * `history`는 이번 판에 나왔던 판 지문(`BadukState.positions`)이다. 같은 판 모양이 되는 수(패 되따내기)는 두지 않는다.
 * 같은 판은 늘 같은 수(후보 차례대로 첫 것)
 */
export function bestDefense(
  board: Board,
  attacker: Stone,
  target: CaptureTarget,
  n: number,
  history: readonly string[] = [],
): number | null {
  const defender = other(attacker);
  const seen = new Set(history);
  let best: number | null = null;
  let bestCost = -1;
  let bestSafe = -1;
  const many = typeof target !== "number" && target.length > 1;
  for (const d of defenseCandidates(board, target)) {
    const tried = tryPlace(board, d, defender);
    if (!tried.ok || anyCaptured(tried.board, attacker, target)) continue;
    const key = boardHash(tried.board);
    if (seen.has(key)) continue;
    const cost =
      movesToCapture(tried.board, attacker, target, n, [...seen, key]) ?? n + 1;
    // 노리는 무리가 여럿(양단수)이고 버티는 수가 같으면, 단수에서 벗어난 돌이 많은 쪽을 살린다
    const safe = many ? safeStones(tried.board, target) : 0;
    if (cost > bestCost || (cost === bestCost && safe > bestSafe)) {
      bestCost = cost;
      bestSafe = safe;
      best = d;
    }
  }
  return best;
}

/** 노리는 무리 가운데 활로가 둘 넘는 무리의 돌 수 */
function safeStones(board: Board, target: CaptureTarget): number {
  let n = 0;
  for (const t of targetList(target)) {
    const g = groupOf(board, t);
    if (g.liberties.length > 1) n += g.stones.length;
  }
  return n;
}

/**
 * 축 읽기(긴 축·축머리 문제): `attacker`가 `at`에 두어 단수를 치고, 그 뒤로도 **단수만** 쳐서 노리는 무리를 따내면
 * 공격하는 쪽이 둘 수(이 수 포함, 받는 쪽이 가장 오래 버틸 때). 축으로 못 잡으면 null.
 * 받는 쪽은 `defenseCandidates`의 자리(활로, 활로 옆, 붙은 공격 돌의 활로)와 쉬기를 모두 둬 본다.
 * 공격하는 쪽을 단수로만 좁혔으니, 수가 나오면 정말 잡히고(받는 쪽은 어떻게 해도 못 빠져나간다),
 * null이면 "축으로는" 안 잡힌다(장문 같은 다른 길은 `captureMoves`로 따로 본다).
 * 공격 후보가 늘 둘 이하라 판 끝까지 가는 긴 축도 금방 읽는다. 같은 판 모양 금지를 지킨다
 */
export function ladderMoves(
  board: Board,
  attacker: Stone,
  target: number,
  at: number,
  history: Iterable<string> = [boardHash(board)],
): number | null {
  return readLadder(board, attacker, target, at, new Path(history));
}

/** `ladderMoves`의 읽기 */
function readLadder(
  board: Board,
  attacker: Stone,
  target: number,
  at: number,
  path: Path<number | null>,
): number | null {
  const next = place(board, at, attacker, path);
  if (!next) return null;
  if (next.board[target] !== other(attacker)) return 1;
  if (libertyCount(next.board, target) !== 1) return null;
  path.add(next.key, next.board);
  const known = path.recall(next.key);
  if (known !== undefined) {
    path.delete();
    return known;
  }
  const defender = other(attacker);
  /** 받는 쪽이 둔 판에서 공격하는 쪽이 가장 빨리 잡는 수. 못 잡으면 null */
  const fastest = (after: Board): number | null => {
    let best: number | null = null;
    for (const l of groupOf(after, target).liberties) {
      const n = readLadder(after, attacker, target, l, path);
      if (n !== null && (best === null || n < best)) best = n;
    }
    return best;
  };
  const outer = path.open();
  // 쉬기부터 본다. 하나라도 못 잡으면 null
  let worst = fastest(next.board);
  for (const d of defenseCandidates(next.board, target)) {
    if (worst === null) break;
    const reply = place(next.board, d, defender, path);
    if (!reply || reply.board[target] !== defender) continue;
    path.add(reply.key, reply.board);
    const n = fastest(reply.board);
    path.delete();
    worst = n === null ? null : Math.max(worst, n);
  }
  path.close(outer, next.key, worst === null ? null : worst + 1);
  path.delete();
  return worst === null ? null : worst + 1;
}

/**
 * 축에서 받는 쪽의 응수: 공격하는 쪽이 축으로 잡는 데 가장 오래 걸리게 하는 후보(못 잡게 하는 수가 있으면 그것).
 * `history`는 이번 판에 나왔던 판 지문이다. 같은 판은 늘 같은 수(후보 차례대로 첫 것). 둘 수가 없으면 null
 */
export function ladderDefense(
  board: Board,
  attacker: Stone,
  target: number,
  history: readonly string[] = [],
): number | null {
  const defender = other(attacker);
  const seen = new Set(history);
  let best: number | null = null;
  let bestCost = -1;
  for (const d of defenseCandidates(board, target)) {
    const tried = tryPlace(board, d, defender);
    if (!tried.ok || tried.board[target] !== defender) continue;
    const key = boardHash(tried.board);
    if (seen.has(key)) continue;
    let cost: number | null = null;
    for (const l of groupOf(tried.board, target).liberties) {
      const n = ladderMoves(tried.board, attacker, target, l, [...seen, key]);
      if (n !== null && (cost === null || n < cost)) cost = n;
    }
    const value = cost ?? Number.POSITIVE_INFINITY;
    if (value > bestCost) {
      bestCost = value;
      best = d;
    }
  }
  return best;
}

/**
 * 패 따내기인가: `stone`이 `at`에 두어 상대 돌 하나를 따내고, 놓은 돌이 혼자이며 그 따낸 자리 하나만 활로라
 * 상대가 바로 그 자리에 두면 되따낼 수 있는 모양이면 그 자리(되따낼 자리). 아니면 null.
 * 되따내면 판이 두기 전과 같아지므로 같은 판 모양 금지에 걸려 상대는 바로 되따낼 수 없다
 */
export function koRecapturePoint(
  board: Board,
  at: number,
  stone: Stone,
): number | null {
  const tried = tryPlace(board, at, stone);
  if (!tried.ok || tried.captured.length !== 1) return null;
  const mine = groupOf(tried.board, at);
  const taken = tried.captured[0] as number;
  if (mine.stones.length !== 1 || mine.liberties.length !== 1) return null;
  if (mine.liberties[0] !== taken) return null;
  const back = tryPlace(tried.board, taken, other(stone));
  if (!back.ok || back.captured.length !== 1) return null;
  return taken;
}

/**
 * 환격(되따내기): `attacker`가 `at`에 한 점을 내주면(아무것도 따내지 않고 활로 하나뿐인 돌),
 * 상대가 그 돌을 따낸 뒤 같은 자리에 다시 두어 노리는 무리를 되따낸다. 그때 되따내는 돌 수. 그런 모양이 아니면 0
 */
export function snapbackGain(
  board: Board,
  attacker: Stone,
  target: number,
  at: number,
): number {
  const thrown = tryPlace(board, at, attacker);
  if (!thrown.ok || thrown.captured.length > 0) return 0;
  const mine = groupOf(thrown.board, at);
  if (mine.stones.length !== 1 || mine.liberties.length !== 1) return 0;
  const taken = tryPlace(
    thrown.board,
    mine.liberties[0] as number,
    other(attacker),
  );
  if (!taken.ok || !taken.captured.includes(at)) return 0;
  const back = tryPlace(taken.board, at, attacker);
  if (!back.ok || back.board[target] !== 0) return 0;
  return back.captured.length;
}

/**
 * 벤슨 방법: `color` 무리 가운데 상대가 몇 수를 두어도(그 편이 쉬기만 해도) 잡히지 않는 돌 자리.
 * 무리마다 "그 무리 활로로만 이뤄진 빈 영역(눈)"이 둘 이상이면 산 것이다
 */
export function passAliveStones(board: Board, color: Stone): Set<number> {
  const size = sizeOf(board);
  // 무리
  const chainOf = new Map<number, number>();
  const chains: number[][] = [];
  for (let at = 0; at < board.length; at++) {
    if (board[at] !== color || chainOf.has(at)) continue;
    const { stones } = groupOf(board, at);
    for (const s of stones) chainOf.set(s, chains.length);
    chains.push(stones);
  }
  // 영역: `color`가 아닌 자리가 이어진 덩어리
  const regionOf = new Map<number, number>();
  const regions: number[][] = [];
  for (let at = 0; at < board.length; at++) {
    if (board[at] === color || regionOf.has(at)) continue;
    const stack = [at];
    const region: number[] = [];
    regionOf.set(at, regions.length);
    while (stack.length > 0) {
      const p = stack.pop() as number;
      region.push(p);
      for (const n of neighbors(p, size))
        if (board[n] !== color && !regionOf.has(n)) {
          regionOf.set(n, regions.length);
          stack.push(n);
        }
    }
    regions.push(region);
  }
  const liberties = chains.map(
    (stones) => new Set(groupOf(board, stones[0] as number).liberties),
  );
  /** 영역이 무리에게 "눈"인가: 영역의 빈 자리가 모두 그 무리 활로 */
  const vital = (r: number, c: number) =>
    (regions[r] as number[]).every(
      (p) => board[p] !== 0 || (liberties[c] as Set<number>).has(p),
    );
  /** 영역을 둘러싼 무리들 */
  const bordering = (r: number) => {
    const set = new Set<number>();
    for (const p of regions[r] as number[])
      for (const n of neighbors(p, size)) {
        const c = chainOf.get(n);
        if (c !== undefined) set.add(c);
      }
    return set;
  };
  let alive = new Set(chains.map((_, i) => i));
  let healthy = new Set(regions.map((_, i) => i));
  for (;;) {
    // 영역을 둘러싼 무리가 모두 살아 있어야 그 영역이 쓸모 있다
    healthy = new Set(
      [...healthy].filter((r) => [...bordering(r)].every((c) => alive.has(c))),
    );
    const next = new Set(
      [...alive].filter((c) => {
        let eyes = 0;
        for (const r of healthy) if (bordering(r).has(c) && vital(r, c)) eyes++;
        return eyes >= 2;
      }),
    );
    if (next.size === alive.size) break;
    alive = next;
  }
  const out = new Set<number>();
  for (const c of alive) for (const s of chains[c] as number[]) out.add(s);
  return out;
}

/** 사활을 읽는 판 둘레: 이 빈 자리들 안에서만 둔다 */
export interface LifeProblem {
  /** 살리거나 잡을 무리의 돌 하나 */
  target: number;
  /** 두어 볼 빈 자리 */
  area: readonly number[];
}

/**
 * 사는 쪽(`target` 편)이 `toPlay` 차례에 시작해, 정한 자리 안에서 두어 `depth`수(두 편 합) 안에 산 모양이 되나.
 * 잡는 쪽은 무엇을 두든(정한 자리 안, 쉬기 포함) 막지 못해야 한다. 따내면 잡은 것이다
 */
export function canLive(
  board: Board,
  problem: LifeProblem,
  toPlay: Stone,
  depth: number,
): boolean {
  const hash = boardHash(board);
  const path = new Path<boolean>([hash]);
  return readLive(board, hash, problem, toPlay, depth, path);
}

/**
 * `canLive`의 읽기. `hash`는 `board`의 판 지문으로, 둔 수에서 센 값을 넘겨 다시 세지 않는다.
 * 판과 지문이 어긋나면 길과 기억(`Path`)이 틀어지니 이 파일 안에서 판과 함께 센 지문만 넘긴다
 */
function readLive(
  board: Board,
  hash: string,
  problem: LifeProblem,
  toPlay: Stone,
  depth: number,
  path: Path<boolean>,
): boolean {
  const owner = board[problem.target];
  if (!owner) return false;
  if (passAliveStones(board, owner).has(problem.target)) return true;
  if (depth <= 0) return false;
  const key = `${hash}:${toPlay}:${depth}`;
  const known = path.recall(key);
  if (known !== undefined) return known;
  const outer = path.open();
  let result: boolean;
  if (toPlay === owner) {
    // 사는 쪽: 한 수라도 살면 산다. 쉬기는 살 길이 아니다(산 모양이 아니면 그대로다)
    result = false;
    for (const at of problem.area) {
      const next = place(board, at, toPlay, path);
      if (!next) continue;
      path.add(next.key, next.board);
      const ok = readLive(
        next.board,
        next.key,
        problem,
        other(toPlay),
        depth - 1,
        path,
      );
      path.delete();
      if (ok) {
        result = true;
        break;
      }
    }
  } else {
    // 잡는 쪽: 모든 수(쉬기 포함)에 사는 쪽이 살아야 산다
    result = readLive(board, hash, problem, other(toPlay), depth - 1, path);
    if (result)
      for (const at of problem.area) {
        const next = place(board, at, toPlay, path);
        if (!next) continue;
        path.add(next.key, next.board);
        const ok =
          next.board[problem.target] === owner &&
          readLive(
            next.board,
            next.key,
            problem,
            other(toPlay),
            depth - 1,
            path,
          );
        path.delete();
        if (!ok) {
          result = false;
          break;
        }
      }
  }
  return path.close(outer, key, result);
}

/**
 * 잡는 쪽(`target` 상대 편)이 정한 자리 안에서 두어 `depth`수(두 편 합) 안에 그 무리를 따내나.
 * 사는 쪽은 무엇을 두든(정한 자리 안, 쉬기 포함) 막지 못해야 한다. 빅(세키)처럼 따낼 수 없으면 잡은 것이 아니다
 */
export function canKill(
  board: Board,
  problem: LifeProblem,
  toPlay: Stone,
  depth: number,
): boolean {
  const hash = boardHash(board);
  const path = new Path<boolean>([hash]);
  return readKill(board, hash, problem, toPlay, depth, path);
}

/**
 * `canKill`의 읽기. `hash`는 `board`의 판 지문으로, 둔 수에서 센 값을 넘겨 다시 세지 않는다.
 * 판과 지문이 어긋나면 길과 기억(`Path`)이 틀어지니 이 파일 안에서 판과 함께 센 지문만 넘긴다
 */
function readKill(
  board: Board,
  hash: string,
  problem: LifeProblem,
  toPlay: Stone,
  depth: number,
  path: Path<boolean>,
): boolean {
  const owner = board[problem.target];
  if (!owner) return true;
  if (depth <= 0) return false;
  if (passAliveStones(board, owner).has(problem.target)) return false;
  const key = `${hash}:${toPlay}:${depth}`;
  const known = path.recall(key);
  if (known !== undefined) return known;
  const killer = other(owner);
  /** 이 수(null이면 쉬기) 뒤 결과 */
  const after = (at: number | null): boolean | null => {
    if (at === null)
      return readKill(board, hash, problem, other(toPlay), depth - 1, path);
    const next = place(board, at, toPlay, path);
    if (!next) return null;
    if (next.board[problem.target] !== owner) return true;
    path.add(next.key, next.board);
    const ok = readKill(
      next.board,
      next.key,
      problem,
      other(toPlay),
      depth - 1,
      path,
    );
    path.delete();
    return ok;
  };
  const moves: (number | null)[] = [...problem.area, null];
  const outer = path.open();
  let result: boolean;
  if (toPlay === killer) {
    result = false;
    for (const at of moves)
      if (after(at) === true) {
        result = true;
        break;
      }
  } else {
    result = true;
    for (const at of moves)
      if (after(at) === false) {
        result = false;
        break;
      }
  }
  return path.close(outer, key, result);
}

/**
 * 사활 문제의 첫 수 가운데 정답들.
 * `toPlay`가 사는 쪽이면 두어서 산 모양을 만들 수 있게 되는 수,
 * 잡는 쪽이면 두어서 상대를 끝내 따낼 수 있게 되는 수
 */
export function lifeKeyMoves(
  board: Board,
  problem: LifeProblem,
  toPlay: Stone,
  depth: number,
): number[] {
  const owner = board[problem.target] as Cell;
  const out: number[] = [];
  for (const at of problem.area) {
    const path = new Path<boolean>([boardHash(board)]);
    const next = place(board, at, toPlay, path);
    if (!next) continue;
    path.add(next.key, next.board);
    const args = [problem, other(toPlay), depth - 1, path] as const;
    const good =
      toPlay === owner
        ? readLive(next.board, next.key, ...args)
        : next.board[problem.target] !== owner ||
          readKill(next.board, next.key, ...args);
    if (good) out.push(at);
  }
  return out;
}

/**
 * 사활 문제의 첫 수 가운데 틀린 수가 정말 반대 결과가 되는가(빅이나 애매한 결과가 없는가).
 * 사는 쪽 문제면 정답 말고는 모두 잡히고, 잡는 쪽 문제면 정답 말고는 모두 산다
 */
export function lifeWrongMovesFail(
  board: Board,
  problem: LifeProblem,
  toPlay: Stone,
  depth: number,
  answers: readonly number[],
): boolean {
  const owner = board[problem.target] as Stone;
  for (const at of problem.area) {
    if (answers.includes(at)) continue;
    const path = new Path<boolean>([boardHash(board)]);
    const next = place(board, at, toPlay, path);
    if (!next) continue;
    path.add(next.key, next.board);
    const args = [problem, other(toPlay), depth - 1, path] as const;
    const fails =
      toPlay === owner
        ? next.board[problem.target] !== owner ||
          readKill(next.board, next.key, ...args)
        : readLive(next.board, next.key, ...args);
    if (!fails) return false;
  }
  return true;
}

/** 수상전을 읽는 판 둘레: 맞붙은 흑 무리·백 무리의 돌 하나씩과, 두 편이 두어 볼 빈 자리 */
export interface RaceProblem {
  black: number;
  white: number;
  area: readonly number[];
}

/** 수상전 결과: 먼저 상대 무리를 따낸 편(1 흑, 2 백). 0은 정한 수 안에 어느 쪽도 따내지 못함(빅이거나 수가 모자람) */
export type RaceWinner = 0 | Stone;

/**
 * 수상전 읽기: 두 무리를 함께 읽는다. `toPlay` 차례에 시작해 두 편이 정한 자리 안(쉬기 포함)에서 번갈아 두어,
 * 누가 먼저 상대 무리를 따내나. 둘 다 가장 좋게 둔다: 이길 수 있으면 이기고, 못 이기면 지지 않는(0) 쪽을 고른다.
 * 두 편이 잇달아 쉬거나 `depth`수(두 편 합)를 다 두면 0이다. 읽는 길 위에서 같은 판이 다시 나오는 수는 두지 않는다.
 * `history`는 앞에서 지나온 판들이다(그 판이 다시 나오는 수도 두지 않는다)
 */
export function raceWinner(
  board: Board,
  problem: RaceProblem,
  toPlay: Stone,
  depth: number,
  passed = false,
  history: readonly string[] = [],
): RaceWinner {
  const hash = boardHash(board);
  return readRace(
    board,
    hash,
    problem,
    toPlay,
    depth,
    passed,
    new Path([...history, hash]),
  );
}

/**
 * `raceWinner`의 읽기. `hash`는 `board`의 판 지문으로, 둔 수에서 센 값을 넘겨 다시 세지 않는다.
 * 판과 지문이 어긋나면 길과 기억(`Path`)이 틀어지니 이 파일 안에서 판과 함께 센 지문만 넘긴다
 */
function readRace(
  board: Board,
  hash: string,
  problem: RaceProblem,
  toPlay: Stone,
  depth: number,
  passed: boolean,
  path: Path<RaceWinner>,
): RaceWinner {
  if (board[problem.white] !== 2) return 1;
  if (board[problem.black] !== 1) return 2;
  if (depth <= 0) return 0;
  const key = `${hash}:${toPlay}:${depth}:${passed}`;
  const known = path.recall(key);
  if (known !== undefined) return known;
  const rank = (w: RaceWinner) => (w === toPlay ? 2 : w === 0 ? 1 : 0);
  const outer = path.open();
  // 쉬기: 두 편이 잇달아 쉬면 끝(따낸 편 없음)
  let best: RaceWinner = passed
    ? 0
    : readRace(board, hash, problem, other(toPlay), depth - 1, true, path);
  for (const at of problem.area) {
    if (rank(best) === 2) break;
    const next = place(board, at, toPlay, path);
    if (!next) continue;
    path.add(next.key, next.board);
    const w = readRace(
      next.board,
      next.key,
      problem,
      other(toPlay),
      depth - 1,
      false,
      path,
    );
    path.delete();
    if (rank(w) > rank(best)) best = w;
  }
  return path.close(outer, key, best);
}

/** 흑이 `at`에 두면(null은 쉬기) 수상전이 어떻게 끝나나(그 뒤 백 차례, 두 편 모두 가장 좋게). `history`는 앞에서 지나온 판들(같은 판 금지) */
export function raceAfter(
  board: Board,
  problem: RaceProblem,
  at: number | null,
  depth: number,
  history: readonly string[] = [],
): RaceWinner | null {
  if (at === null)
    return raceWinner(board, problem, 2, depth - 1, true, history);
  const path = new Path<RaceWinner>([...history, boardHash(board)]);
  const next = place(board, at, 1, path);
  if (!next) return null;
  path.add(next.key, next.board);
  return readRace(next.board, next.key, problem, 2, depth - 1, false, path);
}

/** 수상전 첫 수 가운데 흑이 먼저 백 무리를 따내게 되는 수들(정한 자리 차례) */
export function raceKeyMoves(
  board: Board,
  problem: RaceProblem,
  depth: number,
): number[] {
  return problem.area.filter(
    (at) => raceAfter(board, problem, at, depth) === 1,
  );
}

/**
 * 수상전에서 흑이 백 무리를 따내기까지 걸리는 가장 짧은 수(두 편 합, 반수). `toPlay` 차례부터 센다.
 * 흑은 가장 빨리, 백은 가장 오래 버티게 둔다(수상전 읽기 `raceWinner`를 한 수씩 깊게 다시 읽는다).
 * `limit`수 안에 흑이 따낼 수 없으면 null
 */
export function raceLength(
  board: Board,
  problem: RaceProblem,
  toPlay: Stone,
  limit: number,
): number | null {
  const path = new Path<RaceWinner>([boardHash(board)]);
  return shortestWin(board, problem, toPlay, 1, limit, path);
}

/**
 * `winner`가 이기는 가장 짧은 수(두 편 합). q수 안에 이기면 더 긴 수 안에도 이기므로(같은 길로 이긴다) 반씩 좁혀 찾는다.
 * `limit`수 안에 못 이기면 null. `path`에 든 기억은 열쇠에 남은 수가 들어 있어 깊이가 달라도 함께 쓴다
 */
function shortestWin(
  board: Board,
  problem: RaceProblem,
  toPlay: Stone,
  winner: Stone,
  limit: number,
  path: Path<RaceWinner>,
): number | null {
  const hash = boardHash(board);
  const wins = (q: number) =>
    readRace(board, hash, problem, toPlay, q, false, path) === winner;
  if (limit < 1 || !wins(limit)) return null;
  let lo = 1;
  let hi = limit;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (wins(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/**
 * 끝까지 두어 따내기(수상전 응용)에서 백이 받는 수: 흑이 따내기까지 가장 오래 걸리게 버틴다.
 * 흑 무리를 따내는 수가 있으면 그 수를 둔다. 흑이 따낼 수 없게 되는 수가 있으면 그 가운데 백이 가장 빨리 흑 무리를 따내게 되는 수를
 * 둔다(흑이 틀린 수를 둔 뒤, 판을 끝까지 두면 백이 실제로 따낸다).
 * 버티는 길이가 같으면 흑 무리 공배를 더 줄이는 수(수상전에서 백도 흑 공배를 메운다), 그다음 백 무리의 공배(바깥 공배든 공동 공배든)가
 * 아닌 자리(공동 공배보다 흑에게만 붙은 바깥 공배를 먼저 메운다), 그것도 같으면 정한 자리 차례로 첫 수다.
 * 쉬기는 모든 수보다 오래 버틸 때만 고른다(null). 같은 판은 늘 같은 수.
 * `history`는 이번 판에 나왔던 판 지문이다. 같은 판 모양이 되는 수는 두지 않는다
 */
export function raceDefense(
  board: Board,
  problem: RaceProblem,
  limit: number,
  history: readonly string[] = [boardHash(board)],
): number | null {
  const seen = new Set(history);
  let best: number | null = null;
  let bestLength = -1;
  let bestLibs = Number.POSITIVE_INFINITY;
  let bestOwn = -1;
  // 흑이 따낼 수 없게 되는 수 가운데 백이 가장 빨리 이기는 수(undefined는 아직 없음)
  let winning: number | null | undefined;
  let bestWin = Number.POSITIVE_INFINITY;
  // 후보마다 같은 판을 다시 읽지 않게 길과 기억을 함께 쓴다
  const path = new Path<RaceWinner>(seen);
  const whiteLibs = groupOf(board, problem.white).liberties;
  for (const at of [...problem.area, null]) {
    let next = board;
    if (at !== null) {
      const placed = tryPlace(board, at, 2);
      if (!placed.ok) continue;
      const key = boardHash(placed.board);
      if (seen.has(key)) continue;
      next = placed.board;
    }
    if (next[problem.black] !== 1) return at;
    const key = boardHash(next);
    const placed = !path.has(key);
    if (placed) path.add(key, next);
    const length = shortestWin(next, problem, 1, 1, limit, path);
    const lost =
      length === null ? shortestWin(next, problem, 1, 2, limit, path) : null;
    if (placed) path.delete();
    if (length === null) {
      // 흑이 따낼 수 없게 되는 수: 백이 가장 빨리 흑 무리를 따내게 되는 것을 고른다
      const win = lost ?? Number.POSITIVE_INFINITY;
      if (winning === undefined || win < bestWin) {
        bestWin = win;
        winning = at;
      }
      continue;
    }
    const libs = groupOf(next, problem.black).liberties.length;
    // 백 무리의 공배(바깥 공배든 공동 공배든)에 두지 않는 수, 곧 흑 무리에만 붙은 바깥 공배를 메우는 수가 앞선다
    const own = at !== null && whiteLibs.includes(at) ? 0 : 1;
    if (
      length > bestLength ||
      (length === bestLength &&
        (libs < bestLibs || (libs === bestLibs && own > bestOwn)))
    ) {
      bestLength = length;
      bestLibs = libs;
      bestOwn = own;
      best = at;
    }
  }
  return winning !== undefined ? winning : best;
}

/** 끝내기 읽기 결과: 두 편이 가장 좋게 둘 때 끝난 판의 점수 차(흑 − 백, 덤 빼고)와, 그 점수 차를 내는 첫 수들(null은 쉬기) */
export interface EndgameResult {
  score: number;
  best: (number | null)[];
}

/**
 * 끝내기 읽기(수 배우기 끝내기, docs/23): `toPlay`가 둘 차례에, 정한 빈 자리(`area`) 안에서만 두거나 쉰다.
 * 두 편이 잇달아 쉬면 판 위 그대로 센다(`areaScore`, 돌 수 + 집 수). 흑은 점수 차를 크게, 백은 작게 둔다.
 * 판 나머지는 이미 다 막혔다고 보고 두지 않는다(그래서 정한 자리가 적으면 끝까지 읽는다).
 * 다만 정한 자리에 붙은 무리가 단수가 되면 두 가지를 더 둔다. 그 활로가 자기 집(`areaOwners`가 그 편 것으로 센 빈 점)이면 그 편은 거기에 이어 받을 수 있다.
 * 자기 집을 자기 돌로 채우는 것은 점수(돌 수 + 집 수)를 바꾸지 않으니 셈이 어긋나지 않는다.
 * 또 그 무리가 상대 무리면 마지막 활로에 두어 따낼 수 있다(받지 않은 선수를 벌하는 수).
 * 정한 자리에 붙지 않은 무리는 보지 않는다(끝내기 한 곳만 셀 때 다른 곳이 섞이지 않게)
 * 읽는 길 위에서 같은 판 모양이 다시 나오는 수(패 되따내기)는 두지 않는다.
 * `passed`는 바로 앞 수가 쉬기였는지(이번에도 쉬면 끝난다). `history`는 앞에서 지나온 판들(그 판이 다시 나오는 수도 두지 않는다)
 */
export function solveEndgame(
  board: Board,
  area: readonly number[],
  toPlay: Stone,
  passed = false,
  history: readonly string[] = [],
): EndgameResult {
  const reader = endgameReader(board, area, history);
  const { score, best } = reader.choose(board, toPlay, passed);
  return { score, best };
}

/** 끝내기 읽기에서 한 판의 수 하나(null은 쉬기)와 그 뒤 두 편이 가장 좋게 둘 때 끝난 판의 점수 차 */
export interface EndgameChoice {
  at: number | null;
  score: number;
}

/**
 * 끝내기 읽기 도구(`solveEndgame`과 같은 읽기). 읽은 판을 기억해 두어, 같은 장면에서 첫 수마다의 결과(`choose`)와
 * 두 편이 끝까지 가장 좋게 둔 수순(`line`)을 여러 번 물어도 다시 읽지 않는다.
 * 읽는 길의 같은 판 금지는 `history`(앞에서 지나온 판들)와 `start`부터 센다(`line`은 둔 수의 판을 길에 더한다)
 */
export function endgameReader(
  start: Board,
  area: readonly number[],
  history: readonly string[] = [],
) {
  const path = new Path<number>([...history, boardHash(start)]);
  const board = start;
  /** 이 편이 둘 수 있는 자리: 정한 자리, 단수인 자기 무리의 활로 가운데 자기 집, 단수인 상대 무리를 따내는 자리 */
  const size = sizeOf(board);
  const inArea = new Set(area);
  // 볼 자리(정한 자리와 그 이웃)를 자리 차례로 한 번만 모아 둔다. 마디마다 판 전체를 훑지 않는다
  const watched = [
    ...new Set([...area, ...area.flatMap((a) => [...neighbors(a, size)])]),
  ].sort((a, c) => a - c);
  const movesFor = (b: Board, turn: Stone): number[] => {
    // 자리 주인은 단수인 자기 무리가 있을 때만 센다
    let owners: Cell[] | null = null;
    const extra = new Set<number>();
    // 한 무리는 볼 자리 가운데 가장 앞 돌에서 한 번만 읽는다(같은 무리의 다른 돌은 활로가 같다)
    const grouped = new Set<number>();
    for (const p of watched) {
      if (!b[p] || grouped.has(p)) continue;
      const { stones, liberties: libs } = groupOf(b, p);
      for (const s of stones) grouped.add(s);
      if (libs.length !== 1) continue;
      const lib = libs[0] as number;
      if (b[p] !== turn) extra.add(lib);
      else {
        owners ??= areaOwners(b);
        if (owners[lib] === turn) extra.add(lib);
      }
    }
    return [...area, ...[...extra].filter((p) => !inArea.has(p))];
  };
  const scoreOf = (b: Board) => {
    const s = areaScore(b);
    return s.black - s.white;
  };
  /** `hash`는 `b`의 판 지문(둔 수에서 이미 셌으면 넘겨 다시 세지 않는다) */
  const value = (
    b: Board,
    turn: Stone,
    afterPass: boolean,
    hash = boardHash(b),
  ): number => {
    const key = `${hash}:${turn}:${afterPass ? 1 : 0}`;
    const known = path.recall(key);
    if (known !== undefined) return known;
    const better = (a: number, c: number) =>
      turn === 1 ? Math.max(a, c) : Math.min(a, c);
    const outer = path.open();
    let result = afterPass ? scoreOf(b) : value(b, other(turn), true, hash);
    for (const at of movesFor(b, turn)) {
      const next = place(b, at, turn, path);
      if (!next) continue;
      path.add(next.key, next.board);
      result = better(result, value(next.board, other(turn), false, next.key));
      path.delete();
    }
    return path.close(outer, key, result);
  };
  /** `b`에서 `toPlay`가 둘 수마다의 결과와, 가장 좋은 점수 차와 그 수들(자리 차례, 쉬기는 끝) */
  const choose = (b: Board, toPlay: Stone, passed = false) => {
    const choices: EndgameChoice[] = [];
    // 묻는 판도 길 위의 판이다(길에 없으면 읽는 동안만 더한다)
    const here = boardHash(b);
    const added = !path.has(here);
    if (added) path.add(here, b);
    for (const at of [...movesFor(b, toPlay), null]) {
      if (at === null) {
        choices.push({
          at,
          score: passed ? scoreOf(b) : value(b, other(toPlay), true),
        });
        continue;
      }
      const next = place(b, at, toPlay, path);
      if (!next) continue;
      path.add(next.key, next.board);
      choices.push({
        at,
        score: value(next.board, other(toPlay), false, next.key),
      });
      path.delete();
    }
    if (added) path.delete();
    let score: number | null = null;
    let best: (number | null)[] = [];
    for (const { at, score: v } of choices) {
      if (score === null || (toPlay === 1 ? v > score : v < score)) {
        score = v;
        best = [at];
      } else if (v === score) best.push(at);
    }
    return { score: score ?? scoreOf(b), best, choices };
  };
  /**
   * `b`에서 `toPlay`부터 두 편이 끝까지 가장 좋게 둔 수순(쉬기는 빼고), 끝난 판과 그 점수 차.
   * 늘 가장 좋은 수 가운데 첫 것(`best[0]`)을 둔다. 문제 화면이 받는 수를 고르는 것과 같다
   */
  const line = (b: Board, toPlay: Stone, passed = false) => {
    const moves: number[] = [];
    let added = 0;
    let now = b;
    let turn = toPlay;
    let passes = passed ? 1 : 0;
    while (passes < 2) {
      const move = choose(now, turn, passes > 0).best[0] ?? null;
      if (move === null) passes++;
      else {
        const next = place(now, move, turn, path);
        if (!next) throw new Error("끝내기 수순을 둘 수 없다");
        path.add(next.key, next.board);
        added++;
        now = next.board;
        moves.push(move);
        passes = 0;
      }
      turn = other(turn);
    }
    while (added-- > 0) path.delete();
    return { moves, end: now, score: scoreOf(now) };
  };
  return { choose, line };
}

/**
 * 끝내기 한 곳의 크기: 그 자리들 안에서만 둘 때, 흑이 먼저 둔 결과와 백이 먼저 둔 결과의 점수 차(흑 − 백) 차이.
 * 「이 끝내기는 n점짜리」의 n이다(먼저 두는 편이 n점을 더 얻는다)
 */
export function endgameSize(board: Board, area: readonly number[]): number {
  return (
    solveEndgame(board, area, 1).score - solveEndgame(board, area, 2).score
  );
}
