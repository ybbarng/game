// 시험 도우미(시험·bench에서만 불러 쓴다): 민화투 기본 전략 bench 기록(strategy-bench.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 strategy-lessons.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다
// (약 막기 yak-hash-suite.ts와 같은 방식).

import { sourceHash } from "../../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 민화투 엔진(시험 빼고), 화투 카드, 컴퓨터 판단(중수·고수), 난수, 공용 판정, 화투 공용 전략 셈 셋,
 * 정답 자리·지름길 공용 셈, 약 막기 단원의 장면·굴려 보기·판 흐름(yak-*), 이 단원 판정과 장면 고르기
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../../packages/minhwatu-engine/src/*.ts",
    "!../../../../../packages/minhwatu-engine/src/*.test.ts",
    "../../../../../packages/hwatu/src/*.ts",
    "!../../../../../packages/hwatu/src/*.test.ts",
    "../../../../../packages/minhwatu-ai/src/bots.ts",
    "../../../../../packages/core/src/rng.ts",
    "../../hwatu/learn/realism.ts",
    "../../hwatu/learn/strategy-pick.ts",
    "../../hwatu/learn/strategy-select-suite.ts",
    "../../hwatu/learn/strategy-pool-suite.ts",
    "../../tutorial/answer-slots.ts",
    "../../tutorial/option-shortcuts.ts",
    "./yak-quiz.ts",
    "./yak-rollout-suite.ts",
    "./yak-select-suite.ts",
    "./strategy-quiz.ts",
    "./strategy-select-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 「바닥에 둘 때」 기록(floor-bench.json)은 위 소스에 그 단원 장면 고르기와 조합 찾기 공용 틀을 더한 것에 기댄다 */
const FLOOR_SOURCES: Record<string, string> = {
  ...SOURCES,
  ...import.meta.glob(
    ["./floor-select-suite.ts", "../../hwatu/learn/strategy-combo-suite.ts"],
    { query: "?raw", import: "default", eager: true },
  ),
};

/**
 * 「광 먼저냐 약 먼저냐」 기록(order-bench.json)은 위 소스에 그 단원 판정·장면 고르기, 빼앗길 확률 공용 셈, 조합 찾기 공용 틀을
 * 더한 것에 기댄다
 */
const ORDER_SOURCES: Record<string, string> = {
  ...SOURCES,
  ...import.meta.glob(
    [
      "./order-quiz.ts",
      "./order-select-suite.ts",
      "../../hwatu/learn/count-core.ts",
      "../../hwatu/learn/strategy-combo-suite.ts",
    ],
    { query: "?raw", import: "default", eager: true },
  ),
};

/**
 * 「복기」 기록(review-bench.json)은 위 소스에 이 단원 판정·장면 고르기(나쁜 수 찾기, 해설 평가 읽기), 다시 보기 해설과 그 평가
 * 경계, 조합 찾기 공용 틀을 더한 것에 기댄다
 */
const REVIEW_SOURCES: Record<string, string> = {
  ...SOURCES,
  ...import.meta.glob(
    [
      "./review-quiz.ts",
      "./review-select-suite.ts",
      "./review-verdict.ts",
      "./review-verdict-suite.ts",
      "../kit.ts",
      "../verdict.ts",
      "../../hwatu/learn/strategy-combo-suite.ts",
      "../../hwatu/learn/review-pick.ts",
      "../../hwatu/learn/review-select-suite.ts",
    ],
    { query: "?raw", import: "default", eager: true },
  ),
};

/**
 * 「인원에 따라」 기록(players-bench.json)은 위 소스에 이 단원 판정·장면 조사와 고르기, 「복기」 지름길, 조합 찾기 공용 틀을 더한
 * 것에 기댄다
 */
const PLAYERS_SOURCES: Record<string, string> = {
  ...SOURCES,
  ...import.meta.glob(
    [
      "./players-judge.ts",
      "./players-select-suite.ts",
      "./review-quiz.ts",
      "../../hwatu/learn/strategy-combo-suite.ts",
      "../../hwatu/learn/review-pick.ts",
    ],
    { query: "?raw", import: "default", eager: true },
  ),
};

/** 「마지막 두 장」 기록(last-bench.json)은 위 소스에 이 단원 판정·장면 고르기를 더한 것에 기댄다 */
const LAST_SOURCES: Record<string, string> = {
  ...SOURCES,
  ...import.meta.glob(["./last-quiz.ts", "./last-select-suite.ts"], {
    query: "?raw",
    import: "default",
    eager: true,
  }),
};

/** 「마지막 두 장」 기록의 소스 지문 */
export const lastSourceHash = () => sourceHash(LAST_SOURCES);
/** 지문에 든 「마지막 두 장」 소스 파일 수 */
export const lastSourceCount = () => Object.keys(LAST_SOURCES).length;

/** 「인원에 따라」 기록의 소스 지문 */
export const playersSourceHash = () => sourceHash(PLAYERS_SOURCES);
/** 지문에 든 「인원에 따라」 소스 파일 수 */
export const playersSourceCount = () => Object.keys(PLAYERS_SOURCES).length;

/** 「복기」 기록의 소스 지문 */
export const reviewSourceHash = () => sourceHash(REVIEW_SOURCES);
/** 지문에 든 「복기」 소스 파일 수 */
export const reviewSourceCount = () => Object.keys(REVIEW_SOURCES).length;

/** 「광 먼저냐 약 먼저냐」 기록의 소스 지문 */
export const orderSourceHash = () => sourceHash(ORDER_SOURCES);
/** 지문에 든 「광 먼저냐 약 먼저냐」 소스 파일 수 */
export const orderSourceCount = () => Object.keys(ORDER_SOURCES).length;

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const strategySourceHash = () => sourceHash(SOURCES);
/** 「바닥에 둘 때」 기록의 소스 지문 */
export const floorSourceHash = () => sourceHash(FLOOR_SOURCES);
/** 지문에 든 「바닥에 둘 때」 소스 파일 수 */
export const floorSourceCount = () => Object.keys(FLOOR_SOURCES).length;

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const strategySourceCount = () => Object.keys(SOURCES).length;
