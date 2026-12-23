// @vitest-environment jsdom
/** 한 판 더를 준비하는 동안 방장 탭에 남기는 앞 게임의 끝 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  type HostSaved,
  packEndings,
  sessionHostStore,
  unpackEndings,
} from "./host-store";

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

const relay = { t: "fpRelay", items: [{ from: 1, message: { k: "keys" } }] };
const audit = { t: "audit", reveals: [], log: [] };
const endings = [1, 2].map((seat) => ({
  seat,
  gameNo: 1,
  commit: `약속 ${seat}`,
  messages: [relay, { t: "snapshot", view: { seat } }, audit],
}));

const saved = (): HostSaved => ({
  v: 1,
  game: "omok",
  hostName: "방장",
  rules: {},
  ruleName: null,
  fair: null,
  identity: {},
  hostSecret: "비밀",
  guests: [],
  kickedTokens: [],
  commitments: [],
  gameNo: 2,
  match: null,
  endings: packEndings(endings) as NonNullable<HostSaved["endings"]>,
});

describe("앞 게임의 끝 남기기", () => {
  it("모두에게 같은 메시지는 한 번만 남기고, 되살리면 사람마다 차례대로 돌아온다", () => {
    const store = sessionHostStore("ABCD");
    store.save(saved());
    const back = store.load()?.saved.endings;
    expect(back?.messages).toHaveLength(4);
    expect(unpackEndings(back)).toEqual(endings);
  });

  it("탭에 자리가 모자라면 메시지만 빼고 방과 약속은 남긴다", () => {
    const store = sessionHostStore("ABCD");
    const write = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (value.includes("fpRelay"))
        throw new DOMException("가득 참", "QuotaExceededError");
      write.call(this, key, value);
    });
    store.save(saved());
    const back = store.load()?.saved;
    expect(back?.gameNo).toBe(2);
    expect(unpackEndings(back?.endings)).toEqual(
      endings.map((ending) => ({ ...ending, messages: [] })),
    );
  });
});
