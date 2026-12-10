// 시험 도우미(시험·bench에서만 불러 쓴다): 「유가무가·큰 눈」 확인 기록(race-eyes-checked.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 race-eyes.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.
// 파일 자신은 glob에 잡히지 않아(불러오는 파일은 빠진다) 확인 파일과 따로 둔다.

import { sourceHash } from "../lib/source-hash-suite";

/** 결과를 정하는 소스: 엔진 판·수상전 읽기·수 두기·처음 판 만들기, 판정·백 응수, 셈, 패·벽·되풀이 확인, 확인 도구 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/baduk-engine/src/board.ts",
    "../../../../packages/baduk-engine/src/puzzle.ts",
    "../../../../packages/baduk-engine/src/match.ts",
    "../../../../packages/baduk-engine/src/scenario.ts",
    "./study.ts",
    "./race-eyes.ts",
    "./race-ko.ts",
    "./race-apart.ts",
    "./ko-free.ts",
    "./race-eyes-check-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const eyesSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const eyesSourceCount = () => Object.keys(SOURCES).length;
