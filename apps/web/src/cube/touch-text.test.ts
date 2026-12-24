import { describe, expect, it } from "vitest";

import { COURSES } from "./learn";
import { HOW_TO, howText, PRIME_SWITCH, touchText } from "./touch-text";

describe("touchText", () => {
  it("키보드가 있으면 그대로 둔다", () => {
    expect(touchText("R을 쳐 보세요.", false)).toBe("R을 쳐 보세요.");
  });

  it("키보드가 없으면 치는 말을 돌리는 말로 바꾼다", () => {
    expect(
      touchText("U를 쳐서 ㄱ자를 옮긴 뒤 공식을 한 번 쳐 보세요.", true),
    ).toBe("U를 돌려서 ㄱ자를 옮긴 뒤 공식을 한 번 돌려 보세요.");
    expect(touchText("막히면 힌트의 키를 눌러요.", true)).toBe(
      "막히면 힌트를 봐요.",
    );
  });

  it("「쳐」로 끝나는 다른 낱말은 그대로 둔다", () => {
    const text = "①로 한 번 더 고쳐요. 두 층을 합쳐서 돌리고, 고쳐 보세요.";
    expect(touchText(text, true)).toBe(text);
  });

  it("바꾼 배우기 글에 「쳐」가 남지 않는다(고쳐요·합쳐요 같은 낱말은 빼고)", () => {
    const left = COURSES.flatMap((c) => c.lessons)
      .flatMap((l) => l.steps)
      .map((s) => touchText(s.body, true))
      .filter((b) => /(^|[^고받걸거합])쳐/.test(b));
    expect(left).toEqual([]);
  });
});

describe("기기마다 다른 돌리는 법(쪽 자료 how, 2026-12-05)", () => {
  const steps = COURSES.flatMap((c) =>
    c.lessons.flatMap((l) =>
      l.steps.flatMap((s, i) => (s.how ? [[l.id, i + 1, s.how]] : [])),
    ),
  );

  it("처음 돌려 보는 쪽(3×3 2강 1쪽, 2×2의 조각 4쪽)과 「수」를 알리는 쪽(3×3 표기 읽기 6쪽, 2×2 한눈에 4쪽), 2×2 첫 층에서 작은따옴표 수를 처음 손으로 치는 쪽(6쪽)에 붙는다", () => {
    // 2×2 길은 「2×2의 조각」 → 「2×2 처음 맞추기」 1강으로 이어져 표기를 그 1강에서 배운다(2026-12-05 2×2 점검).
    // 2×2는 표기 쪽과 첫 층 사이에 「전체 흐름」 강이 끼어, R' D' R D를 처음 치는 쪽에 치는 법을 다시 붙인다
    // (3×3을 아는 사람의 2×2도 같은 쪽을 쓴다)
    expect(steps).toEqual([
      ["333-piece-moves", 1, "turn"],
      ["333-notation", 6, "keys"],
      ["222-pieces", 4, "turn"],
      ["222-intro", 4, "keys"],
      ["222-first-layer-up", 6, "keys"],
      ["222-from333-first-layer-up", 6, "keys"],
    ]);
  });

  it("휴대폰은 밀기, 컴퓨터는 단추·끌면 보는 각도만으로 기기마다 다른 문장을 고른다", () => {
    expect(howText("turn", true)).toContain("스티커 위를 손가락으로 밀면");
    expect(howText("turn", false)).toContain("끌면 보는 각도만 바뀌어요");
    expect(howText("keys", true)).not.toContain("키보드");
    expect(howText("keys", false)).toContain("키보드 키를 눌러");
  });

  it("반대 스위치를 알리는 문장은 모두 끌 때까지 켜져 있다고 말한다(단추를 눌러도 꺼지지 않는 `CubePlay` 동작)", () => {
    // 2026-12-05 2×2 처음 온 사람 점검: 한 번 친 뒤 저절로 꺼지는지 글에 없었다. 동작은 화면 시험 cube-basics가 본다
    const sayings = [HOW_TO.turn.touch, HOW_TO.turn.pointer, HOW_TO.keys.touch];
    for (const t of sayings) expect(t).toMatch(/반대/);
    expect(sayings.filter((t) => !t.includes("다시 끌 때까지"))).toEqual([]);
  });

  it("반대 스위치 이름과 돌리는 법 글은 강 글과 같은 작은따옴표 '를 쓴다(′와 섞지 않는다)", () => {
    // 2026-12-05 2×2 처음 보는 독자 검토: 「′ 반대」의 ′와 강 글의 '가 다른 기호로 보였다
    expect(PRIME_SWITCH).toBe("' 반대");
    expect(HOW_TO.keys.touch).toContain("「' 반대」를 켜고");
    // 표기를 배우기 전 단추(면 이름·「반대 방향」)와 이어 준다
    expect(HOW_TO.keys.touch).toContain(
      "단추가 「윗면」 같은 면 이름 대신 U 같은 면 글자로, 「반대 방향」 스위치가 「' 반대」로 보여요.",
    );
    const texts = [
      ...Object.values(HOW_TO).flatMap((h) => Object.values(h)),
      ...COURSES.flatMap((c) => c.lessons).flatMap((l) =>
        l.steps.flatMap((s) => [s.body, s.alg ?? ""]),
      ),
    ];
    expect(texts.filter((t) => t.includes("′"))).toEqual([]);
  });

  it("표기를 배우기 전 쪽(turn)의 문장에는 면 글자 표기가 없다", () => {
    for (const t of Object.values(HOW_TO.turn))
      expect(t).not.toMatch(/(?<![A-Za-z])[UDRLFBMxyz](?![A-Za-z])/);
  });
});
