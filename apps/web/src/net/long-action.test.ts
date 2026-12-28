// @vitest-environment node
import { expect, it } from "vitest";

import { playWithLongActions } from "./long-action-fixture";

it("6마에서 죽이기와 턴의 마지막 카드에 긴 칸을 붙이면 방장이 돌려보내고, 다시 내면 판이 이어지며 아무도 짚이지 않는다", async () => {
  const { incidents, rejected, sent } = await playWithLongActions();
  const kinds = new Set(sent.map((s) => s.split(":")[0]));
  expect([...kinds].sort()).toEqual(["kill", "last"]);
  expect(rejected).toBe(sent.length);
  expect(incidents).toEqual([]);
}, 30_000);
