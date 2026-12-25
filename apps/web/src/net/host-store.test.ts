// @vitest-environment jsdom
/** 한 판 더를 준비하는 동안 방장 탭에 남기는 앞 게임의 끝 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  type HostSaved,
  isLatestHere,
  packEndings,
  sessionHostStore,
  unpackEndings,
} from "./host-store";

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.clear();
});

const message = { t: "fp", k: "keys", deal: 1 };
const keys = [{ from: 1, message }] as never;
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

describe("마지막 진행을 남긴 탭에서만 방을 이어 간다", () => {
  const { endings: _, ...room } = saved();
  const at = (gameNo: number): HostSaved => ({ ...room, gameNo });
  const resumed = () => sessionHostStore("ABCD").load()?.saved.gameNo ?? null;
  /** 탭 저장소를 지금 모습으로 돌려놓는 함수 */
  function tabNow(): () => void {
    const kept = { ...sessionStorage };
    return () => {
      sessionStorage.clear();
      for (const [k, v] of Object.entries(kept)) sessionStorage.setItem(k, v);
    };
  }

  it("새로고침한 뒤 이어 남겨도 마지막 진행이 되살아난다", () => {
    sessionHostStore("ABCD").save(at(1));
    sessionHostStore("ABCD").save(at(2));
    expect(resumed()).toBe(2);
  });

  it("다른 탭이 더 나아간 방은 이어 가지 않는다", () => {
    const store = sessionHostStore("ABCD");
    store.save(at(1));
    const other = tabNow();
    store.save(at(2));
    other();
    expect(resumed()).toBeNull();
    expect(isLatestHere("ABCD")).toBe(false);
  });

  it("다른 탭에서 끝낸 방은 이어 가지 않는다", () => {
    const store = sessionHostStore("ABCD");
    store.save(at(1));
    const other = tabNow();
    store.clear();
    other();
    expect(resumed()).toBeNull();
  });

  it("다른 탭이 진행을 남기지 못했어도 그 앞 진행으로 이어 가지 않는다", () => {
    const store = sessionHostStore("ABCD");
    store.save(at(1));
    const other = tabNow();
    fullFor((key) => key.startsWith("mighty-host-"));
    store.save(at(2));
    vi.restoreAllMocks();
    other();
    expect(resumed()).toBeNull();
  });

  it("한 번 남기지 못했어도 다시 남긴 진행은 되살아난다", () => {
    const store = sessionHostStore("ABCD");
    store.save(at(1));
    let full = true;
    fullFor((key) => full && key.startsWith("mighty-host-"));
    store.save(at(2));
    full = false;
    store.save(at(3));
    expect(resumed()).toBe(3);
  });

  it("진행은 남기고 번호를 올리기 전에 꺼졌어도 제 방을 이어 간다", () => {
    const store = sessionHostStore("ABCD");
    store.save(at(1));
    fullFor((key) => key.startsWith("mighty-hosted-"));
    store.save(at(2));
    expect(resumed()).toBe(2);
  });

  it("앞 게임을 지우고 다시 남긴 방도 이어 간다", () => {
    const store = sessionHostStore("ABCD");
    store.save(at(1));
    store.clear();
    store.save(at(2));
    expect(resumed()).toBe(2);
  });

  it("모든 탭이 보는 저장소에 적을 수 없으면 탭에 남긴 대로 이어 간다", () => {
    fullFor((key) => key.startsWith("mighty-hosted-"));
    sessionHostStore("ABCD").save(at(1));
    expect(resumed()).toBe(1);
  });

  it("번호 없이 남긴 예전 화면의 진행도 이어 간다", () => {
    sessionStorage.setItem("mighty-host-ABCD", JSON.stringify(at(1)));
    expect(resumed()).toBe(1);
  });

  it("방을 놓은 페이지는 남긴 것을 고치지도 지우지도 않는다", () => {
    const hold = { lost: false };
    const store = sessionHostStore("ABCD", hold);
    store.save(at(1));
    hold.lost = true;
    store.save(at(2));
    store.saveFair(1, keys);
    store.clear();
    expect(sessionHostStore("ABCD").load()).toEqual({ saved: at(1), fair: [] });
  });

  it("새 방을 열 때 30일 넘게 지난 방의 번호만 지운다", () => {
    const now = vi.spyOn(Date, "now");
    const days = (n: number) => now.mockReturnValue(n * 24 * 60 * 60 * 1000);
    days(1);
    sessionHostStore("OLD").save(at(1));
    days(2);
    sessionHostStore("NEW").save(at(1));
    days(31.5);
    sessionHostStore("ABCD").save(at(1));
    expect(Object.keys(localStorage).sort()).toEqual([
      "mighty-hosted-ABCD",
      "mighty-hosted-NEW",
    ]);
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

describe("새 게임에 함께하지 못한 사람에게 보낼 앞 게임의 끝", () => {
  const { endings: _, ...room } = saved();
  const left = [{ token: "표", seat: 1 }];
  const leftEndings = packEndings(endings.slice(0, 1)) as NonNullable<
    HostSaved["leftEndings"]
  >;
  const withLeft = { ...room, left, leftEndings };
  const keysOf = (size: number) =>
    [
      { from: 1, message: { t: "fp", k: "keys", pad: "가".repeat(size) } },
    ] as never;

  /** 탭에 모두 `size` 글자까지만 들어간다 */
  function holds(size: number) {
    const write = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      let used = key.length + value.length;
      for (let i = 0; i < this.length; i++) {
        const k = this.key(i) as string;
        if (k !== key) used += k.length + (this.getItem(k)?.length ?? 0);
      }
      if (used > size) throw new DOMException("가득 참", "QuotaExceededError");
      write.call(this, key, value);
    });
  }
  const used = () =>
    Object.entries({ ...sessionStorage }).reduce(
      (sum, [k, v]) => sum + k.length + v.length,
      0,
    );

  it("방과 함께 되살린다", () => {
    const store = sessionHostStore("ABCD");
    store.save(withLeft);
    expect(sessionHostStore("ABCD").load()?.saved).toEqual(withLeft);
  });

  it.each([
    ["새 게임의 열쇠", keysOf(200), 1],
    ["새 게임의 진행", keysOf(1), 200],
  ])(
    "%s까지 남길 자리가 모자라면 그것만 비우고 방은 남긴다",
    (_name, keys, nameLength) => {
      const store = sessionHostStore("ABCD");
      store.save(withLeft);
      holds(used() + 150);
      const next = { ...withLeft, hostName: "가".repeat(nameLength) };
      store.saveFair(7, keys);
      store.save(next);
      const { leftEndings: __, ...rest } = next;
      expect(store.load()).toEqual({ saved: rest, fair: keys });
    },
  );

  it("바뀌지 않았으면 다시 쓰지 않고, 사람이 늘면 새로 남긴다", () => {
    const store = sessionHostStore("ABCD");
    const wrote = vi.spyOn(Storage.prototype, "setItem");
    const kept = () =>
      wrote.mock.calls.filter(([, value]) => value.includes("fpRelay")).length;
    store.save(withLeft);
    store.save({ ...withLeft, gameNo: 3 });
    expect(kept()).toBe(1);
    const more = {
      ...room,
      left: [...left, { token: "표 둘", seat: 2 }],
      leftEndings: packEndings(endings) as NonNullable<
        HostSaved["leftEndings"]
      >,
    };
    store.save(more);
    expect(kept()).toBe(2);
    expect(store.load()?.saved).toEqual(more);
  });

  it("방을 비우면 함께 지우고, 다시 남기면 되살린다", () => {
    const store = sessionHostStore("ABCD");
    store.save(withLeft);
    store.clear();
    expect(sessionStorage).toHaveLength(0);
    store.save(withLeft);
    expect(store.load()?.saved).toEqual(withLeft);
  });
});
