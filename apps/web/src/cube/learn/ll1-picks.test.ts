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
} from "./ll-cases";
import { LL1_BUNDLES, ll1Catalog } from "./ll1-cases";
import {
  LL1_PICK_STATS,
  type Ll1Pick,
  ll1PickChunks,
  loadLl1Picks,
} from "./ll1-picks";
import { invertAlg } from "./notation";
import { type AlgChunk, chunkAlg, hasShape } from "./zbll-chunks";
import { htm, refAlg, usesBD } from "./zbll-known";

/** 짜임이 보이지 않는 새 공식 수(docs/47 16-75, 감싼 꼴 탐색 뒤). 고르기를 다시 돌려 바뀌면 문서와 함께 고친다 */
const SHAPELESS_NEW = 2;
const halfFL = (alg: string) =>
  alg.split(" ").filter((m) => /^[FLfl]2/.test(m)).length;

const { cases } = ll1Catalog();
const PICKS: Record<string, Ll1Pick> = Object.assign(
  {},
  ...(await Promise.all(LL1_BUNDLES.map((b) => loadLl1Picks(b.key)))),
);
const U = llOfAlg("U");
const UP: Ll[] = [LL_SOLVED, U, llMul(U, U), llMul(llMul(U, U), U)];
const PRE = ["", "U", "U2", "U'"];
const SOLVED = llKey(LL_SOLVED);
const pickOf = (id: string): Ll1Pick => {
  const p = PICKS[id];
  if (!p) throw new Error(`고른 공식 없음: ${id}`);
  return p;
};
const effs = new Map<string, Ll>();
const eff = (alg: string): Ll => {
  let e = effs.get(alg);
  if (!e) {
    e = llOfAlg(alg);
    effs.set(alg, e);
  }
  return e;
};
const base = (p: Ll1Pick) => p.opt ?? (p.lb as number);
const TRANSFORM: Record<string, (a: string) => string> = {
  inverse: invertAlg,
  mirror: mirrorAlg,
  "inverse-mirror": (a) => invertAlg(mirrorAlg(a)),
};
const RELATED: Record<string, (h: Ll) => string> = {
  inverse: (h) => caseKey(llInverse(h)),
  mirror: (h) => caseKey(llMirror(h)),
  "inverse-mirror": (h) => caseKey(llMirror(llInverse(h))),
};

describe("1LLL 고른 공식(ll1-picks)", () => {
  it("묶음 파일 일곱을 합치면 3,422경우가 한 번씩이고, OLL 강 쥔 모양에서 적힌 앞 윗면 돌리기 다음 치면 그 경우를 푼다(엔진)", () => {
    expect(Object.keys(PICKS).sort()).toEqual(cases.map((c) => c.id).sort());
    for (const c of cases) {
      const p = pickOf(c.id);
      const s = llMul(llMul(c.held, UP[PRE.indexOf(p.pre)] as Ll), eff(p.alg));
      expect(
        UP.some((u) => llKey(llMul(s, u)) === SOLVED),
        `${c.id} ${p.alg}`,
      ).toBe(true);
    }
  });

  it("길이는 적힌 수 그대로이고 최단(예산을 넘은 무리는 하한) + 4수 안, B·D 면은 쓰지 않는다", () => {
    for (const c of cases) {
      const p = pickOf(c.id);
      expect(htm(p.alg), c.id).toBe(p.len);
      expect(p.len - base(p), c.id).toBeGreaterThanOrEqual(0);
      expect(p.len - base(p), c.id).toBeLessThanOrEqual(4);
      expect(usesBD(p.alg), `${c.id} ${p.alg}`).toBe(false);
    }
  });

  it("이어 치기는 근거(앞에서 배운 공식과 윗면 돌리기)를 이으면 고른 공식과 같은 일을 한다", () => {
    for (const c of cases) {
      const p = pickOf(c.id);
      if (p.kind !== "combo") continue;
      const parts = (p.refs as string)
        .split(" + ")
        .map((r) => (PRE.includes(r) ? r : refAlg(r)));
      expect(llKey(eff(parts.join(" "))), c.id).toBe(llKey(eff(p.alg)));
    }
  });

  it("짝은 무리 안 새 공식을 거꾸로·거울로 친 것이고, 무리마다 모두 이어 치기이거나 새 공식 하나 + 짝이다", () => {
    const byKey = new Map(cases.map((c) => [c.key, c]));
    const byId = new Map(cases.map((c) => [c.id, c]));
    const fams = pairFamilies(new Map(cases.map((c) => [c.key, c.held])));
    for (const fam of fams) {
      const ps = fam.map((k) => pickOf(byKey.get(k)?.id as string));
      const kinds = new Set(ps.map((p) => p.kind));
      if (kinds.has("combo")) expect([...kinds]).toEqual(["combo"]);
      else expect(ps.filter((p) => p.kind === "new")).toHaveLength(1);
    }
    for (const c of cases) {
      const p = pickOf(c.id);
      if (p.kind !== "pair") continue;
      const [fromId, rel] = p.from as [string, string];
      const from = byId.get(fromId);
      if (!from) throw new Error(fromId);
      expect(pickOf(fromId).kind, c.id).toBe("new");
      expect(RELATED[rel]?.(from.held), c.id).toBe(c.key);
      expect(p.alg, c.id).toBe(TRANSFORM[rel]?.(pickOf(fromId).alg));
    }
  });

  it("덩어리를 이어 치면 공식과 같은 일을 하고, 앞에서 배운 공식(통째·일부)이라 부른 덩어리는 정말 그 공식(의 이어진 일부)이다", () => {
    const check = (id: string, chunks: AlgChunk[]) => {
      for (const ch of chunks) {
        expect(ch.say, id).toMatch(/[.]$/);
        if (ch.kind === "known")
          expect(ch.moves, id).toBe(refAlg(ch.ref as string));
        if (ch.kind === "part")
          expect(` ${refAlg(ch.ref as string)} `, id).toContain(
            ` ${ch.moves} `,
          );
        if (ch.inner) {
          expect(ch.inner.map((x) => x.moves).join(" "), id).toBe(ch.moves);
          check(id, ch.inner);
        }
      }
    };
    for (const c of cases) {
      const p = pickOf(c.id);
      const chunks = ll1PickChunks(p);
      expect(llKey(eff(chunks.map((x) => x.moves).join(" "))), c.id).toBe(
        llKey(eff(p.alg)),
      );
      check(c.id, chunks);
    }
  });

  it("숫자 자료(stats.json)는 고른 공식에서 센 값과 같다", () => {
    const vals = Object.values(PICKS);
    expect(LL1_PICK_STATS.cases).toBe(3422);
    expect(LL1_PICK_STATS.combo).toBe(
      vals.filter((v) => v.kind === "combo").length,
    );
    expect(LL1_PICK_STATS.newAlgs).toBe(
      vals.filter((v) => v.kind === "new").length,
    );
    expect(LL1_PICK_STATS.lenMax).toBe(Math.max(...vals.map((v) => v.len)));
    const newOnes = vals.filter((v) => v.kind === "new");
    expect(LL1_PICK_STATS.newShaped).toBe(
      newOnes.filter((v) => hasShape(chunkAlg(v.alg, "ll1"))).length,
    );
    expect(LL1_PICK_STATS.newHalfTurnsFL).toBe(
      newOnes.reduce((s, v) => s + halfFL(v.alg), 0),
    );
  });

  it("새 공식은 짜임(흐트러뜨리고 되돌리기·되풀이)이 보이는 꼴을 먼저 골라, 짜임 없는 것이 정한 수만큼 남고 짜임 있는 것은 F·L 반 바퀴가 둘 이하다", () => {
    const newOnes = Object.entries(PICKS).filter(([, v]) => v.kind === "new");
    const shapeless = newOnes.filter(
      ([, v]) => !hasShape(chunkAlg(v.alg, "ll1")),
    );
    expect(shapeless.length).toBe(SHAPELESS_NEW);
    for (const [id, v] of newOnes)
      if (hasShape(chunkAlg(v.alg, "ll1")))
        expect(halfFL(v.alg), `${id} ${v.alg}`).toBeLessThanOrEqual(2);
  });

  it("감싼 꼴 탐색에서 온 새 공식(source conj)은 앞 두 수의 거꾸로로 끝나 정말 감싸여 있다", () => {
    const conj = Object.entries(PICKS).filter(
      ([, v]) => v.kind === "new" && v.source === "conj",
    );
    expect(conj.length).toBeGreaterThan(0);
    for (const [id, v] of conj) {
      const t = v.alg.split(" ");
      expect(invertAlg(t.slice(0, 2).join(" ")), `${id} ${v.alg}`).toBe(
        t.slice(-2).join(" "),
      );
    }
  });
});
