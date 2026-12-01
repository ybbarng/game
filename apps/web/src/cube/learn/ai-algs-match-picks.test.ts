// 자동 맞추기 공식 표(@game/cube-ai `algs.ts`의 OLL·PLL)가 CFOP 강에서 가르치는 고른 공식(full-ll-picks.ts `alg`)과
// 같은지 본다(2026-12-02). 다르면 홈 시연·CFOP 강 시연이 강에서 배운 것과 다른 공식을 보인다(옛 Gd `R U R' U' D … D'`).
// 공식 표가 경우마다 하나씩 빠짐없이 푸는지는 cube-ai `algs.test.ts`가 본다.
import { OLL, PLL } from "@game/cube-ai";
import { describe, expect, it } from "vitest";
import { LL_PICKS } from "./full-ll-picks";

const pickAlg = (id: string) => LL_PICKS.find((p) => p.id === id)?.alg;

describe("자동 맞추기 공식 표 = CFOP 강의 고른 공식", () => {
  it("OLL 1~57은 번호마다 고른 공식과 같다", () => {
    expect(OLL).toHaveLength(57);
    const differ = OLL.flatMap((alg, i) =>
      pickAlg(`oll-${i + 1}`) === alg ? [] : [`OLL ${i + 1}: ${alg}`],
    );
    expect(differ).toEqual([]);
  });

  it("PLL 21은 이름마다 고른 공식과 같다", () => {
    expect(PLL).toHaveLength(21);
    const differ = PLL.flatMap(([name, alg]) =>
      pickAlg(`pll-${name.toLowerCase()}`) === alg ? [] : [`${name}: ${alg}`],
    );
    expect(differ).toEqual([]);
  });
});
