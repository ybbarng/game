// ZBLL 472경우의 고른 공식(docs/59 3-3절, docs/47 16-66). 고르기는 scripts/zbll-picks.mjs가 하고(입력은 공식 후보
// zbll-candidates.json), 여기는 그 결과(zbll-picks.json)를 화면·강이 쓰는 꼴로 내보낸다.
//
// kind
// - combo: ZZ 해법 강에서 배운 공식(2단계 OLL·PLL, COLL)과 그 거꾸로·거울 하나나 둘을 윗면 돌리기 하나로 이은 것.
//   `refs`가 근거(「2look-oll-26 + U + 2look-oll-26:거꾸로」, 이름 풀이는 zbll-known.ts `refAlg`·`refName`). 전체 OLL·PLL
//   (CFOP 강)은 ZZ로 오는 사람이 배우지 않았으니 쓰지 않는다(HQ 결정 2026-12-03, 1LLL에서는 써도 된다).
// - pair: 무리 안 다른 경우(`from`)의 공식을 거꾸로·거울로 친 것.
// - new: 새로 외울 공식. 엔진 탐색 후보를 사람이 치는 꼴(R U F L과 두 층 r l f u, B·D 면 없음)로 옮겨 적은 것과 앞에서
//   배운 공식을 짧은 수로 감싼 것 가운데 덩어리로 나뉘고 되풀이가 보이는 것을 먼저 골랐다(zbll-chunks.ts `memoCost`).
// 모든 공식은 모든 면 돌리기 최단 + 4수 안이다(시험 `zbll-picks.test.ts`가 엔진으로 본다).
import type { AlgChunk } from "./zbll-chunks";
// 화면 시험(Playwright)이 강 자료를 노드 ESM으로 불러와 JSON 표시가 있어야 한다
import data from "./zbll-picks.json" with { type: "json" };

export type ZbllPickKind = "combo" | "pair" | "new";
export type PairRelation = "inverse" | "mirror" | "inverse-mirror";

export interface ZbllPick {
  kind: ZbllPickKind;
  alg: string;
  /** COLL 강 쥔 모양에서 공식 앞에 칠 윗면 돌리기 */
  pre: "" | "U" | "U2" | "U'";
  /** 공식 뒤 윗면 돌리기(쥔 모양에서 pre + 공식 다음 이것까지 치면 다 맞는다) */
  post: "" | "U" | "U2" | "U'";
  /** 수(반 바퀴·두 층 돌리기 한 수, M 두 수) */
  len: number;
  /** 모든 면 돌리기 최단 */
  opt: number;
  /** 덩어리와 설명(이어 치면 공식과 같은 일을 한다) */
  chunks: AlgChunk[];
  refs?: string;
  from?: [string, PairRelation];
  /** new: 어디서 왔나(탐색한 수 묶음, 「+」는 후보 늘리기, wrap은 앞에서 배운 공식을 감싼 꼴) */
  source?: string;
}

export const ZBLL_PICKS = data.cases as unknown as Record<string, ZbllPick>;
export const ZBLL_PICK_STATS = data.stats;
