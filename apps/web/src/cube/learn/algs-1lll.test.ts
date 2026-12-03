import { describe, expect, it } from "vitest";
import {
  LL1_GROUPS,
  LL1_IDS,
  LL1_OLLS,
  ll1Alg,
  ll1AlgCases,
  ll1Name,
  ll1Parse,
  ll1Role,
} from "./algs-1lll";
import { mirrorAlg } from "./ll-cases";
import { ll1Catalog } from "./ll1-cases";
import { type Ll1Pick, ll1PicksNow, ll1TeachRoles } from "./ll1-picks";
import { invertAlg } from "./notation";

const { olls, cases } = ll1Catalog();

describe("1LLL 작은 자료(algs-1lll.ts, scripts/ll1-slim.mjs)", () => {
  it("id 목록은 경우 목록과 OLL 차례·경우 차례·묶음까지 같다", () => {
    expect(LL1_OLLS.map((o) => o.oll)).toEqual(olls.map((o) => o.id));
    expect(LL1_OLLS.map((o) => o.bundle)).toEqual(olls.map((o) => o.bundle));
    expect(LL1_OLLS.map((o) => o.caseIds)).toEqual(olls.map((o) => o.caseIds));
    expect(LL1_IDS.length).toBe(3422);
  });

  it("id에서 읽은 이름·OLL·남는 PLL·그 앞 윗면 돌리기가 경우 목록과 같다", () => {
    for (const c of cases) {
      expect(ll1Name(c.id)).toBe(c.name);
      expect(ll1Parse(c.id)).toEqual({
        oll: c.oll,
        pll: c.pll,
        pllPre: c.pllPre,
      });
    }
  });

  it("공식 자료는 고른 공식(묶음 파일)의 공식 앞 윗면 돌리기·공식과 같다", () => {
    for (const c of cases) {
      const p = ll1PicksNow(c.bundle)?.[c.id];
      expect(ll1Alg(c.id), c.id).toEqual({ pre: p?.pre, alg: p?.alg });
    }
  });

  it("강에서 가르치는 갈래: 이어 치기는 자료 그대로, 무리마다 배우는 차례가 가장 앞선 경우 하나가 외우는 공식이고 나머지 짝은 그 공식을 거꾸로·거울로 친 것이다", () => {
    const all: Record<string, Ll1Pick> = {};
    for (const c of cases) all[c.id] = ll1PicksNow(c.bundle)?.[c.id] as Ll1Pick;
    // 생성 스크립트가 적어 둔 갈래 = 지금 고른 공식으로 다시 정한 갈래
    const again = ll1TeachRoles(LL1_IDS, all);
    for (const id of LL1_IDS) expect(ll1Role(id), id).toEqual(again.get(id));
    const at = new Map(LL1_IDS.map((id, i) => [id, i]));
    const turn = {
      inverse: invertAlg,
      mirror: mirrorAlg,
      "inverse-mirror": (a: string) => invertAlg(mirrorAlg(a)),
    };
    let news = 0;
    let pairs = 0;
    for (const id of LL1_IDS) {
      const r = ll1Role(id);
      expect(r.role === "combo", id).toBe(all[id]?.kind === "combo");
      if (r.role === "new") news++;
      if (r.role !== "pair") continue;
      pairs++;
      expect(ll1Role(r.src).role, id).toBe("new");
      expect(at.get(r.src) as number, id).toBeLessThan(at.get(id) as number);
      expect(turn[r.rel](ll1Alg(r.src).alg), id).toBe(ll1Alg(id).alg);
    }
    expect([news, pairs]).toEqual([336, 707]);
  });

  it("훈련 묶음 경우는 3,422이고 묶음 값은 OLL, 묶음 이름은 「OLL 33」", () => {
    const list = ll1AlgCases();
    expect(list.length).toBe(3422);
    expect(list.find((c) => c.id === "ll1-o33-ua-ui")).toEqual({
      id: "ll1-o33-ua-ui",
      set: "1lll",
      name: "OLL 33 + U' + Ua퍼뮤",
      group: "oll-33",
      algs: [ll1Alg("ll1-o33-ua-ui").alg],
    });
    expect(LL1_GROUPS["oll-33"]).toBe("OLL 33");
    expect(Object.keys(LL1_GROUPS).length).toBe(50);
  });
});
