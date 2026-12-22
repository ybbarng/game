import { beforeEach, expect, it, vi } from "vitest";

import { CHAIN_LENGTH, chainCommit, derivedSeed } from "./chain";
import { createYutScenario } from "./scenario";
import { sha256Hex } from "./sha256";

vi.mock("./sha256", async (importOriginal) => {
  const real = await importOriginal<typeof import("./sha256")>();
  return { ...real, sha256Hex: vi.fn(real.sha256Hex) };
});

const hashes = () => vi.mocked(sha256Hex).mock.calls.length;
beforeEach(() => {
  vi.mocked(sha256Hex).mockClear();
});

// 배우기 장면은 윷놀이 페이지를 열 때 모두 만들어진다. 장면마다 약속을 다시 세던 때는 빠른 맥에서도 0.5초 멈췄다
it("같은 씨앗의 장면을 더 만들 때는 약속 해시를 다시 세지 않는다", () => {
  createYutScenario({ seed: 77, pieces: [] });
  const first = hashes();
  expect(first).toBeGreaterThanOrEqual(CHAIN_LENGTH);
  createYutScenario({ seed: 77, pieces: [{ side: 0, point: 3 }] });
  expect(hashes() - first).toBeLessThan(CHAIN_LENGTH);
});

it("장면의 약속은 씨앗마다 다르고, 자리마다 그 자리 재료로 만든 약속과 같다", () => {
  for (const seed of [77, 78, 77]) {
    const state = createYutScenario({ seed, pieces: [] });
    expect(state.chains).toEqual(
      state.keys.map((key) => {
        const commit = chainCommit(derivedSeed(key, 0));
        return { commit, last: commit, used: 0 };
      }),
    );
  }
  const commits = [77, 78].map(
    (seed) => createYutScenario({ seed, pieces: [] }).chains[0]?.commit,
  );
  expect(commits[0]).not.toBe(commits[1]);
});
