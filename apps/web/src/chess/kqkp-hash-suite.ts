// 시험 도우미(시험·bench에서만 불러 쓴다): 「퀸 대 폰」 확인 기록(kqkp-checked.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 kqkp-lesson.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.

import { sourceHash } from "../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 칸 이름 읽기(엔진), 표 만들기, 연습 판정과 수순, 연습 수순·출처 판·문제 판과 이기는 칸 규칙, 확인 도구.
 * 강의 글(kqkp-lesson.ts)에서 오는 것은 연습마다 정해진 수뿐이고, 단위 시험이 지금 값(`qpDrillLimits`)과 견준다.
 * 엔진의 rules.ts는 판 크기 상수만 써서 넣지 않는다
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/chess-engine/src/board.ts",
    "../../../../packages/chess-ai/src/tablebase.ts",
    "../../../../packages/chess-ai/src/kqkp.ts",
    "../../../../packages/chess-ai/src/kqkp-line.ts",
    "../../../../packages/chess-ai/src/stop-line.ts",
    "./kqkp-drills.ts",
    "./kqkp-cases.ts",
    "./kqkp-check-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const kqkpSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const kqkpSourceCount = () => Object.keys(SOURCES).length;
