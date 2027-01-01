/**
 * 따내기 문제의 물음과 틀린 수 글. 정한 횟수보다 늦게 따내는 다른 수가 많아, 물음에 흑이 두는 횟수를 적고
 * 틀린 수에는 엔진으로 읽어 참인 말만 한다(`capture-words.test.ts`가 수마다 다른 읽기와 견준다)
 */
import {
  type BadukState,
  capturesWithin,
  groupOf,
  tryPlace,
} from "@game/baduk-engine";
import { type BadukPuzzle, type CaptureTheme, isLadder } from "./puzzles";
import { judgeMove, solutionOf, targetOf, targetsOf } from "./study";
import { timesText } from "./study-explain";

type Capture = Extract<BadukPuzzle, { kind: "capture" }>;

const PROMPTS: Record<CaptureTheme, (times: string) => string> = {
  atari: (n) => `${n} 두어 △ 백 돌을 따내세요.`,
  ladder: () => "축으로 △ 백 돌을 잡으세요.",
  net: (n) => `장문으로 ${n} 안에 △ 백 돌을 따내세요.`,
  snapback: (n) => `한 점을 내주고 ${n} 안에 △ 백 돌을 되따내세요.`,
  ko: (n) => `패를 따내며 ${n} 안에 △ 백 돌을 따내세요.`,
  "long-ladder": () => "축으로 △ 백 돌을 판 끝까지 몰아 잡으세요.",
  "blocked-net": (n) =>
    `□ 축머리가 두 쪽에 있어요. 장문으로 ${n} 안에 △ 백 돌을 따내세요.`,
  breaker: () => "□ 축머리를 피해 축으로 △ 백 돌을 잡으세요.",
  "throw-in": (n) => `한 점을 내주고 ${n} 안에 △ 백 돌을 따내세요.`,
  "double-atari": (n) => `양단수로 ${n} 안에 △ 백 돌 가운데 하나를 따내세요.`,
  "connect-die": (n) => `촉촉수로 ${n} 안에 △ 백 돌을 따내세요.`,
};

export const capturePrompt = (puzzle: Capture) =>
  PROMPTS[puzzle.theme](timesText(puzzle.within));

/**
 * 틀린 수의 갈래. 축 문제: 이미 단수인데 따내지 않음, 단수가 아님, 축으로 못 잡음.
 * 나머지: 남은 횟수 안에 못 따냄, 따내지만 더 늦음
 */
export type CaptureWrong =
  | "notTaken"
  | "noAtari"
  | "noLadder"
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
    if (groupOf(state.board, target).liberties.length === 1) return "notTaken";
    const placed = tryPlace(state.board, move, 1);
    // 단수를 치지 않은 수 뒤에도 다시 몰면 축이 되는 판이 있어, 축으로 못 잡는다고는 하지 않는다
    return placed.ok && groupOf(placed.board, target).liberties.length > 1
      ? "noAtari"
      : "noLadder";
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

/** `left`는 그 수를 둘 때 남아 있던 횟수, `step`은 앞서 흑이 둔 수 */
export function captureWrongText(
  kind: CaptureWrong,
  left: number,
  step: number,
): string {
  switch (kind) {
    case "notTaken":
      return "그 수로는 △ 백 돌을 따내지 못해요.";
    case "noAtari":
      return "그 수로는 △ 백 돌이 단수가 되지 않아요.";
    case "noLadder":
      return "그 수로는 축으로 잡을 수 없어요.";
    case "lateCapture":
      return "그 수로도 따낼 수 있지만 더 늦어요.";
    case "notInTime":
      if (left === 1)
        return "그 수로는 바로 따내지 못해요. 이제 한 번 남았어요.";
      return `그 수로는 ${step > 0 ? "남은 " : ""}${timesText(left)} 안에 따낼 수 없어요.`;
  }
}

/**
 * 둘째 수부터 틀렸을 때의 도움말 갈래. 앞의 둘은 활로가 하나뿐이라 따내면 되는 판과, 먹여친 자리 말고 다른 활로에서
 * 단수를 치는 판이다. 나머지는 활로가 둘인 판에서 어느 쪽 단수가 맞는지 가르는 말이다(`SIDE_RULES`)
 */
export type CaptureMidHint = "take" | "otherLiberty" | SideRule | "readOn";

type SideRule = "keepTwo" | "shutIn" | "safe" | "fewer";

/** 활로 하나에서 단수를 친 뒤: 친 흑 돌의 활로 수, 백이 남은 활로로 뻗은 뒤의 활로 수(뻗을 수 없으면 0) */
interface Side {
  at: number;
  own: number;
  grown: number;
}

function sidesOf(puzzle: Capture, state: BadukState): Side[] {
  const target = targetOf(puzzle);
  return groupOf(state.board, target).liberties.flatMap((at) => {
    const hit = tryPlace(state.board, at, 1);
    if (!hit.ok) return [];
    const exit = groupOf(hit.board, target).liberties[0];
    const ran = exit === undefined ? null : tryPlace(hit.board, exit, 2);
    return [
      {
        at,
        own: groupOf(hit.board, at).liberties.length,
        grown: ran?.ok ? groupOf(ran.board, target).liberties.length : 0,
      },
    ];
  });
}

/** 도움말마다 그 말에 맞는 쪽. 앞에서부터, 맞는 쪽이 있고 그 모두가 맞는 수인 첫 말을 쓴다 */
const SIDE_RULES: readonly [
  SideRule,
  (side: Side, sides: readonly Side[]) => boolean,
][] = [
  ["keepTwo", (s) => s.grown <= 2],
  ["shutIn", (s) => s.grown === 0],
  ["safe", (s) => s.own > 1],
  ["fewer", (s, all) => all.every((o) => o === s || o.grown > s.grown)],
];

/** `step`은 앞서 흑이 둔 수 */
export function captureMidHint(
  puzzle: Capture,
  state: BadukState,
  step: number,
): CaptureMidHint {
  const groups = targetsOf(puzzle).map((t) => groupOf(state.board, t));
  if (groups.some((g) => g.liberties.length === 1)) return "take";
  if (
    puzzle.theme === "throw-in" &&
    groups[0]?.liberties.includes(solutionOf(puzzle))
  )
    return "otherLiberty";
  const sides = sidesOf(puzzle, state);
  const right = new Set(
    sides.filter((s) => judgeMove(puzzle, state, s.at, step) !== "wrong"),
  );
  for (const [rule, fits] of SIDE_RULES) {
    const told = sides.filter((s) => fits(s, sides));
    if (told.length > 0 && told.every((s) => right.has(s))) return rule;
  }
  return "readOn";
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
    case "shutIn":
      return "△ 백 돌의 활로가 둘이에요. 단수를 치고 나면 백이 남은 활로로 뻗을 수 없는 쪽을 골라요.";
    case "safe":
      return "△ 백 돌의 활로가 둘이에요. 단수를 친 흑 돌이 바로 따이지 않는 쪽을 골라요.";
    case "fewer":
      return "△ 백 돌의 활로가 둘이에요. 단수를 친 뒤 백이 뻗어도 활로가 더 적은 쪽을 골라요.";
    case "readOn":
      return "△ 백 돌의 활로가 둘이에요. 단수와 뻗기를 번갈아 둔다고 생각하며, 끝까지 단수를 칠 수 있는 쪽을 골라요.";
  }
}
