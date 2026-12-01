// 자동 맞추기 공식 표(@game/cube-ai `algs.ts`)가 해법마다 그 해법 강이 가르치는 공식과 같은지 본다(2026-12-02, docs/47 16-50).
// 다르면 홈 시연·강 시연·대결 컴퓨터가 강에서 배운 것과 다른 공식을 보인다(옛 Gd `R U R' U' D … D'`, 2단계 A퍼뮤·R·U Ua 등).
// 공식 표가 경우마다 하나씩 빠짐없이 푸는지는 cube-ai `algs.test.ts`·`methods2.test.ts`가 본다.
import {
  CPLL,
  CPLL_2X2,
  EO_2LOOK,
  EPLL,
  type HumanSolve,
  OCLL,
  OCLL_2X2,
  OLL,
  PLL,
  ROUX_CMLL_CP,
  solveIntermediate2,
  solveIntermediate3,
  solveRoux,
  solveZZ,
} from "@game/cube-ai";
import {
  applyMoves,
  parseMoves,
  randomCubeState,
  solvedCube,
} from "@game/cube-engine";
import { scramble } from "@game/cube-scramble";
import { describe, expect, it } from "vitest";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { ORTEGA_OLL } from "./algs-ortega";
import { PLL_CASES } from "./algs-pll";
import { TOP_FACE, TOP_FACE_BACK, TOP_SWAP } from "./beginner-path-222";
import { LL_PICKS } from "./full-ll-picks";
import { Y_PERM as Y_PERM_222 } from "./lessons-222";
import { ROUX } from "./lessons-roux";
import { ZZ_LL_ALGS } from "./zz-path";

const pickAlg = (id: string) => LL_PICKS.find((p) => p.id === id)?.alg;
const twoLook = (id: string) =>
  [...TWO_LOOK_OLL, ...TWO_LOOK_PLL].find((c) => c.id === id)?.algs[0];
const ortega = (id: string) => ORTEGA_OLL.find((c) => c.id === id)?.algs[0];

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const AUF = /^U['2]?$/;
/** 해법은 두 층 돌리기를 「Rw」로 적는다. 강 공식의 「r」과 견주려고 되돌린다 */
const stageMoves = (solve: HumanSolve, stage: string) => {
  const st = solve.stages.find((s) => s.name === stage);
  return st
    ? solve.moves
        .slice(st.start, st.end)
        .map((m) =>
          m.replace(/^([RLUDFB])w/, (_, f: string) => f.toLowerCase()),
        )
    : null;
};

/** 이웃한 같은 면 수를 합친 수(해법이 한 단계 안에서 하는 것과 같다). 「R R'」은 사라지고 「R R2」는 「R'」 */
function merged(alg: string): string {
  const out: [string, number][] = [];
  for (const m of alg.split(" ").filter(Boolean)) {
    const face = m.replace(/['2]$/, "");
    const turns = m.endsWith("2") ? 2 : m.endsWith("'") ? 3 : 1;
    const last = out.at(-1);
    if (last && last[0] === face) {
      last[1] = (last[1] + turns) % 4;
      if (last[1] === 0) out.pop();
    } else out.push([face, turns]);
  }
  return out
    .map(([f, t]) => f + (t === 2 ? "2" : t === 3 ? "'" : ""))
    .join(" ");
}

/**
 * 해법이 그 단계에 친 수가 「윗면 돌리기 + 표의 공식 하나 + 윗면 돌리기」(또는 아무것도 없음)인지. 표 밖의 공식을 쓰면 그 수를 돌려준다
 */
function offTable(
  solve: HumanSolve,
  stage: string,
  table: readonly string[],
): string | null {
  const moves = stageMoves(solve, stage);
  if (!moves) return `${stage} 단계 없음`;
  if (AUF.test(moves[0] ?? "")) moves.shift();
  if (AUF.test(moves.at(-1) ?? "")) moves.pop();
  const alg = moves.join(" ");
  return alg === "" || table.includes(alg) ? null : alg;
}

describe("CFOP 해법 = CFOP 강의 고른 공식", () => {
  it("OLL 1~57은 번호마다 고른 공식과 같다", () => {
    expect(OLL).toHaveLength(57);
    const differ = OLL.flatMap((alg, i) =>
      pickAlg(`oll-${i + 1}`) === alg ? [] : [`OLL ${i + 1}: ${alg}`],
    );
    expect(differ).toEqual([]);
  });

  it("PLL 21은 이름마다 고른 공식과 같다", () => {
    expect(PLL).toHaveLength(21);
    const differ = PLL.flatMap(([name, alg]) =>
      pickAlg(`pll-${name.toLowerCase()}`) === alg ? [] : [`${name}: ${alg}`],
    );
    expect(differ).toEqual([]);
  });
});

describe("2단계 OLL·PLL 해법(중수·4단계 마지막 층) = 2단계 OLL·PLL 강의 공식", () => {
  it("노란 십자 셋은 가로줄·ㄱ자·점 공식의 첫 공식이다", () => {
    expect(EO_2LOOK).toEqual(
      ["2look-oll-line", "2look-oll-l", "2look-oll-dot"].map(twoLook),
    );
  });

  it("코너 방향 일곱은 수네·안티수네·H·파이·U·T·나비넥타이 공식이다", () => {
    expect(OCLL).toEqual(
      [27, 26, 21, 22, 23, 24, 25].map((k) => twoLook(`2look-oll-${k}`)),
    );
  });

  it("코너 자리는 헤드라이트 하나 T퍼뮤, 없으면 Y퍼뮤", () => {
    expect(CPLL).toEqual(
      ["2look-pll-headlights", "2look-pll-diagonal"].map(twoLook),
    );
  });

  it("엣지 자리는 M 공식 Ua·Ub퍼뮤와 H·Z퍼뮤", () => {
    expect(EPLL).toEqual(
      ["2look-pll-ua", "2look-pll-ub", "2look-pll-h", "2look-pll-z"].map(
        twoLook,
      ),
    );
  });

  it.each(SEEDS)("중수 해법은 씨앗 %i에서 이 표의 공식만 친다", (seed) => {
    const r = solveIntermediate3(randomCubeState(3, seed));
    expect(
      [
        offTable(r, "eo", EO_2LOOK),
        offTable(r, "co", OCLL),
        offTable(r, "cp", CPLL),
        offTable(r, "ep", EPLL),
      ].filter(Boolean),
    ).toEqual([]);
  });
});

describe("ZZ 해법 = ZZ 마지막 층 강의 공식(2단계 코너 일곱 → 2단계 PLL)", () => {
  it("코너 방향·코너 자리·엣지 자리 표가 ZZ 강이 고르는 공식과 같다", () => {
    expect(new Set(OCLL)).toEqual(new Set(ZZ_LL_ALGS.co));
    expect(CPLL).toEqual(ZZ_LL_ALGS.cp);
    expect(EPLL).toEqual(ZZ_LL_ALGS.ep);
  });

  it.each(SEEDS)(
    "홈 시연 ZZ는 씨앗 %i에서 노란 면 → 코너 자리 → 엣지 자리를 이 표로 친다",
    (seed) => {
      const r = solveZZ(randomCubeState(3, seed));
      expect(r.stages.slice(-3).map((s) => s.name)).toEqual(["co", "cp", "ep"]);
      expect(
        [
          offTable(r, "co", ZZ_LL_ALGS.co),
          offTable(r, "cp", ZZ_LL_ALGS.cp),
          offTable(r, "ep", ZZ_LL_ALGS.ep),
        ].filter(Boolean),
      ).toEqual([]);
    },
  );
});

describe("루 해법 CMLL = 루 CMLL 강의 공식", () => {
  const cmllText = ROUX.lessons
    .find((l) => l.id === "roux-cmll")
    ?.steps.map((s) => s.body)
    .join(" ");

  it("코너 방향은 강이 말하는 2단계 코너 단계 공식 일곱", () => {
    expect(cmllText).toContain("CFOP 2단계 OLL의 코너 단계(수네 등 7개)");
    expect(new Set(OCLL)).toEqual(
      new Set(
        TWO_LOOK_OLL.filter((c) => c.group === "corners").map((c) => c.algs[0]),
      ),
    );
  });

  it("코너 자리는 강이 치는 A퍼뮤와 Y퍼뮤", () => {
    const [a, y] = ROUX_CMLL_CP;
    expect(cmllText).toContain(`${a}(A퍼뮤라고 불러요)`);
    expect(PLL_CASES.find((c) => c.id === "pll-aa")?.algs).toContain(a);
    expect(cmllText).toContain("Y퍼뮤");
    expect(y).toBe(twoLook("2look-pll-diagonal"));
  });

  it.each(SEEDS)(
    "홈 시연 루는 씨앗 %i의 CMLL을 「윗면 돌리기 + 방향 공식 + 윗면 돌리기 + 자리 공식 + 윗면 돌리기」로 친다",
    (seed) => {
      const r = solveRoux(randomCubeState(3, seed));
      const moves = (stageMoves(r, "cmll") ?? []).join(" ");
      // 한 단계 안에서 이웃한 같은 면 수는 합쳐지므로(방향 공식 끝 R + 자리 공식 첫 R' 등) 합친 꼴로 견준다
      const u = ["", "U", "U2", "U'"];
      const found = u.some((u1) =>
        ["", ...OCLL].some((co) =>
          u.some((u2) =>
            ["", ...ROUX_CMLL_CP].some((cp) =>
              u.some((u3) => merged([u1, co, u2, cp, u3].join(" ")) === moves),
            ),
          ),
        ),
      );
      expect(found, moves).toBe(true);
    },
  );

  it("CMLL 강 해 보기 모범 답은 홈 시연 루가 같은 섞기(대회 섞기 씨앗 7)에서 친 CMLL이다", () => {
    const text = scramble("333", 7).text;
    const r = solveRoux(applyMoves(3, solvedCube(3), parseMoves(3, text)));
    const tryStep = ROUX.lessons
      .find((l) => l.id === "roux-cmll")
      ?.steps.find((s) => s.kind === "try" && s.alg);
    expect(tryStep?.alg).toBe(stageMoves(r, "cmll")?.join(" "));
  });
});

describe("2×2 해법 = 2×2 강의 공식", () => {
  it("윗층 자리는 처음 맞추기의 위 층 코너 바꾸기(A퍼뮤)와 2×2 강의 Y퍼뮤", () => {
    expect(CPLL_2X2).toEqual([TOP_SWAP, Y_PERM_222]);
  });

  it("윗면 공식의 수네·안티수네는 처음 맞추기의 윗면 공식, H·T·나비넥타이는 오르테가 공식", () => {
    expect(OCLL_2X2[0]).toBe(TOP_FACE);
    expect(OCLL_2X2[1]).toBe(TOP_FACE_BACK);
    expect([OCLL_2X2[2], OCLL_2X2[5], OCLL_2X2[6]]).toEqual(
      ["ortega-oll-h", "ortega-oll-t", "ortega-oll-l"].map(ortega),
    );
  });

  it.each(SEEDS)(
    "2×2 중수 해법은 씨앗 %i의 윗층 자리에서 이 표의 공식만 친다",
    (seed) => {
      const r = solveIntermediate2(randomCubeState(2, seed));
      expect(offTable(r, "pll", CPLL_2X2)).toBeNull();
    },
  );
});
