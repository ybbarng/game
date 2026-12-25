// @vitest-environment node
import { presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { closeWhenDone } from "./close-when-done";
import { hostBidsTop, hostOptions, setup, until } from "./fair-room-fixture";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";

it("방장이 고른 죽이기의 답을 기다리다 새로고침하면 그 죽이기를 이어서 한다", async () => {
  const rules = presetRules("standard6");
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const { net, host, guests, clock, random } = await setup(rules, 1, tab.store);
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  await host.start();
  await until(() => guest.match !== null);
  // 방장이 주공이 되고, 참가자가 든 카드를 부른다. 참가자의 답은 방장에게 닿지 않는다.
  await until(() => {
    const view = host.match?.current();
    const bid = view && hostBidsTop(view, "host");
    if (bid) host.match?.submit(bid);
    return view?.phase === "kill" && view.decision !== null;
  });
  const send = guest.transport.send.bind(guest.transport);
  let answered = false;
  guest.transport.send = (message, to) => {
    if ((message as { k?: string }).k === "answer") answered = true;
    else send(message, to);
  };
  const kill = { type: "kill", card: guest.match?.current().hand[0] } as never;
  host.match?.submit(kill);
  await until(() => answered);

  net.disconnect("host");
  tab.reload(host);
  guest.transport.send = send;
  const restore = store.load();
  if (!restore) throw new Error("남긴 방이 없다");
  const back = new HostRoom({
    transport: net.join("host-back"),
    ...hostOptions(rules, clock, store, random.child("reloaded")),
    restore,
  });
  closeWhenDone(back);

  await until(() =>
    (back.match?.actionLog() ?? []).some((e) => e.action.type === "kill"),
  );
  expect(back.match?.actionLog().at(-1)?.action).toEqual(kill);
  expect(back.match?.rawState().round.kill.dead).toEqual([guest.seat]);
});
