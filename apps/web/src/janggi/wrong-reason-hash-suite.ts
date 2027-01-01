// 시험 도우미(시험·bench에서만 불러 쓴다): 틀린 수의 까닭 기록(wrong-reason-moves.json)이 기댄 소스와 문제의 지문.
// 지문은 화면이 읽는 기록과 따로 wrong-reason-checked.json에 둔다. 단위 시험 wrong-reason.test.ts가 지금 것과 견주어,
// 읽는 방법이나 문제의 판이 바뀌었는데 기록을 다시 적지 않았으면 실패한다.

import { codeOnly, sourceHash } from "../lib/source-hash-suite";
import type { JanggiPuzzle } from "./puzzles";
import { parseMove, puzzleState } from "./study";
import { GAINLESS, LOSING } from "./wrong-reason";

/** 결과를 정하는 소스: 기물 읽기, 까닭 가리기, 엔진의 판·판 크기·외통 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/janggi-engine/src/board.ts",
    "../../../../packages/janggi-engine/src/puzzle.ts",
    "../../../../packages/janggi-engine/src/rules.ts",
    "./material-read.ts",
    "./wrong-reason-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 해설 글이 대부분인 파일. 까닭 가리기가 부르는 함수만 본다 */
const PARTS: Record<string, string> = import.meta.glob(
  ["./bikjang.ts", "./study.ts"],
  { query: "?raw", import: "default", eager: true },
);

/** 위 파일에서 지문에 넣는 선언과, 그 선언이 부르는 같은 파일의 선언 */
const USED: readonly (readonly [string, string])[] = [
  ["./bikjang.ts", "choLead"],
  ["./study.ts", "legBlock"],
  ["./study.ts", "isBig"],
];

/** 소스에서 맨 바깥 선언 하나의 글. 다음 맨 바깥 줄 앞까지다. 이름을 바꿔 못 찾으면 던진다 */
export function declarationOf(source: string, name: string): string {
  const found = new RegExp(
    `^(?:export )?(?:const|function) ${name}\\b.*(?:\\n(?:[ \\t)}\\]].*)?)*`,
    "m",
  ).exec(codeOnly(source));
  if (!found) throw new Error(`${name} 선언이 없다`);
  return found[0].trimEnd();
}

export const reasonSourceHash = () =>
  sourceHash({
    ...SOURCES,
    ...Object.fromEntries(
      USED.map(([file, name]) => [
        `${file}#${name}`,
        declarationOf(PARTS[file] ?? "", name),
      ]),
    ),
    kinds: JSON.stringify({ LOSING, GAINLESS }),
  });

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const reasonSourceCount = () => Object.keys(SOURCES).length;

/** 문제 하나의 지문: 묶음과, 읽기를 시작하는 판(`puzzleState`가 만든 것), 정답 수 */
export const puzzleKey = (puzzle: JanggiPuzzle) => {
  const { board } = puzzleState(puzzle);
  const { from, to } = parseMove(puzzle.solution);
  return sourceHash({
    [puzzle.kind]: [board.join(","), from, to].join(" "),
  });
};
