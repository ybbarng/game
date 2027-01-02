// 시험 도우미(시험·bench에서만 불러 쓴다): 「비숍과 나이트로 메이트」 확인 기록(kbnk-checked.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 kbnk-lesson.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.

import { sourceHash } from "../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 표와 견주는 엔진의 한 수 메이트(둘 수 있는 수·메이트 판정), 메이트 거리 표, 수순과 연습 판정, 확인 도구.
 * 연습마다 정해진 수는 기록에 함께 남기고 단위 시험이 지금 값(`kbnkDrillLimits`)과 견준다. 엔진의 rules.ts는 판 크기 상수만 써서 넣지 않는다
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/chess-engine/src/board.ts",
    "../../../../packages/chess-engine/src/puzzle.ts",
    "../../../../packages/chess-ai/src/kbnk.ts",
    "../../../../packages/chess-ai/src/kbnk-line.ts",
    "./kbnk-check-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const kbnkSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const kbnkSourceCount = () => Object.keys(SOURCES).length;
