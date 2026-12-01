// 페트루스 F2L 마무리(petrus-path.ts nextPetrusF2l): 2×2×3 블록과 엣지 방향이 맞은 큐브를 R·U만으로 끝내는 정해진 길.
// 짝 넣기는 기본 넣기 둘(① U R U' R' · ② R U R')과 만들기 수로 가르치니, 이은 수가 ZZ 짝 표와 같은지, 위-앞 엣지 블럭
// 셋은 R U2 R' 한 번으로 다른 경우가 되는지, 무작위 섞기를 규칙만으로 끝내며 모든 경우를 만나는지 본다.
import { cubeTopology, randomCubeState, solvedCube } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { methodGoalMet } from "./judge-methods";
import { setupFor } from "./notation";
import {
  nextPetrusF2l,
  PETRUS_BASIC,
  PETRUS_PAIR_WAYS,
  PETRUS_SPLIT,
  petrusWayAlg,
  runPetrusEo,
  runPetrusF2l,
  stepMovesPetrusF2l,
} from "./petrus-path";
import { play3, ZZ_PAIR_CASES } from "./zz-path";

/** 2×2×3 블록 조각(위·오른쪽 면에 닿지 않는 자리) */
const BLOCK = (() => {
  const topo = cubeTopology(3);
  return topo.pieces
    .map((p, i) => ({
      i,
      faces: p.stickers.map((st) => topo.stickers[st]?.face),
    }))
    .filter(({ faces }) => !faces.includes(0) && !faces.includes(1))
    .map(({ i }) => i);
})();

const caseAt = (setup: string) =>
  nextPetrusF2l(play3(solvedCube(3), setupFor(setup)));

describe("짝 넣기: 기본 넣기 둘과 만들기", () => {
  it("열두 경우마다 하나의 넣는 법이 있다", () => {
    const keys = PETRUS_PAIR_WAYS.map((w) => `${w.white}-${w.edge}`);
    expect(new Set(keys).size).toBe(12);
    expect(new Set(keys)).toEqual(
      new Set(ZZ_PAIR_CASES.map((c) => `${c.white}-${c.edge}`)),
    );
  });

  it("위-앞이 아닌 아홉: 만들기 → U → 기본 넣기를 이은 수가 ZZ 짝 표의 공식과 같다", () => {
    for (const w of PETRUS_PAIR_WAYS.filter((x) => x.basic)) {
      const zz = ZZ_PAIR_CASES.find(
        (c) => c.white === w.white && c.edge === w.edge,
      );
      expect(petrusWayAlg(w), `${w.white}-${w.edge}`).toBe(zz?.alg);
      // 만들기 뒤 상태가 정말 기본 모양(U 하나 차이)이다: 만들기만 친 상태에서 규칙이 기본 넣기 하나를 고른다
      const s = play3(play3(solvedCube(3), setupFor(zz?.alg ?? "")), w.make);
      const st = nextPetrusF2l(s);
      expect(st?.caseId, `${w.white}-${w.edge}`).toBe(
        w.basic === "one" ? "pair-fb-side" : "pair-side-far",
      );
    }
  });

  it("기본 모양 둘은 만들기 없이 기본 넣기 하나로 들어간다", () => {
    expect(caseAt(PETRUS_BASIC.one)).toMatchObject({
      caseId: "pair-fb-side",
      hold: "",
      alg: PETRUS_BASIC.one,
    });
    expect(caseAt(PETRUS_BASIC.two)).toMatchObject({
      caseId: "pair-side-far",
      hold: "",
      alg: PETRUS_BASIC.two,
    });
  });

  it("위-앞 엣지 블럭 셋은 R U2 R'로 떼면 위-앞이 아닌 경우가 된다", () => {
    const after: Record<string, string> = {};
    for (const w of PETRUS_PAIR_WAYS.filter((x) => x.edge === "near")) {
      const zz = ZZ_PAIR_CASES.find(
        (c) => c.white === w.white && c.edge === w.edge,
      ) as { alg: string };
      const s = play3(solvedCube(3), setupFor(zz.alg));
      const first = nextPetrusF2l(s);
      expect(first?.alg).toBe(PETRUS_SPLIT);
      const next = nextPetrusF2l(play3(s, stepMovesPetrusF2l(first!)));
      after[w.white] = next?.caseId ?? "done";
    }
    expect(after).toEqual({
      fb: "pair-up-across",
      side: "pair-fb-across",
      up: "pair-side-across",
    });
  });
});

describe("무작위 섞기를 규칙만으로", () => {
  it("2×2×3 블록만 맞은 무작위 200개: 엣지 방향 → F2L 마무리를 규칙만으로 끝내고, R·U만 쓰며, 모든 경우를 만난다", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const eo = runPetrusEo(randomCubeState(3, seed, { keep: BLOCK })).state;
      expect(methodGoalMet(3, eo, "petrus-223")).toBe(true);
      let s = eo;
      for (let i = 0; ; i++) {
        const st = nextPetrusF2l(s);
        if (!st) break;
        expect(i, `씨앗 ${seed}`).toBeLessThan(12);
        expect(stepMovesPetrusF2l(st)).toMatch(/^[RU2' ]+$/);
        seen.add(st.caseId);
        s = play3(s, stepMovesPetrusF2l(st));
        expect(methodGoalMet(3, s, "petrus-223"), `씨앗 ${seed}`).toBe(true);
      }
      expect(methodGoalMet(3, s, "petrus-f2l"), `씨앗 ${seed}`).toBe(true);
      expect(runPetrusF2l(eo).state.perm).toEqual(s.perm);
    }
    // 바닥 엣지 블럭 둘, 꺼내기 둘, 짝 열둘(엣지 방향이 맞아 아래-오른쪽 뒤집힘·오른쪽에서 올리기는 없다)
    expect([...seen].sort()).toEqual(
      [
        "base-middle",
        "base-top",
        "pair-out-other",
        "pair-out-own",
        ...ZZ_PAIR_CASES.map((c) => `pair-${c.white}-${c.edge}`),
      ].sort(),
    );
  });
});
