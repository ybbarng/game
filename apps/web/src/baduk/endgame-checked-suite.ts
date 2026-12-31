// 시험 도우미(시험·bench에서만 불러 쓴다): 끝내기 문제마다 숨은 선수·처음부터 잡히는 돌을 찾은 결과(endgame-cut-suite.ts)와,
// 판 전체를 끝까지 읽을 수 있게 만든 문제는 그 결과(endgame-whole-suite.ts)를 함께 적는다.
// 모두 합치면 10초쯤 걸려 bench endgame-checked.strength.ts가 돌려 기록(endgame-checked.json)으로 남기고,
// 단위 시험 endgame-cut.test.ts는 그 기록이 지금 판·지금 소스의 것인지와 결과를 본다
import { pointName } from "@game/baduk-engine";

import { sourceHash } from "../lib/source-hash-suite";
import { hiddenSente, unmarkedWeak } from "./endgame-cut-suite";
import { readWhole, wholeArea } from "./endgame-whole-suite";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { PUZZLE_SIZE, puzzleState } from "./study";
import { endgameSpots } from "./study-explain";

export type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

export const ENDGAMES = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Endgame => p.kind === "endgame",
);

/** 판 전체를 끝까지 읽은 문제. 새로 만드는 끝내기 문제는 여기에 든다 */
export const READ_WHOLE: readonly string[] = [
  "endgame-bigger-9",
  "endgame-sente-9",
  "endgame-sente-10",
];

const old = (
  id: string,
  mode: "bigger" | "sente",
  black: string,
  white: string,
  spots: string[][],
  solution: string,
): Endgame => ({
  id,
  kind: "endgame",
  mode,
  target: solution,
  black: black.split(" "),
  white: white.split(" "),
  spots,
  solution,
});
/** 정답이 틀렸거나 여럿이라 뺀 옛 문제(자료와 번호는 옛것 그대로). 이 검사에 걸리는 것도 기록에 적는다 */
export const RETIRED: readonly Endgame[] = [
  old(
    "endgame-bigger-2",
    "bigger",
    "G9 F8 F7 F6 F5 F4 G3 F2 F1",
    "E9 D9 E8 E7 D7 E6 E5 E4 F3 D3 D2 C2 D1",
    [["F9"], ["E3", "E2", "E1"]],
    "E3",
  ),
  old(
    "endgame-bigger-3",
    "bigger",
    "F1 E2 D2 F3 E3 F4 F5 F6 F7 G8 F8 F9",
    "E1 C1 C2 D3 E4 E5 E6 E7 D7 C7 E8 C8 D9",
    [["D1"], ["E9"]],
    "D1",
  ),
  old(
    "endgame-bigger-4",
    "bigger",
    "F9 F8 G7 F6 F5 F4 F3 F2 G1",
    "D9 D8 C8 F7 D7 E6 E5 E4 E3 C3 D2 F1 E1 D1",
    [["E9", "E8", "E7"], ["E2"]],
    "E7",
  ),
  old(
    "endgame-bigger-5",
    "bigger",
    "D1 D2 C3 D3 D4 D5 D6 D7 E7 D8 E8 F8 C9",
    "E1 E2 F3 G3 E4 E5 E6 F7 G8 D9 E9 G9",
    [["E3"], ["F9"]],
    "F9",
  ),
  old(
    "endgame-sente-4",
    "sente",
    "F9 F8 F7 F6 F5 F4 F3 F2 F1",
    "E8 E7 E6 E5 E4 E3 E1 D2 D9",
    [["E2"], ["E9"]],
    "E2",
  ),
  old(
    "endgame-sente-8",
    "sente",
    "D1 D2 D3 D4 D5 D6 D7 D8 D9",
    "E2 E3 E4 E5 E6 E7 E9 F8 F1",
    [["E8"], ["E1"]],
    "E8",
  ),
];

export interface EndgameCheck {
  id: string;
  /** 판(흑·백 돌과 곳)과, 해설이 곳마다 부르는 자리·크기·선수인지 */
  key: string;
  hidden: string[];
  weak: string[];
  whole?: {
    /** 상대가 이어 두면 잡힐 수도 있는 돌. 나머지 돌은 모두 산다 */
    shaky: string;
    /** 두 편이 둘 수 있게 둔 빈 점 */
    open: string;
    /** 첫 수마다 끝까지 가장 좋게 두었을 때의 점수 차(흑 − 백), 큰 것부터 */
    scores: string;
  };
}

const names = (points: readonly number[]) =>
  points.map((p) => pointName(p, PUZZLE_SIZE)).join(" ");

export const endgameKey = (p: Endgame) =>
  [
    ...[p.black, p.white, ...p.spots].map((xs) => xs.join(" ")),
    endgameSpots(p)
      .map(
        (s) =>
          `${names([s.move])} ${s.size}${s.blackSente ? " 흑 선수" : ""}${s.whiteSente ? " 백 선수" : ""}`,
      )
      .join(", "),
  ].join("|");

export function checkEndgame(p: Endgame): EndgameCheck {
  const { board } = puzzleState(p);
  const check: EndgameCheck = {
    id: p.id,
    key: endgameKey(p),
    hidden: hiddenSente(p),
    weak: unmarkedWeak(p),
  };
  if (!READ_WHOLE.includes(p.id)) return check;
  const { open, shaky } = wholeArea(board);
  return {
    ...check,
    whole: {
      shaky: names(shaky),
      open: names(open),
      scores: readWhole(board)
        .map((m) => `${m.at === null ? "쉬기" : names([m.at])} ${m.score}`)
        .join(", "),
    },
  };
}

/** 결과를 정하는 소스: 엔진 판·읽기·수 두기·처음 판 만들기와, 확인 기준이 든 두 도우미 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/baduk-engine/src/board.ts",
    "../../../../packages/baduk-engine/src/puzzle.ts",
    "../../../../packages/baduk-engine/src/match.ts",
    "../../../../packages/baduk-engine/src/scenario.ts",
    "./endgame-cut-suite.ts",
    "./endgame-whole-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

export const endgameSourceHash = () => sourceHash(SOURCES);
export const endgameSourceCount = () => Object.keys(SOURCES).length;
