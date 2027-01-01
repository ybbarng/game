// 시험 도우미(시험·bench에서만 불러 쓴다): 잡을까 말까 해설이 말하는 한의 수를 읽어 본 판의 지문.
// 판과 수, 읽는 소스뿐 아니라 걸음 수와 견주는 식(trade-reply-suite.ts·trade-reply.strength.ts)도 센다.
// `import.meta.glob`은 부른 파일 자신을 빼므로 읽는 파일과 따로 둔다
import { pointName } from "@game/janggi-engine";

import { sourceHash } from "../lib/source-hash-suite";
import { meanwhileTrades } from "./trade-reply-suite";
import { puzzleKey, reasonSourceHash } from "./wrong-reason-hash-suite";

const READERS: Record<string, string> = import.meta.glob(
  ["./trade-reply-suite.ts", "./trade-reply.strength.ts"],
  { query: "?raw", import: "default", eager: true },
);

/** 지문에 든 읽는 파일 수(경로를 잘못 적으면 줄어든다) */
export const replyReaderCount = () => Object.keys(READERS).length;

/** 문제마다 읽은 판의 지문: 읽는 소스, 판과 정답, 함정, 해설이 말하는 한의 수 */
export const replyKeys = () => {
  const source = reasonSourceHash();
  return Object.fromEntries(
    meanwhileTrades().map(({ puzzle, hit }) => [
      puzzle.id,
      sourceHash({
        ...READERS,
        source,
        puzzle: puzzleKey(puzzle),
        trap: puzzle.trap,
        hit: `${pointName(hit.from)}-${pointName(hit.to)}`,
      }),
    ]),
  );
};
