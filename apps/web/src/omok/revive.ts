/*
 * 「되살아나는 셋(흑)」 문제의 판·물음·해설. 문제 자료는 revive-puzzles.ts에 있고, 글이 말하는 사실은 revive.test.ts가
 * 판에서 다시 센다. 판정 파일 study.ts는 증명 기록의 지문에 들어 있어 이 묶음은 따로 둔다.
 */
import {
  CELLS,
  type Cell,
  type Forbidden,
  forbiddenReason,
  pointAt,
  pointName,
  type Stone,
} from "@game/omok-engine";

import { copula, obj, subj, topic } from "@/lib/josa";

import type { NamedLine, RevivePuzzle } from "./revive-puzzles";

/** 판과 마지막으로 놓인 돌 */
export interface ReviveState {
  board: Cell[];
  last: number | null;
}

/** 돌 이름 목록으로 판을 만든다 */
export function reviveBoard(
  black: readonly string[],
  white: readonly string[],
): Cell[] {
  const board = Array<Cell>(CELLS).fill(0);
  for (const name of black) board[pointAt(name)] = 1;
  for (const name of white) board[pointAt(name)] = 2;
  return board;
}

/** 문제 처음 판. 「백이 막은 뒤」는 흑이 셋을 만든 판에서 시작한다 */
export function reviveStart(puzzle: RevivePuzzle): ReviveState {
  const board = reviveBoard(puzzle.black, puzzle.white);
  if (puzzle.ask !== "block") return { board, last: null };
  const made = pointAt(puzzle.made);
  board[made] = 1;
  return { board, last: made };
}

/** 고를 자리 */
export const choicesOf = (puzzle: RevivePuzzle): readonly string[] =>
  puzzle.ask === "release" ? puzzle.choices.map((c) => c.at) : puzzle.choices;

/** 놓을 돌. 「백이 막은 뒤」만 백이다 */
export const stoneOf = (puzzle: RevivePuzzle): Stone =>
  puzzle.ask === "block" ? 2 : 1;

/** 지금 흑에게 금지인 빈칸 */
export const bansOf = (
  board: readonly Cell[],
): { at: number; reason: Forbidden }[] =>
  board.flatMap((cell, at) => {
    const reason = cell === 0 ? forbiddenReason(board, at, 1, "renju") : null;
    return reason === null ? [] : [{ at, reason }];
  });

/**
 * 고른 자리에 둔 판. 「풀리는 자리 고르기」는 백이 받은 돌까지 놓는다. 「막힌 셋 알아보기」는 자리만 짚어 판이 그대로다.
 * 보기가 아니면 null
 */
export function reviveApply(
  puzzle: RevivePuzzle,
  state: ReviveState,
  move: number,
): ReviveState | null {
  const name = pointName(move);
  if (!choicesOf(puzzle).includes(name)) return null;
  if (puzzle.ask === "blocked") return { ...state };
  const board = [...state.board];
  board[move] = stoneOf(puzzle);
  if (puzzle.ask === "block") return { board, last: move };
  const reply = pointAt(
    (puzzle.choices.find((c) => c.at === name) as { reply: string }).reply,
  );
  board[reply] = 2;
  return { board, last: reply };
}

/** 문제 물음 */
export function revivePrompt(puzzle: RevivePuzzle): string {
  const x = puzzle.target;
  if (puzzle.ask === "blocked")
    return "금지 때문에 열린 넷이 되지 못하는 셋이 있어요. 금지가 없다면 그 셋이 열린 넷이 될 자리를 고르세요.";
  if (puzzle.ask === "release")
    return `흑 차례이고 ${topic(x)} 금지예요. 백이 받은 다음 ${x}에 둘 수 있게 되는 수를 고르세요.`;
  return `흑이 방금 ${puzzle.made}에 셋을 만들었어요. 백이 어디에 막으면 ${x}의 금지가 풀릴까요?`;
}

/** 맞혔을 때 한 줄 */
export const reviveSolved = (puzzle: RevivePuzzle): string =>
  puzzle.ask === "blocked"
    ? "막힌 셋을 찾았어요!"
    : `이제 흑이 ${puzzle.target}에 둘 수 있어요!`;

/** 고른 자리가 왜 아닌지 한 줄(정답이면 null) */
export function reviveWrong(puzzle: RevivePuzzle, name: string): string | null {
  const x = puzzle.target;
  if (name === puzzle.answer) return null;
  if (puzzle.ask === "blocked") {
    const board = reviveStart(puzzle).board;
    return forbiddenReason(board, pointAt(name), 1, "renju") === null
      ? `${topic(name)} 지금도 둘 수 있는 자리이고, 두어도 열린 넷은 되지 않아요.`
      : `${topic(name)} 금지가 없어도 열린 넷이 되지 않는 자리예요.`;
  }
  if (puzzle.ask === "block")
    return name === x
      ? `백이 ${obj(x)} 차지하면 흑은 ${x}에 둘 수 없어요.`
      : `백이 ${name}에 막으면 ${topic(x)} 그대로 금지예요.`;
  const choice = puzzle.choices.find((c) => c.at === name);
  if (!choice?.fate) return null;
  if (choice.fate === "quiet") {
    const board = reviveStart(puzzle).board;
    board[pointAt(name)] = 1;
    return forbiddenReason(board, pointAt(x), 1, "renju") === null
      ? `${name}에 두면 ${x}의 금지는 풀리지만, 셋도 사도 생기지 않아 백이 먼저 ${obj(x)} 차지해요.`
      : `${name}에 두면 셋도 사도 생기지 않아, 백이 먼저 ${obj(x)} 차지해요.`;
  }
  if (choice.fate === "taken")
    return `${name}에 두면 사가 되지만, 백이 막을 자리가 바로 ${copula(x)}.`;
  return `${name}에 두면 ${subj(choice.made ?? "")} 되지만, 백이 막은 뒤에도 ${topic(x)} 금지예요.`;
}

const lineText = (line: NamedLine) => `${line.name} ${line.stones.join("·")}`;

/** 금지가 풀리는 까닭. `blocker`는 백이 막은 돌을 부르는 말 */
function releaseText(
  puzzle: Extract<RevivePuzzle, { ask: "release" | "block" }>,
  blocker: string,
): string[] {
  const { release, target: x } = puzzle;
  const line = lineText(release.line);
  if (release.kind === "closed")
    return [
      `${blocker} ${line}의 셋도 닫아요.`,
      `${x}에 두면 열린 셋이 하나만 생겨 3·3이 아니에요.`,
    ];
  return [
    release.kind === "six"
      ? `${line} 줄은 ${x}에 이어 ${release.spot}까지 두면, 새로 둔 ${puzzle.answer} 때문에 여섯이 돼요. 여섯은 다섯이 아니라서 이 줄은 사가 아니에요.`
      : `${line} 줄이 다섯이 될 자리 ${obj(release.spot)} 백이 차지했어요. ${x}에 두어도 이 줄은 사가 되지 않아요.`,
    `${x}에 두면 사가 하나만 생겨 4·4가 아니에요.`,
  ];
}

/** 푼 뒤 해설 */
export function reviveExplain(puzzle: RevivePuzzle): string[] {
  const { target: x, answer } = puzzle;
  const wrongs = choicesOf(puzzle).flatMap((name) => {
    const text = reviveWrong(puzzle, name);
    return text === null ? [] : [text];
  });
  if (puzzle.ask === "blocked")
    return [
      `${x}에 두면 ${lineText(puzzle.open)}의 셋이 열린 넷이 돼요.`,
      `하지만 ${lineText(puzzle.also)} 줄도 함께 사가 되어 ${puzzle.reason} 금지예요. 그래서 이 셋은 막힌 셋이에요.`,
      ...wrongs,
    ];
  const opened = `그래서 ${lineText(puzzle.open)}의 셋을 ${x}에서 열린 넷으로 이을 수 있어요.`;
  if (puzzle.ask === "release") {
    const choice = puzzle.choices.find((c) => c.at === answer);
    const first =
      choice?.made === "사"
        ? `${answer}에 두면 사가 되고, 백이 막을 곳은 ${choice.reply} 하나뿐이에요.`
        : `${answer}에 두면 열린 셋이 되어 백이 막아야 해요. 백이 어디로 막아도 금지가 풀려요.`;
    return [first, ...releaseText(puzzle, "백이 막은 돌이"), opened, ...wrongs];
  }
  return [
    ...releaseText(puzzle, `백이 ${answer}에 막은 돌이`),
    opened,
    ...wrongs,
    "셋을 만들면 이렇게 백이 막을 곳을 골라요. 사를 만들면 막을 곳이 정해져요.",
    ...(puzzle.whiteWins
      ? [
          `이 판의 백은 막지 않고 ${puzzle.whiteWins}부터 넷으로 몰아 이길 수도 있어요. 셋을 만들기 전에 백이 먼저 이기는 길도 봐야 해요.`,
        ]
      : []),
  ];
}
