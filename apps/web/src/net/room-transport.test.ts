// @vitest-environment node
import { describe, expect, it } from "vitest";

import { INLINE_LIMIT, WireNetwork } from "./wire-network";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 승낙을 받아야 갈 만큼 큰 글 */
const BIG = "가".repeat(INLINE_LIMIT + 1);

/** 방장과 참가자 둘. 참가자마다 받은 메시지의 이름을 차례대로 모은다 */
async function setup() {
  const net = new WireNetwork();
  const host = net.join("host");
  const heard: Record<"g0" | "g1", string[]> = { g0: [], g1: [] };
  const guests = (["g0", "g1"] as const).map((id) => {
    const guest = net.join(id);
    guest.onMessage((m) => heard[id].push((m as { name: string }).name));
    return guest;
  });
  await flush();
  return { net, host, guests, heard };
}

describe("보낸 차례대로 닿는다", () => {
  it("큰 메시지 뒤에 보낸 작은 메시지가 앞지르지 않는다", async () => {
    const { host, heard } = await setup();
    host.send({ name: "작은 것 1" }, "g0");
    host.send({ name: "큰 것", body: BIG }, "g0");
    host.send({ name: "작은 것 2" }, "g0");
    host.send({ name: "모두에게" });
    await flush();
    expect(heard.g0).toEqual(["작은 것 1", "큰 것", "작은 것 2", "모두에게"]);
    expect(heard.g1).toEqual(["모두에게"]);
  });

  it("섞기 증명은 크더라도 뒤에 낸 카드를 막지 않고, 증명끼리는 차례를 지킨다", async () => {
    const { host, heard } = await setup();
    host.send({ name: "증명 약속", k: "sproof", body: BIG }, "g0");
    host.send({ name: "증명 답", k: "sproof" }, "g0");
    host.send({ name: "낸 카드", k: "keys" }, "g0");
    await flush();
    expect(heard.g0).toEqual(["낸 카드", "증명 약속", "증명 답"]);
  });

  it("방장이 외침을 정리한 발표는 큰 메시지를 기다리지 않는다", async () => {
    const { net, host, heard } = await setup();
    // 참가자는 남의 외침을 직접 받고 몇 초 안에 발표가 없으면 방장이 빠뜨렸다고 짚는다
    net.holdBig();
    host.send({ name: "큰 것", body: BIG }, "g0");
    host.send({ name: "발표", v: 1, kind: "claims-resolved" });
    await flush();
    expect(heard.g0).toEqual(["발표"]);
  });
});

describe("상대가 떠나거나 내가 떠날 때", () => {
  it("큰 메시지를 받다 끊긴 상대가 다시 오면, 끊기기 전에 줄 선 것은 보내지 않는다", async () => {
    const { net, host, heard } = await setup();
    host.send({ name: "큰 것", body: BIG }, "g0");
    host.send({ name: "끊기기 전에 줄 선 것" }, "g0");
    net.disconnect("g0");
    await flush();
    net.reconnect("g0");
    await flush();
    host.send({ name: "돌아온 뒤" }, "g0");
    await flush();
    expect(heard.g0).toEqual(["돌아온 뒤"]);
  });

  it("큰 메시지를 보내는 중에 방을 닫아도, 닫는다는 말은 닿는다", async () => {
    const { host, heard } = await setup();
    host.send({ name: "큰 것", body: BIG });
    host.send({ name: "닫는다" });
    host.leave();
    await flush();
    expect(heard.g0).toContain("닫는다");
  });
});
