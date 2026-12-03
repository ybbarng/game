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
import zbllAlgs from "./zbll-algs.json" with { type: "json" };
import { type AlgChunk, hasShape, memoCost } from "./zbll-chunks";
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
      // 적힌 공식 뒤 윗면 돌리기까지 치면 다 맞는다
      const end = llMul(
        llMul(c.held, UP[PRE.indexOf(p.pre)] as Ll),
        llOfAlg(`${p.alg} ${p.post}`),
      );
      expect(llKey(end), c.id).toBe(SOLVED);
    }
  });

  // 갈래는 강이 가르치는 대로 다를 수 있다(원 공식이 배우는 차례에서 뒤에 나오는 짝은 새 공식으로 센다, docs/47 16-70)
  it("작은 색인(zbll-algs.json, 1LLL 근거 이름과 훈련이 쓴다)의 공식은 고른 공식 자료와 같다", () => {
    const slim = zbllAlgs as unknown as Record<string, [string, string]>;
    expect(Object.keys(slim).sort()).toEqual(Object.keys(ZBLL_PICKS).sort());
    for (const [id, [alg]] of Object.entries(slim))
      expect(alg, id).toBe(pickOf(id).alg);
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

  it("이어 치기는 근거(앞에서 배운 공식과 윗면 돌리기)를 이으면 고른 공식과 같은 일을 하고, ZZ 강 공식(2단계·COLL)만 쓴다", () => {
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
      expect(
        refs.filter((r) => !refIsBasic(r)),
        c.id,
      ).toEqual([]);
    }
  });

  it("덩어리를 이어 치면 공식과 같은 일을 하고, 앞에서 배운 공식(통째·일부)이라 부른 덩어리는 정말 그 공식(의 이어진 일부)이며, 덩어리마다 설명 문장이 있다", () => {
    const check = (id: string, chunks: AlgChunk[]) => {
      for (const ch of chunks) {
        expect(ch.say, id).toMatch(/[.]$/);
        if (ch.kind === "known")
          expect(ch.moves, id).toBe(refAlg(ch.ref as string));
        if (ch.kind === "part")
          expect(` ${refAlg(ch.ref as string)} `, id).toContain(
            ` ${ch.moves} `,
          );
        if (ch.kind === "setup")
          expect(invertAlg(ch.moves), id).toBe(
            chunks.find((x) => x.kind === "undo")?.moves,
          );
        if (ch.inner) {
          expect(ch.inner.map((x) => x.moves).join(" "), id).toBe(ch.moves);
          check(id, ch.inner);
        }
      }
    };
    for (const c of cases) {
      const p = pickOf(c.id);
      expect(p.chunks.length, c.id).toBeGreaterThan(0);
      expect(llKey(llOfAlg(p.chunks.map((x) => x.moves).join(" "))), c.id).toBe(
        llKey(llOfAlg(p.alg)),
      );
      check(c.id, p.chunks);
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

  it("숫자: 이어 치기 265, 새 공식 74(짜임이 보이는 꼴 73)와 그 짝 133, 평균 14.36수·최장 19수", () => {
    const ps = Object.values(ZBLL_PICKS);
    const n = (k: string) => ps.filter((p) => p.kind === k).length;
    expect([n("combo"), n("new"), n("pair")]).toEqual([265, 74, 133]);
    // 짜임 없는 새 공식은 감싼 꼴 후보(zbll-wraps.json)가 없는 T 모양 3의 하나뿐(docs/47 16-71)
    const plain = ps.filter((p) => p.kind === "new" && !hasShape(p.chunks));
    expect(plain).toHaveLength(1);
    const avg = ps.reduce((s, p) => s + p.len, 0) / ps.length;
    expect(+avg.toFixed(2)).toBe(14.36);
    expect(Math.max(...ps.map((p) => p.len))).toBe(19);
    expect(ZBLL_PICK_STATS.lenAverage).toBe(14.36);
  });

  it("새 공식 74개의 F·L 반 바퀴(F2·L2·l2 등)는 다 합쳐 14개이고, 공식 하나에 둘을 넘지 않는다", () => {
    for (const p of Object.values(ZBLL_PICKS).filter((x) => x.kind === "new"))
      expect(
        p.alg.split(" ").filter((m) => /^[FLBDflbdu]2/.test(m)).length,
        p.alg,
      ).toBeLessThanOrEqual(2);
    const halves = Object.values(ZBLL_PICKS)
      .filter((p) => p.kind === "new")
      .reduce(
        (s, p) =>
          s + p.alg.split(" ").filter((m) => /^[FLBDflbdu]2/.test(m)).length,
        0,
      );
    expect(halves).toBe(14);
  });

  it("외우기 어려운 정도: 감싼 꼴(흐트러뜨리고 → 배운 공식 → 되돌리기)은 같은 길이의 짜임 없는 공식보다 낮다", () => {
    const wrapped = "F R U R' U' F' U F R U R' U' F'";
    const plain = "R U2 R' F2 R U R' F2 R U' R2 U R";
    expect(memoCost(wrapped, 13)).toBeLessThan(memoCost(plain, 13));
  });
});
