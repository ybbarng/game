// @vitest-environment node
/** 처음 앉는 사람이 환영을 받기 전에 연결이 바뀌거나 끊기면, 그 자리는 비고 시작에 끼지 않는다 */
import { expect, it } from "vitest";

import { inside, openRoom, until } from "./start-room-fixture";

const COMMIT = "c".repeat(64);

/** `b`가 앉으려는 중이다. 환영의 서명은 `sign`을 부를 때 끝난다 */
async function sitting() {
  const room = await openRoom();
  const host = inside(room.host);
  let sign = () => {};
  const signing = new Promise<void>((resolve) => {
    sign = resolve;
  });
  let asked = false;
  let answered = false;
  const welcome = host.welcome.bind(room.host);
  host.welcome = async (...to) => {
    if (to[0] !== "b") return welcome(...to);
    asked = true;
    await signing;
    const message = await welcome(...to);
    answered = true;
    return message;
  };
  const wire = room.net.join("b");
  wire.onPeerJoin((to) => {
    if (to === "host")
      wire.send(
        {
          t: "join",
          name: "영희",
          tokenProof: null,
          commit: COMMIT,
          nonce: null,
          folds: true,
          returns: true,
          bankruptBack: true,
        },
        to,
      );
  });
  await until(() => asked);
  const seated = () =>
    [...host.guests.values()].some((g) => g.commit === COMMIT);
  expect(seated()).toBe(true);
  return { ...room, seated, sign, answered: () => answered };
}

it("연결이 바뀌면 새 연결에 환영을 보내지 않고 자리를 비운다", async () => {
  const { net, seated, sign, answered } = await sitting();
  const got: { t: string; token?: string }[] = [];
  const next = net.join("b");
  next.onMessage((m, from) => {
    if (from === "host") got.push(m as (typeof got)[number]);
  });
  await until(() => got.some((m) => m.t === "lobby"));
  sign();
  await until(() => answered() && !seated());
  expect(got.filter((m) => m.token)).toEqual([]);
});

it("시작을 준비하는 사이 연결이 끊기면 그 사람 없이 시작한다", async () => {
  const { net, host, seated, sign } = await sitting();
  const started = host.start();
  net.disconnect("b");
  sign();
  await started;
  expect(seated()).toBe(false);
  expect(host.lobby().seats[2]?.kind).toBe("bot");
});
