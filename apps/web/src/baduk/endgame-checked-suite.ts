// 시험 도우미(시험·bench에서만 불러 쓴다): 끝내기 기록(endgame-checked.json)에 드는 문제와 그 기록의 지문.
// 문제마다 숨은 선수·처음부터 잡히는 돌을 찾고(endgame-cut-suite.ts) 첫 수마다의 값을 확정하는 계산은 endgame-settle-suite.ts에 있다.
// 6점짜리 역끝내기 판은 하나에 1~2분씩 걸려 bench endgame-checked.strength.ts가 돌려 기록으로 남기고,
// 단위 시험 endgame-cut.test.ts는 그 기록이 지금 판·지금 소스의 것인지와 결과를 본다
import { sourceHash } from "../lib/source-hash-suite";
import type { Endgame } from "./endgame-settle-suite";
import { BADUK_PUZZLE_SETS } from "./puzzles";

export const ENDGAMES = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is Endgame => p.kind === "endgame",
);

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

/** 결과를 정하는 소스: 엔진 판·읽기·수 두기와 처음 판 만들기, 확인 기준과 기록 한 줄을 만드는 계산이 든 다섯 도우미, 읽는 자리에 넣을 단수 찾기 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/baduk-engine/src/board.ts",
    "../../../../packages/baduk-engine/src/puzzle.ts",
    "../../../../packages/baduk-engine/src/match.ts",
    "../../../../packages/baduk-engine/src/scenario.ts",
    "./endgame-cut-suite.ts",
    "./endgame-whole-suite.ts",
    "./endgame-proof-suite.ts",
    "./endgame-sente-suite.ts",
    "./endgame-settle-suite.ts",
    "./new-atari.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

export const endgameSourceHash = () => sourceHash(SOURCES);
export const endgameSourceNames = () =>
  Object.keys(SOURCES).map((path) => path.split("/").at(-1));
