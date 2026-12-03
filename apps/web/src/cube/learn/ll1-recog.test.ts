import { describe, expect, it } from "vitest";
import { LL1_OLLS, ll1Alg } from "./algs-1lll";
import { caseKey, LL_SOLVED, type Ll, llKey, llMul, llOfAlg } from "./ll-cases";
import { ll1Catalog } from "./ll1-cases";
import {
  facelets,
  formHolds,
  formText,
  identify,
  ll1Held,
  ll1OllLook,
  STICKER_NAME,
  unitText,
} from "./ll1-recog";

const { cases } = ll1Catalog();
const U = llOfAlg("U");
const UP: Ll[] = [LL_SOLVED, U, llMul(U, U), llMul(llMul(U, U), U)];
const PRE = ["", "U", "U2", "U'"];
const SOLVED = llKey(LL_SOLVED);
const orient = (a: Ll) => `${a.co.join("")}${a.eo.join("")}`;
/** OLL 강처럼 쥘 수 있는 모든 방향(방향 무늬가 같은 윗면 돌리기) */
const gripViews = (held: Ll) =>
  UP.map((u) => llMul(held, u)).filter((v) => orient(v) === orient(held));
const solvesFrom = (v: Ll, pre: string, alg: string) => {
  const s = llMul(llMul(v, UP[PRE.indexOf(pre)] as Ll), llOfAlg(alg));
  return UP.some((u) => llKey(llMul(s, u)) === SOLVED);
};

describe("1LLL 알아보는 두 걸음(ll1-recog.ts)", () => {
  it("고른 공식으로 만든 그림은 경우 목록의 그 경우이고 OLL 강 쥔 무늬다", () => {
    for (const c of cases) {
      const h = ll1Held(c.id);
      expect(caseKey(h), c.id).toBe(c.key);
      expect(orient(h), c.id).toBe(orient(c.held));
    }
  });

  it("OLL 모양마다 줄은 72, 코너 꼴은 여섯이고 꼴마다 코너 블럭 스티커 조건 둘, 기준은 노랗지 않은 코너 블럭 스티커다", () => {
    for (const o of LL1_OLLS) {
      const look = ll1OllLook(o.oll);
      expect(look.units.length, o.oll).toBe(72);
      expect(look.forms.length, o.oll).toBe(6);
      for (const f of look.forms)
        expect(f.same.length + f.opp.length, o.oll).toBe(2);
      for (const u of look.units)
        expect(u.facelets[look.ref], o.oll).not.toBe("U");
      // 경우마다 그림 방향 줄이 하나 있다
      for (const id of o.caseIds)
        expect(
          look.units.filter((u) => u.id === id && u.view === "").length,
          id,
        ).toBe(1);
    }
  });

  it("3,422경우를 OLL 강처럼 어느 쪽으로 쥐어도 두 걸음이 맞는 줄은 그 경우 하나이고, 그 줄의 공식 앞 윗면 돌리기 다음 공식을 치면 풀린다", () => {
    let views = 0;
    for (const c of cases) {
      const look = ll1OllLook(c.oll);
      const { alg } = ll1Alg(c.id);
      for (const v of gripViews(c.held)) {
        views++;
        const f = facelets(v);
        const hits = look.units.filter(
          (u) =>
            formHolds(look.ref, look.forms[u.form] as never, f) &&
            identify(look, f) === u,
        );
        expect(
          hits.map((u) => u.id),
          c.id,
        ).toEqual([c.id]);
        const u = hits[0];
        expect(solvesFrom(v, u?.pre ?? "", alg), `${c.id} ${u?.pre}`).toBe(
          true,
        );
      }
    }
    // 대칭인 OLL은 쥐는 방향이 여럿이라 보기 수가 경우 수보다 많다
    expect(views).toBeGreaterThan(cases.length);
  });

  it("코너 꼴 조건은 하나라도 빼면 다른 코너 꼴과 헷갈린다", () => {
    for (const o of LL1_OLLS) {
      const look = ll1OllLook(o.oll);
      look.forms.forEach((form, i) => {
        for (const drop of [...form.same, ...form.opp]) {
          const less = {
            same: form.same.filter((s) => s !== drop),
            opp: form.opp.filter((s) => s !== drop),
          };
          expect(
            look.units.some(
              (u) => u.form !== i && formHolds(look.ref, less, u.facelets),
            ),
            `${o.oll} ${form.name}`,
          ).toBe(true);
        }
      });
    }
  });

  it("코너 꼴 이름은 제자리·대각선 하나씩과 이웃한 둘이 바뀐 옆 넷이다", () => {
    for (const o of LL1_OLLS)
      expect(ll1OllLook(o.oll).forms.map((f) => f.name)).toEqual([
        "코너 블럭이 서로 제자리",
        "대각선 코너 블럭 둘이 바뀜",
        "앞 코너 블럭 둘이 바뀜",
        "오른쪽 코너 블럭 둘이 바뀜",
        "뒤 코너 블럭 둘이 바뀜",
        "왼쪽 코너 블럭 둘이 바뀜",
      ]);
  });

  it("글은 스티커 이름과 「기준과 같은 색·맞은편 색」, 엣지 블럭의 옆으로 닫힌다", () => {
    const look = ll1OllLook("oll-33");
    for (const f of look.forms) {
      const t = formText(f);
      for (const s of [...f.same, ...f.opp])
        expect(t).toContain(STICKER_NAME[s] as string);
      expect(t).toMatch(/^.+(같은 색|맞은편 색)이에요\.$/);
    }
    const u = look.units[0];
    if (!u) throw new Error("줄 없음");
    expect(unitText(look, u)).toMatch(
      /^코너 꼴은 「코너 블럭이 서로 제자리」예요\. [^()]+ 기준과 같은 색인 엣지 블럭은 (앞|오른쪽|뒤|왼쪽), 맞은편 색인 엣지 블럭은 (앞|오른쪽|뒤|왼쪽)에 있어요\.$/,
    );
  });
});
