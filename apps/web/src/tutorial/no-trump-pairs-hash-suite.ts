// 시험 도우미(시험·bench에서만 불러 쓴다): 「노기루다·노프렌드·런」의 기록(no-trump-pairs-a.json·no-trump-pairs-b.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니 단위 시험이 bench를 다시 돌리라고 실패한다(joker-pairs-hash-suite.ts와 같은 방식).

import { sourceHash } from "../lib/source-hash-suite";

/** 결과를 정하는 소스: 마이티 엔진(시험 빼고), 컴퓨터(시험·bench 빼고), 난수, 재는 법(패를 나누는 법은 초급 1, 끝까지 읽기는 고급 1 것을 쓴다) */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/engine/src/*.ts",
    "!../../../../packages/engine/src/*.test.ts",
    "../../../../packages/ai/src/*.ts",
    "!../../../../packages/ai/src/*.test.ts",
    "!../../../../packages/ai/src/*.strength.ts",
    "../../../../packages/core/src/rng.ts",
    "./bid-cells.ts",
    "./bid-cells-suite.ts",
    "./endgame-solver-suite.ts",
    "./no-trump-pairs-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const noTrumpPairsSourceHash = () => sourceHash(SOURCES);

/** 「무엇을 부를지」 문제의 기록(no-trump-hands-a.json·no-trump-hands-b.json)은 위의 것에 문제의 패와 그 재는 법을 더한다 */
const HANDS: Record<string, string> = import.meta.glob(
  ["./no-trump-hands.ts", "./no-trump-hands-suite.ts"],
  { query: "?raw", import: "default", eager: true },
);
export const noTrumpHandsSourceHash = () =>
  sourceHash({ ...SOURCES, ...HANDS });
export const noTrumpHandsSourceCount = () => Object.keys(HANDS).length;

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const noTrumpPairsSourceCount = () => Object.keys(SOURCES).length;
