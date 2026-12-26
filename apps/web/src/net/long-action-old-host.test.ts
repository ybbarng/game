// @vitest-environment node
import { expect, it, vi } from "vitest";

import { playWithLongActions } from "./long-action-fixture";

// 예전 화면의 방장은 행동의 크기를 보지 않는다
vi.mock("./host-action-size", () => ({ fitsAction: () => true }));

it("행동의 크기를 보지 않는 예전 방장이 긴 칸을 붙인 6마 죽이기와 턴의 마지막 카드를 받아도 판이 이어지고 아무도 짚이지 않는다", async () => {
  const { incidents, rejected, sent } = await playWithLongActions();
  const kinds = new Set(sent.map((s) => s.split(":")[0]));
  expect([...kinds].sort()).toEqual(["kill", "last"]);
  expect(rejected).toBe(0);
  expect(incidents).toEqual([]);
}, 30_000);
