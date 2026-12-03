import { describe, expect, it } from "vitest";
import { type Ll1Case, ll1Catalog } from "./ll1-cases";
import {
  facelets,
  gripViews,
  type Ll1Look,
  ll1Looks,
  lookHolds,
  lookText,
  STICKER_NAME,
} from "./ll1-recog";

const { olls, cases } = ll1Catalog();
const looks = ll1Looks();
const byId = new Map(cases.map((c) => [c.id, c]));
const lookOf = (id: string): Ll1Look => {
  const l = looks.get(id);
  if (!l) throw new Error(`조건 없음: ${id}`);
  return l;
};
/** OLL 모양마다 경우와 그 경우를 OLL 강처럼 쥘 수 있는 모든 보기의 스티커 글자 */
const groups = olls.map((o) =>
  o.caseIds.map((id) => {
    const c = byId.get(id) as Ll1Case;
    return { c, f: facelets(c.held), views: gripViews(c).map(facelets) };
  }),
);

describe("1LLL 알아보는 조건(ll1-recog.ts)", () => {
  it("3,422경우 모두 조건이 있고, 기준은 노랗지 않은 스티커이며 OLL 모양 안에서 같다", () => {
    expect(looks.size).toBe(3422);
    for (const g of groups) {
      const refs = new Set(g.map((x) => lookOf(x.c.id).ref));
      expect(refs.size, g[0]?.c.oll).toBe(1);
      for (const x of g) expect(x.f[lookOf(x.c.id).ref]).not.toBe("U");
    }
  });

  it("조건은 OLL 강 쥔 모양에서 그 경우에 맞고, 같은 OLL 모양의 다른 경우는 어느 방향으로 쥐어도 맞지 않는다", () => {
    for (const g of groups)
      for (const me of g) {
        const look = lookOf(me.c.id);
        expect(lookHolds(look, me.f), me.c.id).toBe(true);
        const confused = g
          .filter((o) => o !== me && o.views.some((f) => lookHolds(look, f)))
          .map((o) => o.c.id);
        expect(confused, me.c.id).toEqual([]);
      }
  });

  it("조건 하나라도 빼면 같은 OLL 모양의 다른 경우와 헷갈린다(군더더기 조건이 없다)", () => {
    for (const g of groups)
      for (const me of g) {
        const look = lookOf(me.c.id);
        const drops: Ll1Look[] = [
          ...look.same.map((s) => ({
            ...look,
            same: look.same.filter((x) => x !== s),
          })),
          ...look.opp.map((s) => ({
            ...look,
            opp: look.opp.filter((x) => x !== s),
          })),
        ];
        for (const d of drops)
          expect(
            g.some((o) => o !== me && o.views.some((f) => lookHolds(d, f))),
            me.c.id,
          ).toBe(true);
      }
  });

  it("글은 스티커 이름과 「같은 색·맞은편 색」으로 닫힌다", () => {
    const c = cases.find((x) => x.id === "ll1-o2-ua-0") as Ll1Case;
    const look = lookOf(c.id);
    const text = lookText(look);
    expect(text).toContain(`${STICKER_NAME[look.ref]}과`);
    for (const s of [...look.same, ...look.opp])
      expect(text).toContain(STICKER_NAME[s] as string);
    expect(text).toMatch(/같은 색이에요\. .*맞은편 색이에요\.$/);
    for (const l of looks.values())
      expect(lookText(l)).toMatch(/(같은|맞은편) 색이에요\.$/);
  });
});
