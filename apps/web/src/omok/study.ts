import {
  blockFor,
  type Cell,
  createOmokScenario,
  type Forbidden,
  fivePoints,
  forbiddenReason,
  fourMoves,
  indexOf,
  legalMoves,
  type OmokState,
  other,
  pointAt,
  pointName,
  STANDARD_RULES,
  type Stone,
  threatReplies,
  threatWinFirstMoves,
  threatWinLength,
  type Variant,
  winningFirstMoves,
  winPointsOf,
  xyOf,
} from "@game/omok-engine";

import { obj, ro, subj, topic } from "@/lib/josa";

import type { OmokPuzzle } from "./puzzles";

/** 문제의 규칙. 모두 게임 기본값인 렌주(흑만 3·3·4·4·장목 금지, 2026-10-29 사용자)다 */
export function variantOf(puzzle: OmokPuzzle): Variant {
  return puzzle.variant ?? "renju";
}

/** 내 돌. 「금지로 이기기」 문제(`white`)만 백이고 나머지는 흑이다 */
export function meOf(puzzle: OmokPuzzle): Stone {
  return puzzle.kind === "attack" && puzzle.asWhite ? 2 : 1;
}

/** 돌 이름(해설 글) */
export const STONE_NAME: Record<Stone, string> = { 1: "흑", 2: "백" };

/**
 * 문제 장면에서 시작하는 판. 내가 0번 자리다: 흑과 백 수가 같으면 흑(나)이, 흑이 하나 많으면 백(나)이 둘 차례다
 * (`createOmokScenario`)
 */
export function puzzleState(puzzle: OmokPuzzle): OmokState {
  return createOmokScenario({
    rules: { ...STANDARD_RULES, variant: variantOf(puzzle) },
    black: puzzle.black,
    white: puzzle.white,
  });
}

/** 첫 정답 자리(힌트·정답 보기에 쓴다) */
export function solutionOf(puzzle: OmokPuzzle): number {
  return pointAt(
    puzzle.kind === "attack" ? puzzle.solution : (puzzle.answers[0] as string),
  );
}

const placed = (board: readonly Cell[], at: number, stone: Stone): Cell[] => {
  const next = [...board];
  next[at] = stone;
  return next;
};

type Attack = Extract<OmokPuzzle, { kind: "attack" }>;

/**
 * 공격 문제에서 내가 `left`수 안에 이기는 첫 수들. 보통은 사로만 몰아붙이고,
 * `threes` 문제는 열린 셋 같은 셋 위협도 쓴다(엔진 `vct.ts`). 연습 판정(`judgeMove`)과
 * 문제 증명(시험·bench)이 이 함수 하나로 맞고 틀림을 센다
 */
export function firstWins(
  puzzle: Attack,
  board: readonly Cell[],
  left: number,
): number[] {
  const variant = variantOf(puzzle);
  const me = meOf(puzzle);
  return puzzle.threes
    ? threatWinFirstMoves(board, me, variant, left)
    : winningFirstMoves(board, me, variant, left);
}

/**
 * 내 수를 판정한다. `step`은 지금까지 둔 내 수.
 * - 공격: 다섯이면 푼 것. 첫 수는 정답 자리만, 그다음은 남은 수 안에 몰아 이기는 수면 맞다
 *   (사로만, `threes` 문제는 셋 위협도)
 * - 막기: 정답 자리면 푼 것
 */
export function judgeMove(
  puzzle: OmokPuzzle,
  board: readonly Cell[],
  move: number,
  step: number,
): "solved" | "next" | "wrong" {
  if (puzzle.kind !== "attack")
    return puzzle.answers.map(pointAt).includes(move) ? "solved" : "wrong";
  const variant = variantOf(puzzle);
  // 빠져나오기 첫 수는 bench 증명과 같은 함수로 가린다: 정답이 아닌 수는 모두 「lose」(백이 몰아 이긴다)다.
  if (step === 0 && puzzle.escape)
    return escapeFirstMove(puzzle, board, move, variant) === "win"
      ? "next"
      : "wrong";
  // 첫 수는 정답 자리만 맞다(정답이 하나뿐인 것은 시험이 본다). 읽기 전에 거른다.
  if (step === 0 && move !== pointAt(puzzle.solution)) return "wrong";
  const left = puzzle.moves - step;
  const wins = firstWins(puzzle, board, left);
  if (!wins.includes(move)) return "wrong";
  if (fivePoints(board, meOf(puzzle), variant).includes(move)) return "solved";
  return "next";
}

/** 빠져나오기에서 흑 첫 수 뒤 백의 몰아붙이기를 읽는 깊이(백 수, 마지막 다섯 포함) */
export const ESCAPE_READ = 7;

/**
 * 빠져나오기 흑 첫 수 하나를 가린다. 연습 판정(`judgeMove`)과 증명 bench가 이 함수 하나로 센다.
 * - win: 흑이 정해진 수 안에 몰아 이기는 첫 수(`firstWins`, 렌주에서만)
 * - lose: 그 수를 두면 백이 넷과 셋 위협으로 `ESCAPE_READ`수 안에 이긴다
 * - hold: 그 수 뒤 백이 그 안에 이기지 못한다(버틴다)
 * `variant`를 free로 주면 흑에게 금지가 없다고 치고 본다(금지 자리에도 둘 수 있다)
 */
export function escapeFirstMove(
  puzzle: Attack,
  board: readonly Cell[],
  move: number,
  variant: Variant,
): "win" | "lose" | "hold" {
  if (
    variant === variantOf(puzzle) &&
    firstWins(puzzle, board, puzzle.moves).includes(move)
  )
    return "win";
  return threatWinLength(placed(board, move, 1), 2, variant, ESCAPE_READ) ===
    null
    ? "hold"
    : "lose";
}

/**
 * 상대가 받는 수: 공격하는 쪽(`attacker`, 기본 흑)의 다섯 자리를 막는다. 다섯 자리가 막는 쪽에게 금지라
 * 막을 수 없으면, 그 자리에서 가장 가까운 둘 수 있는 곳에 둔다(공격하는 쪽이 다음에 다섯). 다섯 자리가 없으면 null
 */
export function defenseFor(
  board: readonly Cell[],
  variant: Variant = "renju",
  attacker: Stone = 1,
): number | null {
  const block = blockFor(board, attacker, variant);
  if (block !== null) return block;
  const fives = fivePoints(board, attacker, variant);
  return (
    nearest(board, fives[0], other(attacker), variant).filter(
      (at) => !fives.includes(at),
    )[0] ?? null
  );
}

/** `target`에서 가까운 차례로 `stone`이 둘 수 있는 빈칸(같은 거리면 자리 번호 순). `target`이 없으면 빈 배열 */
function nearest(
  board: readonly Cell[],
  target: number | undefined,
  stone: Stone,
  variant: Variant,
): number[] {
  if (target === undefined) return [];
  const [tx, ty] = xyOf(target);
  const near = (at: number) => {
    const [x, y] = xyOf(at);
    return Math.max(Math.abs(x - tx), Math.abs(y - ty)) * 1000 + at;
  };
  return legalMoves(board, stone, variant).sort((a, b) => near(a) - near(b));
}

/**
 * 공격 문제에서 상대가 받는 수. 내가 넷이면 다섯 자리를 막는다(`defenseFor`).
 * `threes` 문제에서 내가 셋 위협을 두었으면, 막는 수 가운데 내가 이기기까지 가장 오래 걸리는 수를 둔다
 * (같으면 상대 넷으로 버티는 수보다 막는 수, 그다음 자리 번호 순). 그래서 바른 수순이 늘 정해진 수만큼 길다
 */
export function replyFor(
  puzzle: OmokPuzzle,
  board: readonly Cell[],
): number | null {
  const variant = variantOf(puzzle);
  const me = meOf(puzzle);
  if (
    puzzle.kind !== "attack" ||
    !puzzle.threes ||
    fivePoints(board, me, variant).length > 0
  )
    return defenseFor(board, variant, me);
  // 막을 수 없는 자리가 둘 이상 갈라져 있어 막는 수가 없으면, 그 가운데 둘 수 있는 하나를 차지한다(어차피 진다).
  // 모두 상대에게 금지면 첫 자리에서 가장 가까운 둘 수 있는 곳에 둔다.
  const replies = threatReplies(board, me, variant);
  const foe = other(me);
  const wins = winPointsOf(board, me, variant);
  const open = wins.filter(
    (at) => forbiddenReason(board, at, foe, variant) === null,
  );
  const tries =
    replies.length > 0
      ? replies
      : open.length > 0
        ? open
        : nearest(board, wins[0], foe, variant).slice(0, 1);
  let best: { at: number; length: number; four: boolean } | null = null;
  for (const at of tries) {
    const after = placed(board, at, other(me));
    const length =
      threatWinLength(after, me, variant, puzzle.moves) ?? puzzle.moves + 1;
    const four = fivePoints(after, other(me), variant).length > 0;
    if (
      best === null ||
      length > best.length ||
      (length === best.length && best.four && !four)
    )
      best = { at, length, four };
  }
  return best?.at ?? null;
}

/** 공격 문제의 바른 수순(나·상대 번갈아). 해설과 시험에 쓴다 */
export function mainLine(puzzle: OmokPuzzle): number[] {
  return [...cached(lines, puzzle, readMainLine)];
}

/** 문제마다 한 번만 읽는 수순(해설·표시·시험이 같은 문제를 여러 번 묻는다). 문제 자료는 바뀌지 않는다 */
const lines = new WeakMap<OmokPuzzle, number[]>();
const threatLines = new WeakMap<OmokPuzzle, number[]>();
function cached(
  store: WeakMap<OmokPuzzle, number[]>,
  puzzle: OmokPuzzle,
  read: (p: OmokPuzzle) => number[],
): number[] {
  let line = store.get(puzzle);
  if (!line) {
    line = read(puzzle);
    store.set(puzzle, line);
  }
  return line;
}

function readMainLine(puzzle: OmokPuzzle): number[] {
  if (puzzle.kind !== "attack") return [];
  const variant = variantOf(puzzle);
  const me = meOf(puzzle);
  let board = [...puzzleState(puzzle).board];
  const line: number[] = [];
  for (let left = puzzle.moves; left > 0; left--) {
    const move =
      line.length === 0
        ? pointAt(puzzle.solution)
        : firstWins(puzzle, board, left)[0];
    if (move === undefined) break;
    line.push(move);
    if (fivePoints(board, me, variant).includes(move)) break;
    board = placed(board, move, me);
    const block = replyFor(puzzle, board);
    if (block === null) break;
    line.push(block);
    board = placed(board, block, other(me));
  }
  return line;
}

/** 막기 문제에서 흑이 두지 않으면 백이 사로 몰아 이기는 수순(백·흑 번갈아, 백 다섯까지) */
function whiteLine(
  start: readonly Cell[],
  within: number,
  variant: Variant,
): number[] {
  let board = [...start];
  const line: number[] = [];
  for (let left = within; left > 0; left--) {
    const move = winningFirstMoves(board, 2, variant, left)[0];
    if (move === undefined) break;
    line.push(move);
    if (fivePoints(board, 2, variant).includes(move)) break;
    board = placed(board, move, 2);
    const block = blockFor(board, 2, variant);
    if (block === null) break;
    line.push(block);
    board = placed(board, block, 1);
  }
  return line;
}

/** 흑 한 수가 무엇을 만들었는지 한 줄로 */
function describe(
  board: readonly Cell[],
  move: number,
  variant: Variant,
): string {
  const name = pointName(move);
  if (fivePoints(board, 1, variant).includes(move)) return `${name}: 다섯!`;
  const after = placed(board, move, 1);
  const threats = fivePoints(after, 1, variant);
  const blockable = threats.filter(
    (at) => forbiddenReason(after, at, 2, variant) === null,
  );
  const block = threats[0];
  if (block !== undefined && blockable.length === 0)
    return `${name}: 넷을 만들어요. 백이 막을 ${topic(pointName(block))} 백에게 3·3 금지라 막을 수 없어요.`;
  if (threats.length >= 2)
    return `${name}: 다섯 자리가 ${threats.map(pointName).join("·")} 두 곳이 되어 한 번에 다 막을 수 없어요.`;
  return `${name}: 넷을 만들어요. 백은 ${block === undefined ? "막을 곳을" : obj(pointName(block))} 막을 수밖에 없어요.`;
}

/** 푼 문제의 해설. 장면에서 만든다 */
export function explainSolved(puzzle: OmokPuzzle): string[] {
  const start = [...puzzleState(puzzle).board];
  const variant = variantOf(puzzle);
  if (puzzle.kind === "defend") {
    const answer = puzzle.answers.map(pointAt);
    const threat = whiteLine(start, puzzle.within, variant);
    const first = threat[0];
    const steps = threat
      .map((at, i) => `${i % 2 === 0 ? "백" : "흑"} ${pointName(at)}`)
      .join(" → ");
    return [
      first === undefined
        ? "백이 넷으로 몰아붙여 이기는 길이 있었어요."
        : `그냥 두면 ${steps}: 백이 넷으로 몰아붙여 다섯을 만들어요.`,
      first !== undefined && answer.includes(first)
        ? `${pointName(first)}: 백이 노리던 첫 자리를 먼저 차지해 그 길을 끊어요.`
        : `${answer.map(pointName).join(" 또는 ")}: 그 길에서 백이 꼭 지나야 하는 자리를 먼저 막아 끊어요.`,
    ];
  }
  if (puzzle.kind === "pick") return explainPick(puzzle, start, variant);
  if (puzzle.asWhite || puzzle.escape) return explainForbiddenPlay(puzzle);
  const line = mainLine(puzzle);
  // 렌주: 금지가 없다면 이겼을 흑 자리(함정)를 먼저 짚는다.
  const traps = trapsOf(puzzle);
  const lines: string[] = traps.map((t) =>
    puzzle.threes && t.reason === "3·3"
      ? `${pointName(t.at)}에 두면 열린 셋이 둘 생겨 이길 것 같지만 흑에게 3·3 금지라 둘 수 없어요.`
      : `${pointName(t.at)}에 두면 이길 것 같지만 흑에게 ${t.reason} 금지라 둘 수 없어요.`,
  );
  const trapAts = traps.map((t) => t.at);
  if (puzzle.race) {
    const theirs = winningFirstMoves(start, 2, variant, 2).map(pointName);
    lines.unshift(
      `백은 ${theirs.join("·")}에 두면 열린 넷이 되지만, 흑이 넷으로 몰면 백은 막기만 해야 해서 흑이 먼저 이겨요.`,
    );
  }
  let board = start;
  line.forEach((move, i) => {
    if (i % 2 === 0)
      lines.push(
        puzzle.threes
          ? describeThreat(
              board,
              move,
              line[i + 1],
              variant,
              i > 0 && trapAts.includes(move),
            )
          : describe(board, move, variant),
      );
    board = placed(board, move, i % 2 === 0 ? 1 : 2);
  });
  return lines;
}

/**
 * 셋 위협 문제에서 흑 한 수가 무엇을 만들었는지 한 줄로. `reply`는 그 뒤 백이 둔 자리.
 * `wasTrap`이면 처음에 3·3 금지였던 자리가 왜 이제 둘 수 있는지 앞에 짚는다
 */
function describeThreat(
  board: readonly Cell[],
  move: number,
  reply: number | undefined,
  variant: Variant,
  wasTrap: boolean,
): string {
  const lead = describeThreatMove(board, move, reply, variant);
  if (!wasTrap) return lead;
  const name = pointName(move);
  return `${name}: 처음에는 3·3 금지였지만, 백이 셋 하나를 막아 이제는 둘 수 있어요. ${lead.slice(name.length + 2)}`;
}

function describeThreatMove(
  board: readonly Cell[],
  move: number,
  reply: number | undefined,
  variant: Variant,
): string {
  const name = pointName(move);
  if (fivePoints(board, 1, variant).includes(move)) return `${name}: 다섯!`;
  const after = placed(board, move, 1);
  const theirs = fivePoints(board, 2, variant);
  const threats = fivePoints(after, 1, variant);
  const answer = reply === undefined ? "" : pointName(reply);
  const replyFour =
    reply !== undefined &&
    fivePoints(placed(after, reply, 2), 2, variant).length > 0;
  const whiteText = replyFour ? ` 백은 ${ro(answer)} 넷을 만들어 버텨요.` : "";
  if (theirs.includes(move))
    return `${name}: 백의 넷을 막아요. 앞서 만든 셋은 그대로 살아 있어요.${whiteText}`;
  if (threats.length >= 2)
    return `${name}: 다섯 자리가 ${threats.map(pointName).join("·")} 두 곳이 되어 한 번에 다 막을 수 없어요.`;
  if (threats.length === 1) {
    const three = winPointsOf(
      placed(after, threats[0] as number, 2),
      1,
      variant,
    );
    return three.length > 0
      ? `${name}: 넷과 열린 셋을 한 번에 만들어요(4·3). 백은 넷을 ${pointName(threats[0] as number)}에서 막을 수밖에 없고, 흑은 남은 셋을 열린 넷으로 이어요.`
      : `${name}: 넷을 만들어요. 백은 ${obj(pointName(threats[0] as number))} 막을 수밖에 없어요.`;
  }
  const open = winPointsOf(after, 1, variant);
  if (replyFour)
    return `${name}: 셋을 만들어요. 그냥 두면 ${open.map(pointName).join("·")}에 두어 이겨요.${whiteText}`;
  // 다음 수가 한 줄에 다섯 자리 둘을 만드는 자리면 열린 넷, 아니면(넷과 셋이 갈라 생기는 자리) 4·3이다.
  const fours = open.filter(
    (w) => fivePoints(placed(after, w, 1), 1, variant).length >= 2,
  );
  const next =
    fours.length === open.length
      ? "열린 넷이 돼요"
      : "넷과 열린 셋이 한 번에 생겨요(4·3)";
  return `${name}: 열린 셋을 만들어요. 그냥 두면 다음에 ${open.map(pointName).join("·")}에 두어 ${next}. 그래서 백은 ${answer}에 두어 이 셋을 막아요.`;
}

/** 개수 말(해설) */
const COUNT_WORDS = [
  "",
  "하나",
  "둘",
  "셋",
  "넷",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
];

const LINE_DIRS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;

/** `at`에서 (dx, dy)로 k칸 간 자리(판 밖이면 -1) */
function stepAt(at: number, dx: number, dy: number, k: number): number {
  const [x, y] = xyOf(at);
  const nx = x + k * dx;
  const ny = y + k * dy;
  return nx < 0 || nx >= 15 || ny < 0 || ny >= 15 ? -1 : indexOf(nx, ny);
}

/** `at`을 지나는 (dx, dy) 줄의 흑 연속 돌 수 */
function runLength(board: readonly Cell[], at: number, dx: number, dy: number) {
  let n = 1;
  for (const sign of [-1, 1])
    for (let k = 1; ; k++) {
      const q = stepAt(at, dx, dy, sign * k);
      if (q < 0 || board[q] !== 1) break;
      n++;
    }
  return n;
}

/** 흑이 놓인 `at`의 한 줄에서 흑 하나를 더 두면 `at`과 `must`를 품은 정확히 다섯이 되는 빈칸들(거리 k) */
function fiveSpotsOn(
  board: readonly Cell[],
  at: number,
  dx: number,
  dy: number,
  must: number,
): number[] {
  const spots: number[] = [];
  for (let k = -4; k <= 4; k++) {
    const q = stepAt(at, dx, dy, k);
    if (k === 0 || q < 0 || board[q] !== 0) continue;
    const next = placed(board, q, 1);
    let from = 0;
    while (
      stepAt(at, dx, dy, from - 1) >= 0 &&
      next[stepAt(at, dx, dy, from - 1)] === 1
    )
      from--;
    let to = 0;
    while (
      stepAt(at, dx, dy, to + 1) >= 0 &&
      next[stepAt(at, dx, dy, to + 1)] === 1
    )
      to++;
    if (to - from === 4 && k >= from && k <= to && must >= from && must <= to)
      spots.push(k);
  }
  return spots;
}

/** 다섯 자리 둘이 다섯 칸 떨어진 넷(양 끝이 빈 열린 넷) */
const straight = (spots: number[]) =>
  spots.length === 2 && Math.abs((spots[0] ?? 0) - (spots[1] ?? 0)) === 5;

/**
 * 흑이 빈칸 `at`에 두었을 때 생기는 사의 수(열린 넷은 하나로, 한 줄 안의 ●●●□●□●●● 꼴은 둘로 센다)와
 * 열린 셋이 생긴 줄 수(한 수 더 두면 열린 넷이 되고 그 수가 금지가 아닌 줄), 가장 긴 흑 줄
 */
function lineCounts(board: readonly Cell[], at: number, variant: Variant) {
  const after = placed(board, at, 1);
  let fours = 0;
  let threes = 0;
  let longest = 0;
  for (const [dx, dy] of LINE_DIRS) {
    longest = Math.max(longest, runLength(after, at, dx, dy));
    const spots = fiveSpotsOn(after, at, dx, dy, 0);
    fours += straight(spots) ? 1 : spots.length;
    for (let k = -4; k <= 4; k++) {
      const e = stepAt(at, dx, dy, k);
      if (k === 0 || e < 0 || after[e] !== 0) continue;
      if (
        straight(fiveSpotsOn(placed(after, e, 1), at, dx, dy, k)) &&
        forbiddenReason(after, e, 1, variant) === null
      ) {
        threes++;
        break;
      }
    }
  }
  return { fours, threes, longest };
}

/**
 * 흑이 빈칸 `at`에 두면 생기는 금지를 한 마디로: 「열린 셋이 둘 생겨 3·3」, 「사가 둘 생겨 4·4」,
 * 「흑 돌이 여섯 이어져 장목」. 금지가 아니면 null. 개수는 판에서 세고, 시험(`study-forbidden-play.test.ts`)이
 * 따로 다시 센다
 */
export function forbiddenShape(
  board: readonly Cell[],
  at: number,
  variant: Variant,
): { reason: Forbidden; text: string } | null {
  const reason = forbiddenReason(board, at, 1, variant);
  if (reason === null) return null;
  const { fours, threes, longest } = lineCounts(board, at, variant);
  // 셋 이상이면 「둘 넘게(셋)」: 「사가 셋 생겨 4·4」는 4·4가 아닌 것처럼 읽힌다.
  const count = (n: number) =>
    n === 2 ? "둘" : `둘 넘게(${COUNT_WORDS[n] ?? n})`;
  if (reason === "3·3")
    return { reason, text: `열린 셋이 ${count(threes)} 생겨 3·3` };
  if (reason === "4·4")
    return { reason, text: `사가 ${count(fours)} 생겨 4·4` };
  return { reason, text: `흑 돌이 ${COUNT_WORDS[longest]} 이어져 장목` };
}

/** 해설이 짚는 금지 자리: 공격하는 백이 `by`를 둔 판에서 흑이 막으려면 둘 자리인데 흑에게 금지인 곳 */
export interface ForbiddenKill {
  /** 금지 자리 */
  at: number;
  reason: Forbidden;
  /** 그 금지를 만든 백 수 */
  by: number;
  /**
   * five: 백 넷의 다섯 자리가 금지다.
   * next: 백이 다음에 `via`에 두면 넷이 되는데 그 다섯 자리가 금지다.
   * block: 백이 다음 수에 이기는 자리를 흑이 한 번에 모두 없애는 자리인데 금지다.
   * now: 빠져나오기에서 흑에게 금지가 없다면 버티는 수인데 지금 흑에게 금지다(`by`는 -1)
   */
  kind: "five" | "next" | "block" | "now";
  /** next일 때 넷을 만들 백 자리 */
  via?: number;
}

/**
 * 백(공격)이 `move`를 둔 판 `after`에서 흑이 금지라 막지 못하는 자리. 넷이면 그 다섯 자리 가운데 금지인 곳.
 * 넷이 아니면 다음에 이기는 자리 가운데 넷 하나만 생기는데 그 다섯 자리가 금지인 곳(next), 그리고 흑이 두면
 * 이기는 자리를 모두 없애는데 금지라 둘 수 없는 곳(block)
 */
function killsAfter(
  after: readonly Cell[],
  move: number,
  variant: Variant,
): ForbiddenKill[] {
  const fives = fivePoints(after, 2, variant);
  if (fives.length > 0)
    return fives.flatMap((at) => {
      const reason = forbiddenReason(after, at, 1, variant);
      return reason ? [{ at, reason, by: move, kind: "five" as const }] : [];
    });
  const wins = winPointsOf(after, 2, variant);
  const next = wins.flatMap((via) => {
    const five = fivePoints(placed(after, via, 2), 2, variant);
    if (five.length !== 1) return [];
    const at = five[0] as number;
    const reason = forbiddenReason(placed(after, via, 2), at, 1, variant);
    return reason ? [{ at, reason, by: move, kind: "next" as const, via }] : [];
  });
  // 이기는 자리들을 지나는 줄의 네 칸 안만 본다(그 밖의 흑 돌은 이기는 자리를 바꾸지 못한다).
  const near = new Set<number>();
  for (const w of wins)
    for (const [dx, dy] of LINE_DIRS)
      for (let k = -4; k <= 4; k++) {
        const c = stepAt(w, dx, dy, k);
        if (c >= 0 && after[c] === 0) near.add(c);
      }
  const block = [...near]
    .sort((a, b) => a - b)
    .flatMap((at) => {
      const reason = forbiddenReason(after, at, 1, variant);
      if (!reason || next.some((k) => k.at === at)) return [];
      return winPointsOf(placed(after, at, 1), 2, variant).length === 0
        ? [{ at, reason, by: move, kind: "block" as const }]
        : [];
    });
  return [...next, ...block];
}

/** 백이 공격하는 수순(`line`, 백·흑 번갈아)에서 흑이 금지라 막지 못한 자리들 */
function killsOnLine(
  start: readonly Cell[],
  line: readonly number[],
  variant: Variant,
): ForbiddenKill[] {
  let board = [...start];
  const kills: ForbiddenKill[] = [];
  line.forEach((move, i) => {
    const stone = i % 2 === 0 ? 2 : 1;
    const wasFive = stone === 2 && fivePoints(board, 2, variant).includes(move);
    board = placed(board, move, stone);
    if (stone === 2 && !wasFive)
      kills.push(...killsAfter(board, move, variant));
  });
  return kills;
}

/**
 * 「금지에서 빠져나오기」 문제에서 흑이 쉬면(흑이 둘 차례를 백에게 넘기면) 백이 이기는 수순(백·흑 번갈아).
 * 흑은 `replyFor`와 같은 규칙으로 가장 오래 버티는 수를 둔다
 */
export function escapeThreatLine(puzzle: OmokPuzzle): number[] {
  return [...cached(threatLines, puzzle, readEscapeThreatLine)];
}

function readEscapeThreatLine(puzzle: OmokPuzzle): number[] {
  if (puzzle.kind !== "attack" || !puzzle.escape) return [];
  return whiteLineFrom(puzzle, puzzleState(puzzle).board, puzzle.escape);
}

/** 빠져나오기: 백 차례인 판 `start`에서 백이 `moves`수 안에 몰아 이기는 바른 수순(백·흑 번갈아) */
function whiteLineFrom(
  puzzle: Attack,
  start: readonly Cell[],
  moves: number,
): number[] {
  const { escape: _escape, blocks: _blocks, ...rest } = puzzle;
  const threat: Attack = { ...rest, asWhite: true, moves, threes: true };
  const variant = variantOf(puzzle);
  let board = [...start];
  const line: number[] = [];
  for (let left = moves; left > 0; left--) {
    const move = firstWins(threat, board, left)[0];
    if (move === undefined) break;
    line.push(move);
    if (fivePoints(board, 2, variant).includes(move)) break;
    board = placed(board, move, 2);
    const block = replyFor(threat, board);
    if (block === null) break;
    line.push(block);
    board = placed(board, block, 1);
  }
  return line;
}

/** 빠져나오기 해설이 보이는 막는 수: 흑이 그 자리에 두면 백이 `moves`수에 이기는 `line`(백·흑 번갈아) */
export interface EscapeBlockLine {
  block: number;
  moves: number;
  line: number[];
}

const blockLines = new WeakMap<OmokPuzzle, EscapeBlockLine | null>();

/**
 * 빠져나오기: 흑에게 금지가 없다면 버티는 수(`blocks`) 가운데 렌주에서도 둘 수 있는 수를 두었을 때 백이 이기는 수순.
 * 그 수순에 흑이 금지라 막지 못하는 자리가 나오는 첫 막는 수를 고른다. 없으면 null
 */
export function escapeBlockLine(puzzle: OmokPuzzle): EscapeBlockLine | null {
  if (puzzle.kind !== "attack" || !puzzle.escape) return null;
  if (!blockLines.has(puzzle)) blockLines.set(puzzle, readBlockLine(puzzle));
  return blockLines.get(puzzle) ?? null;
}

function readBlockLine(puzzle: Attack): EscapeBlockLine | null {
  const variant = variantOf(puzzle);
  const start = puzzleState(puzzle).board;
  for (const name of puzzle.blocks ?? []) {
    const block = pointAt(name);
    if (forbiddenReason(start, block, 1, variant) !== null) continue;
    const board = placed(start, block, 1);
    const moves = threatWinLength(board, 2, variant, ESCAPE_READ);
    if (moves === null) continue;
    const line = whiteLineFrom(puzzle, board, moves);
    if (killsOnLine(board, line, variant).length > 0)
      return { block, moves, line };
  }
  return null;
}

/**
 * 해설이 짚는 금지 자리. 「금지로 이기기」는 바른 수순에서 흑이 금지라 막지 못하는 자리. 「금지에서 빠져나오기」는
 * 흑에게 금지가 없다면 버티는 수 가운데 지금 흑에게 금지인 자리(`kind` now, `by` -1)와, 막는 수(`escapeBlockLine`)
 * 뒤 백이 이기는 수순에서 흑이 금지라 막지 못하는 자리
 */
export function forbiddenPlayKills(puzzle: OmokPuzzle): ForbiddenKill[] {
  if (puzzle.kind !== "attack") return [];
  const start = puzzleState(puzzle).board;
  const variant = variantOf(puzzle);
  if (puzzle.asWhite) return killsOnLine(start, mainLine(puzzle), variant);
  if (puzzle.escape) {
    const now = (puzzle.blocks ?? []).flatMap((name): ForbiddenKill[] => {
      const at = pointAt(name);
      const reason = forbiddenReason(start, at, 1, variant);
      return reason ? [{ at, reason, by: -1, kind: "now" }] : [];
    });
    const blocked = escapeBlockLine(puzzle);
    const after = blocked
      ? killsOnLine(placed(start, blocked.block, 1), blocked.line, variant)
      : [];
    return [...now, ...after];
  }
  return [];
}

/**
 * 백 수 하나가 만든 금지 자리들을 자리마다 한 문장으로. `after`는 그 백 수까지 둔 판(next는 넷을 만들 자리에
 * 백을 더 둔 판에서 금지 모양을 센다)
 */
function killSentences(
  after: readonly Cell[],
  kills: readonly ForbiddenKill[],
  variant: Variant,
): string {
  const ats = [...new Set(kills.map((k) => k.at))];
  return ats
    .map((at) => {
      const mine = kills.filter((k) => k.at === at);
      const first = mine[0] as ForbiddenKill;
      const board =
        first.via === undefined ? after : placed(after, first.via, 2);
      const shape = forbiddenShape(board, at, variant)?.text ?? first.reason;
      const name = pointName(at);
      if (first.kind === "five")
        return ` 흑이 막아야 할 ${topic(name)} 흑이 두면 ${shape} 금지라 막을 수 없어요.`;
      if (first.kind === "block")
        return ` 흑은 ${name}에 두면 막을 수 있지만, ${name}에 두면 ${shape} 금지라 둘 수 없어요.`;
      // 금지의 까닭은 그 넷을 실제로 둔 다음 줄(five)에서 말한다.
      const vias = mine.map((k) => pointName(k.via as number)).join("·");
      return ` 백이 ${vias}에 두면 넷이 되는데, 그 넷을 막을 ${topic(name)} 흑에게 ${first.reason} 금지 자리예요.`;
    })
    .join("");
}

/**
 * 「금지로 이기기」·「금지에서 빠져나오기」에서 한 수가 무엇을 했는지 한 줄로. `me`는 둔 쪽, `reply`는 그 뒤 상대 수
 */
function describeForbiddenMove(
  board: readonly Cell[],
  move: number,
  reply: number | undefined,
  me: Stone,
  variant: Variant,
  /** 빠져나오기: 흑이 이 막는 수를 두면 금지가 될 자리를, 흑이 지금(금지가 아닐 때) 먼저 차지한 수 */
  takenBefore: number | null = null,
): string {
  const name = pointName(move);
  const foe = other(me);
  const foeName = STONE_NAME[foe];
  if (fivePoints(board, me, variant).includes(move)) return `${name}: 다섯!`;
  const after = placed(board, move, me);
  const fives = fivePoints(after, me, variant);
  const kills = me === 2 ? killsAfter(after, move, variant) : [];
  const blocked = fivePoints(board, foe, variant).includes(move);
  const lead = blocked
    ? `${foeName}의 넷을 막으며 `
    : takenBefore !== null
      ? `흑이 ${pointName(takenBefore)}에 막았다면 금지가 됐을 ${obj(name)} 먼저 차지하며 `
      : "";
  const replyFour =
    reply !== undefined &&
    fivePoints(placed(after, reply, foe), foe, variant).length > 0;
  if (fives.length >= 2)
    return `${name}: ${lead}다섯 자리가 ${fives.map(pointName).join("·")} 두 곳이 되어 한 번에 다 막을 수 없어요.`;
  if (fives.length === 1) {
    const five = fives[0] as number;
    if (kills.length > 0)
      return `${name}: ${lead}넷을 만들어요.${killSentences(after, kills, variant)}`;
    const tail = replyFour
      ? ` 막은 ${foeName} 돌로 ${foeName}의 넷이 생겨요.`
      : "";
    return `${name}: ${lead}넷을 만들어요. ${topic(foeName)} ${obj(pointName(five))} 막을 수밖에 없어요.${tail}`;
  }
  const wins = winPointsOf(after, me, variant);
  const killNote = killSentences(after, kills, variant);
  const answer =
    reply === undefined
      ? ""
      : threatReplies(after, me, variant).length === 0
        ? ` ${topic(foeName)} 한 번에 다 막을 수 없어요.`
        : replyFour
          ? ` ${topic(foeName)} ${ro(pointName(reply))} 넷을 만들어 버텨요.`
          : ` 그래서 ${topic(foeName)} ${pointName(reply)}에 두어 막아요.`;
  // 이기는 자리(`winPointsOf`)는 두면 다섯 자리가 둘 이상 생기거나, 하나뿐인 다섯 자리가 상대에게 금지인 곳이다.
  const where =
    wins.length === 1
      ? `${pointName(wins[0] as number)}에`
      : `${wins.map(pointName).join("·")} 가운데 한 곳에`;
  return `${name}: ${lead}${subj(foeName)} 막지 않으면 ${topic(STONE_NAME[me])} 다음 수에 ${where} 두어 막을 수 없는 넷을 만들어요.${killNote}${answer}`;
}

/** 「금지로 이기기」·「금지에서 빠져나오기」 해설 */
function explainForbiddenPlay(puzzle: Attack): string[] {
  const variant = variantOf(puzzle);
  const me = meOf(puzzle);
  const start = [...puzzleState(puzzle).board];
  const lines: string[] = [];
  if (puzzle.escape) {
    // 금지가 흑의 바른 수를 바꾼다: 금지가 없다면 버티는 수(bench가 `blocks`를 계산해 맞춘다)가 렌주에서는 금지거나,
    // 두어도 백이 몰아 이긴다. 막는 수 하나는 백이 이기는 수순과 그 수순의 금지 자리까지 보인다.
    const kills = forbiddenPlayKills(puzzle);
    const blocks = (puzzle.blocks ?? []).map(pointAt);
    const now = kills.filter((k) => k.kind === "now");
    const blocked = escapeBlockLine(puzzle);
    const rest = blocks.filter(
      (at) => !now.some((k) => k.at === at) && at !== blocked?.block,
    );
    const names = (ats: number[]) => ats.map(pointName).join("·");
    const banned = now
      .map(
        (k) =>
          ` 렌주에서 ${topic(pointName(k.at))} 흑이 두면 ${forbiddenShape(start, k.at, variant)?.text ?? k.reason} 금지라 둘 수 없어요.`,
      )
      .join("");
    lines.push(
      `흑에게 금지가 없다면 ${names(blocks)}에 두어 버틸 수 있어요.${banned}${rest.length > 0 ? ` 렌주에서는 ${names(rest)}에 두어도 백이 몰아붙여 이겨요.` : ""}`,
    );
    if (blocked) {
      const steps = blocked.line
        .map((at, i) => `${i % 2 === 0 ? "백" : "흑"} ${pointName(at)}`)
        .join(" → ");
      let board = placed(start, blocked.block, 1);
      let why = "";
      blocked.line.forEach((at, i) => {
        board = placed(board, at, i % 2 === 0 ? 2 : 1);
        const mine = kills.filter((k) => k.by === at && k.kind !== "now");
        if (i % 2 === 0 && mine.length > 0)
          why += killSentences(board, mine, variant);
      });
      lines.push(
        `렌주에서 흑이 ${pointName(blocked.block)}에 두어 막으면 ${steps}: 백이 이겨요.${why}`,
      );
    }
  }
  const line = mainLine(puzzle);
  // 흑이 먼저 차지하는 자리: 막는 수 뒤 수순에서 흑이 금지라 막지 못하던 자리
  const aimed = new Set(
    puzzle.escape
      ? forbiddenPlayKills(puzzle)
          .filter((k) => k.kind !== "now")
          .map((k) => k.at)
      : [],
  );
  let board = start;
  line.forEach((move, i) => {
    const mover = i % 2 === 0 ? me : other(me);
    if (mover === me)
      lines.push(
        describeForbiddenMove(
          board,
          move,
          line[i + 1],
          me,
          variant,
          aimed.has(move) ? (escapeBlockLine(puzzle)?.block ?? null) : null,
        ),
      );
    board = placed(board, move, mover);
  });
  return lines;
}

type Pick = Extract<OmokPuzzle, { kind: "pick" }>;

/** 흑이 `at`에 두면 백의 열린 셋을 막는가(백이 사로 몰아 3수 안에 이기지 못한다) */
export function blocksThree(
  board: readonly Cell[],
  at: number,
  variant: Variant,
): boolean {
  return winningFirstMoves(placed(board, at, 1), 2, variant, 3).length === 0;
}

/**
 * 백의 열린 셋을 막는 흑 자리 모두. 백이 막을 수 없는 넷을 만드는 자리(`winningFirstMoves` 2수)를 지나는
 * 네 줄의 네 칸 안, 그리고 흑이 사를 만드는 자리만 본다: 그 밖에 두면 그 넷이 그대로 통해 막지 못한다
 */
export function blockingMoves(
  board: readonly Cell[],
  variant: Variant,
): number[] {
  const near = new Set<number>(fourMoves(board, 1, variant));
  for (const w of winningFirstMoves(board, 2, variant, 2)) {
    const [x, y] = xyOf(w);
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ] as const)
      for (let k = -4; k <= 4; k++) {
        const nx = x + k * dx;
        const ny = y + k * dy;
        if (nx < 0 || nx >= 15 || ny < 0 || ny >= 15) continue;
        if (board[indexOf(nx, ny)] === 0) near.add(indexOf(nx, ny));
      }
  }
  return [...near]
    .sort((a, b) => a - b)
    .filter(
      (at) =>
        forbiddenReason(board, at, 1, variant) === null &&
        blocksThree(board, at, variant),
    );
}

/** 흑이 `at`에 두면 흑 열린 셋이 생기는가(다음 수에 막을 수 없는 넷을 둘 수 있다) */
export function buildsThree(
  board: readonly Cell[],
  at: number,
  variant: Variant,
): boolean {
  return winningFirstMoves(placed(board, at, 1), 1, variant, 2).length > 0;
}

/** 첫 돌 H8에서 백 둘째 수가 가로·세로로 붙었나(직접) */
function isDirect(white: string): boolean {
  const [x, y] = xyOf(pointAt(white));
  const [cx, cy] = xyOf(pointAt("H8"));
  return x === cx || y === cy;
}

function explainPick(
  puzzle: Pick,
  start: readonly Cell[],
  variant: Variant,
): string[] {
  const answers = puzzle.answers.join(" 또는 ");
  if (puzzle.reason === "opening") {
    const white = puzzle.white[0] as string;
    const direct = isDirect(white);
    return [
      `${answers}: ${direct ? "화월" : "포월"}이에요. 백이 ${direct ? "가로·세로로(직접)" : "대각선으로(간접)"} 붙었을 때(백 ${white}), 셋째 돌을 첫 돌의 대각선 옆이면서 백 돌과 가로나 세로 한 줄인 자리에 둔 모양이에요.`,
      "렌주 연구에서 흑이 이긴다고 밝혀진 첫 세 수 모양이에요.",
    ];
  }
  const { answer, others, next } = buildPoints(puzzle, start, variant);
  return [
    `${answers}: 백 열린 셋을 막으면서 흑 열린 셋도 만들어요. 다음에 ${next.map(pointName).join("·")}에 두면 열린 넷이라, 이번엔 백이 막아야 해요.`,
    `다른 막는 자리(${others
      .filter((at) => at !== answer)
      .map(pointName)
      .join("·")})는 막기만 하고 흑 셋은 생기지 않아요.`,
  ];
}

/** 막으며 키우기 문제: 정답, 다른 막는 자리, 정답 뒤 흑이 막을 수 없는 넷을 두는 자리 */
function buildPoints(puzzle: Pick, start: readonly Cell[], variant: Variant) {
  const answer = pointAt(puzzle.answers[0] as string);
  const others = blockingMoves(start, variant).filter((at) => at !== answer);
  const next = winningFirstMoves(placed(start, answer, 1), 1, variant, 2);
  return { answer, others, next };
}

/**
 * 해설이 짚는 자리(판 위 표시). `main`은 정답, `other`는 해설이 말하는 다른 자리
 * (함정·상대의 노림·다른 막는 자리·바른 수순의 다음 수 등)
 */
export function explainMarks(puzzle: OmokPuzzle): {
  main: number[];
  other: number[];
} {
  const start = [...puzzleState(puzzle).board];
  const variant = variantOf(puzzle);
  if (puzzle.kind === "defend") {
    const main = puzzle.answers.map(pointAt);
    const threat = whiteLine(start, puzzle.within, variant).filter(
      (at, i) => i % 2 === 0 && !main.includes(at),
    );
    return { main, other: threat };
  }
  if (puzzle.kind === "pick") {
    if (puzzle.reason === "opening")
      return {
        main: puzzle.answers.map(pointAt),
        other: puzzle.white.map(pointAt),
      };
    const { answer, others, next } = buildPoints(puzzle, start, variant);
    return { main: [answer], other: [...others, ...next] };
  }
  const main = pointAt(puzzle.solution);
  if (puzzle.asWhite || puzzle.escape) {
    // 정답 뒤 내 수와 해설이 짚는 금지 자리(겹치지 않게)
    const other = [
      ...mainLine(puzzle).filter((_at, i) => i > 0 && i % 2 === 0),
      ...forbiddenPlayKills(puzzle).map((k) => k.at),
    ].filter((at, i, all) => at !== main && all.indexOf(at) === i);
    return { main: [main], other };
  }
  const other = [
    ...trapsOf(puzzle).map((t) => t.at),
    ...(puzzle.race ? winningFirstMoves(start, 2, variant, 2) : []),
    ...mainLine(puzzle).filter((_at, i) => i > 0 && i % 2 === 0),
  ];
  return { main: [main], other };
}

/**
 * 렌주 문제의 함정: 금지가 없는 규칙(자유)이면 같은 수 안에 이기는 첫 수인데, 렌주에서는 흑에게 금지인 자리.
 * 함정이 없으면 빈 배열. 「렌주 금수 피하기」 묶음은 함정이 꼭 있고, 다른 묶음에도 있을 수 있다(예: open-four-10). 있으면 해설 첫머리에 짚는다
 */
export function trapsOf(
  puzzle: OmokPuzzle,
): { at: number; reason: Forbidden }[] {
  if (
    puzzle.kind !== "attack" ||
    variantOf(puzzle) !== "renju" ||
    meOf(puzzle) !== 1
  )
    return [];
  const { board } = puzzleState(puzzle);
  const free = puzzle.threes
    ? threatWinFirstMoves(board, 1, "free", puzzle.moves)
    : winningFirstMoves(board, 1, "free", puzzle.moves);
  return free.flatMap((at) => {
    const reason = forbiddenReason(board, at, 1, "renju");
    return reason ? [{ at, reason }] : [];
  });
}
