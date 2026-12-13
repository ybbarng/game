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
  // 노린 자리를 차지하는 수가 정답이 아니면(증명 기록에서 그 수도 진다) 그 사실을 짚는다
  if (!puzzle.answers.includes(puzzle.aim))
    lines.push(
      `흑이 ${obj(puzzle.aim)} 먼저 차지하는 방법은 이 판에서 통하지 않아요. 그래도 백은 많아야 ${n} 번 두어 다섯을 만들어요.`,
    );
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
