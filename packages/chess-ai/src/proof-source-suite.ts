// 시험 도우미(시험·bench에서만 불러 쓴다): 끝내기 증명 기록 둘(rook-ending-proofs.json·outside-pawn-proofs.json)이 기댄 소스의 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 proof-source.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.
// 엔진의 rules.ts는 판 크기 상수만 써서 넣지 않는다.
import { sourceHash } from "../../../apps/web/src/lib/source-hash-suite";
import board from "../../chess-engine/src/board.ts?raw";
import kpk from "./kpk.ts?raw";
import krpkr from "./krpkr.ts?raw";
import kxk from "./kxk.ts?raw";
import lucenaTable from "./lucena-table.ts?raw";
import outsideBench from "./outside-pawn.strength.ts?raw";
import pawnEnding from "./pawn-ending.ts?raw";
import queenEnding from "./queen-ending.ts?raw";
import rookBench from "./rook-ending.strength.ts?raw";
import rookEnding from "./rook-ending.ts?raw";

/** 룩 끝내기: 방법과 표본 판, 판 읽기, 폰이나 기물 하나만 남은 판의 답, 루세나 승패표, 기록을 만드는 bench, 엔진의 판 */
export const rookProofSource = () =>
  sourceHash({ board, kpk, krpkr, kxk, lucenaTable, rookEnding, rookBench });

/** 바깥 패스 폰: 킹과 폰 판 읽기, 퀸이 된 뒤 읽기, 폰이나 기물 하나만 남은 판의 답, 기록을 만드는 bench, 엔진의 둘 수 있는 수 */
export const outsideProofSource = () =>
  sourceHash({ board, kpk, kxk, outsideBench, pawnEnding, queenEnding });
