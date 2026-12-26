// @vitest-environment node
/** 다시 이어진 연결이 같은 기기인지 확인하는 동안 받고 보내는 차례 */
import { expect, it } from "vitest";

import { type LobbySeat, ONE_CERTIFICATE } from "./protocol";
import { sameDevice } from "./same-device";
import { type ConnectionFingerprints, MemoryNetwork } from "./transport";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const SEAT: LobbySeat = {
  seat: 1,
  name: "영희",
  kind: "guest",
  connected: true,
  peerId: "g1",
};
const PRINT = "sha-256 CERT-OF-g1";

/** 이 기기(`me`)와 상대(`g1`). `me`가 보고 들은 것을 차례대로 적고, 지문 읽기는 `hold`로 늦춘다 */
function pair() {
  const net = new MemoryNetwork();
  const inner = net.join("me");
  const read = inner.fingerprints?.bind(inner);
  let wait: Promise<void> = Promise.resolve();
  inner.fingerprints = async (peerId) => {
    await wait;
    return (await read?.(peerId)) as ConnectionFingerprints | null;
  };
  // 상대가 받은 것에 이 기기의 말이 섞이지 않게 한다.
  inner.oneCertificate = false;
  /** 지금부터의 읽기를 늦춘다. 돌려준 함수를 부르면 읽는다 */
  const hold = () => {
    let release = () => {};
    wait = new Promise((resolve) => {
      release = resolve;
    });
    return release;
  };
  const known = new Map<string, string>();
  const { transport: me, seated } = sameDevice(inner, { known });
  const seen: string[] = [];
  me.onPeerJoin((id) => seen.push(`${id} 이어짐`));
  me.onPeerLeave((id) => seen.push(`${id} 끊김`));
  me.onMessage((message) => seen.push(String(message)));
  const joinPeer = () => {
    const peer = net.join("g1");
    const heard: unknown[] = [];
    peer.onMessage((message) => heard.push(message));
    return { peer, heard };
  };
  return { net, me, seated, seen, hold, joinPeer, known };
}

it("지문을 읽는 사이 온 메시지는 이어졌다고 알린 뒤에 받은 차례대로 넘긴다", async () => {
  const { seen, hold, joinPeer } = pair();
  const release = hold();
  const { peer } = joinPeer();
  await flush();
  peer.send("하나");
  peer.send("둘");
  await flush();
  expect(seen).toEqual([]);
  release();
  await flush();
  expect(seen).toEqual(["g1 이어짐", "하나", "둘"]);
});

it("지문을 읽는 사이 부른 보내기는 읽은 뒤에 부른 차례대로 닿는다", async () => {
  const { me, hold, joinPeer } = pair();
  const release = hold();
  const { heard } = joinPeer();
  await flush();
  me.send("모두에게");
  me.send("g1에게만", "g1");
  await flush();
  expect(heard).toEqual([]);
  release();
  await flush();
  expect(heard).toEqual(["모두에게", "g1에게만"]);
});

it("지문을 읽는 사이 끊기면 이어졌다고도 끊겼다고도 알리지 않는다", async () => {
  const { net, seen, hold, joinPeer } = pair();
  const release = hold();
  joinPeer();
  await flush();
  net.disconnect("g1");
  await flush();
  release();
  await flush();
  expect(seen).toEqual([]);
});

it("같은 기기가 끊겼다 다시 이어지면 다시 이어졌다고 알리고 메시지를 주고받는다", async () => {
  const { net, me, seated, seen, joinPeer, known } = pair();
  const { peer, heard } = joinPeer();
  await flush();
  seated([{ ...SEAT, print: PRINT }]);
  net.disconnect("g1");
  await flush();
  net.reconnect("g1");
  await flush();
  peer.send("돌아왔어요");
  me.send("어서 와요", "g1");
  await flush();
  expect(seen).toEqual(["g1 이어짐", "g1 끊김", "g1 이어짐", "돌아왔어요"]);
  expect(heard).toEqual(["어서 와요"]);
  expect([...known]).toEqual([["g1", PRINT]]);
});

it("내가 끊긴 것을 모르는 사이 상대가 다시 이어지면 이어졌다고 한 번 더 알린다", async () => {
  const { net, seen, joinPeer } = pair();
  joinPeer();
  await flush();
  net.disconnect("g1", "self");
  net.reconnect("g1");
  await flush();
  expect(seen).toEqual(["g1 이어짐", "g1 이어짐"]);
});

it("방장이 지문을 알리지 않으면 인증서 하나만 쓴다고 말한 기기의 지문만 확정한다", async () => {
  const { seated, seen, joinPeer, known } = pair();
  const { peer } = joinPeer();
  await flush();
  seated([SEAT]);
  expect([...known]).toEqual([]);
  peer.send(ONE_CERTIFICATE);
  await flush();
  expect([...known]).toEqual([["g1", PRINT]]);
  expect(seen).toEqual(["g1 이어짐"]);
});

it("인증서가 연결마다 다른 화면도 끊겼다 이어지면 주고받는다", async () => {
  const { net, seated, seen, joinPeer, known } = pair();
  const { peer } = joinPeer();
  await flush();
  seated([SEAT]);
  net.disconnect("g1");
  await flush();
  net.certificates.set("g1", "next");
  net.reconnect("g1");
  await flush();
  peer.send("돌아왔어요");
  await flush();
  expect(seen).toEqual(["g1 이어짐", "g1 끊김", "g1 이어짐", "돌아왔어요"]);
  expect([...known]).toEqual([]);
});
