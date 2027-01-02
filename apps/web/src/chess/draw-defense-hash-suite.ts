// 시험 도우미(시험·bench에서만 불러 쓴다): 「스테일메이트로 비기는 수비」 확인 기록(draw-defense-checked.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 draw-defense-quiz.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.

import { sourceHash } from "../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 엔진의 둘 수 있는 수, 증명 탐색, 표 만들기와 표 읽기, 메이트 값, 문제 판, 확인 도구
 * (화면 판정은 결과를 정하지 않아 뺀다). 엔진의 rules.ts는 판 크기 상수만 써서 넣지 않는다
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/chess-engine/src/board.ts",
    "../../../../packages/chess-ai/src/proof.ts",
    "../../../../packages/chess-ai/src/tablebase.ts",
    "../../../../packages/chess-ai/src/tablebase-probe.ts",
    "../../../../packages/chess-ai/src/mate.ts",
    "./draw-defense-cases.ts",
    "./draw-defense-check-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const drawDefenseSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const drawDefenseSourceCount = () => Object.keys(SOURCES).length;
