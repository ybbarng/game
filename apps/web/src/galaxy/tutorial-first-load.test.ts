import { landingRate } from "@game/galaxy-ai";
import { createGalaxyScenario } from "@game/galaxy-engine";
import { expect, it, vi } from "vitest";

import { sceneFacts } from "./tutorial-scene";

// 단원이 정답을 셈하는 길 셋: 멈추는 평균, 엔진 판 만들기, 장면 셈
vi.mock("@game/galaxy-ai", async (importOriginal) => {
  const real = await importOriginal<typeof import("@game/galaxy-ai")>();
  return { ...real, landingRate: vi.fn(real.landingRate) };
});
vi.mock("@game/galaxy-engine", async (importOriginal) => {
  const real = await importOriginal<typeof import("@game/galaxy-engine")>();
  return { ...real, createGalaxyScenario: vi.fn(real.createGalaxyScenario) };
});
vi.mock("./tutorial-scene", async (importOriginal) => {
  const real = await importOriginal<typeof import("./tutorial-scene")>();
  return { ...real, sceneFacts: vi.fn(real.sceneFacts) };
});

const work = () => ({
  landingRate: vi.mocked(landingRate).mock.calls.length,
  scenario: vi.mocked(createGalaxyScenario).mock.calls.length,
  facts: vi.mocked(sceneFacts).mock.calls.length,
});

// 은하 첫 화면은 단원 수만, 단원 목록은 제목만 읽는다. 불러올 때 쪽까지 만들면 첫 화면이 멈춘다
it("단원을 불러오고 제목을 읽는 동안에는 쪽을 만들지 않고, 쪽을 읽을 때 만든다", async () => {
  const { GALAXY_LESSONS } = await import("./tutorial");
  expect(GALAXY_LESSONS.map((l) => `${l.title} ${l.summary}`)).toHaveLength(21);
  // 장면 셈 둘은 글 여러 곳이 함께 쓰는 이용료 값(시리우스 1단, 리겔 2단)이다
  expect(work()).toEqual({ landingRate: 0, scenario: 0, facts: 2 });

  for (const l of GALAXY_LESSONS) expect(l.steps.length).toBeGreaterThan(0);
  const made = work();
  expect(made.landingRate).toBeGreaterThan(0);
  expect(made.scenario).toBeGreaterThan(0);
  expect(made.facts).toBeGreaterThan(2);
});
