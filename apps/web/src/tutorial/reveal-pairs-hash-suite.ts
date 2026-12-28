// 시험 도우미(시험·bench에서만 불러 쓴다): 「프렌드의 운영」의 두 갈래 비교 기록(reveal-pairs-a.json·reveal-pairs-b.json)이 기댄
// 소스의 내용 지문. 소스가 바뀌면 기록이 낡았으니 단위 시험이 bench를 다시 돌리라고 실패한다(power-pairs-hash-suite.ts와 같은 방식).

import { sourceHash } from "../lib/source-hash-suite";

/** 결과를 정하는 소스: 마이티 엔진(시험 빼고), 컴퓨터(시험·bench 빼고), 난수, 재는 법(패를 정하는 법은 초급 6의 것을 쓴다) */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/engine/src/*.ts",
    "!../../../../packages/engine/src/*.test.ts",
    "../../../../packages/ai/src/*.ts",
    "!../../../../packages/ai/src/*.test.ts",
    "!../../../../packages/ai/src/*.strength.ts",
    "../../../../packages/core/src/rng.ts",
    "./power-pairs-suite.ts",
    "./reveal-pairs-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const revealPairsSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const revealPairsSourceCount = () => Object.keys(SOURCES).length;
