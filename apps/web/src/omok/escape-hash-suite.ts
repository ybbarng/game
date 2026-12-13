// 시험 도우미(시험·bench에서만 불러 쓴다): 금지에서 빠져나오기 증명 기록(escape-proof.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 study-escape.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.
// 파일 자신은 glob에 잡히지 않아(불러오는 파일은 빠진다) 증명 파일과 따로 둔다.

import { sourceHash } from "../lib/source-hash-suite";

/** 결과를 정하는 소스: 엔진 판·금지 판정, 양쪽 모든 수 읽기, 증명 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/omok-engine/src/board.ts",
    "../../../../packages/omok-engine/src/rules.ts",
    "./forced-win-suite.ts",
    "./escape-proof-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const escapeSourceHash = () => sourceHash(SOURCES);

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const escapeSourceCount = () => Object.keys(SOURCES).length;

/** 함정 기록(escape-trap-proof.json)의 결과를 정하는 소스: 엔진 판·금지 판정, 양쪽 모든 수 읽기, 함정 증명 */
const TRAP_SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/omok-engine/src/board.ts",
    "../../../../packages/omok-engine/src/rules.ts",
    "./forced-win-suite.ts",
    "./escape-trap-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 함정 기록 소스 지문 */
export const trapSourceHash = () => sourceHash(TRAP_SOURCES);

/** 함정 기록 지문에 든 소스 파일 수 */
export const trapSourceCount = () => Object.keys(TRAP_SOURCES).length;
