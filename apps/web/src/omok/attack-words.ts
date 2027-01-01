/**
 * 공격 문제의 물음과 틀린 수 글, 둘째 수부터의 도움말. 정한 횟수보다 늦게 이기는 다른 수가 있어, 물음에 내가 두는
 * 횟수를 적고 틀린 수에는 엔진으로 읽어 참인 말만 한다(`attack-words.test.ts`)
 */
import {
  blockFor,
  type Cell,
  fivePoints,
  other,
  winsByFours,
} from "@game/omok-engine";

import { subj } from "@/lib/josa";

import { countWord } from "./escape";
import type { OmokPuzzle } from "./puzzles";
import { meOf, STONE_NAME, variantOf } from "./study";

type Attack = Extract<OmokPuzzle, { kind: "attack" }>;

/** 몰아붙이는 수단: 넷만, 또는 넷과 열린 셋 */
const meansOf = (puzzle: Attack) =>
  puzzle.threes ? "넷과 열린 셋으로" : "넷으로";

/** 물음. `step`은 앞서 내가 둔 수. 첫 수의 물음이 묶음 글(`set.prompt`)이면 null */
export function attackPrompt(puzzle: Attack, step: number): string | null {
  if (step === 0)
    return (
      puzzle.goal ??
      (puzzle.moves >= 3
        ? `${meansOf(puzzle)} 몰아붙여 ${countWord(puzzle.moves)} 번 안에 이기세요.`
        : null)
    );
  const left = puzzle.moves - step;
  if (left === 1) return "이제 한 번 남았어요. 다섯을 만드세요.";
  return `계속 ${puzzle.asWhite ? "몰아붙여" : `${meansOf(puzzle)} 몰아`} 남은 ${countWord(left)} 번 안에 다섯을 만드세요.`;
}

/** 틀린 수의 갈래: 마지막 한 번인데 다섯이 아님, 이기지만 더 늦음, 남은 횟수 안에 못 이김 */
export type AttackWrong = "noFive" | "late" | "notInTime";

/** `board`에서 틀렸다고 한 `move`의 갈래. 늦게 이기는지는 넷으로 한 번 더 두는 데까지만 읽는다 */
export function attackWrong(
  puzzle: Attack,
  board: readonly Cell[],
  move: number,
  step: number,
): AttackWrong {
  const left = puzzle.moves - step;
  if (left === 1) return "noFive";
  const me = meOf(puzzle);
  const variant = variantOf(puzzle);
  const foe = other(me);
  // 둔 수 하나만 읽는다(판의 모든 넷을 읽으면 0.1초 넘게 걸리는 판이 있다)
  const next = [...board];
  next[move] = me;
  const block = blockFor(next, me, variant);
  // 넷이 아니거나, 상대가 막지 않고 다섯을 만든다
  if (block === null || fivePoints(next, foe, variant).length > 0)
    return "notInTime";
  next[block] = foe;
  return winsByFours(next, me, variant, left) ? "late" : "notInTime";
}

export function attackWrongText(
  puzzle: Attack,
  kind: AttackWrong,
  step: number,
): string {
  if (kind === "noFive") return "그 자리에 두어도 다섯이 되지 않아요.";
  const left = puzzle.moves - step;
  // 먼저 이기기의 물음에는 횟수가 없다
  if (puzzle.race && step === 0)
    return `흑이 ${countWord(left)} 번 안에 이기는 길이 있어요.`;
  const times = `${step > 0 ? "남은 " : ""}${countWord(left)} 번`;
  if (kind === "late") return `이길 수 있지만 ${times} 안에는 안 돼요.`;
  // 네 번이 남으면 다른 수단으로 네 번 안에 이기는 수가 있다(fours4-2의 N8·L6·L4, threes-1의 L9). 물음이 말한 수단만 말한다.
  // 세 번 이하이거나 백이면 그런 수가 없다(긴 점검이 모든 수로 본다)
  return left >= 4 && !puzzle.asWhite
    ? `그 수는 ${meansOf(puzzle)} 몰아 ${times} 안에 이기는 수가 아니에요.`
    : `그 수로는 ${times} 안에 이기지 못해요.`;
}

/** 첫 수를 틀렸을 때의 도움말. 묶음의 도움말이면 null */
export const attackFirstHint = (puzzle: Attack): string | null =>
  puzzle.race
    ? "넷으로 몰아 이기는 길을 찾아요. 넷을 두면 백은 그 넷부터 막아야 해요."
    : null;

/**
 * 둘째 수부터 틀렸을 때의 도움말 갈래: 다섯 자리가 있음, 이번에 막을 수 없는 넷을 만들어야 함(남은 두 번),
 * 한 번 더 막게 해야 함
 */
export type AttackMidHint = "five" | "last" | "push";

/** `step`은 앞서 내가 둔 수(1부터) */
export function attackMidHint(
  puzzle: Attack,
  board: readonly Cell[],
  step: number,
): AttackMidHint {
  if (fivePoints(board, meOf(puzzle), variantOf(puzzle)).length > 0)
    return "five";
  return puzzle.moves - step <= 2 ? "last" : "push";
}

export function attackMidHintText(puzzle: Attack, kind: AttackMidHint): string {
  const foe = subj(STONE_NAME[other(meOf(puzzle))]);
  switch (kind) {
    case "five":
      return "지금 두면 다섯이 되는 자리가 있어요. 내 돌 넷이 모인 줄을 찾아요.";
    case "last":
      return puzzle.asWhite
        ? "흑이 막을 수 없는 넷을 만들어요. 다섯이 되는 자리가 두 곳이거나, 그 자리가 흑에게 금지 자리면 막을 수 없어요."
        : "다섯이 되는 자리가 두 곳 생기는 수를 찾아요. 백은 한 곳만 막을 수 있어요.";
    case "push":
      return `${puzzle.threes ? "넷이나 열린 셋을" : "넷을"} 한 번 더 만들어 ${foe} 막게 해요. ${foe} 막은 뒤에 막을 수 없는 넷을 만들 수 있는 쪽을 골라요.`;
  }
}
