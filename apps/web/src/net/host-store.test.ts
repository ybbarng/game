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

/** 탭에 자리가 없어 `full`에 맞는 것은 남기지 못한다 */
function fullFor(full: (key: string, value: string) => boolean) {
  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key: string,
    value: string,
  ) {
    if (full(key, value))
      throw new DOMException("가득 참", "QuotaExceededError");
    write.call(this, key, value);
  });
}

describe("더 남기지 못한 방", () => {
  const { endings: _, ...room } = saved();
  const message = { t: "fp", k: "keys", deal: 1 };
  const keys = [{ from: 1, message }] as never;

  it("새 진행을 남기지 못하면 지난 진행으로 되살아나지 않는다", () => {
    const store = sessionHostStore("ABCD");
    store.save({ ...room, gameNo: 1 });
    fullFor(() => true);
    store.save({ ...room, gameNo: 2 });
    expect(store.load()).toBeNull();
  });

  it("방장의 열쇠를 남기지 못했으면 진행만 되살리지 않고, 다시 남기면 되살린다", () => {
    const store = sessionHostStore("ABCD");
    let full = true;
    fullFor((key) => full && key.includes("-fp-"));
    store.saveFair(1, keys);
    store.save(room);
    expect(store.load()).toBeNull();
    full = false;
    store.saveFair(1, keys);
    store.save(room);
    expect(store.load()).toEqual({ saved: room, fair: keys });
  });

  it("보낸 자리 없이 남긴 예전 메시지는 방장이 보낸 것으로 되살린다", () => {
    const store = sessionHostStore("ABCD");
    store.save(room);
    store.saveFair(1, [message] as never);
    expect(store.load()?.fair).toEqual([{ from: 0, message }]);
  });

  it("열쇠를 남기지 못한 방을 비우고 새로 남긴 진행은 되살린다", () => {
    const store = sessionHostStore("ABCD");
    let full = true;
    fullFor((key) => full && key.includes("-fp-"));
    store.saveFair(1, keys);
    full = false;
    store.clear();
    store.save(room);
    expect(store.load()).toEqual({ saved: room, fair: [] });
  });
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
    fullFor((_key, value) => value.includes("fpRelay"));
    store.save(saved());
    const back = store.load()?.saved;
    expect(back?.gameNo).toBe(2);
    expect(unpackEndings(back?.endings)).toEqual(
      endings.map((ending) => ({ ...ending, messages: [] })),
    );
  });
});
