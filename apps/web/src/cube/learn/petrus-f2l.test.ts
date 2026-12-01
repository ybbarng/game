// 페트루스 F2L 마무리(petrus-path.ts nextPetrusF2l): 2×2×3 블록과 엣지 방향이 맞은 큐브를 R·U만으로 끝내는 정해진 길.
// 짝 넣기는 기본 넣기 둘(① U R U' R' · ② R U R')과 만들기 수로 가르치니, 이은 수가 ZZ 짝 표와 같은지, 위-앞 엣지 블럭
// 셋은 R U2 R' 한 번으로 다른 경우가 되는지, 무작위 섞기를 규칙만으로 끝내며 모든 경우를 만나는지 본다.
import { cubeTopology, randomCubeState, solvedCube } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { methodGoalMet } from "./judge-methods";
import {
  PETRUS,
  PT_BACK_ONE,
  PT_BACK_TWO,
  PT_BASE_TOP,
  PT_F2L_DEMO,
  PT_F2L_DEMO_START,
  PT_F2L_TRY_START,
  PT_MAKE_UP_ACROSS,
  PT_NEAR,
  PT_STUCK_SETUP,
  petrusF2lSteps,
} from "./lessons-zz";
import {
  nextPetrusF2l,
  PETRUS_BASIC,
  PETRUS_F2L_COLORS,
  PETRUS_HOLD,
  PETRUS_PAIR_WAYS,
  PETRUS_SPLIT,
  petrusSetup,
  petrusWayAlg,
  runPetrusEo,
  runPetrusF2l,
  stepMovesPetrusF2l,
} from "./petrus-path";
import { pieceAt, pieceSolved, play3, ZZ_PAIR_CASES } from "./zz-path";

/** 2×2×3 블록 조각: 맞춘 큐브(흰 면 위)에서 노랑·주황 면에 닿지 않는 조각. z2로 쥐면 왼쪽 아래 두 층 */
const BLOCK = (() => {
  const topo = cubeTopology(3);
  return topo.pieces
    .map((p, i) => ({
      i,
      faces: p.stickers.map((st) => topo.stickers[st]?.face),
    }))
    .filter(({ faces }) => !faces.includes(3) && !faces.includes(4))
    .map(({ i }) => i);
})();

const { base: BASE, FR, BR } = PETRUS_F2L_COLORS;

/** 강의처럼 노란 면 위로 쥔 맞춘 큐브에서 이 풀이로 풀리는 상황 */
const held = (solution: string) => play3(solvedCube(3), petrusSetup(solution));
const caseAt = (setup: string) => nextPetrusF2l(held(setup));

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
      const s = play3(held(zz?.alg ?? ""), w.make);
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
      const s = held(zz.alg);
      expect(nextPetrusF2l(s)?.alg).toBe(PETRUS_SPLIT);
      const next = nextPetrusF2l(play3(s, PETRUS_SPLIT));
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
      const eo = runPetrusEo(
        play3(randomCubeState(3, seed, { keep: BLOCK }), PETRUS_HOLD),
      ).state;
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

describe("F2L 마무리 강(lessons-zz.ts)", () => {
  const lesson = PETRUS.lessons.find((l) => l.id === "petrus-f2l-finish");
  const steps = lesson?.steps ?? [];
  const at = (setup: string) => play3(solvedCube(3), setup);
  const first = (setup: string) => nextPetrusF2l(at(setup));

  it("페트루스 강의의 둘째 강이고 이름은 해법 지도 걸음 이름 그대로다", () => {
    expect(PETRUS.lessons.map((l) => l.id)).toEqual([
      "petrus-intro",
      "petrus-f2l-finish",
    ]);
    expect(lesson?.title).toBe("F2L 마무리");
  });

  it("시연·해 보기의 모범 답은 규칙이 낸 수이고, 치면 아래 두 층이 맞는다", () => {
    const withAlg = steps.filter(
      (s) =>
        (s.kind === "try" || s.kind === "demo") &&
        s.alg &&
        s.setup &&
        "alg" in s.setup,
    );
    expect(withAlg.length).toBeGreaterThanOrEqual(9);
    for (const s of withAlg) {
      const setup = (s.setup as { alg: string }).alg;
      expect(s.alg, setup).toBe(petrusF2lSteps(setup).join(" "));
      expect(
        methodGoalMet(3, play3(at(setup), s.alg ?? ""), "petrus-f2l"),
      ).toBe(true);
    }
  });

  it("해 보기와 시연이 바닥 엣지 블럭·꺼내기·위-앞 떼기·뒤 자리까지 지난다", () => {
    const seen = new Set<string>();
    for (const s of steps) {
      if (!s.setup || !("alg" in s.setup) || !s.alg) continue;
      let t = at(s.setup.alg);
      for (;;) {
        const st = nextPetrusF2l(t);
        if (!st) break;
        seen.add(`${st.part}:${st.caseId}`);
        t = play3(t, stepMovesPetrusF2l(st));
      }
    }
    for (const want of [
      "DR:base-top",
      "DR:base-middle",
      "FR:pair-fb-side",
      "FR:pair-side-far",
      "FR:pair-fb-far",
      "FR:pair-up-across",
      "FR:pair-side-side",
      "FR:pair-fb-near",
      "FR:pair-out-own",
      "BR:pair-fb-side",
      "BR:pair-side-far",
      "BR:pair-out-own",
    ])
      expect([...seen], want).toContain(want);
  });

  it("시연 덩어리는 규칙 걸음 하나씩이고 글이 말하는 경우와 같다", () => {
    const st = runPetrusF2l(at(PT_F2L_DEMO_START)).steps;
    expect(st.map((x) => `${x.part}:${x.caseId}`)).toEqual([
      "DR:base-top",
      "FR:pair-out-own",
      "FR:pair-fb-near",
      "FR:pair-up-across",
      "BR:pair-out-own",
      "BR:pair-fb-near",
      "BR:pair-up-across",
    ]);
    expect(PT_F2L_DEMO).toEqual(st.map(stepMovesPetrusF2l));
    // 둘째 걸음: 앞-오른쪽 짝 엣지 블럭은 제자리에 바르게 있고 코너 블럭만 아직
    const afterBase = play3(at(PT_F2L_DEMO_START), PT_F2L_DEMO[0] as string);
    expect(pieceSolved(afterBase, [...FR.edge])).toBe(true);
    expect(pieceSolved(afterBase, [...FR.corner])).toBe(false);
  });

  it("글이 말하는 자리: 해 보기 바닥 엣지 블럭(흰-주황)은 위-뒤, 꺼내기 문제의 엣지 블럭은 위-오른쪽, 뒤 자리 문제는 흰색 뒤·엣지 블럭 위-오른쪽", () => {
    expect(pieceAt(at(PT_F2L_TRY_START), [...BASE])).toEqual({
      slot: "BU",
      ref: "U",
    });
    expect(pieceAt(at(PT_BASE_TOP), [...BASE])).toEqual({
      slot: "BU",
      ref: "U",
    });
    expect(pieceAt(at(PT_STUCK_SETUP), [...FR.edge]).slot).toBe("RU");
    expect(pieceAt(at(PT_STUCK_SETUP), [...FR.corner]).slot).toBe("DFR");
    const back = held(PT_BACK_ONE);
    expect(pieceAt(back, [...BR.corner])).toEqual({ slot: "BRU", ref: "B" });
    expect(pieceAt(back, [...BR.edge]).slot).toBe("RU");
  });

  it("문제의 답 = 규칙이 고르는 수", () => {
    expect(first(PT_BASE_TOP)).toMatchObject({ hold: "U", alg: "R2" });
    expect(nextPetrusF2l(held(PT_MAKE_UP_ACROSS))?.alg).toBe(
      "R U' R' U2 R U R'",
    );
    expect(first(PT_STUCK_SETUP)).toMatchObject({ hold: "", alg: "R U R'" });
    expect(nextPetrusF2l(held(PT_BACK_ONE))).toMatchObject({
      part: "BR",
      alg: "U' R' U R",
    });
    expect(PT_BACK_TWO).toBe("R' U' R");
    expect(PT_NEAR.startsWith(`${PETRUS_SPLIT} U'`)).toBe(true);
  });
});
