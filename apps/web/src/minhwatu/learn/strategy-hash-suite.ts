// 시험 도우미(시험·bench에서만 불러 쓴다): 민화투 기본 전략 bench 기록(strategy-bench.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 strategy-lessons.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다
// (약 막기 yak-hash-suite.ts와 같은 방식).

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
 * 「복기」 기록(review-bench.json)은 위 소스에 「광 먼저냐 약 먼저냐」 판정(먹는 차례 셈), 빼앗길 확률 공용 셈, 조합 찾기 공용 틀,
 * 이 단원 판정·장면 고르기를 더한 것에 기댄다
 */
const REVIEW_SOURCES: Record<string, string> = {
  ...SOURCES,
  ...import.meta.glob(
    [
      "./order-quiz.ts",
      "./review-quiz.ts",
      "./review-select-suite.ts",
      "../../hwatu/learn/count-core.ts",
      "../../hwatu/learn/strategy-combo-suite.ts",
    ],
    { query: "?raw", import: "default", eager: true },
  ),
};

/** 「복기」 기록의 소스 지문 */
export const reviewSourceHash = () => hashOf(REVIEW_SOURCES);
/** 지문에 든 「복기」 소스 파일 수 */
export const reviewSourceCount = () => Object.keys(REVIEW_SOURCES).length;

/** 「광 먼저냐 약 먼저냐」 기록의 소스 지문 */
export const orderSourceHash = () => hashOf(ORDER_SOURCES);
/** 지문에 든 「광 먼저냐 약 먼저냐」 소스 파일 수 */
export const orderSourceCount = () => Object.keys(ORDER_SOURCES).length;

/** 소스 내용 지문(경로 차례로 경로와 내용을 이어 FNV-1a 32비트 두 벌로 센 16자리) */
export const strategySourceHash = () => hashOf(SOURCES);
/** 「바닥에 둘 때」 기록의 소스 지문 */
export const floorSourceHash = () => hashOf(FLOOR_SOURCES);
/** 지문에 든 「바닥에 둘 때」 소스 파일 수 */
export const floorSourceCount = () => Object.keys(FLOOR_SOURCES).length;

function hashOf(sources: Record<string, string>): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const path of Object.keys(sources).sort()) {
    const text = `${path}\n${sources[path] ?? ""}`;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193) >>> 0;
      b = Math.imul(b ^ c, 0x811c9dc5 | 1) >>> 0;
    }
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const strategySourceCount = () => Object.keys(SOURCES).length;
