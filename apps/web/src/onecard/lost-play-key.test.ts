// @vitest-environment node
/**
 * 원카드 암호화방: 한 참가자가 낸 카드를 여는 값이 다른 참가자에게만 닿지 않았다. 그 카드를 다시 섞어도 방장에게 다시 받아
 * 이어 두고, 아무도 짚지 않는다
 */
import { KEY_ASK_MS, ONECARD_SHOWN_ASKS, onecardDealId } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { type FairLog, LOG_PER_DEAL } from "@/net/fair-log";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { opensPlayed } from "@/net/late-peer-link-fixture";
import type { Transport } from "@/net/transport";

import { onecardBotFor, toKitBot } from "./bots";
import { stateOf, turnShown, viewOf } from "./brink-fixture";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { onecardKit } from "./kit";
import { SHORT_RULES } from "./short-game-fixture";

/** 특수 카드 없는 스물한 장: 셋이 다섯 장씩, 펼칠 카드 하나, 더미 다섯 */
const DECK = (["H", "D", "S"] as const).flatMap((suit) =>
  (["3", "4", "5", "6", "8", "9", "10"] as const).map(
    (rank) => `${suit}${rank}` as const,
  ),
);

interface Keys {
  t: string;
  k?: string;
  deal: number;
  keys: [number, string][];
}
/** 여는 값 하나씩: 누구의 몇째 덱 몇 번 자리 값 */
const valuesOf = (from: number, message: unknown): string[] => {
  const { k, deal, keys } = message as Keys;
  if (k !== "keys") return [];
  return keys.map(([slot, value]) => [from, deal, slot, value].join());
};

/**
 * 느린 기기: 다시 섞기를 받은 때부터 끝 기록을 확인하기 시작할 때까지, 앞서 받은 것을 다 처리하지 못했다. 그 뒤 받은
 * 차례대로 이어 간다
 */
function slowUntilEnd(guest: AnyGuest) {
  let ended = false;
  let go = () => {};
  let ready = Promise.resolve();
  guest.transport.onMessage((message) => {
    const { t, k } = message as { t?: string; k?: string };
    if (t === "audit") ended = true;
    if (k !== "reshuffle") return;
    ready = new Promise((resolve) => {
      go = resolve;
    });
    const device = guest.fair?.device;
    if (!device) throw new Error("기기가 없다");
    const settled = device.settled.bind(device);
    device.settled = async () => {
      const checking = ended;
      const before = ready;
      if (checking) go();
      await before;
      return settled();
    };
  });
}

/**
 * 둘째 참가자가 처음 낸 카드를 여는 값이 첫째에게만 닿지 않은 채, 그 카드를 다시 섞은 때까지. `slow`면 첫째가 느리고,
 * `filled`면 둘째가 보낸 메시지가 첫 카드를 내기 전에 방장이 적는 수에 닿는다
 */
async function reshuffledWithoutKey({ slow = false, filled = false } = {}) {
  const room = await setupHwatu({
    kit: {
      ...onecardKit,
      fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
    },
    rules: { ...SHORT_RULES, players: 3 },
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    guests: 2,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, guests, clock } = room;
  const [first, second] = guests as [AnyGuest, AnyGuest];

  const { transport } = second;
  const send = transport.send.bind(transport);
  /** 둘째 참가자가 보냈거나 본인에게 직접 받은 여는 값 */
  const open = new Set<string>();
  const seatOf = new Map([
    ["host", 0],
    ["g0", first.seat as number],
  ]);
  transport.onMessage((message, from) => {
    for (const value of valuesOf(seatOf.get(from) ?? -1, message))
      open.add(value);
  });
  let lost = 0;
  transport.send = (message, to) => {
    for (const value of valuesOf(second.seat as number, message))
      open.add(value);
    if (lost > 0 || to !== undefined || !opensPlayed(message))
      return send(message, to);
    lost++;
    send(message, "host");
  };
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "첫 화면");
  if (filled) {
    const { seat } = second;
    // 그 판에서 하지 않은 섞기의 증명이라 기기는 쓰지 않는다
    const proof = { t: "fp", k: "sproof", round: 2, stage: "shuffle" };
    const at = { deal: onecardDealId(1, 0), from: seat };
    for (let i = 0; i < LOG_PER_DEAL; i++)
      send({ ...proof, ...at, nonce: String(i) } as never, "host");
    const { fpLog } = host as unknown as { fpLog: FairLog };
    const logged = () => fpLog.items.filter((e) => e.from === seat).length;
    await until(() => logged() >= LOG_PER_DEAL, "적는 수에 닿음");
  }
  if (slow) {
    slowUntilEnd(first);
    // 다시 섞기가 첫째가 처리할 마지막 일이 되게, 그 뒤의 뽑기는 알리지 않는다
    const { transport } = host as unknown as { transport: Transport };
    const send = transport.send.bind(transport);
    let reshuffled = false;
    transport.send = (message, to) => {
      const { k } = message as { k?: string };
      if (k === "reshuffle") reshuffled = true;
      if (!reshuffled || k !== "deck") send(message, to);
    };
  }

  /** 다시 섞기 전에는 방장이 먹기만 하고 참가자가 낸다. 다시 섞은 뒤에는 모두 먹는다 */
  const step = async () => {
    await turnShown(host, guests);
    const { version, turn, reshuffles } = stateOf(host);
    const mover = [host, first, second][turn];
    const play = viewOf(mover as AnyGuest).moves.find((m) => m.type === "play");
    const plays = turn !== 0 && (reshuffles ?? 0) === 0;
    const action = (plays && play) || { type: "draw" };
    expect(mover?.match?.submit(action)).toEqual({ ok: true });
    await until(() => stateOf(host).version !== version, "다음 걸음");
  };
  while ((stateOf(host).reshuffles ?? 0) === 0) await step();
  expect(lost).toBe(1);
  /** 시간을 보내며 이어 둔다 */
  const goOn = async (waits: number) => {
    for (let wait = 0; wait < waits; wait++) {
      clock.advance(KEY_ASK_MS);
      await step();
      await first.fair?.device.settled();
    }
  };
  return { ...room, first, open, goOn };
}

it("다른 참가자가 낸 카드를 여는 값을 놓친 채 다시 섞어도, 방장에게 다시 받아 아무도 짚지 않는다", async () => {
  const { incidents, goOn } = await reshuffledWithoutKey();
  // 다시 섞기를 받은 뒤 한 번, 다시 청할 때마다 한 번, 넉넉히 한 번 더
  await goOn(ONECARD_SHOWN_ASKS + 2);
  expect(incidents).toEqual([]);
});

it("카드를 낸 사람이 보낸 메시지가 적는 수에 닿아도, 방장은 그 카드를 여는 값을 적어 두었다가 다시 보낸다", async () => {
  const { incidents, goOn } = await reshuffledWithoutKey({ filled: true });
  await goOn(ONECARD_SHOWN_ASKS + 2);
  expect(incidents).toEqual([]);
});

it("다시 청하면 방장은 이미 모두에게 보낸 여는 값만 다시 보낸다", async () => {
  const { host, first, open, goOn } = await reshuffledWithoutKey();
  const told: string[] = [];
  first.transport.onMessage((message, from) => {
    const { t, items } = message as {
      t?: string;
      items?: { from: number; message: unknown }[];
    };
    if (from === "host" && t === "fpRelay")
      for (const item of items ?? [])
        told.push(...valuesOf(item.from, item.message));
  });
  await goOn(2);
  await until(() => told.length > 0, "다시 받은 것");
  expect(told.filter((value) => !open.has(value))).toEqual([]);
  // 방장이 손에 든 카드의 제 여는 값은 아직 아무에게도 가지 않았다
  expect(stateOf(host).hands[0]?.length).toBeGreaterThan(0);
});

const UNOPENED = "방장이 아직 모두에게 열리지 않은 카드를 다시 섞으려 했어요.";

/** 방장이 다시 청한 답에서 여는 값을 뺀다 */
const refuse = ({ host }: { host: unknown }) => {
  const { transport } = host as { transport: Transport };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if ((message as { t?: string }).t !== "fpRelay") send(message, to);
  };
};

/** 다시 섞은 바로 뒤에 방장이 게임을 그만뒀을 때 첫째가 본 결과. `prepare`는 그만둔 바로 뒤에 할 일이다 */
async function endedAfterReshuffle(
  prepare: (room: Awaited<ReturnType<typeof reshuffledWithoutKey>>) => void,
  { slow = false } = {},
) {
  const room = await reshuffledWithoutKey({ slow });
  const { host, first, clock, incidents } = room;
  const audits: AuditResult[] = [];
  first.on("audit", (r) => audits.push(r));
  if (!slow) await first.fair?.device.settled();
  host.abandon();
  prepare(room);
  // 기기가 받은 것을 처리하는 동안에는 시계를 넘기지 않는다
  let busy = false;
  await until(() => {
    if (audits.length > 0) return true;
    if (busy) return false;
    busy = true;
    void first.fair?.device.settled().then(() => {
      clock.advance(1_000);
      busy = false;
    });
    return false;
  }, "게임 끝 검증");
  return { audits, incidents };
}

describe("다시 섞은 카드를 여는 값을 놓친 채 게임이 도중에 끝나면", () => {
  it("방장에게 다시 받아 확인하고 문제가 없다고 알린다", async () => {
    const { audits, incidents } = await endedAfterReshuffle(() => {});
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });

  it("다시 청해도 방장이 열어 주지 않으면 실패로 알린다", async () => {
    const { audits } = await endedAfterReshuffle(refuse);
    expect(audits).toEqual([{ ok: false, reason: UNOPENED }]);
  });

  it("기기가 느려 다시 섞기를 처리하기 전에 끝 기록이 와도, 다시 받아 본 뒤에 알린다", async () => {
    const { audits } = await endedAfterReshuffle(refuse, { slow: true });
    expect(audits).toEqual([{ ok: false, reason: UNOPENED }]);
  });

  it("방장이 이어진 채 답하지 않으면, 짚지 않고 받지 못한 까닭과 함께 확인하지 못했다고 알린다", async () => {
    const { audits, incidents } = await endedAfterReshuffle(({ host }) => {
      const room = host as unknown as { missedBy: () => unknown[] };
      room.missedBy = () => [];
    });
    expect(audits).toEqual([
      {
        ok: true,
        unchecked:
          "방장에게 놓친 카드 값을 다시 받지 못해 다시 섞은 더미를 확인하지 못했어요.",
      },
    ]);
    expect(incidents).toEqual([]);
  });

  it("방장이 나가 다시 받지 못하면, 방장을 짚지 않고 확인하지 못했다고 알린다", async () => {
    const { audits, incidents } = await endedAfterReshuffle(
      ({ net, first }) => {
        first.transport.onMessage((message) => {
          if ((message as { t?: string }).t === "audit") net.disconnect("host");
        });
      },
    );
    expect(audits).toEqual([
      {
        ok: true,
        unchecked:
          "버린 카드가 다 열리지 않아 다시 섞은 더미를 확인하지 못했어요.",
      },
    ]);
    expect(incidents).toEqual([]);
  });
});
