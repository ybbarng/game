// @vitest-environment node
/** 새로고침한 참가자가 보낸 카드 여는 값이, 그 사람의 새 연결을 알리는 방장 소식보다 먼저 닿아도 버리지 않는다 */
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it, onTestFinished } from "vitest";

import {
  type AnyGuest,
  type AnyHost,
  guestRandom,
  hwatuHostOptions,
  playHwatu,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";

import { closeWhenDone } from "./close-when-done";
import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { reloadTab } from "./reload-tab";
import { MemoryNetwork } from "./transport";

const OPTIONS = {
  kit: minhwatuRoomKit as never,
  rules: { ...STANDARD_RULES, players: 3 as const },
  bot: minhwatuBeginnerBot,
  botLevel: 0,
};

interface Sent {
  k?: string;
  reason?: string;
}

/** 이 방장이 첫 참가자에게 보내는 것을 모두 붙잡는다. 돌려준 함수를 부르면 보낸 차례대로 보낸다 */
function holdForFirst(host: AnyHost, others: string[]) {
  const send = host.transport.send.bind(host.transport);
  const waiting: Parameters<typeof send>[0][] = [];
  let slow = true;
  host.transport.send = (message, to) => {
    if (!slow || (to !== undefined && to !== "g0")) return send(message, to);
    waiting.push(message);
    if (to === undefined) for (const id of others) send(message, id);
  };
  return () => {
    slow = false;
    for (const message of waiting) send(message, "g0");
  };
}

it.each([
  ["참가자만", false],
  ["방장과 참가자가 함께", true],
])(
  "%s 새로고침하고 그 참가자의 카드 여는 값이 먼저 닿아도, 의심 없이 이어 둔다",
  async (_who, both) => {
    const room = await setupHwatu({
      ...OPTIONS,
      guests: 2,
      hostStore: true,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
      seed: "new-peer-keys",
    });
    const { net, clock, guests, incidents, random, store, tab } = room;
    if (!store || !tab) throw new Error("저장소가 없다");
    let { host } = room;
    await host.start();
    await until(() => guests.every((g) => g.match != null), "첫 화면");

    // 둘째 참가자가 카드를 낸 순간 탭이 닫혀, 그 카드를 여는 값이 아무에게도 닿지 않는다
    const old = guests[1] as AnyGuest;
    const send = old.transport.send.bind(old.transport);
    let closed = false;
    old.transport.send = (message, to) => {
      const { k, reason } = message as Sent;
      if (k === "keys" && reason === "play") closed = true;
      if (!closed) send(message, to);
    };
    await playHwatu({ ...room, ...OPTIONS, done: () => closed });
    net.disconnect("g1");
    old.leave();
    if (both) {
      net.disconnect("host");
      tab.reload(host);
      host = new HostRoom({
        transport: net.join("host-again"),
        ...hwatuHostOptions({
          ...OPTIONS,
          clock,
          store: reloadTab(store).store,
          random: random.child("again"),
        }),
        restore: store.load(),
      } as never);
      host.onIncident((n) => incidents.push(n));
      closeWhenDone(host);
    }

    // 방장에서 첫째 참가자로 가는 길만 느리다
    const letThrough = holdForFirst(host, ["g1-again"]);
    const first = guests[0] as AnyGuest;
    const arrived: string[] = [];
    let early = false;
    first.transport.onMessage((message, from) => {
      const { k, reason } = message as Sent;
      if (from !== "g1-again") return;
      if (k) arrived.push(k);
      if (k === "keys" && reason === "play") early = true;
    });
    // 첫째 참가자의 기기가 둘째 참가자의 것으로 받아들인 차례. 방장이 다시 보낸 지난 것은 뺀다
    const used: string[] = [];
    const fair = first.fair as unknown as {
      receive(message: Sent, from: number, relayed?: boolean): void;
    };
    const receive = fair.receive.bind(fair);
    fair.receive = (message, from, relayed) => {
      if (from === old.seat && !relayed && message.k) used.push(message.k);
      receive(message, from, relayed);
    };
    // 모르는 연결 여럿이 먼저 말을 걸었어도 둘째 참가자의 것을 받는다
    for (let i = 0; i < 20; i++)
      net
        .join(`stranger${i}`)
        .send({ t: "fp", k: "keys", deal: 0, keys: [] }, "g0");
    const again: AnyGuest = new GuestRoom({
      kit: minhwatuRoomKit,
      transport: net.join("g1-again"),
      name: "손님1",
      token: old.token,
      secret: old.secret,
      startFacts: old.startFacts,
      fairStore: (old as unknown as { fairStore: never }).fairStore,
      clock,
      testRandom: guestRandom(random.child("again"), 1),
    });
    closeWhenDone(host, [again]);
    again.on("incident", (n) => incidents.push(n));
    guests[1] = again;
    await until(() => early, "먼저 닿은 값");
    letThrough();

    const steps = () => host.match?.actionLog().length ?? 0;
    const before = steps();
    await playHwatu({
      ...room,
      ...OPTIONS,
      host,
      done: () => steps() >= before + 4 || incidents.length > 0,
    });
    expect(incidents).toEqual([]);
    expect(used).toEqual(arrived);
  },
);

it("자리를 모르는 연결이 많으면, 먼저 온 연결의 것부터 버려 정해진 수까지만 맡는다", async () => {
  const net = new MemoryNetwork();
  const guest = new GuestRoom({
    kit: minhwatuRoomKit,
    transport: net.join("g0"),
    name: "손님0",
    token: null,
  });
  onTestFinished(() => guest.leave());
  const { strangerFair } = guest as unknown as {
    strangerFair: Map<string, unknown[]>;
  };
  for (let i = 0; i < 20; i++) {
    const stranger = net.join(`stranger${i}`);
    for (let n = 0; n < 70; n++)
      stranger.send({ t: "fp", k: "keys", deal: 0, keys: [] }, "g0");
  }
  await until(() => strangerFair.get("stranger19")?.length === 64, "맡은 값");
  expect([...strangerFair.keys()]).toEqual(
    Array.from({ length: 16 }, (_, i) => `stranger${i + 4}`),
  );
});
