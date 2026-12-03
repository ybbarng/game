import { describe, expect, it } from "vitest";
import { LL_PICKS } from "./full-ll-picks";
import {
  allLlCases,
  caseKey,
  edgesOriented,
  LL_SOLVED,
  type Ll,
  llKey,
  llMul,
  llOfAlg,
  pairFamilies,
} from "./ll-cases";
import { LL1_BUNDLES, ll1Catalog, orientOf } from "./ll1-cases";
import { ll1Preview } from "./ll1-picks";

const { olls, cases } = ll1Catalog();
const U = llOfAlg("U");
const UP: Ll[] = [LL_SOLVED, U, llMul(U, U), llMul(llMul(U, U), U)];
const TURN: Record<string, Ll> = {
  "": UP[0] as Ll,
  U: UP[1] as Ll,
  U2: UP[2] as Ll,
  "U'": UP[3] as Ll,
};
const SOLVED = llKey(LL_SOLVED);
const effOf = new Map<string, Ll>();
const eff = (alg: string) => {
  let e = effOf.get(alg);
  if (!e) {
    e = llOfAlg(alg);
    effOf.set(alg, e);
  }
  return e;
};
const pickAlg = (id: string) =>
  LL_PICKS.find((p) => p.id === id)?.alg as string;

describe("1LLL 경우 목록(ll1-cases.ts)", () => {
  it("엣지 블럭이 뒤집힌 1LLL 경우 3,422가 한 번씩, 묶음 일곱에 나뉜다(점 494·T·네모·C·W 576·코너 블럭만 맞음·P 400·가로줄·물고기 512·기사·어색한 576·L 432·번개 432)", () => {
    const want = [...allLlCases()]
      .filter(([, s]) => !edgesOriented(s))
      .map(([k]) => k)
      .sort();
    expect(cases.map((c) => c.key).sort()).toEqual(want);
    expect(new Set(cases.map((c) => c.id)).size).toBe(3422);
    expect(new Set(cases.map((c) => c.name)).size).toBe(3422);
    expect(
      LL1_BUNDLES.map((b) => cases.filter((c) => c.bundle === b.key).length),
    ).toEqual([494, 576, 400, 512, 576, 432, 432]);
  });

  it("OLL 50개가 묶음마다 OLL 강 차례대로 들고, 대칭인 OLL(1·20·55·56·57)만 쥐는 방향이 여럿이다", () => {
    expect(olls).toHaveLength(50);
    expect(
      olls
        .filter((o) => o.views > 1)
        .map((o) => o.id)
        .sort(),
    ).toEqual(["oll-1", "oll-20", "oll-55", "oll-56", "oll-57"]);
    for (const o of olls)
      expect(o.caseIds.length, o.id).toBe(
        o.id === "oll-20" ? 22 : o.views > 1 ? 40 : 72,
      );
  });

  it("쥔 모양은 그 경우이고 그 OLL 강 쥔 모양과 방향 무늬가 같다", () => {
    for (const c of cases) {
      expect(caseKey(c.held), c.id).toBe(c.key);
      expect(orientOf(c.held), c.id).toBe(
        olls.find((o) => o.id === c.oll)?.orient,
      );
    }
  });

  it("이름대로 치면 풀린다: 쥔 모양에서 OLL 공식 → 윗면 돌리기 → PLL 공식 → 끝 윗면 돌리기(미리 읽기 대안과 같은 차례)", () => {
    for (const c of cases) {
      let s = llMul(c.held, eff(pickAlg(c.oll)));
      if (c.pll) s = llMul(llMul(s, TURN[c.pllPre] as Ll), eff(pickAlg(c.pll)));
      expect(llKey(llMul(s, TURN[c.after] as Ll)), c.id).toBe(SOLVED);
    }
  });

  it("미리 읽기 대안(ll1Preview)은 이어 친 공식이 차례와 같은 일을 하고 그 경우를 푼다", () => {
    for (const c of cases) {
      const p = ll1Preview(c);
      expect(llKey(eff(p.alg)), c.id).toBe(
        llKey(eff(p.steps.map((x) => x.moves).join(" "))),
      );
      const s = llMul(llMul(c.held, eff(p.alg)), TURN[p.after] as Ll);
      expect(llKey(s), c.id).toBe(SOLVED);
      expect(
        p.steps.every((x) => x.say.endsWith(".")),
        c.id,
      ).toBe(true);
    }
    const ua = cases.find((c) => c.id === "ll1-o2-ua-ui");
    expect(ua?.name).toBe("OLL 2 + U' + Ua퍼뮤");
    expect(ll1Preview(ua as (typeof cases)[number]).steps).toHaveLength(3);
  });

  it("거꾸로·거울 무리는 1,035개이고 무리 밖으로 나가지 않는다", () => {
    const keys = new Set(cases.map((c) => c.key));
    const fams = pairFamilies(new Map(cases.map((c) => [c.key, c.held])));
    expect(fams).toHaveLength(1035);
    expect(fams.every((f) => f.every((k) => keys.has(k)))).toBe(true);
  });
});
