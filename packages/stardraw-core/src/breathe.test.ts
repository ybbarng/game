import { afterEach, describe, expect, it, vi } from "vitest";

import { BREATHE_EVERY, breather } from "./breathe";
import { countTurns } from "./breathe-fixture";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("화면에 차례 넘기기", () => {
  it("정한 시간이 지났을 때만 쉬고, 쉰 뒤부터 다시 잰다", async () => {
    const turns = countTurns();
    let now = 0;
    const breathe = breather(() => now);
    now = BREATHE_EVERY - 1;
    await breathe();
    expect(turns()).toBe(0);
    now = BREATHE_EVERY;
    await breathe();
    expect(turns()).toBe(1);
    now = 2 * BREATHE_EVERY - 1;
    await breathe();
    expect(turns()).toBe(1);
  });

  it("가려진 탭처럼 타이머가 울리지 않아도 이어서 돈다", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "setInterval"] });
    let now = 0;
    const breathe = breather(() => now);
    now = BREATHE_EVERY;
    await expect(breathe()).resolves.toBeUndefined();
  });

  it("쉬는 동안 밀려 있던 일이 먼저 돈다", async () => {
    let now = 0;
    const breathe = breather(() => now);
    const { port1, port2 } = new MessageChannel();
    let drawn = false;
    port1.onmessage = () => {
      drawn = true;
      port1.close();
    };
    port2.postMessage(null);
    now = BREATHE_EVERY;
    await breathe();
    expect(drawn).toBe(true);
  });
});
