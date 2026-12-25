// @vitest-environment node
/** 마이티·하트 암호화방: 참가자와의 연결이 바뀌어 방장이 다시 맞아 주는 사이에 화면이 오간다 */
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { slowWelcome } from "./slow-welcome-fixture";
import { TRICK_TABLES, type TrickRoom } from "./trick-room-fixture";

/** 방장이 다시 맞아 주기 전에 보내는 화면을 센다. 첫 화면은 새 연결이 이어지기 전에 보낸 것이라 사라진다 */
function losesFirstScreen(host: object, asked: () => boolean): () => number {
  const { transport } = host as {
    transport: { send(message: { t?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let screens = 0;
  transport.send = (message, to) => {
    if (!asked() || message.t !== "snapshot" || screens++ > 0)
      send(message, to);
  };
  return () => screens;
}

/** 참가자가 카드를 낼 차례 */
const mayPlay = ({ guests }: TrickRoom): boolean =>
  (guests[0] as GuestRoom).match?.current().decision?.kind === "play";

it.each(TRICK_TABLES)(
  "$name: 화면 하나를 놓치고 방장이 다시 맞아 주기 전에 다음 화면이 와도, 누구도 짚지 않고 두 턴을 더 한다",
  async ({ open }) => {
    const room = await open(1);
    const { net, host, guests, incidents } = room;
    const guest = guests[0] as GuestRoom;
    await host.start();
    await until(() => guest.match !== null);
    await room.play(() => mayPlay(room));

    const welcome = slowWelcome(host);
    const screens = losesFirstScreen(host, welcome.asked);
    net.disconnect("g0", "none");
    net.reconnect("g0");
    await until(welcome.asked);
    await room.play(() => screens() > 1);
    welcome.sign();

    const turn = () => guest.match?.current().trickIndex ?? 0;
    const target = turn() + 2;
    await room.play(() => turn() >= target);
    expect(incidents).toEqual([]);
    expect(turn()).toBe(target);
  },
);
