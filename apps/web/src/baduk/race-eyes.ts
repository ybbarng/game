import {
  type Board,
  groupOf,
  neighbors,
  type RaceProblem,
  type Stone,
  sizeOf,
} from "@game/baduk-engine";

/*
 * 수상전 「유가무가·큰 눈」(docs/25 7-1)의 수 세기. 단원 글이 가르치는 세는 법을 그대로 셈으로 옮겼다.
 * - 무리의 공배는 셋으로 나눈다: 눈(그 무리 돌로만 둘러싸인 덩이), 공동 공배(두 무리에 함께 붙은 공배), 바깥 공배(나머지)
 * - 수(누가 먼저 따내는지 견주려고 무리마다 세는 값): 눈이 없는 두 무리는 바깥 공배 + 공동 공배.
 *   유가무가: 한쪽에만 눈이 있으면 공동 공배는 눈 있는 쪽 수에만 센다(눈 없는 쪽은 바깥 공배만)
 *   큰 눈: 한 칸 눈은 1수, 네모 모양 네 칸 눈은 5수다(상대가 안에 넣은 돌은 이미 메운 수로 뺀다). 다른 크기의 눈은 다루지 않는다
 * - 차례인 편의 수가 상대 수보다 적지 않으면 차례인 편이 먼저 따낸다
 * 「개념만 모르는 풀이」는 같은 셈에서 규칙 하나만 뺀다(`CountRules`): 유가무가를 모르면 공동 공배를 두 무리 수에 모두 세고,
 * 큰 눈을 모르면 눈의 수를 칸 수로 센다. race-eyes.test.ts가 문제마다 그 개념을 뺀 셈은 판단(누가 따내나)이나 수를 틀리고,
 * 다른 개념을 뺀 셈은 모두 맞히는지 본다. 정답 셈의 판단이 엔진 수상전 읽기와 같은지는 bench race-eyes.strength.ts가 본다.
 * 두 무리 모두 눈이 있거나 한 무리에 눈이 둘 넘게 있는 판은 이 셈이 다루지 않는다(null).
 */

/** 세는 규칙. 정답 셈은 둘 다 켠다. 개념만 모르는 풀이는 그 개념 하나를 끈다 */
export interface CountRules {
  /** 유가무가: 한쪽에만 눈이 있으면 공동 공배는 눈 있는 쪽 수에만 센다 */
  yugamuga: boolean;
  /** 큰 눈: 네모 모양 네 칸 눈은 칸 수(4)보다 많은 5수다(`BIG_EYE_LIBERTIES`) */
  bigEye: boolean;
}

export const FULL_RULES: CountRules = { yugamuga: true, bigEye: true };

/**
 * 눈 칸 수 → 그 눈을 메워 따내기까지 상대가 두어야 하는 수. 단원이 다루는 눈은 한 칸 눈과 네모 모양 네 칸 눈뿐이고,
 * 네 칸이 5수라는 것은 단원 문제 판을 엔진으로 읽어 확인했다(bench race-eyes.strength.ts). 다른 크기는 null
 */
export const BIG_EYE_LIBERTIES: Readonly<Record<number, number>> = {
  1: 1,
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
 * 눈 칸 수는 덩이 크기, 안에 든 상대 돌은 상대가 이미 메운 수다(`eyeLiberties`)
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

/** 눈의 수: 큰 눈을 알면 표대로, 모르면 칸 수. 상대가 안에 들여놓은 돌은 이미 메운 수라 뺀다. 표에 없는 크기는 null */
export function eyeLiberties(
  side: SideLiberties,
  rules: CountRules,
): number | null {
  const cells = side.eye.length;
  if (cells === 0) return 0;
  if (BIG_EYE_LIBERTIES[cells] === undefined) return null;
  const whole = rules.bigEye ? BIG_EYE_LIBERTIES[cells] : cells;
  return (whole as number) - side.filled;
}

/** 두 무리의 수. 두 무리 모두 눈이 있거나 셀 수 없는 눈이면 null */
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

/** 한 판의 공배 나눔과 두 무리의 수 */
export interface RaceTally {
  libs: RaceLiberties;
  black: number;
  white: number;
}

/** 판단 문제의 답: 흑이 먼저 둘 때 흑 수·백 수와 먼저 따내는 편 */
export interface RaceJudgment extends RaceTally {
  winner: Stone;
}

/** `rules`로 센 판단(흑 차례). 셀 수 없는 판이면 던진다 */
export function judgeByCount(
  board: Board,
  problem: RaceProblem,
  rules: CountRules = FULL_RULES,
): RaceJudgment {
  const libs = raceLiberties(board, problem);
  const counts = libs && raceCounts(libs, rules);
  if (!libs || !counts) throw new Error("셀 수 없는 판");
  return {
    libs,
    black: counts.black,
    white: counts.white,
    winner: counts.black >= counts.white ? 1 : 2,
  };
}

/** 개념 없이 공배 칸을 그대로 센 값(지름길 풀이): 두 무리의 활로 수 */
export function rawLiberties(
  board: Board,
  problem: RaceProblem,
): { black: number; white: number } {
  return {
    black: groupOf(board, problem.black).liberties.length,
    white: groupOf(board, problem.white).liberties.length,
  };
}
