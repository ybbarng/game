// 2×2 강에 처음 온 사람이 막히던 곳(2026-12-05 처음 온 사람 점검, docs/47 16-79). 용어 순서는 course-terms.test.ts 「큐브의
// 기초 2×2」가 본다.
import { describe, expect, it } from "vitest";

import { BASICS_222, BEGINNER_222 } from "./lessons-222";
import { FROM_333_222 } from "./lessons-222-from333";

/** 첫 층 강: 처음 맞추기는 「첫 층」, 3×3을 아는 사람의 2×2도 같은 쪽들을 쓴다 */
const firstLayers = [
  BEGINNER_222.lessons.find((l) => l.id === "222-first-layer-up"),
  FROM_333_222.lessons.find((l) => l.id === "222-from333-first-layer-up"),
];

/** 자리를 앞-오른쪽 위에 오게 쥐라는 글(쥐기를 시키는 첫 쪽을 찾는다) */
const GRIP = /앞-오른쪽 위(에|로) (두|쥐|오게)/;

describe("2×2 처음 온 사람 막힘", () => {
  it("「3×3을 몰라도」는 해법 화면 첫 강 첫 쪽에 있고 강 끝에 남지 않는다", () => {
    const [first] = BEGINNER_222.lessons;
    expect(first?.id).toBe("222-intro");
    expect(first?.steps[0]?.body).toContain("3×3을 맞출 줄 몰라도");
    expect(
      BEGINNER_222.lessons
        .flatMap((l) => l.steps.slice(1))
        .filter((s) => s.body.includes("몰라도")),
    ).toEqual([]);
  });

  it("기준 코너는 2×2 강 어디서나 흰-초록-주황이다(쪽마다 바뀌지 않는다)", () => {
    const texts = [BASICS_222, BEGINNER_222, FROM_333_222].flatMap((c) =>
      c.lessons.flatMap((l) =>
        l.steps.flatMap((s) => [s.body, s.quiz?.why ?? ""]),
      ),
    );
    const named = texts.flatMap((t) =>
      [
        ...t.matchAll(
          /(흰-[가-힣]+-[가-힣]+) 코너 블럭을 기준으로|기준인 (흰-[가-힣]+-[가-힣]+)/g,
        ),
      ].map((m) => m[1] ?? m[2]),
    );
    expect(named.length).toBeGreaterThan(3);
    expect([...new Set(named)]).toEqual(["흰-초록-주황"]);
  });

  it("「2×2의 조각」에서 한 조각만 색을 남긴 쪽은 그 까닭을 말한다", () => {
    const play = BASICS_222.lessons[0]?.steps.find((s) => s.kind === "play");
    expect(
      play?.body.startsWith(
        "흰-초록-빨강 코너 블럭 하나만 색을 남겼어요. 이 블럭 하나가 어떻게 움직이는지 따라가 봐요.",
      ),
    ).toBe(true);
  });

  it("「첫 층」은 한눈에 끝 쪽에서 한 번만 알리고, 첫 층 강 첫 쪽은 같은 풀이를 되풀이하지 않는다", () => {
    // 「전체 흐름」 강(한눈에와 첫 층 사이)이 단계 이름으로 첫 층을 쓰니 뜻은 한눈에 끝에 둔다
    const places = BEGINNER_222.lessons.flatMap((l) =>
      l.steps.flatMap((s, si) =>
        s.body.includes("「첫 층」") ? [`${l.id} ${si + 1}쪽`] : [],
      ),
    );
    expect(places).toEqual(["222-intro 6쪽"]);
    const first = BEGINNER_222.lessons.find(
      (l) => l.id === "222-first-layer-up",
    )?.steps[0]?.body;
    expect(first?.startsWith("첫 층부터 맞춰요. 흰 코너 넷을")).toBe(true);
    expect(first).not.toContain("흰 면 쪽 한 층");
  });

  const allTexts = [BASICS_222, BEGINNER_222, FROM_333_222].flatMap((c) =>
    c.lessons.flatMap((l) =>
      l.steps.flatMap((s) => [
        s.body,
        s.quiz?.question ?? "",
        s.quiz?.why ?? "",
        ...(s.quiz?.choices ?? []),
      ]),
    ),
  );

  it("색끼리 맞추는 말투(「옆면 색이 달라도·어긋나요」)와 블럭을 붙이지 않은 「흰 코너 하나」가 없다", () => {
    expect(allTexts.filter((t) => /옆면 색이 (달라|어긋)/.test(t))).toEqual([]);
    expect(allTexts.filter((t) => /흰 코너 하나/.test(t))).toEqual([]);
  });

  for (const lesson of firstLayers)
    it(`${lesson?.id}: 엉뚱한 자리 쪽은 제자리에서 돌아간 것을 앞 쪽(두 번)대로 고치라 하고, 빼는 한 번은 엉뚱한 자리에만 쓴다`, () => {
      const stuck = lesson?.steps.find((s) => s.body.includes("①"))?.body;
      expect(stuck).toContain(
        "제자리에서 돌아간 것은 앞 쪽대로 두 번 쳐서 고쳐요.",
      );
      expect(stuck).toContain(
        "엉뚱한 자리에 든 것은 그 자리를 앞-오른쪽 위로 쥐고 R' D' R D를 한 번 쳐서",
      );
      expect(stuck).toContain("②와 ③ 모두");
      expect(stuck).not.toContain("처음 쥔 방향");
    });

  for (const lesson of firstLayers)
    it(`${lesson?.id}: 자리를 앞-오른쪽 위로 쥐라고 처음 시키는 쪽이 쥐는 차례(조각 → 자리 → 쥐기 → 옮겨 넣기)를 먼저 알린다`, () => {
      const steps = lesson?.steps ?? [];
      const first = steps.find((s) => GRIP.test(s.body));
      const body = first?.body ?? "";
      const words = [
        "넣을 코너 블럭을 고르고",
        "들어갈 자리를 찾고",
        "앞-오른쪽 위에 오게 큐브를 쥐고",
        "공식으로 넣어요",
      ];
      expect(words.filter((w) => !body.includes(w))).toEqual([]);
      const order = words.map((w) => body.indexOf(w));
      expect(order).toEqual([...order].sort((a, b) => a - b));
      // 그 쪽에서 앞-오른쪽 위로 쥐라는 첫 말이 차례 문장의 「쥐고」다(차례를 알리기 전에 「두고」로 시키지 않는다)
      expect(body.search(GRIP)).toBe(order[2]);
    });
});
