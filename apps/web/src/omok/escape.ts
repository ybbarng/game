/*
 * 「금지에서 빠져나오기(흑)」 문제(docs/60-curriculum-omok.md 3-3)의 빠져나오는 방법 가르기와 해설.
 * 출처(『Renju for Beginners』 2.3절 그림 7·8)가 든 방법 가운데 문제에 나오는 셋:
 * - take 노린 자리 먼저 차지: 백이 넷을 만들 자리에 흑이 먼저 둔다
 * - reshape 겹치기 꼴 바꾸기: 금지 자리에 두면 사가 생기게 해 3·3을 4·3으로, 4·4를 사 하나로 바꾸거나, 금지 자리를 흑의 다섯
 *   자리로 만든다(다섯을 만드는 수는 금지가 아니다)
 * - pseudo 거짓 금지: 금지 자리에 두면 생기는 셋 하나가 열린 넷이 될 수 없게 해 3·3을 거짓 금지로 바꾼다
 * 해설은 금지 자리의 금지 이름(3·3·4·4·장목)과 바뀐 꼴(`releaseAt`)에 맞게 말한다. 장목 자리는 흑 돌을 더해도 풀리지 않는다
 * (escape-explain.test.ts가 장면 고르기에서 찾은 장목·4·4 판으로 본다).
 * 넷째 방법(되살아나는 셋: 다른 곳에 셋을 만들어 백이 막는 사이 금지 자리가 풀려 막혀 있던 셋을 다시 쓴다)은 문제 판을 찾지 못해
 * 묶음 글로만 설명한다(docs/60 3-3).
 * 정답·오답은 증명 기록(escape-proof.json, bench)이 정하고, 해설은 그 판에서 엔진으로 다시 셀 수 있는 사실만 말한다
 * (study-escape.test.ts).
 */
import {
  type Cell,
  fivePoints,
  forbiddenReason,
  pointAt,
  pointName,
} from "@game/omok-engine";

import { obj, topic } from "@/lib/josa";

import type { OmokPuzzle } from "./puzzles";

export type EscapeWay = "take" | "reshape" | "pseudo";

export const ESCAPE_WAYS: readonly EscapeWay[] = ["take", "reshape", "pseudo"];

type Escape = Extract<OmokPuzzle, { kind: "escape" }>;

const placed = (board: readonly Cell[], at: number, stone: 1 | 2): Cell[] => {
  const next = [...board];
  next[at] = stone;
  return next;
};

/**
 * 흑 수 `r` 뒤 금지 자리 `x`가 풀렸을 때 그 자리에 흑이 두면 생기는 것. `x`가 아직 금지거나 `r` 앞에도 금지가 아니었으면 null.
 * - five: `x`가 흑의 다섯 자리가 됐다(다섯을 만드는 수는 금지가 아니다)
 * - four: `x`에 두면 새 사가 생긴다(3·3이던 자리는 4·3, 4·4이던 자리는 사 하나)
 * - none: `x`에 두어도 새 사는 생기지 않는다(3·3이던 자리는 셋 하나가 열린 셋이 아닌 거짓 금지)
 * 장목(돌이 여섯 이상 이어지는 자리)은 흑 돌을 더해도 줄이 짧아지지 않아, `x`가 다섯 자리가 될 때만 풀린다.
 */
export type Release = "five" | "four" | "none";

export function releaseAt(
  board: readonly Cell[],
  r: number,
  x: number,
): Release | null {
  if (x === r || board[x] !== 0 || board[r] !== 0) return null;
  if (forbiddenReason(board, x, 1, "renju") === null) return null;
  const after = placed(board, r, 1);
  if (forbiddenReason(after, x, 1, "renju") !== null) return null;
  const fives = fivePoints(after, 1, "renju");
  if (fives.includes(x)) return "five";
  // `r`가 다른 곳에 만든 사의 다섯 자리는 빼고, `x`에 두어 새로 생기는 다섯 자리만 센다
  const made = fivePoints(placed(after, x, 1), 1, "renju").filter(
    (q) => !fives.includes(q),
  );
  return made.length > 0 ? "four" : "none";
}

/**
 * 흑 수 `r`가 어떤 방법인가(정답과 상관없이 어느 판·어느 수에나 셀 수 있는 술어).
 * `aims`: 흑이 손을 빼면 백이 넷을 만들 자리들, `targets`: 그 넷의 다섯 자리 가운데 지금 흑에게 금지인 자리들
 * - take: `r`가 백이 넷을 만들 자리다
 * - reshape: 금지 자리 하나가 `r` 뒤 금지가 아니게 되고, 그 자리에 두면 흑 사나 다섯이 생긴다(`releaseAt`이 five·four)
 * - pseudo: 금지 자리 하나가 `r` 뒤 금지가 아니게 되고, 그 자리에 두어도 흑 사는 생기지 않는다(`releaseAt`이 none)
 */
export function escapeWaysOf(
  board: readonly Cell[],
  r: number,
  aims: readonly number[],
  targets: readonly number[],
): EscapeWay[] {
  const ways: EscapeWay[] = [];
  if (aims.includes(r)) ways.push("take");
  for (const x of targets) {
    const release = releaseAt(board, r, x);
    if (release === null) continue;
    const way: EscapeWay = release === "none" ? "pseudo" : "reshape";
    if (!ways.includes(way)) ways.push(way);
  }
  return ways;
}

/** 백이 노린 자리에 둔 판에서 금지 자리의 금지 이름(3·3·4·4·장목) */
export const targetReason = (puzzle: Escape, board: readonly Cell[]) =>
  forbiddenReason(
    placed(board, pointAt(puzzle.aim), 2),
    pointAt(puzzle.target),
    1,
    "renju",
  );

/** 해설 한 줄로 묶는 정답 갈래: 방법과, 꼴 바꾸기·거짓 금지면 금지 자리에 생기는 것 */
export interface AnswerGroup {
  way: EscapeWay;
  release?: Release;
  names: string[];
}

/** 정답들을 해설 줄마다 묶는다(노린 자리 차지 → 꼴 바꾸기(사, 다섯) → 거짓 금지 차례) */
export function answerGroups(
  puzzle: Escape,
  board: readonly Cell[],
): AnswerGroup[] {
  const target = pointAt(puzzle.target);
  const order: { way: EscapeWay; release?: Release }[] = [
    { way: "take" },
    { way: "reshape", release: "four" },
    { way: "reshape", release: "five" },
    { way: "pseudo", release: "none" },
  ];
  return order
    .map(({ way, release }) => ({
      way,
      ...(release ? { release } : {}),
      names: puzzle.answers.filter((name) => {
        const at = pointAt(name);
        if (way === "take") return at === pointAt(puzzle.aim);
        return releaseAt(board, at, target) === release;
      }),
    }))
    .filter((g) => g.names.length > 0);
}

/**
 * 금지 자리가 흑 돌을 더 놓아도 풀리지 않나(흑이 둘 수 있는 어느 자리에 두어도 그대로 금지). 장목 자리는 이어진
 * 흑 줄이 돌을 더해도 짧아지지 않아 그 자리가 다섯 자리가 될 때만 풀리므로, 그런 흑 수가 없는 판에서 이렇다
 */
export function targetStuck(puzzle: Escape, board: readonly Cell[]): boolean {
  const target = pointAt(puzzle.target);
  for (let r = 0; r < board.length; r++) {
    if (r === target || board[r] !== 0) continue;
    if (forbiddenReason(board, r, 1, "renju") !== null) continue;
    if (releaseAt(board, r, target) !== null) return false;
  }
  return true;
}

/** 문제의 정답들을 방법마다 묶는다(문제의 노린 자리·금지 자리로) */
export function answersByWay(
  puzzle: Escape,
  board: readonly Cell[],
): Record<EscapeWay, string[]> {
  const groups: Record<EscapeWay, string[]> = {
    take: [],
    reshape: [],
    pseudo: [],
  };
  for (const name of puzzle.answers)
    for (const way of escapeWaysOf(
      board,
      pointAt(name),
      [pointAt(puzzle.aim)],
      [pointAt(puzzle.target)],
    ))
      groups[way].push(name);
  return groups;
}

/** 수 세는 말(「네 번」) */
const COUNT = ["", "한", "두", "세", "네", "다섯", "여섯"];

/** 백이 두는 횟수를 세는 말. 목표·결과·해설 글이 증명한 수(`within`)를 이것으로 말한다 */
export const countWord = (n: number) => COUNT[n] ?? `${n}`;

type Trap = Escape["traps"][number];

/** 함정 수가 금지 자리를 어떻게 바꾸는가(「~지만」 앞). 금지 이름과 바뀐 꼴(`releaseAt`)로 가른다 */
function trapWayClause(
  puzzle: Escape,
  board: readonly Cell[],
  at: number,
  way: EscapeWay | undefined,
): string {
  if (way === "take") return "백이 사를 만들 자리를 차지하지만";
  const x = puzzle.target;
  const release = releaseAt(board, at, pointAt(x));
  const reason = targetReason(puzzle, board);
  if (release === "five") return `${topic(x)} 흑의 다섯 자리가 되지만`;
  if (reason === "3·3")
    return release === "four"
      ? `${x}의 꼴이 4·3으로 바뀌지만`
      : `${x}의 3·3이 거짓 금지로 바뀌지만`;
  if (reason === "4·4" && release === "four")
    return `${x}에 사가 하나만 생기게 바뀌지만`;
  return `${x}의 ${reason ?? ""} 금지가 풀리지만`;
}

/** 백이 함정 뒤 첫 수로 만드는 것(다섯 자리 수와 그 자리가 흑에게 금지인지로 가른다) */
function trapWhy(board: readonly Cell[], trap: Trap): string {
  const after = placed(
    placed(board, pointAt(trap.at), 1),
    pointAt(trap.white),
    2,
  );
  const fives = fivePoints(after, 2, "renju");
  const n = countWord(trap.within);
  const [x] = fives;
  if (fives.length >= 2)
    return "다섯 자리가 둘인 사가 생겨 한 번에 막을 수 없어요.";
  const from = `${trap.white}부터 세어`;
  if (x === undefined)
    return `흑이 어떻게 받아도 백은 ${from} 많아야 ${n} 번 두어 다섯을 만들어요.`;
  const reason = forbiddenReason(after, x, 1, "renju");
  if (reason !== null)
    return `새 사가 생기고 그 다섯 자리 ${topic(pointName(x))} 흑에게 ${reason} 금지라 막을 수 없어요.`;
  return `새 사가 생겨 흑은 ${obj(pointName(x))} 막아야 해요. 그 뒤에도 백은 ${from} 많아야 ${n} 번 두어 다섯을 만들어요.`;
}

/** 함정 해설 한 줄 */
export function trapLine(
  puzzle: Escape,
  board: readonly Cell[],
  rep: Trap,
): string {
  const names = puzzle.traps.map((t) => t.at);
  const [way] = escapeWaysOf(
    board,
    pointAt(rep.at),
    [pointAt(puzzle.aim)],
    [pointAt(puzzle.target)],
  );
  const lead =
    names.length === 1
      ? `${rep.at}도 빠져나오는 방법에 맞지만 져요.`
      : `${names.join("·")}도 빠져나오는 방법에 맞지만 져요. 예를 들어`;
  return `${lead} 흑이 ${rep.at}에 두면 ${trapWayClause(puzzle, board, pointAt(rep.at), way)}, 백이 ${rep.white}에 두면 ${trapWhy(board, rep)}`;
}

/** 틀렸을 때 글. 둔 수가 방법에 맞는 함정이면 백이 이기는 첫 수를 짚는다 */
export function escapeWrongText(puzzle: Escape, at: number | null): string {
  const trap = puzzle.traps.find((t) => at !== null && pointAt(t.at) === at);
  if (trap)
    return `빠져나오는 방법에 맞는 수지만, 백이 ${trap.white}에 두면 ${countWord(trap.within)} 번 안에 다섯을 만들어요.`;
  return `그 수를 두면 백이 ${countWord(puzzle.within)} 번 안에 다섯을 만들어요.`;
}

/** 해설. 판에서 엔진으로 다시 세는 사실과 증명 기록이 확인한 것만 말한다(study-escape.test.ts) */
export function explainEscape(
  puzzle: Escape,
  board: readonly Cell[],
): string[] {
  const x = puzzle.target;
  const reason = targetReason(puzzle, board);
  const n = countWord(puzzle.within);
  const lines = [
    `백이 바로 둘 수 있다면 ${puzzle.aim}에 두어 사를 만들어요. 그 사가 다섯이 되는 ${topic(x)} 흑에게 ${reason} 금지라 막을 수 없어요.`,
  ];
  // 장목 자리는 다섯 자리가 될 때만 풀린다. 판의 모든 흑 수로 그런 수가 없음을 확인한 뒤에만 말한다
  if (reason === "장목" && targetStuck(puzzle, board))
    lines.push(
      `${x}에 흑이 두면 흑 돌이 여섯 이상 이어져요. 장목 자리는 다섯을 함께 만들 때만 둘 수 있는데, 이 판에서는 흑이 어디에 두어도 ${topic(x)} 흑의 다섯 자리가 되지 않아 금지가 풀리지 않아요.`,
    );
  /** 정답이 하나면 「여기에 두면」, 여럿이면 「이 가운데 하나를 두면」 */
  const put = (names: readonly string[]) =>
    names.length === 1 ? "여기에 두면" : "이 가운데 하나를 두면";
  for (const g of answerGroups(puzzle, board)) {
    const names = g.names.join("·");
    if (g.way === "take") {
      lines.push(`${names}: 백이 사를 만들 자리를 흑이 먼저 차지해요.`);
      continue;
    }
    const lead = `${names}: ${put(g.names)}, 그 뒤`;
    if (g.release === "five")
      lines.push(
        `${lead} ${topic(x)} 흑의 다섯 자리가 돼요. 다섯을 만드는 수는 금지가 아니라, 백은 ${obj(x)} 먼저 막아야 해요.`,
      );
    else if (g.release === "four" && reason === "3·3")
      lines.push(
        `${lead} ${x}에 흑이 막으러 둘 때 사와 열린 셋이 함께 생겨요(4·3). 4·3은 금지가 아니라 ${obj(x)} 막을 수 있어요.`,
      );
    else if (g.release === "four" && reason === "4·4")
      lines.push(
        `${lead} ${x}에 흑이 막으러 둘 때 사가 하나만 생겨요. 사가 하나면 4·4가 아니라 ${obj(x)} 막을 수 있어요.`,
      );
    else if (reason === "3·3")
      lines.push(
        `${lead} ${x}에 흑이 막으러 둘 때 생기는 셋 하나가 열린 넷이 될 수 없어요. 3·3처럼 보여도 금지가 아니라(거짓 금지) ${obj(x)} 막을 수 있어요.`,
      );
    else if (g.release === "none")
      lines.push(
        `${lead} ${x}에 흑이 막으러 둘 때 사가 생기지 않아 ${reason ?? ""} 금지가 아니에요. 그래서 ${obj(x)} 막을 수 있어요.`,
      );
    else
      lines.push(
        `${lead} ${x}의 ${reason ?? ""} 금지가 풀려 ${obj(x)} 막을 수 있어요.`,
      );
  }
  // 방법에 맞는데 지는 수(함정)가 있으면 그 수들과, 대표 하나 뒤 백이 이기는 첫 수와 까닭을 짚는다(함정 증명 기록)
  const [rep] = puzzle.traps;
  if (rep) lines.push(trapLine(puzzle, board, rep));
  lines.push(
    `다른 자리에 두면 흑이 어떻게 받아도 백은 많아야 ${n} 번 두어 다섯을 만들어요. 정답을 두면 백이 무엇을 두어도 ${n} 번 안에는 다섯을 만들지 못해요.`,
  );
  return lines;
}

/** 해설이 짚는 자리: 정답들, 그리고 백이 노린 자리와 금지 자리 */
export function escapeMarks(puzzle: Escape): {
  main: number[];
  other: number[];
} {
  return {
    main: puzzle.answers.map(pointAt),
    other: [pointAt(puzzle.aim), pointAt(puzzle.target)].filter(
      (at) => !puzzle.answers.map(pointAt).includes(at),
    ),
  };
}

/** 증명(escape-proof-suite.ts)에 넘길 장면 */
export const escapeScene = (puzzle: Escape) => ({
  id: puzzle.id,
  black: puzzle.black,
  white: puzzle.white,
  answers: puzzle.answers,
  within: puzzle.within,
});
