/*
 * 바둑 문제를 푼 뒤의 해설(docs/23 바둑). 장면과 둔 수에서 엔진으로 만든다. 문제마다 손으로 적지 않는다.
 * 같은 묶음 안에서 첫 문제는 그 묶음의 수(축·장문·환격 등)가 무엇인지 풀어 쓰고,
 * 뒤 문제는 개념을 되풀이하지 않고 그 문제만의 모양을 짚는다: 어느 쪽에서 치면 왜 빠져나가는지, 몇 점을 따내는지,
 * 장문 자리가 백이 나올 길과 어떻게 닿는지, 눈 자리가 몇 칸으로 나뉘는지, 끝내기 한 곳이 몇 점짜리인지.
 * 처음 보는 독자 검토에서 「해설이 문제마다 거의 같은 세 문장(이름만 바뀜)」이라는 지적을 받고 바꿨다(2026-11-17).
 * study-explain.test.ts가 묶음 안에서 같은 문장이 되풀이되지 않는지, 뒤 문제가 첫 문제의 개념 문장을 다시 쓰지 않는지 본다.
 */
import {
  areaOwners,
  areaScore,
  type Board,
  boardHash,
  captureMoves,
  endgameReader,
  groupOf,
  ladderMoves,
  neighbors,
  pointAt,
  pointName,
  type Stone,
  solveEndgame,
  tryPlace,
  xyOf,
} from "@game/baduk-engine";

import { copula, na, obj, ra, ro, subj, topic, wa } from "@/lib/josa";
import { firstValues } from "./endgame-count";
import { newAtari } from "./new-atari";
import {
  BADUK_PUZZLE_SETS,
  type BadukPuzzle,
  LIFE_SHAPE_NAMES,
  type LifeShape,
} from "./puzzles";
import { isRaceApply, type RaceApply, raceApplyFacts } from "./race-apply";
import {
  eyeLiberties,
  FULL_RULES,
  judgeByCount,
  type RaceTally,
} from "./race-eyes";
import {
  endgameGain,
  koLossOf,
  PUZZLE_SIZE,
  puzzleState,
  raceProblem,
  solutionOf,
  spotMoveOf,
  spotSizesOf,
  spotsOf,
  targetOf,
  targetsOf,
} from "./study";

type Capture = Extract<BadukPuzzle, { kind: "capture" }>;
type KoFight = Extract<BadukPuzzle, { kind: "kofight" }>;
type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;
type Life = Extract<BadukPuzzle, { kind: "life" }>;

const at = (name: string) => pointAt(name, PUZZLE_SIZE);
const named = (p: number) => pointName(p, PUZZLE_SIZE);

/** 셀 낱말. 열까지는 한글, 그 위는 숫자로 쓴다(한 문제 안에서 꼴이 섞이지 않게) */
const COUNT = [
  "",
  "한",
  "두",
  "세",
  "네",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
  "열",
];
/** 「네 번」·「12번」 */
export const timesText = (n: number) =>
  COUNT[n] ? `${COUNT[n]} 번` : `${n}번`;
/** 「한 점」·「12점」 */
const points = (n: number) => (COUNT[n] ? `${COUNT[n]} 점` : `${n}점`);
/** 「세 수」·「12수」 */
const movesText = (n: number) => (COUNT[n] ? `${COUNT[n]} 수` : `${n}수`);
/** 「두 칸」·「12칸」 */
const cells = (n: number) => (COUNT[n] ? `${COUNT[n]} 칸` : `${n}칸`);
/** 「세 곳」 */
const places = (n: number) => (COUNT[n] ? `${COUNT[n]} 곳` : `${n}곳`);
/** 활로 수: 「하나」·「둘」·「5개」 */
const LIB_WORDS = ["없음", "하나", "둘", "셋", "넷"];
const libsText = (n: number) => LIB_WORDS[n] ?? `${n}개`;
/** 끝내기 곳 이름(그림의 A·B·C) */
export const SPOT_LABELS = ["A", "B", "C", "D"] as const;

/** 이 문제가 묶음의 첫 문제인가(개념을 풀어 쓸 문제). 묶음에 없는 문제(단원 그림 등)도 첫 문제로 본다 */
export function isFirstInSet(puzzle: BadukPuzzle): boolean {
  for (const set of BADUK_PUZZLE_SETS) {
    const i = set.puzzles.findIndex((p) => p.id === puzzle.id);
    if (i >= 0) return i === 0;
  }
  return true;
}

const onEdge = (p: number) => {
  const [x, y] = xyOf(p, PUZZLE_SIZE);
  return x === 0 || y === 0 || x === PUZZLE_SIZE - 1 || y === PUZZLE_SIZE - 1;
};

/** 백이 `p`로 뻗었을 때 무리의 활로 수. 둘 수 없으면 null */
function libertiesAfterExtend(board: Board, p: number): number | null {
  const placed = tryPlace(board, p, 2);
  if (!placed.ok) return null;
  return groupOf(placed.board, p).liberties.length;
}

/** 빈 자리들을 이어진 덩이로 나눈다(큰 덩이부터, 덩이 안은 자리 차례) */
function emptyParts(board: Board, area: readonly number[]): number[][] {
  const open = new Set(area.filter((p) => board[p] === 0));
  const parts: number[][] = [];
  for (const start of open) {
    const part: number[] = [];
    const stack = [start];
    open.delete(start);
    while (stack.length > 0) {
      const p = stack.pop() as number;
      part.push(p);
      for (const q of neighbors(p, PUZZLE_SIZE))
        if (open.has(q)) {
          open.delete(q);
          stack.push(q);
        }
    }
    parts.push(part.sort((a, b) => a - b));
  }
  return parts.sort((a, b) => b.length - a.length || (a[0] ?? 0) - (b[0] ?? 0));
}

/** 「A9·C9 두 곳」(모두 한 칸)·「A9·A8 두 칸과 C9 한 칸」 */
function partsText(parts: readonly number[][]): string {
  const names = (p: readonly number[]) => p.map(named).join("·");
  if (parts.every((p) => p.length === 1))
    return `${names(parts.flat())} ${places(parts.length)}`;
  return parts
    .map((p) => `${names(p)} ${cells(p.length)}`)
    .reduce((a, b) => `${wa(a)} ${b}`);
}

/** 푼 문제의 해설. 장면과 둔 수에서 만든다. `before`는 마지막 수를 두기 전 판, `movesPlayed`는 흑이 둔 수 */
export function explainSolved(
  puzzle: BadukPuzzle,
  before: Board,
  move: number,
  movesPlayed: number,
): string[] {
  const first = isFirstInSet(puzzle);
  if (isRaceApply(puzzle)) return explainRaceApply(puzzle, first);
  if (puzzle.kind === "race" && puzzle.eyes)
    return explainRaceEyes({ ...puzzle, eyes: puzzle.eyes });
  if (puzzle.kind === "race") return explainRace(puzzle, first);
  if (puzzle.kind === "life")
    return puzzle.shape
      ? explainShape(puzzle, puzzle.shape, first)
      : puzzle.widen
        ? explainWiden(puzzle, first)
        : puzzle.narrow
          ? explainNarrow(puzzle, first)
          : puzzle.falseEye
            ? explainFalseEye(puzzle, first)
            : explainLife(puzzle, before, move, first);
  if (puzzle.kind === "kofight")
    return first ? koFightConcept(puzzle) : koFightFacts(puzzle);
  if (puzzle.kind === "endgame")
    return first ? endgameConcept(puzzle) : endgameFacts(puzzle);
  return first
    ? captureConcept(puzzle, before, move, movesPlayed)
    : captureFacts(puzzle, before, move);
}

// ── 잡기 ──────────────────────────────────────────────

/** 「두 번 만에 백 돌 3개를 따냈어요.」 흑이 둔 횟수라 물음(`capture-words.ts`)과 같이 「번」으로 센다 */
function capturedLine(size: number, movesPlayed: number) {
  const stones = size > 1 ? `백 돌 ${size}개를` : "백 돌을";
  return `${timesText(movesPlayed)} 만에 ${stones} 따냈어요.`;
}

/** 묶음 첫 문제: 그 수가 무엇인지 풀어 쓴다 */
function captureConcept(
  puzzle: Capture,
  before: Board,
  move: number,
  movesPlayed: number,
): string[] {
  const size = groupOf(before, targetOf(puzzle)).stones.length;
  const firstMove = named(solutionOf(puzzle));
  const koExit = (() => {
    const placed = tryPlace(puzzleState(puzzle).board, solutionOf(puzzle), 1);
    const exit = placed.ok
      ? groupOf(placed.board, targetOf(puzzle)).liberties[0]
      : undefined;
    return exit === undefined ? null : named(exit);
  })();
  const lines: Record<Capture["theme"], string[]> = {
    atari: [
      `${firstMove}에서 단수를 쳐요. 백이 넓은 쪽으로 달아날 길을 먼저 막아요.`,
      "반대쪽에서 단수를 치면 백이 뻗어 활로가 늘어나요.",
    ],
    ladder: [
      `${firstMove}에서 단수를 시작해 계속 단수로 몰아요(축).`,
      "백은 한쪽으로만 뻗을 수 있고, 끝내 판 끝이나 흑 돌에 막혀 잡혀요.",
    ],
    net: [
      `${firstMove}에 둬요. 바로 단수 치지 않고 한 칸 떨어져 길을 막아요(장문).`,
      "백이 어느 쪽으로 뻗어도 다음 단수에 잡혀요.",
    ],
    snapback: [
      `${firstMove}에 둬요. 일부러 한 점을 내줘요(먹여치기). 백 무리는 단수가 돼요.`,
      `백이 이 돌을 따내도 활로가 하나뿐이라, 흑이 ${firstMove}에 다시 두어 되따내요(환격).`,
    ],
    ko: [
      `${firstMove}에 두어 패를 따내며 단수를 쳐요.`,
      koExit
        ? `백은 바로 되따낼 수 없고(같은 판 모양 금지), ${ro(koExit)} 뻗어도 활로가 하나뿐이라 다음 수에 따내요.`
        : "백은 바로 되따낼 수 없어요(같은 판 모양 금지).",
    ],
    "long-ladder": [
      `${firstMove}에서 단수를 쳐 백을 판 끝까지 몰았어요(긴 축).`,
      "반대쪽에서 단수를 치면 백이 뻗은 자리 옆에 흑 돌이 없어 활로가 셋이 되고 축에서 빠져나가요.",
    ],
    "blocked-net": [
      `${(puzzle.breakers ?? []).join("·")} 백 돌이 축머리예요. 어느 쪽에서 단수를 쳐도 백이 뻗다가 축머리와 이어져 축으로는 못 잡아요.`,
      `${firstMove}에 둬요. 바로 단수 치지 않고 한 칸 떨어져 길을 막아요(장문). 백이 달아나려고 뻗어도 흑이 막아 따내요.`,
    ],
    breaker: [
      `${puzzle.breaker ?? ""} 백 돌이 축머리예요. 그쪽으로 몰면 백이 이 돌과 이어져 활로가 늘고 축에서 빠져나가요.`,
      `${firstMove}에서 단수를 치면 백이 뻗어 가는 길에 축머리가 없어 잡혀요.`,
    ],
    "throw-in": throwInLines(puzzle, true),
    "double-atari": doubleAtariLines(puzzle, true),
    "connect-die": connectDieLines(puzzle, true),
  };
  if (puzzle.theme === "double-atari")
    return [...lines[puzzle.theme], doubleAtariTaken(before, move)];
  if (puzzle.theme === "connect-die")
    return [...lines[puzzle.theme], connectDieTaken(before, move)];
  return [...lines[puzzle.theme], capturedLine(size, movesPlayed)];
}

/** 촉촉수 마지막 수(`move`)로 따낸 돌 */
function connectDieTaken(before: Board, move: number): string {
  const taken = tryPlace(before, move, 1);
  const stones = taken.ok ? taken.captured : [];
  return `${named(move)}에 두어 ${obj(whiteStones(stones))} 따냈어요.`;
}

/** 「E4 백 돌」·「F7·F6 백 두 점」(자리 차례) */
function whiteStones(stones: readonly number[]): string {
  const names = [...stones].sort((a, b) => a - b).map(named);
  return names.length === 1
    ? `${names[0]} 백 돌`
    : `${names.join("·")} 백 ${points(names.length)}`;
}

/**
 * 양단수: 첫 수 뒤 두 백 무리의 하나뿐인 활로, 묶음 첫 문제는 한쪽만 노리면 못 따낸다는 것까지
 * (tesuji-more.test.ts가 판마다 엔진으로 확인한다)
 */
function doubleAtariLines(puzzle: Capture, first: boolean): string[] {
  const { board } = puzzleState(puzzle);
  const right = solutionOf(puzzle);
  const placed = tryPlace(board, right, 1);
  if (!placed.ok) return [];
  const sides = targetsOf(puzzle).map((t) => {
    const g = groupOf(placed.board, t);
    return `${topic(whiteStones(g.stones))} ${named(g.liberties[0] as number)}`;
  });
  const out = [
    `${named(right)}에 두면 ${sides.join(", ")}에만 활로가 남아 둘 다 단수가 돼요.`,
  ];
  if (first) {
    const [a, b] = targetsOf(puzzle).map((t) =>
      whiteStones(groupOf(board, t).stones),
    );
    out.push(
      `${orText([a ?? "", b ?? ""])} 한쪽만 노리면 흑이 두 수를 두어도 따낼 수 없어요.`,
    );
  }
  return out;
}

/** 양단수 마지막 수(`move`): 백이 한쪽을 살린 뒤 흑이 따낸 쪽 */
function doubleAtariTaken(before: Board, move: number): string {
  const taken = tryPlace(before, move, 1);
  const stones = taken.ok ? taken.captured : [];
  return `백은 한쪽만 살릴 수 있어요. 흑이 ${named(move)}에 두어 남은 쪽 ${obj(whiteStones(stones))} 따냈어요.`;
}

/**
 * 촉촉수: 단수 뒤 백이 이으면 이어진 무리도 활로가 하나뿐이라는 것, 반대쪽에서 치면 백이 정답 자리에 이어 활로가 는다는 것
 * (tesuji-more.test.ts가 판마다 엔진으로 확인한다)
 */
function connectDieLines(puzzle: Capture, first: boolean): string[] {
  const { board } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const right = solutionOf(puzzle);
  const placed = tryPlace(board, right, 1);
  if (!placed.ok) return [];
  const g = groupOf(placed.board, target);
  const exit = g.liberties[0] as number;
  const out = [
    first
      ? `${named(right)}에서 단수를 치면 ${whiteStones(g.stones)}의 활로는 ${named(exit)} 하나예요.`
      : `${named(right)}에서 치면 △ ${topic(whiteStones(g.stones))} 활로가 ${named(exit)} 하나만 남아요.`,
  ];
  const joined = tryPlace(placed.board, exit, 2);
  if (joined.ok) {
    const j = groupOf(joined.board, exit);
    const others = j.stones.filter((s) => s !== exit && !g.stones.includes(s));
    out.push(
      `백이 ${named(exit)}에 이으면 ${wa(whiteStones(others))} 이어져 ${subj(`백 ${points(j.stones.length)}`)} 되지만, 활로가 ${named(j.liberties[0] as number)} 하나뿐이라 다시 단수예요.`,
    );
  }
  for (const w of wrongSides(puzzle)) {
    const hit = tryPlace(board, w, 1);
    if (!hit.ok) continue;
    const libs = libertiesAfterExtend(hit.board, right);
    if (libs === null || libs < 2) continue;
    out.push(
      `반대쪽 ${named(w)}에서 치면 백이 ${named(right)}에 이어 활로가 ${ro(libsText(libs))} 늘어요.`,
    );
    break;
  }
  return out;
}

/**
 * 먹여치기: 넣은 흑 한 점의 하나뿐인 활로와 그때 백 무리의 활로, 반대쪽에서 바로 단수를 치면 백이 정답 자리로 이어
 * 활로가 몇이 되는지(widen-race.test.ts가 판마다 엔진으로 확인한다). `first`면 먹여치기가 무엇인지부터 말한다
 */
function throwInLines(puzzle: Capture, first: boolean): string[] {
  const { board } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const right = solutionOf(puzzle);
  const out: string[] = [];
  const thrown = tryPlace(board, right, 1);
  if (thrown.ok) {
    const own = groupOf(thrown.board, right).liberties.map(named).join("·");
    const theirLibs = groupOf(thrown.board, target).liberties.sort(
      (a, b) => a - b,
    );
    const theirs = theirLibs.map(named).join("·");
    out.push(
      first
        ? `${named(right)}에 일부러 한 점을 넣어요(먹여치기). 이 흑 돌은 활로가 ${own} 하나뿐이라 백이 따낼 수 있어요.`
        : theirLibs.length === 1
          ? `${named(right)}에 넣은 흑 한 점은 활로가 ${own} 하나뿐이고, 백 무리도 활로가 ${theirs} 하나뿐인 단수가 돼요.`
          : `${named(right)}에 넣은 흑 한 점은 활로가 ${own} 하나뿐이고, 백 무리의 활로는 ${copula(theirs)}.`,
    );
  }
  for (const w of wrongSides(puzzle)) {
    const hit = tryPlace(board, w, 1);
    if (!hit.ok) continue;
    const libs = libertiesAfterExtend(hit.board, right);
    if (libs === null || libs < 2) continue;
    out.push(
      `백 무리의 다른 활로 ${named(w)}에서 바로 단수를 치면 백이 ${named(right)}에 이어 활로가 ${ro(libsText(libs))} 늘어요.`,
    );
    break;
  }
  return out;
}

/** 처음 판에서 노리는 무리의 활로 가운데 정답이 아닌 쪽(반대쪽 단수 자리) */
function wrongSides(puzzle: Capture): number[] {
  const { board } = puzzleState(puzzle);
  return groupOf(board, targetOf(puzzle)).liberties.filter(
    (l) => l !== solutionOf(puzzle),
  );
}

/**
 * 반대쪽에서 단수를 치면 어떻게 되나. 단수 방향은 백이 정답 자리로 뻗어 활로가 몇이 되는지(옆 백 돌과 이어지면 그것도),
 * 축은 그쪽에서 몰면 축이 되지 않는다는 것(축 읽기 `ladderMoves`로 확인한다)
 */
function wrongSideLine(puzzle: Capture): string | null {
  const { board } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const right = solutionOf(puzzle);
  const startSize = groupOf(board, target).stones.length;
  for (const w of wrongSides(puzzle)) {
    const hit = tryPlace(board, w, 1);
    if (!hit.ok) continue;
    const out = tryPlace(hit.board, right, 2);
    if (!out.ok) continue;
    const g = groupOf(out.board, right);
    const libs = g.liberties.length;
    if (puzzle.theme === "atari") {
      if (libs < 2) continue;
      const joined =
        g.stones.length > startSize + 1 ? "옆 백 돌과 이어져 " : "";
      return `반대쪽 ${named(w)}에서 치면 백이 ${ro(named(right))} 뻗어 ${joined}활로가 ${ro(libsText(libs))} 늘어요.`;
    }
    if (ladderMoves(board, 1, target, w) !== null) continue;
    return libs >= 3
      ? `반대쪽 ${named(w)}에서 치면 백이 ${ro(named(right))} 뻗어 활로가 ${ro(libsText(libs))} 늘고 축에서 빠져나가요.`
      : `반대쪽 ${named(w)}에서 치면 백이 ${ro(named(right))} 뻗어요. ${ladderBreakText(out.board, target)}`;
  }
  return null;
}

/**
 * 백이 뻗어 활로가 둘인 판(`board`, 흑 차례)에서 계속 단수로 몰면 축이 어디서 끊기나. 흑의 두 쪽 단수와 백의 뻗기를
 * 모두 따라가, 활로가 셋이 될 때 처음부터 떨어져 있던 백 돌과 이어졌는지 모은다. 뻗기만으로 끊기지 않으면 까닭을 말하지 않는다
 */
function ladderBreakText(board: Board, target: number): string {
  const own = new Set(groupOf(board, target).stones);
  const apart = board.flatMap((c, i) => (c === 2 && !own.has(i) ? [i] : []));
  const helpers = new Set<number>();
  let open = false;
  const seen = new Set<string>();
  /** 흑 차례. 어느 쪽에서 몰아도 활로가 셋 이상이 되나 */
  const breaks = (b: Board): boolean => {
    const key = b.join("");
    if (seen.has(key)) return true;
    seen.add(key);
    const g = groupOf(b, target);
    if (g.liberties.length > 2) {
      const joined = apart.filter((s) => g.stones.includes(s));
      if (joined.length === 0) open = true;
      for (const s of joined) helpers.add(s);
      return true;
    }
    return g.liberties.every((at) => {
      const hit = tryPlace(b, at, 1);
      if (!hit.ok) return true;
      const exit = groupOf(hit.board, target).liberties[0];
      const out = exit === undefined ? null : tryPlace(hit.board, exit, 2);
      return out?.ok === true && breaks(out.board);
    });
  };
  if (!breaks(board) || helpers.size === 0)
    return "그 뒤로 어느 쪽에서 단수를 쳐도 축이 이어지지 않아요.";
  const stones = wa(whiteStones([...helpers]));
  return open
    ? `계속 몰아도 ${stones} 이어지거나 활로가 셋으로 늘어 축에서 빠져나가요.`
    : `계속 몰아도 ${stones} 이어져 축에서 빠져나가요.`;
}

/** 뒤 문제: 그 문제만의 모양 */
function captureFacts(puzzle: Capture, before: Board, move: number): string[] {
  const { board: start } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const right = solutionOf(puzzle);
  const firstMove = named(right);
  const startSize = groupOf(start, target).stones.length;
  const finalGroup = groupOf(before, target);
  const size = finalGroup.stones.length;
  const out: string[] = [];
  const push = (line: string | null) => {
    if (line) out.push(line);
  };
  switch (puzzle.theme) {
    case "atari": {
      const hit = tryPlace(start, right, 1);
      const exit = hit.ok ? groupOf(hit.board, target).liberties[0] : null;
      if (hit.ok && exit !== undefined && exit !== null) {
        const libs = libertiesAfterExtend(hit.board, exit);
        const wall = onEdge(exit) ? "판 끝과 흑 돌" : "흑 돌";
        out.push(
          libs === null
            ? `${firstMove}에서 치면 남은 활로 ${topic(named(exit))} 흑 돌에 둘러싸여 백이 뻗을 수도 없어요.`
            : `${firstMove}에서 치면 백이 ${ro(named(exit))} 뻗어도 ${wall}에 막혀 활로가 ${libsText(libs)}뿐이에요.`,
        );
      }
      push(wrongSideLine(puzzle));
      if (size > startSize)
        out.push(
          `${named(move)}에 두어 뻗은 돌까지 백 돌 ${size}개를 따냈어요.`,
        );
      return out;
    }
    case "ladder":
    case "long-ladder": {
      const grown = size - startSize;
      const wall = finalGroup.stones.some(onEdge)
        ? "판 끝 줄에 닿아"
        : "흑 돌에 막혀";
      out.push(
        `${firstMove}에서 몰자 백은 ${timesText(grown)} 뻗었어요.`,
        `${wall} 더 뻗을 곳이 없어, ${named(move)}에 두어 백 돌 ${size}개를 따냈어요.`,
      );
      push(wrongSideLine(puzzle));
      return out;
    }
    case "breaker": {
      const breaker = puzzle.breaker ? at(puzzle.breaker) : null;
      const rightLen = ladderMoves(start, 1, target, right);
      if (breaker !== null)
        for (const w of wrongSides(puzzle)) {
          const without = [...start];
          without[breaker] = 0;
          const n = ladderMoves(without, 1, target, w);
          if (n === null) continue;
          out.push(
            `${named(w)}에서 몰면 백이 ${named(breaker)} 축머리와 이어져 축에서 빠져나가요. 그 돌이 없었다면 ${named(w)}에서도 ${timesText(n)} 만에 잡혔어요.`,
          );
          break;
        }
      out.push(
        rightLen === null
          ? `${firstMove} 쪽 길에는 축머리가 없어 잡혀요.`
          : `${firstMove} 쪽 길에는 축머리가 없어 ${timesText(rightLen)} 만에 백 돌 ${size}개를 따냈어요.`,
      );
      return out;
    }
    case "net":
    case "blocked-net":
      if (puzzle.theme === "blocked-net") push(breakerSidesLine(puzzle));
      else out.push(...directAtariLines(puzzle));
      out.push(...netLines(puzzle));
      return out;
    case "snapback":
      return snapbackFacts(puzzle, size);
    case "ko":
      return koCaptureFacts(puzzle);
    case "throw-in":
      return [
        ...throwInLines(puzzle, false),
        `마지막에 ${named(move)}에 두어 백 돌 ${size}개를 따냈어요.`,
      ];
    case "double-atari":
      return [
        ...doubleAtariLines(puzzle, false),
        doubleAtariTaken(before, move),
      ];
    case "connect-die":
      return [...connectDieLines(puzzle, false), connectDieTaken(before, move)];
  }
}

/** 축이 막히면 장문: 축머리마다 어느 쪽 축을 깨는지. 축머리를 치우면 그쪽 단수가 축이 된다 */
function breakerSidesLine(puzzle: Capture): string | null {
  const { board } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const libs = groupOf(board, target).liberties;
  const pairs: string[] = [];
  for (const name of puzzle.breakers ?? []) {
    const without = [...board];
    without[at(name)] = 0;
    const side = libs.find((l) => ladderMoves(without, 1, target, l) !== null);
    if (side === undefined) return null;
    pairs.push(`${named(side)}에서 치면 ${name} 축머리에`);
  }
  if (pairs.length !== 2) return null;
  return `${pairs.join(", ")} 백이 닿아 축이 깨져요.`;
}

/**
 * 장문 대신 바로 단수를 치면 어떻게 되는지: 백이 뻗어 활로가 셋 넘게 느는 쪽(떨어진 백 돌과 이어지면 그것도),
 * 축으로는 잡히지만 정한 횟수를 넘는 쪽(축을 아직 안 배웠을 수 있어 풀어 쓴다). 둘 다 아니면 말하지 않는다
 */
function directAtariLines(puzzle: Capture): string[] {
  const { board } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const own = groupOf(board, target);
  const out: string[] = [];
  const slow: number[] = [];
  for (const side of [...own.liberties].sort((a, b) => a - b)) {
    const hit = tryPlace(board, side, 1);
    const exit = hit.ok ? groupOf(hit.board, target).liberties[0] : undefined;
    if (!hit.ok || exit === undefined) continue;
    const ran = tryPlace(hit.board, exit, 2);
    if (!ran.ok) continue;
    const grown = groupOf(ran.board, target);
    if (grown.liberties.length > 2) {
      const joined = grown.stones.filter(
        (s) => s !== exit && !own.stones.includes(s),
      );
      const link =
        joined.length > 0
          ? ` ${joined.map(named).join("·")} 백 돌과 이어지고,`
          : "";
      out.push(
        `${named(side)}에서 바로 단수를 치면 백이 ${ro(named(exit))} 뻗어${link} 활로가 ${ro(LIB_WORDS[grown.liberties.length] ?? `${grown.liberties.length}개`)} 늘어요.`,
      );
    } else if (ladderMoves(board, 1, target, side) !== null) slow.push(side);
  }
  if (slow.length > 0)
    out.push(
      `${slow.map((s, i) => (i < slow.length - 1 ? `${na(named(s))} ` : named(s))).join("")}에서 바로 단수를 치면 계속 단수를 쳐서 잡을 수 있지만, ${timesText(puzzle.within)} 만에는 따내지 못해요.`,
    );
  return out;
}

/** 장문 자리와 백이 뻗을 길: 장문 수가 백 돌·활로와 어떻게 닿는지, 백이 뻗으면 흑이 어디로 막는지 */
function netLines(puzzle: Capture): string[] {
  const { board } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const right = solutionOf(puzzle);
  const libs = groupOf(board, target).liberties.sort((a, b) => a - b);
  const touching = libs.filter((l) =>
    neighbors(right, PUZZLE_SIZE).includes(l),
  );
  const [tx, ty] = xyOf(target, PUZZLE_SIZE);
  const [rx, ry] = xyOf(right, PUZZLE_SIZE);
  const diagonal = Math.abs(tx - rx) === 1 && Math.abs(ty - ry) === 1;
  const libNames = libs.map(named).join("·");
  const replies: { exit: number; answer: number }[] = [];
  const placed = tryPlace(board, right, 1);
  if (placed.ok)
    for (const l of groupOf(placed.board, target).liberties.sort(
      (a, b) => a - b,
    )) {
      const out1 = tryPlace(placed.board, l, 2);
      if (!out1.ok) continue;
      const answer = captureMoves(
        out1.board,
        1,
        target,
        Math.max(1, puzzle.within - 1),
      )[0];
      if (answer !== undefined) replies.push({ exit: l, answer });
    }
  const out: string[] = [];
  if (touching.length === libs.length)
    out.push(
      diagonal
        ? `${topic(named(right))} 백 돌과는 대각선으로 한 칸 떨어져 있고, 백이 뻗을 두 자리 ${libNames}에는 모두 붙어 있어요.`
        : `${topic(named(right))} 백이 뻗을 두 자리 ${libNames}에 모두 붙어 있어요.`,
    );
  else {
    // 활로에 붙지 않은 장문: 백이 뻗은 뒤 흑이 둘 자리를 미리 받쳐 준다
    const backed = replies.find((r) =>
      neighbors(right, PUZZLE_SIZE).includes(r.answer),
    );
    out.push(
      backed
        ? `${topic(named(right))} 백이 ${ro(named(backed.exit))} 뻗을 때 둘 ${named(backed.answer)}에 붙어, 그 돌을 미리 받쳐 주는 자리예요.`
        : `${topic(named(right))} 백이 뻗어 갈 길 앞을 미리 막는 자리예요.`,
    );
  }
  if (replies.length > 0)
    out.push(
      `백이 ${replies.map((r) => `${ro(named(r.exit))} 뻗으면 ${named(r.answer)}`).join(", ")}에 두어 ${timesText(puzzle.within)} 안에 따내요.`,
    );
  return out;
}

/** 환격 뒤 문제: 백이 따낸 뒤 무리가 몇 점이고 활로가 어디뿐인지, 몇 점을 되따냈는지 */
function snapbackFacts(puzzle: Capture, size: number): string[] {
  const { board } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const right = solutionOf(puzzle);
  const out: string[] = [];
  const thrown = tryPlace(board, right, 1);
  if (thrown.ok) {
    const lib = groupOf(thrown.board, right).liberties[0];
    const took = lib === undefined ? null : tryPlace(thrown.board, lib, 2);
    if (lib !== undefined && took?.ok) {
      const g = groupOf(took.board, target);
      out.push(
        `백이 ${named(lib)}에 두어 ${named(right)}의 흑 한 점을 따내도, 백 ${points(g.stones.length)}의 활로는 ${named(right)} 하나뿐이에요.`,
      );
    }
  }
  out.push(
    `${named(right)}에 다시 두어, 내준 흑 돌 하나 대신 백 돌 ${size}개를 되따냈어요.`,
  );
  return out;
}

/** 패 따내기 뒤 문제: 어느 돌을 따내며 몇 점을 단수로 만드는지, 백이 어디로 뻗어도 안 되는지 */
function koCaptureFacts(puzzle: Capture): string[] {
  const { board } = puzzleState(puzzle);
  const target = targetOf(puzzle);
  const right = solutionOf(puzzle);
  const placed = tryPlace(board, right, 1);
  if (!placed.ok) return [];
  const taken = placed.captured.map(named).join("·");
  const g = groupOf(placed.board, target);
  const out = [
    `${named(right)}에 두어 ${taken} 백 돌을 따내며 △ 백 ${obj(points(g.stones.length))} 단수로 만들어요. 백이 ${taken}에 바로 되따내면 같은 판 모양이 되어 둘 수 없어요.`,
  ];
  const exit = g.liberties[0];
  if (exit !== undefined) {
    const libs = libertiesAfterExtend(placed.board, exit);
    out.push(
      libs === null
        ? `백은 ${named(exit)}에 둘 수도 없어 다음 수에 따내요.`
        : `백이 ${ro(named(exit))} 뻗어도 활로가 ${libsText(libs)}뿐이라 다음 수에 따내요.`,
    );
  }
  return out;
}

// ── 사활 ──────────────────────────────────────────────

/** 이름 있는 눈 모양의 해설: 이름(풀이)과 급소, 덧붙일 말 */
const SHAPE_TEXT: Record<
  LifeShape,
  { name: string; vital: string; note?: string }
> = {
  "straight-three": {
    name: `${LIFE_SHAPE_NAMES["straight-three"]}(곧은 세 집)`,
    vital: "가운데가 급소예요.",
  },
  "bent-three": {
    name: `${LIFE_SHAPE_NAMES["bent-three"]}(구부러진 세 집)`,
    vital: "꺾인 자리가 급소예요.",
  },
  "pyramid-four": {
    name: LIFE_SHAPE_NAMES["pyramid-four"],
    vital: "세 집에 붙은 가운데가 급소예요.",
    note: "곧은 네 집(직사)·구부러진 네 집(곡사)은 상대가 한 곳을 막아도 다른 곳에 두면 두 눈이 되어 그대로 살고, 네모 네 집은 그대로 죽어요.",
  },
  "flower-five": {
    name: `${LIFE_SHAPE_NAMES["flower-five"]}(십자 다섯 집)`,
    vital: "네 집에 붙은 한가운데가 급소예요.",
  },
  "bulky-five": {
    name: LIFE_SHAPE_NAMES["bulky-five"],
    vital:
      "네모 네 집에 한 집이 붙은 모양이에요. 세 집에 붙은 자리가 급소예요.",
  },
  "rabbity-six": {
    name: `${LIFE_SHAPE_NAMES["rabbity-six"]}(꽃 여섯 집)`,
    vital: "네 집에 붙은 가운데가 급소예요.",
  },
};

/**
 * 급소에 흑·백이 두면 눈 자리가 어떻게 나뉘나. `owner`는 눈 자리 주인(사는 문제면 흑).
 * 주인이 두면 몇 칸씩 나뉘는지, 상대가 두면 몇 칸이 남는지 센다
 */
function eyeSplitLines(puzzle: Life, owner: Stone): string[] {
  const { board } = puzzleState(puzzle);
  const area = puzzle.area.map(at);
  const vital = solutionOf(puzzle);
  const enemyStone: Stone = owner === 1 ? 2 : 1;
  const mine = tryPlace(board, vital, owner);
  const theirs = tryPlace(board, vital, enemyStone);
  const who = owner === 1 ? "흑" : "백";
  const enemy = owner === 1 ? "백" : "흑";
  const out: string[] = [];
  if (mine.ok) {
    const parts = emptyParts(mine.board, area);
    const taken = [...mine.captured].sort((a, b) => a - b).map(named);
    const taking =
      taken.length > 0 ? `${taken.join("·")} ${enemy} 돌을 따내며 ` : "";
    if (parts.length >= 2) {
      const split = `${subj(who)} ${named(vital)}에 두면 ${taking}눈 자리가 ${ro(partsText(parts))} 나뉘`;
      out.push(
        owner === 1
          ? `${split}어요.`
          : `${split}니, 흑이 먼저 ${obj(named(vital))} 차지해요.`,
      );
    }
    // 눈 자리 안에 남은 상대 돌: 활로가 하나뿐이면 주인이 그 자리에 두어 따낼 수 있다
    const seen = new Set<number>();
    for (const p of area) {
      if (mine.board[p] !== enemyStone || seen.has(p)) continue;
      const g = groupOf(mine.board, p);
      for (const s of g.stones) seen.add(s);
      const [lib] = g.liberties;
      if (g.liberties.length !== 1 || lib === undefined) continue;
      const capture = tryPlace(mine.board, lib, owner);
      if (!capture.ok || capture.board[p] !== 0) continue;
      const names = [...g.stones].sort((a, b) => a - b).map(named);
      // 잡는 문제에서 이 활로는 백이 급소에 둔 판의 것이다. 맞힌 화면에는 흑이 둔 판이 보이므로 조건을 앞에 적는다
      out.push(
        owner === 1
          ? `눈 자리 안의 ${names.join("·")} 백 돌은 활로가 ${named(lib)} 하나뿐이라, 흑이 ${named(lib)}에 두면 따내요.`
          : `백이 ${named(vital)}에 두면 ${names.join("·")} 흑 돌은 활로가 ${named(lib)} 하나만 남아, 백이 ${named(lib)}에 두어 따낼 수 있어요.`,
      );
    }
  }
  if (theirs.ok) {
    const parts = emptyParts(theirs.board, area);
    const [rest] = parts;
    // 남은 눈 자리가 두 칸 이하 한 덩이면 두 눈으로 나눌 수 없다(세 칸 넘으면 이 말로는 모자라 쓰지 않는다)
    if (parts.length === 1 && rest !== undefined && rest.length <= 2)
      out.push(
        rest.length === 1
          ? `${subj(enemy)} 먼저 ${named(vital)}에 두면 남은 눈 자리가 ${named(rest[0] as number)} 한 칸뿐이라 눈이 하나예요.`
          : `${subj(enemy)} 먼저 ${named(vital)}에 두면 남은 눈 자리가 ${rest.map(named).join("·")} 두 칸뿐이라 두 눈으로 나눌 수 없어요.`,
      );
  }
  // 정답 말고 흑이 둘 수 있는 눈 자리는 모두 반대 결과다(life.test.ts `lifeWrongMovesFail`)
  const others = area
    .filter((p) => p !== vital && board[p] === 0 && tryPlace(board, p, 1).ok)
    .sort((a, b) => a - b)
    .map(named);
  const result = owner === 1 ? "흑이 잡혀요" : "백이 살아요";
  if (others.length > 0)
    out.push(
      others.length <= 2
        ? `${orText(others)}에 두면 ${result}.`
        : `${others.join("·")} 가운데 어디에 두어도 ${result}.`,
    );
  // 나뉘는 모양을 짚지 못한 판(눈 자리가 한 덩이로 남는 판)은 급소가 눈 자리 몇 칸의 어디인지부터 말한다
  if (out.length < 2)
    out.unshift(
      `${named(vital)}: ${who} 눈 자리 ${area
        .filter((p) => board[p] === 0)
        .sort((a, b) => a - b)
        .map(named)
        .join("·")} 가운데 급소예요.`,
    );
  return out;
}

/** 「C9나 B8」·「A9」 */
function orText(names: readonly string[]): string {
  const [a, b] = names;
  if (b === undefined) return a ?? "";
  return `${na(a as string)} ${b}`;
}

/** 같은 묶음에서 이 문제보다 앞에 같은 모양 문제가 있나 */
function shapeSeenBefore(puzzle: Life, shape: LifeShape): boolean {
  for (const set of BADUK_PUZZLE_SETS) {
    const i = set.puzzles.findIndex((p) => p.id === puzzle.id);
    if (i < 0) continue;
    return set.puzzles
      .slice(0, i)
      .some((p) => p.kind === "life" && p.shape === shape);
  }
  return false;
}

function explainShape(puzzle: Life, shape: LifeShape, first: boolean) {
  const text = SHAPE_TEXT[shape];
  const head = `${text.name}: ${text.vital}`;
  if (!first) {
    // 뒤 문제: 모양 이름과 급소(같은 모양이 묶음에 앞서 나왔으면 급소 자리만), 그리고 이 판에서 눈 자리가 어떻게 나뉘는지
    const owner: Stone = puzzle.goal === "live" ? 1 : 2;
    const vital = named(solutionOf(puzzle));
    const seen = shapeSeenBefore(puzzle, shape);
    const lead = seen
      ? `${text.name}: 앞에서 본 모양이고, 이 판의 급소는 ${copula(vital)}.`
      : `${head} 이 판에서는 ${copula(vital)}.`;
    return [lead, ...eyeSplitLines(puzzle, owner)];
  }
  const move = named(solutionOf(puzzle));
  const lines =
    puzzle.goal === "live"
      ? [
          head,
          `${move}에 두면 눈 자리가 떨어진 두 눈으로 나뉘어 살아요.`,
          "백이 먼저 이 급소를 차지하면 한 눈뿐이라 잡혀요.",
        ]
      : [
          head,
          `${move}에 두면 백은 눈을 둘로 나눌 수 없어요. 안을 채워 가면 끝내 따내요.`,
          "백이 먼저 이 급소를 차지하면 두 눈이 되어 살아요.",
        ];
  return text.note ? [...lines, text.note] : lines;
}

function explainLife(
  puzzle: Life,
  before: Board,
  move: number,
  first: boolean,
): string[] {
  if (!first) return eyeSplitLines(puzzle, puzzle.goal === "live" ? 1 : 2);
  const placed = tryPlace(before, move, 1);
  const took = placed.ok ? placed.captured.length : 0;
  if (puzzle.goal === "live")
    return [
      took > 0
        ? `${named(move)}에 두어 안쪽 백 돌을 따내며 눈 자리를 둘로 나눠요.`
        : `${named(move)}에 두어 눈 자리를 둘로 나눠요.`,
      "떨어진 두 눈이 있으면 백은 어느 눈에도 들어올 수 없어 잡히지 않아요.",
      "다른 자리에 두면 백이 먼저 그 자리를 차지해 한 눈뿐이 돼요.",
    ];
  return [
    `${named(move)}에 둬요. 백 눈 자리의 급소예요.`,
    "백은 눈을 둘로 나눌 수 없어 한 눈뿐이에요. 결국 따낼 수 있어요.",
    "다른 자리에 두면 백이 그 자리를 차지해 두 눈을 만들어요.",
  ];
}

/** `owner`(기본 흑)가 둘러싼 눈 자리: 정한 자리의 빈 점 덩이 가운데 상대 돌에 닿지 않은 것(자리 차례) */
export function enclosedEyeSpace(
  board: Board,
  area: readonly number[],
  owner: Stone = 1,
): number[] {
  const enemy = owner === 1 ? 2 : 1;
  return emptyParts(board, area)
    .filter((part) =>
      part.every((p) =>
        neighbors(p, PUZZLE_SIZE).every((n) => board[n] !== enemy),
      ),
    )
    .flat()
    .sort((a, b) => a - b);
}

/** 눈 모양 빈 자리: 사방(판 안쪽 이웃)이 모두 `owner` 돌인 빈 점 */
export const eyeShaped = (board: Board, p: number, owner: Stone) =>
  board[p] === 0 && neighbors(p, PUZZLE_SIZE).every((n) => board[n] === owner);

/** 눈 모양 빈 자리 둘레 돌이 몇 무리로 나뉘나(1이면 한 무리로 이어짐) */
export function chainsAround(board: Board, p: number): number {
  const reps = new Set<number>();
  for (const n of neighbors(p, PUZZLE_SIZE))
    if (board[n]) reps.add(Math.min(...groupOf(board, n).stones));
  return reps.size;
}

/** 정답 말고 흑이 둘 수 있는 정한 자리(자리 이름, 자리 차례) */
function otherMoves(puzzle: Life): string[] {
  const { board } = puzzleState(puzzle);
  const right = solutionOf(puzzle);
  return puzzle.area
    .map(at)
    .filter((p) => p !== right && board[p] === 0 && tryPlace(board, p, 1).ok)
    .sort((a, b) => a - b)
    .map(named);
}

/** 「A8 말고 A9나 C9에 두면 …」·「A8 말고 A9·B9·C9 가운데 어디에 두어도 …」(정답 `move`와 함께 적어 문제마다 다른 문장) */
function othersLine(
  move: string,
  others: readonly string[],
  result: string,
): string[] {
  if (others.length === 0) return [];
  return [
    others.length <= 2
      ? `${move} 말고 ${orText(others)}에 두면 ${result}.`
      : `${move} 말고 ${others.join("·")} 가운데 어디에 두어도 ${result}.`,
  ];
}

/**
 * 좁혀서 잡기: 백이 먼저 정답 자리에 두면 백이 둘러싼 눈 자리가 늘어 산다는 것, 흑이 막으면 무엇이 남는지, 다른 자리는 백이 산다는 것
 * (life-more.test.ts가 판마다 엔진으로 확인한다)
 */
function explainNarrow(puzzle: Life, first: boolean): string[] {
  const { board } = puzzleState(puzzle);
  const area = puzzle.area.map(at);
  const right = solutionOf(puzzle);
  const move = named(right);
  const before = enclosedEyeSpace(board, area, 2);
  const theirs = tryPlace(board, right, 2);
  const grown = theirs.ok ? enclosedEyeSpace(theirs.board, area, 2) : [];
  const mine = tryPlace(board, right, 1);
  const rest = mine.ok ? enclosedEyeSpace(mine.board, area, 2) : [];
  const out: string[] = [];
  if (first)
    out.push(
      "판 맨 끝 줄의 빈 자리는 백이 먼저 두면 백 눈 자리를 넓히는 길목이에요. 그 길목을 흑이 먼저 막아요.",
    );
  out.push(
    before.length === 0
      ? `백이 먼저 ${move}에 두면 백이 둘러싼 눈 자리 ${subj(listNames(grown))} 생겨 살아요.`
      : `백이 먼저 ${move}에 두면 백이 둘러싼 눈 자리가 ${listNames(before)} ${places(before.length)}에서 ${ro(`${listNames(grown)} ${places(grown.length)}`)} 늘어 살아요.`,
    rest.length === 0
      ? `흑이 ${move}에 두어 막으면 백이 둘러싼 눈 자리가 남지 않아 두 눈을 만들 수 없어요.`
      : `흑이 ${move}에 두어 막으면 백이 둘러싼 눈 자리는 ${listNames(rest)}만 남아 두 눈을 만들 수 없어요.`,
    ...othersLine(move, otherMoves(puzzle), "백이 살아요"),
  );
  return out;
}

/**
 * 옥집: 정답 뒤 백의 눈 모양 빈 자리 가운데 둘레가 끊긴 옥집과 진짜 눈, 백이 먼저 그 자리에 두면 두 눈으로 산다는 것
 * (life-more.test.ts가 판마다 엔진으로 확인한다)
 */
function explainFalseEye(puzzle: Life, first: boolean): string[] {
  const { board } = puzzleState(puzzle);
  const area = puzzle.area.map(at);
  const right = solutionOf(puzzle);
  const move = named(right);
  const out: string[] = [];
  const mine = tryPlace(board, right, 1);
  if (!mine.ok) return out;
  const eyes = area.filter((p) => eyeShaped(mine.board, p, 2));
  const fake = eyes.filter((p) => chainsAround(mine.board, p) >= 2);
  const real = eyes.filter((p) => chainsAround(mine.board, p) === 1);
  if (first)
    out.push(
      "눈 모양 빈 자리라도 둘레 백 돌이 끊겨 있으면, 끊긴 한쪽이 단수가 될 때 백이 그 자리에 두어 이어야 해서 눈이 사라져요.",
    );
  const fakeLine = `흑이 ${move}에 두면 ${topic(listNames(fake))} 사방이 백 돌로 막혔지만 둘레 백 돌이 끊긴 채 남아 옥집이 돼요.`;
  out.push(
    real.length === 1
      ? `${fakeLine} 진짜 눈은 ${listNames(real)} 하나뿐이라, 백은 두 눈을 만들 수 없어 잡혀요.`
      : fakeLine,
  );
  const theirs = tryPlace(board, right, 2);
  if (theirs.ok) {
    const joined = fake.every((p) => chainsAround(theirs.board, p) === 1);
    const eyesThen = area.filter((p) => eyeShaped(theirs.board, p, 2));
    out.push(
      joined
        ? `백이 먼저 ${move}에 두면 끊긴 곳이 이어져 ${listNames(eyesThen)} 두 눈으로 살아요.`
        : `백이 먼저 ${move}에 두면 ${listNames(eyesThen)} 두 눈으로 살아요.`,
    );
  }
  out.push(...othersLine(move, otherMoves(puzzle), "백이 살아요"));
  return out;
}

/** 「A1·B1」 */
const listNames = (ps: readonly number[]) => ps.map(named).join("·");

/**
 * 넓혀서 살기: 정답이 판 끝 길목을 막아 흑이 둘러싼 눈 자리가 어떻게 늘어나는지, 백이 먼저 두면 두 눈을 만들 수 없다는 것,
 * 다른 자리는 잡힌다는 것(widen-race.test.ts가 판마다 엔진으로 확인한다)
 */
function explainWiden(puzzle: Life, first: boolean): string[] {
  const { board } = puzzleState(puzzle);
  const area = puzzle.area.map(at);
  const right = solutionOf(puzzle);
  const move = named(right);
  const before = enclosedEyeSpace(board, area);
  const placed = tryPlace(board, right, 1);
  const after = placed.ok ? enclosedEyeSpace(placed.board, area) : [];
  const out: string[] = [];
  if (first)
    out.push(
      "판 맨 끝 줄의 빈 자리는 백이 먼저 두면 눈 자리를 줄이는 길목이에요. 그 길목을 흑이 먼저 막아요.",
    );
  out.push(
    before.length === 0
      ? `${move}에 두어 길목을 막으면 흑이 둘러싼 눈 자리 ${subj(listNames(after))} 생겨요.`
      : `${move}에 두어 길목을 막으면 흑이 둘러싼 눈 자리가 ${listNames(before)} ${places(before.length)}에서 ${ro(`${listNames(after)} ${places(after.length)}`)} 늘어요.`,
  );
  const theirs = tryPlace(board, right, 2);
  const rest = theirs.ok ? enclosedEyeSpace(theirs.board, area) : [];
  out.push(
    rest.length === 0
      ? `백이 먼저 ${move}에 두면 흑이 둘러싼 눈 자리가 남지 않아 두 눈을 만들 수 없어요.`
      : `백이 먼저 ${move}에 두면 흑이 둘러싼 눈 자리는 ${listNames(rest)}만 남아 두 눈을 만들 수 없어요.`,
  );
  const others = area
    .filter((p) => p !== right && board[p] === 0 && tryPlace(board, p, 1).ok)
    .sort((a, b) => a - b)
    .map(named);
  if (others.length > 0)
    out.push(
      others.length <= 2
        ? `${orText(others)}에 두면 흑이 잡혀요.`
        : `${others.join("·")} 가운데 어디에 두어도 흑이 잡혀요.`,
    );
  return out;
}

// ── 수상전 ──────────────────────────────────────────────

type Race = Extract<BadukPuzzle, { kind: "race" }>;
type RaceEyes = Race & { eyes: NonNullable<Race["eyes"]> };

/**
 * 수상전: 두 무리의 공배와 공동 공배, 정답이 백 무리에만 붙은 바깥 공배라는 것, 다른 자리에 두면 백이 먼저 흑 무리를 따낸다는 것
 * (widen-race.test.ts가 판마다 엔진으로 확인한다)
 */
function explainRace(puzzle: Race, first: boolean): string[] {
  const { board } = puzzleState(puzzle);
  const white = groupOf(board, targetOf(puzzle)).liberties.sort(
    (a, b) => a - b,
  );
  const black = groupOf(board, at(puzzle.mine)).liberties.sort((a, b) => a - b);
  const shared = black.filter((l) => white.includes(l));
  const right = solutionOf(puzzle);
  const move = named(right);
  const out: string[] = [];
  out.push(
    `흑 무리의 공배는 ${listNames(black)} ${libsText(black.length)}, △ 백 무리의 공배는 ${listNames(white)} ${copula(libsText(white.length))}.`,
  );
  if (shared.length > 0)
    out.push(
      `${topic(listNames(shared))} 두 무리가 함께 쓰는 공동 공배라, 메우면 흑 공배도 함께 줄어요.`,
    );
  out.push(
    first
      ? `${topic(move)} 백 무리에만 붙은 바깥 공배예요. 바깥 공배를 메우면 백 공배만 줄어 흑이 한 수 앞서요.`
      : `${topic(move)} 백 무리에만 붙은 바깥 공배라, 메우면 백 공배는 ${listNames(white.filter((l) => l !== right))}만 남아 흑이 먼저 따내요.`,
  );
  const others = puzzle.area
    .map(at)
    .filter((p) => p !== right && board[p] === 0 && tryPlace(board, p, 1).ok)
    .sort((a, b) => a - b)
    .map(named);
  if (others.length > 0)
    out.push(
      others.length <= 2
        ? `${orText(others)}에 두면 백이 먼저 흑 무리를 따내요.`
        : `${others.join("·")} 가운데 어디에 두어도 백이 먼저 흑 무리를 따내요.`,
    );
  return out;
}

/**
 * 수상전 응용(끝까지 두어 따내기): 처음 공배와 공동 공배, 첫 수 갈래(길목 막기·끊기·수 늘리기)의 까닭,
 * 그다음 바깥 공배부터 메워 백이 먼저 단수가 되고 공동 공배를 마지막에 메워 따낸다는 것.
 * 사실은 처음 판에서 센 값이고(`raceApplyFacts`), race-apply.test.ts가 모든 맞는 수순에서 다시 확인한다
 */
function explainRaceApply(puzzle: RaceApply, first: boolean): string[] {
  const f = raceApplyFacts(puzzle);
  const move = named(f.first);
  const shared = listNames(f.shared);
  const out: string[] = [
    `${puzzle.mine} 흑 무리의 공배는 ${listNames(f.black)} ${libsText(f.black.length)}, △ 백 무리의 공배는 ${listNames(f.white)} ${copula(libsText(f.white.length))}. 그 가운데 ${subj(shared)} 두 무리가 함께 쓰는 공동 공배예요.`,
  ];
  if (puzzle.playOut === "block")
    out.push(
      `${topic(move)} 백이 넓은 빈 곳으로 나갈 길목이에요. 백이 먼저 ${ro(move)} 나가면 흑이 잡을 수 없어, ${obj(move)} 먼저 막았어요.`,
    );
  else if (puzzle.playOut === "cut")
    out.push(
      `${topic(move)} △ 백 무리가 약한 백 돌 ${wa(listNames(f.weak))} 이어지는 곳이에요. 백이 먼저 이으면 백 공배가 ${places(f.white.length)}에서 ${ro(places(f.libsAfter))} 늘어 흑이 잡을 수 없어, ${move}에 먼저 두어 끊었어요.`,
    );
  else {
    out.push(
      `${topic(move)} 흑 무리를 약한 흑 돌 ${wa(listNames(f.weak))} 잇는 수 늘리기 자리예요. 이으면 흑 공배가 ${places(f.black.length)}에서 ${ro(places(f.libsAfter))} 늘어요. 백이 먼저 ${move}에 두면 흑이 잡혀요.`,
    );
  }
  for (const { late, early } of f.selfAtari)
    out.push(
      `${named(late)}에 먼저 두면 메운 흑 돌이 스스로 단수가 되어 백이 따낼 수 있어요. 그래서 ${named(early)}부터 메워요.`,
    );
  out.push(
    `그다음 백의 바깥 공배 ${obj(listNames(f.outside))} 메우자 백 무리가 먼저 단수가 됐어요. 공동 공배 ${topic(shared)} 마지막에 메워 백 ${obj(points(f.stones))} 따냈어요.`,
  );
  if (first)
    out.push(
      "바깥 공배가 남았을 때 공동 공배부터 메우면 흑 공배도 함께 줄어, 백이 먼저 흑 무리를 따내요.",
    );
  return out;
}

/**
 * 한 무리의 수를 이루는 것과 모두 더한 수: 「공동 공배 A9·D7, 눈 B7 한 칸, 모두 세 수」,
 * 「눈 C1·D1·C2·D2 네 칸(큰 눈이라 다섯 수), 모두 다섯 수」. 단원 글(study-lessons.ts)도 같은 꼴로 쓴다
 */
export function raceTallyWords(t: RaceTally, side: Stone): string {
  const own = side === 1 ? t.libs.black : t.libs.white;
  const enemy = side === 1 ? t.libs.white : t.libs.black;
  const total = side === 1 ? t.black : t.white;
  const parts: string[] = [];
  if (own.outside.length > 0) parts.push(`바깥 공배 ${listNames(own.outside)}`);
  // 유가무가: 상대에게만 눈이 있으면 공동 공배는 내 수가 아니다
  const sharedMine = !(enemy.eye.length > 0 && own.eye.length === 0);
  if (t.libs.shared.length > 0 && sharedMine)
    parts.push(`공동 공배 ${listNames(t.libs.shared)}`);
  if (own.eye.length > 0) {
    const eyeMoves = eyeLiberties(own, FULL_RULES) ?? 0;
    parts.push(
      own.eye.length > 3
        ? `눈 ${listNames(own.eye)} ${cells(own.eye.length)}(큰 눈이라 ${movesText(eyeMoves)})`
        : `눈 ${listNames(own.eye)} ${cells(own.eye.length)}`,
    );
  }
  if (parts.length === 0) {
    if (total !== 0) throw new Error("셀 것이 없는데 수가 있다");
    return "셀 공배가 없어 0수";
  }
  return `${parts.join(", ")}, 모두 ${movesText(total)}`;
}

/** 「흑은 공동 공배 A9·D7, 눈 B7 한 칸, 모두 세 수」 */
const tallyText = (t: RaceTally, side: Stone) =>
  `${side === 1 ? "흑은" : "백은"} ${raceTallyWords(t, side)}`;

/**
 * 유가무가·큰 눈(판단 문제): 흑이 먼저 둘 때 두 무리의 공배와 수, 그 개념으로 센 까닭, 누가 먼저 따내나, 그 개념을 모르고 세면 무엇이 달라지나.
 * 수는 race-eyes.ts `judgeByCount`가 센다. 이 판단이 엔진 읽기와 같은지는 bench race-eyes.strength.ts가 본다
 */
function explainRaceEyes(puzzle: RaceEyes): string[] {
  const { board } = puzzleState(puzzle);
  const prob = raceProblem(puzzle);
  const { concept } = puzzle.eyes;
  const j = judgeByCount(board, prob);
  const naive = judgeByCount(
    board,
    prob,
    concept === "yugamuga"
      ? { ...FULL_RULES, yugamuga: false }
      : { ...FULL_RULES, bigEye: false },
  );
  const eyeSide = j.libs.black.eye.length > 0 ? 1 : 2;
  const eyeName = eyeSide === 1 ? "흑" : "백";
  const otherName = eyeSide === 1 ? "백" : "흑";
  const eyeCells = eyeSide === 1 ? j.libs.black.eye : j.libs.white.eye;
  // 첫 줄은 두 무리의 수와 누가 먼저 따내나(자리를 짚으니 묶음 안에서 겹치지 않는다)
  const winner =
    j.winner === 1
      ? "흑 차례이고 흑 수가 백 수보다 적지 않아 흑이 먼저 따내요."
      : "흑이 먼저 두어도 흑 수가 백 수보다 적어 백이 먼저 따내요.";
  const out = [
    `${copula(tallyText(j, 1))}. ${copula(tallyText(j, 2))}. ${winner}`,
  ];
  if (concept === "yugamuga")
    out.push(
      `${eyeName}에만 눈 ${subj(listNames(eyeCells))} 있어 공동 공배 ${topic(listNames(j.libs.shared))} ${eyeName} 수로만 세요.`,
    );
  else
    out.push(
      `${eyeName}의 눈 ${topic(listNames(eyeCells))} 네모 모양 네 칸이라 칸 수보다 많은 다섯 수예요.`,
    );
  const naiveCount = (s: Stone) => (s === 1 ? naive.black : naive.white);
  const misjudged =
    naive.winner !== j.winner
      ? ` 그러면 ${subj(naive.winner === 1 ? "흑" : "백")} 먼저 따낸다고 잘못 보게 돼요.`
      : "";
  out.push(
    concept === "yugamuga"
      ? `유가무가를 모르고 공동 공배 ${obj(listNames(j.libs.shared))} ${otherName} 수에도 세면 ${otherName} 수를 ${ro(movesText(naiveCount(eyeSide === 1 ? 2 : 1)))} 세게 돼요.${misjudged}`
      : `큰 눈을 모르고 ${eyeName}의 네 칸 눈 ${obj(listNames(eyeCells))} 칸 수대로 세면 ${eyeName} 수를 ${ro(movesText(naiveCount(eyeSide)))} 세게 돼요.${misjudged}`,
  );
  return out;
}

// ── 패로 버티기 ──────────────────────────────────────────

function koFightConcept(puzzle: KoFight): string[] {
  const start = puzzleState(puzzle).board;
  const size = groupOf(start, targetOf(puzzle)).stones.length;
  const ko = puzzle.ko;
  if (puzzle.mode === "threat")
    return [
      `${topic(puzzle.solution)} 팻감이에요. 백 ${subj(points(size))} 단수가 되어, 백이 받지 않으면 따내요.`,
      `백이 ${puzzle.reply ?? ""}에 받아 판 모양이 달라졌어요. 그래서 ${ko}에 되따낼 수 있어요.`,
      "이제 백이 다시 따내려면 백도 먼저 팻감을 써야 해요.",
    ];
  const threat = puzzle.setup[puzzle.setup.length - 1] ?? "";
  const loss = koLossOf(puzzle);
  if (puzzle.mode === "connect")
    return [
      `백 ${topic(threat)} 팻감이에요. 흑 ${subj(points(size))} 단수가 됐어요.`,
      `패를 지면 흑 ${obj(points(loss))} 잃어요. 패에 걸린 한 점과, 백이 되따내면 함께 단수가 되어 살릴 수 없는 ${obj(points(loss - 1))} 더한 거예요.`,
      `노리는 돌(${points(size)})이 패를 지면 잃는 돌(${points(loss)})보다 적어요. 그래서 ${ko}에 이어 패를 끝내고, 노린 돌은 내줘요.`,
    ];
  return [
    `백 ${topic(threat)} 팻감이에요. 흑 ${subj(points(size))} 단수가 됐어요.`,
    `${puzzle.solution}에 두어 받았어요. 노리는 돌(${points(size)})이 패를 지면 잃는 돌(${points(loss)})보다 많아 받는 쪽이 나아요.`,
    `받았으니 백은 ${ko}에 되따낼 수 있어요. 그러면 이번엔 흑이 팻감을 쓸 차례예요.`,
  ];
}

/** 패로 버티기 뒤 문제: 이 판의 돌 수와 자리만 */
function koFightFacts(puzzle: KoFight): string[] {
  const start = puzzleState(puzzle).board;
  const target = targetOf(puzzle);
  const size = groupOf(start, target).stones.length;
  const ko = puzzle.ko;
  if (puzzle.mode === "threat") {
    const hit = tryPlace(start, solutionOf(puzzle), 1);
    const lib = hit.ok ? groupOf(hit.board, target).liberties[0] : undefined;
    return [
      lib === undefined
        ? `${puzzle.solution}에 두면 백 ${subj(points(size))} 단수가 돼요.`
        : `${puzzle.solution}에 두면 백 ${subj(points(size))} 단수가 되어, 받지 않으면 흑이 ${named(lib)}에 두어 따내요.`,
      `백이 ${puzzle.reply ?? ""}에 받은 사이 ${ko}에 되따냈어요.`,
    ];
  }
  const threat = puzzle.setup[puzzle.setup.length - 1] ?? "";
  const loss = koLossOf(puzzle);
  if (puzzle.mode === "connect")
    return [
      `백 ${threat}의 팻감이 노리는 흑 돌은 ${points(size)}, 패를 지면 잃는 흑 돌은 ${copula(points(loss))}.`,
      `패 자리 ${ko}에 이어 패를 끝내고, ${obj(points(loss))} 지키는 대신 ${topic(points(size))} 내줘요.`,
    ];
  return [
    `백 ${threat}의 팻감에 흑 ${subj(points(size))} 단수가 됐어요.`,
    `${puzzle.solution}에 두어 받아, 패를 지면 잃는 ${points(loss)}보다 많은 ${obj(points(size))} 살렸어요.`,
  ];
}

// ── 끝내기 ──────────────────────────────────────────────

/** 끝내기 한 곳에 백이 먼저 둘 때 가장 좋은 첫 수 */
function whiteSpotMove(board: Board, spot: readonly number[]): number | null {
  const move = solveEndgame(board, spot, 2).best.find((m) => m !== null);
  return move ?? null;
}

/**
 * `mover`가 `move`에 두어 단수를 만든 것이 선수인가. 단수만으로는 모자라고 두 가지를 더 본다(2026-12-31, 단수만 보던 이름표가 틀렸다):
 * - 상대가 받은 뒤 이번에는 `mover`의 돌이 단수라 이어야 하면, 차례가 다시 상대에게 가니 선수가 아니다
 * - 받지 않을 때 더 잃는 점수가 남은 가장 큰 곳(`rest`점)보다 크지 않으면, 상대는 받지 않고 그곳에 둘 수 있으니 선수가 아니다
 *
 * 이것은 화면이 멈추지 않게 그 곳 안에서만 읽는 어림이다. 따낸 돌이 다시 단수가 되어 이어야 하는 곳은, 받지 않아도 손해가 없는데
 * 선수라고 답할 수 있다. 그래서 문제마다 둔 뒤의 판을 읽은 답(endgame-sente-suite.ts)과 같은지 기록으로 보고, 다른 판은 싣지 않는다
 */
export function isSente(
  board: Board,
  spot: readonly number[],
  move: number,
  mover: Stone,
  rest: number,
): boolean {
  const [reply] = newAtari(board, move, mover).replies;
  const one = tryPlace(board, move, mover);
  if (reply === undefined || !one.ok) return false;
  const enemy: Stone = mover === 1 ? 2 : 1;
  if (newAtari(one.board, reply, enemy).stones > 0) return false;
  // 그 곳(과 단수를 잇거나 따내는 자리) 안에서만 읽는다. 잡힌 돌 자리에 되놓는 수까지는 보지 않는다
  const reader = endgameReader(board, spot);
  const answered = reader.choose(one.board, enemy).score;
  const ignored = reader.choose(one.board, mover).score;
  return Math.abs(answered - ignored) > rest;
}

/** `i`번 곳을 뺀 남은 곳 가운데 가장 큰 크기 */
export const largestElse = (sizes: readonly number[], i: number) =>
  Math.max(...sizes.filter((_, j) => j !== i));

/** 끝내기 곳마다 그림 이름·흑이 둘 자리·크기·흑의 선수인지·백의 선수인지 */
export function endgameSpots(puzzle: Endgame) {
  const { board } = puzzleState(puzzle);
  const sizes = spotSizesOf(puzzle);
  return spotsOf(puzzle).map((spot, i) => {
    const rest = largestElse(sizes, i);
    const move = spotMoveOf(board, spot);
    const white = whiteSpotMove(board, spot);
    const mine = newAtari(board, move, 1);
    const theirs =
      white === null
        ? { stones: 0, at: [], replies: [] }
        : newAtari(board, white, 2);
    return {
      label: SPOT_LABELS[i] as string,
      spot,
      move,
      size: sizes[i] as number,
      /** 흑이 두면 백이 받아야 하고, 받은 뒤 다시 흑 차례다(흑의 선수) */
      blackSente: isSente(board, spot, move, 1, rest),
      /** 흑이 두면 새로 단수가 되는 백 돌 수와 백이 받는 자리 */
      mine,
      /** 백이 두면 흑이 받아야 하고, 받은 뒤 다시 백 차례다(백의 선수) */
      whiteSente: white !== null && isSente(board, spot, white, 2, rest),
      theirs,
    };
  });
}

/** 「A(E5)」 */
const spotName = (s: { label: string; move: number }) =>
  `${s.label}(${named(s.move)})`;

/** 끝내기 한 곳이 어떤 곳인지: 따내는 곳인지, 빈 점 몇 개가 이어진 곳인지. 자리는 앞 문장이 이미 알려 이름(A·B)으로만 부른다 */
function spotWhat(
  board: Board,
  s: { label: string; move: number; spot: readonly number[] },
): string {
  const black = tryPlace(board, s.move, 1);
  if (black.ok && black.captured.length > 0) {
    const taken = [...black.captured].sort((a, b) => a - b).map(named);
    // 백이 먼저 그 자리에 두면 단수인 돌을 이어 살린다(백이 고르는 수가 같은 자리일 때만 말한다)
    const saves = whiteSpotMove(board, s.spot) === s.move;
    return saves
      ? `${s.label}에 흑이 두면 단수인 ${taken.join("·")} 백 돌을 따내고, 백이 먼저 두면 그 돌을 이어 살려요.`
      : `${s.label}에 흑이 두면 단수인 ${taken.join("·")} 백 돌을 따내요.`;
  }
  // 백이 먼저 그 자리에 두면 따내는, 단수인 흑 돌
  const white = tryPlace(board, s.move, 2);
  if (
    white.ok &&
    white.captured.length > 0 &&
    whiteSpotMove(board, s.spot) === s.move
  ) {
    const saved = [...white.captured].sort((a, b) => a - b).map(named);
    return `${s.label}에 흑이 두면 단수인 ${saved.join("·")} 흑 돌을 이어 살리고, 백이 먼저 두면 그 돌을 따내요.`;
  }
  // 바로 따내지는 못해도 돌이 걸려 있으면 어느 돌이 왜 잡히는지 말한다
  const held = stakeOf(board, s.spot);
  if (held)
    return `${s.label}에 ${stakeText(held, caughtHow(board, s, held), sharedRest(board, s, held.kind === "잡는다" ? 2 : 1))}`;
  const empty = s.spot.filter((p) => board[p] === 0);
  if (empty.length === 1)
    return `${topic(s.label)} 흑 돌과 백 돌 사이에 낀 빈 점 하나예요.`;
  return `${topic(s.label)} ${empty.map(named).join("·")} 빈 점 ${empty.length}개가 이어진 곳이에요.`;
}

/** 끝내기 곳의 종류: 양선수, 흑의 선수, 백의 선수 자리, 후수 */
function spotKind(s: { blackSente: boolean; whiteSente: boolean }): string {
  if (s.blackSente && s.whiteSente) return "양선수";
  if (s.blackSente) return "흑의 선수";
  if (s.whiteSente) return "백의 선수 자리";
  return "후수";
}

/** 네 곳을 종류별로 묶어 부른다: 「백의 선수 자리는 2점짜리 D(E2)이고, 후수는 A(B7) 6점, B(A6) 2점, C(G5) 8점이에요.」 */
function kindsText(spots: ReturnType<typeof endgameSpots>): string {
  const groups = ["양선수", "흑의 선수", "백의 선수 자리", "후수"].flatMap(
    (kind) => {
      const own = spots.filter((s) => spotKind(s) === kind);
      const names = own.map((s) =>
        own.length === 1
          ? `${s.size}점짜리 ${spotName(s)}`
          : `${spotName(s)} ${s.size}점`,
      );
      return names.length > 0 ? [`${topic(kind)} ${names.join(", ")}`] : [];
    },
  );
  return `${copula(groups.join("이고, "))}.`;
}

/**
 * 네 곳 끝내기: 정답 대신 다른 곳부터 둘 때 몇 점 손해인지(자료의 `losses`). 판 전체를 끝까지 읽은 기록
 * (endgame-checked.json `whole`)과 같은지 시험이 본다(3번은 판 전체를 읽지 못해 확정한 값과 견준다). 손해가 같은 곳은 묶는다
 */
export function fourLosses(
  puzzle: Endgame,
): { labels: string[]; loss: number }[] {
  const out = new Map<number, string[]>();
  spotsOf(puzzle).forEach((spot, i) => {
    if (spot.includes(solutionOf(puzzle))) return;
    const loss = puzzle.losses?.[i];
    if (loss === undefined) throw new Error(`${puzzle.id}: 손해가 없다`);
    out.set(loss, [...(out.get(loss) ?? []), SPOT_LABELS[i] as string]);
  });
  return [...out]
    .sort(([a], [b]) => a - b)
    .map(([loss, labels]) => ({ labels, loss }));
}

/**
 * 네 곳 끝내기: 양선수 → 흑의 선수 → 큰 후수 차례로 고른 첫 수, 곳마다 크기와 종류, 큰 곳의 크기의 까닭, 단수가 되는데 선수가
 * 아닌 까닭, 다른 곳부터 둘 때의 손해. 고른 판은 엔진 정답이 이 차례와 같다(endgame-four.test.ts)
 */
function fourLines(puzzle: Endgame, first: boolean): string[] {
  const spots = endgameSpots(puzzle);
  const right = solutionOf(puzzle);
  const mine = spots.find((s) => s.spot.includes(right));
  if (!mine) return [];
  // 선수(양선수)면 백의 가장 좋은 수는 단수가 된 돌을 잇는 자리다(endgame-four.test.ts)
  const reply = mine.mine.replies.map(named).join("·");
  const kind = spotKind(mine);
  // 더 큰 후수가 있으면, 크기가 작아도 선수부터인 것을 그 곳을 들어 말한다
  const bigger = spots.filter((s) => s.size > mine.size);
  const next =
    bigger.length > 0
      ? `더 큰 ${bigger.map((s) => `${s.label}(${s.size}점)`).join("·")}에는 그다음에 둬요.`
      : "";
  // 어디부터 두는지와 그 까닭을 먼저 말한다
  const out = [
    (kind === "양선수"
      ? `양선수인 ${spotName(mine)}부터 둬요. 흑이 두면 백이 ${reply}에 받아야 해서 다시 흑 차례예요. 미루면 거꾸로 백이 먼저 둬 흑이 받아야 해요. ${next}`
      : kind === "흑의 선수"
        ? `흑의 선수인 ${spotName(mine)}부터 둬요. 흑이 두면 백이 ${reply}에 받아야 해서 다시 흑 차례예요. ${next}`
        : `선수가 없어 가장 큰 ${spotName(mine)}부터 둬요.`
    ).trim(),
  ];
  if (first)
    out.push(
      "곳마다 두 가지를 봐요. 몇 점짜리인지, 그리고 두면 상대가 꼭 받아야 하는지(선수)예요. 단수가 되면 그다음까지 봐요.",
    );
  out.push(kindsText(spots));
  // 넉 점 이상인 곳은 어디가 바뀌는지, 단수가 되는데 선수가 아닌 곳은 왜 아닌지 말한다
  const { board } = puzzleState(puzzle);
  for (const s of spots)
    if (s.size >= 4) {
      const caught = takenBy(board, s.spot, 1).map(named).join("·");
      const start = caught
        ? `${topic(s.label)} 흑이 먼저 두면 백 ${subj(caught)} 잡혀요. 누가`
        : `${topic(s.label)} 누가`;
      const turned = turnedPoints(board, s.spot);
      out.push(
        `${start} 먼저 두느냐에 따라 ${copula(`${turned.map(named).join("·")} ${COUNT[turned.length]} 자리의 주인이 바뀌어 ${s.size}점`)}.`,
      );
    }
  for (const s of spots)
    for (const mover of [1, 2] as const) {
      if (mover === 1 ? s.blackSente : s.whiteSente) continue;
      const rest = Math.max(...spots.flatMap((x) => (x === s ? [] : x.size)));
      const why = falseSente(board, s.spot, mover, rest);
      // 그 곳의 가장 좋은 수가 아닌데 단수가 되는 수는, 선수가 없는 판에서 「못 살림」일 때만 말한다
      const best = (mover === 1 ? s.mine : s.theirs).stones > 0;
      const aside = why?.why.kind === "못 살림" && spotKind(mine) === "후수";
      if (why && (best || aside))
        out.push(
          falseSenteText(
            s.label,
            why,
            spots.filter((x) => x !== s),
          ),
        );
    }
  out.push(
    `${fourLosses(puzzle)
      .map(({ labels, loss }) => {
        const from = spots.filter((s) => labels.includes(s.label));
        return `${either(from.map(spotName))}부터 두면 ${loss}점`;
      })
      .join(", ")} 손해예요.`,
  );
  return out;
}

/**
 * 네 곳의 역끝내기: 백의 선수 자리(rev)와 크기 차례로 놓은 후수 셋, 두 순서에서 흑이 먼저 두는 두 곳의 크기 합,
 * 정답이 아닌 곳마다 거기부터 둘 때 모자라는 점수. 점수는 크기와 선수로 센 값(endgame-count.ts)이고, 판마다 엔진으로 끝까지 읽은
 * 값과 같은지는 기록(four-reverse-checked.json)과 four-reverse.test.ts가 본다. 끝까지 읽기는 한 판에 몇 초라 화면에서 하지 않는다
 */
export function fourReverseStory(puzzle: Endgame) {
  const spots = endgameSpots(puzzle);
  const rev = spots.find((s) => s.whiteSente && !s.blackSente);
  const [big, second, third] = spots
    .filter((s) => s !== rev)
    .sort((a, b) => b.size - a.size);
  const values = firstValues(spots);
  const top = Math.max(...values);
  const best = spots[values.indexOf(top)];
  if (!rev || !big || !second || !third || !best)
    throw new Error(`${puzzle.id}: 백의 선수 자리 하나와 후수 셋이 아니다`);
  return {
    spots,
    rev,
    big,
    second,
    third,
    best,
    revSum: rev.size + second.size,
    bigSum: big.size + third.size,
    // 셈 값은 점수 차 차이의 두 배다(endgame-count.ts)
    short: spots.flatMap((s, i) =>
      s === best
        ? []
        : [{ label: s.label, points: (top - (values[i] as number)) / 2 }],
    ),
  };
}

/** 한 곳에 `first`가 먼저 두어 두 편이 그 곳을 끝까지 가장 좋게 둔 판 */
const spotEnd = (board: Board, spot: readonly number[], first: Stone): Board =>
  endgameReader(board, spot).line(board, first).end;

/** 그때 잡히는 상대 돌 */
function takenBy(
  board: Board,
  spot: readonly number[],
  first: Stone,
): number[] {
  const end = spotEnd(board, spot, first);
  return board.flatMap((c, p) => (c && c !== first && end[p] !== c ? [p] : []));
}

/** 「흑 점수는 2점 늘고, 백 점수는 1점 줄어요」처럼 점수 변화를 글로. `joined`면 「…줄어」로 뒷말에 잇는다 */
export function gainText(
  g: { black: number; white: number },
  joined = false,
): string {
  const verb = (n: number, last: boolean) =>
    `${n > 0 ? "늘" : "줄"}${last ? (joined ? "어" : "어요") : "고"}`;
  const parts = [
    ["흑", g.black],
    ["백", g.white],
  ].filter(([, n]) => n !== 0) as [string, number][];
  if (parts.length === 0) return `두 편 점수가 그대로${joined ? "라" : "예요"}`;
  const particle = parts.length === 1 ? "가" : "는";
  return parts
    .map(
      ([who, n], k) =>
        `${who} 점수${particle} ${Math.abs(n)}점 ${verb(n, k === parts.length - 1)}`,
    )
    .join(", ");
}

/** 한 곳을 흑·백이 먼저 둘 때의 점수 변화와, 둘을 더한 크기 셈(「1 + 5 = 6」) */
function sizeParts(board: Board, spot: readonly number[]) {
  const black = endgameGain(board, spot, 1);
  const white = endgameGain(board, spot, 2);
  /** 흑이 먼저 두면 흑이 이득 보는 만큼, 백이 먼저 두면 흑이 손해 보는 만큼 */
  const up = black.black - black.white;
  const down = white.white - white.black;
  return {
    black,
    white,
    up,
    down,
    sum: `${up} + ${down} = ${up + down}`,
  };
}

/**
 * 끝내기 한 곳의 크기가 어디서 나오는지. 흑이 지는 판에서는 「점수 차가 늘어요」가 거꾸로 읽혀, 흑의 이득과 손해로 말한다:
 * 「흑이 F9에 두면 흑 점수가 1점 늘어 흑이 1점 이득이에요. 백이 먼저 두면 …흑이 5점 손해예요. 1 + 5 = 6점이에요.」
 * `small`을 주면 작은 곳의 셈을 끝에 잇는다: 「… A는 1 + 5 = 6점, B는 3 + 1 = 4점이에요.」
 */
function sizeFrom(
  board: Board,
  s: { label: string; move: number; spot: readonly number[] },
  small?: { label: string; spot: readonly number[] },
): string {
  const { black, white, up, down, sum } = sizeParts(board, s.spot);
  const end = small
    ? `${topic(s.label)} ${sum}점, ${topic(small.label)} ${sizeParts(board, small.spot).sum}점`
    : `${sum}점`;
  return `흑이 ${named(s.move)}에 두면 ${gainText(black, true)} 흑이 ${up}점 이득이에요. 백이 먼저 두면 ${gainText(white, true)} 흑이 ${down}점 손해예요. ${copula(end)}.`;
}

/**
 * 누가 먼저 두느냐에 따라 주인이 바뀌는 자리. 흑 것과 백 것 사이로 바뀌는 자리마다 점수 차가 2점 달라진다. 누구 것도 아닌 점으로
 * 남는 자리는 1점만 달라지는데, 「역끝내기냐 큰 후수냐」에는 그런 자리가 없다(endgame-compare.test.ts가 두 배가 크기인지 본다)
 */
export function turnedPoints(board: Board, spot: readonly number[]): number[] {
  const [mine, theirs] = ([1, 2] as const).map((first) =>
    areaOwners(spotEnd(board, spot, first)),
  );
  return board.flatMap((_, p) => (mine?.[p] !== theirs?.[p] ? [p] : []));
}

/** 흑이 먼저 두면 잡거나 살리는 돌. 돌이 걸리지 않은 곳이면 null */
export function stakeOf(
  board: Board,
  spot: readonly number[],
): { kind: "잡는다" | "산다"; stones: number[] } | null {
  const catches = takenBy(board, spot, 1);
  if (catches.length > 0) return { kind: "잡는다", stones: catches };
  const saves = takenBy(board, spot, 2);
  return saves.length > 0 ? { kind: "산다", stones: saves } : null;
}

type Stake = NonNullable<ReturnType<typeof stakeOf>>;

/**
 * 「흑이 먼저 두면 백 D3·D2 두 점을 잡고, 백이 먼저 두면 그 두 점이 살아요.」 `how`(잡는 수순)가 있으면 잡는 편의 말 뒤에 잇는다:
 * 「흑이 먼저 두면 백 D3·D2 두 점을 잡아요. 백이 E2에 두면 흑이 E3에 … 두어 따내요. 백이 먼저 두면 그 두 점이 살아요.」
 * `rest`(돌이 산 뒤 두 편이 하나씩 두는 빈 점)가 있으면 산다는 말 뒤에 잇는다. 산 편만이 아니라 두 편 점수가 모두 느는 까닭이다
 */
function stakeText(
  held: Stake,
  how: string | null = null,
  rest: string | null = null,
): string {
  const count = points(held.stones.length);
  const stones = held.stones.map(named).join("·");
  if (held.kind === "잡는다") {
    const lives = `백이 먼저 두면 그 ${subj(count)} ${rest ? `살고, 남은 ${rest}에는 흑과 백이 하나씩 둬요.` : "살아요."}`;
    return how
      ? `흑이 먼저 두면 백 ${stones} ${obj(count)} 잡아요. ${how} ${lives}`
      : `흑이 먼저 두면 백 ${stones} ${obj(count)} 잡고, ${lives}`;
  }
  const caught = `백이 먼저 두면 그 ${subj(count)} 잡혀요.${how ? ` 그 뒤 ${how}` : ""}`;
  return rest
    ? `흑이 먼저 두면 흑 ${stones} ${subj(count)} 살아요. 남은 ${rest}에는 백과 흑이 하나씩 둬요. ${caught}`
    : `흑이 먼저 두면 흑 ${stones} ${subj(count)} 살고, ${caught}`;
}

/**
 * 걸린 돌의 주인 `owner`가 먼저 두어 살린 뒤, 그 곳에 남은 빈 점 둘에 두 편이 하나씩 두는지. 누가 어느 점에 먼저 두어도 다른 하나가
 * 상대 몫으로 남고, 따내는 돌이 없고, 그 곳을 끝까지 가장 좋게 둔 판과 점수가 같을 때만 그 두 점을 「D4·C3」로 돌려준다
 */
export function sharedRest(
  board: Board,
  s: { move: number; spot: readonly number[] },
  owner: Stone,
): string | null {
  const first = tryPlace(board, s.move, owner);
  if (!first.ok || first.captured.length > 0) return null;
  const rest = s.spot.filter((p) => first.board[p] === 0);
  const [a, b] = rest;
  if (rest.length !== 2 || a === undefined || b === undefined) return null;
  const score = (end: Board) =>
    areaOwners(end).reduce<number>(
      (sum, c) => sum + (c === 1 ? 1 : c === 2 ? -1 : 0),
      0,
    );
  const best = score(spotEnd(board, s.spot, owner));
  const split = ([1, 2] as const).every((mover) =>
    [
      [a, b],
      [b, a],
    ].every(([at, left]) => {
      const one = tryPlace(first.board, at as number, mover);
      if (!one.ok || one.captured.length > 0) return false;
      const two = tryPlace(one.board, left as number, mover === 1 ? 2 : 1);
      return two.ok && two.captured.length === 0 && score(two.board) === best;
    }),
  );
  return split ? rest.map(named).join("·") : null;
}

/**
 * 두어도 바로 따내지 못하는 돌을 왜 잡는지: 걸린 돌의 활로 어디에 이어도 다음 수에 모두 따낸다. 활로마다 따내는 자리를 부른다:
 * 「백이 E2에 두면 흑이 E3에, 백이 E3에 두면 흑이 E2에 두어 따내요.」 활로가 하나뿐이면 「흑이 J1에 이으면 백이
 * G1에 두어 세 점을 따내요.」 한 수에 모두 따내지 못하는 갈래가 있으면 null
 */
function caughtHow(
  board: Board,
  s: { move: number },
  held: Stake,
): string | null {
  const [catcher, owner]: [Stone, Stone] =
    held.kind === "잡는다" ? [1, 2] : [2, 1];
  const names = { 1: "흑", 2: "백" } as const;
  const takesAll = (b: Board, at: number) => {
    const placed = tryPlace(b, at, catcher);
    return placed.ok && held.stones.every((q) => placed.captured.includes(q));
  };
  const first = tryPlace(board, s.move, catcher);
  if (!first.ok || first.captured.length > 0) return null;
  const exits = [
    ...new Set(held.stones.flatMap((q) => groupOf(first.board, q).liberties)),
  ].sort((a, b) => a - b);
  const ways: string[] = [];
  for (const at of exits) {
    const run = tryPlace(first.board, at, owner);
    if (!run.ok) continue;
    // 활로가 하나뿐이면 이은 뒤에 새로 생긴 활로에서 따낸다
    const take = [
      ...new Set(held.stones.flatMap((q) => groupOf(run.board, q).liberties)),
    ].find((to) => takesAll(run.board, to));
    if (take === undefined) return null;
    if (exits.length === 1) {
      const last = tryPlace(run.board, take, catcher);
      const taken = last.ok ? last.captured.length : 0;
      return `${subj(names[owner])} ${named(at)}에 이으면 ${subj(names[catcher])} ${named(take)}에 두어 ${obj(points(taken))} 따내요.`;
    }
    ways.push(
      `${subj(names[owner])} ${named(at)}에 두면 ${subj(names[catcher])} ${named(take)}에`,
    );
  }
  return ways.length > 0 ? `${ways.join(", ")} 두어 따내요.` : null;
}

/**
 * `mover`(보통 백)가 두면 상대 돌이 단수가 되는데도 선수가 아닌 자리와 그 까닭. 그런 자리가 없으면 null. 백이 둘 때로 적으면:
 * - 되단수: `reply`에 받으면 이번에는 백 돌 `danger`가 단수라 백이 `again`에 이어야 한다
 * - 작은 위협: 받을 수 있지만, 받지 않아도 흑이 많아야 `loss`점 손해다. 그보다 큰 곳이 남아 있을 때만 백의 선수가 아니다
 * - 못 살림: `reply`에 이어도 다시 단수라 그 돌은 살릴 수 없다
 */
export function falseSente(
  board: Board,
  spot: readonly number[],
  mover: Stone = 2,
  /** 남은 가장 큰 곳의 크기. 모르면 받은 뒤 더 둘 것이 없는 자리를 모두 선수로 본다 */
  rest = 0,
): {
  mover: Stone;
  move: number;
  stones: number[];
  reply: number;
  why:
    | { kind: "되단수"; again: number; danger: number[] }
    | { kind: "작은 위협"; loss: number }
    | { kind: "못 살림" };
} | null {
  /** `by`가 `at`에 둔 판. 둘 수 없으면 null */
  const after = (from: Board, at: number, by: Stone) => {
    const placed = tryPlace(from, at, by);
    return placed.ok ? placed.board : null;
  };
  /** `from`에서는 아니었는데 `to`에서 단수인 `side` 무리들 */
  const inAtari = (from: Board, to: Board, side: Stone) => {
    const seen = new Set<number>();
    return to.flatMap((c, p) => {
      if (c !== side || seen.has(p)) return [];
      const group = groupOf(to, p);
      for (const q of group.stones) seen.add(q);
      const known = from[p] === side && groupOf(from, p).liberties.length === 1;
      return group.liberties.length === 1 && !known ? [group] : [];
    });
  };
  const foe: Stone = mover === 1 ? 2 : 1;
  let hopeless: ReturnType<typeof falseSente> = null;
  for (const move of spot) {
    const one = after(board, move, mover);
    const group = one && inAtari(board, one, foe)[0];
    if (!one || !group) continue;
    const reply = group.liberties[0] as number;
    const stones = [...group.stones].sort((a, b) => a - b);
    const two = after(one, reply, foe);
    if (!two) continue;
    const found = { mover, move, stones, reply };
    if (groupOf(two, reply).liberties.length === 1) {
      hopeless ??= { ...found, why: { kind: "못 살림" } };
      continue;
    }
    const again = endgameReader(two, spot).choose(two, mover, false).best[0];
    const more = again !== null && again !== undefined;
    const danger = inAtari(one, two, mover).flatMap((g) => [...g.stones]);
    if (more && danger.length > 0) {
      danger.sort((a, b) => a - b);
      return { ...found, why: { kind: "되단수", again, danger } };
    }
    // 받고 상대가 이어 두었을 때와, 받지 않아 이쪽이 이어 두었을 때의 차이
    const loss = Math.abs(
      solveEndgame(two, spot, foe).score - solveEndgame(one, spot, mover).score,
    );
    // 상대가 받은 뒤 더 둘 것이 없으면 선수다. 다만 받지 않을 때의 손해가 남은 큰 곳보다 작으면 받지 않는다
    if (!more && loss >= rest) continue;
    return { ...found, why: { kind: "작은 위협", loss } };
  }
  return hopeless;
}

type FalseSente = NonNullable<ReturnType<typeof falseSente>>;

/**
 * 단수가 되는데도 선수가 아닌 까닭 한 줄(「역끝내기냐 큰 후수냐」·「네 곳 끝내기」 해설과 단원이 함께 쓴다).
 * `rest`는 그 판의 다른 곳들이다. 작은 위협은 더 큰 곳이 남아서 받지 않는 것이라 그 곳을 함께 말한다
 */
export function falseSenteText(
  label: string,
  f: FalseSente,
  rest: readonly { label: string; size: number }[],
): string {
  const names = (ps: readonly number[]) => ps.map(named).join("·");
  const [me, foe] = f.mover === 1 ? ["흑", "백"] : ["백", "흑"];
  const start = `${label}에서 ${subj(me)} ${named(f.move)}에 두면 ${foe} ${subj(names(f.stones))} 단수예요.`;
  const { why } = f;
  if (why.kind === "못 살림")
    return `${start} 하지만 ${subj(foe)} ${named(f.reply)}에 이어도 다시 단수라 그 돌은 살릴 수 없어요. ${me}의 선수가 아니에요.`;
  if (why.kind === "되단수")
    return `${start} 하지만 ${subj(foe)} ${named(f.reply)}에 받으면 이번에는 ${me} ${subj(names(why.danger))} 단수라 ${me}도 ${named(why.again)}에 이어야 해요. 다시 ${foe} 차례가 되니 ${me}의 선수가 아니에요.`;
  const bigger = rest.filter((s) => s.size > why.loss);
  if (bigger.length === 0)
    throw new Error(`${label}: ${subj(foe)} 받지 않고 둘 더 큰 곳이 없다`);
  return `${start} 하지만 받지 않아도 많아야 ${why.loss}점 손해라, ${topic(foe)} 더 큰 ${either(bigger.map((s) => `${s.label}(${s.size}점)`))}에 둬요. 이 판에서는 ${me}의 선수가 아니에요.`;
}

/** 곳마다의 까닭. 「못 살림」이 두 곳이면 까닭이 같으니 한 줄로 묶는다 */
function falseSenteLines(
  board: Board,
  spots: readonly { label: string; size: number; spot: number[] }[],
  rev: { label: string },
): string[] {
  const found = spots.flatMap((s) => {
    const why = s.label === rev.label ? null : falseSente(board, s.spot);
    return why ? [{ label: s.label, why }] : [];
  });
  const [a, b] = found;
  if (a && b && found.every((x) => x.why.why.kind === "못 살림"))
    return [
      `${a.label}에서 백이 ${named(a.why.move)}에, ${b.label}에서 백이 ${named(b.why.move)}에 두어도 흑 돌이 단수예요. 하지만 흑이 이어도 다시 단수라 그 돌은 살릴 수 없어요. 둘 다 백의 선수가 아니에요.`,
    ];
  return found.map((x) =>
    falseSenteText(
      x.label,
      x.why,
      spots.filter((s) => s.label !== x.label),
    ),
  );
}

/** 「E9·D8·E8·D7 네 자리라 8점」. 돌을 세는 「점」과 섞이지 않게 「자리」로 센다 */
export function sizeWhy(board: Board, spot: readonly number[]): string {
  const turned = turnedPoints(board, spot);
  return `${turned.map(named).join("·")} ${COUNT[turned.length]} 자리라 ${2 * turned.length}점`;
}

function fourReverseLines(puzzle: Endgame): string[] {
  const s = fourReverseStory(puzzle);
  const { rev, big, second, third, best } = s;
  // 가장 큰 후수는 한 편의 돌이 걸린 곳이다. 백 돌이 걸렸으면 흑이 먼저 두어 잡고, 흑 돌이 걸렸으면 흑이 먼저 두어 살린다
  // (four-reverse.test.ts가 두 편이 먼저 둔 끝 판을 모두 본다)
  const { board } = puzzleState(puzzle);
  const held = stakeOf(board, big.spot);
  if (!held) throw new Error(`${puzzle.id}: 가장 큰 후수에 걸린 돌이 없다`);
  const stake = stakeText(held);
  const reply = rev.theirs.replies.map(named).join("·");
  // 둘째와 셋째 후수의 크기가 같으면 어느 쪽이 둘째인지 가르지 않는다
  const same = second.size === third.size;
  const pair = both([second.label, third.label]);
  const blackTwo = (one: string, other: string) =>
    same
      ? `${one}에, 그리고 크기가 같은 ${pair} 가운데 한 곳에`
      : `${wa(one)} ${other}에`;
  const topSum = Math.max(s.revSum, s.bigSum);
  // 모든 곳의 크기 합은 정해져 있어, 흑이 먼저 두는 곳의 합이 작은 만큼 점수 차가 작아진다
  // 가장 큰 후수부터가 정답이 아니면 그 손해는 그곳의 셈에 바로 잇고, 나머지 곳만 따로 말한다
  const others = s.short.filter((x) => best === big || x.label !== big.label);
  const groups = [...new Set(others.map((x) => x.points))]
    .sort((a, b) => a - b)
    .map((n, i) => {
      const labels = others.filter((x) => x.points === n).map((x) => x.label);
      const [sum, side] =
        i === 0 && best === big ? ["합이 ", "흑이 "] : ["", ""];
      return `${labels.join("·")}부터 두면 ${sum}${topSum - n}점이라 ${side}${n}점 손해`;
    });
  const bigEnd =
    best === big
      ? "점이에요. "
      : `점이에요. 흑이 ${topSum - s.bigSum}점 손해예요. `;
  const turned = turnedPoints(board, big.spot);
  const ways = [
    { s: rev, from: "막을", sum: s.revSum },
    { s: big, from: "둘", sum: s.bigSum },
  ]
    .sort((a, b) => b.sum - a.sum)
    .map((w) => `${spotName(w.s)}부터 ${w.from} 때 ${w.sum}점`);
  return [
    `흑이 먼저 두는 두 곳의 크기를 더하면 ${ra(ways.join(", "))} ${best.label}부터 ${best === rev ? "막아요" : "둬요"}.`,
    kindsText(s.spots),
    // 걸린 돌만 말하면 돌 하나를 몇 점으로 읽게 된다. 크기는 돌과 빈 점을 합친, 주인이 바뀌는 자리에서 나온다
    `가장 큰 후수 ${topic(big.label)} 주인이 바뀌는 자리가 ${turned.map(named).join("·")} ${COUNT[turned.length]} 곳이라 2점씩 ${2 * turned.length}점이에요. ${stake}`,
    // 꼭 받아야 하는지 끝까지 읽지 못한 판이 있어(endgame-cut.test.ts `UNREAD`) 확인한 것만 말한다
    `백이 ${spotName(rev)}에 두면 흑 ${subj(points(rev.theirs.stones))} 단수가 되고, 흑이 ${reply}에 잇지 않으면 잡혀요.`,
    `역끝내기로 ${spotName(rev)}부터 막으면 백이 ${big.label}에 두니, 흑은 ${blackTwo(rev.label, second.label)} 먼저 둬 ${rev.size} + ${second.size} = ${s.revSum}점이에요.`,
    `${spotName(big)}부터 두면 백이 ${rev.label}에 두고 흑이 받은 뒤 백이 ${same ? `${pair} 가운데 한 곳` : second.label}에도 두니, 흑은 ${same ? `${wa(big.label)} 남은 한 곳에` : blackTwo(big.label, third.label)} 먼저 둬 ${big.size} + ${third.size} = ${s.bigSum}${bigEnd}${copula(groups.join(", "))}.`,
  ];
}

/** 새로 단수가 된 돌을 자리와 함께 부른다: 「F8 한 점」·「E1·F1·G1 세 점」 */
const hitStones = (hit: { at: readonly number[]; stones: number }) =>
  `${[...hit.at]
    .sort((a, b) => a - b)
    .map(named)
    .join("·")} ${points(hit.stones)}`;

/**
 * 선수 끝내기의 다른 곳이 크기가 같거나 더 큰데도 후수인 까닭: 「두 곳 모두 2점짜리지만, B(E3)는 두어도 단수가 되는
 * 백 돌이 없어 백이 받지 않아도 돼요. 그래서 후수예요.」 단수가 되는 돌이 있으면 까닭을 말하지 않는다. 단수가 아니어도 끊겨서 받아야 하는 수인지는 화면에서 읽기에 무거워, 그런 판을 싣지
 * 않는 것을 기록으로 본다(endgame-cut.test.ts 「해설이 후수라고 한 수는 …」)
 */
function goteText(
  mine: { size: number },
  other: {
    label: string;
    move: number;
    size: number;
    mine: { stones: number };
  },
): string {
  const name = topic(spotName(other));
  const size =
    mine.size < other.size
      ? `${name} ${other.size}점짜리라 더 크지만,`
      : `두 곳 모두 ${other.size}점짜리지만, ${name}`;
  return other.mine.stones === 0
    ? `${size} 두어도 단수가 되는 백 돌이 없어 백이 받지 않아도 돼요. 그래서 후수예요.`
    : `${size} 후수예요.`;
}

function endgameConcept(puzzle: Endgame): string[] {
  if (puzzle.mode === "compare") return compareLines(puzzle);
  if (puzzle.mode === "four") return fourLines(puzzle, true);
  if (puzzle.mode === "four-reverse") return fourReverseLines(puzzle);
  const spots = endgameSpots(puzzle);
  const reply = (r: number[]) => r.map(named).join("·");
  const right = solutionOf(puzzle);
  const mine = spots.find((s) => s.spot.includes(right)) ?? spots[0];
  if (!mine) return [];
  const rest = spots.filter((s) => s !== mine);
  const other = rest[0];
  if (!other) return [];
  const sol = `${mine.label}(${puzzle.solution})`;
  switch (puzzle.mode) {
    case "bigger":
      return [
        `${spots.map((s) => `${topic(s.label)} ${s.size}점짜리`).join(", ")} 후수 끝내기예요.`,
        `${obj(mine.label)} 점수로 세어 봐요. ${sizeFrom(puzzleState(puzzle).board, mine)}`,
        `큰 곳 ${sol}부터 둬요. 작은 ${other.label}부터 두면 백이 ${mine.label}에 먼저 둬요.`,
      ];
    case "sente": {
      return [
        `${sol}에 두면 백 ${subj(hitStones(mine.mine))} 단수가 돼요. 백이 받지 않으면 흑이 따내니 백이 받아야 해요. 그래서 선수예요.`,
        `${goteText(mine, other)} ${mine.label}부터 뒀으니 백이 받은 뒤 ${other.label}까지 흑이 뒀어요.`,
        `${other.label}부터 두면 차례가 백에게 넘어가고, 백이 ${mine.label}에 먼저 둬요.`,
      ];
    }
    case "reverse": {
      const line = playLine(puzzle, mine.move);
      const others = rest.map((s) => s.label).join("·");
      return [
        `${sol}에 백이 두면 흑 ${subj(points(mine.theirs.stones))} 단수가 되어, 흑은 ${reply(mine.theirs.replies)}에 이어 받아야 해요. 백의 선수 자리예요.`,
        `흑이 먼저 ${mine.label}에 막아도 잡힐 위험이 생기는 백 돌이 없어, 백이 받지 않아도 되는 후수예요. 그래도 백의 선수를 없애요. 이렇게 상대의 선수 자리를 먼저 막는 후수 끝내기가 역끝내기예요.`,
        `${others}부터 두면 백이 ${mine.label}에 선수로 두고, 흑이 ${reply(mine.theirs.replies)}에 받으면 다시 백 차례라 백이 남은 한 곳도 가져가요. ${mine.label}부터 막으면 백이 ${placeName(puzzle, line.white)}에 둔 뒤 흑이 ${placeName(puzzle, line.black)}까지 둬, 세 곳 가운데 두 곳을 흑이 가져요.`,
      ];
    }
    case "double": {
      const line = playLine(puzzle, mine.move);
      return [
        `${sol}에 흑이 두면 백 ${subj(points(mine.mine.stones))}, 백이 두면 흑 ${subj(points(mine.theirs.stones))} 단수가 돼요. 누가 두어도 상대가 꼭 받아야 하는 곳이라 양선수예요.`,
        `흑이 먼저 두면 백이 ${placeName(puzzle, line.white)}에 이어 받고, 다시 흑 차례라 ${placeName(puzzle, line.black)}도 흑이 둬, 세 곳 가운데 두 곳을 흑이 가져요.`,
        `다른 곳부터 두면 백이 ${mine.label}에 선수로 두고, 흑이 ${reply(mine.theirs.replies)}에 받으면 다시 백 차례라 백이 남은 한 곳도 가져가요.`,
      ];
    }
  }
}

/**
 * 글에 쓰는 자리 이름: 끝내기 곳이면 그림 이름을 붙여 「A(D9)」, 아니면(받는 자리 등) 좌표만.
 * 그림 이름 글자(A·B·C)와 좌표 글자(A4·C5)가 섞여 읽히지 않게 곳의 자리는 늘 이름을 붙인다
 */
export function placeName(puzzle: Endgame, coord: string): string {
  const at = pointAt(coord, PUZZLE_SIZE);
  const i = spotsOf(puzzle).findIndex((s) => s.includes(at));
  return i < 0 ? coord : `${SPOT_LABELS[i]}(${coord})`;
}

/** 흑이 `first`에 둔 뒤 백이 끝내기 곳 안에서 가장 좋게 받는 자리와, 그다음 흑이 두는 자리(문제 화면과 같은 읽기) */
export function playLine(
  puzzle: Endgame,
  first: number,
): { white: string; black: string } {
  const area = spotsOf(puzzle).flat();
  const start = puzzleState(puzzle).board;
  const one = tryPlace(start, first, 1);
  if (!one.ok) throw new Error(`${puzzle.id}: 첫 수를 둘 수 없다`);
  const w = solveEndgame(one.board, area, 2, false, [
    boardHash(start),
  ]).best.find((m) => m !== null);
  if (w === undefined || w === null)
    throw new Error(`${puzzle.id}: 백이 받지 않는다`);
  const two = tryPlace(one.board, w, 2);
  if (!two.ok) throw new Error(`${puzzle.id}: 백 수를 둘 수 없다`);
  const passed = [start, one.board].map(boardHash);
  const b = solveEndgame(two.board, area, 1, false, passed).best.find(
    (m) => m !== null,
  );
  if (b === undefined || b === null)
    throw new Error(`${puzzle.id}: 흑이 둘 곳이 없다`);
  return { white: named(w), black: named(b) };
}

type CompareStory = ReturnType<typeof readCompare>;
const compareCache = new Map<string, CompareStory>();

/**
 * 역끝내기냐 큰 후수냐: 역끝내기 곳(백의 선수 자리)·큰 후수·작은 후수와, 흑이 그곳부터 둘 때 먼저 두는 곳의 크기 합.
 * 곳 하나는 누가 먼저 두느냐에 따라 점수 차가 그 크기만큼 달라진다. 역끝내기부터 막으면 흑은 역끝내기 곳과 작은 후수에,
 * 큰 후수부터 두면 큰 후수에만 먼저 둔다. 세 곳의 크기 합은 정해져 있어 두 합의 차이가 두 순서의 점수 차 차이다.
 * 끝까지 읽은 점수 차와 같은지는 기록(endgame-checked.json)과 endgame-compare.test.ts가 본다. 끝까지 읽기는 몇 초씩 걸려
 * 화면에서 하지 않는다. 틀린 수 안내가 그릴 때마다 부르므로 문제마다 한 번만 센다
 */
export function compareStory(puzzle: Endgame): CompareStory {
  const known = compareCache.get(puzzle.id);
  if (known) return known;
  const story = readCompare(puzzle);
  compareCache.set(puzzle.id, story);
  return story;
}

function readCompare(puzzle: Endgame) {
  const spots = endgameSpots(puzzle);
  const rev = spots.find((s) => s.whiteSente && !s.blackSente);
  // 크기가 같으면 그림에서 앞선 곳을 큰 후수로 부른다(어느 쪽이든 셈은 같다)
  const gotes = spots.filter((s) => s !== rev).sort((a, b) => b.size - a.size);
  const [big, small] = gotes;
  if (!rev || !big || !small || gotes.some((g) => g.whiteSente || g.blackSente))
    throw new Error(`${puzzle.id}: 역끝내기 하나와 후수 둘이 아니다`);
  const total = rev.size + big.size + small.size;
  const values = firstValues(spots);
  // 셈 값은 흑이 먼저 둔 곳의 합에서 백이 먼저 둔 곳의 합을 뺀 것이다(endgame-count.ts)
  const sumOf = (s: (typeof spots)[number]) =>
    (total + (values[spots.indexOf(s)] as number)) / 2;
  const revSum = sumOf(rev);
  const bigSum = sumOf(big);
  return {
    rev,
    big,
    small,
    revSum,
    bigSum,
    smallSum: sumOf(small),
    /** 역끝내기부터 두는 것이 정답인가 */
    revWins: revSum > bigSum,
    /** 두 순서의 점수 차 차이(늘 양수) */
    gap: Math.abs(revSum - bigSum),
  };
}

/** 곳 이름 둘을 그림 차례로 「A·C」 */
const both = (labels: string[]) => [...labels].sort().join("·");

/**
 * 틀린 첫 수 `move` 뒤에 보이는 두 순서의 셈. 작은 후수부터 두었으면 그 합도. 어느 쪽이 큰지는 말하지 않아 스스로 견주게 한다.
 * 합은 곳마다 글자가 적힌 점에 둘 때의 것이다. 같은 곳의 다른 점에 두면 더 손해다
 */
export function compareSums(puzzle: Endgame, move: number): string {
  const { rev, big, small, revSum, bigSum, smallSum } = compareStory(puzzle);
  return [
    "글자가 적힌 점에 둔다고 치고 세어 봐요.",
    `역끝내기 ${rev.label}부터 막으면 흑이 ${rev.label}·${small.label}에 먼저 둬 ${rev.size} + ${small.size} = ${revSum}점이에요.`,
    `큰 후수 ${big.label}부터 두면 백이 ${rev.label}에 선수로 두고 ${small.label}에도 둬, 흑은 ${big.label}에만 먼저 둬 ${bigSum}점이에요.`,
    ...(small.spot.includes(move)
      ? [
          `${big.size === small.size ? "남은" : "작은"} 후수 ${small.label}부터 두면 흑은 ${small.label}에만 먼저 둬 ${smallSum}점이에요.`,
        ]
      : []),
    "어느 쪽이 큰지 견줘 봐요.",
  ].join(" ");
}

/** 정답부터 두 편이 끝까지 가장 좋게 둔 판의 점수 */
function compareEnd(puzzle: Endgame): { black: number; white: number } {
  const { line } = puzzle;
  if (!line) throw new Error(`${puzzle.id}: 수순이 없다`);
  let { board } = puzzleState(puzzle);
  line.forEach((at, i) => {
    if (at === "쉬기") return;
    const placed = tryPlace(
      board,
      pointAt(at, PUZZLE_SIZE),
      i % 2 === 0 ? 1 : 2,
    );
    if (!placed.ok) throw new Error(`${puzzle.id}: ${at}에 둘 수 없다`);
    board = placed.board;
  });
  return areaScore(board);
}

/** 「A나 B」, 「A, B나 C」 */
const either = (labels: string[]) => {
  const sorted = [...labels].sort();
  const last = sorted.pop() ?? "";
  return sorted.length > 0 ? `${na(sorted.join(", "))} ${last}` : last;
};

function compareLines(puzzle: Endgame): string[] {
  const { board } = puzzleState(puzzle);
  const c = compareStory(puzzle);
  const { rev, big, small, revSum, bigSum, smallSum } = c;
  const reply = rev.theirs.replies.map(named).join("·");
  const same = big.size === small.size;
  const spots = [rev, big, small].sort((a, b) => (a.label < b.label ? -1 : 1));
  const held = stakeOf(board, big.spot);
  if (!held) throw new Error(`${puzzle.id}: 큰 후수에 걸린 돌이 없다`);
  const stones = held.stones.map(named).join("·");
  // 정답이 아닌 곳부터 두면 합이 모자라는 만큼 점수 차가 준다. 모자라는 점수가 같은 곳은 묶어 말한다
  const top = Math.max(revSum, bigSum);
  const rest = [
    { label: c.revWins ? big.label : rev.label, sum: Math.min(revSum, bigSum) },
    { label: small.label, sum: smallSum },
  ];
  const end = compareEnd(puzzle);
  const lead = end.black - end.white;
  const result = (n: number) =>
    n > 0 ? `${n}점${lead > n ? "만" : ""} 앞서요` : `${-n}점 져요`;
  const others = [...new Set(rest.map((r) => r.sum))]
    .sort((a, b) => b - a)
    .map((sum) => {
      const labels = rest.filter((r) => r.sum === sum).map((r) => r.label);
      return `${either(labels)}부터 두면 ${result(lead - (top - sum))}.`;
    });
  const bigName = same
    ? either([spotName(big), spotName(small)])
    : spotName(big);
  // 결론과 두 합이 맨 앞이고, 크기와 선수의 까닭은 그 아래다. 휴대폰에서 판과 함께 보이게 여섯 항목까지만 둔다
  return [
    `${spotName(rev)}부터 막으면 ${rev.size} + ${small.size} = ${revSum}점, ${bigName}부터 두면 ${bigSum}점이에요. ${top}점이 더 커서 ${c.revWins ? `${spotName(rev)}부터 막았어요` : `${spotName(big)}부터 뒀어요`}. 끝까지 두면 흑이 ${lead > 0 ? `${lead}점 앞서요` : `${-lead}점 져요`}. ${others.join(" ")}`,
    `흑이 먼저 두는 곳의 크기를 더한 값이에요. ${rev.label}부터 막으면 백이 ${spotName(big)}에 두니 흑은 ${wa(rev.label)} ${spotName(small)}에 먼저 둬요. ${either(same ? [big.label, small.label] : [big.label])}부터 두면 백이 ${rev.label}에 두고 흑이 받은 뒤 백이 ${same ? "남은 후수" : small.label}에도 두니, 흑은 ${same ? "한 곳" : big.label}에만 먼저 둬요.`,
    `누가 먼저 두느냐에 따라 주인이 바뀌는 자리는 하나가 2점이에요. ${copula(spots.map((x) => `${topic(spotName(x))} ${sizeWhy(board, x.spot)}`).join(", "))}. ${
      held.kind === "잡는다"
        ? `${big.label}에 흑이 먼저 두면 백 ${obj(stones)} 잡고, 백이 먼저 두면 그 돌이 살아요.`
        : `${big.label}에 흑이 먼저 두면 흑 ${subj(stones)} 살고, 백이 먼저 두면 그 돌이 잡혀요.`
    }`,
    `${topic(rev.label)} 백의 선수 자리예요. 백이 두면 흑 ${subj(points(rev.theirs.stones))} 단수가 되어 흑은 ${reply}에 이어야 해요. 흑이 먼저 막으면 역끝내기예요.`,
    ...falseSenteLines(board, spots, rev),
  ];
}

/** 모든 곳에 걸린 돌 수가 같으면 그 수(「한 점」), 다르거나 돌이 걸리지 않은 곳이 있으면 빈 글 */
export function equalStakes(
  board: Board,
  spots: readonly (readonly number[])[],
): string {
  const held = new Set(
    spots.map((spot) => stakeOf(board, spot)?.stones.length ?? 0),
  );
  const [count = 0] = held;
  return held.size === 1 && count > 0 ? points(count) : "";
}

/**
 * 걸린 돌 수가 같은데 크기가 다른 까닭: 「잡히거나 살아나는 돌은 한 점씩으로 같지만, 누가 먼저 두느냐에 따라 주인이 바뀌는
 * 자리가 B는 J2·H2·J1 세 곳, A는 F7·E7 두 곳이에요. 자리 하나가 2점이라 B는 3 × 2 = 6점, A는 2 × 2 = 4점이에요.」
 * 걸린 돌 수가 다르거나, 주인이 바뀌는 자리 수의 두 배가 크기가 아닌 곳이 있으면 빈 글
 */
export function sameStakes(
  board: Board,
  mine: SizedSpot,
  other: SizedSpot,
): string {
  const held = equalStakes(board, [mine.spot, other.spot]);
  if (!held) return "";
  const [more, less] = [mine, other].map((s) => {
    const turned = turnedPoints(board, s.spot);
    // 걸린 돌부터 부른다
    const at = [
      ...turned.filter((p) => board[p] !== 0),
      ...turned.filter((p) => board[p] === 0),
    ];
    return {
      twice: at.length * 2 === s.size,
      text: `${topic(s.label)} ${at.map(named).join("·")} ${COUNT[at.length] ?? at.length} 곳`,
    };
  }) as [{ twice: boolean; text: string }, { twice: boolean; text: string }];
  if (!more.twice || !less.twice) return "";
  return `잡히거나 살아나는 돌은 ${held}씩으로 같지만, 누가 먼저 두느냐에 따라 주인이 바뀌는 자리가 ${more.text}, ${copula(less.text)}. 자리 하나가 2점이라 ${topic(mine.label)} ${mine.size / 2} × 2 = ${mine.size}점, ${topic(other.label)} ${other.size / 2} × 2 = ${other.size}점이에요.`;
}

type SizedSpot = {
  label: string;
  move: number;
  spot: readonly number[];
  size: number;
};

/**
 * 작은 곳에 빈 점이 여럿 이어져 눈으로 세기 어렵고, 흑의 이득이 모두 새로 흑 것이 된 자리에서 나오면 그 자리를 부른다:
 * 「A(D9)는 흑이 먼저 두면 D9·C9·D8 세 점이 흑 것이 되어 흑이 3점 이득이에요. …」 그 밖에는 빈 글이고, 셈만 큰 곳의 셈에 잇는다(`sizeFrom`)
 */
function smallerText(board: Board, s: SizedSpot): string {
  const { black, up, down, sum } = sizeParts(board, s.spot);
  const before = areaOwners(board);
  const won = areaOwners(spotEnd(board, s.spot, 1)).flatMap((who, p) =>
    who === 1 && before[p] !== 1 ? [p] : [],
  );
  const from = [...new Set([s.move, ...won])];
  if (
    s.spot.filter((p) => board[p] === 0).length < 2 ||
    black.white !== 0 ||
    from.length !== up ||
    won.length !== up
  )
    return "";
  return `${topic(spotName(s))} 흑이 먼저 두면 ${from.map(named).join("·")} ${subj(points(up))} 흑 것이 되어 흑이 ${up}점 이득이에요. 백이 먼저 두면 흑이 ${down}점 손해예요. ${sum}점이에요.`;
}

/** 끝내기 뒤 문제: 이 판의 크기·받는 자리·점수 차만 */
function endgameFacts(puzzle: Endgame): string[] {
  if (puzzle.mode === "compare") return compareLines(puzzle);
  if (puzzle.mode === "four") return fourLines(puzzle, false);
  if (puzzle.mode === "four-reverse") return fourReverseLines(puzzle);
  const { board } = puzzleState(puzzle);
  const spots = endgameSpots(puzzle);
  const right = solutionOf(puzzle);
  const mine = spots.find((s) => s.spot.includes(right)) ?? spots[0];
  if (!mine) return [];
  const rest = spots.filter((s) => s !== mine);
  const big = rest.reduce((a, b) => (b.size > a.size ? b : a), rest[0] ?? mine);
  const reply = (r: number[]) => r.map(named).join("·");
  switch (puzzle.mode) {
    case "bigger": {
      // 첫 문제처럼 두 곳의 크기를 먼저 말하고, 나머지는 그 까닭이다
      const why = sameStakes(board, mine, big) || smallerText(board, big);
      return [
        `${topic(spotName(mine))} ${mine.size}점, ${topic(spotName(big))} ${big.size}점짜리예요.`,
        spotWhat(board, mine),
        sizeFrom(board, mine, why ? undefined : big),
        ...(why ? [why] : []),
      ];
    }
    case "sente":
      return [
        `${spotName(mine)}에 두면 백 ${subj(hitStones(mine.mine))} 단수가 되어 백은 ${reply(mine.mine.replies)}에 이어야 해요.`,
        goteText(mine, big),
        `백이 받으면 흑 차례라 ${spotName(big)}까지 둬요.`,
      ];
    case "reverse": {
      const line = playLine(puzzle, mine.move);
      return [
        `백이 ${spotName(mine)}에 두면 흑 ${subj(points(mine.theirs.stones))} 단수가 되어 흑은 ${reply(mine.theirs.replies)}에 이어야 해요.`,
        `흑이 ${mine.label}에 먼저 막자 백은 ${placeName(puzzle, line.white)}에 두고 흑이 ${placeName(puzzle, line.black)}까지 둬, 세 곳 가운데 두 곳을 흑이 가졌어요.`,
      ];
    }
    case "double": {
      const line = playLine(puzzle, mine.move);
      return [
        `${spotName(mine)}에 흑이 두면 백 ${subj(points(mine.mine.stones))} 단수가 되어 백이 ${reply(mine.mine.replies)}에, 백이 두면 흑 ${subj(points(mine.theirs.stones))} 단수가 되어 흑이 ${reply(mine.theirs.replies)}에 이어야 해요.`,
        `흑이 먼저 두어 백이 ${placeName(puzzle, line.white)}에 받은 뒤 ${placeName(puzzle, line.black)}까지 둬, 세 곳 가운데 두 곳을 흑이 가졌어요.`,
      ];
    }
  }
}
