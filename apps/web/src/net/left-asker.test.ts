// @vitest-environment node
/** 자리를 청한 사람에게 답을 준비하는 사이 그 연결이 바뀌거나 끊겼을 때 */
import { describe, expect, it } from "vitest";

import { holdMessages, startedWithout } from "./called-back-fixture";
import { hostLooks, resultOf } from "./fold-start-fixture";
import { slowWelcome } from "./slow-welcome-fixture";
import { recommitted } from "./start-rematch-fixture";
import { openRoom, type StartRoom, until } from "./start-room-fixture";

const ask = (nonce: string | null) => ({
  t: "join",
  name: "민수",
  tokenProof: null,
  commit: "c".repeat(64),
  nonce,
  folds: true,
  returns: true,
  bankruptBack: true,
});

/** 이 아이디로 방장과 새 연결을 맺고, 방장에게 들은 말을 모은다 */
async function connect({ net, host }: StartRoom, id: string) {
  const { links } = host as unknown as { links: Map<string, unknown> };
  const before = links.get(id);
  const wire = net.join(id);
  const heard: { t?: string }[] = [];
  wire.onMessage((m, from) => {
    if (from === "host") heard.push(m as (typeof heard)[number]);
  });
  await until(() => links.has(id) && links.get(id) !== before);
  return { wire, heard };
}

/** 철수가 앞 게임의 끝을 받지 못한 채, 방장이 영희와 다음 게임을 시작했다 */
async function startedWithoutA(kicks: boolean) {
  const room = await openRoom();
  await room.join("b", "영희");
  await room.start();
  room.net.disconnect("a");
  await until(() => room.host.lobby().seats[1]?.connected === false);
  room.host.abandon();
  const again = resultOf(room.host.rematch());
  await until(() => room.host.gameNo === 2 && recommitted(room.host, 2));
  if (kicks) room.host.kick(1);
  else room.clock.advance(31_000);
  expect(await again).toBe("시작");
  const { leftBehind } = room.host as unknown as {
    leftBehind: Map<string, unknown>;
  };
  expect([...leftBehind.keys()]).toEqual([room.a.token]);
  return room;
}

describe("답에 서명하는 사이 연결이 바뀌면 새 연결에 답하지 않는다", () => {
  /** `id`의 연결이 바뀐 뒤 방장이 서명을 마친다. 새 연결이 들은 말을 돌려준다 */
  async function relinked(
    room: StartRoom,
    id: string,
    { asked, sign }: ReturnType<typeof slowWelcome>,
  ) {
    await until(asked);
    const next = await connect(room, id);
    sign();
    // 줄을 선 다음 사람에게 답했으면 앞사람의 답은 끝났다.
    const other = await connect(room, "other");
    other.wire.send(ask(null), "host");
    await until(() => other.heard.some((m) => m.t === "full"));
    return next.heard;
  }

  it.each([
    ["다음 게임에 함께하지 못한 친구", false],
    ["내보낸 친구", true],
  ])("앞 게임의 끝을 받으러 온, %s", async (_who, kicks) => {
    const room = await startedWithoutA(kicks);
    const answer = slowWelcome(room.host);
    room.net.reconnect("a");
    expect(await relinked(room, "a", answer)).toEqual([]);
  });

  it("시작한 방에 처음 온 사람", async () => {
    const room = await openRoom();
    await room.start();
    const answer = slowWelcome(room.host);
    const { wire } = await connect(room, "late");
    wire.send(ask("test-nonce"), "host");
    expect(await relinked(room, "late", answer)).toEqual([]);
  });
});

it("한 판 더에 부른 친구의 연결이 답을 기다리는 사이 바뀌면, 새 연결로 다시 청할 때까지 기다린다", async () => {
  const { room, late, reveal } = await startedWithout(false);
  reveal.send();
  await room.end();
  const host = room.host as unknown as {
    onJoin(...request: unknown[]): Promise<void>;
  };
  const onJoin = host.onJoin.bind(room.host);
  let answered = false;
  host.onJoin = async (...request) => {
    await onJoin(...request);
    answered = true;
  };
  const answer = slowWelcome(room.host);
  const again = resultOf(room.host.rematch());
  await until(answer.asked);
  const joins = holdMessages(late, "join");
  room.net.disconnect("b", "none");
  room.net.reconnect("b");
  await until(joins.asked);
  expect(answered).toBe(false);
  answer.sign();
  await until(() => answered && recommitted(room.host, 1));
  await hostLooks(room.clock);
  joins.release();
  expect(await again).toBe("시작");
  expect(room.host.lobby().seats[2]).toMatchObject({
    kind: "guest",
    name: "영희",
  });
});

it("자리를 잃은 친구가 다시 청하자마자 끊기면, 다음 게임은 그 친구를 기다리지 않는다", async () => {
  const { room, late, reveal } = await startedWithout(false);
  reveal.send();
  await room.end();
  const host = room.host as unknown as {
    links: Map<string, unknown>;
    lostSeat(proof: string | null): Promise<string | null>;
  };
  const lostSeat = host.lostSeat.bind(room.host);
  const lost: (string | null)[] = [];
  host.lostSeat = async (proof) => {
    const token = await lostSeat(proof);
    room.net.disconnect("b");
    await until(() => !host.links.has("b"));
    lost.push(token);
    return token;
  };
  room.net.disconnect("b");
  room.net.reconnect("b");
  await until(() => lost.length > 0);
  // 방장이 자리를 잃은 영희로 알아봤다
  expect(lost).toEqual([late.token]);
  expect(await resultOf(room.host.rematch())).toBe("시작");
  expect(room.host.lobby().seats[2]?.kind).toBe("bot");
});
