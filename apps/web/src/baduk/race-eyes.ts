import {
  type Board,
  groupOf,
  neighbors,
  type RaceProblem,
  type Stone,
  sizeOf,
  tryPlace,
} from "@game/baduk-engine";

/*
 * 수상전 「유가무가·큰 눈」(docs/25 7-1)의 공배 세기. 단원 글이 가르치는 세는 법을 그대로 셈으로 옮겼다.
 * - 무리의 공배는 셋으로 나눈다: 눈(그 무리 돌로만 둘러싸인 빈 자리 덩이), 공동 공배(두 무리에 함께 붙은 공배), 바깥 공배(나머지)
 * - 수(따내려면 상대가 메워야 하는 수): 눈이 없는 두 무리는 바깥 공배 + 공동 공배.
 *   유가무가: 한쪽에만 눈이 있으면 공동 공배는 눈 있는 쪽 수에만 센다(눈 없는 쪽은 바깥 공배만)
 *   큰 눈: 눈 칸이 셋까지는 칸 수만큼, 네모 모양 네 칸은 5수다(상대가 안에 넣은 돌은 이미 메운 수로 뺀다)
 * - 차례인 편의 수가 상대 수보다 적지 않으면 차례인 편이 먼저 따낸다
 * 「개념만 모르는 풀이」는 같은 셈에서 규칙 하나만 뺀다(`CountRules`): 유가무가를 모르면 눈을 수 하나로만 보고 공동 공배를
 * 두 무리 모두에 세고, 큰 눈을 모르면 눈의 수를 칸 수로 센다. race-eyes.test.ts가 정답 셈은 엔진 수상전 읽기와 같고,
 * 문제마다 그 문제의 개념을 뺀 셈은 정답과 갈리며 다른 개념을 뺀 셈은 정답과 같은지 본다.
 * 두 무리 모두 눈이 있거나 한 무리에 눈이 둘 넘게 있는 판은 이 셈이 다루지 않는다(null).
 */

/** 세는 규칙. 정답 셈은 둘 다 켠다. 개념만 모르는 풀이는 그 개념 하나를 끈다 */
export interface CountRules {
  /** 유가무가: 한쪽에만 눈이 있으면 공동 공배는 눈 있는 쪽 수에만 센다 */
  yugamuga: boolean;
  /** 큰 눈: 눈 칸이 넷 넘으면 칸 수보다 수가 많다(`BIG_EYE_LIBERTIES`) */
  bigEye: boolean;
}

export const FULL_RULES: CountRules = { yugamuga: true, bigEye: true };

/**
 * 눈 칸 수 → 그 눈을 메워 따내기까지 상대가 두어야 하는 수(큰 눈). 단원 문제의 큰 눈은 모두 네모 모양 네 칸이고,
 * 그 수(5)는 엔진 수상전 읽기로 확인했다(race-eyes.test.ts). 다섯 칸 넘는 눈은 이 셈이 다루지 않는다(null)
 */
export const BIG_EYE_LIBERTIES: Readonly<Record<number, number>> = {
  1: 1,
  2: 2,
  3: 3,
  4: 5,
};

/** 한 무리의 공배 나눔 */
export interface SideLiberties {
  /** 바깥 공배: 그 무리에만 붙고 눈이 아닌 공배 */
  outside: number[];
  /** 눈 칸(없으면 빈 배열). 상대가 안에 들여놓은 돌 자리도 든다 */
  eye: number[];
  /** 눈 안에 상대가 들여놓은 돌 수 */
  filled: number;
}

export interface RaceLiberties {
  black: SideLiberties;
  white: SideLiberties;
  /** 공동 공배: 두 무리에 함께 붙은 공배 */
  shared: number[];
}

/** `at`이 든 덩이: 빈 점과 `inside`(상대 돌 가운데 상대 수상전 무리가 아닌 것)를 이어 간다 */
function regionOf(
  board: Board,
  at: number,
  inside: (p: number) => boolean,
): number[] {
  const size = sizeOf(board);
  const seen = new Set([at]);
  const stack = [at];
  while (stack.length > 0) {
    const p = stack.pop() as number;
    for (const n of neighbors(p, size))
      if ((board[n] === 0 || inside(n)) && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
  }
  return [...seen].sort((a, b) => a - b);
}

/**
 * 무리의 눈들: 둘레가 모두 그 무리 돌인 덩이. 덩이에는 빈 점과, 상대가 그 안에 들여놓은 돌(상대 수상전 무리와 이어지지 않은 돌)이 든다.
 * 눈 칸 수는 덩이 크기, 안에 든 상대 돌은 상대가 이미 메운 수다(`eyeValue`)
 */
function eyesOf(
  board: Board,
  stones: readonly number[],
  enemyGroup: readonly number[],
): { cells: number[]; filled: number }[] {
  const size = sizeOf(board);
  const own = new Set(stones);
  const color = board[stones[0] as number];
  const enemy = new Set(enemyGroup);
  const inside = (p: number) =>
    board[p] !== 0 && board[p] !== color && !enemy.has(p);
  const eyes: { cells: number[]; filled: number }[] = [];
  const seen = new Set<number>();
  for (const s of stones)
    for (const l of neighbors(s, size)) {
      if (board[l] === color || enemy.has(l) || seen.has(l)) continue;
      const region = regionOf(board, l, inside);
      for (const r of region) seen.add(r);
      const closed = region.every((r) =>
        neighbors(r, size).every(
          (n) => board[n] === 0 || inside(n) || own.has(n),
        ),
      );
      if (closed && region.some((r) => board[r] === 0))
        eyes.push({
          cells: region,
          filled: region.filter((r) => board[r] !== 0).length,
        });
    }
  return eyes;
}

/** 두 무리의 공배를 바깥 공배·공동 공배·눈으로 나눈다. 한 무리에 눈이 둘 넘으면 null(이 셈이 다루지 않는 판) */
export function raceLiberties(
  board: Board,
  problem: RaceProblem,
): RaceLiberties | null {
  const b = groupOf(board, problem.black);
  const w = groupOf(board, problem.white);
  const bEyes = eyesOf(board, b.stones, w.stones);
  const wEyes = eyesOf(board, w.stones, b.stones);
  if (bEyes.length > 1 || wEyes.length > 1) return null;
  const bEye = bEyes[0] ?? { cells: [], filled: 0 };
  const wEye = wEyes[0] ?? { cells: [], filled: 0 };
  const shared = b.liberties.filter((l) => w.liberties.includes(l));
  const sort = (ps: number[]) => [...ps].sort((x, y) => x - y);
  return {
    black: {
      outside: sort(
        b.liberties.filter(
          (l) => !shared.includes(l) && !bEye.cells.includes(l),
        ),
      ),
      eye: bEye.cells,
      filled: bEye.filled,
    },
    white: {
      outside: sort(
        w.liberties.filter(
          (l) => !shared.includes(l) && !wEye.cells.includes(l),
        ),
      ),
      eye: wEye.cells,
      filled: wEye.filled,
    },
    shared: sort(shared),
  };
}

/**
 * 눈의 수: 큰 눈을 알면 표대로, 모르면 칸 수. 상대가 안에 들여놓은 돌은 이미 메운 수라 뺀다. 표에 없는 크기는 null
 */
export function eyeLiberties(
  side: SideLiberties,
  rules: CountRules,
): number | null {
  const cells = side.eye.length;
  if (cells === 0) return 0;
  const whole = rules.bigEye ? BIG_EYE_LIBERTIES[cells] : cells;
  return whole === undefined ? null : whole - side.filled;
}

/** 두 무리의 수(따내려면 상대가 메워야 하는 수). 두 무리 모두 눈이 있거나 셀 수 없는 눈이면 null */
export function raceCounts(
  libs: RaceLiberties,
  rules: CountRules,
): { black: number; white: number } | null {
  const bEye = eyeLiberties(libs.black, rules);
  const wEye = eyeLiberties(libs.white, rules);
  if (bEye === null || wEye === null) return null;
  if (libs.black.eye.length > 0 && libs.white.eye.length > 0) return null;
  const s = libs.shared.length;
  // 유가무가를 알면 눈 없는 쪽은 공동 공배를 제 수로 세지 못한다
  const bShared = libs.white.eye.length > 0 && rules.yugamuga ? 0 : s;
  const wShared = libs.black.eye.length > 0 && rules.yugamuga ? 0 : s;
  return {
    black: libs.black.outside.length + bShared + bEye,
    white: libs.white.outside.length + wShared + wEye,
  };
}

/** 세어서 정한 수상전 결과: `toPlay` 차례에 먼저 상대 무리를 따낼 편. 셀 수 없는 판이면 null */
export function countWinner(
  board: Board,
  problem: RaceProblem,
  toPlay: Stone,
  rules: CountRules,
): Stone | null {
  if (board[problem.white] !== 2) return 1;
  if (board[problem.black] !== 1) return 2;
  const libs = raceLiberties(board, problem);
  if (!libs) return null;
  const counts = raceCounts(libs, rules);
  if (!counts) return null;
  const mine = toPlay === 1 ? counts.black : counts.white;
  const theirs = toPlay === 1 ? counts.white : counts.black;
  return mine >= theirs ? toPlay : toPlay === 1 ? 2 : 1;
}

/** 한 판의 공배 나눔과 두 무리의 수(정답 셈) */
export interface RaceTally {
  libs: RaceLiberties;
  black: number;
  white: number;
}

export function tallyOf(
  board: Board,
  problem: RaceProblem,
  rules: CountRules = FULL_RULES,
): RaceTally {
  const libs = raceLiberties(board, problem);
  const counts = libs && raceCounts(libs, rules);
  if (!libs || !counts) throw new Error("셀 수 없는 판");
  return { libs, black: counts.black, white: counts.white };
}

/**
 * 「유가무가·큰 눈」 문제의 해설 사실: 흑이 첫 수(열쇠 자리)에 둔 뒤(백 차례)와, 백이 먼저 그 자리에 둔 뒤(흑 차례)의 공배와 수.
 * `naive`는 그 문제의 개념만 뺀 셈으로 센 수다(같은 두 판). race-eyes.test.ts가 판마다 이 수로 정한 결과가 엔진 읽기와 같은지 본다
 */
export interface RaceEyesFacts {
  key: number;
  after: RaceTally;
  swap: RaceTally;
  naive: { after: RaceTally; swap: RaceTally };
}

export function raceEyesFacts(
  board: Board,
  problem: RaceProblem,
  key: number,
  concept: "yugamuga" | "bigEye",
): RaceEyesFacts {
  const mine = tryPlace(board, key, 1);
  const theirs = tryPlace(board, key, 2);
  if (!mine.ok || !theirs.ok) throw new Error("열쇠 자리에 둘 수 없다");
  const naiveRules: CountRules =
    concept === "yugamuga"
      ? { ...FULL_RULES, yugamuga: false }
      : { ...FULL_RULES, bigEye: false };
  return {
    key,
    after: tallyOf(mine.board, problem),
    swap: tallyOf(theirs.board, problem),
    naive: {
      after: tallyOf(mine.board, problem, naiveRules),
      swap: tallyOf(theirs.board, problem, naiveRules),
    },
  };
}

/**
 * 단원 「첫 수 고르는 법」대로 고른 한 수: 세는 법으로 고른 수(`countKeyMoves`) 가운데 이웃 빈 칸이 가장 많은 자리
 * (백이 남은 빈 자리를 두 눈으로 나눌 급소), 같으면 읽는 차례(판 위 줄부터)로 첫 것. 고를 수가 없으면 null
 */
export function lessonMove(board: Board, problem: RaceProblem): number | null {
  const size = sizeOf(board);
  const empties = (m: number) =>
    neighbors(m, size).filter((n) => board[n] === 0).length;
  const picked = countKeyMoves(board, problem, FULL_RULES).sort(
    (a, b) => empties(b) - empties(a) || a - b,
  );
  return picked[0] ?? null;
}

/**
 * 세어서 고르는 첫 수: 흑이 정한 자리에 두고, 백이 어디에 두든(쉬기·눈 만들기·눈 깨기 포함) 다시 세어 흑이 먼저 따내는 수들.
 * 단원 글이 가르치는 차례 그대로다(내가 둔 뒤 상대가 가장 아픈 곳에 둔다고 보고 센다)
 */
export function countKeyMoves(
  board: Board,
  problem: RaceProblem,
  rules: CountRules,
): number[] {
  return problem.area.filter((m) => {
    const placed = tryPlace(board, m, 1);
    if (!placed.ok) return false;
    if (placed.board[problem.white] !== 2) return true;
    for (const r of [...problem.area, null]) {
      let next = placed.board;
      if (r !== null) {
        const reply = tryPlace(next, r, 2);
        if (!reply.ok) continue;
        next = reply.board;
      }
      if (countWinner(next, problem, 1, rules) !== 1) return false;
    }
    return true;
  });
}
