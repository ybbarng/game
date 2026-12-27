// @vitest-environment node
/** 게임이 끝난 뒤 참가자가 아직 올 수 있는 열쇠를 기다린다. 방은 열지 않고, 올 열쇠와 이어진 사람만 정해 준다 */
import { KEY_ASK_MS, KEY_WAIT_MS, ManualClock } from "@game/fair-play/clock";
import { describe, expect, it } from "vitest";

import type { KitFairSeat } from "./fair-table";
import { whenKeysCome } from "./keys-come";

const ME = 2;

/** 2번 자리가 첫 판의 열쇠를 모두 냈다. `owing`은 아직 열쇠를 다 내지 않은 기기, `here`는 이어져 있는 참가자 */
function afterEnd(owing: number[], here: number[]) {
  const clock = new ManualClock();
  const deals = new Map();
  const listeners = {
    keys: new Set<() => void>(),
    opened: new Set<() => void>(),
    presence: new Set<() => void>(),
  };
  const listen = (kind: keyof typeof listeners) => (listener: () => void) => {
    listeners[kind].add(listener);
    return () => listeners[kind].delete(listener);
  };
  const tell = async (kind: keyof typeof listeners) => {
    for (const listener of [...listeners[kind]]) listener();
    await settle();
  };
  const fair = {
    device: {
      settled: () => Promise.resolve(),
      on: (_kind: "keys", listener: () => void) => listen("keys")(listener),
    },
    coordinator: { onOpened: listen("opened") },
    releases: { items: [{ round: 1, all: true, view: "{}" }] },
    deals,
    owing: () => owing,
    shuffling: () => null,
  } as unknown as KitFairSeat;
  const state = { over: false, asks: 0 };
  const start = async () => {
    void whenKeysCome(fair, {
      seat: ME,
      clock,
      isHere: (seat) => here.includes(seat),
      onPresence: (listener) => {
        const off = listen("presence")(listener);
        return () => void off();
      },
      ask: () => {
        state.asks += 1;
      },
    }).then(() => {
      state.over = true;
    });
    await settle();
  };
  return {
    state,
    start,
    /** 한 기기의 열쇠가 다 왔다 */
    keysFrom: (device: number) => {
      owing.splice(owing.indexOf(device), 1);
      return tell("keys");
    },
    /** 판의 카드가 다 열렸다 */
    opened: () => {
      deals.set(1, { cards: new Map() });
      return tell("opened");
    },
    leaves: (seat: number) => {
      here.splice(here.indexOf(seat), 1);
      return tell("presence");
    },
    passes: async (ms: number) => {
      clock.advance(ms);
      await settle();
    },
    listening: () =>
      Object.values(listeners).reduce((sum, set) => sum + set.size, 0),
  };
}

/** 이미 정해진 약속(Promise)들이 모두 이어진 뒤 */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("바로 끝난다", () => {
  it("끊긴 참가자의 열쇠만 남았으면 기다리지 않는다", async () => {
    const end = afterEnd([1], []);
    await end.start();
    expect(end.state).toEqual({ over: true, asks: 0 });
  });

  it("이어진 참가자의 열쇠가 다 오고 끊긴 참가자의 것만 남으면 끝난다", async () => {
    const end = afterEnd([1, 3], [3]);
    await end.start();
    expect(end.state.over).toBe(false);
    await end.keysFrom(3);
    expect(end.state.over).toBe(true);
    expect(end.listening()).toBe(0);
  });

  it("기다리던 참가자가 끊기면 끝난다", async () => {
    const end = afterEnd([1], [1]);
    await end.start();
    expect(end.state.over).toBe(false);
    await end.leaves(1);
    expect(end.state.over).toBe(true);
  });
});

describe("기다린다", () => {
  it("열쇠가 다 왔어도 카드가 다 열릴 때까지 기다리고, 방장에게 청하지 않는다", async () => {
    const end = afterEnd([1], [1]);
    await end.start();
    await end.keysFrom(1);
    await end.passes(KEY_ASK_MS);
    expect(end.state).toEqual({ over: false, asks: 0 });
    await end.opened();
    expect(end.state.over).toBe(true);
  });

  it.each([
    ["방장", 0],
    ["이어진 참가자", 1],
  ])(
    "%s의 열쇠가 오지 않으면 한 번 다시 청하고, 끝내 오지 않으면 그만 기다린다",
    async (_who, device) => {
      const end = afterEnd([device], [1]);
      await end.start();
      await end.passes(KEY_ASK_MS);
      expect(end.state).toEqual({ over: false, asks: 1 });
      await end.passes(KEY_WAIT_MS - KEY_ASK_MS - 1);
      expect(end.state).toEqual({ over: false, asks: 1 });
      await end.passes(1);
      expect(end.state).toEqual({ over: true, asks: 1 });
    },
  );
});
