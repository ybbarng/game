import { describe, expect, it } from "vitest";
import { type Ll, zbllCatalog } from "./ll-cases";
import {
  bhKey,
  compareRecog,
  otherHolds,
  type TranRule,
  topRowColors,
  tranFind,
  tranRef,
  tranRule,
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

  it("Tran 꼴 조건(같은 색·맞은편 색 엣지 블럭의 옆)은 경우마다 쥔 모양에서 맞고, 같은 묶음 다른 경우의 쥔 모양에서는 맞지 않는다", () => {
    for (const g of groups) {
      const rules = g.caseIds.map((id) => tranRule(heldOf(id)));
      for (const [i, id] of g.caseIds.entries()) {
        const r = rules[i] as TranRule;
        const t = tranFind(heldOf(id), r.ref);
        expect([t.same, t.opp], id).toEqual([r.same, r.opp]);
        const others = g.caseIds.filter((o) => {
          if (o === id) return false;
          const u = tranFind(heldOf(o), r.ref);
          return u.same === r.same && u.opp === r.opp;
        });
        expect(others, id).toEqual([]);
      }
    }
  });

  it("조건 하나(같은 색 엣지 블럭의 옆)만으로는 묶음 안을 가르지 못해 둘 다 필요하다", () => {
    const g = groups[0];
    const sames = new Set(g?.caseIds.map((id) => tranRule(heldOf(id)).same));
    expect(sames.size).toBeLessThan(g?.caseIds.length ?? 0);
  });

  it("같은 경우를 다른 방향으로 쥐어도 COLL 쥐는 법·알아보는 조건이 맞는 보기(16개, H 모양 두 묶음)에서 Tran 꼴 글이 다른 경우를 가리키지 않는다", () => {
    let views = 0;
    for (const g of groups) {
      const sig = new Map(
        g.caseIds.map((id) => {
          const r = tranRule(heldOf(id));
          return [`${r.same}${r.opp}`, id];
        }),
      );
      for (const id of g.caseIds)
        for (const v of otherHolds(heldOf(id), g.coll.spot)) {
          views++;
          const r = tranRule(v);
          const who = sig.get(`${r.same}${r.opp}`);
          expect(who === undefined || who === id, `${g.key} ${id}`).toBe(true);
        }
    }
    expect(views).toBe(16);
  });

  it("Tran 꼴 글은 쥔 모양의 기준 스티커와 두 옆을 문장으로 닫는다", () => {
    expect(tranRule(heldOf("zbll-t3-ua-b")).say).toBe(
      "옆 스티커가 앞면 오른쪽 끝과 같은 색인 엣지 블럭이 앞에, 맞은편 색인 엣지 블럭이 왼쪽에 있어요.",
    );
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
