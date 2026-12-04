// 1LLL 공식 후보 자료(`ll1-candidates/*.json`, scripts/ll1-search.mjs가 만듦)가 그 경우를 푸는지 본다. 탐색은 돌리지 않는다.
import {
  applyMoves,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { FACES, faceletsToCubie } from "@game/cube-solver";
import { describe, expect, it } from "vitest";
import { pairFamilies } from "./ll-cases";
import bolt from "./ll1-candidates/bolt.json";
import ccp from "./ll1-candidates/ccp.json";
import dot from "./ll1-candidates/dot.json";
import ifish from "./ll1-candidates/ifish.json";
import knight from "./ll1-candidates/knight.json";
import l from "./ll1-candidates/l.json";
import tscw from "./ll1-candidates/tscw.json";
import { LL1_BUNDLES, ll1Catalog } from "./ll1-cases";
import wraps from "./ll1-wraps.json";
import { invertAlg } from "./notation";

interface FamilyData {
  members: string[];
  opt: number | null;
  lb?: number;
  sets: Record<string, number | string | null>;
  algs: [string, string, string][];
  extra?: [string, string, string][];
}
const FILES = { dot, tscw, ccp, ifish, knight, l, bolt } as unknown as Record<
  string,
  { families: Record<string, FamilyData> }
>;
const { cases } = ll1Catalog();
const byId = new Map(cases.map((c) => [c.id, c]));

// 조각 표현(코너 블럭 여덟·엣지 블럭 열둘)으로 빠르게 공식을 친다. 수 하나의 효과는 엔진으로 읽는다
interface Cubie {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}
const cubieOf = (alg: string): Cubie => {
  let f = "";
  for (const c of faceColors(
    3,
    applyMoves(3, solvedCube(3), parseMoves(3, alg)),
  ))
    f += FACES[c];
  return faceletsToCubie(f);
};
const mul = (a: Cubie, b: Cubie): Cubie => ({
  cp: b.cp.map((x) => a.cp[x] as number),
  co: b.cp.map((x, i) => ((a.co[x] as number) + (b.co[i] as number)) % 3),
  ep: b.ep.map((x) => a.ep[x] as number),
  eo: b.ep.map((x, i) => ((a.eo[x] as number) + (b.eo[i] as number)) % 2),
});
const MOVE = new Map<string, Cubie>();
for (const f of "URFDLB")
  for (const s of ["", "2", "'"]) MOVE.set(f + s, cubieOf(f + s));
const run = (x: Cubie, alg: string) =>
  alg
    .split(" ")
    .filter(Boolean)
    .reduce((s, t) => mul(s, MOVE.get(t) as Cubie), x);
const key = (c: Cubie) => `${c.cp}|${c.co}|${c.ep}|${c.eo}`;
const DONE = new Set(
  ["", "U", "U2", "U'"].map((u) => key(run(cubieOf("U U'"), u))),
);
const htm = (alg: string) => alg.split(" ").filter(Boolean).length;

const all = Object.entries(FILES).flatMap(([short, d]) =>
  Object.entries(d.families).map(([id, f]) => ({ short, id, f })),
);

describe("1LLL 공식 후보(ll1-candidates)", () => {
  it("무리 대표 1,035가 대표가 든 묶음 파일에 있고, 무리 짝(members)이 거꾸로·거울 무리와 같다", () => {
    expect(all).toHaveLength(1035);
    const fams = pairFamilies(new Map(cases.map((c) => [c.key, c.held])));
    const idOf = new Map(cases.map((c) => [c.key, c.id]));
    const want = fams
      .map((f) =>
        f
          .map((k) => idOf.get(k))
          .sort()
          .join(),
      )
      .sort();
    expect(all.map((x) => [x.id, ...x.f.members].sort().join()).sort()).toEqual(
      want,
    );
    for (const x of all)
      expect(LL1_BUNDLES.find((b) => b.short === x.short)?.key, x.id).toBe(
        byId.get(x.id)?.bundle,
      );
  });

  it("모든 후보는 대표의 쥔 모양에서 적힌 앞 윗면 돌리기 뒤 치면 그 경우를 풀고, 최단(하한) + 4수 안이다", () => {
    for (const { id, f } of all) {
      const c = byId.get(id);
      if (!c) throw new Error(id);
      const held: Cubie = {
        cp: [...c.held.cp, 4, 5, 6, 7],
        co: [...c.held.co, 0, 0, 0, 0],
        ep: [...c.held.ep, 4, 5, 6, 7, 8, 9, 10, 11],
        eo: [...c.held.eo, 0, 0, 0, 0, 0, 0, 0, 0],
      };
      const base = f.opt ?? (f.lb as number);
      expect(f.algs.length, id).toBeGreaterThan(0);
      for (const [, pre, alg] of [...f.algs, ...(f.extra ?? [])]) {
        expect(DONE.has(key(run(held, `${pre} ${alg}`))), `${id} ${alg}`).toBe(
          true,
        );
        expect(htm(alg) - base, `${id} ${alg}`).toBeLessThanOrEqual(4);
        expect(htm(alg), `${id} ${alg}`).toBeGreaterThanOrEqual(base);
      }
      if (f.opt !== null)
        expect(
          f.algs
            .filter(([s]) => s === "all")
            .every(([, , a]) => htm(a) === f.opt),
          id,
        ).toBe(true);
    }
  });
});

describe("감싼 꼴 후보(ll1-wraps.json, scripts/ll1-memorable.mjs가 만듦)", () => {
  const WRAPS = wraps.cases as unknown as Record<string, [string, string][]>;
  const familyOf = new Map<string, FamilyData>();
  for (const { id, f } of all)
    for (const m of [id, ...f.members]) familyOf.set(m, f);

  it("모든 후보는 앞 두세 수와 그 거꾸로로 감싸였고, 뒷면·아랫면이 없고, 최단 + 4수 안이며, 그 경우를 푼다", () => {
    expect(Object.keys(WRAPS).length).toBeGreaterThan(0);
    let n = 0;
    for (const [id, list] of Object.entries(WRAPS)) {
      const c = byId.get(id);
      const f = familyOf.get(id);
      if (!c || !f) throw new Error(id);
      const held: Cubie = {
        cp: [...c.held.cp, 4, 5, 6, 7],
        co: [...c.held.co, 0, 0, 0, 0],
        ep: [...c.held.ep, 4, 5, 6, 7, 8, 9, 10, 11],
        eo: [...c.held.eo, 0, 0, 0, 0, 0, 0, 0, 0],
      };
      for (const [pre, alg] of list) {
        // 「a b」와 「a b a′」 둘 다 앞 두 수의 거꾸로가 끝 두 수다
        const t = alg.split(" ");
        expect(invertAlg(t.slice(0, 2).join(" ")), `${id} ${alg}`).toBe(
          t.slice(-2).join(" "),
        );
        expect(/[BD]/.test(alg), `${id} ${alg}`).toBe(false);
        expect(htm(alg), `${id} ${alg}`).toBeLessThanOrEqual(
          (f.opt ?? (f.lb as number)) + 4,
        );
        expect(DONE.has(key(run(held, `${pre} ${alg}`))), `${id} ${alg}`).toBe(
          true,
        );
        n++;
      }
    }
    expect(n).toBeGreaterThan(0);
  });
});
