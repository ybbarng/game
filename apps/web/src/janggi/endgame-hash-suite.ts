// 시험 도우미(시험·bench에서만 불러 쓴다): 장기 끝내기 승패표 기록(endgame-table-checked.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 endgame-record.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.

import { sourceHash } from "../lib/source-hash-suite";

/** 결과를 정하는 소스: 표 만들기, 빠른 판(기물 길), 엔진 규칙으로 다시 세는 확인 도구 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/janggi-ai/src/endgame-table.ts",
    "../../../../packages/janggi-ai/src/endgame-check.ts",
    "../../../../packages/janggi-ai/src/fast-board.ts",
    "../../../../packages/janggi-engine/src/board.ts",
    "./endgame-groups.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const endgameSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const endgameSourceCount = () => Object.keys(SOURCES).length;
