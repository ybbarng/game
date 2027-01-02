// 시험 도우미(시험·bench에서만 불러 쓴다): 기물을 얻는 전술 문제 모두(포크~중간 수와 둘째 묶음)의 기물 셈 확인
// 기록(tactics-material-checked.json)이 기댄 소스의
// 내용 지문. 소스가 바뀌면 기록이 낡았으니, 단위 시험(tactics-suite.ts `material`)이 지문을 견주어 bench를 다시 돌리라고 실패한다.
// 문제 판은 지문 대신 기록에 판·정답을 함께 적어 견준다(소개 글만 고쳐서는 기록이 낡지 않게).

import { sourceHash } from "../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 기물 값만 센 탐색, 주된 수순 확인, 전술 판정, 기록을 만드는 bench, 엔진의 둘 수 있는 수와 메이트 판정,
 * 얕은 탐색과 기물 값·메이트 값, 한 칸에서 주고받는 셈. 엔진의 rules.ts는 판 크기 상수만 써서 넣지 않는다
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "./material-line.ts",
    "./tactic-gain.ts",
    "./tactics.ts",
    "./tactics-material.strength.ts",
    "../../../../packages/chess-engine/src/board.ts",
    "../../../../packages/chess-engine/src/puzzle.ts",
    "../../../../packages/chess-ai/src/mate.ts",
    "../../../../packages/chess-ai/src/search.ts",
    "../../../../packages/chess-ai/src/see.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const tacticsMaterialSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const tacticsMaterialSourceCount = () => Object.keys(SOURCES).length;
