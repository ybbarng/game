// @vitest-environment node
// 앞 게임의 끝을 듣지 못한 친구가 다음 게임에서 다른 자리에 다시 앉는다
import { expect, it } from "vitest";

import { hears } from "./called-back-fixture";
import { resultOf } from "./fold-start-fixture";
import { openRoom, until } from "./start-room-fixture";

it("다른 자리에 다시 앉은 친구는 앞 게임을 앉았던 자리로 확인하고, 다음 게임을 새 자리에서 한다", async () => {
  const room = await openRoom();
  const late = await room.join("b", "영희");
  const other = await room.join("c", "민수");
  const heard = hears(late);
  await room.start();
  await until(() => late.match !== null);
  expect(late.seat).toBe(2);
  room.net.disconnect("b", "both");
  await room.end();
  const second = resultOf(room.host.rematch());
  await until(() => room.a.gameNo === 2 && other.gameNo === 2);
  room.clock.advance(31_000);
  expect(await second).toBe("시작");
  await until(() => room.a.match !== null && other.match !== null);
  await room.end();

  // 1번 자리가 비고, 민수가 새 약속을 늦게 보내는 사이 영희가 돌아온다
  room.a.leave();
  const { transport } = other;
  const send = transport.send.bind(transport);
  const recommits: (() => void)[] = [];
  transport.send = (message, to) => {
    if ((message as { t?: string }).t === "recommit")
      recommits.push(() => send(message, to));
    else send(message, to);
  };
  const third = resultOf(room.host.rematch());
  await until(() => recommits.length > 0);
  room.net.reconnect("b");
  await until(() => late.gameNo === 3);
  expect(heard).toEqual([{ ok: true }]);
  expect(late.seat).toBe(1);

  for (const say of recommits) say();
  expect(await third).toBe("시작");
  await until(() => late.match !== null);
  await room.end();
  await until(() => heard.length > 1);
  expect(heard[1]).toEqual({ ok: true });
});
