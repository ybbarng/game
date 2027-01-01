// 시험 도우미(시험·bench에서만 불러 쓴다): 「네 곳의 역끝내기」 기록(four-reverse-checked.json)의 지문.
// 확인하는 계산(four-reverse-check-suite.ts)과 파일을 나눠, 확인 기준이 바뀌어도 지문이 달라지게 한다
// (`import.meta.glob`은 자기 파일을 읽지 못한다)
import { sourceHash } from "../lib/source-hash-suite";

/** 결과를 정하는 소스: 엔진 판·끝내기 읽기·수 두기·처음 판 만들기, 패 찾기, 확인 기준 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/baduk-engine/src/board.ts",
    "../../../../packages/baduk-engine/src/puzzle.ts",
    "../../../../packages/baduk-engine/src/match.ts",
    "../../../../packages/baduk-engine/src/scenario.ts",
    "./ko-free.ts",
    "./four-reverse-check-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

export const fourReverseSourceHash = () => sourceHash(SOURCES);
export const fourReverseSourceCount = () => Object.keys(SOURCES).length;
