/**
 * 따내기 문제의 물음과 틀린 수 글. 정한 횟수보다 늦게 따내는 다른 수가 많아, 물음에 흑이 두는 횟수를 적고
 * 틀린 수에는 엔진으로 읽어 참인 말만 한다(`capture-words.test.ts`가 수마다 다른 읽기와 견준다)
 */
import {
  type BadukState,
  capturesWithin,
  groupOf,
  ladderMoves,
  tryPlace,
} from "@game/baduk-engine";
import { type BadukPuzzle, type CaptureTheme, LADDER_THEMES } from "./puzzles";
import { solutionOf, targetOf, targetsOf } from "./study";
import { timesText } from "./study-explain";

type Capture = Extract<BadukPuzzle, { kind: "capture" }>;

const PROMPTS: Record<CaptureTheme, (times: string) => string> = {
  atari: (n) => `${n} 두어 △ 백 돌을 따내세요.`,
  ladder: () => "축으로 △ 백 돌을 잡으세요.",
  net: (n) => `장문으로 ${n} 만에 △ 백 돌을 따내세요.`,
  snapback: (n) => `한 점을 내주고 ${n} 만에 △ 백 돌을 되따내세요.`,
  ko: (n) => `패를 따내며 ${n} 만에 △ 백 돌을 따내세요.`,
  "long-ladder": () => "축으로 △ 백 돌을 판 끝까지 몰아 잡으세요.",
  "blocked-net": (n) =>
    `□ 축머리가 두 쪽에 있어요. 장문으로 ${n} 만에 △ 백 돌을 따내세요.`,
  breaker: () => "□ 축머리를 피해 축으로 △ 백 돌을 잡으세요.",
  "throw-in": (n) => `한 점을 내주고 ${n} 만에 △ 백 돌을 따내세요.`,
  "double-atari": (n) => `양단수로 ${n} 만에 △ 백 돌 가운데 하나를 따내세요.`,
  "connect-die": (n) => `촉촉수로 ${n} 만에 △ 백 돌을 따내세요.`,
};

/** 축으로 잡으라고 묻는 문제(판정 방법을 가르는 `LADDER_THEMES`에는 짧은 축이 없다) */
export const isLadder = (puzzle: Capture) =>
  puzzle.theme === "ladder" || LADDER_THEMES.includes(puzzle.theme);

export const capturePrompt = (puzzle: Capture) =>
  PROMPTS[puzzle.theme](timesText(puzzle.within));

/** 틀린 수의 갈래: 단수가 아님, 축으로 못 잡음, 축이지만 더 늦음, 남은 횟수 안에 못 따냄, 따내지만 더 늦음 */
export type CaptureWrong =
  | "noAtari"
  | "noLadder"
  | "lateLadder"
  | "notInTime"
  | "lateCapture";

/** `state`에서 틀렸다고 한 `move`의 갈래. `step`은 앞서 흑이 둔 수. 늦게 따내는지는 한 번 더 두는 데까지만 읽는다 */
export function captureWrong(
  puzzle: Capture,
  state: BadukState,
  move: number,
  step: number,
): CaptureWrong {
  if (isLadder(puzzle)) {
    const target = targetOf(puzzle);
    const placed = tryPlace(state.board, move, 1);
    // 단수를 치지 않은 수 뒤에도 다시 몰면 축이 되는 판이 있어, 축으로 못 잡는다고는 하지 않는다
    if (placed.ok && groupOf(placed.board, target).liberties.length > 1)
      return "noAtari";
    const n = ladderMoves(
      state.board,
      1,
      target,
      move,
      new Set(state.positions),
    );
    return n === null ? "noLadder" : "lateLadder";
  }
  return capturesWithin(
    state.board,
    1,
    targetsOf(puzzle),
    move,
    puzzle.within - step + 1,
    state.positions,
  )
    ? "lateCapture"
    : "notInTime";
}

/**
 * 둘째 수부터 틀렸을 때의 도움말 갈래: 활로가 하나뿐이라 따내면 됨, 먹여친 자리 말고 다른 활로에서 단수,
 * 백이 뻗어도 활로가 둘을 넘지 않는 쪽에서 단수
 */
export type CaptureMidHint = "take" | "otherLiberty" | "keepTwo";

export function captureMidHint(
  puzzle: Capture,
  state: BadukState,
): CaptureMidHint {
  const groups = targetsOf(puzzle).map((t) => groupOf(state.board, t));
  if (groups.some((g) => g.liberties.length === 1)) return "take";
  return puzzle.theme === "throw-in" &&
    groups[0]?.liberties.includes(solutionOf(puzzle))
    ? "otherLiberty"
    : "keepTwo";
}

/** `many`는 따낼 백 무리가 둘인가(양단수) */
export function captureMidHintText(
  kind: CaptureMidHint,
  many: boolean,
): string {
  switch (kind) {
    case "take":
      return many
        ? "△ 백 돌 가운데 활로가 하나뿐인 쪽을 찾아요. 그 활로에 두면 따내요."
        : "△ 백 돌의 활로가 하나뿐이에요. 그 활로를 찾아 두면 따내요.";
    case "otherLiberty":
      return "백이 한 점을 따냈고 △ 백 돌의 활로는 둘이에요. 한 점을 넣었던 자리 말고 다른 활로에서 단수를 쳐요.";
    case "keepTwo":
      return "△ 백 돌의 활로가 둘이에요. 백이 남은 활로로 뻗어도 활로가 둘을 넘지 않는 쪽에서 단수를 쳐요.";
  }
}

/** `left`는 그 수를 둘 때 남아 있던 횟수 */
export function captureWrongText(kind: CaptureWrong, left: number): string {
  switch (kind) {
    case "noAtari":
      return "그 수는 △ 백 돌을 단수로 몰지 않아요.";
    case "noLadder":
      return "그 수로는 축으로 잡을 수 없어요.";
    case "lateLadder":
      return "그 수로도 축으로 잡을 수 있지만 더 늦어요.";
    case "lateCapture":
      return "그 수로도 따낼 수 있지만 더 늦어요.";
    case "notInTime":
      return left === 1
        ? "그 수로는 한 번에 따낼 수 없어요."
        : `그 수로는 ${timesText(left)} 만에 따낼 수 없어요.`;
  }
}
