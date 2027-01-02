// 시험 도우미(시험·bench에서만 불러 쓴다): 끝없는 체크 기록(tactics-endless-checked.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 tactics-endless.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.
// 문제 판·정답·해설의 수는 지문 대신 기록에 함께 적어 견준다(글만 고쳐서는 기록이 낡지 않게).

import { sourceHash } from "../lib/source-hash-suite";

/**
 * 결과를 정하는 소스: 판을 펼쳐 세는 도구, 기록을 만드는 bench, 엔진의 둘 수 있는 수, 기물 값(search.ts의 `material`).
 * 엔진의 rules.ts는 판 크기 상수만 써서 넣지 않는다
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "./tactic-endless-suite.ts",
    "./tactics-endless.strength.ts",
    "../../../../packages/chess-engine/src/board.ts",
    "../../../../packages/chess-ai/src/search.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const tacticsEndlessSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const tacticsEndlessSourceCount = () => Object.keys(SOURCES).length;
