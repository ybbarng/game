// @vitest-environment node
// 자리를 잃은 친구를 부른 방장은, 앉을 수 있는 친구만 기다리고 답이 없으면 그 친구 없이 시작한다
import { intermediateBot } from "@game/mighty-ai";
import { describe, expect, it, vi } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";

import {
  type Guest,
  hears,
  seatKinds,
  startedWithout,
} from "./called-back-fixture";
import { resultOf } from "./fold-start-fixture";
import { hostReloader } from "./host-reloader-fixture";
import { type HostStore, memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { openRoom, random, rules, until } from "./start-room-fixture";

/** 영희가 끊긴 채 한 판 더를 시작해, 앞 게임을 마친 영희의 자리가 없는 방 */
async function rematchedWithout(store?: HostStore) {
  const room = await openRoom(store ? { store } : {});
  const late = await room.join("b", "영희");
  const heard = hears(late);
  await room.start();
  await until(() => late.match !== null);
  await room.end();
  await until(() => heard.length === 1);
  room.net.disconnect("b", "both");
  const again = resultOf(room.host.rematch());
  await until(() => room.a.gameNo === 2);
  room.clock.advance(31_000);
  expect(await again).toBe("시작");
  await until(() => room.a.match !== null);
  return { room, late, heard };
}

/** 자리가 없다는 말을 들을 때마다 다음 게임에 부른다고 했는지 적는다 */
function hearsFull(guest: Guest) {
  const full: boolean[] = [];
  guest.on("full", (again) => full.push(again));
  return full;
}

/** 이 연결이 방장에게 하는 입장 요청을 붙잡는다. `release`를 부르면 붙잡은 것이 닿는다 */
function holdJoins(guest: Guest) {
  const { transport } = guest;
  const send = transport.send.bind(transport);
  const held: (() => void)[] = [];
  transport.send = (message, to) => {
    if ((message as { t?: string }).t === "join")
      held.push(() => send(message, to));
    else send(message, to);
  };
  return {
    asked: () => held.length > 0,
    release: () => {
      transport.send = send;
      for (const go of held) go();
    },
  };
}

describe("한 판 더에 부른 친구를 기다리는 방장", () => {
  it("앞 게임을 아직 확인하는 중인 친구도 확인을 마치면 바로 앉힌다", async () => {
    const { room, late } = await rematchedWithout();
    // 다시 이어져 자리가 없다는 말을 들었지만, 앞 게임의 확인이 끝나지 않았다
    const inner = late as unknown as { auditTask: Promise<void> | null };
    let checked = () => {};
    inner.auditTask = new Promise((resolve) => {
      checked = resolve;
    });
    const full = hearsFull(late);
    const refused = vi.spyOn(
      late as unknown as { endChecked(): Promise<void> },
      "endChecked",
    );
    room.net.reconnect("b");
    await until(() => refused.mock.calls.length > 0);
    await room.end();
    const joins = holdJoins(late);
    const again = resultOf(room.host.rematch());
    await until(joins.asked);
    joins.release();
    checked();
    expect(await again).toBe("시작");
    await until(() => late.gameNo === 3 && late.match !== null);
    expect(seatKinds(room)[2]).toBe("guest");
    expect(full).toEqual([]);
  });

  it("답이 없으면 기다리는 시간이 지나 시작하고, 그다음에는 기다리지 않는다", async () => {
    const { room, late, reveal } = await startedWithout(false);
    reveal.send();
    await room.end();
    const joins = holdJoins(late);
    const again = resultOf(room.host.rematch());
    await until(joins.asked);
    room.clock.advance(31_000);
    expect(await again).toBe("시작");
    expect(seatKinds(room)[2]).toBe("bot");
    await until(() => room.a.match !== null);
    await room.end();
    expect(await resultOf(room.host.rematch())).toBe("시작");
  });

  it("그사이 자리가 다 찼으면 앉히지 않고 시작한다", async () => {
    const { room, late, reveal } = await startedWithout(false);
    const full = hearsFull(late);
    reveal.send();
    await room.end();
    const joins = holdJoins(late);
    const again = resultOf(room.host.rematch());
    await until(joins.asked);
    for (const [id, name] of [
      ["c", "민수"],
      ["d", "지우"],
      ["e", "서연"],
    ] as const) {
      const guest = room.sit(id, { name });
      await until(() => guest.seat !== null);
    }
    joins.release();
    expect(await again).toBe("시작");
    await until(() => full.length === 1);
    expect(full).toEqual([true]);
    expect(late.match).toBeNull();
  });

  it("이 방에서 받은 자리가 아니면 부르지 않는다", async () => {
    const room = await openRoom();
    await room.start();
    const stranger = room.sit("x", {
      name: "민수",
      token: "0123456789abcdef01234567",
    });
    const full = hearsFull(stranger);
    await until(() => full.length === 1);
    expect(full).toEqual([false]);
    await room.end();
    expect(await resultOf(room.host.rematch())).toBe("시작");
    expect(seatKinds(room)).toEqual(["host", "guest", "bot", "bot", "bot"]);
  });
});

describe("새 게임을 시작한 뒤 새로고침한 방장", () => {
  /** 영희 없이 둘째 게임을 시작한 방장이 새로고침한다. `lost`면 영희에게 보낼 앞 게임의 끝을 남기지 못했다 */
  async function hostReloads(lost: boolean) {
    const store = memoryHostStore();
    const tab = reloadTab(store);
    const { room, late, heard } = await rematchedWithout(tab.store);
    const full = hearsFull(late);
    const reload = hostReloader({
      net: room.net,
      random: random.host,
      store: {
        ...store,
        load: () => {
          const kept = store.load();
          if (lost) delete kept?.saved.leftEndings;
          return kept;
        },
      },
      tab,
      host: room.host,
      options: (next, testRandom) => ({
        kit: mightyRoomKit,
        clock: room.clock,
        hostName: "방장",
        rules,
        revealTimeoutMs: 300,
        bot: intermediateBot,
        botLevel: 1,
        testRandom,
        store: next,
      }),
    });
    const host = await reload();
    await until(() => host.lobby().seats[1]?.connected === true);
    room.net.reconnect("b");
    await until(() => full.length === 1);
    const seat = () => host.lobby().seats[2]?.kind;
    expect(seat()).toBe("bot");
    return { host, late, heard, full, seat };
  }

  it("돌아온 친구를 그 게임에 앉히지 않고, 한 판 더에 다시 앉힌다", async () => {
    const { host, late, heard, full, seat } = await hostReloads(false);
    expect(full).toEqual([true]);
    expect(heard).toEqual([{ ok: true }]);
    host.abandon();
    expect(await resultOf(host.rematch())).toBe("시작");
    await until(() => late.gameNo === 3 && late.match !== null);
    expect(seat()).toBe("guest");
  });

  it("앞 게임의 끝을 남기지 못했으면 부르지 않고, 한 판 더마다 바로 시작한다", async () => {
    const { host, full, seat } = await hostReloads(true);
    expect(full).toEqual([false]);
    host.abandon();
    expect(await resultOf(host.rematch())).toBe("시작");
    expect(seat()).toBe("bot");
  });
});
