import { describe, expect, it } from "vitest";
import { type Ll, zbllCatalog } from "./ll-cases";
import {
  bhKey,
  compareRecog,
  topRowColors,
  tranFind,
  tranRef,
} from "./zbll-recog";

const { groups, cases } = zbllCatalog();
const heldOf = (id: string): Ll => {
  const c = cases.find((x) => x.id === id);
  if (!c) throw new Error(`경우 없음: ${id}`);
  return c.held;
};

describe("ZBLL 엣지 꼴 가르기 두 체계(zbll-recog.ts)", () => {
  it("쥔 모양의 옆면 윗줄 스티커: 엣지 맞음 경우는 엣지 스티커 넷이 모두 다른 색이고 위 층 색이 없다", () => {
    const colors = Object.values(topRowColors(heldOf("zbll-t2-none")).edge);
    expect(new Set(colors).size).toBe(4);
    expect(colors).not.toContain("U");
  });

  it("Tran 꼴 기준 스티커는 묶음 안에서 같고, 기준 색·맞은편 색 엣지 블럭은 서로 다른 옆에 있다", () => {
    for (const g of groups) {
      const refs = new Set(g.caseIds.map((id) => tranRef(heldOf(id))));
      expect(refs.size, g.key).toBe(1);
      const [ref] = [...refs];
      if (!ref) continue;
      for (const id of g.caseIds) {
        const t = tranFind(heldOf(id), ref);
        expect(t.same, id).not.toBe(t.opp);
      }
    }
  });

  it("BH 꼴 열쇠(앞면 가운데·오른쪽 면 가운데 색)는 묶음 안 경우마다 다르다", () => {
    for (const g of groups) {
      const keys = new Set(g.caseIds.map((id) => bhKey(heldOf(id))));
      expect(keys.size, g.key).toBe(g.caseIds.length);
    }
  });

  it("견준 숫자: 둘 다 40묶음을 가르고, BH는 늘 앞·오른쪽만 보지만 글이 닫히는 묶음은 25, Tran은 40묶음 모두 닫히지만 앞·오른쪽만으로 끝나는 경우는 80", () => {
    expect(compareRecog()).toEqual({
      bh: {
        groupsSeparated: 40,
        closedGroups: 25,
        stickersAverage: 4,
        frontOnly: 472,
        nameable: 330,
        cases: 472,
      },
      tran: {
        groupsSeparated: 40,
        closedGroups: 40,
        stickersAverage: 3.83,
        frontOnly: 80,
        nameable: 472,
        cases: 472,
      },
    });
  });
});
