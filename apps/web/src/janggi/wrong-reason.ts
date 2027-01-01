import {
  applyMove,
  type Board,
  kingsFacing,
  type Move,
  pointName,
  pseudoTargets,
} from "@game/janggi-engine";

import {
  CALLED,
  calledText,
  choLead,
  FACING,
  scoreLine,
  type WrongText,
} from "./bikjang";
import type { JanggiPuzzle } from "./puzzles";
import { cannonOpening, isBig, parseMove } from "./study";
import RECORDED from "./wrong-reason-moves.json";

/*
 * 기물을 얻거나 지키는 문제에서 틀린 수의 까닭. 묶음의 기본 글(「그 수로는 기물을 잃어요.」, 「그 수로는 바로 얻는 게 없어요.」)은
 * 모든 틀린 수에 참이 아니라서, 수마다 맞는 까닭을 고른다. 까닭은 미리 세어 적어 둔 것을 읽는다(`wrong-reason-suite.ts`)
 */

/** 기본 글이 기물을 잃는 수에만 참인 묶음과, 얻는 것이 없는 수에도 참인 묶음 */
export const LOSING: readonly string[] = ["defend", "block", "escape"];
export const GAINLESS: readonly string[] = [
  "trade",
  "palace",
  "pin",
  "discover",
];

/**
 * 외통을 당함 · 한이 빅장을 부름 · 기물을 잃음(기본 글이 「얻는 게 없어요」인 묶음만) · 멱을 막지 않음 · 잃지도 얻지도 않음 ·
 * 얻지만 정답이 더 얻음 · 정답이 외통 · 하나로 말할 수 없음. 여기에 없는 틀린 수는 기본 글이 참이다
 */
export type ReasonKind =
  | "mated"
  | "called"
  | "lost"
  | "leg"
  | "even"
  | "more"
  | "mate"
  | "other";

/** 까닭을 하나로 말할 수 없을 때. 나쁜 수라고 단정하지 않는다 */
const NOT_THIS = "이 문제에서 찾는 수가 아니에요.";

/** 묶음의 글 대신 보일 것. `hintFirst`는 도움말 앞에 덧붙일 문장 */
export type WrongReason = Partial<WrongText> & { hintFirst?: string };

/** 한이 첫 수에 잡는 것이 대부분이지만, 장군을 부르거나 둘을 노린 뒤 두 번째 수나 더 뒤에 잡는 것도 있다 */
const LOOK_FOR_LOSS =
  "먼저 둔 뒤에 한이 내 기물을 잡을 수 있는지 봐요. 한의 첫 수뿐 아니라 두 번째 수까지 봐요.";

const TEXT: Record<
  Exclude<ReasonKind, "called">,
  { wrong: string; wrongHint?: string }
> = {
  mated: {
    wrong: "그 수로는 외통을 당해요.",
    wrongHint:
      "한이 장군을 부르면 풀 길이 없어 져요. 둔 뒤 내 궁이 피할 곳이 남는지 봐요.",
  },
  lost: { wrong: "그 수로는 기물을 잃어요." },
  leg: { wrong: "멱을 막는 수가 아니에요." },
  even: {
    wrong: "기물을 얻는 수가 있어요.",
    wrongHint:
      "이 수로 바로 잃는 기물은 없어요. 그런데 한의 기물까지 얻는 수가 따로 있어요. 내 기물이 갈 수 있는 곳마다 한의 기물을 잡거나 노리는지 봐요.",
  },
  more: {
    wrong: "기물을 더 많이 얻는 수가 있어요.",
    wrongHint:
      "이 수로도 기물을 얻어요. 잡거나 노릴 수 있는 기물이 무엇인지 견줘, 더 많이 얻는 수를 찾아요.",
  },
  mate: {
    wrong: "외통으로 이기는 수가 있어요.",
    wrongHint:
      "기물을 얻기 전에, 외통으로 이길 수 있는지부터 봐요. 한의 궁이 피할 곳이 없고 장군을 막거나 잡을 수도 없으면 외통이에요.",
  },
  other: { wrong: NOT_THIS },
};

/**
 * 포 길 열기: 틀린 수인데 포가 큰 기물을 새로 노리면 「포 길이 열리지 않아요」가 거짓이다. 다른 기물로 연 길과
 * 포가 스스로 옮겨 가 노리는 수를 가른다. 새로 노리는 것이 없으면 null(기본 글이 참이다)
 */
function cannonWrong(board: Board, move: Move): Partial<WrongText> | null {
  if (cannonOpening(board, move))
    return {
      wrong: `포 길은 열렸지만, ${NOT_THIS}`,
      wrongHint:
        "둔 뒤 한이 어떻게 받는지 봐요. 노린 기물이 달아나 얻는 것이 없거나, 한이 내 기물을 잡아도 되잡지 못하거나, 한이 두 궁을 마주 보게 해 판을 점수로 끝낼 수 있으면 다른 수를 찾아요.",
    };
  const after = applyMove(board, move);
  // 이 묶음의 판에는 처음부터 잡을 수 있는 기물이 없어, 옮긴 포가 노리는 것은 모두 새로 노리는 것이다
  return after[move.to] === "cC" &&
    pseudoTargets(after, move.to).some(
      (at) => after[at]?.startsWith("h") && isBig(after[at]),
    )
    ? {
        wrong: NOT_THIS,
        wrongHint: "포는 그대로 두고, 다른 기물을 옮겨 포가 갈 길을 열어요.",
      }
    : null;
}

/** 묶음의 기본 글 대신 보일 까닭. 기본 글이 이 수에 참이거나 읽지 않는 묶음이면 null */
export function materialWrong(
  puzzle: JanggiPuzzle,
  board: Board,
  move: Move,
): WrongReason | null {
  if (puzzle.kind === "cannon") return cannonWrong(board, move);
  if (!LOSING.includes(puzzle.kind) && !GAINLESS.includes(puzzle.kind))
    return null;
  const after = applyMove(board, move);
  if (kingsFacing(after))
    return choLead(after) > 0
      ? {
          wrong: NOT_THIS,
          wrongHint: `빅장이 되어 점수로는 이겨요. 하지만 여기서는 이 묶음에서 배우는 수를 찾아요. ${FACING}`,
        }
      : { wrong: CALLED, wrongHint: `${FACING} ${scoreLine(after)}` };
  const name = `${pointName(move.from)}-${pointName(move.to)}`;
  const recorded: Partial<Record<string, string>> =
    (RECORDED as Record<string, Partial<Record<string, string>>>)[puzzle.id] ??
    {};
  for (const [kind, moves] of Object.entries(recorded)) {
    const found = moves
      ?.split(" ")
      .map((word) => word.split(">"))
      .find(([first]) => first === name);
    if (!found) continue;
    if (kind === "called")
      return calledText(after, found.slice(1).map(parseMove));
    const text = TEXT[kind as keyof typeof TEXT];
    // 잡을까 말까의 도움말은 이미 무엇을 잃는지 보라고 한다
    return kind === "lost" && puzzle.kind !== "trade"
      ? { ...text, hintFirst: LOOK_FOR_LOSS }
      : text;
  }
  return null;
}
