// ZBLL 472(ZZ(ZBLL) 해법): 공식 훈련 자료. 고른 공식·덩어리는 `zbll-picks.ts`, 경우와 묶음은 `ll-cases.ts` `zbllCatalog`에
// 있고, 여기는 공식 훈련·다 익혔는지 확인·묶음 섞기가 쓰는 꼴(`AlgCase`)로 옮긴다(docs/47 16-67). 묶음 값은 ZBLL 묶음 키
// (「zbll-t3」, COLL 경우 하나 = 묶음 하나). 사이트에서는 강·「더 보기」 자유 훈련으로 열고, Cubie 공식 연습에는 넣지 않았다.
import { zbllCatalog } from "./ll-cases";
import type { AlgCase } from "./types";
import { ZBLL_PICKS } from "./zbll-picks";

const { groups, cases } = zbllCatalog();

/** 묶음 이름(묶음 값 = 묶음 키): COLL 경우 이름 그대로(「T 모양 3」) */
export const ZBLL_GROUPS: Record<string, string> = Object.fromEntries(
  groups.map((g) => [g.key, g.coll.name]),
);

export const ZBLL_CASES: AlgCase[] = cases.map((c) => {
  const p = ZBLL_PICKS[c.id];
  if (!p) throw new Error(`고른 공식 없음: ${c.id}`);
  return { id: c.id, set: "zbll", name: c.name, group: c.group, algs: [p.alg] };
});
