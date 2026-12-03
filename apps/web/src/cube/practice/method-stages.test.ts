import { applyMoves, parseMoves } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { notationKeymap, twoHandKeymap } from "../input/keymaps";
import { keysForMove } from "../keys/move-keys";
import { BEGINNER_CASE_SHEETS } from "../learn/beginner-cases";
import { COLL_PICKS } from "../learn/coll-picks";
import { goalMet } from "../learn/judge";
import { algTokens } from "../learn/notation";
import { MORE_STAGES, startsAtGoal } from "./method-stages";
import { choicesOf } from "./pick-alg";
import { alignPrefix, caseStart, SHAPE_TURNS } from "./problem";

const stage = (id: string) => {
  const s = MORE_STAGES.find((x) => x.id === id);
  if (!s) throw new Error(id);
  return s;
};

describe("Cubie 공식 연습: 3×3 다른 해법 단계", () => {
  it("해법마다 강의 단계 차례대로, 상황 수는 강 경우 표 그대로(끝 그림·윗면만 돌리는 그림 뺌)", () => {
    expect(MORE_STAGES.map((s) => [s.id, s.title, s.cases.length])).toEqual([
      ["tf-cross", "흰 십자", 4],
      ["tf-corners", "첫 층 코너", 4],
      ["tf-second", "둘째 층 엣지", 3],
      ["tf-eo", "엣지 방향", 3],
      ["tf-ep", "엣지 위치", 2],
      ["tf-twist", "코너 방향", 7],
      ["tf-place", "코너 위치", 3],
      ["oa-corners", "첫 층 코너", 6],
      ["oa-second", "둘째 층 엣지", 3],
      ["oa-eo", "노란 십자", 3],
      ["oa-ep", "위 엣지 위치", 3],
      ["oa-twist", "위 코너 방향", 3],
      ["oa-place", "위 코너 위치", 4],
      ["roux-fb", "첫 블록", 3],
      ["roux-sb", "둘째 블록", 2],
      ["roux-cmll", "위 층 코너(CMLL)", 3],
      ["roux-lse-eo", "LSE 엣지 방향", 3],
      ["roux-lse-ulur", "LSE 왼쪽·오른쪽", 2],
      ["roux-lse-ep", "LSE 가운데 줄", 2],
      ["zz-eo", "엣지 방향", 2],
      ["pt-222", "2×2×2", 27],
      ["pt-223", "2×2×3", 26],
      ["pt-eo", "엣지 방향", 3],
      ["pt-f2l", "F2L 마무리", 16],
      // 코너 먼저: 첫 층 코너 6 · 위 코너 자리 3 · 위 코너 방향 2 / 흰 엣지 4 · 노란 엣지 3 · 가운데 층 자리 5 · 뒤집기 3
      ["cf-corners", "코너 여덟", 11],
      ["cf-edges", "엣지 열둘", 15],
      // ZZ(COLL·EPLL)의 COLL은 경우 표 대신 강의 공식 묶음 42 그대로(docs/47 16-60)
      ["zzc-coll", "COLL", 42],
    ]);
  });

  it("코너 먼저는 강의 경우 표를 차례대로 잇고, 표마다 그 쥔 모습으로 상황을 만들며 통과 모양도 표마다 다르다", () => {
    const cf = stage("cf-corners");
    expect([...new Set(cf.cases.map((c) => c.group))]).toEqual([
      BEGINNER_CASE_SHEETS["beginner-cf-corners"].title,
      BEGINNER_CASE_SHEETS["beginner-cf-place"].title,
      BEGINNER_CASE_SHEETS["beginner-cf-twist"].title,
    ]);
    expect(cf.cases.map((c) => c.name)).toEqual([
      ...BEGINNER_CASE_SHEETS["beginner-cf-corners"].cases.map(
        (c) => c.caption,
      ),
      ...BEGINNER_CASE_SHEETS["beginner-cf-place"].cases
        .filter((c) => c.id !== "align")
        .map((c) => c.caption),
      ...BEGINNER_CASE_SHEETS["beginner-cf-twist"].cases
        .filter((c) => c.id !== "align")
        .map((c) => c.caption),
    ]);
    const edges = stage("cf-edges");
    // 흰 엣지는 흰 면 위, 노란 엣지는 z2(노란 면 위), 가운데 층은 z′(흰 면 왼쪽)로 쥔 모습에서 시작한다
    const grip = (setup = "") => {
      const first = setup.split(" ")[0] ?? "";
      return /^[xyz]/.test(first) ? first : "";
    };
    expect(
      edges.cases.map((c) => [c.id, grip(c.setup), edges.goal(c)]),
    ).toEqual([
      ["cf-edges-front", "", "cf-white-edges"],
      ["cf-edges-back", "", "cf-white-edges"],
      ["cf-edges-down", "", "cf-white-edges"],
      ["cf-edges-top", "", "cf-white-edges"],
      ["cf-edges-front-left", "z2", "cf-yellow-edges"],
      ["cf-edges-back-left", "z2", "cf-yellow-edges"],
      ["cf-edges-top-2", "z2", "cf-yellow-edges"],
      ["cf-edges-centers", "z'", "solved"],
      ["cf-edges-cycle", "z'", "solved"],
      ["cf-edges-cycle-back", "z'", "solved"],
      ["cf-edges-swap", "z'", "solved"],
      ["cf-edges-cross", "z'", "solved"],
      ["cf-edges-pair", "z'", "solved"],
      ["cf-edges-diagonal", "z'", "solved"],
      ["cf-edges-pair-2", "z'", "solved"],
    ]);
    // 공식은 강의 정해진 길 그대로(노란 엣지 앞-왼쪽 = R' E' R2 E' R' 한 번)
    expect(
      edges.cases.find((c) => c.id === "cf-edges-front-left")?.algs,
    ).toEqual(["R' E' R2 E' R'"]);
  });

  it("상황 이름은 강 경우 표의 그림 글 그대로다", () => {
    const tf = stage("tf-twist");
    expect(tf.cases.map((c) => c.name)).toEqual(
      BEGINNER_CASE_SHEETS["beginner-tf-twist"].cases
        .filter((c) => c.id !== "done")
        .map((c) => c.caption),
    );
    // 표 여럿을 이은 단계는 표마다 모양 묶음으로 가른다
    const f2l = stage("pt-f2l");
    expect(f2l.cases[0]?.name).toBe("바닥 엣지 블럭이 위 층");
    expect([...new Set(f2l.cases.map((c) => c.group))]).toEqual([
      BEGINNER_CASE_SHEETS["beginner-pt-base"].title,
      BEGINNER_CASE_SHEETS["beginner-pt-out"].title,
      BEGINNER_CASE_SHEETS["beginner-pt-pair"].title,
    ]);
  });

  // 강의 정해진 길이 내는 수라 그 시작 모양에서 정확히 통과 모양이 된다. 윗면을 돌려 둔 모양은 맞춤(U·y)을 붙여서
  it("모든 단계·상황·윗면 돌리기에서, 맞춤을 붙인 공식이 시작 모양을 통과 모양까지 푼다", () => {
    const fails: string[] = [];
    let checked = 0;
    for (const st of MORE_STAGES)
      for (const c of st.cases)
        for (const alg of choicesOf(c))
          for (const turn of st.auf ? SHAPE_TURNS : [""]) {
            checked++;
            const start = caseStart(st, c, turn);
            const pre = alignPrefix(st, c, start, alg);
            const end =
              pre === null
                ? null
                : applyMoves(3, start, parseMoves(3, `${pre} ${alg}`));
            if (!end || !goalMet(3, end, st.goal(c)))
              fails.push(`${st.id} ${c.id} [${turn}]`);
          }
    expect(fails).toEqual([]);
    // 상황마다 공식 하나, 흰 면 아래로 쥔 단계는 윗면 돌리기 넷. COLL은 42에 H 모양 1의 CubeSkills 대안 하나
    expect(checked).toBe(
      159 + 11 + 15 + (15 + 2 + 27 + 26 + 3 + 16) * 4 + (42 + 1) * 4,
    );
  });

  it("시작 모양에는 아직 통과 모양이 이뤄져 있지 않다", () => {
    const done = MORE_STAGES.flatMap((st) =>
      st.cases.filter((c) => startsAtGoal(st, c)).map((c) => c.id),
    );
    expect(done).toEqual([]);
  });

  it("단계 id와 상황 id가 겹치지 않는다", () => {
    const ids = MORE_STAGES.flatMap((s) => s.cases.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("모든 공식의 수마다 3×3 두 손·표기 배치에 키가 있다", () => {
    const missing: string[] = [];
    for (const km of [twoHandKeymap(), notationKeymap()])
      for (const st of MORE_STAGES)
        for (const c of st.cases)
          for (const t of algTokens(c.algs[0] as string))
            if (!keysForMove(km, 3, t)?.length)
              missing.push(`${km.preset} ${st.id} ${t}`);
    expect(missing).toEqual([]);
  });

  it("ZZ(COLL·EPLL) COLL 단계의 상황은 강의 42경우 그대로, 대표 공식은 강이 고른 공식이다", () => {
    const coll = stage("zzc-coll");
    expect(coll.method).toBe("zz-coll");
    expect(coll.cases.map((c) => [c.id, c.name, c.algs[0]])).toEqual(
      COLL_PICKS.map((p) => [p.id, p.name, p.alg]),
    );
  });

  it("공식은 강의 경우별 정해진 길 그대로다(예: 코너 방향 먼저 엣지 방향 점 = 공식 → U → 공식 두 번)", () => {
    const eo = stage("tf-eo");
    const dot = eo.cases.find((c) => c.id === "tf-eo-dot");
    const flip = "R' U' F' U F R";
    expect(dot?.algs).toEqual([`${flip} U ${flip} ${flip}`]);
  });
});
