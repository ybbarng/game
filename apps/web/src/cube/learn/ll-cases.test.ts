import { describe, expect, it } from "vitest";
import { COLL_PICKS } from "./coll-picks";
import { LL_PICKS } from "./full-ll-picks";
import {
  allLlCases,
  allLlStates,
  caseKey,
  cornerKey,
  cornerPlace,
  cornersOriented,
  EDGE_FORMS,
  edgesOriented,
  keepsCenters,
  LL_SOLVED,
  type Ll,
  llInverse,
  llKey,
  llMirror,
  llMul,
  llOfAlg,
  mirrorAlg,
  orientKey,
  pairFamilies,
  ZBLL_SHAPES,
  zbllCatalog,
} from "./ll-cases";
import { invertAlg } from "./notation";

const SOLVED_KEY = llKey(LL_SOLVED);
const zbllStates = () =>
  new Map(
    [...allLlCases()].filter(
      ([, s]) => edgesOriented(s) && !cornersOriented(s),
    ),
  );

describe("마지막 층 상태 셈(ll-cases.ts)", () => {
  it("공식의 거꾸로·거울은 상태의 거꾸로·거울과 같다(엔진으로 읽은 값)", () => {
    for (const alg of [
      "R U R' U R U2 R'",
      "F R U R' U' F'",
      "R U R' U' R' F R2 U' R' U' R U R' F'",
      "r U R' U' r' F R F'",
      "M2 U M U2 M' U M2",
    ]) {
      const s = llOfAlg(alg);
      expect(llKey(llOfAlg(invertAlg(alg))), alg).toBe(llKey(llInverse(s)));
      expect(llKey(llOfAlg(mirrorAlg(alg))), alg).toBe(llKey(llMirror(s)));
      expect(llKey(llOfAlg(`${alg} U`)), alg).toBe(
        llKey(llMul(s, llOfAlg("U"))),
      );
    }
  });

  it("큐브를 돌린 채 끝나는 공식은 센터 블럭이 제자리가 아니다(이어 치기에서 뺀다), 읽은 위 층은 다시 쥐고 읽는다", () => {
    expect(keepsCenters("r U R' U' r' F R F'")).toBe(true);
    expect(keepsCenters("R U R' y")).toBe(false);
    expect(keepsCenters("r U R'")).toBe(false);
    expect(llKey(llOfAlg("R U R' U R U2 R' y"))).toBe(
      llKey(llOfAlg("R U R' U R U2 R'")),
    );
  });

  it("위 층 상태는 62,208가지이고, 앞뒤 윗면 돌리기로 묶으면 다 맞음 하나를 더해 3,916경우(1LLL 3,915)다", () => {
    expect(allLlStates()).toHaveLength(62208);
    expect(allLlCases().size).toBe(3916);
    expect(allLlCases().has(SOLVED_KEY)).toBe(true);
  });

  it("엣지 블럭 방향이 다 맞은 경우는 494: ZBLL 472 + 코너 방향까지 맞은 PLL 21 + 다 맞음", () => {
    const eo = [...allLlCases().values()].filter(edgesOriented);
    expect(eo).toHaveLength(494);
    expect(eo.filter(cornersOriented)).toHaveLength(22);
    expect(zbllStates().size).toBe(472);
  });

  it("방향 무늬는 58가지(OLL 57 + 다 맞음)이고, 1LLL을 전체 OLL 강 묶음으로 나누면 이렇다", () => {
    const ollOf = new Map<string, (typeof LL_PICKS)[number]>();
    for (const p of LL_PICKS.filter((x) => x.id.startsWith("oll-")))
      ollOf.set(orientKey(llInverse(llOfAlg(p.alg))), p);
    expect(ollOf.size).toBe(57);
    const byLesson: Record<string, number> = {};
    const byOll: Record<string, number> = {};
    for (const [k, s] of allLlCases()) {
      if (k === SOLVED_KEY) continue;
      const p = ollOf.get(orientKey(s));
      const les = p ? p.lesson : "pll";
      byLesson[les] = (byLesson[les] ?? 0) + 1;
      if (p) byOll[p.id] = (byOll[p.id] ?? 0) + 1;
    }
    expect(byLesson).toEqual({
      "oll-ocll": 472,
      "oll-tscw": 576,
      "oll-ccp": 400,
      "oll-ifish": 512,
      "oll-knight": 576,
      "oll-l": 432,
      "oll-bolt": 432,
      "oll-dot": 494,
      pll: 21,
    });
    // OLL 하나에 72경우, 대칭인 모양은 적다
    const small = Object.entries(byOll)
      .filter(([, v]) => v !== 72)
      .sort();
    expect(small).toEqual([
      ["oll-1", 40],
      ["oll-20", 22],
      ["oll-21", 40],
      ["oll-55", 40],
      ["oll-56", 40],
      ["oll-57", 40],
    ]);
  });

  it("거꾸로·거울로 이어진 무리: ZBLL 163(외울 공식 수), 1LLL 1,211", () => {
    const size = (fams: string[][]) => {
      const out: Record<number, number> = {};
      for (const f of fams) out[f.length] = (out[f.length] ?? 0) + 1;
      return out;
    };
    const z = pairFamilies(zbllStates());
    expect(z).toHaveLength(163);
    expect(size(z)).toEqual({ 1: 22, 2: 57, 4: 84 });
    const all = new Map([...allLlCases()].filter(([k]) => k !== SOLVED_KEY));
    const a = pairFamilies(all);
    expect(a).toHaveLength(1211);
    expect(size(a)).toEqual({ 1: 111, 2: 298, 4: 802 });
  });
});

describe("ZBLL 묶음(COLL 경우 하나 = 묶음 하나)", () => {
  const { groups, cases } = zbllCatalog();
  const pickOf = (g: string) =>
    (groups.find((x) => x.key === g) as (typeof groups)[number]).coll;

  it("엣지 꼴 12가지는 코너 블럭을 모두 제자리에 둔 서로 다른 상태다", () => {
    expect(EDGE_FORMS).toHaveLength(12);
    expect(new Set(EDGE_FORMS.map((e) => llKey(e.state))).size).toBe(12);
    for (const { state } of EDGE_FORMS) {
      expect(state.cp).toEqual([0, 1, 2, 3]);
      expect(cornersOriented(state) && edgesOriented(state)).toBe(true);
    }
    // 사이트 Ua퍼뮤 설명: 제자리 엣지 블럭을 뒤에 두면 앞 엣지 블럭(UF 자리)의 제자리가 오른쪽(UR, 0번)
    const ua = EDGE_FORMS.find(
      (e) => e.form.kind === "ua" && e.form.at === "b",
    ) as (typeof EDGE_FORMS)[number];
    expect(ua.state.ep[1]).toBe(0);
    const ub = EDGE_FORMS.find(
      (e) => e.form.kind === "ub" && e.form.at === "b",
    ) as (typeof EDGE_FORMS)[number];
    expect(ub.state.ep[1]).toBe(2);
  });

  it("묶음 40(코너 방향이 다 맞은 COLL 둘은 PLL이라 뺀다)이 ZBLL 472를 한 번씩 덮는다, H 모양 코너 제자리·대각선 묶음만 8", () => {
    expect(groups).toHaveLength(40);
    expect(cases).toHaveLength(472);
    const keys = new Set(cases.map((c) => c.key));
    expect(keys.size).toBe(472);
    expect([...zbllStates().keys()].every((k) => keys.has(k))).toBe(true);
    expect(
      groups.filter((g) => g.caseIds.length !== 12).map((g) => g.key),
    ).toEqual(["zbll-h1", "zbll-h2"]);
    expect(groups.find((g) => g.key === "zbll-h1")?.caseIds).toHaveLength(8);
    expect(groups.find((g) => g.key === "zbll-h2")?.caseIds).toHaveLength(8);
  });

  it("배우는 차례: T·U → 나비넥타이 → H·파이 → 수네·안티수네, 모양 안에서는 코너 제자리 → 대각선 → 이웃", () => {
    expect([...new Set(groups.map((g) => g.coll.lesson))]).toEqual(
      ZBLL_SHAPES.map((s) => s.coll),
    );
    for (const { coll } of ZBLL_SHAPES) {
      const places = groups
        .filter((g) => g.coll.lesson === coll)
        .map((g) => g.place);
      const adj = coll === "coll-h" ? 2 : 4;
      expect(places, coll).toEqual([
        "solved",
        "diagonal",
        ...Array(adj).fill("adjacent"),
      ]);
    }
  });

  it("경우마다: COLL 강 쥔 모양에서 그 COLL 공식을 치면 코너 블럭이 맞고 이름의 엣지 꼴이 남는다", () => {
    for (const c of cases) {
      const p = pickOf(c.group);
      const after = llMul(c.held, llOfAlg(`${p.pre} ${p.alg}`));
      const form = EDGE_FORMS.find(
        (e) => e.form.kind === c.edge.kind && e.form.at === c.edge.at,
      );
      expect(llKey(after), c.id).toBe(llKey(form?.state as Ll));
      expect(c.key).toBe(caseKey(c.held));
      // 코너 블럭은 COLL 경우 그대로(그 COLL 공식이 푸는 코너 상태)
      expect(cornerKey(c.held), c.id).toBe(
        cornerKey(llInverse(llOfAlg(p.alg))),
      );
      expect(c.name.startsWith(`${p.name} + `), c.id).toBe(true);
    }
  });

  it("묶음은 COLL 40경우와 하나씩 이어지고, 코너 자리 꼴은 COLL 경우 그대로다", () => {
    const used = groups.map((g) => g.coll.id).sort();
    expect(used).toEqual(
      COLL_PICKS.filter((p) => p.lesson !== "coll-o")
        .map((p) => p.id)
        .sort(),
    );
    for (const g of groups)
      expect(cornerPlace(llInverse(llOfAlg(g.coll.alg))), g.key).toBe(g.place);
  });
});
