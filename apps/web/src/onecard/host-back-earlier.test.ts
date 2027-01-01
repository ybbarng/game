import { afterEach, describe, expect, it, vi } from "vitest";

import { type AnyGuest, until } from "@/hwatu/fair-room-fixture";
import type { ClaimsResolved } from "@/net/claim";
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { SCREENS_DIFFER, SHOUTS_UNORDERED } from "@/net/fair-verify";
import { resultOf } from "@/net/fold-start-fixture";
import { keepStore } from "@/net/stale-store-fixture";

import {
  gathered,
  type OnecardRoom,
  reloadGuest,
  reloadHost,
  startOnecard,
  stateOf,
  toNextBoard,
  viewOf,
} from "./brink-fixture";

/** 끝까지 두고 첫 참가자가 들은 끝 결과 */
async function endResult(room: OnecardRoom) {
  while (stateOf(room.host).phase !== "over") await toNextBoard(room);
  await until(() => room.audits.length > 0, "끝 결과");
  return room.audits.splice(0);
}

/** 참가자가 새로고침하고 지금 화면을 받는다 */
async function guestReloads(room: OnecardRoom) {
  const fresh = reloadGuest(room);
  room.guests[0] = fresh;
  await until(() => fresh.match !== null, "돌아온 참가자의 화면");
}

/** 한 판 더를 시작해 첫 화면을 받는다 */
async function rematch(room: OnecardRoom) {
  expect(await resultOf(room.host.rematch())).toBe("시작");
  await until(
    () => room.guest.match !== null && viewOf(room.guest).turnNo === 0,
    "새 게임 첫 화면",
  );
}

it.each([
  ["사람 둘", { players: 2 }],
  ["사람 둘과 컴퓨터 둘", { players: 4, bots: 2 }],
])(
  "원카드 일반방 %s: 방장이 앞 판으로 돌아와도 그 판의 외침을 판정한다",
  async (_, seats) => {
    const room = await startOnecard({ ...seats, plain: true, bankrupt: true });
    // 참가자의 수가 빠지면 참가자가 다시 보내 판이 바로 나온다. 방장이 둘 차례에서 붙잡는다
    for (let i = 0; i < 2; i++) await toNextBoard(room);
    keepStore(room.store as never);
    await toNextBoard(room);
    const seen = room.guest.claims?.latestSeen() ?? 0;
    const heard: unknown[] = [];
    room.guest.claims?.onResolved((r) => {
      heard.push(...r.entries.map((e) => [e.claim.seen, e.outcome]));
    });

    await reloadHost(room);
    await until(() => viewOf(room.guest).turnNo < seen, "앞 판의 화면");
    room.guest.claims?.claim({}, { rtMs: 300 });
    await gathered(room);

    expect(heard).toEqual([
      [stateOf(room.host).turnNo, { status: "judged", verdict: "shout" }],
    ]);
    expect(room.incidents).toEqual([]);
  },
);

it("원카드 일반방: 앞 판으로 돌아온 방장이 전과 같은 수를 두고 그 앞 판의 외침을 판정해도 끝 결과는 「문제없음」이다", async () => {
  const room = await startOnecard({ plain: true, bankrupt: true });
  for (let i = 0; i < 2; i++) await toNextBoard(room);
  keepStore(room.store as never);
  const back = stateOf(room.host).turnNo;
  await toNextBoard(room);
  await reloadHost(room);
  await until(() => viewOf(room.guest).turnNo === back, "앞 판의 화면");
  await toNextBoard(room);

  const heard: unknown[] = [];
  room.guest.claims?.onResolved((r) => {
    heard.push(...r.entries.map((e) => [e.claim.seen, e.outcome.status]));
  });
  room.guest.claims?.claim({}, { seen: back, rtMs: 300 });
  await gathered(room);

  expect(heard).toEqual([[back, "judged"]]);
  expect(await endResult(room)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});

it("원카드 일반방: 새 판의 화면이 닿기 전에 방장이 앞 판으로 돌아와도 방장을 짚지 않는다", async () => {
  const room = await startOnecard({ plain: true, bankrupt: true });
  const { host } = room;
  for (let i = 0; i < 2; i++) await toNextBoard(room);
  keepStore(room.store as never);
  const { turnNo } = stateOf(host);
  const send = host.transport.send.bind(host.transport);
  host.transport.send = (message, to) => {
    if ((message as { t?: string }).t !== "snapshot") send(message, to);
  };
  host.match?.submit({ type: "draw" });
  await until(() => stateOf(host).turnNo > turnNo, "방장이 둠");
  // 참가자가 보낸 핑의 답에는 새 판의 번호가 실려 온다
  await gathered(room);

  await reloadHost(room);
  expect(stateOf(room.host).turnNo).toBe(turnNo);
  for (let i = 0; i < 3; i++) await gathered(room);
  expect(room.incidents).toEqual([]);
});

describe("원카드 일반방: 돌아온 방장이 참가자가 본 것과 다른 판에서 외침을 판정했다", () => {
  /** 참가자는 돌아온 방장에게서 한 판 앞의 화면과 발표를 받고, 그 뒤에 지금 화면을 받는다 */
  async function rejudged() {
    const room = await startOnecard({ plain: true, bankrupt: true });
    const { net, host } = room;
    const send = host.transport.send.bind(host.transport);
    const screens: { view: { turnNo: number } }[] = [];
    host.transport.send = (message, to) => {
      const m = message as { t?: string; view: { turnNo: number } };
      if (m.t === "snapshot") screens.push(structuredClone(m));
      send(message, to);
    };
    await toNextBoard(room);
    await toNextBoard(room);
    const { turnNo } = stateOf(host);
    const earlier = screens.find((s) => s.view.turnNo === turnNo - 1);

    const join = net.join.bind(net);
    const later: (() => void)[] = [];
    let sent = false;
    let holding = true;
    net.join = (id) => {
      const transport = join(id);
      const pass = transport.send.bind(transport);
      transport.send = (message, to) => {
        const m = message as { t?: string; kind?: string; at: number };
        if (!holding) pass(message, to);
        else if (m.kind === "claims-resolved") pass({ ...m, at: m.at - 1 }, to);
        else if (m.t !== "snapshot") pass(message, to);
        else {
          if (!sent) pass({ ...earlier, resync: true }, to);
          sent = true;
          later.push(() => pass(message, to));
        }
      };
      return transport;
    };
    await reloadHost(room);
    net.join = join;
    room.guest.claims?.claim({}, { seen: turnNo - 1, rtMs: 300 });
    await gathered(room);
    holding = false;
    for (const pass of later) pass();
    expect(room.incidents).toEqual([]);
    return room;
  }

  const UNCHECKED = [{ ok: true, unchecked: SCREENS_DIFFER }];

  it("끝 기록이 맞아도 끝 결과는 「확인하지 못함」이다", async () => {
    expect(await endResult(await rejudged())).toEqual(UNCHECKED);
  });

  it("참가자가 새로고침해도 끝 결과는 「확인하지 못함」이다", async () => {
    const room = await rejudged();
    await guestReloads(room);
    expect(await endResult(room)).toEqual(UNCHECKED);
  });

  it("한 판 더의 끝 결과는 「문제없음」이다", async () => {
    const room = await rejudged();
    await endResult(room);
    await rematch(room);
    expect(await endResult(room)).toEqual([{ ok: true }]);
  });

  describe("끊긴 사이 나온 판의 외침 순서가 참가자가 아는 것과 다르다", () => {
    /** 참가자가 끊긴 사이 방장이 둔 판에, 이어진 뒤 방장과 참가자가 같은 때 외친다 */
    async function unordered(room: OnecardRoom) {
      const { net, guest } = room;
      while (stateOf(room.host).turn !== 0) await toNextBoard(room);
      const { turnNo } = stateOf(room.host);
      net.disconnect("g0", "both");
      room.host.match?.submit({ type: "draw" });
      await until(() => stateOf(room.host).turnNo > turnNo, "방장이 둠");
      net.reconnect("g0");
      await until(() => viewOf(guest).turnNo > turnNo, "이어진 화면");

      const hub = room.host.claims as unknown as {
        announce(resolved: ClaimsResolved): void;
      };
      const announce = hub.announce.bind(hub);
      hub.announce = (resolved) => {
        hub.announce = announce;
        expect(resolved.entries.length).toBe(2);
        announce({ ...resolved, entries: [...resolved.entries].reverse() });
      };
      room.clock.advance(300);
      for (const { claims } of [room.host, guest])
        claims?.claim({}, { seen: turnNo + 1, rtMs: 300 });
      // 참가자의 외침이 닿은 뒤에 시계를 감아야 한 묶음이 된다
      await cryptoIdle();
      await gathered(room);
      expect(room.incidents).toEqual([]);
      return room;
    }
    const open = () => startOnecard({ plain: true, bankrupt: true });
    const UNORDERED = [{ ok: true, unchecked: SHOUTS_UNORDERED }];

    it("끝 결과는 순서를 맞춰 보지 못한 「확인하지 못함」이다", async () => {
      expect(await endResult(await unordered(await open()))).toEqual(UNORDERED);
    });

    it("참가자가 새로고침해도 끝 결과가 같다", async () => {
      const room = await unordered(await open());
      await guestReloads(room);
      expect(await endResult(room)).toEqual(UNORDERED);
    });

    it("한 판 더의 끝 결과는 「문제없음」이다", async () => {
      const room = await unordered(await open());
      await endResult(room);
      await rematch(room);
      expect(await endResult(room)).toEqual([{ ok: true }]);
    });

    it("참가자가 본 것과 다른 판에서도 판정했으면 그 까닭만 나온다", async () => {
      expect(await endResult(await unordered(await rejudged()))).toEqual(
        UNCHECKED,
      );
    });
  });

  describe("외침의 순서를 견주는 해시가 아직 끝나지 않았다", () => {
    afterEach(() => vi.restoreAllMocks());

    /**
     * 방장이 한 판 앞으로 돌아와, 그보다 앞 판에 난 동점 외침 둘을 참가자가 아는 것과 다른 순서로(`same`이면 같은
     * 순서로) 발표하고 게임을 끝까지 둔다. 참가자가 순서를 견주는 해시는 돌려준 함수를 부를 때까지 끝나지 않는다.
     * `heard`는 발표를 들은 첫 참가자로 한 번 부른다
     */
    async function endsWhileHashing({
      same = false,
      heard,
    }: {
      same?: boolean;
      heard?: (guest: AnyGuest) => void;
    } = {}) {
      const room = await startOnecard({
        players: 3,
        plain: true,
        bankrupt: true,
      });
      for (let i = 0; i < 3; i++) await toNextBoard(room);
      keepStore(room.store as never);
      const back = stateOf(room.host).turnNo;
      await toNextBoard(room);
      const host = await reloadHost(room);
      await until(
        () => room.guests.every((g) => viewOf(g).turnNo === back),
        "앞 판의 화면",
      );
      // 전과 같은 수를 두면 참가자가 본 화면이 모두 기록에 있다
      await toNextBoard(room);

      const digest = crypto.subtle.digest.bind(crypto.subtle);
      let announced = false;
      let release = () => {};
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      vi.spyOn(crypto.subtle, "digest").mockImplementation(
        async (name, data) => {
          const text = new TextDecoder().decode(data as Uint8Array);
          if (announced && text.includes("claim-race")) await released;
          return digest(name, data);
        },
      );
      const hub = host.claims as unknown as {
        announce(resolved: ClaimsResolved): void;
      };
      const announce = hub.announce.bind(hub);
      hub.announce = (resolved) => {
        announced = true;
        const entries = [...resolved.entries];
        announce({ ...resolved, entries: same ? entries : entries.reverse() });
      };
      for (const g of room.guests)
        g.claims?.claim({}, { seen: back - 1, rtMs: 300 });
      await gathered(room);
      expect(announced).toBe(true);
      heard?.(room.guest);

      while (stateOf(room.host).phase !== "over") await toNextBoard(room);
      await until(
        () =>
          room.guests.every(
            (g) => (g as unknown as { endHeard: boolean }).endHeard,
          ),
        "끝 기록",
      );
      await cryptoIdle();
      return { room, release };
    }

    it.each([
      ["순서가 다르면 「확인하지 못함」", false, "release", SHOUTS_UNORDERED],
      ["순서가 같으면 「문제없음」", true, "release", null],
      ["끝나지 않으면 「확인하지 못함」", true, "advance", SHOUTS_UNORDERED],
    ] as const)(
      "끝 결과는 해시를 기다렸다가 나온다(%s)",
      async (_when, same, how, unchecked) => {
        const { room, release } = await endsWhileHashing({ same });
        // 결과를 내기 전에 기다린다
        expect(room.audits).toEqual([]);
        if (how === "release") release();
        else room.clock.advance(5_000);
        await until(() => room.audits.length === 2, "두 참가자의 끝 결과");
        // 결과를 낸 뒤에 끝난 해시는 결과를 다시 알리지 않는다
        release();
        await cryptoIdle();
        const result = { ok: true, ...(unchecked ? { unchecked } : {}) };
        expect(room.audits).toEqual([result, result]);
      },
    );

    it.each([
      ["해시를 기다리다", false],
      ["끝 기록을 듣자마자", true],
    ])("참가자가 %s 방을 나가면 더 기다리지 않는다", async (_when, atOnce) => {
      const heard = (guest: AnyGuest) => {
        const { claims } = guest;
        if (!atOnce || !claims) return;
        // 끝 기록을 들으면 외침 통로부터 닫는다
        const close = claims.close.bind(claims);
        claims.close = () => {
          claims.close = close;
          close();
          guest.leave();
        };
      };
      const { room } = await endsWhileHashing({ heard });
      if (!atOnce) room.guest.leave();
      // 시계를 감지 않아도 나온다
      await until(() => room.audits.length > 0, "나간 참가자의 끝 결과");
      expect(room.audits).toEqual([{ ok: true, unchecked: SHOUTS_UNORDERED }]);
    });

    it("한 판 더는 앞 게임의 끝 결과가 나온 뒤에 시작하고, 새 게임의 끝 결과는 「문제없음」이다", async () => {
      const { room, release } = await endsWhileHashing();
      const again = resultOf(room.host.rematch());
      await cryptoIdle();
      expect(room.audits).toEqual([]);
      release();
      expect(await again).toBe("시작");
      const last = { ok: true, unchecked: SHOUTS_UNORDERED };
      expect(room.audits.splice(0)).toEqual([last, last]);
      await until(
        () =>
          room.guests.every((g) => g.match !== null && viewOf(g).turnNo === 0),
        "새 게임 첫 화면",
      );
      while (stateOf(room.host).phase !== "over") await toNextBoard(room);
      await until(() => room.audits.length === 2, "새 게임의 끝 결과");
      expect(room.audits).toEqual([{ ok: true }, { ok: true }]);
    });
  });
});
