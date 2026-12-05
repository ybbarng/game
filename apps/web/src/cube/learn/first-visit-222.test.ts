// 2×2 강에 처음 온 사람이 막히던 곳(2026-12-05 처음 온 사람 점검, docs/47 16-79). 용어 순서는 course-terms.test.ts 「큐브의
// 기초 2×2」가 본다.
import { describe, expect, it } from "vitest";

import { BEGINNER_222 } from "./lessons-222";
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
