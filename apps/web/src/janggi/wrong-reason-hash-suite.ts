// 시험 도우미(시험·bench에서만 불러 쓴다): 틀린 수의 까닭 기록(wrong-reason-moves.json)이 기댄 소스와 문제의 지문.
// 지문은 화면이 읽는 기록과 따로 wrong-reason-checked.json에 둔다. 단위 시험 wrong-reason.test.ts가 지금 것과 견주어,
// 읽는 방법이나 문제의 판이 바뀌었는데 기록을 다시 적지 않았으면 실패한다.

import { sourceHash } from "../lib/source-hash-suite";
import type { JanggiPuzzle } from "./puzzles";

/**
 * 결과를 정하는 소스: 기물 읽기, 까닭 가리기, 엔진의 판·외통. 까닭 가리기가 부르는 `legBlock`(study.ts)과
 * `choLead`(bikjang.ts)는 해설 글이 대부분인 파일이라 넣지 않고, 단위 시험의 본보기가 본다
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/janggi-engine/src/board.ts",
    "../../../../packages/janggi-engine/src/puzzle.ts",
    "./material-read.ts",
    "./wrong-reason-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

export const reasonSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const reasonSourceCount = () => Object.keys(SOURCES).length;

/** 문제 하나의 지문: 묶음과 기물 자리, 정답 */
export const puzzleKey = (puzzle: JanggiPuzzle) =>
  sourceHash({
    [puzzle.kind]: [
      ...Object.entries(puzzle.pieces)
        .map(([at, piece]) => `${at}${piece}`)
        .sort(),
      puzzle.solution,
    ].join(" "),
  });
