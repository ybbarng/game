// 시험 도우미(시험·bench에서만 불러 쓴다): 「내 판 복기하기」의 다시 추측한 기록(review-again.json)이 기댄 소스의 내용 지문. 소스가
// 바뀌면 기록이 낡았으니 단위 시험이 bench를 다시 돌리라고 실패한다(power-pairs-hash-suite.ts와 같은 방식).

import { sourceHash } from "../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 마이티 엔진(시험 빼고), 컴퓨터(시험·bench 빼고), 난수, 평가의 경계와 화면 돈, 판의 규칙(mighty-record.ts), 재는 법. 단원
 * 글이 든 review-lessons.ts와 단원 장면을 다시 두는 review-rounds-suite.ts는 빼 둔다: 여기서 쓰는 것은 경계로 평가를 매기는 짧은 셈뿐이고,
 * 글이나 장면을 고칠 때마다 기록이 낡았다고 하게 된다. 해설 글이 든 review/commentary.ts도 같은 까닭으로 뺀다(쓰는 것은 평균 `mean`뿐이다)
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/engine/src/*.ts",
    "!../../../../packages/engine/src/*.test.ts",
    "../../../../packages/ai/src/*.ts",
    "!../../../../packages/ai/src/*.test.ts",
    "!../../../../packages/ai/src/*.strength.ts",
    "../../../../packages/core/src/rng.ts",
    "../game/verdict-steps.ts",
    "../game/shown-money.ts",
    "./mighty-record.ts",
    "./review-again-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const reviewAgainSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const reviewAgainSourceCount = () => Object.keys(SOURCES).length;
