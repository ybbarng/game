// @vitest-environment node
import { ManualClock } from "@game/fair-play";
import { type OnecardView, STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { roomRandom } from "@/net/room-random-fixture";
import { MemoryNetwork, type Transport } from "@/net/transport";

import { onecardKit } from "./kit";

const random = roomRandom("onecard-reload-unanswered");

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await flush();
  }
}

it("방장이 핑과 내 행동을 받고 답하기 전에 새로고침해도, 이어진 방장을 답하지 않는다고 짚지 않는다", async () => {
  const clock = new ManualClock();
  const options = {
    kit: onecardKit,
    clock,
    hostName: "방장",
    rules: {
      ...STANDARD_ONECARD_RULES,
      players: 2,
      handSize: 5 as const,
      endOnFirst: true,
    },
    revealTimeoutMs: 600_000,
    standInDelayMs: 600_000,
    testRandom: random.host,
  };
  const net = new MemoryNetwork();
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const wire = net.join("host");
  /** 옛 방장 탭에서 나가지 못한 것 */
  const unsent = { pongs: false, screens: false };
  const transport: Transport = {
    ...wire,
    send: (message, to) => {
      const m = message as { kind?: string; t?: string };
      if (unsent.pongs && m.kind === "claim-pong") return;
      if (unsent.screens && m.t === "snapshot") return;
      wire.send(message, to);
    },
  };
  const first = new HostRoom({ ...options, transport, store: tab.store });
  const guest = new GuestRoom({
    kit: onecardKit,
    transport: net.join("g"),
    clock,
    name: "영희",
    token: null,
    testRandom: random.guest(0),
  });
  const troubles: string[] = [];
  guest.on("incident", (n) => troubles.push(n.reason));
  await until(() => guest.seat !== null, "입장");
  await first.start();
  await until(() => guest.match !== null, "시작");

  type Host = typeof first;
  const hostTurn = (host: Host) => {
    const view = host.match?.current() as OnecardView;
    return view.turnNo;
  };
  /** 영희 차례까지 방장이 두고, 영희가 카드를 하나 먹는다 */
  const guestDraws = async (host: Host) => {
    const mine = () => guest.match?.current().decision === "turn";
    if (host.match?.current().decision === "turn")
      host.match.submit({ type: "draw" });
    await until(mine, "영희 차례");
    const before = hostTurn(host);
    expect(guest.match?.submit({ type: "draw" })).toEqual({ ok: true });
    await until(() => hostTurn(host) > before, "영희 행동이 기록에 듦");
  };

  // 두 번 이어 답이 없으면 짚는다. 첫 행동은 화면으로 받은 것을 알려 한 번을 세게 하고, 둘째에서 새로고침한다.
  unsent.pongs = true;
  guest.claims?.claim({});
  await guestDraws(first);
  await until(
    () => guest.match?.current().turnNo === hostTurn(first),
    "첫 행동이 든 화면",
  );
  if (first.match?.current().decision === "turn")
    first.match.submit({ type: "draw" });
  await until(() => guest.match?.current().decision === "turn", "영희 차례");
  unsent.screens = true;
  await guestDraws(first);

  net.disconnect("host");
  tab.reload(first);
  const restore = store.load();
  if (!restore) throw new Error("남긴 방이 없다");
  const second = new HostRoom({
    ...options,
    transport: net.join("host-2"),
    store: reloadTab(store).store,
    restore,
  });
  closeWhenDone(second, [guest]);
  await until(
    () => guest.match?.current().turnNo === hostTurn(second),
    "이어진 방장의 화면",
  );
  await guestDraws(second);
  await flush();

  expect(troubles).toEqual([]);
});
