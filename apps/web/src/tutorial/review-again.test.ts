// 마이티 고급 5 「내 판 복기하기」의 문제가 추측을 새로 해도 답이 같은지 본다. 해설은 남의 패를 추측해 셈하니, 추측이 달라지면 답이
// 바뀌는 문제는 내지 않는다. 작은 차이를 묻는 문제만 정답인 두 카드의 순서가 바뀐다.
import { describe, expect, it } from "vitest";

import {
  BID_AGAIN,
  bestOf,
  gapOf,
  gradeIndex,
  pairGap,
} from "./review-lessons";
import {
  choseOf,
  indexOf,
  lossIn,
  meansOf,
  playedOf,
  realGrade,
} from "./review-rounds-suite";
import {
  AGAIN_SCENE,
  CLOSE_SCENES,
  FIRST_SCENES,
  GRADE_SCENES,
  LUCK_SCENES,
  type ReviewMove,
} from "./review-scenes";

// 판을 고를 때는 1~5로 보았다. 시험은 파일 하나를 2초 안쪽으로 두려고 하나만 본다
const AGAIN = 1;
const means = (round: number, move: ReviewMove) => {
  const played = playedOf(round);
  return meansOf(played, indexOf(played, move), AGAIN);
};
const loss = (round: number, move: ReviewMove) =>
  lossIn(means(round, move), choseOf(move));
const largestAt = (ns: readonly number[]) => ns.indexOf(Math.max(...ns));

describe("추측을 새로 해도 답이 같다", () => {
  it.each(
    [...GRADE_SCENES.gap, ...GRADE_SCENES.bid, ...LUCK_SCENES].map(
      (s, i) => [`평가 문제 ${i + 1}`, s] as const,
    ),
  )("%s", (_n, { round, move }) => {
    expect(realGrade(loss(round, move))).toBe(gradeIndex(gapOf(move)));
  });

  it.each(FIRST_SCENES.map((s, i) => [`먼저 볼 곳 ${i + 1}`, s] as const))(
    "%s",
    (_n, { round, moves }) => {
      // 공약은 차이가 충분히 커야 다시 볼 곳으로 센다
      const firstOf = (gap: (m: ReviewMove) => number) =>
        largestAt(
          moves.map((m) =>
            m.kind === "bid" && gap(m) < BID_AGAIN ? -1 : gap(m),
          ),
        );
      expect(firstOf((m) => loss(round, m))).toBe(firstOf(gapOf));
    },
  );
});

describe("작은 차이", () => {
  it("설명의 다시 추측한 표는 새 추측의 값이고, 가장 좋은 수가 바뀐다", () => {
    const { round, move, again } = AGAIN_SCENE;
    const real = means(round, move);
    for (const [card, value] of Object.entries(again))
      expect(Math.round(real.get(card) as number) + 0, card).toBe(value);
    expect(Object.keys(again)).toEqual(Object.keys(move.values));
    expect(bestOf({ ...move, values: again })[0]).not.toBe(bestOf(move)[0]);
  });

  it("문제의 정답인 두 카드만 새 추측에서 순서가 바뀐다", () => {
    const flips = CLOSE_SCENES.map(({ round, move }) => {
      const real = means(round, move);
      const [a, b] = Object.entries(move.values)
        .sort((x, y) => y[1] - x[1])
        .map(([card]) => real.get(card) as number);
      return (a as number) < (b as number);
    });
    const gaps = CLOSE_SCENES.map((s) => pairGap(s.move));
    expect(flips).toEqual(gaps.map((g) => g === Math.min(...gaps)));
  });
});
