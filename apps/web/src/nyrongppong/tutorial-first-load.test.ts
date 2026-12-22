import { findYak } from "@game/nyrongppong-engine";
import { expect, it, vi } from "vitest";

const deck = vi.hoisted(() => ({ scans: 0 }));

vi.mock("@game/hwatu", async (importOriginal) => {
  const real = await importOriginal<typeof import("@game/hwatu")>();
  // 덱을 처음부터 끝까지 훑는 filter를 센다
  const HWATU_DECK = new Proxy(real.HWATU_DECK, {
    get(target, key, receiver) {
      if (key === "filter") deck.scans++;
      return Reflect.get(target, key, receiver);
    },
  });
  return { ...real, HWATU_DECK };
});

vi.mock("@game/nyrongppong-engine", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("@game/nyrongppong-engine")>();
  return { ...real, findYak: vi.fn(real.findYak) };
});

// 배우기 자료는 나이롱뽕 페이지를 열 때마다 첫 화면이 뜨기 전에 만든다. 손패 만여 가지를 여러 번 훑고 카드 한 장을
// 찾을 때마다 덱을 다시 훑던 때는 빠른 맥에서도 85ms쯤 멈췄다
it("배우기 자료를 만들 때 모든 손패는 한 번만 엔진에 넣어 보고, 카드를 찾으려고 덱을 되풀이해 훑지 않는다", async () => {
  await import("./tutorial");

  const hands = vi
    .mocked(findYak)
    .mock.calls.map(([ids]) => [...ids].sort().join(" "));
  const distinct = new Set(hands).size;
  // 여섯 장의 달 조합은 만 가지가 넘는다(모두 훑는 것이 맞는지도 본다)
  expect(distinct).toBeGreaterThan(10_000);
  expect(hands.length - distinct).toBeLessThan(1_000);
  expect(deck.scans).toBeLessThan(100);
});
