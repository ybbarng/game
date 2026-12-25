// 마이티 고급 5 「내 판 복기하기」(review-lessons.ts)가 「가장 크게 놓친 차이」라고 말한 값. 그 판에서 내가 고른 것을 모두 셈해 다시 구한다.
import { expect, it } from "vitest";

import { worstGap } from "./review-lessons";
import { myLosses, playedOf } from "./review-rounds-suite";
import { EXAMPLE_ROUND, ROUND_SCENES } from "./review-scenes";

it.each(
  [EXAMPLE_ROUND, ...ROUND_SCENES].map(
    (scene, i) => [i ? `고를 판 ${i}` : "설명 판", scene] as const,
  ),
)("%s: 적어 둔 가장 큰 차이보다 크게 놓친 걸음이 없다", (_n, scene) => {
  expect(Math.round(Math.max(...myLosses(playedOf(scene.round))))).toBe(
    worstGap(scene),
  );
});
