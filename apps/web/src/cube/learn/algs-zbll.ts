// ZBLL 472(ZZ(ZBLL) 해법): 공식 훈련 자료. 경우와 묶음은 `ll-cases.ts` `zbllCatalog`, 고른 공식은 작은 자료 `zbll-algs.json`
// (경우마다 [고른 공식, 갈래], scripts/zbll-picks.mjs가 만듦)에서 읽어 공식 훈련·다 익혔는지 확인·묶음 섞기가 쓰는 꼴
// (`AlgCase`)로 옮긴다(docs/47 16-68). 덩어리·근거가 든 큰 자료(`zbll-picks.json`)는 강·열람 표를 열 때만 불러온다.
// 묶음 값은 ZBLL 묶음 키(「zbll-t3」, COLL 경우 하나 = 묶음 하나). 사이트에서는 강·「더 보기」 자유 훈련으로 열고,
// Cubie 공식 연습에는 넣지 않았다.
import { zbllCatalog } from "./ll-cases";
import type { AlgCase } from "./types";
// 화면 시험(Playwright)이 강 자료를 노드 ESM으로 불러와 JSON 표시가 있어야 한다
import slim from "./zbll-algs.json" with { type: "json" };
import type { ZbllPickKind } from "./zbll-picks";

const SLIM = slim as unknown as Record<string, [string, ZbllPickKind]>;
const { groups, cases } = zbllCatalog();

/** 묶음 이름(묶음 값 = 묶음 키): COLL 경우 이름 그대로(「T 모양 3」) */
export const ZBLL_GROUPS: Record<string, string> = Object.fromEntries(
  groups.map((g) => [g.key, g.coll.name]),
);

/** 경우마다 고른 공식의 갈래(이어 치기·짝·새 공식) */
export const zbllKind = (id: string): ZbllPickKind => {
  const k = SLIM[id]?.[1];
  if (!k) throw new Error(`고른 공식 없음: ${id}`);
  return k;
};

export const ZBLL_CASES: AlgCase[] = cases.map((c) => {
  const alg = SLIM[c.id]?.[0];
  if (!alg) throw new Error(`고른 공식 없음: ${c.id}`);
  return { id: c.id, set: "zbll", name: c.name, group: c.group, algs: [alg] };
});
