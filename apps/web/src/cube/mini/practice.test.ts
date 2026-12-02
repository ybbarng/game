import { type CubeMove, faceColors, parseMoves } from "@game/cube-engine";
import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { twoHandKeymap } from "../input/keymaps";
import { keysForMove } from "../keys/move-keys";
import {
  PracticeSession,
  SOLVED_PAUSE_MS,
  WRONG_SHOW_MS,
} from "../practice/session";
import { cubieStageById } from "../practice/size-stages";
import { PRACTICE_STAGES, stageById } from "../practice/stages";
import { PRACTICE_KEY } from "../practice/store";
import { parseFromApp } from "./app-bridge";
import { moveKeySpans } from "./key-spans";
import {
  MENU_STAGES,
  menuStagesFor,
  miniPracticeStorage,
  practiceBubbleLines,
} from "./practice";

const keymap = twoHandKeymap();
const mv = (t: string): CubeMove => parseMoves(3, t)[0] as CubeMove;

function memory() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

function session(mode: "follow" | "see" = "follow") {
  const clock = new ManualClock();
  const base = memory();
  const s = new PracticeSession({
    stage: stageById("beginner-second") as never,
    mode,
    keymap,
    clock,
    seed: () => 3,
    storage: miniPracticeStorage(base),
  });
  return { s, clock, base };
}

const KEYS = { again: "Enter" };

describe("Cubie 공식 연습 기록 자리", () => {
  it("사이트 연습 기록 꼴 그대로 cube.mini. 아래에 둔다(사이트 기록·맞추기 기록과 섞이지 않는다)", () => {
    const { s, clock, base } = session();
    for (const t of s.tokens) {
      clock.advance(100);
      s.input(mv(t));
    }
    expect([...base.m.keys()]).toEqual(["cube.mini.practice.v1"]);
    expect(base.m.has(PRACTICE_KEY)).toBe(false);
    expect(base.m.has("cube.mini.v1")).toBe(false);
  });
});

describe("앱 메뉴에 넘길 단계", () => {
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
      "페트루스",
    ]);
    // 한 해법의 단계는 메뉴에서 이어져 있다(앱 메뉴가 묶음이 바뀔 때마다 묶음 이름을 단다)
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
});

describe("크기마다 메뉴와 연습(docs/47 16-43)", () => {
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

  // 크기마다 첫 단계를 따라 치기로 한 문제: 보인 공식을 그 크기 큐브에 차례로 치면 맞춤, 틀린 수의 키는 그 크기 배치에서
  for (const n of [2, 4, 5, 6, 7]) {
    it(`${n}×${n}: 그 크기 큐브로 연습하고 공식을 치면 맞춘다`, () => {
      const stage = cubieStageById(menuStagesFor(n)[0]?.id);
      if (!stage) throw new Error(`${n}×${n} 단계 없음`);
      const clock = new ManualClock();
      const s = new PracticeSession({
        stage,
        mode: "follow",
        keymap,
        clock,
        seed: () => 5,
        storage: miniPracticeStorage(memory()),
      });
      expect(s.n).toBe(n);
      expect(faceColors(n, s.state as never)).toHaveLength(6 * n * n);
      const want = s.tokens[0] as string;
      const wrongTok = want.startsWith("B") ? "F" : "B";
      s.input(parseMoves(n, wrongTok)[0] as CubeMove);
      const keyLine = practiceBubbleLines(s, keymap, KEYS).find(
        (l) => l.style === "keys",
      );
      expect(keyLine?.spans?.slice(2)).toEqual(
        moveKeySpans(keysForMove(keymap, n, want)),
      );
      clock.advance(WRONG_SHOW_MS);
      for (const t of s.tokens) {
        clock.advance(100);
        expect(s.input(parseMoves(n, t)[0] as CubeMove), t).toBe("applied");
      }
      expect(s.phase).toBe("pause");
    });
  }
});

describe("작은 창의 말풍선 줄", () => {
  it("따라 치기: 공식 글자만 보이고 키는 숨긴다. 친 낱말은 done, 지금 칠 낱말은 now", () => {
    const { s, clock } = session();
    clock.advance(100);
    s.input(mv(s.tokens[0] as string));
    const lines = practiceBubbleLines(s, keymap, KEYS);
    expect(lines[0]).toEqual({ text: "2층 1/10 · 콤보 0", style: "title" });
    const alg = lines.find((l) => l.style === "alg");
    expect(alg?.text).toBe(s.tokens.join(" "));
    const words = alg?.spans?.filter((x) => x.text !== " ");
    expect(words?.map((x) => x.style)).toEqual(
      s.tokens.map((_, i) => (i === 0 ? "done" : i === 1 ? "now" : "next")),
    );
    expect(lines.some((l) => l.style === "keys")).toBe(false);
  });

  it("틀리면 그 한 수의 키만 보인다(두 손 배치 키캡)", () => {
    const { s } = session();
    const want = s.tokens[0] as string;
    s.input(mv(want.startsWith("D") ? "B" : "D"));
    const lines = practiceBubbleLines(s, keymap, KEYS);
    const keys = lines.filter((l) => l.style === "keys");
    expect(keys).toHaveLength(1);
    expect(keys[0]?.text.startsWith(`${want}  `)).toBe(true);
    // 수 표기와 키를 다른 꼴로 가른다(앱이 키는 키캡 상자로 그린다, docs/47 4-4 「수 표기와 키」)
    const spans = keys[0]?.spans ?? [];
    expect(spans[0]).toEqual({ text: want, style: "move" });
    expect(spans.filter((x) => x.style === "key").length).toBeGreaterThan(0);
    expect(spans.map((x) => x.text).join("")).toBe(keys[0]?.text);
    expect(
      lines.find((l) => l.style === "alg")?.spans?.find((x) => x.text === want)
        ?.style,
    ).toBe("wrong");
  });

  it("맞추면 맞춤 줄, 판이 끝나면 결과와 한 판 더 키", () => {
    const { s, clock } = session();
    for (let k = 0; k < 10; k++) {
      for (const t of s.tokens.slice(s.at)) {
        clock.advance(200);
        s.input(mv(t));
      }
      if (k === 0)
        expect(practiceBubbleLines(s, keymap, KEYS).at(-1)).toEqual({
          text: "맞춤",
          style: "ok",
        });
      clock.advance(SOLVED_PAUSE_MS);
    }
    const lines = practiceBubbleLines(s, keymap, KEYS);
    const sum = s.summary;
    if (!sum) throw new Error("판이 끝나지 않았다");
    const slowName = s.caseOf(sum.slow[0]?.caseId as string)?.name;
    expect(lines.map((l) => l.text)).toEqual(
      expect.arrayContaining([
        "2층 한 판 끝",
        expect.stringMatching(/^정확도 100% · 평균 \d+\.\d\d초$/),
        `1분에 ${Math.round(sum.perMinute)}수 · 가장 긴 콤보 10`,
        "느렸던 공식",
        expect.stringMatching(new RegExp(`^${slowName}  \\d+\\.\\d\\d초$`)),
        "Enter 한 판 더 · Esc 연습 끝내기",
      ]),
    );
  });

  it("보고 치기: 펼치기 전에는 공식이 없다", () => {
    const { s } = session("see");
    expect(
      practiceBubbleLines(s, keymap, KEYS).some((l) => l.style === "alg"),
    ).toBe(false);
    s.peek();
    expect(
      practiceBubbleLines(s, keymap, KEYS).some((l) => l.style === "alg"),
    ).toBe(true);
  });
});

describe("다리: practice 메시지", () => {
  it("단계 시작·끝내기·방식을 읽고, 틀린 꼴은 버린다", () => {
    expect(parseFromApp({ type: "practice", stage: "f2l" })).toEqual({
      type: "practice",
      stage: "f2l",
    });
    expect(
      parseFromApp({ type: "practice", stage: "oll", mode: "see" }),
    ).toEqual({ type: "practice", stage: "oll", mode: "see" });
    expect(parseFromApp({ type: "practice", stage: null })).toEqual({
      type: "practice",
      stage: null,
    });
    expect(parseFromApp({ type: "practice", stage: 3 })).toBeNull();
    expect(parseFromApp({ type: "practice", stage: "f2l", mode: "x" })).toEqual(
      { type: "practice", stage: "f2l" },
    );
  });
});
