// 시험 도우미(시험·bench에서만 불러 쓴다): 비김 도움말 기록(stop-hint-moves.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 stop-hint.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.
// `import.meta.glob`은 부르는 파일 자신을 빼므로, 기록을 만드는 stop-hint-suite.ts에 두지 않는다.

import { sourceHash } from "../lib/source-hash-suite";
import { kqkpSourceHash } from "./kqkp-hash-suite";
import { krkpSourceHash } from "./krkp-hash-suite";

/** 두 표·연습 수순(아래에서 더한다) 말고 결과를 정하는 소스: 연습의 판정·흑의 응수·방법, 기록을 만드는 도구 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "./endgame.ts",
    "./kqkp-lesson.ts",
    "./krkp-lesson.ts",
    "./stop-hint-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 지문(주석·빈 줄을 뺀 코드만 센다, 공용 `sourceHash`) */
export const stopHintSourceHash = () =>
  [kqkpSourceHash(), krkpSourceHash(), sourceHash(SOURCES)].join("-");

/** 이 파일이 더한 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const stopHintSourceCount = () => Object.keys(SOURCES).length;
