// @vitest-environment node
import { expect, it } from "vitest";

import { closeWhenDone } from "@/net/close-when-done";
import { memoryStore, settleDevices, until } from "@/net/fair-room-fixture";
import { resultOf } from "@/net/fold-start-fixture";
import type { AuditResult } from "@/net/guest-room";
import { hostReloader } from "@/net/host-reloader-fixture";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { verdictIn } from "@/net/trick-room-fixture";
import { hostSwallows } from "@/net/unopened-round-fixture";

import { hostOptions, playUntil, setup } from "./fair-room-fixture";

/** 한 판에 끝나지 않는 점수 */
const LONG = 100;

interface Seat {
  match: {
    current(): { decision: unknown };
    submit(action: { type: "continue" }): unknown;
  } | null;
}
const mayPress = ({ match }: Seat) =>
  (match?.current().decision as { kind?: string } | null)?.kind === "continue";
const press = ({ match }: Seat) =>
  expect(match?.submit({ type: "continue" })).toEqual({ ok: true });

it("돌아온 방장이 참가자가 다시 이어지기 전에 「다음 판」을 눌러도 다음 판을 끝까지 치고, 끝 결과는 확인하지 못한 게임이다", async () => {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(1, tab.store, undefined, LONG);
  const { net, host, clock, random, incidents } = room;
  const [guest] = room.guests as [(typeof room.guests)[0]];
  (guest as unknown as { fairStore: unknown }).fairStore = memoryStore();
  const reloadHost = hostReloader({
    net,
    random,
    store,
    tab,
    host,
    options: (kept, seeds) => hostOptions(clock, kept, LONG, seeds),
  });
  expect(await resultOf(host.start())).toBe("시작");
  await until(() => guest.match !== null);
  const playRound = (now: typeof host) =>
    playUntil(
      now as never,
      room.guests as never,
      () => mayPress(now as never) && mayPress(guest as never),
      incidents,
    );
  await playRound(host);
  await settleDevices(host as never, room.guests as never);
  const beforePress = structuredClone(store.load());
  press(guest as never);
  await until(() => host.match?.actionLog().at(-1)?.seat === 1);
  await until(() => !mayPress(guest as never));

  net.disconnect("g0", "none");
  const load = store.load;
  store.load = () => beforePress;
  const back = await reloadHost();
  store.load = load;
  closeWhenDone(back as never);
  const guestPress = hostSwallows(guest as never, "continue");
  press(back as never);
  await until(() => back.match?.actionLog().at(-1)?.seat === 0);
  net.reconnect("g0");
  await until(() => guestPress.count() === 1);
  guestPress.release();
  await until(() => !mayPress(guest as never) && !mayPress(back as never));
  await playRound(back as never);
  expect(incidents).toEqual([]);

  const audits: AuditResult[] = [];
  guest.on("audit", (result) => audits.push(result));
  back.abandon();
  await verdictIn({ host: back, guests: room.guests, clock } as never, audits);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([
    {
      ok: true,
      unchecked:
        "방장과 다시 이어진 뒤의 화면이 앞서 본 화면과 달라, 이 게임을 확인하지 못했어요.",
    },
  ]);
});
