// 시험 도우미(시험·bench에서만 불러 쓴다): 고스톱 「복기」 bench 기록(review-bench.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 review-lessons.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.

import { sourceHash } from "../../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 고스톱 엔진(시험 빼고), 화투 카드, 컴퓨터 판단(중수·고수 수 고르기와 카드 값 어림), 난수, 장면 꼴과 못 본
 * 카드 셈, 기본 전략 판정·굴려 보기·장면 고르기, 복기 판정·장면 고르기, 화투 공용 판정·굴려 보기·복기 틀·조합 찾기·지름길, 설정
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../../packages/gostop-engine/src/*.ts",
    "!../../../../../packages/gostop-engine/src/*.test.ts",
    "../../../../../packages/hwatu/src/*.ts",
    "!../../../../../packages/hwatu/src/*.test.ts",
    "../../../../../packages/gostop-ai/src/bots.ts",
    "../../../../../packages/gostop-ai/src/knowledge.ts",
    "../../../../../packages/gostop-ai/src/search.ts",
    "../../../../../packages/core/src/rng.ts",
    "../../hwatu/learn/count-core.ts",
    "../../hwatu/learn/realism.ts",
    "../../hwatu/learn/strategy-pick.ts",
    "../../hwatu/learn/strategy-select-suite.ts",
    "../../hwatu/learn/strategy-combo-suite.ts",
    "../../hwatu/learn/review-pick.ts",
    "../../hwatu/learn/review-select-suite.ts",
    "../../tutorial/answer-slots.ts",
    "../../tutorial/option-shortcuts.ts",
    "../settings.ts",
    "./count-quiz.ts",
    "./turn-quiz.ts",
    "./strategy-quiz.ts",
    "./strategy-rollout-suite.ts",
    "./strategy-select-suite.ts",
    "./review-quiz.ts",
    "./review-select-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const reviewSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const reviewSourceCount = () => Object.keys(SOURCES).length;
