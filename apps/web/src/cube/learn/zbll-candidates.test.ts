// ZBLL 공식 후보 자료(`zbll-candidates.json`, scripts/zbll-search.mjs가 만듦)가 그 경우를 푸는지 본다. 탐색은 돌리지 않는다.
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
  zbllCatalog,
} from "./ll-cases";
import { invertAlg } from "./notation";
import data from "./zbll-candidates.json";
import wraps from "./zbll-wraps.json";

interface CaseData {
  /** 모든 면 돌리기 최단(탐색 예산을 넘으면 null, 그때는 lb가 하한) */
  opt: number | null;
  lb?: number;
  /** 이 경우를 만든 무리 대표와 바꿈(inverse·mirror·inverse-mirror) */
  from?: [string, string];
  sets: Record<string, number | string | null>;
  algs: [string, string, string][];
  /** 무리 대표에만: 후보 늘리기(R·U, R·U·F, R·U·L 묶음 최단부터 두 수 더 긴 것까지) */
  extra?: [string, string, string][];
  combos?: [string, string, string][];
}
const CASES = data.cases as unknown as Record<string, CaseData>;
const { cases } = zbllCatalog();
const U = llOfAlg("U");
const UP: Ll[] = [LL_SOLVED, U, llMul(U, U), llMul(llMul(U, U), U)];
const PRE = ["", "U", "U2", "U'"];
const SOLVED = llKey(LL_SOLVED);

/** 쥔 모양에서 앞 윗면 돌리기 + 공식(+ 끝 윗면 돌리기)으로 다 맞나 */
const solvesHeld = (held: Ll, pre: string, eff: Ll) => {
  const s = llMul(llMul(held, UP[PRE.indexOf(pre)] as Ll), eff);
  return UP.some((u) => llKey(llMul(s, u)) === SOLVED);
};
/** 반 바퀴 한 수, 가운데 층 두 수, 큐브 돌리기 0 */
const htm = (alg: string) =>
  alg
    .split(/\s+/)
    .filter((t) => t && !/^[xyz]/.test(t))
    .reduce((n, t) => n + (/^[MES]/.test(t) ? 2 : 1), 0);

describe("ZBLL 공식 후보(zbll-candidates.json)", () => {
  it("472경우 모두 자료가 있고 후보가 하나 넘게 있다", () => {
    expect(Object.keys(CASES).sort()).toEqual(cases.map((c) => c.id).sort());
    for (const c of cases)
      expect(CASES[c.id]?.algs.length ?? 0, c.id).toBeGreaterThan(0);
  });

  it("모든 후보는 COLL 강 쥔 모양에서 적힌 앞 윗면 돌리기 다음 치면 그 경우를 푼다(엔진으로 읽은 공식의 효과)", () => {
    for (const c of cases) {
      const d = CASES[c.id] as CaseData;
      const all = [
        ...d.algs.map(([, pre, alg]) => [pre, alg] as const),
        ...(d.extra ?? []).map(([, pre, alg]) => [pre, alg] as const),
        ...(d.combos ?? []).map(([pre, alg]) => [pre, alg] as const),
      ];
      for (const [pre, alg] of all) {
        const eff = llOfAlg(alg);
        expect(solvesHeld(c.held, pre, eff), `${c.id} ${pre} ${alg}`).toBe(
          true,
        );
        // 다른 경우는 풀지 않는다(공식이 푸는 경우는 하나)
        expect(caseKey(llInverse(eff)), c.id).toBe(c.key);
      }
    }
  });

  it("최단은 모든 면 돌리기 후보의 길이이고, 수 묶음 후보와 이어 치기 후보는 최단(모르면 하한) + 4수 안이다", () => {
    for (const c of cases) {
      const d = CASES[c.id] as CaseData;
      const base = d.opt ?? (d.lb as number);
      for (const [set, , alg] of d.algs) {
        if (set === "all") expect(htm(alg), c.id).toBe(d.opt);
        else expect(htm(alg), c.id).toBeLessThanOrEqual(base + 4);
      }
      for (const [, , alg] of [...(d.combos ?? []), ...(d.extra ?? [])])
        expect(htm(alg), c.id).toBeLessThanOrEqual(base + 4);
    }
  });

  it("거꾸로·거울 무리 대표만 찾았고(163), 나머지 경우는 대표 공식의 거꾸로·거울이라 최단이 대표와 같다", () => {
    const reps = cases.filter((c) => !CASES[c.id]?.from);
    expect(reps).toHaveLength(163);
    for (const c of cases) {
      const from = CASES[c.id]?.from;
      if (!from) continue;
      const rep = CASES[from[0]] as CaseData;
      expect(rep.from, c.id).toBeUndefined();
      expect(CASES[c.id]?.opt, c.id).toBe(rep.opt);
      const rel = from[1];
      const repHeld = cases.find((x) => x.id === from[0])?.held as Ll;
      const want =
        rel === "inverse"
          ? caseKey(llInverse(repHeld))
          : rel === "mirror"
            ? caseKey(llMirror(repHeld))
            : caseKey(llMirror(llInverse(repHeld)));
      expect(c.key, c.id).toBe(want);
    }
  });
});

describe("감싼 꼴 후보(zbll-wraps.json, scripts/zbll-memorable.mjs가 만듦)", () => {
  const WRAPS = wraps.cases as unknown as Record<string, [string, string][]>;

  it("모든 후보는 앞 두세 수와 그 거꾸로로 감싸였고, 뒷면·아랫면이 없고, 최단 + 4수 안이며, 그 경우를 푼다", () => {
    expect(Object.keys(WRAPS).length).toBeGreaterThan(0);
    for (const [id, list] of Object.entries(WRAPS)) {
      const c = cases.find((x) => x.id === id) as (typeof cases)[number];
      const d = CASES[id] as CaseData;
      for (const [pre, alg] of list) {
        // 「a b」와 「a b a′」 둘 다 앞 두 수의 거꾸로가 끝 두 수다
        const t = alg.split(" ");
        expect(invertAlg(t.slice(0, 2).join(" ")), `${id} ${alg}`).toBe(
          t.slice(-2).join(" "),
        );
        expect(/[BD]/.test(alg), `${id} ${alg}`).toBe(false);
        expect(htm(alg), `${id} ${alg}`).toBeLessThanOrEqual(
          (d.opt ?? (d.lb as number)) + 4,
        );
        expect(solvesHeld(c.held, pre, llOfAlg(alg)), `${id} ${alg}`).toBe(
          true,
        );
      }
    }
  });
});
