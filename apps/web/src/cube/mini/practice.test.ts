import { type CubeMove, parseMoves } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { DrillSession } from "../practice/drill";
import { cubieStageById } from "../practice/size-stages";
import { PRACTICE_STAGES } from "../practice/stages";
import { parseFromApp } from "./app-bridge";
import {
  drillBubbleLines,
  drillPassText,
  followStates,
  MENU_STAGES,
  menuCasesFor,
  menuStagesFor,
  toggleFollow,
} from "./practice";

const open = (stage: string, pick: string, seed = 5) =>
  DrillSession.open(stage, pick, seed) as DrillSession;

/** 표기 낱말 하나를 시각 t에 둔다 */
function play(d: DrillSession, token: string, t: number) {
  for (const m of parseMoves(d.n, token) as CubeMove[]) d.input(m, t);
}

/** 고른 공식을 100ms 간격으로 통과할 때까지 친다 */
function playUntilPass(d: DrillSession) {
  let t = 0;
  for (const tok of [...d.followTokens]) {
    play(d, tok, t);
    if (d.phase === "passed") return;
    t += 100;
  }
  throw new Error("공식대로 쳐도 통과하지 않음");
}

describe("메뉴에 보일 단계", () => {
  it("사이트 연습 단계와 다른 해법 단계를 해법 카드 차례로, 묶음 이름은 해법 카드 이름", () => {
    const ids = MENU_STAGES.map((s) => s.id);
    for (const s of PRACTICE_STAGES) expect(ids).toContain(s.id);
    expect([...new Set(MENU_STAGES.map((s) => s.group))]).toEqual([
      "처음 맞추기",
      "처음 맞추기(코너 방향 먼저)",
      "공식 하나로 맞추기",
      "CFOP",
      "루",
      "ZZ",
      "ZZ(COLL·EPLL)",
      "페트루스",
      "코너 먼저",
    ]);
    // 한 해법의 단계는 메뉴에서 이어져 있다(메뉴가 묶음이 바뀔 때마다 묶음 이름을 단다)
    const runs = MENU_STAGES.map((s) => s.group).filter(
      (g, i, a) => i === 0 || a[i - 1] !== g,
    );
    expect(new Set(runs).size).toBe(runs.length);
    expect(MENU_STAGES[0]).toEqual({
      id: "beginner-cross",
      title: "십자",
      group: "처음 맞추기",
    });
  });

  it("메뉴는 지금 큐브 크기의 해법 묶음만 보인다", () => {
    const groups = (n: number) => [
      ...new Set(menuStagesFor(n).map((s) => `${s.group}: ${s.title}`)),
    ];
    expect(groups(2)).toEqual([
      "처음 맞추기: 윗면",
      "처음 맞추기: 위 층 자리",
      "3×3을 아는 사람: 코너 자리",
      "3×3을 아는 사람: 코너 방향",
      "오르테가: 반대 면(OLL)",
      "오르테가: 두 층 자리(PBL)",
    ]);
    expect(groups(4)).toEqual([
      "축소법: 엣지 짝",
      "축소법: 패리티",
      "야우: 흰 십자 엣지 셋",
      "야우: 옆 센터",
      "야우: 마지막 십자 엣지",
    ]);
    expect(groups(5)).toEqual(["축소법: 엣지 짝", "축소법: 마지막 두 엣지"]);
    expect(groups(7)).toEqual(["축소법: 엣지 짝", "축소법: 토끼이빨"]);
    expect(menuStagesFor(3)).toEqual(MENU_STAGES);
  });

  it("단계 하위 메뉴의 상황은 자료 차례 그대로, 모양 묶음 이름과 함께(앱 코어 case_menu_lines와 같은 줄)", () => {
    const stage = cubieStageById("oll");
    const cases = menuCasesFor("oll");
    expect(cases.map((c) => c.id)).toEqual(stage?.cases.map((c) => c.id));
    expect(cases[0]).toEqual({
      id: stage?.cases[0]?.id,
      name: stage?.cases[0]?.name,
      group: stage?.cases[0]?.group ?? null,
    });
    expect(menuCasesFor("없는-단계")).toEqual([]);
  });

  // 크기마다 첫 단계: 그 크기 큐브로 상황을 만들고, 흔한 공식을 고르고 치면 통과한다
  for (const n of [2, 4, 5, 6, 7]) {
    it(`${n}×${n}: 그 크기 큐브로 상황을 만들고 고른 공식을 치면 통과한다`, () => {
      const id = menuStagesFor(n)[0]?.id as string;
      const d = open(id, "");
      expect(d.n).toBe(n);
      expect(d.setFollow(0)).toBe(true);
      playUntilPass(d);
      expect([d.phase, d.passes]).toEqual(["passed", 1]);
    });
  }
});

describe("화면 글(앱 말풍선 줄과 같다)", () => {
  it("고른 공식이 없으면 제목 「단계 · 상황」 한 줄", () => {
    const d = open("pll", "pll-t");
    expect(drillBubbleLines(d)).toEqual([
      { text: `PLL · ${d.case.name}`, style: "title" },
    ]);
  });

  it("고른 공식: 친 데까지 done, 다음 수 now, 남은 것 next", () => {
    const d = open("pll", "pll-t");
    d.setFollow(0);
    play(d, d.followTokens[0] as string, 0);
    const states = followStates(d).map((s) => s.state);
    expect(states.slice(0, 3)).toEqual(["done", "now", "next"]);
    const alg = drillBubbleLines(d)[1];
    expect(alg?.style).toBe("alg");
    expect(alg?.text).toBe(d.followTokens.join(" "));
    // 낱말 사이에 빈칸 꼴을 끼운다(앱 말풍선 낱말 꼴)
    expect(alg?.spans?.slice(0, 3)).toEqual([
      { text: d.followTokens[0], style: "done" },
      { text: " ", style: "next" },
      { text: d.followTokens[1], style: "now" },
    ]);
  });

  it("벗어나면 그 수를 wrong(빨강)으로, 되돌리면 다시 now", () => {
    const d = open("pll", "pll-t");
    d.setFollow(0);
    const first = d.followTokens[0] as string;
    play(d, first, 0);
    play(d, first.startsWith("D") ? "B" : "D", 1);
    expect(followStates(d)[1]?.state).toBe("wrong");
    d.undo(2);
    expect(followStates(d)[1]?.state).toBe("now");
  });

  it("통과하면 「통과 · 시간 · 수」 줄과 모든 낱말 done, 1분 넘으면 분:초 뒤에 「초」를 붙이지 않는다", () => {
    const d = open("pll", "pll-t");
    d.setFollow(0);
    playUntilPass(d);
    const r = d.result as { ms: number; moves: number };
    const sec = (r.ms / 1000).toFixed(2);
    expect(drillBubbleLines(d).at(-1)).toEqual({
      text: `통과 · ${sec}초 · ${r.moves}수`,
      style: "ok",
    });
    expect(new Set(followStates(d).map((s) => s.state))).toEqual(
      new Set(["done"]),
    );
    d.result = { ms: 62_000, moves: 30 };
    expect(drillPassText(d)).toBe("통과 · 1:02.00 · 30수");
  });

  it("맞춘 모양(맞추기 키)은 통과 줄이 없다", () => {
    const d = open("f2l", "");
    d.showSolved();
    expect(drillBubbleLines(d).some((l) => l.style === "ok")).toBe(false);
  });
});

describe("공식 목록 누르기(앱 코어 drill_follow)", () => {
  it("누르면 고르고, 같은 줄을 다시 누르면 끄고, 다른 줄을 누르면 그 줄로", () => {
    const d = open("pll", "pll-t");
    toggleFollow(d, 0);
    expect(d.followIndex).toBe(0);
    toggleFollow(d, 0);
    expect(d.followIndex).toBeNull();
    toggleFollow(d, 1);
    expect(d.followIndex).toBe(1);
  });

  it("없는 줄을 누르면 끈다", () => {
    const d = open("pll", "pll-t");
    toggleFollow(d, 0);
    toggleFollow(d, 999);
    expect(d.followIndex).toBeNull();
  });
});

describe("다리: practice 메시지", () => {
  it("단계 시작(섞어서·상황 하나)·끝내기를 읽고, 틀린 꼴은 버린다", () => {
    expect(parseFromApp({ type: "practice", stage: "f2l" })).toEqual({
      type: "practice",
      stage: "f2l",
    });
    expect(
      parseFromApp({ type: "practice", stage: "pll", case: "pll-t" }),
    ).toEqual({ type: "practice", stage: "pll", case: "pll-t" });
    expect(parseFromApp({ type: "practice", stage: "pll", case: "" })).toEqual({
      type: "practice",
      stage: "pll",
    });
    expect(parseFromApp({ type: "practice", stage: null })).toEqual({
      type: "practice",
      stage: null,
    });
    expect(parseFromApp({ type: "practice", stage: 3 })).toBeNull();
  });
});
