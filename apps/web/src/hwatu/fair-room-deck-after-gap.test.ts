// @vitest-environment node
// 참가자가 화면 하나를 놓친 채 다시 이어지면, 방장이 그다음에 더미를 열라고 한 말을 놓친 화면보다 먼저 듣는다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { expect, it } from "vitest";

import { slowWelcome } from "@/net/slow-welcome-fixture";

import { deckRoom } from "./deck-room-fixture";
import { playHwatu, until } from "./fair-room-fixture";

interface View {
  turn: number;
  decision: unknown;
}

/** 참가자가 화면 하나를 놓치고 돌아와, 방장이 환영에 서명하는 동안 방장이 제 카드를 내고 더미를 연 방 */
async function missesScreen() {
  const room = await deckRoom();
  const { net, host, guest, transport, asked } = room;
  await host.start();
  const { match } = host;
  if (!match) throw new Error("시작하지 않았다");
  const mine = () => match.current() as View;
  const theirs = () => guest.match?.current() as View | undefined;
  const play = (done: () => boolean, skipHost = false) =>
    playHwatu({ ...room, bot: minhwatuBeginnerBot, skipHost, done });
  await play(() => theirs()?.turn === 1 && theirs()?.decision !== null);

  // 참가자가 낸 카드의 결과 화면이 나가는 순간 끊긴다. 방장은 끊긴 줄 모른다
  const send = transport.send.bind(transport);
  let cut = false;
  transport.send = (message, to) => {
    if (!cut && message.t === "snapshot") {
      cut = true;
      net.disconnect("g0", "none");
    }
    send(message, to);
  };
  await play(() => mine().turn === 0 && mine().decision !== null, true);
  expect([cut, room.noted()]).toEqual([true, [0]]);

  const welcome = slowWelcome(host);
  net.reconnect("g0");
  await until(welcome.asked, "참가자가 돌아옴");
  const before = asked.length;
  match.submit(
    minhwatuBeginnerBot.decide(mine() as never, { seed: 1 } as never),
  );
  await until(() => asked.length > before, "더미를 엶");
  return { room, play, sign: welcome.sign };
}

it("방장이 끊긴 줄 모르고 이어 둔 게임에서, 화면을 놓친 참가자가 정직한 방장을 짚지 않고 다음 화면부터 다시 적는다", async () => {
  const { room, play, sign } = await missesScreen();
  const { asked, incidents, audits } = room;
  sign();

  await room.playTo(4);
  expect(asked.map(({ by }) => by?.at)).toEqual([0, 1, 2, 3]);
  expect(room.noted()).toEqual([0, 2, 3]);
  await play(() => audits.length > 0);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});

it("방장이 나간 것으로 본 뒤 온 환영을 확인하지 못했을 때도, 놓친 화면이 있으면 때를 적지 않는다", async () => {
  const { room, sign } = await missesScreen();
  const { guest, clock } = room;
  let gone = false;
  guest.on("hostLeft", () => {
    gone = true;
  });
  // 연결 지문을 읽지 못하면 환영을 확인하지 못한다
  Object.assign(guest, { isGenuineHost: async () => false });
  for (let round = 0; round < 6; round++) clock.advance(10_000);
  await until(() => gone, "방장이 나간 것으로 봄");
  sign();
  await until(() => room.heard() === 1, "모아 둔 요청을 들음");
  expect(room.noted()).toEqual([0]);
});
