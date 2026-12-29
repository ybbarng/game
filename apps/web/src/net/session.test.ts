// @vitest-environment jsdom
import type { Incident } from "@game/fair-play";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FairSaved } from "./guest-room";
import type { PassNote } from "./pass-note";

const prepareGroup = vi.fn(async () => ({}));
vi.mock("@game/fair-play/group", () => ({ prepareGroup }));
vi.mock("@/stats/track", () => ({ track: vi.fn() }));
vi.mock("./transport", () => ({ joinBroadcast: vi.fn(() => ({})) }));

const { fairStoreFor, loadSeatToken, openTransport, saveSeatToken } =
  await import("./session");

const context = { role: "host", game: "omok" } as const;

describe("openTransport: 멘탈 포커 잠그기 군은 쓰는 방에서만 준비한다", () => {
  beforeEach(() => {
    prepareGroup.mockClear();
    window.history.replaceState(null, "", "/omok?net=local");
  });

  it("판 게임 방(멘탈 포커 판 없음)은 군을 준비하지 않는다", async () => {
    await openTransport("ROOM", context, { mentalPoker: false, pressedAt: 0 });
    expect(prepareGroup).not.toHaveBeenCalled();
  });

  it("카드 게임 방은 연결 전에 r255 군을 준비한다", async () => {
    await openTransport(
      "ROOM",
      { ...context, game: "mighty" },
      { mentalPoker: true, pressedAt: 0 },
    );
    expect(prepareGroup.mock.calls).toEqual([["r255"]]);
  });
});

describe("새로고침한 참가자가 탭에 남긴 자리", () => {
  const seat = {
    token: "3f9c1a7be2d04c58a6b1",
    secret: "0123456789abcdef0123456789abcdef",
    startFacts: null,
    host: "ab12cd34",
  };
  beforeEach(() => {
    sessionStorage.clear();
    saveSeatToken("k3m9x2", seat);
  });

  it("같은 방장의 방이면 되찾는다", () => {
    expect(loadSeatToken("k3m9x2", "ab12cd34")).toEqual(seat);
  });

  it("방 코드가 같아도 방장이 다르면 지우고 새 손님으로 들어간다", () => {
    expect(loadSeatToken("k3m9x2", "ef56ab78")).toBeNull();
    expect(loadSeatToken("k3m9x2", "ab12cd34")).toBeNull();
  });
});

describe("저장소가 모자라면 탭에 남기는 내 행동", () => {
  const place = (at: number) => ({
    action: JSON.stringify({ type: "place", at }),
    id: `3f9c1a7be2d04c58-${at}`,
    screen: null,
    saw: null,
  });
  const plain = (...at: number[]): FairSaved => ({
    gameNo: 1,
    snapshots: {},
    sent: at.map(place),
    rejections: [],
  });
  const store = () => fairStoreFor("k3m9x2");
  /** 이제부터 `length` 글자까지만 저장된다 */
  const limitTo = (length: number) => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (value.length > length)
        throw new DOMException("가득 참", "QuotaExceededError");
      setItem.call(this, key, value);
    });
  };
  beforeEach(() => {
    sessionStorage.clear();
    return () => vi.restoreAllMocks();
  });

  it("일반방은 맨 끝 행동과 남기지 못한 수만 남긴다", () => {
    store().save(plain(112));
    limitTo(JSON.stringify(plain(112, 97)).length);
    store().save(plain(112, 97, 113));
    expect(store().load()).toEqual({ ...plain(113), lost: 2 });
  });

  it("일반방은 그것도 남길 수 없으면 앞서 남긴 것을 지운다", () => {
    store().save(plain(112));
    limitTo(10);
    store().save(plain(112, 97));
    expect(store().load()).toBeNull();
  });

  it("암호화방은 앞서 남긴 열쇠를 그대로 둔다", () => {
    const fair = {
      ...plain(1),
      snapshots: { 1: {} },
    } as unknown as FairSaved;
    store().save(fair);
    limitTo(10);
    store().save({ ...fair, sent: [place(1), place(2)] });
    expect(store().load()).toEqual(fair);
  });

  describe("자리를 받을 때 작은 칸을 만들었으면", () => {
    const NOTE = "mighty-note-k3m9x2";
    const reason = "섞기 증명이 맞지 않아요.";
    const fair = (...at: number[]) =>
      ({ ...plain(...at), snapshots: { 1: {} } }) as unknown as FairSaved;
    /** 이제부터 새 칸을 만들거나 있던 칸을 늘릴 수 없다 */
    const fill = () => {
      const setItem = Storage.prototype.setItem;
      return vi
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(function (this: Storage, key, value) {
          if (value.length > (this.getItem(key)?.length ?? 0))
            throw new DOMException("가득 참", "QuotaExceededError");
          setItem.call(this, key, value);
        });
    };
    beforeEach(() => {
      saveSeatToken("k3m9x2", {
        token: "test-seat-token",
        secret: "test-seat-secret",
        noted: true,
        passNoted: true,
      });
      store().open();
    });

    /** 하트에서 넘길 카드를 `picked`까지 고른 판 */
    const passing = (...picked: number[][]) =>
      ({ ...plain(1), snapshots: { 1: { picked } } }) as unknown as FairSaved;

    it("다 남기지 못해도 마지막에 고른 카드까지 남는다", () => {
      store().save(passing([1, 14, 27]));
      fill();
      store().save(passing([1, 14, 27], [2, 15, 28]));
      expect(store().load()?.snapshots).toEqual({
        1: {
          picked: [
            [1, 14, 27],
            [2, 15, 28],
          ],
          passKept: "whole",
        },
      });
    });

    it("고른 카드는 판을 고쳐 남기기 전에 작은 칸에 먼저 적는다", () => {
      store().save(passing());
      const setItem = vi.spyOn(Storage.prototype, "setItem");
      store().save(passing([1, 14, 27]));
      const [key, text] = setItem.mock.calls[0] ?? [];
      expect(key).toBe(NOTE);
      expect(JSON.parse(text ?? "")).toEqual({
        unsaved: true,
        pass: { deal: 1, picked: [[1, 14, 27]] },
      });
      expect(store().load()?.unsaved).toBeUndefined();
    });

    it("작은 칸만 고쳐 적고 탭이 닫혔어도 마지막에 고른 카드를 읽는다", () => {
      store().save(passing());
      const before = sessionStorage.getItem("mighty-fair-k3m9x2") ?? "";
      store().save(passing([1, 14, 27]));
      sessionStorage.setItem("mighty-fair-k3m9x2", before);
      expect(store().load()?.snapshots).toEqual({
        1: { picked: [[1, 14, 27]], passKept: "whole" },
      });
    });

    it("뒤 판은 작은 칸에만 남았으면, 새로고침해 앞 판을 다시 남겨도 뒤 판의 카드를 지우지 않는다", () => {
      const second = { deal: 2, picked: [[3, 16, 29]] };
      const both = passing([1, 14, 27]);
      Object.assign(both.snapshots, { 2: { picked: second.picked } });
      store().save(passing([1, 14, 27]));
      fill();
      store().save(both);
      for (const _ of ["첫 새로고침", "둘째 새로고침"]) {
        const loaded = store().load() as FairSaved;
        expect(Object.keys(loaded.snapshots)).toEqual(["1"]);
        store().save(loaded);
        expect(JSON.parse(sessionStorage.getItem(NOTE) ?? "").pass).toEqual(
          second,
        );
      }
    });

    it("까닭을 200자까지 적은 예전 칸도 그대로 읽는다", () => {
      store().save(fair(1));
      const foundIncident = { seat: 0, reason: "가".repeat(200) };
      sessionStorage.setItem(NOTE, JSON.stringify({ foundIncident }));
      expect(store().load()).toEqual({ ...fair(1), foundIncident });
    });

    it("넘긴 카드를 적지 않던 화면에서 받은 자리는 전과 같이 읽는다", () => {
      saveSeatToken("k3m9x2", {
        token: "test-seat-token",
        secret: "test-seat-secret",
        noted: true,
      });
      store().save(passing([1, 14, 27]));
      fill();
      store().save(passing([1, 14, 27], [2, 15, 28]));
      expect(store().load()).toEqual({
        ...passing([1, 14, 27]),
        unsaved: true,
      });
    });

    it("다 남겼으면 남긴 그대로 읽는다", () => {
      expect(store().load()).toBeNull();
      const saved = { ...fair(1), foundIncident: { seat: 0, reason } };
      store().save(saved);
      expect(store().load()).toEqual(saved);
    });

    it("다 남기지 못했으면 앞서 남긴 것에 그 표시와 찾은 문제를 함께 남긴다", () => {
      store().save(fair(1));
      fill();
      store().save({ ...fair(1, 2), foundIncident: { seat: 0, reason } });
      expect(store().load()).toEqual({
        ...fair(1),
        unsaved: true,
        foundIncident: { seat: 0, reason },
      });
    });

    it("그 뒤에 모두 남기면 표시를 지운다", () => {
      store().save(fair(1));
      const full = fill();
      store().save(fair(1, 2));
      full.mockRestore();
      store().save(fair(1, 2, 3));
      expect(store().load()).toEqual(fair(1, 2, 3));
    });

    it("새로고침하기 전에 빠진 것이 있었으면 지금 것을 모두 남겨도 표시를 둔다", () => {
      store().save({ ...fair(1), unsaved: true });
      expect(store().load()).toEqual({ ...fair(1), unsaved: true });
    });

    it("새로고침하기 전에 남기지 못한 마지막 판은, 그 뒤에 또 남기지 못하기 전까지만 안다", () => {
      const lost = { ...fair(1), unsaved: true as const, lostUpTo: 2 };
      store().save(lost);
      expect(store().load()).toEqual(lost);
      fill();
      store().save({ ...lost, ...fair(1, 2) });
      expect(store().load()).toEqual({ ...fair(1), unsaved: true });
    });

    it.each([
      ["사라졌으면", () => sessionStorage.removeItem(NOTE)],
      ["깨졌으면", () => sessionStorage.setItem(NOTE, "{")],
    ])("칸이 %s 다 남기지 못한 것으로 본다", (_, breakNote) => {
      store().save(fair(1));
      breakNote();
      expect(store().load()).toEqual({
        ...fair(1),
        unsaved: true,
        noteLost: true,
      });
    });

    it("칸에 적지 못하면 찾은 문제를 행동과 함께 남긴다", () => {
      store().save(fair(1));
      const setItem = Storage.prototype.setItem;
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
        this: Storage,
        key,
        value,
      ) {
        if (key === NOTE)
          throw new DOMException("가득 참", "QuotaExceededError");
        setItem.call(this, key, value);
      });
      store().save({ ...fair(1, 2), foundIncident: { seat: 0, reason } });
      expect(store().load()).toEqual({
        ...fair(1, 2),
        unsaved: true,
        noteLost: true,
        foundIncident: { seat: 0, reason },
      });
    });

    it("앉을 때 이미 칸을 만들 수 없었으면 다 남기지 못한 것으로 본다", () => {
      sessionStorage.removeItem(NOTE);
      fill();
      store().open();
      expect(store().load()).toEqual({
        snapshots: {},
        sent: [],
        unsaved: true,
        noteLost: true,
      });
    });

    it("칸은 무엇을 적어도 크기가 같고 ASCII만 쓴다", () => {
      // 칸에 적는 값과 부정 알림의 칸을 빠짐없이 채운 가장 긴 것. 칸이 늘면 여기서 타입이 어긋난다
      const incident: Required<Incident> = {
        seat: 6,
        reason: "힣".repeat(1_000),
        pending: true,
      };
      const longest: Required<
        Pick<
          FairSaved,
          | "unsaved"
          | "noteLost"
          | "foundIncident"
          | "foundBefore"
          | "lastTold"
          | "unplayed"
        >
      > = {
        lastTold: {
          gameNo: 100,
          result: { ok: true, unchecked: "힣".repeat(1_000), midway: true },
        },
        unplayed: true,
        unsaved: true,
        noteLost: true,
        foundIncident: incident,
        foundBefore: true,
      };
      // 넘기는 카드는 넉 장까지다. 카드 자리와 판 번호는 두 자리, 기기 번호는 한 자리
      const cards = [48, 49, 50, 51];
      const pass: Required<PassNote> = {
        deal: 99,
        picked: [cards, cards, cards],
        cut: true,
        given: cards,
        to: 3,
      };
      const passed = {
        snapshots: {
          [pass.deal]: {
            picked: [cards, ...pass.picked],
            given: pass.given,
            givenTo: pass.to,
          },
        },
      } as unknown as Pick<FairSaved, "snapshots">;
      const written = [
        {},
        { unsaved: true as const },
        { ...longest, ...passed },
      ].map((note) => {
        store().save({ ...fair(1), ...note });
        return sessionStorage.getItem(NOTE) ?? "";
      });
      expect(JSON.parse(written[2] ?? "").pass).toEqual(pass);
      expect(written.map((text) => text.length)).toEqual([1500, 1500, 1500]);
      expect(written.join("")).toMatch(/^[ -~]*$/);
      expect(store().load()?.foundIncident).toEqual({
        ...incident,
        reason: "힣".repeat(195),
      });
    });

    it.each([
      [
        "실패면 찾은 문제보다",
        { ok: false as const, reason: "가".repeat(150) },
        [150, 45],
      ],
      [
        "확인하지 못했다는 것이면 찾은 문제를",
        { ok: true as const, unchecked: "가".repeat(150) },
        [45, 150],
      ],
    ])("알린 결과가 %s 먼저 남긴다", (_, result, lengths) => {
      store().save({
        ...fair(1),
        foundIncident: { seat: 0, reason: "나".repeat(150) },
        lastTold: { gameNo: 1, result },
      });
      const { lastTold, foundIncident } = store().load() ?? {};
      const told = lastTold?.result;
      const text = told?.ok ? told.unchecked : told?.reason;
      expect([text?.length, foundIncident?.reason.length]).toEqual(lengths);
    });

    it("찾은 문제를 그대로 알렸으면 긴 글도 자르지 않고 둘 다 되살린다", () => {
      const long = "섞기 증명이 맞지 않아요.".repeat(10);
      const saved = {
        ...fair(1),
        foundIncident: { seat: 0, reason: long },
        lastTold: { gameNo: 1, result: { ok: false as const, reason: long } },
      };
      store().save(saved);
      expect(store().load()).toEqual(saved);
    });
  });
});

/**
 * 판 게임 방 묶음에 멘탈 포커 기기·증명과 libsodium이 실리지 않게(docs/54 4절), 모든 방이 싣는 코드는
 * `@game/fair-play` 묶음(index)에서 형(type)만 부른다. 값(시계 등)은 작은 진입점(`/clock`)에서 부른다
 */
const ROOM_SOURCES = import.meta.glob(
  [
    "./session.ts",
    "./host-room.ts",
    "./guest-room.ts",
    "./p2p-transport.ts",
    "./room-transport.ts",
    "./send-queue.ts",
    "./protocol.ts",
    "./fair-table.ts",
    "./diag.ts",
    "../components/RoomScreen.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

/** `@game/fair-play`(index)에서 값으로 부르는 이름 목록 */
function valueImportsFromIndex(source: string): string[] {
  const names: string[] = [];
  for (const m of source.matchAll(
    /import\s+(type\s+)?\{([^}]*)\}\s*from\s*"@game\/fair-play"/g,
  )) {
    if (m[1]) continue;
    for (const part of (m[2] ?? "").split(",")) {
      const name = part.trim();
      if (name && !name.startsWith("type ")) names.push(name);
    }
  }
  return names;
}

describe("모든 방이 싣는 코드는 멘탈 포커 묶음에서 값을 부르지 않는다", () => {
  it("검사할 파일을 모두 읽었다", () => {
    expect(Object.keys(ROOM_SOURCES)).toHaveLength(10);
  });

  for (const [file, source] of Object.entries(ROOM_SOURCES))
    it(file, () => {
      expect(valueImportsFromIndex(source)).toEqual([]);
    });

  it("검사기는 값 import를 찾아낸다", () => {
    expect(
      valueImportsFromIndex(
        'import { type Clock, realClock } from "@game/fair-play";',
      ),
    ).toEqual(["realClock"]);
  });
});
