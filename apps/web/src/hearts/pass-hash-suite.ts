// 시험 도우미(시험·bench에서만 불러 쓴다): 하트 초급 1 장면 기록(pass-bench.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 pass-lessons.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다
// (숫자야구 question-hash-suite.ts와 같은 방식).

import { sourceHash } from "../lib/source-hash-suite";

/** 결과를 정하는 소스: 하트 엔진(시험 빼고), 하트 컴퓨터(시험·bench 빼고), 마이티 엔진 카드, 난수, 정석 술어, 장면 고르기 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/hearts-engine/src/*.ts",
    "!../../../../packages/hearts-engine/src/*.test.ts",
    "../../../../packages/hearts-ai/src/*.ts",
    "!../../../../packages/hearts-ai/src/*.test.ts",
    "!../../../../packages/hearts-ai/src/*.strength.ts",
    "../../../../packages/engine/src/cards.ts",
    "../../../../packages/core/src/rng.ts",
    "./pass-book.ts",
    "./pass-select-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const passSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const passSourceCount = () => Object.keys(SOURCES).length;
