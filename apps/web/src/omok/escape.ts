/*
 * 「금지에서 빠져나오기(흑)」 문제(docs/60-curriculum-omok.md 3-3)의 빠져나오는 방법 가르기와 해설.
 * 출처(『Renju for Beginners』 2.3절 그림 7·8)가 든 방법 가운데 문제에 나오는 셋:
 * - take 노린 자리 먼저 차지: 백이 넷을 만들 자리에 흑이 먼저 둔다
 * - reshape 겹치기 꼴 바꾸기: 금지 자리에 두면 사도 생기게 해 3·3을 4·3으로 바꾼다(4·3은 금지가 아니다)
 * - pseudo 거짓 금지: 금지 자리에 두면 생기는 셋 하나가 열린 넷이 될 수 없게 해 3·3을 거짓 금지로 바꾼다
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
 * 흑 수 `r`가 어떤 방법인가(정답과 상관없이 어느 판·어느 수에나 셀 수 있는 술어).
 * `aims`: 흑이 손을 빼면 백이 넷을 만들 자리들, `targets`: 그 넷의 다섯 자리 가운데 지금 흑에게 금지인 자리들
 * - take: `r`가 백이 넷을 만들 자리다
 * - reshape: 금지 자리 하나가 `r` 뒤 금지가 아니게 되고, 그 자리에 두면 흑 사가 생긴다(4·3)
 * - pseudo: 금지 자리 하나가 `r` 뒤 금지가 아니게 되고, 그 자리에 두어도 흑 사는 생기지 않는다(셋 하나가 열린 셋이 아님)
 */
export function escapeWaysOf(
  board: readonly Cell[],
  r: number,
  aims: readonly number[],
  targets: readonly number[],
): EscapeWay[] {
  const ways: EscapeWay[] = [];
  if (aims.includes(r)) ways.push("take");
  const after = placed(board, r, 1);
  for (const x of targets) {
    if (x === r || board[x] !== 0) continue;
    if (forbiddenReason(board, x, 1, "renju") === null) continue;
    if (forbiddenReason(after, x, 1, "renju") !== null) continue;
    const four = fivePoints(placed(after, x, 1), 1, "renju").length > 0;
    const way: EscapeWay = four ? "reshape" : "pseudo";
    if (!ways.includes(way)) ways.push(way);
  }
  return ways;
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

/** 함정 수의 방법이 바꾸는 것(「~지만」 앞) */
function trapWayClause(puzzle: Escape, way: EscapeWay | undefined): string {
  if (way === "take") return "백이 사를 만들 자리를 차지하지만";
  if (way === "reshape") return `${puzzle.target}의 꼴이 4·3으로 바뀌지만`;
  return `${puzzle.target}의 3·3이 거짓 금지로 바뀌지만`;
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
  return `${lead} 흑이 ${rep.at}에 두면 ${trapWayClause(puzzle, way)}, 백이 ${rep.white}에 두면 ${trapWhy(board, rep)}`;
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
  const aim = pointAt(puzzle.aim);
  const target = pointAt(puzzle.target);
  const reason = forbiddenReason(placed(board, aim, 2), target, 1, "renju");
  const groups = answersByWay(puzzle, board);
  const n = countWord(puzzle.within);
  const lines = [
    `백이 바로 둘 수 있다면 ${puzzle.aim}에 두어 사를 만들어요. 그 사가 다섯이 되는 ${topic(puzzle.target)} 흑에게 ${reason} 금지라 막을 수 없어요.`,
  ];
  /** 정답이 하나면 「여기에 두면」, 여럿이면 「이 가운데 하나를 두면」 */
  const put = (names: readonly string[]) =>
    names.length === 1 ? "여기에 두면" : "이 가운데 하나를 두면";
  if (groups.take.length > 0)
    lines.push(
      `${groups.take.join("·")}: 백이 사를 만들 자리를 흑이 먼저 차지해요.`,
    );
  if (groups.reshape.length > 0)
    lines.push(
      `${groups.reshape.join("·")}: ${put(groups.reshape)}, 그 뒤 ${puzzle.target}에 흑이 막으러 둘 때 사와 열린 셋이 함께 생겨요(4·3). 4·3은 금지가 아니라 ${obj(puzzle.target)} 막을 수 있어요.`,
    );
  if (groups.pseudo.length > 0)
    lines.push(
      `${groups.pseudo.join("·")}: ${put(groups.pseudo)}, 그 뒤 ${puzzle.target}에 흑이 막으러 둘 때 생기는 셋 하나가 열린 넷이 될 수 없어요. 3·3처럼 보여도 금지가 아니라(거짓 금지) ${obj(puzzle.target)} 막을 수 있어요.`,
    );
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
