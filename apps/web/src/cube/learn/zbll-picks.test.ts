import { describe, expect, it } from "vitest";
import {
  caseKey,
  LL_SOLVED,
  type Ll,
  llInverse,
  llKey,
  llMirror,
  llMul,
  llOfAlg,
  mirrorAlg,
  pairFamilies,
  zbllCatalog,
} from "./ll-cases";
import { invertAlg } from "./notation";
import { htm, refAlg, refIsBasic, usesBD } from "./zbll-known";
import { ZBLL_PICK_STATS, ZBLL_PICKS, type ZbllPick } from "./zbll-picks";

const { cases } = zbllCatalog();
const U = llOfAlg("U");
const UP: Ll[] = [LL_SOLVED, U, llMul(U, U), llMul(llMul(U, U), U)];
const PRE = ["", "U", "U2", "U'"];
const SOLVED = llKey(LL_SOLVED);
const pickOf = (id: string): ZbllPick => {
  const p = ZBLL_PICKS[id];
  if (!p) throw new Error(`고른 공식 없음: ${id}`);
  return p;
};
/** 쥔 모양에서 앞 윗면 돌리기 + 공식(+ 끝 윗면 돌리기)으로 다 맞나 */
const solvesHeld = (held: Ll, pre: string, alg: string) => {
  const s = llMul(llMul(held, UP[PRE.indexOf(pre)] as Ll), llOfAlg(alg));
  return UP.some((u) => llKey(llMul(s, u)) === SOLVED);
};
const TRANSFORM: Record<string, (a: string) => string> = {
  inverse: invertAlg,
  mirror: mirrorAlg,
  "inverse-mirror": (a) => invertAlg(mirrorAlg(a)),
};

describe("ZBLL 고른 공식(zbll-picks.ts)", () => {
  it("472경우마다 공식 하나가 있고, COLL 강 쥔 모양에서 적힌 앞 윗면 돌리기 다음 치면 그 경우를 푼다(엔진)", () => {
    expect(Object.keys(ZBLL_PICKS).sort()).toEqual(
      cases.map((c) => c.id).sort(),
    );
    for (const c of cases) {
      const p = pickOf(c.id);
      expect(solvesHeld(c.held, p.pre, p.alg), `${c.id} ${p.alg}`).toBe(true);
    }
  });

  it("길이는 적힌 수 그대로이고 최단 + 4수 안, B·D 면은 쓰지 않는다", () => {
    for (const c of cases) {
      const p = pickOf(c.id);
      expect(htm(p.alg), c.id).toBe(p.len);
      expect(p.len - p.opt, c.id).toBeGreaterThanOrEqual(0);
      expect(p.len - p.opt, c.id).toBeLessThanOrEqual(4);
      expect(usesBD(p.alg), `${c.id} ${p.alg}`).toBe(false);
    }
  });

  it("이어 치기는 근거(앞에서 배운 공식과 윗면 돌리기)를 이으면 고른 공식과 같은 일을 하고, basic은 ZZ 강에서 배운 공식만 쓴다", () => {
    for (const c of cases) {
      const p = pickOf(c.id);
      if (p.kind !== "combo") continue;
      const parts = (p.refs as string)
        .split(" + ")
        .map((r) => (PRE.includes(r) ? r : refAlg(r)));
      expect(llKey(llOfAlg(parts.join(" "))), c.id).toBe(llKey(llOfAlg(p.alg)));
      const refs = (p.refs as string)
        .split(" + ")
        .filter((r) => !PRE.includes(r));
      expect(refs.every(refIsBasic), c.id).toBe(p.basic);
    }
  });

  it("짝은 무리 안 이어 치기·새 공식을 거꾸로·거울로 친 것이고, 무리마다 모두 이어 치기이거나 새 공식 하나 + 짝이다", () => {
    const byKey = new Map(cases.map((c) => [c.key, c]));
    const fams = pairFamilies(new Map(cases.map((c) => [c.key, c.held])));
    expect(fams).toHaveLength(163);
    for (const fam of fams) {
      const ps = fam.map((k) => pickOf(byKey.get(k)?.id as string));
      const kinds = new Set(ps.map((p) => p.kind));
      if (kinds.has("combo")) expect([...kinds]).toEqual(["combo"]);
      else expect(ps.filter((p) => p.kind === "new")).toHaveLength(1);
    }
    for (const c of cases) {
      const p = pickOf(c.id);
      if (p.kind !== "pair") continue;
      const [src, rel] = p.from as [string, string];
      const s = pickOf(src);
      expect(s.kind, c.id).not.toBe("pair");
      expect(p.alg, c.id).toBe(TRANSFORM[rel]?.(s.alg));
      const srcHeld = cases.find((x) => x.id === src)?.held as Ll;
      const want =
        rel === "inverse"
          ? caseKey(llInverse(srcHeld))
          : rel === "mirror"
            ? caseKey(llMirror(srcHeld))
            : caseKey(llMirror(llInverse(srcHeld)));
      expect(c.key, c.id).toBe(want);
    }
  });

  it("숫자: 이어 치기 307(ZZ 강 공식만 265), 새 공식 58과 그 짝 107, 평균 13.86수·최장 18수", () => {
    const ps = Object.values(ZBLL_PICKS);
    const n = (k: string) => ps.filter((p) => p.kind === k).length;
    expect([n("combo"), n("new"), n("pair")]).toEqual([307, 58, 107]);
    expect(ps.filter((p) => p.kind === "combo" && p.basic)).toHaveLength(265);
    const avg = ps.reduce((s, p) => s + p.len, 0) / ps.length;
    expect(+avg.toFixed(2)).toBe(13.86);
    expect(Math.max(...ps.map((p) => p.len))).toBe(18);
    expect(ZBLL_PICK_STATS.lenAverage).toBe(13.86);
  });
});
