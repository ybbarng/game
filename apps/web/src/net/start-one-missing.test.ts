// @vitest-environment node
// 시작을 알린 뒤 한 친구만 비밀 값을 냈다. 나머지 친구를 정한 시간까지만 기다리고 시작한다
import { expect, it } from "vitest";

import { holdReveal, resultOf } from "./fold-start-fixture";
import { openRoom, until } from "./start-room-fixture";

const NO_SEAT = "자리 없음";
const HOST_GONE = "방장이 나감";

it.each(
  [
    { name: "일반방", fair: false },
    { name: "암호화방", fair: true },
  ].flatMap((r) => [
    { ...r, how: "끊긴", noticed: "both" as const, ends: HOST_GONE },
    {
      ...r,
      how: "끊긴 것을 아무도 모르는",
      noticed: "none" as const,
      ends: NO_SEAT,
    },
    {
      ...r,
      how: "끊긴 것을 혼자 아는",
      noticed: "self" as const,
      ends: HOST_GONE,
    },
    { ...r, how: "이어진 채 늦는", noticed: null, ends: NO_SEAT },
  ]),
)(
  "$name: $how 친구를 두고 시작하고, 그 친구는 방장을 의심하지 않는다",
  async ({ fair, noticed, ends }) => {
    const room = await openRoom({ fair });
    const late = await room.join("b", "영희");
    const heard: unknown[] = [];
    late.on("audit", (result) => heard.push(result));
    late.on("incident", (notice) => heard.push(notice));
    late.on("full", () => heard.push(NO_SEAT));
    late.on("hostLeft", () => heard.push(HOST_GONE));
    const reveal = holdReveal(late);
    const starting = resultOf(room.host.start());
    await until(reveal.sent);
    if (noticed) room.net.disconnect("b", noticed);
    room.clock.advance(9_000);

    expect(await starting).toBe("시작");
    expect(room.host.lobby().seats.map((s) => s.kind)).toEqual([
      "host",
      "guest",
      "bot",
      "bot",
      "bot",
    ]);
    await until(() => room.a.match !== null);
    expect(await room.finish()).toEqual([{ ok: true }]);
    if (noticed) room.net.reconnect("b");
    else reveal.send();
    // 끊긴 것을 안 친구는 시작을 들은 뒤라 거절을 믿지 않고 방장을 기다린다
    if (ends === HOST_GONE) room.clock.advance(60_000);
    await until(() => heard.length > 0);
    expect(heard).toEqual([ends]);
  },
);
