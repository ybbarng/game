// 시험 도우미(시험·bench에서만 불러 쓴다): 숫자야구 중급 문제 기록(question-bench.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 question-lessons.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다
// (고스톱 strategy-hash-suite.ts와 같은 방식).

import { sourceHash } from "../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 숫자야구 엔진(시험 빼고), 장면을 둔 컴퓨터, 난수, 질문 값 셈, 판정·지름길, 장면 고르기,
 * 정답 화면 자리 공용 셈과 그 셈이 쓰는 공용 지름길 정의
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/baseball-engine/src/*.ts",
    "!../../../../packages/baseball-engine/src/*.test.ts",
    "../../../../packages/baseball-ai/src/bots.ts",
    "../../../../packages/core/src/rng.ts",
    "../tutorial/answer-slots.ts",
    "../tutorial/option-shortcuts.ts",
    "./answer-groups.ts",
    "./question-quality.ts",
    "./question-select-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const questionSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const questionSourceCount = () => Object.keys(SOURCES).length;

/** 고급 「맞힐 확률 키우기」 기록(win-bench.json)이 기댄 소스: 위 소스에 맞힐 확률 셈과 그 장면 고르기를 더한 것 */
const WIN_SOURCES: Record<string, string> = {
  ...SOURCES,
  ...import.meta.glob(["./win-chance.ts", "./win-select-suite.ts"], {
    query: "?raw",
    import: "default",
    eager: true,
  }),
};

export const winSourceHash = () => sourceHash(WIN_SOURCES);
export const winSourceCount = () => Object.keys(WIN_SOURCES).length;

/**
 * 고급 「평균과 최악」 기록(worst-bench.json)이 기댄 소스: 위 소스(장면과 지름길 표를 「맞힐 확률 키우기」에서 가져온다)에
 * 가장 큰 묶음 셈과 그 장면 고르기를 더한 것
 */
const WORST_SOURCES: Record<string, string> = {
  ...WIN_SOURCES,
  ...import.meta.glob(["./worst-case.ts", "./worst-select-suite.ts"], {
    query: "?raw",
    import: "default",
    eager: true,
  }),
};

export const worstSourceHash = () => sourceHash(WORST_SOURCES);
export const worstSourceCount = () => Object.keys(WORST_SOURCES).length;
