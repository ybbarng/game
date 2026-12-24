// 「공식 하나로 맞추기」 강(lessons-one-alg.ts)의 시연·해 보기 모범 답이 경우별 정해진 길(one-alg-path.ts)과 같고, 고르기
// 문제의 답이 그림 상황과 맞으며, 쥐는 기준 고리가 강 글이 말하는 기준(자리 또는 조각)을 가리키는지 엔진으로 본다(docs/56).
import {
  applyMoves,
  cubeGroups,
  cubeTopology,
  faceColors,
  isSolved,
  parseMoves,
  solvedCube,
  U,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { BEGINNER_CASE_SHEETS, caseFocus } from "./beginner-cases";
import { courseById } from "./courses";
import { isSlotFocus } from "./focus";
import { goalMet, maskFor } from "./judge";
import { ONE_ALG_333 } from "./lessons-one-alg";
import {
  bottomYellows,
  EDGE_FLIP,
  edgesMatched,
  edgesUp,
  nextOneAlgStep,
  ONE_ALG_STAGES,
  type OneAlgStageId,
  oneAlgGrip,
  oneAlgMoves,
  oneAlgPick,
  placedCorners,
  runOneAlgStage,
  TWIST,
  twistFormula,
} from "./one-alg-path";
import type { LessonStep } from "./types";

const STAGE: Record<string, OneAlgStageId> = {
  "333-one-alg-corners": "corners",
  "333-one-alg-second": "second",
  "333-one-alg-eo": "eo",
  "333-one-alg-ep": "ep",
  "333-one-alg-twist": "twist",
  "333-one-alg-place": "place",
};
const norm = (alg: string) => alg.trim().split(/\s+/).join(" ");
const at = (alg: string) => applyMoves(3, solvedCube(3), parseMoves(3, alg));
const stateOf = (step: LessonStep): PuzzleState =>
  at((step.setup as { alg: string }).alg);
const lesson = (id: string) => ONE_ALG_333.lessons.find((l) => l.id === id);
const stepWith = (id: string, text: string) => {
  const s = lesson(id)?.steps.find((x) => x.body.includes(text));
  if (!s) throw new Error(`${id}에 「${text}」 쪽이 없다`);
  return s;
};
const stageLessons = ONE_ALG_333.lessons.filter((l) => STAGE[l.id]);

describe("강 차례와 이름", () => {
  it("강은 첫 강 「트위스트·역트위스트와 쥐는 방향」과 단계 여섯이고, 차례가 기준 영상 그대로다(흰 십자는 처음 맞추기 강)", () => {
    expect(ONE_ALG_333.lessons.map((l) => l.title)).toEqual([
      "트위스트·역트위스트와 쥐는 방향",
      "첫 층 코너",
      "둘째 층 엣지",
      "노란 십자",
      "위 엣지 위치",
      "위 코너 방향",
      "위 코너 위치",
    ]);
    // 해법 배우기의 강의: 앞에 전체 흐름, 끝에 처음부터 끝까지
    expect(courseById("333-one-alg")?.lessons.map((l) => l.title)).toEqual([
      "트위스트·역트위스트와 쥐는 방향",
      "전체 흐름",
      "첫 층 코너",
      "둘째 층 엣지",
      "노란 십자",
      "위 엣지 위치",
      "위 코너 방향",
      "위 코너 위치",
      "처음부터 끝까지",
    ]);
    expect(courseById("333-one-alg")?.stages?.map((s) => s.title)).toEqual(
      ONE_ALG_STAGES.map((s) => s.title),
    );
  });
});

describe("강 모범 답 = 경우별 정해진 길", () => {
  for (const l of stageLessons) {
    const stage = STAGE[l.id] as OneAlgStageId;
    l.steps.forEach((step, i) => {
      if (!step.alg || !step.setup || !("alg" in step.setup)) return;
      it(`${l.title} ${i + 1}번(${step.kind})`, () => {
        const r = runOneAlgStage(stage, stateOf(step));
        const want = norm(r.steps.map(oneAlgMoves).join(" "));
        // 시연은 공식 한 번 단위: 풀이의 첫 걸음(쥐기 + 공식 n번)의 끝과 같다. 직접 치기는 그 앞부분
        const first = norm(r.steps[0] ? oneAlgMoves(r.steps[0]) : "");
        if (step.kind === "turn")
          expect(want.startsWith(norm(step.alg as string))).toBe(true);
        else if (step.kind === "demo")
          expect(first.endsWith(norm(step.alg as string))).toBe(true);
        else expect(want).toBe(norm(step.alg as string));
        if (step.goal) expect(goalMet(3, r.state, step.goal)).toBe(true);
      });
    });
  }

  it("첫 강의 직접 치기·해 보기는 트위스트 넷(바로·거꾸로, 오른손·왼손)이고, 해 보기는 트위스트 여섯 번에 처음 모습이 되는 것을 쓴다", () => {
    const intro = lesson("333-one-alg-intro");
    const turns = (intro?.steps ?? [])
      .filter((s) => s.kind === "turn")
      .map((s) => s.alg);
    expect(turns).toEqual(["R U R' U'", "U R U' R'", "L' U' L U", "U' L' U L"]);
    const tr = intro?.steps.find((s) => s.kind === "try") as LessonStep;
    expect(
      isSolved(3, applyMoves(3, stateOf(tr), parseMoves(3, tr.alg as string))),
    ).toBe(true);
  });

  it("해 보기가 넉넉하고, 단계마다 해 보기가 그 단계의 모든 경우를 한 번 이상 지난다(윗면만 돌리는 경우는 빼고)", () => {
    for (const l of stageLessons) {
      const stage = STAGE[l.id] as OneAlgStageId;
      const seen = new Set<string>();
      for (const s of l.steps) {
        if (s.kind !== "try" || !s.setup || !("alg" in s.setup)) continue;
        for (const st of runOneAlgStage(stage, stateOf(s)).steps)
          seen.add(st.caseId);
      }
      const want = (ONE_ALG_STAGES.find((x) => x.id === stage)?.cases ?? [])
        .map((c) => c.id)
        .filter((c) => c !== "align" || stage === "place");
      expect([...seen].sort(), l.id).toEqual(want.sort());
    }
  });

  it("마지막 해 보기는 그 단계 연습 섞기로 아무 경우나 낸다", () => {
    expect(stageLessons.map((l) => l.steps.at(-1)?.setup)).toEqual([
      { rule: "white-cross-up" },
      { rule: "first-layer-solved" },
      { rule: "second-layer-solved" },
      { rule: "ll-cross-solved" },
      { rule: "ll-edges-solved" },
      { rule: "ll-corners-unplaced" },
    ]);
  });

  it("시연 공식은 모두 트위스트 덩어리이고(노란 십자만 F·F'로 감쌈), 덩어리 글을 이으면 쪽 공식이다", () => {
    for (const l of ONE_ALG_333.lessons)
      for (const s of l.steps) {
        if (s.chunks)
          expect(norm(s.chunks.map((c) => c.moves).join(" ")), l.id).toBe(
            norm(s.alg as string),
          );
        if (s.kind !== "demo" || !s.alg) continue;
        // 쥐기(y·윗면·아랫면 한 수)가 앞에 붙은 시연은 그 수를 뺀 공식 부분을 본다
        const rest = norm(s.alg).split(" ").slice(1).join(" ");
        expect(
          twistFormula(s.alg) ?? twistFormula(rest),
          `${l.id} ${s.alg}`,
        ).not.toBeNull();
      }
  });
});

describe("고르기 문제의 답 = 그림 상황", () => {
  it("첫 강: 트위스트 세 번이면 고리를 두른 코너 블럭 넷만 자리를 바꾸고, 여섯 번이면 처음 모습이다", () => {
    const step = stepWith("333-one-alg-intro", "트위스트 세 번을 자세히");
    const s = at(step.alg as string);
    const c = faceColors(3, s);
    const solved = faceColors(3, solvedCube(3));
    const UFR = [8, 9, 20];
    const DFR = [29, 26, 15];
    const UBL = [0, 36, 47];
    const UBR = [2, 45, 11];
    const set = (cols: Uint8Array, slot: number[]) =>
      slot
        .map((i) => cols[i])
        .sort()
        .join();
    expect(set(c, UFR)).toBe(set(solved, DFR));
    expect(set(c, DFR)).toBe(set(solved, UFR));
    expect(set(c, UBL)).toBe(set(solved, UBR));
    expect(set(c, UBR)).toBe(set(solved, UBL));
    expect(isSolved(3, at(`${TWIST} ${TWIST} ${TWIST} ${step.alg}`))).toBe(
      true,
    );
  });

  it("첫 강 쥐는 방향: y'로 돌려 쥔 트위스트는 처음 쥔 모습의 F U F' U'와 같다", () => {
    const a = at(`y' ${TWIST} y`);
    expect(Array.from(faceColors(3, a))).toEqual(
      Array.from(faceColors(3, at("F U F' U'"))),
    );
  });

  it("첫 층 코너 첫 두 쪽: 앞-오른쪽 위, 흰색이 오른쪽이라 트위스트 한 번", () => {
    for (const k of [0, 1]) {
      const s = stateOf(lesson("333-one-alg-corners")?.steps[k] as LessonStep);
      expect(nextOneAlgStep("corners", s)).toMatchObject({
        caseId: "up-right",
        hold: "",
      });
    }
  });

  it("첫 층 코너 횟수 문제 쪽: 흰색이 위라 세 번", () => {
    const s = stateOf(stepWith("333-one-alg-corners", "그림은 여섯 경우와"));
    expect(nextOneAlgStep("corners", s)).toMatchObject({ caseId: "up-top" });
  });

  it("둘째 층 첫 두 쪽: 위-앞 엣지 블럭의 옆 색이 앞 센터 색이고, 앞에서 넣기", () => {
    const s = stateOf(lesson("333-one-alg-second")?.steps[1] as LessonStep);
    expect(nextOneAlgStep("second", s)).toMatchObject({
      caseId: "front",
      hold: "",
    });
  });

  it("노란 십자 둘째 쪽: 가로 일자", () => {
    const s = stateOf(lesson("333-one-alg-eo")?.steps[1] as LessonStep);
    expect(edgesUp(s).sort()).toEqual(["L", "R"]);
  });

  it("노란 십자 점 쪽은 그림이 점이고 세 번이며, 한 번 치면 앞과 오른쪽 ㄱ자다", () => {
    const dot = stateOf(stepWith("333-one-alg-eo", "늘 앞과 오른쪽에"));
    expect(edgesUp(dot)).toEqual([]);
    expect(runOneAlgStage("eo", dot).steps.length).toBe(3);
    const after = applyMoves(3, dot, parseMoves(3, EDGE_FLIP));
    expect(edgesUp(after).sort()).toEqual(["F", "R"]);
  });

  it("위 엣지 위치 첫 쪽: 제자리 엣지 블럭은 앞 하나", () => {
    const s = stateOf(lesson("333-one-alg-ep")?.steps[0] as LessonStep);
    expect(edgesMatched(s)).toEqual(["F"]);
  });

  it("위 엣지 위치 횟수 쪽: 앞 하나만 맞고 오른쪽 블럭이 갈 곳이 왼쪽이라 두 번", () => {
    const s = stateOf(stepWith("333-one-alg-ep", "몇 번 칠지는 오른쪽"));
    expect(edgesMatched(s)).toEqual(["F"]);
    expect(nextOneAlgStep("ep", s)).toMatchObject({
      caseId: "one-left",
      hold: "",
    });
  });

  it("위 엣지 위치 「하나만 맞는 방향이 없을 때」 쪽: 정말 하나만 맞는 윗면 돌리기가 없다", () => {
    const step = stepWith("333-one-alg-ep", "하나만 맞는 방향이 없을 때");
    const setup = (step.setup as { alg: string }).alg;
    expect(
      ["", "U", "U'", "U2"].map(
        (u) => edgesMatched(at(`${setup} ${u}`)).length,
      ),
    ).not.toContain(1);
  });

  it("위 코너 방향 첫 두 쪽: 노란 면이 아래이고 앞-오른쪽 아래 블럭의 노란색이 오른쪽이라 두 번", () => {
    for (const k of [0, 1]) {
      const s = stateOf(lesson("333-one-alg-twist")?.steps[k] as LessonStep);
      expect(faceColors(3, s)[31]).toBe(faceColors(3, solvedCube(3))[31]);
      expect(bottomYellows(s)[0]).toBe("R");
      expect(nextOneAlgStep("twist", s)).toMatchObject({
        caseId: "right",
        hold: "",
      });
    }
  });

  it("둘째 층 빼기 시연: 첫 덩어리(역트위스트)만 쳐도 뒤집혀 있던 앞-오른쪽 엣지 블럭이 위 층으로 올라온다", () => {
    const step = stepWith("333-one-alg-second", "잘못 든 엣지 블럭이 있어요");
    const s = stateOf(step);
    const c = faceColors(3, s);
    // 앞-오른쪽 자리(스티커 23·12)에 든 엣지 블럭의 두 색
    const colors = [c[23], c[12]].sort().join();
    const after = faceColors(3, applyMoves(3, s, parseMoves(3, "U R U' R'")));
    const TOP_EDGES = [
      [5, 10],
      [7, 19],
      [3, 37],
      [1, 46],
    ];
    expect(
      TOP_EDGES.some(
        (slot) =>
          slot
            .map((i) => after[i])
            .sort()
            .join() === colors,
      ),
    ).toBe(true);
  });

  it("위 코너 방향 둘째 블럭 시연: 노란색이 앞을 볼 블럭은 앞-왼쪽 아래에 있고 D 한 번으로 앞-오른쪽 아래에 온다", () => {
    const step = stepWith("333-one-alg-twist", "앞-왼쪽 아래에 있어요");
    const s = stateOf(step);
    expect(nextOneAlgStep("twist", s)).toMatchObject({
      caseId: "front",
      hold: "D",
    });
    expect(step.focus?.map((x) => [...x].sort().join(""))).toEqual(["DFL"]);
    // 데려오기 전 앞-왼쪽 아래 블럭의 노란색은 왼쪽, D 뒤 앞-오른쪽 아래에서는 앞(그래서 네 번)
    expect(bottomYellows(s)[1]).toBe("L");
    expect(bottomYellows(applyMoves(3, s, parseMoves(3, "D")))[0]).toBe("F");
  });

  it("위 코너 위치 첫 두 쪽: 제자리 코너 블럭은 앞-오른쪽 위 하나이고 한 번", () => {
    for (const k of [0, 1]) {
      const s = stateOf(lesson("333-one-alg-place")?.steps[k] as LessonStep);
      expect(placedCorners(s)).toEqual([0]);
      expect(nextOneAlgStep("place", s)).toMatchObject({ caseId: "one-back" });
    }
  });

  it("위 코너 위치 두 번 쪽과 제자리 없음 쪽", () => {
    const two = stateOf(stepWith("333-one-alg-place", "몇 번 칠지는 앞-왼쪽"));
    expect(nextOneAlgStep("place", two)).toMatchObject({ caseId: "one-left" });
    const none = stateOf(stepWith("333-one-alg-place", "하나도 없을 때가"));
    expect(placedCorners(none)).toEqual([]);
  });
});

describe("쥐는 기준 고리(자리 또는 조각, docs/47 16-33)", () => {
  it("시연·해 보기의 고리는 규칙이 고르는 쥐는 기준이고, 자리가 기준인 시연은 맞출 조각부터 보인다", () => {
    const wrong: string[] = [];
    for (const l of stageLessons) {
      const stage = STAGE[l.id] as OneAlgStageId;
      l.steps.forEach((step, i) => {
        if (!step.setup || !("alg" in step.setup)) return;
        const start = stateOf(step);
        const want = oneAlgGrip(stage, start);
        if ((step.kind === "demo" || step.kind === "try") && want.length)
          if (JSON.stringify(step.focus) !== JSON.stringify(want))
            wrong.push(`${l.id} ${i + 1}번 고리 ${step.focus} ≠ ${want}`);
        const pick = step.kind === "demo" ? oneAlgPick(stage, start) : [];
        if (JSON.stringify(step.pick ?? []) !== JSON.stringify(pick))
          wrong.push(`${l.id} ${i + 1}번 맞출 조각 ${step.pick} ≠ ${pick}`);
      });
    }
    expect(wrong).toEqual([]);
  });

  it("첫 층 코너는 넣을 자리(앞-오른쪽 아래)에, 잘못 든 블럭은 그 블럭에 고리를 두른다. 둘째 층부터는 조각", () => {
    const kinds: string[] = [];
    for (const sheet of Object.values(BEGINNER_CASE_SHEETS)) {
      if (sheet.stage.path !== "one-alg") continue;
      for (const c of sheet.cases) {
        const names = caseFocus(sheet, c);
        if (!names.length) continue;
        const kind = names.every(isSlotFocus) ? "자리" : "조각";
        kinds.push(`${sheet.stage.id}/${c.id} ${kind}`);
      }
    }
    const slot = (k: string) =>
      k.startsWith("corners/") && !k.startsWith("corners/stuck");
    expect(kinds.filter((k) => k.endsWith("자리"))).toEqual(
      kinds.filter((k) => slot(k)).map((k) => k.replace(/ .*/, " 자리")),
    );
    // 흰색이 오른쪽인 위 층 코너: 고리는 블럭이 아니라 앞-오른쪽 아래 자리
    expect(oneAlgGrip("corners", at("z2 U R U' R'"))).toEqual(["@DFR"]);
    expect(oneAlgPick("corners", at("z2 U R U' R'"))).toEqual(["URF"]);
  });

  it("경우 표에서 고리가 없는 그림은 끝난 모양과 쥐는 기준이 없는 모양뿐이다", () => {
    const bare: string[] = [];
    for (const [name, sheet] of Object.entries(BEGINNER_CASE_SHEETS)) {
      if (sheet.stage.path !== "one-alg" || name.endsWith("-look")) continue;
      for (const c of sheet.cases)
        if (caseFocus(sheet, c).length === 0) bare.push(`${name}/${c.id}`);
    }
    expect(bare).toEqual([
      "beginner-oa-eo/dot",
      "beginner-oa-eo/done",
      "beginner-oa-ep/align",
      "beginner-oa-ep/pairs",
      "beginner-oa-twist/done",
      "beginner-oa-place/align",
      "beginner-oa-place/none",
      "beginner-oa-place/done",
    ]);
  });
});

describe("가리기는 앞 단계까지 맞춘 조각을 가리지 않는다", () => {
  const g = cubeGroups(3, U);
  const topo = cubeTopology(3);
  const EARLIER: Record<string, readonly number[]> = {
    "333-one-alg-corners": [...g.cross, ...g.centers],
    "333-one-alg-second": [...g.cross, ...g.firstLayerCorners, ...g.centers],
    "333-one-alg-eo": g.f2l,
    "333-one-alg-ep": g.f2l,
    "333-one-alg-twist": [...g.f2l, ...g.lastLayerEdges],
  };
  for (const [id, want] of Object.entries(EARLIER))
    it(id, () => {
      const hidden: string[] = [];
      lesson(id)?.steps.forEach((step, i) => {
        const mask = maskFor(3, step.mask);
        if (!mask) return;
        for (const p of want)
          if (
            (topo.pieces[p]?.stickers ?? []).some((s) => mask[s] !== "visible")
          )
            hidden.push(`${i + 1}번 쪽(${step.mask}) 조각 ${p}`);
      });
      expect(hidden).toEqual([]);
    });
});

describe("글", () => {
  const texts = () =>
    (courseById("333-one-alg")?.lessons ?? []).flatMap((l) => [
      l.summary,
      ...l.steps.flatMap((s) => [
        s.body,
        s.passedText ?? "",
        s.quiz?.question ?? "",
        s.quiz?.why ?? "",
        ...(s.quiz?.choices ?? []),
        ...(s.chunks?.map((c) => c.says) ?? []),
      ]),
    ]);

  it("「될 때까지」·「최대」·「한두 번」 같은 끝없는 말이 없다", () => {
    const words = /때까지|최대|한두 번|알아서|적당히|잘 보고/;
    expect(texts().filter((t) => words.test(t))).toEqual([]);
  });

  it("전문 이름(퍼뮤·수네·섹시 무브·OLL·PLL)과 화면의 거울 판과 헷갈릴 「거울」을 쓰지 않는다", () => {
    const words = /퍼뮤|수네|섹시|OLL|PLL|permutation|거울(?! 판)/i;
    expect(texts().filter((t) => words.test(t))).toEqual([]);
  });

  it("「트위스트」·「역트위스트」는 첫 강 첫 두 쪽에서 공식을 보인 뒤에 이름을 붙인다", () => {
    const intro = lesson("333-one-alg-intro")?.steps ?? [];
    const first = intro[0]?.body ?? "";
    expect(first.indexOf("R U R' U'")).toBeLessThan(
      first.indexOf("「트위스트」"),
    );
    const second = intro[1]?.body ?? "";
    expect(second.indexOf("U R U' R'")).toBeLessThan(
      second.indexOf("「역트위스트」"),
    );
  });
});
